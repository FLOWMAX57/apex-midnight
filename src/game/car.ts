import * as THREE from 'three';
import { CarCustomization, CarModelId, CarSpec, getCarSpec, RIM_STYLES, RimStyle } from './config';
import { createGlowSpriteTexture, createLightPoolTexture } from './textures';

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

function buildSideProfileShape(modelId: CarModelId): THREE.Shape {
  const s = new THREE.Shape();
  // Shape coordinates: x = Z axis (negative = rear, positive = front), y = Y axis (height above road)
  if (modelId === 'voltana') {
    // Low mid-engine supercar wedge
    s.moveTo(-2.22, 0.24);
    s.lineTo(-2.28, 0.62);
    s.lineTo(-2.05, 0.80);
    s.lineTo(-1.35, 0.86);
    s.lineTo(-0.78, 1.12);
    s.lineTo(0.18, 1.12);
    s.lineTo(1.05, 0.72);
    s.lineTo(1.88, 0.62);
    s.lineTo(2.30, 0.40);
    s.lineTo(2.26, 0.20);
    s.closePath();
  } else if (modelId === 'brutus') {
    // Aggressive broad muscle car
    s.moveTo(-2.32, 0.28);
    s.lineTo(-2.36, 0.82);
    s.lineTo(-2.12, 0.90);
    s.lineTo(-1.32, 0.92);
    s.lineTo(-0.82, 1.30);
    s.lineTo(0.28, 1.30);
    s.lineTo(0.88, 0.90);
    s.lineTo(1.98, 0.82);
    s.lineTo(2.38, 0.64);
    s.lineTo(2.34, 0.24);
    s.closePath();
  } else {
    // KAZE GT — sleek JDM drift coupe
    s.moveTo(-2.18, 0.26);
    s.lineTo(-2.24, 0.72);
    s.lineTo(-1.98, 0.84);
    s.lineTo(-1.26, 0.88);
    s.lineTo(-0.68, 1.24);
    s.lineTo(0.22, 1.24);
    s.lineTo(0.88, 0.82);
    s.lineTo(1.82, 0.70);
    s.lineTo(2.22, 0.48);
    s.lineTo(2.18, 0.22);
    s.closePath();
  }
  return s;
}

function createWheel(
  radius: number,
  width: number,
  rimMaterial: THREE.MeshStandardMaterial,
  tireMaterial: THREE.MeshStandardMaterial,
  caliperMaterial: THREE.MeshStandardMaterial
): THREE.Group {
  const wheel = new THREE.Group();

  // Tire cylinder
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMaterial);
  tire.castShadow = true;
  wheel.add(tire);

  // Subtle rounded rim lip
  const rimOuterGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, width + 0.02, 16);
  rimOuterGeo.rotateZ(Math.PI / 2);
  const rimOuter = new THREE.Mesh(rimOuterGeo, rimMaterial);
  wheel.add(rimOuter);

  // Recessed inner barrel
  const barrelGeo = new THREE.CylinderGeometry(radius * 0.60, radius * 0.60, width + 0.026, 16);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(
    barrelGeo,
    new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.7, metalness: 0.4 })
  );
  wheel.add(barrel);

  // Brake disc & amber caliper peeking behind spokes
  const discGeo = new THREE.CylinderGeometry(radius * 0.50, radius * 0.50, width + 0.032, 14);
  discGeo.rotateZ(Math.PI / 2);
  wheel.add(
    new THREE.Mesh(
      discGeo,
      new THREE.MeshStandardMaterial({ color: '#585c63', roughness: 0.35, metalness: 0.85 })
    )
  );

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, radius * 0.34, radius * 0.16), caliperMaterial);
  caliper.position.set(0, radius * 0.25, radius * 0.25);
  wheel.add(caliper);

  // 5 twin-spokes
  const spokeGeo = new THREE.BoxGeometry(width + 0.048, radius * 1.18, radius * 0.09);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMaterial);
    spoke.rotation.x = (i / 5) * Math.PI;
    wheel.add(spoke);
  }

  // Center lug cap
  const hubGeo = new THREE.CylinderGeometry(radius * 0.14, radius * 0.14, width + 0.06, 10);
  hubGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(hubGeo, rimMaterial));

  return wheel;
}

export function createCarRig(custom: CarCustomization, isPlayer: boolean): CarRig {
  const spec = getCarSpec(custom.modelId);
  const rimInfo = RIM_STYLES.find((r) => r.id === custom.rimStyle) ?? RIM_STYLES[0];

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Main customizable paint material
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(custom.color),
    metalness: custom.finish === 'gloss' ? 0.62 : 0.32,
    roughness: custom.finish === 'gloss' ? 0.18 : 0.52,
    clearcoat: custom.finish === 'gloss' ? 1.0 : 0.14,
    clearcoatRoughness: custom.finish === 'gloss' ? 0.07 : 0.45,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: '#17181c',
    roughness: 0.48,
    metalness: 0.45,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#141518',
    roughness: 0.34,
    metalness: 0.55,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0c1016',
    roughness: 0.06,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0,
  });

  const rimMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimInfo.hex),
    metalness: rimInfo.metalness,
    roughness: rimInfo.roughness,
  });

  const tireMaterial = new THREE.MeshStandardMaterial({
    color: '#151517',
    roughness: 0.88,
    metalness: 0.05,
  });

  const caliperMaterial = new THREE.MeshStandardMaterial({
    color: '#d97a26',
    roughness: 0.35,
    metalness: 0.5,
  });

  // Sculpted extruded body along X (we rotate it so forward faces +Z)
  const sideShape = buildSideProfileShape(spec.id);
  const bodyCoreWidth = spec.width - 0.22;
  const extrudeGeo = new THREE.ExtrudeGeometry(sideShape, {
    depth: bodyCoreWidth,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  extrudeGeo.center();
  // Rotate so shape's +X (front of car) aligns with world +Z
  extrudeGeo.rotateY(-Math.PI / 2);

  const mainShell = new THREE.Mesh(extrudeGeo, paintMaterial);
  mainShell.position.y = spec.height * 0.5 + 0.15;
  mainShell.castShadow = true;
  mainShell.receiveShadow = true;
  body.add(mainShell);

  // Subtle dark contact shadow quad directly underneath car for grounded night realism
  const shadowTex = createGlowSpriteTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0.45)');
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.width * 1.38, spec.length * 1.24),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Lower aerodynamic splitter, side skirts & rear diffuser
  const skirtGeo = new THREE.BoxGeometry(spec.width + 0.04, 0.11, spec.length - 0.55);
  const skirts = new THREE.Mesh(skirtGeo, carbonMat);
  skirts.position.set(0, 0.24, 0);
  body.add(skirts);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(spec.width + 0.06, 0.07, 0.45), carbonMat);
  splitter.position.set(0, 0.21, spec.length * 0.48);
  body.add(splitter);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.88, 0.22, 0.28), carbonMat);
  diffuser.position.set(0, 0.28, -spec.length * 0.48);
  body.add(diffuser);

  // Tinted greenhouse glass shell (slightly inset over upper cabin)
  const cabLen = spec.id === 'voltana' ? 1.8 : 1.95;
  const cabH = spec.id === 'voltana' ? 0.34 : 0.42;
  const cabY = spec.id === 'voltana' ? 0.90 : spec.id === 'brutus' ? 1.07 : 1.01;
  const cabZ = spec.id === 'voltana' ? 0.14 : -0.18;
  const cabGeo = new THREE.BoxGeometry(spec.width * 0.78, cabH, cabLen);
  const cabGlass = new THREE.Mesh(cabGeo, glassMat);
  cabGlass.position.set(0, cabY, cabZ);
  body.add(cabGlass);

  // Windshield & rear glass slanted accents
  const windGeo = new THREE.PlaneGeometry(spec.width * 0.74, cabH * 1.45);
  const windshield = new THREE.Mesh(windGeo, glassMat);
  windshield.position.set(0, cabY - 0.02, cabZ + cabLen * 0.56);
  windshield.rotation.x = -0.95;
  body.add(windshield);

  const rearGlass = new THREE.Mesh(windGeo, glassMat);
  rearGlass.position.set(0, cabY - 0.02, cabZ - cabLen * 0.56);
  rearGlass.rotation.x = 1.05;
  rearGlass.rotation.y = Math.PI;
  body.add(rearGlass);

  // Roof cap painted over glass cabin
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.74, 0.08, cabLen * 0.62),
    paintMaterial
  );
  roofCap.position.set(0, cabY + cabH * 0.52, cabZ - 0.06);
  body.add(roofCap);

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.24, 0.09, 0.14);
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(mirrorGeo, paintMaterial);
    m.position.set(side * (spec.width * 0.51), cabY - 0.12, cabZ + 0.55);
    body.add(m);
  }

  // Distinct car-specific silhouette details
  if (spec.id === 'brutus') {
    // Hood power scoop
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 1.05), carbonMat);
    scoop.position.set(0, 0.90, 1.05);
    body.add(scoop);

    // Subtle matte center racing stripes
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.03, spec.length * 0.92),
      trimMat
    );
    stripe.position.set(-0.18, 0.92, 0.02);
    const stripe2 = stripe.clone();
    stripe2.position.x = 0.18;
    // Keep front/back only so it doesn't float over roof oddly
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 1.4), trimMat);
    hoodStripe.position.set(-0.16, 0.87, 1.35);
    const hoodStripe2 = hoodStripe.clone();
    hoodStripe2.position.x = 0.16;
    body.add(hoodStripe, hoodStripe2);

    // Classic ducktail spoiler
    const duck = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.88, 0.14, 0.24), carbonMat);
    duck.position.set(0, 0.94, -spec.length * 0.45);
    duck.rotation.x = 0.35;
    body.add(duck);
  } else {
    // GT rear wing (larger swan-neck for Voltana, sleek street wing for Kaze)
    const wingW = spec.id === 'voltana' ? spec.width * 1.02 : spec.width * 0.92;
    const wingH = spec.id === 'voltana' ? 1.12 : 1.08;
    const wingZ = -spec.length * 0.43;

    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.06, 0.34), carbonMat);
    wingBlade.position.set(0, wingH, wingZ);
    wingBlade.rotation.x = 0.14;
    body.add(wingBlade);

    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.42), paintMaterial);
      endplate.position.set(side * (wingW * 0.5), wingH - 0.02, wingZ);
      body.add(endplate);

      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.16), carbonMat);
      pylon.position.set(side * 0.48, wingH - 0.16, wingZ + 0.04);
      body.add(pylon);
    }

    if (spec.id === 'voltana') {
      // Side air intake blades
      for (const side of [-1, 1]) {
        const intake = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.72), carbonMat);
        intake.position.set(side * (spec.width * 0.48), 0.62, -0.35);
        body.add(intake);
      }
    }
  }

  // Front grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.58, 0.2, 0.08), trimMat);
  grille.position.set(0, 0.36, spec.length * 0.49);
  body.add(grille);

  // LED Headlights + soft glow sprites + projected road light cones
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff3dc' });
  const headGlowTex = createGlowSpriteTexture('rgba(255, 246, 224, 0.95)', 'rgba(255, 212, 148, 0.55)');
  const headGlowMat = new THREE.SpriteMaterial({
    map: headGlowTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // Soft ground-projected headlight wash lying flat on wet asphalt (no harsh cone edges)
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

  for (const side of [-1, 1]) {
    const hx = side * (spec.width * 0.34);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.08), headMat);
    hl.position.set(hx, 0.56, spec.length * 0.485);
    body.add(hl);

    const sprite = new THREE.Sprite(headGlowMat);
    sprite.position.set(hx, 0.56, spec.length * 0.54);
    sprite.scale.set(1.4, 0.85, 1);
    body.add(sprite);
  }

  const headlightBeamLeft = createBeam(-spec.width * 0.34);
  const headlightBeamRight = createBeam(spec.width * 0.34);

  // Real Spotlight for player car so asphalt, curbs & nearby rivals dynamically light up!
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

  // Crimson LED Tail-Light Bar (intensifies on braking)
  const brakeLightMat = new THREE.MeshBasicMaterial({ color: '#c41c24' });
  const tailBar = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.84, 0.09, 0.08),
    brakeLightMat
  );
  tailBar.position.set(0, spec.id === 'voltana' ? 0.66 : 0.72, -spec.length * 0.485);
  body.add(tailBar);

  const tailGlowTex = createGlowSpriteTexture('rgba(255, 55, 48, 0.9)', 'rgba(220, 28, 32, 0.45)');
  const tailGlowMat = new THREE.SpriteMaterial({
    map: tailGlowTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const side of [-1, 1]) {
    const tg = new THREE.Sprite(tailGlowMat);
    tg.position.set(side * (spec.width * 0.34), spec.id === 'voltana' ? 0.66 : 0.72, -spec.length * 0.54);
    tg.scale.set(1.5, 0.75, 1);
    body.add(tg);
  }

  // Twin exhaust tips + Nitro flame cones
  const exMat = new THREE.MeshStandardMaterial({ color: '#8f949b', metalness: 0.95, roughness: 0.25 });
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

  for (const side of [-1, 1]) {
    const exX = side * 0.44;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.26, 12), exMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(exX, 0.27, -spec.length * 0.5);
    body.add(tip);

    const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    outer.position.set(exX, 0.27, -spec.length * 0.52);
    const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    inner.position.set(exX, 0.27, -spec.length * 0.52);
    nitroFlames.add(outer, inner);
  }
  body.add(nitroFlames);

  // Wheels + front steering pivots
  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const rearWheelOffsets: THREE.Vector3[] = [];
  const halfTrack = spec.trackWidth * 0.5;
  const halfWB = spec.wheelBase * 0.5;
  const wheelY = spec.wheelRadius;
  const wheelW = 0.28;

  const corners: { x: number; z: number; front: boolean }[] = [
    { x: -halfTrack, z: halfWB, front: true },
    { x: halfTrack, z: halfWB, front: true },
    { x: -halfTrack, z: -halfWB, front: false },
    { x: halfTrack, z: -halfWB, front: false },
  ];

  for (const c of corners) {
    const wheel = createWheel(spec.wheelRadius, wheelW, rimMaterial, tireMaterial, caliperMaterial);
    const pivot = new THREE.Group();
    pivot.position.set(c.x, wheelY, c.z);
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
  rig.paintMaterial.metalness = finish === 'gloss' ? 0.62 : 0.32;
  rig.paintMaterial.roughness = finish === 'gloss' ? 0.18 : 0.52;
  rig.paintMaterial.clearcoat = finish === 'gloss' ? 1.0 : 0.14;
  rig.paintMaterial.clearcoatRoughness = finish === 'gloss' ? 0.07 : 0.45;
  rig.paintMaterial.needsUpdate = true;

  const r = RIM_STYLES.find((x) => x.id === rimStyle) ?? RIM_STYLES[0];
  rig.rimMaterial.color.set(r.hex);
  rig.rimMaterial.metalness = r.metalness;
  rig.rimMaterial.roughness = r.roughness;
  rig.rimMaterial.needsUpdate = true;
}
