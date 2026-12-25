import * as THREE from 'three';
import { CarSpec } from './config';
import { StreetTrack, TrackProjection } from './track';
import { CarRig } from './car';

export interface DriverInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. +1 (right)
  drift: boolean;
  nitro: boolean;
}

export interface RacerState {
  id: string;
  name: string;
  isPlayer: boolean;
  rig: CarRig;
  spec: CarSpec;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  heading: number; // radians, 0 = +Z
  angularVel: number;
  steerVisual: number;
  wheelSpin: number;
  rollVisual: number;
  pitchVisual: number;
  nitroAmount: number; // 0..1
  nitroActive: boolean;
  drifting: boolean;
  driftAngle: number;
  driftIntensity: number; // 0..1
  currentDriftPoints: number;
  driftCombo: number;
  driftGraceTimer: number;
  totalDriftScore: number;
  maxDriftCombo: number;
  lap: number; // 1-based during race
  hasCrossedStart: boolean;
  checkpointMask: number; // bits 0..3 for 4 sectors
  lapStartTime: number;
  bestLapTime: number;
  finished: boolean;
  finishTime: number;
  trackHintIdx: number;
  projection: TrackProjection;
  totalProgress: number;
  aiSkill: number;
  aiLaneOffset: number;
  aiLaneTimer: number;
  speedKmh: number;
  gear: number;
  collidedIntensity: number;
  collisionPoint: THREE.Vector3 | null;
  skidTimer: number;
  wrongWay: boolean;
}

export function createRacerState(
  id: string,
  name: string,
  isPlayer: boolean,
  rig: CarRig,
  track: StreetTrack,
  startS: number,
  latOffset: number,
  aiSkill = 1
): RacerState {
  const sample = track.sampleAtS(startS);
  const pos = sample.pos.clone().addScaledVector(sample.right, latOffset);
  const heading = Math.atan2(sample.tangent.x, sample.tangent.z);
  const proj = track.projectPoint(pos.x, pos.z, sample.idx);

  return {
    id,
    name,
    isPlayer,
    rig,
    spec: rig.spec,
    pos,
    vel: new THREE.Vector3(),
    heading,
    angularVel: 0,
    steerVisual: 0,
    wheelSpin: 0,
    rollVisual: 0,
    pitchVisual: 0,
    nitroAmount: 1.0,
    nitroActive: false,
    drifting: false,
    driftAngle: 0,
    driftIntensity: 0,
    currentDriftPoints: 0,
    driftCombo: 1,
    driftGraceTimer: 0,
    totalDriftScore: 0,
    maxDriftCombo: 1,
    lap: 1,
    hasCrossedStart: false,
    checkpointMask: 0,
    lapStartTime: 0,
    bestLapTime: Infinity,
    finished: false,
    finishTime: 0,
    trackHintIdx: sample.idx,
    projection: proj,
    totalProgress: startS > track.totalLength * 0.5 ? startS - track.totalLength : startS,
    aiSkill,
    aiLaneOffset: latOffset,
    aiLaneTimer: 2 + Math.random() * 3,
    speedKmh: 0,
    gear: 1,
    collidedIntensity: 0,
    collisionPoint: null,
    skidTimer: 0,
    wrongWay: false,
  };
}

export function computeAIInput(racer: RacerState, track: StreetTrack, playerProgress: number, dt: number): DriverInput {
  racer.aiLaneTimer -= dt;
  if (racer.aiLaneTimer <= 0) {
    racer.aiLaneTimer = 2.5 + Math.random() * 3.5;
    racer.aiLaneOffset = (Math.random() - 0.5) * 9.5;
  }

  const speed = racer.vel.length();
  const lookAheadDist = THREE.MathUtils.clamp(16 + speed * 0.48, 16, 42);
  const targetSample = track.sampleAtS(racer.projection.s + lookAheadDist);
  const farSample = track.sampleAtS(racer.projection.s + lookAheadDist * 1.9);

  // Subtle racing line hugging the inside of upcoming turns
  const cornerBias = -THREE.MathUtils.clamp(farSample.curvature * 140, -4.5, 4.5);
  const desiredLat = THREE.MathUtils.clamp(racer.aiLaneOffset * 0.45 + cornerBias, -6.5, 6.5);
  const targetPos = targetSample.pos.clone().addScaledVector(targetSample.right, desiredLat);

  const dx = targetPos.x - racer.pos.x;
  const dz = targetPos.z - racer.pos.z;
  const desiredHeading = Math.atan2(dx, dz);
  let angleErr = desiredHeading - racer.heading;
  while (angleErr > Math.PI) angleErr -= Math.PI * 2;
  while (angleErr < -Math.PI) angleErr += Math.PI * 2;

  // Steering (in our physics, steer > 0 turns right => decreases heading in right-handed XZ)
  const steer = THREE.MathUtils.clamp(-angleErr * 2.15, -1, 1);

  // Gentle rubber-banding to keep races close and exciting
  const delta = racer.totalProgress - playerProgress;
  let paceMod = racer.aiSkill;
  if (delta > 55) paceMod *= 0.88;
  else if (delta < -45) paceMod *= 1.07;

  // Brake slightly for sharp upcoming hairpins
  const sharpTurn = Math.max(Math.abs(targetSample.curvature), Math.abs(farSample.curvature));
  const targetCornerSpeed = sharpTurn > 0.015 ? 36 * paceMod : sharpTurn > 0.010 ? 48 * paceMod : racer.spec.maxSpeed * paceMod;

  const throttle = speed < targetCornerSpeed ? 0.96 : 0.35;
  const brake = speed > targetCornerSpeed + 9 ? 0.65 : 0;
  const drift = sharpTurn > 0.016 && speed > 28 && Math.abs(angleErr) > 0.25;
  const nitro = sharpTurn < 0.005 && speed > 26 && racer.nitroAmount > 0.5 && delta < -12;

  return { throttle, brake, steer, drift, nitro };
}

export function stepRacerPhysics(
  racer: RacerState,
  input: DriverInput,
  track: StreetTrack,
  dt: number,
  raceTime: number,
  totalLaps: number,
  onLapEvent?: (racer: RacerState, finished: boolean) => void
): void {
  const { spec } = racer;
  racer.collidedIntensity = 0;
  racer.collisionPoint = null;

  // Local forward & right vectors from heading (heading=0 faces +Z)
  const fwdX = Math.sin(racer.heading);
  const fwdZ = Math.cos(racer.heading);
  const rightX = -Math.cos(racer.heading);
  const rightZ = Math.sin(racer.heading);

  // Decompose velocity into car frame
  let fwdSpeed = racer.vel.x * fwdX + racer.vel.z * fwdZ;
  let latSpeed = racer.vel.x * rightX + racer.vel.z * rightZ;

  // Nitro consumption & boost
  const canNitro = input.nitro && racer.nitroAmount > 0.02 && input.throttle > 0.1 && fwdSpeed > 4;
  racer.nitroActive = canNitro;
  let nitroBonus = 0;
  if (canNitro) {
    racer.nitroAmount = Math.max(0, racer.nitroAmount - dt / spec.nitroCapacity);
    nitroBonus = spec.nitroPower;
  } else {
    // Passive slow regen so players aren't permanently starved
    racer.nitroAmount = Math.min(1, racer.nitroAmount + dt * 0.016);
  }

  // Forward acceleration, braking & reverse
  const maxSpd = spec.maxSpeed * (racer.nitroActive ? 1.18 : 1.0);
  if (input.throttle > 0) {
    const speedFactor = Math.max(0.28, 1 - Math.pow(Math.max(0, fwdSpeed) / maxSpd, 1.85));
    fwdSpeed += (spec.accel * input.throttle * speedFactor + nitroBonus) * dt;
  }

  if (input.brake > 0) {
    if (fwdSpeed > 1.5) {
      fwdSpeed -= spec.brakeForce * input.brake * dt;
    } else {
      fwdSpeed = Math.max(-16, fwdSpeed - spec.accel * 0.58 * input.brake * dt);
    }
  }

  // Natural aerodynamic drag & rolling resistance
  const drag = input.throttle > 0.05 ? 0.14 : 0.72;
  fwdSpeed -= fwdSpeed * drag * dt;
  fwdSpeed = THREE.MathUtils.clamp(fwdSpeed, -16, maxSpd);

  // Drift engagement: either holding Drift button at speed OR natural high-speed slip in tight turns
  const absSpeed = Math.abs(fwdSpeed);
  const steerAbs = Math.abs(input.steer);
  const wantDrift = input.drift && fwdSpeed > 11 && (steerAbs > 0.08 || Math.abs(latSpeed) > 3.2);
  const naturalSlip = fwdSpeed > 26 && steerAbs > 0.75 && Math.abs(latSpeed) > 4.2;
  const isDriftGrip = wantDrift || naturalSlip;

  // Steering angular rate (feels crisp at mid speed, stable at top speed, lively in drift)
  const dirSign = fwdSpeed >= -0.5 ? 1 : -1;
  const lowSpeedTurn = THREE.MathUtils.clamp(absSpeed / 7.5, 0, 1);
  const highSpeedDamp = 1 - THREE.MathUtils.clamp((absSpeed - 22) / 95, 0, 0.38);
  const driftTurnBoost = isDriftGrip ? 1.48 : 1.0;

  // Right steer (+1) turns clockwise around +Y (decreases heading)
  const targetYawRate = -input.steer * spec.handling * 2.18 * lowSpeedTurn * highSpeedDamp * driftTurnBoost * dirSign;
  racer.angularVel = THREE.MathUtils.lerp(racer.angularVel, targetYawRate, Math.min(1, dt * (isDriftGrip ? 8.5 : 13)));
  racer.heading += racer.angularVel * dt;

  // Recompute basis after yaw update
  const nFwdX = Math.sin(racer.heading);
  const nFwdZ = Math.cos(racer.heading);
  const nRightX = -Math.cos(racer.heading);
  const nRightZ = Math.sin(racer.heading);

  // Extra rear kick when initiating drift with handbrake
  if (wantDrift) {
    latSpeed += input.steer * 13.5 * dt * Math.min(1, fwdSpeed / 30);
    // Slight forward drag during heavy handbrake slide keeps it feeling physical
    fwdSpeed *= 1 - Math.min(0.18 * dt, 0.05);
  }

  // Lateral grip damping (lower during drift = wide smooth controllable slides!)
  const grip = isDriftGrip ? spec.driftGrip : spec.normalGrip;
  latSpeed *= Math.exp(-grip * dt);
  latSpeed = THREE.MathUtils.clamp(latSpeed, -28, 28);

  // Reconstruct world XZ velocity
  racer.vel.x = nFwdX * fwdSpeed + nRightX * latSpeed;
  racer.vel.z = nFwdZ * fwdSpeed + nRightZ * latSpeed;

  // Integrate position
  racer.pos.x += racer.vel.x * dt;
  racer.pos.z += racer.vel.z * dt;

  // Track projection & smooth guardrail sliding collision
  const prevS = racer.projection.s;
  const proj = track.projectPoint(racer.pos.x, racer.pos.z, racer.trackHintIdx);
  racer.projection = proj;
  racer.trackHintIdx = proj.idx;
  racer.pos.y = proj.pos.y;

  const maxOffset = track.wallOffset - spec.width * 0.56;
  if (Math.abs(proj.signedOffset) > maxOffset) {
    const side = Math.sign(proj.signedOffset);
    const excess = Math.abs(proj.signedOffset) - maxOffset;
    racer.pos.x -= proj.right.x * side * excess;
    racer.pos.z -= proj.right.z * side * excess;

    // Reflect/damp outward normal velocity so car slides smoothly along the barrier
    const vn = racer.vel.x * proj.right.x + racer.vel.z * proj.right.z;
    if (vn * side > 0) {
      const impact = Math.abs(vn);
      racer.vel.x -= proj.right.x * vn * 1.18;
      racer.vel.z -= proj.right.z * vn * 1.18;
      // Friction slowdown along guardrail scrape
      racer.vel.x *= 0.91;
      racer.vel.z *= 0.91;

      if (impact > 2.2) {
        racer.collidedIntensity = Math.min(1, impact / 18);
        racer.collisionPoint = racer.pos.clone().addScaledVector(proj.right, side * spec.width * 0.55);
        racer.collisionPoint.y += 0.45;
      }

      // Gently nudge car heading back towards track tangent if scraping hard
      const tangentHeading = Math.atan2(proj.tangent.x, proj.tangent.z);
      let diff = tangentHeading - racer.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 0.35) {
        racer.heading += diff * Math.min(1, dt * 3.5);
      }
    }
  }

  // Wrong-way indicator
  const headingDot = nFwdX * proj.tangent.x + nFwdZ * proj.tangent.z;
  racer.wrongWay = fwdSpeed > 3 && headingDot < -0.35;

  // Drift angle & scoring + Nitro recharge loop
  const slipAngle = fwdSpeed > 8 ? Math.atan2(Math.abs(latSpeed), Math.max(fwdSpeed, 1)) : 0;
  racer.driftAngle = slipAngle;
  const activeDrift = fwdSpeed > 13 && (slipAngle > 0.17 || (wantDrift && Math.abs(latSpeed) > 2.2));
  racer.drifting = activeDrift;
  racer.driftIntensity = activeDrift ? THREE.MathUtils.clamp((slipAngle - 0.12) / 0.52, 0.25, 1) : 0;

  if (activeDrift) {
    const gainRate = (95 + racer.speedKmh * 1.4) * racer.driftIntensity;
    racer.currentDriftPoints += gainRate * dt * racer.driftCombo;
    racer.driftCombo = Math.min(5, 1 + Math.floor(racer.currentDriftPoints / 420) * 0.5);
    if (racer.driftCombo > racer.maxDriftCombo) racer.maxDriftCombo = racer.driftCombo;
    racer.driftGraceTimer = 1.05;
    // Reward drifting by actively refilling Nitro!
    racer.nitroAmount = Math.min(1, racer.nitroAmount + dt * 0.145 * racer.driftIntensity);
  } else if (racer.driftGraceTimer > 0) {
    racer.driftGraceTimer -= dt;
    if (racer.driftGraceTimer <= 0 && racer.currentDriftPoints > 0) {
      racer.totalDriftScore += Math.round(racer.currentDriftPoints);
      racer.currentDriftPoints = 0;
      racer.driftCombo = 1;
    }
  }

  // Checkpoint & lap logic (4 sectors prevents reverse-lap cheating)
  const sector = Math.min(3, Math.floor((proj.s / track.totalLength) * 4));
  const crossedStart = prevS > track.totalLength * 0.78 && proj.s < track.totalLength * 0.22;

  if (!racer.hasCrossedStart) {
    if (crossedStart) {
      racer.hasCrossedStart = true;
      racer.checkpointMask = 1; // entered sector 0 on launch
    } else if (sector < 3) {
      racer.checkpointMask |= 1 << sector;
    }
  } else {
    racer.checkpointMask |= 1 << sector;
    if (crossedStart && racer.checkpointMask === 0b1111) {
      const lapTime = raceTime - racer.lapStartTime;
      if (lapTime > 8 && lapTime < racer.bestLapTime) {
        racer.bestLapTime = lapTime;
      }
      racer.lapStartTime = raceTime;
      racer.checkpointMask = 1; // sector 0 entered

      if (!racer.finished) {
        if (racer.lap >= totalLaps) {
          racer.finished = true;
          racer.finishTime = raceTime;
          // Bank any pending drift points on finish
          if (racer.currentDriftPoints > 0) {
            racer.totalDriftScore += Math.round(racer.currentDriftPoints);
            racer.currentDriftPoints = 0;
          }
          onLapEvent?.(racer, true);
        } else {
          racer.lap += 1;
          onLapEvent?.(racer, false);
        }
      }
    }
  }

  // Smooth total race progress for live rankings
  const adjustedS =
    !racer.hasCrossedStart && proj.s > track.totalLength * 0.5
      ? proj.s - track.totalLength
      : proj.s;
  racer.totalProgress = (racer.lap - 1) * track.totalLength + adjustedS;

  // Derived HUD values
  racer.speedKmh = Math.round(Math.abs(fwdSpeed) * 3.6);
  const ratio = Math.max(0, fwdSpeed) / spec.maxSpeed;
  racer.gear = fwdSpeed < -0.5 ? 0 : Math.min(6, Math.max(1, Math.floor(ratio * 5.8) + 1));

  // Update visual rig transform, wheels, suspension roll/pitch, brake lights, nitro flames
  racer.steerVisual = THREE.MathUtils.lerp(racer.steerVisual, -input.steer * 0.44, Math.min(1, dt * 12));
  racer.wheelSpin += (fwdSpeed / spec.wheelRadius) * dt;

  const targetRoll = THREE.MathUtils.clamp(-latSpeed * 0.0085 - input.steer * 0.045 * Math.min(1, absSpeed / 25), -0.11, 0.11);
  const targetPitch = input.brake > 0.2 && fwdSpeed > 3 ? 0.048 : input.throttle > 0.3 || racer.nitroActive ? -0.032 - (racer.nitroActive ? 0.02 : 0) : 0;
  racer.rollVisual = THREE.MathUtils.lerp(racer.rollVisual, targetRoll, Math.min(1, dt * 9));
  racer.pitchVisual = THREE.MathUtils.lerp(racer.pitchVisual, targetPitch, Math.min(1, dt * 8));

  const rig = racer.rig;
  rig.root.position.copy(racer.pos);
  rig.root.rotation.set(0, racer.heading, 0);
  rig.body.rotation.set(racer.pitchVisual, 0, racer.rollVisual);

  for (const w of rig.wheels) {
    w.rotation.x = racer.wheelSpin;
  }
  for (const p of rig.frontWheelPivots) {
    p.rotation.y = racer.steerVisual;
  }

  // Brake light glow intensity
  rig.brakeLightMat.color.set(input.brake > 0.15 ? '#ff332a' : '#a8141c');

  // Nitro exhaust flame flicker
  rig.nitroFlames.visible = racer.nitroActive;
  if (racer.nitroActive) {
    const f = 0.85 + Math.random() * 0.45;
    rig.nitroFlames.scale.set(1, 1, f);
  }
}

export function resolveCarCollisions(racers: RacerState[]): void {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const minDist = 2.65;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 1e-4) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minDist - dist) * 0.52;
        a.pos.x -= nx * overlap;
        a.pos.z -= nz * overlap;
        b.pos.x += nx * overlap;
        b.pos.z += nz * overlap;

        const rvx = b.vel.x - a.vel.x;
        const rvz = b.vel.z - a.vel.z;
        const relAlongNormal = rvx * nx + rvz * nz;
        if (relAlongNormal < 0) {
          const impulse = -0.78 * relAlongNormal;
          a.vel.x -= nx * impulse * 0.5;
          a.vel.z -= nz * impulse * 0.5;
          b.vel.x += nx * impulse * 0.5;
          b.vel.z += nz * impulse * 0.5;

          const impact = Math.min(1, Math.abs(relAlongNormal) / 14);
          if (impact > 0.15) {
            const hitPt = new THREE.Vector3(
              (a.pos.x + b.pos.x) * 0.5,
              a.pos.y + 0.55,
              (a.pos.z + b.pos.z) * 0.5
            );
            a.collidedIntensity = Math.max(a.collidedIntensity, impact);
            a.collisionPoint = hitPt;
            b.collidedIntensity = Math.max(b.collidedIntensity, impact);
            b.collisionPoint = hitPt;
          }
        }
      }
    }
  }
}
