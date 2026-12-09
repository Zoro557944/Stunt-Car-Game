// Générateur de carrosseries haute définition : surfaces paramétriques lissées (loft),
// passages de roue, optiques et prises d'air en "décalques" conformes à la surface,
// jantes détaillées, ailerons, rétroviseurs, échappements, diffuseur...
import * as THREE from 'three';
import { WHEEL_R } from './cars.js';
import { carTextures, logoTexture, plateTexture } from './cartextures.js';

// Interpolation cubique monotone (pas de dépassement)
function curve(pts) {
  const n = pts.length;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const d = [];
  const m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// ---- Silhouettes (hauteurs en fraction de la hauteur totale, s = 0 à l'avant, 1 à l'arrière)
const STYLES = {
  mid: {
    fo: 0.5, e: 3.2,
    top: [[0, 0.42], [0.04, 0.5], [0.1, 0.56], [0.2, 0.61], [0.31, 0.66], [0.5, 0.7], [0.8, 0.79], [0.93, 0.8], [1, 0.74]],
    sh: [[0, 0.4], [0.06, 0.5], [0.14, 0.57], [0.22, 0.62], [0.33, 0.57], [0.48, 0.6], [0.64, 0.7], [0.78, 0.76], [0.92, 0.75], [1, 0.7]],
    hw: [[0, 0.9], [0.06, 0.96], [0.2, 1], [0.4, 0.96], [0.62, 0.99], [0.8, 1], [0.95, 0.98], [1, 0.95]],
    cab: { s0: 0.31, s1: 0.47, s2: 0.58, s3: 0.8, cb: 0.8, cr: 0.56 },
  },
  wedge: {
    fo: 0.5, e: 7,
    top: [[0, 0.4], [0.03, 0.46], [0.29, 0.62], [0.5, 0.66], [0.86, 0.8], [0.95, 0.83], [1, 0.8]],
    sh: [[0, 0.38], [0.05, 0.45], [0.2, 0.56], [0.3, 0.55], [0.5, 0.6], [0.75, 0.73], [0.95, 0.77], [1, 0.75]],
    hw: [[0, 0.88], [0.05, 0.95], [0.2, 1], [0.42, 0.95], [0.7, 1], [0.95, 0.99], [1, 0.95]],
    cab: { s0: 0.29, s1: 0.5, s2: 0.57, s3: 0.86, cb: 0.78, cr: 0.5 },
  },
  bubble: {
    fo: 0.5, e: 2.6,
    top: [[0, 0.4], [0.04, 0.48], [0.18, 0.54], [0.3, 0.6], [0.5, 0.66], [0.8, 0.76], [0.95, 0.77], [1, 0.72]],
    sh: [[0, 0.38], [0.05, 0.5], [0.2, 0.63], [0.3, 0.57], [0.45, 0.56], [0.78, 0.74], [0.95, 0.75], [1, 0.7]],
    hw: [[0, 0.86], [0.06, 0.95], [0.2, 1], [0.42, 0.93], [0.7, 1], [0.95, 0.98], [1, 0.93]],
    cab: { s0: 0.29, s1: 0.47, s2: 0.58, s3: 0.82, cb: 0.72, cr: 0.5 },
  },
  hyper: {
    fo: 0.48, e: 3,
    top: [[0, 0.38], [0.04, 0.47], [0.2, 0.55], [0.3, 0.6], [0.5, 0.66], [0.85, 0.75], [0.97, 0.76], [1, 0.72]],
    sh: [[0, 0.36], [0.05, 0.48], [0.2, 0.61], [0.32, 0.54], [0.5, 0.56], [0.78, 0.72], [0.96, 0.73], [1, 0.68]],
    hw: [[0, 0.86], [0.06, 0.95], [0.2, 1], [0.42, 0.92], [0.7, 1], [0.95, 0.97], [1, 0.92]],
    cab: { s0: 0.29, s1: 0.45, s2: 0.55, s3: 0.88, cb: 0.74, cr: 0.5 },
  },
  gt: {
    fo: 0.47, e: 2.6,
    top: [[0, 0.44], [0.04, 0.52], [0.15, 0.56], [0.41, 0.63], [0.6, 0.66], [0.85, 0.7], [0.96, 0.7], [1, 0.66]],
    sh: [[0, 0.42], [0.05, 0.52], [0.18, 0.58], [0.3, 0.56], [0.5, 0.58], [0.8, 0.66], [0.95, 0.66], [1, 0.62]],
    hw: [[0, 0.88], [0.06, 0.95], [0.2, 1], [0.45, 0.97], [0.75, 1], [0.95, 0.97], [1, 0.93]],
    cab: { s0: 0.4, s1: 0.54, s2: 0.69, s3: 0.88, cb: 0.82, cr: 0.62 },
  },
  longhood: {
    fo: 0.45, e: 2.8,
    top: [[0, 0.44], [0.04, 0.52], [0.2, 0.56], [0.46, 0.62], [0.7, 0.66], [0.9, 0.7], [0.97, 0.7], [1, 0.66]],
    sh: [[0, 0.42], [0.05, 0.52], [0.2, 0.61], [0.35, 0.55], [0.55, 0.56], [0.8, 0.66], [0.95, 0.67], [1, 0.62]],
    hw: [[0, 0.88], [0.06, 0.95], [0.2, 1], [0.45, 0.95], [0.75, 1], [0.95, 0.97], [1, 0.93]],
    cab: { s0: 0.47, s1: 0.6, s2: 0.72, s3: 0.9, cb: 0.8, cr: 0.58 },
  },
  round: {
    fo: 0.44, e: 2.2,
    top: [[0, 0.42], [0.05, 0.47], [0.2, 0.5], [0.35, 0.58], [0.6, 0.68], [0.85, 0.6], [0.95, 0.55], [1, 0.5]],
    sh: [[0, 0.4], [0.06, 0.52], [0.18, 0.62], [0.3, 0.56], [0.5, 0.58], [0.74, 0.68], [0.9, 0.62], [1, 0.52]],
    hw: [[0, 0.86], [0.06, 0.94], [0.18, 0.98], [0.42, 0.94], [0.74, 1], [0.92, 0.97], [1, 0.9]],
    cab: { s0: 0.35, s1: 0.49, s2: 0.62, s3: 0.9, cb: 0.82, cr: 0.6 },
  },
  chiron: {
    fo: 0.47, e: 2.6,
    top: [[0, 0.44], [0.04, 0.52], [0.15, 0.6], [0.31, 0.67], [0.5, 0.7], [0.8, 0.78], [0.95, 0.78], [1, 0.74]],
    sh: [[0, 0.42], [0.05, 0.53], [0.2, 0.62], [0.32, 0.6], [0.5, 0.6], [0.78, 0.72], [0.95, 0.72], [1, 0.68]],
    hw: [[0, 0.88], [0.06, 0.95], [0.2, 1], [0.42, 0.96], [0.75, 1], [0.95, 0.98], [1, 0.95]],
    cab: { s0: 0.31, s1: 0.46, s2: 0.6, s3: 0.8, cb: 0.78, cr: 0.56 },
  },
};

const smooth = (t) => t * t * (3 - 2 * t);

export class BodyShape {
  constructor(def) {
    const st = STYLES[def.style] || STYLES.mid;
    this.st = st;
    this.def = def;
    this.L = def.len;
    this.W = def.wid;
    this.H = def.hgt;
    const over = this.L - def.wb;
    this.zF = -def.wb / 2 - over * st.fo;
    this.zR = this.zF + this.L;
    this.top = curve(st.top);
    this.sh = curve(st.sh);
    this.hw = curve(st.hw);
    this.e = st.e;
    this.wz = [-def.wb / 2, def.wb / 2];
    this.sf = 0.045;
    this.sr = 0.035;
    this.cab = { ...st.cab };
    this.swF = 0.16;
    this.swR = 0.1;
    this.sweepF = def.sweepF !== undefined ? def.sweepF : st.sweepF !== undefined ? st.sweepF : 0.2;
    this.sweepR = def.sweepR !== undefined ? def.sweepR : st.sweepR !== undefined ? st.sweepR : 0.08;
    this.sFW = (this.wz[0] - this.zF) / this.L;
    this.sRW = (this.wz[1] - this.zF) / this.L;
  }

  ef(s) {
    if (s < this.sf) {
      const k = (this.sf - s) / this.sf;
      return Math.sqrt(Math.max(0, 1 - k * k));
    }
    if (s > 1 - this.sr) {
      const k = (s - (1 - this.sr)) / this.sr;
      return Math.sqrt(Math.max(0, 1 - Math.pow(k, 2.2)));
    }
    return 1;
  }

  bot(s) {
    if (s > 0.9) return 0.13 + (s - 0.9) * 1.6; // diffuseur
    if (s < 0.05) return 0.11;
    return 0.12;
  }

  sec(s) {
    const z = this.zF + s * this.L;
    const ef = this.ef(s);
    let flare = 0;
    for (const wz of this.wz) flare += Math.exp(-Math.pow((z - wz) / 0.55, 2));
    const hw = (this.W / 2) * this.hw(s) * (1 + 0.012 * flare) * (0.8 + 0.2 * ef);
    const bot = this.bot(s);
    const sh = bot + (this.H * this.sh(s) - bot) * ef;
    const top = bot + (this.H * Math.max(this.top(s), 0.3) - bot) * ef;
    return { z, hw, bot, sh, top, ef };
  }

  static side(t) {
    if (t < 0.35) return 0.975 + 0.025 * Math.sin((t / 0.35) * Math.PI * 0.5);
    return 1 - 0.075 * Math.pow((t - 0.35) / 0.65, 1.6);
  }

  // Point de surface : v dans [-1, 1] (0 = sommet central, ±0.5 = épaule, ±1 = bas de caisse)
  point(s, v, out = new THREE.Vector3(), c = this.sec(s)) {
    const sg = v < 0 ? -1 : 1;
    const a = Math.min(1, Math.abs(v));
    let x;
    let y;
    if (a <= 0.5) {
      const phi = (1 - a / 0.5) * Math.PI * 0.5;
      const xs = c.hw * 0.975;
      x = xs * Math.pow(Math.cos(phi), 2 / this.e);
      y = c.sh + (c.top - c.sh) * Math.pow(Math.sin(phi), 2 / this.e);
    } else {
      const t = (a - 0.5) / 0.5;
      y = c.sh + (c.bot - c.sh) * t;
      x = c.hw * BodyShape.side(t);
    }
    // vue en plan : coins avant/arrière fuyants (nez en flèche)
    let z = c.z;
    const u = x / (this.W / 2);
    if (s < this.swF) z += this.sweepF * u * u * Math.pow(1 - s / this.swF, 2);
    else if (s > 1 - this.swR) z -= this.sweepR * u * u * Math.pow((s - 1 + this.swR) / this.swR, 2);
    return out.set(sg * x, y, z);
  }

  // Déformation : passages de roue
  arch(p) {
    const ra = WHEEL_R + 0.075;
    if (Math.abs(p.x) < this.W * 0.27) return p;
    for (const wz of this.wz) {
      const dz = p.z - wz;
      if (Math.abs(dz) < ra) {
        const yc = WHEEL_R + Math.sqrt(ra * ra - dz * dz);
        if (p.y < yc) p.y = yc;
      }
    }
    return p;
  }

  // ax (0..1 de la demi-largeur) -> v sur le dessus
  vTop(s, ax) {
    const c = this.sec(s);
    const xs = c.hw * 0.975;
    const r = Math.min(1, (ax * (this.W / 2)) / xs);
    const cphi = Math.pow(r, this.e / 2);
    const phi = Math.acos(Math.min(1, cphi));
    return 0.5 * (1 - phi / (Math.PI * 0.5));
  }

  // hauteur y sur le flanc -> v
  vSide(s, y) {
    const c = this.sec(s);
    const t = (c.sh - y) / Math.max(0.01, c.sh - c.bot);
    return 0.5 + 0.5 * Math.max(0, Math.min(1, t));
  }

  // Face avant/arrière : (ax, y) -> (s, v)
  sFace(ax, y, rear) {
    const sEdge = rear ? 1 - this.sr : this.sf;
    const span = rear ? this.sr : this.sf;
    let a = this.vTop(sEdge, ax);
    const p = this.point(sEdge, a);
    const c = this.sec(sEdge);
    const e = Math.max(0, Math.min(0.999, (y - c.bot) / Math.max(0.01, p.y - c.bot)));
    const q = Math.max(0, 1 - e * e);
    const s = rear ? sEdge + span * Math.pow(q, 1 / 2.2) : sEdge - span * Math.sqrt(q);
    a = this.vTop(s, Math.min(ax, 0.999));
    return [s, a];
  }
}

// Habitacle (vitres + montants + toit)
export class CabinShape {
  constructor(body) {
    this.b = body;
    const c = body.cab;
    this.c = c;
    this.H = body.H;
  }
  base(s) {
    const b = this.b;
    const c = this.c;
    const t = Math.max(0, Math.min(1, (s - c.s0) / (c.s3 - c.s0)));
    const taper = 0.9 + 0.1 * Math.sin(t * Math.PI);
    const bw = (b.W / 2) * c.cb * taper;
    const ax = bw / (b.W / 2);
    const p = b.point(s, b.vTop(s, ax));
    return { bw, yb: p.y - 0.012, z: p.z };
  }
  roofY(s) {
    const c = this.c;
    const H = this.H;
    const pb0 = this.base(c.s0).yb;
    const pb3 = this.base(c.s3).yb;
    const Hr = H * 0.975;
    if (s <= c.s1) {
      const t = (s - c.s0) / (c.s1 - c.s0);
      return pb0 + (Hr - pb0) * (1 - Math.pow(1 - t, 1.35));
    }
    if (s <= c.s2) {
      const t = (s - c.s1) / (c.s2 - c.s1);
      return Hr + (H - Hr) * Math.sin(t * Math.PI);
    }
    const t = (s - c.s2) / (c.s3 - c.s2);
    return Hr - (Hr - pb3) * Math.pow(t, 1.45);
  }
  // w dans [-1,1] : 0 = milieu du toit, ±0.5 = bord du toit, ±1 = base
  point(s, w, out = new THREE.Vector3()) {
    const c = this.c;
    const { bw, yb, z } = this.base(s);
    const yr = Math.max(yb, this.roofY(s));
    const h = yr - yb;
    const t = Math.max(0, Math.min(1, (s - c.s0) / (c.s3 - c.s0)));
    const rw = (this.b.W / 2) * c.cr * (0.86 + 0.14 * Math.sin(t * Math.PI));
    const sg = w < 0 ? -1 : 1;
    const a = Math.min(1, Math.abs(w));
    const crown = Math.min(0.05, h * 0.18);
    let x;
    let y;
    if (a <= 0.5) {
      const phi = (1 - a / 0.5) * Math.PI * 0.5;
      x = rw * Math.cos(phi);
      y = yr - crown + crown * Math.sin(phi);
    } else {
      const tt = (a - 0.5) / 0.5;
      // flanc légèrement bombé
      x = rw + (bw - rw) * tt + Math.sin(tt * Math.PI) * 0.025;
      y = yr - crown - (h - crown) * tt;
    }
    return out.set(sg * x, y, z);
  }
}

// ---------------- Génération de maillages paramétriques ----------------
function gridGeometry(fn, ss, vs, skip) {
  const pos = [];
  const uv = [];
  const p = new THREE.Vector3();
  for (let i = 0; i < ss.length; i++) {
    for (let j = 0; j < vs.length; j++) {
      fn(ss[i], vs[j], p);
      pos.push(p.x, p.y, p.z);
      uv.push(ss[i] * 6, vs[j] * 2);
    }
  }
  const idx = [];
  const nv = vs.length;
  for (let i = 0; i < ss.length - 1; i++) {
    for (let j = 0; j < nv - 1; j++) {
      if (skip && skip((ss[i] + ss[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2)) continue;
      const a = i * nv + j;
      const b = (i + 1) * nv + j;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Corrige l'orientation des faces (normales vers l'extérieur)
function fixWinding(g, center) {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  let dot = 0;
  for (let i = 0; i < pos.count; i += 7) {
    dot += (pos.getX(i) - center.x) * nor.getX(i) + (pos.getY(i) - center.y) * nor.getY(i) + (pos.getZ(i) - center.z) * nor.getZ(i);
  }
  if (dot < 0) {
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
    g.index.needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

function spacing(n, a = 0, b = 1, endBias = 0.35) {
  const out = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const tt = (1 - endBias) * t + endBias * (0.5 - 0.5 * Math.cos(Math.PI * t));
    out.push(a + (b - a) * tt);
  }
  return out;
}

// Triangulation fine d'un polygone 2D (pour les décalques conformes)
function triangulateFine(poly, maxEdge, hole = null) {
  const contour = poly.map((p) => new THREE.Vector2(p[0], p[1]));
  if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
  const holes = [];
  if (hole) {
    const h = hole.map((p) => new THREE.Vector2(p[0], p[1]));
    if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
    holes.push(h);
  }
  const all = contour.concat(...holes);
  const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
  let T = tris.map((t) => t.map((i) => [all[i].x, all[i].y]));
  for (let iter = 0; iter < 6; iter++) {
    let split = false;
    const out = [];
    for (const t of T) {
      const e = Math.max(
        Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]),
        Math.hypot(t[1][0] - t[2][0], t[1][1] - t[2][1]),
        Math.hypot(t[2][0] - t[0][0], t[2][1] - t[0][1]),
      );
      if (e > maxEdge) {
        split = true;
        const m01 = [(t[0][0] + t[1][0]) / 2, (t[0][1] + t[1][1]) / 2];
        const m12 = [(t[1][0] + t[2][0]) / 2, (t[1][1] + t[2][1]) / 2];
        const m20 = [(t[2][0] + t[0][0]) / 2, (t[2][1] + t[0][1]) / 2];
        out.push([t[0], m01, m20], [m01, t[1], m12], [m20, m12, t[2]], [m01, m12, m20]);
      } else out.push(t);
    }
    T = out;
    if (!split) break;
  }
  return T;
}

// Lisse un polygone (Chaikin) pour des contours arrondis
function rounded(poly, it = 2) {
  let p = poly;
  for (let k = 0; k < it; k++) {
    const o = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    p = o;
  }
  return p;
}

const mirrorPoly = (poly) => poly.map(([a, b]) => [a, -b]);

// Décalque : polygone dans un plan 2D -> surface 3D via "mapper" (2D -> point 3D + normale)
function decal(poly, mapper, material, offset = 0.004, maxEdge = 0.02, uvBox = null, hole = null) {
  const T = triangulateFine(poly, maxEdge, hole);
  const pos = [];
  const uv = [];
  let minx = Infinity;
  let maxx = -Infinity;
  let miny = Infinity;
  let maxy = -Infinity;
  for (const p of poly) {
    minx = Math.min(minx, p[0]);
    maxx = Math.max(maxx, p[0]);
    miny = Math.min(miny, p[1]);
    maxy = Math.max(maxy, p[1]);
  }
  if (uvBox) [minx, maxx, miny, maxy] = uvBox;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const cache = new Map();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  for (const t of T) {
    const vs = t.map((q) => {
      const key = q[0].toFixed(5) + ',' + q[1].toFixed(5);
      let v = cache.get(key);
      if (!v) {
        mapper(q[0], q[1], p, n);
        v = [p.x + n.x * offset, p.y + n.y * offset, p.z + n.z * offset, n.x, n.y, n.z];
        cache.set(key, v);
      }
      return v;
    });
    // orientation : la face doit regarder dans le sens de la normale de la carrosserie
    e1.set(vs[1][0] - vs[0][0], vs[1][1] - vs[0][1], vs[1][2] - vs[0][2]);
    e2.set(vs[2][0] - vs[0][0], vs[2][1] - vs[0][1], vs[2][2] - vs[0][2]);
    e1.cross(e2);
    const nd = e1.x * (vs[0][3] + vs[1][3] + vs[2][3]) + e1.y * (vs[0][4] + vs[1][4] + vs[2][4]) + e1.z * (vs[0][5] + vs[1][5] + vs[2][5]);
    const order = nd < 0 ? [0, 2, 1] : [0, 1, 2];
    for (const k of order) {
      const v = vs[k];
      const q = t[k];
      pos.push(v[0], v[1], v[2]);
      uv.push((q[0] - minx) / (maxx - minx || 1), (q[1] - miny) / (maxy - miny || 1));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // orienter vers l'extérieur
  const m = new THREE.Mesh(g, material);
  return m;
}

// normale par différences finies
function inPoly(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// agrandit/rétrécit un polygone autour de son centre (échelle séparée par axe)
function scalePoly(poly, ks, kw) {
  const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length;
  const cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  return poly.map(([a, b]) => [cx + (a - cx) * ks, cy + (b - cy) * kw]);
}

function surfNormal(fn, s, v, out, eps = 0.002) {
  const p0 = new THREE.Vector3();
  const ps = new THREE.Vector3();
  const pv = new THREE.Vector3();
  fn(s, v, p0);
  fn(s + eps, v, ps);
  fn(s, v + (v > 0 ? -eps : eps), pv);
  const a = ps.sub(p0);
  const b = pv.sub(p0);
  out.crossVectors(a, b).normalize();
  // orienter vers l'extérieur (opposé au centre de la voiture)
  const cx = p0.x;
  const cy = p0.y - 0.5;
  if (out.x * cx + out.y * cy < 0 && Math.abs(out.z) < 0.85) out.negate();
  return p0;
}

// ---------------- Matériaux ----------------
function backfaceDarken(mat) {
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <dithering_fragment>',
      '#include <dithering_fragment>\n if (!gl_FrontFacing) gl_FragColor.rgb *= 0.06;',
    );
  };
  return mat;
}

export function carMaterials(def, color, assets) {
  const T = carTextures();
  const paint = backfaceDarken(new THREE.MeshPhysicalMaterial({
    color, metalness: 0.6, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.2,
  }));
  const paint2 = new THREE.MeshPhysicalMaterial({ color: def.stripes ? '#111317' : color, metalness: 0.5, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const carbon = new THREE.MeshPhysicalMaterial({
    color: '#3a3d44', map: assets && assets.carbon, normalMap: assets && assets.carbonNormal, metalness: 0.4, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  if (carbon.map) carbon.map.repeat.set(6, 6);
  const gloss = new THREE.MeshPhysicalMaterial({ color: '#08090a', metalness: 0.2, roughness: 0.15, clearcoat: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const trim = backfaceDarken(new THREE.MeshPhysicalMaterial({ color: '#0b0c0e', metalness: 0.3, roughness: 0.3, clearcoat: 0.6 }));
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#0a0e14', metalness: 0.1, roughness: 0.02, transparent: true, opacity: 0.55, envMapIntensity: 1.6,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, depthWrite: false,
  });
  const lightGlass = new THREE.MeshPhysicalMaterial({ color: '#cfd6dc', metalness: 0.9, roughness: 0.08, clearcoat: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const drl = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e8f4ff', emissiveIntensity: 4, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  const tail = new THREE.MeshStandardMaterial({ color: '#550000', emissive: '#ff1010', emissiveIntensity: 1.2, roughness: 0.2, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const tailDark = new THREE.MeshPhysicalMaterial({ color: '#1a0202', roughness: 0.1, clearcoat: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const vent = new THREE.MeshStandardMaterial({ color: '#ffffff', map: T.mesh, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  vent.map = T.mesh.clone();
  vent.map.repeat.set(8, 4);
  vent.map.needsUpdate = true;
  const louver = new THREE.MeshStandardMaterial({ color: '#ffffff', map: T.louver.clone(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  louver.map.repeat.set(1, 14);
  louver.map.needsUpdate = true;
  const chrome = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.06 });
  const dark = new THREE.MeshStandardMaterial({ color: '#050505', roughness: 0.9 });
  const seam = new THREE.MeshBasicMaterial({ color: '#050505', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  return { paint, paint2, carbon, gloss, trim, glass, lightGlass, drl, tail, tailDark, vent, louver, chrome, dark, seam };
}

// ---------------- Roues ----------------
const RIM_STYLES = ['split5', 'y5', 'ten', 'seven', 'blade'];
function rimFaceShape(style, rOut, rHub) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
  const holes = [];
  let n = 5;
  let gapAng;
  const add = (a0, a1, r0, r1) => {
    const h = new THREE.Path();
    const seg = 10;
    for (let k = 0; k <= seg; k++) {
      const a = a0 + ((a1 - a0) * k) / seg;
      const pt = [Math.cos(a) * r1, Math.sin(a) * r1];
      if (k === 0) h.moveTo(pt[0], pt[1]);
      else h.lineTo(pt[0], pt[1]);
    }
    for (let k = seg; k >= 0; k--) {
      const a = a0 + ((a1 - a0) * k) / seg;
      h.lineTo(Math.cos(a) * r0, Math.sin(a) * r0);
    }
    h.closePath();
    holes.push(h);
  };
  const r0 = rHub + 0.012;
  const r1 = rOut - 0.018;
  if (style === 'split5') {
    n = 5;
    const step = (Math.PI * 2) / n;
    for (let k = 0; k < n; k++) {
      const a = k * step;
      add(a + 0.16, a + step - 0.16, r0, r1); // grand trou entre branches doubles
      add(a - 0.045, a + 0.045, r0 + 0.05, r1); // fente au milieu de la branche double
    }
  } else if (style === 'y5') {
    n = 5;
    const step = (Math.PI * 2) / n;
    for (let k = 0; k < n; k++) {
      const a = k * step;
      add(a + 0.14, a + step - 0.14, r0 + 0.04, r1);
      add(a + step / 2 - 0.05, a + step / 2 + 0.05, r0, r0 + 0.035);
    }
  } else if (style === 'ten') {
    n = 10;
    const step = (Math.PI * 2) / n;
    for (let k = 0; k < n; k++) add(k * step + 0.09, (k + 1) * step - 0.09, r0, r1);
  } else if (style === 'seven') {
    n = 7;
    const step = (Math.PI * 2) / n;
    for (let k = 0; k < n; k++) add(k * step + 0.12, (k + 1) * step - 0.12, r0, r1);
  } else {
    n = 6;
    const step = (Math.PI * 2) / n;
    for (let k = 0; k < n; k++) {
      // branches turbine (décalées)
      const h = new THREE.Path();
      const seg = 10;
      const a0 = k * step + 0.1;
      const a1 = (k + 1) * step - 0.1;
      for (let q = 0; q <= seg; q++) {
        const a = a0 + ((a1 - a0) * q) / seg + 0.35;
        const pt = [Math.cos(a) * r1, Math.sin(a) * r1];
        if (q === 0) h.moveTo(pt[0], pt[1]);
        else h.lineTo(pt[0], pt[1]);
      }
      for (let q = seg; q >= 0; q--) {
        const a = a0 + ((a1 - a0) * q) / seg;
        h.lineTo(Math.cos(a) * r0, Math.sin(a) * r0);
      }
      h.closePath();
      holes.push(h);
    }
  }
  shape.holes = holes;
  return shape;
}

export function buildWheel(def, side, mats, opts = {}) {
  const T = carTextures();
  const R = WHEEL_R;
  const width = opts.width || 0.27;
  const rimR = 0.245;
  const group = new THREE.Group(); // pivot (braquage)
  const spin = new THREE.Group();
  group.add(spin);
  // Pneu : profil de révolution
  const pts = [];
  const hw = width / 2;
  const prof = [
    [rimR + 0.005, -hw + 0.012], [rimR + 0.03, -hw], [R - 0.035, -hw - 0.006], [R - 0.012, -hw + 0.01], [R, -hw + 0.04],
    [R + 0.002, 0], [R, hw - 0.04], [R - 0.012, hw - 0.01], [R - 0.035, hw + 0.006], [rimR + 0.03, hw], [rimR + 0.005, hw - 0.012],
  ];
  for (const [r, y] of prof) pts.push(new THREE.Vector2(r, y));
  const tireGeo = new THREE.LatheGeometry(pts, 64);
  tireGeo.rotateZ(Math.PI / 2);
  const treadTex = T.tread.clone();
  treadTex.repeat.set(1, 4);
  treadTex.needsUpdate = true;
  const tireMat = new THREE.MeshStandardMaterial({ color: '#2a2a2a', map: treadTex, roughness: 0.92, metalness: 0 });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  spin.add(tire);
  // inscriptions sur le flanc extérieur
  const swGeo = new THREE.RingGeometry(R - 0.085, R - 0.012, 64, 1);
  const swMat = new THREE.MeshStandardMaterial({ map: T.sidewall, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
  const swUV = swGeo.attributes.uv;
  const swPos = swGeo.attributes.position;
  for (let i = 0; i < swUV.count; i++) swUV.setXY(i, swPos.getX(i) / (2 * R) + 0.5, swPos.getY(i) / (2 * R) + 0.5);
  const sw = new THREE.Mesh(swGeo, swMat);
  sw.rotation.y = side * Math.PI / 2;
  sw.position.x = side * (hw + 0.004);
  spin.add(sw);
  // Jante
  const style = opts.rimStyle || RIM_STYLES[(def.id.length + def.hp) % RIM_STYLES.length];
  const rimMat = new THREE.MeshPhysicalMaterial({ color: opts.rimColor || '#22252a', metalness: 0.85, roughness: 0.28, clearcoat: 0.8 });
  const face = new THREE.ExtrudeGeometry(rimFaceShape(style, rimR - 0.005, 0.07), { depth: 0.025, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.006, bevelSegments: 2, curveSegments: 48 });
  face.rotateY(Math.PI / 2);
  const faceM = new THREE.Mesh(face, rimMat);
  faceM.position.x = side > 0 ? hw - 0.05 : -hw + 0.05 - 0.025;
  faceM.castShadow = true;
  spin.add(faceM);
  // concavité : cône central
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.06, 32).rotateZ(Math.PI / 2), rimMat);
  hub.position.x = side * (hw - 0.065);
  spin.add(hub);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR - 0.004, 0.009, 10, 64).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: 1, roughness: 0.15 }));
  lip.position.x = side * (hw - 0.03);
  spin.add(lip);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR - 0.01, rimR - 0.01, width - 0.04, 48, 1, true).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3b3e43', metalness: 0.8, roughness: 0.4, side: THREE.DoubleSide }));
  spin.add(barrel);
  // écrous
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d0d2d6', metalness: 1, roughness: 0.2 }));
    nut.position.set(side * (hw - 0.03), Math.cos(a) * 0.045, Math.sin(a) * 0.045);
    spin.add(nut);
  }
  // cache-moyeu avec logo
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.03, 24), new THREE.MeshStandardMaterial({ map: logoTexture(def.logo || 'oval'), metalness: 0.6, roughness: 0.3 }));
  cap.rotation.y = side * Math.PI / 2;
  cap.position.x = side * (hw - 0.02);
  spin.add(cap);
  // Disque de frein (tourne)
  const discMat = new THREE.MeshStandardMaterial({ map: T.disc, metalness: 0.85, roughness: 0.4 });
  const discGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.032, 48).rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, [new THREE.MeshStandardMaterial({ color: '#555', metalness: 0.8, roughness: 0.5 }), discMat, discMat]);
  disc.position.x = side * (hw - 0.115);
  spin.add(disc);
  // Étrier (ne tourne pas)
  const calShape = new THREE.Shape();
  calShape.absarc(0, 0, 0.215, Math.PI * 0.3, Math.PI * 0.78, false);
  calShape.absarc(0, 0, 0.15, Math.PI * 0.78, Math.PI * 0.3, true);
  const calGeo = new THREE.ExtrudeGeometry(calShape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
  calGeo.translate(0, 0, -0.035);
  calGeo.rotateY(Math.PI / 2);
  const calColors = { Lanzarotti: '#f2c200', Ferrano: '#f2c200', Pfalzer: '#ffd200', McLane: '#e01e1e', Bugani: '#1a1a1a', Kronigsberg: '#e01e1e', Paganelli: '#9b9b9b' };
  const caliper = new THREE.Mesh(calGeo, new THREE.MeshPhysicalMaterial({ color: calColors[def.brand] || '#c8102e', roughness: 0.35, clearcoat: 1 }));
  caliper.position.x = side * (hw - 0.115);
  caliper.rotation.x = 0.0;
  group.add(caliper);
  return { pivot: group, spin };
}

// ---------------- Aileron ----------------
function airfoilShape(chord, thick) {
  const s = new THREE.Shape();
  const n = 16;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    const t = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    pts.push([x * chord, t * chord]);
  }
  s.moveTo(0, 0);
  for (const p of pts) s.lineTo(p[0], p[1]);
  for (let i = n; i >= 0; i--) s.lineTo(pts[i][0], -pts[i][1] * 0.4);
  return s;
}

function buildWing(def, body, mats, level) {
  const g = new THREE.Group();
  const W = body.W;
  const sTop = 0.95;
  const pc = body.point(sTop, 0);
  if (level === 1) {
    // becquet intégré
    const geo = new THREE.ExtrudeGeometry(airfoilShape(0.16, 0.12), { depth: W * 0.78, bevelEnabled: false });
    geo.translate(0, 0, -W * 0.39);
    geo.rotateY(-Math.PI / 2);
    const m = new THREE.Mesh(geo, def.carbon ? mats.carbon : mats.gloss);
    m.rotation.x = 0.35;
    m.position.set(0, pc.y - 0.01, body.zF + body.L * 0.985 - 0.12);
    g.add(m);
    return g;
  }
  const big = level >= 3;
  const height = level === 5 ? 0.55 : level === 4 ? 0.36 : big ? 0.3 : 0.2;
  const span = W * (level === 5 ? 0.98 : big ? 0.95 : 0.82);
  const chord = level === 5 ? 0.38 : big ? 0.32 : 0.26;
  const geo = new THREE.ExtrudeGeometry(airfoilShape(chord, 0.11), { depth: span, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1 });
  geo.translate(0, 0, -span / 2);
  geo.rotateY(-Math.PI / 2);
  const wingMat = def.carbon || big ? mats.carbon : mats.gloss;
  const wing = new THREE.Mesh(wingMat === mats.carbon ? geo : geo, wingMat);
  const z = body.zF + body.L * (level === 4 || level === 5 ? 0.985 : 0.95) - chord * 0.5;
  const sW = Math.min(0.97, (z + chord * 0.4 - body.zF) / body.L);
  const base = body.point(sW, 0.15);
  wing.position.set(0, base.y + height, z - chord / 2);
  wing.rotation.x = -0.15;
  wing.castShadow = true;
  g.add(wing);
  // dérives latérales
  const epShape = new THREE.Shape();
  epShape.moveTo(-chord * 0.1, -0.06);
  epShape.lineTo(chord * 1.15, -0.04);
  epShape.lineTo(chord * 1.2, 0.1);
  epShape.lineTo(chord * 0.05, 0.12);
  epShape.closePath();
  const epGeo = new THREE.ExtrudeGeometry(epShape, { depth: 0.012, bevelEnabled: false });
  epGeo.rotateY(-Math.PI / 2);
  for (const sx of [-1, 1]) {
    const ep = new THREE.Mesh(epGeo, wingMat);
    ep.position.set(sx * span / 2 + (sx > 0 ? 0.012 : 0), base.y + height, z - chord / 2);
    g.add(ep);
  }
  // pieds (col de cygne pour les gros ailerons)
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.018, height + 0.06, 0.12), wingMat);
    leg.position.set(sx * span * 0.3, base.y + height / 2, z);
    leg.rotation.x = level >= 4 ? -0.25 : 0.1;
    g.add(leg);
  }
  return g;
}

// ---------------- Voiture complète ----------------
export function buildProceduralCar(def, color, assets) {
  const body = new BodyShape(def);
  const cabin = new CabinShape(body);
  const mats = carMaterials(def, color, assets);
  const root = new THREE.Group();
  const W2 = body.W / 2;
  const H = body.H;
  const cab = body.cab;
  const bodyFn = (s, v, out) => body.arch(body.point(s, v, out));
  const cabFn = (s, w, out) => cabin.point(s, w, out);

  // Carrosserie : trou au niveau du cockpit (couvert par l'habitacle)
  const ss = spacing(210, 0, 1, 0.25);
  const vs = spacing(120, -1, 1, 0);
  const holeV = (s) => body.vTop(s, (cabin.base(s).bw - 0.04) / W2);
  const skip = (s, v) => s > cab.s0 + 0.012 && s < cab.s3 - 0.012 && Math.abs(v) < holeV(s);
  const bodyGeo = fixWinding(gridGeometry(bodyFn, ss, vs, skip), new THREE.Vector3(0, H * 0.35, 0));
  const bodyMesh = new THREE.Mesh(bodyGeo, mats.paint);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // ---- Mappers pour décalques
  const nrm = new THREE.Vector3();
  const mapTop = (s, ax, p, n) => {
    const sg = ax < 0 ? -1 : 1;
    const v = sg * body.vTop(s, Math.abs(ax));
    surfNormal(bodyFn, s, v, n);
    bodyFn(s, v, p);
  };
  const mapSide = (side) => (s, y, p, n) => {
    const v = side * body.vSide(s, y);
    surfNormal(bodyFn, s, v, n);
    bodyFn(s, v, p);
    if (n.x * side < 0) n.negate();
  };
  const mapFace = (rear) => (ax, y, p, n) => {
    const sg = ax < 0 ? -1 : 1;
    const [s, a] = body.sFace(Math.abs(ax), y, rear);
    surfNormal(bodyFn, s, sg * a, n);
    bodyFn(s, sg * a, p);
    if ((rear && n.z < 0) || (!rear && n.z > 0)) n.negate();
  };
  const mapCab = (s, w, p, n) => {
    cabFn(s, w, p);
    surfNormal(cabFn, s, w, n, 0.003);
    if (p.x * n.x + (p.y - H * 0.5) * n.y < -0.0001 && Math.abs(n.z) < 0.9) n.negate();
  };
  const both = (poly, mapper, mat, off, edge, uvBox) => {
    root.add(decal(poly, mapper, mat, off, edge, uvBox));
    root.add(decal(poly.map(([a, b]) => [-a, b]), mapper, mat, off, edge, uvBox));
  };
  const bothSides = (poly, mat, off, edge) => {
    root.add(decal(poly, mapSide(1), mat, off, edge));
    root.add(decal(poly, mapSide(-1), mat, off, edge));
  };

  // ---- Vitres (habitacle) : ouvertures réelles dans la coque + verre + cadre noir (sérigraphie)
  const frontEngine = def.style === 'round' || def.style === 'gt' || def.style === 'longhood';
  const ws = rounded([[cab.s0 + 0.016, -0.42], [cab.s1 - 0.008, -0.39], [cab.s1 - 0.008, 0.39], [cab.s0 + 0.016, 0.42]], 1);
  const sEnd = cab.s2 + (cab.s3 - cab.s2) * (frontEngine ? 0.55 : 0.32);
  const sideWin = (sg) => rounded([
    [cab.s0 + 0.035, sg * 0.93], [cab.s0 + (cab.s1 - cab.s0) * 0.55, sg * 0.62], [cab.s1 + 0.01, sg * 0.545], [cab.s2 - 0.005, sg * 0.545],
    [sEnd, sg * 0.72], [sEnd + 0.01, sg * 0.93],
  ], 2);
  const rw = rounded([[cab.s2 + 0.02, -0.4], [cab.s3 - 0.03, -0.3], [cab.s3 - 0.03, 0.3], [cab.s2 + 0.02, 0.4]], 1);
  const openings = [ws, sideWin(-1), sideWin(1)];
  if (frontEngine) openings.push(rw);
  const frameOf = (P) => ({ outer: scalePoly(P, 1.03, 1.03), inner: scalePoly(P, 0.93, 0.9) });
  for (const P of openings) {
    const f = frameOf(P);
    root.add(decal(f.outer, mapCab, mats.glass, 0.003, 0.03));
    root.add(decal(f.outer, mapCab, mats.trim, 0.0045, 0.03, null, f.inner));
  }
  if (!frontEngine) root.add(decal(rw, mapCab, mats.glass, 0.004, 0.03));

  // Habitacle : peint (toit, montants), avec les ouvertures des vitres
  const cs = spacing(150, cab.s0, cab.s3, 0.2);
  const cw = spacing(140, -1, 1, 0);
  const cabMat = def.roofBlack || def.carbon ? mats.trim : mats.paint;
  const cabSkip = (s, w) => openings.some((P) => inPoly(P, s, w));
  const cabGeo = fixWinding(gridGeometry(cabFn, cs, cw, cabSkip), new THREE.Vector3(0, H * 0.5, (body.zF + body.zR) / 2));
  const cabMesh = new THREE.Mesh(cabGeo, def.roofColor === 'body' ? mats.paint : cabMat);
  cabMesh.castShadow = true;
  root.add(cabMesh);

  // ---- Bandes (option)
  if (def.stripes) {
    root.add(decal([[0.02, -0.07], [cab.s0, -0.07], [cab.s0, 0.07], [0.02, 0.07]], mapTop, mats.paint2, 0.002, 0.03));
    root.add(decal([[cab.s3, -0.07], [0.975, -0.07], [0.975, 0.07], [cab.s3, 0.07]], mapTop, mats.paint2, 0.002, 0.03));
    root.add(decal([[cab.s1 + 0.005, -0.1], [cab.s2 - 0.005, -0.1], [cab.s2 - 0.005, 0.1], [cab.s1 + 0.005, 0.1]], mapCab, mats.paint2, 0.005, 0.03));
  }

  // ---- Phares (dessus de l'avant)
  const LIGHTS = {
    Y: [[0.012, 0.6], [0.035, 0.52], [0.095, 0.86], [0.075, 0.95], [0.03, 0.84]],
    blade: [[0.012, 0.62], [0.028, 0.56], [0.11, 0.9], [0.095, 0.96]],
    socket: [[0.012, 0.56], [0.045, 0.5], [0.1, 0.78], [0.07, 0.95], [0.025, 0.9]],
    round: [[0.03, 0.62], [0.06, 0.55], [0.1, 0.66], [0.1, 0.84], [0.06, 0.92], [0.03, 0.84]],
    boomerang: [[0.015, 0.56], [0.032, 0.5], [0.085, 0.9], [0.06, 0.96], [0.04, 0.78]],
    oval: [[0.02, 0.6], [0.045, 0.55], [0.08, 0.72], [0.075, 0.92], [0.04, 0.92]],
    snake: [[0.012, 0.62], [0.03, 0.56], [0.12, 0.86], [0.1, 0.95]],
    quad: [[0.025, 0.56], [0.05, 0.54], [0.075, 0.92], [0.05, 0.94]],
  };
  const hl = rounded(LIGHTS[def.lights] || LIGHTS.blade, 2);
  const shrink = (poly, k) => {
    const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length;
    const cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
    return poly.map(([a, b]) => [cx + (a - cx) * k, cy + (b - cy) * k]);
  };
  const toTopPoly = (poly, sg) => poly.map(([s, ax]) => [s, sg * ax]);
  for (const sg of [-1, 1]) {
    root.add(decal(toTopPoly(hl, sg), mapTop, mats.gloss, 0.003, 0.012));
    root.add(decal(toTopPoly(shrink(hl, 0.86), sg), mapTop, mats.lightGlass, 0.005, 0.012));
    // signature LED (contour fin)
    const led = def.lights === 'Y' ? [[0.02, 0.6], [0.026, 0.58], [0.075, 0.88], [0.068, 0.9]] : def.lights === 'quad' ? [[0.03, 0.6], [0.033, 0.59], [0.07, 0.9], [0.067, 0.91]] : [[0.016, 0.62], [0.02, 0.6], [0.09, 0.9], [0.086, 0.92]];
    root.add(decal(toTopPoly(led, sg), mapTop, mats.drl, 0.007, 0.006));
  }
  // logo avant
  const logoMat = new THREE.MeshStandardMaterial({ map: logoTexture(def.logo || 'oval'), transparent: true, metalness: 0.5, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  {
    const r = 0.04;
    const pts = [];
    for (let k = 0; k < 24; k++) pts.push([0.05 + Math.cos((k / 24) * Math.PI * 2) * r / body.L, Math.sin((k / 24) * Math.PI * 2) * r / W2]);
    root.add(decal(pts, mapTop, logoMat, 0.006, 0.01));
  }

  // ---- Face avant : prises d'air + grille + lame
  const yB = body.bot(0.02);
  const frontIntakes = {
    default: [[0.35, yB + 0.07], [0.82, yB + 0.06], [0.86, yB + 0.2], [0.55, yB + 0.24], [0.35, yB + 0.17]],
  };
  const fi = rounded(frontIntakes.default, 2);
  for (const sg of [-1, 1]) root.add(decal(fi.map(([a, b]) => [sg * a, b]), mapFace(false), mats.vent, 0.004, 0.015));
  if (def.grille === 'horseshoe') {
    const hs = [];
    for (let k = 0; k <= 20; k++) {
      const a = Math.PI + (k / 20) * Math.PI;
      hs.push([Math.cos(a) * 0.18, yB + 0.24 - Math.sin(a) * 0.17]);
    }
    hs.push([0.12, yB + 0.32], [-0.12, yB + 0.32]);
    root.add(decal(hs, mapFace(false), mats.chrome, 0.004, 0.012));
    root.add(decal(shrink(hs, 0.85), mapFace(false), mats.vent, 0.006, 0.012));
  } else {
    const gw = def.grille === 'big' || def.grille === 'vertical' || def.grille === 'vmotion' || def.grille === 'hex' ? 0.34 : 0.26;
    const gh = def.grille ? 0.2 : 0.1;
    const gp = rounded([[-gw, yB + 0.05], [gw, yB + 0.05], [gw * 0.9, yB + 0.05 + gh], [-gw * 0.9, yB + 0.05 + gh]], 2);
    root.add(decal(gp, mapFace(false), mats.vent, 0.004, 0.015));
  }
  // lame avant (carbone)
  root.add(decal([[-0.9, yB + 0.0], [0.9, yB + 0.0], [0.88, yB + 0.045], [-0.88, yB + 0.045]], mapFace(false), mats.carbon, 0.003, 0.03));
  {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(body.W * 0.86, 0.018, 0.16), mats.carbon);
    sp.position.set(0, yB - 0.005, body.zF + 0.08);
    root.add(sp);
  }

  // ---- Flancs : prises d'air, bas de caisse, lignes de portes
  const sRW = body.sRW;
  const sFW = body.sFW;
  const intakePolys = {
    big: [[sRW - 0.21, H * 0.34], [sRW - 0.12, H * 0.34], [sRW - 0.1, H * 0.6], [sRW - 0.2, H * 0.6], [sRW - 0.25, H * 0.5]],
    huge: [[sRW - 0.24, H * 0.3], [sRW - 0.1, H * 0.32], [sRW - 0.1, H * 0.66], [sRW - 0.22, H * 0.62], [sRW - 0.28, H * 0.48]],
    small: [[sRW - 0.17, H * 0.4], [sRW - 0.11, H * 0.4], [sRW - 0.11, H * 0.55], [sRW - 0.16, H * 0.55]],
    blade: [[sRW - 0.2, H * 0.28], [sRW - 0.15, H * 0.28], [sRW - 0.13, H * 0.66], [sRW - 0.18, H * 0.66]],
    vents: [[sFW + 0.1, H * 0.4], [sFW + 0.16, H * 0.42], [sFW + 0.16, H * 0.5], [sFW + 0.1, H * 0.48]],
    cline: [[sFW + 0.13, H * 0.25], [sFW + 0.17, H * 0.25], [sFW + 0.21, H * 0.45], [sFW + 0.18, H * 0.66], [sFW + 0.14, H * 0.66], [sFW + 0.17, H * 0.45]],
    flying: [[sRW - 0.2, H * 0.42], [sRW - 0.1, H * 0.42], [sRW - 0.1, H * 0.62], [sRW - 0.18, H * 0.6]],
  };
  if (def.intake && intakePolys[def.intake]) {
    const ip = rounded(intakePolys[def.intake], 2);
    bothSides(ip, def.intake === 'cline' ? mats.chrome : mats.vent, 0.004, 0.015);
    if (def.intake === 'cline') bothSides(rounded(intakePolys.big.map(([s, y]) => [s - 0.06, y]), 2), mats.vent, 0.004, 0.015);
  }
  // bas de caisse carbone entre les roues
  const sk = [[sFW + 0.1, 0.15], [sRW - 0.1, 0.15], [sRW - 0.1, 0.235], [sFW + 0.1, 0.22]];
  bothSides(sk, def.carbon || def.wing >= 2 ? mats.carbon : mats.gloss, 0.003, 0.03);
  // lignes de portes
  const sd0 = cab.s0 + 0.01;
  const sd1 = Math.min(sRW - 0.12, cab.s2 + 0.02);
  for (const sd of [sd0, sd1]) bothSides([[sd, 0.26], [sd + 0.0016, 0.26], [sd + 0.0016 + 0.015, H * 0.62], [sd + 0.015, H * 0.62]], mats.seam, 0.002, 0.02);

  // ---- Arrière : feux, diffuseur, plaque, logo
  const yR = body.bot(0.995);
  const tailPolys = {
    Y: [[0.5, H * 0.6], [0.92, H * 0.66], [0.9, H * 0.72], [0.62, H * 0.7], [0.55, H * 0.65]],
    line: [[0.15, H * 0.64], [0.92, H * 0.66], [0.9, H * 0.7], [0.15, H * 0.68]],
    bar: [[0.0, H * 0.5], [0.92, H * 0.52], [0.9, H * 0.55], [0.0, H * 0.53]],
    rings: [[0.55, H * 0.58], [0.68, H * 0.55], [0.8, H * 0.58], [0.82, H * 0.66], [0.68, H * 0.69], [0.55, H * 0.66]],
    quadline: [[0.45, H * 0.6], [0.92, H * 0.62], [0.9, H * 0.68], [0.5, H * 0.67]],
    slim: [[0.4, H * 0.66], [0.94, H * 0.67], [0.92, H * 0.69], [0.42, H * 0.685]],
    boomerang: [[0.55, H * 0.58], [0.92, H * 0.6], [0.88, H * 0.7], [0.75, H * 0.64], [0.58, H * 0.63]],
  };
  const tp = tailPolys[def.tail] || tailPolys.line;
  const tpr = rounded(tp, 2);
  for (const sg of [-1, 1]) {
    root.add(decal(tpr.map(([a, b]) => [sg * a, b]), mapFace(true), mats.tailDark, 0.003, 0.012));
    root.add(decal(shrink(tpr, 0.8).map(([a, b]) => [sg * a, b]), mapFace(true), mats.tail, 0.005, 0.012));
  }
  // diffuseur
  root.add(decal(rounded([[-0.75, yR + 0.02], [0.75, yR + 0.02], [0.7, H * 0.36], [-0.7, H * 0.36]], 1), mapFace(true), mats.vent, 0.004, 0.02));
  {
    const fins = new THREE.Group();
    for (let k = -3; k <= 3; k++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.14, 0.5), mats.carbon);
      f.position.set(k * 0.18, yR + 0.02, body.zR - 0.25);
      f.rotation.x = -0.25;
      fins.add(f);
    }
    root.add(fins);
  }
  // plaque
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTexture('ST-' + (def.id.toUpperCase().slice(0, 3)) + '-26'), roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  root.add(decal([[-0.26, H * 0.4], [0.26, H * 0.4], [0.26, H * 0.4 + 0.11], [-0.26, H * 0.4 + 0.11]], mapFace(true), plateMat, 0.007, 0.03, [-0.26, 0.26, H * 0.4, H * 0.4 + 0.11]));
  // logo arrière
  {
    const pts = [];
    for (let k = 0; k < 24; k++) pts.push([Math.cos((k / 24) * Math.PI * 2) * 0.05, H * 0.6 + Math.sin((k / 24) * Math.PI * 2) * 0.05]);
    root.add(decal(pts, mapFace(true), logoMat, 0.007, 0.01));
  }
  // échappements
  {
    const exMat = new THREE.MeshStandardMaterial({ color: '#b8b9bc', metalness: 1, roughness: 0.25 });
    const pos = def.style === 'wedge' ? [[-0.1, H * 0.42], [0.1, H * 0.42]] : def.style === 'round' ? [[-0.07, H * 0.32], [0.07, H * 0.32]] : def.electric ? [] : [[-0.5, H * 0.3], [-0.38, H * 0.3], [0.38, H * 0.3], [0.5, H * 0.3]];
    for (const [x, y] of pos) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.22, 24, 1, true).rotateX(Math.PI / 2), exMat);
      tube.material.side = THREE.DoubleSide;
      tube.position.set(x, y, body.zR - 0.05);
      root.add(tube);
      const inner = new THREE.Mesh(new THREE.CircleGeometry(0.044, 20), mats.dark);
      inner.position.set(x, y, body.zR - 0.07);
      root.add(inner);
    }
    root.userData.exhausts = pos.map(([x, y]) => new THREE.Vector3(x, y, body.zR + 0.05));
  }

  // ---- Capot moteur : ouïes / extracteurs
  if (['wedge', 'mid', 'bubble', 'hyper', 'chiron'].includes(def.style)) {
    root.add(decal(rounded([[cab.s3 + 0.01, -0.35], [0.93, -0.38], [0.93, 0.38], [cab.s3 + 0.01, 0.35]], 1), mapTop, mats.louver, 0.004, 0.02));
  }
  // extracteurs de capot avant
  if (def.hoodVents) {
    for (const sg of [-1, 1]) {
      root.add(decal(rounded([[0.1, sg * 0.18], [0.17, sg * 0.15], [0.19, sg * 0.4], [0.12, sg * 0.43]], 2), mapTop, mats.vent, 0.003, 0.015));
    }
  }

  // ---- Liners de passages de roue (sombres)
  for (const wz of body.wz) {
    for (const sg of [-1, 1]) {
      const liner = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_R + 0.08, WHEEL_R + 0.08, 0.38, 32, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0a0a0a', roughness: 1, side: THREE.BackSide }));
      liner.position.set(sg * (W2 - 0.2), WHEEL_R, wz);
      liner.rotation.x = 0;
      root.add(liner);
    }
  }
  // soubassement
  {
    const ub = new THREE.Mesh(new THREE.BoxGeometry(body.W - 0.62, 0.04, body.L - 0.5), mats.dark);
    ub.position.set(0, 0.13, (body.zF + body.zR) / 2);
    root.add(ub);
  }

  // ---- Rétroviseurs
  for (const sg of [-1, 1]) {
    const p = cabin.point(cab.s0 + (cab.s1 - cab.s0) * 0.3, sg * 0.98);
    const m = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 12), mats.paint);
    housing.scale.set(0.9, 0.45, 0.55);
    housing.position.set(sg * 0.12, 0.06, 0);
    const glassM = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), new THREE.MeshStandardMaterial({ color: '#dfe6ee', metalness: 1, roughness: 0.02 }));
    glassM.scale.set(1.2, 0.55, 1);
    glassM.position.set(sg * 0.12, 0.06, 0.062);
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.04), mats.trim);
    stalk.position.set(sg * 0.05, 0.03, 0);
    m.add(housing, glassM, stalk);
    m.position.set(p.x, p.y, p.z);
    root.add(m);
  }

  // ---- Aileron / options
  if (def.wing) root.add(buildWing(def, body, mats, def.wing));
  if (def.fin) {
    const fs = new THREE.Shape();
    fs.moveTo(0, 0);
    fs.lineTo(body.L * (0.97 - cab.s2), 0);
    fs.lineTo(body.L * (0.97 - cab.s2), 0.08);
    fs.lineTo(0, -0.01);
    const fg = new THREE.ExtrudeGeometry(fs, { depth: 0.012, bevelEnabled: false });
    fg.rotateY(-Math.PI / 2);
    const fin = new THREE.Mesh(fg, mats.paint);
    const p = cabin.point(cab.s2, 0);
    fin.position.set(0.006, p.y - 0.005, p.z);
    fin.rotation.x = Math.atan2(p.y - body.point(0.97, 0).y, body.L * (0.97 - cab.s2)) * 0.9;
    root.add(fin);
  }
  if (def.scoop) {
    const p = cabin.point(cab.s1 + (cab.s2 - cab.s1) * 0.6, 0);
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.4), mats.carbon);
    scoop.position.set(0, p.y + 0.02, p.z);
    root.add(scoop);
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.05), mats.dark);
    hole.position.set(0, p.y + 0.025, p.z - 0.205);
    hole.rotation.y = Math.PI;
    root.add(hole);
  }

  // ---- Roues
  const wheels = [];
  const track = body.W / 2 - 0.15;
  const rimColors = ['#1b1d21', '#bfc3c9', '#3a3d42', '#8c6b2a', '#2b2b2b'];
  const rimColor = def.rim || rimColors[(def.hp + def.mass) % rimColors.length];
  const order = [[-1, body.wz[0]], [1, body.wz[0]], [-1, body.wz[1]], [1, body.wz[1]]];
  const centers = [];
  for (const [sg, z] of order) {
    const w = buildWheel(def, sg, mats, { rimColor, width: z > 0 ? 0.3 : 0.26 });
    w.pivot.position.set(sg * track, WHEEL_R, z);
    root.add(w.pivot);
    wheels.push(w);
    centers.push(new THREE.Vector3(sg * track, WHEEL_R, z));
  }

  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = o.castShadow || o.material === mats.paint;
      o.receiveShadow = true;
    }
  });

  return { root, wheels, centers, body, cabin, mats, paint: [mats.paint], brake: [mats.tail], glass: [mats.glass] };
}
