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
export function exportCode(save) {
  const json = JSON.stringify({ ...save, savedAt: Date.now() });
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return 'SCG1-' + btoa(bin);
}

export function importCode(code) {
  const c = String(code || '').trim().replace(/\s+/g, '');
  if (!c.startsWith('SCG1-')) throw new Error('Code invalide');
  const bin = atob(c.slice(5));
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (!data || typeof data !== 'object' || !('money' in data)) throw new Error('Code invalide');
  if (data.reset !== RESET_ID) throw new Error('Code d\'avant la remise à zéro : plus valable');
  const s = normalizeSave(data);
  s.savedAt = Date.now();
  return s;
}
