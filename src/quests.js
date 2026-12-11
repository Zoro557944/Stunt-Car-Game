// Système de quêtes : plus de 100 quêtes réparties en catégories, avec paliers.
import { CARS } from './cars.js';

const km = (m) => m / 1000;
const REWARD_SCALE = 0.3;
const fmt = (n) => Math.round(n).toLocaleString('fr-FR');

function tiers(cat, idBase, values, rewardFn, titleFn, descFn, metric, fmtVal = (v) => fmt(v)) {
  return values.map((v, i) => ({
    id: `${idBase}_${v}`,
    cat,
    tier: i + 1,
    title: titleFn(v, i),
    desc: descFn(v),
    target: v,
    reward: Math.round(rewardFn(v, i) / 50) * 50,
    metric,
    fmtVal,
  }));
}

const ROOF_QUESTS = [
  ['terminal', "Atterris sur le toit du terminal de l'aéroport", 'Terminal'],
  ['hangar', "Atterris sur le toit d'un hangar", 'Hangar'],
  ['tower', 'Atterris sur la tour de contrôle (!!)', 'Tour de contrôle'],
  ['plane', 'Atterris sur un avion', 'Pilote'],
  ['container', 'Atterris sur les conteneurs', 'Docker'],
  ['parking', 'Monte sur le toit du parking', 'Parking'],
  ['parkingTop', 'Atteins le sommet du parking', 'Sommet du parking'],
  ['rooftopA', 'Atterris sur le Toit A (parcours des toits)', 'Toit A'],
  ['rooftopB', 'Saute du Toit A jusqu\'au Toit B', 'Toit B'],
  ['rooftopC', 'Termine le parcours des toits (Toit C)', 'Toit C'],
  ['megatower', 'Monte au sommet du méga tremplin', 'Sommet'],
  ['bus', 'Atterris sur le toit des bus', 'Chauffeur de bus'],
  ['stuntbuilding', 'Saute sur le bâtiment du Stunt Park', 'Bâtiment'],
  ['lowbuilding', 'Monte sur un petit immeuble en ville', 'Petit immeuble'],
  ['building', 'Atterris sur le toit d\'un grand immeuble', 'Grand immeuble'],
  ['table', 'Atterris sur la table pyramide', 'Table'],
];

const ZONE_QUESTS = [
  ['park', 'Parc central'],
  ['airport', 'Aéroport'],
  ['stunt', 'Stunt Park'],
  ['dirt', 'Champ de terre'],
  ['hills', 'Collines'],
  ['country', 'Campagne'],
];

const BRANDS = ['Ferrano', 'Pfalzer', 'Lanzarotti', 'McLane'];

export function buildQuests() {
  const Q = [];
  Q.push(
    ...tiers('Distance', 'dist', [1, 3, 5, 10, 20, 50, 100, 200, 500], (v) => 400 + v * 220,
      (v) => `Rouler ${v} km`, (v) => `Parcours ${v} km au total.`, (s) => km(s.totalDist), (v) => v.toFixed(1) + ' km'),
    ...tiers('Vitesse', 'speed', [100, 150, 200, 250, 300, 350, 400], (v) => v * v * 0.08,
      (v) => `${v} km/h`, (v) => `Atteins ${v} km/h.`, (s) => s.maxSpeed, (v) => fmt(v) + ' km/h'),
    ...tiers('Sauts', 'air', [1, 2, 3, 4, 6, 8], (v) => 300 + v * v * 250,
      (v) => `Vol de ${v} s`, (v) => `Reste ${v} secondes en l'air en un seul saut.`, (s) => s.maxAir, (v) => v.toFixed(1) + ' s'),
    ...tiers('Sauts', 'airtot', [30, 120, 300, 900, 1800], (v) => 500 + v * 12,
      (v) => `${v >= 60 ? v / 60 + ' min' : v + ' s'} dans les airs`, (v) => `Cumule ${v >= 60 ? v / 60 + ' minutes' : v + ' secondes'} de temps en l'air.`, (s) => s.totalAir, (v) => fmt(v) + ' s'),
    ...tiers('Sauts', 'jdist', [25, 50, 100, 150, 250], (v) => 300 + v * 40,
      (v) => `Saut de ${v} m`, (v) => `Fais un saut de ${v} mètres de long.`, (s) => s.maxJumpDist, (v) => fmt(v) + ' m'),
    ...tiers('Sauts', 'jumps', [5, 25, 50, 100, 250, 500, 1000], (v) => 200 + v * 45,
      (v) => `${v} sauts`, (v) => `Réalise ${v} sauts (plus de 0,7 s en l'air).`, (s) => s.jumps),
    ...tiers('Sauts', 'height', [10, 20, 35, 50], (v) => 500 + v * 120,
      (v) => `Hauteur ${v} m`, (v) => `Monte à ${v} mètres au-dessus du sol.`, (s) => s.maxHeight, (v) => fmt(v) + ' m'),
    ...tiers('Atterrissages', 'clean', [10, 50, 200], (v) => 400 + v * 60,
      (v) => `${v} atterrissages parfaits`, (v) => `Retombe sur 4 roues bien à plat ${v} fois.`, (s) => s.cleanLandings),
    ...tiers('Toits', 'roofs', [1, 10, 50], (v) => 600 + v * 150,
      (v) => `${v} atterrissage${v > 1 ? 's' : ''} sur un toit`, (v) => `Atterris ${v} fois sur un toit ou une structure.`, (s) => s.roofLandings),
    ...tiers('Drift', 'drift', [500, 2000, 10000], (v) => 300 + v * 1.2,
      (v) => `Drift ${v >= 1000 ? v / 1000 + ' km' : v + ' m'}`, (v) => `Cumule ${v >= 1000 ? v / 1000 + ' km' : v + ' m'} de drift (frein à main : Espace).`, (s) => s.driftTotal, (v) => fmt(v) + ' m'),
    ...tiers('Drift', 'driftone', [50, 150, 300], (v) => 400 + v * 12,
      (v) => `Drift de ${v} m`, (v) => `Fais un seul drift de ${v} mètres.`, (s) => s.maxDrift, (v) => fmt(v) + ' m'),
    ...tiers('Argent', 'money', [10000, 50000, 250000, 1000000, 5000000], (v) => v * 0.1,
      (v) => `Gagner ${fmt(v)} $`, (v) => `Gagne ${fmt(v)} $ au total.`, (s) => s.moneyEarned, (v) => fmt(v) + ' $'),
    ...tiers('Garage', 'own', [2, 5, 10, 15, CARS.length], (v) => v * 4000,
      (v) => (v === CARS.length ? 'Collectionneur ultime' : `Posséder ${v} voitures`), (v) => `Possède ${v} voitures dans ton garage.`, (s, save) => save.owned.length),
    ...tiers('Étoiles', 'stars', [5, 15, 30], (v) => v * 600,
      (v) => `${v} étoiles`, (v) => `Trouve ${v} étoiles dorées cachées sur la carte (certaines sur les toits !).`, (s) => s.stars),
    ...tiers('Nitro', 'nitro', [30, 180, 600], (v) => 300 + v * 15,
      (v) => `Nitro ${v >= 60 ? v / 60 + ' min' : v + ' s'}`, (v) => `Utilise la nitro (Maj) pendant ${v} secondes au total.`, (s) => s.nitroTime, (v) => fmt(v) + ' s'),
  );

  for (const [id, desc, title] of ROOF_QUESTS) {
    Q.push({ id: `roof_${id}`, cat: 'Toits', title, desc, target: 1, reward: id === 'tower' ? 15000 : 2500, metric: (s) => (s.roofs[id] ? 1 : 0) });
  }
  for (const [id, name] of ZONE_QUESTS) {
    Q.push({ id: `zone_${id}`, cat: 'Exploration', title: `Visite : ${name}`, desc: `Rends-toi dans la zone « ${name} ».`, target: 1, reward: 1000, metric: (s) => (s.zones[id] ? 1 : 0) });
  }
  Q.push({ id: 'zone_all', cat: 'Exploration', title: 'Grand explorateur', desc: 'Visite toutes les zones de la carte.', target: ZONE_QUESTS.length, reward: 8000, metric: (s) => ZONE_QUESTS.filter(([z]) => s.zones[z]).length });
  for (const b of BRANDS) {
    Q.push({ id: `brand_${b}`, cat: 'Marques', title: `Pilote ${b}`, desc: `Roule 5 km au volant d'une ${b}.`, target: 5, reward: 5000, metric: (s) => km(s.brandDist[b] || 0), fmtVal: (v) => v.toFixed(1) + ' km' });
  }
  // Défis de zone
  Q.push(
    { id: 'z_runway300', cat: 'Défis', title: 'Décollage', desc: "Atteins 300 km/h à l'aéroport.", target: 300, reward: 12000, metric: (s) => s.zoneMaxSpeed.airport || 0, fmtVal: (v) => fmt(v) + ' km/h' },
    { id: 'z_airport3s', cat: 'Défis', title: 'Vol sans avion', desc: "Fais un saut de 3 s à l'aéroport.", target: 3, reward: 5000, metric: (s) => s.zoneMaxAir.airport || 0, fmtVal: (v) => v.toFixed(1) + ' s' },
    { id: 'z_dirt20', cat: 'Défis', title: 'Motocross', desc: 'Fais 20 sauts dans le champ de terre.', target: 20, reward: 4000, metric: (s) => s.zoneJumps.dirt || 0 },
    { id: 'z_park10', cat: 'Défis', title: 'Jardinier fou', desc: 'Fais 10 sauts dans le parc central.', target: 10, reward: 2500, metric: (s) => s.zoneJumps.park || 0 },
    { id: 'z_stunt50', cat: 'Défis', title: 'Cascadeur', desc: 'Fais 50 sauts dans le Stunt Park.', target: 50, reward: 8000, metric: (s) => s.zoneJumps.stunt || 0 },
    { id: 'z_mega5', cat: 'Défis', title: 'Méga saut', desc: 'Reste 5 s en l\'air dans le Stunt Park (méga tremplin).', target: 5, reward: 10000, metric: (s) => s.zoneMaxAir.stunt || 0, fmtVal: (v) => v.toFixed(1) + ' s' },
    { id: 'z_hills4', cat: 'Défis', title: 'Roi des collines', desc: 'Fais un saut de 4 s dans les collines.', target: 4, reward: 6000, metric: (s) => s.zoneMaxAir.hills || 0, fmtVal: (v) => v.toFixed(1) + ' s' },
    { id: 'z_city250', cat: 'Défis', title: 'Excès de vitesse', desc: 'Atteins 250 km/h en ville.', target: 250, reward: 6000, metric: (s) => s.zoneMaxSpeed.city || 0, fmtVal: (v) => fmt(v) + ' km/h' },
    { id: 'z_country400', cat: 'Défis', title: 'Mur du son', desc: 'Atteins 400 km/h sur l\'autoroute de la campagne.', target: 400, reward: 40000, metric: (s) => s.zoneMaxSpeed.country || 0, fmtVal: (v) => fmt(v) + ' km/h' },
    { id: 'crash10', cat: 'Défis', title: 'Casse-cou', desc: 'Rate 10 atterrissages (sur le toit…).', target: 10, reward: 1500, metric: (s) => s.crashes },
  );
  return Q;
}

export function newStats() {
  return {
    totalDist: 0,
    maxSpeed: 0,
    maxAir: 0,
    totalAir: 0,
    maxJumpDist: 0,
    jumps: 0,
    maxHeight: 0,
    flips: 0,
    rolls: 0,
    spins: 0,
    cleanLandings: 0,
    roofLandings: 0,
    roofs: {},
    zones: {},
    driftTotal: 0,
    maxDrift: 0,
    moneyEarned: 0,
    stars: 0,
    nitroTime: 0,
    brandDist: {},
    zoneMaxSpeed: {},
    zoneMaxAir: {},
    zoneJumps: {},
    maxFlipsOne: 0,
    maxRollsOne: 0,
    maxTricksOne: 0,
    crashes: 0,
  };
}

export class QuestManager {
  constructor(save, onComplete, onDaily = () => {}) {
    this.save = save;
    // récompenses réduites (équilibrage : le jeu était trop facile)
    this.quests = buildQuests().map((q) => ({ ...q, reward: Math.max(100, Math.round((q.reward * REWARD_SCALE) / 50) * 50) }));
    this.onComplete = onComplete;
    this.onDaily = onDaily;
    ensureDaily(save);
  }

  // quêtes du jour (objets complets, avec progression depuis le début de la journée)
  daily() {
    return this.save.daily.ids.map(dailyQuest);
  }

  dailyValue(q) {
    const D = this.save.daily;
    if (q.kind === 'max') return (D.max && D.max[q.stat]) || 0;
    return Math.max(0, getStat(this.save.stats, q.stat) - (D.base[q.stat] || 0));
  }

  // meilleur résultat du jour (vitesse, longueur / hauteur / durée de saut)
  noteDaily(stat, v) {
    ensureDaily(this.save);
    const m = (this.save.daily.max = this.save.daily.max || {});
    if (!(v <= (m[stat] || 0))) m[stat] = v;
  }

  dailyDone(q) {
    return !!this.save.daily.done[q.id];
  }

  // temps restant avant les nouvelles quêtes (minuit, heure locale)
  dailyTimeLeft() {
    const n = now();
    const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
    return next - n;
  }

  checkDaily() {
    if (ensureDaily(this.save)) this.onDaily({ type: 'new' });
    const D = this.save.daily;
    for (const q of this.daily()) {
      if (D.done[q.id] || this.dailyValue(q) < q.target) continue;
      D.done[q.id] = true;
      this.onDaily({ type: 'done', quest: q });
    }
    if (!D.bonus && D.ids.every((id) => D.done[id])) {
      D.bonus = true;
      this.onDaily({ type: 'bonus', reward: DAILY_BONUS });
    }
  }

  progress(q) {
    const v = q.metric(this.save.stats, this.save);
    return Math.max(0, Math.min(1, v / q.target));
  }

  value(q) {
    return q.metric(this.save.stats, this.save);
  }

  isDone(q) {
    return !!this.save.questsDone[q.id];
  }

  check() {
    this.checkDaily();
    for (const q of this.quests) {
      if (this.isDone(q)) continue;
      if (this.value(q) >= q.target) {
        this.save.questsDone[q.id] = true;
        this.onComplete(q);
      }
    }
  }

  // Quêtes actives (non terminées), triées par progression
  active(n = 3) {
    const list = [];
    const seenCat = new Set();
    // Pour les quêtes à paliers : seule la première non terminée d'une chaîne est "active"
    const chains = new Map();
    for (const q of this.quests) {
      if (this.isDone(q)) continue;
      const chain = q.id.replace(/_[^_]*$/, '');
      if (q.tier && chains.has(chain)) continue;
      if (q.tier) chains.set(chain, q);
      list.push(q);
    }
    list.sort((a, b) => this.progress(b) - this.progress(a));
    const out = [];
    for (const q of list) {
      if (out.length >= n) break;
      if (seenCat.has(q.cat) && list.length > n * 2) continue;
      seenCat.add(q.cat);
      out.push(q);
    }
    return out;
  }
}

// ---------------- Quêtes du jour ----------------
// 5 quêtes tirées au sort chaque jour (même tirage pour une date donnée), progression comptée depuis minuit.
// kind 'delta' : compté depuis minuit ; kind 'max' : meilleur résultat de la journée
const DAILY_POOL = [
  { k: 'dist', kind: 'delta', stat: 'totalDist', vals: [5000, 10000, 20000], title: (v) => `Rouler ${v / 1000} km`, desc: (v) => `Parcours ${v / 1000} km aujourd'hui.`, unit: (x) => (x / 1000).toFixed(1) + ' km' },
  { k: 'speed', kind: 'max', stat: 'speed', vals: [150, 200, 250, 300], title: (v) => `${v} km/h`, desc: (v) => `Atteins ${v} km/h aujourd'hui.`, unit: (x) => fmt(x) + ' km/h' },
  { k: 'jdist', kind: 'max', stat: 'jumpDist', vals: [30, 60, 100], title: (v) => `Saut de ${v} m`, desc: (v) => `Fais un saut de ${v} m de long aujourd'hui.`, unit: (x) => fmt(x) + ' m' },
  { k: 'height', kind: 'max', stat: 'height', vals: [8, 15, 25], title: (v) => `${v} m de haut`, desc: (v) => `Monte à ${v} m au-dessus du sol pendant un saut aujourd'hui.`, unit: (x) => fmt(x) + ' m' },
  { k: 'air', kind: 'max', stat: 'air', vals: [2, 3, 5], title: (v) => `Vol de ${v} s`, desc: (v) => `Reste ${v} s en l'air en un seul saut aujourd'hui.`, unit: (x) => x.toFixed(1) + ' s' },
  { k: 'airtot', kind: 'delta', stat: 'totalAir', vals: [30, 60, 120], title: (v) => `${v} s dans les airs`, desc: (v) => `Cumule ${v} s en l'air aujourd'hui.`, unit: (x) => Math.round(x) + ' s' },
];
export const DAILY_COUNT = 10;
export const DAILY_REWARD = 6000;
export const DAILY_BONUS = 25000;

const getStat = (s, path) => path.split('.').reduce((o, k) => (o ? o[k] : 0), s) || 0;

// Heure du serveur (en-tête Date du site) : changer l'heure du téléphone ne donne pas de nouvelles quêtes du jour.
let timeOffset = 0;
let timeKnown = !/^https?:$/.test(typeof location !== 'undefined' ? location.protocol : 'file:'); // fichier local : heure de l'appareil
export function setServerTime(ms) {
  if (Number.isFinite(ms)) timeOffset = ms - Date.now();
  timeKnown = true;
}
export function now() {
  return new Date(Date.now() + timeOffset);
}

export function todayKey(d = now()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function dailyQuest(id) {
  const [k, idx] = id.split(':');
  const t = DAILY_POOL.find((p) => p.k === k);
  if (!t || t.vals[+idx] === undefined) return null;
  const v = t.vals[+idx];
  return { id, kind: t.kind, stat: t.stat, title: t.title(v), desc: t.desc(v), target: v, reward: DAILY_REWARD, fmtVal: t.unit || ((x) => fmt(x)) };
}

// Crée / renouvelle les quêtes du jour dans la sauvegarde ; renvoie true si un nouveau jour commence
export function ensureDaily(save, date = todayKey()) {
  const d = save.daily;
  // pas de nouvelles quêtes tant que l'heure du serveur n'est pas connue, ni si la date recule
  const valid = d && Array.isArray(d.ids) && d.ids.length === DAILY_COUNT && d.ids.every(dailyQuest);
  if (valid && (!timeKnown || String(d.date) > date)) {
    d.max = d.max || {};
    return false;
  }
  if (d && d.date === date && Array.isArray(d.ids) && d.ids.length === DAILY_COUNT && d.ids.every(dailyQuest)) {
    d.max = d.max || {};
    return false;
  }
  const rnd = seeded('stunt10-' + date);
  // toutes les combinaisons (type, niveau), mélangées : 10 quêtes différentes, types variés
  const combos = [];
  for (const t of DAILY_POOL) t.vals.forEach((_, i) => combos.push(`${t.k}:${i}`));
  for (let i = combos.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [combos[i], combos[j]] = [combos[j], combos[i]];
  }
  const ids = [];
  const perType = {};
  for (const c of combos) {
    const k = c.split(':')[0];
    if ((perType[k] || 0) >= 2) continue;
    perType[k] = (perType[k] || 0) + 1;
    ids.push(c);
    if (ids.length === DAILY_COUNT) break;
  }
  const base = {};
  for (const id of ids) {
    const q = dailyQuest(id);
    if (q.kind === 'delta') base[q.stat] = getStat(save.stats, q.stat);
  }
  save.daily = { date, ids, base, max: {}, done: {}, bonus: false };
  return true;
}
