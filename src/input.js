// Entrées clavier + boutons tactiles (mobile / tablette).
export class Input {
  constructor() {
    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false, hb: false, nitro: false };
    this.pressed = new Set(); // touches pressées une fois (actions)
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const k = e.code;
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    this.steerSmooth = 0;
  }

  has(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  consume(code) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  endFrame() {
    this.pressed.clear();
  }

  // Lecture des commandes de conduite (AZERTY et QWERTY supportés)
  read(dt) {
    const t = this.touch;
    const gas = this.has('KeyW', 'KeyZ', 'ArrowUp') || t.gas;
    const brake = this.has('KeyS', 'ArrowDown') || t.brake;
    const left = this.has('KeyA', 'KeyQ', 'ArrowLeft') || t.left;
    const right = this.has('KeyD', 'ArrowRight') || t.right;
    const target = (right ? 1 : 0) - (left ? 1 : 0);
    // lissage de la direction au clavier
    const speed = target === 0 ? 8 : 4.5;
    this.steerSmooth += Math.max(-speed * dt, Math.min(speed * dt, target - this.steerSmooth));
    // Contrôle en l'air : flèches / ZQSD pour pencher la voiture
    const pitch = (this.has('KeyW', 'KeyZ', 'ArrowUp') || t.gas ? -1 : 0) + (this.has('KeyS', 'ArrowDown') || t.brake ? 1 : 0);
    return {
      throttle: gas ? 1 : 0,
      brake: brake ? 1 : 0,
      steer: this.steerSmooth,
      handbrake: this.has('Space') || t.hb,
      nitro: this.has('ShiftLeft', 'ShiftRight') || t.nitro,
      pitch,
      // en l'air, ←/→ seul ne fait RIEN (la voiture ne tourne pas) ;
      // figures volontaires : frein à main + ←/→ = tonneau, nitro + ←/→ = vrille
      roll: this.has('Space') || t.hb ? target : 0,
      yawAir: !(this.has('Space') || t.hb) && (this.has('ShiftLeft', 'ShiftRight') || t.nitro) ? -target : 0,
    };
  }

  bindTouch(root) {
    const map = { left: 'left', right: 'right', gas: 'gas', brake: 'brake', hb: 'hb', nitro: 'nitro' };
    root.querySelectorAll('[data-touch]').forEach((el) => {
      const key = map[el.dataset.touch];
      const on = (e) => {
        e.preventDefault();
        this.touch[key] = true;
        el.classList.add('on');
      };
      const off = (e) => {
        e.preventDefault();
        this.touch[key] = false;
        el.classList.remove('on');
      };
      el.addEventListener('touchstart', on, { passive: false });
      el.addEventListener('touchend', off, { passive: false });
      el.addEventListener('touchcancel', off, { passive: false });
      el.addEventListener('mousedown', on);
      el.addEventListener('mouseup', off);
      el.addEventListener('mouseleave', off);
    });
  }
}
