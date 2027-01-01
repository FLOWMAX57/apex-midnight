import * as THREE from 'three';
import { createCarRig } from './car';
import { CharacterProfile, getOpenWorldVehicleSpec, OpenWorldVehicleSpec, VehicleId } from './worldData';
import { createGlowSpriteTexture, createLightPoolTexture } from './textures';

export interface OpenWorldVehicleRig {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Group[];
  paintMaterial: THREE.MeshPhysicalMaterial;
  brakeLightMat: THREE.MeshBasicMaterial;
  headlightBeam: THREE.Mesh;
  headlightSpot: THREE.SpotLight | null;
  sirenLeft?: THREE.MeshBasicMaterial;
  sirenRight?: THREE.MeshBasicMaterial;
  spec: OpenWorldVehicleSpec;
}

function makeSimpleWheel(radius: number, width: number, isSpoke = false): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.88, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#bfc6d0', roughness: 0.28, metalness: 0.85 });

  if (isSpoke) {
    // Slim bicycle/motorcycle wheel with torus tire + spokes
    const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, width * 0.45, 8, 22), tireMat);
    torus.rotation.y = Math.PI / 2;
    g.add(torus);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, radius * 1.9, 0.02), rimMat);
      sp.rotation.x = (i / 6) * Math.PI;
      g.add(sp);
    }
  } else {
    const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
    tireGeo.rotateZ(Math.PI / 2);
    g.add(new THREE.Mesh(tireGeo, tireMat));

    const rimGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 14);
    rimGeo.rotateZ(Math.PI / 2);
    g.add(new THREE.Mesh(rimGeo, rimMat));

    const barGeo = new THREE.BoxGeometry(width + 0.035, radius * 1.08, radius * 0.14);
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(barGeo, rimMat);
      bar.rotation.x = (i / 3) * Math.PI;
      g.add(bar);
    }
  }
  return g;
}

export function createOpenWorldVehicleRig(
  vehicleId: VehicleId,
  colorHex: string | undefined,
  isPlayer: boolean
): OpenWorldVehicleRig {
  const spec = getOpenWorldVehicleSpec(vehicleId);
  const paintColor = colorHex ?? spec.defaultColor;

  // Reuse our existing realistic sculpted sports cars directly!
  if (vehicleId === 'kaze' || vehicleId === 'voltana' || vehicleId === 'brutus') {
    const rig = createCarRig(
      { modelId: vehicleId, color: paintColor, finish: 'gloss', rimStyle: vehicleId === 'kaze' ? 'gold' : vehicleId === 'voltana' ? 'dark' : 'bronze' },
      isPlayer
    );
    return {
      root: rig.root,
      body: rig.body,
      wheels: rig.wheels,
      frontWheelPivots: rig.frontWheelPivots,
      paintMaterial: rig.paintMaterial,
      brakeLightMat: rig.brakeLightMat,
      headlightBeam: rig.headlightBeamLeft,
      headlightSpot: rig.headlightSpot,
      spec,
    };
  }

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintColor),
    metalness: 0.42,
    roughness: 0.28,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#101822',
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.55, metalness: 0.35 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#c8cdd4', roughness: 0.22, metalness: 0.9 });
  const brakeLightMat = new THREE.MeshBasicMaterial({ color: '#be1c22' });
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff4d6' });

  // Contact shadow
  const shadowTex = createGlowSpriteTexture('rgba(0,0,0,0.8)', 'rgba(0,0,0,0.38)');
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.width * 1.4, spec.length * 1.18),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  let sirenLeft: THREE.MeshBasicMaterial | undefined;
  let sirenRight: THREE.MeshBasicMaterial | undefined;

  const addWheelAt = (x: number, y: number, z: number, radius: number, width: number, front: boolean, isSpoke = false) => {
    const w = makeSimpleWheel(radius, width, isSpoke);
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.add(w);
    root.add(pivot);
    wheels.push(w);
    if (front) frontWheelPivots.push(pivot);
  };

  if (vehicleId === 'motorcycle') {
    // Sleek sportbike with fairing, fuel tank, seat, forks, handlebars, rider silhouette
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 1.35), paintMaterial);
    frame.position.set(0, 0.62, 0);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.62), paintMaterial);
    tank.position.set(0, 0.84, 0.14);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.48), paintMaterial);
    nose.position.set(0, 0.78, 0.68);
    nose.rotation.x = 0.26;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.05), glassMat);
    screen.position.set(0, 0.96, 0.70);
    screen.rotation.x = -0.65;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.64), trimMat);
    seat.position.set(0, 0.76, -0.35);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.72, 10), chromeMat);
    exhaust.rotation.x = Math.PI / 2 - 0.15;
    exhaust.position.set(0.22, 0.44, -0.58);
    const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.66, 8), trimMat);
    bars.rotation.z = Math.PI / 2;
    bars.position.set(0, 0.92, 0.56);
    // Rider silhouette
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.52, 0.26), trimMat);
    torso.position.set(0, 1.06, -0.05);
    torso.rotation.x = 0.48;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshStandardMaterial({ color: '#ece8e0', roughness: 0.2, metalness: 0.4 }));
    helmet.position.set(0, 1.32, 0.16);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.05), headMat);
    hl.position.set(0, 0.76, 0.92);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.05), brakeLightMat);
    tl.position.set(0, 0.76, -0.78);
    body.add(frame, tank, nose, screen, seat, exhaust, bars, torso, helmet, hl, tl);
    addWheelAt(0, 0.34, 0.76, 0.34, 0.14, true, true);
    addWheelAt(0, 0.34, -0.74, 0.34, 0.18, false, true);
  } else if (vehicleId === 'bicycle') {
    // Tubular city bicycle frame + rider
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.92, 8), paintMaterial);
    topBar.rotation.x = Math.PI / 2;
    topBar.position.set(0, 0.74, 0);
    const downBar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.96, 8), paintMaterial);
    downBar.rotation.x = Math.PI / 2 + 0.45;
    downBar.position.set(0, 0.56, 0.12);
    const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 8), chromeMat);
    seatPost.position.set(0, 0.74, -0.24);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.24), trimMat);
    saddle.position.set(0, 1.03, -0.24);
    const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 8), chromeMat);
    bars.rotation.z = Math.PI / 2;
    bars.position.set(0, 0.98, 0.48);
    const rider = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.22), new THREE.MeshStandardMaterial({ color: '#3b5878', roughness: 0.8 }));
    rider.position.set(0, 1.24, -0.14);
    rider.rotation.x = 0.28;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.75 }));
    head.position.set(0, 1.56, -0.02);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), headMat);
    hl.position.set(0, 0.92, 0.56);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.04), brakeLightMat);
    tl.position.set(0, 0.74, -0.68);
    body.add(topBar, downBar, seatPost, saddle, bars, rider, head, hl, tl);
    addWheelAt(0, 0.34, 0.56, 0.34, 0.06, true, true);
    addWheelAt(0, 0.34, -0.56, 0.34, 0.06, false, true);
  } else if (vehicleId === 'truck') {
    // Heavy cargo truck: forward cab + long enclosed cargo box
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.36, 2.05, 2.35), paintMaterial);
    cab.position.set(0, 1.48, 2.48);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.78, 0.08), glassMat);
    windshield.position.set(0, 1.88, 3.64);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 0.1), trimMat);
    grille.position.set(0, 0.98, 3.65);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.32, 0.28), chromeMat);
    bumper.position.set(0, 0.56, 3.68);
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(2.42, 2.55, 5.25),
      new THREE.MeshStandardMaterial({ color: '#dde0e4', roughness: 0.45, metalness: 0.18 })
    );
    cargo.position.set(0, 1.78, -1.25);
    const cargoStripe = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.24, 5.26), paintMaterial);
    cargoStripe.position.set(0, 1.55, -1.25);
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.35, 7.2), trimMat);
    chassis.position.set(0, 0.56, -0.1);
    for (const sx of [-0.92, 0.92]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.08), headMat);
      hl.position.set(sx, 0.88, 3.68);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), brakeLightMat);
      tl.position.set(sx, 0.82, -3.9);
      body.add(hl, tl);
    }
    body.add(cab, windshield, grille, bumper, cargo, cargoStripe, chassis);
    addWheelAt(-1.12, 0.52, 2.52, 0.52, 0.34, true);
    addWheelAt(1.12, 0.52, 2.52, 0.52, 0.34, true);
    addWheelAt(-1.12, 0.52, -1.65, 0.52, 0.42, false);
    addWheelAt(1.12, 0.52, -1.65, 0.52, 0.42, false);
    addWheelAt(-1.12, 0.52, -2.92, 0.52, 0.42, false);
    addWheelAt(1.12, 0.52, -2.92, 0.52, 0.42, false);
  } else if (vehicleId === 'bus') {
    // Long city transit bus with continuous illuminated side windows
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.42, 2.38, 8.4), paintMaterial);
    hull.position.set(0, 1.56, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.18, 8.1), new THREE.MeshStandardMaterial({ color: '#e6e4de', roughness: 0.5 }));
    roof.position.set(0, 2.8, 0);
    const winMat = new THREE.MeshBasicMaterial({ color: '#f7d8a3' });
    for (const sx of [-1.22, 1.22]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 0.82), winMat);
      strip.position.set(sx, 1.88, 0);
      strip.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      body.add(strip);
    }
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.24, 1.22, 0.08), glassMat);
    frontWin.position.set(0, 1.86, 4.2);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 0.08), new THREE.MeshBasicMaterial({ color: '#ffbd4a' }));
    sign.position.set(0, 2.58, 4.21);
    for (const sx of [-0.9, 0.9]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), headMat);
      hl.position.set(sx, 0.72, 4.22);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), brakeLightMat);
      tl.position.set(sx, 0.76, -4.22);
      body.add(hl, tl);
    }
    body.add(hull, roof, frontWin, sign);
    addWheelAt(-1.12, 0.48, 2.65, 0.48, 0.34, true);
    addWheelAt(1.12, 0.48, 2.65, 0.48, 0.34, true);
    addWheelAt(-1.12, 0.48, -2.55, 0.48, 0.38, false);
    addWheelAt(1.12, 0.48, -2.55, 0.48, 0.38, false);
  } else if (vehicleId === 'ambulance') {
    // Emergency ambulance box unit with red cross & strobing roof lightbar
    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.05, 1.55), paintMaterial);
    nose.position.set(0, 0.92, 1.98);
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.95, 4.15), paintMaterial);
    box.position.set(0, 1.46, -0.78);
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#cf2a2f' });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.22, 4.16), stripeMat);
    stripe.position.set(0, 1.18, -0.78);
    // Red cross badges on both sides
    for (const sx of [-1.13, 1.13]) {
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.18), stripeMat);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.56), stripeMat);
      c1.position.set(sx, 1.72, -0.78);
      c2.position.set(sx, 1.72, -0.78);
      body.add(c1, c2);
    }
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.68, 0.08), glassMat);
    ws.position.set(0, 1.64, 1.32);
    sirenLeft = new THREE.MeshBasicMaterial({ color: '#ff2b2b' });
    sirenRight = new THREE.MeshBasicMaterial({ color: '#f5f5f5' });
    const barL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.28), sirenLeft);
    barL.position.set(-0.38, 2.52, 0.95);
    const barR = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.28), sirenRight);
    barR.position.set(0.38, 2.52, 0.95);
    for (const sx of [-0.78, 0.78]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), headMat);
      hl.position.set(sx, 0.78, 2.76);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.08), brakeLightMat);
      tl.position.set(sx, 0.92, -2.86);
      body.add(hl, tl);
    }
    body.add(nose, box, stripe, ws, barL, barR);
    addWheelAt(-0.98, 0.4, 1.75, 0.4, 0.28, true);
    addWheelAt(0.98, 0.4, 1.75, 0.4, 0.28, true);
    addWheelAt(-0.98, 0.4, -1.68, 0.4, 0.3, false);
    addWheelAt(0.98, 0.4, -1.68, 0.4, 0.3, false);
  } else {
    // Sedan, SUV, Police, or Taxi with sleek clean automotive body & cabin
    const isSuv = vehicleId === 'suv';
    const isPolice = vehicleId === 'police';
    const isTaxi = vehicleId === 'taxi';

    const bodyH = isSuv ? 0.76 : 0.56;
    const bodyY = isSuv ? 0.74 : 0.58;
    const base = new THREE.Mesh(new THREE.BoxGeometry(spec.width, bodyH, spec.length), paintMaterial);
    base.position.set(0, bodyY, 0);
    body.add(base);

    // Police white doors contrast
    if (isPolice) {
      const doorWhite = new THREE.Mesh(
        new THREE.BoxGeometry(spec.width + 0.02, bodyH * 0.92, spec.length * 0.44),
        new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.26, metalness: 0.2 })
      );
      doorWhite.position.set(0, bodyY, -0.04);
      body.add(doorWhite);
      // Push bumper bar
      const push = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.16), trimMat);
      push.position.set(0, 0.52, spec.length * 0.52);
      body.add(push);
    }

    const cabLen = isSuv ? spec.length * 0.64 : spec.length * 0.48;
    const cabH = isSuv ? 0.66 : 0.5;
    const cabZ = isSuv ? -0.35 : -0.18;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.84, cabH, cabLen), glassMat);
    cab.position.set(0, bodyY + bodyH * 0.5 + cabH * 0.46, cabZ);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width * 0.82, 0.07, cabLen * 0.92),
      isPolice ? new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.25 }) : paintMaterial
    );
    roof.position.set(0, bodyY + bodyH * 0.5 + cabH * 0.94, cabZ);
    body.add(cab, roof);

    if (isPolice) {
      sirenLeft = new THREE.MeshBasicMaterial({ color: '#ff2b2b' });
      sirenRight = new THREE.MeshBasicMaterial({ color: '#2b7fff' });
      const barY = bodyY + bodyH * 0.5 + cabH + 0.08;
      const barL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.22), sirenLeft);
      barL.position.set(-0.3, barY, 0.05);
      const barR = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.22), sirenRight);
      barR.position.set(0.3, barY, 0.05);
      body.add(barL, barR);
    }

    if (isTaxi) {
      const taxiSign = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.18, 0.24),
        new THREE.MeshBasicMaterial({ color: '#ffe07a' })
      );
      taxiSign.position.set(0, bodyY + bodyH * 0.5 + cabH + 0.1, 0.0);
      body.add(taxiSign);
    }

    for (const sx of [-spec.width * 0.34, spec.width * 0.34]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.08), headMat);
      hl.position.set(sx, bodyY + 0.06, spec.length * 0.502);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.08), brakeLightMat);
      tl.position.set(sx, bodyY + 0.08, -spec.length * 0.502);
      body.add(hl, tl);
    }

    const r = isSuv ? 0.41 : 0.35;
    const hw = spec.width * 0.48;
    const hwb = spec.length * 0.31;
    addWheelAt(-hw, r, hwb, r, 0.26, true);
    addWheelAt(hw, r, hwb, r, 0.26, true);
    addWheelAt(-hw, r, -hwb, r, 0.28, false);
    addWheelAt(hw, r, -hwb, r, 0.28, false);
  }

  // Headlight road wash
  const poolTex = createLightPoolTexture();
  const beamGeo = new THREE.PlaneGeometry(spec.isTwoWheel ? 3.2 : 6.2, 16);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 8.2);
  const beamMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    color: '#ffe6bd',
    transparent: true,
    opacity: isPlayer ? 0.36 : 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const headlightBeam = new THREE.Mesh(beamGeo, beamMat);
  headlightBeam.position.set(0, 0.05, spec.length * 0.46);
  root.add(headlightBeam);

  let headlightSpot: THREE.SpotLight | null = null;
  if (isPlayer) {
    headlightSpot = new THREE.SpotLight('#ffe4ba', 14, 65, Math.PI * 0.28, 0.72, 1.18);
    headlightSpot.position.set(0, 1.0, spec.length * 0.44);
    const target = new THREE.Object3D();
    target.position.set(0, 0, spec.length * 0.44 + 14);
    body.add(target);
    headlightSpot.target = target;
    body.add(headlightSpot);
  }

  return {
    root,
    body,
    wheels,
    frontWheelPivots,
    paintMaterial,
    brakeLightMat,
    headlightBeam,
    headlightSpot,
    sirenLeft,
    sirenRight,
    spec,
  };
}

export function updateEmergencyLights(rig: OpenWorldVehicleRig, timeSec: number, active: boolean): void {
  if (!rig.sirenLeft || !rig.sirenRight) return;
  if (!active) {
    rig.sirenLeft.color.set('#7a1c1c');
    rig.sirenRight.color.set(rig.spec.id === 'police' ? '#1c3e7a' : '#808080');
    return;
  }
  const flash = Math.floor(timeSec * 8) % 2 === 0;
  rig.sirenLeft.color.set(flash ? '#ff2424' : '#4a0b0b');
  rig.sirenRight.color.set(flash ? '#12213d' : rig.spec.id === 'police' ? '#2c8eff' : '#ffffff');
}

export function createPlayerCharacterMesh(profile: CharacterProfile): THREE.Group {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.75 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: profile.jacketColor, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#242730', roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#e6e2da', roughness: 0.7 });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.18), pantsMat);
  leftLeg.position.set(-0.11, 0.36, 0);
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.11;

  const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.28), shoeMat);
  leftShoe.position.set(-0.11, 0.05, 0.04);
  const rightShoe = leftShoe.clone();
  rightShoe.position.x = 0.11;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.26), jacketMat);
  torso.position.set(0, 1.02, 0);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.14), jacketMat);
  leftArm.position.set(-0.31, 0.98, 0);
  const rightArm = leftArm.clone();
  rightArm.position.x = 0.31;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), skinMat);
  head.position.set(0, 1.5, 0);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: '#1b1815', roughness: 0.85 })
  );
  hair.position.set(0, 1.52, 0);

  g.add(leftLeg, rightLeg, leftShoe, rightShoe, torso, leftArm, rightArm, head, hair);
  g.userData = { leftLeg, rightLeg, leftArm, rightArm };
  return g;
}
