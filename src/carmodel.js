// Construit le visuel d'une voiture : modèle importé > modèle réaliste embarqué > carrosserie procédurale HD.
import * as THREE from 'three';
import { buildProceduralCar } from './carbuilder.js';
import { buildInterior } from './interior.js';
import { buildF458, buildImported, contactShadow } from './carglb.js';

export function buildCarVisual(def, color, ctx) {
  const A = ctx.assets || {};
  const imp = ctx.imported && ctx.imported[def.id];
  if (imp && imp.scene) {
    try {
      return buildImported(imp.scene, def, imp.meta, A.ao);
    } catch (e) {
      console.warn('Modèle importé invalide', e);
    }
  }
  if (def.model === 'f458' && A.f458) return buildF458(A.f458, def, color, A.ao);

  const p = buildProceduralCar(def, color, A);
  const accent = def.accent || (new THREE.Color(color).getHSL({}).l < 0.25 ? '#c8102e' : color);
  const inter = buildInterior(def, p.body, p.cabin, accent);
  p.root.add(inter.group);
  const box = new THREE.Box3().setFromObject(p.root);
  if (A.ao) p.root.add(contactShadow(A.ao, box));
  const cab = p.body.cab;
  const hp = p.body.point(cab.s0 - 0.06, 0);
  return {
    root: p.root,
    wheels: p.wheels,
    centers: p.centers,
    steering: inter.steering,
    leds: inter.leds,
    cluster: inter.cluster,
    nav: inter.nav,
    mirror: inter.mirror,
    fill: inter.fill,
    paint: p.paint,
    brake: p.brake,
    glass: p.glass,
    cams: { interior: inter.eye, hood: new THREE.Vector3(0, hp.y + 0.26, hp.z) },
    exhausts: p.root.userData.exhausts || [],
  };
}

export function disposeVisual(v) {
  v.root.traverse((o) => {
    if (o.isMesh) o.geometry.dispose();
  });
  if (v.mirror) v.mirror.target.dispose();
}
