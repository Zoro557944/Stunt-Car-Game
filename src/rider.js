// Pilote de moto (construit en 3D, sans modèle à télécharger) : combinaison, gants, bottes et casque dont la
// couleur se choisit au garage. Sa position s'adapte à la moto (selle, guidon, cale-pieds) et à son style :
// sport (couché sur le réservoir), cross (penché, coudes hauts), cafe (droit), akira (allongé, pieds devant).
import * as THREE from 'three';

const LEAN = { sport: 0.95, cross: 0.55, cafe: 0.35, akira: 0.9 }; // inclinaison du buste (rad depuis la verticale)

// os entre deux points : cylindre arrondi aux deux bouts
function limb(group, a, b, r0, r1, mat) {
  const d = new THREE.Vector3().subVectors(b, a);
  const L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, 10, 1);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  group.add(m);
  for (const [p, r] of [[a, r0], [b, r1]]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    s.position.copy(p);
    group.add(s);
  }
  return m;
}

// articulation à deux os (genou, coude) : point de pliage dans le plan, poussé vers `bend`
function joint(a, c, l1, l2, bend) {
  const d = new THREE.Vector3().subVectors(c, a);
  const L = Math.min(d.length(), l1 + l2 - 0.01);
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const dir = d.clone().normalize();
  const side = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize();
  return a.clone().addScaledVector(dir, x).addScaledVector(side, h);
}

// Tenue du pilote : couleur de chaque partie (choisie dans le menu Pilote du garage)
export const VISORS = ['#0b0d12', '#5a6470', '#d4a017', '#1f6fff', '#d01c1c', '#2bd96a', '#c7ccd3', '#7a2bd9'];
export const RIDER_PARTS = [
  { key: 'helmet', name: 'Casque', icon: '🪖' },
  { key: 'stripe', name: 'Bande du casque', icon: '〰️' },
  { key: 'visor', name: 'Visière', icon: '🥽', visor: true },
  { key: 'suit', name: 'Combinaison', icon: '🧥' },
  { key: 'accent', name: 'Détails combinaison', icon: '✨' },
  { key: 'gloves', name: 'Gants', icon: '🧤' },
  { key: 'boots', name: 'Bottes', icon: '🥾' },
];
export const RIDER_DEFAULT = { helmet: '#c8102e', stripe: '#f0f0f0', visor: '#0b0d12', suit: '#202226', accent: '#c8102e', gloves: '#202226', boots: '#202226' };

export function buildRider(def, colors = {}) {
  const C = { ...RIDER_DEFAULT, ...colors };
  const R = def.rider;
  const style = def.style || 'sport';
  const g = new THREE.Group();
  g.name = 'rider';
  const suit = new THREE.MeshStandardMaterial({ color: C.suit, roughness: 0.55, metalness: 0.1 });
  const accent = new THREE.MeshStandardMaterial({ color: C.accent, roughness: 0.4, metalness: 0.2 });
  const glove = new THREE.MeshStandardMaterial({ color: C.gloves, roughness: 0.7 });
  const bootM = new THREE.MeshStandardMaterial({ color: C.boots, roughness: 0.6 });
  const shell = new THREE.MeshPhysicalMaterial({ color: C.helmet, roughness: 0.25, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08 });
  const visor = new THREE.MeshPhysicalMaterial({ color: C.visor, roughness: 0.05, metalness: 0.6, clearcoat: 1 });
  const stripeM = new THREE.MeshStandardMaterial({ color: C.stripe, roughness: 0.4 });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // bassin sur la selle, buste penché vers le guidon
  const hip = V(0, R.seat[1] + 0.12, R.seat[0]);
  const lean = LEAN[style];
  const torsoL = 0.56;
  const neck = V(0, hip.y + Math.cos(lean) * torsoL, hip.z - Math.sin(lean) * torsoL);
  // tronc (deux segments : ventre, poitrine) + bosse dorsale aux couleurs du casque
  const chest = hip.clone().lerp(neck, 0.55);
  limb(g, hip, chest, 0.15, 0.16, suit);
  limb(g, chest, neck, 0.16, 0.13, suit);
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), accent);
  hump.position.copy(chest).add(V(0, 0.12 * Math.cos(lean - 0.6), 0.06));
  hump.scale.set(1, 0.6, 1.4);
  g.add(hump);

  // tête + casque (coque colorée, visière sombre, mentonnière)
  const headDir = V(0, Math.cos(lean * 0.55), -Math.sin(lean * 0.55));
  const head = neck.clone().addScaledVector(headDir, 0.17);
  if (style === 'sport' || style === 'akira') head.z -= 0.05; // tête relevée, regard devant
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 14), shell);
  helmet.position.copy(head);
  helmet.scale.set(1, 1.02, 1.16);
  g.add(helmet);
  const vis = new THREE.Mesh(new THREE.SphereGeometry(0.147, 20, 10, -Math.PI * 0.72, Math.PI * 0.44, Math.PI * 0.32, Math.PI * 0.28), visor);
  vis.position.copy(head);
  vis.scale.set(1, 1.02, 1.16);
  g.add(vis);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.012, 6, 28, Math.PI), stripeM);
  stripe.position.copy(head);
  stripe.rotation.set(0, Math.PI / 2, 0);
  stripe.scale.set(1.16, 1.02, 1);
  g.add(stripe);

  // bras : épaules -> coudes -> mains sur les poignées
  for (const sx of [-1, 1]) {
    const sh = neck.clone().add(V(0.19 * sx, -0.04, 0.03));
    const hand = V(0.33 * sx, R.bars[1], R.bars[0]);
    const elbow = joint(sh, hand, 0.3, 0.3, V(0.6 * sx, style === 'cross' ? 0.6 : -0.4, 0.2));
    limb(g, sh, elbow, 0.065, 0.055, suit);
    limb(g, elbow, hand, 0.055, 0.045, suit);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), glove);
    gl.position.copy(hand);
    g.add(gl);
  }
  // jambes : hanches -> genoux -> pieds sur les cale-pieds (genoux serrés contre le réservoir)
  for (const sx of [-1, 1]) {
    const hp = hip.clone().add(V(0.12 * sx, -0.02, 0));
    const foot = V(0.18 * sx, R.pegs[1] + 0.04, R.pegs[0]);
    const knee = joint(hp, foot, 0.44, 0.44, V(0.35 * sx, style === 'akira' ? 0.8 : 0.3, -1));
    limb(g, hp, knee, 0.085, 0.07, suit);
    limb(g, knee, foot, 0.07, 0.055, suit);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.26), bootM);
    boot.position.copy(foot).add(V(0, -0.02, -0.06));
    g.add(boot);
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  // œil du pilote (caméra intérieure) : devant la visière
  const eye = head.clone().add(V(0, 0.02, -0.12));
  return { group: g, mats: { helmet: shell, stripe: stripeM, visor, suit, accent, gloves: glove, boots: bootM }, eye };
}
