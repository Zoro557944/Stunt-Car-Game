// Effets : traces de pneus au sol et fumée de pneus (drift, frein à main, burnout).
import * as THREE from 'three';

function smokeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const px = 64 + (Math.random() - 0.5) * 40;
    const py = 64 + (Math.random() - 0.5) * 40;
    const r = 25 + Math.random() * 25;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    // traces
    this.MAX = 1500;
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: '#0b0b0b', transparent: true, opacity: 0.55, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    this.marks = new THREE.InstancedMesh(geo, mat, this.MAX);
    this.marks.count = 0;
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 2;
    scene.add(this.marks);
    this.next = 0;
    this.last = [null, null, null, null];
    // fumée
    this.smokeTex = smokeTexture();
    this.puffs = [];
    for (let i = 0; i < 140; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, transparent: true, depthWrite: false, color: '#dcdcdc', opacity: 0 }));
      s.visible = false;
      scene.add(s);
      this.puffs.push({ s, life: 0, max: 1, vel: new THREE.Vector3() });
    }
    this.pIdx = 0;
    this.smokeAcc = 0;
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
  }

  addMark(a, b, n) {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    if (len < 0.05 || len > 3) return;
    const mid = a.clone().add(b).multiplyScalar(0.5).addScaledVector(n, 0.02);
    const yaw = Math.atan2(d.x, d.z);
    this.q.setFromEuler(new THREE.Euler(0, yaw, 0));
    const up = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    this.q.premultiply(up);
    this.m4.compose(mid, this.q, new THREE.Vector3(0.26, 1, len + 0.04));
    this.marks.setMatrixAt(this.next, this.m4);
    this.next = (this.next + 1) % this.MAX;
    this.marks.count = Math.max(this.marks.count, this.next === 0 ? this.MAX : this.next);
    this.marks.instanceMatrix.needsUpdate = true;
  }

  puff(p, v) {
    const P = this.puffs[this.pIdx];
    this.pIdx = (this.pIdx + 1) % this.puffs.length;
    P.s.position.copy(p);
    P.s.visible = true;
    P.life = 0;
    P.max = 1.2 + Math.random() * 1.2;
    P.vel.set((Math.random() - 0.5) * 1.2 + v.x * 0.25, 0.6 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2 + v.z * 0.25);
    P.s.material.rotation = Math.random() * Math.PI * 2;
  }

  update(dt, car, skid, visual) {
    const v = car.vehicle;
    const vel = car.body.velocity;
    const speed = Math.abs(car.speed);
    const burnout = car.throttle && speed < 6 && car.rpm > 6000;
    this.smokeAcc += dt;
    const emit = this.smokeAcc > 0.035;
    if (emit) this.smokeAcc = 0;
    for (let i = 0; i < 4; i++) {
      const wi = v.wheelInfos[i];
      const rear = i >= 2;
      const marking = wi.isInContact && (skid || burnout) && (rear || car.braking) && speed > 1.5;
      if (marking) {
        const hp = wi.raycastResult.hitPointWorld;
        const n = wi.raycastResult.hitNormalWorld;
        const p = new THREE.Vector3(hp.x, hp.y, hp.z);
        const nn = new THREE.Vector3(n.x, n.y, n.z);
        if (this.last[i]) this.addMark(this.last[i], p, nn);
        this.last[i] = p;
        if (emit && rear) this.puff(p.clone().add(new THREE.Vector3(0, 0.3, 0)), vel);
      } else this.last[i] = null;
    }
    for (const P of this.puffs) {
      if (!P.s.visible) continue;
      P.life += dt;
      const t = P.life / P.max;
      if (t >= 1) {
        P.s.visible = false;
        continue;
      }
      P.s.position.addScaledVector(P.vel, dt);
      P.vel.multiplyScalar(1 - dt * 0.8);
      const sc = 0.8 + t * 4.5;
      P.s.scale.set(sc, sc, sc);
      P.s.material.opacity = 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.3)) * (1 - t);
    }
  }
}
