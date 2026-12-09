// Modèles 3D réalistes (.glb) : modèle embarqué + modèles importés par le joueur (IndexedDB).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { WHEEL_R } from './cars.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

export function parseGLB(bytes) {
  const buf = bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return new Promise((resolve, reject) => loader.parse(buf, '', (g) => resolve(g.scene), reject));
}

// Axe principal (plus petite variance) d'un nuage de points : normale du plan du volant
function smallestAxis(points) {
  const c = new THREE.Vector3();
  for (const p of points) c.add(p);
  c.multiplyScalar(1 / points.length);
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of points) {
    const d = [p.x - c.x, p.y - c.y, p.z - c.z];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += d[i] * d[j];
  }
  const a = C.map((r) => r.slice());
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 60; it++) {
    let p = 0;
    let q = 1;
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (Math.abs(a[i][j]) > Math.abs(a[p][q])) {
      p = i;
      q = j;
    }
    if (Math.abs(a[p][q]) < 1e-12) break;
    const th = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
    const cs = Math.cos(th);
    const sn = Math.sin(th);
    for (let k = 0; k < 3; k++) {
      const akp = a[k][p];
      const akq = a[k][q];
      a[k][p] = cs * akp - sn * akq;
      a[k][q] = sn * akp + cs * akq;
    }
    for (let k = 0; k < 3; k++) {
      const apk = a[p][k];
      const aqk = a[q][k];
      a[p][k] = cs * apk - sn * aqk;
      a[q][k] = sn * apk + cs * aqk;
    }
    for (let k = 0; k < 3; k++) {
      const vkp = v[k][p];
      const vkq = v[k][q];
      v[k][p] = cs * vkp - sn * vkq;
      v[k][q] = sn * vkp + cs * vkq;
    }
  }
  const vals = [a[0][0], a[1][1], a[2][2]];
  const i = vals.indexOf(Math.min(...vals));
  return { center: c, axis: new THREE.Vector3(v[0][i], v[1][i], v[2][i]).normalize() };
}

function worldPoints(obj, step = 7) {
  const out = [];
  obj.updateWorldMatrix(true, true);
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      out.push(v.clone());
    }
  });
  return out;
}

// Prépare une copie du modèle de "Ferrano 4.5 Italia" (ex-Ferrari 458 de three.js, CC-BY vicent091036)
export function buildF458(template, def, color, aoTex) {
  const scene = template.clone(true);
  const root = new THREE.Group();
  root.add(scene);
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.65, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.2 });
  const details = new THREE.MeshStandardMaterial({ color: '#e6e8ec', metalness: 1, roughness: 0.35 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#202428', metalness: 0.3, roughness: 0.02, transparent: true, opacity: 0.35, depthWrite: false, envMapIntensity: 1.5 });
  const badge = new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: 1, roughness: 0.25 });
  const tailMats = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const mn = o.material && o.material.name;
    if (mn === 'Body_Color') o.material = paint;
    else if (mn === 'Glass_Gray') o.material = glass;
    else if (mn === 'Ferrari_Yellow') o.material = badge; // badges neutres (marque modifiée)
    else if (mn === 'Taillight_Glass') {
      o.material = o.material.clone();
      o.material.emissive = new THREE.Color('#ff1010');
      o.material.emissiveIntensity = 0.6;
      tailMats.push(o.material);
    } else if (mn === 'Leather_red') {
      o.material = o.material.clone();
    }
  });
  for (const n of ['rim_fl', 'rim_fr', 'rim_rr', 'rim_rl', 'trim']) {
    const o = scene.getObjectByName(n);
    if (o) o.traverse((m) => m.isMesh && (m.material = details));
  }
  if (def.id === '488') {
    // 4.8 Pista : bande centrale + aileron carbone
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.2), new THREE.MeshPhysicalMaterial({ color: '#202226', clearcoat: 1, roughness: 0.3 }));
    lip.position.set(0, 1.0, 2.15);
    lip.rotation.x = 0.3;
    scene.add(lip);
  }
  // recentrage sur les essieux
  scene.updateWorldMatrix(true, true);
  const names = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
  const wpos = names.map((n) => scene.getObjectByName(n).getWorldPosition(new THREE.Vector3()));
  const zc = (wpos[0].z + wpos[2].z) / 2;
  scene.position.set(0, WHEEL_R - wpos[0].y, -zc);
  scene.updateWorldMatrix(true, true);
  root.updateWorldMatrix(true, true);
  // roues : pivot (braquage) -> spin -> roue
  const wheels = [];
  const centers = [];
  names.forEach((n) => {
    const node = scene.getObjectByName(n);
    const p = node.getWorldPosition(new THREE.Vector3());
    const pivot = new THREE.Group();
    const spin = new THREE.Group();
    pivot.position.copy(p);
    pivot.add(spin);
    root.add(pivot);
    root.updateWorldMatrix(true, true);
    spin.attach(node);
    wheels.push({ pivot, spin });
    centers.push(p.clone());
  });
  // volant
  let steering = null;
  const swNode = scene.getObjectByName('steering_wheel');
  let eye = new THREE.Vector3(-0.35, 1.05, 0.2);
  if (swNode) {
    const leather = scene.getObjectByName('steering_leather') || swNode;
    const { center, axis } = smallestAxis(worldPoints(leather, 3));
    if (axis.z < 0) axis.negate(); // vers le conducteur
    const holder = new THREE.Group();
    holder.position.copy(center);
    holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    root.add(holder);
    root.updateWorldMatrix(true, true);
    const sw = new THREE.Group();
    holder.add(sw);
    sw.updateWorldMatrix(true, true);
    sw.attach(swNode);
    steering = sw;
    eye = center.clone().add(axis.clone().multiplyScalar(0.48)).add(new THREE.Vector3(0, 0.24, 0));
  }
  const box = new THREE.Box3().setFromObject(scene);
  eye.y = Math.min(eye.y, box.max.y - 0.13);
  // ombre de contact
  if (aoTex) root.add(contactShadow(aoTex, box));
  return {
    root, wheels, centers, steering, paint: [paint], brake: tailMats, glass: [glass],
    cams: { interior: eye, hood: new THREE.Vector3(0, box.max.y - 0.22, box.min.z + 1.45) },
    exhausts: [new THREE.Vector3(-0.35, 0.3, box.max.z), new THREE.Vector3(0.35, 0.3, box.max.z)],
    realistic: true,
  };
}

// Ombre de contact sous la voiture. Le jeu la détache de la voiture et la pose au sol à chaque image
// (userData.fade : 1 = ombre pleine, 0 = invisible, quand la voiture est haute en l'air).
export function contactShadow(aoTex, box) {
  const w = box.max.x - box.min.x;
  const l = box.max.z - box.min.z;
  const mat = new THREE.MeshBasicMaterial({ map: aoTex, blending: THREE.MultiplyBlending, toneMapped: false, transparent: true, premultipliedAlpha: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const fade = { value: 1 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFade = fade;
    sh.fragmentShader = 'uniform float uFade;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb = mix(vec3(1.0), gl_FragColor.rgb, uFade);');
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.3, l * 1.15).rotateX(-Math.PI / 2), mat);
  m.position.set((box.min.x + box.max.x) / 2, 0.012, (box.min.z + box.max.z) / 2);
  m.renderOrder = 2;
  m.userData.contactShadow = true;
  m.userData.fade = fade;
  m.userData.ownGeometry = true;
  return m;
}

// Modèle importé par le joueur : mise à l'échelle et détection automatique des roues
export function buildImported(template, def, meta, aoTex) {
  const scene = template.clone(true);
  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.add(scene);
  root.add(inner);
  scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      // pas de verre « à transmission » (coûte un second rendu de toute la scène)
      if (o.material && o.material.transmission > 0) {
        o.material = o.material.clone();
        o.material.transmission = 0;
        o.material.transparent = true;
        o.material.opacity = Math.min(o.material.opacity, 0.35);
      }
    }
  });
  let box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  if (size.x > size.z) inner.rotation.y = Math.PI / 2;
  if (meta && meta.flip) inner.rotation.y += Math.PI;
  inner.updateWorldMatrix(true, true);
  box = new THREE.Box3().setFromObject(inner);
  const len = box.max.z - box.min.z;
  const s = def.len / len;
  inner.scale.setScalar(s);
  inner.updateWorldMatrix(true, true);
  box = new THREE.Box3().setFromObject(inner);
  inner.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  root.updateWorldMatrix(true, true);
  box = new THREE.Box3().setFromObject(inner);
  // roues : noms usuels
  const rx = /(wheel|tire|tyre|rim|roue|pneu|felge|rad_)/i;
  const cand = [];
  scene.traverse((o) => {
    if (o === scene || !rx.test(o.name)) return;
    let p = o.parent;
    while (p && p !== scene) {
      if (rx.test(p.name)) return;
      p = p.parent;
    }
    cand.push(o);
  });
  const quads = [[], [], [], []];
  for (const o of cand) {
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty()) continue;
    const c = b.getCenter(new THREE.Vector3());
    const sz = b.getSize(new THREE.Vector3());
    if (sz.y > def.hgt * 0.75 || sz.z > def.len * 0.35) continue;
    const q = (c.x < 0 ? 0 : 1) + (c.z < 0 ? 0 : 2);
    quads[q].push({ o, c, b });
  }
  const wheels = [];
  const centers = [];
  if (quads.every((q) => q.length)) {
    for (const q of quads) {
      const bb = new THREE.Box3();
      q.forEach((e) => bb.union(e.b));
      const c = bb.getCenter(new THREE.Vector3());
      const pivot = new THREE.Group();
      const spin = new THREE.Group();
      pivot.position.copy(c);
      pivot.add(spin);
      root.add(pivot);
      root.updateWorldMatrix(true, true);
      q.forEach((e) => spin.attach(e.o));
      wheels.push({ pivot, spin });
      centers.push(c);
    }
    // caler le centre de roue sur le rayon physique
    const dy = WHEEL_R - centers[0].y;
    inner.position.y += dy;
    wheels.forEach((w) => (w.pivot.position.y += dy));
    centers.forEach((c) => (c.y += dy));
  }
  if (aoTex) root.add(contactShadow(aoTex, box));
  const paint = [];
  scene.traverse((o) => {
    if (o.isMesh && o.material && /paint|body|carpaint|lack|color/i.test(o.material.name || '')) paint.push(o.material);
  });
  return {
    root, wheels, centers, steering: null, paint, brake: [], glass: [],
    cams: { interior: new THREE.Vector3(-0.36, box.max.y - 0.2, -0.05), hood: new THREE.Vector3(0, box.max.y - 0.25, box.min.z + 1.5) },
    exhausts: [],
    realistic: true,
    imported: true,
  };
}

// ----- Stockage des modèles importés (IndexedDB)
const DB = 'stuntcar_models';
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('models');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function saveModel(id, buffer, meta) {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction('models', 'readwrite');
    tx.objectStore('models').put({ buffer, meta }, id);
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
  });
}
export async function deleteModel(id) {
  const d = await db();
  return new Promise((res) => {
    const tx = d.transaction('models', 'readwrite');
    tx.objectStore('models').delete(id);
    tx.oncomplete = res;
  });
}
export async function loadAllModels() {
  try {
    const d = await db();
    return await new Promise((res) => {
      const out = {};
      const tx = d.transaction('models', 'readonly');
      const st = tx.objectStore('models');
      const req = st.openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (c) {
          out[c.key] = c.value;
          c.continue();
        } else res(out);
      };
      req.onerror = () => res(out);
    });
  } catch (e) {
    return {};
  }
}
