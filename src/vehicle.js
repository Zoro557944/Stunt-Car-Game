// Physique de la voiture (cannon-es RaycastVehicle) — indépendant du rendu.
// Convention : l'avant de la voiture est l'axe -Z local, Y vers le haut.
import * as CANNON from 'cannon-es';
import { carDims, SUSP, MODEL_Y } from './cars.js';

const HP_TO_W = 745.7;

export class Vehicle {
  constructor(world, def, materials) {
    this.world = world;
    this.def = def;
    this.mass = def.mass;
    const power = def.hp * HP_TO_W;
    this.power = power;
    this.topSpeed = def.top / 3.6;
    // Traînée calibrée pour que la vitesse de pointe soit atteinte naturellement
    this.dragK = (power * 0.92) / Math.pow(this.topSpeed, 3);
    if (def.bike) this.dragK = (power * 1.03) / Math.pow(this.topSpeed, 3); // moto légère : presque pas de résistance au roulement

    const DIM = carDims(def);
    this.dim = DIM;
    const body = new CANNON.Body({ mass: def.mass, material: materials.chassis });
    // caisse principale (du soubassement à la ligne d'épaules) + habitacle
    const bottom = MODEL_Y + 0.32; // dessous de caisse un peu relevé : ne frotte plus en haut des compressions (pentes, bol)
    const shoulder = MODEL_Y + 0.82;
    const roof = MODEL_Y + def.hgt - 0.05;
    if (def.bike) {
      // moto : une caisse étroite (moto + pilote)
      const top = MODEL_Y + def.hgt;
      body.addShape(new CANNON.Box(new CANNON.Vec3(DIM.halfW, (top - bottom) / 2, DIM.halfL)), new CANNON.Vec3(0, (top + bottom) / 2, 0));
    } else {
      body.addShape(new CANNON.Box(new CANNON.Vec3(DIM.halfW, (shoulder - bottom) / 2, DIM.halfL)), new CANNON.Vec3(0, (shoulder + bottom) / 2, DIM.cz));
      body.addShape(new CANNON.Box(new CANNON.Vec3(DIM.halfW * 0.7, (roof - shoulder) / 2, DIM.halfL * 0.38)), new CANNON.Vec3(0, (roof + shoulder) / 2, DIM.cz + 0.1));
    }
    body.angularDamping = 0.08;
    body.linearDamping = 0.0;
    body.allowSleep = false;
    body.userData = { kind: 'car' };
    this.body = body;
    this.simTime = 0;
    this.lastHit = null;
    this.roofY = def.bike ? 99 : (MODEL_Y + 0.82 + MODEL_Y + def.hgt) / 2; // au-dessus = toit / haut de l'habitacle (moto : crash seulement à l'envers / sur le côté)
    body.addEventListener('collide', (e) => {
      const c = e.contact;
      if (!c) return;
      const other = c.bi === body ? c.bj : c.bi;
      if (other.userData && other.userData.kind === 'car') return;
      // point de contact dans le repère de la voiture
      const r = c.bi === body ? c.ri : c.rj;
      const local = body.quaternion.conjugate().vmult(r);
      const up = body.quaternion.vmult(new CANNON.Vec3(0, 1, 0));
      const roof = local.y > this.roofY - 0.05 || up.y < 0.3;
      this.lastHit = { t: this.simTime, roof };
    });

    const grip = def.grip;
    const wheelOpts = {
      radius: DIM.wheelRadius,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      suspensionStiffness: 38,
      suspensionRestLength: SUSP.rest,
      frictionSlip: 3.2 * grip,
      dampingRelaxation: 2.6,
      dampingCompression: 4.2,
      maxSuspensionForce: 1e6,
      rollInfluence: def.bike ? 0 : 0.02, // moto : les forces des pneus ne la font pas basculer
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      chassisConnectionPointLocal: new CANNON.Vec3(),
      maxSuspensionTravel: 0.32,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
    };
    const vehicle = new CANNON.RaycastVehicle({
      chassisBody: body,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    });
    const y = SUSP.connY;
    // 0: AV gauche, 1: AV droite, 2: AR gauche, 3: AR droite
    const pts = [
      [-DIM.track, y, -DIM.wheelBase],
      [DIM.track, y, -DIM.wheelBase],
      [-DIM.track, y, DIM.wheelBase],
      [DIM.track, y, DIM.wheelBase],
    ];
    for (const p of pts) {
      wheelOpts.chassisConnectionPointLocal.set(p[0], p[1], p[2]);
      vehicle.addWheel(wheelOpts);
    }
    this.baseFrontSlip = 3.2 * grip;
    this.baseRearSlip = 3.2 * grip;
    vehicle.addToWorld(world);
    this.vehicle = vehicle;

    this.steer = 0;
    this.speed = 0; // m/s (signé, avant positif)
    this.rpm = 900;
    this.gear = 1;
    this.nitro = 1; // 0..1
    this.nitroActive = false;
    this.wheelSpin = [0, 0, 0, 0];
    this.groundContacts = 0;
    this.lateralSpeed = 0;
    this.throttle = 0;
    this._tmp = new CANNON.Vec3();
    this._fwd = new CANNON.Vec3();
    this._right = new CANNON.Vec3();
    this._up = new CANNON.Vec3();
  }

  place(x, y, z, yaw = 0) {
    const b = this.body;
    b.position.set(x, y, z);
    b.quaternion.setFromEuler(0, yaw, 0);
    b.velocity.set(0, 0, 0);
    b.angularVelocity.set(0, 0, 0);
    b.force.set(0, 0, 0);
    b.torque.set(0, 0, 0);
  }

  remove() {
    this.vehicle.removeFromWorld(this.world);
  }

  axes() {
    const q = this.body.quaternion;
    q.vmult(this._tmp.set(0, 0, -1), this._fwd);
    q.vmult(this._tmp.set(1, 0, 0), this._right);
    q.vmult(this._tmp.set(0, 1, 0), this._up);
    return { fwd: this._fwd, right: this._right, up: this._up };
  }

  // input: { throttle, brake, steer (-1 gauche..1 droite), handbrake, nitro, pitch, roll }
  update(input, dt) {
    const b = this.body;
    const v = this.vehicle;
    const { fwd, right, up } = this.axes();
    const vel = b.velocity;
    const speed = vel.length();
    this.speed = vel.dot(fwd);
    this.lateralSpeed = vel.dot(right);

    let contacts = 0;
    for (const w of v.wheelInfos) if (w.isInContact) contacts++;
    this.groundContacts = contacts;

    // --- Direction : angle réduit avec la vitesse
    const maxSteer = 0.6 / (1 + Math.abs(this.speed) / 22);
    const target = -input.steer * maxSteer; // valeur positive = gauche
    const rate = input.steer !== 0 ? 3.2 : 5.0;
    this.steer += Math.max(-rate * dt, Math.min(rate * dt, target - this.steer));
    v.setSteeringValue(this.steer, 0);
    v.setSteeringValue(this.steer, 1);

    // --- Moteur (puissance constante, limitée par l'adhérence)
    const fwdSpeed = this.speed;
    let drive = 0;
    let brake = 0;
    const nitroOn = input.nitro && this.nitro > 0.01 && input.throttle > 0;
    this.nitroActive = nitroOn;
    if (nitroOn) this.nitro = Math.max(0, this.nitro - dt * 0.22);
    else this.nitro = Math.min(1, this.nitro + dt * 0.05);

    const power = this.power * (nitroOn ? 1.6 : 1);
    const tractionMax = this.mass * 9.82 * (this.def.drive === 'AWD' ? 1.15 : 0.98) * (0.6 + 0.4 * this.def.grip) * (nitroOn ? 1.2 : 1);
    if (input.throttle > 0) {
      drive = Math.min(tractionMax, power / Math.max(Math.abs(fwdSpeed), 6)) * input.throttle;
      if (fwdSpeed < -1) {
        brake = 1;
        drive = 0;
      }
    }
    if (input.brake > 0) {
      if (fwdSpeed > 1) {
        brake = input.brake;
      } else {
        // marche arrière limitée à ~45 km/h
        drive = fwdSpeed > -12.5 ? -this.mass * 4.5 * input.brake : 0;
      }
    }
    this.throttle = Math.abs(drive) > 0 ? 1 : 0;

    const awd = this.def.drive === 'AWD';
    const perWheel = drive / (awd ? 4 : 2);
    for (let i = 0; i < 4; i++) {
      const isRear = i >= 2;
      v.applyEngineForce(awd || isRear ? perWheel : 0, i);
    }
    // Frein « Formule 1 » : plus de freinage à l'avant (64 %) qu'à l'arrière (36 %) + ABS : une roue qui
    // commence à glisser est relâchée un instant, puis le freinage revient. Pas de blocage, pas de dérapage.
    const brakeForce = this.mass * 9.82 * 1.15 / 4;
    const BIAS = [1.28, 1.28, 0.72, 0.72];
    if (!this.abs) this.abs = [1, 1, 1, 1];
    for (let i = 0; i < 4; i++) {
      const wi = v.wheelInfos[i];
      if (brake > 0 && wi.sliding) this.abs[i] = Math.max(0.7, this.abs[i] - 5 * dt);
      else this.abs[i] = Math.min(1, this.abs[i] + 6 * dt);
      v.setBrake(brake * brakeForce * BIAS[i] * this.abs[i] * dt, i);
    }
    if (brake === 0 && input.throttle === 0 && input.brake === 0) {
      // frein moteur léger
      for (let i = 0; i < 4; i++) v.setBrake(this.mass * 0.6 / 4 * dt, i);
    }
    // Frein à main : bloque l'arrière et réduit l'adhérence arrière (drift)
    const hb = input.handbrake ? 1 : 0;
    this.braking = brake > 0 || hb > 0;
    v.wheelInfos[0].frictionSlip = this.baseFrontSlip;
    v.wheelInfos[1].frictionSlip = this.baseFrontSlip;
    v.wheelInfos[2].frictionSlip = this.baseRearSlip * (hb ? 0.42 : 1);
    v.wheelInfos[3].frictionSlip = this.baseRearSlip * (hb ? 0.42 : 1);
    // Freinage (sans frein à main) : contrôle de stabilité, l'arrière garde son adhérence et la glisse sur le
    // côté est vite rattrapée -> la voiture freine en tournant sans partir en drift.
    if (brake > 0 && !hb && contacts >= 3 && fwdSpeed > 1) {
      v.wheelInfos[2].frictionSlip = this.baseRearSlip * 1.35;
      v.wheelInfos[3].frictionSlip = this.baseRearSlip * 1.35;
      const lat = vel.dot(right);
      const k = Math.min(1, 7 * dt);
      vel.x -= right.x * lat * k;
      vel.z -= right.z * lat * k;
      // freinage en virage : les pneus partagent leur adhérence entre tourner et freiner ; l'ABS garde un
      // freinage franc (sinon la voiture freinait trop peu en tournant)
      const turnK = Math.min(1, Math.abs(input.steer));
      const extra = this.mass * 4.5 * brake * turnK;
      b.applyForce(this._tmp.set(-fwd.x * extra, 0, -fwd.z * extra));
      // rotation (lacet) ramenée vers celle que donne le volant
      const yawRate = b.angularVelocity.dot(up);
      const wanted = (fwdSpeed * Math.tan(this.steer)) / (this.def.wb || 2.6);
      const dy = (wanted - yawRate) * Math.min(1, 5 * dt);
      b.angularVelocity.x += up.x * dy;
      b.angularVelocity.y += up.y * dy;
      b.angularVelocity.z += up.z * dy;
    }
    if (hb) {
      v.setBrake(this.mass * 9.82 * 0.6 / 2 * dt, 2);
      v.setBrake(this.mass * 9.82 * 0.6 / 2 * dt, 3);
      v.applyEngineForce(0, 2);
      v.applyEngineForce(0, 3);
    }

    // --- Aérodynamique : traînée + appui
    const dragMag = this.dragK * speed * speed + (contacts > 0 ? this.mass * 0.12 : 0);
    if (speed > 0.1) {
      this._tmp.copy(vel);
      this._tmp.scale(-dragMag / speed, this._tmp);
      b.applyForce(this._tmp);
    }
    if (contacts > 0) {
      const down = 0.9 * speed * speed * this.def.grip * (this.def.bike ? this.mass / 1500 : 1); // appui aéro (coupé dans le bol : sinon les suspensions s'écrasent) ; moto : proportionnel à son poids
      b.applyForce(this._tmp.set(-up.x * down, -up.y * down, -up.z * down));
    }

    this.simTime += dt;
    // En l'air : contrôle très doux (←/→) pour remettre la voiture droite. On vise une rotation lente
    // (0,35 rad/s max, ~20°/s), atteinte progressivement : impossible de partir en vrille incontrôlable.
    if (contacts === 0 && input.roll) {
      const av = b.angularVelocity;
      const cur = av.x * fwd.x + av.y * fwd.y + av.z * fwd.z; // rotation actuelle autour de l'axe avant
      const target = Math.max(-1, Math.min(1, input.roll)) * 0.35;
      const dv = Math.max(-0.8 * dt, Math.min(0.8 * dt, target - cur));
      av.x += fwd.x * dv;
      av.y += fwd.y * dv;
      av.z += fwd.z * dv;
    }
    if (this.def.bike) {
      // moto : reste droite (l'inclinaison dans les virages est seulement visuelle)
      const tilt = Math.asin(Math.max(-1, Math.min(1, right.y)));
      const av = b.angularVelocity;
      const rollRate = av.x * fwd.x + av.y * fwd.y + av.z * fwd.z;
      const kk = contacts >= 1 ? 1 : 0.25;
      const k = (tilt * this.mass * 30 - rollRate * this.mass * 5) * kk;
      b.torque.vadd(this._tmp.set(fwd.x * k, fwd.y * k, fwd.z * k), b.torque);
    }
    if (contacts >= 2) {
      // Stabilisation anti-tonneau au sol
      const av = b.angularVelocity;
      const rollRate = av.dot(fwd);
      const k = -rollRate * this.mass * 0.6;
      b.torque.vadd(this._tmp.set(fwd.x * k, fwd.y * k, fwd.z * k), b.torque);
    }

    // --- Boîte de vitesses simulée (pour le son et l'affichage)
    const ratio = Math.abs(fwdSpeed) / this.topSpeed;
    const gears = [0, 0.16, 0.3, 0.44, 0.58, 0.72, 0.86, 1.01];
    let g = 1;
    while (g < 7 && ratio > gears[g]) g++;
    this.gear = fwdSpeed < -0.5 && input.brake > 0 ? -1 : g;
    const lo = gears[g - 1];
    const hi = gears[g];
    let frac = (ratio - lo) / (hi - lo);
    if (contacts === 0 && input.throttle) frac = Math.min(1, frac + 0.4);
    const targetRpm = 1000 + Math.max(0, Math.min(1, frac)) * 7000 + (input.throttle ? 400 : 0);
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 8);

    // rotation des roues (visuel)
    for (let i = 0; i < 4; i++) {
      const w = v.wheelInfos[i];
      let s = fwdSpeed;
      if (w.sliding && w.engineForce !== 0) s += Math.sign(w.engineForce) * 12;
      if (w.brake > Math.abs(w.engineForce) && hb && i >= 2) s = 0;
      this.wheelSpin[i] += (s / this.dim.wheelRadius) * dt;
    }
  }

  // Anti-traversée à grande vitesse : avant chaque pas de physique, on regarde si la caisse va heurter un
  // mur pendant ce pas (3 rayons dans le sens du déplacement). Si oui, on retire la vitesse dirigée vers le
  // mur : la voiture s'arrête contre la façade au lieu de passer au travers (puis sous le sol).
  preventTunnel(world, dt) {
    const b = this.body;
    const v = b.velocity;
    const sp = Math.hypot(v.x, v.z);
    if (sp < 12) return;
    if (!this._ccd) this._ccd = { res: new CANNON.RaycastResult(), from: new CANNON.Vec3(), to: new CANNON.Vec3() };
    const C = this._ccd;
    const dx = v.x / sp;
    const dz = v.z / sp;
    const reach = sp * dt * 1.5 + this.dim.halfL + 0.3;
    const side = this.dim.halfW * 0.85;
    const y = b.position.y + 0.05;
    for (const s of [0, -1, 1]) {
      const ox = b.position.x - dz * side * s;
      const oz = b.position.z + dx * side * s;
      C.from.set(ox, y, oz);
      C.to.set(ox + dx * reach, y, oz + dz * reach);
      C.res.reset();
      world.raycastClosest(C.from, C.to, { collisionFilterMask: 1, skipBackfaces: true }, C.res);
      if (!C.res.hasHit) continue;
      const n = C.res.hitNormalWorld;
      if (Math.abs(n.y) > 0.5) continue; // pente / tremplin : les roues s'en chargent
      const into = v.x * n.x + v.z * n.z;
      if (into >= 0) continue;
      // distance restante avant que l'avant de la caisse touche le mur
      const gap = C.res.distance - this.dim.halfL;
      const step = sp * dt;
      if (gap > step) continue;
      // on garde juste ce qu'il faut pour arriver au contact, le reste de la vitesse vers le mur est retiré
      const keep = Math.max(0, gap) / Math.max(step, 1e-3);
      const remove = into * (1 - keep);
      v.x -= n.x * remove;
      v.z -= n.z * remove;
      return;
    }
  }

  isSliding() {
    return this.groundContacts >= 3 && Math.abs(this.lateralSpeed) > 4.5 && Math.abs(this.speed) > 8;
  }
}
