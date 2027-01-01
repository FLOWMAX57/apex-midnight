import { CarModelId } from './config';

export type CountryId = 'aurelia' | 'daharia' | 'nordval';
export type WeatherMode = 'clear' | 'fog' | 'rain' | 'storm';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type TransmissionMode = 'auto' | 'manual';
export type TouchStyle = 'buttons' | 'joystick';
export type CharacterId = 'rami' | 'sara' | 'khaled';

export type VehicleId =
  | CarModelId
  | 'sedan'
  | 'suv'
  | 'truck'
  | 'bus'
  | 'police'
  | 'ambulance'
  | 'taxi'
  | 'motorcycle'
  | 'bicycle';

export type VehicleCategory =
  | 'sports'
  | 'family'
  | 'suv'
  | 'truck'
  | 'bus'
  | 'emergency'
  | 'taxi'
  | 'moto'
  | 'bike';

export interface OpenWorldVehicleSpec {
  id: VehicleId;
  name: string;
  nameAr: string;
  category: VehicleCategory;
  categoryAr: string;
  price: number;
  sellPrice: number;
  maxSpeed: number; // m/s
  accel: number; // m/s^2
  brakeForce: number; // m/s^2
  handling: number;
  grip: number;
  driftGrip: number;
  mass: number;
  fuelCapacity: number; // liters
  fuelBurnRate: number; // L/sec at full throttle
  maxHealth: number;
  length: number;
  width: number;
  height: number;
  defaultColor: string;
  hasSiren?: boolean;
  isTwoWheel?: boolean;
  enginePitchBase: number;
  stats: { speed: number; accel: number; control: number; durability: number };
}

export const OPEN_WORLD_VEHICLES: OpenWorldVehicleSpec[] = [
  {
    id: 'kaze',
    name: 'KAZE GT',
    nameAr: 'كازي جي تي',
    category: 'sports',
    categoryAr: 'رياضية',
    price: 0,
    sellPrice: 0,
    maxSpeed: 64,
    accel: 23,
    brakeForce: 38,
    handling: 1.12,
    grip: 9.0,
    driftGrip: 2.2,
    mass: 1.0,
    fuelCapacity: 60,
    fuelBurnRate: 1.25,
    maxHealth: 100,
    length: 4.5,
    width: 1.98,
    height: 1.24,
    defaultColor: '#b8252a',
    enginePitchBase: 66,
    stats: { speed: 84, accel: 85, control: 92, durability: 68 },
  },
  {
    id: 'voltana',
    name: 'VOLTANA R',
    nameAr: 'فولتانا آر',
    category: 'sports',
    categoryAr: 'رياضية خارقة',
    price: 6500,
    sellPrice: 4500,
    maxSpeed: 74,
    accel: 27,
    brakeForce: 44,
    handling: 1.18,
    grip: 10.6,
    driftGrip: 2.6,
    mass: 0.96,
    fuelCapacity: 68,
    fuelBurnRate: 1.65,
    maxHealth: 95,
    length: 4.65,
    width: 2.06,
    height: 1.12,
    defaultColor: '#c88c2f',
    enginePitchBase: 86,
    stats: { speed: 98, accel: 95, control: 90, durability: 60 },
  },
  {
    id: 'brutus',
    name: 'BRUTUS V8',
    nameAr: 'بروتوس V8',
    category: 'sports',
    categoryAr: 'ماسل كلاسيكية',
    price: 4200,
    sellPrice: 2900,
    maxSpeed: 66,
    accel: 25.5,
    brakeForce: 36,
    handling: 1.0,
    grip: 8.4,
    driftGrip: 1.95,
    mass: 1.22,
    fuelCapacity: 74,
    fuelBurnRate: 1.55,
    maxHealth: 118,
    length: 4.82,
    width: 2.08,
    height: 1.32,
    defaultColor: '#1c1f26',
    enginePitchBase: 48,
    stats: { speed: 86, accel: 91, control: 76, durability: 82 },
  },
  {
    id: 'sedan',
    name: 'SOLARIS LX',
    nameAr: 'سولاريس عائلية',
    category: 'family',
    categoryAr: 'عائلية',
    price: 1600,
    sellPrice: 1100,
    maxSpeed: 46,
    accel: 15.5,
    brakeForce: 32,
    handling: 0.98,
    grip: 8.6,
    driftGrip: 3.1,
    mass: 1.12,
    fuelCapacity: 58,
    fuelBurnRate: 0.8,
    maxHealth: 110,
    length: 4.62,
    width: 1.88,
    height: 1.42,
    defaultColor: '#3f5a75',
    enginePitchBase: 55,
    stats: { speed: 62, accel: 60, control: 80, durability: 76 },
  },
  {
    id: 'suv',
    name: 'ATLAS 4X4',
    nameAr: 'أطلس دفع رباعي',
    category: 'suv',
    categoryAr: 'دفع رباعي',
    price: 2800,
    sellPrice: 1900,
    maxSpeed: 48,
    accel: 16.5,
    brakeForce: 31,
    handling: 0.92,
    grip: 8.8,
    driftGrip: 3.2,
    mass: 1.45,
    fuelCapacity: 85,
    fuelBurnRate: 1.15,
    maxHealth: 145,
    length: 4.9,
    width: 2.08,
    height: 1.84,
    defaultColor: '#4c5c4a',
    enginePitchBase: 44,
    stats: { speed: 64, accel: 66, control: 78, durability: 92 },
  },
  {
    id: 'truck',
    name: 'TITAN HAUL',
    nameAr: 'شاحنة تايتان ثقيلة',
    category: 'truck',
    categoryAr: 'نقل ثقيل',
    price: 5400,
    sellPrice: 3800,
    maxSpeed: 38,
    accel: 10.5,
    brakeForce: 26,
    handling: 0.66,
    grip: 7.4,
    driftGrip: 3.4,
    mass: 2.6,
    fuelCapacity: 150,
    fuelBurnRate: 1.6,
    maxHealth: 220,
    length: 7.8,
    width: 2.48,
    height: 3.05,
    defaultColor: '#d0d3d8',
    enginePitchBase: 32,
    stats: { speed: 46, accel: 42, control: 58, durability: 100 },
  },
  {
    id: 'bus',
    name: 'METRO BUS',
    nameAr: 'حافلة المدينة',
    category: 'bus',
    categoryAr: 'حافلات',
    price: 4800,
    sellPrice: 3300,
    maxSpeed: 39,
    accel: 10.0,
    brakeForce: 26,
    handling: 0.62,
    grip: 7.2,
    driftGrip: 3.5,
    mass: 2.4,
    fuelCapacity: 140,
    fuelBurnRate: 1.5,
    maxHealth: 200,
    length: 8.6,
    width: 2.45,
    height: 2.95,
    defaultColor: '#d4822b',
    enginePitchBase: 34,
    stats: { speed: 48, accel: 40, control: 55, durability: 96 },
  },
  {
    id: 'police',
    name: 'INTERCEPTOR PD',
    nameAr: 'دورية الشرطة',
    category: 'emergency',
    categoryAr: 'شرطة',
    price: 3900,
    sellPrice: 2600,
    maxSpeed: 62,
    accel: 22.5,
    brakeForce: 39,
    handling: 1.08,
    grip: 9.4,
    driftGrip: 2.5,
    mass: 1.25,
    fuelCapacity: 70,
    fuelBurnRate: 1.15,
    maxHealth: 145,
    length: 4.8,
    width: 1.98,
    height: 1.48,
    defaultColor: '#16181f',
    hasSiren: true,
    enginePitchBase: 60,
    stats: { speed: 82, accel: 82, control: 88, durability: 88 },
  },
  {
    id: 'ambulance',
    name: 'MED-UNIT 911',
    nameAr: 'سيارة الإسعاف',
    category: 'emergency',
    categoryAr: 'إسعاف',
    price: 3600,
    sellPrice: 2400,
    maxSpeed: 49,
    accel: 16.0,
    brakeForce: 33,
    handling: 0.85,
    grip: 8.2,
    driftGrip: 3.2,
    mass: 1.75,
    fuelCapacity: 92,
    fuelBurnRate: 1.1,
    maxHealth: 165,
    length: 5.75,
    width: 2.22,
    height: 2.48,
    defaultColor: '#f2f0ea',
    hasSiren: true,
    enginePitchBase: 42,
    stats: { speed: 66, accel: 62, control: 72, durability: 94 },
  },
  {
    id: 'taxi',
    name: 'CITY TAXI',
    nameAr: 'تاكسي المدينة',
    category: 'taxi',
    categoryAr: 'أجرة',
    price: 1900,
    sellPrice: 1300,
    maxSpeed: 49,
    accel: 17.0,
    brakeForce: 34,
    handling: 1.02,
    grip: 8.8,
    driftGrip: 2.9,
    mass: 1.1,
    fuelCapacity: 62,
    fuelBurnRate: 0.78,
    maxHealth: 112,
    length: 4.6,
    width: 1.9,
    height: 1.46,
    defaultColor: '#eab328',
    enginePitchBase: 54,
    stats: { speed: 66, accel: 65, control: 84, durability: 76 },
  },
  {
    id: 'motorcycle',
    name: 'APEX R1',
    nameAr: 'دراجة نارية R1',
    category: 'moto',
    categoryAr: 'دراجات نارية',
    price: 2600,
    sellPrice: 1800,
    maxSpeed: 68,
    accel: 29.0,
    brakeForce: 38,
    handling: 1.38,
    grip: 9.8,
    driftGrip: 2.8,
    mass: 0.45,
    fuelCapacity: 22,
    fuelBurnRate: 0.42,
    maxHealth: 68,
    length: 2.25,
    width: 0.85,
    height: 1.24,
    defaultColor: '#c9342b',
    isTwoWheel: true,
    enginePitchBase: 98,
    stats: { speed: 92, accel: 98, control: 96, durability: 42 },
  },
  {
    id: 'bicycle',
    name: 'VELO CITY',
    nameAr: 'دراجة هوائية',
    category: 'bike',
    categoryAr: 'دراجات هوائية',
    price: 350,
    sellPrice: 200,
    maxSpeed: 18,
    accel: 12.0,
    brakeForce: 22,
    handling: 1.45,
    grip: 10.5,
    driftGrip: 4.5,
    mass: 0.16,
    fuelCapacity: 100,
    fuelBurnRate: 0.0, // zero fuel!
    maxHealth: 50,
    length: 1.85,
    width: 0.62,
    height: 1.15,
    defaultColor: '#2a9d8f',
    isTwoWheel: true,
    enginePitchBase: 0,
    stats: { speed: 24, accel: 48, control: 100, durability: 30 },
  },
];

export function getOpenWorldVehicleSpec(id: VehicleId): OpenWorldVehicleSpec {
  return OPEN_WORLD_VEHICLES.find((v) => v.id === id) ?? OPEN_WORLD_VEHICLES[0];
}

export type PoiType =
  | 'city'
  | 'village'
  | 'gas'
  | 'workshop'
  | 'cafe'
  | 'hotel'
  | 'hospital'
  | 'police'
  | 'school'
  | 'mall'
  | 'port'
  | 'airport'
  | 'border'
  | 'property'
  | 'landmark'
  | 'parking';

export interface WorldPoi {
  id: string;
  nameAr: string;
  nameEn: string;
  type: PoiType;
  x: number;
  z: number;
  radius: number;
  enterable?: boolean;
  interiorType?: 'cafe' | 'apartment' | 'workshop';
  targetCountry?: CountryId;
  propertyPrice?: number;
  descriptionAr?: string;
}

export interface CountrySpec {
  id: CountryId;
  nameAr: string;
  nameEn: string;
  biomeAr: string;
  visaPrice: number;
  groundColor: string;
  accentColor: string;
  roadColor: string;
  dirtColor: string;
  waterColor: string;
  fogColorDay: string;
  fogColorNight: string;
  buildingPalette: string[];
  worldMapPos: { x: number; y: number }; // percentage 0..100
  connectedCountries: CountryId[];
  spawn: { x: number; z: number; heading: number };
  pois: WorldPoi[];
}

export const COUNTRIES: Record<CountryId, CountrySpec> = {
  aurelia: {
    id: 'aurelia',
    nameAr: 'جمهورية أوريليا',
    nameEn: 'Aurelia',
    biomeAr: 'مدينة ساحلية وميناء تجاري',
    visaPrice: 0,
    groundColor: '#2d3b2c',
    accentColor: '#e9a43d',
    roadColor: '#25262c',
    dirtColor: '#69573f',
    waterColor: '#16384d',
    fogColorDay: '#b9cad8',
    fogColorNight: '#12151c',
    buildingPalette: ['#242730', '#2d3138', '#453e38', '#1f2832', '#3a342f'],
    worldMapPos: { x: 26, y: 58 },
    connectedCountries: ['daharia', 'nordval'],
    spawn: { x: 0, z: 36, heading: Math.PI },
    pois: [
      { id: 'aur-city', nameAr: 'وسط نيو أوريليا', nameEn: 'New Aurelia Downtown', type: 'city', x: 0, z: 0, radius: 22, descriptionAr: 'الحي المالي وناطحات السحاب' },
      { id: 'aur-gas', nameAr: 'محطة وقود الميناء', nameEn: 'Harbor Gas Station', type: 'gas', x: -62, z: 75, radius: 13, descriptionAr: 'تزود بالوقود هنا' },
      { id: 'aur-shop', nameAr: 'ورشة التعديل والصيانة', nameEn: 'Apex Workshop', type: 'workshop', x: 74, z: 66, radius: 13, enterable: true, interiorType: 'workshop', descriptionAr: 'إصلاح وتعديل السيارة' },
      { id: 'aur-cafe', nameAr: 'مقهى وسوبرماركت الكورنيش', nameEn: 'Corner Cafe & Market', type: 'cafe', x: -64, z: -28, radius: 11, enterable: true, interiorType: 'cafe', descriptionAr: 'شراء الطعام والشراب' },
      { id: 'aur-hotel', nameAr: 'فندق أوريليا بلازا', nameEn: 'Aurelia Plaza Hotel', type: 'hotel', x: 64, z: -48, radius: 12, enterable: true, interiorType: 'apartment', descriptionAr: 'النوم واستعادة الطاقة' },
      { id: 'aur-home', nameAr: 'شقة الكورنيش (للتمليك)', nameEn: 'Seafront Apartment', type: 'property', x: 118, z: -120, radius: 12, enterable: true, interiorType: 'apartment', propertyPrice: 4500, descriptionAr: 'تملك شقة للراحة والحفظ' },
      { id: 'aur-hosp', nameAr: 'المستشفى المركزي', nameEn: 'Central Hospital', type: 'hospital', x: -125, z: -120, radius: 16, descriptionAr: 'وجهة مهام الإسعاف والإنقاذ' },
      { id: 'aur-police', nameAr: 'قيادة الشرطة', nameEn: 'Police HQ', type: 'police', x: 130, z: 18, radius: 15, descriptionAr: 'مركز مهام الشرطة' },
      { id: 'aur-school', nameAr: 'جامعة أوريليا', nameEn: 'Aurelia University', type: 'school', x: -145, z: 45, radius: 16 },
      { id: 'aur-mall', nameAr: 'المول التجاري الكبير', nameEn: 'Grand Mall', type: 'mall', x: 5, z: -145, radius: 18 },
      { id: 'aur-port', nameAr: 'ميناء أوريليا البحري', nameEn: 'Aurelia Port', type: 'port', x: -245, z: -230, radius: 22, descriptionAr: 'نقطة تحميل البضائع الثقيلة' },
      { id: 'aur-village', nameAr: 'قرية سيرا الساحلية', nameEn: 'Serra Village', type: 'village', x: -255, z: 220, radius: 22, descriptionAr: 'قرية هادئة بطرق ترابية' },
      { id: 'aur-airport', nameAr: 'مطار أوريليا الدولي', nameEn: 'Aurelia Intl Airport', type: 'airport', x: 265, z: -245, radius: 26, descriptionAr: 'السفر الجوي للدول الأخرى' },
      { id: 'aur-border-dah', nameAr: 'معبر حدود ديهاريا', nameEn: 'Daharia Border Gate', type: 'border', x: 350, z: 160, radius: 18, targetCountry: 'daharia', descriptionAr: 'طريق دولي إلى ديهاريا' },
      { id: 'aur-border-nor', nameAr: 'معبر حدود نوردفال', nameEn: 'Nordval Border Gate', type: 'border', x: 0, z: -365, radius: 18, targetCountry: 'nordval', descriptionAr: 'طريق دولي إلى نوردفال' },
      { id: 'aur-park', nameAr: 'مواقف الساحة الرئيسية', nameEn: 'Central Parking', type: 'parking', x: 18, z: 120, radius: 14 },
    ],
  },
  daharia: {
    id: 'daharia',
    nameAr: 'سلطنة ديهاريا',
    nameEn: 'Daharia',
    biomeAr: 'صحراء ذهبية وواحات وطرق سريعة',
    visaPrice: 1200,
    groundColor: '#a68252',
    accentColor: '#f29f38',
    roadColor: '#2a2724',
    dirtColor: '#8d6a42',
    waterColor: '#1f6468',
    fogColorDay: '#dfbe92',
    fogColorNight: '#211912',
    buildingPalette: ['#a88d6c', '#8f7254', '#5c4d3e', '#bfa37e', '#38322c'],
    worldMapPos: { x: 74, y: 66 },
    connectedCountries: ['aurelia', 'nordval'],
    spawn: { x: 0, z: 36, heading: Math.PI },
    pois: [
      { id: 'dah-city', nameAr: 'وسط مدينة الرمال', nameEn: 'Al-Rimal City', type: 'city', x: 0, z: 0, radius: 22, descriptionAr: 'أبراج صحراوية وحديثة' },
      { id: 'dah-gas', nameAr: 'محطة وقود الصحراء', nameEn: 'Dune Fuel Stop', type: 'gas', x: -64, z: 75, radius: 13 },
      { id: 'dah-shop', nameAr: 'ورشة الرمال السريعة', nameEn: 'Desert Tuners', type: 'workshop', x: 74, z: 66, radius: 13, enterable: true, interiorType: 'workshop' },
      { id: 'dah-cafe', nameAr: 'مقهى الواحة الشرقي', nameEn: 'Oasis Cafe', type: 'cafe', x: -64, z: -28, radius: 11, enterable: true, interiorType: 'cafe' },
      { id: 'dah-hotel', nameAr: 'فندق قصر الشمس', nameEn: 'Sun Palace Hotel', type: 'hotel', x: 64, z: -48, radius: 12, enterable: true, interiorType: 'apartment' },
      { id: 'dah-home', nameAr: 'فيلا الواحة (للتمليك)', nameEn: 'Oasis Villa', type: 'property', x: 118, z: -120, radius: 12, enterable: true, interiorType: 'apartment', propertyPrice: 5200 },
      { id: 'dah-hosp', nameAr: 'مستشفى ديهاريا', nameEn: 'Daharia Medical', type: 'hospital', x: -125, z: -120, radius: 16 },
      { id: 'dah-police', nameAr: 'شرطة الطرق الصحراوية', nameEn: 'Desert Patrol HQ', type: 'police', x: 130, z: 18, radius: 15 },
      { id: 'dah-village', nameAr: 'قرية واحة النخيل', nameEn: 'Palm Oasis Village', type: 'village', x: -245, z: 215, radius: 24, descriptionAr: 'واحة خضراء وقرية ريفية' },
      { id: 'dah-landmark', nameAr: 'قمة الكثبان الذهبية', nameEn: 'Golden Dunes View', type: 'landmark', x: -250, z: -225, radius: 22 },
      { id: 'dah-airport', nameAr: 'مطار ديهاريا الدولي', nameEn: 'Daharia Intl Airport', type: 'airport', x: 265, z: -245, radius: 26 },
      { id: 'dah-border-aur', nameAr: 'معبر حدود أوريليا', nameEn: 'Aurelia Border Gate', type: 'border', x: 350, z: 160, radius: 18, targetCountry: 'aurelia' },
      { id: 'dah-border-nor', nameAr: 'معبر حدود نوردفال', nameEn: 'Nordval Border Gate', type: 'border', x: 0, z: -365, radius: 18, targetCountry: 'nordval' },
    ],
  },
  nordval: {
    id: 'nordval',
    nameAr: 'إقليم نوردفال',
    nameEn: 'Nordval',
    biomeAr: 'جبال ألبية وغابات صنوبر وطرق جبلية',
    visaPrice: 2200,
    groundColor: '#293e2e',
    accentColor: '#7eb7d9',
    roadColor: '#24272c',
    dirtColor: '#4f463c',
    waterColor: '#1f455a',
    fogColorDay: '#c1ced9',
    fogColorNight: '#11161e',
    buildingPalette: ['#4a3f38', '#333b42', '#5c554c', '#29323b', '#66584b'],
    worldMapPos: { x: 50, y: 22 },
    connectedCountries: ['aurelia', 'daharia'],
    spawn: { x: 0, z: 36, heading: Math.PI },
    pois: [
      { id: 'nor-city', nameAr: 'وسط فالهيافن', nameEn: 'Valhaven Center', type: 'city', x: 0, z: 0, radius: 22, descriptionAr: 'مدينة جبلية وسط الغابات' },
      { id: 'nor-gas', nameAr: 'محطة وقود الجبل', nameEn: 'Alpine Fuel', type: 'gas', x: -64, z: 75, radius: 13 },
      { id: 'nor-shop', nameAr: 'ورشة نوردفال الميكانيكية', nameEn: 'Nordic Motors', type: 'workshop', x: 74, z: 66, radius: 13, enterable: true, interiorType: 'workshop' },
      { id: 'nor-cafe', nameAr: 'مقهى الخشب الدافئ', nameEn: 'Timber Lodge Cafe', type: 'cafe', x: -64, z: -28, radius: 11, enterable: true, interiorType: 'cafe' },
      { id: 'nor-hotel', nameAr: 'نزل الأرز الجبلي', nameEn: 'Cedar Peak Lodge', type: 'hotel', x: 64, z: -48, radius: 12, enterable: true, interiorType: 'apartment' },
      { id: 'nor-home', nameAr: 'كوخ الغابة (للتمليك)', nameEn: 'Forest Cabin', type: 'property', x: 118, z: -120, radius: 12, enterable: true, interiorType: 'apartment', propertyPrice: 6200 },
      { id: 'nor-hosp', nameAr: 'مستشفى الوادي', nameEn: 'Valley Hospital', type: 'hospital', x: -125, z: -120, radius: 16 },
      { id: 'nor-police', nameAr: 'مركز شرطة نوردفال', nameEn: 'Alpine Police', type: 'police', x: 130, z: 18, radius: 15 },
      { id: 'nor-village', nameAr: 'قرية باينريدج', nameEn: 'Pineridge Village', type: 'village', x: -245, z: 215, radius: 24, descriptionAr: 'قرية غابات هادئة' },
      { id: 'nor-landmark', nameAr: 'مطل الجبل الثلجي', nameEn: 'Frost Peak Lookout', type: 'landmark', x: -250, z: -225, radius: 22 },
      { id: 'nor-airport', nameAr: 'مطار نوردفال الجبلي', nameEn: 'Nordval Airport', type: 'airport', x: 265, z: -245, radius: 26 },
      { id: 'nor-border-aur', nameAr: 'معبر حدود أوريليا', nameEn: 'Aurelia Border Gate', type: 'border', x: 350, z: 160, radius: 18, targetCountry: 'aurelia' },
      { id: 'nor-border-dah', nameAr: 'معبر حدود ديهاريا', nameEn: 'Daharia Border Gate', type: 'border', x: 0, z: -365, radius: 18, targetCountry: 'daharia' },
    ],
  },
};

export interface CharacterProfile {
  id: CharacterId;
  nameAr: string;
  roleAr: string;
  jacketColor: string;
  accentColor: string;
}

export const CHARACTERS: CharacterProfile[] = [
  { id: 'rami', nameAr: 'رامي', roleAr: 'سائق شوارع محترف', jacketColor: '#b8322f', accentColor: '#e5a94c' },
  { id: 'sara', nameAr: 'سارة', roleAr: 'مهندسة ورحالة دولية', jacketColor: '#2c6d75', accentColor: '#f0c272' },
  { id: 'khaled', nameAr: 'خالد', roleAr: 'سائق نقل ومغامر', jacketColor: '#3f4a5a', accentColor: '#d97a29' },
];

export type MissionCategory =
  | 'story'
  | 'taxi'
  | 'cargo'
  | 'police'
  | 'ambulance'
  | 'race'
  | 'explore'
  | 'repair';

export interface MissionDef {
  id: string;
  titleAr: string;
  storyAr: string;
  category: MissionCategory;
  categoryAr: string;
  country: CountryId;
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  targetCountry?: CountryId;
  reward: number;
  difficulty: 'سهل' | 'متوسط' | 'صعب';
  timeLimitSec: number; // 0 = no limit
  recommendedVehicle?: VehicleId;
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'm-story-1',
    titleAr: 'القصة: الحقيبة الدبلوماسية',
    storyAr: 'انقل حقيبة مستندات مهمة من وسط نيو أوريليا إلى المطار الدولي قبل انتهاء الوقت.',
    category: 'story',
    categoryAr: 'قصة رئيسية',
    country: 'aurelia',
    startX: 0,
    startZ: 28,
    targetX: 265,
    targetZ: -245,
    reward: 1800,
    difficulty: 'متوسط',
    timeLimitSec: 120,
  },
  {
    id: 'm-taxi-1',
    titleAr: 'تاكسي: توصيل مسافر للمول',
    storyAr: 'راكب ينتظرك قرب المقهى يريد الوصول السريع إلى المول التجاري الكبير.',
    category: 'taxi',
    categoryAr: 'سيارة أجرة',
    country: 'aurelia',
    startX: -64,
    startZ: -28,
    targetX: 5,
    targetZ: -145,
    reward: 650,
    difficulty: 'سهل',
    timeLimitSec: 85,
    recommendedVehicle: 'taxi',
  },
  {
    id: 'm-cargo-1',
    titleAr: 'نقل بضائع: شحنة الميناء',
    storyAr: 'قم بتوصيل شحنة تجهيزات ثقيلة من ميناء أوريليا البحري إلى قرية سيرا الساحلية.',
    category: 'cargo',
    categoryAr: 'نقل بضائع',
    country: 'aurelia',
    startX: -245,
    startZ: -230,
    targetX: -255,
    targetZ: 220,
    reward: 1450,
    difficulty: 'متوسط',
    timeLimitSec: 150,
    recommendedVehicle: 'truck',
  },
  {
    id: 'm-police-1',
    titleAr: 'مهمة شرطة: استجابة سريعة لحادث',
    storyAr: 'توجّه من قيادة الشرطة إلى موقع بلاغ مروري قرب المعبر الحدودي لتأمين الطريق.',
    category: 'police',
    categoryAr: 'شرطة',
    country: 'aurelia',
    startX: 130,
    startZ: 18,
    targetX: 330,
    targetZ: 145,
    reward: 1200,
    difficulty: 'متوسط',
    timeLimitSec: 95,
    recommendedVehicle: 'police',
  },
  {
    id: 'm-amb-1',
    titleAr: 'إسعاف وإنقاذ: حالة طارئة',
    storyAr: 'انطلق بسرعة من قرية سيرا لنقل مصاب إلى المستشفى المركزي!',
    category: 'ambulance',
    categoryAr: 'إنقاذ وإسعاف',
    country: 'aurelia',
    startX: -255,
    startZ: 220,
    targetX: -125,
    targetZ: -120,
    reward: 1350,
    difficulty: 'صعب',
    timeLimitSec: 110,
    recommendedVehicle: 'ambulance',
  },
  {
    id: 'm-repair-1',
    titleAr: 'إصلاح: سحب سيارة متعطلة',
    storyAr: 'سيارة متعطلة على الطريق السريع قرب الجامعة تحتاج التوصيل إلى الورشة.',
    category: 'repair',
    categoryAr: 'إصلاح وصيانة',
    country: 'aurelia',
    startX: -145,
    startZ: 45,
    targetX: 74,
    targetZ: 66,
    reward: 800,
    difficulty: 'سهل',
    timeLimitSec: 120,
  },
  {
    id: 'm-race-1',
    titleAr: 'سباق شوارع: تحدي السرعة',
    storyAr: 'اقطع المسافة من الساحة الرئيسية إلى المطار بأقصى سرعة ممكنة!',
    category: 'race',
    categoryAr: 'سباق',
    country: 'aurelia',
    startX: 18,
    startZ: 120,
    targetX: 265,
    targetZ: -245,
    reward: 1600,
    difficulty: 'صعب',
    timeLimitSec: 70,
    recommendedVehicle: 'kaze',
  },
  {
    id: 'm-travel-1',
    titleAr: 'سفر دولي: رحلة إلى ديهاريا',
    storyAr: 'احصل على تأشيرة ديهاريا واعبر الحدود الدولية لاستكشاف مدينة الرمال الذهبية!',
    category: 'explore',
    categoryAr: 'سفر واستكشاف',
    country: 'aurelia',
    startX: 0,
    startZ: 0,
    targetX: 350,
    targetZ: 160,
    targetCountry: 'daharia',
    reward: 2400,
    difficulty: 'متوسط',
    timeLimitSec: 0,
  },
  {
    id: 'm-dah-1',
    titleAr: 'استكشاف ديهاريا: واحة النخيل',
    storyAr: 'انطلق من وسط مدينة الرمال عبر الطرق الصحراوية إلى قرية واحة النخيل.',
    category: 'explore',
    categoryAr: 'استكشاف',
    country: 'daharia',
    startX: 0,
    startZ: 0,
    targetX: -245,
    targetZ: 215,
    reward: 1100,
    difficulty: 'سهل',
    timeLimitSec: 0,
  },
  {
    id: 'm-nor-1',
    titleAr: 'استكشاف نوردفال: مطل الجبل',
    storyAr: 'اصعد الطرق الجبلية الملتوية للوصول إلى مطل الجبل الثلجي ومشاهدة القمم.',
    category: 'explore',
    categoryAr: 'استكشاف',
    country: 'nordval',
    startX: 0,
    startZ: 0,
    targetX: -250,
    targetZ: -225,
    reward: 1500,
    difficulty: 'متوسط',
    timeLimitSec: 0,
  },
];

export interface SavedFavorite {
  id: string;
  label: string;
  country: CountryId;
  x: number;
  z: number;
}

export interface OpenWorldSave {
  money: number;
  country: CountryId;
  posX: number;
  posZ: number;
  heading: number;
  activeVehicle: VehicleId;
  vehicleColors: Partial<Record<VehicleId, string>>;
  ownedVehicles: VehicleId[];
  unlockedCountries: CountryId[];
  ownedProperties: string[];
  discoveredPois: string[];
  completedMissions: string[];
  favorites: SavedFavorite[];
  energy: number; // 0..100
  hunger: number; // 0..100
  fuel: number; // 0..100 (%)
  vehicleHealth: number; // 0..100 (%)
  timeOfDay: number; // 0..24 hours
  weather: WeatherMode;
  characterId: CharacterId;
  graphics: GraphicsQuality;
  transmission: TransmissionMode;
  touchStyle: TouchStyle;
}

const SAVE_KEY = 'apex_midnight_openworld_save_v1';

export function createDefaultSave(): OpenWorldSave {
  return {
    money: 2800,
    country: 'aurelia',
    posX: 0,
    posZ: 36,
    heading: Math.PI,
    activeVehicle: 'kaze',
    vehicleColors: {
      kaze: '#b8252a',
      voltana: '#c88c2f',
      brutus: '#1c1f26',
    },
    ownedVehicles: ['kaze', 'sedan', 'bicycle'],
    unlockedCountries: ['aurelia'],
    ownedProperties: [],
    discoveredPois: ['aur-city'],
    completedMissions: [],
    favorites: [],
    energy: 92,
    hunger: 88,
    fuel: 94,
    vehicleHealth: 100,
    timeOfDay: 11.5, // Crisp sunny daytime matching coastal city, alpine viaduct, and desert oasis references
    weather: 'clear',
    characterId: 'rami',
    graphics: 'medium',
    transmission: 'auto',
    touchStyle: 'buttons',
  };
}

export function loadOpenWorldSave(): OpenWorldSave {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<OpenWorldSave>;
    return {
      ...createDefaultSave(),
      ...parsed,
      ownedVehicles: Array.isArray(parsed.ownedVehicles) && parsed.ownedVehicles.length > 0 ? parsed.ownedVehicles : ['kaze'],
      unlockedCountries: Array.isArray(parsed.unlockedCountries) && parsed.unlockedCountries.length > 0 ? parsed.unlockedCountries : ['aurelia'],
      ownedProperties: Array.isArray(parsed.ownedProperties) ? parsed.ownedProperties : [],
      discoveredPois: Array.isArray(parsed.discoveredPois) ? parsed.discoveredPois : ['aur-city'],
      completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistOpenWorldSave(save: OpenWorldSave): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota issues safely
  }
}
