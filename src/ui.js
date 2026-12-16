import { SNOW } from './season.js';
import { exportCode, importCode, accessHash, ACCESS_HASH } from './save.js';
import { BUILD_ID } from './version.js';
// Interface : HUD, compteur, minicarte, menus (garage, quêtes, carte, options).
import { CARS, BIKES, VEHICLES, PAINTS, CREDITS } from './cars.js';
import { DAILY_BONUS } from './quests.js';
import { RIDER_PARTS, VISORS } from './rider.js';
import thumbsJpg from '../assets/car_thumbs.jpg';
import bikeThumbsJpg from '../assets/bike_thumbs.jpg';

// planches de vignettes : voitures (5 x 4, dans l'ordre de CARS), motos (5 x 2, place donnée par def.thumb)
const THUMBS = URL.createObjectURL(new Blob([thumbsJpg], { type: 'image/jpeg' }));
const BIKE_THUMBS = URL.createObjectURL(new Blob([bikeThumbsJpg], { type: 'image/jpeg' }));
function thumbStyle(i) {
  return `background-image:url(${THUMBS});background-position:${(i % 5) * 25}% ${Math.floor(i / 5) * (100 / 3)}%`;
}
function bikeThumbStyle(i) {
  return `background-image:url(${BIKE_THUMBS});background-size:500% 200%;background-position:${(i % 5) * 25}% ${Math.floor(i / 5) * 100}%`;
}
const RIDER_PRICE = 300; // prix de chaque élément de la tenue du pilote modifié
import { saveModel, deleteModel } from './carglb.js';
import { SPAWNS, MAP_HALF } from './world.js';

const $ = (sel) => document.querySelector(sel);
const fmt = (n) => Math.round(n).toLocaleString('fr-FR');

export class UI {
  constructor(game) {
    this.game = game;
    this.el = {
      money: $('#money'),
      zone: $('#zone'),
      cam: $('#camname'),
      popup: $('#popup'),
      toasts: $('#toasts'),
      qhud: $('#qhud'),
      speedo: $('#speedo'),
      mini: $('#minimap'),
      menu: $('#menu'),
      menuBody: $('#menu-body'),
      drift: $('#drift'),
      air: $('#airtime'),
      hint: $('#hint'),
    };
    this.speedCtx = this.el.speedo.getContext('2d');
    this.miniCtx = this.el.mini.getContext('2d');
    this.popupTimer = 0;
    this.tab = 'garage';
    this.displayMoney = game.save.money;
    this.qhudTimer = 0;
    this.camTimer = 0;
    document.querySelectorAll('[data-tab]').forEach((b) =>
      b.addEventListener('click', () => this.openMenu(b.dataset.tab)),
    );
    $('#menu-close').addEventListener('click', () => this.closeMenu());
    document.querySelectorAll('[data-open]').forEach((b) =>
      b.addEventListener('click', () => this.openMenu(b.dataset.open)),
    );
    // un appui sur la minicarte ouvre la grande carte
    this.el.mini.addEventListener('click', () => this.openMenu('map'));
  }

  // ---------- Minicarte ----------
  buildMapImage(mapItems) {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const s = size / (MAP_HALF * 2);
    ctx.fillStyle = SNOW ? '#dfe6ee' : '#4c7f36'; // neige (Noël) ou herbe
    ctx.fillRect(0, 0, size, size);
    const draw = (it) => {
      ctx.save();
      ctx.translate((it.x + MAP_HALF) * s, (it.z + MAP_HALF) * s);
      ctx.rotate(-(it.rot || 0));
      ctx.fillStyle = it.c;
      if (it.t === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, it.r * s, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect((-it.w / 2) * s, (-it.d / 2) * s, Math.max(1, it.w * s), Math.max(1, it.d * s));
      }
      ctx.restore();
    };
    mapItems.filter((i) => i.ground).forEach(draw);
    mapItems.filter((i) => !i.ground).forEach(draw);
    // arbres
    ctx.fillStyle = '#2d5e22';
    for (const [x, z] of this.game.trees || []) ctx.fillRect((x + MAP_HALF) * s - 1, (z + MAP_HALF) * s - 1, 2, 2);
    this.mapImage = c;
    this.mapScale = s;
  }

  drawMinimap(x, z, heading) {
    const ctx = this.miniCtx;
    const W = this.el.mini.width;
    const s = this.mapScale;
    const zoom = 1.6; // pixels minicarte par pixel de carte
    ctx.save();
    ctx.clearRect(0, 0, W, W);
    ctx.beginPath();
    ctx.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = SNOW ? '#d3dbe4' : '#3b6a2a';
    ctx.fillRect(0, 0, W, W);
    ctx.translate(W / 2, W / 2);
    ctx.rotate(heading);
    ctx.scale(zoom, zoom);
    ctx.translate(-(x + MAP_HALF) * s, -(z + MAP_HALF) * s);
    ctx.drawImage(this.mapImage, 0, 0);
    // étoiles restantes
    ctx.fillStyle = '#ffd400';
    for (const st of this.game.stars) {
      if (st.found) continue;
      ctx.beginPath();
      ctx.arc((st.x + MAP_HALF) * s, (st.z + MAP_HALF) * s, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // flèche joueur
    ctx.save();
    ctx.translate(W / 2, W / 2);
    ctx.fillStyle = '#ff3b3b';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
    ctx.stroke();
    // Nord
    ctx.save();
    ctx.translate(W / 2, W / 2);
    ctx.rotate(heading);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, -W / 2 + 16);
    ctx.restore();
  }

  // ---------- Compteur ----------
  drawSpeedo(car) {
    const ctx = this.speedCtx;
    const W = this.el.speedo.width;
    const c = W / 2;
    const kmh = Math.abs(car.speed * 3.6);
    const maxK = Math.ceil(car.def.top / 50) * 50 + 20;
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.translate(c, c);
    ctx.fillStyle = 'rgba(10,12,18,0.72)';
    ctx.beginPath();
    ctx.arc(0, 0, c - 4, 0, Math.PI * 2);
    ctx.fill();
    const a0 = Math.PI * 0.75;
    const a1 = Math.PI * 2.25;
    // arc rpm
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(0, 0, c - 16, a0, a1);
    ctx.stroke();
    const rf = Math.min(1, car.rpm / 8500);
    ctx.strokeStyle = rf > 0.85 ? '#ff3b3b' : '#ffb000';
    ctx.beginPath();
    ctx.arc(0, 0, c - 16, a0, a0 + (a1 - a0) * rf);
    ctx.stroke();
    // graduations
    ctx.fillStyle = '#ddd';
    ctx.font = `${Math.round(W * 0.055)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let v = 0; v <= maxK; v += 50) {
      const a = a0 + (a1 - a0) * (v / maxK);
      ctx.strokeStyle = '#ccc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (c - 26), Math.sin(a) * (c - 26));
      ctx.lineTo(Math.cos(a) * (c - 34), Math.sin(a) * (c - 34));
      ctx.stroke();
      if (v % 100 === 0) ctx.fillText(v, Math.cos(a) * (c - 46), Math.sin(a) * (c - 46));
    }
    // aiguille
    const a = a0 + (a1 - a0) * Math.min(1, kmh / maxK);
    ctx.strokeStyle = '#ff2d2d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * (c - 24), Math.sin(a) * (c - 24));
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    // texte
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.round(W * 0.17)}px sans-serif`;
    ctx.fillText(Math.round(kmh), 0, c * 0.42);
    ctx.font = `${Math.round(W * 0.06)}px sans-serif`;
    ctx.fillStyle = '#aaa';
    ctx.fillText('km/h', 0, c * 0.62);
    ctx.font = `bold ${Math.round(W * 0.1)}px sans-serif`;
    ctx.fillStyle = '#ffb000';
    ctx.fillText(car.gear === -1 ? 'R' : car.gear, 0, -c * 0.38);
    // nitro
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(-c * 0.5, c * 0.75, c, 7);
    ctx.fillStyle = car.nitroActive ? '#7df9ff' : '#2fa8ff';
    ctx.fillRect(-c * 0.5, c * 0.75, c * car.nitro, 7);
    ctx.restore();
  }

  // ---------- HUD ----------
  update(dt, info) {
    const g = this.game;
    // argent animé
    this.displayMoney += (g.save.money - this.displayMoney) * Math.min(1, dt * 6);
    if (Math.abs(g.save.money - this.displayMoney) < 1) this.displayMoney = g.save.money;
    this.el.money.textContent = fmt(this.displayMoney) + ' $';
    this.el.zone.textContent = info.zone;
    if (this.popupTimer > 0) {
      this.popupTimer -= dt;
      if (this.popupTimer <= 0) this.el.popup.classList.remove('show');
    }
    if (this.camTimer > 0) {
      this.camTimer -= dt;
      if (this.camTimer <= 0) this.el.cam.classList.remove('show');
    }
    this.el.drift.style.opacity = info.drift > 5 ? 1 : 0;
    if (info.drift > 5) this.el.drift.textContent = `DRIFT ${Math.round(info.drift)} m`;
    this.el.air.style.opacity = info.air > 0.5 ? 1 : 0;
    if (info.air > 0.5) this.el.air.textContent = `EN L'AIR ${info.air.toFixed(1)} s`;
    this.qhudTimer -= dt;
    if (this.qhudTimer <= 0) {
      this.qhudTimer = 0.5;
      this.renderQuestHud();
    }
  }

  showCamera(name) {
    this.el.cam.textContent = '🎥 ' + name;
    this.el.cam.classList.add('show');
    this.camTimer = 1.5;
  }

  popup(lines, color = '#ffd400') {
    this.el.popup.innerHTML = lines.map((l, i) => `<div class="${i === 0 ? 'big' : ''}">${l}</div>`).join('');
    this.el.popup.style.color = color;
    this.el.popup.classList.remove('show');
    void this.el.popup.offsetWidth;
    this.el.popup.classList.add('show');
    this.popupTimer = 2.6;
  }

  toast(title, text, cls = '') {
    const d = document.createElement('div');
    d.className = 'toast ' + cls;
    d.innerHTML = `<b>${title}</b><span>${text}</span>`;
    this.el.toasts.appendChild(d);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 3800);
    setTimeout(() => d.remove(), 4400);
  }

  renderQuestHud() {
    const qm = this.game.quests;
    const daily = qm.daily();
    const nd = daily.filter((q) => qm.dailyDone(q)).length;
    const chip = document.getElementById('dchip');
    if (chip) chip.textContent = `📅 ${nd}/${daily.length}`;
    if (getComputedStyle(this.el.qhud).display === 'none') return; // masqué (écran tactile)
    const left = daily.filter((q) => !qm.dailyDone(q)).slice(0, 3);
    const dailyHtml = left
      .map((q) => {
        const v = qm.dailyValue(q);
        return `<div class="qh daily"><div class="qh-name">${q.title} <em>+${fmt(q.reward)} $</em></div>
          <div class="bar"><i style="width:${Math.min(100, (v / q.target) * 100).toFixed(1)}%"></i></div>
          <div class="qh-val">${q.fmtVal(Math.min(v, q.target))} / ${q.fmtVal(q.target)}</div></div>`;
      })
      .join('');
    const list = qm.active(left.length ? 2 : 3);
    this.el.qhud.innerHTML =
      `<div class="qh-title">DU JOUR <small>${nd}/${daily.length}</small></div>` + (dailyHtml || '<div class="qh daily">Toutes terminées ! Reviens demain.</div>') +
      `<div class="qh-title">QUÊTES <small>(J)</small></div>` +
      list
        .map((q) => {
          const p = qm.progress(q);
          const v = qm.value(q);
          const f = q.fmtVal || ((x) => fmt(x));
          return `<div class="qh"><div class="qh-name">${q.title} <em>+${fmt(q.reward)} $</em></div>
          <div class="bar"><i style="width:${(p * 100).toFixed(1)}%"></i></div>
          <div class="qh-val">${f(Math.min(v, q.target))} / ${f(q.target)}</div></div>`;
        })
        .join('');
  }

  // ---------- Menus ----------
  get menuOpen() {
    return this.el.menu.classList.contains('open');
  }

  openMenu(tab) {
    const was = this.menuOpen ? this.tab : null;
    this.tab = tab || this.tab;
    if (this.tab === 'garage' && was !== 'garage') {
      this.gSel = this.game.save.current;
      this.gPaint = null;
      this.gRider = {}; // tenue du pilote : couleurs en aperçu (pas encore achetées)
      this.gRiderOpen = false;
      this.gPart = 'helmet';
      this.gKind = null; // onglet du véhicule actuel
    }
    if (this.tab !== 'garage' && was === 'garage') this.game.endPreview();
    this.el.menu.classList.add('open');
    document.documentElement.classList.add('menu-open');
    this.el.menu.classList.toggle('garage', this.tab === 'garage');
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === this.tab));
    this.renderMenu();
    this.game.onMenu(true);
  }

  closeMenu() {
    this.el.menu.classList.remove('open');
    document.documentElement.classList.remove('menu-open');
    this.game.endPreview();
    this.game.onMenu(false);
  }

  toggleMenu(tab) {
    if (this.menuOpen && this.tab === tab) this.closeMenu();
    else this.openMenu(tab);
  }

  renderMenu() {
    const b = this.el.menuBody;
    if (this.tab === 'garage') this.renderGarage(b);
    else if (this.tab === 'quests') this.renderQuests(b);
    else if (this.tab === 'map') this.renderMap(b);
    else this.renderOptions(b);
  }

  // Garage : on sélectionne d'abord (rond blanc + aperçu 3D sur la voiture), puis on valide avec le bouton.
  // Menu Pilote : couleur de chaque partie de la tenue, aperçu en direct sur la moto, 300 $ par partie modifiée
  renderRider(root, sel) {
    const g = this.game;
    const save = g.save;
    const R = save.rider;
    const changed = RIDER_PARTS.filter((P) => this.gRider[P.key] && this.gRider[P.key] !== R[P.key]);
    const cost = changed.length * RIDER_PRICE;
    const part = RIDER_PARTS.find((P) => P.key === this.gPart) || RIDER_PARTS[0];
    const cur = this.gRider[part.key] || R[part.key];
    const list = part.visor ? VISORS : PAINTS;
    const tabs = RIDER_PARTS.map((P) => {
      const c = this.gRider[P.key] || R[P.key];
      const mod = this.gRider[P.key] && this.gRider[P.key] !== R[P.key];
      return `<button class="btn ${P.key === part.key ? '' : 'ghost'} rpart" data-part="${P.key}"><i class="rdot" style="background:${c}"></i>${P.icon} ${P.name}${mod ? ' •' : ''}</button>`;
    }).join('');
    const sw = list
      .map((p) => `<button class="swatch ${cur === p ? 'sel' : ''} ${R[part.key] === p ? 'cur' : ''}" style="background:${p}" data-rcol="${p}" title="${R[part.key] === p ? 'Couleur actuelle' : 'Voir cette couleur'}"></button>`)
      .join('');
    root.innerHTML = `
      <div class="garage-top">
        <div><h2>🪖 Pilote <span>sur ${sel.brand} ${sel.name}</span></h2>
        <div class="car-act"><button class="btn ghost" id="r-back">← Retour au garage</button></div>
        <div class="rparts">${tabs}</div>
        <div class="paint">${part.icon} ${part.name} : ${sw}</div>
        <div class="paint-act">${cost
          ? `<button class="btn buy ${save.money >= cost ? '' : 'no'}" id="r-buy">Acheter ${changed.length > 1 ? 'ces ' + changed.length + ' couleurs' : 'cette couleur'} — ${fmt(cost)} $</button><button class="btn ghost small" id="r-cancel">Annuler</button>`
          : `<span class="muted">Choisis une partie puis touche une couleur pour la voir sur le pilote (${RIDER_PRICE} $ par partie modifiée).</span>`}</div>
        </div>
        <div class="wallet">${fmt(save.money)} $</div>
      </div>`;
    root.querySelectorAll('[data-part]').forEach((el) =>
      el.addEventListener('click', () => {
        this.gPart = el.dataset.part;
        this.renderMenu();
      }),
    );
    root.querySelectorAll('[data-rcol]').forEach((el) =>
      el.addEventListener('click', () => {
        const c = el.dataset.rcol;
        if (c === R[part.key]) delete this.gRider[part.key];
        else this.gRider[part.key] = c;
        g.previewRider(this.gRider);
        this.renderMenu();
      }),
    );
    const back = root.querySelector('#r-back');
    back.addEventListener('click', () => {
      this.gRiderOpen = false;
      this.gRider = {};
      g.previewRider(null);
      this.renderMenu();
    });
    const buy = root.querySelector('#r-buy');
    if (buy)
      buy.addEventListener('click', () => {
        if (save.money < cost) {
          this.toast("Pas assez d'argent", `Il te faut ${fmt(cost)} $`, 'bad');
          return;
        }
        const ch = {};
        for (const P of changed) ch[P.key] = this.gRider[P.key];
        if (g.buyRider(ch, cost)) this.toast('Tenue achetée', changed.map((P) => P.name).join(', '), 'good');
        this.gRider = {};
        this.renderMenu();
      });
    const cancel = root.querySelector('#r-cancel');
    if (cancel)
      cancel.addEventListener('click', () => {
        this.gRider = {};
        g.previewRider(null);
        this.renderMenu();
      });
  }

  renderGarage(root) {
    const g = this.game;
    const save = g.save;
    if (!this.gSel || !VEHICLES.some((c) => c.id === this.gSel)) this.gSel = save.current;
    const sel = VEHICLES.find((c) => c.id === this.gSel);
    // onglet affiché : celui du véhicule sélectionné (ou celui choisi en haut)
    if (!this.gKind) this.gKind = sel.bike ? 'bike' : 'car';
    const LIST = this.gKind === 'bike' ? BIKES : CARS;
    const word = sel.bike ? 'moto' : 'voiture';
    const owned = save.owned.includes(sel.id);
    const isCur = save.current === sel.id;
    const maxHp = Math.max(...LIST.map((c) => c.hp));
    const stat = (label, v, max, txt) =>
      `<div class="st"><span>${label}</span><div class="bar"><i style="width:${Math.min(100, (v / max) * 100)}%"></i></div><b>${txt}</b></div>`;
    const savedColor = save.colors[sel.id] || null;
    const paintable = sel.model !== 'real' || !!sel.paint;
    const paints = PAINTS.map(
      (p) => `<button class="swatch ${this.gPaint === p ? 'sel' : ''} ${savedColor === p ? 'cur' : ''}" style="background:${p}" data-paint="${p}" title="${savedColor === p ? 'Couleur actuelle' : 'Voir cette couleur'}"></button>`,
    ).join('');
    // bouton d'action de la voiture sélectionnée
    let carBtn;
    if (isCur) carBtn = `<button class="btn sel" disabled>✔ Au volant</button>`;
    else if (owned) carBtn = `<button class="btn" id="g-drive">Conduire cette ${word}</button>`;
    else carBtn = `<button class="btn buy ${save.money >= sel.price ? '' : 'no'}" id="g-buy">${sel.price === 0 ? 'Obtenir (gratuit)' : 'Acheter — ' + fmt(sel.price) + ' $'}</button>
      ${save.money < sel.price ? `<span class="need">Il te manque ${fmt(sel.price - save.money)} $</span>` : ''}`;
    // bloc peinture
    let paintHtml;
    if (sel.bike) {
      // moto : tenue du pilote (la même pour toutes les motos), personnalisée dans le menu Pilote
      const R = save.rider;
      const dots = RIDER_PARTS.map((P) => `<i class="rdot" style="background:${R[P.key]}" title="${P.name}"></i>`).join('');
      paintHtml = `<div class="paint">🪖 Pilote : ${dots}</div>
        <div class="paint-act"><button class="btn" id="g-rider">🎨 Personnaliser le pilote</button></div>`;
    } else if (!paintable) paintHtml = '<div class="paint">Livrée d\'origine (non repeignable)</div>';
    else if (!owned) paintHtml = `<div class="paint">Peinture : achète d'abord cette voiture pour la repeindre.</div>`;
    else {
      const canBuy = this.gPaint && this.gPaint !== savedColor;
      paintHtml = `<div class="paint">Peinture : ${paints}</div>
        <div class="paint-act">${canBuy
          ? `<button class="btn buy ${save.money >= 500 ? '' : 'no'}" id="g-paint">Acheter cette peinture — 500 $</button><button class="btn ghost small" id="g-paint-cancel">Annuler</button>`
          : '<span class="muted">Touche une couleur pour la voir sur la voiture.</span>'}</div>`;
    }
    if (sel.bike && this.gRiderOpen) return this.renderRider(root, sel);
    root.innerHTML = `
      <div class="garage-top">
        <div><h2>${sel.brand} <span>${sel.name}</span></h2>
        <div class="car-act">${carBtn}</div>
        ${paintHtml}
        </div>
        <div class="wallet">${fmt(save.money)} $</div>
      </div>
      <div class="vkind"><button class="btn ${this.gKind === 'car' ? '' : 'ghost'}" data-kind="car">🚗 Voitures</button><button class="btn ${this.gKind === 'bike' ? '' : 'ghost'}" data-kind="bike">🏍️ Motos</button></div>
      <div class="cars">${LIST.map((c, i) => {
        const o = save.owned.includes(c.id);
        const cur = save.current === c.id;
        const tag = cur ? '<b class="tag drive">Au volant</b>' : o ? '<b class="tag own">Possédée</b>' : `<b class="tag price">${c.price === 0 ? 'Gratuit' : fmt(c.price) + ' $'}</b>`;
        return `<div class="car ${cur ? 'cur' : ''} ${o ? 'owned' : ''} ${c.id === sel.id ? 'sel' : ''}" data-pick="${c.id}">
          <div class="car-thumb" style="${c.bike ? bikeThumbStyle(c.thumb) : thumbStyle(i)}"></div>
          <div class="car-name"><small>${c.brand}</small>${c.name}</div>
          ${stat('Puissance', c.hp, maxHp, c.hp + ' ch')}
          ${stat('V. max', c.top, 450, c.top + ' km/h')}
          ${stat('Adhérence', c.grip - 0.8, 0.55, c.bike ? (c.style === 'cross' ? 'Cross' : 'Route') : c.drive)}
          ${c.bike ? stat('Poids', 420 - c.mass, 260, c.mass + ' kg') : stat('Poids', 2300 - c.mass, 1200, c.mass + ' kg')}
          ${tag}</div>`;
      }).join('')}</div>`;
    // onglets Voitures / Motos
    root.querySelectorAll('[data-kind]').forEach((el) =>
      el.addEventListener('click', () => {
        if (this.gKind === el.dataset.kind) return;
        this.gKind = el.dataset.kind;
        // on montre le premier véhicule possédé de cet onglet (ou le premier de la liste)
        const L = this.gKind === 'bike' ? BIKES : CARS;
        const pick = L.find((c) => c.id === save.current) || L.find((c) => save.owned.includes(c.id)) || L[0];
        this.gSel = pick.id;
        this.gPaint = null;
        this.gRider = {};
        g.previewCar(this.gSel);
        this.renderMenu();
      }),
    );
    const rb = root.querySelector('#g-rider');
    if (rb)
      rb.addEventListener('click', () => {
        this.gRiderOpen = true;
        this.gRider = {};
        this.renderMenu();
      });
    // sélection d'une voiture : aperçu 3D
    root.querySelectorAll('[data-pick]').forEach((el) =>
      el.addEventListener('click', () => {
        if (this.gSel === el.dataset.pick) return;
        this.gSel = el.dataset.pick;
        this.gPaint = null;
        g.previewCar(this.gSel);
        this.renderMenu();
      }),
    );
    const buy = root.querySelector('#g-buy');
    if (buy)
      buy.addEventListener('click', () => {
        if (save.money < sel.price) {
          this.toast('Pas assez d\'argent', `Il te manque ${fmt(sel.price - save.money)} $`, 'bad');
          return;
        }
        g.buyCar(sel.id);
        this.gPaint = null;
        this.renderMenu();
      });
    const drive = root.querySelector('#g-drive');
    if (drive)
      drive.addEventListener('click', () => {
        g.selectCar(sel.id);
        this.gPaint = null;
        this.renderMenu();
      });
    // sélection d'une couleur : aperçu sur la voiture
    root.querySelectorAll('[data-paint]').forEach((el) =>
      el.addEventListener('click', () => {
        this.gPaint = el.dataset.paint === savedColor ? null : el.dataset.paint;
        g.previewPaint(this.gPaint);
        this.renderMenu();
      }),
    );
    const pb = root.querySelector('#g-paint');
    if (pb)
      pb.addEventListener('click', () => {
        if (save.money < 500) {
          this.toast('Pas assez d\'argent', 'La peinture coûte 500 $', 'bad');
          return;
        }
        if (g.paintCar(this.gPaint, sel.id)) this.toast('Peinture achetée', `${sel.brand} ${sel.name}`, 'good');
        this.gPaint = null;
        this.renderMenu();
      });
    const pc = root.querySelector('#g-paint-cancel');
    if (pc)
      pc.addEventListener('click', () => {
        this.gPaint = null;
        g.previewPaint(null);
        this.renderMenu();
      });
  }

  renderQuests(root) {
    const qm = this.game.quests;
    const cats = [...new Set(qm.quests.map((q) => q.cat))];
    const done = qm.quests.filter((q) => qm.isDone(q)).length;
    const daily = qm.daily();
    const nd = daily.filter((q) => qm.dailyDone(q)).length;
    const ms = qm.dailyTimeLeft();
    const left = `${Math.floor(ms / 3600000)} h ${String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0')}`;
    const dailyHtml = `<h3>📅 Quêtes du jour <span class="dleft">${nd}/${daily.length} · nouvelles quêtes dans ${left} · bonus ${daily.length}/${daily.length} : +${fmt(DAILY_BONUS)} $${qm.save.daily.bonus ? ' ✔' : ''}</span></h3>
      <div class="qgrid">${daily
        .map((q) => {
          const d = qm.dailyDone(q);
          const v = Math.min(qm.dailyValue(q), q.target);
          return `<div class="q daily ${d ? 'done' : ''}"><div class="q-t">${d ? '✔ ' : ''}${q.title}</div>
          <div class="q-d">${q.desc}</div>
          <div class="bar"><i style="width:${((v / q.target) * 100).toFixed(1)}%"></i></div>
          <div class="q-f"><span>${q.fmtVal(v)} / ${q.fmtVal(q.target)}</span><b>+${fmt(q.reward)} $</b></div></div>`;
        })
        .join('')}</div>`;
    root.innerHTML =
      `<div class="qtop"><h2>Quêtes <span>${done} / ${qm.quests.length} terminées</span></h2></div>` + dailyHtml +
      cats
        .map((cat) => {
          const qs = qm.quests.filter((q) => q.cat === cat);
          return `<h3>${cat}</h3><div class="qgrid">${qs
            .map((q) => {
              const d = qm.isDone(q);
              const p = qm.progress(q);
              const f = q.fmtVal || ((x) => fmt(x));
              const v = Math.min(qm.value(q), q.target);
              return `<div class="q ${d ? 'done' : ''}"><div class="q-t">${d ? '✔ ' : ''}${q.title}</div>
              <div class="q-d">${q.desc}</div>
              <div class="bar"><i style="width:${(p * 100).toFixed(1)}%"></i></div>
              <div class="q-f"><span>${f(v)} / ${f(q.target)}</span><b>+${fmt(q.reward)} $</b></div></div>`;
            })
            .join('')}</div>`;
        })
        .join('');
  }

  renderMap(root) {
    const g = this.game;
    root.innerHTML = `<h2>Carte <span>clique sur un lieu pour t'y téléporter</span></h2>
      <div class="mapwrap"><canvas id="bigmap" width="760" height="760"></canvas>
      <div class="spawns">${SPAWNS.map((s) => `<button class="btn" data-tp="${s.id}">${s.name}</button>`).join('')}
      <p class="legend"><i style="background:#ffd400"></i> Étoile à trouver &nbsp; <i style="background:#ff3b3b"></i> Toi</p>
      <p class="legend">Étoiles : ${g.save.stats.stars} / ${g.stars.length}</p></div></div>`;
    const cv = root.querySelector('#bigmap');
    const ctx = cv.getContext('2d');
    ctx.drawImage(this.mapImage, 0, 0, cv.width, cv.height);
    const k = cv.width / this.mapImage.width;
    const s = this.mapScale * k;
    ctx.fillStyle = '#ffd400';
    for (const st of g.stars) {
      if (st.found) continue;
      ctx.beginPath();
      ctx.arc((st.x + MAP_HALF) * s, (st.z + MAP_HALF) * s, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    for (const sp of SPAWNS) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const tx = (sp.x + MAP_HALF) * s;
      const ty = (sp.z + MAP_HALF) * s - 10;
      const w = ctx.measureText(sp.name).width + 10;
      ctx.fillRect(tx - w / 2, ty - 10, w, 18);
      ctx.fillStyle = '#fff';
      ctx.fillText(sp.name, tx, ty + 4);
    }
    const p = g.car.body.position;
    ctx.fillStyle = '#ff3b3b';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc((p.x + MAP_HALF) * s, (p.z + MAP_HALF) * s, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    root.querySelectorAll('[data-tp]').forEach((el) =>
      el.addEventListener('click', () => {
        g.teleport(el.dataset.tp);
        this.closeMenu();
      }),
    );
  }

  renderOptions(root) {
    const g = this.game;
    const st = g.save.settings;
    root.innerHTML = `<h2>Options & commandes</h2>
      <div class="opts">
        <label>Volume <input type="range" min="0" max="1" step="0.05" value="${st.volume}" id="opt-vol"></label>
        <label>Qualité graphique
          <select id="opt-q"><option value="ultra" ${st.quality === 'ultra' ? 'selected' : ''}>Ultra (maximum)</option>
          <option value="high" ${st.quality === 'high' ? 'selected' : ''}>Haute</option>
          <option value="medium" ${st.quality === 'medium' ? 'selected' : ''}>Moyenne</option>
          <option value="low" ${st.quality === 'low' ? 'selected' : ''}>Basse (la plus fluide)</option></select></label>
        <button class="btn danger" id="opt-reset">Effacer la sauvegarde</button>
      </div>
      <table class="keys">
        <tr><td>Z / W / ↑</td><td>Accélérer</td></tr>
        <tr><td>S / ↓</td><td>Freiner / marche arrière</td></tr>
        <tr><td>Q / A / ← &nbsp; D / →</td><td>Tourner</td></tr>
        <tr><td>Espace</td><td>Frein à main (drift)</td></tr>
        <tr><td>Maj (Shift)</td><td>Nitro</td></tr>
        <tr><td>C</td><td>Changer de caméra (poursuite, loin, capot, intérieur, orbite)</td></tr>
        <tr><td>R</td><td>Remettre la voiture sur ses roues</td></tr>
        <tr><td>G</td><td>Garage</td></tr>
        <tr><td>J</td><td>Quêtes</td></tr>
        <tr><td>M</td><td>Carte / téléportation</td></tr>
        <tr><td>Échap / P</td><td>Pause & options</td></tr>
        <tr><td>En l'air</td><td>←/→ : la voiture tourne très lentement sur elle-même pour se remettre droite (pas de salto). Le saut est encaissé dès que tu retouches le sol ; un choc sur le toit = CRASH, rien n'est encaissé.</td></tr>
        <tr><td>Souris</td><td>Clic-glisser pour regarder autour (caméra orbite), molette pour zoomer</td></tr>
      </table>
      <p class="muted">Gagne de l'argent en roulant (plus tu vas vite, plus tu gagnes), en sautant, en faisant des figures, des drifts, en atterrissant sur les toits et en terminant des quêtes. Ta progression est sauvegardée automatiquement.</p>
      <details class="credits"><summary>Crédits des modèles 3D (CC-BY 4.0)</summary>
        <ul>${CREDITS.map((c) => `<li><a href="${c.url}" target="_blank" rel="noopener">${c.title}</a> — ${c.author}</li>`).join('')}</ul>
        <p class="muted">Modèles sous licence <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC-BY 4.0</a>, adaptés pour le jeu (orientation, échelle, roues séparées, compression).</p>
      </details>
      <div id="opt-foot" style="margin-top:22px;text-align:left;font-size:11px;opacity:.3;user-select:none;-webkit-user-select:none;cursor:default">v ${String(BUILD_ID).slice(-6)}</div>
      <div id="adm" style="display:none;margin-top:8px"></div>`;
    root.querySelector('#opt-vol').addEventListener('input', (e) => {
      st.volume = parseFloat(e.target.value);
      g.audio.setVolume(st.volume);
    });
    root.querySelector('#opt-q').addEventListener('change', (e) => {
      st.quality = e.target.value;
      g.applyQuality();
    });
    root.querySelector('#opt-reset').addEventListener('click', () => {
      if (confirm('Effacer toute ta progression (argent, voitures, quêtes) ?')) g.resetProgress();
    });
    this.setupAdmin(root);
  }

  // Menu réservé (caché) : 5 appuis rapides sur le numéro de version en bas des Options, puis le code d'accès
  // de 15 caractères. Il permet de copier le code de sa partie et de charger une partie.
  setupAdmin(root) {
    const g = this.game;
    const foot = root.querySelector('#opt-foot');
    const box = root.querySelector('#adm');
    const field = 'flex:1;min-width:200px;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.35);color:#fff;font-size:16px';
    // petite croix : referme le menu caché (il faudra retaper le code pour le rouvrir)
    const closeBtn = '<button class="btn ghost" id="adm-x" title="Fermer" style="float:right;padding:2px 10px;font-size:16px;line-height:1.4">✕</button>';
    const bindClose = () =>
      box.querySelector('#adm-x').addEventListener('click', () => {
        this.adminOk = false;
        this.admKeyOpen = false;
        box.style.display = 'none';
        box.innerHTML = '';
      });
    const showTools = () => {
      box.style.display = 'block';
      box.innerHTML = `${closeBtn}<h3>🔑 Sauvegarde (accès réservé)</h3>
        <div class="opts">
          <button class="btn" id="adm-copy">Copier le code de ma partie</button>
          <input id="adm-code" placeholder="Colle ici un code de partie" style="${field}">
          <button class="btn ghost" id="adm-load">Charger ce code</button>
          <span id="adm-msg" class="muted"></span>
        </div>`;
      bindClose();
      const msg = box.querySelector('#adm-msg');
      box.querySelector('#adm-copy').addEventListener('click', async () => {
        const code = exportCode(g.save);
        const input = box.querySelector('#adm-code');
        try {
          await navigator.clipboard.writeText(code);
          msg.textContent = '✔ Code copié';
        } catch (e) {
          input.value = code;
          input.select();
          msg.textContent = 'Code affiché dans la case : copie-le à la main.';
        }
      });
      box.querySelector('#adm-load').addEventListener('click', () => {
        try {
          const s = importCode(box.querySelector('#adm-code').value);
          if (!confirm(`Charger cette partie (${fmt(s.money)} $, ${s.owned.length} voiture(s)) ? La partie actuelle sera remplacée.`)) return;
          g.loadFromCode(s);
          msg.textContent = '✔ Partie chargée, redémarrage…';
        } catch (e) {
          msg.textContent = '✖ ' + ((e && e.message && !/JSON|atob|decode|character/i.test(e.message) && e.message) || 'Code invalide') + '.';
        }
      });
    };
    if (this.adminOk) return showTools(); // déjà déverrouillé pendant cette visite
    const openKey = () => {
      if (box.style.display === 'block') return;
      box.style.display = 'block';
      box.innerHTML = `${closeBtn}<div class="opts"><input id="adm-key" type="password" maxlength="15" autocomplete="off" placeholder="Code d'accès" style="${field}">
        <button class="btn ghost" id="adm-ok">OK</button><span id="adm-kmsg" class="muted"></span></div>`;
      const key = box.querySelector('#adm-key');
      const kmsg = box.querySelector('#adm-kmsg');
      const tryKey = () => {
        if (Date.now() < (this.adminLock || 0)) {
          kmsg.textContent = 'Trop d\'essais, réessaie dans une minute.';
          return;
        }
        if (accessHash(key.value) === ACCESS_HASH) {
          this.adminOk = true;
          showTools();
          return;
        }
        this.adminFails = (this.adminFails || 0) + 1;
        if (this.adminFails >= 5) {
          this.adminFails = 0;
          this.adminLock = Date.now() + 60000;
        }
        kmsg.textContent = '✖';
        key.value = '';
      };
      bindClose();
      box.querySelector('#adm-ok').addEventListener('click', tryKey);
      key.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') tryKey();
      });
      key.focus();
    };
    if (this.admKeyOpen) openKey(); // le menu a été redessiné : on garde le champ ouvert
    // le compteur d'appuis est gardé hors du menu (les Options peuvent être redessinées entre deux appuis)
    foot.addEventListener('click', () => {
      const now = Date.now();
      if (!this.admTaps || now - this.admT0 > 4000) {
        this.admTaps = 0;
        this.admT0 = now;
      }
      if (++this.admTaps < 5) return;
      this.admTaps = 0;
      this.admKeyOpen = true;
      openKey();
    });
  }
}
