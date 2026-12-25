export type CarModelId = 'kaze' | 'voltana' | 'brutus';
export type PaintFinish = 'gloss' | 'matte';
export type RimStyle = 'gold' | 'silver' | 'bronze' | 'dark';

export interface CarSpec {
  id: CarModelId;
  name: string;
  nameAr: string;
  classLabel: string;
  maxSpeed: number; // m/s (visual km/h = m/s * 3.6)
  accel: number; // m/s^2
  brakeForce: number; // m/s^2
  handling: number; // steering responsiveness multiplier
  driftGrip: number; // lateral damping while drifting (lower = wider slide)
  normalGrip: number; // lateral damping during normal grip driving
  nitroPower: number; // extra acceleration during nitro
  nitroCapacity: number; // seconds of full burn
  mass: number;
  length: number;
  width: number;
  height: number;
  wheelBase: number;
  trackWidth: number;
  wheelRadius: number;
  defaultColor: string;
  defaultRim: RimStyle;
  stats: {
    speed: number; // 0-100
    accel: number; // 0-100
    drift: number; // 0-100
    nitro: number; // 0-100
  };
}

export interface PaintSwatch {
  id: string;
  nameAr: string;
  hex: string;
}

export const PAINT_SWATCHES: PaintSwatch[] = [
  { id: 'crimson', nameAr: 'أحمر سباق', hex: '#b8252a' },
  { id: 'gold', nameAr: 'ذهبي عنبري', hex: '#c88c2f' },
  { id: 'obsidian', nameAr: 'أسود ليلي', hex: '#1c1f26' },
  { id: 'pearl', nameAr: 'أبيض لؤلؤي', hex: '#e5e4e0' },
  { id: 'copper', nameAr: 'نحاسي غروب', hex: '#b85328' },
  { id: 'emerald', nameAr: 'أخضر زمردي', hex: '#1e5b47' },
  { id: 'slate', nameAr: 'رمادي معدني', hex: '#555d68' },
  { id: 'cobalt', nameAr: 'أزرق داكن', hex: '#1f4478' },
];

export const RIM_STYLES: { id: RimStyle; nameAr: string; hex: string; metalness: number; roughness: number }[] = [
  { id: 'gold', nameAr: 'ذهبي', hex: '#cfa152', metalness: 0.9, roughness: 0.28 },
  { id: 'silver', nameAr: 'فضي', hex: '#d4d8de', metalness: 0.92, roughness: 0.22 },
  { id: 'bronze', nameAr: 'برونزي', hex: '#9c724b', metalness: 0.86, roughness: 0.32 },
  { id: 'dark', nameAr: 'أسود مطفي', hex: '#282b30', metalness: 0.65, roughness: 0.45 },
];

export const CAR_SPECS: CarSpec[] = [
  {
    id: 'kaze',
    name: 'KAZE GT',
    nameAr: 'كازي جي تي',
    classLabel: 'متوازنة · تفحيط',
    maxSpeed: 68, // ~245 km/h
    accel: 24,
    brakeForce: 40,
    handling: 1.08,
    driftGrip: 2.15,
    normalGrip: 9.2,
    nitroPower: 22,
    nitroCapacity: 4.5,
    mass: 1.0,
    length: 4.5,
    width: 1.98,
    height: 1.24,
    wheelBase: 2.68,
    trackWidth: 1.66,
    wheelRadius: 0.34,
    defaultColor: '#b8252a',
    defaultRim: 'gold',
    stats: { speed: 82, accel: 84, drift: 96, nitro: 84 },
  },
  {
    id: 'voltana',
    name: 'VOLTANA R',
    nameAr: 'فولتانا آر',
    classLabel: 'سرعة قصوى',
    maxSpeed: 74, // ~266 km/h
    accel: 26.5,
    brakeForce: 44,
    handling: 1.15,
    driftGrip: 2.65,
    normalGrip: 10.6,
    nitroPower: 20,
    nitroCapacity: 4.0,
    mass: 0.95,
    length: 4.65,
    width: 2.06,
    height: 1.12,
    wheelBase: 2.75,
    trackWidth: 1.74,
    wheelRadius: 0.35,
    defaultColor: '#c88c2f',
    defaultRim: 'dark',
    stats: { speed: 97, accel: 92, drift: 82, nitro: 78 },
  },
  {
    id: 'brutus',
    name: 'BRUTUS V8',
    nameAr: 'بروتوس V8',
    classLabel: 'عزم ونيترو',
    maxSpeed: 65.5, // ~236 km/h
    accel: 27.5,
    brakeForce: 37,
    handling: 0.98,
    driftGrip: 1.95,
    normalGrip: 8.4,
    nitroPower: 26.5,
    nitroCapacity: 5.2,
    mass: 1.22,
    length: 4.82,
    width: 2.08,
    height: 1.32,
    wheelBase: 2.84,
    trackWidth: 1.76,
    wheelRadius: 0.37,
    defaultColor: '#1c1f26',
    defaultRim: 'bronze',
    stats: { speed: 78, accel: 95, drift: 91, nitro: 98 },
  },
];

export interface CarCustomization {
  modelId: CarModelId;
  color: string;
  finish: PaintFinish;
  rimStyle: RimStyle;
}

export const DEFAULT_CUSTOMIZATION: CarCustomization = {
  modelId: 'kaze',
  color: '#b8252a',
  finish: 'gloss',
  rimStyle: 'gold',
};

export function getCarSpec(id: CarModelId): CarSpec {
  return CAR_SPECS.find((c) => c.id === id) ?? CAR_SPECS[0];
}

export const TRACK_CONFIG = {
  roadWidth: 19.5,
  shoulderWidth: 1.8,
  curbWidth: 0.85,
  wallOffset: 11.4,
  lampSpacing: 34,
  samples: 640,
};

export const AI_RIVAL_PRESETS: { name: string; modelId: CarModelId; color: string; rim: RimStyle; skill: number }[] = [
  { name: 'TARIQ', modelId: 'voltana', color: '#e5e4e0', rim: 'silver', skill: 0.96 },
  { name: 'OMAR', modelId: 'brutus', color: '#b85328', rim: 'dark', skill: 0.91 },
  { name: 'YOUSEF', modelId: 'kaze', color: '#1e5b47', rim: 'gold', skill: 0.86 },
];
