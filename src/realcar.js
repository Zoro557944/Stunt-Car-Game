// Vrais modèles 3D de voitures (préparés par la chaîne d'outils : avant vers -Z, sol à y=0,
// milieu des essieux en z=0, roues séparées en nœuds wheel_0..3 / caliper_0..3).
// Chaque modèle est chargé à la demande depuis dist/cars/<id>.js (fonctionne aussi en file://).
import * as THREE from 'three';
import { parseGLB, contactShadow } from './carglb.js';

const cache = {};
const waiting = {};

window.__carModel = (id, b64) => {
  const w = waiting[id];
  if (!w) return;
  delete waiting[id];
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    parseGLB(bytes).then(w.resolve, w.reject);
  } catch (e) {
    w.reject(e);
  }
};

export function loadRealModel(id) {
  if (!cache[id]) {
    cache[id] = new Promise((resolve, reject) => {
      waiting[id] = { resolve, reject };
      const s = document.createElement('script');
      s.src = `dist/cars/${id}.js`;
      s.async = true;
      s.onerror = () => {
        delete cache[id];
        delete waiting[id];
        reject(new Error('Modèle introuvable : ' + id));
      };
      s.onload = () => s.remove();
      document.head.appendChild(s);
    });
  }
  return cache[id];
}

// Libère les modèles chargés qui ne servent plus (mémoire du téléphone) : géométries, matériaux et textures.
// keep = ids encore affichés (voiture conduite, aperçu du garage, adversaires de course).
export function releaseModels(keep) {
  for (const id of Object.keys(cache)) {
    if (keep.has(id) || waiting[id]) continue;
    const p = cache[id];
    delete cache[id];
    p.then((scene) => {
      const tex = new Set();
      scene.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          for (const k in m) if (m[k] && m[k].isTexture) tex.add(m[k]);
          m.dispose();
        }
      });
      for (const t of tex) t.dispose();
    }).catch(() => {});
  }
}

export function isModelLoaded(id) {
  return !!cache[id];
}

const GLASS = /glass|window|vidrio|windshield|cristal/i;
const NOT_GLASS = /red|amber|rojo|light|lamp|ambar/i;
const TAIL = /red_?glass|glassred|rojo|tail_?light|red_light|taillight|brake_?light|^Cphong7SG1$/i;

// Peinture : passage en matériau physique avec vernis (clearcoat) pour des reflets réalistes
function toPaint(m) {
  const p = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(p, m);
  p.defines = { STANDARD: '', PHYSICAL: '' };
  p.clearcoat = 1;
  p.clearcoatRoughness = 0.04;
  p.roughness = Math.min(p.roughness, 0.45);
  p.metalness = Math.min(Math.max(p.metalness, 0.25), 0.7);
  p.envMapIntensity = 1.15;
  p.name = m.name;
  return p;
}

export function buildRealCar(template, def, color, aoTex) {
  const scene = template.clone(true);
  const root = new THREE.Group();
  root.add(scene);
  const car = scene.getObjectByName('car') || scene;
  const info = car.userData || {};
  const wheelInfo = info.wheels || [];
  const matCache = new Map();
  const paint = [];
  const glass = [];
  const brake = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const src = o.material;
    if (!src) return;
    if (matCache.has(src)) {
      o.material = matCache.get(src);
      o.castShadow = !glass.includes(o.material);
      return;
    }
    let m = src;
    const n = src.name || '';
    if (def.paint && def.paint.test(n)) {
      m = toPaint(src);
      if (color) m.color.set(color);
      paint.push(m);
    } else if (TAIL.test(n)) {
      m = src.clone();
      m.emissive = new THREE.Color('#ff1508');
      m.emissiveIntensity = 0.6;
      brake.push(m);
    } else if (GLASS.test(n) && !NOT_GLASS.test(n) && src.transparent) {
      m = src.clone();
      m.depthWrite = false;
      glass.push(m);
    } else if (src.transparent && src.opacity > 0.97) {
      // matériaux marqués transparents à tort (exports Sketchfab) : opaques + découpe alpha = rendu correct et ombres
      m = src.clone();
      m.transparent = false;
      m.depthWrite = true;
      if (m.map || m.alphaMap) m.alphaTest = 0.5;
    }
    // verre « à transmission » : remplacé par une simple transparence (sinon toute la scène est dessinée deux fois)
    if (m.transmission > 0) {
      if (m === src) m = src.clone();
      m.transmission = 0;
      m.transparent = true;
      m.opacity = Math.min(m.opacity, 0.35);
      m.depthWrite = false;
    }
    matCache.set(src, m);
    o.material = m;
    o.castShadow = !glass.includes(m);
  });

  // roues : pivot (braquage) -> spin (rotation) -> roue ; étriers sur le pivot (ne tournent pas)
  root.updateWorldMatrix(true, true);
  const wheels = [];
  const centers = [];
  for (let i = 0; i < 4; i++) {
    const wi = wheelInfo[i];
    const node = scene.getObjectByName('wheel_' + i);
    if (!wi || !node) continue;
    const c = new THREE.Vector3().fromArray(wi.c);
    const pivot = new THREE.Group();
    const spin = new THREE.Group();
    pivot.position.copy(c);
    pivot.add(spin);
    root.add(pivot);
    root.updateWorldMatrix(true, true);
    spin.attach(node);
    const cal = scene.getObjectByName('caliper_' + i);
    if (cal) pivot.attach(cal);
    wheels.push({ pivot, spin });
    centers.push(c);
  }

  // boîte englobante de la carrosserie
  const body = scene.getObjectByName('body') || scene;
  const box = new THREE.Box3().setFromObject(body);
  if (info.box) box.set(new THREE.Vector3(info.box[0], info.box[1], info.box[2]), new THREE.Vector3(info.box[3], info.box[4], info.box[5]));
  if (aoTex) root.add(contactShadow(aoTex, box));

  // caméras : pare-brise détecté sur la géométrie du vitrage
  const ws = windshield(scene, glass, box);
  const eye = def.eye ? new THREE.Vector3().fromArray(def.eye) : new THREE.Vector3(-0.36, Math.min(ws.top.y - 0.1, box.max.y - 0.14), ws.top.z + 0.5);
  const hood = def.hoodCam ? new THREE.Vector3().fromArray(def.hoodCam) : new THREE.Vector3(0, ws.base.y + 0.24, ws.base.z - 0.05);
  // éclairage d'appoint de l'habitacle (vue intérieure)
  const fill = new THREE.PointLight('#fff4e8', 0, 1.8, 1.5);
  fill.position.set(0, eye.y - 0.28, eye.z - 0.3);
  fill.userData.on = 0.7;
  root.add(fill);
  return {
    root, wheels, centers, steering: null, paint, brake, glass, fill,
    cams: { interior: eye, hood },
    exhausts: [new THREE.Vector3(-0.4, 0.33, box.max.z - 0.05), new THREE.Vector3(0.4, 0.33, box.max.z - 0.05)],
    realistic: true,
  };
}

// Pare-brise : point haut (arche, pour l'œil du conducteur) et point bas (base, pour la caméra capot)
function windshield(scene, glassMats, box) {
  let top = null;
  let base = null;
  const v = new THREE.Vector3();
  scene.updateWorldMatrix(true, true);
  scene.traverse((o) => {
    if (!o.isMesh || !glassMats.includes(o.material)) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 2) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      // vitrage central, dans la moitié avant
      if (Math.abs(v.x) > 0.3 || v.z > 0.4 || v.z < -1.8 || v.y < 0.6) continue;
      if (!top || v.y > top.y) top = v.clone();
      if (!base || v.z < base.z) base = v.clone();
    }
  });
  if (!top) top = new THREE.Vector3(0, box.max.y - 0.05, -0.4);
  if (!base) base = new THREE.Vector3(0, box.max.y - 0.35, top.z - 0.8);
  return { top, base };
}
