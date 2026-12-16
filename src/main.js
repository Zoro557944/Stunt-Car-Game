// STUNT CAR GAME — point d'entrée.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CARS, carById, SUSP, MODEL_Y } from './cars.js';
import { Vehicle } from './vehicle.js';
import { buildCarVisual, disposeVisual, setRiderColors } from './carmodel.js';
import { loadAssets } from './assets.js';
import { parseGLB, loadAllModels } from './carglb.js';
import { loadRealModel, isModelLoaded, releaseModels } from './realcar.js';
import { buildWorld, zoneAt, SPAWNS } from './world.js';
import { QuestManager, setServerTime } from './quests.js';
import { loadSave, writeSave as writeSaveRaw, resetSave } from './save.js';
import { Input } from './input.js';
import { CarAudio } from './audio.js';
import { UI } from './ui.js';
import { createSky, GrassField, skyEnvironment } from './scenery.js';
import { Effects } from './effects.js';
import { batchStatic, cullTrees, mergeStaticBodies } from './perf.js';
import { BUILD_ID } from './version.js';
import { Race } from './race.js';
import { SNOW } from './season.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const CAMERAS = ['Poursuite', 'Poursuite (loin)', 'Capot', 'Intérieur', 'Orbite'];
const FIXED = 1 / 120;
const IS_TOUCH = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
if (IS_TOUCH) document.documentElement.classList.add('touch');
const fmt = (n) => Math.round(n).toLocaleString('fr-FR');
let gameRef = null;
const writeSave = (s) => {
  if (!gameRef || !gameRef.noSave) writeSaveRaw(s);
};

// incline un groupe (moto) autour de la ligne de contact au sol (repère local : avant = -Z, sol à MODEL_Y)
const _leanQ = new THREE.Quaternion();
const _leanP = new THREE.Vector3();
const _leanZ = new THREE.Vector3(0, 0, 1);
export function leanGroup(g, angle) {
  _leanQ.setFromAxisAngle(_leanZ, angle);
  _leanP.set(0, MODEL_Y, 0);
  const moved = _leanP.clone().applyQuaternion(_leanQ);
  _leanP.sub(moved).applyQuaternion(g.quaternion); // décalage pour garder le point de contact en place
  g.position.add(_leanP);
  g.quaternion.multiply(_leanQ);
}

class Game {
  constructor() {
    this.init().catch((e) => {
      console.error(e);
      document.getElementById('loading').textContent = 'Erreur : ' + e.message + ' (WebGL est-il activé ?)';
    });
  }

  async init() {
    gameRef = this;
    const loading = document.getElementById('loading');
    const progress = (t) => (loading.textContent = t);
    progress('Chargement de la sauvegarde…');
    this.save = await loadSave();
    this.input = new Input();
    this.audio = new CarAudio();
    this.audio.setVolume(this.save.settings.volume);
    this.camMode = this.save.settings.camera || 0;
    const st = this.save.settings;
    if (!st.autoQ) {
      st.autoQ = true;
      st.quality = IS_TOUCH ? 'medium' : 'ultra';
      st.q4 = true;
    } else if (!st.q4) {
      // passage à 4 niveaux : chacun garde exactement le même rendu qu'avant (basse -> moyenne, etc.)
      st.quality = { low: 'medium', medium: 'high', high: 'ultra' }[st.quality] || 'ultra';
      st.q4 = true;
    }
    this.paused = true;

    // ---- Rendu
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('game').appendChild(renderer.domElement);
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 5000);
    this.setupSky();
    this.setupLights();
    this.applyQuality();
    window.addEventListener('resize', () => this.resize());
    this.resize();

    // ---- Ressources (textures, HDR, modèles 3D)
    this.assets = await loadAssets(renderer, progress);
    this.scene.environment = skyEnvironment(renderer, this.sunDir);
    progress('Modèles importés…');
    this.imported = {};
    const stored = {}; // import de modèles 3D retiré du jeu
    for (const id in stored) {
      try {
        this.imported[id] = { scene: await parseGLB(stored[id].buffer), meta: stored[id].meta || {} };
      } catch (e) {
        console.warn('Import illisible', id, e);
      }
    }
    progress('Construction du monde…');
    await new Promise((r) => setTimeout(r, 0));

    // ---- Physique
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -12, 0) });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.solver.iterations = 10;
    world.allowSleep = false;
    this.world = world;
    this.mats = { chassis: new CANNON.Material('chassis'), ground: new CANNON.Material('ground') };
    world.addContactMaterial(new CANNON.ContactMaterial(this.mats.chassis, this.mats.ground, { friction: 0.04, restitution: 0.05 }));

    // ---- Monde
    const before = new Set(this.scene.children);
    const w = buildWorld(this.scene, world, this.mats.ground, this.assets);
    const bs = batchStatic(this.scene, before);
    const pm = mergeStaticBodies(world, CANNON);
    console.info('collisions regroupées :', pm.before, '→', pm.after, 'corps');
    console.info('décor regroupé :', bs.before, '→', bs.after, 'objets');
    this.trees = w.trees;
    this.bowl = w.bowl;
    this.setupStars(w.stars);
    this.grass = new GrassField(this.scene, w.isGrass);
    this.effects = new Effects(this.scene);
    this.setupComposer();
    this.applyQuality();

    // ---- Quêtes / UI
    this.quests = new QuestManager(this.save, (q) => this.onQuestDone(q), (e) => this.onDaily(e));
    this.ui = new UI(this);
    this.ui.buildMapImage(w.map);
    this.race = new Race(this); // course dans la ville
    this.input.bindTouch(document);

    // ---- Voiture
    progress('Chargement de la voiture…');
    await this.selectCar(this.save.current, SPAWNS[0]);
    this.resetStuntState();
    this.drift = 0;
    this.driftHold = 0;
    this.upsideTimer = 0;
    this.zoneTimer = 0;
    this.saveTimer = 0;
    this.zone = zoneAt(0, 0);
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camHeading = 0;
    this.orbit = { yaw: 0, pitch: 0.25, dist: 7, drag: false, lastMove: -10 };
    this.setupMouse();
    this.snapCamera();

    this.clock = new THREE.Clock();
    this.acc = 0;
    this.time = 0;
    this.frameNo = 0;
    this.renderer.setAnimationLoop(() => this.frame());

    window.addEventListener('beforeunload', () => writeSave(this.save));
    window.addEventListener('pagehide', () => writeSave(this.save)); // iPhone : fermeture de l'onglet / de l'app
    this.watchVersion();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        writeSave(this.save);
        this.audio.mute(true);
      } else if (!this.paused) this.audio.mute(false);
    });
    // l'écran change de taille : rotation, barres de Safari, onglets… -> on suit toujours la taille visible
    const later = () => [60, 250, 600, 1200].forEach((t) => setTimeout(() => this.resize(), t));
    window.addEventListener('orientationchange', later);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.resize());
    if (window.ResizeObserver) new ResizeObserver(() => this.resize()).observe(document.getElementById('game'));
    // lancement : bouton JOUER, n'importe quel appui sur l'écran titre, ou une touche du clavier
    const startEl = document.getElementById('start');
    const go = (e) => {
      if (this.started) return;
      if (e && e.cancelable) e.preventDefault();
      this.start();
    };
    startEl.addEventListener('click', go);
    startEl.addEventListener('touchend', go, { passive: false });
    startEl.addEventListener('pointerup', go);
    window.addEventListener('keydown', (e) => {
      if (!this.started && !e.repeat) go();
    });
    document.getElementById('loading').style.display = 'none';
    document.getElementById('start').classList.add('ready');
  }

  start() {
    if (this.started) return;
    this.started = true;
    document.getElementById('start').style.display = 'none';
    if (IS_TOUCH && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }
    try {
      this.audio.start();
    } catch (e) {
      console.warn('Son indisponible', e);
    }
    this.paused = false;
    this.ui.renderQuestHud();
    this.ui.showCamera(CAMERAS[this.camMode]);
  }

  // Nouvelle version publiée ? On compare la version de ce jeu à version.json sur le site. Si elle a
  // changé : sauvegarde, pause, et message qui bloque l'ancienne version avec un bouton « Relancer ».
  watchVersion() {
    if (location.protocol === 'file:') return; // jeu ouvert depuis l'ordinateur : rien à vérifier
    const check = async () => {
      if (this.outdated) return;
      try {
        const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) return;
        const srv = Date.parse(r.headers.get('date') || '');
        if (Number.isFinite(srv)) {
          setServerTime(srv); // quêtes du jour à l'heure du serveur, pas à celle de l'appareil
          if (this.quests) this.quests.checkDaily();
        }
        const v = await r.json();
        if (v && v.build && v.build !== BUILD_ID) this.showOutdated();
      } catch (e) {
        /* hors ligne : on réessaiera */
      }
    };
    check();
    setInterval(check, 30000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) check();
    });
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check); // page restaurée par Safari (retour arrière / onglet)
    // ancienne version : plus aucune touche du clavier n'agit sur le jeu
    const block = (e) => {
      if (!this.outdated) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.type === 'keydown' && e.key === 'Enter') this.reloadNew();
    };
    window.addEventListener('keydown', block, true);
    window.addEventListener('keyup', block, true);
    document.getElementById('update-reload').addEventListener('click', () => this.reloadNew());
  }

  // relance en forçant le navigateur à reprendre la page à jour (pas de copie en cache)
  reloadNew() {
    writeSave(this.save);
    location.replace(location.pathname + '?v=' + Date.now() + location.hash);
  }

  showOutdated() {
    this.outdated = true;
    writeSave(this.save);
    this.paused = true;
    try {
      this.audio.mute(true);
    } catch (e) {
      /* son indisponible */
    }
    try {
      this.ui.closeMenu();
    } catch (e) {
      /* menu déjà fermé */
    }
    this.paused = true;
    this.input && this.input.reset && this.input.reset();
    document.documentElement.classList.add('outdated');
    document.getElementById('update').classList.add('show');
    this.renderer.setAnimationLoop(null); // jeu arrêté : plus rien ne tourne
  }

  // ---------------- Ciel & lumières ----------------
  setupSky() {
    this.sunDir = new THREE.Vector3(0.45, 0.62, 0.35).normalize();
    this.sky = createSky(this.sunDir);
    this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog('#c3d5e6', 700, 4200);
  }

  setupLights() {
    const hemi = new THREE.HemisphereLight('#cfe3ff', '#5d6b45', 0.55);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff1dc', 3.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    const S = 85;
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 10, far: 700 });
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.035;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;
  }

  setupComposer() {
    const r = this.renderer;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    const comp = new EffectComposer(r, rt);
    comp.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.28, 0.5, 0.92);
    comp.addPass(this.bloom);
    comp.addPass(new OutputPass());
    this.composer = comp;
  }

  // Qualité graphique (3 niveaux) :
  //  - 'low'    = ancienne qualité moyenne (ombres, herbe 3D, tout le décor, physique 120 Hz)
  //  - 'medium' = ancienne qualité haute (+ ombres fines 4096, effet de lumière « bloom »)
  //  - 'high'   = qualité maximale : image plus nette (jusqu'à 2x la résolution), ombres encore plus fines
  //               autour de la voiture, herbe plus dense et plus loin, textures filtrées au maximum,
  //               brume repoussée, physique à 120 Hz
  applyQuality() {
    const q = ['ultra', 'high', 'medium', 'low'].includes(this.save.settings.quality) ? this.save.settings.quality : 'ultra';
    this.quality = q;
    // 4 niveaux :
    //  - low    : léger (pas d'ombres, peu d'herbe 3D près de la voiture, vue un peu moins lointaine, physique 60 Hz)
    //  - medium : ombres, herbe 3D, tout le décor
    //  - high   : ombres fines 4096, effet de lumière (bloom)
    //  - ultra  : image jusqu'à 2x plus nette, ombres encore plus fines, herbe dense et lointaine, textures au max
    const Q = {
      low: { pr: IS_TOUCH ? 1 : 1.1, shadow: 0, S: 85, bloom: false, grassN: 2500, grassR: 34, fogNear: 400, fogFar: 2600, far: 2800, trees: 650, aniso: 8, hz: 60, stars: 600 },
      medium: { pr: 1.25, shadow: 1024, S: 85, bloom: false, grassN: 7000, grassR: 48, fogNear: 700, fogFar: 4200, far: 5000, trees: 900, aniso: 8, hz: 120, stars: 1e9 },
      high: { pr: 1.5, shadow: 4096, S: 85, bloom: true, grassN: 7000, grassR: 48, fogNear: 700, fogFar: 4200, far: 5000, trees: Infinity, aniso: 8, hz: 120, stars: 1e9 },
      ultra: { pr: 2, shadow: 4096, S: 60, bloom: true, grassN: 18000, grassR: 70, fogNear: 900, fogFar: 5200, far: 6000, trees: Infinity, aniso: 16, hz: 120, stars: 1e9 },
    }[q];
    this.Q = Q;
    this.high = Q.bloom; // rendu avec post-traitement (bloom)
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(dpr, Q.pr));
    const shadows = Q.shadow > 0;
    this.renderer.shadowMap.enabled = shadows;
    if (this.sun) {
      this.sun.castShadow = shadows;
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
      this.sun.shadow.mapSize.set(Q.shadow || 1024, Q.shadow || 1024);
      const c = this.sun.shadow.camera;
      Object.assign(c, { left: -Q.S, right: Q.S, top: Q.S, bottom: -Q.S });
      c.updateProjectionMatrix();
    }
    this.camera.far = Q.far;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog) {
      this.scene.fog.near = Q.fogNear;
      this.scene.fog.far = Q.fogFar;
    }
    // physique : 120 Hz, ou 60 Hz en qualité basse (appareils lents)
    this.fixed = 1 / Q.hz;
    this.maxSteps = Q.hz === 60 ? 4 : 8;
    if (this.grass) {
      const blades = Q.grassN > 0 && !SNOW; // neige : pas de brins d'herbe
      this.grass.mesh.visible = blades;
      if (blades) this.grass.setDensity(Q.grassN, Q.grassR);
    }
    // filtrage des textures (sol, routes, façades vues en biais)
    const maxAniso = Math.min(Q.aniso, this.renderer.capabilities.getMaxAnisotropy());
    this.scene.traverse((o) => {
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach((mt) => {
          for (const k of ['map', 'normalMap', 'roughnessMap']) {
            const t = mt[k];
            if (t && t.anisotropy !== maxAniso) {
              t.anisotropy = maxAniso;
              t.needsUpdate = true;
            }
          }
          mt.needsUpdate = true;
        });
      }
    });
    this.resize();
  }

  // Taille réellement visible (Safari iOS : barres d'outils, onglets, rotation…)
  resize() {
    const el = document.getElementById('game');
    const vv = window.visualViewport;
    const w = Math.max(1, Math.round((el && el.clientWidth) || (vv ? vv.width : window.innerWidth)));
    const h = Math.max(1, Math.round((el && el.clientHeight) || (vv ? vv.height : window.innerHeight)));
    document.documentElement.style.setProperty('--vh', (vv ? vv.height : h) / 100 + 'px');
    this.viewW = w;
    this.viewH = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
  }

  // ---------------- Étoiles ----------------
  setupStars(list) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.45 : 1.1;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 });
    geo.center();
    geo.clearGroups(); // un seul appel de dessin par étoile
    const mat = new THREE.MeshStandardMaterial({ color: '#ffd400', emissive: '#ffae00', emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.3 });
    this.stars = list.map(([x, y, z], i) => {
      const found = !!this.save.starsFound[i];
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.setScalar(1.2);
      m.visible = !found;
      this.scene.add(m);
      return { x, y, z, mesh: m, found, i };
    });
  }

  // ---------------- Voitures ----------------
  // charge (si besoin) le vrai modèle 3D puis remplace la voiture
  async selectCar(id, spawn) {
    const def = carById(id);
    const token = (this.carToken = (this.carToken || 0) + 1);
    let template = null;
    if ((def.model === 'real' || def.model === 'f458') && !this.imported[id]) {
      if (!isModelLoaded(id) && this.ui && this.car) this.ui.toast('Chargement…', `${def.brand} ${def.name}`);
      try {
        template = await loadRealModel(id);
      } catch (e) {
        console.error(e);
        if (this.ui) this.ui.toast('Modèle indisponible', `${def.brand} ${def.name}`, 'bad');
        if (this.car) return;
        throw e;
      }
      if (token !== this.carToken) return;
    }
    let pos;
    let yaw;
    if (this.car) {
      const p = this.car.body.position;
      pos = { x: p.x, y: p.y + 0.8, z: p.z };
      yaw = this.heading();
      this.car.remove();
      this.scene.remove(this.model.group);
      if (this.model.shadow) this.scene.remove(this.model.shadow);
      disposeVisual(this.model.visual);
    }
    if (spawn) {
      pos = { x: spawn.x, y: 1.2, z: spawn.z };
      yaw = spawn.yaw;
    }
    this.save.current = id;
    const car = new Vehicle(this.world, def, this.mats);
    car.body.collisionFilterGroup = 2;
    car.place(pos.x, pos.y, pos.z, yaw);
    this.car = car;
    this.template = template;
    this.buildModel(def, this.save.colors[id] || null);
    this.applyCameraVisibility();
    this.releaseModels();
    this.resetStuntState();
    writeSave(this.save);
    if (this.ui && this.ui.menuOpen) this.ui.renderMenu();
  }

  buildModel(def, color, template = this.template) {
    const visual = buildCarVisual(def, color, { assets: this.assets, imported: this.imported, template, rider: this.save.rider });
    visual.paintOrig = visual.paint.map((mt) => mt.color.clone()); // couleur enregistrée (pour annuler un aperçu)
    const group = new THREE.Group();
    visual.root.position.y = MODEL_Y;
    group.add(visual.root);
    visual.root.traverse((o) => {
      if (o.isMesh && !o.material.transparent) o.castShadow = true;
    });
    this.scene.add(group);
    // ombre de contact : sortie de la voiture, posée au sol à chaque image (voir updateShadow)
    let shadow = null;
    visual.root.traverse((o) => {
      if (o.userData.contactShadow) shadow = o;
    });
    if (shadow) {
      shadow.removeFromParent();
      shadow.userData.offset = shadow.position.clone();
      shadow.position.set(0, 0, 0);
      shadow.castShadow = false;
      this.scene.add(shadow);
    }
    this.model = { group, visual, cams: visual.cams, shadow, id: def.id };
  }

  // libère la mémoire des modèles 3D qui ne sont plus affichés
  releaseModels() {
    const keep = new Set([this.car && this.car.def.id, this.model && this.model.id, this.previewWanted]);
    if (this.race) for (const id of this.race.modelIds()) keep.add(id);
    releaseModels(keep);
  }

  // ---------------- Garage : aperçu avant achat ----------------
  // Affiche une autre voiture (ou la sienne) à la place du visuel actuel, sans changer la voiture conduite.
  async previewCar(id) {
    const def = carById(id);
    this.previewWanted = id;
    let template = this.template;
    if (id !== this.car.def.id && (def.model === 'real' || def.model === 'f458')) {
      if (!isModelLoaded(id)) this.ui.toast('Chargement…', `${def.brand} ${def.name}`);
      try {
        template = await loadRealModel(id);
      } catch (e) {
        return;
      }
    }
    if (this.previewWanted !== id) return; // une autre voiture a été choisie entre-temps
    if (this.model.id !== id) this.swapVisual(def, this.save.colors[id] || null, template);
  }

  // Fin d'aperçu (menu fermé) : on remet la voiture conduite avec sa couleur enregistrée
  endPreview() {
    this.previewWanted = null;
    if (!this.model || !this.car) return;
    if (this.model.id !== this.car.def.id) this.swapVisual(this.car.def, this.save.colors[this.car.def.id] || null, this.template);
    else this.previewPaint(null);
    this.previewRider(null); // tenue du pilote : couleurs enregistrées
  }

  // Aperçu d'une couleur sur la voiture affichée (null = couleur enregistrée)
  // tenue du pilote (motos) : aperçu et achat (colors = couleurs modifiées, null = tenue enregistrée)
  previewRider(colors) {
    setRiderColors(this.model.visual, { ...this.save.rider, ...(colors || {}) });
  }

  buyRider(colors, price) {
    if (!colors || this.save.money < price) return false;
    this.save.money -= price;
    Object.assign(this.save.rider, colors);
    this.save.helmet = this.save.rider.helmet;
    setRiderColors(this.model.visual, this.save.rider);
    writeSave(this.save);
    return true;
  }

  previewPaint(color) {
    const v = this.model.visual;
    v.paint.forEach((mt, i) => mt.color.copy(color ? new THREE.Color(color) : v.paintOrig[i]));
  }

  swapVisual(def, color, template) {
    this.scene.remove(this.model.group);
    if (this.model.shadow) this.scene.remove(this.model.shadow);
    disposeVisual(this.model.visual);
    this.buildModel(def, color, template);
    this.applyCameraVisibility();
    this.releaseModels();
  }

  // remplace le visuel de la voiture actuelle (après import / suppression d'un modèle)
  rebuildModel() {
    const def = this.car.def;
    this.scene.remove(this.model.group);
    if (this.model.shadow) this.scene.remove(this.model.shadow);
    disposeVisual(this.model.visual);
    this.buildModel(def, this.save.colors[def.id] || null);
    this.applyCameraVisibility();
  }

  async setImported(id, buffer, meta) {
    if (buffer) this.imported[id] = { scene: await parseGLB(buffer), meta };
    else delete this.imported[id];
    if (this.car.def.id !== id) return;
    if (!buffer && this.car.def.model === 'real') await this.selectCar(id);
    else this.rebuildModel();
  }

  buyCar(id) {
    const def = carById(id);
    if (this.save.money < def.price || this.save.owned.includes(id)) return;
    this.save.money -= def.price;
    this.save.owned.push(id);
    this.ui.toast('Nouvelle voiture !', `${def.brand} ${def.name}`, 'good');
    this.selectCar(id);
    this.quests.check();
  }

  // Achat d'une peinture pour la voiture affichée dans le garage (qui doit être possédée)
  paintCar(color, id = this.model.id) {
    if (!this.save.owned.includes(id) || this.save.money < 500 || !this.model.visual.paint.length) return false;
    this.save.money -= 500;
    this.save.colors[id] = color;
    if (this.model.id === id) {
      for (const mt of this.model.visual.paint) mt.color.set(color);
      this.model.visual.paintOrig = this.model.visual.paint.map((mt) => mt.color.clone());
    }
    writeSave(this.save);
    return true;
  }

  teleport(id) {
    const s = SPAWNS.find((x) => x.id === id);
    if (!s) return;
    if (this.race && this.race.state !== 'idle') this.race.cancel('Téléportation');
    if (this.race) this.race.block = false; // « Course » dans la carte : la course démarre sur la case
    this.car.place(s.x, 1.2, s.z, s.yaw);
    this.resetStuntState();
    this.snapCamera();
  }

  // Remise sur les roues : posée sur la surface sous la voiture (jamais à moitié dans un mur ou sous le sol)
  resetCar() {
    const p = this.car.body.position;
    const fwd = this.car.axes().fwd;
    const yaw = this.heading();
    const res = new CANNON.RaycastResult();
    const tryAt = (x, z) => {
      res.reset();
      const top = Math.max(p.y, 0) + 40;
      this.world.raycastClosest(new CANNON.Vec3(x, top, z), new CANNON.Vec3(x, -5, z), { collisionFilterMask: 1, skipBackfaces: true }, res);
      return res.hasHit ? res.hitPointWorld.y : 0;
    };
    // la surface la plus proche de la hauteur actuelle (évite de se retrouver sur un toit voisin)
    let x = p.x;
    let z = p.z;
    let y = tryAt(x, z);
    if (y > Math.max(p.y, 0) + 3) {
      // un mur juste devant : on recule un peu
      for (const d of [3, 6, 10]) {
        const yy = tryAt(p.x - fwd.x * d, p.z - fwd.z * d);
        if (yy <= Math.max(p.y, 0) + 3) {
          x = p.x - fwd.x * d;
          z = p.z - fwd.z * d;
          y = yy;
          break;
        }
      }
    }
    this.car.place(x, y + 1.3, z, yaw);
    this.resetStuntState();
  }

  async resetProgress() {
    this.noSave = true; // plus aucune écriture avant le rechargement
    await resetSave();
    location.reload();
  }

  // remplace la partie par celle d'un code de sauvegarde (menu réservé, voir Options)
  loadFromCode(save) {
    save.settings = { ...this.save.settings }; // réglages de cet appareil gardés (qualité, son, caméra)
    this.noSave = false;
    this.save = save;
    writeSave(save);
    this.noSave = true;
    setTimeout(() => location.reload(), 300);
  }

  writeSaveNow() {
    writeSave(this.save);
  }

  heading() {
    const { fwd } = this.car.axes();
    if (Math.abs(fwd.x) + Math.abs(fwd.z) < 0.2) return this.camHeading;
    return Math.atan2(-fwd.x, -fwd.z);
  }

  onMenu(open) {
    this.paused = open || !!this.outdated; // ancienne version : reste en pause
    if (open) this.audio.mute(true);
    else this.audio.mute(false);
  }

  // ---------------- Argent / quêtes ----------------
  earn(amount) {
    if (!(amount > 0) || !Number.isFinite(amount)) return; // jamais de NaN / Infinity dans l'argent
    this.save.money += amount;
    this.save.stats.moneyEarned += amount;
  }

  onDaily(e) {
    if (!this.ui) return;
    if (e.type === 'new') this.ui.toast('📅 Nouvelles quêtes du jour', '10 nouvelles quêtes à accomplir');
    else if (e.type === 'done') {
      this.save.money += e.quest.reward;
      this.ui.toast('📅 Quête du jour : ' + e.quest.title, `+${fmt(e.quest.reward)} $`, 'good');
    } else if (e.type === 'bonus') {
      this.save.money += e.reward;
      this.ui.popup(['10/10 QUÊTES DU JOUR', `Bonus +${fmt(e.reward)} $`], '#7dff8a');
    }
    writeSave(this.save);
  }

  onQuestDone(q) {
    this.save.money += q.reward;
    this.ui.toast('✔ Quête terminée : ' + q.title, `+${fmt(q.reward)} $`, 'good');
    writeSave(this.save);
  }

  // ---------------- Cascades ----------------
  resetStuntState() {
    this.air = { grace: (this.time || 0) + 1, on: false, off: 0, time: 0, land: 0, pitch: 0, roll: 0, yaw: 0, start: null, maxY: 0, gasLatch: false, steerLatch: false };
  }

  groundHeightBelow(p) {
    const from = new CANNON.Vec3(p.x, p.y - 0.5, p.z);
    const to = new CANNON.Vec3(p.x, p.y - 200, p.z);
    const res = new CANNON.RaycastResult();
    this.world.raycastClosest(from, to, { collisionFilterMask: 1, skipBackfaces: true }, res);
    return res.hasHit ? res.hitPointWorld.y : 0;
  }

  updateStunts(dt, inp) {
    const car = this.car;
    const A = this.air;
    const S = this.save.stats;
    const b = car.body;
    const c = car.groundContacts;
    if (!A.on) {
      if (c === 0) {
        A.off += dt;
        const hs = Math.hypot(b.velocity.x, b.velocity.z);
        if (A.off > 0.1 && this.time > A.grace && hs > 4) {
          A.on = true;
          A.time = A.off;
          A.pitch = A.roll = A.yaw = 0;
          A.start = b.position.clone();
          A.startT = car.simTime;
          A.maxH = 0;
          A.land = 0;
          A.hTimer = 0;
          A.gasLatch = inp.throttle > 0;
          A.steerLatch = Math.abs(inp.steer) > 0.1;
        }
      } else A.off = 0;
      return;
    }
    A.time += dt;
    const sp = b.velocity.length();
    A.still = sp < 1 ? (A.still || 0) + dt : 0;
    if (A.still > 1.2 || A.time > 30) {
      this.resetStuntState();
      this.air.grace = this.time + 0.5;
      return;
    }
    // rotation dans le repère voiture
    const q = b.quaternion;
    const w = b.angularVelocity;
    const local = q.conjugate().vmult(w);
    A.pitch += local.x * dt;
    A.roll += local.z * dt;
    A.yaw += local.y * dt;
    A.hTimer -= dt;
    if (A.hTimer <= 0) {
      A.hTimer = 0.1;
      A.maxH = Math.max(A.maxH, b.position.y - this.groundHeightBelow(b.position));
    }
    if (inp.throttle === 0) A.gasLatch = false;
    if (Math.abs(inp.steer) < 0.1) A.steerLatch = false;
    // la voiture retouche quelque chose : roue au sol, ou choc de la carrosserie depuis le décollage
    const hit = car.lastHit && car.lastHit.t > A.startT ? car.lastHit : null;
    if (c >= 1 || hit) this.land(!!(hit && hit.roof));
  }

  // Fin de saut : dès que la voiture retouche quelque chose (roue ou carrosserie).
  // Toit (ou voiture sur le côté / à l'envers) touché => CRASH, rien n'est encaissé.
  land(crash = false) {
    const A = this.air;
    const car = this.car;
    const S = this.save.stats;
    const b = car.body;
    A.on = false;
    A.off = 0;
    const t = A.time;
    const dist = Math.hypot(b.position.x - A.start.x, b.position.z - A.start.z);
    const { up } = car.axes();
    const zone = this.zone.id;
    if (t < 0.7) return;
    if (crash || up.y < 0.55) {
      S.crashes++;
      this.ui.popup(['CRASH !', `${t.toFixed(1)} s en l'air · rien d'encaissé`], '#ff5a5a');
      return;
    }
    S.totalAir += t;
    S.maxHeight = Math.max(S.maxHeight, A.maxH);
    // atterrissage sur un toit ?
    let roof = null;
    for (const wi of car.vehicle.wheelInfos) {
      const bd = wi.raycastResult.body;
      if (bd && bd.userData && bd.userData.kind === 'roof') roof = bd.userData;
    }
    const av = b.angularVelocity.length();
    const clean = car.groundContacts === 4 && up.y > 0.93 && av < 1.5;
    S.jumps++;
    S.maxAir = Math.max(S.maxAir, t);
    S.maxJumpDist = Math.max(S.maxJumpDist, dist);
    S.zoneJumps[zone] = (S.zoneJumps[zone] || 0) + 1;
    S.zoneMaxAir[zone] = Math.max(S.zoneMaxAir[zone] || 0, t);
    if (clean) S.cleanLandings++;
    // records du jour (quêtes du jour)
    this.quests.noteDaily('jumpDist', dist);
    this.quests.noteDaily('height', A.maxH);
    this.quests.noteDaily('air', t);
    // gains plafonnés (12 s d'air, 600 m) : un saut bloqué ou un bug de physique ne rapporte pas une fortune
    const tm = Math.min(t, 12);
    let money = (tm * tm * 16 + tm * 20 + Math.min(dist, 600) * 1.3) * 0.9; // gains des sauts un peu réduits (-10 %)
    const lines = [`SAUT ${t.toFixed(1)} s`, `${Math.round(dist)} m · hauteur ${Math.round(A.maxH)} m`];
    if (roof) {
      S.roofLandings++;
      const first = !S.roofs[roof.id];
      S.roofs[roof.id] = (S.roofs[roof.id] || 0) + 1;
      money += first ? 500 : 100;
      lines.push(`TOIT : ${roof.name}${first ? ' (1ère fois !)' : ''}`);
    }
    if (clean) {
      money *= 1.25;
      lines.push('Atterrissage parfait x1.25');
    }
    money = Math.round(money);
    this.earn(money);
    lines.push(`+${fmt(money)} $`);
    this.ui.popup(lines, '#ffd400');
    this.quests.check();
  }

  updateDriving(dt) {
    const car = this.car;
    const S = this.save.stats;
    const kmh = Math.abs(car.speed) * 3.6;
    if (kmh > S.maxSpeed) S.maxSpeed = kmh;
    if (kmh > ((this.save.daily && this.save.daily.max && this.save.daily.max.speed) || 0)) this.quests.noteDaily('speed', kmh);
    const z = this.zone.id;
    if (kmh > (S.zoneMaxSpeed[z] || 0)) S.zoneMaxSpeed[z] = kmh;
    if (car.groundContacts > 0) {
      const d = Math.abs(car.speed) * dt;
      S.totalDist += d;
      const brand = car.def.brand;
      S.brandDist[brand] = (S.brandDist[brand] || 0) + d;
      if (kmh > 10) this.earn(d * (0.04 + Math.abs(car.speed) / 2000) * 0.9); // gains en roulant un peu réduits (-10 %)
    }
    if (car.nitroActive) S.nitroTime += dt;
    // drift
    if (car.isSliding()) {
      this.drift += Math.abs(car.speed) * dt;
      this.driftHold = 0;
    } else if (this.drift > 0) {
      this.driftHold += dt;
      if (this.driftHold > 0.5 || this.air.on) {
        const d = this.drift;
        this.drift = 0;
        if (d >= 15) {
          const m = Math.min(1500, Math.round(d * 0.5)); // plafond par drift (tourner en rond sans fin)
          S.driftTotal += d;
          S.maxDrift = Math.max(S.maxDrift, d);
          this.earn(m);
          this.ui.popup([`DRIFT ${Math.round(d)} m`, `+${fmt(m)} $`], '#ff9df5');
        }
      }
    }
    // étoiles
    const p = car.body.position;
    for (const st of this.stars) {
      if (st.found) continue;
      const dx = st.x - p.x;
      const dy = st.y - p.y;
      const dz = st.z - p.z;
      if (dx * dx + dy * dy + dz * dz < 4.5 * 4.5) {
        st.found = true;
        st.mesh.visible = false;
        this.save.starsFound[st.i] = true;
        S.stars++;
        this.earn(400);
        this.ui.toast('⭐ Étoile trouvée !', `${S.stars} / ${this.stars.length} · +400 $`, 'good');
      }
    }
    // zone
    this.zoneTimer -= dt;
    if (this.zoneTimer <= 0) {
      this.zoneTimer = 0.5;
      const zn = zoneAt(p.x, p.z);
      if (zn.id !== this.zone.id) {
        this.zone = zn;
        if (!S.zones[zn.id]) {
          S.zones[zn.id] = true;
          this.ui.toast('Nouvelle zone découverte', zn.name);
        }
      }
      this.quests.check();
    }
    // voiture sur le toit -> remise automatique
    const { up } = car.axes();
    const v = car.body.velocity;
    const still = Math.hypot(v.x, v.y, v.z) < 2;
    if (up.y < 0.3 && still) {
      this.upsideTimer += dt;
      if (this.upsideTimer > 2.5) {
        this.upsideTimer = 0;
        this.resetCar();
      }
    } else this.upsideTimer = 0;
    // passé sous le sol (choc violent, remise contre un mur…) : on remonte la voiture sur la surface
    const inBowl = this.bowl && Math.hypot(p.x - this.bowl.x, p.z - this.bowl.z) < this.bowl.R + 2;
    if ((p.y < -1.2 && !inBowl) || p.y < -this.bowl.H - 4) {
      if (p.y < -20) this.teleport('city');
      else this.resetCar();
    }
  }

  // ---------------- Caméras ----------------
  setupMouse() {
    const el = this.renderer.domElement;
    let lx = 0;
    let ly = 0;
    let id = null; // seul le doigt (ou la souris) qui a commencé le glissement fait tourner la caméra
    // tactile : on ne tourne la caméra qu'en posant le doigt au milieu de l'écran, loin des boutons
    const middle = (e) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (e.clientX < w * 0.3 || e.clientX > w * 0.7 || e.clientY < h * 0.18 || e.clientY > h * 0.78) return false;
      for (const b of document.querySelectorAll('#touch .tb, .qb, #topbtns .btn, #minimap')) {
        const r = b.getBoundingClientRect();
        if (r.width && e.clientX >= r.left - 12 && e.clientX <= r.right + 12 && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12) return false;
      }
      return true;
    };
    el.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      if (e.pointerType === 'touch' && !middle(e)) return;
      id = e.pointerId;
      this.orbit.drag = true;
      lx = e.clientX;
      ly = e.clientY;
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      this.orbit.drag = false;
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('pointermove', (e) => {
      if (!this.orbit.drag || e.pointerId !== id) return;
      this.orbit.yaw -= (e.clientX - lx) * 0.006;
      this.orbit.pitch = Math.max(-0.1, Math.min(1.3, this.orbit.pitch + (e.clientY - ly) * 0.005));
      lx = e.clientX;
      ly = e.clientY;
      this.orbit.lastMove = this.time;
    });
    el.addEventListener('wheel', (e) => {
      this.orbit.dist = Math.max(4, Math.min(25, this.orbit.dist * (e.deltaY > 0 ? 1.1 : 0.9)));
    }, { passive: true });
  }

  // moto : elle penche dans les virages (comme une vraie), autour de la ligne de contact des roues
  leanBike(g, b) {
    const car = this.car;
    const up = car.axes().up;
    const yawRate = b.angularVelocity.x * up.x + b.angularVelocity.y * up.y + b.angularVelocity.z * up.z;
    const target = car.groundContacts >= 2 ? Math.max(-0.85, Math.min(0.85, Math.atan((car.speed * yawRate) / 9.81))) : this.bikeLean || 0;
    this.bikeLean = (this.bikeLean || 0) + (target - (this.bikeLean || 0)) * Math.min(1, (this.lastDt || 0.016) * 8);
    leanGroup(g, this.bikeLean);
  }

  applyCameraVisibility() {
    if (!this.model) return;
    const inside = this.camMode === 3;
    const v = this.model.visual;
    if (v.rider) v.rider.visible = !inside; // vue casque : on ne voit pas son propre casque
    if (v.fill) v.fill.intensity = inside ? (v.fill.userData.on ?? 0.35) : 0;
    for (const m of v.glass) {
      if (m.userData.baseOpacity === undefined) m.userData.baseOpacity = m.opacity;
      m.opacity = inside ? Math.min(m.userData.baseOpacity, 0.12) : m.userData.baseOpacity;
    }
  }

  snapCamera() {
    this.camHeading = this.heading();
    this.updateCamera(1, true);
  }

  updateCamera(dt, snap = false) {
    const cam = this.camera;
    const b = this.car.body;
    const g = this.model.group;
    const p = new THREE.Vector3(b.position.x, b.position.y, b.position.z);
    // angle de vue fixe : plus d'effet d'éloignement / d'étirement avec la vitesse
    let fov = 65;
    const mode = this.camMode;
    // cap lissé
    const target = this.heading();
    let dh = target - this.camHeading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    const airborne = this.air.on;
    this.camHeading += dh * (snap ? 1 : Math.min(1, dt * (airborne ? 1.2 : 4)));

    if (mode === 0 || mode === 1 || mode === 4) {
      const far = mode === 1;
      let dist = far ? 11 : 6.3;
      let height = far ? 3.8 : 2.2;
      if (this.car.def.bike) {
        // moto : caméra plus proche (le véhicule est plus petit)
        dist *= 0.72;
        height *= 0.78;
      }
      let yaw = this.camHeading;
      let pitchExtra = 0;
      const lookingAround = this.orbit.drag || this.time - this.orbit.lastMove < 1.5;
      if (mode === 4) {
        dist = this.orbit.dist;
        yaw = this.camHeading + this.orbit.yaw;
        height = Math.sin(this.orbit.pitch) * dist + 1;
        dist = Math.cos(this.orbit.pitch) * dist;
      } else if (lookingAround) {
        yaw += this.orbit.yaw;
        pitchExtra = this.orbit.pitch - 0.25;
      } else {
        this.orbit.yaw *= Math.max(0, 1 - dt * 3);
      }
      height += pitchExtra * dist;
      const desired = new THREE.Vector3(p.x + Math.sin(yaw) * dist, p.y + height, p.z + Math.cos(yaw) * dist);
      // éviter de traverser les murs
      const from = new CANNON.Vec3(p.x, p.y + 1, p.z);
      const to = new CANNON.Vec3(desired.x, desired.y, desired.z);
      const res = new CANNON.RaycastResult();
      this.world.raycastClosest(from, to, { collisionFilterMask: 1, skipBackfaces: true }, res);
      if (res.hasHit && res.body && res.body.userData && res.body.userData.kind !== 'ground') {
        const hp = res.hitPointWorld;
        desired.set(hp.x, hp.y, hp.z).lerp(new THREE.Vector3(p.x, p.y + 1, p.z), 0.12);
      }
      // hauteur minimale de la caméra : le sol… ou la paroi du bol creusé
      let floorY = 0.4;
      const BW = this.bowl;
      if (BW) {
        const dd = Math.hypot(desired.x - BW.x, desired.z - BW.z);
        if (dd < BW.R) floorY = BW.H * Math.pow(dd / BW.R, BW.P) - BW.H + 0.4;
      }
      if (desired.y < floorY) desired.y = floorY;
      // la caméra suit le déplacement de la voiture sans retard (sinon elle « traîne » loin derrière à
      // grande vitesse) ; seuls les changements d'angle et de hauteur restent adoucis
      if (this.camCarPrev && !snap) {
        const mv = p.clone().sub(this.camCarPrev);
        if (mv.lengthSq() < 400) {
          this.camPos.add(mv);
          this.camLook.add(mv);
        }
      }
      const k = snap ? 1 : 1 - Math.exp(-dt * (mode === 4 ? 12 : 9));
      this.camPos.lerp(desired, k);
      cam.position.copy(this.camPos);
      const look = new THREE.Vector3(p.x - Math.sin(yaw) * 2.5, p.y + 0.9, p.z - Math.cos(yaw) * 2.5);
      if (mode === 4) look.set(p.x, p.y + 0.6, p.z);
      this.camLook.lerp(look, snap ? 1 : 1 - Math.exp(-dt * 14));
      cam.up.set(0, 1, 0);
      cam.lookAt(this.camLook);
      this.camCarPrev = p.clone();
    } else {
      this.camCarPrev = null;
      // caméras embarquées
      const local = mode === 2 ? this.model.cams.hood : this.model.cams.interior;
      g.updateMatrixWorld(true);
      const pos = local.clone().applyMatrix4(this.model.visual.root.matrixWorld);
      cam.position.copy(pos);
      const fwd = new THREE.Vector3(0, mode === 2 ? -0.06 : -0.13, -1).applyQuaternion(g.quaternion);
      const upv = new THREE.Vector3(0, 1, 0).applyQuaternion(g.quaternion);
      cam.up.copy(upv);
      cam.lookAt(pos.clone().add(fwd));
      fov = mode === 3 ? 62 : fov;
      this.camPos.copy(pos);
    }
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
      cam.updateProjectionMatrix();
    }
    // ombre qui suit la voiture
    this.sun.position.set(p.x + this.sunDir.x * 300, p.y + this.sunDir.y * 300, p.z + this.sunDir.z * 300);
    this.sun.target.position.set(p.x, p.y, p.z);
    this.sky.position.copy(cam.position);
  }

  syncModel() {
    const b = this.car.body;
    const g = this.model.group;
    g.position.set(b.position.x, b.position.y, b.position.z);
    g.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    const v = this.car.vehicle;
    const vis = this.model.visual;
    if (this.car.def.bike) this.leanBike(g, b);
    for (let i = 0; i < 4; i++) {
      const pi = vis.wheelMap ? vis.wheelMap[i] : i; // moto : roue avant = 0, arrière = 2
      if (pi === undefined) continue;
      const wi = v.wheelInfos[pi];
      const w = vis.wheels[i];
      const c = vis.centers[i];
      if (!w) continue;
      w.pivot.position.set(c.x, c.y + (SUSP.staticLen - wi.suspensionLength), c.z);
      w.pivot.rotation.y = wi.steering;
      w.spin.rotation.x = -this.car.wheelSpin[pi];
    }
    if (vis.steering) vis.steering.rotation.z = -this.car.steer * 4;
    this.updateShadow();
    // feux stop
    const br = this.car.braking && !this.paused;
    for (const m of vis.brake) m.emissiveIntensity = br ? 3.2 : 0.6;
    // LED de passage de rapport
    if (vis.leds) {
      const f = Math.max(0, (this.car.rpm - 5500) / 2600);
      const n = Math.round(f * vis.leds.length);
      const flash = this.car.rpm > 7900 && Math.floor(this.time * 12) % 2;
      vis.leds.forEach((m, k) => {
        const col = k < 3 ? 0x20ff40 : k < 6 ? 0xff2020 : 0x3060ff;
        m.color.setHex(flash ? 0x3060ff : k < n ? col : 0x111111);
      });
    }
  }

  // Garage : la caméra tourne lentement autour de la voiture en restant sur des angles dégagés (jamais
  // derrière un immeuble) ; l'image est décalée pour que la voiture apparaisse à côté du menu
  // (à gauche en paysage, en haut en portrait).
  updateGarageView(dt) {
    const W = this.viewW || window.innerWidth;
    const H = this.viewH || window.innerHeight;
    const wide = W > H * 1.15;
    const layout = `${wide ? 'w' : 'p'}${W}x${H}`;
    if (this.garageLayout !== layout) {
      this.garageLayout = layout;
      if (wide) this.camera.setViewOffset(W, H, W * 0.3, -H * 0.04, W, H);
      else this.camera.setViewOffset(W, H, 0, H * 0.27, W, H);
      this.orbit.dist = wide ? 7 : 8.5;
      this.orbit.pitch = 0.2;
      this.orbit.lastMove = -10;
      this.garageDir = 1;
      if (this.garageBlocked(this.orbit.yaw)) this.orbit.yaw = this.garageFreeYaw(this.orbit.yaw);
    }
    const next = this.orbit.yaw + this.garageDir * dt * 0.22;
    if (this.garageBlocked(next)) {
      this.garageDir = -this.garageDir; // demi-tour avant d'entrer dans un mur
      if (this.garageBlocked(this.orbit.yaw)) this.orbit.yaw = this.garageFreeYaw(this.orbit.yaw);
    } else this.orbit.yaw = next;
  }

  garageBlocked(oy) {
    const b = this.car.body.position;
    const yaw = this.camHeading + oy;
    const d = Math.cos(this.orbit.pitch) * this.orbit.dist;
    const h = Math.sin(this.orbit.pitch) * this.orbit.dist + 1;
    const res = new CANNON.RaycastResult();
    this.world.raycastClosest(new CANNON.Vec3(b.x, b.y + 0.8, b.z), new CANNON.Vec3(b.x + Math.sin(yaw) * (d + 0.8), b.y + h, b.z + Math.cos(yaw) * (d + 0.8)), { collisionFilterMask: 1, skipBackfaces: false }, res);
    return res.hasHit && !(res.body.userData && res.body.userData.kind === 'ground');
  }

  garageFreeYaw(from) {
    for (let k = 1; k <= 24; k++) {
      for (const s of [1, -1]) {
        const y = from + s * k * (Math.PI / 24);
        if (!this.garageBlocked(y)) return y;
      }
    }
    return from;
  }

  // Ombre de contact : projetée verticalement sur le sol sous la voiture, inclinée selon la pente,
  // de plus en plus pâle quand la voiture monte, invisible au-delà de ~6 m.
  updateShadow() {
    const S = this.model.shadow;
    if (!S) return;
    const root = this.model.visual.root;
    const off = S.userData.offset;
    if (!this._shRay) this._shRay = { res: new CANNON.RaycastResult(), from: new CANNON.Vec3(), to: new CANNON.Vec3(), p: new THREE.Vector3(), n: new THREE.Vector3(), q: new THREE.Quaternion(), fwd: new THREE.Vector3() };
    const T = this._shRay;
    this.model.group.updateMatrixWorld(true);
    T.p.set(off.x, 0.3, off.z).applyMatrix4(root.matrixWorld);
    T.from.set(T.p.x, T.p.y + 1.2, T.p.z);
    T.to.set(T.p.x, T.p.y - 7, T.p.z);
    T.res.reset();
    this.world.raycastClosest(T.from, T.to, { collisionFilterMask: 1, skipBackfaces: true }, T.res);
    if (!T.res.hasHit || T.res.body.userData && T.res.body.userData.kind === 'tree') {
      S.visible = false;
      return;
    }
    const hp = T.res.hitPointWorld;
    const hn = T.res.hitNormalWorld;
    const h = Math.max(0, T.p.y - 0.3 - hp.y); // hauteur du bas de caisse au-dessus du sol
    const fade = Math.max(0, Math.min(1, 1 - (h - 0.25) / 5));
    S.visible = fade > 0.02;
    S.userData.fade.value = fade;
    T.n.set(hn.x, hn.y, hn.z);
    if (T.n.y < 0.2) T.n.set(0, 1, 0);
    S.position.set(hp.x, hp.y, hp.z).addScaledVector(T.n, 0.03);
    // orientation : normale du sol + cap de la voiture
    T.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), T.n);
    S.quaternion.copy(T.q);
    S.rotateY(this.heading());
    // l'ombre s'élargit un peu avec la hauteur
    const sc = 1 + Math.min(h, 5) * 0.06;
    S.scale.set(sc, 1, sc);
  }

  // écrans de bord + rétroviseur (seulement en vue intérieure)
  updateCockpit() {
    const vis = this.model.visual;
    if (this.camMode !== 3 || (this.paused && this.ui.menuOpen)) return;
    this.frameNo++;
    if (vis.cluster && this.frameNo % 4 === 0) vis.cluster.draw(this.car);
    if (vis.nav && this.frameNo % 8 === 2) this.drawNav(vis.nav);
    if (vis.mirror && this.frameNo % 2 === 1) {
      const M = vis.mirror;
      const root = vis.root;
      root.updateMatrixWorld(true);
      M.cam.position.copy(M.pos).applyMatrix4(root.matrixWorld);
      const back = new THREE.Vector3(0, -0.02, 1).transformDirection(root.matrixWorld);
      M.cam.up.set(0, 1, 0).transformDirection(root.matrixWorld);
      M.cam.lookAt(M.cam.position.clone().add(back));
      const r = this.renderer;
      const au = r.shadowMap.autoUpdate;
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(M.target);
      r.render(this.scene, M.cam);
      r.setRenderTarget(null);
      r.shadowMap.autoUpdate = au;
    }
  }

  drawNav(nav) {
    const c = nav.canvas;
    const x = c.getContext('2d');
    const W = c.width;
    const H = c.height;
    x.fillStyle = '#0b0f14';
    x.fillRect(0, 0, W, H);
    const map = this.ui.mapImage;
    const p = this.car.body.position;
    if (map) {
      // carte centrée sur la voiture, orientée cap en haut
      const s = this.ui.mapScale;
      x.save();
      x.beginPath();
      x.rect(6, 30, W - 12, H - 70);
      x.clip();
      x.translate(W / 2, H * 0.62);
      x.rotate(this.camHeading);
      x.scale(2.4, 2.4);
      x.globalAlpha = 0.9;
      x.drawImage(map, -map.width / 2 - p.x * s, -map.height / 2 - p.z * s);
      x.restore();
    }
    x.fillStyle = '#2fa8ff';
    x.beginPath();
    x.moveTo(W / 2, H * 0.62 - 12);
    x.lineTo(W / 2 + 8, H * 0.62 + 8);
    x.lineTo(W / 2, H * 0.62 + 3);
    x.lineTo(W / 2 - 8, H * 0.62 + 8);
    x.fill();
    x.fillStyle = '#ffffff';
    x.font = 'bold 18px Arial';
    x.textAlign = 'left';
    x.fillText(this.zone.name, 10, 22);
    x.font = '14px Arial';
    x.fillStyle = '#8fd14f';
    x.fillText(`${Math.round(this.save.money).toLocaleString('fr-FR')} $`, 10, H - 16);
    x.textAlign = 'right';
    x.fillStyle = '#8796a6';
    x.fillText(`${(this.save.stats.totalDist / 1000).toFixed(1)} km`, W - 10, H - 16);
    nav.tex.needsUpdate = true;
  }

  render() {
    if (this.high && this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  // ---------------- Boucle ----------------
  frame() {
    let dt = Math.min(this.clock.getDelta(), 0.1);
    this.lastDt = dt;
    this.time += dt;
    const I = this.input;
    // raccourcis
    if (I.consume('KeyC')) {
      this.camMode = (this.camMode + 1) % CAMERAS.length;
      this.save.settings.camera = this.camMode;
      this.applyCameraVisibility();
      this.ui.showCamera(CAMERAS[this.camMode]);
    }
    for (let k = 1; k <= 5; k++) {
      if (I.consume('Digit' + k)) {
        this.camMode = k - 1;
        this.applyCameraVisibility();
        this.ui.showCamera(CAMERAS[this.camMode]);
      }
    }
    const started = document.getElementById('start').style.display === 'none';
    if (started) {
      if (I.consume('KeyG')) this.ui.toggleMenu('garage');
      if (I.consume('KeyJ')) this.ui.toggleMenu('quests');
      if (I.consume('KeyM')) this.ui.toggleMenu('map');
      if (I.consume('Escape') || I.consume('KeyP')) {
        if (this.ui.menuOpen) this.ui.closeMenu();
        else this.ui.openMenu('options');
      }
      if (I.consume('KeyR') && !this.paused) this.resetCar();
    }

    const inp = I.read(dt);
    if (!this.paused) {
      // contrôle en l'air : il faut ré-appuyer après le décollage
      const A = this.air;
      const ctl = { ...inp };
      if (A.on) {
        // en l'air : ←/→ seulement, rotation très lente pour se remettre droit (pas de salto, pas de vrille)
        ctl.pitch = 0;
        ctl.roll = inp.steer;
        ctl.yawAir = 0;
        if (A.steerLatch) {
          ctl.roll = 0;
          ctl.yawAir = 0;
        }
      }
      this.acc += dt;
      let n = 0;
      const F = this.fixed || FIXED;
      const maxN = this.maxSteps || 8;
      while (this.acc >= F && n < maxN) {
        this.car.update(ctl, F);
        this.car.preventTunnel(this.world, F);
        this.world.step(F);
        this.acc -= F;
        n++;
      }
      if (n >= maxN) this.acc = 0;
      this.updateStunts(dt, inp);
      this.updateDriving(dt);
      this.race.update(dt);
      this.saveTimer += dt;
      if (this.saveTimer > 3) {
        this.saveTimer = 0;
        writeSave(this.save);
      }
    } else if (this.ui.menuOpen && this.ui.tab !== 'garage') {
      this.orbit.yaw += dt * 0.3;
    }
    this.syncModel();
    const savedMode = this.camMode;
    if (this.paused && this.ui.menuOpen) {
      this.camMode = 4;
    }
    const garageView = this.paused && this.ui.menuOpen && this.ui.tab === 'garage';
    if (garageView) this.updateGarageView(dt);
    else if (this.camera.view && this.camera.view.enabled) {
      this.camera.clearViewOffset();
      this.garageLayout = null;
    }
    this.updateCamera(dt);
    this.camMode = savedMode;
    for (const st of this.stars) if (!st.found) st.mesh.rotation.y += dt * 2;
    const skid = !this.paused && (this.car.isSliding() || (inp.handbrake && Math.abs(this.car.speed) > 5 && this.car.groundContacts > 2));
    this.audio.update(this.car, skid, this.air.on);
    this.ui.drawSpeedo(this.car);
    this.ui.drawMinimap(this.car.body.position.x, this.car.body.position.z, this.camHeading);
    this.ui.update(dt, { zone: this.zone.name, drift: this.drift, air: this.air.on ? this.air.time : 0 });
    this.sizeTimer = (this.sizeTimer || 0) - dt;
    if (this.sizeTimer <= 0) {
      this.sizeTimer = 0.5;
      const el = document.getElementById('game');
      if (el && (Math.abs(el.clientWidth - this.viewW) > 1 || Math.abs(el.clientHeight - this.viewH) > 1)) this.resize();
    }
    this.treeTimer = (this.treeTimer || 0) - dt;
    if (this.treeTimer <= 0) {
      this.treeTimer = 0.5;
      const bp = this.car.body.position;
      cullTrees(bp.x, bp.z, this.Q ? this.Q.trees : Infinity);
      const sr = this.Q ? this.Q.stars : 1e9;
      for (const st of this.stars) st.mesh.visible = !st.found && Math.hypot(st.x - bp.x, st.z - bp.z) < sr;
    }
    if (this.grass.mesh.visible) this.grass.update(this.car.body.position.x, this.car.body.position.z, dt);
    if (!this.paused) this.effects.update(dt, this.car, skid, this.model.visual);
    this.updateCockpit();
    this.render();
    I.endFrame();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new Game();
  // La partie n'est PAS accessible depuis le navigateur (console, « javascript: » dans la barre d'adresse…) :
  // seulement en test sur l'ordinateur (fichier local ou serveur local).
  if (location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.game = game;
  // boutons tactiles caméra / retourner la voiture : seules ces deux touches peuvent être envoyées
  const allowed = new Set(['KeyC', 'KeyR']);
  Object.defineProperty(window, 'stuntKey', { value: (code) => allowed.has(code) && game.input && game.input.pressed.add(code), writable: false, configurable: false });
});

export { CARS };
