import { RACE_RAIL_GAPS, raceLinkDist, buildRacePath } from './raceroute.js';
// Construction de l'open world : ville + parc à bosses, aéroport à rampes, stunt park,
// champ de terre, collines, campagne avec arbres et autoroute périphérique.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Builder, DIRS, mulberry32 } from './builder.js';
import { makeTextures } from './textures.js';
import { antiTile, groundTextures, roadTexture, facadeMaps, buildMountains, placeTrees, patchAlphaMap } from './scenery.js';

export const MAP_HALF = 1150;

export const ZONES = [
  { id: 'park', name: 'Parc central', x0: -63, x1: 63, z0: -63, z1: 63 },
  { id: 'city', name: 'Ville', x0: -285, x1: 285, z0: -285, z1: 285 },
  { id: 'airport', name: 'Aéroport', x0: -650, x1: 650, z0: -1026, z1: -555 },
  { id: 'stunt', name: 'Stunt Park', x0: 570, x1: 930, z0: -180, z1: 180 },
  { id: 'dirt', name: 'Champ de terre', x0: -930, x1: -570, z0: -180, z1: 180 },
  { id: 'hills', name: 'Collines', x0: -350, x1: 350, z0: 640, z1: 1000 },
  { id: 'bowl', name: 'Grand bol', x0: -854, x1: -746, z0: -954, z1: -846 },
];

const DUG = { x: -800, z: -900, R: 50, H: 14, P: 5 }; // bol creusé dans le sol (100 m de large)

export function zoneAt(x, z) {
  for (const zn of ZONES) if (x >= zn.x0 && x <= zn.x1 && z >= zn.z0 && z <= zn.z1) return zn;
  return { id: 'country', name: 'Campagne' };
}

export const SPAWNS = [
  { id: 'city', name: 'Ville', x: 70, z: 200, yaw: 0 },
  { id: 'park', name: 'Parc central', x: 0, z: 58, yaw: 0 },
  { id: 'airport', name: 'Aéroport', x: -560, z: -700, yaw: DIRS.E },
  { id: 'stunt', name: 'Stunt Park', x: 640, z: 175, yaw: 0 },
  { id: 'mega', name: 'Méga tremplin', x: 880, z: 200, yaw: 0 },
  { id: 'dirt', name: 'Champ de terre', x: -560, z: 0, yaw: DIRS.W },
  { id: 'hills', name: 'Collines', x: 0, z: 630, yaw: DIRS.S },
  { id: 'race', name: 'Course 🏁', x: 284, z: 252, yaw: 0 }, // devant le rond jaune de la course (voir RACE_SPAWN dans race.js)
];

export function buildWorld(scene, world, groundMat, assets = {}) {
  const extraStars = [];
  const T = makeTextures();
  const G = groundTextures();
  const RD = roadTexture();
  const B = new Builder(scene, world, groundMat);
  const rnd = mulberry32(20261209);
  const R = (a, b) => a + rnd() * (b - a);
  const stars = [];
  const lamb = (opts) => new THREE.MeshLambertMaterial(opts);
  const std = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.0, ...opts });

  const grassMap = assets.grass || T.grass;
  const grassStd = (color, extra = {}) =>
    antiTile(std({ map: grassMap, normalMap: assets.grassNormal || null, normalScale: new THREE.Vector2(0.8, 0.8), color, roughness: 0.95, envMapIntensity: 0.4, ...extra }), { macro: 0.012, amount: 0.4 });
  const PO = (f) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f });
  const M = {
    grass: grassStd('#c4d6a4'),
    park: grassStd('#d4e8b2', PO(-1)),
    hill: grassStd('#bcd29c'),
    road: std({ map: RD.map, normalMap: RD.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.82, envMapIntensity: 0.5, ...PO(-2) }),
    concrete: antiTile(std({ map: G.concrete.map, normalMap: G.concrete.normal, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.9, envMapIntensity: 0.5, ...PO(-1) }), { macro: 0.02, amount: 0.15, tint: new THREE.Color('#9a9080') }),
    concreteSolid: std({ map: G.concrete.map, normalMap: G.concrete.normal, roughness: 0.9, envMapIntensity: 0.5 }),
    dirt: antiTile(std({ map: G.dirt.map, normalMap: G.dirt.normal, roughness: 1, envMapIntensity: 0.3, ...PO(-1) }), { macro: 0.03, amount: 0.3, tint: new THREE.Color('#8a6a48') }),
    dirtSolid: antiTile(std({ map: G.dirt.map, normalMap: G.dirt.normal, roughness: 1, envMapIntensity: 0.3 }), { macro: 0.03, amount: 0.3, tint: new THREE.Color('#8a6a48') }),
    roof: std({ map: G.concrete.map, normalMap: G.concrete.normal, color: '#8d8f93', roughness: 0.95, envMapIntensity: 0.4 }),
    ramp: std({ map: T.ramp, color: '#ffffff', roughness: 0.6, metalness: 0.3 }),
    rampRed: std({ map: T.ramp, color: '#ff7a5c', roughness: 0.6, metalness: 0.3 }),
    rampBlue: std({ map: T.ramp, color: '#7fb8ff', roughness: 0.6, metalness: 0.3 }),
    runway: std({ map: T.runway, roughness: 0.85, envMapIntensity: 0.5, ...PO(-2) }),
    white: std({ color: '#f1f1f1', roughness: 0.35, metalness: 0.1 }),
    glass: std({ color: '#5b8fb8', roughness: 0.08, metalness: 0.8 }),
  };
  M.dirtPatch = std({ map: G.dirt.map, normalMap: G.dirt.normal, roughness: 1, envMapIntensity: 0.3, alphaMap: patchAlphaMap(), transparent: true, depthWrite: false, ...PO(-1) });
  const facades = [
    ['#c9c3b8', '#36506b', 0],
    ['#8e9aa6', '#1e3348', 1],
    ['#2b3d52', '#5c87b0', 2],
    ['#b5654a', '#2c3e50', 0],
    ['#e0dccf', '#4a6a85', 1],
    ['#6b7078', '#8fb3d1', 2],
    ['#d9c7a0', '#3b4f63', 0],
  ].map(([w, g, st]) => {
    const f = facadeMaps(w, g, st);
    return new THREE.MeshStandardMaterial({ map: f.map, roughnessMap: f.rm, metalnessMap: f.rm, roughness: 1, metalness: 1, envMapIntensity: 1.1 });
  });
  const bMat = (i) => [facades[i], facades[i], M.roof, M.roof, facades[i], facades[i]];

  function building(x, z, w, d, h, style, tag, y = 0) {
    const r = B.box({ x, z, y, w, h, d, mat: bMat(style % facades.length), tag: tag || { kind: 'roof', id: 'building', name: 'Immeuble' }, uvScale: 12, mapColor: '#8a8f99' });
    return r;
  }
  // Rampe de réception : pente descendante + dos incliné (pas de mur vertical si on saute trop court)
  const DV = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
  const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
  function landingRamp({ x, z, w, L, h, dir, mat }) {
    B.wedge({ x, z, w, L, h, rot: DIRS[dir], mat });
    const Lb = h * 2.2;
    const [dx, dz] = DV[dir];
    const off = L / 2 + Lb / 2;
    B.wedge({ x: x + dx * off, z: z + dz * off, w, L: Lb, h, rot: DIRS[OPP[dir]], mat });
  }
  const kicker = (x, z, dir, opts = {}) =>
    B.wedge({ x, z, y: opts.y || 0, w: opts.w || 8, L: opts.L || 8, h: opts.h || 1.6, rot: DIRS[dir], mat: opts.mat || M.ramp });

  // ---------------- Sol ----------------
  // Sol en 4 grands blocs (au lieu d'un plan infini) qui laissent un trou pour le grand bol creusé
  {
    const E = 2100;
    const hx0 = DUG.x - DUG.R - 1;
    const hx1 = DUG.x + DUG.R + 1;
    const hz0 = DUG.z - DUG.R - 1;
    const hz1 = DUG.z + DUG.R + 1;
    const slab = (x0, x1, z0, z1) => {
      const gb = new CANNON.Body({ mass: 0, material: groundMat });
      gb.addShape(new CANNON.Box(new CANNON.Vec3((x1 - x0) / 2, 5, (z1 - z0) / 2)));
      gb.position.set((x0 + x1) / 2, -5, (z0 + z1) / 2);
      gb.userData = { kind: 'ground' };
      world.addBody(gb);
    };
    slab(-E, hx0, -E, E);
    slab(hx1, E, -E, E);
    slab(hx0, hx1, -E, hz0);
    slab(hx0, hx1, hz1, E);
    // herbe : grand carré percé d'un trou rond à l'emplacement du bol
    const shape = new THREE.Shape();
    shape.moveTo(-E, -E);
    shape.lineTo(E, -E);
    shape.lineTo(E, E);
    shape.lineTo(-E, E);
    shape.lineTo(-E, -E);
    const hole = new THREE.Path();
    hole.absarc(DUG.x, -DUG.z, DUG.R, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const geo = new THREE.ShapeGeometry(shape, 96).rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 8, p.getZ(i) / 8);
    const g = new THREE.Mesh(geo, M.grass);
    g.receiveShadow = true;
    scene.add(g);
  }
  // Murs invisibles en bord de carte
  for (const [x, z, w, d] of [
    [0, -MAP_HALF, MAP_HALF * 2, 4],
    [0, MAP_HALF, MAP_HALF * 2, 4],
    [-MAP_HALF, 0, 4, MAP_HALF * 2],
    [MAP_HALF, 0, 4, MAP_HALF * 2],
  ]) {
    const b = new CANNON.Body({ mass: 0, material: groundMat });
    b.addShape(new CANNON.Box(new CANNON.Vec3(w / 2, 30, d / 2)));
    b.position.set(x, 30, z);
    world.addBody(b);
  }

  // ---------------- Routes principales ----------------
  const RW = 16;
  const roads = [
    [-1050, 0, -930, 0],
    [-570, 0, -277, 0],
    [277, 0, 570, 0],
    [930, 0, 1050, 0],
    [0, -1050, 0, -930],
    [0, -555, 0, -277],
    [0, 277, 0, 640],
    [0, 1000, 0, 1050],
  ];
  for (const r of roads) B.road(r[0], r[1], r[2], r[3], RW, M.road);
  // petits tremplins le long des routes
  for (const [x, z, dir] of [
    [-420, 10, 'W'], [420, -10, 'E'], [-10, -420, 'N'], [10, 420, 'S'],
  ]) kicker(x, z, dir, { w: 8, L: 10, h: 2 });

  // ---------------- AUTOROUTE GÉANTE (tour complet de la carte) ----------------
  // 2 x 3 voies : deux chaussées de 16 m séparées par un terre-plein en béton, glissières de chaque côté,
  // ouvertures aux échangeurs (routes vers le centre) et aux virages.
  {
    const RING = 1050;
    const HO = 10; // décalage des chaussées par rapport à l'axe
    const HWID = 16;
    const ext = HO + HWID / 2;
    const metal = std({ color: '#c9ced4', roughness: 0.35, metalness: 0.85 });
    const runs = (from, to, gaps) => {
      // segments [a,b] de from à to en évitant les ouvertures gaps = [[c, demi-largeur]...]
      const cut = [];
      let a = from;
      for (const [c, hw] of gaps.sort((p, q) => p[0] - q[0])) {
        if (c - hw > a) cut.push([a, c - hw]);
        a = Math.max(a, c + hw);
      }
      if (to > a) cut.push([a, to]);
      return cut;
    };
    // virages arrondis (grand rayon) pour garder sa vitesse
    const RC = 400;
    const C = RING - RC; // centre des arcs
    for (const side of [-1, 1]) {
      for (const horiz of [true, false]) {
        const c = side * RING; // z (horizontal) ou x (vertical) de l'axe
        for (const o of [-HO, HO]) {
          if (horiz) B.road(-C, c + o, C, c + o, HWID, M.road, 0.06);
          else B.road(c + o, -C, c + o, C, HWID, M.road, 0.065);
        }
        // terre-plein central (béton) avec ouverture à l'échangeur (0)
        for (const [a, b] of runs(-C, C, [[0, 22]])) {
          const mid = (a + b) / 2;
          const len = b - a;
          if (horiz) B.box({ x: mid, z: c, w: len, h: 0.9, d: 1.4, mat: M.concreteSolid, uvScale: 6 });
          else B.box({ x: c, z: mid, w: 1.4, h: 0.9, d: len, mat: M.concreteSolid, uvScale: 6 });
        }
        // glissières : côté extérieur continu, côté intérieur ouvert à l'échangeur
        // côté sud : ouvertures en plus pour l'entrée et la sortie de la course (voir raceroute.js)
        const innerGaps = side === 1 && horiz ? [[0, 16], ...RACE_RAIL_GAPS] : [[0, 16]];
        for (const [edge, gaps] of [[side * (ext + 1.2), []], [-side * (ext + 1.2), innerGaps]]) {
          for (const [a, b] of runs(-C, C, gaps)) {
            const mid = (a + b) / 2;
            const len = b - a;
            if (horiz) B.box({ x: mid, z: c + edge, w: len, h: 0.85, d: 0.35, mat: metal, uvScale: 2 });
            else B.box({ x: c + edge, z: mid, w: 0.35, h: 0.85, d: len, mat: metal, uvScale: 2 });
          }
        }
        // (pas de tremplin sur l'autoroute)
      }
    }
    // les 4 virages : quarts de cercle de rayon 400 m (axe), chaussées, terre-plein et glissières
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = sx * C;
        const cz = sz * C;
        const a0 = Math.atan2(0, sx); // vers l'extérieur en x
        const a1 = Math.atan2(sz, 0); // vers l'extérieur en z
        let A0 = a0;
        let A1 = a1;
        if (Math.abs(A1 - A0) > Math.PI) A1 += A1 < A0 ? Math.PI * 2 : -Math.PI * 2;
        for (const o of [-HO, HO]) B.arcRoad(cx, cz, RC + o, A0, A1, HWID, M.road, 0.062);
        B.arcWall(cx, cz, RC, A0, A1, 0.9, 1.4, M.concreteSolid);
        B.arcWall(cx, cz, RC + ext + 1.2, A0, A1, 0.85, 0.35, metal);
        B.arcWall(cx, cz, RC - ext - 1.2, A0, A1, 0.85, 0.35, metal);
      }
    }
  }

  // ---------------- ROUTES DE LA COURSE (ville <-> autoroute, voir raceroute.js) ----------------
  // ruban de bitume qui suit exactement la trajectoire de la course, virages arrondis compris
  {
    const { P } = buildRacePath(2);
    const W = 14;
    const onLink = (p) => raceLinkDist(p.x, p.z) < 14 && !(Math.abs(p.x) <= 286 && Math.abs(p.z) <= 286) && Math.abs(p.x) < 1029 && Math.abs(p.z) < 1029;
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        const pos = [];
        const uv = [];
        const idx = [];
        let v = 0;
        run.forEach((p, i) => {
          if (i) v += Math.hypot(p.x - run[i - 1].x, p.z - run[i - 1].z) / 14;
          const nx = -p.tz * (W / 2);
          const nz = p.tx * (W / 2);
          pos.push(p.x - nx, 0.06, p.z - nz, p.x + nx, 0.06, p.z + nz);
          uv.push(0, v, 1, v);
          if (i) {
            const a = (i - 1) * 2;
            idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
          }
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        if (geo.attributes.normal.getY(0) < 0) {
          // faces vers le haut
          for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
          geo.setIndex(idx);
          geo.computeVertexNormals();
        }
        const m = new THREE.Mesh(geo, M.road);
        m.receiveShadow = true;
        scene.add(m);
        // carte : morceaux de 20 m
        for (let i = 0; i < run.length - 10; i += 10) {
          const a = run[i];
          const b = run[i + 10];
          B.map.push({ t: 'rect', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, w: W, d: Math.hypot(b.x - a.x, b.z - a.z) + 2, rot: Math.atan2(b.x - a.x, b.z - a.z), c: '#55585e', ground: true });
        }
      }
      run = [];
    };
    for (const p of P) {
      if (onLink(p)) run.push(p);
      else flush();
    }
    flush();
  }

  // ---------------- VILLE ----------------
  B.ground({ x: 0, z: 0, w: 570, d: 570, mat: M.concrete, y: 0.02, mapColor: '#9a9ca0' });
  const RP = [-270, -170, -70, 70, 170, 270];
  for (const p of RP) {
    B.road(p, -277, p, 277, 14, M.road, 0.06);
    B.road(-277, p, 277, p, 14, M.road, 0.07);
  }
  const bands = [[-270, -170], [-170, -70], [-70, 70], [70, 170], [170, 270]];
  let style = 0;
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) {
      const [x0, x1] = bands[i];
      const [z0, z1] = bands[j];
      if (i === 2 && j === 2) continue; // parc
      if (i === 2 && j === 1) continue; // parcours sur les toits
      if (i === 1 && j === 3) continue; // parking
      const ix0 = x0 + 11;
      const ix1 = x1 - 11;
      const iz0 = z0 + 11;
      const iz1 = z1 - 11;
      const nx = ix1 - ix0 > 100 ? 3 : 2;
      const nz = iz1 - iz0 > 100 ? 3 : 2;
      const lw = (ix1 - ix0) / nx;
      const ld = (iz1 - iz0) / nz;
      const distC = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2);
      for (let a = 0; a < nx; a++) {
        for (let b = 0; b < nz; b++) {
          const cx = ix0 + lw * (a + 0.5);
          const cz = iz0 + ld * (b + 0.5);
          // passages plus larges entre les immeubles (on peut s'y faufiler et y sauter)
          const w = lw - R(10, 14);
          const d = ld - R(10, 14);
          style++;
          // Quelques petits immeubles accessibles par une rampe
          const lowRamp = (a === 0 || a === nx - 1) && rnd() < 0.38;
          if (lowRamp) {
            const h = R(5, 7);
            const fromWest = a === 0;
            const L = 17;
            const bw = w - L;
            const bx = fromWest ? cx + L / 2 : cx - L / 2;
            building(bx, cz, bw, d, h, style, { kind: 'roof', id: 'lowbuilding', name: 'Petit immeuble' });
            B.wedge({ x: fromWest ? cx - w / 2 + L / 2 : cx + w / 2 - L / 2, z: cz, w: Math.min(10, d), L, h, rot: fromWest ? DIRS.E : DIRS.W, mat: M.rampBlue });
            kicker(bx + (fromWest ? bw / 2 - 3 : -bw / 2 + 3), cz, fromWest ? 'E' : 'W', { y: h, w: 7, L: 6, h: 1.2 });
            if (rnd() < 0.5) stars.push([bx, h + 1.6, cz]);
            continue;
          }
          const tall = Math.max(0, 1 - distC / 420);
          const h = 10 + Math.pow(rnd(), 1.6) * (30 + tall * 80);
          building(cx, cz, w, d, h, style);
        }
      }
      // tremplins dans les passages entre les immeubles
      for (let a = 0; a < nx - 1; a++) {
        if (rnd() < 0.55) {
          const ax = ix0 + lw * (a + 1);
          const az = iz0 + (iz1 - iz0) * (0.3 + rnd() * 0.4);
          kicker(ax, az, rnd() < 0.5 ? 'N' : 'S', { w: 5, L: 7, h: 1.5, mat: rnd() < 0.5 ? M.rampRed : M.ramp });
        }
      }
      for (let b = 0; b < nz - 1; b++) {
        if (rnd() < 0.55) {
          const az = iz0 + ld * (b + 1);
          const ax = ix0 + (ix1 - ix0) * (0.3 + rnd() * 0.4);
          kicker(ax, az, rnd() < 0.5 ? 'E' : 'W', { w: 5, L: 7, h: 1.5, mat: rnd() < 0.5 ? M.rampRed : M.ramp });
        }
      }
    }
  }
  // tremplins dans les rues (sur une voie : on peut les éviter), dans les deux sens
  for (let si = 0; si < RP.length; si++) {
    const p = RP[si];
    for (let k = 0; k < RP.length - 1; k++) {
      if (rnd() > 0.6) continue;
      const mid = (RP[k] + RP[k + 1]) / 2 + (rnd() - 0.5) * 30;
      const lane = (k + si) % 2 ? 3.5 : -3.5;
      const big = rnd() < 0.3;
      const opts = { w: 6, L: big ? 12 : 9, h: big ? 2.6 : 1.8, mat: big ? M.rampRed : M.ramp };
      const alongX = rnd() < 0.5;
      if ((si * 7 + k * 3) % 3 === 0) continue; // environ 1 sur 3 retiré
      // boulevard du tour de la ville = circuit de la course : pas de tremplin (les tirages au sort restent les mêmes)
      if (Math.abs(p) === 270) continue;
      if (alongX) kicker(mid, p + lane, (k + si) % 2 ? 'E' : 'W', opts);
      else kicker(p + lane, mid, (k + si) % 2 ? 'N' : 'S', opts);
    }
  }

  // --- Parc central avec bosses ---
  B.ground({ x: 0, z: 0, w: 126, d: 126, mat: M.park, y: 0.05, mapColor: '#5da13e' });
  B.hill({ x: 0, z: 0, r: 24, h: 5.5, mat: M.hill, mapColor: '#4f9a35' });
  stars.push([0, 7.5, 0]);
  const parkBumps = [
    [-38, -38, 10, 2.2], [38, -38, 12, 2.8], [-38, 38, 11, 2.4], [38, 38, 9, 1.8],
    [0, -45, 8, 1.4], [0, 45, 8, 1.6], [-45, 0, 7, 1.3], [45, 0, 7, 1.2],
    [-22, -52, 5, 0.8], [22, -52, 5, 0.9], [-52, 22, 5, 0.8], [52, -22, 5, 1.0],
    [-25, 28, 4, 0.6], [26, -26, 4, 0.7], [-28, -20, 4, 0.6], [24, 24, 4, 0.7],
    [52, 52, 6, 1.2], [-52, -52, 6, 1.1], [52, -52, 6, 1.3], [-52, 52, 6, 1.0],
  ];
  for (const [x, z, r, h] of parkBumps) B.hill({ x, z, r, h, mat: M.hill, mapColor: '#4f9a35' });
  kicker(-30, 0, 'E', { w: 6, L: 7, h: 1.4 });
  kicker(30, 0, 'W', { w: 6, L: 7, h: 1.4 });
  kicker(0, 28, 'N', { w: 6, L: 7, h: 1.4 });
  kicker(0, -28, 'S', { w: 6, L: 7, h: 1.4 });

  // --- Parcours sur les toits (bloc nord du parc) ---
  {
    const z = -120;
    B.wedge({ x: -43, z, w: 14, L: 34, h: 9, rot: DIRS.E, mat: M.rampRed });
    building(-14, z, 24, 30, 9, 2, { kind: 'roof', id: 'rooftopA', name: 'Toit A' });
    kicker(-5, z, 'E', { y: 9, w: 10, L: 6, h: 1.3 });
    building(22, z, 24, 30, 9, 4, { kind: 'roof', id: 'rooftopB', name: 'Toit B' });
    kicker(31, z, 'E', { y: 9, w: 10, L: 6, h: 1.3 });
    building(52, z, 16, 30, 6, 1, { kind: 'roof', id: 'rooftopC', name: 'Toit C' });
    stars.push([22, 10.6, z]);
    // immeubles décoratifs autour
    building(-30, -152, 50, 14, 22, 5);
    building(30, -152, 50, 14, 30, 3);
    building(-30, -88, 50, 12, 14, 6);
    building(30, -88, 50, 12, 18, 0);
  }

  // --- Parking à étages ---
  {
    building(-120, 130, 60, 60, 7, 1, { kind: 'roof', id: 'parking', name: 'Parking (niveau 1)' });
    B.wedge({ x: -135, z: 89, w: 12, L: 22, h: 7, rot: DIRS.S, mat: M.rampBlue });
    building(-135, 145, 30, 30, 6, 4, { kind: 'roof', id: 'parkingTop', name: 'Parking (sommet)' }, 7);
    B.wedge({ x: -135, z: 119, y: 7, w: 12, L: 22, h: 6, rot: DIRS.S, mat: M.rampBlue });
    kicker(-123, 145, 'E', { y: 13, w: 8, L: 6, h: 1.3 });
    stars.push([-135, 14.6, 150]);
    building(-100, 100, 16, 30, 6, 2, { kind: 'roof', id: 'lowbuilding', name: 'Petit immeuble' }, 0);
  }

  // ---------------- AÉROPORT ----------------
  B.ground({ x: 0, z: -790.5, w: 1300, d: 471, mat: M.concrete, y: 0.02, mapColor: '#a9abaa' });
  {
    // piste principale
    const geo = new THREE.PlaneGeometry(1240, 60).rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (1240 / 64));
    B.mesh(geo, M.runway, 0, 0.06, -820, 0, false);
    B.map.push({ t: 'rect', x: 0, z: -820, w: 1240, d: 60, rot: 0, c: '#44474c', ground: true });
    B.road(-600, -720, 600, -720, 24, M.road, 0.07);
    B.road(-500, -720, -500, -790, 18, M.road, 0.065);
    B.road(500, -720, 500, -790, 18, M.road, 0.065);
  }
  // Terminal + rampes vers le toit
  building(0, -582, 400, 34, 14, 2, { kind: 'roof', id: 'terminal', name: "Toit du terminal" });
  B.wedge({ x: -120, z: -624, w: 14, L: 50, h: 14, rot: DIRS.S, mat: M.ramp });
  B.wedge({ x: 120, z: -624, w: 14, L: 50, h: 14, rot: DIRS.S, mat: M.ramp });
  kicker(0, -572, 'S', { y: 14, w: 12, L: 7, h: 1.5 });
  kicker(194, -582, 'E', { y: 14, w: 12, L: 8, h: 1.6 });
  kicker(-194, -582, 'W', { y: 14, w: 12, L: 8, h: 1.6 });
  stars.push([-160, 15.6, -582], [160, 15.6, -582]);
  // Hangars (toits en escalier)
  const hangars = [
    [255, 12],
    [335, 10],
    [415, 8],
  ];
  hangars.forEach(([x, h], i) => {
    building(x, -585, 60, 50, h, 0, { kind: 'roof', id: 'hangar', name: `Toit du hangar ${i + 1}` });
    B.box({ x, z: -609.6, w: 44, h: h * 0.8, d: 1, mat: M.white, collide: false });
    if (i < 2) kicker(x + 27, -585, 'E', { y: h, w: 12, L: 6, h: 1.2 });
  });
  stars.push([335, 11.6, -585]);
  B.wedge({ x: 465, z: -585, w: 14, L: 40, h: 8, rot: DIRS.W, mat: M.ramp });
  // Tour de contrôle
  B.box({ x: -300, z: -585, w: 10, d: 10, h: 32, mat: M.concreteSolid, mapColor: '#777' });
  B.box({ x: -300, z: -585, y: 32, w: 16, d: 16, h: 6, mat: M.glass, tag: { kind: 'roof', id: 'tower', name: 'Tour de contrôle' } });
  B.box({ x: -300, z: -585, y: 38, w: 17, d: 17, h: 0.8, mat: M.roof, tag: { kind: 'roof', id: 'tower', name: 'Tour de contrôle' } });

  // Avions
  function airplane(x, z, rot) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 34, 16).rotateX(Math.PI / 2), M.white);
    body.position.y = 3.6;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(2.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2), M.white);
    nose.position.set(0, 3.6, -17);
    const tailc = new THREE.Mesh(new THREE.ConeGeometry(2.3, 7, 16).rotateX(Math.PI / 2), M.white);
    tailc.position.set(0, 3.6, 20.5);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(34, 0.5, 6), M.white);
    wing.position.set(0, 2.6, 1);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 5), new THREE.MeshLambertMaterial({ color: '#1f4fd1' }));
    fin.position.set(0, 8, 20);
    const stab = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 3), M.white);
    stab.position.set(0, 4.5, 21);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(2.33, 2.33, 30, 16, 1, true, -0.3, 0.6).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#1f4fd1', side: THREE.DoubleSide }));
    stripe.position.y = 3.6;
    stripe.rotation.z = Math.PI / 2;
    g.add(body, nose, tailc, wing, fin, stab, stripe);
    for (const s of [-8, 8]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 4, 12).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#9aa0a8' }));
      eng.position.set(s, 1.6, -1);
      g.add(eng);
    }
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    scene.add(g);
    const tag = { kind: 'roof', id: 'plane', name: "Sur l'avion" };
    const b = new CANNON.Body({ mass: 0, material: groundMat });
    b.addShape(new CANNON.Box(new CANNON.Vec3(2.2, 2.2, 19)), new CANNON.Vec3(0, 3.6, 1));
    b.addShape(new CANNON.Box(new CANNON.Vec3(17, 0.3, 3)), new CANNON.Vec3(0, 2.6, 1));
    b.addShape(new CANNON.Box(new CANNON.Vec3(0.3, 3.5, 2.5)), new CANNON.Vec3(0, 8, 20));
    b.position.set(x, 0, z);
    b.quaternion.setFromEuler(0, rot, 0);
    b.userData = tag;
    world.addBody(b);
    B.map.push({ t: 'rect', x, z, w: 6, d: 40, rot, c: '#ffffff' });
    B.map.push({ t: 'rect', x, z, w: 34, d: 6, rot, c: '#ffffff' });
  }
  airplane(-430, -650, Math.PI / 2);
  B.wedge({ x: -394, z: -650, w: 12, L: 18, h: 5, rot: DIRS.W, mat: M.rampRed });
  landingRamp({ x: -489, z: -650, w: 12, L: 18, h: 5, dir: 'E', mat: M.rampRed });
  stars.push([-430, 13, -650]);
  airplane(-200, -660, 0);
  airplane(560, -650, Math.PI);
  // Sauts sur la piste (dans le sens est)
  B.wedge({ x: -300, z: -820, w: 16, L: 24, h: 4, rot: DIRS.E, mat: M.ramp });
  landingRamp({ x: -222, z: -820, w: 16, L: 24, h: 4, dir: 'W', mat: M.ramp });
  B.wedge({ x: 20, z: -820, w: 20, L: 40, h: 8, rot: DIRS.E, mat: M.ramp });
  landingRamp({ x: 140, z: -820, w: 20, L: 40, h: 8, dir: 'W', mat: M.ramp });
  B.wedge({ x: 400, z: -820, w: 24, L: 70, h: 16, rot: DIRS.E, mat: M.rampRed });
  stars.push([95, 17, -820], [560, 30, -820]);
  // Parc à conteneurs
  {
    const cols = ['#c0392b', '#2980b9', '#27ae60', '#f39c12', '#8e44ad', '#16a085'];
    const cMats = cols.map((c) => std({ color: c, roughness: 0.6, metalness: 0.4 }));
    const tag = { kind: 'roof', id: 'container', name: 'Conteneurs' };
    for (let k = 0; k < 6; k++) {
      const x = 240 + k * 2.6;
      B.box({ x, z: -890, w: 2.5, h: 2.6, d: 12, mat: cMats[k % 6], tag, mapColor: cols[k % 6] });
      B.box({ x, z: -890, y: 2.6, w: 2.5, h: 2.6, d: 12, mat: cMats[(k + 2) % 6], tag });
    }
    B.wedge({ x: 222.5, z: -890, w: 10, L: 20, h: 5.2, rot: DIRS.E, mat: M.ramp });
    kicker(250.5, -890, 'E', { y: 5.2, w: 8, L: 5, h: 1 });
    for (let k = 0; k < 6; k++) {
      const x = 285 + k * 2.6;
      B.box({ x, z: -890, w: 2.5, h: 2.6, d: 12, mat: cMats[(k + 3) % 6], tag, mapColor: cols[(k + 3) % 6] });
      B.box({ x, z: -890, y: 2.6, w: 2.5, h: 2.6, d: 12, mat: cMats[(k + 1) % 6], tag });
      B.box({ x, z: -890, y: 5.2, w: 2.5, h: 2.6, d: 12, mat: cMats[(k + 4) % 6], tag });
    }
    stars.push([292, 9.5, -890]);
  }

  // ancien emplacement du bol (gardé pour les tirages au sort : le reste de la carte ne bouge pas)
  const BOWL = { x: -380, z: -960, R: 28, H: 11, L: 40 };
  // --- GRAND BOL (à l'ouest de l'aéroport) : creusé dans le sol, 100 m de large, physique normale ---
  B.radial({
    x: DUG.x,
    z: DUG.z,
    R: DUG.R + 1,
    top: 0.2,
    bottom: DUG.H,
    // creusé : rebord au niveau du sol, paroi raide qui s'adoucit vers le fond plat (20 m plus bas)
    prof: (d) => (d <= DUG.R ? DUG.H * Math.pow(d / DUG.R, DUG.P) - DUG.H : 0),
    mat: M.rampBlue,
    es: 0.8,
    seg: 240,
    tag: { kind: 'bowl' },
    mapColor: '#7fb8ff',
  });
  extraStars.push([DUG.x, -DUG.H + 3, DUG.z], [DUG.x + DUG.R + 4, 9, DUG.z]);

  // (tirages au sort de l'ancien champ de tremplins conservés : le reste de la carte ne bouge pas)
  for (let row = 0; row < 2; row++) {
    for (let k = 0; k < 21; k++) {
      const x = -630 + k * 26 + (row ? 13 : 0);
      const z = row ? -900 : -876;
      if (Math.hypot(x - BOWL.x, z - BOWL.z) < BOWL.R + BOWL.L + 12) continue;
      rnd();
      rnd();
      rnd();
    }
  }
  // --- Aéroport, partie sud (sous la piste) : une dizaine de tremplins espacés, tailles variées ---
  B.wedge({ x: -600, z: -880, w: 12, L: 18, h: 3.5, rot: DIRS.E, mat: M.rampRed }); // grand, vers l'est
  B.wedge({ x: -520, z: -880, w: 8, L: 10, h: 1.8, rot: DIRS.W, mat: M.ramp }); // petit, vers l'ouest
  B.rollRamp({ x: -250, z: -880, w: 8, L: 14, h: 2.6, rot: DIRS.E, side: 'left', mat: M.rampRed }); // tonneau (gauche)
  B.wedge({ x: -170, z: -882, w: 10, L: 16, h: 3, rot: DIRS.N, mat: M.ramp }); // vers la piste
  B.wedge({ x: -75, z: -880, w: 10, L: 14, h: 2.8, rot: DIRS.E, mat: M.rampRed }); // saut au-dessus du trou…
  landingRamp({ x: -5, z: -880, w: 10, L: 14, h: 2.8, dir: 'W', mat: M.rampRed }); // …et réception
  B.wedge({ x: 90, z: -880, w: 7, L: 8, h: 1.4, rot: DIRS.W, mat: M.ramp }); // petit
  B.rollRamp({ x: 165, z: -880, w: 8, L: 14, h: 2.6, rot: DIRS.W, side: 'right', mat: M.rampRed }); // tonneau (droite)
  // --- Aéroport, partie nord (devant le terminal) : deux tremplins tonneau, un dans chaque sens ---
  B.rollRamp({ x: -120, z: -688, w: 8, L: 14, h: 2.6, rot: DIRS.E, side: 'right', mat: M.rampRed });
  B.rollRamp({ x: 150, z: -688, w: 8, L: 14, h: 2.6, rot: DIRS.W, side: 'left', mat: M.rampRed });

  // --- Aéroport : grands tremplins rouges qui envoient vers les toits ---
  hangars.forEach(([x, h]) => B.wedge({ x, z: -640, w: 14, L: 24, h: Math.max(6, h - 3), rot: DIRS.N, mat: M.rampRed }));
  for (const x of [-60, 60]) B.wedge({ x, z: -652, w: 14, L: 26, h: 9, rot: DIRS.N, mat: M.rampRed });
  B.wedge({ x: -300, z: -625, w: 12, L: 20, h: 6, rot: DIRS.N, mat: M.rampRed }); // vers la tour de contrôle (pour les plus fous)

  // ---------------- STUNT PARK ----------------
  B.ground({ x: 750, z: 0, w: 360, d: 360, mat: M.concrete, y: 0.03, mapColor: '#b8bab8' });
  // Méga tremplin : montée -> plateforme 30 m -> descente -> kicker
  B.wedge({ x: 880, z: 110, w: 16, L: 120, h: 30, rot: DIRS.N, mat: M.rampRed });
  B.box({ x: 880, z: 40, w: 16, d: 20, h: 30, mat: M.concreteSolid, tag: { kind: 'roof', id: 'megatower', name: 'Sommet du méga tremplin' }, mapColor: '#666' });
  B.wedge({ x: 880, z: 0, w: 16, L: 60, h: 30, rot: DIRS.S, mat: M.rampRed });
  B.wedge({ x: 880, z: -50, w: 16, L: 20, h: 7, rot: DIRS.N, mat: M.ramp });
  stars.push([880, 31.6, 40], [880, 40, -140]);
  // Saut au-dessus des bus
  B.wedge({ x: 650, z: 140, w: 12, L: 20, h: 4, rot: DIRS.N, mat: M.ramp });
  {
    const busMat = std({ color: '#f2c200', roughness: 0.4, metalness: 0.2 });
    for (let k = 0; k < 6; k++) B.box({ x: 650, z: 118 - k * 3.2, w: 12, d: 2.8, h: 3.4, mat: busMat, tag: { kind: 'roof', id: 'bus', name: 'Toit des bus' }, mapColor: '#f2c200' });
  }
  landingRamp({ x: 650, z: 70, w: 12, L: 20, h: 4, dir: 'S', mat: M.ramp });
  // Saut sur un bâtiment
  B.wedge({ x: 760, z: 155, w: 14, L: 30, h: 8, rot: DIRS.N, mat: M.rampBlue });
  building(760, 110, 22, 40, 7, 4, { kind: 'roof', id: 'stuntbuilding', name: 'Bâtiment du Stunt Park' });
  kicker(760, 93, 'N', { y: 7, w: 10, L: 6, h: 1.3 });
  stars.push([760, 8.6, 110]);
  // Table pyramide
  B.box({ x: 760, z: -80, w: 18, d: 18, h: 4, mat: M.concreteSolid, tag: { kind: 'roof', id: 'table', name: 'Table' }, mapColor: '#888' });
  B.wedge({ x: 760, z: -63, w: 18, L: 16, h: 4, rot: DIRS.N, mat: M.ramp });
  B.wedge({ x: 760, z: -97, w: 18, L: 16, h: 4, rot: DIRS.S, mat: M.ramp });
  B.wedge({ x: 743, z: -80, w: 18, L: 16, h: 4, rot: DIRS.E, mat: M.ramp });
  B.wedge({ x: 777, z: -80, w: 18, L: 16, h: 4, rot: DIRS.W, mat: M.ramp });
  // Champ de kickers
  {
    const dirs = ['N', 'E', 'S', 'W'];
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) {
        const size = (a + b) % 3;
        const h = [1.5, 2.8, 4.5][size];
        const L = [7, 12, 18][size];
        kicker(605 + a * 34, -160 + b * 34, dirs[(a + b) % 4], { w: 8, L, h, mat: size === 2 ? M.rampRed : M.ramp });
      }
    }
  }
  // Quarter pipes (bord ouest)
  for (const z of [-30, 0, 30]) B.wedge({ x: 576, z, w: 12, L: 7, h: 6, rot: DIRS.W, mat: M.rampBlue });
  // Tremplins en vis-à-vis (saut par-dessus un trou)
  B.wedge({ x: 700, z: -5, w: 10, L: 16, h: 4, rot: DIRS.E, mat: M.ramp });
  landingRamp({ x: 800, z: -5, w: 10, L: 16, h: 4, dir: 'W', mat: M.ramp });
  stars.push([750, 12, -5]);

  // ---------------- CHAMP DE TERRE ----------------
  B.ground({ x: -750, z: 0, w: 360, d: 360, mat: M.dirt, y: 0.03, mapColor: '#8a5a33' });
  // sections rythmiques
  for (let row = 0; row < 4; row++) {
    const z = -140 + row * 30;
    for (let k = 0; k < 8; k++) B.bump({ x: -900 + k * 17, z, r: 6.5, h: 1.6 + (row % 2) * 0.6, mat: M.dirtSolid });
  }
  // dunes
  const dunes = [
    [-660, -120, 30, 8], [-640, 60, 26, 6], [-820, 90, 34, 9], [-700, 140, 20, 5], [-860, -30, 18, 4],
  ];
  for (const [x, z, r, h] of dunes) B.bump({ x, z, r, h, mat: M.dirtSolid, mapColor: '#6f4524' });
  stars.push([-820, 11, 90], [-660, 10, -120]);
  // grosses bosses de terre aléatoires
  for (let k = 0; k < 40; k++) {
    const x = R(-920, -580);
    const z = R(-170, 170);
    if (Math.abs(z) < 12) continue;
    B.bump({ x, z, r: R(3, 9), h: R(0.6, 2.6), mat: M.dirtSolid });
  }
  // tremplins de terre
  B.wedge({ x: -620, z: 0, w: 10, L: 16, h: 4.5, rot: DIRS.W, mat: M.dirtSolid, mapColor: '#6f4524' });
  landingRamp({ x: -700, z: 0, w: 10, L: 16, h: 4.5, dir: 'E', mat: M.dirtSolid });
  B.wedge({ x: -780, z: 0, w: 12, L: 24, h: 7, rot: DIRS.W, mat: M.dirtSolid, mapColor: '#6f4524' });
  landingRamp({ x: -890, z: 0, w: 12, L: 24, h: 7, dir: 'E', mat: M.dirtSolid });
  stars.push([-840, 16, 0]);

  // ---------------- COLLINES ----------------
  const hills = [
    [-220, 760, 70, 14], [-60, 880, 90, 22], [150, 760, 60, 12], [240, 900, 70, 16], [-250, 940, 50, 10], [60, 700, 30, 5],
  ];
  for (const [x, z, r, h] of hills) B.hill({ x, z, r, h, mat: M.hill, mapColor: '#3d7d2a' });
  stars.push([-60, 24, 880], [240, 18, 900], [-220, 16, 760]);
  kicker(-130, 690, 'W', { w: 10, L: 14, h: 3.5 });
  kicker(140, 660, 'E', { w: 10, L: 14, h: 3.5 });
  kicker(60, 975, 'E', { w: 10, L: 16, h: 4.5, mat: M.rampRed });

  // ---------------- CAMPAGNE : bosses + arbres ----------------
  const inZone = (x, z, m = 10) =>
    ZONES.some((zn) => x > zn.x0 - m && x < zn.x1 + m && z > zn.z0 - m && z < zn.z1 + m);
  const nearRing = (x, z, m) => {
    const ax = Math.abs(x);
    const az = Math.abs(z);
    if (ax > 650 && az > 650) return Math.abs(Math.hypot(ax - 650, az - 650) - 400) < m; // virage arrondi
    return Math.abs(ax - 1050) < m || Math.abs(az - 1050) < m;
  };
  const nearRoad = (x, z) => Math.abs(z) < 16 || Math.abs(x) < 16 || nearRing(x, z, 26);
  for (let k = 0; k < 140; k++) {
    const x = R(-1120, 1120);
    const z = R(-1120, 1120);
    const r = R(6, 22);
    if (inZone(x, z, r + 5) || nearRoad(x, z)) continue;
    if (nearRing(x, z, r + 24) || Math.abs(x) < r + 12 || Math.abs(z) < r + 12) continue;
    const h = R(0.8, Math.min(5, r * 0.22));
    if (raceLinkDist(x, z) < r + 14) continue; // route de campagne de la course : dégagée (même tirage au sort)
    B.hill({ x, z, r, h, mat: M.hill });
  }
  // Arbres (instancés)
  const treePos = [];
  const treeOk = (x, z) =>
    !(inZone(x, z, 6) || nearRoad(x, z) || Math.abs(x) > 1140 || Math.abs(z) > 1140);
  for (let k = 0; k < 1200 && treePos.length < 450; k++) {
    const x = R(-1130, 1130);
    const z = R(-1130, 1130);
    if (!treeOk(x, z)) continue;
    treePos.push([x, z, R(0.8, 1.3)]);
  }
  // bosquets / forêts
  for (let f = 0; f < 22; f++) {
    const fx = R(-1100, 1100);
    const fz = R(-1100, 1100);
    const pine = rnd() < 0.45;
    const n = 12 + Math.floor(rnd() * 20);
    for (let k = 0; k < n; k++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * 40;
      const x = fx + Math.cos(a) * d;
      const z = fz + Math.sin(a) * d;
      if (!treeOk(x, z)) continue;
      treePos.push([x, z, R(0.85, 1.35), pine ? 3 + (k % 2) : k % 3]);
    }
  }
  // bosses de terre dans l'herbe (avec tache de terre autour)
  const dirtMound = (x, z, r, h) => {
    if (raceLinkDist(x, z) < r * 1.6 + 12) {
      rnd(); // même tirage au sort que la tache de terre (le reste de la carte ne bouge pas)
      return;
    }
    B.bump({ x, z, r, h, mat: M.dirtSolid, mapColor: '#7a5233' });
    const g = new THREE.PlaneGeometry(r * 3.2, r * 3.2).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    const patch = new THREE.Mesh(g, M.dirtPatch);
    patch.position.set(x, 0.04, z);
    patch.rotation.y = rnd() * Math.PI;
    patch.receiveShadow = true;
    patch.renderOrder = 1;
    // UV : terre à l'échelle (6 m), masque sur toute la tache (canal 1)
    g.setAttribute('uv1', uv.clone());
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * r * 3.2) / 6, (uv.getY(i) * r * 3.2) / 6);
    scene.add(patch);
  };
  for (let k = 0, made = 0; k < 400 && made < 90; k++) {
    const x = R(-1110, 1110);
    const z = R(-1110, 1110);
    const r = R(4, 11);
    if (inZone(x, z, r + 8) || !treeOk(x, z)) continue;
    if (nearRing(x, z, r + 26) || Math.abs(x) < r + 14 || Math.abs(z) < r + 14) continue;
    if (treePos.some(([tx, tz]) => (tx - x) ** 2 + (tz - z) ** 2 < (r + 4) ** 2)) continue;
    // parfois une série de bosses (rythmique)
    if (rnd() < 0.3) {
      const a = rnd() * Math.PI;
      for (let j = 0; j < 4; j++) dirtMound(x + Math.cos(a) * j * r * 1.9, z + Math.sin(a) * j * r * 1.9, r * 0.7, R(0.8, 1.6));
    } else dirtMound(x, z, r, R(0.9, Math.min(3.2, r * 0.3)));
    made++;
  }
  // quelques bosses de terre dans le parc et les collines
  for (const [x, z, r, h] of [[-50, 10, 5, 1.1], [50, -10, 5, 1.2], [10, 52, 4, 0.9], [-12, -52, 4, 0.9]]) dirtMound(x, z, r, h);
  for (const [x, z, r, h] of [[-120, 820, 9, 2.4], [100, 840, 8, 2], [20, 950, 10, 2.8], [-300, 700, 7, 1.8], [300, 700, 8, 2.2]]) dirtMound(x, z, r, h);
  // arbres du parc
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    treePos.push([Math.cos(a) * 58, Math.sin(a) * 58, 0.8]);
  }
  // pas d'arbre à moitié enterré dans une colline (tronc caché qui bloquait la voiture)
  const hl = B.hills || [];
  for (let k = treePos.length - 1; k >= 0; k--) {
    const [tx, tz] = treePos[k];
    if (hl.some((hh) => Math.hypot(tx - hh.x, tz - hh.z) < hh.r * 0.85 && hh.h > 0.8)) treePos.splice(k, 1);
  }
  // routes de campagne de la course : les arbres trop près sont décalés sur le côté (même nombre d'arbres)
  for (const t of treePos) {
    const d = raceLinkDist(t[0], t[1]);
    if (d < 14) {
      // premier emplacement libre à côté (hors de la route, des zones et des autres routes)
      for (const off of [20, -20, 26, -26, 32, -32, 40, -40]) {
        const cand = [[t[0] + off, t[1]], [t[0], t[1] + off]].find(([x, z]) => raceLinkDist(x, z) >= 16 && treeOk(x, z));
        if (cand) {
          t[0] = cand[0];
          t[1] = cand[1];
          break;
        }
      }
    }
  }
  // collisions des troncs
  for (const [x, z, sc] of treePos) {
    const b = new CANNON.Body({ mass: 0, material: groundMat });
    b.addShape(new CANNON.Box(new CANNON.Vec3(0.45 * sc, 3, 0.45 * sc)));
    b.position.set(x, 3, z);
    b.userData = { kind: 'tree' };
    world.addBody(b);
  }
  placeTrees(scene, treePos, rnd);
  B.trees = treePos;

  // Montagnes (moins nombreuses, en relief, avec roche et neige)
  buildMountains(scene, rnd, [
    { x: -1650, z: -1350, r: 520, h: 420 },
    { x: -400, z: -1800, r: 480, h: 330, sx: 1.3 },
    { x: 700, z: -1750, r: 520, h: 460 },
    { x: 1750, z: -900, r: 450, h: 300 },
    { x: 1800, z: 600, r: 420, h: 260, snow: 0.8 },
    { x: 1500, z: 1600, r: 520, h: 380 },
    { x: 300, z: 1850, r: 460, h: 320, sx: 1.4 },
    { x: -1200, z: 1700, r: 520, h: 440 },
    { x: -1850, z: 400, r: 480, h: 300, snow: 0.75 },
    { x: -1800, z: -500, r: 380, h: 220, snow: 0.9 },
  ]);

  const isGrass = (x, z) => {
    if (Math.abs(x) < 61 && Math.abs(z) < 61) return true; // parc
    if (Math.abs(x) > 1140 || Math.abs(z) > 1140) return false;
    if (nearRoad(x, z)) return false;
    if (raceLinkDist(x, z) < 10) return false; // routes de la course
    return !ZONES.some((zn) => zn.id !== 'hills' && zn.id !== 'park' && x > zn.x0 - 2 && x < zn.x1 + 2 && z > zn.z0 - 2 && z < zn.z1 + 2);
  };
  stars.push(...extraStars);
  return { builder: B, stars, map: B.map, trees: B.trees, isGrass, bowl: DUG };
}
