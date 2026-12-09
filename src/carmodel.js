// Modèles 3D procéduraux des voitures (silhouettes inspirées de chaque type de supercar).
import * as THREE from 'three';
import { DIM } from './cars.js';

// Profils latéraux : f = position longitudinale (avant positif), y = hauteur par rapport au centre physique.
const STYLES = {
  wedge: { nose: -0.02, hood: [[1.6, 0.06], [0.9, 0.2]], ws: 0.9, roofF: -0.05, roofR: -0.55, roofY: 0.5, deck: [[-1.6, 0.36], [-2.2, 0.26]], belt: 0.2, sharp: true, intake: true },
  mid: { nose: 0.0, hood: [[1.6, 0.1], [0.8, 0.24]], ws: 0.8, roofF: -0.1, roofR: -0.65, roofY: 0.55, deck: [[-1.5, 0.38], [-2.2, 0.3]], belt: 0.24, sharp: false, intake: true },
  gt: { nose: 0.02, hood: [[1.6, 0.18], [0.4, 0.3]], ws: 0.3, roofF: -0.5, roofR: -1.05, roofY: 0.64, deck: [[-1.8, 0.36], [-2.25, 0.32]], belt: 0.3, sharp: false, intake: false },
  round: { nose: -0.04, hood: [[1.5, 0.12], [0.7, 0.28]], ws: 0.6, roofF: -0.25, roofR: -0.8, roofY: 0.62, deck: [[-1.7, 0.28], [-2.25, 0.18]], belt: 0.28, sharp: false, intake: false },
  hyper: { nose: -0.06, hood: [[1.6, 0.04], [0.95, 0.18]], ws: 0.95, roofF: 0.05, roofR: -0.45, roofY: 0.44, deck: [[-1.5, 0.3], [-2.25, 0.26]], belt: 0.18, sharp: true, intake: true },
};

const BOTTOM = -0.42;
const WHEEL_Y = -0.27;

function smoothLine(points, sharp, n = 6) {
  if (sharp) return points;
  const curve = new THREE.SplineCurve(points.map((p) => new THREE.Vector2(p[0], p[1])));
  return curve.getPoints(points.length * n).map((v) => [v.x, v.y]);
}

function bodyShape(st) {
  const L = DIM.halfL + 0.08;
  const top = [
    [L, st.nose],
    ...st.hood,
    [st.ws, st.belt],
    [st.roofR - 0.2, st.belt + 0.02],
    ...st.deck,
    [-L, st.deck[st.deck.length - 1][1] - 0.04],
  ];
  const line = smoothLine(top, st.sharp);
  const s = new THREE.Shape();
  s.moveTo(L + 0.02, -0.3);
  s.lineTo(L + 0.04, st.nose - 0.12);
  for (const p of line) s.lineTo(p[0], p[1]);
  s.lineTo(-L - 0.02, -0.3);
  s.lineTo(-L + 0.2, BOTTOM);
  // passages de roue
  const ar = 0.46;
  for (const c of [-DIM.wheelBase, DIM.wheelBase]) {
    s.lineTo(c - ar, BOTTOM);
    s.lineTo(c - ar, WHEEL_Y);
    s.absarc(c, WHEEL_Y, ar, Math.PI, 0, true);
    s.lineTo(c + ar, BOTTOM);
  }
  s.lineTo(L - 0.2, BOTTOM);
  s.closePath();
  return s;
}

function cabinShape(st) {
  const s = new THREE.Shape();
  const b = st.belt - 0.08;
  s.moveTo(st.ws + 0.1, b);
  s.lineTo(st.ws, st.belt);
  s.lineTo(st.roofF, st.roofY);
  s.lineTo(st.roofR, st.roofY - 0.01);
  const rear = st.roofR - (st.sharp ? 0.75 : 0.65);
  s.lineTo(rear, st.belt + 0.06);
  s.lineTo(rear, b);
  s.closePath();
  return s;
}

function extrude(shape, width, bevel = 0.06) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(Math.PI / 2); // x du profil -> -z (avant = -Z)
  return geo;
}

export function buildCarModel(def, color) {
  const st = STYLES[def.style] || STYLES.mid;
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 });
  const black = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.6 });
  const carbon = new THREE.MeshStandardMaterial({ color: '#1c1d20', roughness: 0.4, metalness: 0.3 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#10161d', metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.82 });
  const lightMat = new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff4c8', emissiveIntensity: 1.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#ff1a1a', emissive: '#ff0000', emissiveIntensity: 0.8 });
  const W = DIM.halfW * 2;

  const body = new THREE.Mesh(extrude(bodyShape(st), W, 0.08), paint);
  body.castShadow = true;
  g.add(body);
  const cabin = new THREE.Mesh(extrude(cabinShape(st), W * 0.8, 0.07), glass);
  cabin.castShadow = true;
  g.add(cabin);
  // toit peint (bande)
  const roofLen = Math.abs(st.roofF - st.roofR);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.72, 0.03, roofLen * 0.9), paint);
  roof.position.set(0, st.roofY + 0.06, -(st.roofF + st.roofR) / 2);
  g.add(roof);

  // Phares / feux
  const L = DIM.halfL + 0.08;
  const hlY = st.nose + 0.02;
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.3), lightMat);
    hl.position.set(s * 0.62, hlY - 0.02, -(L - 0.12));
    hl.rotation.x = -0.25;
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.06), tailMat);
    tl.position.set(s * 0.6, st.deck[st.deck.length - 1][1] - 0.1, L + 0.03);
    g.add(tl);
    // rétroviseurs
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.1), paint);
    mir.position.set(s * (DIM.halfW + 0.08), st.belt + 0.08, -(st.ws - 0.25));
    g.add(mir);
    // prises d'air latérales
    if (st.intake) {
      const it = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.6), black);
      it.position.set(s * (DIM.halfW + 0.07), st.belt - 0.22, 0.6);
      g.add(it);
    }
  }
  // Grille / diffuseur
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 0.05), black);
  grille.position.set(0, -0.2, -(L + 0.05));
  g.add(grille);
  const diff = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.12), carbon);
  diff.position.set(0, -0.3, L + 0.02);
  g.add(diff);
  for (const s of [-0.25, 0.25]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#888', metalness: 1, roughness: 0.3 }));
    ex.position.set(s, -0.26, L + 0.1);
    g.add(ex);
  }
  // Aileron
  if (def.wing > 0) {
    const yTop = st.deck[0][1];
    const wz = L - 0.25;
    if (def.wing === 1) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 0.04, 0.22), carbon);
      lip.position.set(0, st.deck[st.deck.length - 1][1] + 0.03, wz);
      lip.rotation.x = 0.25;
      g.add(lip);
    } else {
      const hgt = def.wing === 3 ? 0.5 : 0.32;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(W * (def.wing === 3 ? 1.02 : 0.92), 0.04, 0.38), carbon);
      wing.position.set(0, yTop + hgt, wz - 0.1);
      wing.rotation.x = 0.12;
      g.add(wing);
      for (const s of [-0.5, 0.5]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, hgt, 0.15), carbon);
        post.position.set(s, yTop + hgt / 2, wz - 0.1);
        g.add(post);
      }
      for (const s of [-1, 1]) {
        const ep = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.45), carbon);
        ep.position.set(s * W * (def.wing === 3 ? 0.51 : 0.46), yTop + hgt, wz - 0.1);
        g.add(ep);
      }
    }
  }

  // ---- Intérieur (visible en vue cockpit)
  const interior = new THREE.Group();
  const dashMat = new THREE.MeshStandardMaterial({ color: '#202124', roughness: 0.8 });
  const dashF = st.ws - 0.15;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.24, 0.5), dashMat);
  dash.position.set(0, st.belt + 0.1, -dashF);
  interior.add(dash);
  // habitacle sombre (cache le dessus de carrosserie vu de l'intérieur)
  const tubLen = st.ws - (st.roofR - 0.6);
  const tub = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.02, tubLen), dashMat);
  tub.position.set(0, st.belt + 0.1, -(st.ws + st.roofR - 0.6) / 2);
  interior.add(tub);
  const headliner = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 0.02, roofLen * 0.9), new THREE.MeshStandardMaterial({ color: '#2c2d31', roughness: 0.9 }));
  headliner.position.set(0, st.roofY - 0.0, -(st.roofF + st.roofR) / 2);
  interior.add(headliner);
  // compteur
  const cluster = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.04), new THREE.MeshStandardMaterial({ color: '#0a0a0a', emissive: '#1a3d6b', emissiveIntensity: 0.9 }));
  cluster.position.set(-0.38, st.belt + 0.25, -(dashF - 0.2));
  cluster.rotation.x = -0.3;
  interior.add(cluster);
  // volant
  const steering = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24), new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.5 }));
  steering.add(rim);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.02), carbon);
  steering.add(spoke);
  const logo = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12).rotateX(Math.PI / 2), paint);
  steering.add(logo);
  const sw = new THREE.Group();
  sw.add(steering);
  sw.position.set(-0.38, st.belt + 0.2, -(dashF - 0.4));
  sw.rotation.x = -0.35;
  interior.add(sw);
  // sièges
  for (const s of [-0.38, 0.38]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.5), new THREE.MeshStandardMaterial({ color: '#2a2a2e' }));
    seat.position.set(s, st.belt - 0.28, -(st.roofR + 0.05));
    interior.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.55, 0.1), new THREE.MeshStandardMaterial({ color: '#2a2a2e' }));
    back.position.set(s, st.belt - 0.02, -(st.roofR - 0.25));
    back.rotation.x = 0.2;
    interior.add(back);
  }
  // montants de pare-brise (A-pillars)
  for (const s of [-1, 1]) {
    const dx = st.roofF - st.ws;
    const dy = st.roofY - st.belt;
    const len = Math.hypot(dx, dy);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, len, 0.05), dashMat);
    p.position.set(s * W * 0.37, (st.belt + st.roofY) / 2, -(st.ws + st.roofF) / 2);
    p.rotation.x = -Math.atan2(dx, dy);
    g.add(p);
  }
  g.add(interior);

  // ---- Roues
  const wheels = [];
  const tireMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#c8ccd2', metalness: 0.9, roughness: 0.25 });
  const caliper = new THREE.MeshStandardMaterial({ color: '#e0b000', roughness: 0.5 });
  const r = DIM.wheelRadius;
  const tireGeo = new THREE.CylinderGeometry(r, r, 0.3, 24).rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(r * 0.68, r * 0.68, 0.31, 18).rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.32, r * 1.25, 0.06);
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group(); // braquage
    const spin = new THREE.Group(); // rotation
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spin.add(tire);
    spin.add(new THREE.Mesh(rimGeo, rimMat));
    for (let k = 0; k < 5; k++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.rotation.x = (k / 5) * Math.PI;
      spin.add(sp);
    }
    pivot.add(spin);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.22), caliper);
    cal.position.set((i % 2 === 0 ? 1 : -1) * 0.12, 0.12, 0);
    pivot.add(cal);
    g.add(pivot);
    wheels.push({ pivot, spin });
  }

  // points de vue caméra (repère voiture)
  const eyeY = Math.min(st.roofY - 0.04, st.belt + 0.4);
  const cams = {
    interior: new THREE.Vector3(-0.38, eyeY, -(st.roofR + 0.12)),
    hood: new THREE.Vector3(0, st.hood[1][1] + 0.38, -(st.ws + 0.2)),
  };
  return { group: g, wheels, steering, interior, cabin, glass, paint, cams };
}
