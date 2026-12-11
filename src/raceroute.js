// Tracé de la course (un tour, environ 5 km), uniquement sur des routes et des zones qui existent déjà :
// départ rue est de la ville (vers le sud) -> rue sud -> rue x = -70 (vers le nord) -> route nord
// -> aéroport (contourne le terminal) -> autoroute : petit tronçon (côté nord puis virage nord-est et côté est)
// -> route est à travers le Stunt Park (passe à côté du méga tremplin) -> retour en ville et ligne d'arrivée.
// Partagé par race.js (trajectoire, flèches, panneaux) et la carte.

export const RACE_START = { x: 270, z: 120 };
// points de passage (angles arrondis de rayon r), dans l'ordre, après la ligne de départ
export const RACE_WAYPOINTS = [
  { x: 270, z: 270, r: 26 },
  { x: -70, z: 270, r: 26 },
  { x: -70, z: -270, r: 26 },
  { x: 0, z: -270, r: 26 },
  { x: 0, z: -559, r: 40 }, // aéroport (sur le goudron) : on contourne le terminal par l'ouest
  { x: -255, z: -559, r: 40 },
  { x: -255, z: -720, r: 40 },
  { x: -30, z: -720, r: 40 },
  { x: -30, z: -940, r: 40 },
  { x: 0, z: -990, r: 40 },
  { x: 0, z: -1040, r: 20 }, // autoroute (chaussée intérieure), vers l'est
  { x: 1040, z: -1040, r: 390 },
  { x: 1040, z: 0, r: 20 }, // sortie à l'échangeur est, vers la ville
  { x: 950, z: 0, r: 30 }, // Stunt Park : on passe entre le méga tremplin et les autres modules
  { x: 930, z: -35, r: 30 },
  { x: 620, z: -35, r: 30 },
  { x: 590, z: -14, r: 20 }, // ouverture à l'entrée du Stunt Park
  { x: 540, z: -14, r: 20 },
  { x: 510, z: 0, r: 30 },
  { x: 270, z: 0, r: 26 },
];


// trajectoire régulière (un point tous les `step` m) : lignes droites + vrais arcs de cercle aux angles
export function buildRacePath(step = 2) {
  const pts = [RACE_START, ...RACE_WAYPOINTS, RACE_START];
  const raw = [[RACE_START.x, RACE_START.z]];
  for (let i = 1; i < pts.length - 1; i++) {
    const P = pts[i - 1];
    const C = pts[i];
    const N = pts[i + 1];
    const ux = (C.x - P.x) / Math.hypot(C.x - P.x, C.z - P.z);
    const uz = (C.z - P.z) / Math.hypot(C.x - P.x, C.z - P.z);
    const vx = (N.x - C.x) / Math.hypot(N.x - C.x, N.z - C.z);
    const vz = (N.z - C.z) / Math.hypot(N.x - C.x, N.z - C.z);
    const turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz); // angle signé du virage
    const t = C.r * Math.tan(Math.abs(turn) / 2); // distance du coin aux points de tangence
    const ax = C.x - ux * t;
    const az = C.z - uz * t;
    // centre : à gauche ou à droite de la direction d'arrivée
    const s = Math.sign(turn);
    const cx = ax - uz * C.r * s;
    const cz = az + ux * C.r * s;
    raw.push([ax, az]);
    const a0 = Math.atan2(az - cz, ax - cx);
    const n = Math.max(4, Math.ceil((Math.abs(turn) * C.r) / 3));
    for (let k = 1; k <= n; k++) {
      const a = a0 + (turn * k) / n;
      raw.push([cx + Math.cos(a) * C.r, cz + Math.sin(a) * C.r]);
    }
  }
  raw.push([RACE_START.x, RACE_START.z]);
  // rééchantillonnage régulier
  const seg = [];
  let L = 0;
  for (let i = 1; i < raw.length; i++) {
    const l = Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    seg.push(l);
    L += l;
  }
  const n = Math.round(L / step);
  const st = L / n;
  const P = [];
  let si = 0;
  let acc = 0;
  for (let k = 0; k < n; k++) {
    const want = k * st;
    while (si < seg.length - 1 && acc + seg[si] < want) acc += seg[si++];
    const tt = seg[si] > 0 ? (want - acc) / seg[si] : 0;
    const a = raw[si];
    const b = raw[si + 1];
    P.push({ x: a[0] + (b[0] - a[0]) * tt, z: a[1] + (b[1] - a[1]) * tt });
  }
  for (let k = 0; k < n; k++) {
    const a = P[(k - 1 + n) % n];
    const b = P[(k + 1) % n];
    const tx = b.x - a.x;
    const tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    P[k].tx = tx / l;
    P[k].tz = tz / l;
  }
  for (let k = 0; k < n; k++) {
    const a = P[(k - 2 + n) % n];
    const b = P[(k + 2) % n];
    const ang = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
    const curv = ang / (4 * st);
    P[k].vc = curv > 1e-4 ? Math.sqrt(1 / curv) : 999;
  }
  return { P, L, step: st, n };
}

// distance d'un point à la trajectoire de la course (pour ne pas laisser d'arbre au bord du circuit)
let cache = null;
export function raceRouteDist(x, z) {
  if (!cache) cache = buildRacePath(8).P;
  let d = Infinity;
  for (const p of cache) {
    const dd = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (dd < d) d = dd;
  }
  return Math.sqrt(d);
}
