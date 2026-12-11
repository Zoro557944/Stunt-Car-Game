// Sauvegarde automatique dans le navigateur, conçue pour ne jamais perdre la progression :
// - trois copies : localStorage (principale + secours) et IndexedDB ;
// - la sauvegarde la plus récente et valide est reprise au démarrage ;
// - compatible avec les mises à jour du jeu : nouvelles voitures, voitures retirées puis remises,
//   nouveaux réglages ou statistiques (les valeurs manquantes sont complétées, rien n'est effacé) ;
// - code de sauvegarde à copier / coller (Options) pour changer d'appareil ou de navigateur.
import { newStats } from './quests.js';
import { CARS } from './cars.js';

const KEY = 'stuntcar_save_v1'; // nom inchangé : les parties existantes sont reprises telles quelles
const BACKUP = 'stuntcar_save_backup';
const IDB_NAME = 'stuntcar_saves';
const VERSION = 2;
// Remise à zéro générale : changer ce numéro efface la progression de tous les joueurs (argent, voitures,
// quêtes, stats) à leur prochain lancement ; ils repartent avec RESET_MONEY. Les étoiles trouvées et les
// réglages (qualité, son, caméra) sont gardés. Les anciens codes de sauvegarde ne sont plus acceptés.
export const RESET_ID = 2;
const RESET_MONEY = 100000;
// codes de sauvegarde déjà chargés sur cet appareil (gardé à part : survit à « Effacer la sauvegarde »)
const USED = 'stuntcar_used_codes';

function newId() {
  const a = new Uint32Array(3);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => (a[i] = (Math.random() * 2 ** 32) >>> 0));
  return [...a].map((x) => x.toString(36).padStart(7, '0')).join('');
}
function readUsed() {
  try {
    const d = JSON.parse(localStorage.getItem(USED) || '[]');
    return Array.isArray(d) ? d.filter((x) => typeof x === 'string') : [];
  } catch (e) {
    return [];
  }
}
function addUsed(ids) {
  const all = [...new Set([...readUsed(), ...ids.filter(Boolean)])].slice(-500);
  try {
    localStorage.setItem(USED, JSON.stringify(all));
  } catch (e) {
    /* stockage plein */
  }
  return all;
}

export function defaultSave() {
  return {
    v: VERSION,
    reset: RESET_ID,
    usedCodes: [], // codes déjà chargés (un code ne sert qu'une fois)
    syncId: newId(), // identifiant secret de la partie en ligne (partagé par les appareils liés)
    savedAt: 0,
    money: 2000,
    owned: ['cayman'],
    ownedAll: ['cayman'],
    current: 'cayman',
    colors: {},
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
  s.questsDone = { ...(data.questsDone || {}) };
  s.starsFound = { ...(data.starsFound || {}) };
  const m = Number(data.money);
  s.money = Number.isFinite(m) && m >= 0 ? m : def.money;
  // toutes les voitures achetées, même celles absentes de cette version du jeu (elles reviennent si on les remet)
  const all = new Set([...(Array.isArray(data.ownedAll) ? data.ownedAll : []), ...(Array.isArray(data.owned) ? data.owned : []), 'cayman']);
  s.ownedAll = [...all];
  s.owned = s.ownedAll.filter((id) => CARS.some((c) => c.id === id));
  if (!s.owned.includes('cayman')) s.owned.unshift('cayman');
  if (!s.owned.includes(s.current)) s.current = s.owned[0];
  s.savedAt = Number(data.savedAt) || 0;
  s.usedCodes = Array.isArray(data.usedCodes) ? data.usedCodes.filter((x) => typeof x === 'string').slice(-500) : [];
  s.syncId = typeof data.syncId === 'string' && /^[a-z0-9]{12,48}$/.test(data.syncId) ? data.syncId : newId();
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
export async function loadSave() {
  const all = [readLS(KEY), readLS(BACKUP), await readIDB()].filter(Boolean);
  const copies = all.filter((d) => d.reset === RESET_ID);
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
  for (const d of copies) if (Array.isArray(d.usedCodes)) s.usedCodes = [...new Set([...s.usedCodes, ...d.usedCodes])];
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
    json = JSON.stringify(save);
  } catch (e) {
    return;
  }
  try {
    localStorage.setItem(KEY, json);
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

// ---- Code de sauvegarde (copier / coller entre appareils)
// Chaque code est à USAGE UNIQUE : une fois chargé, il est refusé (on ne peut pas recharger sans cesse la même
// partie). Le code est signé : modifié à la main (argent, voitures…), il est refusé.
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
function b64(str) {
  let bin = '';
  for (const b of new TextEncoder().encode(str)) bin += String.fromCharCode(b);
  return btoa(bin);
}
function unb64(str) {
  const bin = atob(str);
  return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
}

export function exportCode(save) {
  const data = { ...save, savedAt: Date.now(), cid: newId() };
  const body = b64(JSON.stringify(data));
  return 'SCG2-' + body + '.' + sign(body);
}

// le joueur a confirmé le chargement : le code ne marchera plus jamais sur cet appareil
export function useCode(save) {
  if (save && save.codeId) addUsed([save.codeId]);
}

// Vérifie un code (signature, usage unique) et renvoie la partie à charger
export function importCode(code, current) {
  const c = String(code || '').trim().replace(/\s+/g, '');
  if (c.startsWith('SCG1-')) throw new Error('Ancien code : plus valable');
  if (!c.startsWith('SCG2-')) throw new Error('Code invalide');
  const dot = c.lastIndexOf('.');
  const body = c.slice(5, dot);
  if (dot < 6 || sign(body) !== c.slice(dot + 1)) throw new Error('Code invalide ou modifié');
  const data = JSON.parse(unb64(body));
  if (!data || typeof data !== 'object' || !('money' in data) || typeof data.cid !== 'string') throw new Error('Code invalide');
  if (data.reset !== RESET_ID) throw new Error("Code d'avant la remise à zéro : plus valable");
  const used = new Set([...readUsed(), ...((current && current.usedCodes) || [])]);
  if (used.has(data.cid) || (data.usedCodes || []).includes(data.cid)) throw new Error('Ce code a déjà été utilisé (usage unique)');
  const s = normalizeSave(data);
  delete s.cid;
  Object.defineProperty(s, 'codeId', { value: data.cid }); // consommé par useCode() une fois confirmé
  s.usedCodes = [...new Set([...s.usedCodes, ...used, data.cid])].slice(-500);
  s.savedAt = Date.now();
  return s;
}
