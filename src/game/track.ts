import * as THREE from 'three';
import { TRACK_CONFIG } from './config';
import {
  createBuildingFacadeTexture,
  createChevronTexture,
  createCurbTexture,
  createGantryBannerTexture,
  createGlowSpriteTexture,
  createLightPoolTexture,
  createRoadTextures,
  createStartLineTexture,
} from './textures';

export interface TrackSample {
  idx: number;
  t: number;
  s: number;
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  curvature: number; // signed: + right turn, - left turn
}

export interface TrackProjection {
  idx: number;
  s: number;
  t: number;
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  signedOffset: number; // + right of center, - left of center
  curvature: number;
}

export class StreetTrack {
  public readonly group = new THREE.Group();
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly samples: TrackSample[] = [];
  public readonly totalLength: number;
  public readonly lampPositions: THREE.Vector3[] = [];
  public readonly minimapPoints: { x: number; z: number }[] = [];
  public readonly minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  public readonly halfRoadWidth = TRACK_CONFIG.roadWidth * 0.5;
  public readonly wallOffset = TRACK_CONFIG.wallOffset;

  constructor() {
    // Carefully engineered non-intersecting night street circuit (~1.65 km)
    // Heading starts along -Z on the wide downtown Start/Finish straight
    const controlPoints = [
      new THREE.Vector3(0, 0, 80),
      new THREE.Vector3(0, 0, -20),
      new THREE.Vector3(0, 0.4, -120),
      new THREE.Vector3(18, 1.8, -210),     // Fast entry bend right
      new THREE.Vector3(92, 3.5, -268),     // Sweeping viaduct arc
      new THREE.Vector3(195, 4.2, -262),    // High-speed east boulevard
      new THREE.Vector3(270, 2.2, -200),    // Descending right sweeper
      new THREE.Vector3(282, 0.2, -105),    // Heavy braking zone
      new THREE.Vector3(228, 0.0, -45),     // Iconic drift hairpin entry
      new THREE.Vector3(145, 0.0, -28),     // Hairpin mid exit
      new THREE.Vector3(116, 0.6, 40),      // Tight S-chicane left
      new THREE.Vector3(168, 1.4, 118),     // S-chicane right into commercial strip
      new THREE.Vector3(235, 1.0, 195),     // Outer waterfront curve
      new THREE.Vector3(190, 0.2, 265),     // Long southern drift corner
      new THREE.Vector3(85, 0.0, 262),      // Boulevard run
      new THREE.Vector3(18, 0.0, 200),      // Final sweeping corner onto main straight
    ];

    this.curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
    const N = TRACK_CONFIG.samples;
    let cumS = 0;

    // First pass: position & tangent
    const rawPts: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      rawPts.push(this.curve.getPointAt(i / N));
    }

    for (let i = 0; i < N; i++) {
      const prev = rawPts[(i - 1 + N) % N];
      const curr = rawPts[i];
      const next = rawPts[(i + 1) % N];
      if (i > 0) cumS += prev.distanceTo(curr);

      const tangent = new THREE.Vector3().subVectors(next, prev);
      tangent.y = 0;
      tangent.normalize();
      // Right vector on XZ plane (forward = tangent, up = +Y => right = tangent x up)
      const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

      // Signed curvature estimate using wider stencil for smoothness
      const pA = rawPts[(i - 6 + N) % N];
      const pB = rawPts[(i + 6) % N];
      const t1 = new THREE.Vector3().subVectors(curr, pA).setY(0).normalize();
      const t2 = new THREE.Vector3().subVectors(pB, curr).setY(0).normalize();
      const crossY = t1.z * t2.x - t1.x * t2.z; // + when turning right
      const dot = THREE.MathUtils.clamp(t1.dot(t2), -1, 1);
      const angle = Math.acos(dot);
      const arcDist = curr.distanceTo(pA) + curr.distanceTo(pB);
      const curvature = Math.sign(crossY) * (angle / Math.max(arcDist, 0.001));

      this.samples.push({
        idx: i,
        t: i / N,
        s: cumS,
        pos: curr.clone(),
        tangent,
        right,
        curvature,
      });
    }

    this.totalLength = cumS + rawPts[N - 1].distanceTo(rawPts[0]);

    // Precompute minimap polyline & bounds
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < N; i += 4) {
      const p = this.samples[i].pos;
      this.minimapPoints.push({ x: p.x, z: p.z });
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    this.minimapBounds = { minX, maxX, minZ, maxZ };

    // Build all 3D visual layers
    this.buildGroundPlane();
    this.buildRoadSurface();
    this.buildCurbsAndGuardrails();
    this.buildStartAndSectorGantries();
    this.buildStreetLamps();
    this.buildChevronSigns();
    this.buildCitySkyline();
  }

  public sampleAtS(sInput: number): TrackSample {
    const s = ((sInput % this.totalLength) + this.totalLength) % this.totalLength;
    const N = this.samples.length;
    // Binary search for largest idx with samples[idx].s <= s
    let lo = 0;
    let hi = N - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.samples[mid].s <= s) lo = mid;
      else hi = mid - 1;
    }
    const a = this.samples[lo];
    const b = this.samples[(lo + 1) % N];
    const segLen = lo === N - 1 ? this.totalLength - a.s : b.s - a.s;
    const f = segLen > 1e-5 ? THREE.MathUtils.clamp((s - a.s) / segLen, 0, 1) : 0;

    return {
      idx: lo,
      t: THREE.MathUtils.lerp(a.t, b.t, f),
      s,
      pos: new THREE.Vector3().lerpVectors(a.pos, b.pos, f),
      tangent: new THREE.Vector3().lerpVectors(a.tangent, b.tangent, f).normalize(),
      right: new THREE.Vector3().lerpVectors(a.right, b.right, f).normalize(),
      curvature: THREE.MathUtils.lerp(a.curvature, b.curvature, f),
    };
  }

  public getGroundHeight(x: number, z: number, hintIdx?: number): number {
    return this.projectPoint(x, z, hintIdx).pos.y;
  }

  public projectPoint(x: number, z: number, hintIdx?: number): TrackProjection {
    const N = this.samples.length;
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIdx !== undefined && hintIdx >= 0 && hintIdx < N) {
      const win = 26;
      for (let d = -win; d <= win; d++) {
        const i = (hintIdx + d + N) % N;
        const p = this.samples[i].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const dsq = dx * dx + dz * dz;
        if (dsq < bestDistSq) {
          bestDistSq = dsq;
          bestIdx = i;
        }
      }
      // Fallback to global search if far away from hint
      if (bestDistSq > 45 * 45) {
        for (let i = 0; i < N; i++) {
          const p = this.samples[i].pos;
          const dx = x - p.x;
          const dz = z - p.z;
          const dsq = dx * dx + dz * dz;
          if (dsq < bestDistSq) {
            bestDistSq = dsq;
            bestIdx = i;
          }
        }
      }
    } else {
      for (let i = 0; i < N; i++) {
        const p = this.samples[i].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const dsq = dx * dx + dz * dz;
        if (dsq < bestDistSq) {
          bestDistSq = dsq;
          bestIdx = i;
        }
      }
    }

    const s0 = this.samples[bestIdx];
    const relX = x - s0.pos.x;
    const relZ = z - s0.pos.z;
    const forwardProj = relX * s0.tangent.x + relZ * s0.tangent.z;
    const signedOffset = relX * s0.right.x + relZ * s0.right.z;
    const refinedS = ((s0.s + forwardProj) % this.totalLength + this.totalLength) % this.totalLength;

    return {
      idx: bestIdx,
      s: refinedS,
      t: s0.t,
      pos: new THREE.Vector3(
        s0.pos.x + s0.tangent.x * forwardProj,
        s0.pos.y,
        s0.pos.z + s0.tangent.z * forwardProj
      ),
      tangent: s0.tangent,
      right: s0.right,
      signedOffset,
      curvature: s0.curvature,
    };
  }

  public isNearRoad(x: number, z: number, minClearance: number): boolean {
    const minSq = minClearance * minClearance;
    for (let i = 0; i < this.samples.length; i += 2) {
      const p = this.samples[i].pos;
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < minSq) return true;
    }
    return false;
  }

  private buildGroundPlane(): void {
    const geo = new THREE.PlaneGeometry(1800, 1800);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: '#111113',
      roughness: 0.92,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(geo, mat);
    ground.position.y = -0.35;
    ground.receiveShadow = true;
    this.group.add(ground);
  }

  private buildRoadSurface(): void {
    const N = this.samples.length;
    const halfW = this.halfRoadWidth;
    const roadTex = createRoadTextures();
    const repeatY = this.totalLength / 26;
    roadTex.map.repeat.set(1, repeatY);
    roadTex.roughnessMap.repeat.set(1, repeatY);
    roadTex.bumpMap.repeat.set(1, repeatY);

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= N; i++) {
      const s = this.samples[i % N];
      const vCoord = i === N ? 1 : s.s / this.totalLength;
      const left = s.pos.clone().addScaledVector(s.right, -halfW);
      const right = s.pos.clone().addScaledVector(s.right, halfW);

      positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, vCoord, 1, vCoord);

      if (i < N) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();

    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex.map,
      roughnessMap: roadTex.roughnessMap,
      bumpMap: roadTex.bumpMap,
      bumpScale: 0.045,
      roughness: 0.78,
      metalness: 0.08,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);

    // Sidewalks / asphalt shoulders flanking the road
    this.buildRibbon(halfW, this.wallOffset + 3.2, -0.02, '#1e1d20', 0.9, 0.08, false);
    this.buildRibbon(-this.wallOffset - 3.2, -halfW, -0.02, '#1e1d20', 0.9, 0.08, false);

    // Checkered Start / Finish line
    const startSample = this.samples[0];
    const startTex = createStartLineTexture();
    const startGeo = new THREE.PlaneGeometry(TRACK_CONFIG.roadWidth - 0.8, 4.2);
    startGeo.rotateX(-Math.PI / 2);
    const startMat = new THREE.MeshStandardMaterial({
      map: startTex,
      roughness: 0.65,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const startMesh = new THREE.Mesh(startGeo, startMat);
    startMesh.position.set(startSample.pos.x, startSample.pos.y + 0.025, startSample.pos.z);
    startMesh.rotation.y = Math.atan2(startSample.tangent.x, startSample.tangent.z);
    this.group.add(startMesh);

    // Painted starting grid brackets behind the start line
    const boxMat = new THREE.MeshBasicMaterial({
      color: '#e5a94c',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const lineGeo = new THREE.PlaneGeometry(2.6, 0.22);
    lineGeo.rotateX(-Math.PI / 2);
    const gridOffsets = [
      { s: -7, lat: -3.2 },
      { s: -12, lat: 3.2 },
      { s: -17, lat: -3.2 },
      { s: -22, lat: 3.2 },
    ];
    for (const g of gridOffsets) {
      const gs = this.sampleAtS(g.s);
      const marker = new THREE.Mesh(lineGeo, boxMat);
      marker.position.copy(gs.pos).addScaledVector(gs.right, g.lat);
      marker.position.y += 0.03;
      marker.rotation.y = Math.atan2(gs.tangent.x, gs.tangent.z);
      this.group.add(marker);
    }
  }

  private buildRibbon(
    offsetInner: number,
    offsetOuter: number,
    yOffset: number,
    color: string,
    roughness: number,
    metalness: number,
    elevatedSide: boolean
  ): void {
    const N = this.samples.length;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= N; i++) {
      const s = this.samples[i % N];
      const p1 = s.pos.clone().addScaledVector(s.right, offsetInner);
      const p2 = s.pos.clone().addScaledVector(s.right, offsetOuter);
      const y1 = s.pos.y + yOffset;
      const y2 = elevatedSide ? s.pos.y + yOffset + 0.14 : s.pos.y + yOffset;
      positions.push(p1.x, y1, p1.z, p2.x, y2, p2.z);

      if (i < N) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color, roughness, metalness })
    );
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private buildCurbsAndGuardrails(): void {
    const N = this.samples.length;
    const halfW = this.halfRoadWidth;
    const curbW = TRACK_CONFIG.curbWidth;
    const curbTex = createCurbTexture();
    curbTex.repeat.set(1, this.totalLength / 6);
    const curbMat = new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.65,
      metalness: 0.12,
    });

    // Build continuous red/white apex curbs on both road edges
    for (const side of [-1, 1]) {
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let i = 0; i <= N; i++) {
        const s = this.samples[i % N];
        const vCoord = i === N ? 1 : s.s / this.totalLength;
        const inner = halfW - 0.1;
        const outer = halfW + curbW;
        const pIn = s.pos.clone().addScaledVector(s.right, side * inner);
        const pOut = s.pos.clone().addScaledVector(s.right, side * outer);
        // Slightly raised bevelled curb feel
        const isCorner = Math.abs(s.curvature) > 0.008;
        const h = isCorner ? 0.08 : 0.03;
        positions.push(pIn.x, s.pos.y + 0.02, pIn.z, pOut.x, s.pos.y + h, pOut.z);
        uvs.push(0, vCoord, 1, vCoord);

        if (i < N) {
          const a = i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          if (side === 1) indices.push(a, c, b, b, c, d);
          else indices.push(a, b, c, b, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      this.group.add(new THREE.Mesh(geo, curbMat));
    }

    // Steel barrier / guardrail wall along both sides
    const railMat = new THREE.MeshStandardMaterial({
      color: '#464950',
      roughness: 0.45,
      metalness: 0.72,
    });
    const baseWallMat = new THREE.MeshStandardMaterial({
      color: '#252428',
      roughness: 0.85,
      metalness: 0.1,
    });

    for (const side of [-1, 1]) {
      const positions: number[] = [];
      const indices: number[] = [];
      const railPos: number[] = [];
      const railIdx: number[] = [];
      const off = this.wallOffset + 0.15;

      for (let i = 0; i <= N; i++) {
        const s = this.samples[i % N];
        const p = s.pos.clone().addScaledVector(s.right, side * off);
        positions.push(p.x, s.pos.y - 0.1, p.z, p.x, s.pos.y + 0.65, p.z);
        railPos.push(p.x, s.pos.y + 0.62, p.z, p.x, s.pos.y + 1.02, p.z);

        if (i < N) {
          const a = i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          if (side === -1) {
            indices.push(a, c, b, b, c, d);
            railIdx.push(a, c, b, b, c, d);
          } else {
            indices.push(a, b, c, b, d, c);
            railIdx.push(a, b, c, b, d, c);
          }
        }
      }

      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      bGeo.setIndex(indices);
      bGeo.computeVertexNormals();
      this.group.add(new THREE.Mesh(bGeo, baseWallMat));

      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
      rGeo.setIndex(railIdx);
      rGeo.computeVertexNormals();
      this.group.add(new THREE.Mesh(rGeo, railMat));
    }

    // Subtle warm amber guardrail cat-eye reflectors via InstancedMesh
    const step = 6;
    const count = Math.floor(N / step) * 2;
    const refGeo = new THREE.BoxGeometry(0.14, 0.1, 0.35);
    const refMat = new THREE.MeshBasicMaterial({ color: '#f5b041' });
    const inst = new THREE.InstancedMesh(refGeo, refMat, count);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let i = 0; i < N; i += step) {
      const s = this.samples[i];
      for (const side of [-1, 1]) {
        dummy.position.copy(s.pos).addScaledVector(s.right, side * (this.wallOffset + 0.02));
        dummy.position.y += 0.82;
        dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
        dummy.updateMatrix();
        if (idx < count) inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    this.group.add(inst);
  }

  private buildStartAndSectorGantries(): void {
    const createGantry = (sDist: number, title: string, subTitle: string) => {
      const s = this.sampleAtS(sDist);
      const gantry = new THREE.Group();
      const span = this.wallOffset * 2 + 2.2;
      const height = 8.4;

      const pillarMat = new THREE.MeshStandardMaterial({
        color: '#202227',
        roughness: 0.45,
        metalness: 0.78,
      });

      const pillarGeo = new THREE.BoxGeometry(0.95, height, 1.3);
      const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
      leftPillar.position.set(-span / 2, height / 2, 0);
      const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
      rightPillar.position.set(span / 2, height / 2, 0);
      gantry.add(leftPillar, rightPillar);

      // Overhead truss beam
      const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.4, 2.2, 1.4), pillarMat);
      beam.position.set(0, height - 0.6, 0);
      gantry.add(beam);

      // Illuminated banner front & back
      const bannerTex = createGantryBannerTexture(title, subTitle);
      const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex });
      const bannerGeo = new THREE.PlaneGeometry(span - 2.2, 2.0);
      const front = new THREE.Mesh(bannerGeo, bannerMat);
      front.position.set(0, height - 0.6, 0.73);
      const back = new THREE.Mesh(bannerGeo, bannerMat);
      back.position.set(0, height - 0.6, -0.73);
      back.rotation.y = Math.PI;
      gantry.add(front, back);

      // Warm overhead strip lights underneath gantry
      const lightStrip = new THREE.Mesh(
        new THREE.BoxGeometry(span - 4, 0.14, 0.35),
        new THREE.MeshBasicMaterial({ color: '#ffd594' })
      );
      lightStrip.position.set(0, height - 1.72, 0);
      gantry.add(lightStrip);

      // Starting signal pods on Start gantry
      if (sDist === 0) {
        const podMat = new THREE.MeshBasicMaterial({ color: '#ff5232' });
        for (let i = -2; i <= 2; i++) {
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), podMat);
          lamp.position.set(i * 1.4, height - 1.95, 0.65);
          gantry.add(lamp);
        }
      }

      gantry.position.copy(s.pos);
      gantry.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
      this.group.add(gantry);

      // Register overhead gantry lamp for dynamic PointLight reflection & paint a bright warm pool on the grid
      const gantryLightPos = s.pos.clone();
      gantryLightPos.y += height - 2.0;
      this.lampPositions.push(gantryLightPos);

      const poolTex = createLightPoolTexture();
      const gantryPool = new THREE.Mesh(
        new THREE.PlaneGeometry(span * 1.15, 28),
        new THREE.MeshBasicMaterial({
          map: poolTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      gantryPool.rotation.x = -Math.PI / 2;
      gantryPool.position.set(s.pos.x, s.pos.y + 0.038, s.pos.z);
      this.group.add(gantryPool);
    };

    createGantry(0, 'APEX MIDNIGHT', 'START / FINISH');
    createGantry(this.totalLength * 0.5, 'DOWNTOWN LOOP', 'SECTOR 02 · DRIFT ZONE');
  }

  private buildStreetLamps(): void {
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#2d3036',
      roughness: 0.5,
      metalness: 0.8,
    });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffcf86' });
    const glowTex = createGlowSpriteTexture('rgba(255, 224, 165, 0.92)', 'rgba(255, 162, 66, 0.55)');
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const poolTex = createLightPoolTexture();
    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    const poleGeo = new THREE.CylinderGeometry(0.11, 0.18, 9.2, 7);
    const armGeo = new THREE.BoxGeometry(3.4, 0.14, 0.16);
    const fixtureGeo = new THREE.BoxGeometry(1.1, 0.16, 0.42);
    const poolGeo = new THREE.PlaneGeometry(24, 24);
    poolGeo.rotateX(-Math.PI / 2);

    const spacing = TRACK_CONFIG.lampSpacing;
    const count = Math.floor(this.totalLength / spacing);

    for (let i = 0; i < count; i++) {
      const sDist = i * spacing;
      // Avoid clipping directly into Start gantry
      if (sDist < 12 || sDist > this.totalLength - 12) continue;

      const s = this.sampleAtS(sDist);
      // Pair lamps on straight, alternate on tighter sections for rhythm
      const isMainStraight = sDist < 180 || sDist > this.totalLength - 140;
      const sides = isMainStraight ? [-1, 1] : [i % 2 === 0 ? -1 : 1];

      for (const side of sides) {
        const lampGroup = new THREE.Group();
        const basePos = s.pos.clone().addScaledVector(s.right, side * (this.wallOffset + 0.85));
        lampGroup.position.copy(basePos);
        lampGroup.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);

        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.y = 4.6;
        lampGroup.add(pole);

        const arm = new THREE.Mesh(armGeo, poleMat);
        arm.position.set(-side * 1.65, 9.0, 0);
        arm.rotation.z = side * 0.14;
        lampGroup.add(arm);

        const fixture = new THREE.Mesh(fixtureGeo, bulbMat);
        fixture.position.set(-side * 3.1, 9.15, 0);
        lampGroup.add(fixture);

        // Warm sodium glow halo
        const halo = new THREE.Sprite(glowMat);
        halo.position.set(-side * 3.1, 9.0, 0);
        halo.scale.set(9.5, 9.5, 1);
        lampGroup.add(halo);

        this.group.add(lampGroup);

        // Store world position of bulb for dynamic leapfrog PointLights
        const bulbWorld = new THREE.Vector3(-side * 3.1, 8.6, 0).applyMatrix4(
          new THREE.Matrix4().compose(
            basePos,
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, lampGroup.rotation.y, 0)),
            new THREE.Vector3(1, 1, 1)
          )
        );
        this.lampPositions.push(bulbWorld);

        // Painted warm golden light pool on wet asphalt underneath each lamp
        const pool = new THREE.Mesh(poolGeo, poolMat);
        const poolPos = s.pos.clone().addScaledVector(s.right, side * (this.halfRoadWidth * 0.42));
        pool.position.set(poolPos.x, s.pos.y + 0.04, poolPos.z);
        this.group.add(pool);
      }
    }
  }

  private buildChevronSigns(): void {
    const tex = createChevronTexture();
    const signGeo = new THREE.PlaneGeometry(3.4, 1.55);
    const signMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.2, 6);
    const postMat = new THREE.MeshStandardMaterial({ color: '#33363c', roughness: 0.6, metalness: 0.7 });

    for (let i = 0; i < this.samples.length; i += 7) {
      const s = this.samples[i];
      if (Math.abs(s.curvature) < 0.011) continue;

      // Place chevron on the OUTER edge of the turn facing oncoming cars
      const outerSide = s.curvature > 0 ? -1 : 1;
      const g = new THREE.Group();
      g.position.copy(s.pos).addScaledVector(s.right, outerSide * (this.wallOffset + 0.65));

      const post = new THREE.Mesh(postGeo, postMat);
      post.position.y = 1.1;
      g.add(post);

      const sign = new THREE.Mesh(signGeo, signMat);
      sign.position.y = 2.05;
      // Face towards approaching cars (-tangent)
      g.rotation.y = Math.atan2(-s.tangent.x, -s.tangent.z);
      if (s.curvature < 0) sign.scale.x = -1; // point left chevron
      g.add(sign);

      this.group.add(g);
    }
  }

  private buildCitySkyline(): void {
    // 5 varied architectural facade materials with warm glowing windows & storefronts
    const facadeMats = [0, 1, 2, 3, 4].map((v) => {
      const tex = createBuildingFacadeTexture(v);
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffcc88'),
        emissiveIntensity: 0.65,
        roughness: 0.55,
        metalness: 0.35,
      });
    });

    const roofMat = new THREE.MeshStandardMaterial({
      color: '#17171a',
      roughness: 0.9,
      metalness: 0.1,
    });

    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#2b2018', roughness: 0.95 });
    const treeFoliageMat = new THREE.MeshStandardMaterial({ color: '#1b2b1e', roughness: 0.85 });

    // Seeded placement for deterministic city blocks
    let seed = 8817;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    // 1. Trackside urban blocks & storefronts hugging the circuit safely outside guardrails
    for (let i = 0; i < this.samples.length; i += 10) {
      const s = this.samples[i];
      for (const side of [-1, 1]) {
        if (rand() < 0.2) continue;

        const w = 14 + rand() * 14;
        const d = 14 + rand() * 14;
        const distFromCenter = this.wallOffset + 12 + d * 0.5 + rand() * 9;
        const pos = s.pos.clone().addScaledVector(s.right, side * distFromCenter);

        // Verify building center is clear of ALL other segments of the track!
        const minClear = this.wallOffset + Math.max(w, d) * 0.65 + 4;
        if (this.isNearRoad(pos.x, pos.z, minClear)) continue;

        const h = 16 + rand() * 48 + (i < 90 || i > 560 ? 22 : 0);
        const fMat = facadeMats[Math.floor(rand() * facadeMats.length)];
        const bMats = [fMat, fMat, roofMat, roofMat, fMat, fMat];

        const building = new THREE.Mesh(boxGeo, bMats);
        building.scale.set(w, h, d);
        building.position.set(pos.x, h * 0.5 - 0.5, pos.z);
        building.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
        this.group.add(building);

        // Rooftop penthouse / warm aviation beacon on tall towers
        if (h > 42 && rand() < 0.65) {
          const cap = new THREE.Mesh(boxGeo, roofMat);
          cap.scale.set(w * 0.45, 3.8, d * 0.45);
          cap.position.set(pos.x, h + 1.3, pos.z);
          cap.rotation.y = building.rotation.y;
          this.group.add(cap);

          const beacon = new THREE.Mesh(
            new THREE.SphereGeometry(0.45, 6, 6),
            new THREE.MeshBasicMaterial({ color: '#ff4838' })
          );
          beacon.position.set(pos.x, h + 3.8, pos.z);
          this.group.add(beacon);
        }
      }

      // Occasional sidewalk trees near outer curbs
      if (i % 20 === 0) {
        const tSide = rand() < 0.5 ? -1 : 1;
        const tPos = s.pos.clone().addScaledVector(s.right, tSide * (this.wallOffset + 4.8));
        if (!this.isNearRoad(tPos.x, tPos.z, this.wallOffset + 2.2)) {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 3.2, 6), treeTrunkMat);
          trunk.position.set(tPos.x, s.pos.y + 1.5, tPos.z);
          const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3 + rand() * 0.9, 1), treeFoliageMat);
          crown.position.set(tPos.x, s.pos.y + 4.2, tPos.z);
          this.group.add(trunk, crown);
        }
      }
    }

    // 2. Distant dramatic skyline ring surrounding the city
    for (let i = 0; i < 65; i++) {
      const ang = (i / 65) * Math.PI * 2 + rand() * 0.08;
      const rad = 365 + rand() * 165;
      const x = 110 + Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (this.isNearRoad(x, z, 42)) continue;

      const w = 22 + rand() * 28;
      const d = 22 + rand() * 28;
      const h = 45 + rand() * 115;
      const fMat = facadeMats[Math.floor(rand() * facadeMats.length)];
      const tower = new THREE.Mesh(boxGeo, [fMat, fMat, roofMat, roofMat, fMat, fMat]);
      tower.scale.set(w, h, d);
      tower.position.set(x, h * 0.5 - 1, z);
      tower.rotation.y = rand() * Math.PI;
      this.group.add(tower);
    }
  }
}
