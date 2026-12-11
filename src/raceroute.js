// Tracé de la course (un seul grand tour) :
// départ rue est de la ville -> demi-tour de la ville (nord puis ouest) -> route de campagne vers le sud-ouest
// -> autoroute (presque tout le tour, sens horaire vu de dessus) -> route de campagne au sud-est
// -> retour en ville et ligne d'arrivée.
// Partagé par world.js (arbres / bosses retirés des routes de campagne, glissière ouverte) et race.js.

export const RACE_START = { x: 270, z: 200 };
// points de passage (angles arrondis de rayon r), dans l'ordre, après la ligne de départ
export const RACE_WAYPOINTS = [
  { x: 270, z: -270, r: 26 },
  { x: -270, z: -270, r: 26 },
  { x: -270, z: 400, r: 40 },
  { x: -440, z: 400, r: 40 },
  { x: -440, z: 1040, r: 40 }, // entrée sur l'autoroute (chaussée intérieure, vers l'ouest)
  { x: -1040, z: 1040, r: 390 },
  { x: -1040, z: -1040, r: 390 },
  { x: 1040, z: -1040, r: 390 },
  { x: 1040, z: 1040, r: 390 },
  { x: 420, z: 1040, r: 40 }, // sortie de l'autoroute (vers le nord)
  { x: 420, z: 330, r: 40 },
  { x: 270, z: 330, r: 40 },
];
// ouvertures dans la glissière intérieure de l'autoroute (côté sud) pour l'entrée et la sortie
export const RACE_RAIL_GAPS = [
  [-462, 34],
  [442, 34],
];
// routes de campagne (dégagées : ni arbre, ni bosse)
const LINKS = [
  [
    [-270, 280],
    [-270, 400],
    [-440, 400],
    [-440, 1025],
  ],
  [
    [420, 1025],
    [420, 330],
    [270, 330],
    [270, 280],
  ],
];

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// distance d'un point aux routes de campagne de la course
export function raceLinkDist(x, z) {
  let d = Infinity;
  for (const L of LINKS) for (let i = 1; i < L.length; i++) d = Math.min(d, segDist(x, z, L[i - 1][0], L[i - 1][1], L[i][0], L[i][1]));
  return d;
}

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
