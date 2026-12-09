// Liste des voitures. Les marques et modèles sont renommés (parodies) : les silhouettes, dimensions
// et performances reprennent celles des vraies supercars.
// Dimensions en mètres : len (longueur), wid (largeur), hgt (hauteur), wb (empattement).
// hp = puissance (ch), mass = kg, top = vitesse max (km/h), grip = adhérence, drive = 'AWD' | 'RWD'
// style = forme de base de la carrosserie, model = modèle 3D réaliste embarqué (glb) si disponible.
export const CARS = [
  { id: 'c8', brand: 'Chevalier', name: 'Corsa C8 Stingray', real: 'Chevrolet Corvette C8', price: 0, hp: 495, mass: 1530, top: 312, grip: 1.0, drive: 'RWD', style: 'mid', color: '#c8102e', len: 4.63, wid: 1.93, hgt: 1.23, wb: 2.72, wing: 1, lights: 'blade', tail: 'quadline', intake: 'big', logo: 'flag' },
  { id: 'gtr', hoodVents: true, brand: 'Nisaru', name: 'GT-X Nismo', real: 'Nissan GT-R Nismo', price: 15000, hp: 600, mass: 1720, top: 315, grip: 1.08, drive: 'AWD', style: 'gt', color: '#e9eaec', len: 4.71, wid: 1.9, hgt: 1.37, wb: 2.78, wing: 2, lights: 'boomerang', tail: 'rings', intake: 'none', logo: 'ring', grille: 'vmotion' },
  { id: 'viper', hoodVents: true, brand: 'Dodgeur', name: 'Vypra ACR', real: 'Dodge Viper ACR', price: 25000, hp: 645, mass: 1530, top: 285, grip: 1.12, drive: 'RWD', style: 'longhood', color: '#1f4fd1', len: 4.46, wid: 1.94, hgt: 1.25, wb: 2.51, wing: 3, lights: 'snake', tail: 'line', intake: 'vents', logo: 'snake', stripes: true },
  { id: 'z06', hoodVents: true, brand: 'Chevalier', name: 'Corsa Z06', real: 'Chevrolet Corvette Z06', price: 32000, hp: 670, mass: 1560, top: 312, grip: 1.08, drive: 'RWD', style: 'mid', color: '#f2c200', len: 4.68, wid: 1.98, hgt: 1.22, wb: 2.72, wing: 2, lights: 'blade', tail: 'quadline', intake: 'big', logo: 'flag' },
  { id: 'gt3rs', hoodVents: true, brand: 'Pfalzer', name: '9X1 GT3 RS', real: 'Porsche 911 GT3 RS', price: 40000, hp: 525, mass: 1450, top: 296, grip: 1.2, drive: 'RWD', style: 'round', color: '#9bd33b', len: 4.57, wid: 1.9, hgt: 1.32, wb: 2.46, wing: 4, lights: 'round', tail: 'bar', intake: 'none', logo: 'crest' },
  { id: 'vantage', brand: 'Ashton Marlin', name: 'Vanguard', real: 'Aston Martin Vantage', price: 45000, hp: 665, mass: 1600, top: 325, grip: 1.02, drive: 'RWD', style: 'gt', color: '#0f5a3c', len: 4.47, wid: 1.94, hgt: 1.27, wb: 2.7, wing: 1, lights: 'oval', tail: 'line', intake: 'none', logo: 'wings', grille: 'big' },
  { id: 'r8', brand: 'Audax', name: 'R-8 V10 Performance', real: 'Audi R8', price: 55000, hp: 620, mass: 1590, top: 331, grip: 1.1, drive: 'AWD', style: 'mid', color: '#9aa0a8', len: 4.43, wid: 1.94, hgt: 1.24, wb: 2.65, wing: 0, lights: 'blade', tail: 'line', intake: 'blade', logo: 'rings4', grille: 'hex' },
  { id: 'mc20', brand: 'Maserotti', name: 'MC-20', real: 'Maserati MC20', price: 65000, hp: 630, mass: 1500, top: 325, grip: 1.05, drive: 'RWD', style: 'mid', color: '#1a2a6c', len: 4.67, wid: 1.97, hgt: 1.22, wb: 2.7, wing: 0, lights: 'blade', tail: 'boomerang', intake: 'small', logo: 'trident', grille: 'oval' },
  { id: 'huracan', brand: 'Lanzarotti', name: 'Uragano EVO', real: 'Lamborghini Huracán EVO', price: 75000, hp: 640, mass: 1420, top: 325, grip: 1.12, drive: 'AWD', style: 'wedge', color: '#ff8a00', len: 4.52, wid: 1.93, hgt: 1.17, wb: 2.62, wing: 1, lights: 'Y', tail: 'Y', intake: 'big', logo: 'bull' },
  { id: 'huracansto', hoodVents: true, brand: 'Lanzarotti', name: 'Uragano STO', real: 'Lamborghini Huracán STO', price: 90000, hp: 640, mass: 1340, top: 310, grip: 1.22, drive: 'RWD', style: 'wedge', color: '#38b6ff', len: 4.55, wid: 1.95, hgt: 1.22, wb: 2.62, wing: 3, fin: true, scoop: true, lights: 'Y', tail: 'Y', intake: 'big', logo: 'bull', stripes: true },
  { id: 'amggt', hoodVents: true, brand: 'Mercator', name: 'AMX GT Black Edition', real: 'Mercedes-AMG GT Black Series', price: 100000, hp: 730, mass: 1520, top: 325, grip: 1.18, drive: 'RWD', style: 'longhood', color: '#ff6f00', len: 4.55, wid: 2.0, hgt: 1.29, wb: 2.63, wing: 4, lights: 'blade', tail: 'line', intake: 'vents', logo: 'star', grille: 'vertical' },
  { id: 'f458', brand: 'Ferrano', name: '4.5 Italia', real: 'Ferrari 458 Italia', price: 85000, hp: 570, mass: 1380, top: 325, grip: 1.12, drive: 'RWD', style: 'mid', color: '#c40018', len: 4.53, wid: 1.94, hgt: 1.21, wb: 2.65, wing: 0, model: 'f458', logo: 'horse' },
  { id: '488', brand: 'Ferrano', name: '4.8 Pista', real: 'Ferrari 488 Pista', price: 115000, hp: 720, mass: 1380, top: 340, grip: 1.15, drive: 'RWD', style: 'mid', color: '#e8e8e8', len: 4.6, wid: 1.98, hgt: 1.21, wb: 2.65, wing: 1, model: 'f458', stripes: true, logo: 'horse' },
  { id: '720s', brand: 'McLane', name: '7.2S', real: 'McLaren 720S', price: 130000, hp: 720, mass: 1420, top: 341, grip: 1.15, drive: 'RWD', style: 'bubble', color: '#ff7b1c', len: 4.54, wid: 1.93, hgt: 1.2, wb: 2.67, wing: 1, lights: 'socket', tail: 'slim', intake: 'big', logo: 'swoosh' },
  { id: 'fordgt', brand: 'Fjord', name: 'GT', real: 'Ford GT', price: 145000, hp: 660, mass: 1385, top: 348, grip: 1.15, drive: 'RWD', style: 'hyper', color: '#2058c8', len: 4.76, wid: 2.0, hgt: 1.11, wb: 2.71, wing: 2, lights: 'blade', tail: 'rings', intake: 'flying', logo: 'oval', stripes: true },
  { id: 'sf90', brand: 'Ferrano', name: 'SF-X Stradale', real: 'Ferrari SF90 Stradale', price: 180000, hp: 1000, mass: 1570, top: 340, grip: 1.2, drive: 'AWD', style: 'mid', color: '#d10a1e', len: 4.71, wid: 1.97, hgt: 1.19, wb: 2.65, wing: 1, lights: 'blade', tail: 'slim', intake: 'big', logo: 'horse' },
  { id: 'svj', brand: 'Lanzarotti', name: 'Avventura SVJ', real: 'Lamborghini Aventador SVJ', price: 220000, hp: 770, mass: 1525, top: 350, grip: 1.2, drive: 'AWD', style: 'wedge', color: '#8bdc00', len: 4.94, wid: 2.1, hgt: 1.14, wb: 2.7, wing: 3, scoop: true, lights: 'Y', tail: 'Y', intake: 'huge', logo: 'bull' },
  { id: 'revuelto', brand: 'Lanzarotti', name: 'Rivolta', real: 'Lamborghini Revuelto', price: 260000, hp: 1015, mass: 1772, top: 350, grip: 1.2, drive: 'AWD', style: 'wedge', color: '#ffd200', len: 4.95, wid: 2.03, hgt: 1.16, wb: 2.78, wing: 1, lights: 'Y', tail: 'Y', intake: 'huge', logo: 'bull' },
  { id: 'senna', hoodVents: true, brand: 'McLane', name: 'Senza GTR', real: 'McLaren Senna', price: 290000, hp: 800, mass: 1200, top: 335, grip: 1.3, drive: 'RWD', style: 'bubble', color: '#f0f0f0', len: 4.74, wid: 1.96, hgt: 1.23, wb: 2.67, wing: 5, lights: 'socket', tail: 'slim', intake: 'huge', logo: 'swoosh' },
  { id: '918', brand: 'Pfalzer', name: '9.18 Spyder', real: 'Porsche 918 Spyder', price: 320000, hp: 887, mass: 1675, top: 345, grip: 1.22, drive: 'AWD', style: 'round', color: '#c9ccd2', len: 4.64, wid: 1.94, hgt: 1.17, wb: 2.73, wing: 1, lights: 'round', tail: 'bar', intake: 'small', logo: 'crest' },
  { id: 'laferrari', brand: 'Ferrano', name: 'LaFerrano', real: 'LaFerrari', price: 380000, hp: 963, mass: 1480, top: 350, grip: 1.22, drive: 'RWD', style: 'hyper', color: '#b0000f', len: 4.7, wid: 1.99, hgt: 1.12, wb: 2.65, wing: 1, lights: 'blade', tail: 'rings', intake: 'big', logo: 'horse' },
  { id: 'huayra', brand: 'Paganelli', name: 'Huayna BC', real: 'Pagani Huayra BC', price: 450000, hp: 790, mass: 1220, top: 370, grip: 1.25, drive: 'RWD', style: 'bubble', color: '#2c3540', len: 4.61, wid: 2.04, hgt: 1.17, wb: 2.8, wing: 3, lights: 'round', tail: 'rings', intake: 'big', logo: 'oval', carbon: true },
  { id: 'nevera', brand: 'Rimar', name: 'Nevara', real: 'Rimac Nevera', price: 520000, hp: 1914, mass: 2150, top: 412, grip: 1.25, drive: 'AWD', style: 'hyper', color: '#3a6ea5', len: 4.75, wid: 1.99, hgt: 1.21, wb: 2.75, wing: 0, lights: 'blade', tail: 'bar', intake: 'small', logo: 'oval', electric: true },
  { id: 'jesko', brand: 'Kronigsberg', name: 'Jeskor Absolut', real: 'Koenigsegg Jesko', price: 600000, hp: 1600, mass: 1420, top: 420, grip: 1.28, drive: 'RWD', style: 'bubble', color: '#e9e9e9', len: 4.61, wid: 2.03, hgt: 1.21, wb: 2.7, wing: 5, lights: 'socket', tail: 'rings', intake: 'big', logo: 'crest', carbon: true },
  { id: 'chiron', brand: 'Bugani', name: 'Chiaro Super Sport', real: 'Bugatti Chiron Super Sport', price: 750000, hp: 1600, mass: 1995, top: 440, grip: 1.25, drive: 'AWD', style: 'chiron', color: '#16233f', color2: '#0b0d12', len: 4.54, wid: 2.04, hgt: 1.21, wb: 2.71, wing: 1, lights: 'quad', tail: 'line', intake: 'cline', logo: 'oval', grille: 'horseshoe' },
];

export const PAINTS = ['#c8102e', '#ff8a00', '#ffd200', '#8bdc00', '#1fbf5f', '#38b6ff', '#1f4fd1', '#6a2bd9', '#ff3fa4', '#f0f0f0', '#9aa0a8', '#202226', '#0f5a3c', '#c9a227', '#5b2a1a', '#7a0019'];

export function carById(id) {
  return CARS.find((c) => c.id === id) || CARS[0];
}

export const WHEEL_R = 0.35;

// Géométrie physique déduite des dimensions réelles de chaque voiture
export function carDims(def) {
  return {
    halfW: def.wid / 2 - 0.04,
    halfL: def.len / 2 - 0.08,
    wheelBase: def.wb / 2,
    track: def.wid / 2 - 0.15,
    wheelRadius: WHEEL_R,
  };
}

// Constantes de suspension (communes) : utilisées aussi pour caler le modèle 3D
export const SUSP = { connY: -0.02, rest: 0.32, staticLen: 0.241 };
// hauteur (repère physique) du sol au repos : le modèle 3D (sol à y=0) est décalé de cette valeur
export const MODEL_Y = SUSP.connY - SUSP.staticLen - WHEEL_R;
