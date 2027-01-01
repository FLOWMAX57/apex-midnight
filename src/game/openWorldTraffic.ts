import * as THREE from 'three';
import { createOpenWorldVehicleRig, OpenWorldVehicleRig, updateEmergencyLights } from './openWorldCar';
import { TrafficLightGroup } from './openWorldScene';
import { VehicleId } from './worldData';

interface TrafficCar {
  rig: OpenWorldVehicleRig;
  axis: 'ns' | 'ew';
  laneOffset: number;
  dir: 1 | -1;
  pos: THREE.Vector3;
  speed: number;
  maxSpeed: number;
  limit: number;
  isPolice: boolean;
}

interface Pedestrian {
  mesh: THREE.Group;
  x: number;
  z: number;
  axis: 'ns' | 'ew';
  dir: 1 | -1;
  speed: number;
  phase: number;
  limit: number;
}

export class WorldTrafficSystem {
  public readonly group = new THREE.Group();
  private cars: TrafficCar[] = [];
  private peds: Pedestrian[] = [];
  private lightTimer = 0;

  constructor() {
    const trafficPool: { id: VehicleId; color: string; speed: number }[] = [
      { id: 'sedan', color: '#e6e4df', speed: 15 },
      { id: 'sedan', color: '#2b445e', speed: 16 },
      { id: 'suv', color: '#455447', speed: 14 },
      { id: 'taxi', color: '#ebb62a', speed: 17 },
      { id: 'police', color: '#16181f', speed: 18 },
      { id: 'bus', color: '#d4822b', speed: 12 },
      { id: 'truck', color: '#cbd0d6', speed: 11 },
      { id: 'sedan', color: '#9c2d2e', speed: 15.5 },
      { id: 'suv', color: '#24262b', speed: 15 },
      { id: 'taxi', color: '#ebb62a', speed: 16 },
    ];

    trafficPool.forEach((cfg, i) => {
      const rig = createOpenWorldVehicleRig(cfg.id, cfg.color, false);
      const axis: 'ns' | 'ew' = i % 2 === 0 ? 'ns' : 'ew';
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const laneOffset = dir * 4.5;
      const startCoord = -200 + (i * 46) % 380;
      const pos = axis === 'ns' ? new THREE.Vector3(-laneOffset, 0, startCoord) : new THREE.Vector3(startCoord, 0, laneOffset);
      const heading = axis === 'ns' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      rig.root.position.copy(pos);
      rig.root.rotation.y = heading;
      this.group.add(rig.root);

      this.cars.push({
        rig,
        axis,
        laneOffset,
        dir,
        pos,
        speed: cfg.speed,
        maxSpeed: cfg.speed,
        limit: 250,
        isPolice: cfg.id === 'police',
      });
    });

    // Walking sidewalk pedestrians (animated arm & leg swing)
    const shirtCols = ['#c94a38', '#3c6e91', '#d9a441', '#457a59', '#d8d2c6', '#6b5b7b'];
    for (let i = 0; i < 16; i++) {
      const ped = new THREE.Group();
      const sMat = new THREE.MeshStandardMaterial({ color: shirtCols[i % shirtCols.length], roughness: 0.8 });
      const pMat = new THREE.MeshStandardMaterial({ color: '#2b2d34', roughness: 0.85 });
      const hMat = new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.78 });

      const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.68, 0.15), pMat);
      lLeg.position.set(-0.1, 0.34, 0);
      const rLeg = lLeg.clone();
      rLeg.position.x = 0.1;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.56, 0.22), sMat);
      torso.position.set(0, 0.96, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), hMat);
      head.position.set(0, 1.42, 0);
      ped.add(lLeg, rLeg, torso, head);
      ped.userData = { lLeg, rLeg };

      const axis: 'ns' | 'ew' = i % 2 === 0 ? 'ns' : 'ew';
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const side = i % 2 === 0 ? 11.4 : -11.4;
      const coord = -160 + i * 22;
      const x = axis === 'ns' ? side : coord;
      const z = axis === 'ns' ? coord : side;
      ped.position.set(x, 0, z);
      this.group.add(ped);

      this.peds.push({
        mesh: ped,
        x,
        z,
        axis,
        dir,
        speed: 1.5 + (i % 3) * 0.45,
        phase: Math.random() * Math.PI * 2,
        limit: 195,
      });
    }
  }

  public update(
    dt: number,
    totalSec: number,
    trafficLights: TrafficLightGroup[],
    playerPos: THREE.Vector3,
    isNight: boolean,
    visible: boolean
  ): { hitCar: boolean; hitSpeed: number } {
    this.group.visible = visible;
    if (!visible) return { hitCar: false, hitSpeed: 0 };

    // Cycle traffic lights smoothly every 10s
    this.lightTimer += dt;
    const cycle = this.lightTimer % 18;
    const nsState: 'green' | 'yellow' | 'red' = cycle < 7 ? 'green' : cycle < 9 ? 'yellow' : 'red';
    const ewState: 'green' | 'yellow' | 'red' = cycle >= 9 && cycle < 16 ? 'green' : cycle >= 16 ? 'yellow' : 'red';

    for (const tl of trafficLights) {
      tl.nsRed.color.set(nsState === 'red' ? '#ff3030' : '#3a1414');
      tl.nsYellow.color.set(nsState === 'yellow' ? '#ffd033' : '#3a3014');
      tl.nsGreen.color.set(nsState === 'green' ? '#30e86c' : '#10381e');
      tl.ewRed.color.set(ewState === 'red' ? '#ff3030' : '#3a1414');
      tl.ewYellow.color.set(ewState === 'yellow' ? '#ffd033' : '#3a3014');
      tl.ewGreen.color.set(ewState === 'green' ? '#30e86c' : '#10381e');
    }

    let hitCar = false;
    let hitSpeed = 0;

    for (const c of this.cars) {
      // Stop smoothly for red traffic lights & player directly ahead!
      const redStop =
        (c.axis === 'ns' && nsState === 'red' && Math.abs(c.pos.z) > 10 && Math.abs(c.pos.z) < 24 && Math.sign(-c.pos.z) === c.dir) ||
        (c.axis === 'ew' && ewState === 'red' && Math.abs(c.pos.x) > 10 && Math.abs(c.pos.x) < 24 && Math.sign(-c.pos.x) === c.dir);

      const distToPlayer = Math.hypot(c.pos.x - playerPos.x, c.pos.z - playerPos.z);
      const blockedByPlayer = distToPlayer < 10.5 &&
        ((c.axis === 'ns' && Math.abs(c.pos.x - playerPos.x) < 3.6 && Math.sign(playerPos.z - c.pos.z) === c.dir) ||
         (c.axis === 'ew' && Math.abs(c.pos.z - playerPos.z) < 3.6 && Math.sign(playerPos.x - c.pos.x) === c.dir));

      const targetSpd = redStop || blockedByPlayer ? 0 : c.maxSpeed;
      c.speed = THREE.MathUtils.lerp(c.speed, targetSpd, Math.min(1, dt * 4));

      if (c.axis === 'ns') {
        c.pos.z += c.dir * c.speed * dt;
        if (c.pos.z > c.limit) c.pos.z = -c.limit;
        if (c.pos.z < -c.limit) c.pos.z = c.limit;
      } else {
        c.pos.x += c.dir * c.speed * dt;
        if (c.pos.x > c.limit) c.pos.x = -c.limit;
        if (c.pos.x < -c.limit) c.pos.x = c.limit;
      }

      c.rig.root.position.copy(c.pos);
      c.rig.brakeLightMat.color.set(targetSpd === 0 ? '#ff3028' : '#8a141a');
      c.rig.headlightBeam.visible = isNight;
      for (const w of c.rig.wheels) w.rotation.x += c.speed * dt * 2.2;
      if (c.isPolice) updateEmergencyLights(c.rig, totalSec, true);

      // Soft physical player collision detection
      if (distToPlayer < 3.6) {
        hitCar = true;
        hitSpeed = Math.max(hitSpeed, c.speed);
        const nx = (playerPos.x - c.pos.x) / Math.max(distToPlayer, 0.1);
        const nz = (playerPos.z - c.pos.z) / Math.max(distToPlayer, 0.1);
        playerPos.x += nx * (3.6 - distToPlayer) * 0.5;
        playerPos.z += nz * (3.6 - distToPlayer) * 0.5;
      }
    }

    // Animate walking pedestrians along sidewalks
    for (const p of this.peds) {
      p.phase += dt * 7.5;
      if (p.axis === 'ns') {
        p.z += p.dir * p.speed * dt;
        if (p.z > p.limit) p.z = -p.limit;
        if (p.z < -p.limit) p.z = p.limit;
        p.mesh.rotation.y = p.dir === 1 ? 0 : Math.PI;
      } else {
        p.x += p.dir * p.speed * dt;
        if (p.x > p.limit) p.x = -p.limit;
        if (p.x < -p.limit) p.x = p.limit;
        p.mesh.rotation.y = p.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      }
      p.mesh.position.set(p.x, 0, p.z);
      const { lLeg, rLeg } = p.mesh.userData as { lLeg: THREE.Mesh; rLeg: THREE.Mesh };
      lLeg.rotation.x = Math.sin(p.phase) * 0.45;
      rLeg.rotation.x = -Math.sin(p.phase) * 0.45;
    }

    return { hitCar, hitSpeed };
  }
}
