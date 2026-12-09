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
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
