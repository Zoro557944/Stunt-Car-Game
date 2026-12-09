// Sauvegarde automatique dans le navigateur (localStorage).
import { newStats } from './quests.js';
import { CARS } from './cars.js';

const KEY = 'stuntcar_save_v1';

export function defaultSave() {
  return {
    money: 2000,
    owned: ['cayman'],
    current: 'cayman',
    colors: {},
    stats: newStats(),
    questsDone: {},
    starsFound: {},
    settings: { volume: 0.5, quality: 'high', camera: 0 },
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const data = JSON.parse(raw);
    const def = defaultSave();
    const s = { ...def, ...data };
    s.stats = { ...def.stats, ...(data.stats || {}) };
    s.settings = { ...def.settings, ...(data.settings || {}) };
    s.owned = (s.owned || ['cayman']).filter((id) => CARS.some((c) => c.id === id));
    if (!s.owned.includes('cayman')) s.owned.unshift('cayman');
    if (!s.owned.includes(s.current)) s.current = s.owned[0];
    return s;
  } catch (e) {
    return defaultSave();
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch (e) {
    /* stockage indisponible */
  }
}

export function resetSave() {
  localStorage.removeItem(KEY);
}
