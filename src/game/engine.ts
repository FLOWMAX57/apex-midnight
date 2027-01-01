import * as THREE from 'three';
import {
  AI_RIVAL_PRESETS,
  CarCustomization,
  DEFAULT_CUSTOMIZATION,
  RimStyle,
  PaintFinish,
  CarModelId,
} from './config';
import { applyCarAppearance, CarRig, createCarRig } from './car';
import { createNightEnvironmentMap, createNightSkyDome } from './textures';
import { StreetTrack } from './track';
import { RaceEffects } from './effects';
import { SoundEngine } from './audio';
import {
  computeAIInput,
  createRacerState,
  DriverInput,
  RacerState,
  resolveCarCollisions,
  stepRacerPhysics,
} from './physics';

export type GameMode = 'menu' | 'garage' | 'countdown' | 'racing' | 'paused' | 'finished';

export interface HudSnapshot {
  mode: GameMode;
  speedKmh: number;
  gear: number;
  nitro: number; // 0..1
  nitroActive: boolean;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  raceTime: number;
  bestLapTime: number;
  drifting: boolean;
  currentDriftPoints: number;
  driftCombo: number;
  totalDriftScore: number;
  maxDriftCombo: number;
  countdownValue: number; // 3, 2, 1, 0 (GO)
  wrongWay: boolean;
  cameraMode: number;
  muted: boolean;
  lapBannerText: string | null;
  minimapCars: { x: number; z: number; heading: number; isPlayer: boolean; color: string }[];
  standings: { name: string; isPlayer: boolean; finishTime: number; position: number }[];
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly track: StreetTrack;
  private readonly effects: RaceEffects;
  private readonly sound = new SoundEngine();

  private readonly leapLights: THREE.PointLight[] = [];
  private readonly keys = new Set<string>();
  private touchInput: DriverInput = { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false };

  private customization: CarCustomization = { ...DEFAULT_CUSTOMIZATION };
  private showroomRig: CarRig;
  private racers: RacerState[] = [];
  private readonly racerGroup = new THREE.Group();

  private mode: GameMode = 'menu';
  private totalLaps = 3;
  private countdownTimer = 0;
  private lastCountdownInt = 4;
  private raceTime = 0;
  private lapBannerText: string | null = null;
  private lapBannerTimer = 0;
  private cameraMode = 0; // 0 chase, 1 close low, 2 hood
  private menuOrbitAngle = 2.45;
  private menuOrbitPause = 0;
  private isDraggingOrbit = false;
  private lastPointerX = 0;
  private shakeIntensity = 0;
  private camPosSmooth = new THREE.Vector3();
  private camLookSmooth = new THREE.Vector3();
  private camInitialized = false;

  private rafId = 0;
  private lastFrameTime = 0;
  private hudEmitTimer = 0;
  private readonly onHudUpdate: (snap: HudSnapshot) => void;
  private disposed = false;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Renderer tuned for realistic night lighting + crisp mobile performance
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.44;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Scene & warm charcoal-midnight atmospheric fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0e0d10');
    this.scene.fog = new THREE.FogExp2('#171316', 0.0025);

    // Procedural reflection env map for metallic paint & wet asphalt glints
    this.scene.environment = createNightEnvironmentMap(this.renderer);

    // Custom sky dome with warm amber urban haze
    this.scene.add(createNightSkyDome());

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 900);

    // Cool moonlight + warm urban bounce hemisphere fill for crisp night readability
    const hemi = new THREE.HemisphereLight('#7286a8', '#6e4726', 1.38);
    this.scene.add(hemi);

    const moonDir = new THREE.DirectionalLight('#e4ecf8', 1.42);
    moonDir.position.set(140, 120, -240);
    this.scene.add(moonDir);

    // Warm city horizon rim light to catch car shoulders & spoilers
    const rimDir = new THREE.DirectionalLight('#ffb66b', 1.15);
    rimDir.position.set(-160, 65, 180);
    this.scene.add(rimDir);

    // 4 dynamic pooled warm sodium PointLights that leapfrog to closest lamps around player
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight('#ffbd6e', 52, 58, 1.25);
      this.scene.add(pl);
      this.leapLights.push(pl);
    }

    // Build city street circuit
    this.track = new StreetTrack();
    this.scene.add(this.track.group);

    // Pooled smoke, sparks & skid marks
    this.effects = new RaceEffects();
    this.scene.add(this.effects.group);

    this.scene.add(this.racerGroup);

    // Showroom / Garage hero car parked right on the wet start straight
    this.showroomRig = createCarRig(this.customization, true);
    this.placeShowroomCar();
    this.scene.add(this.showroomRig.root);

    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.emitHud();
    this.loop(this.lastFrameTime);
  }

  public getTrackMinimapData() {
    return {
      points: this.track.minimapPoints,
      bounds: this.track.minimapBounds,
    };
  }

  public getCustomization(): CarCustomization {
    return { ...this.customization };
  }

  public getTotalLaps(): number {
    return this.totalLaps;
  }

  public setTotalLaps(laps: number): void {
    this.totalLaps = laps;
    this.emitHud();
  }

  public setCarModel(modelId: CarModelId): void {
    this.customization.modelId = modelId;
    this.rebuildShowroomCar();
  }

  public setCarColor(color: string): void {
    this.customization.color = color;
    applyCarAppearance(this.showroomRig, color, this.customization.finish, this.customization.rimStyle);
  }

  public setCarFinish(finish: PaintFinish): void {
    this.customization.finish = finish;
    applyCarAppearance(this.showroomRig, this.customization.color, finish, this.customization.rimStyle);
  }

  public setRimStyle(rimStyle: RimStyle): void {
    this.customization.rimStyle = rimStyle;
    applyCarAppearance(this.showroomRig, this.customization.color, this.customization.finish, rimStyle);
  }

  public openGarage(): void {
    this.sound.unlock();
    this.mode = 'garage';
    this.clearRacers();
    this.showroomRig.root.visible = true;
    this.placeShowroomCar();
    this.sound.update(false, 0, 1, 0, 0, false);
    this.emitHud();
  }

  public returnToMenu(): void {
    this.mode = 'menu';
    this.clearRacers();
    this.showroomRig.root.visible = true;
    this.placeShowroomCar();
    this.sound.update(false, 0, 1, 0, 0, false);
    this.emitHud();
  }

  public startRace(): void {
    this.sound.unlock();
    this.effects.clearSkids();
    this.showroomRig.root.visible = false;
    this.clearRacers();

    // Starting grid: player starts 3rd or 4th for thrilling overtakes (actually 4th on grid)
    const gridSlots = [
      { s: -7, lat: -3.2 },
      { s: -12, lat: 3.2 },
      { s: -17, lat: -3.2 },
      { s: -22, lat: 3.2 },
    ];

    // 3 AI rivals in slots 0, 1, 2
    AI_RIVAL_PRESETS.forEach((preset, idx) => {
      const rig = createCarRig(
        { modelId: preset.modelId, color: preset.color, finish: 'gloss', rimStyle: preset.rim },
        false
      );
      this.racerGroup.add(rig.root);
      const state = createRacerState(
        `ai-${idx}`,
        preset.name,
        false,
        rig,
        this.track,
        gridSlots[idx].s,
        gridSlots[idx].lat,
        preset.skill
      );
      rig.root.position.copy(state.pos);
      rig.root.rotation.set(0, state.heading, 0);
      this.racers.push(state);
    });

    // Player in slot 3
    const pRig = createCarRig(this.customization, true);
    this.racerGroup.add(pRig.root);
    const pState = createRacerState(
      'player',
      'YOU',
      true,
      pRig,
      this.track,
      gridSlots[3].s,
      gridSlots[3].lat,
      1.0
    );
    pRig.root.position.copy(pState.pos);
    pRig.root.rotation.set(0, pState.heading, 0);
    this.racers.push(pState);

    this.mode = 'countdown';
    this.countdownTimer = 3.2;
    this.lastCountdownInt = 4;
    this.raceTime = 0;
    this.lapBannerText = null;
    this.lapBannerTimer = 0;
    this.camInitialized = false;
    this.shakeIntensity = 0;
    this.emitHud();
  }

  public togglePause(): void {
    if (this.mode === 'racing') {
      this.mode = 'paused';
      this.sound.update(false, 0, 1, 0, 0, false);
      this.emitHud();
    } else if (this.mode === 'paused') {
      this.mode = 'racing';
      this.lastFrameTime = performance.now();
      this.emitHud();
    }
  }

  public cycleCamera(): void {
    this.cameraMode = (this.cameraMode + 1) % 3;
    this.camInitialized = false;
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMute();
    this.emitHud();
  }

  public resetPlayerOnTrack(): void {
    const p = this.getPlayer();
    if (!p) return;
    const s = this.track.sampleAtS(p.projection.s);
    p.pos.copy(s.pos);
    p.vel.set(0, 0, 0);
    p.heading = Math.atan2(s.tangent.x, s.tangent.z);
    p.angularVel = 0;
    p.rig.root.position.copy(p.pos);
    p.rig.root.rotation.set(0, p.heading, 0);
  }

  public setTouchInput(partial: Partial<DriverInput>): void {
    this.sound.unlock();
    this.touchInput = { ...this.touchInput, ...partial };
  }

  private getPlayer(): RacerState | undefined {
    return this.racers.find((r) => r.isPlayer);
  }

  private placeShowroomCar(): void {
    const s = this.track.sampleAtS(-4);
    this.showroomRig.root.position.copy(s.pos);
    this.showroomRig.root.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
    this.showroomRig.body.rotation.set(0, 0, 0);
    this.showroomRig.nitroFlames.visible = false;
  }

  private rebuildShowroomCar(): void {
    this.scene.remove(this.showroomRig.root);
    this.showroomRig = createCarRig(this.customization, true);
    this.placeShowroomCar();
    this.scene.add(this.showroomRig.root);
  }

  private clearRacers(): void {
    while (this.racerGroup.children.length > 0) {
      this.racerGroup.remove(this.racerGroup.children[0]);
    }
    this.racers = [];
  }

  private readPlayerInput(): DriverInput {
    let throttle = this.touchInput.throttle;
    let brake = this.touchInput.brake;
    let steer = this.touchInput.steer;
    let drift = this.touchInput.drift;
    let nitro = this.touchInput.nitro;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    if (this.keys.has('Space')) drift = true;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyN') || this.keys.has('KeyE')) {
      nitro = true;
    }

    steer = THREE.MathUtils.clamp(steer, -1, 1);
    return { throttle, brake, steer, drift, nitro };
  }

  private updateLeapfrogLights(focusPos: THREE.Vector3): void {
    const lamps = this.track.lampPositions;
    if (lamps.length === 0) return;

    // Select 4 closest sodium streetlights around focus car without allocating big arrays
    const bestDist = [Infinity, Infinity, Infinity, Infinity];
    const bestIdx = [0, 0, 0, 0];

    for (let i = 0; i < lamps.length; i++) {
      const dsq = lamps[i].distanceToSquared(focusPos);
      if (dsq < bestDist[3]) {
        bestDist[3] = dsq;
        bestIdx[3] = i;
        for (let k = 3; k > 0 && bestDist[k] < bestDist[k - 1]; k--) {
          const td = bestDist[k - 1];
          bestDist[k - 1] = bestDist[k];
          bestDist[k] = td;
          const ti = bestIdx[k - 1];
          bestIdx[k - 1] = bestIdx[k];
          bestIdx[k] = ti;
        }
      }
    }

    for (let i = 0; i < this.leapLights.length; i++) {
      this.leapLights[i].position.copy(lamps[bestIdx[i]]);
    }
  }

  private spawnCarEffects(racer: RacerState, dt: number): void {
    if (racer.drifting && racer.speedKmh > 25) {
      racer.skidTimer += dt;
      if (racer.skidTimer >= 0.032) {
        racer.skidTimer = 0;
        const cos = Math.cos(racer.heading);
        const sin = Math.sin(racer.heading);
        for (const off of racer.rig.rearWheelOffsets) {
          const wx = racer.pos.x + off.x * cos + off.z * sin;
          const wz = racer.pos.z - off.x * sin + off.z * cos;
          const wPos = new THREE.Vector3(wx, racer.pos.y, wz);
          this.effects.addSkidMark(wPos, racer.heading, racer.pos.y);
          if (Math.random() < 0.72) {
            this.effects.spawnSmoke(wPos, racer.vel, racer.driftIntensity);
          }
        }
      }
    } else {
      racer.skidTimer = 0;
    }

    if (racer.collidedIntensity > 0.12 && racer.collisionPoint) {
      this.effects.spawnSparks(racer.collisionPoint, Math.round(4 + racer.collidedIntensity * 8));
      if (racer.isPlayer) {
        this.shakeIntensity = Math.max(this.shakeIntensity, racer.collidedIntensity * 0.48);
        this.sound.playCollision(racer.collidedIntensity);
      }
    }
  }

  private updateCamera(dt: number): void {
    if (this.mode === 'menu' || this.mode === 'garage') {
      const targetPos = this.showroomRig.root.position;
      if (!this.isDraggingOrbit) {
        if (this.menuOrbitPause > 0) {
          this.menuOrbitPause -= dt;
        } else {
          this.menuOrbitAngle += dt * (this.mode === 'garage' ? 0.2 : 0.16);
        }
      }
      const dist = this.mode === 'garage' ? 5.65 : 7.0;
      const height = this.mode === 'garage' ? 1.82 : 2.25;
      const lookOffset = this.mode === 'garage' ? 0.72 : 0.0;

      const camX = targetPos.x + Math.sin(this.menuOrbitAngle) * dist;
      const camZ = targetPos.z + Math.cos(this.menuOrbitAngle) * dist;
      const desiredPos = new THREE.Vector3(camX, targetPos.y + height, camZ);
      const desiredLook = new THREE.Vector3(targetPos.x + lookOffset, targetPos.y + 0.68, targetPos.z);

      this.camera.position.lerp(desiredPos, Math.min(1, dt * (this.isDraggingOrbit ? 14 : 4.2)));
      this.camera.lookAt(desiredLook);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 46, Math.min(1, dt * 4));
      this.camera.updateProjectionMatrix();
      this.updateLeapfrogLights(targetPos);
      return;
    }

    const player = this.getPlayer();
    if (!player) return;

    this.updateLeapfrogLights(player.pos);

    // Velocity-biased camera look so drifting showcases the dramatic side angle!
    const fwdX = Math.sin(player.heading);
    const fwdZ = Math.cos(player.heading);
    let camHeading = player.heading;
    if (this.cameraMode !== 2 && player.vel.lengthSq() > 36) {
      const velH = Math.atan2(player.vel.x, player.vel.z);
      let d = velH - player.heading;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      camHeading = player.heading + d * 0.42;
    }

    const cFwdX = Math.sin(camHeading);
    const cFwdZ = Math.cos(camHeading);

    let desiredPos: THREE.Vector3;
    let desiredLook: THREE.Vector3;
    let targetFov = 62;

    if (this.cameraMode === 2) {
      // Hood camera
      desiredPos = new THREE.Vector3(player.pos.x + fwdX * 0.85, player.pos.y + 1.18, player.pos.z + fwdZ * 0.85);
      desiredLook = new THREE.Vector3(player.pos.x + fwdX * 28, player.pos.y + 0.85, player.pos.z + fwdZ * 28);
      targetFov = 70 + (player.nitroActive ? 10 : Math.min(6, player.speedKmh / 40));
    } else if (this.cameraMode === 1) {
      // Close low aggressive chase
      desiredPos = new THREE.Vector3(player.pos.x - cFwdX * 6.0, player.pos.y + 2.05, player.pos.z - cFwdZ * 6.0);
      desiredLook = new THREE.Vector3(player.pos.x + fwdX * 8, player.pos.y + 0.95, player.pos.z + fwdZ * 8);
      targetFov = 66 + (player.nitroActive ? 12 : Math.min(7, player.speedKmh / 36));
    } else {
      // Standard dynamic chase
      const spdPull = Math.min(1.4, player.speedKmh / 180);
      desiredPos = new THREE.Vector3(
        player.pos.x - cFwdX * (7.6 + spdPull),
        player.pos.y + 2.95 + spdPull * 0.15,
        player.pos.z - cFwdZ * (7.6 + spdPull)
      );
      desiredLook = new THREE.Vector3(player.pos.x + fwdX * 7.5, player.pos.y + 1.05, player.pos.z + fwdZ * 7.5);
      targetFov = 62 + (player.nitroActive ? 13 : Math.min(8, player.speedKmh / 34));
    }

    if (!this.camInitialized || this.cameraMode === 2) {
      this.camPosSmooth.copy(desiredPos);
      this.camLookSmooth.copy(desiredLook);
      this.camInitialized = true;
    } else {
      const followRate = this.cameraMode === 1 ? 10 : 8.2;
      this.camPosSmooth.lerp(desiredPos, Math.min(1, dt * followRate));
      this.camLookSmooth.lerp(desiredLook, Math.min(1, dt * 12));
    }

    // Subtle micro-shake on nitro or guardrail bump
    let shake = this.shakeIntensity;
    if (player.nitroActive) shake = Math.max(shake, 0.065);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.9);

    const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 0.7 : 0;

    this.camera.position.set(this.camPosSmooth.x + sx, this.camPosSmooth.y + sy, this.camPosSmooth.z);
    this.camera.lookAt(this.camLookSmooth);

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
      this.camera.updateProjectionMatrix();
    }
  }

  private getSortedStandings(): RacerState[] {
    return [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
  }

  private emitHud(): void {
    const player = this.getPlayer();
    const sorted = this.getSortedStandings();
    const playerPosIdx = sorted.findIndex((r) => r.isPlayer);

    this.onHudUpdate({
      mode: this.mode,
      speedKmh: player?.speedKmh ?? 0,
      gear: player?.gear ?? 1,
      nitro: player?.nitroAmount ?? 1,
      nitroActive: player?.nitroActive ?? false,
      position: playerPosIdx >= 0 ? playerPosIdx + 1 : 1,
      totalRacers: Math.max(1, this.racers.length),
      lap: player ? Math.min(player.lap, this.totalLaps) : 1,
      totalLaps: this.totalLaps,
      raceTime: this.raceTime,
      bestLapTime: player?.bestLapTime ?? Infinity,
      drifting: player?.drifting ?? false,
      currentDriftPoints: Math.round(player?.currentDriftPoints ?? 0),
      driftCombo: player?.driftCombo ?? 1,
      totalDriftScore: player?.totalDriftScore ?? 0,
      maxDriftCombo: player?.maxDriftCombo ?? 1,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      wrongWay: player?.wrongWay ?? false,
      cameraMode: this.cameraMode,
      muted: this.sound.isMuted(),
      lapBannerText: this.lapBannerText,
      minimapCars: this.racers.map((r) => ({
        x: r.pos.x,
        z: r.pos.z,
        heading: r.heading,
        isPlayer: r.isPlayer,
        color: '#' + r.rig.paintMaterial.color.getHexString(),
      })),
      standings: sorted.map((r, i) => ({
        name: r.name,
        isPlayer: r.isPlayer,
        finishTime: r.finished ? r.finishTime : this.raceTime + (i + 1) * 1.4,
        position: i + 1,
      })),
    });
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.lapBannerTimer > 0) {
      this.lapBannerTimer -= dt;
      if (this.lapBannerTimer <= 0) this.lapBannerText = null;
    }

    if (this.mode === 'countdown') {
      this.countdownTimer -= dt;
      const curInt = Math.ceil(this.countdownTimer);
      if (curInt < this.lastCountdownInt && curInt >= 1 && curInt <= 3) {
        this.lastCountdownInt = curInt;
        this.sound.playCountdownBeep(false);
      }
      if (this.countdownTimer <= 0) {
        this.mode = 'racing';
        this.sound.playCountdownBeep(true);
        this.lapBannerText = 'انطلق! GO!';
        this.lapBannerTimer = 1.25;
      }
      // Subtle revving idle audio during countdown
      const input = this.readPlayerInput();
      this.sound.update(true, input.throttle * 0.25, 1, input.throttle, 0, false);
    } else if (this.mode === 'racing') {
      this.raceTime += dt;
      const player = this.getPlayer();
      const playerProgress = player?.totalProgress ?? 0;

      for (const r of this.racers) {
        const input = r.isPlayer && !r.finished
          ? this.readPlayerInput()
          : computeAIInput(r, this.track, playerProgress, dt);

        stepRacerPhysics(r, input, this.track, dt, this.raceTime, this.totalLaps, (finisher, done) => {
          if (finisher.isPlayer) {
            this.sound.playLapChime(done);
            if (done) {
              this.mode = 'finished';
              this.emitHud();
            } else {
              this.lapBannerText =
                finisher.lap === this.totalLaps
                  ? 'اللفة الأخيرة! FINAL LAP'
                  : `اللفة ${finisher.lap} / ${this.totalLaps}`;
              this.lapBannerTimer = 1.9;
            }
          }
        });
        this.spawnCarEffects(r, dt);
      }

      resolveCarCollisions(this.racers);

      if (player) {
        const input = this.readPlayerInput();
        this.sound.update(
          true,
          player.speedKmh / (player.spec.maxSpeed * 3.6),
          Math.max(1, player.gear),
          input.throttle,
          player.driftIntensity,
          player.nitroActive
        );
      }
    } else if (this.mode === 'finished') {
      // Gentle cinematic victory cruise for finished player
      const player = this.getPlayer();
      const pProg = player?.totalProgress ?? 0;
      for (const r of this.racers) {
        const ai = computeAIInput(r, this.track, pProg, dt);
        stepRacerPhysics(r, ai, this.track, dt, this.raceTime, this.totalLaps);
      }
      this.sound.update(false, 0, 1, 0, 0, false);
    }

    this.effects.update(dt);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    // Emit HUD snapshot ~24Hz to keep React/DOM overhead minimal
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.04) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.sound.unlock();
    this.keys.add(e.code);

    if (e.code === 'KeyC' && (this.mode === 'racing' || this.mode === 'countdown')) {
      this.cycleCamera();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.mode === 'racing' || this.mode === 'paused') this.togglePause();
      else if (this.mode === 'garage') this.returnToMenu();
    } else if (e.code === 'KeyR' && this.mode === 'racing') {
      this.resetPlayerOnTrack();
    } else if (e.code === 'KeyM') {
      this.toggleMute();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.mode !== 'menu' && this.mode !== 'garage') return;
    this.isDraggingOrbit = true;
    this.lastPointerX = e.clientX;
    this.menuOrbitPause = 2.6;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingOrbit) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.menuOrbitAngle -= dx * 0.0085;
    this.menuOrbitPause = 2.6;
  };

  private handlePointerUp = (): void => {
    this.isDraggingOrbit = false;
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.sound.update(false, 0, 1, 0, 0, false);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
