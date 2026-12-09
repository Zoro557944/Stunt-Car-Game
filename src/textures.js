// Textures générées procéduralement (canvas) : pas besoin de fichiers images.
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function noise(ctx, w, h, base, variance, count, size = 2) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < count; i++) {
    const v = (Math.random() - 0.5) * variance;
    ctx.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v)})`;
    const s = size * (0.5 + Math.random());
    ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

function tex(c, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeTextures() {
  const T = {};

  // Herbe
  {
    const [c, ctx] = canvas(256, 256);
    noise(ctx, 256, 256, '#4f8a35', 0.18, 9000, 2);
    for (let i = 0; i < 1400; i++) {
      ctx.strokeStyle = Math.random() < 0.5 ? 'rgba(40,90,25,0.5)' : 'rgba(120,170,70,0.35)';
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 3, y - 3 - Math.random() * 4);
      ctx.stroke();
    }
    T.grass = tex(c);
  }
  // Herbe de parc (plus claire)
  {
    const [c, ctx] = canvas(256, 256);
    noise(ctx, 256, 256, '#5da13e', 0.15, 8000, 2);
    T.parkGrass = tex(c);
  }
  // Asphalte
  {
    const [c, ctx] = canvas(256, 256);
    noise(ctx, 256, 256, '#3a3c40', 0.22, 14000, 1.6);
    T.asphalt = tex(c);
  }
  // Route avec marquage (texture orientée le long de V)
  {
    const [c, ctx] = canvas(128, 256);
    noise(ctx, 128, 256, '#3b3d42', 0.2, 6000, 1.5);
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(4, 0, 4, 256);
    ctx.fillRect(120, 0, 4, 256);
    ctx.fillStyle = '#f2c200';
    ctx.fillRect(61, 0, 6, 150);
    T.road = tex(c);
  }
  // Béton
  {
    const [c, ctx] = canvas(256, 256);
    noise(ctx, 256, 256, '#a7a9a6', 0.14, 9000, 2);
    ctx.strokeStyle = 'rgba(60,60,60,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 256, 256);
    T.concrete = tex(c);
  }
  // Terre
  {
    const [c, ctx] = canvas(256, 256);
    noise(ctx, 256, 256, '#8a5a33', 0.25, 12000, 3);
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = `rgba(60,35,15,${Math.random() * 0.4})`;
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    T.dirt = tex(c);
  }
  // Piste d'aéroport (le long de U)
  {
    const [c, ctx] = canvas(512, 128);
    noise(ctx, 512, 128, '#2f3134', 0.2, 12000, 1.5);
    ctx.fillStyle = '#f4f4f4';
    for (let x = 0; x < 512; x += 64) ctx.fillRect(x + 8, 61, 36, 6);
    ctx.fillRect(0, 6, 512, 4);
    ctx.fillRect(0, 118, 512, 4);
    T.runway = tex(c);
  }
  // Rampe (bandes jaunes / noires)
  {
    const [c, ctx] = canvas(128, 128);
    noise(ctx, 128, 128, '#9a9c9e', 0.15, 3000, 2);
    ctx.fillStyle = '#f2c200';
    ctx.fillRect(0, 0, 128, 14);
    ctx.fillStyle = '#111';
    for (let x = 0; x < 128; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 16, 0);
      ctx.lineTo(x + 8, 14);
      ctx.lineTo(x - 8, 14);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    for (let y = 20; y < 128; y += 18) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
    T.ramp = tex(c);
  }
  return T;
}

// Texture de façade d'immeuble avec fenêtres
const facadeCache = new Map();
export function facadeTexture(wallColor, glassColor, style = 0) {
  const key = wallColor + glassColor + style;
  if (facadeCache.has(key)) return facadeCache.get(key);
  const [c, ctx] = canvas(128, 128);
  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, 128, 128);
  if (style === 0) {
    // fenêtres individuelles (4x4 par tuile = 4 étages)
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const lit = Math.random() < 0.15;
        ctx.fillStyle = lit ? '#f7e7a8' : glassColor;
        ctx.fillRect(x * 32 + 6, y * 32 + 7, 20, 18);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(x * 32 + 6, y * 32 + 7, 20, 4);
      }
    }
  } else if (style === 1) {
    // bandes vitrées (bureaux)
    for (let y = 0; y < 4; y++) {
      ctx.fillStyle = glassColor;
      ctx.fillRect(0, y * 32 + 8, 128, 20);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(0, y * 32 + 8, 128, 5);
      ctx.fillStyle = wallColor;
      for (let x = 0; x < 128; x += 32) ctx.fillRect(x, y * 32 + 8, 3, 20);
    }
  } else {
    // mur vitré complet (tour)
    ctx.fillStyle = glassColor;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = wallColor;
    ctx.lineWidth = 3;
    for (let i = 0; i <= 128; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();
    }
    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,0.25)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const t = tex(c);
  facadeCache.set(key, t);
  return t;
}
