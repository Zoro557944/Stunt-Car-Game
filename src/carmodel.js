// Construit le visuel d'une voiture : modèle importé par le joueur > vrai modèle 3D.
import { buildF458, buildImported } from './carglb.js';
import { buildRealCar } from './realcar.js';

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
  return buildRealCar(ctx.template, def, color, A.ao);
}

export function disposeVisual(v) {
  // les géométries et textures sont partagées avec le modèle en cache : seuls les matériaux clonés sont libérés
  for (const m of [...v.paint, ...v.brake, ...v.glass]) m.dispose();
  v.root.traverse((o) => {
    if (o.isMesh && o.userData.ownGeometry) o.geometry.dispose();
  });
}
