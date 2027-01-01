import * as THREE from 'three';
import { CarCustomization, CarModelId, CarSpec, getCarSpec, RIM_STYLES, RimStyle } from './config';
import {
  createCarbonTexture,
  createGlowSpriteTexture,
  createGrilleMeshTexture,
  createLightPoolTexture,
  createPlateTexture,
} from './textures';

export interface CarRig {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Group[];
  rearWheelOffsets: THREE.Vector3[];
  paintMaterial: THREE.MeshPhysicalMaterial;
  rimMaterial: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshBasicMaterial;
  nitroFlames: THREE.Group;
  headlightBeamLeft: THREE.Mesh;
  headlightBeamRight: THREE.Mesh;
  headlightSpot: THREE.SpotLight | null;
  spec: CarSpec;
}

interface BodyStation {
  z: number;       // normalized -1 (rear) .. +1 (front)
  wBot: number;    // lower sill half-width
  wMid: number;    // widest haunch/fender half-width
  wTop: number;    // beltline half-width
  wCrown: number;  // inner hood/deck ridge half-width
  yBot: number;    // ground clearance
  yMid: number;    // widest flank height
  yTop: number;    // beltline height
  yCenter: number; // centerline crown height
}

function interpStations(stations: BodyStation[], sampleCount: number): BodyStation[] {
  const out: BodyStation[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const u = i / (sampleCount - 1);
    const zTarget = -1 + u * 2;
    let idx = 0;
    while (idx < stations.length - 2 && stations[idx + 1].z < zTarget) idx++;
    const a = stations[idx];
    const b = stations[idx + 1];
    const t = b.z > a.z ? THREE.MathUtils.clamp((zTarget - a.z) / (b.z - a.z), 0, 1) : 0;
    // Smoothstep blend for organic curvature across body panels
    const st = t * t * (3 - 2 * t);
    out.push({
      z: zTarget,
      wBot: THREE.MathUtils.lerp(a.wBot, b.wBot, st),
      wMid: THREE.MathUtils.lerp(a.wMid, b.wMid, st),
      wTop: THREE.MathUtils.lerp(a.wTop, b.wTop, st),
      wCrown: THREE.MathUtils.lerp(a.wCrown, b.wCrown, st),
      yBot: THREE.MathUtils.lerp(a.yBot, b.yBot, st),
      yMid: THREE.MathUtils.lerp(a.yMid, b.yMid, st),
      yTop: THREE.MathUtils.lerp(a.yTop, b.yTop, st),
      yCenter: THREE.MathUtils.lerp(a.yCenter, b.yCenter, st),
    });
  }
  return out;
}

/**
 * Generates a silky-smooth multi-station lofted automotive body shell with
 * bulging widebody wheel haunches, curved tumblehome, domed hood, and rounded bumpers.
 */
function buildLoftedBodyGeometry(stations: BodyStation[], length: number, halfWidth: number): THREE.BufferGeometry {
  const dense = interpStations(stations, 30);
  const ringPoints = 12; // cross-section vertices per station (CCW from rear looking +Z)

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < dense.length; i++) {
    const s = dense[i];
    const z = s.z * (length * 0.5);
    const v = i / (dense.length - 1);

    // Subtle sinusoidal muscular fender flare bump over rear (z≈-0.58) and front (z≈+0.6) axles
    const rearFlare = Math.exp(-Math.pow((s.z + 0.58) / 0.24, 2));
    const frontFlare = Math.exp(-Math.pow((s.z - 0.58) / 0.23, 2));
    const flare = Math.max(rearFlare, frontFlare * 0.85);

    const wBot = s.wBot * halfWidth;
    const wMid = (s.wMid + flare * 0.085) * halfWidth;
    const wTop = (s.wTop + flare * 0.04) * halfWidth;
    const wCrown = s.wCrown * halfWidth;

    const ring: [number, number][] = [
      [0, s.yBot],
      [wBot, s.yBot + 0.025],
      [wMid, s.yMid],
      [wTop, s.yTop],
      [wCrown, THREE.MathUtils.lerp(s.yTop, s.yCenter, 0.72)],
      [0, s.yCenter],
      [-wCrown, THREE.MathUtils.lerp(s.yTop, s.yCenter, 0.72)],
      [-wTop, s.yTop],
      [-wMid, s.yMid],
      [-wBot, s.yBot + 0.025],
      [-wBot * 0.5, s.yBot],
      [wBot * 0.5, s.yBot],
    ];

    // Wait: order ring strictly CCW around center from bottom-center -> right -> top -> left -> bottom-center
    const ccwRing: [number, number][] = [
      [0, s.yBot],
      [wBot * 0.65, s.yBot],
      [wBot, s.yBot + 0.03],
      [wMid, s.yMid],
      [wTop, s.yTop],
      [wCrown, THREE.MathUtils.lerp(s.yTop, s.yCenter, 0.74)],
      [0, s.yCenter],
      [-wCrown, THREE.MathUtils.lerp(s.yTop, s.yCenter, 0.74)],
      [-wTop, s.yTop],
      [-wMid, s.yMid],
      [-wBot, s.yBot + 0.03],
      [-wBot * 0.65, s.yBot],
    ];
    void ring;

    for (let j = 0; j < ringPoints; j++) {
      positions.push(ccwRing[j][0], ccwRing[j][1], z);
      uvs.push(j / ringPoints, v);
    }
  }

  for (let i = 0; i < dense.length - 1; i++) {
    for (let j = 0; j < ringPoints; j++) {
      const jn = (j + 1) % ringPoints;
      const a = i * ringPoints + j;
      const b = i * ringPoints + jn;
      const c = (i + 1) * ringPoints + j;
      const d = (i + 1) * ringPoints + jn;
      // Verified outward CCW winding
      indices.push(a, b, c, b, d, c);
    }
  }

  // Rear cap (z = -L/2, outward normal = -Z)
  const rearCenterIdx = positions.length / 3;
  const r0 = dense[0];
  positions.push(0, (r0.yBot + r0.yCenter) * 0.52, -length * 0.5 - 0.03);
  uvs.push(0.5, 0);
  for (let j = 0; j < ringPoints; j++) {
    const jn = (j + 1) % ringPoints;
    indices.push(rearCenterIdx, jn, j);
  }

  // Front cap (z = +L/2, outward normal = +Z)
  const frontStart = (dense.length - 1) * ringPoints;
  const frontCenterIdx = positions.length / 3;
  const fn = dense[dense.length - 1];
  positions.push(0, (fn.yBot + fn.yCenter) * 0.48, length * 0.5 + 0.03);
  uvs.push(0.5, 1);
  for (let j = 0; j < ringPoints; j++) {
    const jn = (j + 1) % ringPoints;
    indices.push(frontCenterIdx, frontStart + j, frontStart + jn);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function getBodyStations(modelId: CarModelId): BodyStation[] {
  if (modelId === 'voltana') {
    // Ultra-low mid-engine exotic wedge with muscular rear haunches
    return [
      { z: -1.00, wBot: 0.72, wMid: 0.84, wTop: 0.76, wCrown: 0.44, yBot: 0.25, yMid: 0.54, yTop: 0.74, yCenter: 0.76 },
      { z: -0.90, wBot: 0.84, wMid: 0.96, wTop: 0.88, wCrown: 0.52, yBot: 0.21, yMid: 0.52, yTop: 0.80, yCenter: 0.82 },
      { z: -0.58, wBot: 0.86, wMid: 1.00, wTop: 0.91, wCrown: 0.56, yBot: 0.19, yMid: 0.54, yTop: 0.84, yCenter: 0.85 },
      { z: -0.18, wBot: 0.82, wMid: 0.92, wTop: 0.84, wCrown: 0.54, yBot: 0.18, yMid: 0.48, yTop: 0.80, yCenter: 0.79 },
      { z: 0.25,  wBot: 0.84, wMid: 0.93, wTop: 0.84, wCrown: 0.50, yBot: 0.18, yMid: 0.46, yTop: 0.73, yCenter: 0.70 },
      { z: 0.62,  wBot: 0.84, wMid: 0.95, wTop: 0.83, wCrown: 0.46, yBot: 0.18, yMid: 0.44, yTop: 0.67, yCenter: 0.60 },
      { z: 0.88,  wBot: 0.78, wMid: 0.86, wTop: 0.73, wCrown: 0.36, yBot: 0.19, yMid: 0.38, yTop: 0.53, yCenter: 0.46 },
      { z: 1.00,  wBot: 0.62, wMid: 0.68, wTop: 0.58, wCrown: 0.26, yBot: 0.22, yMid: 0.33, yTop: 0.41, yCenter: 0.36 },
    ];
  }

  if (modelId === 'brutus') {
    // Broad aggressive widebody modern muscle car with long raised hood
    return [
      { z: -1.00, wBot: 0.78, wMid: 0.89, wTop: 0.82, wCrown: 0.52, yBot: 0.27, yMid: 0.60, yTop: 0.84, yCenter: 0.86 },
      { z: -0.90, wBot: 0.86, wMid: 0.97, wTop: 0.90, wCrown: 0.58, yBot: 0.23, yMid: 0.59, yTop: 0.89, yCenter: 0.91 },
      { z: -0.58, wBot: 0.88, wMid: 1.00, wTop: 0.92, wCrown: 0.60, yBot: 0.22, yMid: 0.60, yTop: 0.92, yCenter: 0.93 },
      { z: -0.10, wBot: 0.84, wMid: 0.94, wTop: 0.86, wCrown: 0.58, yBot: 0.21, yMid: 0.56, yTop: 0.89, yCenter: 0.90 },
      { z: 0.32,  wBot: 0.85, wMid: 0.95, wTop: 0.87, wCrown: 0.56, yBot: 0.21, yMid: 0.56, yTop: 0.88, yCenter: 0.91 },
      { z: 0.64,  wBot: 0.86, wMid: 0.97, wTop: 0.87, wCrown: 0.54, yBot: 0.22, yMid: 0.55, yTop: 0.85, yCenter: 0.88 },
      { z: 0.92,  wBot: 0.82, wMid: 0.90, wTop: 0.82, wCrown: 0.48, yBot: 0.24, yMid: 0.52, yTop: 0.77, yCenter: 0.79 },
      { z: 1.00,  wBot: 0.74, wMid: 0.80, wTop: 0.74, wCrown: 0.42, yBot: 0.26, yMid: 0.48, yTop: 0.69, yCenter: 0.70 },
    ];
  }

  // KAZE GT — sleek sculpted JDM widebody drift coupe
  return [
    { z: -1.00, wBot: 0.76, wMid: 0.87, wTop: 0.79, wCrown: 0.48, yBot: 0.25, yMid: 0.56, yTop: 0.79, yCenter: 0.81 },
    { z: -0.90, wBot: 0.85, wMid: 0.96, wTop: 0.88, wCrown: 0.54, yBot: 0.22, yMid: 0.56, yTop: 0.85, yCenter: 0.87 },
    { z: -0.58, wBot: 0.87, wMid: 0.99, wTop: 0.90, wCrown: 0.56, yBot: 0.20, yMid: 0.56, yTop: 0.87, yCenter: 0.88 },
    { z: -0.10, wBot: 0.82, wMid: 0.91, wTop: 0.83, wCrown: 0.52, yBot: 0.19, yMid: 0.52, yTop: 0.83, yCenter: 0.83 },
    { z: 0.28,  wBot: 0.84, wMid: 0.92, wTop: 0.83, wCrown: 0.48, yBot: 0.19, yMid: 0.50, yTop: 0.79, yCenter: 0.79 },
    { z: 0.62,  wBot: 0.85, wMid: 0.95, wTop: 0.84, wCrown: 0.48, yBot: 0.19, yMid: 0.49, yTop: 0.75, yCenter: 0.74 },
    { z: 0.90,  wBot: 0.80, wMid: 0.87, wTop: 0.77, wCrown: 0.42, yBot: 0.21, yMid: 0.43, yTop: 0.62, yCenter: 0.60 },
    { z: 1.00,  wBot: 0.70, wMid: 0.76, wTop: 0.68, wCrown: 0.34, yBot: 0.23, yMid: 0.38, yTop: 0.52, yCenter: 0.49 },
  ];
}

/**
 * Curved tumblehome cabin greenhouse lofted smoothly over the beltline.
 */
function buildCabinGeometry(modelId: CarModelId, width: number): THREE.BufferGeometry {
  const isV = modelId === 'voltana';
  const isB = modelId === 'brutus';

  const stations: BodyStation[] = isV
    ? [
        { z: -1.00, wBot: 0.74, wMid: 0.70, wTop: 0.56, wCrown: 0.32, yBot: 0.76, yMid: 0.80, yTop: 0.84, yCenter: 0.86 },
        { z: -0.58, wBot: 0.78, wMid: 0.74, wTop: 0.58, wCrown: 0.36, yBot: 0.77, yMid: 0.92, yTop: 1.04, yCenter: 1.08 },
        { z: -0.05, wBot: 0.80, wMid: 0.75, wTop: 0.60, wCrown: 0.40, yBot: 0.76, yMid: 0.94, yTop: 1.12, yCenter: 1.15 },
        { z: 0.46,  wBot: 0.80, wMid: 0.74, wTop: 0.60, wCrown: 0.38, yBot: 0.73, yMid: 0.90, yTop: 1.08, yCenter: 1.11 },
        { z: 1.00,  wBot: 0.78, wMid: 0.72, wTop: 0.62, wCrown: 0.36, yBot: 0.67, yMid: 0.70, yTop: 0.73, yCenter: 0.75 },
      ]
    : isB
      ? [
          { z: -1.00, wBot: 0.78, wMid: 0.74, wTop: 0.64, wCrown: 0.42, yBot: 0.86, yMid: 0.92, yTop: 0.95, yCenter: 0.96 },
          { z: -0.56, wBot: 0.80, wMid: 0.76, wTop: 0.63, wCrown: 0.42, yBot: 0.86, yMid: 1.08, yTop: 1.27, yCenter: 1.31 },
          { z: 0.08,  wBot: 0.82, wMid: 0.77, wTop: 0.64, wCrown: 0.44, yBot: 0.86, yMid: 1.10, yTop: 1.30, yCenter: 1.34 },
          { z: 0.52,  wBot: 0.82, wMid: 0.76, wTop: 0.64, wCrown: 0.42, yBot: 0.85, yMid: 1.08, yTop: 1.27, yCenter: 1.31 },
          { z: 1.00,  wBot: 0.80, wMid: 0.75, wTop: 0.66, wCrown: 0.42, yBot: 0.84, yMid: 0.86, yTop: 0.89, yCenter: 0.91 },
        ]
      : [
          { z: -1.00, wBot: 0.76, wMid: 0.72, wTop: 0.60, wCrown: 0.36, yBot: 0.80, yMid: 0.84, yTop: 0.87, yCenter: 0.88 },
          { z: -0.45, wBot: 0.78, wMid: 0.73, wTop: 0.58, wCrown: 0.38, yBot: 0.80, yMid: 1.02, yTop: 1.19, yCenter: 1.23 },
          { z: 0.12,  wBot: 0.80, wMid: 0.74, wTop: 0.60, wCrown: 0.40, yBot: 0.79, yMid: 1.04, yTop: 1.23, yCenter: 1.27 },
          { z: 0.52,  wBot: 0.80, wMid: 0.73, wTop: 0.60, wCrown: 0.38, yBot: 0.78, yMid: 1.01, yTop: 1.20, yCenter: 1.24 },
          { z: 1.00,  wBot: 0.78, wMid: 0.73, wTop: 0.64, wCrown: 0.38, yBot: 0.74, yMid: 0.77, yTop: 0.80, yCenter: 0.82 },
        ];

  const cabLen = isV ? 2.52 : isB ? 2.28 : 2.38;
  const geo = buildLoftedBodyGeometry(stations, cabLen, width * 0.92);
  const zShift = isV ? 0.08 : isB ? -0.24 : -0.18;
  geo.translate(0, 0, zShift);
  return geo;
}

/**
 * Rounded realistic tire profile via LatheGeometry + concave deep-dish Y-spoke alloy rim
 * + drilled brake rotor + painted Brembo caliper.
 */
function createRealisticWheel(
  radius: number,
  width: number,
  rimMaterial: THREE.MeshStandardMaterial,
  tireMaterial: THREE.MeshStandardMaterial,
  caliperMaterial: THREE.MeshStandardMaterial
): THREE.Group {
  const wheel = new THREE.Group();
  const hw = width * 0.5;
  const rimR = radius * 0.72;

  // Rounded shoulder tire lathe profile
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(rimR * 0.96, -hw * 0.92),
    new THREE.Vector2(radius * 0.90, -hw),
    new THREE.Vector2(radius * 0.98, -hw * 0.88),
    new THREE.Vector2(radius, -hw * 0.62),
    new THREE.Vector2(radius, hw * 0.62),
    new THREE.Vector2(radius * 0.98, hw * 0.88),
    new THREE.Vector2(radius * 0.90, hw),
    new THREE.Vector2(rimR * 0.96, hw * 0.92),
  ];
  const tireGeo = new THREE.LatheGeometry(profile, 28);
  tireGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(tireGeo, tireMaterial));

  // Brushed outer deep-dish rim barrel
  const lipGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.90, 24, 1, true);
  lipGeo.rotateZ(Math.PI / 2);
  const lipMat = rimMaterial.clone();
  lipMat.side = THREE.DoubleSide;
  wheel.add(new THREE.Mesh(lipGeo, lipMat));

  // Outer machined lip ring accents
  for (const side of [-1, 1]) {
    const ringGeo = new THREE.TorusGeometry(rimR * 0.98, 0.016, 8, 28);
    ringGeo.rotateY(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, rimMaterial);
    ring.position.x = side * (hw * 0.86);
    wheel.add(ring);
  }

  // Dark inner drum
  const barrelGeo = new THREE.CylinderGeometry(rimR * 0.84, rimR * 0.84, width * 0.74, 20);
  barrelGeo.rotateZ(Math.PI / 2);
  wheel.add(
    new THREE.Mesh(
      barrelGeo,
      new THREE.MeshStandardMaterial({ color: '#111216', roughness: 0.7, metalness: 0.45 })
    )
  );

  // Cross-drilled brake rotor & painted Brembo caliper peeking inside spokes
  const discGeo = new THREE.CylinderGeometry(rimR * 0.76, rimR * 0.76, width * 0.16, 20);
  discGeo.rotateZ(Math.PI / 2);
  const discMat = new THREE.MeshStandardMaterial({ color: '#787e88', roughness: 0.28, metalness: 0.92 });
  for (const side of [-1, 1]) {
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.x = side * (hw * 0.34);
    wheel.add(disc);
  }

  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.62, radius * 0.36, radius * 0.18),
    caliperMaterial
  );
  caliper.position.set(0, radius * 0.22, radius * 0.30);
  wheel.add(caliper);

  // 10 slender concave Y-spokes on both faces
  const spokeLen = rimR * 0.96;
  const spokeGeo = new THREE.BoxGeometry(0.022, spokeLen, 0.028);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const baseAngle = (i / 5) * Math.PI * 2;
      for (const splay of [-0.16, 0.16]) {
        const spoke = new THREE.Mesh(spokeGeo, rimMaterial);
        const a = baseAngle + splay;
        spoke.position.set(
          side * (hw * 0.68),
          Math.cos(a) * spokeLen * 0.46,
          Math.sin(a) * spokeLen * 0.46
        );
        spoke.rotation.x = -a;
        spoke.rotation.z = side * -0.11; // subtle aggressive concave angle
        wheel.add(spoke);
      }
    }

    // Center hub + lug nuts
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.20, rimR * 0.23, 0.04, 14), rimMaterial);
    hub.rotation.z = Math.PI / 2;
    hub.position.x = side * (hw * 0.62);
    wheel.add(hub);
  }

  return wheel;
}

export function createCarRig(custom: CarCustomization, isPlayer: boolean): CarRig {
  const spec = getCarSpec(custom.modelId);
  const rimInfo = RIM_STYLES.find((r) => r.id === custom.rimStyle) ?? RIM_STYLES[0];
  const carbonTex = createCarbonTexture();
  const grilleTex = createGrilleMeshTexture();

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // High-realism automotive clearcoat metallic paint
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(custom.color),
    metalness: custom.finish === 'gloss' ? 0.72 : 0.34,
    roughness: custom.finish === 'gloss' ? 0.14 : 0.48,
    clearcoat: custom.finish === 'gloss' ? 1.0 : 0.16,
    clearcoatRoughness: custom.finish === 'gloss' ? 0.045 : 0.42,
    reflectivity: 1.0,
    envMapIntensity: 1.55,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    color: '#c8ccd4',
    roughness: 0.32,
    metalness: 0.58,
  });

  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: '#101114',
    roughness: 0.14,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#090d14',
    roughness: 0.05,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.86,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    map: grilleTex,
    roughness: 0.65,
    metalness: 0.55,
  });

  const rimMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimInfo.hex),
    metalness: rimInfo.metalness,
    roughness: rimInfo.roughness,
  });

  const tireMaterial = new THREE.MeshStandardMaterial({
    color: '#141416',
    roughness: 0.86,
    metalness: 0.06,
  });

  const caliperMaterial = new THREE.MeshStandardMaterial({
    color: spec.id === 'brutus' ? '#cc2c2c' : '#e08624',
    roughness: 0.3,
    metalness: 0.45,
  });

  // 1. Main sculpted lofted body shell
  const halfW = spec.width * 0.5;
  const bodyGeo = buildLoftedBodyGeometry(getBodyStations(spec.id), spec.length, halfW);
  const mainShell = new THREE.Mesh(bodyGeo, paintMaterial);
  mainShell.castShadow = true;
  mainShell.receiveShadow = true;
  body.add(mainShell);

  // Grounded contact shadow directly underneath car
  const shadowTex = createGlowSpriteTexture('rgba(0,0,0,0.88)', 'rgba(0,0,0,0.48)');
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.width * 1.44, spec.length * 1.24),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // 2. Curved tumblehome cabin glasshouse + painted roof shell + pillars + subtle cockpit interior
  const cabinGeo = buildCabinGeometry(spec.id, halfW);
  const cabinGlass = new THREE.Mesh(cabinGeo, glassMat);
  body.add(cabinGlass);

  // Painted curved roof cap + shark-fin antenna
  const roofY = spec.id === 'voltana' ? 1.135 : spec.id === 'brutus' ? 1.325 : 1.255;
  const roofLen = spec.id === 'voltana' ? 1.12 : spec.id === 'brutus' ? 1.25 : 1.16;
  const roofZ = spec.id === 'voltana' ? 0.06 : spec.id === 'brutus' ? -0.22 : -0.14;
  const roofW = spec.width * 0.52;
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(roofW, 0.055, roofLen),
    spec.id === 'voltana' ? carbonMat : paintMaterial
  );
  roofCap.position.set(0, roofY, roofZ);
  body.add(roofCap);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, 0.16), glossBlackMat);
  fin.position.set(0, roofY + 0.05, roofZ - roofLen * 0.36);
  fin.rotation.x = -0.3;
  body.add(fin);

  // Interior silhouette visible softly through tinted glass (bucket seats + dash + steering wheel)
  const seatMat = new THREE.MeshStandardMaterial({ color: '#1b1b1e', roughness: 0.9 });
  const dashMat = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.85 });
  const seatZ = spec.id === 'voltana' ? -0.02 : -0.22;
  for (const side of [-1, 1]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.1), seatMat);
    seatBack.position.set(side * 0.32, roofY - 0.30, seatZ);
    seatBack.rotation.x = -0.22;
    body.add(seatBack);
  }
  const dash = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.58, 0.16, 0.32), dashMat);
  dash.position.set(0, roofY - 0.38, seatZ + 0.62);
  body.add(dash);

  // Gloss-black side window B-pillar trim & sculpted painted side mirrors
  for (const side of [-1, 1]) {
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.09), glossBlackMat);
    bPillar.position.set(side * (spec.width * 0.34), roofY - 0.18, roofZ + 0.02);
    bPillar.rotation.z = side * 0.42;
    body.add(bPillar);

    // Aerodynamic wing mirrors on stems
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.08), glossBlackMat);
    stem.position.set(side * (spec.width * 0.44), roofY - 0.34, roofZ + 0.58);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.085, 0.13), spec.id === 'voltana' ? carbonMat : paintMaterial);
    housing.position.set(side * (spec.width * 0.51), roofY - 0.31, roofZ + 0.56);
    body.add(stem, housing);
  }

  // 3. Lower aerodynamic carbon kit (front splitter, side skirts, sculpted rear diffuser with vertical fins)
  const skirtY = 0.21;
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, spec.length * 0.56), carbonMat);
    skirt.position.set(side * (halfW * 0.94), skirtY, -0.02);
    body.add(skirt);
  }

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.94, 0.06, 0.46), carbonMat);
  splitter.position.set(0, 0.20, spec.length * 0.465);
  body.add(splitter);

  // Subtle corner canards on front bumper
  for (const side of [-1, 1]) {
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.24), carbonMat);
    canard.position.set(side * (halfW * 0.88), 0.30, spec.length * 0.42);
    canard.rotation.y = side * -0.35;
    canard.rotation.z = side * 0.18;
    body.add(canard);
  }

  // Sculpted rear diffuser panel + 4 vertical aero strakes
  const diffZ = -spec.length * 0.5 - 0.036;
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.78, 0.21, 0.24), carbonMat);
  diffuser.position.set(0, 0.27, diffZ);
  body.add(diffuser);
  for (const fx of [-0.42, -0.14, 0.14, 0.42]) {
    const finMesh = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.28), glossBlackMat);
    finMesh.position.set(fx, 0.24, diffZ - 0.02);
    body.add(finMesh);
  }

  // Rear fascia recessed dark panel (gives gorgeous contrast & frames tail-lights!)
  const fasciaY = spec.id === 'voltana' ? 0.62 : spec.id === 'brutus' ? 0.71 : 0.67;
  const rearFascia = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.84, 0.22, 0.10),
    glossBlackMat
  );
  rearFascia.position.set(0, fasciaY, -spec.length * 0.482);
  body.add(rearFascia);

  // Rear license plate with subtle white overhead glow
  const plateCode = spec.id === 'voltana' ? 'VOLT-R' : spec.id === 'brutus' ? 'V8-707' : 'KAZE-GT';
  const plateMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.13),
    new THREE.MeshBasicMaterial({ map: createPlateTexture(plateCode) })
  );
  plateMesh.position.set(0, fasciaY - 0.18, -spec.length * 0.506);
  plateMesh.rotation.y = Math.PI;
  body.add(plateMesh);

  // Recessed honeycomb front grille + side air vents
  const grilleH = spec.id === 'voltana' ? 0.14 : spec.id === 'brutus' ? 0.24 : 0.19;
  const grilleW = spec.width * 0.56;
  const grilleMesh = new THREE.Mesh(new THREE.PlaneGeometry(grilleW, grilleH), grilleMat);
  grilleMesh.position.set(0, spec.id === 'voltana' ? 0.30 : 0.39, spec.length * 0.504);
  body.add(grilleMesh);

  // 4. Curved widebody fender arch flares & recessed dark wheel wells
  const halfTrack = spec.trackWidth * 0.5;
  const halfWB = spec.wheelBase * 0.5;
  const wellMat = new THREE.MeshBasicMaterial({ color: '#070709' });

  const corners: { x: number; z: number; front: boolean }[] = [
    { x: -halfTrack, z: halfWB, front: true },
    { x: halfTrack, z: halfWB, front: true },
    { x: -halfTrack, z: -halfWB, front: false },
    { x: halfTrack, z: -halfWB, front: false },
  ];

  for (const c of corners) {
    const side = Math.sign(c.x);
    // Dark recessed well cylinder tucked behind tire
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.wheelRadius * 1.12, spec.wheelRadius * 1.12, 0.42, 18),
      wellMat
    );
    well.rotation.z = Math.PI / 2;
    well.position.set(side * (halfW * 0.80), spec.wheelRadius * 1.02, c.z);
    body.add(well);

    // Sculpted painted fender lip arch wrapping top half of wheel
    const archGeo = new THREE.TorusGeometry(spec.wheelRadius * 1.12, 0.055, 8, 22, Math.PI * 1.08);
    archGeo.rotateY(Math.PI / 2);
    const arch = new THREE.Mesh(archGeo, paintMaterial);
    arch.position.set(side * (halfW * 0.96), spec.wheelRadius * 1.0, c.z);
    arch.rotation.x = -0.04;
    body.add(arch);
  }

  // 5. Iconic Model-Specific Rear Light Signatures, Hood Vents, Engines & Wings
  const brakeLightMat = new THREE.MeshBasicMaterial({ color: '#d41c24' });
  const tailGlowTex = createGlowSpriteTexture('rgba(255, 52, 42, 0.88)', 'rgba(220, 24, 28, 0.36)');
  const tailGlowMat = new THREE.SpriteMaterial({
    map: tailGlowTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  if (spec.id === 'voltana') {
    // Visible mid-engine glass bay deck with glowing twin-intake manifold!
    const bayBase = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 1.02), glossBlackMat);
    bayBase.position.set(0, 0.83, -1.06);
    body.add(bayBase);
    const valveMat = new THREE.MeshStandardMaterial({ color: '#cc3b2b', roughness: 0.32, metalness: 0.72 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#c4cad4', roughness: 0.22, metalness: 0.92 });
    for (const side of [-1, 1]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.78), valveMat);
      bank.position.set(side * 0.24, 0.89, -1.06);
      bank.rotation.z = side * -0.25;
      body.add(bank);
      const runner = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.72, 10), chromeMat);
      runner.rotation.x = Math.PI / 2;
      runner.position.set(side * 0.11, 0.93, -1.06);
      body.add(runner);
    }
    // Engine deck louvers
    for (let k = 0; k < 4; k++) {
      const lvr = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.02, 0.07), carbonMat);
      lvr.position.set(0, 0.98 - k * 0.022, -0.78 - k * 0.22);
      lvr.rotation.x = 0.22;
      body.add(lvr);
    }

    // Razor-thin continuous LED blade tail-light signature
    const blade = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.80, 0.045, 0.06), brakeLightMat);
    blade.position.set(0, fasciaY + 0.03, -spec.length * 0.494);
    body.add(blade);
    for (const side of [-1, 1]) {
      const cornerTick = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.06), brakeLightMat);
      cornerTick.position.set(side * (spec.width * 0.31), fasciaY - 0.02, -spec.length * 0.495);
      cornerTick.rotation.z = side * 0.28;
      body.add(cornerTick);

      // Side exotic aero intake blades
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.78), carbonMat);
      intake.position.set(side * (halfW * 0.96), 0.56, -0.34);
      body.add(intake);

      const tg = new THREE.Sprite(tailGlowMat);
      tg.position.set(side * (spec.width * 0.30), fasciaY + 0.01, -spec.length * 0.53);
      tg.scale.set(1.35, 0.55, 1);
      body.add(tg);
    }

    // Aggressive tall swan-neck exotic wing
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 1.02, 0.055, 0.36), carbonMat);
    wingBlade.position.set(0, 1.09, -spec.length * 0.44);
    wingBlade.rotation.x = 0.14;
    body.add(wingBlade);
    for (const side of [-1, 1]) {
      const endp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.44), paintMaterial);
      endp.position.set(side * (spec.width * 0.51), 1.06, -spec.length * 0.44);
      const pyl = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.36, 0.14), carbonMat);
      pyl.position.set(side * 0.42, 0.92, -spec.length * 0.42);
      pyl.rotation.x = -0.18;
      body.add(endp, pyl);
    }
  } else if (spec.id === 'brutus') {
    // Raised power-bulge hood + twin ram-air scoop + satin dual racing stripes
    const bulge = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.11, 1.24), paintMaterial);
    bulge.position.set(0, 0.92, 1.08);
    body.add(bulge);
    const nostrilL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), grilleMat);
    nostrilL.position.set(-0.19, 0.93, 1.71);
    const nostrilR = nostrilL.clone();
    nostrilR.position.x = 0.19;
    body.add(nostrilL, nostrilR);

    // Satin racing stripes across hood, roof, trunk
    for (const sx of [-0.16, 0.16]) {
      const stHood = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.015, 1.48), glossBlackMat);
      stHood.position.set(sx, 0.90, 1.28);
      stHood.rotation.x = 0.04;
      const stRoof = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.015, roofLen), glossBlackMat);
      stRoof.position.set(sx, roofY + 0.032, roofZ);
      const stDeck = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.015, 0.65), glossBlackMat);
      stDeck.position.set(sx, 0.92, -1.86);
      body.add(stHood, stRoof, stDeck);
    }

    // Iconic tri-bar vertical LED tail-lights
    for (const side of [-1, 1]) {
      for (const barOff of [-0.14, 0, 0.14]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.16, 0.06), brakeLightMat);
        bar.position.set(side * (spec.width * 0.30) + barOff, fasciaY, -spec.length * 0.494);
        body.add(bar);
      }
      const tg = new THREE.Sprite(tailGlowMat);
      tg.position.set(side * (spec.width * 0.30), fasciaY, -spec.length * 0.54);
      tg.scale.set(1.25, 0.7, 1);
      body.add(tg);
    }

    // Bold aggressive muscle ducktail lip spoiler
    const duck = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.88, 0.15, 0.22), glossBlackMat);
    duck.position.set(0, 0.95, -spec.length * 0.455);
    duck.rotation.x = 0.38;
    body.add(duck);
  } else {
    // KAZE GT — Iconic JDM quad round ring LED tail-lights + hood extractor vents + street GT wing
    const ringGeo = new THREE.TorusGeometry(0.082, 0.022, 8, 20);
    for (const side of [-1, 1]) {
      for (const xOff of [-0.14, 0.12]) {
        const ring = new THREE.Mesh(ringGeo, brakeLightMat);
        ring.position.set(side * (spec.width * 0.29) + xOff, fasciaY, -spec.length * 0.494);
        body.add(ring);
      }
      const tg = new THREE.Sprite(tailGlowMat);
      tg.position.set(side * (spec.width * 0.29), fasciaY, -spec.length * 0.54);
      tg.scale.set(1.3, 0.72, 1);
      body.add(tg);

      // Hood carbon heat extractor vents
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.52), glossBlackMat);
      vent.position.set(side * 0.36, 0.80, 1.05);
      vent.rotation.x = 0.09;
      body.add(vent);
    }

    // Sculpted JDM GT rear wing
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.92, 0.055, 0.32), carbonMat);
    wingBlade.position.set(0, 1.06, -spec.length * 0.43);
    wingBlade.rotation.x = 0.12;
    body.add(wingBlade);
    for (const side of [-1, 1]) {
      const endp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.21, 0.40), paintMaterial);
      endp.position.set(side * (spec.width * 0.46), 1.03, -spec.length * 0.43);
      const pyl = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.16), carbonMat);
      pyl.position.set(side * 0.46, 0.92, -spec.length * 0.40);
      body.add(endp, pyl);
    }
  }

  // 6. Headlights (sharp LED projectors + soft ground-projected road wash!)
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff5e0' });
  const headGlowTex = createGlowSpriteTexture('rgba(255, 246, 224, 0.95)', 'rgba(255, 212, 148, 0.55)');
  const headGlowMat = new THREE.SpriteMaterial({
    map: headGlowTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const headY = spec.id === 'voltana' ? 0.47 : spec.id === 'brutus' ? 0.63 : 0.56;
  for (const side of [-1, 1]) {
    const hx = side * (spec.width * 0.33);
    if (spec.id === 'brutus') {
      // Classic quad halo angel-eye headlights
      for (const off of [-0.11, 0.11]) {
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 8, 18), headMat);
        halo.position.set(hx + off, headY, spec.length * 0.494);
        body.add(halo);
      }
    } else {
      // Sleek sculpted LED strip + twin projector lenses
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.08), headMat);
      hl.position.set(hx, headY, spec.length * 0.482);
      hl.rotation.y = side * -0.22;
      body.add(hl);
    }

    const sprite = new THREE.Sprite(headGlowMat);
    sprite.position.set(hx, headY, spec.length * 0.54);
    sprite.scale.set(1.35, 0.78, 1);
    body.add(sprite);
  }

  // Soft flat road-projected headlight pools (no harsh 3D cone shells)
  const poolTex = createLightPoolTexture();
  const beamGeo = new THREE.PlaneGeometry(4.8, 16);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 8.2);
  const beamMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    color: '#ffe6bd',
    transparent: true,
    opacity: isPlayer ? 0.42 : 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });

  const createBeam = (x: number): THREE.Mesh => {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(x * 0.65, 0.05, spec.length * 0.46);
    root.add(beam);
    return beam;
  };
  const headlightBeamLeft = createBeam(-spec.width * 0.34);
  const headlightBeamRight = createBeam(spec.width * 0.34);

  let headlightSpot: THREE.SpotLight | null = null;
  if (isPlayer) {
    headlightSpot = new THREE.SpotLight('#ffe4ba', 16, 75, Math.PI * 0.28, 0.72, 1.15);
    headlightSpot.position.set(0, 1.05, spec.length * 0.44);
    const target = new THREE.Object3D();
    target.position.set(0, 0.0, spec.length * 0.44 + 14);
    body.add(target);
    headlightSpot.target = target;
    body.add(headlightSpot);
  }

  // 7. Exhaust tips + animated nitro flame cones
  const exMat = new THREE.MeshStandardMaterial({ color: '#9aa0a8', metalness: 0.96, roughness: 0.22 });
  const nitroFlames = new THREE.Group();
  nitroFlames.visible = false;
  const flameOuterGeo = new THREE.ConeGeometry(0.14, 1.5, 10);
  flameOuterGeo.rotateX(-Math.PI / 2);
  flameOuterGeo.translate(0, 0, -0.75);
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: '#ff9633',
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameInnerGeo = new THREE.ConeGeometry(0.08, 0.95, 8);
  flameInnerGeo.rotateX(-Math.PI / 2);
  flameInnerGeo.translate(0, 0, -0.45);
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: '#fff4d4',
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const exhaustPositions = spec.id === 'voltana' ? [-0.22, -0.07, 0.07, 0.22] : [-0.46, 0.46];
  for (const exX of exhaustPositions) {
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.id === 'voltana' ? 0.055 : 0.078, spec.id === 'voltana' ? 0.062 : 0.086, 0.28, 14),
      exMat
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.set(exX, 0.26, -spec.length * 0.505);
    body.add(tip);
  }
  for (const fx of [-0.44, 0.44]) {
    const fPosX = spec.id === 'voltana' ? fx * 0.42 : fx;
    const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    outer.position.set(fPosX, 0.26, -spec.length * 0.52);
    const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    inner.position.set(fPosX, 0.26, -spec.length * 0.52);
    nitroFlames.add(outer, inner);
  }
  body.add(nitroFlames);

  // 8. Staggered realistic LatheGeometry wheels + concave Y-spokes + brake rotors
  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const rearWheelOffsets: THREE.Vector3[] = [];

  for (const c of corners) {
    const wheelWidth = c.front ? 0.28 : spec.id === 'brutus' ? 0.36 : 0.33;
    const wheel = createRealisticWheel(spec.wheelRadius, wheelWidth, rimMaterial, tireMaterial, caliperMaterial);
    const pivot = new THREE.Group();
    pivot.position.set(c.x, spec.wheelRadius, c.z);
    pivot.add(wheel);
    root.add(pivot);
    wheels.push(wheel);
    if (c.front) {
      frontWheelPivots.push(pivot);
    } else {
      rearWheelOffsets.push(new THREE.Vector3(c.x, 0.05, c.z));
    }
  }

  return {
    root,
    body,
    wheels,
    frontWheelPivots,
    rearWheelOffsets,
    paintMaterial,
    rimMaterial,
    brakeLightMat,
    nitroFlames,
    headlightBeamLeft,
    headlightBeamRight,
    headlightSpot,
    spec,
  };
}

export function applyCarAppearance(rig: CarRig, color: string, finish: 'gloss' | 'matte', rimStyle: RimStyle): void {
  rig.paintMaterial.color.set(color);
  rig.paintMaterial.metalness = finish === 'gloss' ? 0.72 : 0.34;
  rig.paintMaterial.roughness = finish === 'gloss' ? 0.14 : 0.48;
  rig.paintMaterial.clearcoat = finish === 'gloss' ? 1.0 : 0.16;
  rig.paintMaterial.clearcoatRoughness = finish === 'gloss' ? 0.045 : 0.42;
  rig.paintMaterial.needsUpdate = true;

  const r = RIM_STYLES.find((x) => x.id === rimStyle) ?? RIM_STYLES[0];
  rig.rimMaterial.color.set(r.hex);
  rig.rimMaterial.metalness = r.metalness;
  rig.rimMaterial.roughness = r.roughness;
  rig.rimMaterial.needsUpdate = true;
}
