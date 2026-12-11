// Synchronisation en ligne de la partie (site Netlify uniquement).
// Une fois un code de sauvegarde chargé sur un autre appareil, les deux appareils partagent le même
// identifiant secret (syncId) : argent, voitures, peintures, quêtes, étoiles et stats restent synchronisés.
// Chaque appareil envoie ses changements et récupère ceux des autres ; si deux appareils ont joué en même
// temps, les changements sont fusionnés (argent gagné / dépensé de chaque côté, voitures des deux côtés…).
import { RESET_ID } from './save.js';

const API = '/api/sync';
const BASE = 'stuntcar_sync'; // dernière version synchronisée : { id, rev, base }
const DEVICE = 'stuntcar_device';
// champs partagés entre appareils (les réglages et la voiture choisie restent propres à chaque appareil)
const FIELDS = ['money', 'owned', 'ownedAll', 'colors', 'stats', 'questsDone', 'starsFound', 'daily', 'usedCodes'];
// statistiques qui s'additionnent (les autres sont des records : on garde le meilleur)
const COUNTERS = new Set(['totalDist', 'totalAir', 'jumps', 'flips', 'rolls', 'spins', 'cleanLandings', 'roofLandings', 'driftTotal', 'moneyEarned', 'nitroTime', 'crashes']);
const COUNTER_MAPS = new Set(['brandDist', 'zoneJumps']);

const clone = (o) => JSON.parse(JSON.stringify(o));
const union = (a, b) => [...new Set([...(a || []), ...(b || [])])];

function newId() {
  const a = new Uint32Array(3);
  crypto.getRandomValues(a);
  return [...a].map((x) => x.toString(36).padStart(7, '0')).join('');
}

export function pick(save) {
  const o = { reset: RESET_ID };
  for (const k of FIELDS) o[k] = save[k];
  return clone(o);
}

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// fusion : version en ligne + ce que cet appareil a changé depuis la dernière synchro
export function merge(remote, local, base) {
  const m = clone(remote);
  m.money = Math.max(0, Math.round((remote.money || 0) + ((local.money || 0) - (base.money || 0))));
  m.owned = union(remote.owned, local.owned);
  m.ownedAll = union(remote.ownedAll, local.ownedAll);
  m.colors = { ...(remote.colors || {}) };
  for (const k in local.colors || {}) if (!same(local.colors[k], (base.colors || {})[k])) m.colors[k] = local.colors[k];
  m.questsDone = { ...(remote.questsDone || {}), ...(local.questsDone || {}) };
  m.starsFound = { ...(remote.starsFound || {}), ...(local.starsFound || {}) };
  m.usedCodes = union(remote.usedCodes, local.usedCodes).slice(-500);
  const rs = remote.stats || {}, ls = local.stats || {}, bs = base.stats || {};
  const st = clone(rs);
  for (const k in ls) {
    const l = ls[k], r = rs[k], b = bs[k];
    if (typeof l === 'number') {
      st[k] = COUNTERS.has(k) ? (r || 0) + Math.max(0, l - (b || 0)) : Math.max(r || 0, l);
    } else if (l && typeof l === 'object') {
      const o = { ...(r || {}) };
      for (const kk in l) {
        const lv = l[kk], rv = o[kk], bv = (b || {})[kk];
        if (typeof lv === 'number') o[kk] = COUNTER_MAPS.has(k) ? (rv || 0) + Math.max(0, lv - (bv || 0)) : Math.max(rv || 0, lv);
        else if (rv === undefined) o[kk] = lv;
      }
      st[k] = o;
    }
  }
  st.stars = Object.keys(m.starsFound).length;
  m.stats = st;
  // quêtes du jour : la journée la plus récente ; même journée -> quêtes faites des deux côtés
  const rd = remote.daily, ld = local.daily;
  if (ld && (!rd || String(ld.date) > String(rd.date))) m.daily = clone(ld);
  else if (rd && ld && rd.date === ld.date) {
    const d = clone(rd);
    d.done = { ...(rd.done || {}), ...(ld.done || {}) };
    d.max = { ...(rd.max || {}) };
    for (const k in ld.max || {}) d.max[k] = Math.max(d.max[k] || 0, ld.max[k]);
    d.bonus = !!(rd.bonus || ld.bonus);
    m.daily = d;
  }
  m.reset = RESET_ID;
  return m;
}

export class Cloud {
  constructor(game) {
    this.game = game;
    this.on = typeof fetch === 'function' && /^https?:$/.test(location.protocol);
    this.busy = false;
    this.devices = 1;
    this.lastSync = 0;
    this.ok = null; // null : pas encore contacté, true : synchronisé, false : hors ligne
    try {
      this.device = localStorage.getItem(DEVICE);
      if (!this.device) localStorage.setItem(DEVICE, (this.device = newId()));
    } catch (e) {
      this.device = newId();
    }
  }

  get id() {
    return this.game.save.syncId;
  }

  readBase() {
    try {
      const b = JSON.parse(localStorage.getItem(BASE) || 'null');
      return b && b.id === this.id && Number.isInteger(b.rev) && b.base ? b : null;
    } catch (e) {
      return null;
    }
  }

  setBase(rev, data) {
    try {
      localStorage.setItem(BASE, JSON.stringify({ id: this.id, rev, base: data }));
    } catch (e) {
      /* stockage plein */
    }
  }

  static forget() {
    try {
      localStorage.removeItem(BASE);
    } catch (e) {
      /* rien */
    }
  }

  start() {
    if (!this.on) return;
    this.sync();
    // appareils liés : toutes les 12 s ; partie sur un seul appareil : sauvegarde en ligne toutes les 60 s
    setInterval(() => {
      if (document.hidden || this.game.outdated) return;
      const every = this.devices > 1 ? 12000 : 60000;
      if (Date.now() - this.lastSync >= every) this.sync();
    }, 3000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.sync();
      else this.sync(true);
    });
    window.addEventListener('pagehide', () => this.sync(true));
  }

  // ouvre le menu Garage / Quêtes : on récupère d'abord la dernière version (achat sur un autre appareil)
  refreshSoon() {
    if (this.on && this.devices > 1 && Date.now() - this.lastSync > 3000) this.sync();
  }

  async request(method, body) {
    const url = method === 'GET' ? `${API}?id=${this.id}&device=${this.device}&t=${Date.now()}` : API;
    const r = await fetch(url, {
      method,
      cache: 'no-store',
      keepalive: method === 'POST',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status !== 200 && r.status !== 409) throw new Error('sync ' + r.status);
    const d = await r.json();
    if (d.devices) this.devices = d.devices;
    return { status: r.status, ...d };
  }

  async push(data, rev) {
    const r = await this.request('POST', { id: this.id, device: this.device, rev, save: data });
    if (r.status === 200) {
      this.setBase(r.rev, data);
      return null;
    }
    return r; // conflit : version en ligne plus récente
  }

  // remplace les données partagées de la partie en cours (les objets restent les mêmes : quêtes, HUD…)
  apply(data) {
    const s = this.game.save;
    for (const k of FIELDS) if (data[k] !== undefined) s[k] = clone(data[k]);
    if (!s.owned.includes(s.current)) s.current = s.owned[0];
    this.game.onCloudUpdate();
  }

  async sync(leaving = false) {
    if (!this.on || this.busy || !this.id || this.game.noSave) return;
    this.busy = true;
    this.lastSync = Date.now();
    try {
      let base = this.readBase();
      const local = pick(this.game.save);
      if (leaving) {
        // fermeture : on envoie seulement nos changements, sans attendre
        if (base && !same(local, base.base)) await this.push(local, base.rev);
        return;
      }
      let r = await this.request('GET');
      for (let tries = 0; tries < 3 && r; tries++) {
        const remote = r.save && r.save.reset === RESET_ID ? r.save : null;
        const cur = pick(this.game.save);
        if (!remote) {
          r = await this.push(cur, r.rev); // pas encore en ligne : on envoie notre partie
          continue;
        }
        if (!base) {
          // cet appareil vient d'être lié (code chargé) : il reprend la partie en ligne
          this.apply(remote);
          this.setBase(r.rev, remote);
          break;
        }
        const changed = !same(cur, base.base);
        if (r.rev === base.rev) {
          r = changed ? await this.push(cur, r.rev) : null;
        } else if (!changed) {
          this.apply(remote);
          this.setBase(r.rev, remote);
          break;
        } else {
          const m = merge(remote, cur, base.base);
          this.apply(m);
          r = await this.push(m, r.rev);
          if (r) base = { rev: -1, base: remote }; // nouveau conflit : nos changements partent toujours de « remote »
        }
      }
      this.ok = true;
    } catch (e) {
      this.ok = false; // hors ligne : on réessaiera
    } finally {
      this.busy = false;
    }
  }
}
