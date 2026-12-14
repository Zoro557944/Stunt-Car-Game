// Optimisations d'affichage : regroupement des objets fixes du décor et arbres dessinés autour du joueur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const CELL = 320; // taille des blocs de regroupement (m) : garde un découpage pour le "frustum culling"

// Fusionne les maillages fixes (même matériau, mêmes réglages d'ombre, même bloc de carte) en un seul :
// passe de plusieurs centaines d'appels de dessin à quelques dizaines.
export function batchStatic(scene, skip) {
  scene.updateMatrixWorld(true);
  const groups = new Map();
  const victims = [];
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || skip.has(o)) return;
    if (Array.isArray(o.material) || !o.material || o.material.isShaderMaterial) return;
    if (!o.visible || o.morphTargetInfluences || o.userData.dynamic) return;
    let p = o.parent;
    while (p) {
      if (skip.has(p) || !p.visible) return;
      p = p.parent;
    }
    const geo = o.geometry;
    if (!geo.attributes.position) return;
    const attrs = Object.keys(geo.attributes).sort().join(',');
    const c = new THREE.Vector3();
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    c.copy(geo.boundingSphere.center).applyMatrix4(o.matrixWorld);
    // les grands objets (sol, montagnes) restent seuls
    if (geo.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > CELL) return;
    const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}|${attrs}|${Math.floor(c.x / CELL)},${Math.floor(c.z / CELL)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  let before = 0;
  let after = 0;
  for (const list of groups.values()) {
    before += list.length;
    if (list.length < 2) {
      after++;
      continue;
    }
    const geos = list.map((o) => {
      let g = o.geometry.clone();
      if (!g.index) {
        const n = g.attributes.position.count;
        g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(Array.from({ length: n }, (_, i) => i), 1) : Array.from({ length: n }, (_, i) => i));
      }
      g.applyMatrix4(o.matrixWorld);
      g.clearGroups();
      return g;
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) {
      after += list.length;
      continue;
    }
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    const m = new THREE.Mesh(merged, list[0].material);
    m.castShadow = list[0].castShadow;
    m.receiveShadow = list[0].receiveShadow;
    m.matrixAutoUpdate = false;
    m.name = 'batch';
    scene.add(m);
    victims.push(...list);
    after++;
  }
  for (const o of victims) o.removeFromParent();
  return { before, after };
}

// ---------- Arbres : instances proches seulement ----------
const sets = [];

export function registerTrees(mesh, colors) {
  const n = mesh.count;
  const mats = mesh.instanceMatrix.array.slice();
  const pos = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    pos[i * 2] = mats[i * 16 + 12];
    pos[i * 2 + 1] = mats[i * 16 + 14];
  }
  sets.push({ mesh, mats, cols: colors ? mesh.instanceColor.array.slice() : null, pos, n, shown: n });
}

let lastR = -1;
let lastX = 1e9;
let lastZ = 1e9;
// rayon infini = tous les arbres
export function cullTrees(px, pz, radius) {
  if (radius === lastR && Math.hypot(px - lastX, pz - lastZ) < radius * 0.08) return;
  lastR = radius;
  lastX = px;
  lastZ = pz;
  const r2 = radius * radius;
  for (const S of sets) {
    const { mesh, mats, cols, pos, n } = S;
    const dst = mesh.instanceMatrix.array;
    const dc = mesh.instanceColor && mesh.instanceColor.array;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const dx = pos[i * 2] - px;
      const dz = pos[i * 2 + 1] - pz;
      if (radius !== Infinity && dx * dx + dz * dz > r2) continue;
      dst.set(mats.subarray(i * 16, i * 16 + 16), k * 16);
      if (cols && dc) dc.set(cols.subarray(i * 3, i * 3 + 3), k * 3);
      k++;
    }
    mesh.count = k;
    S.shown = k;
    // les arbres affichés ont changé : la zone de dessin est recalculée (sinon le groupe d'arbres pouvait être
    // considéré hors écran et devenir invisible alors que les troncs bloquent toujours la voiture)
    mesh.boundingSphere = null;
    mesh.boundingBox = null;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}

// ---------- Physique : regroupement des collisions fixes ----------
// Chaque arbre, immeuble, tremplin… était un corps séparé (≈1400) : la détection de collisions les passait
// tous en revue à chaque pas. On les regroupe par zone de la carte et par type (même étiquette : toit,
// tremplin, arbre…), ce qui garde le comportement identique avec beaucoup moins de corps.
export function mergeStaticBodies(world, CANNON, cell = 120) {
  const groups = new Map();
  const keep = [];
  for (const b of world.bodies) {
    const s0 = b.shapes[0];
    const mergeable =
      b.mass === 0 &&
      b.shapes.length > 0 &&
      !b.shapes.some((s) => s.type === CANNON.Shape.types.PLANE || s.type === CANNON.Shape.types.HEIGHTFIELD || s.type === CANNON.Shape.types.TRIMESH) &&
      s0 &&
      Math.max(...b.shapes.map((s) => s.boundingSphereRadius)) < cell;
    if (!mergeable) {
      keep.push(b);
      continue;
    }
    const tag = b.userData ? JSON.stringify(b.userData) : '';
    const key = `${tag}|${b.material ? b.material.id : ''}|${Math.floor(b.position.x / cell)},${Math.floor(b.position.z / cell)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(b);
  }
  let before = world.bodies.length;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    // centre du groupe
    const c = new CANNON.Vec3();
    for (const b of list) c.vadd(b.position, c);
    c.scale(1 / list.length, c);
    const nb = new CANNON.Body({ mass: 0, material: list[0].material });
    nb.position.copy(c);
    nb.userData = list[0].userData;
    for (const b of list) {
      for (let i = 0; i < b.shapes.length; i++) {
        // position / orientation de la forme dans le monde -> relative au nouveau corps
        const wp = b.quaternion.vmult(b.shapeOffsets[i]).vadd(b.position);
        const wq = b.quaternion.mult(b.shapeOrientations[i]);
        nb.addShape(b.shapes[i], wp.vsub(c), wq);
      }
      world.removeBody(b);
    }
    world.addBody(nb);
  }
  return { before, after: world.bodies.length };
}
