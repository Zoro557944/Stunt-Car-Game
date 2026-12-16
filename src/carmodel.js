// Construit le visuel d'une voiture : modèle importé par le joueur > vrai modèle 3D.
import { buildF458, buildImported } from './carglb.js';
import { buildRealCar } from './realcar.js';
import { buildRider } from './rider.js';
import * as THREE from 'three';

// ctx.template = modèle chargé (voir loadRealModel) pour les voitures model:'real'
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
  if (def.model === 'f458') return buildF458(ctx.template, def, color || def.color, A.ao);
  const v = buildRealCar(ctx.template, def, color, A.ao);
  if (def.bike) addRider(v, def, ctx.helmet);
  return v;
}

// moto : pilote sur la selle, caméras (casque / au-dessus du réservoir), roues avant / arrière de la physique
function addRider(v, def, helmet) {
  const r = buildRider(def, helmet || '#c8102e');
  v.root.add(r.group);
  v.rider = r.group;
  v.helmetMats = r.helmetMats;
  v.cams = { interior: r.eye, hood: new THREE.Vector3(0, def.rider.bars[1] + 0.12, def.rider.bars[0] + 0.05) };
  v.wheelMap = [0, 2]; // roue avant du modèle = roue 0 de la physique, roue arrière = roue 2
  v.exhausts = [new THREE.Vector3(0.18, 0.45, def.len / 2 - 0.25)];
  if (v.fill) v.fill.intensity = 0;
}

// couleur du casque (et des rappels sur la combinaison)
export function setHelmetColor(v, color) {
  if (!v || !v.helmetMats) return;
  for (const m of v.helmetMats) m.color.set(color);
}

export function disposeVisual(v) {
  // les géométries et textures sont partagées avec le modèle en cache : seuls les matériaux clonés sont libérés
  for (const m of [...v.paint, ...v.brake, ...v.glass]) m.dispose();
  v.root.traverse((o) => {
    if (o.isMesh && o.userData.ownGeometry) o.geometry.dispose();
  });
}
