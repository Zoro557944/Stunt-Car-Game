// Ressources embarquées dans le bundle (fonctionne en double-cliquant index.html, sans serveur).
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { parseGLB } from './carglb.js';
import grassJpg from '../assets/grass.jpg';
import grassNmJpg from '../assets/grass_nm.jpg';
import carbonJpg from '../assets/carbon.jpg';
import carbonNmJpg from '../assets/carbon_nm.jpg';
import aoPng from '../assets/car_ao.png';
import envHdr from '../assets/env.hdr';
import f458Glb from '../assets/ferrari458.glb';

function blobUrl(bytes, type) {
  return URL.createObjectURL(new Blob([bytes], { type }));
}

function loadTex(bytes, type, srgb = true) {
  return new Promise((resolve) => {
    const tex = new THREE.TextureLoader().load(blobUrl(bytes, type), () => resolve(tex), undefined, () => resolve(null));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  });
}

export async function loadAssets(renderer, progress = () => {}) {
  const A = {};
  progress('Textures…');
  [A.grass, A.grassNormal, A.carbon, A.carbonNormal, A.ao] = await Promise.all([
    loadTex(grassJpg, 'image/jpeg'),
    loadTex(grassNmJpg, 'image/jpeg', false),
    loadTex(carbonJpg, 'image/jpeg'),
    loadTex(carbonNmJpg, 'image/jpeg', false),
    loadTex(aoPng, 'image/png'),
  ]);
  if (A.ao) A.ao.wrapS = A.ao.wrapT = THREE.ClampToEdgeWrapping;
  progress('Éclairage HDR…');
  A.envEquirect = await new Promise((resolve) => {
    new RGBELoader().load(blobUrl(envHdr, 'application/octet-stream'), (t) => resolve(t), undefined, () => resolve(null));
  });
  progress('Modèles 3D…');
  try {
    A.f458 = await parseGLB(f458Glb);
  } catch (e) {
    console.warn('Modèle 458 non chargé', e);
  }
  return A;
}
