// Course dans la ville : 2 tours du boulevard qui fait le tour de la ville, contre 3 pilotes.
// Départ : rouler sur le rond jaune (trottoir de la rue est, ou « Course 🏁 » dans la carte), choisir la
// difficulté, puis compte à rebours 5 -> 0 avec 5 feux rouges qui passent au vert au départ.
// Gains selon la place : 1er 5 000 $, 2e 3 000 $, 3e 2 000 $ (facile -15 %, normal, difficile +15 %).
// Les adversaires ne dépassent jamais la vitesse max de la voiture du joueur. Ce sont des voitures
// « fantômes » : elles ne bloquent pas et ne poussent pas le joueur.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { carById } from './cars.js';
import { buildCarVisual } from './carmodel.js';
import { loadRealModel } from './realcar.js';

export const RACE_LAPS = 2;
export const RACE_PRIZES = [5000, 3000, 2000];
// difficulté : gains et niveau des adversaires (vitesse max, accélération, vitesse en virage, rattrapage)
export const RACE_LEVELS = {
  easy: { name: 'Facile', gain: 0.85, top: 0.9, acc: 0.8, lat: 0.82, band: 0.6 },
  normal: { name: 'Normal', gain: 1, top: 0.97, acc: 1, lat: 1, band: 1 },
  hard: { name: 'Difficile', gain: 1.15, top: 1, acc: 1.1, lat: 1.08, band: 1.3 },
};
export const racePrize = (place, lv) => Math.round(((RACE_PRIZES[place] || 0) * RACE_LEVELS[lv].gain) / 10) * 10;
const START = { x: 270, z: 200 }; // ligne de départ / d'arrivée (rue est, vers le nord)
const CORNERS = [
  [270, -270],
  [-270, -270],
  [-270, 270],
  [270, 270],
];
const RC = 26; // rayon des virages (m)
const STEP = 2; // un point tous les 2 m
const PLAYER_SLOT = { s: -14, lane: 3.2 };
// rond jaune sur le trottoir (à côté de la rue : on ne le traverse pas en roulant dans la rue)
export const RACE_RING = { x: 284, z: 234, r: 6 }; // 12 m de large : du bord de la rue jusque sur l'herbe
// téléportation « Course » : juste devant le rond, tourné vers lui
export const RACE_SPAWN = { id: 'race', name: 'Course 🏁', x: 284, z: 252, yaw: 0 };
const WALL_OFF = 7.6; // murs invisibles de chaque côté de la route pendant la course
const ROADS_IN = [-170, -70, 70, 170]; // rues de la ville qui partent du boulevard (côté intérieur)
const ROADS_OUT = [0]; // routes qui partent vers l'extérieur
const BOTS = [
  { name: 'Léo', car: 'r8', color: null, s: -4, lane: -3.2, k: 0.95 },
  { name: 'Sacha', car: 'huracan', color: '#1d6bff', s: -4, lane: 3.2, k: 0.975 },
  { name: 'Nina', car: 'f488', color: '#c40018', s: -14, lane: -3.2, k: 1 },
];
const ORD = ['1er', '2e', '3e', '4e'];

// trajectoire : ligne droite -> virage arrondi -> ... -> retour à la ligne de départ
function buildPath() {
  const raw = [];
  const push = (x, z) => raw.push([x, z]);
  let px = START.x;
  let pz = START.z;
  push(px, pz);
  const pts = [...CORNERS, [START.x, START.z]];
  for (let i = 0; i < CORNERS.length; i++) {
    const [cx, cz] = CORNERS[i];
    const [nx, nz] = pts[i + 1];
    const d1 = Math.hypot(cx - px, cz - pz);
    const d2 = Math.hypot(nx - cx, nz - cz);
    const ax = cx + ((px - cx) / d1) * RC;
    const az = cz + ((pz - cz) / d1) * RC;
    const bx = cx + ((nx - cx) / d2) * RC;
    const bz = cz + ((nz - cz) / d2) * RC;
    push(ax, az);
    for (let t = 0.05; t < 1; t += 0.05) {
      const u = 1 - t;
      push(u * u * ax + 2 * u * t * cx + t * t * bx, u * u * az + 2 * u * t * cz + t * t * bz);
    }
    push(bx, bz);
    px = cx;
    pz = cz;
  }
  push(START.x, START.z);
  // rééchantillonnage régulier
  const seg = [];
  let L = 0;
  for (let i = 1; i < raw.length; i++) {
    const l = Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    seg.push(l);
    L += l;
  }
  const n = Math.round(L / STEP);
  const step = L / n;
  const P = [];
  let si = 0;
  let acc = 0;
  for (let k = 0; k < n; k++) {
    const want = k * step;
    while (si < seg.length - 1 && acc + seg[si] < want) acc += seg[si++];
    const t = seg[si] > 0 ? (want - acc) / seg[si] : 0;
    const a = raw[si];
    const b = raw[si + 1];
    P.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t });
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
  // vitesse max en virage (sans les adversaires, adhérence de base)
  for (let k = 0; k < n; k++) {
    const a = P[(k - 2 + n) % n];
    const b = P[(k + 2) % n];
    const ang = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
    const curv = ang / (4 * step);
    P[k].vc = curv > 1e-4 ? Math.sqrt(1 / curv) : 999; // multiplié par sqrt(adhérence latérale)
  }
  return { P, L, step, n };
}

function ord(i) {
  return ORD[i] || i + 1 + 'e';
}

export class Race {
  constructor(game) {
    this.game = game;
    this.path = buildPath();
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
    const bz = R.z - R.r - 2; // juste après le rond (les poteaux ne sont pas dans le rond)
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
    const pts = [[START.x, START.z], ...CORNERS];
    for (let i = 0; i < CORNERS.length; i++) {
      const [cx, cz] = CORNERS[i];
      const [px, pz] = pts[i];
      const [nx, nz] = i < CORNERS.length - 1 ? CORNERS[i + 1] : [START.x, START.z];
      const ix = Math.sign(cx - px);
      const iz = Math.sign(cz - pz);
      // panneau en face de la voiture qui arrive, au-delà du virage (côté extérieur), flèches vers la sortie
      const sx = cx + ix * 11;
      const sz = cz + iz * 11;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), cmat);
      sign.position.set(sx, 2.4, sz);
      sign.lookAt(px, 2.4, pz);
      const ox = Math.sign(nx - cx);
      const oz = Math.sign(nz - cz);
      // la flèche dessinée pointe vers +x local : on retourne le panneau si la sortie est à gauche
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(sign.quaternion);
      if (right.x * ox + right.z * oz < 0) sign.scale.x = -1;
      g.add(sign);
      for (const d of [-3.5, 3.5]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.4, 0.2), pmat);
        p.position.copy(sign.position).addScaledVector(right, d);
        p.position.y = 1.2;
        g.add(p);
      }
    }
    scene.add(g);
  }

  // charge les voitures des adversaires (une fois, quand on approche de la grille)
  preload() {
    if (this.loading) return this.loading;
    this.loading = Promise.all(
      BOTS.map(async (b) => {
        const def = carById(b.car);
        const template = await loadRealModel(b.car);
        const visual = buildCarVisual(def, b.color, { assets: this.game.assets, template });
        const group = new THREE.Group();
        visual.root.position.y = 0;
        group.add(visual.root);
        group.visible = false;
        this.game.scene.add(group);
        return { ...b, def, group, visual };
      }),
    ).then((list) => (this.models = list));
    this.loading.catch(() => (this.loading = null));
    return this.loading;
  }

  // rond jaune de départ (sur le trottoir)
  inZone(p) {
    return Math.hypot(p.x - RACE_RING.x, p.z - RACE_RING.z) < RACE_RING.r;
  }

  // flèches jaunes au sol tout le long du circuit, panneaux « tout droit » aux carrefours et murs invisibles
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
    const streets = [
      { ax: 'x', v: 270 },
      { ax: 'z', v: -270 },
      { ax: 'x', v: -270 },
      { ax: 'z', v: 270 },
    ];
    for (const st of streets) {
      const inward = -Math.sign(st.v); // vers le centre de la ville
      for (const [list, side] of [[ROADS_IN, inward], [ROADS_OUT, -inward]]) {
        for (const cval of list) {
          const cx = st.ax === 'x' ? st.v : cval;
          const cz = st.ax === 'x' ? cval : st.v;
          // sens de la course à cet endroit
          let best = 0;
          let bd = Infinity;
          for (let i = 0; i < P.length; i++) {
            const d = (P[i].x - cx) ** 2 + (P[i].z - cz) ** 2;
            if (d < bd) {
              bd = d;
              best = i;
            }
          }
          const t = P[best];
          const sx = st.ax === 'x' ? cx + side * (WALL_OFF + 0.4) : cx;
          const sz = st.ax === 'x' ? cz : cz + side * (WALL_OFF + 0.4);
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), smat);
          sign.position.set(sx, 2, sz);
          sign.lookAt(cx, 2, cz); // face à la route
          const right = new THREE.Vector3(1, 0, 0).applyQuaternion(sign.quaternion);
          if (right.x * t.tx + right.z * t.tz < 0) sign.scale.x = -1; // la flèche montre le sens de la course
          g.add(sign);
        }
      }
    }
    scene.add(g);
    this.guides = g;
    // murs invisibles des deux côtés de la route (un seul corps, ajouté au monde pendant la course)
    const body = new CANNON.Body({ mass: 0 });
    const seg = 8; // points par morceau de mur (16 m)
    for (let i = 0; i < P.length; i += seg) {
      const a = P[i];
      const b = P[(i + seg) % P.length];
      for (const side of [-1, 1]) {
        const ax = a.x - a.tz * WALL_OFF * side;
        const az = a.z + a.tx * WALL_OFF * side;
        const bx = b.x - b.tz * WALL_OFF * side;
        const bz = b.z + b.tx * WALL_OFF * side;
        const len = Math.hypot(bx - ax, bz - az) + 1.2;
        const yaw = Math.atan2(bx - ax, bz - az);
        const qq = new CANNON.Quaternion();
        qq.setFromEuler(0, yaw, 0);
        body.addShape(new CANNON.Box(new CANNON.Vec3(0.3, 3, len / 2)), new CANNON.Vec3((ax + bx) / 2, 3, (az + bz) / 2), qq);
      }
    }
    this.walls = body;
  }

  setGuides(on) {
    if (!this.guides) this.buildTrackGuides();
    this.guides.visible = on;
    const w = this.game.world;
    const inWorld = w.bodies.includes(this.walls);
    if (on && !inWorld) w.addBody(this.walls);
    if (!on && inWorld) w.removeBody(this.walls);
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
    this.pick.innerHTML = `<div class="box"><h2>🏁 Course</h2><p>${RACE_LAPS} tours de la ville contre 3 pilotes</p>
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
    try {
      await this.preload();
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
    const pw = c.def.hp / c.def.mass;
    const LV = RACE_LEVELS[this.level];
    this.carId = c.def.id;
    this.bots = this.models.map((m) => ({
      ...m,
      s: m.s,
      v: 0,
      vmax: Math.min(top, top * LV.top * m.k),
      acc: (3 + pw * 12) * LV.acc * m.k,
      lat: 8.5 * c.def.grip * LV.lat * m.k,
      band: LV.band,
      lane: m.lane,
      done: false,
    }));
    for (const b of this.bots) b.group.visible = true;
    this.placeBots();
  }

  placeBots() {
    for (const b of this.bots) {
      const sl = this.slot(b.s, b.lane);
      b.group.position.set(sl.x, this.rideY, sl.z);
      b.group.rotation.set(0, sl.yaw, 0);
    }
  }

  // vitesse visée à l'abscisse s : freinage anticipé avant les virages
  target(b, s) {
    const { step } = this.path;
    let v = b.vmax;
    const brake = 8;
    for (let d = 0; d < 160; d += step * 2) {
      const P = this.path.P[this.at(s + d).i];
      const lim = P.vc * Math.sqrt(b.lat); // v = sqrt(a_lat * rayon)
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
        b.v += Math.max(-14 * dt, Math.min(b.acc * dt, tv - b.v));
      }
      b.s += b.v * dt;
      if (!b.done && b.s >= total) {
        b.done = true;
        this.finished.push(b.name);
      }
      const sl = this.slot(b.s, b.lane);
      b.group.position.set(sl.x, this.rideY, sl.z);
      b.group.rotation.set(0, sl.yaw, 0);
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
    const lap = Math.min(RACE_LAPS, Math.max(1, Math.floor(this.ps / this.path.L) + 1));
    const place = this.position();
    const warn = this.state === 'run' && this.off > 40 ? '<div class="rw">⚠️ Retourne sur le circuit</div>' : '';
    this.showHud(`🏁 Tour <b>${lap}/${RACE_LAPS}</b> · <b>${ord(place)}</b> / 4${warn}`);
  }
}
