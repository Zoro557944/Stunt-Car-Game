# 🚗 Stunt Car Game

Jeu de voiture 3D en open world, dans le navigateur, axé sur les **cascades et les sauts**
(inspiré du style « Extreme Car Driving »).

## ▶️ Jouer

1. Télécharge le dépôt (bouton **Code → Download ZIP**) et décompresse-le.
2. Double-clique sur **`index.html`** : le jeu s'ouvre dans ton navigateur (Chrome, Edge ou Firefox).

Pas d'installation, pas de serveur : tout est dans `index.html` + `dist/` (le jeu et un fichier par voiture).
La progression (argent, voitures, quêtes) est sauvegardée automatiquement dans le navigateur.

## ⚙️ Qualité graphique (Options)

| Niveau | Contenu |
|---|---|
| Basse | la plus fluide : pas d'ombres, un peu d'herbe 3D près de la voiture, vue un peu moins lointaine |
| Moyenne | ombres, herbe 3D, tout le décor (choisie automatiquement sur téléphone) |
| Haute | ombres fines, effet de lumière (bloom) |
| Ultra | image jusqu'à 2x plus nette, ombres encore plus fines, herbe dense et lointaine (choisie sur ordinateur) |

## 🔄 Mises à jour

**Menu réservé** : 5 appuis rapides sur le numéro de version en bas des Options, puis le code d'accès de
15 caractères (connu seulement du propriétaire ; seule son empreinte est dans le jeu) : copier / charger une partie (code compact de 60 à 200 caractères environ, toute la partie, signé).

**Sauvegarde protégée** : chaque copie est signée (modifiée à la main = refusée) et la partie n'est pas accessible
depuis la console du navigateur sur le site.


**Remise à zéro générale** : augmenter `RESET_ID` dans `src/save.js` efface la progression de tous les
joueurs (argent, voitures, quêtes, étoiles) à leur prochain lancement ; les réglages sont gardés et les
anciens codes de sauvegarde sont refusés.

À chaque `npm run build`, le jeu reçoit un nouveau numéro de version (`version.json`). Les joueurs qui ont
encore l'ancienne version ouverte voient un écran plein « Nouvelle version disponible » (vérifié toutes les
30 s et au retour sur l'onglet) : leur partie est sauvegardée, le jeu est arrêté et bloqué, et le seul choix
est le bouton « Relancer la page ».

## 🌐 Mettre le jeu en ligne sur Netlify

**Méthode 1 — glisser-déposer (la plus simple, sans compte GitHub relié)**
1. Va sur https://app.netlify.com/drop (connecte-toi ou crée un compte gratuit).
2. Décompresse `stunt-car-game-netlify.zip` (fourni à part) et **glisse le dossier** sur la page.
   Ou, depuis ce dépôt : glisse un dossier contenant seulement `index.html` et le dossier `dist/`.
3. Netlify te donne une adresse du type `https://nom-au-hasard.netlify.app` : c'est ton jeu en ligne.
   Tu peux changer le nom dans *Site configuration → Change site name*.

**Méthode 2 — relier le dépôt GitHub (mise à jour automatique à chaque modification)**
1. Sur Netlify : *Add new site → Import an existing project → GitHub* et choisis ce dépôt.
2. Choisis la branche à publier. Le fichier `netlify.toml` règle tout seul la configuration
   (aucune compilation : il copie `index.html` et `dist/` dans `public/`).
3. Clique sur *Deploy*.

Le site fait environ 61 Mo (dont ~58 Mo de modèles de voitures, chargés seulement quand on choisit la voiture),
ce qui passe dans l'offre gratuite de Netlify.

## 🎮 Commandes

| Touche | Action |
|---|---|
| Z / W / ↑ | Accélérer |
| S / ↓ | Freiner / marche arrière |
| Q / A / ← et D / → | Tourner |
| Espace | Frein à main (drift) |
| Maj (Shift) | Nitro |
| C (ou 1-5) | Caméra : poursuite, poursuite loin, capot, intérieur, orbite |
| R | Remettre la voiture sur ses roues |
| G / J / M | Garage / Quêtes / Carte (téléportation) |
| Échap / P | Pause & options |
| En l'air | ←/→ : rotation très lente pour remettre la voiture droite (pas de salto) ; le saut est encaissé dès que la voiture retouche le sol ; choc sur le toit = CRASH (rien n'est encaissé) |
| Souris | Clic-glisser pour regarder autour, molette pour zoomer (caméra orbite) |

Sur mobile/tablette, des boutons tactiles apparaissent automatiquement.

## 🎄 Décor de Noël

`src/season.js` : `SNOW = true` met de la neige à la place de l'herbe (sol, collines, montagnes, cartes) et des
arbres enneigés. Mettre `false` pour revenir à l'herbe.

## 🌍 La carte

- **Ville** : rues dans tous les sens avec des **tremplins dans les rues** et **dans les passages entre les immeubles**, petits immeubles accessibles par rampe, **parcours sur les toits** (sauter de toit en toit), **parking à étages**.
- **Parc central** au milieu de la ville : terrain d'herbe avec des bosses de toutes tailles et une colline.
- **Aéroport** : piste avec tremplins (dont un méga tremplin), une dizaine de **tremplins espacés de tailles variées**, **4 tremplins tonneau**, **grands tremplins rouges** vers les toits des hangars et du terminal, accès au **Grand bol**, saut par-dessus un **avion**, parc à conteneurs.
- **Stunt Park** : méga tremplin de 30 m, saut par-dessus les bus, saut sur un bâtiment, table pyramide, champ de kickers, quarter pipes.
- **Grand bol** (à l'ouest de l'aéroport) : creusé dans le sol, 100 m de large et 14 m de profondeur. Physique normale : on roule sur la paroi comme sur n'importe quelle pente.
- **Champ de terre** : bosses en série, dunes, tremplins de terre.
- **Collines** et **campagne** : grandes collines, **bosses de terre dans l'herbe** (seules ou en série), forêts de feuillus et de sapins.
- **Autoroute géante** qui fait le tour de la carte : 2 × 2 voies, terre-plein central, glissières, sans tremplin, **virages arrondis** (rayon 400 m) pour garder sa vitesse.
- **Montagnes** en relief à l'horizon (roche, herbe, neige), ciel physique, brume, herbe en 3D autour de la voiture, traces de pneus et fumée.
- **30+ étoiles dorées** cachées (certaines sur les toits ou en plein vol).

## 🏁 Course (ville)

- Départ : le **rond jaune** avec la pancarte « COURSE », sur le trottoir de la rue est (près de la route est) (ou **Course 🏁** dans la carte, qui place juste devant).
- Pendant la course : glissières métalliques des deux côtés du circuit (comme sur l'autoroute), flèches jaunes
  au sol et panneaux « tout droit » aux carrefours. Hors course, glissières et flèches disparaissent.
- On choisit la difficulté, puis compte à rebours **5 → 0** avec 5 feux rouges qui passent au vert : GO !
- **Un tour de 5 km** contre 3 pilotes (voitures « fantômes », sans collision) : départ rue est, rue sud,
  rue x = -70, route nord, aéroport, tronçon d'autoroute (nord et est), Stunt Park, retour en ville
  (tracé dans `src/raceroute.js`).
- Les adversaires ne dépassent **jamais la vitesse max de la voiture du joueur**.
- Gains : **1er 5 000 $, 2e 3 000 $, 3e 2 000 $** — Facile −15 %, Normal, Difficile +15 %.
- Tour des adversaires : environ **1:42** en Facile, **1:32** en Normal, **1:22** en Difficile.
- **En moto, on court contre 3 motos** (Ducato Panigalo, Kawazaki ZX-6R, Kawazaki H2R) qui penchent dans les virages.
- Course annulée si on se téléporte, change de voiture ou quitte le circuit.

## 💰 Argent & progression

- Tu gagnes de l'argent **en roulant** (plus tu vas vite, plus tu gagnes) et **en sautant** (temps en l'air, distance),
  en **atterrissant sur des toits** et en trouvant des étoiles.
- **Sauts** : en l'air, ←/→ fait tourner la voiture très lentement pour se remettre droit (pas de salto). Le saut est encaissé **dès que la voiture retouche le sol** ;
  si c'est le **toit** (ou la voiture sur le côté) qui touche : **CRASH**, rien n'est encaissé.
- **108 quêtes** : distance, vitesse, sauts (durée, longueur, hauteur, nombre), atterrissages parfaits, toits, drift,
  argent gagné, garage, étoiles, nitro, exploration des zones, marques, défis par zone (sans quêtes de figures).
- **10 quêtes du jour** (renouvelées à minuit), **6 000 $ chacune**, et **15 000 $ de bonus** quand les 10 sont faites.
- **20 supercars en vrais modèles 3D** (carrosserie, jantes et **habitacle réels**), avec des **noms modifiés** :
  Pfalzer Kayman S (gratuite) · Chevalier Corsa C8 Cabriolet · Audax R-8 V10 · Maserotti GranTurismo MC ·
  Nisaru GT-X R35 Aimgain · Ashton Marlin Vanguard Roadster · Ferrano F-50 · Ferrano 4.5 Italia · Pfalzer 9X1 Turbo S ·
  Lanzarotti Uragano LB Silhouette · Ferrano 4.8 GTB · McLane 7.2S · Pfalzer Carrera GTX · Ferrano F-8 Tributo ·
  Lanzarotti Avventura SVJ Roadster · Pfalzer 9.18 Spyder · McLane P-1 GTR · LaFerrano · Paganelli Huayna · Kronigsberg One Pro.
- Physique calée sur chaque vraie voiture : puissance, poids, vitesse max, transmission (propulsion / 4 roues motrices),
  **empattement et voies mesurés sur le modèle 3D**. Les roues tournent, braquent et suivent la suspension.
- Caméras capot et intérieure placées automatiquement (pare-brise détecté sur le modèle), habitacle éclairé.
- Garage : la voiture est affichée en 3D à côté du menu (couleur visible en direct). Peinture personnalisable (sauf livrées de course d'origine : R-8, MC, P-1 GTR, One Pro).

## 🏍️ Motos

- **10 motos en vrais modèles 3D** dans l'onglet **🏍️ Motos** du garage (onglet **🚗 Voitures** à côté) :
  KTN 450 Cross · Hondo CRF 450 · Moto Rétro Café Racer · Kawazaki Ninjo ZX-6R · Suzuko GSX-R 750 · Ducato Supersporto ·
  Suzuko Hayabuza · Ducato Panigalo V4 SP · Kanedo Akiro · Kawazaki Ninjo H2R.
- Un pilote (combinaison, gants, bottes, casque) est assis sur la moto et penche dans les virages.
- Prix de 14 400 $ (KTN 450 Cross) à **600 000 $** (Ninjo H2R) ; vitesse max de **300 à 420 km/h** (paliers de 10 km/h, H2R 420, Akiro 380, Panigalo 370…).
- **Menu Pilote** (garage, onglet Motos → « 🎨 Personnaliser le pilote ») : couleur du **casque**, de la **bande du casque**,
  de la **visière** (fumée, iridium or, bleu…), de la **combinaison**, des **gants** et des **bottes**.
  Aperçu en direct sur la moto, **300 $** par partie modifiée.
- Modèles allégés (textures 512 px) pour ne pas saturer la mémoire des téléphones ; les modèles qui ne sont plus
  affichés sont libérés de la mémoire.

## 🚘 Ajouter d'autres modèles 3D

Les voitures sont de vrais modèles 3D (fichiers `assets/cars/<id>.glb`), chargés seulement quand tu choisis la voiture
(`dist/cars/<id>.js`) pour que le jeu démarre vite.

## 📜 Crédits

Modèles 3D sous licence **CC-BY 4.0** (https://creativecommons.org/licenses/by/4.0/), adaptés pour le jeu
(orientation, mise à l'échelle, roues séparées, compression). Les marques et noms des voitures ont été modifiés dans le jeu.

| Voiture (jeu) | Modèle d'origine | Auteur |
|---|---|---|
| Pfalzer Kayman S | [2014 Porsche Cayman S (981)](https://sketchfab.com/3d-models/2014-porsche-cayman-s-981-03e383400bb74626bcdedbbe198a5849) | Ddiaz Design |
| Chevalier Corsa C8 Cabriolet | [2020 Chevrolet Corvette C8 Stingray Convertible](https://sketchfab.com/3d-models/2020-chevrolet-corvette-c8-stingray-convertible-01d63aa7013347acbfa62bc00e0b2df6) | Ddiaz Design |
| Audax R-8 V10 | [Audi R8](https://sketchfab.com/3d-models/audi-r8-0e5c6feed3ff489093e33e686dd8f796) | Randomness |
| Maserotti GranTurismo MC | [Maserati Granturismo Mc Stradale](https://sketchfab.com/3d-models/maserati-granturismo-mc-stradale-bd664db30df143cc80ed6f47c50cc4dc) | dream |
| Nisaru GT-X R35 Aimgain | [Nissan Aimgain GT R35 Type2](https://sketchfab.com/3d-models/nissan-aimgain-gt-r35-type2-77456704dc1b4d299a23fecdf341003c) | vecarz |
| Ashton Marlin Vanguard Roadster | [Aston Martin Vantage Roadster](https://sketchfab.com/3d-models/aston-martin-vantage-roadster-wwwvecarzcom-dbdd5aadc1d64df289f65fc0f6da3c07) | vecarz |
| Ferrano F-50 | [1995 Ferrari F50](https://sketchfab.com/3d-models/1995-ferrari-f50-9d7ec096be3546e3967ebdb5e4a87e31) | Ddiaz Design |
| Ferrano 4.5 Italia | [Ferrari 458 Italia](https://github.com/mrdoob/three.js/blob/dev/examples/models/gltf/ferrari.glb) (exemples three.js) | vicent091036 |
| Pfalzer 9X1 Turbo S | [Porsche 911 with interior](https://sketchfab.com/3d-models/porsche-911-with-interior-877b1bc1739f4a2bb65d62fd7ffd9f75) | n.brizitskaya |
| Lanzarotti Uragano LB Silhouette | [2019 Lamborghini Huracán GT LB★Silhouette](https://sketchfab.com/3d-models/2019-lamborghini-huracan-gt-lbsilhouette-581ec409717e43e982f43272e8439c56) | Ddiaz Design |
| Ferrano 4.8 GTB | [2016 Ferrari 488 GTB](https://sketchfab.com/3d-models/2016-ferrari-488-gtb-929feda77330442c892c334522d6ec10) | Ddiaz Design |
| McLane 7.2S | [2017 McLaren 720S](https://sketchfab.com/3d-models/2017-mclaren-720s-738727995dd7489086975659fe852637) | Ddiaz Design |
| Pfalzer Carrera GTX | [2004 Porsche Carrera GT](https://sketchfab.com/3d-models/2004-porsche-carrera-gt-a43be10ac0174dc0a35984c2d41d4058) | Ddiaz Design |
| Ferrano F-8 Tributo | [2020 Ferrari F8 Tributo](https://sketchfab.com/3d-models/2020-ferrari-f8-tributo-8a86c4d634f64f8b8ee836bc93fa6ac8) | Ddiaz Design |
| Lanzarotti Avventura SVJ Roadster | [2020 Lamborghini Aventador SVJ 63 Roadster](https://sketchfab.com/3d-models/2020-lamborghini-aventador-svj-63-roadster-3a1191226c534574bf00f491d0deea0d) | Ddiaz Design |
| Pfalzer 9.18 Spyder | [2015 Porsche 918 Spyder](https://sketchfab.com/3d-models/2015-porsche-918-spyder-f6d03ef13bf243c8b632ca7bacd8c0f3) | Ddiaz Design |
| McLane P-1 GTR | [Free McLaren P1 GTR](https://sketchfab.com/3d-models/free-mclaren-p1-gtr-d805bec04cf5407fa7c036c20c726d39) | Desiccated_Lemon |
| LaFerrano | [2014 Ferrari LaFerrari](https://sketchfab.com/3d-models/2014-ferrari-laferrari-8b46fa49718647de846387ef4c1e95b3) | Ddiaz Design |
| Paganelli Huayna | [Pagani Huayra [Free]](https://sketchfab.com/3d-models/pagani-huayra-free-c2d61a9f53a54a229547bb76e4b71e25) | Black Snow |
| Kronigsberg One Pro | [Koenigsegg One Pro](https://sketchfab.com/3d-models/koenigsegg-one-pro-26d50f742f3241f5a36081d93205c764) | Allay Design |

| Moto (jeu) | Modèle d'origine | Auteur |
|---|---|---|
| Kawazaki Ninjo H2R | [Kawasaki Ninja H2 [free]](https://sketchfab.com/3d-models/kawasaki-ninja-h2-free-0ab38d6e39664b25bfaf9f5c3e0c767c) | Anshuman dutta |
| Kawazaki Ninjo ZX-6R | [Kawasaki ninja ZX-6R](https://sketchfab.com/3d-models/kawasaki-ninja-zx-6r-4af2b6840b8045a5af5e8df8a85f04fa) | valvetin |
| Ducato Panigalo V4 SP | [2021 Ducati Panigale V4 SP](https://sketchfab.com/3d-models/2021-ducati-panigale-v4-sp-8c0632e4c54249758114490390f0b73f) | Gratisphile |
| Suzuko Hayabuza | [Suzuki Hayabusa](https://sketchfab.com/3d-models/suzuki-hayabusa-121f40c2c0974fb08823f3bd93c578fe) | JUSTGAME |
| Suzuko GSX-R 750 | [suzuki gsx 750 Bike 3D model](https://sketchfab.com/3d-models/suzuki-gsx-750-bike-3d-model-23a81cec59b24849bcc96027fd2871a7) | nouter2077 |
| Ducato Supersporto | [Sports Bike](https://sketchfab.com/3d-models/sports-bike-a80259b859c842d5824c25c61e0fc421) | Futurealiti |
| Kanedo Akiro | [Akira Bike](https://sketchfab.com/3d-models/akira-bike-a5b1dc49808b40a9b94f9a4a3073d548) | Ryanwill679 |
| Moto Rétro Café Racer | [motorcycle](https://sketchfab.com/3d-models/motorcycle-d3077af5fcf8464c884c6c1d611ff69b) | Chenchanchong |
| Hondo CRF 450 | [(FREE) Honda CRF 450](https://sketchfab.com/3d-models/free-honda-crf-450-c80f0e732e844580af412958c9d67315) | Jacobdesigns |
| KTN 450 Cross | [KTM Dirt Bike](https://sketchfab.com/3d-models/ktm-dirt-bike-e31415580d7a4a0d95ebd53895566b8f) | OCTbuilds |

- Textures herbe, carbone et ombre de voiture : exemples de [three.js](https://github.com/mrdoob/three.js) (MIT).

## 🛠️ Développement

Code source dans `src/` (Three.js pour la 3D, cannon-es pour la physique).

```bash
npm install
npm run build   # régénère dist/game.js, dist/cars/*.js et le numéro de version (version.json)
npm run watch   # reconstruit automatiquement à chaque modification
```

| Fichier | Rôle |
|---|---|
| `src/main.js` | Boucle de jeu, caméras, cascades, argent |
| `src/vehicle.js` | Physique de la voiture (moteur, freins, drift, nitro, aéro) |
| `src/cars.js` | Liste des voitures et caractéristiques |
| `src/carmodel.js` | Choix du modèle 3D (importé par le joueur ou vrai modèle) |
| `src/realcar.js` | Chargement à la demande des vrais modèles, roues, peinture, feux stop, caméras |
| `src/carglb.js` | Lecture des `.glb` (458 + imports du joueur) |
| `tools/pack-cars.mjs` | Emballe `assets/cars/*.glb` en `dist/cars/*.js` (fonctionne sans serveur) |
| `src/scenery.js` | Ciel, montagnes, arbres, herbe, textures de sol |
| `src/effects.js` | Traces de pneus et fumée |
| `src/world.js` / `src/builder.js` | Construction de la carte |
| `src/quests.js` | Quêtes et statistiques |
| `src/ui.js` | HUD, compteur, minicarte, menus |
| `src/audio.js` | Son moteur synthétisé |
