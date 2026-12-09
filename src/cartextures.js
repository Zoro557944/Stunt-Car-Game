// Textures procédurales pour les voitures : pneus, disques, cuir, alcantara, grilles, logos, plaques.
import * as THREE from 'three';

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function toTex(c, srgb = true, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let cache = null;
export function carTextures() {
  if (cache) return cache;
  const T = {};
  // Bande de roulement (u = circonférence, v = largeur)
  {
    const [c, x] = cv(512, 128);
    x.fillStyle = '#1a1a1a';
    x.fillRect(0, 0, 512, 128);
    x.fillStyle = '#0c0c0c';
    for (let i = 0; i < 512; i += 16) {
      x.fillRect(i, 18, 4, 92);
      x.beginPath();
      x.moveTo(i + 8, 0);
      x.lineTo(i + 14, 0);
      x.lineTo(i + 4, 28);
      x.lineTo(i - 2, 28);
      x.fill();
      x.beginPath();
      x.moveTo(i + 8, 128);
      x.lineTo(i + 14, 128);
      x.lineTo(i + 4, 100);
      x.lineTo(i - 2, 100);
      x.fill();
    }
    x.fillRect(0, 40, 512, 5);
    x.fillRect(0, 84, 512, 5);
    T.tread = toTex(c);
  }
  // Flanc du pneu avec inscriptions (texture radiale)
  {
    const [c, x] = cv(512, 512);
    x.fillStyle = '#161616';
    x.fillRect(0, 0, 512, 512);
    x.translate(256, 256);
    x.fillStyle = '#5a5a5a';
    x.font = 'bold 30px Arial';
    x.textAlign = 'center';
    const txt = ['P ZERO', 'CORSA', '305/30 ZR20', 'STUNT'];
    for (let k = 0; k < 4; k++) {
      x.save();
      x.rotate((k / 4) * Math.PI * 2);
      x.fillText(txt[k], 0, -205);
      x.restore();
    }
    T.sidewall = toTex(c, true);
  }
  // Disque de frein percé (radial)
  {
    const [c, x] = cv(256, 256);
    x.fillStyle = '#6d6f72';
    x.fillRect(0, 0, 256, 256);
    const g = x.createRadialGradient(128, 128, 30, 128, 128, 128);
    g.addColorStop(0, '#3a3b3d');
    g.addColorStop(0.45, '#3a3b3d');
    g.addColorStop(0.47, '#8a8c90');
    g.addColorStop(1, '#55575b');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    x.fillStyle = '#1b1b1c';
    for (let r = 72; r < 124; r += 12) {
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2 + r * 0.05;
        x.beginPath();
        x.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 2.6, 0, Math.PI * 2);
        x.fill();
      }
    }
    x.strokeStyle = 'rgba(255,255,255,0.08)';
    for (let r = 64; r < 128; r += 2) {
      x.beginPath();
      x.arc(128, 128, r, 0, Math.PI * 2);
      x.stroke();
    }
    T.disc = toTex(c);
  }
  // Cuir perforé
  {
    const [c, x] = cv(256, 256);
    x.fillStyle = '#808080';
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6000; i++) {
      const v = 110 + Math.random() * 40;
      x.fillStyle = `rgb(${v},${v},${v})`;
      x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    x.fillStyle = 'rgba(0,0,0,0.45)';
    for (let yy = 6; yy < 256; yy += 12) for (let xx = (yy / 12) % 2 ? 6 : 12; xx < 256; xx += 12) {
      x.beginPath();
      x.arc(xx, yy, 1.6, 0, Math.PI * 2);
      x.fill();
    }
    T.leather = toTex(c, true, 3, 3);
  }
  // Alcantara
  {
    const [c, x] = cv(256, 256);
    x.fillStyle = '#7a7a7a';
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 20000; i++) {
      const v = 100 + Math.random() * 50;
      x.fillStyle = `rgba(${v},${v},${v},0.5)`;
      x.fillRect(Math.random() * 256, Math.random() * 256, 1, 1 + Math.random() * 2);
    }
    T.alcantara = toTex(c, true, 4, 4);
  }
  // Grille nid d'abeille (prises d'air)
  {
    const [c, x] = cv(128, 128);
    x.fillStyle = '#050505';
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#2a2a2c';
    x.lineWidth = 2.2;
    const r = 8;
    for (let row = -1; row < 10; row++) {
      for (let col = -1; col < 10; col++) {
        const cx = col * r * 1.732 + (row % 2 ? r * 0.866 : 0);
        const cy = row * r * 1.5;
        x.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
          x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        x.closePath();
        x.stroke();
      }
    }
    T.mesh = toTex(c, true, 1, 1);
  }
  // Ouïes (lamelles)
  {
    const [c, x] = cv(64, 64);
    x.fillStyle = '#060606';
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#2b2c2f';
    for (let i = 0; i < 64; i += 8) x.fillRect(0, i, 64, 3);
    T.louver = toTex(c);
  }
  cache = T;
  return T;
}

// Badges de marque (inventés) dessinés sur canvas
const logoCache = new Map();
export function logoTexture(kind, color = '#d8b040', bg = '#111') {
  const key = kind + color + bg;
  if (logoCache.has(key)) return logoCache.get(key);
  const [c, x] = cv(256, 256);
  x.clearRect(0, 0, 256, 256);
  x.translate(128, 128);
  const metal = x.createLinearGradient(-100, -100, 100, 100);
  metal.addColorStop(0, '#f4f4f4');
  metal.addColorStop(0.5, '#9a9da2');
  metal.addColorStop(1, '#e6e6e6');
  x.lineWidth = 10;
  x.strokeStyle = metal;
  x.fillStyle = bg;
  const shield = () => {
    x.beginPath();
    x.moveTo(-80, -100);
    x.lineTo(80, -100);
    x.lineTo(80, 10);
    x.quadraticCurveTo(80, 80, 0, 110);
    x.quadraticCurveTo(-80, 80, -80, 10);
    x.closePath();
  };
  if (kind === 'bull' || kind === 'crest' || kind === 'horse') {
    shield();
    x.fillStyle = kind === 'horse' ? '#f2c200' : bg;
    x.fill();
    x.stroke();
    x.fillStyle = kind === 'horse' ? '#111' : color;
    x.font = 'bold 120px Georgia';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(kind === 'bull' ? '♉' : kind === 'horse' ? '♞' : '♛', 0, 8);
  } else if (kind === 'star' || kind === 'trident' || kind === 'rings4' || kind === 'swoosh' || kind === 'wings' || kind === 'snake' || kind === 'flag' || kind === 'ring' || kind === 'oval') {
    x.beginPath();
    if (kind === 'oval') x.ellipse(0, 0, 120, 80, 0, 0, Math.PI * 2);
    else x.arc(0, 0, 110, 0, Math.PI * 2);
    x.fillStyle = kind === 'oval' ? '#b0141c' : bg;
    x.fill();
    x.stroke();
    x.fillStyle = metal;
    x.strokeStyle = metal;
    x.font = 'bold 110px Georgia';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const glyph = { star: '✦', trident: 'Ψ', swoosh: '〜', wings: '❦', snake: 'ᔕ', flag: '⚑', ring: 'X', oval: 'B', rings4: '∞' }[kind];
    x.fillText(glyph, 0, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  logoCache.set(key, t);
  return t;
}

export function plateTexture(text) {
  const [c, x] = cv(512, 112);
  x.fillStyle = '#f7f7f2';
  x.fillRect(0, 0, 512, 112);
  x.fillStyle = '#1844a8';
  x.fillRect(0, 0, 52, 112);
  x.fillStyle = '#ffdd33';
  x.font = 'bold 22px Arial';
  x.textAlign = 'center';
  x.fillText('F', 26, 90);
  x.strokeStyle = '#222';
  x.lineWidth = 4;
  x.strokeRect(2, 2, 508, 108);
  x.fillStyle = '#111';
  x.font = 'bold 74px "Arial Narrow", Arial';
  x.fillText(text, 284, 82);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
