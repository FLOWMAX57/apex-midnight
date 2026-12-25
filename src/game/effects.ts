import * as THREE from 'three';
import { createSmokeTexture } from './textures';

interface Particle {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  active: boolean;
}

/**
 * Pooled drift smoke, collision sparks, and persistent tire skid mark decals.
 * Zero per-frame allocations for rock-solid 60 FPS on mobile & desktop.
 */
export class RaceEffects {
  public readonly group = new THREE.Group();

  private readonly smokePool: Particle[] = [];
  private readonly sparkPool: Particle[] = [];
  private readonly skidMesh: THREE.InstancedMesh;
  private skidHead = 0;
  private readonly maxSkids = 420;
  private readonly dummy = new THREE.Object3D();

  constructor() {
    // Tire smoke pool
    const smokeTex = createSmokeTexture();
    for (let i = 0; i < 85; i++) {
      const mat = new THREE.SpriteMaterial({
        map: smokeTex,
        color: '#dfd5c6',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.group.add(sprite);
      this.smokePool.push({
        sprite,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        startScale: 0.7,
        endScale: 3.4,
        active: false,
      });
    }

    // Spark pool (guardrail scrapes / bumps)
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.SpriteMaterial({
        color: '#ffba52',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.group.add(sprite);
      this.sparkPool.push({
        sprite,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.35,
        startScale: 0.24,
        endScale: 0.04,
        active: false,
      });
    }

    // Skid mark instanced quads
    const skidGeo = new THREE.PlaneGeometry(0.32, 0.95);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: '#08080a',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, this.maxSkids);
    this.skidMesh.frustumCulled = false;
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxSkids; i++) {
      this.skidMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.skidMesh);
  }

  public spawnSmoke(pos: THREE.Vector3, carVel: THREE.Vector3, intensity = 1): void {
    const p = this.smokePool.find((x) => !x.active);
    if (!p) return;
    p.active = true;
    p.life = 0;
    p.maxLife = 0.55 + Math.random() * 0.45;
    p.startScale = 0.55 + Math.random() * 0.25;
    p.endScale = (2.6 + Math.random() * 1.4) * Math.min(intensity, 1.3);
    p.sprite.position.copy(pos);
    p.sprite.position.y += 0.22;
    p.sprite.scale.set(p.startScale, p.startScale, 1);
    p.vel.set(
      (Math.random() - 0.5) * 1.8 - carVel.x * 0.08,
      0.8 + Math.random() * 1.2,
      (Math.random() - 0.5) * 1.8 - carVel.z * 0.08
    );
    p.sprite.visible = true;
    (p.sprite.material as THREE.SpriteMaterial).opacity = 0.42 * Math.min(intensity, 1);
  }

  public spawnSparks(pos: THREE.Vector3, count = 6): void {
    let spawned = 0;
    for (const p of this.sparkPool) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.18 + Math.random() * 0.22;
      p.startScale = 0.22 + Math.random() * 0.16;
      p.endScale = 0.02;
      p.sprite.position.copy(pos);
      p.sprite.scale.set(p.startScale, p.startScale, 1);
      p.vel.set(
        (Math.random() - 0.5) * 14,
        2.5 + Math.random() * 5.5,
        (Math.random() - 0.5) * 14
      );
      p.sprite.visible = true;
      (p.sprite.material as THREE.SpriteMaterial).opacity = 0.95;
      spawned++;
      if (spawned >= count) break;
    }
  }

  public addSkidMark(pos: THREE.Vector3, heading: number, groundY: number): void {
    this.dummy.position.set(pos.x, groundY + 0.032, pos.z);
    this.dummy.rotation.set(0, heading, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.skidMesh.setMatrixAt(this.skidHead, this.dummy.matrix);
    this.skidHead = (this.skidHead + 1) % this.maxSkids;
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  public clearSkids(): void {
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxSkids; i++) {
      this.skidMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.skidHead = 0;
  }

  public update(dt: number): void {
    for (const p of this.smokePool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const u = p.life / p.maxLife;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - Math.min(dt * 1.8, 0.9));
      const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, u);
      p.sprite.scale.set(sc, sc, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity = (1 - u) * (1 - u) * 0.42;
    }

    for (const p of this.sparkPool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const u = p.life / p.maxLife;
      p.vel.y -= 18 * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, u);
      p.sprite.scale.set(sc, sc, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity = 1 - u;
    }
  }
}
