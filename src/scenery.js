import { SNOW } from './season.js';
// Décor réaliste : ciel physique, montagnes à relief, arbres détaillés, touffes d'herbe,
// taches de terre, matériaux de sol sans répétition visible.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { registerTrees } from './perf.js';

// ---------- Bruit ----------
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 5) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}
function ridged(x, y, oct = 6) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  let w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(vnoise(x * f, y * f) * 2 - 1);
    n *= n * w;
    w = Math.min(1, n * 2);
    s += a * n;
    f *= 2.1;
    a *= 0.5;
  }
  return s;
}

// ---------- Ciel ----------
export function createSky(sunDir) {
  const sky = new Sky();
  sky.scale.setScalar(4500);
  const u = sky.material.uniforms;
  u.turbidity.value = 2.2;
  u.rayleigh.value = 0.75;
  u.mieCoefficient.value = 0.0025;
  u.mieDirectionalG.value = 0.85;
  u.sunPosition.value.copy(sunDir).multiplyScalar(1000);
  sky.frustumCulled = false;
  sky.material.depthWrite = false;
  sky.renderOrder = -10;
  return sky;
}

// ---------- Anti-répétition des textures de sol ----------
// Mélange la texture à 2 échelles + variation de teinte en coordonnées monde.
export function antiTile(mat, { macro = 0.012, tint = new THREE.Color('#b8b070'), amount = 0.35, scale2 = 0.27 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTint = { value: tint };
    sh.uniforms.uMacro = { value: macro };
    sh.uniforms.uAmount = { value: amount };
    sh.uniforms.uScale2 = { value: scale2 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;
        uniform vec3 uTint; uniform float uMacro; uniform float uAmount; uniform float uScale2;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*(3.0-2.0*f);
          return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
        float fbm2(vec2 p){ return vn(p)*0.5 + vn(p*2.1)*0.25 + vn(p*4.3)*0.125 + vn(p*8.7)*0.0625; }`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 tA = texture2D(map, vMapUv);
          vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * uScale2 + vec2(0.37, 0.71);
          vec4 tB = texture2D(map, uv2);
          float m = fbm2(vWPos.xz * uMacro * 3.0);
          vec4 tex = mix(tA, tB, smoothstep(0.35, 0.65, m));
          float n = fbm2(vWPos.xz * uMacro);
          tex.rgb *= 0.78 + 0.44 * n;
          tex.rgb = mix(tex.rgb, tex.rgb * uTint * 1.6, uAmount * smoothstep(0.45, 0.8, fbm2(vWPos.xz * uMacro * 0.5 + 7.0)));
          diffuseColor *= tex;
        #endif`,
      );
  };
  mat.customProgramCacheKey = () => 'antitile' + macro + amount + scale2;
  return mat;
}

// ---------- Textures procédurales HD ----------
function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function toTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// image de bruit fbm colorée (base + variations), avec carte de normales dérivée
function noiseTexture(size, colA, colB, scale, extra) {
  const [c, x] = cv(size, size);
  const img = x.createImageData(size, size);
  const A = new THREE.Color(colA);
  const B = new THREE.Color(colB);
  const hmap = new Float32Array(size * size);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      // bruit périodique (tuilable) : on mélange 4 échantillons
      const u = i / size;
      const v = j / size;
      const f = (a, b) => fbm(a * scale, b * scale, 5);
      const n = f(u, v) * (1 - u) * (1 - v) + f(u + 1, v) * u * (1 - v) + f(u, v + 1) * (1 - u) * v + f(u + 1, v + 1) * u * v;
      const g = hash2(i * 1.7, j * 3.1);
      let t = Math.min(1, Math.max(0, (n - 0.25) * 2 + (g - 0.5) * 0.35));
      hmap[j * size + i] = t;
      const k = (j * size + i) * 4;
      img.data[k] = (A.r + (B.r - A.r) * t) * 255;
      img.data[k + 1] = (A.g + (B.g - A.g) * t) * 255;
      img.data[k + 2] = (A.b + (B.b - A.b) * t) * 255;
      img.data[k + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  if (extra) extra(x, size);
  // normales
  const [cn, xn] = cv(size, size);
  const nimg = xn.createImageData(size, size);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const hx = hmap[j * size + ((i + 1) % size)] - hmap[j * size + ((i - 1 + size) % size)];
      const hy = hmap[((j + 1) % size) * size + i] - hmap[((j - 1 + size) % size) * size + i];
      const nx = -hx * 2.5;
      const ny = -hy * 2.5;
      const l = Math.hypot(nx, ny, 1);
      const k = (j * size + i) * 4;
      nimg.data[k] = (nx / l * 0.5 + 0.5) * 255;
      nimg.data[k + 1] = (ny / l * 0.5 + 0.5) * 255;
      nimg.data[k + 2] = (1 / l * 0.5 + 0.5) * 255;
      nimg.data[k + 3] = 255;
    }
  }
  xn.putImageData(nimg, 0, 0);
  return { map: toTex(c), normal: toTex(cn, false) };
}

// neige (décor de Noël) : blanc légèrement bleuté avec un peu de relief
export function snowTexture() {
  const t = noiseTexture(256, '#dfe7f1', '#ffffff', 8).map;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function groundTextures() {
  const T = {};
  T.asphalt = noiseTexture(512, '#2c2e31', '#4a4c50', 22, (x, s) => {
    for (let i = 0; i < 2500; i++) {
      x.fillStyle = `rgba(${Math.random() < 0.5 ? '200,200,200' : '10,10,10'},${Math.random() * 0.35})`;
      x.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
    }
  });
  T.concrete = noiseTexture(512, '#9c9d99', '#b9bab5', 8, (x, s) => {
    x.strokeStyle = 'rgba(40,40,40,0.45)';
    x.lineWidth = 2;
    x.strokeRect(1, 1, s - 2, s - 2);
    for (let i = 0; i < 18; i++) {
      x.fillStyle = `rgba(60,60,55,${Math.random() * 0.12})`;
      x.beginPath();
      x.arc(Math.random() * s, Math.random() * s, 10 + Math.random() * 60, 0, Math.PI * 2);
      x.fill();
    }
  });
  T.dirt = noiseTexture(512, '#6b4a2e', '#9a7350', 10, (x, s) => {
    for (let i = 0; i < 900; i++) {
      const g = 90 + Math.random() * 80;
      x.fillStyle = `rgba(${g},${g * 0.85},${g * 0.7},${0.25 + Math.random() * 0.5})`;
      x.beginPath();
      x.arc(Math.random() * s, Math.random() * s, 0.8 + Math.random() * 2.6, 0, Math.PI * 2);
      x.fill();
    }
    // traces de pneus
    x.strokeStyle = 'rgba(50,32,18,0.25)';
    x.lineWidth = 7;
    for (let k = 0; k < 3; k++) {
      x.beginPath();
      const y0 = Math.random() * s;
      x.moveTo(0, y0);
      x.bezierCurveTo(s * 0.3, y0 + 60, s * 0.6, y0 - 60, s, y0);
      x.stroke();
    }
  });
  return T;
}

// ---------- Route avec marquage + normales d'asphalte ----------
export function roadTexture() {
  const [c, x] = cv(256, 512);
  const base = noiseTexture(256, '#2a2c2f', '#45474b', 14);
  x.drawImage(base.map.image, 0, 0, 256, 256);
  x.drawImage(base.map.image, 0, 256, 256, 256);
  // usure au centre des voies
  const g = x.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.25, 'rgba(0,0,0,0.18)');
  g.addColorStop(0.35, 'rgba(0,0,0,0)');
  g.addColorStop(0.65, 'rgba(0,0,0,0)');
  g.addColorStop(0.75, 'rgba(0,0,0,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 512);
  x.fillStyle = 'rgba(235,235,230,0.92)';
  x.fillRect(7, 0, 6, 512);
  x.fillRect(243, 0, 6, 512);
  x.fillStyle = 'rgba(240,195,20,0.95)';
  x.fillRect(122, 0, 5, 300);
  x.fillRect(130, 0, 5, 300);
  const t = toTex(c);
  return { map: t, normal: base.normal };
}

// ---------- Façades : couleur + rugosité/métal (vitres réfléchissantes) ----------
const facCache = new Map();
export function facadeMaps(wall, glass, style) {
  const key = wall + glass + style;
  if (facCache.has(key)) return facCache.get(key);
  const S = 256;
  const [c, x] = cv(S, S);
  const [r, xr] = cv(S, S); // G = rugosité, B = métal
  const W = new THREE.Color(wall);
  x.fillStyle = wall;
  x.fillRect(0, 0, S, S);
  // grain du mur
  for (let i = 0; i < 4000; i++) {
    x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.06})`;
    x.fillRect(Math.random() * S, Math.random() * S, 2, 2);
  }
  xr.fillStyle = 'rgb(0,230,0)';
  xr.fillRect(0, 0, S, S);
  const win = (wx, wy, ww, wh) => {
    const lit = Math.random() < 0.08;
    const grd = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
    const gc = new THREE.Color(glass);
    const shade = 0.75 + Math.random() * 0.4;
    grd.addColorStop(0, `rgb(${gc.r * 255 * shade * 1.25},${gc.g * 255 * shade * 1.25},${gc.b * 255 * shade * 1.25})`);
    grd.addColorStop(1, `rgb(${gc.r * 255 * shade * 0.7},${gc.g * 255 * shade * 0.7},${gc.b * 255 * shade * 0.7})`);
    x.fillStyle = lit ? '#e9dcae' : grd;
    x.fillRect(wx, wy, ww, wh);
    // store / rideau
    if (!lit && Math.random() < 0.35) {
      x.fillStyle = `rgba(230,225,210,${0.35 + Math.random() * 0.3})`;
      x.fillRect(wx, wy, ww, wh * (0.2 + Math.random() * 0.5));
    }
    // encadrement + appui
    x.strokeStyle = `rgba(${W.r * 120},${W.g * 120},${W.b * 120},0.9)`;
    x.lineWidth = 2;
    x.strokeRect(wx, wy, ww, wh);
    x.fillStyle = 'rgba(255,255,255,0.25)';
    x.fillRect(wx - 2, wy + wh, ww + 4, 3);
    xr.fillStyle = lit ? 'rgb(0,200,0)' : 'rgb(0,30,150)';
    xr.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
  };
  if (style === 0) {
    for (let y = 0; y < 4; y++) for (let k = 0; k < 4; k++) win(k * 64 + 12, y * 64 + 14, 40, 38);
  } else if (style === 1) {
    for (let y = 0; y < 4; y++) {
      for (let k = 0; k < 8; k++) win(k * 32 + 2, y * 64 + 16, 28, 38);
      x.fillStyle = 'rgba(0,0,0,0.25)';
      x.fillRect(0, y * 64 + 56, S, 4);
    }
  } else {
    for (let y = 0; y < 4; y++) for (let k = 0; k < 4; k++) win(k * 64 + 3, y * 64 + 3, 58, 58);
  }
  const res = { map: toTex(c), rm: toTex(r, false) };
  facCache.set(key, res);
  return res;
}

// ---------- Montagnes ----------
export function buildMountains(scene, rnd, list) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const grass = new THREE.Color('#4f6e35');
  const grass2 = new THREE.Color('#6d7a40');
  const rock = new THREE.Color('#6f6a63');
  const rock2 = new THREE.Color('#8a8580');
  const snow = new THREE.Color('#f4f6f9');
  const tmp = new THREE.Color();
  for (const m of list) {
    const N = 110;
    const ext = Math.max(m.sx || 1, m.sz || 1);
    const geo = new THREE.PlaneGeometry(m.r * 2 * ext, m.r * 2 * ext, N, N).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const seed = rnd() * 100;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const d = Math.hypot(x / (m.r * (m.sx || 1)), z / (m.r * (m.sz || 1)));
      const fall = Math.max(0, 1 - d);
      const shape = Math.pow(fall, 1.5) * (3 - 2 * fall) * 0.5;
      const rd = ridged(x / m.r * 2.2 + seed, z / m.r * 2.2 - seed, 6);
      const h = m.h * (shape * 1.4 + shape * rd * 1.1) * (d < 1 ? 1 : 0);
      pos.setY(i, h - 2);
    }
    geo.computeVertexNormals();
    const nor = geo.attributes.normal;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const slope = 1 - nor.getY(i);
      const hn = y / m.h;
      const nv = fbm(pos.getX(i) * 0.02 + seed, pos.getZ(i) * 0.02, 3);
      tmp.copy(grass).lerp(grass2, nv);
      const rockAmt = THREE.MathUtils.smoothstep(slope + hn * 0.5 + (nv - 0.5) * 0.25, 0.32, 0.5);
      tmp.lerp(rock.clone().lerp(rock2, nv), rockAmt);
      const snowLine = SNOW ? 0.1 : m.snow !== undefined ? m.snow : 0.62; // Noël : montagnes enneigées jusqu'en bas
      const snowAmt = THREE.MathUtils.smoothstep(hn - slope * 0.55 + (nv - 0.5) * 0.15, snowLine, snowLine + 0.06);
      tmp.lerp(snow, snowAmt);
      if (SNOW) tmp.copy(snow).multiplyScalar(0.93 + nv * 0.07); // Noël : montagnes entièrement blanches
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(m.x, 0, m.z);
    mesh.rotation.y = rnd() * Math.PI * 2;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    scene.add(mesh);
  }
}

// ---------- Arbres ----------
function displaceBlob(geo, amp, seed) {
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm(v.x * 1.3 + seed, v.z * 1.3 + v.y * 0.7, 3);
    v.multiplyScalar(1 + (n - 0.5) * amp);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}
function colorize(geo, fn) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    fn(pos.getX(i), pos.getY(i), pos.getZ(i), c);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
// normales "sphériques" depuis le centre du houppier : éclairage doux et volumineux
function sphericalNormals(geo, cx, cy, cz, k = 0.75) {
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i) - cx, pos.getY(i) - cy, pos.getZ(i) - cz).normalize();
    n.fromBufferAttribute(nor, i).lerp(v, k).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return geo;
}
function strip(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  return g;
}

export function makeTreeGeometries(rnd) {
  const bark = new THREE.Color('#4a3524');
  const out = [];
  // Feuillus (3 variantes)
  for (let v = 0; v < 3; v++) {
    const parts = [];
    const H = 4 + v * 0.8;
    const trunk = new THREE.CylinderGeometry(0.22, 0.42, H, 8, 4).translate(0, H / 2, 0);
    colorize(trunk, (x, y, z, c) => c.copy(bark).multiplyScalar(0.8 + hash2(x * 9, y * 9) * 0.4));
    parts.push(strip(trunk));
    // branches
    for (let b = 0; b < 3; b++) {
      const a = rnd() * Math.PI * 2;
      const br = new THREE.CylinderGeometry(0.08, 0.15, 2.2, 5).translate(0, 1.1, 0);
      br.rotateZ(0.8);
      br.rotateY(a);
      br.translate(0, H * 0.7, 0);
      colorize(br, (x, y, z, c) => c.copy(bark));
      parts.push(strip(br));
    }
    const cy = H + 1.6;
    const blobs = 6 + v;
    const leafParts = [];
    for (let k = 0; k < blobs; k++) {
      const r = 1.5 + rnd() * 1.2;
      const a = (k / blobs) * Math.PI * 2 + rnd();
      const d = k === 0 ? 0 : 1.2 + rnd() * 0.9;
      const g = displaceBlob(new THREE.IcosahedronGeometry(r, 2), 0.55, rnd() * 50);
      g.translate(Math.cos(a) * d, cy + (k === 0 ? 0.8 : (rnd() - 0.4) * 1.6), Math.sin(a) * d);
      leafParts.push(strip(g));
    }
    let leaves = mergeGeometries(leafParts);
    sphericalNormals(leaves, 0, cy, 0, 0.7);
    const L1 = new THREE.Color('#2f5a1e');
    const L2 = new THREE.Color('#6a9a36');
    colorize(leaves, (x, y, z, c) => {
      const up = THREE.MathUtils.clamp((y - cy + 2.5) / 5, 0, 1);
      const n = hash2(Math.floor(x * 3), Math.floor(y * 3) + Math.floor(z * 3) * 7);
      c.copy(L1).lerp(L2, up * 0.8 + n * 0.25);
      c.multiplyScalar(0.55 + 0.45 * up); // occlusion en bas
    });
    out.push({ wood: mergeGeometries(parts), leaves, kind: 'leafy', h: cy + 3 });
  }
  // Conifères (2 variantes)
  for (let v = 0; v < 2; v++) {
    const H = 9 + v * 3;
    const trunk = new THREE.CylinderGeometry(0.15, 0.35, H * 0.5, 7).translate(0, H * 0.25, 0);
    colorize(trunk, (x, y, z, c) => c.copy(bark).multiplyScalar(0.9));
    const tiers = 6 + v;
    const leafParts = [];
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers;
      const r = (1 - t) * 3.2 + 0.4;
      const cone = new THREE.ConeGeometry(r, H * 0.32, 12, 3, true);
      // bords dentelés
      const pos = cone.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const ang = Math.atan2(z, x);
        const jag = 1 + 0.22 * Math.sin(ang * 9 + k) * (pos.getY(i) < 0 ? 1 : 0.2);
        pos.setX(i, x * jag);
        pos.setZ(i, z * jag);
        pos.setY(i, pos.getY(i) - (pos.getY(i) < 0 ? 0.35 * Math.abs(Math.sin(ang * 4.5 + k)) : 0));
      }
      cone.translate(0, H * 0.3 + t * H * 0.68, 0);
      leafParts.push(strip(cone));
    }
    const leaves = mergeGeometries(leafParts);
    sphericalNormals(leaves, 0, H * 0.55, 0, 0.45);
    const P1 = new THREE.Color('#1d3d22');
    const P2 = new THREE.Color('#3c6a35');
    colorize(leaves, (x, y, z, c) => {
      const r = Math.hypot(x, z);
      const edge = THREE.MathUtils.clamp(r / 3, 0, 1);
      c.copy(P1).lerp(P2, edge * 0.7 + hash2(Math.floor(y * 2), Math.floor(r * 3)) * 0.2);
      c.multiplyScalar(0.6 + 0.4 * THREE.MathUtils.clamp(y / H, 0, 1));
    });
    out.push({ wood: strip(trunk), leaves, kind: 'pine', h: H });
  }
  return out;
}

// Place les arbres (instanciés, variantes + teintes aléatoires)
export function placeTrees(scene, positions, rnd) {
  const geos = makeTreeGeometries(rnd);
  const woodMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  if (SNOW) {
    // arbres enneigés : le dessus du feuillage devient blanc, un peu de vert reste dessous
    const snow = new THREE.Color('#f4f8fc');
    for (const g of geos) {
      const col = g.leaves.attributes.color;
      const nor = g.leaves.attributes.normal;
      const c = new THREE.Color();
      for (let i = 0; i < col.count; i++) {
        const w = 0.62 + 0.36 * Math.max(0, nor.getY(i));
        c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).lerp(snow, w);
        col.setXYZ(i, c.r, c.g, c.b);
      }
      col.needsUpdate = true;
    }
  }
  const groups = geos.map(() => []);
  for (const p of positions) {
    const v = p[3] !== undefined ? p[3] : Math.floor(rnd() * geos.length);
    groups[v].push(p);
  }
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const col = new THREE.Color();
  geos.forEach((g, gi) => {
    const list = groups[gi];
    if (!list.length) return;
    const wood = new THREE.InstancedMesh(g.wood, woodMat, list.length);
    const leaves = new THREE.InstancedMesh(g.leaves, leafMat, list.length);
    list.forEach(([x, z, s], i) => {
      e.set((rnd() - 0.5) * 0.06, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.06);
      q.setFromEuler(e);
      const k = list[i].gone ? 0 : 1; // arbre retiré : taille nulle (même tirage au sort)
      m4.compose(new THREE.Vector3(x, -0.1, z), q, new THREE.Vector3(s * (0.9 + rnd() * 0.2) * k, s * k, s * (0.9 + rnd() * 0.2) * k));
      wood.setMatrixAt(i, m4);
      leaves.setMatrixAt(i, m4);
      col.setRGB(0.85 + rnd() * 0.3, 0.88 + rnd() * 0.25, 0.75 + rnd() * 0.3);
      leaves.setColorAt(i, col);
    });
    registerTrees(wood, false);
    registerTrees(leaves, true);
    for (const im of [wood, leaves]) {
      im.castShadow = true;
      im.receiveShadow = true;
      scene.add(im);
    }
  });
}

// ---------- Touffes d'herbe autour du joueur ----------
function tuftTexture() {
  const [c, x] = cv(128, 128);
  x.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 80; i++) {
    const bx = 10 + Math.random() * 108;
    const h = 50 + Math.random() * 75;
    const lean = (Math.random() - 0.5) * 40;
    const g = 120 + Math.random() * 100;
    x.strokeStyle = `rgb(${g * 0.62},${g},${g * 0.38})`;
    x.lineWidth = 1.5 + Math.random() * 2;
    x.beginPath();
    x.moveTo(bx, 128);
    x.quadraticCurveTo(bx + lean * 0.3, 128 - h * 0.6, bx + lean, 128 - h);
    x.stroke();
  }
  // DataTexture : les pixels transparents gardent une couleur verte (pas de liseré noir au mipmap)
  const d = x.getImageData(0, 0, 128, 128).data;
  const out = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    out[i] = a ? d[i] : 95;
    out[i + 1] = a ? d[i + 1] : 140;
    out[i + 2] = a ? d[i + 2] : 55;
    out[i + 3] = a;
  }
  // l'image du canvas est de haut en bas : on retourne verticalement
  const flip = new Uint8Array(out.length);
  for (let y = 0; y < 128; y++) flip.set(out.subarray(y * 512, y * 512 + 512), (127 - y) * 512);
  const t = new THREE.DataTexture(flip, 128, 128, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Environnement de reflets cohérent avec le ciel (ciel + sol + silhouettes lointaines)
export function skyEnvironment(renderer, sunDir) {
  const env = new THREE.Scene();
  const sky = createSky(sunDir);
  sky.scale.setScalar(900);
  env.add(sky);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(800, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#3f5a2c' }));
  ground.position.y = -2;
  env.add(ground);
  const bmat = new THREE.MeshBasicMaterial({ color: '#5d636b' });
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const h = 20 + Math.random() * 60;
    const b = new THREE.Mesh(new THREE.BoxGeometry(30, h, 30), bmat);
    b.position.set(Math.cos(a) * 300, h / 2 - 2, Math.sin(a) * 300);
    env.add(b);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.02, 1, 2000).texture;
  pm.dispose();
  return tex;
}

export class GrassField {
  constructor(scene, isGrass) {
    this.isGrass = isGrass;
    const quad = new THREE.PlaneGeometry(1, 0.7).translate(0, 0.35, 0);
    const q2 = quad.clone().rotateY(Math.PI / 2);
    const geo = mergeGeometries([quad, q2]);
    // normales vers le haut : éclairage cohérent avec le sol
    const nor = geo.attributes.normal;
    for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);
    const mat = new THREE.MeshStandardMaterial({ map: tuftTexture(), alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, color: '#93a874' });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.time = { value: 0 };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 ip = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
          float sway = sin(uTime * 1.7 + ip.x * 0.31 + ip.z * 0.23) * 0.12 * position.y;
          transformed.x += sway; transformed.z += sway * 0.5;`,
        );
    };
    this.N = 7000;
    this.R = 48;
    this.cap = 20000; // capacité maximale (qualité haute)
    this.mesh = new THREE.InstancedMesh(geo, mat, this.cap);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.center = new THREE.Vector2(1e9, 1e9);
    scene.add(this.mesh);
    this.m4 = new THREE.Matrix4();
  }
  // densité / rayon de l'herbe selon la qualité graphique
  setDensity(n, r) {
    const N = Math.min(this.cap, n);
    if (N === this.N && r === this.R) return;
    this.N = N;
    this.R = r;
    this.center.set(1e9, 1e9); // recalcul au prochain update
  }

  update(px, pz, dt) {
    if (this.time) this.time.value += dt;
    const cell = 12;
    const cx = Math.round(px / cell) * cell;
    const cz = Math.round(pz / cell) * cell;
    if (cx === this.center.x && cz === this.center.y) return;
    this.center.set(cx, cz);
    const step = (this.R * 2) / Math.sqrt(this.N);
    let n = 0;
    const m4 = this.m4;
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const sc = new THREE.Vector3();
    const p = new THREE.Vector3();
    const x0 = Math.floor((cx - this.R) / step);
    const z0 = Math.floor((cz - this.R) / step);
    const cnt = Math.floor((this.R * 2) / step);
    for (let i = 0; i < cnt && n < this.N; i++) {
      for (let j = 0; j < cnt && n < this.N; j++) {
        const gx = x0 + i;
        const gz = z0 + j;
        const x = (gx + hash2(gx, gz)) * step;
        const z = (gz + hash2(gz * 1.3, gx * 0.7)) * step;
        if ((x - cx) ** 2 + (z - cz) ** 2 > this.R * this.R) continue;
        if (!this.isGrass(x, z)) continue;
        const dist = Math.hypot(x - px, z - pz);
        const s = (0.35 + hash2(gx * 3.1, gz * 1.7) * 0.45) * THREE.MathUtils.smoothstep(this.R - dist, 0, this.R * 0.45);
        if (s < 0.05) continue;
        q.setFromAxisAngle(up, hash2(gx, gz * 5.1) * Math.PI);
        sc.set(s * 1.2, s, s * 1.2);
        p.set(x, 0, z);
        m4.compose(p, q, sc);
        this.mesh.setMatrixAt(n++, m4);
      }
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// Masque radial bruité pour les taches de terre sur l'herbe
let patchAlpha = null;
export function patchAlphaMap() {
  if (patchAlpha) return patchAlpha;
  const [c, x] = cv(256, 256);
  const img = x.createImageData(256, 256);
  for (let j = 0; j < 256; j++) {
    for (let i = 0; i < 256; i++) {
      const dx = i / 128 - 1;
      const dy = j / 128 - 1;
      const a = Math.atan2(dy, dx);
      const r = Math.hypot(dx, dy) * (1 + (fbm(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, 4) - 0.5) * 0.6) + (hash2(i, j) - 0.5) * 0.08;
      const v = THREE.MathUtils.clamp((1 - r) * 4, 0, 1) * 255;
      const k = (j * 256 + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = v;
      img.data[k + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  patchAlpha = new THREE.CanvasTexture(c);
  patchAlpha.channel = 1;
  return patchAlpha;
}
