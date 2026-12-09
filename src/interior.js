// Habitacle procédural détaillé + écrans animés + rétroviseur intérieur fonctionnel.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { carTextures, logoTexture } from './cartextures.js';

// --------- Écran du combiné d'instruments (canvas animé)
export class Cluster {
  constructor(def, accent = '#ff3b30') {
    this.def = def;
    this.accent = accent;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.t = 0;
  }
  draw(car) {
    const x = this.ctx;
    const W = 512;
    const H = 256;
    x.fillStyle = '#05070a';
    x.fillRect(0, 0, W, H);
    const g = x.createRadialGradient(256, 150, 10, 256, 150, 260);
    g.addColorStop(0, '#13202e');
    g.addColorStop(1, '#030405');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    // compte-tours central
    const cx = 256;
    const cy = 150;
    const r = 108;
    const a0 = Math.PI * 0.8;
    const a1 = Math.PI * 2.2;
    const maxRpm = 9000;
    x.lineWidth = 14;
    x.strokeStyle = '#1b222b';
    x.beginPath();
    x.arc(cx, cy, r, a0, a1);
    x.stroke();
    const f = Math.min(1, car.rpm / maxRpm);
    const grad = x.createLinearGradient(cx - r, 0, cx + r, 0);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.75, this.accent);
    grad.addColorStop(1, '#ff0000');
    x.strokeStyle = grad;
    x.beginPath();
    x.arc(cx, cy, r, a0, a0 + (a1 - a0) * f);
    x.stroke();
    x.fillStyle = '#c9d2dc';
    x.font = 'bold 15px Arial';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (let k = 0; k <= 9; k++) {
      const a = a0 + (a1 - a0) * (k / 9);
      x.fillStyle = k >= 8 ? '#ff4040' : '#c9d2dc';
      x.fillText(k, cx + Math.cos(a) * (r - 26), cy + Math.sin(a) * (r - 26));
    }
    // rapport
    x.fillStyle = car.rpm > 7800 ? '#ff3030' : '#ffffff';
    x.font = 'bold 74px Arial';
    x.fillText(car.gear === -1 ? 'R' : car.speed < 0.5 && car.throttle === 0 ? 'N' : car.gear, cx, cy - 6);
    // vitesse
    x.fillStyle = '#ffffff';
    x.font = 'bold 34px Arial';
    x.fillText(Math.round(Math.abs(car.speed) * 3.6), cx, cy + 58);
    x.font = '13px Arial';
    x.fillStyle = '#8796a6';
    x.fillText('km/h', cx, cy + 82);
    // côtés : nitro & infos
    x.textAlign = 'left';
    x.font = 'bold 14px Arial';
    x.fillStyle = '#8796a6';
    x.fillText('BOOST', 18, 40);
    x.fillStyle = '#1b222b';
    x.fillRect(18, 52, 110, 10);
    x.fillStyle = car.nitroActive ? '#7df9ff' : '#2fa8ff';
    x.fillRect(18, 52, 110 * car.nitro, 10);
    x.fillStyle = '#8796a6';
    x.fillText('OIL 104°C', 18, 92);
    x.fillText('TYRES', 18, 120);
    x.fillStyle = '#39d353';
    x.fillText('● ● ● ●', 18, 140);
    x.textAlign = 'right';
    x.fillStyle = '#8796a6';
    x.fillText(this.def.drive === 'AWD' ? '4WD' : 'RWD', 494, 40);
    x.fillText('CORSA', 494, 64);
    x.fillStyle = this.accent;
    x.fillText('ESC OFF', 494, 92);
    const d = new Date();
    x.fillStyle = '#8796a6';
    x.fillText(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, 494, 230);
    this.tex.needsUpdate = true;
  }
}

function leatherMat(color, T, rough = 0.6) {
  return new THREE.MeshStandardMaterial({ color, map: T.leather, roughness: rough, metalness: 0 });
}

// Construit l'habitacle. "body" et "cabin" viennent de carbuilder.
export function buildInterior(def, body, cabin, accentColor) {
  const T = carTextures();
  const g = new THREE.Group();
  const W2 = body.W / 2;
  const H = body.H;
  const cab = body.cab;
  const drvX = -Math.min(0.38, W2 * 0.37);
  const zS0 = body.zF + body.L * cab.s0;
  const zS1 = body.zF + body.L * cab.s1;
  const base0 = cabin.base(cab.s0).yb;
  const eyeZ = Math.max(zS1 + 0.38, zS0 + 1.26);
  const roofAtEye = cabin.roofY((eyeZ - body.zF) / body.L);
  const eye = new THREE.Vector3(drvX, Math.min(roofAtEye - 0.12, H - 0.14, base0 + 0.33), eyeZ);
  const accent = new THREE.Color(accentColor);
  const black = leatherMat('#141416', T, 0.65);
  const black2 = new THREE.MeshStandardMaterial({ color: '#1d1e21', map: T.alcantara, roughness: 0.95 });
  const accentMat = leatherMat(accent, T, 0.5);
  const carbon = new THREE.MeshPhysicalMaterial({ color: '#30333a', map: T.mesh, roughness: 0.3, clearcoat: 1, metalness: 0.3 });
  const alu = new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 1, roughness: 0.3 });
  const plastic = new THREE.MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.5 });

  // ---- Plancher, tablier, cloison arrière
  const floorZ0 = zS0 + 0.1;
  const floorZ1 = eye.z + 0.55;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(body.W - 0.36, 0.03, floorZ1 - floorZ0), new THREE.MeshStandardMaterial({ color: '#111', map: T.alcantara, roughness: 1 }));
  floor.position.set(0, 0.17, (floorZ0 + floorZ1) / 2);
  g.add(floor);
  const rear = new THREE.Mesh(new THREE.BoxGeometry(body.W - 0.36, H * 0.75, 0.04), black2);
  rear.position.set(0, 0.17 + H * 0.37, floorZ1);
  g.add(rear);

  // ---- Planche de bord (profil extrudé)
  const dashTop = base0 + 0.03;
  const prof = new THREE.Shape();
  const dz = Math.max(0.5, eye.z - 0.74 - zS0);
  prof.moveTo(0, dashTop);
  prof.bezierCurveTo(0.2, dashTop + 0.02, 0.45, dashTop + 0.03, dz, dashTop - 0.02);
  prof.bezierCurveTo(dz + 0.06, dashTop - 0.08, dz + 0.04, dashTop - 0.2, dz - 0.04, dashTop - 0.3);
  prof.lineTo(0.25, 0.32);
  prof.lineTo(0, 0.3);
  prof.closePath();
  const dashW = body.W - 0.34;
  const dashGeo = new THREE.ExtrudeGeometry(prof, { depth: dashW, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 16 });
  dashGeo.translate(0, 0, -dashW / 2);
  dashGeo.rotateY(-Math.PI / 2);
  const dash = new THREE.Mesh(dashGeo, black);
  dash.position.z = zS0 + 0.02;
  g.add(dash);
  // couture/bande accent sur la planche
  const band = new THREE.Mesh(new THREE.BoxGeometry(dashW, 0.025, 0.01), accentMat);
  band.position.set(0, dashTop - 0.06, zS0 + dz + 0.065);
  g.add(band);
  const carbonStrip = new THREE.Mesh(new THREE.BoxGeometry(dashW * 0.9, 0.05, 0.012), carbon);
  carbonStrip.position.set(0, dashTop - 0.13, zS0 + dz + 0.07);
  carbonStrip.rotation.x = -0.25;
  g.add(carbonStrip);
  // aérateurs
  for (const x of [-dashW / 2 + 0.12, -0.12, 0.12, dashW / 2 - 0.12]) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 24).rotateX(Math.PI / 2), alu);
    v.position.set(x, dashTop - 0.1, zS0 + dz + 0.075);
    g.add(v);
    const vi = new THREE.Mesh(new THREE.CircleGeometry(0.036, 20), plastic);
    vi.position.set(x, dashTop - 0.1, zS0 + dz + 0.091);
    g.add(vi);
  }

  // ---- Combiné d'instruments
  const cluster = new Cluster(def, accentColor);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshBasicMaterial({ map: cluster.tex, toneMapped: false }));
  const scrPos = new THREE.Vector3(drvX, dashTop + 0.04, eye.z - 0.78);
  scr.position.copy(scrPos);
  scr.lookAt(eye);
  g.add(scr);
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 24, 1, true, -Math.PI * 0.45, Math.PI * 0.9), black);
  hood.material = black.clone();
  hood.material.side = THREE.DoubleSide;
  hood.rotation.x = Math.PI / 2;
  hood.rotation.z = 0;
  hood.position.set(drvX, dashTop + 0.0, eye.z - 0.84);
  hood.scale.set(1, 1, 0.55);
  g.add(hood);

  // ---- Console centrale + écran
  const navCanvas = document.createElement('canvas');
  navCanvas.width = 256;
  navCanvas.height = 320;
  const navTex = new THREE.CanvasTexture(navCanvas);
  navTex.colorSpace = THREE.SRGBColorSpace;
  const nav = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.21), new THREE.MeshBasicMaterial({ map: navTex, toneMapped: false }));
  nav.position.set(0, dashTop - 0.14, zS0 + dz + 0.04);
  nav.rotation.x = -0.45;
  nav.rotation.y = 0;
  g.add(nav);
  const consoleLen = floorZ1 - (zS0 + dz) - 0.1;
  const cons = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.3, consoleLen, 3, 0.04), black);
  cons.position.set(0, 0.32, zS0 + dz + consoleLen / 2);
  g.add(cons);
  const consTop = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, consoleLen * 0.7), carbon);
  consTop.position.set(0, 0.475, zS0 + dz + consoleLen * 0.45);
  g.add(consTop);
  // boutons P R N, bouton start rouge
  const btnMats = [plastic, plastic, plastic];
  ['P', 'R', 'N'].forEach((l, i) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.015, 0.03, 2, 0.006), btnMats[i]);
    b.position.set(-0.05 + i * 0.05, 0.485, zS0 + dz + 0.18);
    g.add(b);
  });
  const start = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 20), new THREE.MeshStandardMaterial({ color: '#d10000', emissive: '#550000' }));
  start.position.set(0, 0.485, zS0 + dz + 0.26);
  g.add(start);

  // ---- Sièges baquets
  const seatMat = black;
  for (const sx of [drvX, -drvX]) {
    const seat = new THREE.Group();
    const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.1, 0.5, 3, 0.04), seatMat);
    cushion.position.set(0, 0.26, 0);
    seat.add(cushion);
    const centerC = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.04, 0.42, 2, 0.015), black2);
    centerC.position.set(0, 0.315, 0);
    seat.add(centerC);
    const back = new THREE.Group();
    const bk = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.68, 0.1, 3, 0.04), seatMat);
    bk.position.set(0, 0.34, 0);
    back.add(bk);
    const insert = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.42, 0.03, 2, 0.012), black2);
    insert.position.set(0, 0.28, -0.055);
    back.add(insert);
    for (const s of [-1, 1]) {
      const bol = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.5, 0.16, 3, 0.04), seatMat);
      bol.position.set(s * 0.21, 0.28, -0.05);
      bol.rotation.y = s * 0.25;
      back.add(bol);
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.48, 0.008), accentMat);
      st.position.set(s * 0.135, 0.28, -0.071);
      back.add(st);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), plastic);
      slot.position.set(s * 0.09, 0.6, -0.06);
      back.add(slot);
    }
    const head = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.16, 0.1, 3, 0.04), seatMat);
    head.position.set(0, 0.74, 0);
    back.add(head);
    const logo = new THREE.Mesh(new THREE.CircleGeometry(0.035, 20), new THREE.MeshBasicMaterial({ map: logoTexture(def.logo || 'oval'), transparent: true }));
    logo.position.set(0, 0.74, -0.052);
    logo.rotation.y = Math.PI;
    back.add(logo);
    back.position.set(0, 0.28, 0.24);
    back.rotation.x = 0.22;
    seat.add(back);
    seat.position.set(sx, 0, eye.z + 0.08);
    g.add(seat);
  }

  // ---- Contre-portes
  const beltY = body.sec(cab.s0 + 0.08).sh;
  for (const s of [-1, 1]) {
    const len = floorZ1 - zS0 - 0.25;
    const panel = new THREE.Mesh(new RoundedBoxGeometry(0.06, beltY - 0.2, len, 3, 0.025), black);
    panel.position.set(s * (W2 - 0.2), 0.2 + (beltY - 0.2) / 2, zS0 + 0.25 + len / 2);
    g.add(panel);
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.05, len * 0.45, 2, 0.02), accentMat);
    arm.position.set(s * (W2 - 0.24), beltY - 0.2, eye.z - 0.1);
    g.add(arm);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, len * 0.8), carbon);
    trim.position.set(s * (W2 - 0.17 - 0.03), beltY - 0.08, zS0 + 0.25 + len / 2);
    g.add(trim);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.12), alu);
    handle.position.set(s * (W2 - 0.235), beltY - 0.14, eye.z - 0.35);
    g.add(handle);
    const spk = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), new THREE.MeshStandardMaterial({ color: '#222', map: T.mesh, roughness: 0.8 }));
    spk.position.set(s * (W2 - 0.169 - 0.03), 0.38, zS0 + 0.45);
    spk.rotation.y = -s * Math.PI / 2;
    g.add(spk);
  }

  // ---- Pédalier
  for (const [i, x] of [[0, drvX - 0.1], [1, drvX + 0.02], [2, drvX + 0.12]].slice(1)) {
    const p = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.11, 0.012, 2, 0.005), alu);
    p.position.set(x, 0.3, zS0 + 0.32);
    p.rotation.x = -0.6;
    g.add(p);
  }

  // ---- Volant à méplat + palettes + LEDs de rapport
  const sw = new THREE.Group();
  const pts = [];
  const R = 0.175;
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    let y = Math.sin(a) * R;
    let x = Math.cos(a) * R;
    if (y < -R * 0.72) {
      y = -R * 0.72;
      x = Math.cos(a) * R * 1.0;
    }
    pts.push(new THREE.Vector3(x, y, 0));
  }
  const rimCurve = new THREE.CatmullRomCurve3(pts, true);
  const rim = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 120, 0.019, 12, true), new THREE.MeshStandardMaterial({ color: '#141414', map: T.alcantara, roughness: 0.9 }));
  sw.add(rim);
  const marker = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.045), accentMat);
  marker.position.set(0, R, 0);
  sw.add(marker);
  for (const [x, y, rot] of [[-0.1, 0, 0], [0.1, 0, 0], [0, -0.08, Math.PI / 2]]) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.035, 0.018), carbon);
    sp.position.set(x * 0.85, y, -0.005);
    sp.rotation.z = rot;
    sw.add(sp);
  }
  const hub = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.09, 0.045, 3, 0.02), black);
  hub.position.z = -0.012;
  sw.add(hub);
  const hubLogo = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), new THREE.MeshBasicMaterial({ map: logoTexture(def.logo || 'oval'), transparent: true }));
  hubLogo.position.set(0, 0, 0.012);
  hubLogo.rotation.y = 0;
  sw.add(hubLogo);
  // manettino + boutons
  const mano = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d10000' }));
  mano.position.set(0.06, -0.05, 0.01);
  sw.add(mano);
  const leds = [];
  for (let k = 0; k < 9; k++) {
    const m = new THREE.MeshBasicMaterial({ color: '#111', toneMapped: false });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.006), m);
    led.position.set(-0.064 + k * 0.016, 0.06, 0.012);
    sw.add(led);
    leds.push(m);
  }
  // palettes (fixes à la colonne)
  const column = new THREE.Group();
  for (const s of [-1, 1]) {
    const pad = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.13, 0.008, 2, 0.003), carbon);
    pad.position.set(s * 0.13, 0.03, -0.05);
    column.add(pad);
  }
  const colM = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.25, 16).rotateX(Math.PI / 2), black);
  colM.position.z = -0.15;
  column.add(colM);
  const swPos = new THREE.Vector3(drvX, eye.y - 0.37, eye.z - 0.55);
  const holder = new THREE.Group();
  holder.position.copy(swPos);
  holder.lookAt(eye.x, eye.y - 0.05, eye.z + 0.4);
  holder.add(column);
  holder.add(sw);
  g.add(holder);

  // ---- Ciel de toit (alcantara) et pare-soleil
  {
    const s0 = cab.s1 - 0.02;
    const s1 = cab.s2 + 0.03;
    const pos = [];
    const idx = [];
    const N = 16;
    const M = 10;
    const p = new THREE.Vector3();
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= M; j++) {
        cabin.point(s0 + ((s1 - s0) * i) / N, -0.5 + j / M, p);
        pos.push(p.x * 0.97, p.y - 0.025, p.z);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j;
      const b = (i + 1) * (M + 1) + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const liner = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#2a2b2e', roughness: 1, side: THREE.DoubleSide }));
    g.add(liner);
    for (const s of [-1, 1]) {
      const vis = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.012, 0.13, 2, 0.005), black2);
      const pp = cabin.point(cab.s1 + 0.02, s * 0.28);
      vis.position.set(pp.x, pp.y - 0.035, pp.z + 0.05);
      vis.rotation.x = 0.05;
      g.add(vis);
    }
  }

  // ---- Rétroviseur intérieur (rendu réel vers l'arrière)
  const target = new THREE.WebGLRenderTarget(320, 96, { samples: 0 });
  const mp = cabin.point(cab.s1 + 0.003, 0);
  const mirrorPos = new THREE.Vector3(0, mp.y - 0.08, mp.z + 0.06);
  const frame = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.08, 0.025, 3, 0.012), plastic);
  frame.position.copy(mirrorPos);
  g.add(frame);
  const mirrorMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.065), new THREE.MeshBasicMaterial({ map: target.texture }));
  mirrorMesh.position.copy(mirrorPos).add(new THREE.Vector3(0, 0, 0.0135));
  mirrorMesh.scale.x = -1; // image miroir
  g.add(mirrorMesh);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 8), plastic);
  stem.position.copy(mirrorPos).add(new THREE.Vector3(0, 0.05, -0.01));
  g.add(stem);
  const mirrorCam = new THREE.PerspectiveCamera(32, 320 / 96, 0.3, 1500);

  // éclairage intérieur doux (visible en vue cockpit)
  const fill = new THREE.PointLight('#fff6ea', 0, 2.2, 1.5);
  fill.position.set(0, H - 0.25, eye.z - 0.3);
  g.add(fill);

  return {
    group: g,
    eye,
    steering: sw,
    leds,
    cluster,
    nav: { canvas: navCanvas, tex: navTex },
    mirror: { target, cam: mirrorCam, pos: mirrorPos },
    fill,
  };
}
