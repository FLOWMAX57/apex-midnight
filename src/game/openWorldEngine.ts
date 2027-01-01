import * as THREE from 'three';
import {
  CHARACTERS,
  CharacterId,
  COUNTRIES,
  CountryId,
  getOpenWorldVehicleSpec,
  GraphicsQuality,
  loadOpenWorldSave,
  MissionDef,
  MISSIONS,
  OPEN_WORLD_VEHICLES,
  OpenWorldSave,
  persistOpenWorldSave,
  TouchStyle,
  TransmissionMode,
  VehicleId,
  WeatherMode,
  WorldPoi,
} from './worldData';
import {
  createOpenWorldVehicleRig,
  createPlayerCharacterMesh,
  OpenWorldVehicleRig,
  updateEmergencyLights,
} from './openWorldCar';
import { buildInteriorRoom, buildOpenWorldRegion, OpenWorldRegion, RoadSegment } from './openWorldScene';
import { WorldTrafficSystem } from './openWorldTraffic';
import { SoundEngine } from './audio';

export interface OpenWorldSnapshot {
  country: CountryId;
  countryNameAr: string;
  cityNameAr: string;
  money: number;
  speedKmh: number;
  gear: number; // -1=R, 0=N, 1..6
  transmission: TransmissionMode;
  fuel: number; // 0..100
  vehicleHealth: number; // 0..100
  nitro: number; // 0..1
  energy: number; // 0..100
  hunger: number; // 0..100
  timeOfDay: number; // 0..24
  weather: WeatherMode;
  graphics: GraphicsQuality;
  touchStyle: TouchStyle;
  characterId: CharacterId;
  activeVehicle: VehicleId;
  activeVehicleNameAr: string;
  headlightsOn: boolean;
  sirenOn: boolean;
  hasSiren: boolean;
  onFoot: boolean;
  insideInterior: 'cafe' | 'apartment' | 'workshop' | null;
  interiorPoiNameAr: string | null;
  cameraMode: number;
  muted: boolean;
  prompt: { textAr: string; subAr: string; actionType: string } | null;
  toast: string | null;
  activeMission: {
    def: MissionDef;
    phase: 'toStart' | 'toTarget';
    timeLeft: number;
    distanceM: number;
  } | null;
  gpsTarget: { x: number; z: number; label: string; distanceM: number; angleDiff: number } | null;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  roads: RoadSegment[];
  pois: WorldPoi[];
  save: OpenWorldSave;
}

export interface OpenWorldTouchInput {
  throttle: number;
  brake: number;
  steer: number;
  drift: boolean;
  nitro: boolean;
}

export class OpenWorldEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sound = new SoundEngine();

  private save: OpenWorldSave;
  private region!: OpenWorldRegion;
  private traffic!: WorldTrafficSystem;
  private playerRig!: OpenWorldVehicleRig;
  private playerChar!: THREE.Group;

  // Interior room scene container (isolated underground at y = -120 so zero interference!)
  private interiorGroup = new THREE.Group();
  private insideInterior: 'cafe' | 'apartment' | 'workshop' | null = null;
  private interiorPoi: WorldPoi | null = null;
  private returnOutsidePos = new THREE.Vector3();

  // 3D golden beacon guiding player to active GPS / Mission destination
  private beaconGroup = new THREE.Group();
  private gpsWaypoint: { x: number; z: number; label: string } | null = null;

  // Physics & input state
  private pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private heading = Math.PI;
  private speed = 0;
  private gear = 1;
  private wheelSpin = 0;
  private nitro = 1.0;
  private headlightsOn = false;
  private sirenOn = false;
  private onFoot = false;
  private cameraMode = 0;
  private totalTime = 0;
  private bumpCooldown = 0;
  private shakeAmt = 0;
  private walkPhase = 0;

  private keys = new Set<string>();
  private touch: OpenWorldTouchInput = { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false };

  // Active mission state
  private activeMission: { def: MissionDef; phase: 'toStart' | 'toTarget'; timeLeft: number } | null = null;
  private nearPoi: WorldPoi | null = null;
  private toastText: string | null = null;
  private toastTimer = 0;

  private rafId = 0;
  private lastNow = 0;
  private hudTimer = 0;
  private running = false;
  private disposed = false;
  private readonly onUpdate: (snap: OpenWorldSnapshot) => void;

  constructor(container: HTMLElement, onUpdate: (snap: OpenWorldSnapshot) => void) {
    this.container = container;
    this.onUpdate = onUpdate;
    this.save = loadOpenWorldSave();

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.save.graphics === 'high' ? 2 : 1.5));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = this.save.graphics !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.3,
      1400
    );

    this.hemiLight = new THREE.HemisphereLight('#b8d4f0', '#586154', 1.25);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff6e5', 2.4);
    this.sunLight.position.set(120, 180, -100);
    this.sunLight.castShadow = this.save.graphics === 'high';
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.sunLight);

    // 3D GPS / Mission glowing vertical beacon column
    const colGeo = new THREE.CylinderGeometry(1.4, 1.4, 38, 12, 1, true);
    const colMat = new THREE.MeshBasicMaterial({
      color: '#f5b041',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const col = new THREE.Mesh(colGeo, colMat);
    col.position.y = 19;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.6, 24),
      new THREE.MeshBasicMaterial({ color: '#ffd06b', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.2;
    this.beaconGroup.add(col, ring);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    this.interiorGroup.position.set(0, -120, 0);
    this.scene.add(this.interiorGroup);

    // Build initial saved country & entities
    this.loadCountryRegion(this.save.country, this.save.posX, this.save.posZ, this.save.heading);
    this.spawnPlayerVehicle(this.save.activeVehicle);
    this.spawnCharacter();

    this.bindEvents();
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastNow = performance.now();
    this.sound.unlock();
    this.renderer.domElement.style.display = 'block';
    this.emit();
    this.loop(this.lastNow);
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.sound.update(false, 0, 1, 0, 0, false);
    this.saveGame(false);
    this.renderer.domElement.style.display = 'none';
  }

  public getSave(): OpenWorldSave {
    return this.save;
  }

  public showToast(msg: string, dur = 3.0): void {
    this.toastText = msg;
    this.toastTimer = dur;
    this.emit();
  }

  private loadCountryRegion(countryId: CountryId, spawnX: number, spawnZ: number, heading: number): void {
    if (this.region) {
      this.scene.remove(this.region.group);
      this.region.dispose();
    }
    if (this.traffic) {
      this.scene.remove(this.traffic.group);
    }

    this.save.country = countryId;
    this.region = buildOpenWorldRegion(countryId);
    this.scene.add(this.region.group);

    this.traffic = new WorldTrafficSystem();
    this.scene.add(this.traffic.group);

    this.pos.set(spawnX, this.region.getHeight(spawnX, spawnZ), spawnZ);
    this.vel.set(0, 0, 0);
    this.heading = heading;
    this.region.setLightsIntensity(this.sunLight, this.hemiLight, this.scene, this.save.timeOfDay, this.save.weather);
    this.saveGame(false);
  }

  private spawnPlayerVehicle(vehicleId: VehicleId): void {
    if (this.playerRig) this.scene.remove(this.playerRig.root);
    const color = this.save.vehicleColors[vehicleId];
    this.playerRig = createOpenWorldVehicleRig(vehicleId, color, true);
    this.playerRig.root.position.copy(this.pos);
    this.playerRig.root.rotation.y = this.heading;
    this.scene.add(this.playerRig.root);
    this.save.activeVehicle = vehicleId;
  }

  private spawnCharacter(): void {
    if (this.playerChar) this.scene.remove(this.playerChar);
    const profile = CHARACTERS.find((c) => c.id === this.save.characterId) ?? CHARACTERS[0];
    this.playerChar = createPlayerCharacterMesh(profile);
    this.playerChar.visible = this.onFoot;
    this.scene.add(this.playerChar);
  }

  public setTouchInput(partial: Partial<OpenWorldTouchInput>): void {
    this.sound.unlock();
    this.touch = { ...this.touch, ...partial };
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMute();
    this.emit();
  }

  public cycleCamera(): void {
    this.cameraMode = (this.cameraMode + 1) % 3;
    this.emit();
  }

  public toggleHeadlights(): void {
    this.headlightsOn = !this.headlightsOn;
    this.showToast(this.headlightsOn ? 'تم تشغيل الأضواء الأمامية' : 'تم إطفاء الأضواء الأمامية', 1.6);
    this.emit();
  }

  public toggleSiren(): void {
    if (!this.playerRig.spec.hasSiren) return;
    this.sirenOn = !this.sirenOn;
    this.showToast(this.sirenOn ? 'تشغيل صافرة الطوارئ!' : 'إيقاف صافرة الطوارئ', 1.6);
    this.emit();
  }

  public toggleTransmission(): void {
    this.save.transmission = this.save.transmission === 'auto' ? 'manual' : 'auto';
    this.showToast(this.save.transmission === 'manual' ? 'ناقل الحركة: يدوي (Q/E)' : 'ناقل الحركة: أوتوماتيكي', 2.0);
    this.emit();
  }

  public shiftGear(delta: number): void {
    if (this.save.transmission !== 'manual') return;
    this.gear = THREE.MathUtils.clamp(this.gear + delta, -1, 6);
    this.emit();
  }

  public setWeather(w: WeatherMode): void {
    this.save.weather = w;
    this.region.setLightsIntensity(this.sunLight, this.hemiLight, this.scene, this.save.timeOfDay, w);
    this.emit();
  }

  public setTimeOfDay(hour: number): void {
    this.save.timeOfDay = ((hour % 24) + 24) % 24;
    this.region.setLightsIntensity(this.sunLight, this.hemiLight, this.scene, this.save.timeOfDay, this.save.weather);
    this.emit();
  }

  public setGraphics(q: GraphicsQuality): void {
    this.save.graphics = q;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1));
    this.renderer.shadowMap.enabled = q !== 'low';
    this.sunLight.castShadow = q === 'high';
    this.emit();
  }

  public setTouchStyle(style: TouchStyle): void {
    this.save.touchStyle = style;
    this.saveGame(false);
    this.emit();
  }

  public setCharacter(id: CharacterId): void {
    this.save.characterId = id;
    this.spawnCharacter();
    this.saveGame(false);
    this.emit();
  }

  public saveGame(notify = true): void {
    if (!this.insideInterior) {
      this.save.posX = this.pos.x;
      this.save.posZ = this.pos.z;
      this.save.heading = this.heading;
    }
    persistOpenWorldSave(this.save);
    if (notify) this.showToast('تم حفظ تقدمك بنجاح ✓');
  }

  public loadGame(): void {
    this.save = loadOpenWorldSave();
    this.insideInterior = null;
    this.interiorGroup.clear();
    this.onFoot = false;
    this.loadCountryRegion(this.save.country, this.save.posX, this.save.posZ, this.save.heading);
    this.spawnPlayerVehicle(this.save.activeVehicle);
    this.spawnCharacter();
    this.showToast('تم تحميل الحفظ بنجاح ✓');
  }

  public buyOrSelectVehicle(id: VehicleId, color?: string): void {
    const spec = getOpenWorldVehicleSpec(id);
    if (color) this.save.vehicleColors[id] = color;

    if (!this.save.ownedVehicles.includes(id)) {
      if (this.save.money < spec.price) {
        this.showToast(`الرصيد غير كافٍ (مطلوب $${spec.price})`);
        return;
      }
      this.save.money -= spec.price;
      this.save.ownedVehicles.push(id);
      this.showToast(`تم شراء ${spec.nameAr}!`);
    } else {
      this.showToast(`تم اختيار ${spec.nameAr}`);
    }

    this.save.fuel = 100;
    this.save.vehicleHealth = 100;
    this.spawnPlayerVehicle(id);
    this.saveGame(false);
    this.emit();
  }

  public sellVehicle(id: VehicleId): void {
    if (id === 'kaze' || this.save.ownedVehicles.length <= 1) {
      this.showToast('لا يمكن بيع مركبتك الأساسية');
      return;
    }
    if (!this.save.ownedVehicles.includes(id)) return;
    const spec = getOpenWorldVehicleSpec(id);
    this.save.ownedVehicles = this.save.ownedVehicles.filter((v) => v !== id);
    this.save.money += spec.sellPrice;
    if (this.save.activeVehicle === id) {
      this.spawnPlayerVehicle(this.save.ownedVehicles[0]);
    }
    this.showToast(`تم بيع ${spec.nameAr} مقابل $${spec.sellPrice}`);
    this.saveGame(false);
    this.emit();
  }

  public setVehicleColor(hex: string): void {
    this.save.vehicleColors[this.save.activeVehicle] = hex;
    this.playerRig.paintMaterial.color.set(hex);
    this.playerRig.paintMaterial.needsUpdate = true;
    this.saveGame(false);
    this.emit();
  }

  public quickRepair(): void {
    const cost = Math.max(80, Math.round((100 - this.save.vehicleHealth) * 3));
    if (this.save.vehicleHealth >= 99) {
      this.showToast('المركبة سليمة بالكامل!');
      return;
    }
    if (this.save.money < cost) {
      this.showToast(`تحتاج $${cost} للإصلاح`);
      return;
    }
    this.save.money -= cost;
    this.save.vehicleHealth = 100;
    this.showToast(`تم إصلاح المركبة (-$${cost}) ✓`);
    this.saveGame(false);
    this.emit();
  }

  public refuelFull(): void {
    const cost = Math.max(30, Math.round((100 - this.save.fuel) * 1.4));
    if (this.save.fuel >= 99) {
      this.showToast('خزان الوقود ممتلئ!');
      return;
    }
    if (this.save.money < cost) {
      this.showToast(`تحتاج $${cost} للتزود بالوقود`);
      return;
    }
    this.save.money -= cost;
    this.save.fuel = 100;
    this.showToast(`تم ملء خزان الوقود (-$${cost}) ✓`);
    this.saveGame(false);
    this.emit();
  }

  public buyFood(): void {
    if (this.save.money < 45) {
      this.showToast('تحتاج $45 لشراء وجبة');
      return;
    }
    this.save.money -= 45;
    this.save.hunger = 100;
    this.save.energy = Math.min(100, this.save.energy + 25);
    this.showToast('وجبة لذيذة! الطاقة والشبع ارتفعا (-$45)');
    this.saveGame(false);
    this.emit();
  }

  public restAndSleep(): void {
    this.save.energy = 100;
    this.setTimeOfDay((this.save.timeOfDay + 7) % 24);
    this.showToast('أخذت قسطاً من الراحة واستعدت كامل طاقتك (+7 ساعات)');
    this.saveGame(false);
    this.emit();
  }

  public travelToCountry(targetId: CountryId, mode: 'border' | 'flight' | 'map'): void {
    const target = COUNTRIES[targetId];
    const unlocked = this.save.unlockedCountries.includes(targetId);

    if (!unlocked) {
      if (this.save.money < target.visaPrice) {
        this.showToast(`تحتاج تأشيرة ${target.nameAr} بقيمة $${target.visaPrice}`);
        return;
      }
      this.save.money -= target.visaPrice;
      this.save.unlockedCountries.push(targetId);
      this.showToast(`تم إصدار جواز السفر والتأشيرة إلى ${target.nameAr}! (-$${target.visaPrice})`, 4.0);
    } else if (mode === 'flight') {
      if (this.save.money >= 150) this.save.money -= 150;
      this.showToast(`رحلة جوية وصلت إلى مطار ${target.nameAr} ✓`, 3.5);
    } else {
      this.showToast(`مرحباً بك في ${target.nameAr}!`, 3.5);
    }

    this.insideInterior = null;
    this.interiorGroup.clear();
    this.onFoot = false;
    this.loadCountryRegion(targetId, target.spawn.x, target.spawn.z, target.spawn.heading);
    this.spawnPlayerVehicle(this.save.activeVehicle);

    // Complete international travel mission if active!
    if (this.activeMission && this.activeMission.def.targetCountry === targetId) {
      this.completeActiveMission();
    }
    this.emit();
  }

  public setGpsWaypoint(x: number, z: number, label: string): void {
    this.gpsWaypoint = { x, z, label };
    this.showToast(`GPS: تم تحديد الوجهة ← ${label}`, 2.5);
    this.emit();
  }

  public saveCurrentFavorite(): void {
    const label = `${COUNTRIES[this.save.country].nameAr} (${Math.round(this.pos.x)}, ${Math.round(this.pos.z)})`;
    this.save.favorites.push({
      id: `fav-${Date.now()}`,
      label,
      country: this.save.country,
      x: Math.round(this.pos.x),
      z: Math.round(this.pos.z),
    });
    this.showToast('تم حفظ الموقع في المفضلة ★');
    this.saveGame(false);
    this.emit();
  }

  public startMission(missionId: string): void {
    const def = MISSIONS.find((m) => m.id === missionId);
    if (!def) return;
    if (def.country !== this.save.country) {
      this.showToast(`هذه المهمة في ${COUNTRIES[def.country].nameAr} — سافر إلى هناك أولاً`);
      return;
    }
    this.activeMission = {
      def,
      phase: 'toStart',
      timeLeft: def.timeLimitSec,
    };
    this.setGpsWaypoint(def.startX, def.startZ, def.titleAr);
    this.emit();
  }

  public cancelMission(): void {
    this.activeMission = null;
    this.gpsWaypoint = null;
    this.showToast('تم إلغاء المهمة');
    this.emit();
  }

  private completeActiveMission(): void {
    if (!this.activeMission) return;
    const m = this.activeMission.def;
    this.save.money += m.reward;
    if (!this.save.completedMissions.includes(m.id)) {
      this.save.completedMissions.push(m.id);
    }
    this.sound.playLapChime(true);
    this.showToast(`أحسنت! اكتملت "${m.titleAr}" (+$${m.reward})`, 4.2);
    this.activeMission = null;
    this.gpsWaypoint = null;
    this.saveGame(false);
  }

  public enterInterior(poi: WorldPoi): void {
    if (!poi.interiorType) return;
    this.returnOutsidePos.copy(this.pos);
    this.insideInterior = poi.interiorType;
    this.interiorPoi = poi;
    this.interiorGroup.clear();
    const room = buildInteriorRoom(poi.interiorType);
    this.interiorGroup.add(room);

    // If entering Workshop, park the player's actual vehicle right on the hydraulic lift (Photo 4!)
    if (poi.interiorType === 'workshop') {
      this.playerRig.root.visible = true;
      this.playerRig.root.position.set(0, -119.76, 0);
      this.playerRig.root.rotation.set(0, 0.35, 0);
      this.playerChar.visible = false;
    } else {
      this.playerRig.root.visible = false;
      this.playerChar.visible = true;
      this.playerChar.position.set(0, -120, 2.5);
      this.playerChar.rotation.y = Math.PI;
    }
    this.sound.update(false, 0, 1, 0, 0, false);
    this.emit();
  }

  public exitInterior(): void {
    if (!this.insideInterior) return;
    this.insideInterior = null;
    this.interiorPoi = null;
    this.interiorGroup.clear();
    this.pos.copy(this.returnOutsidePos);
    this.playerRig.root.visible = true;
    this.playerRig.root.position.copy(this.pos);
    this.playerRig.root.rotation.y = this.heading;
    this.playerChar.visible = this.onFoot;
    this.emit();
  }

  public triggerInteract(): void {
    this.sound.unlock();
    if (this.insideInterior) {
      if (this.insideInterior === 'workshop') this.quickRepair();
      else if (this.insideInterior === 'cafe') this.buyFood();
      else this.restAndSleep();
      return;
    }
    if (this.nearPoi) {
      const p = this.nearPoi;
      if (p.type === 'gas') {
        this.refuelFull();
        return;
      }
      if (p.type === 'property' && p.propertyPrice && !this.save.ownedProperties.includes(p.id)) {
        if (this.save.money < p.propertyPrice) {
          this.showToast(`تحتاج $${p.propertyPrice} لامتلاك العقار`);
          return;
        }
        this.save.money -= p.propertyPrice;
        this.save.ownedProperties.push(p.id);
        this.showToast(`مبروك! اشتريت ${p.nameAr} ✓`);
        this.saveGame(false);
        return;
      }
      if (p.enterable && p.interiorType) {
        this.enterInterior(p);
        return;
      }
      if (p.type === 'border' && p.targetCountry) {
        this.travelToCountry(p.targetCountry, 'border');
        return;
      }
      if (p.type === 'airport') {
        const nextCountry = this.region.country.connectedCountries[0];
        this.travelToCountry(nextCountry, 'flight');
        return;
      }
    }

    // Toggle enter / exit vehicle on foot!
    this.onFoot = !this.onFoot;
    this.playerChar.visible = this.onFoot;
    if (this.onFoot) {
      this.vel.set(0, 0, 0);
      this.speed = 0;
      this.playerChar.position.set(this.pos.x + 2.2, this.pos.y, this.pos.z);
      this.showToast('خرجت من المركبة — اضغط F للركوب مجدداً', 2.0);
    } else {
      this.showToast('عدت لقيادة المركبة', 1.6);
    }
    this.emit();
  }

  private readInput(): OpenWorldTouchInput {
    let throttle = this.touch.throttle;
    let brake = this.touch.brake;
    let steer = this.touch.steer;
    let drift = this.touch.drift;
    let nitro = this.touch.nitro;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    if (this.keys.has('Space')) drift = true;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) nitro = true;

    return { throttle, brake, steer: THREE.MathUtils.clamp(steer, -1, 1), drift, nitro };
  }

  private updatePhysics(dt: number): void {
    const inp = this.readInput();
    const spec = this.playerRig.spec;

    // Gentle real-time clock progression & hunger/energy sim
    this.save.timeOfDay = (this.save.timeOfDay + dt * 0.015) % 24;
    this.save.hunger = Math.max(5, this.save.hunger - dt * 0.08);
    this.save.energy = Math.max(5, this.save.energy - dt * 0.05);

    const sunElev = Math.sin(((this.save.timeOfDay - 6) / 24) * Math.PI * 2);
    const isNight = sunElev < 0.08;
    this.region.setLightsIntensity(this.sunLight, this.hemiLight, this.scene, this.save.timeOfDay, this.save.weather);

    // Interior inspection camera
    if (this.insideInterior) {
      const ang = this.totalTime * 0.25;
      const dist = this.insideInterior === 'workshop' ? 7.2 : 6.4;
      const camX = Math.sin(ang) * dist;
      const camZ = Math.cos(ang) * dist;
      this.camera.position.set(camX, -117.4, camZ);
      this.camera.lookAt(0, -118.8, -0.5);
      return;
    }

    if (this.onFoot) {
      const walkSpd = 6.5;
      this.heading -= inp.steer * 2.5 * dt;
      const move = (inp.throttle - inp.brake) * walkSpd;
      this.pos.x += Math.sin(this.heading) * move * dt;
      this.pos.z += Math.cos(this.heading) * move * dt;
      this.pos.y = this.region.getHeight(this.pos.x, this.pos.z);

      this.playerChar.position.copy(this.pos);
      this.playerChar.rotation.y = this.heading;
      if (Math.abs(move) > 0.2) {
        this.walkPhase += dt * 10;
        const ud = this.playerChar.userData as { leftLeg: THREE.Mesh; rightLeg: THREE.Mesh; leftArm: THREE.Mesh; rightArm: THREE.Mesh };
        ud.leftLeg.rotation.x = Math.sin(this.walkPhase) * 0.55;
        ud.rightLeg.rotation.x = -Math.sin(this.walkPhase) * 0.55;
        ud.leftArm.rotation.x = -Math.sin(this.walkPhase) * 0.45;
        ud.rightArm.rotation.x = Math.sin(this.walkPhase) * 0.45;
      }

      this.camera.position.lerp(
        new THREE.Vector3(this.pos.x - Math.sin(this.heading) * 6.2, this.pos.y + 3.1, this.pos.z - Math.cos(this.heading) * 6.2),
        Math.min(1, dt * 8)
      );
      this.camera.lookAt(this.pos.x, this.pos.y + 1.35, this.pos.z);
      this.sound.update(false, 0, 1, 0, 0, false);
      return;
    }

    // Vehicle Physics
    const outOfFuel = spec.fuelBurnRate > 0 && this.save.fuel <= 0.1;
    const healthFactor = THREE.MathUtils.lerp(0.48, 1.0, this.save.vehicleHealth / 100);
    const maxSpd = spec.maxSpeed * healthFactor * (outOfFuel ? 0.18 : 1.0);

    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = -Math.cos(this.heading);
    const rz = Math.sin(this.heading);

    let fwd = this.vel.x * fx + this.vel.z * fz;
    let lat = this.vel.x * rx + this.vel.z * rz;

    // Transmission: Auto or Manual gear cap
    let gearCap = maxSpd;
    if (this.save.transmission === 'manual') {
      if (this.gear === 0) gearCap = 0;
      else if (this.gear === -1) gearCap = 14;
      else gearCap = maxSpd * (this.gear / 6) * 1.08;
    } else {
      this.gear = fwd < -0.6 ? -1 : Math.min(6, Math.max(1, Math.floor((Math.max(0, fwd) / Math.max(1, spec.maxSpeed)) * 5.8) + 1));
    }

    const nitroOn = inp.nitro && this.nitro > 0.03 && inp.throttle > 0.1 && !outOfFuel && !spec.isTwoWheel;
    if (nitroOn) {
      this.nitro = Math.max(0, this.nitro - dt * 0.25);
      fwd += 18 * dt;
    } else {
      this.nitro = Math.min(1, this.nitro + dt * 0.05);
    }

    if (inp.throttle > 0 && !outOfFuel) {
      const burn = spec.fuelBurnRate * inp.throttle * dt * 0.4;
      this.save.fuel = Math.max(0, this.save.fuel - burn);
      if (this.save.transmission === 'manual' && this.gear === -1) {
        fwd = Math.max(-14, fwd - spec.accel * 0.55 * dt);
      } else if (this.save.transmission === 'manual' && this.gear === 0) {
        // neutral
      } else {
        fwd += spec.accel * inp.throttle * healthFactor * dt;
      }
    }

    if (inp.brake > 0) {
      if (fwd > 1.2) fwd -= spec.brakeForce * inp.brake * dt;
      else fwd = Math.max(-15, fwd - spec.accel * 0.52 * inp.brake * dt);
    }

    fwd -= fwd * (inp.throttle > 0.05 ? 0.18 : 0.85) * dt;
    fwd = THREE.MathUtils.clamp(fwd, -16, nitroOn ? gearCap * 1.2 : Math.max(2, gearCap));

    const steerRate = THREE.MathUtils.clamp(Math.abs(fwd) / 8, 0, 1) * spec.handling * (inp.drift ? 2.6 : 2.0) * (fwd >= -0.2 ? 1 : -1);
    this.heading -= inp.steer * steerRate * dt;

    const nfx = Math.sin(this.heading);
    const nfz = Math.cos(this.heading);
    const nrx = -Math.cos(this.heading);
    const nrz = Math.sin(this.heading);

    const grip = inp.drift ? spec.driftGrip : spec.grip;
    lat *= Math.exp(-grip * dt);
    this.vel.set(nfx * fwd + nrx * lat, 0, nfz * fwd + nrz * lat);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // World boundary clamp
    const lim = this.region.boundsHalf;
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -lim, lim);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -lim, lim);

    // Building solid collisions + realistic damage feedback
    for (const col of this.region.colliders) {
      const pad = 1.6;
      if (this.pos.x > col.minX - pad && this.pos.x < col.maxX + pad && this.pos.z > col.minZ - pad && this.pos.z < col.maxZ + pad) {
        const dL = Math.abs(this.pos.x - (col.minX - pad));
        const dR = Math.abs(col.maxX + pad - this.pos.x);
        const dT = Math.abs(this.pos.z - (col.minZ - pad));
        const dB = Math.abs(col.maxZ + pad - this.pos.z);
        const m = Math.min(dL, dR, dT, dB);
        if (m === dL) this.pos.x = col.minX - pad;
        else if (m === dR) this.pos.x = col.maxX + pad;
        else if (m === dT) this.pos.z = col.minZ - pad;
        else this.pos.z = col.maxZ + pad;

        const impact = Math.abs(fwd);
        if (impact > 8) {
          const dmg = Math.min(18, impact * 0.25);
          this.save.vehicleHealth = Math.max(5, this.save.vehicleHealth - dmg);
          this.shakeAmt = Math.max(this.shakeAmt, 0.35);
          this.sound.playCollision(Math.min(1, impact / 30));
        }
        this.vel.multiplyScalar(0.32);
        fwd *= 0.3;
      }
    }

    // Speed bump & pothole suspension jolts
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    if (this.bumpCooldown <= 0 && Math.abs(fwd) > 6) {
      for (const b of this.region.bumps) {
        if (Math.abs(this.pos.x - b.x) < b.halfW && Math.abs(this.pos.z - b.z) < b.halfD) {
          this.shakeAmt = b.kind === 'bump' ? 0.22 : 0.3;
          this.bumpCooldown = 0.55;
          if (b.kind === 'pothole' && Math.abs(fwd) > 22) {
            this.save.vehicleHealth = Math.max(5, this.save.vehicleHealth - 1.5);
          }
          break;
        }
      }
    }

    // Living traffic & pedestrians update + collisions
    const trafficHit = this.traffic.update(dt, this.totalTime, this.region.trafficLights, this.pos, isNight, true);
    if (trafficHit.hitCar) {
      this.vel.multiplyScalar(0.5);
      this.save.vehicleHealth = Math.max(5, this.save.vehicleHealth - 3.5);
      this.shakeAmt = 0.35;
      this.sound.playCollision(0.6);
    }

    this.pos.y = this.region.getHeight(this.pos.x, this.pos.z);
    this.speed = Math.abs(fwd);
    this.wheelSpin += fwd * dt * 2.2;

    // Update vehicle 3D transform, suspension roll/lean (extra lean for motorcycles & bicycles!)
    this.playerRig.root.position.copy(this.pos);
    this.playerRig.root.rotation.y = this.heading;
    const leanFactor = spec.isTwoWheel ? 0.34 : 0.065;
    this.playerRig.body.rotation.z = THREE.MathUtils.lerp(this.playerRig.body.rotation.z, -inp.steer * leanFactor * Math.min(1, this.speed / 12), Math.min(1, dt * 10));
    this.playerRig.body.rotation.x = THREE.MathUtils.lerp(this.playerRig.body.rotation.x, inp.brake > 0.2 && fwd > 2 ? 0.04 : inp.throttle > 0.2 ? -0.025 : 0, Math.min(1, dt * 8));
    for (const w of this.playerRig.wheels) w.rotation.x = this.wheelSpin;
    for (const p of this.playerRig.frontWheelPivots) p.rotation.y = -inp.steer * 0.42;

    this.playerRig.brakeLightMat.color.set(inp.brake > 0.15 ? '#ff332a' : '#96161c');
    const hlVisible = this.headlightsOn || isNight;
    this.playerRig.headlightBeam.visible = hlVisible;
    if (this.playerRig.headlightSpot) this.playerRig.headlightSpot.visible = hlVisible;
    updateEmergencyLights(this.playerRig, this.totalTime, this.sirenOn);

    // Check POIs discovery & nearest prompt
    this.nearPoi = null;
    for (const poi of this.region.country.pois) {
      const d = Math.hypot(this.pos.x - poi.x, this.pos.z - poi.z);
      if (d < poi.radius + 10 && !this.save.discoveredPois.includes(poi.id)) {
        this.save.discoveredPois.push(poi.id);
        this.showToast(`تم اكتشاف منطقة جديدة: ${poi.nameAr} (+$150)`, 3.2);
        this.save.money += 150;
      }
      if (d < poi.radius) {
        this.nearPoi = poi;
      }
    }

    // Active Mission timer & completion checks
    if (this.activeMission) {
      if (this.activeMission.def.timeLimitSec > 0) {
        this.activeMission.timeLeft -= dt;
        if (this.activeMission.timeLeft <= 0) {
          this.showToast(`فشلت المهمة "${this.activeMission.def.titleAr}" — انتهى الوقت!`);
          this.activeMission = null;
          this.gpsWaypoint = null;
        }
      }
      if (this.activeMission) {
        const m = this.activeMission.def;
        const tx = this.activeMission.phase === 'toStart' ? m.startX : m.targetX;
        const tz = this.activeMission.phase === 'toStart' ? m.startZ : m.targetZ;
        if (Math.hypot(this.pos.x - tx, this.pos.z - tz) < 18) {
          if (this.activeMission.phase === 'toStart' && !m.targetCountry) {
            this.activeMission.phase = 'toTarget';
            this.gpsWaypoint = { x: m.targetX, z: m.targetZ, label: m.titleAr };
            this.sound.playLapChime(false);
            this.showToast(`تم الانطلاق! توجّه نحو الهدف`, 3.0);
          } else if (!m.targetCountry) {
            this.completeActiveMission();
          }
        }
      }
    }

    // Update 3D guidance beacon
    if (this.gpsWaypoint) {
      this.beaconGroup.visible = true;
      this.beaconGroup.position.set(this.gpsWaypoint.x, 0, this.gpsWaypoint.z);
    } else {
      this.beaconGroup.visible = false;
    }

    // Camera modes
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.6);
    const sx = (Math.random() - 0.5) * this.shakeAmt;
    const sy = (Math.random() - 0.5) * this.shakeAmt * 0.6;
    const dist = this.cameraMode === 1 ? 6.2 : this.cameraMode === 2 ? -0.6 : spec.length > 6 ? 11.5 : 8.2;
    const height = this.cameraMode === 1 ? 2.15 : this.cameraMode === 2 ? spec.height * 0.92 : spec.length > 6 ? 4.4 : 3.05;

    const desiredPos = new THREE.Vector3(this.pos.x - nfx * dist + sx, this.pos.y + height + sy, this.pos.z - nfz * dist);
    const lookAtPos = new THREE.Vector3(this.pos.x + nfx * (this.cameraMode === 2 ? 22 : 7), this.pos.y + 1.05, this.pos.z + nfz * (this.cameraMode === 2 ? 22 : 7));

    this.camera.position.lerp(desiredPos, this.cameraMode === 2 ? 1 : Math.min(1, dt * 8.5));
    this.camera.lookAt(lookAtPos);
    const targetFov = nitroOn ? 74 : 62 + Math.min(8, this.speed / 10);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 5));
    this.camera.updateProjectionMatrix();

    // Engine Web Audio synthesis (quiet bicycle!)
    this.sound.update(
      spec.enginePitchBase > 0,
      this.speed / Math.max(1, spec.maxSpeed),
      Math.max(1, Math.abs(this.gear)),
      inp.throttle,
      inp.drift && this.speed > 10 ? 0.85 : 0,
      nitroOn
    );
  }

  private getPrompt(): OpenWorldSnapshot['prompt'] {
    if (this.insideInterior) {
      if (this.insideInterior === 'workshop') return { textAr: 'إصلاح وتعديل المركبة (F)', subAr: 'اضغط Esc للخروج إلى الشارع', actionType: 'repair' };
      if (this.insideInterior === 'cafe') return { textAr: 'شراء وجبة طعام $45 (F)', subAr: 'اضغط Esc للخروج إلى الشارع', actionType: 'food' };
      return { textAr: 'النوم واستعادة الطاقة (F)', subAr: 'اضغط Esc للخروج إلى الشارع', actionType: 'sleep' };
    }
    if (!this.nearPoi) return null;
    const p = this.nearPoi;
    if (p.type === 'gas') return { textAr: 'تزود بالوقود بالكامل (F)', subAr: p.nameAr, actionType: 'gas' };
    if (p.type === 'workshop') return { textAr: 'دخول ورشة الصيانة (F)', subAr: p.nameAr, actionType: 'enter' };
    if (p.type === 'cafe') return { textAr: 'دخول المقهى والسوبرماركت (F)', subAr: p.nameAr, actionType: 'enter' };
    if (p.type === 'hotel') return { textAr: 'دخول الفندق للراحة (F)', subAr: p.nameAr, actionType: 'enter' };
    if (p.type === 'property') {
      const owned = this.save.ownedProperties.includes(p.id);
      return {
        textAr: owned ? 'دخول منزلك (F)' : `شراء ${p.nameAr} ($${p.propertyPrice}) (F)`,
        subAr: p.descriptionAr ?? '',
        actionType: owned ? 'enter' : 'buy_property',
      };
    }
    if (p.type === 'border' && p.targetCountry) {
      const target = COUNTRIES[p.targetCountry];
      const unlocked = this.save.unlockedCountries.includes(p.targetCountry);
      return {
        textAr: unlocked ? `عبور الحدود إلى ${target.nameAr} (F)` : `شراء تأشيرة ${target.nameAr} $${target.visaPrice} (F)`,
        subAr: p.nameAr,
        actionType: 'border',
      };
    }
    if (p.type === 'airport') return { textAr: 'فتح رحلات المطار الدولي (F)', subAr: p.nameAr, actionType: 'airport' };
    return null;
  }

  private emit(): void {
    const c = this.region.country;
    const spec = this.playerRig.spec;
    let gps: OpenWorldSnapshot['gpsTarget'] = null;
    if (this.gpsWaypoint) {
      const dx = this.gpsWaypoint.x - this.pos.x;
      const dz = this.gpsWaypoint.z - this.pos.z;
      const dist = Math.round(Math.hypot(dx, dz));
      let angleDiff = Math.atan2(dx, dz) - this.heading;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      gps = { x: this.gpsWaypoint.x, z: this.gpsWaypoint.z, label: this.gpsWaypoint.label, distanceM: dist, angleDiff };
    }

    this.onUpdate({
      country: c.id,
      countryNameAr: c.nameAr,
      cityNameAr: c.pois[0]?.nameAr ?? c.nameEn,
      money: Math.round(this.save.money),
      speedKmh: Math.round(this.speed * 3.6),
      gear: this.gear,
      transmission: this.save.transmission,
      fuel: Math.round(this.save.fuel),
      vehicleHealth: Math.round(this.save.vehicleHealth),
      nitro: this.nitro,
      energy: Math.round(this.save.energy),
      hunger: Math.round(this.save.hunger),
      timeOfDay: this.save.timeOfDay,
      weather: this.save.weather,
      graphics: this.save.graphics,
      touchStyle: this.save.touchStyle,
      characterId: this.save.characterId,
      activeVehicle: this.save.activeVehicle,
      activeVehicleNameAr: spec.nameAr,
      headlightsOn: this.headlightsOn,
      sirenOn: this.sirenOn,
      hasSiren: Boolean(spec.hasSiren),
      onFoot: this.onFoot,
      insideInterior: this.insideInterior,
      interiorPoiNameAr: this.interiorPoi?.nameAr ?? null,
      cameraMode: this.cameraMode,
      muted: this.sound.isMuted(),
      prompt: this.getPrompt(),
      toast: this.toastText,
      activeMission: this.activeMission
        ? {
            def: this.activeMission.def,
            phase: this.activeMission.phase,
            timeLeft: Math.max(0, Math.round(this.activeMission.timeLeft)),
            distanceM: gps?.distanceM ?? 0,
          }
        : null,
      gpsTarget: gps,
      playerX: this.pos.x,
      playerZ: this.pos.z,
      playerHeading: this.heading,
      roads: this.region.roads,
      pois: c.pois,
      save: this.save,
    });
  }

  private loop = (now: number): void => {
    if (!this.running || this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(Math.max((now - this.lastNow) / 1000, 0.001), 0.05);
    this.lastNow = now;
    this.totalTime += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    this.updatePhysics(dt);
    this.region.updateDayNight(this.save.timeOfDay, this.save.weather, this.save.graphics, dt, this.camera.position);
    this.renderer.render(this.scene, this.camera);

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emit();
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.running) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    this.sound.unlock();
    this.keys.add(e.code);

    if (e.code === 'KeyF') this.triggerInteract();
    else if (e.code === 'KeyC') this.cycleCamera();
    else if (e.code === 'KeyL') this.toggleHeadlights();
    else if (e.code === 'KeyH') this.toggleSiren();
    else if (e.code === 'KeyQ') this.shiftGear(-1);
    else if (e.code === 'KeyE') this.shiftGear(1);
    else if (e.code === 'KeyG') this.toggleTransmission();
    else if (e.code === 'Escape' && this.insideInterior) this.exitInterior();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
  }

  public getVehicleCatalog() {
    return OPEN_WORLD_VEHICLES;
  }

  public dispose(): void {
    this.disposed = true;
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
