// Liste des voitures du jeu : vraies supercars (modèles low-poly procéduraux).
// hp = puissance, mass = kg, top = vitesse max (km/h), grip = adhérence, drive = 'AWD' | 'RWD'
// style = forme de la carrosserie : 'wedge' (Lambo), 'mid' (Ferrari/McLaren), 'gt' (avant long), 'round' (911), 'hyper'
export const CARS = [
  { id: 'c8', brand: 'Chevrolet', name: 'Corvette C8 Stingray', price: 0, hp: 495, mass: 1530, top: 312, grip: 1.0, drive: 'RWD', style: 'mid', color: '#d81e1e', wing: 0 },
  { id: 'gtr', brand: 'Nissan', name: 'GT-R Nismo', price: 15000, hp: 600, mass: 1720, top: 315, grip: 1.08, drive: 'AWD', style: 'gt', color: '#e8e8ea', wing: 1 },
  { id: 'viper', brand: 'Dodge', name: 'Viper ACR', price: 25000, hp: 645, mass: 1530, top: 285, grip: 1.12, drive: 'RWD', style: 'gt', color: '#1f4fd1', wing: 2 },
  { id: 'z06', brand: 'Chevrolet', name: 'Corvette Z06', price: 32000, hp: 670, mass: 1560, top: 312, grip: 1.08, drive: 'RWD', style: 'mid', color: '#f2c200', wing: 1 },
  { id: 'gt3rs', brand: 'Porsche', name: '911 GT3 RS', price: 40000, hp: 525, mass: 1450, top: 296, grip: 1.2, drive: 'RWD', style: 'round', color: '#7fd23c', wing: 2 },
  { id: 'vantage', brand: 'Aston Martin', name: 'Vantage', price: 45000, hp: 665, mass: 1600, top: 325, grip: 1.02, drive: 'RWD', style: 'gt', color: '#0f5a3c', wing: 0 },
  { id: 'r8', brand: 'Audi', name: 'R8 V10 Performance', price: 55000, hp: 620, mass: 1590, top: 331, grip: 1.1, drive: 'AWD', style: 'mid', color: '#9aa0a8', wing: 0 },
  { id: 'mc20', brand: 'Maserati', name: 'MC20', price: 65000, hp: 630, mass: 1500, top: 325, grip: 1.05, drive: 'RWD', style: 'mid', color: '#1a2a6c', wing: 0 },
  { id: 'huracan', brand: 'Lamborghini', name: 'Huracán EVO', price: 75000, hp: 640, mass: 1420, top: 325, grip: 1.12, drive: 'AWD', style: 'wedge', color: '#ff8a00', wing: 0 },
  { id: 'huracansto', brand: 'Lamborghini', name: 'Huracán STO', price: 90000, hp: 640, mass: 1340, top: 310, grip: 1.22, drive: 'RWD', style: 'wedge', color: '#38b6ff', wing: 2 },
  { id: 'amggt', brand: 'Mercedes-AMG', name: 'GT Black Series', price: 100000, hp: 730, mass: 1520, top: 325, grip: 1.18, drive: 'RWD', style: 'gt', color: '#ff6f00', wing: 2 },
  { id: '488', brand: 'Ferrari', name: '488 Pista', price: 115000, hp: 720, mass: 1380, top: 340, grip: 1.15, drive: 'RWD', style: 'mid', color: '#c40018', wing: 1 },
  { id: '720s', brand: 'McLaren', name: '720S', price: 130000, hp: 720, mass: 1420, top: 341, grip: 1.15, drive: 'RWD', style: 'mid', color: '#ff7b1c', wing: 1 },
  { id: 'fordgt', brand: 'Ford', name: 'GT', price: 145000, hp: 660, mass: 1385, top: 348, grip: 1.15, drive: 'RWD', style: 'hyper', color: '#2058c8', wing: 1 },
  { id: 'sf90', brand: 'Ferrari', name: 'SF90 Stradale', price: 180000, hp: 1000, mass: 1570, top: 340, grip: 1.2, drive: 'AWD', style: 'mid', color: '#d10a1e', wing: 0 },
  { id: 'svj', brand: 'Lamborghini', name: 'Aventador SVJ', price: 220000, hp: 770, mass: 1525, top: 350, grip: 1.2, drive: 'AWD', style: 'wedge', color: '#8bdc00', wing: 2 },
  { id: 'revuelto', brand: 'Lamborghini', name: 'Revuelto', price: 260000, hp: 1015, mass: 1772, top: 350, grip: 1.2, drive: 'AWD', style: 'wedge', color: '#ffd200', wing: 1 },
  { id: 'senna', brand: 'McLaren', name: 'Senna', price: 290000, hp: 800, mass: 1200, top: 335, grip: 1.3, drive: 'RWD', style: 'hyper', color: '#f0f0f0', wing: 3 },
  { id: '918', brand: 'Porsche', name: '918 Spyder', price: 320000, hp: 887, mass: 1675, top: 345, grip: 1.22, drive: 'AWD', style: 'round', color: '#c9ccd2', wing: 1 },
  { id: 'laferrari', brand: 'Ferrari', name: 'LaFerrari', price: 380000, hp: 963, mass: 1480, top: 350, grip: 1.22, drive: 'RWD', style: 'hyper', color: '#b0000f', wing: 1 },
  { id: 'huayra', brand: 'Pagani', name: 'Huayra BC', price: 450000, hp: 790, mass: 1220, top: 370, grip: 1.25, drive: 'RWD', style: 'hyper', color: '#2c3540', wing: 2 },
  { id: 'nevera', brand: 'Rimac', name: 'Nevera', price: 520000, hp: 1914, mass: 2150, top: 412, grip: 1.25, drive: 'AWD', style: 'hyper', color: '#3a6ea5', wing: 0 },
  { id: 'jesko', brand: 'Koenigsegg', name: 'Jesko', price: 600000, hp: 1600, mass: 1420, top: 420, grip: 1.28, drive: 'RWD', style: 'hyper', color: '#e9e9e9', wing: 3 },
  { id: 'chiron', brand: 'Bugatti', name: 'Chiron Super Sport', price: 750000, hp: 1600, mass: 1995, top: 440, grip: 1.25, drive: 'AWD', style: 'gt', color: '#16233f', wing: 1 },
];

export const PAINTS = ['#d81e1e', '#ff8a00', '#ffd200', '#8bdc00', '#1fbf5f', '#38b6ff', '#1f4fd1', '#6a2bd9', '#ff3fa4', '#f0f0f0', '#9aa0a8', '#202226', '#0f5a3c', '#c9a227'];

export function carById(id) {
  return CARS.find((c) => c.id === id) || CARS[0];
}

// Dimensions physiques communes (m)
export const DIM = {
  halfW: 0.98,
  halfH: 0.32,
  halfL: 2.25,
  wheelRadius: 0.36,
  wheelBase: 1.4, // demi-empattement
  track: 0.86, // demi-voie
};
