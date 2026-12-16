// Sauvegarde automatique dans le navigateur, conçue pour ne jamais perdre la progression :
// - trois copies : localStorage (principale + secours) et IndexedDB ;
// - la sauvegarde la plus récente et valide est reprise au démarrage ;
// - compatible avec les mises à jour du jeu : nouvelles voitures, voitures retirées puis remises,
//   nouveaux réglages ou statistiques (les valeurs manquantes sont complétées, rien n'est effacé) ;
// - code de sauvegarde à copier / coller (Options) pour changer d'appareil ou de navigateur.
import { newStats } from './quests.js';
import { CARS, VEHICLES, PAINTS } from './cars.js';
import { RIDER_PARTS, RIDER_DEFAULT, VISORS } from './rider.js';
import { buildQuests, ensureDaily } from './quests.js';

const KEY = 'stuntcar_save_v1'; // nom inchangé : les parties existantes sont reprises telles quelles
const BACKUP = 'stuntcar_save_backup';
const IDB_NAME = 'stuntcar_saves';
const VERSION = 2;
// Remise à zéro générale : changer ce numéro efface la progression de tous les joueurs (argent, voitures,
// quêtes, stats) à leur prochain lancement ; ils repartent avec RESET_MONEY. Les étoiles trouvées et les
// réglages (qualité, son, caméra) sont gardés. Les anciens codes de sauvegarde ne sont plus acceptés.
export const RESET_ID = 2;
const RESET_MONEY = 100000;

export function defaultSave() {
  return {
    v: VERSION,
    reset: RESET_ID,
    savedAt: 0,
    money: 2000,
    owned: ['cayman'],
    ownedAll: ['cayman'],
    current: 'cayman',
    colors: {},
    helmet: '#c8102e', // couleur du casque de moto (= rider.helmet, gardé pour les anciennes versions)
    rider: { ...RIDER_DEFAULT }, // tenue du pilote de moto (menu Pilote du garage)
    stats: newStats(),
    questsDone: {},
    starsFound: {},
    settings: { volume: 0.5, quality: 'high', camera: 0 },
  };
}

// Complète une sauvegarde (ancienne version, données partielles) sans rien perdre
export function normalizeSave(data) {
  const def = defaultSave();
  if (!data || typeof data !== 'object') return def;
  const s = { ...def, ...data };
  s.v = VERSION;
  s.reset = RESET_ID;
  s.stats = { ...def.stats, ...(data.stats || {}) };
  s.settings = { ...def.settings, ...(data.settings || {}) };
  s.colors = { ...(data.colors || {}) };
  s.helmet = typeof data.helmet === 'string' && /^#[0-9a-f]{6}$/i.test(data.helmet) ? data.helmet : def.helmet;
  const rd = data.rider && typeof data.rider === 'object' ? data.rider : {};
  s.rider = {};
  for (const P of RIDER_PARTS) {
    const ok = P.visor ? VISORS : PAINTS;
    s.rider[P.key] = typeof rd[P.key] === 'string' && ok.includes(rd[P.key].toLowerCase()) ? rd[P.key].toLowerCase() : RIDER_DEFAULT[P.key];
  }
  if (!data.rider) s.rider.helmet = s.rider.accent = s.helmet; // ancienne sauvegarde : casque déjà choisi
  s.helmet = s.rider.helmet;
  s.questsDone = { ...(data.questsDone || {}) };
  s.starsFound = { ...(data.starsFound || {}) };
  const m = Number(data.money);
  s.money = Number.isFinite(m) && m >= 0 ? m : def.money;
  // toutes les voitures achetées, même celles absentes de cette version du jeu (elles reviennent si on les remet)
  const all = new Set([...(Array.isArray(data.ownedAll) ? data.ownedAll : []), ...(Array.isArray(data.owned) ? data.owned : []), 'cayman']);
  s.ownedAll = [...all];
  s.owned = s.ownedAll.filter((id) => VEHICLES.some((c) => c.id === id)); // voitures et motos
  if (!s.owned.includes('cayman')) s.owned.unshift('cayman');
  if (!s.owned.includes(s.current)) s.current = s.owned[0];
  s.savedAt = Number(data.savedAt) || 0;
  delete s.usedCodes; // ancien système de codes à usage unique
  delete s.cid;
  delete s._sig;
  return s;
}

function readLS(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d && typeof d === 'object' ? d : null;
  } catch (e) {
    return null; // copie abîmée : ignorée (les autres copies prennent le relais)
  }
}

// ---- IndexedDB (troisième copie, plus durable que localStorage sur certains navigateurs)
function idb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('IndexedDB indisponible'));
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('save');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function readIDB() {
  return idb()
    .then(
      (d) =>
        new Promise((resolve) => {
          const tx = d.transaction('save', 'readonly');
          const req = tx.objectStore('save').get('main');
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        }),
    )
    .catch(() => null);
}
let idbBusy = false;
let idbPending = null;
function writeIDB(json) {
  idbPending = json;
  if (idbBusy) return;
  idbBusy = true;
  idb()
    .then((d) => {
      const tx = d.transaction('save', 'readwrite');
      tx.objectStore('save').put(JSON.parse(idbPending), 'main');
      idbPending = null;
      tx.oncomplete = tx.onerror = () => {
        idbBusy = false;
        if (idbPending) writeIDB(idbPending);
      };
    })
    .catch(() => {
      idbBusy = false;
    });
}

// Démarrage : la copie valide la plus récente parmi les trois
// signature des copies de la sauvegarde (une copie modifiée à la main est refusée)
const SALT = 'sCg2|stunt-car|9f3a71c2e8';
function sign(str) {
  // deux hachages 32 bits (FNV-1a et murmur) mélangés au sel
  let h1 = 0x811c9dc5, h2 = 0x9747b28c;
  const t = SALT + str + SALT;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
    h2 ^= h2 >>> 13;
  }
  h1 = Math.imul(h1 ^ (h1 >>> 15), 0x2c1b3c6d) >>> 0;
  h2 = Math.imul(h2 ^ (h2 >>> 16), 0x297a2d39) >>> 0;
  return h1.toString(36) + h2.toString(36);
}

// Chaque copie de la sauvegarde est signée : modifiée à la main (argent, voitures…), elle est refusée.
const SEALED = 'stuntcar_sealed'; // présent une fois que l'appareil écrit des copies signées
function sealedDevice() {
  try {
    return !!localStorage.getItem(SEALED);
  } catch (e) {
    return false;
  }
}
function verify(d) {
  if (typeof d._sig !== 'string') return !sealedDevice(); // anciennes copies (avant la signature) : une seule fois
  const c = { ...d };
  delete c._sig;
  return sign(JSON.stringify(c)) === d._sig;
}
function seal(save) {
  const c = { ...save };
  delete c._sig;
  const json = JSON.stringify(c);
  return json.slice(0, -1) + (json.length > 2 ? ',' : '') + '"_sig":' + JSON.stringify(sign(json)) + '}';
}

export async function loadSave() {
  const all = [readLS(KEY), readLS(BACKUP), await readIDB()].filter(Boolean);
  const copies = all.filter((d) => d.reset === RESET_ID && verify(d));
  if (!copies.length && all.some((d) => d.reset === RESET_ID)) {
    // partie modifiée à la main : refusée, nouvelle partie (réglages gardés)
    const fresh = defaultSave();
    const old = all.find((d) => d.settings && typeof d.settings === 'object');
    if (old) fresh.settings = { ...fresh.settings, ...old.settings };
    return fresh;
  }
  if (!copies.length) {
    // aucune partie, ou seulement des parties d'avant la remise à zéro : nouvelle partie (réglages gardés)
    const fresh = defaultSave();
    if (!all.length) return fresh; // tout nouveau joueur
    all.sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0));
    const old = all.find((d) => d.settings && typeof d.settings === 'object');
    if (old) fresh.settings = { ...fresh.settings, ...old.settings };
    // étoiles gardées : toutes celles trouvées, dans n'importe quelle copie
    for (const d of all) if (d.starsFound && typeof d.starsFound === 'object') Object.assign(fresh.starsFound, d.starsFound);
    fresh.stats.stars = Object.keys(fresh.starsFound).length;
    fresh.money = RESET_MONEY;
    return fresh;
  }
  copies.sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0));
  const s = normalizeSave(copies[0]);
  delete s._sig;
  // stockage « persistant » : le navigateur évite d'effacer la partie pour faire de la place
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {
    /* non disponible */
  }
  return s;
}

let lastBackup = 0;
export function writeSave(save) {
  save.v = VERSION;
  save.reset = RESET_ID;
  save.savedAt = Date.now();
  save.ownedAll = [...new Set([...(save.ownedAll || []), ...save.owned])];
  let json;
  try {
    json = seal(save);
  } catch (e) {
    return;
  }
  try {
    localStorage.setItem(KEY, json);
    localStorage.setItem(SEALED, '1');
    // copie de secours décalée (au plus toutes les 30 s)
    if (save.savedAt - lastBackup > 30000) {
      localStorage.setItem(BACKUP, json);
      lastBackup = save.savedAt;
    }
  } catch (e) {
    /* stockage plein ou indisponible : IndexedDB prend le relais */
  }
  writeIDB(json);
}

export function resetSave() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(BACKUP);
  } catch (e) {
    /* rien */
  }
  return idb()
    .then(
      (d) =>
        new Promise((resolve) => {
          const tx = d.transaction('save', 'readwrite');
          tx.objectStore('save').delete('main');
          tx.oncomplete = tx.onerror = resolve;
        }),
    )
    .catch(() => {});
}
function b64(str) {
  let bin = '';
  for (const b of new TextEncoder().encode(str)) bin += String.fromCharCode(b);
  return btoa(bin);
}
function unb64(str) {
  const bin = atob(str);
  return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
}

// ---- Code de partie compact (≈ 60 à 200 caractères) : toute la partie, signée ----
// argent, voitures, voiture choisie, peintures, étoiles, quêtes terminées, statistiques (au mètre / dixième
// de seconde près), toits, zones, distances par marque, quêtes du jour en cours. Les réglages restent ceux
// de l'appareil. Chaque nombre prend juste la place dont il a besoin (codage Exp-Golomb).
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const CODE_V = 4; // 3 : voitures + motos + couleur du casque ; 4 : + tenue du pilote (les codes v2 et v3 restent acceptés)
// liste des véhicules, bits pour les véhicules possédés / le véhicule choisi / l'index d'une peinture, selon la version
const verInfo = (v) =>
  v >= 3 ? { list: VEHICLES, own: 40, cur: 6, idx: 6, brands: [...new Set(VEHICLES.map((c) => c.brand))] } : { list: CARS, own: 24, cur: 5, idx: 5, brands: [...new Set(CARS.map((c) => c.brand))] };
const N_STARS = 40; // étoiles de la carte
const ZONE_IDS = ['park', 'city', 'airport', 'stunt', 'dirt', 'hills', 'bowl', 'country'];
const FREE_GROUPS = ['roof', 'zone', 'brand', 'z']; // quêtes indépendantes (les autres sont des paliers)
// statistiques numériques : [clé, échelle]
const STAT_Q = [
  ['totalDist', 0.1], ['maxSpeed', 1], ['maxAir', 10], ['totalAir', 10], ['maxJumpDist', 1], ['jumps', 1],
  ['maxHeight', 1], ['flips', 1], ['rolls', 1], ['spins', 1], ['cleanLandings', 1], ['roofLandings', 1],
  ['driftTotal', 1], ['maxDrift', 1], ['moneyEarned', 1], ['nitroTime', 1], ['maxFlipsOne', 1], ['maxRollsOne', 1],
  ['maxTricksOne', 1], ['crashes', 1],
];
let QINFO = null;
function questInfo() {
  if (QINFO) return QINFO;
  const qs = buildQuests();
  const groups = [];
  const byKey = new Map();
  for (const q of qs) {
    const k = q.id.replace(/_[^_]*$/, '');
    if (!byKey.has(k)) {
      byKey.set(k, []);
      groups.push(k);
    }
    byKey.get(k).push(q.id);
  }
  const roofIds = qs.filter((q) => q.id.startsWith('roof_')).map((q) => q.id.slice(5));
  const brands = [...new Set(CARS.map((c) => c.brand))];
  return (QINFO = { groups, byKey, roofIds, brands });
}
const DAY0 = Date.UTC(2026, 0, 1);
const dayNum = (key) => Math.round((Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) - DAY0) / 864e5);
const dayKey = (n) => new Date(DAY0 + n * 864e5).toISOString().slice(0, 10);

class BitW {
  constructor() {
    this.b = '';
  }
  u(v, n) {
    this.b += BigInt(Math.max(0, Math.floor(Number(v) || 0))).toString(2).padStart(n, '0').slice(-n);
  }
  big(v, n) {
    this.b += v.toString(2).padStart(n, '0').slice(-n);
  }
  eg(v) {
    // Exp-Golomb : petits nombres = peu de bits
    const x = BigInt(Math.max(0, Math.round(Number(v) || 0))) + 1n;
    const s = x.toString(2);
    this.b += '0'.repeat(s.length - 1) + s;
  }
}
class BitR {
  constructor(b) {
    this.b = b;
    this.p = 0;
  }
  need(n) {
    if (this.p + n > this.b.length) throw new Error('Code invalide');
  }
  big(n) {
    this.need(n);
    const v = n ? BigInt('0b' + this.b.slice(this.p, this.p + n)) : 0n;
    this.p += n;
    return v;
  }
  u(n) {
    return Number(this.big(n));
  }
  eg() {
    let z = 0;
    while (this.b[this.p] === '0') {
      z++;
      this.p++;
      if (z > 60) throw new Error('Code invalide');
    }
    return Number(this.big(z + 1) - 1n);
  }
}
function toB64(bits) {
  while (bits.length % 6) bits += '0';
  let out = '';
  for (let i = 0; i < bits.length; i += 6) out += B64[parseInt(bits.slice(i, i + 6), 2)];
  return out;
}
function fromB64(str) {
  let bits = '';
  for (const ch of str) {
    const v = B64.indexOf(ch);
    if (v < 0) throw new Error('Code invalide');
    bits += v.toString(2).padStart(6, '0');
  }
  return bits;
}
const sig30 = (bits) => parseInt(sign('code|' + bits).slice(0, 6), 36) % 2 ** 30;
const bitsFor = (n) => Math.ceil(Math.log2(n + 1));

export function exportCode(save) {
  const { groups, byKey, roofIds } = questInfo();
  const VI = verInfo(CODE_V);
  const LIST = VI.list;
  const brands = VI.brands;
  const S = save.stats || {};
  const w = new BitW();
  w.u(CODE_V, 3);
  w.eg(save.money);
  let ownBits = 0n;
  LIST.forEach((c, i) => {
    if (save.owned.includes(c.id)) ownBits |= 1n << BigInt(i);
  });
  w.big(ownBits, VI.own);
  w.u(Math.max(0, LIST.findIndex((c) => c.id === save.current)), VI.cur);
  let st = 0n;
  for (let i = 0; i < N_STARS; i++) if (save.starsFound[i]) st |= 1n << BigInt(i);
  w.big(st, N_STARS);
  // quêtes : paliers = nombre fait par série ; indépendantes = une case chacune
  for (const g of groups) {
    const ids = byKey.get(g);
    if (FREE_GROUPS.includes(g)) for (const id of ids) w.u(save.questsDone[id] ? 1 : 0, 1);
    else w.u(ids.filter((id) => save.questsDone[id]).length, bitsFor(ids.length));
  }
  // peintures : liste courte ou toutes les voitures, le plus court des deux
  const pal = LIST.map((c) => (save.owned.includes(c.id) ? PAINTS.indexOf(String(save.colors[c.id] || '').toLowerCase()) + 1 : 0));
  const used = pal.map((k, i) => [i, k]).filter(([, k]) => k > 0);
  const denseBits = bitsFor(17 ** LIST.length - 1);
  if (6 + used.length * (VI.idx + 4) <= denseBits) {
    w.u(0, 1);
    w.u(used.length, 6);
    for (const [i, k] of used) {
      w.u(i, VI.idx);
      w.u(k - 1, 4);
    }
  } else {
    w.u(1, 1);
    let v = 0n;
    for (let i = LIST.length - 1; i >= 0; i--) v = v * 17n + BigInt(pal[i]);
    w.big(v, denseBits);
  }
  w.u(PAINTS.indexOf(String(save.helmet || '').toLowerCase()) + 1, 5); // couleur du casque
  const rider = save.rider || {};
  for (const P of RIDER_PARTS) if (P.key !== 'helmet') w.u((P.visor ? VISORS : PAINTS).indexOf(String(rider[P.key] || '').toLowerCase()) + 1, 5); // tenue du pilote
  for (const [k, sc] of STAT_Q) w.eg((S[k] || 0) * sc);
  for (const id of roofIds) w.eg((S.roofs || {})[id] || 0);
  for (const z of ZONE_IDS) w.u((S.zones || {})[z] ? 1 : 0, 1);
  for (const z of ZONE_IDS) w.eg((S.zoneMaxSpeed || {})[z] || 0);
  for (const z of ZONE_IDS) w.eg(((S.zoneMaxAir || {})[z] || 0) * 10);
  for (const z of ZONE_IDS) w.eg((S.zoneJumps || {})[z] || 0);
  for (const b of brands) w.eg(((S.brandDist || {})[b] || 0) / 100);
  // quêtes du jour en cours
  const D = save.daily;
  if (D && D.date && Array.isArray(D.ids)) {
    w.u(1, 1);
    w.eg(Math.max(0, dayNum(D.date)));
    for (const id of D.ids) w.u(D.done && D.done[id] ? 1 : 0, 1);
    w.u(D.bonus ? 1 : 0, 1);
    const base = D.base || {};
    w.eg(Math.max(0, (S.totalDist || 0) - (base.totalDist ?? S.totalDist ?? 0)) / 10);
    w.eg(Math.max(0, (S.totalAir || 0) - (base.totalAir ?? S.totalAir ?? 0)) * 10);
    const mx = D.max || {};
    w.eg(mx.speed || 0);
    w.eg(mx.jumpDist || 0);
    w.eg(mx.height || 0);
    w.eg((mx.air || 0) * 10);
  } else w.u(0, 1);
  const bits = w.b;
  return toB62(bits + BigInt(sig30(bits)).toString(2).padStart(30, '0'));
}

// lettres et chiffres seulement (pas de tiret ni de tiret du bas : facile à taper sur téléphone)
const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
function toB62(bits) {
  let v = BigInt('0b1' + bits); // un 1 devant pour garder les zéros du début
  let out = '';
  while (v > 0n) {
    out = B62[Number(v % 62n)] + out;
    v /= 62n;
  }
  return out;
}
function fromB62(str) {
  let v = 0n;
  for (const ch of str) {
    const d = B62.indexOf(ch);
    if (d < 0) throw new Error('Code invalide');
    v = v * 62n + BigInt(d);
  }
  const b = v.toString(2);
  if (b[0] !== '1') throw new Error('Code invalide');
  return b.slice(1);
}

function importCompact(code) {
  // codes actuels (lettres et chiffres) ; les codes de la version d'avant (avec - et _) marchent encore
  try {
    return readCompact(fromB62(code));
  } catch (e) {
    try {
      return readCompact(fromB64(code));
    } catch (e2) {
      throw e;
    }
  }
}

function readCompact(all) {
  const { groups, byKey, roofIds } = questInfo();
  const r = new BitR(all);
  const ver = r.u(3);
  if (ver < 2 || ver > 4) throw new Error('Code invalide');
  const VI = verInfo(ver);
  const LIST = VI.list;
  const brands = VI.brands;
  const s = defaultSave();
  const S = s.stats;
  s.money = r.eg();
  const owned = r.big(VI.own);
  const cur = r.u(VI.cur);
  const st = r.big(N_STARS);
  const qdone = [];
  for (const g of groups) {
    const ids = byKey.get(g);
    if (FREE_GROUPS.includes(g)) for (const id of ids) r.u(1) && qdone.push(id);
    else qdone.push(...ids.slice(0, r.u(bitsFor(ids.length))));
  }
  const pal = new Array(LIST.length).fill(0);
  if (r.u(1) === 0) {
    const n = r.u(ver >= 3 ? 6 : 5);
    for (let k = 0; k < n; k++) {
      const i = r.u(VI.idx);
      pal[i] = r.u(4) + 1;
    }
  } else {
    let v = r.big(bitsFor(17 ** LIST.length - 1));
    for (let i = 0; i < LIST.length; i++) {
      pal[i] = Number(v % 17n);
      v /= 17n;
    }
  }
  if (ver >= 3) {
    const hk = r.u(5);
    if (hk > 0 && PAINTS[hk - 1]) s.helmet = PAINTS[hk - 1];
    s.rider = { ...RIDER_DEFAULT, helmet: s.helmet || RIDER_DEFAULT.helmet };
    if (ver < 4) s.rider.accent = s.rider.helmet;
  }
  if (ver >= 4) {
    for (const P of RIDER_PARTS) {
      if (P.key === 'helmet') continue;
      const k = r.u(5);
      const L = P.visor ? VISORS : PAINTS;
      if (k > 0 && L[k - 1]) s.rider[P.key] = L[k - 1];
    }
  }
  for (const [k, sc] of STAT_Q) S[k] = r.eg() / sc;
  for (const id of roofIds) {
    const v = r.eg();
    if (v) S.roofs[id] = v;
  }
  for (const z of ZONE_IDS) if (r.u(1)) S.zones[z] = true;
  for (const z of ZONE_IDS) {
    const v = r.eg();
    if (v) S.zoneMaxSpeed[z] = v;
  }
  for (const z of ZONE_IDS) {
    const v = r.eg() / 10;
    if (v) S.zoneMaxAir[z] = v;
  }
  for (const z of ZONE_IDS) {
    const v = r.eg();
    if (v) S.zoneJumps[z] = v;
  }
  for (const b of brands) {
    const v = r.eg() * 100;
    if (v) S.brandDist[b] = v;
  }
  let daily = null;
  if (r.u(1)) {
    const date = dayKey(r.eg());
    const tmp = { stats: S, daily: null };
    ensureDaily(tmp, date);
    const D = tmp.daily;
    for (const id of D.ids) if (r.u(1)) D.done[id] = true;
    D.bonus = !!r.u(1);
    const dDist = r.eg() * 10;
    const dAir = r.eg() / 10;
    if ('totalDist' in D.base) D.base.totalDist = Math.max(0, S.totalDist - dDist);
    if ('totalAir' in D.base) D.base.totalAir = Math.max(0, S.totalAir - dAir);
    const sp = r.eg();
    const jd = r.eg();
    const h = r.eg();
    const air = r.eg() / 10;
    D.max = {};
    if (sp) D.max.speed = sp;
    if (jd) D.max.jumpDist = jd;
    if (h) D.max.height = h;
    if (air) D.max.air = air;
    daily = D;
  }
  const body = all.slice(0, r.p);
  if (r.u(30) !== sig30(body)) throw new Error('Code invalide ou modifié');
  // reste du code : seulement les bits de remplissage (zéros)
  if (/1/.test(all.slice(r.p))) throw new Error('Code invalide ou modifié');
  s.owned = LIST.filter((c, i) => (owned >> BigInt(i)) & 1n).map((c) => c.id);
  if (!s.owned.includes('cayman')) s.owned.unshift('cayman');
  s.ownedAll = [...s.owned];
  s.current = LIST[cur] && s.owned.includes(LIST[cur].id) ? LIST[cur].id : s.owned[0];
  for (let i = 0; i < N_STARS; i++) if ((st >> BigInt(i)) & 1n) s.starsFound[i] = true;
  S.stars = Object.keys(s.starsFound).length;
  for (const id of qdone) s.questsDone[id] = true;
  pal.forEach((k, i) => {
    if (k > 0 && LIST[i] && PAINTS[k - 1]) s.colors[LIST[i].id] = PAINTS[k - 1];
  });
  if (daily) s.daily = daily;
  return s;
}

export function exportCodeLong(save) {
  const data = { ...save, savedAt: Date.now() };
  delete data.usedCodes;
  const body = b64(JSON.stringify(data));
  return 'SCG2-' + body + '.' + sign(body);
}

// Vérifie un code (signature) et renvoie la partie à charger
export function importCode(code) {
  const c = String(code || '').trim().replace(/\s+/g, '');
  if (!c.startsWith('SCG')) {
    // code compact
    const s = importCompact(c);
    s.savedAt = Date.now();
    return s;
  }
  if (c.startsWith('SCG1-')) throw new Error('Ancien code : plus valable');
  if (!c.startsWith('SCG2-')) throw new Error('Code invalide');
  const dot = c.lastIndexOf('.');
  const body = c.slice(5, dot);
  if (dot < 6 || sign(body) !== c.slice(dot + 1)) throw new Error('Code invalide ou modifié');
  const data = JSON.parse(unb64(body));
  if (!data || typeof data !== 'object' || !('money' in data)) throw new Error('Code invalide');
  if (data.reset !== RESET_ID) throw new Error("Code d'avant la remise à zéro : plus valable");
  const s = normalizeSave(data);
  delete s.cid;
  delete s.usedCodes;
  s.savedAt = Date.now();
  return s;
}

// Accès réservé (menu caché des Options) : seul le propriétaire du jeu connaît le code de 15 caractères.
// Seule son empreinte est dans le jeu (le code lui-même n'y est écrit nulle part).
export const ACCESS_HASH = '1t2pqfhqutfjy';
export function accessHash(code) {
  let h = String(code || '').trim().toUpperCase();
  for (let i = 0; i < 2000; i++) h = sign('acc|' + i + '|' + h);
  return h;
}
