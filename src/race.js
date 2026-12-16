// Course : un tour de 5 km (ville, aéroport, tronçon d'autoroute, Stunt Park, retour en ville), contre 3 pilotes.
// Départ : rouler sur le rond jaune (trottoir de la rue est, ou « Course 🏁 » dans la carte), choisir la
// difficulté, puis compte à rebours 5 -> 0 avec 5 feux rouges qui passent au vert au départ.
// Gains selon la place : 1er 5 000 $, 2e 3 000 $, 3e 2 000 $ (facile -15 %, normal, difficile +15 %).
// Les adversaires ne dépassent jamais la vitesse max de la voiture du joueur. Ce sont des voitures
// « fantômes » : elles ne bloquent pas et ne poussent pas le joueur.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { carById } from './cars.js';
import { buildCarVisual, disposeVisual } from './carmodel.js';
import { loadRealModel } from './realcar.js';
import { RACE_START, RACE_WAYPOINTS, buildRacePath } from './raceroute.js';

export const RACE_LAPS = 1; // un seul grand tour : ville + autoroute (voir raceroute.js)
export const RACE_PRIZES = [5000, 3000, 2000]; // normal (facile -15 %, difficile +15 %)
// difficulté : gains et niveau des adversaires (vitesse max, accélération, vitesse en virage, rattrapage)
export const RACE_LEVELS = {
  // Performances des adversaires (indépendantes de la voiture du joueur, mais vitesse max toujours plafonnée à
  // celle de sa voiture) : vmax km/h, acc m/s², lat = adhérence en virage, brake = freinage (facile tôt,
  // difficile très tard). Réglées pour un tour en 1:42 (facile), 1:32 (normal), 1:22 (difficile) quand la
  // voiture du joueur est assez rapide pour ne pas les brider.
  easy: { name: 'Facile', gain: 0.85, vmax: 365, acc: 12.5, lat: 14.6, band: 1.1, brake: 11, floorK: 1.12 },
  normal: { name: 'Normal', gain: 1, vmax: 395, acc: 14.6, lat: 17.7, band: 1.25, brake: 16, floorK: 1.27 },
  hard: { name: 'Difficile', gain: 1.15, vmax: 430, acc: 17.6, lat: 22.8, band: 1.5, brake: 20.5, floorK: 1.43 },
};
export const racePrize = (place, lv) => Math.round(((RACE_PRIZES[place] || 0) * RACE_LEVELS[lv].gain) / 10) * 10;
const START = RACE_START; // ligne de départ / d'arrivée (rue est, vers le nord)
const PLAYER_SLOT = { s: -14, lane: 3.2 };
// rond jaune sur le trottoir (à côté de la rue : on ne le traverse pas en roulant dans la rue)
export const RACE_RING = { x: 284, z: 50, r: 6 }; // 12 m de large : du bord de la rue est jusque sur l'herbe
// téléportation « Course » : juste devant le rond, tourné vers lui
export const RACE_SPAWN = { id: 'race', name: 'Course 🏁', x: 284, z: 28, yaw: Math.PI };
const SIGN_OFF = 8; // panneaux « tout droit » au bord de la route
// carrefours où l'on pourrait quitter le circuit : panneau jaune « tout droit » (pendant la course)
const OPENINGS = [
  // ville : rue est, rue sud, rue x = -70 (carrefours des deux côtés)
  [262, 70], [262, 170],
  [170, 262], [70, 262], [0, 278],
  [-78, 170], [-62, 170], [-78, 70], [-62, 70], [-78, -70], [-62, -70], [-78, -170], [-62, -170],
]
const BOTS = [
  { name: 'Léo', car: 'r8', color: null, s: -4, lane: -3.2, k: 0.95, spread: -1.2 },
  { name: 'Sacha', car: 'huracan', color: '#1d6bff', s: -4, lane: 3.2, k: 0.975, spread: 1.2 },
  { name: 'Nina', car: 'f488', color: '#c40018', s: -14, lane: -3.2, k: 1, spread: 0 },
];
// course en moto : les adversaires sont aussi à moto (casques de couleur)
const BIKE_BOTS = [
  { name: 'Léo', car: 'b_panigale', color: null, helmet: '#111111', s: -4, lane: -3.2, k: 0.95, spread: -1.2 },
  { name: 'Sacha', car: 'b_zx6r', color: null, helmet: '#1d6bff', s: -4, lane: 3.2, k: 0.975, spread: 1.2 },
  { name: 'Nina', car: 'b_h2r', color: null, helmet: '#ffd400', s: -14, lane: -3.2, k: 1, spread: 0 },
];
const ORD = ['1er', '2e', '3e', '4e'];

function ord(i) {
  return ORD[i] || i + 1 + 'e';
}

export class Race {
  constructor(game) {
    this.game = game;
    this.path = buildRacePath(2);
    this.computeRailOffsets();
    this.buildRacingLine();
    this.state = 'idle'; // idle | count | run | done
    this.block = false; // il faut quitter la grille avant de relancer une course
    this.still = 0;
    this.bots = [];
    this.hud = document.getElementById('race');
    this.lights = document.getElementById('race-lights');
    this.pick = document.getElementById('race-pick');
    this.buildPicker();
    this.buildScenery();
  }

  at(s) {
    const { P, L, step, n } = this.path;
    const ss = ((s % L) + L) % L;
    const f = ss / step;
    const i = Math.floor(f) % n;
    const j = (i + 1) % n;
    const t = f - Math.floor(f);
    const a = P[i];
    const b = P[j];
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: a.tx + (b.tx - a.tx) * t, tz: a.tz + (b.tz - a.tz) * t, i };
  }

  // Trajectoire de course des adversaires : entre les barrières (±8 m), ils coupent les virages au plus court
  // (corde, trottoirs compris) pour aller le plus vite possible. Lissage itératif de la ligne (courbure minimale).
  buildRacingLine() {
    const { P, n, step } = this.path;
    const W = 8.3; // barrière à 10 m - demi-largeur de voiture - marge (8 m -> 6,3 à l'intérieur des virages)
    const lo = (i) => -(this.railOff[0][i] - 1.7);
    const hi = (i) => this.railOff[1][i] - 1.7;
    const nx = (i) => -P[i].tz;
    const nz = (i) => P[i].tx;
    // calcul sur une grille de 10 m : on cherche les décalages qui rendent la ligne la plus « ronde » possible
    // (somme des courbures au carré minimale), en restant entre les barrières
    const S = 5;
    const m = Math.floor(n / S);
    const C = [];
    for (let k = 0; k < m; k++) C.push(P[k * S]);
    const oc = new Float64Array(m);
    const qx = new Float64Array(m);
    const qz = new Float64Array(m);
    const Dx = new Float64Array(m);
    const Dz = new Float64Array(m);
    for (let it = 0; it < 4000; it++) {
      for (let k = 0; k < m; k++) {
        qx[k] = C[k].x - C[k].tz * oc[k];
        qz[k] = C[k].z + C[k].tx * oc[k];
      }
      for (let k = 0; k < m; k++) {
        const a = (k - 1 + m) % m;
        const b = (k + 1) % m;
        Dx[k] = qx[a] - 2 * qx[k] + qx[b];
        Dz[k] = qz[a] - 2 * qz[k] + qz[b];
      }
      for (let k = 0; k < m; k++) {
        const a = (k - 1 + m) % m;
        const b = (k + 1) % m;
        const gx = Dx[a] - 2 * Dx[k] + Dx[b];
        const gz = Dz[a] - 2 * Dz[k] + Dz[b];
        const g = gx * -C[k].tz + gz * C[k].tx;
        oc[k] = Math.max(lo(k * S), Math.min(hi(k * S), oc[k] - 0.05 * g));
      }
    }
    // retour à la résolution de la route (2 m)
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const f = i / S;
      const k = Math.floor(f) % m;
      const t = f - Math.floor(f);
      o[i] = oc[k] + (oc[(k + 1) % m] - oc[k]) * t;
    }
    const Q = [];
    for (let i = 0; i < n; i++) Q.push({ x: P[i].x + nx(i) * o[i], z: P[i].z + nz(i) * o[i], o: o[i] });
    for (let i = 0; i < n; i++) {
      const a = Q[(i - 1 + n) % n];
      const b = Q[(i + 1) % n];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      Q[i].tx = (b.x - a.x) / l;
      Q[i].tz = (b.z - a.z) / l;
      Q[i].r = l / (2 * step); // longueur de la ligne pour 1 m de route (< 1 dans les virages coupés)
    }
    for (let i = 0; i < n; i++) {
      const a = Q[(i - 3 + n) % n];
      const b = Q[(i + 3) % n];
      const ang = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
      let len = 0;
      for (let k = -3; k < 3; k++) {
        const p = Q[(i + k + n) % n];
        const q = Q[(i + k + 1 + n) % n];
        len += Math.hypot(q.x - p.x, q.z - p.z);
      }
      const curv = ang / Math.max(len, 1e-3);
      Q[i].vc = curv > 1e-4 ? Math.sqrt(1 / curv) : 999; // multiplié par sqrt(adhérence latérale)
    }
    // zigzags du Stunt Park (après la sortie d'autoroute) : ils se prennent à fond, les adversaires aussi
    for (let i = 0; i < n; i++) {
      const sx = i * step;
      if (sx > 4190 && sx < 4720) Q[i].floor = 55; // m/s (≈ 200 km/h)
    }
    this.line = Q;
    this.lineW = W;
  }

  // point de la trajectoire de course à l'abscisse s (de la route), décalé de `spread` m
  lineAt(s, spread = 0) {
    const { L, step, n } = this.path;
    const Q = this.line;
    const ss = ((s % L) + L) % L;
    const f = ss / step;
    const i = Math.floor(f) % n;
    const j = (i + 1) % n;
    const t = f - Math.floor(f);
    const a = Q[i];
    const b = Q[j];
    const P = this.path.P;
    const o = Math.max(-this.lineW, Math.min(this.lineW, a.o + (b.o - a.o) * t + spread));
    const cx = P[i].x + (P[j].x - P[i].x) * t;
    const cz = P[i].z + (P[j].z - P[i].z) * t;
    const tx = P[i].tx + (P[j].tx - P[i].tx) * t;
    const tz = P[i].tz + (P[j].tz - P[i].tz) * t;
    const lx = a.tx + (b.tx - a.tx) * t;
    const lz = a.tz + (b.tz - a.tz) * t;
    return { x: cx - tz * o, z: cz + tx * o, yaw: Math.atan2(-lx, -lz), r: a.r, i };
  }

  slot(s, lane) {
    const p = this.at(s);
    // côté droit de la trajectoire (sens de la course) : normale (-tz, tx)
    return { x: p.x - p.tz * lane, z: p.z + p.tx * lane, yaw: Math.atan2(-p.tx, -p.tz) };
  }

  // portique de départ, ligne à damier, case du joueur et panneaux de virage (décor sans collision)
  buildScenery() {
    const scene = this.game.scene;
    const g = new THREE.Group();
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 32;
    const c = cv.getContext('2d');
    for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) {
      c.fillStyle = (i + j) % 2 ? '#111' : '#fff';
      c.fillRect(i * 8, j * 8, 8, 8);
    }
    const chk = new THREE.CanvasTexture(cv);
    chk.colorSpace = THREE.SRGBColorSpace;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.8), new THREE.MeshStandardMaterial({ map: chk, roughness: 0.8 }));
    line.rotation.x = -Math.PI / 2;
    line.position.set(START.x, 0.1, START.z);
    g.add(line);
    // portique
    const post = new THREE.MeshStandardMaterial({ color: '#d02020', roughness: 0.5 });
    for (const sx of [-8.5, 8.5]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.5, 0.6), post);
      m.position.set(START.x + sx, 3.75, START.z);
      g.add(m);
    }
    const bc = document.createElement('canvas');
    bc.width = 512;
    bc.height = 96;
    const b = bc.getContext('2d');
    b.fillStyle = '#d02020';
    b.fillRect(0, 0, 512, 96);
    for (let i = 0; i < 64; i++) {
      b.fillStyle = i % 2 ? '#111' : '#fff';
      b.fillRect(i * 8, 0, 8, 10);
      b.fillStyle = i % 2 ? '#fff' : '#111';
      b.fillRect(i * 8, 86, 8, 10);
    }
    b.fillStyle = '#fff';
    b.font = 'italic 900 58px sans-serif';
    b.textAlign = 'center';
    b.textBaseline = 'middle';
    b.fillText('🏁 COURSE 🏁', 256, 50);
    const btex = new THREE.CanvasTexture(bc);
    btex.colorSpace = THREE.SRGBColorSpace;
    const banner = new THREE.Mesh(new THREE.BoxGeometry(17.6, 2.2, 0.4), [post, post, post, post, new THREE.MeshStandardMaterial({ map: btex }), new THREE.MeshStandardMaterial({ map: btex })]);
    banner.position.set(START.x, 7.2, START.z);
    g.add(banner);
    // case de départ du joueur (jaune, lumineuse)
    const sp = this.slot(PLAYER_SLOT.s, PLAYER_SLOT.lane);
    this.pad = sp;
    // rond jaune sur le trottoir + petite pancarte « COURSE »
    const R = RACE_RING;
    const padMat = new THREE.MeshBasicMaterial({ color: '#ffd400', transparent: true, opacity: 0.5, depthWrite: false });
    const pad = new THREE.Mesh(new THREE.CircleGeometry(R.r, 64), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(R.x, 0.14, R.z);
    g.add(pad);
    this.padMesh = pad;
    const rim = new THREE.Mesh(new THREE.RingGeometry(R.r - 0.4, R.r, 64), new THREE.MeshBasicMaterial({ color: '#ffe866' }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(R.x, 0.15, R.z);
    g.add(rim);
    const lbl = document.createElement('canvas');
    lbl.width = 512;
    lbl.height = 256;
    const lc = lbl.getContext('2d');
    lc.fillStyle = '#ffd400';
    lc.fillRect(0, 0, 512, 256);
    lc.fillStyle = '#111';
    lc.fillRect(14, 14, 484, 228);
    lc.fillStyle = '#ffd400';
    lc.textAlign = 'center';
    lc.textBaseline = 'middle';
    lc.font = '900 78px sans-serif';
    lc.fillText('🏁', 256, 76);
    lc.font = 'italic 900 104px sans-serif';
    lc.fillText('COURSE', 256, 178);
    const lt = new THREE.CanvasTexture(lbl);
    lt.colorSpace = THREE.SRGBColorSpace;
    // grande pancarte lisible dans les deux sens de la rue (une face vers le sud, une vers le nord)
    const bw = 8;
    const bh = 4;
    const by = 6;
    const bx = R.x + 1.5;
    const bz = R.z + R.r + 2; // juste après le rond (les poteaux ne sont pas dans le rond)
    const bmat = new THREE.MeshBasicMaterial({ map: lt });
    for (const rot of [0, Math.PI]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), bmat);
      face.position.set(bx, by, bz + (rot ? -0.08 : 0.08));
      face.rotation.y = rot;
      g.add(face);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.2, bh + 0.2, 0.12), new THREE.MeshStandardMaterial({ color: '#222' }));
    back.position.set(bx, by, bz);
    g.add(back);
    const pole = new THREE.MeshStandardMaterial({ color: '#555' });
    for (const dx of [-bw / 2 + 0.4, bw / 2 - 0.4]) {
      const stick = new THREE.Mesh(new THREE.BoxGeometry(0.22, by - bh / 2, 0.22), pole);
      stick.position.set(bx + dx, (by - bh / 2) / 2, bz);
      g.add(stick);
    }
    // panneaux à chevrons à l'extérieur des virages
    const cc = document.createElement('canvas');
    cc.width = 256;
    cc.height = 64;
    const k = cc.getContext('2d');
    k.fillStyle = '#d02020';
    k.fillRect(0, 0, 256, 64);
    k.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) {
      const x = 30 + i * 60;
      k.beginPath();
      k.moveTo(x, 8);
      k.lineTo(x + 28, 32);
      k.lineTo(x, 56);
      k.lineTo(x + 14, 56);
      k.lineTo(x + 42, 32);
      k.lineTo(x + 14, 8);
      k.fill();
    }
    const ctex = new THREE.CanvasTexture(cc);
    ctex.colorSpace = THREE.SRGBColorSpace;
    const cmat = new THREE.MeshStandardMaterial({ map: ctex, side: THREE.DoubleSide });
    const pmat = new THREE.MeshStandardMaterial({ color: '#444' });
    const pts = [START, ...RACE_WAYPOINTS, START];
    const chev = new THREE.Group();
    const { P } = this.path;
    const n = P.length;
    const nearest = (x, z) => {
      let b = 0;
      let bd = Infinity;
      for (let k = 0; k < n; k++) {
        const d = (P[k].x - x) ** 2 + (P[k].z - z) ** 2;
        if (d < bd) {
          bd = d;
          b = k;
        }
      }
      return b;
    };
    // panneau à chevrons au bord extérieur du virage, tourné vers la voiture qui arrive, flèches vers la sortie
    const addSign = (k, sOut, exitX, exitZ) => {
      const p = P[k];
      const hw = Math.max(Math.abs(p.x), Math.abs(p.z)) > 1020; // sur l'autoroute : sur le terre-plein
      const o = hw ? 10 : (this.railOff ? this.railOff[sOut > 0 ? 1 : 0][k] : 8) + 1.5;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), cmat);
      sign.position.set(p.x - p.tz * sOut * o, 2.4, p.z + p.tx * sOut * o);
      const back = P[(k - 25 + n) % n];
      sign.lookAt(back.x, 2.4, back.z);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(sign.quaternion);
      if (right.x * exitX + right.z * exitZ < 0) sign.scale.x = -1; // la flèche dessinée pointe vers +x local
      chev.add(sign);
      for (const d of [-3.5, 3.5]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.4, 0.2), pmat);
        post.position.copy(sign.position).addScaledVector(right, d);
        post.position.y = 1.2;
        chev.add(post);
      }
    };
    // un panneau à chaque virage (plusieurs dans les grands virages de l'autoroute)
    for (let i = 1; i < pts.length - 1; i++) {
      const W = pts[i];
      const k = nearest(W.x, W.z);
      const p = P[k];
      // le coin du tracé est à l'extérieur de la trajectoire arrondie
      const sOut = Math.sign((W.x - p.x) * -p.tz + (W.z - p.z) * p.tx) || 1;
      const N = pts[i + 1];
      const ex = N.x - W.x;
      const ez = N.z - W.z;
      const el = Math.hypot(ex, ez) || 1;
      const spots = W.r >= 100 ? [-70, 0, 70] : [0];
      for (const d of spots) addSign((k + d + n) % n, sOut, ex / el, ez / el);
    }
    chev.visible = false; // seulement pendant la course (avec les flèches au sol)
    this.chevrons = chev;
    g.add(chev);
    scene.add(g);
  }

  // charge les voitures des adversaires (une fois, quand on approche de la grille)
  preload(kind) {
    kind = kind || (this.game.car && this.game.car.def.bike ? 'bike' : 'car');
    this.loadingBy = this.loadingBy || {};
    this.modelsBy = this.modelsBy || {};
    if (this.loadingBy[kind]) return this.loadingBy[kind];
    // un seul jeu d'adversaires en mémoire : on libère celui de l'autre type (voitures / motos)
    const other = kind === 'bike' ? 'car' : 'bike';
    if (this.modelsBy[other]) {
      for (const m of this.modelsBy[other]) {
        this.game.scene.remove(m.group);
        disposeVisual(m.visual);
      }
      delete this.modelsBy[other];
      delete this.loadingBy[other];
      this.bots = [];
    }
    const list = kind === 'bike' ? BIKE_BOTS : BOTS;
    const p = Promise.all(
      list.map(async (b) => {
        const def = carById(b.car);
        const template = await loadRealModel(b.car);
        const visual = buildCarVisual(def, b.color, { assets: this.game.assets, template, rider: { helmet: b.helmet, accent: b.helmet } });
        const group = new THREE.Group();
        visual.root.position.y = 0;
        group.add(visual.root);
        group.visible = false;
        this.game.scene.add(group);
        return { ...b, def, group, visual };
      }),
    ).then((l) => {
      this.modelsBy[kind] = l;
      this.game.releaseModels();
      return l;
    });
    this.loadingBy[kind] = p;
    p.catch(() => (this.loadingBy[kind] = null));
    return p;
  }

  // modèles 3D encore utilisés par les adversaires
  modelIds() {
    const ids = [];
    for (const k in this.loadingBy || {}) if (this.loadingBy[k]) for (const b of k === 'bike' ? BIKE_BOTS : BOTS) ids.push(b.car);
    return ids;
  }

  get loading() {
    const kind = this.game.car && this.game.car.def.bike ? 'bike' : 'car';
    return this.loadingBy && this.loadingBy[kind];
  }

  // rond jaune de départ (sur le trottoir)
  inZone(p) {
    return Math.hypot(p.x - RACE_RING.x, p.z - RACE_RING.z) < RACE_RING.r;
  }

  // flèches jaunes au sol tout le long du circuit et panneaux « tout droit » aux carrefours
  // (seulement pendant une course)
  buildTrackGuides() {
    const { P, L } = this.path;
    const scene = this.game.scene;
    const g = new THREE.Group();
    g.visible = false;
    // chevrons jaunes au sol
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const c = cv.getContext('2d');
    c.fillStyle = '#ffd400';
    c.beginPath();
    c.moveTo(64, 6);
    c.lineTo(122, 70);
    c.lineTo(122, 106);
    c.lineTo(64, 50);
    c.lineTo(6, 106);
    c.lineTo(6, 70);
    c.closePath();
    c.fill();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const am = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const ag = new THREE.PlaneGeometry(3.2, 3.2);
    ag.rotateX(-Math.PI / 2);
    const every = 12;
    const count = Math.floor(L / every);
    const arrows = new THREE.InstancedMesh(ag, am, count);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      const a = this.at(i * every + 6);
      // la pointe de la flèche (haut de l'image = -z local) vers le sens de la course
      q.setFromAxisAngle(up, Math.atan2(-a.tx, -a.tz));
      m4.compose(new THREE.Vector3(a.x, 0.12, a.z), q, new THREE.Vector3(1, 1, 1));
      arrows.setMatrixAt(i, m4);
    }
    g.add(arrows);
    // panneaux « tout droit » dans chaque rue qui part du circuit
    const sc = document.createElement('canvas');
    sc.width = 256;
    sc.height = 128;
    const k = sc.getContext('2d');
    k.fillStyle = '#ffd400';
    k.fillRect(0, 0, 256, 128);
    k.fillStyle = '#111';
    k.beginPath();
    k.moveTo(236, 64);
    k.lineTo(160, 14);
    k.lineTo(160, 44);
    k.lineTo(22, 44);
    k.lineTo(22, 84);
    k.lineTo(160, 84);
    k.lineTo(160, 114);
    k.closePath();
    k.fill();
    const stex = new THREE.CanvasTexture(sc);
    stex.colorSpace = THREE.SRGBColorSpace;
    const smat = new THREE.MeshBasicMaterial({ map: stex, side: THREE.DoubleSide });
    for (const [ox, oz] of OPENINGS) {
      let best = 0;
      let bd = Infinity;
      for (let k = 0; k < P.length; k++) {
        const d = (P[k].x - ox) ** 2 + (P[k].z - oz) ** 2;
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
      if (bd > 30 * 30) continue;
      const t = P[best];
      const nx = -t.tz;
      const nz = t.tx;
      const side = Math.sign((ox - t.x) * nx + (oz - t.z) * nz) || 1;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), smat);
      sign.position.set(t.x + nx * side * (SIGN_OFF + 0.4), 2, t.z + nz * side * (SIGN_OFF + 0.4));
      sign.lookAt(t.x, 2, t.z); // face à la route
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(sign.quaternion);
      if (right.x * t.tx + right.z * t.tz < 0) sign.scale.x = -1; // la flèche montre le sens de la course
      g.add(sign);
    }
    scene.add(g);
    this.guides = g;
    this.buildRails(scene);
  }

  // Largeur de la piste : barrières à 10 m du centre partout (route de 14 m + 3 m de chaque côté), sauf à
  // l'intérieur des virages où elles sont à 9 m.
  computeRailOffsets() {
    const { P } = this.path;
    const n = P.length;
    const turn = P.map((p, i) => {
      const a = P[(i - 8 + n) % n];
      const b = P[(i + 8) % n];
      return (b.tx - a.tx) * -p.tz + (b.tz - a.tz) * p.tx;
    });
    this.railOff = [new Float32Array(n), new Float32Array(n)]; // [côté -1, côté +1]
    for (let i = 0; i < n; i++) {
      // lissage sur ±12 m pour une barrière sans à-coups
      let t = 0;
      for (let k = -6; k <= 6; k += 2) t += turn[(i + k + n) % n];
      t /= 7;
      const w = Math.min(1, Math.abs(t) / 0.2);
      for (const side of [-1, 1]) {
        const inside = Math.sign(t) === side && w > 0; // ce côté est à l'intérieur du virage
        this.railOff[side > 0 ? 1 : 0][i] = inside ? 10 - 1 * w : 10; // intérieur des virages : 9 m
      }
    }
  }

  // glissières métalliques des deux côtés du circuit (comme sur l'autoroute), seulement pendant la course.
  // Sur l'autoroute elle-même, ses vraies glissières suffisent.
  buildRails(scene) {
    const { P } = this.path;
    const n = P.length;
    const seg = 4; // morceaux de 8 m
    const off = (i, side) => this.railOff[side > 0 ? 1 : 0][i];
    // sortie de l'autoroute : un mur suit l'extérieur du virage (on ne peut plus continuer tout droit sur
    // l'autoroute) ; ailleurs sur l'autoroute, ses vraies glissières suffisent
    let kx = 0;
    let bd = Infinity;
    P.forEach((p, k) => {
      const d = (p.x - 1040) ** 2 + p.z ** 2;
      if (d < bd) {
        bd = d;
        kx = k;
      }
    });
    const exitOut = Math.sign((1040 - P[kx].x) * -P[kx].tz + (0 - P[kx].z) * P[kx].tx) || 1;
    const inExit = (k) => {
      const d = (k - kx + n) % n;
      return d < 20 || d > n - 30; // de 60 m avant à 40 m après le virage
    };
    const parts = [];
    for (let i = 0; i < n; i += seg) {
      const ib = (i + seg) % n;
      const a = P[i];
      const b = P[ib];
      const onHighway = Math.max(Math.abs(a.x), Math.abs(a.z), Math.abs(b.x), Math.abs(b.z)) > 1022;
      if (onHighway && !inExit(i)) continue;
      for (const side of [-1, 1]) {
        if (onHighway && side !== exitOut) continue; // sur l'autoroute : seulement le mur extérieur
        const oa = off(i, side);
        const ob = off(ib, side);
        const ax = a.x - a.tz * oa * side;
        const az = a.z + a.tx * oa * side;
        const bx = b.x - b.tz * ob * side;
        const bz = b.z + b.tx * ob * side;
        parts.push({ x: (ax + bx) / 2, z: (az + bz) / 2, len: Math.hypot(bx - ax, bz - az) + 0.6, yaw: Math.atan2(bx - ax, bz - az) });
      }
    }
    // visuel : une seule boîte instanciée (glissière + poteau)
    const mat = new THREE.MeshStandardMaterial({ color: '#d4141c', roughness: 0.45, metalness: 0.3 }); // glissières de course rouges
    const geo = new THREE.BoxGeometry(0.35, 0.85, 1);
    const mesh = new THREE.InstancedMesh(geo, mat, parts.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    parts.forEach((r, i) => {
      q.setFromAxisAngle(up, r.yaw);
      m4.compose(new THREE.Vector3(r.x, 0.43, r.z), q, new THREE.Vector3(1, 1, r.len));
      mesh.setMatrixAt(i, m4);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = false;
    scene.add(mesh);
    this.railMesh = mesh;
    // collisions : par paquets proches (la physique ne teste que les glissières voisines)
    this.railBodies = [];
    let body = null;
    for (const r of parts) {
      if (!body || body.shapes.length >= 24) {
        body = new CANNON.Body({ mass: 0 });
        body.userData = { kind: 'rail' };
        this.railBodies.push(body);
      }
      const qq = new CANNON.Quaternion();
      qq.setFromEuler(0, r.yaw, 0);
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.18, 0.45, r.len / 2)), new CANNON.Vec3(r.x, 0.45, r.z), qq);
    }
  }

  setGuides(on) {
    if (!this.guides) this.buildTrackGuides();
    this.guides.visible = on;
    if (this.chevrons) this.chevrons.visible = on;
    if (this.railMesh) this.railMesh.visible = on;
    const w = this.game.world;
    const inWorld = this.railBodies.length && w.bodies.includes(this.railBodies[0]);
    if (on && !inWorld) for (const b of this.railBodies) w.addBody(b);
    if (!on && inWorld) for (const b of this.railBodies) w.removeBody(b);
  }

  // progression du joueur sur le circuit (cherchée près de la dernière position connue)
  playerProgress(p) {
    const { L, step } = this.path;
    let best = this.ps;
    let bd = Infinity;
    for (let d = -24; d <= 70; d += step) {
      const s = this.ps + d;
      const q = this.at(s);
      const dd = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (dd < bd) {
        bd = dd;
        best = s;
      }
    }
    this.off = Math.sqrt(bd);
    if (this.off < 40) this.ps = best;
    return this.ps / L;
  }

  // fenêtre de choix de la difficulté (boutons tactiles)
  buildPicker() {
    if (!this.pick) return;
    const fmt = (n) => n.toLocaleString('fr-FR');
    this.pick.innerHTML = `<div class="box"><h2>🏁 Course</h2><p>Un tour de 5 km : la ville, un tronçon d'autoroute et retour · contre 3 pilotes</p>
      <div class="lv">${Object.entries(RACE_LEVELS)
        .map(([id, L]) => `<button class="btn lv-${id}" data-lv="${id}"><b>${L.name}</b><span>${L.gain === 1 ? 'gains normaux' : (L.gain > 1 ? '+' : '') + Math.round((L.gain - 1) * 100) + ' % de gains'}</span><span>1er ${fmt(racePrize(0, id))} $ · 2e ${fmt(racePrize(1, id))} $ · 3e ${fmt(racePrize(2, id))} $</span></button>`)
        .join('')}</div>
      <button class="btn ghost" data-lv="">Annuler</button></div>`;
    this.pick.querySelectorAll('[data-lv]').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.choose(b.dataset.lv);
      }),
    );
  }

  open() {
    this.state = 'pick';
    const c = this.game.car;
    const sp = this.pad;
    c.place(sp.x, c.body.position.y, sp.z, sp.yaw);
    this.game.resetStuntState();
    this.preload();
    this.setGuides(true);
    if (this.pick) this.pick.classList.add('show');
    this.showHud('');
  }

  choose(lv) {
    if (this.pick) this.pick.classList.remove('show');
    if (this.state !== 'pick') return;
    if (!lv || !RACE_LEVELS[lv]) {
      this.state = 'idle';
      this.block = true;
      this.setGuides(false);
      return;
    }
    this.level = lv;
    this.begin();
  }

  async begin() {
    const G = this.game;
    this.state = 'count';
    this.count = 5.999;
    this.lastCount = 7;
    const kind = G.car.def.bike ? 'bike' : 'car';
    this.carId = G.car.def.id; // (sinon l'ancien véhicule de la course précédente annule celle-ci)
    try {
      await this.preload(kind);
    } catch (e) {
      this.state = 'idle';
      this.block = true;
      this.setGuides(false);
      G.ui.toast('Course indisponible', 'Impossible de charger les adversaires', 'bad');
      return;
    }
    if (this.state !== 'count') return;
    const c = G.car;
    const sp = this.pad;
    c.place(sp.x, c.body.position.y, sp.z, sp.yaw);
    this.rideY = 0.07; // hauteur de la route
    this.ps = PLAYER_SLOT.s;
    this.finished = [];
    this.t = 0;
    // jamais plus rapides que la voiture du joueur (vitesse max de sa voiture)
    const top = c.def.top / 3.6;
    const LV = RACE_LEVELS[this.level];
    this.carId = c.def.id;
    this.bots = this.modelsBy[kind].map((m) => ({
      ...m,
      s: m.s,
      v: 0,
      vmax: Math.min(top, (LV.vmax / 3.6) * (0.98 + 0.02 * m.k)),
      acc: LV.acc * m.k,
      lat: LV.lat * m.k,
      band: LV.band,
      brake: LV.brake,
      floorK: LV.floorK,
      spread: m.spread,
      lane: m.lane,
      lean: 0,
      done: false,
    }));
    for (const b of this.bots) b.group.visible = true;
    this.placeBots();
  }

  placeBots() {
    for (const b of this.bots) this.placeBot(b);
  }

  // sur la grille : sa file ; puis il rejoint la trajectoire de course (légèrement décalé selon le pilote)
  placeBot(b, dt = 0) {
    const k = Math.max(0, Math.min(1, (b.s + 14) / 70));
    const g = this.slot(b.s, b.lane);
    const l = this.lineAt(b.s, b.spread);
    const x = g.x + (l.x - g.x) * k;
    const z = g.z + (l.z - g.z) * k;
    let dy = l.yaw - g.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    b.group.position.set(x, this.rideY, z);
    const yaw = g.yaw + dy * k;
    if (b.def.bike) {
      // moto : penche dans les virages (comme le joueur) selon vitesse × vitesse de lacet
      let lean = 0;
      if (dt > 0 && b.prevYaw !== undefined) {
        let dyaw = yaw - b.prevYaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        const t = Math.max(-0.85, Math.min(0.85, Math.atan((b.v * dyaw) / dt / 9.81)));
        lean = b.lean + (t - b.lean) * Math.min(1, dt * 8);
      }
      b.lean = lean;
      b.prevYaw = yaw;
      b.group.rotation.set(0, yaw, lean);
    } else b.group.rotation.set(0, yaw, 0);
  }

  // vitesse visée à l'abscisse s : freinage anticipé avant les virages
  target(b, s) {
    const { step } = this.path;
    let v = b.vmax;
    const brake = b.brake; // facile : freine tôt ; difficile : freine très tard
    for (let d = 0; d < 420; d += step * 3) {
      const P = this.line[this.at(s + d).i];
      let lim = P.vc * Math.sqrt(b.lat); // v = sqrt(a_lat * rayon) sur la trajectoire de course
      if (P.floor) lim = Math.max(lim, P.floor * b.floorK);
      const allowed = Math.sqrt(lim * lim + 2 * brake * d);
      if (allowed < v) v = allowed;
    }
    return v;
  }

  cancel(msg) {
    if (this.state === 'idle') return;
    this.state = 'idle';
    this.block = true;
    if (this.pick) this.pick.classList.remove('show');
    this.setLights(-1);
    this.setGuides(false);
    for (const b of this.bots) b.group.visible = false;
    if (msg) this.game.ui.toast('🏁 Course annulée', msg, 'bad');
    this.showHud('');
  }

  finish(place) {
    const G = this.game;
    this.state = 'idle';
    this.block = true;
    const prize = racePrize(place, this.level);
    if (prize) G.earn(prize);
    const st = G.save.stats;
    st.races = (st.races || 0) + 1;
    if (place === 0) st.raceWins = (st.raceWins || 0) + 1;
    this.setGuides(false);
    G.writeSaveNow();
    G.ui.popup([place === 0 ? '🏆 VICTOIRE !' : `${ord(place)} / 4`, prize ? `+${prize.toLocaleString('fr-FR')} $` : 'Pas de gain cette fois'], place === 0 ? '#7dff8a' : prize ? '#ffd400' : '#ff8a8a');
    setTimeout(() => {
      if (this.state === 'idle') for (const b of this.bots) b.group.visible = false;
    }, 4000);
    this.showHud('');
  }

  // feux de départ : n rouges allumés (0..5), 'go' = tous verts, -1 = cachés
  setLights(n) {
    const L = this.lights;
    if (!L) return;
    if (n === -1) {
      L.classList.remove('show');
      return;
    }
    L.classList.add('show');
    L.querySelectorAll('i').forEach((el, i) => {
      el.className = n === 'go' ? 'g' : i < n ? 'r' : '';
    });
    const num = L.querySelector('b');
    if (num) num.textContent = n === 'go' ? 'GO !' : String(6 - n); // 1 feu = 5 ... 5 feux = 1
  }

  showHud(html) {
    if (!this.hud) return;
    this.hud.innerHTML = html;
    this.hud.style.display = html ? 'block' : 'none';
  }

  update(dt) {
    const G = this.game;
    const c = G.car;
    const p = c.body.position;
    const dPad = Math.hypot(p.x - RACE_RING.x, p.z - RACE_RING.z);
    this.padMesh.material.opacity = 0.35 + 0.2 * Math.sin(G.time * 4);
    if (this.state === 'idle') {
      if (dPad < 220 && !this.loading) this.preload();
      if (this.block && dPad > RACE_RING.r + 8) this.block = false;
      if (!this.block && this.inZone(p) && c.body.position.y < 3) this.open();
      else if (!this.block && dPad < 60) this.showHud('🏁 <b>Course</b> : roule sur le rond jaune');
      else this.showHud('');
      return;
    }
    if (this.state === 'pick') {
      // la voiture attend sur la grille pendant le choix
      c.body.velocity.set(0, Math.min(0, c.body.velocity.y), 0);
      c.body.angularVelocity.set(0, 0, 0);
      return;
    }
    if (this.carId && c.def.id !== this.carId) return this.cancel('Voiture changée pendant la course');
    const { L } = this.path;
    const total = RACE_LAPS * L;
    if (this.state === 'count') {
      // la voiture reste sur la grille pendant le compte à rebours
      c.body.velocity.set(0, Math.min(0, c.body.velocity.y), 0);
      c.body.angularVelocity.set(0, 0, 0);
      if (!this.bots.length) return;
      this.count -= dt;
      const n = Math.max(0, Math.floor(this.count)); // 5, 4, 3, 2, 1, 0
      if (n !== this.lastCount) {
        this.lastCount = n;
        if (n > 0) this.setLights(6 - n); // 5 -> 1 feu rouge ... 1 -> 5 feux rouges
      }
      if (this.count <= 0) {
        this.state = 'run';
        this.setLights('go');
        setTimeout(() => {
          if (this.state !== 'count') this.setLights(-1);
        }, 1500);
      }
      this.renderHud();
      return;
    }
    // course en cours
    this.t += dt;
    this.playerProgress(p);
    for (const b of this.bots) {
      if (b.done) {
        b.v = Math.max(0, b.v - 8 * dt);
      } else {
        // élastique : les adversaires attendent un peu le joueur en retard et accélèrent s'il est devant
        const gap = b.s - this.ps;
        const band = 1 - (Math.max(-450, Math.min(450, gap)) / 2200) * b.band;
        const tv = Math.min(b.vmax, this.target(b, b.s) * band); // jamais au-delà de la vitesse max du joueur
        b.v += Math.max(-(b.brake + 6) * dt, Math.min(b.acc * dt, tv - b.v));
      }
      // la trajectoire coupée est plus courte que la route : on avance plus vite sur l'abscisse de la route
      b.s += (b.v * dt) / Math.max(0.6, this.lineAt(b.s).r);
      if (!b.done && b.s >= total) {
        b.done = true;
        this.finished.push(b.name);
      }
      this.placeBot(b, dt);
    }
    if (this.ps >= total) {
      this.finish(this.finished.length);
      return;
    }
    if (this.off > 150) {
      this.farT = (this.farT || 0) + dt;
      if (this.farT > 6) return this.cancel('Tu as quitté le circuit');
    } else this.farT = 0;
    if (this.finished.length === BOTS.length) {
      this.lateT = (this.lateT || 0) + dt;
      if (this.lateT > 40) return this.finish(BOTS.length);
    } else this.lateT = 0;
    this.renderHud();
  }

  position() {
    let place = this.finished.length;
    for (const b of this.bots) if (!b.done && b.s > this.ps) place++;
    return place;
  }

  renderHud() {
    const pct = Math.max(0, Math.min(100, Math.floor((this.ps / (RACE_LAPS * this.path.L)) * 100)));
    const place = this.position();
    const warn = this.state === 'run' && this.off > 40 ? '<div class="rw">⚠️ Retourne sur le circuit</div>' : '';
    this.showHud(`🏁 <b>${ord(place)}</b> / 4 · ${pct} %${warn}`);
  }
}
