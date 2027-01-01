import * as THREE from 'three';
import {
  COUNTRIES,
  CountryId,
  CountrySpec,
  GraphicsQuality,
  WeatherMode,
  WorldPoi,
} from './worldData';
import { createBuildingFacadeTexture } from './textures';

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  isDirt?: boolean;
}

export interface SpeedBumpZone {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  kind: 'bump' | 'pothole';
}

export interface TrafficLightGroup {
  x: number;
  z: number;
  nsRed: THREE.MeshBasicMaterial;
  nsYellow: THREE.MeshBasicMaterial;
  nsGreen: THREE.MeshBasicMaterial;
  ewRed: THREE.MeshBasicMaterial;
  ewYellow: THREE.MeshBasicMaterial;
  ewGreen: THREE.MeshBasicMaterial;
}

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface OpenWorldRegion {
  country: CountrySpec;
  group: THREE.Group;
  detailGroup: THREE.Group; // toggled off in Low graphics / LOD
  lampMeshes: THREE.MeshBasicMaterial[];
  skyDome: THREE.Mesh;
  rainPoints: THREE.Points;
  roads: RoadSegment[];
  bumps: SpeedBumpZone[];
  trafficLights: TrafficLightGroup[];
  colliders: BuildingCollider[];
  boundsHalf: number;
  getHeight: (x: number, z: number) => number;
  updateDayNight: (hour: number, weather: WeatherMode, quality: GraphicsQuality, dt: number, camPos: THREE.Vector3) => void;
  setLightsIntensity: (sunLight: THREE.DirectionalLight, hemiLight: THREE.HemisphereLight, scene: THREE.Scene, hour: number, weather: WeatherMode) => void;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function makeRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createDayCityRoadTexture(hasDoubleYellow: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#3d4046';
  ctx.fillRect(0, 0, 512, 512);

  const rand = makeRand(919);
  for (let i = 0; i < 16000; i++) {
    const v = 46 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }

  // Subtle tire tracks
  ctx.fillStyle = 'rgba(20,22,26,0.18)';
  ctx.fillRect(108, 0, 72, 512);
  ctx.fillRect(332, 0, 72, 512);

  // White shoulder lines
  ctx.fillStyle = 'rgba(244,242,236,0.88)';
  ctx.fillRect(18, 0, 10, 512);
  ctx.fillRect(484, 0, 10, 512);

  if (hasDoubleYellow) {
    // Classic sunny boulevard double yellow center lines (matching reference Photo 1!)
    ctx.fillStyle = '#e8b93a';
    ctx.fillRect(244, 0, 8, 512);
    ctx.fillRect(260, 0, 8, 512);

    ctx.fillStyle = 'rgba(240,240,236,0.58)';
    for (let y = 0; y < 512; y += 128) {
      ctx.fillRect(132, y + 16, 6, 56);
      ctx.fillRect(374, y + 16, 6, 56);
    }
  } else {
    ctx.fillStyle = 'rgba(242,238,226,0.85)';
    for (let y = 0; y < 512; y += 128) {
      ctx.fillRect(252, y + 16, 8, 64);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createDayBuildingTexture(variant: number, palette: string[]): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  const rand = makeRand(310 + variant * 73);
  const base = palette[variant % palette.length];
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 512);

  const isGlass = variant % 2 === 0;
  const cols = isGlass ? 6 : 5;
  const rows = isGlass ? 16 : 12;
  const cw = 256 / cols;
  const rh = 456 / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cw + 6;
      const y = 10 + r * rh;
      const ww = cw - 12;
      const wh = rh - 8;
      if (isGlass) {
        // Reflective daytime sky-teal glass windows (matching Photo 1!)
        const g = ctx.createLinearGradient(x, y, x + ww, y + wh);
        g.addColorStop(0, '#5a8298');
        g.addColorStop(0.5, '#3b596b');
        g.addColorStop(1, '#263a47');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = rand() < 0.14 ? '#e8d7b2' : '#2f3d48';
      }
      ctx.fillRect(x, y, ww, wh);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, ww, wh);
    }
  }

  // Ground storefront facade
  ctx.fillStyle = '#25262b';
  ctx.fillRect(0, 466, 256, 46);
  ctx.fillStyle = '#5c7e90';
  ctx.fillRect(12, 474, 102, 32);
  ctx.fillRect(142, 474, 102, 32);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPoiSignTexture(label: string, accent: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#15171d';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = '#f8f4ec';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 256, 78);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWorkshopBoardTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#8b6239';
  ctx.fillRect(0, 0, 512, 256);
  // Cork border & posters (inspired by Photo 4!)
  ctx.strokeStyle = '#3d2c1c';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 246);

  const cards = [
    { x: 26, y: 26, w: 110, h: 140, col: '#ece6da' },
    { x: 162, y: 34, w: 130, h: 92, col: '#ded5c5' },
    { x: 320, y: 24, w: 158, h: 108, col: '#e8e0d2' },
    { x: 185, y: 146, w: 180, h: 86, col: '#d4ccc0' },
  ];
  for (const cd of cards) {
    ctx.fillStyle = cd.col;
    ctx.fillRect(cd.x, cd.y, cd.w, cd.h);
    ctx.fillStyle = '#333';
    ctx.fillRect(cd.x + 12, cd.y + 18, cd.w - 24, 10);
    ctx.fillRect(cd.x + 12, cd.y + 38, cd.w - 40, 8);
    ctx.fillRect(cd.x + 12, cd.y + 56, cd.w - 30, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDiamondPlateTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#5c6168';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#8b929c';
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 128; x += 16) {
      ctx.save();
      ctx.translate(x + 8, y + 8);
      ctx.rotate(((x + y) / 16) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
      ctx.fillRect(-5, -2, 10, 4);
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDynamicSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(950, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#2c6db5') },
      uMid: { value: new THREE.Color('#6fa6d8') },
      uHorizon: { value: new THREE.Color('#dce9f2') },
      uSunDir: { value: new THREE.Vector3(0.45, 0.72, -0.45).normalize() },
      uStarAlpha: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform float uStarAlpha;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.25, h));
        col = mix(col, uTop, smoothstep(0.22, 0.88, h));

        // Soft wispy clouds
        if (d.y > 0.04) {
          vec2 cuv = d.xz / (d.y + 0.22) * 2.2;
          float n = noise(cuv) * 0.65 + noise(cuv * 2.3) * 0.35;
          float cloudMask = smoothstep(0.54, 0.82, n) * smoothstep(0.04, 0.25, d.y);
          vec3 cloudCol = mix(uHorizon, vec3(1.0, 0.99, 0.96), 0.72) * (1.0 - uStarAlpha * 0.8);
          col = mix(col, cloudCol, cloudMask * 0.55);
        }

        // Sun / Moon disc & warm glow
        float sunDot = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.92, 0.76) * pow(sunDot, 10.0) * 0.28;
        col += vec3(1.0, 0.98, 0.90) * smoothstep(0.9975, 0.9992, sunDot) * 1.1;

        // Stars at night
        if (uStarAlpha > 0.01 && d.y > 0.08) {
          vec2 cell = floor(d.xz / max(d.y, 0.08) * 145.0);
          float s = hash(cell);
          if (s > 0.992) {
            col += vec3(0.95, 0.94, 0.9) * uStarAlpha * smoothstep(0.08, 0.4, d.y) * 0.75;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Generates an actual realistic furnished 3D interior room (Workshop / Cafe / Apartment)
 * inspired by reference Photo 4 (overhead tube lights, tool cabinets, corkboard, lift bay).
 */
export function buildInteriorRoom(type: 'cafe' | 'apartment' | 'workshop'): THREE.Group {
  const g = new THREE.Group();
  const W = type === 'workshop' ? 18 : 14;
  const D = type === 'workshop' ? 16 : 12;
  const H = type === 'workshop' ? 6.2 : 4.2;

  const floorMat =
    type === 'workshop'
      ? new THREE.MeshStandardMaterial({ color: '#383d44', roughness: 0.72, metalness: 0.15 })
      : type === 'cafe'
        ? new THREE.MeshStandardMaterial({ color: '#5c422c', roughness: 0.65 })
        : new THREE.MeshStandardMaterial({ color: '#7a5d42', roughness: 0.6 });

  const wallMat =
    type === 'workshop'
      ? new THREE.MeshStandardMaterial({ color: '#5c646d', roughness: 0.85 })
      : new THREE.MeshStandardMaterial({ color: '#d9cfc0', roughness: 0.82 });

  const ceilMat = new THREE.MeshStandardMaterial({ color: type === 'workshop' ? '#23262b' : '#e6e0d5', roughness: 0.9 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  g.add(ceil);

  // 4 enclosing walls
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.3), wallMat);
  back.position.set(0, H / 2, -D / 2);
  const front = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.3), wallMat);
  front.position.set(0, H / 2, D / 2);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, D), wallMat);
  left.position.set(-W / 2, H / 2, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, D), wallMat);
  right.position.set(W / 2, H / 2, 0);
  g.add(back, front, left, right);

  // Bright overhead tube lighting
  const tube = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.14, 0.55),
    new THREE.MeshBasicMaterial({ color: '#f5fbff' })
  );
  tube.position.set(0, H - 0.38, 0);
  g.add(tube);

  const roomLight = new THREE.PointLight('#fff4e4', 85, 28, 1.15);
  roomLight.position.set(0, H - 1.0, 0);
  g.add(roomLight);

  if (type === 'workshop') {
    // Photo 4 inspired: hydraulic diamond-plate lift bay, wall cabinets, corkboard, rolling tool cart!
    const plateTex = createDiamondPlateTexture();
    const lift = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.24, 6.2),
      new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.42, metalness: 0.72 })
    );
    lift.position.set(0, 0.12, 0);
    g.add(lift);

    // Wall hanging cabinets
    const woodMat = new THREE.MeshStandardMaterial({ color: '#b59d7e', roughness: 0.75 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.45, metalness: 0.7 });
    for (const cx of [-3.2, 0.2]) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 0.65), metalMat);
      cab.position.set(cx, 3.25, -D / 2 + 0.5);
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.98, 0.06), woodMat);
      door.position.set(cx - 0.58, 3.25, -D / 2 + 0.84);
      g.add(cab, door);
    }

    // Corkboard with posters on back wall
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.7),
      new THREE.MeshBasicMaterial({ map: createWorkshopBoardTexture() })
    );
    board.position.set(4.5, 2.85, -D / 2 + 0.19);
    g.add(board);

    // Workbench & red toolbox drawer
    const bench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 1.1), woodMat);
    bench.position.set(4.2, 0.52, -D / 2 + 0.8);
    const chest = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.12, 0.9),
      new THREE.MeshStandardMaterial({ color: '#a82b2b', roughness: 0.35, metalness: 0.55 })
    );
    chest.position.set(-4.5, 0.56, -D / 2 + 0.8);
    const cart = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.05, 0.85), metalMat);
    cart.position.set(4.8, 0.52, -1.6);
    g.add(bench, chest, cart);

    // Tire stack rack in corner
    const tireMat = new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.88 });
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.14, 10, 20), tireMat);
      t.rotation.x = Math.PI / 2;
      t.position.set(-W / 2 + 1.1, 0.2 + i * 0.28, -D / 2 + 1.4);
      g.add(t);
    }
  } else if (type === 'cafe') {
    // Cozy cafe counter, glowing espresso machine, dining tables & chairs
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 1.05, 1.2),
      new THREE.MeshStandardMaterial({ color: '#3b2c20', roughness: 0.65 })
    );
    counter.position.set(0, 0.52, -D / 2 + 1.8);
    g.add(counter);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.0),
      new THREE.MeshBasicMaterial({ map: createPoiSignTexture('APEX CAFE', '#f0a43b') })
    );
    sign.position.set(0, 2.9, -D / 2 + 0.2);
    g.add(sign);

    const tableMat = new THREE.MeshStandardMaterial({ color: '#694e36', roughness: 0.6 });
    for (const tx of [-3.4, 3.4]) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 16), tableMat);
      top.position.set(tx, 0.78, 1.2);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.76, 8), tableMat);
      leg.position.set(tx, 0.38, 1.2);
      g.add(top, leg);
    }
  } else {
    // Modern apartment / hotel bedroom interior with bed, sofa, rug, TV wall
    const bedFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.55, 2.8),
      new THREE.MeshStandardMaterial({ color: '#3a3028', roughness: 0.75 })
    );
    bedFrame.position.set(-3.2, 0.27, -2.5);
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(2.25, 0.28, 2.65),
      new THREE.MeshStandardMaterial({ color: '#ebe6dc', roughness: 0.85 })
    );
    mattress.position.set(-3.2, 0.66, -2.5);
    const sofa = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.82, 1.05),
      new THREE.MeshStandardMaterial({ color: '#3e5366', roughness: 0.82 })
    );
    sofa.position.set(2.8, 0.41, -1.8);
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 2.8),
      new THREE.MeshStandardMaterial({ color: '#8f6b47', roughness: 0.95 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(2.8, 0.02, -0.4);
    const tv = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.35, 0.08),
      new THREE.MeshBasicMaterial({ color: '#10141c' })
    );
    tv.position.set(2.8, 1.9, -D / 2 + 0.25);
    g.add(bedFrame, mattress, sofa, rug, tv);
  }

  return g;
}

export function buildOpenWorldRegion(countryId: CountryId): OpenWorldRegion {
  const country = COUNTRIES[countryId];
  const group = new THREE.Group();
  const detailGroup = new THREE.Group();
  group.add(detailGroup);

  const boundsHalf = 410;
  const lampMeshes: THREE.MeshBasicMaterial[] = [];
  const bumps: SpeedBumpZone[] = [];
  const trafficLights: TrafficLightGroup[] = [];
  const colliders: BuildingCollider[] = [];
  const rand = makeRand(countryId === 'aurelia' ? 101 : countryId === 'daharia' ? 202 : 303);

  // Road network layout connecting City, Village, Port/Landmark, Airport, and both International Borders!
  const roads: RoadSegment[] = [
    // Main North-South Grand Boulevard (passes through city center all the way to Nordval border!)
    { x1: 0, z1: -375, x2: 0, z2: 260, width: 20 },
    // Main East-West Avenue
    { x1: -280, z1: 0, x2: 280, z2: 0, width: 18 },
    // City Ring Roads
    { x1: -140, z1: -140, x2: 140, z2: -140, width: 14 },
    { x1: -140, z1: 110, x2: 140, z2: 110, width: 14 },
    { x1: -140, z1: -140, x2: -140, z2: 110, width: 14 },
    { x1: 140, z1: -140, x2: 140, z2: 110, width: 14 },
    // Highway to Airport (NE)
    { x1: 140, z1: -140, x2: 265, z2: -245, width: 14 },
    // Highway to Port / Dunes / Frost Peak (NW)
    { x1: -140, z1: -140, x2: -250, z2: -225, width: 13 },
    // International Border Highway (SE)
    { x1: 140, z1: 110, x2: 360, z2: 165, width: 15 },
    // Scenic Village Dirt Road (SW)
    { x1: -140, z1: 110, x2: -255, z2: 220, width: 11, isDirt: true },
  ];

  // Terrain height function — gentle rolling outer hills, majestic peaks in Nordval, golden dunes in Daharia, flat city core!
  const getHeight = (x: number, z: number): number => {
    const distCenter = Math.hypot(x, z);
    if (distCenter < 185) return 0; // Keep urban core flat & smooth for driving

    // Keep road corridors gently leveled
    const nearAirport = Math.hypot(x - 265, z + 245) < 62;
    const nearVillage = Math.hypot(x + 250, z - 218) < 48;
    const nearPort = Math.hypot(x + 248, z + 228) < 55;
    if (nearAirport || nearVillage || nearPort) return 0;

    if (countryId === 'nordval') {
      // Dramatic mountain gorge & towering alpine peaks around edges (Photo 2!)
      const ridge = Math.max(0, (distCenter - 260) / 140);
      return (Math.sin(x * 0.022) * Math.cos(z * 0.022) * 14 + 18) * ridge * ridge;
    }
    if (countryId === 'daharia') {
      // Golden desert sand dunes (Photo 3!)
      const duneMask = THREE.MathUtils.clamp((distCenter - 210) / 90, 0, 1);
      return (Math.sin(x * 0.025 + z * 0.015) * 6.5 + Math.cos(z * 0.035) * 4.5 + 3.5) * duneMask;
    }
    // Aurelia coastal hills (keeps SW/NW ocean side low)
    const hillMask = THREE.MathUtils.clamp((distCenter - 275) / 120, 0, 1);
    if (x < -210 && z < -180) return -0.6; // harbor water basin
    return Math.max(0, Math.sin(x * 0.018) * Math.cos(z * 0.018) * 16) * hillMask;
  };

  // 1. Sky Dome
  const skyDome = createDynamicSkyDome();
  group.add(skyDome);

  // 2. Sculpted Terrain Mesh (with snow-capped peaks for Nordval!)
  const terrainGeo = new THREE.PlaneGeometry(1180, 1180, 72, 72);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors: number[] = [];
  const baseCol = new THREE.Color(country.groundColor);
  const rockCol = new THREE.Color(countryId === 'daharia' ? '#c2995d' : '#4a524d');
  const snowCol = new THREE.Color('#dfe6ed');

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = getHeight(vx, vz) - 0.12;
    posAttr.setY(i, vy);

    const c = baseCol.clone();
    if (countryId === 'nordval') {
      if (vy > 22) c.lerp(snowCol, THREE.MathUtils.clamp((vy - 22) / 16, 0, 0.92));
      else if (vy > 8) c.lerp(rockCol, THREE.MathUtils.clamp((vy - 8) / 14, 0, 0.72));
    } else if (countryId === 'daharia') {
      c.lerp(rockCol, THREE.MathUtils.clamp(vy / 12, 0, 0.5));
    }
    colors.push(c.r, c.g, c.b);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Water bodies (Coastal Harbor for Aurelia, Oasis Pond for Daharia, Alpine Gorge River for Nordval!)
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: country.waterColor,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.86,
  });
  if (countryId === 'aurelia') {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(520, 420), waterMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(-410, -0.35, -340);
    group.add(sea);
  } else if (countryId === 'daharia') {
    const oasis = new THREE.Mesh(new THREE.CircleGeometry(36, 24), waterMat);
    oasis.rotation.x = -Math.PI / 2;
    oasis.position.set(-220, 0.04, 185);
    group.add(oasis);
  } else {
    // Deep mountain river under viaduct bridge!
    const river = new THREE.Mesh(new THREE.PlaneGeometry(80, 900), waterMat);
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, -1.8, -245);
    river.rotation.z = Math.PI / 2;
    group.add(river);
  }

  // Nordval Signature Hero Landmark: High Concrete Highway Viaduct Bridge (Photo 2!)
  if (countryId === 'nordval') {
    const bridgeMat = new THREE.MeshStandardMaterial({ color: '#7d8288', roughness: 0.82 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(20, 1.4, 128), bridgeMat);
    deck.position.set(0, -0.58, -245);
    group.add(deck);
    for (const pz of [-290, -245, -200]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(4.5, 18, 3.2), bridgeMat);
      pier.position.set(0, -9.5, pz);
      group.add(pier);
    }
    // Bridge side guardrails
    const railMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.5, metalness: 0.7 });
    for (const rx of [-9.4, 9.4]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.25, 128), railMat);
      rail.position.set(rx, 0.68, -245);
      group.add(rail);
    }
  }

  // 3. Roads + Red Curbs + Green Grass Strips (matching Photo 1!)
  const dblYellowTex = createDayCityRoadTexture(true);
  const singleRoadTex = createDayCityRoadTexture(false);
  const dirtMat = new THREE.MeshStandardMaterial({ color: country.dirtColor, roughness: 0.96 });
  const redCurbMat = new THREE.MeshStandardMaterial({ color: '#bf4444', roughness: 0.72 });
  const grassStripMat = new THREE.MeshStandardMaterial({ color: countryId === 'daharia' ? '#b8945e' : '#4a7a42', roughness: 0.9 });

  roads.forEach((seg, idx) => {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const cx = (seg.x1 + seg.x2) * 0.5;
    const cz = (seg.z1 + seg.z2) * 0.5;

    let mat: THREE.Material;
    if (seg.isDirt) {
      mat = dirtMat;
    } else {
      const tex = (idx < 2 ? dblYellowTex : singleRoadTex).clone();
      tex.needsUpdate = true;
      tex.repeat.set(1, Math.max(1, len / 34));
      mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.84, metalness: 0.05 });
    }

    const rGeo = new THREE.PlaneGeometry(seg.width, len);
    rGeo.rotateX(-Math.PI / 2);
    const rMesh = new THREE.Mesh(rGeo, mat);
    rMesh.position.set(cx, 0.04, cz);
    rMesh.rotation.y = angle;
    rMesh.receiveShadow = true;
    group.add(rMesh);

    // Side red curbs & green sidewalk strips on main downtown avenues!
    if (!seg.isDirt && idx < 2 && countryId === 'aurelia') {
      for (const side of [-1, 1]) {
        const perpX = Math.cos(angle) * side;
        const perpZ = -Math.sin(angle) * side;
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, len), redCurbMat);
        curb.position.set(cx + perpX * (seg.width * 0.5 + 0.28), 0.09, cz + perpZ * (seg.width * 0.5 + 0.28));
        curb.rotation.y = angle;
        group.add(curb);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, len), grassStripMat);
        strip.position.set(cx + perpX * (seg.width * 0.5 + 1.85), 0.07, cz + perpZ * (seg.width * 0.5 + 1.85));
        strip.rotation.y = angle;
        group.add(strip);
      }
    }
  });

  // Dramatic Highway Tunnel on the northern boulevard in Aurelia & Daharia
  if (countryId !== 'nordval') {
    const tunnelMat = new THREE.MeshStandardMaterial({ color: '#45484f', roughness: 0.8 });
    const tunnelLen = 58;
    const tz = -255;
    for (const sx of [-11.4, 11.4]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 8.2, tunnelLen), tunnelMat);
      wall.position.set(sx, 4.1, tz);
      group.add(wall);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(25.2, 2.2, tunnelLen), tunnelMat);
    roof.position.set(0, 8.8, tz);
    group.add(roof);
    const tLampMat = new THREE.MeshBasicMaterial({ color: '#ffd994' });
    lampMeshes.push(tLampMat);
    for (let z = tz - 22; z <= tz + 22; z += 14) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(8, 0.22, 0.8), tLampMat);
      tl.position.set(0, 7.6, z);
      group.add(tl);
    }
  }

  // 4. Street Obstacles: Speed Bumps, Potholes & Construction Roadworks!
  const bumpMat = new THREE.MeshStandardMaterial({ color: '#e5b232', roughness: 0.72 });
  const holeMat = new THREE.MeshBasicMaterial({ color: '#1b1c1f' });
  const bumpCoords = [
    { x: 0, z: 72, w: 18, d: 2.2 },
    { x: 0, z: -78, w: 18, d: 2.2 },
    { x: -78, z: 0, w: 2.2, d: 16 },
    { x: 78, z: 0, w: 2.2, d: 16 },
  ];
  for (const b of bumpCoords) {
    const bm = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.22, b.d), bumpMat);
    bm.position.set(b.x, 0.1, b.z);
    group.add(bm);
    bumps.push({ x: b.x, z: b.z, halfW: b.w * 0.5, halfD: b.d * 0.5, kind: 'bump' });
  }
  for (const p of [{ x: 3.8, z: -38 }, { x: -4.2, z: 146 }, { x: 45, z: 4.1 }]) {
    const hm = new THREE.Mesh(new THREE.CircleGeometry(1.5, 10), holeMat);
    hm.rotation.x = -Math.PI / 2;
    hm.position.set(p.x, 0.055, p.z);
    detailGroup.add(hm);
    bumps.push({ x: p.x, z: p.z, halfW: 1.5, halfD: 1.5, kind: 'pothole' });
  }

  // Construction Roadworks zone (orange cones & striped barrier on outer lane)
  const coneMat = new THREE.MeshStandardMaterial({ color: '#f06724', roughness: 0.6 });
  const barMat = new THREE.MeshStandardMaterial({ color: '#f5b041', roughness: 0.6 });
  for (let i = 0; i < 4; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 8), coneMat);
    cone.position.set(6.2, 0.44, -18 - i * 3.8);
    detailGroup.add(cone);
  }
  const barrier = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.0, 0.55), barMat);
  barrier.position.set(6.2, 0.5, -34);
  detailGroup.add(barrier);

  // 5. Working Traffic Lights at main intersections!
  const poleMat = new THREE.MeshStandardMaterial({ color: '#2b2e35', roughness: 0.5, metalness: 0.7 });
  for (const ix of [{ x: 0, z: 0 }, { x: 0, z: -140 }, { x: 0, z: 110 }]) {
    const nsRed = new THREE.MeshBasicMaterial({ color: '#ff2e2e' });
    const nsYellow = new THREE.MeshBasicMaterial({ color: '#423611' });
    const nsGreen = new THREE.MeshBasicMaterial({ color: '#0d4020' });
    const ewRed = new THREE.MeshBasicMaterial({ color: '#421111' });
    const ewYellow = new THREE.MeshBasicMaterial({ color: '#423611' });
    const ewGreen = new THREE.MeshBasicMaterial({ color: '#2ee868' });

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6), poleMat);
    pole.position.set(ix.x + 11.2, 3.1, ix.z + 10.2);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.16, 0.16), poleMat);
    arm.position.set(ix.x + 8.6, 5.9, ix.z + 10.2);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.25, 0.42), poleMat);
    box.position.set(ix.x + 6.4, 5.4, ix.z + 10.2);
    group.add(pole, arm, box);

    [nsRed, nsYellow, nsGreen].forEach((m, k) => {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), m);
      lamp.position.set(ix.x + 6.4, 5.78 - k * 0.36, ix.z + 10.44);
      group.add(lamp);
    });
    trafficLights.push({ x: ix.x, z: ix.z, nsRed, nsYellow, nsGreen, ewRed, ewYellow, ewGreen });
  }

  // 6. Streetlamps lining the main boulevard
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe5ad' });
  lampMeshes.push(bulbMat);
  for (let z = -220; z <= 220; z += 42) {
    if (Math.abs(z) < 16) continue;
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 7.6, 6), poleMat);
      p.position.set(side * 12.6, 3.8, z);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.32), bulbMat);
      bulb.position.set(side * 11.4, 7.55, z);
      detailGroup.add(p, bulb);
    }
  }

  // 7. Rich City Architecture (Skyscrapers, Apartments, Landmarks, Mud-brick Village!)
  const dayBuildingMats = [0, 1, 2, 3, 4].map((v) => {
    const tex = createDayBuildingTexture(v, country.buildingPalette);
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.25 });
  });
  const nightWindowMats = [0, 1, 2].map((v) => createBuildingFacadeTexture(v));
  void nightWindowMats;

  const isNearAnyRoad = (x: number, z: number, pad: number) => {
    for (const r of roads) {
      const vx = r.x2 - r.x1;
      const vz = r.z2 - r.z1;
      const lenSq = vx * vx + vz * vz;
      const t = lenSq > 0 ? THREE.MathUtils.clamp(((x - r.x1) * vx + (z - r.z1) * vz) / lenSq, 0, 1) : 0;
      const px = r.x1 + vx * t;
      const pz = r.z1 + vz * t;
      if (Math.hypot(x - px, z - pz) < r.width * 0.5 + pad) return true;
    }
    return false;
  };

  // Downtown skyline & apartment blocks
  const blockSlots = [
    { x: -34, z: -60 }, { x: 34, z: -60 }, { x: -34, z: 48 }, { x: 34, z: 48 },
    { x: -94, z: -72 }, { x: 94, z: -72 }, { x: -98, z: 40 }, { x: 98, z: 40 },
    { x: -46, z: -182 }, { x: 46, z: -182 }, { x: -184, z: -55 }, { x: 184, z: -55 },
    { x: -184, z: 45 }, { x: 184, z: 45 }, { x: -64, z: 168 }, { x: 64, z: 168 },
    { x: -34, z: -110 }, { x: 34, z: -110 }, { x: -92, z: -26 }, { x: 92, z: -26 },
  ];

  for (const slot of blockSlots) {
    if (isNearAnyRoad(slot.x, slot.z, 11)) continue;
    const w = 18 + rand() * 14;
    const d = 16 + rand() * 14;
    const isDowntown = Math.hypot(slot.x, slot.z) < 95;
    const h = countryId === 'nordval' ? 14 + rand() * 24 : isDowntown ? 32 + rand() * 52 : 16 + rand() * 24;
    const mat = dayBuildingMats[Math.floor(rand() * dayBuildingMats.length)];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(slot.x, h * 0.5, slot.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Register solid collision box (slightly inset for clean glancing slides)
    colliders.push({
      minX: slot.x - w * 0.5,
      maxX: slot.x + w * 0.5,
      minZ: slot.z - d * 0.5,
      maxZ: slot.z + d * 0.5,
    });
  }

  // 8. Interactive Landmarks & POIs (Gas Station, Workshop, Cafe, Hotel, Hospital, Police, Airport, Port, Borders!)
  const addPoiLandmark = (poi: WorldPoi) => {
    const pg = new THREE.Group();
    pg.position.set(poi.x, 0, poi.z);

    if (poi.type === 'gas') {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.9, 11), new THREE.MeshStandardMaterial({ color: '#e6e2da', roughness: 0.4 }));
      canopy.position.set(0, 5.4, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.5, 11.2), new THREE.MeshBasicMaterial({ color: '#e85d24' }));
      stripe.position.set(0, 5.8, 0);
      for (const px of [-6.5, 6.5]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.2, 0.6), new THREE.MeshStandardMaterial({ color: '#dad6ce' }));
        pillar.position.set(px, 2.6, 0);
        pg.add(pillar);
      }
      for (const kx of [-2.4, 2.4]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 0.65), new THREE.MeshStandardMaterial({ color: '#d44828' }));
        pump.position.set(kx, 1.0, 0);
        pg.add(pump);
      }
      pg.add(canopy, stripe);
    } else if (poi.type === 'workshop' || poi.type === 'cafe' || poi.type === 'hotel' || poi.type === 'property') {
      const bw = poi.type === 'hotel' ? 18 : 13;
      const bd = 11;
      const bh = poi.type === 'hotel' ? 16 : 6.4;
      const col = poi.type === 'workshop' ? '#3d4550' : poi.type === 'cafe' ? '#7a5234' : poi.type === 'property' ? '#c9bfa8' : '#586470';
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 }));
      b.position.set(0, bh / 2, -5.5);
      pg.add(b);
      const door = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 0.2), new THREE.MeshBasicMaterial({ color: '#f2b857' }));
      door.position.set(0, 1.6, 0.08);
      pg.add(door);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(8.5, 2.1),
        new THREE.MeshBasicMaterial({ map: createPoiSignTexture(poi.nameEn.toUpperCase(), country.accentColor) })
      );
      sign.position.set(0, bh + 1.2, 0.2);
      pg.add(sign);
    } else if (poi.type === 'airport') {
      // Runway + control tower + parked jet silhouette!
      const runway = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 120),
        new THREE.MeshStandardMaterial({ color: '#2b2d33', roughness: 0.85 })
      );
      runway.rotation.x = -Math.PI / 2;
      runway.position.set(22, 0.06, -15);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.2, 24, 8), new THREE.MeshStandardMaterial({ color: '#dad6ce', roughness: 0.5 }));
      tower.position.set(-16, 12, -10);
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 4.2, 4.5, 8), new THREE.MeshStandardMaterial({ color: '#395569', roughness: 0.2, metalness: 0.6 }));
      cab.position.set(-16, 25.5, -10);
      const term = new THREE.Mesh(new THREE.BoxGeometry(24, 7.5, 16), new THREE.MeshStandardMaterial({ color: '#d8dee4', roughness: 0.45 }));
      term.position.set(-10, 3.75, 18);
      // Parked jet
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 18, 12), new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.25 }));
      fuse.rotation.x = Math.PI / 2;
      fuse.position.set(22, 2.6, -24);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(19, 0.35, 3.8), new THREE.MeshStandardMaterial({ color: '#e2e5e9', roughness: 0.3 }));
      wing.position.set(22, 2.4, -22);
      pg.add(runway, tower, cab, term, fuse, wing);
    } else if (poi.type === 'port') {
      // Harbor shipping containers & gantry crane!
      const cols = ['#b8322a', '#2c648a', '#d48d28', '#2a7858'];
      for (let i = 0; i < 6; i++) {
        const cont = new THREE.Mesh(
          new THREE.BoxGeometry(2.8, 2.8, 8.5),
          new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.6 })
        );
        cont.position.set(-8 + (i % 3) * 4.2, 1.4 + Math.floor(i / 3) * 2.8, -8);
        pg.add(cont);
      }
      const crane = new THREE.Mesh(new THREE.BoxGeometry(2.2, 22, 2.2), new THREE.MeshStandardMaterial({ color: '#d99329', roughness: 0.5 }));
      crane.position.set(-18, 11, -12);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(28, 1.8, 2.2), new THREE.MeshStandardMaterial({ color: '#d99329', roughness: 0.5 }));
      boom.position.set(-12, 21.5, -12);
      pg.add(crane, boom);
    } else if (poi.type === 'border') {
      // Grand International Border Gate Arch!
      const mat = new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.4, metalness: 0.7 });
      for (const sx of [-11, 11]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.5, 2.2), mat);
        pil.position.set(sx, 4.25, 0);
        pg.add(pil);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(25, 2.6, 2.8), mat);
      beam.position.set(0, 8.2, 0);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 2.4),
        new THREE.MeshBasicMaterial({ map: createPoiSignTexture(`BORDER → ${(poi.targetCountry ?? '').toUpperCase()}`, '#f5b041'), side: THREE.DoubleSide })
      );
      sign.position.set(0, 8.2, 1.48);
      pg.add(beam, sign);
    } else if (poi.type === 'hospital' || poi.type === 'police' || poi.type === 'mall' || poi.type === 'school') {
      const col = poi.type === 'hospital' ? '#e8e6e1' : poi.type === 'police' ? '#2c4159' : poi.type === 'mall' ? '#d4c3aa' : '#9c6644';
      const b = new THREE.Mesh(new THREE.BoxGeometry(22, 12, 16), new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }));
      b.position.set(0, 6, 0);
      pg.add(b);
      if (poi.type === 'hospital') {
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4.2, 0.3), new THREE.MeshBasicMaterial({ color: '#d42c2f' }));
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 0.3), new THREE.MeshBasicMaterial({ color: '#d42c2f' }));
        c1.position.set(0, 8, 8.15);
        c2.position.set(0, 8, 8.15);
        pg.add(c1, c2);
      }
    } else if (poi.type === 'village') {
      // Photo 3 inspired warm mud-brick / stone village houses!
      const hCols = countryId === 'daharia' ? ['#c4a478', '#b08f62', '#d4b88c'] : countryId === 'nordval' ? ['#6b523e', '#523e2e', '#78624f'] : ['#d9cbb6', '#c2b29a', '#a89f91'];
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2;
        const rad = 18 + (i % 3) * 8;
        const w = 6 + (i % 3) * 2;
        const h = 4.2 + (i % 2) * 3.2;
        const house = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, w),
          new THREE.MeshStandardMaterial({ color: hCols[i % hCols.length], roughness: 0.9 })
        );
        house.position.set(Math.cos(ang) * rad, h * 0.5, Math.sin(ang) * rad);
        pg.add(house);
      }
    } else if (poi.type === 'parking') {
      const lot = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), new THREE.MeshStandardMaterial({ color: '#2b2d32', roughness: 0.85 }));
      lot.rotation.x = -Math.PI / 2;
      lot.position.y = 0.05;
      pg.add(lot);
      const lineMat = new THREE.MeshBasicMaterial({ color: '#f0f0e8' });
      for (let x = -9; x <= 9; x += 4.5) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 6), lineMat);
        l.rotation.x = -Math.PI / 2;
        l.position.set(x, 0.07, -4);
        pg.add(l);
      }
    }

    // Soft glowing floating beacon ring at interactive POIs (subtle & legible!)
    if (['gas', 'workshop', 'cafe', 'hotel', 'property', 'airport', 'border', 'landmark'].includes(poi.type)) {
      const ringCol =
        poi.type === 'gas' ? '#ff7c33' :
        poi.type === 'workshop' ? '#4ea8de' :
        poi.type === 'border' ? '#f5b041' :
        poi.type === 'airport' ? '#6be8c4' : '#f2c15c';
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(poi.radius * 0.42, poi.radius * 0.48, 28),
        new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.12, poi.type === 'workshop' || poi.type === 'cafe' || poi.type === 'hotel' || poi.type === 'property' ? 5.5 : 0);
      pg.add(ring);
    }

    group.add(pg);
  };

  for (const poi of country.pois) addPoiLandmark(poi);

  // 9. Biome Trees via InstancedMesh (Cypress trees in Aurelia, Palms in Daharia, Dense Alpine Pines in Nordval!)
  const treeCount = countryId === 'nordval' ? 240 : 120;
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, countryId === 'daharia' ? 7.5 : 4.2, 6);
  const crownGeo =
    countryId === 'nordval'
      ? new THREE.ConeGeometry(3.2, 9.5, 7)
      : countryId === 'aurelia'
        ? new THREE.ConeGeometry(1.7, 7.5, 7)
        : new THREE.DodecahedronGeometry(2.6, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#59422f', roughness: 0.92 });
  const crownMat = new THREE.MeshStandardMaterial({
    color: countryId === 'daharia' ? '#467038' : countryId === 'nordval' ? '#23452b' : '#355c32',
    roughness: 0.85,
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  const dummy = new THREE.Object3D();
  let placed = 0;

  for (let i = 0; i < treeCount * 3 && placed < treeCount; i++) {
    const x = (rand() - 0.5) * 760;
    const z = (rand() - 0.5) * 760;
    if (countryId === 'daharia') {
      // Cluster palm trees gracefully around Oasis Village!
      if (Math.hypot(x + 235, z - 205) > 95 && rand() < 0.82) continue;
    }
    if (isNearAnyRoad(x, z, 6.5)) continue;
    if (Math.hypot(x, z) < 52) continue;
    const y = getHeight(x, z);
    if (y > 24) continue;
    const sc = 0.78 + rand() * 0.55;

    dummy.position.set(x, y + (countryId === 'daharia' ? 3.5 : 2.0) * sc, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, y + (countryId === 'daharia' ? 7.6 : 6.2) * sc, z);
    if (countryId === 'daharia') dummy.scale.set(sc * 1.45, sc * 0.42, sc * 1.45);
    dummy.updateMatrix();
    crowns.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  trunks.count = placed;
  crowns.count = placed;
  detailGroup.add(trunks, crowns);

  // 10. Dynamic Rain / Storm Particle System
  const rainCount = 950;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 90;
    rainPos[i * 3 + 1] = Math.random() * 40;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ color: '#c4d8e8', size: 0.35, transparent: true, opacity: 0.65 });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  group.add(rainPoints);

  // Dynamic Day/Night sky + lighting controller
  const setLightsIntensity = (
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    scene: THREE.Scene,
    hour: number,
    weather: WeatherMode
  ) => {
    const u = (skyDome.material as THREE.ShaderMaterial).uniforms;
    const sunAngle = ((hour - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle); // +1 noon, 0 sunrise/sunset, -1 midnight
    const sunDir = new THREE.Vector3(Math.cos(sunAngle) * 0.72, Math.max(0.08, sunElev), -0.45).normalize();
    u.uSunDir.value.copy(sunDir);

    const stormDim = weather === 'storm' ? 0.42 : weather === 'rain' ? 0.65 : weather === 'fog' ? 0.78 : 1.0;

    if (sunElev > 0.25) {
      // Bright crisp sunny day (matching Photos 1, 2, 3!)
      u.uTop.value.set(weather === 'storm' ? '#36414f' : '#2d72b8');
      u.uMid.value.set(weather === 'storm' ? '#586675' : '#73aad9');
      u.uHorizon.value.set(countryId === 'daharia' ? '#edd1a8' : '#dce8f2');
      u.uStarAlpha.value = 0;
      sunLight.color.set('#fff6e5');
      sunLight.intensity = 2.4 * stormDim;
      hemiLight.color.set('#b8d4f0');
      hemiLight.groundColor.set(countryId === 'daharia' ? '#b89462' : '#586154');
      hemiLight.intensity = 1.25 * stormDim;
      scene.fog = new THREE.FogExp2(
        country.fogColorDay,
        weather === 'fog' ? 0.0068 : weather === 'storm' ? 0.0046 : weather === 'rain' ? 0.0032 : 0.0014
      );
      scene.background = new THREE.Color(country.fogColorDay);
    } else if (sunElev > -0.12) {
      // Dramatic warm golden sunrise / sunset
      u.uTop.value.set('#283459');
      u.uMid.value.set('#a85d44');
      u.uHorizon.value.set('#f2aa5c');
      u.uStarAlpha.value = 0.25;
      sunLight.color.set('#ffae62');
      sunLight.intensity = 1.55 * stormDim;
      hemiLight.color.set('#e8a878');
      hemiLight.groundColor.set('#3d2c22');
      hemiLight.intensity = 0.92;
      scene.fog = new THREE.FogExp2('#6a4530', weather === 'fog' ? 0.007 : 0.0022);
      scene.background = new THREE.Color('#6a4530');
    } else {
      // Starry night with warm streetlamps glowing ON!
      u.uTop.value.set('#080d1a');
      u.uMid.value.set('#141928');
      u.uHorizon.value.set('#3c2b1f');
      u.uStarAlpha.value = weather === 'storm' || weather === 'rain' ? 0.0 : 0.9;
      sunLight.color.set('#b8cde8');
      sunLight.intensity = 0.65;
      hemiLight.color.set('#445675');
      hemiLight.groundColor.set('#332418');
      hemiLight.intensity = 0.68;
      scene.fog = new THREE.FogExp2(country.fogColorNight, weather === 'fog' ? 0.0075 : 0.0026);
      scene.background = new THREE.Color(country.fogColorNight);
    }

    sunLight.position.copy(sunDir).multiplyScalar(220);

    // Toggle glowing streetlamps on at dusk/night
    const lampsOn = sunElev < 0.08;
    for (const lm of lampMeshes) {
      lm.color.set(lampsOn ? '#ffd485' : '#b8bec4');
    }
  };

  const updateDayNight = (hour: number, weather: WeatherMode, quality: GraphicsQuality, dt: number, camPos: THREE.Vector3) => {
    void hour;
    skyDome.position.copy(camPos);
    detailGroup.visible = quality !== 'low';

    const showRain = weather === 'rain' || weather === 'storm';
    rainPoints.visible = showRain;
    if (showRain) {
      rainPoints.position.set(camPos.x, 0, camPos.z);
      const arr = rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      const spd = weather === 'storm' ? 42 : 28;
      for (let i = 0; i < arr.count; i++) {
        let y = arr.getY(i) - spd * dt;
        if (y < 0) y = 40;
        arr.setY(i, y);
      }
      arr.needsUpdate = true;
    }
  };

  const dispose = () => {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
    });
  };

  return {
    country,
    group,
    detailGroup,
    lampMeshes,
    skyDome,
    rainPoints,
    roads,
    bumps,
    trafficLights,
    colliders,
    boundsHalf,
    getHeight,
    updateDayNight,
    setLightsIntensity,
    dispose,
  };
}
