// Outils pour construire le monde : chaque élément = mesh Three.js + corps physique cannon-es.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// UV planaires en coordonnées "monde" (1 unité de texture = scale mètres)
export function planarUV(geo, scale = 4) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position;
  g.computeVertexNormals();
  const nor = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 3) {
    // normale de la face (moyenne)
    const nx = Math.abs(nor.getX(i) + nor.getX(i + 1) + nor.getX(i + 2));
    const ny = Math.abs(nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2));
    const nz = Math.abs(nor.getZ(i) + nor.getZ(i + 1) + nor.getZ(i + 2));
    for (let k = 0; k < 3; k++) {
      const x = pos.getX(i + k);
      const y = pos.getY(i + k);
      const z = pos.getZ(i + k);
      let u;
      let v;
      if (ny >= nx && ny >= nz) {
        u = x;
        v = z;
      } else if (nx >= nz) {
        u = z;
        v = y;
      } else {
        u = x;
        v = y;
      }
      uv[(i + k) * 2] = u / scale;
      uv[(i + k) * 2 + 1] = v / scale;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export const DIRS = { N: 0, S: Math.PI, E: -Math.PI / 2, W: Math.PI / 2 };

export class Builder {
  constructor(scene, world, groundMat) {
    this.scene = scene;
    this.world = world;
    this.groundMat = groundMat;
    this.map = []; // éléments pour la minicarte
    this.static = new THREE.Group();
    scene.add(this.static);
    this.bodies = [];
  }

  addBody(shape, x, y, z, rot, tag, offset) {
    const body = new CANNON.Body({ mass: 0, material: this.groundMat });
    body.addShape(shape, offset);
    body.position.set(x, y, z);
    if (rot) body.quaternion.setFromEuler(0, rot, 0);
    body.userData = tag || { kind: 'static' };
    this.world.addBody(body);
    this.bodies.push(body);
    return body;
  }

  mesh(geo, mat, x, y, z, rot = 0, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = rot;
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    this.static.add(m);
    return m;
  }

  // Boîte posée sur y (base), centrée en x/z
  box({ x, z, y = 0, w, h, d, rot = 0, mat, tag, collide = true, shadow = true, uvScale = 4, mapColor }) {
    const geo = planarUV(new THREE.BoxGeometry(w, h, d).translate(0, h / 2 + y, 0), uvScale);
    geo.translate(0, -y, 0);
    const m = this.mesh(geo, mat, x, y, z, rot, shadow);
    let body = null;
    if (collide) {
      body = this.addBody(new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)), x, y, z, rot, tag, new CANNON.Vec3(0, h / 2, 0));
    }
    if (mapColor) this.map.push({ t: 'rect', x, z, w, d, rot, c: mapColor, h: y + h });
    return { mesh: m, body };
  }

  // Tremplin en coin : monte de 0 à h sur la longueur L, dans la direction "rot" (DIRS)
  wedge({ x, z, y = 0, w, L, h, rot = 0, mat, tag, mapColor = '#f2a100' }) {
    const hw = w / 2;
    const hl = L / 2;
    const V = [
      [-hw, 0, hl],
      [hw, 0, hl],
      [hw, 0, -hl],
      [-hw, 0, -hl],
      [-hw, h, -hl],
      [hw, h, -hl],
    ];
    const F = [
      [0, 3, 2, 1],
      [3, 4, 5, 2],
      [0, 1, 5, 4],
      [0, 4, 3],
      [1, 2, 5],
    ];
    const tri = [];
    for (const f of F) {
      for (let i = 1; i < f.length - 1; i++) tri.push(V[f[0]], V[f[i]], V[f[i + 1]]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri.flat()), 3));
    const g2 = planarUV(geo, 4);
    const m = this.mesh(g2, mat, x, y, z, rot, true);
    const shape = new CANNON.ConvexPolyhedron({
      vertices: V.map((v) => new CANNON.Vec3(v[0], v[1], v[2])),
      faces: F,
    });
    const body = this.addBody(shape, x, y, z, rot, tag || { kind: 'ramp' });
    this.map.push({ t: 'rect', x, z, w, d: L, rot, c: mapColor, h: y + h });
    return { mesh: m, body };
  }

  // Colline lisse : profil en cosinus qui rejoint le sol en douceur (pente nulle au pied, pas de marche
  // sur laquelle la voiture pouvait se coincer) ; collision exacte par champ de hauteurs.
  hill({ x, z, r, h, mat, y = 0, mapColor = null }) {
    const prof = (d) => (d >= r ? 0 : h * 0.5 * (1 + Math.cos((Math.PI * d) / r)));
    // physique
    const n = Math.max(9, Math.min(65, Math.ceil((2 * r) / Math.max(0.5, r / 14)) + 1));
    const es = (2 * r) / (n - 1);
    const data = [];
    for (let i = 0; i < n; i++) {
      const row = [];
      for (let j = 0; j < n; j++) row.push(prof(Math.hypot(-r + i * es, r - j * es)));
      data.push(row);
    }
    const body = new CANNON.Body({ mass: 0, material: this.groundMat });
    const hf = new CANNON.Heightfield(data, { elementSize: es });
    // cannon-es donne une boîte englobante infinie aux champs de hauteurs : toutes les collines étaient
    // testées partout, à chaque pas de physique. On fournit la vraie boîte (orientation fixe).
    hf.calculateWorldAABB = (pos, quat, min, max) => {
      min.set(pos.x, pos.y - 1, pos.z - 2 * r);
      max.set(pos.x + 2 * r, pos.y + h + 1, pos.z);
    };
    body.addShape(hf);
    body.position.set(x - r, y, z + r);
    body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    body.userData = { kind: 'bump' };
    this.world.addBody(body);
    this.bodies.push(body);
    // visuel (un peu sous le sol au pied pour éviter le scintillement avec l'herbe)
    const seg = Math.max(16, Math.min(80, Math.round(r * 1.6)));
    const geo = new THREE.PlaneGeometry(2 * r, 2 * r, seg, seg).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const d = Math.hypot(pos.getX(k), pos.getZ(k));
      pos.setY(k, d >= r ? -0.3 : prof(d) - 0.04);
    }
    const g = planarUV(geo, 4);
    // normales lisses calculées sur le profil (sinon facettes visibles)
    const gp = g.attributes.position;
    const gn = g.attributes.normal;
    for (let k = 0; k < gp.count; k++) {
      const px = gp.getX(k);
      const pz = gp.getZ(k);
      const d = Math.hypot(px, pz);
      const dd = d >= r || d < 1e-4 ? 0 : (-h * 0.5 * Math.PI * Math.sin((Math.PI * d) / r)) / r;
      const nx = -dd * (px / (d || 1));
      const nz = -dd * (pz / (d || 1));
      const l = Math.hypot(nx, 1, nz);
      gn.setXYZ(k, nx / l, 1 / l, nz / l);
    }
    const m = this.mesh(g, mat, x, y, z, 0, false);
    m.receiveShadow = true;
    this.hills = this.hills || [];
    this.hills.push({ x, z, r, h });
    if (mapColor) this.map.push({ t: 'circle', x, z, r, c: mapColor });
    return m;
  }

  // Surface de révolution quelconque (profil prof(d) pour d de 0 à R) : collision par champ de hauteurs,
  // visuel lissé. Sert au grand bol de l'aéroport.
  radial({ x, z, R, top, bottom = 0, prof, mat, y = 0, es = 1, seg = 120, tag = { kind: 'ramp' }, mapColor = null }) {
    const n = Math.ceil((2 * R) / es) + 1;
    const e = (2 * R) / (n - 1);
    const data = [];
    for (let i = 0; i < n; i++) {
      const row = [];
      for (let j = 0; j < n; j++) {
        const d = Math.hypot(-R + i * e, R - j * e);
        row.push(d >= R ? 0 : prof(d));
      }
      data.push(row);
    }
    const body = new CANNON.Body({ mass: 0, material: this.groundMat });
    const hf = new CANNON.Heightfield(data, { elementSize: e });
    hf.calculateWorldAABB = (pos, quat, min, max) => {
      min.set(pos.x, pos.y - bottom - 1, pos.z - 2 * R);
      max.set(pos.x + 2 * R, pos.y + top + 1, pos.z);
    };
    body.addShape(hf);
    body.position.set(x - R, y, z + R);
    body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    body.userData = tag;
    this.world.addBody(body);
    this.bodies.push(body);
    const geo = new THREE.PlaneGeometry(2 * R, 2 * R, seg, seg).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const hAt = (d) => (d >= R ? -0.3 : prof(d) - 0.04);
    for (let k = 0; k < pos.count; k++) pos.setY(k, hAt(Math.hypot(pos.getX(k), pos.getZ(k))));
    const g = planarUV(geo, 4);
    const gp = g.attributes.position;
    const gn = g.attributes.normal;
    for (let k = 0; k < gp.count; k++) {
      const px = gp.getX(k);
      const pz = gp.getZ(k);
      const d = Math.hypot(px, pz);
      const dd = d >= R || d < 1e-3 ? 0 : (prof(Math.min(R, d + 0.05)) - prof(Math.max(0, d - 0.05))) / 0.1;
      const nx = -dd * (px / (d || 1));
      const nz = -dd * (pz / (d || 1));
      const l = Math.hypot(nx, 1, nz);
      gn.setXYZ(k, nx / l, 1 / l, nz / l);
    }
    const m = this.mesh(g, mat, x, y, z, 0, true);
    m.receiveShadow = true;
    if (mapColor) this.map.push({ t: 'circle', x, z, r: R, c: mapColor });
    return m;
  }

  // Tremplin « tonneau » : on roule dessus dans la direction rot, seul un côté monte (side = 'left' ou 'right')
  // -> les roues de ce côté décollent avant les autres et la voiture part en tonneau.
  rollRamp({ x, z, y = 0, w, L, h, rot = 0, side = 'left', mat, tag, mapColor = '#ff5a5a' }) {
    const hw = w / 2;
    const hl = L / 2;
    const sx = side === 'left' ? 1 : -1;
    const V = [
      [-hw * sx, 0, hl],
      [hw * sx, 0, hl],
      [hw * sx, 0, -hl],
      [-hw * sx, 0, -hl],
      [-hw * sx, h, -hl],
    ];
    let F = [
      [0, 3, 2, 1], // dessous
      [3, 4, 2], // arrière
      [0, 4, 3], // côté haut
      [0, 1, 4], // surface (avant)
      [1, 2, 4], // surface (côté bas)
    ];
    if (sx < 0) F = F.map((f) => f.slice().reverse()); // miroir : on garde les faces tournées vers l'extérieur
    const tri = [];
    for (const f of F) for (let i = 1; i < f.length - 1; i++) tri.push(V[f[0]], V[f[i]], V[f[i + 1]]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri.flat()), 3));
    const m = this.mesh(planarUV(geo, 4), mat, x, y, z, rot, true);
    const shape = new CANNON.ConvexPolyhedron({ vertices: V.map((v) => new CANNON.Vec3(v[0], v[1], v[2])), faces: F });
    const body = this.addBody(shape, x, y, z, rot, tag || { kind: 'ramp' });
    this.map.push({ t: 'rect', x, z, w, d: L, rot, c: mapColor, h: y + h });
    return { mesh: m, body };
  }

  // Route en arc de cercle (virage) : centre (cx, cz), rayon r de l'axe, angles a0 -> a1 (radians)
  arcRoad(cx, cz, r, a0, a1, width, mat, y = 0.06) {
    const n = Math.max(8, Math.ceil((Math.abs(a1 - a0) * r) / 5));
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      const c = Math.cos(a);
      const s = Math.sin(a);
      for (const k of [0, 1]) {
        const rr = r + (k ? width / 2 : -width / 2);
        pos.push(cx + rr * c, y, cz + rr * s);
        uv.push(k, (r * Math.abs(a - a0)) / 14);
      }
      if (i < n) {
        const q = i * 2;
        idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geo.setIndex(idx);
    const m = this.mesh(geo, mat, 0, 0, 0, 0, false);
    m.material = mat.clone(); // (copie : on ne touche pas au matériau des autres routes)
    m.material.side = THREE.DoubleSide;
    m.castShadow = false;
    // minicarte : petits rectangles le long de l'arc
    const steps = Math.max(4, Math.ceil(n / 3));
    for (let i = 0; i < steps; i++) {
      const aa = a0 + ((a1 - a0) * (i + 0.5)) / steps;
      const len = (Math.abs(a1 - a0) * r) / steps + 2;
      const px = cx + r * Math.cos(aa);
      const pz = cz + r * Math.sin(aa);
      const tx = -Math.sin(aa);
      const tz = Math.cos(aa);
      this.map.push({ t: 'rect', x: px, z: pz, w: width, d: len, rot: Math.atan2(tx, tz), c: '#55585e', ground: true });
    }
    return m;
  }

  // Rangée de blocs (glissière, terre-plein) le long d'un arc
  arcWall(cx, cz, r, a0, a1, h, thick, mat) {
    const n = Math.max(6, Math.ceil((Math.abs(a1 - a0) * r) / 8));
    for (let i = 0; i < n; i++) {
      const aa = a0 + ((a1 - a0) * (i + 0.5)) / n;
      const len = (Math.abs(a1 - a0) * r) / n + 0.3;
      const px = cx + r * Math.cos(aa);
      const pz = cz + r * Math.sin(aa);
      const tx = -Math.sin(aa);
      const tz = Math.cos(aa);
      this.box({ x: px, z: pz, w: len, h, d: thick, rot: Math.atan2(-tz, tx), mat, uvScale: 2 });
    }
  }

  // Bosse arrondie (calotte sphérique) de rayon au sol r et hauteur h
  bump({ x, z, r, h, mat, y = 0, mapColor = null }) {
    const R = (r * r + h * h) / (2 * h);
    const theta = Math.acos((R - h) / R);
    const seg = Math.max(16, Math.min(48, Math.round(r * 1.5)));
    const geo = planarUV(new THREE.SphereGeometry(R, seg, Math.max(6, Math.round(seg / 3)), 0, Math.PI * 2, 0, theta), 4);
    const m = this.mesh(geo, mat, x, y + h - R, z, 0, false);
    this.addBody(new CANNON.Sphere(R), x, y + h - R, z, 0, { kind: 'bump' });
    if (mapColor) this.map.push({ t: 'circle', x, z, r, c: mapColor });
    return m;
  }

  // Sol plat décoratif (pas de physique, le sol global gère les collisions)
  ground({ x, z, w, d, mat, y = 0.03, rot = 0, mapColor, uvScale = 8 }) {
    const geo = planarUV(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uvScale);
    const m = this.mesh(geo, mat, x, y, z, rot, false);
    m.castShadow = false;
    if (mapColor) this.map.push({ t: 'rect', x, z, w, d, rot, c: mapColor, ground: true });
    return m;
  }

  // Route droite entre deux points
  road(x1, z1, x2, z2, width, mat, y = 0.06) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const geo = new THREE.PlaneGeometry(width, len).rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (len / 14));
    const rot = Math.atan2(dx, dz);
    const m = this.mesh(geo, mat, (x1 + x2) / 2, y, (z1 + z2) / 2, rot, false);
    m.castShadow = false;
    this.map.push({ t: 'rect', x: (x1 + x2) / 2, z: (z1 + z2) / 2, w: width, d: len, rot, c: '#55585e', ground: true });
    return m;
  }
}
