// Liste des voitures : vrais modèles 3D (voir README pour les auteurs et licences CC-BY).
// Marques et noms modifiés ; dimensions, empattement, voies et performances reprises des vraies voitures.
// hp = puissance (ch), mass = kg, top = vitesse max (km/h), grip = adhérence, drive = 'AWD' | 'RWD'
// len/wid/hgt = dimensions du modèle (m), wb = empattement, track = demi-voie, cz = centre de la caisse
// model: 'real' = modèle chargé à la demande (dist/cars/<id>.js), 'f458' = ancien modèle (exemple three.js), chargé de la même façon.
// paint = matériau(x) de carrosserie repeignable (null : livrée d'origine non modifiable).
export const CARS = [
  { id: 'cayman', brand: 'Pfalzer', name: 'Kayman S', real: 'Porsche Cayman S (981)', price: 0, hp: 325, mass: 1350, top: 294, grip: 1.05, drive: 'RWD', color: '#141416', len: 4.38, wid: 1.98, hgt: 1.3, wb: 2.473, track: 0.757, cz: -0.048, model: 'real', paint: /^Cphong3SG1$/ },
  { id: 'c8', brand: 'Chevalier', name: 'Corsa C8 Cabriolet', real: 'Chevrolet Corvette C8 Stingray Convertible', price: 16500, hp: 495, mass: 1620, top: 325, grip: 1.02, drive: 'RWD', color: '#ff6a00', len: 4.63, wid: 2.15, hgt: 1.19, wb: 2.72, track: 0.812, cz: -0.083, model: 'real', paint: /Convertible_Paint$/ },
  { id: 'r8', brand: 'Audax', name: 'R-8 V10', real: 'Audi R8 V10', price: 30500, hp: 525, mass: 1620, top: 329, grip: 1.06, drive: 'AWD', color: '#e8e8ea', len: 4.43, wid: 2.02, hgt: 1.22, wb: 2.601, track: 0.767, cz: -0.088, model: 'real', paint: null },
  { id: 'mcstradale', brand: 'Maserotti', name: 'GranTurismo MC', real: 'Maserati GranTurismo MC Stradale', price: 41500, hp: 460, mass: 1670, top: 316, grip: 1.02, drive: 'RWD', color: '#f2f2f2', len: 4.93, wid: 2.1, hgt: 1.39, wb: 2.953, track: 0.802, cz: 0.081, model: 'real', paint: null },
  { id: 'gtr', brand: 'Nisaru', name: 'GT-X R35 Aimgain', real: 'Nissan GT-R R35 (kit Aimgain)', price: 57500, hp: 600, mass: 1740, top: 328, grip: 1.12, drive: 'AWD', color: '#1b1b1e', len: 4.71, wid: 2.02, hgt: 1.31, wb: 2.625, track: 0.832, cz: 0.007, model: 'real', paint: /PaintTNR/ },
  { id: 'vantage', brand: 'Ashton Marlin', name: 'Vanguard Roadster', real: 'Aston Martin Vantage Roadster', price: 70500, hp: 503, mass: 1628, top: 318, grip: 1.04, drive: 'RWD', color: '#9aa0a8', len: 4.47, wid: 2.13, hgt: 1.27, wb: 2.68, track: 0.817, cz: -0.042, model: 'real', paint: /^OEMPaint$/ },
  { id: 'f50', brand: 'Ferrano', name: 'F-50', real: 'Ferrari F50', price: 90500, hp: 520, mass: 1230, top: 338, grip: 1.08, drive: 'RWD', color: '#c40018', len: 4.48, wid: 2.29, hgt: 1.1, wb: 2.569, track: 0.793, cz: -0.093, model: 'real', paint: /Paint_Material$/ },
  { id: 'f458', brand: 'Ferrano', name: '4.5 Italia', real: 'Ferrari 458 Italia', price: 107500, hp: 570, mass: 1380, top: 338, grip: 1.12, drive: 'RWD', color: '#c40018', len: 4.53, wid: 1.94, hgt: 1.21, wb: 2.65, model: 'f458' },
  { id: 'p911', brand: 'Pfalzer', name: '9X1 Turbo S', real: 'Porsche 911 Turbo S (992)', price: 126500, hp: 650, mass: 1640, top: 344, grip: 1.16, drive: 'AWD', color: '#b8b49a', len: 4.52, wid: 2.02, hgt: 1.31, wb: 2.444, track: 0.779, cz: 0.027, model: 'real', paint: /^body_main$/ },
  { id: 'huracan', brand: 'Lanzarotti', name: 'Uragano LB Silhouette', real: 'Lamborghini Huracán GT LB-Silhouette', price: 151500, hp: 640, mass: 1380, top: 338, grip: 1.15, drive: 'AWD', color: '#f0f0f0', len: 4.55, wid: 2.17, hgt: 1.09, wb: 2.552, track: 0.834, cz: -0.141, model: 'real', paint: /PaintB_Material$/ },
  { id: 'f488', brand: 'Ferrano', name: '4.8 GTB', real: 'Ferrari 488 GTB', price: 176000, hp: 670, mass: 1475, top: 344, grip: 1.13, drive: 'RWD', color: '#c40018', len: 4.57, wid: 2.25, hgt: 1.23, wb: 2.635, track: 0.819, cz: -0.178, model: 'real', paint: /^Main_Paint$/ },
  { id: 'm720s', brand: 'McLane', name: '7.2S', real: 'McLaren 720S', price: 209000, hp: 720, mass: 1419, top: 355, grip: 1.15, drive: 'RWD', color: '#ff7b1c', len: 4.54, wid: 2.15, hgt: 1.23, wb: 2.669, track: 0.796, cz: -0.126, model: 'real', paint: /SPaint_Material/, eye: [-0.36, 0.98, 0.05] },
  { id: 'carreragt', brand: 'Pfalzer', name: 'Carrera GTX', real: 'Porsche Carrera GT', price: 236500, hp: 612, mass: 1380, top: 344, grip: 1.12, drive: 'RWD', color: '#1a1a1c', len: 4.61, wid: 2, hgt: 1.16, wb: 2.706, track: 0.782, cz: -0.064, model: 'real', paint: /^C1_Paint$/ },
  { id: 'f8', brand: 'Ferrano', name: 'F-8 Tributo', real: 'Ferrari F8 Tributo', price: 275000, hp: 720, mass: 1435, top: 354, grip: 1.16, drive: 'RWD', color: '#c40018', len: 4.61, wid: 2.26, hgt: 1.2, wb: 2.676, track: 0.822, cz: -0.172, model: 'real', paint: /Paint_Material$/ },
  { id: 'aventador', brand: 'Lanzarotti', name: 'Avventura SVJ Roadster', real: 'Lamborghini Aventador SVJ Roadster', price: 374000, hp: 770, mass: 1575, top: 364, grip: 1.2, drive: 'AWD', color: '#3a3d42', len: 4.94, wid: 2.27, hgt: 1.11, wb: 2.701, track: 0.84, cz: -0.111, model: 'real', paint: /MAIN_PINT/ },
  { id: 'p918', brand: 'Pfalzer', name: '9.18 Spyder', real: 'Porsche 918 Spyder', price: 462000, hp: 887, mass: 1675, top: 392, grip: 1.22, drive: 'AWD', color: '#c9ccd2', len: 4.64, wid: 2.06, hgt: 1.15, wb: 2.752, track: 0.812, cz: -0.088, model: 'real', paint: /Paint_Material1$/ },
  { id: 'p1gtr', brand: 'McLane', name: 'P-1 GTR', real: 'McLaren P1 GTR', price: 550000, hp: 986, mass: 1440, top: 397, grip: 1.27, drive: 'RWD', color: '#f2c200', len: 4.6, wid: 1.98, hgt: 1.14, wb: 2.61, track: 0.806, cz: -0.1, model: 'real', paint: null, eye: [-0.31, 0.93, 0.05] },
  { id: 'laferrari', brand: 'Ferrano', name: 'LaFerrano', real: 'Ferrari LaFerrari', price: 649000, hp: 963, mass: 1585, top: 397, grip: 1.22, drive: 'RWD', color: '#c40018', len: 4.7, wid: 2.1, hgt: 1.11, wb: 2.638, track: 0.825, cz: -0.177, model: 'real', paint: /MAT_Carpaint_Red/ },
  { id: 'huayra', brand: 'Paganelli', name: 'Huayna', real: 'Pagani Huayra', price: 825000, hp: 730, mass: 1350, top: 420, grip: 1.25, drive: 'RWD', color: '#8a2c9a', len: 4.61, wid: 2.27, hgt: 1.15, wb: 2.75, track: 0.825, cz: -0.166, model: 'real', paint: /^PAG_HUAYRA_PAINT$/, eye: [-0.36, 0.94, 0.0] },
  { id: 'one', brand: 'Kronigsberg', name: 'One Pro', real: 'Koenigsegg One:1', price: 1100000, hp: 1360, mass: 1360, top: 440, grip: 1.27, drive: 'RWD', color: '#d8d8d8', len: 4.5, wid: 2.27, hgt: 1.11, wb: 2.755, track: 0.895, cz: -0.104, model: 'real', paint: null, eye: [-0.36, 0.93, 0.05] },
];

// Auteurs des modèles 3D (licence CC-BY 4.0 : https://creativecommons.org/licenses/by/4.0/).
// Modèles modifiés pour le jeu : orientation, échelle, roues séparées, compression.
export const CREDITS = [
  { id: 'cayman', title: "2014 Porsche Cayman S (981)", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/2014-porsche-cayman-s-981-03e383400bb74626bcdedbbe198a5849' },
  { id: 'c8', title: "2020 Chevrolet Corvette C8 Stingray Convertible", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/2020-chevrolet-corvette-c8-stingray-convertible-01d63aa7013347acbfa62bc00e0b2df6' },
  { id: 'r8', title: "Audi R8", author: 'Randomness', url: 'https://sketchfab.com/3d-models/audi-r8-0e5c6feed3ff489093e33e686dd8f796' },
  { id: 'mcstradale', title: "Maserati Granturismo Mc Stradale", author: 'dream', url: 'https://sketchfab.com/3d-models/maserati-granturismo-mc-stradale-bd664db30df143cc80ed6f47c50cc4dc' },
  { id: 'gtr', title: "Nissan Aimgain GT R35 Type2", author: 'vecarz', url: 'https://sketchfab.com/3d-models/nissan-aimgain-gt-r35-type2-77456704dc1b4d299a23fecdf341003c' },
  { id: 'vantage', title: "Aston Martin Vantage Roadster", author: 'vecarz', url: 'https://sketchfab.com/3d-models/aston-martin-vantage-roadster-wwwvecarzcom-dbdd5aadc1d64df289f65fc0f6da3c07' },
  { id: 'f50', title: "1995 Ferrari F50", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/1995-ferrari-f50-9d7ec096be3546e3967ebdb5e4a87e31' },
  { id: 'f458', title: "Ferrari 458 Italia", author: 'vicent091036', url: 'https://github.com/mrdoob/three.js/blob/dev/examples/models/gltf/ferrari.glb' },
  { id: 'p911', title: "Porsche 911 with interior", author: 'n.brizitskaya', url: 'https://sketchfab.com/3d-models/porsche-911-with-interior-877b1bc1739f4a2bb65d62fd7ffd9f75' },
  { id: 'huracan', title: "2019 Lamborghini Huracán GT LB★Silhouette", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/2019-lamborghini-huracan-gt-lbsilhouette-581ec409717e43e982f43272e8439c56' },
  { id: 'f488', title: "2016 Ferrari 488 GTB", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/2016-ferrari-488-gtb-929feda77330442c892c334522d6ec10' },
  { id: 'm720s', title: "2017 McLaren 720S", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/2017-mclaren-720s-738727995dd7489086975659fe852637' },
  { id: 'carreragt', title: "2004 Porsche Carrera GT", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/2004-porsche-carrera-gt-a43be10ac0174dc0a35984c2d41d4058' },
  { id: 'f8', title: "2020 Ferrari F8 Tributo", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/2020-ferrari-f8-tributo-8a86c4d634f64f8b8ee836bc93fa6ac8' },
  { id: 'aventador', title: "2020 Lamborghini Aventador SVJ 63 Roadster", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/2020-lamborghini-aventador-svj-63-roadster-3a1191226c534574bf00f491d0deea0d' },
  { id: 'p918', title: "2015 Porsche 918 Spyder", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/2015-porsche-918-spyder-f6d03ef13bf243c8b632ca7bacd8c0f3' },
  { id: 'p1gtr', title: "Free McLaren P1 GTR", author: 'Desiccated_Lemon', url: 'https://sketchfab.com/3d-models/free-mclaren-p1-gtr-d805bec04cf5407fa7c036c20c726d39' },
  { id: 'laferrari', title: "2014 Ferrari LaFerrari", author: 'Ddiaz Design', url: 'https://sketchfab.com/3d-models/2014-ferrari-laferrari-8b46fa49718647de846387ef4c1e95b3' },
  { id: 'huayra', title: "Pagani Huayra [Free]", author: 'Black Snow', url: 'https://sketchfab.com/3d-models/pagani-huayra-free-c2d61a9f53a54a229547bb76e4b71e25' },
  { id: 'one', title: "Koenigsegg One Pro", author: 'Allay Design', url: 'https://sketchfab.com/3d-models/koenigsegg-one-pro-26d50f742f3241f5a36081d93205c764' },
];

export const PAINTS = ['#c8102e', '#ff8a00', '#ffd200', '#8bdc00', '#1fbf5f', '#38b6ff', '#1f4fd1', '#6a2bd9', '#ff3fa4', '#f0f0f0', '#9aa0a8', '#202226', '#0f5a3c', '#c9a227', '#5b2a1a', '#7a0019'];

export function carById(id) {
  return CARS.find((c) => c.id === id) || CARS[0];
}

export const WHEEL_R = 0.35;

// Géométrie physique déduite des dimensions réelles de chaque voiture
export function carDims(def) {
  return {
    halfW: def.wid / 2 - (def.model === 'real' ? 0.14 : 0.04),
    halfL: def.len / 2 - 0.08,
    wheelBase: def.wb / 2,
    track: def.track || def.wid / 2 - 0.15,
    cz: def.cz || 0,
    wheelRadius: WHEEL_R,
  };
}

// Constantes de suspension (communes) : utilisées aussi pour caler le modèle 3D
export const SUSP = { connY: -0.02, rest: 0.32, staticLen: 0.241 };
// hauteur (repère physique) du sol au repos : le modèle 3D (sol à y=0) est décalé de cette valeur
export const MODEL_Y = SUSP.connY - SUSP.staticLen - WHEEL_R;
