# 🚗 Stunt Car Game

Jeu de voiture 3D en open world, dans le navigateur, axé sur les **cascades et les sauts**
(inspiré du style « Extreme Car Driving »).

## ▶️ Jouer

1. Télécharge le dépôt (bouton **Code → Download ZIP**) et décompresse-le.
2. Double-clique sur **`index.html`** : le jeu s'ouvre dans ton navigateur (Chrome, Edge ou Firefox).

Pas d'installation, pas de serveur : tout est dans `index.html` + `dist/game.js`.
La progression (argent, voitures, quêtes) est sauvegardée automatiquement dans le navigateur.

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
| En l'air | S/↓ : cabrer (salto arrière) · Z/↑ (ré-appuyer) : piquer · ←/→ : tonneau · Espace+←/→ : vrille |
| Souris | Clic-glisser pour regarder autour, molette pour zoomer (caméra orbite) |

Sur mobile/tablette, des boutons tactiles apparaissent automatiquement.

## 🌍 La carte

- **Ville** : immeubles, petits immeubles accessibles par rampe, **parcours sur les toits** (sauter de toit en toit), **parking à étages**.
- **Parc central** au milieu de la ville : terrain d'herbe avec des bosses de toutes tailles et une colline.
- **Aéroport** : piste avec tremplins (dont un méga tremplin), rampes jusqu'au **toit du terminal**, sauts de toit en toit sur les **hangars**, saut par-dessus un **avion**, parc à conteneurs.
- **Stunt Park** : méga tremplin de 30 m, saut par-dessus les bus, saut sur un bâtiment, table pyramide, champ de kickers, quarter pipes.
- **Champ de terre** : bosses en série, dunes, tremplins de terre.
- **Collines** et **campagne** : grandes collines, **bosses de terre dans l'herbe** (seules ou en série), forêts de feuillus et de sapins, autoroute périphérique avec tremplins.
- **Montagnes** en relief à l'horizon (roche, herbe, neige), ciel physique, brume, herbe en 3D autour de la voiture, traces de pneus et fumée.
- **30+ étoiles dorées** cachées (certaines sur les toits ou en plein vol).

## 💰 Argent & progression

- Tu gagnes de l'argent **en roulant** (plus tu vas vite, plus tu gagnes), en **sautant** (temps en l'air, distance),
  en faisant des **figures** (saltos, tonneaux, vrilles), des **drifts**, en **atterrissant sur des toits**
  et en trouvant des étoiles.
- **126 quêtes** : distance (1 à 500 km), vitesse, temps en l'air, longueur de saut, nombre de sauts, hauteur,
  figures, atterrissages parfaits, toits précis, exploration des zones, drift, argent gagné, collection de voitures,
  marques (Lanzarotti, Ferrano…), étoiles, nitro, défis par zone, combos…
- **25 supercars** inspirées de modèles réels, avec des **noms et logos modifiés** : Chevalier Corsa C8 / Z06, Nisaru GT-X,
  Dodgeur Vypra ACR, Pfalzer 9X1 GT3 RS / 9.18 Spyder, Ashton Marlin Vanguard, Audax R-8, Maserotti MC-20,
  Lanzarotti Uragano EVO / STO / Avventura SVJ / Rivolta, Mercator AMX GT, Ferrano 4.5 Italia / 4.8 Pista / SF-X / LaFerrano,
  McLane 7.2S / Senza, Fjord GT, Paganelli Huayna, Rimar Nevara, Kronigsberg Jeskor, Bugani Chiaro.
  Dimensions, puissance, poids, vitesse max, adhérence et transmission reprennent celles des vraies voitures.
- Habitacle détaillé : compteur numérique animé, écran GPS, volant avec LED de rapport, sièges baquets,
  **rétroviseur intérieur fonctionnel**.
- Peinture personnalisable dans le garage.

## 🚘 Mettre tes propres modèles 3D (carrosserie exacte)

La « Ferrano 4.5 Italia » et la « 4.8 Pista » utilisent un vrai modèle 3D détaillé. Les autres voitures sont
générées en 3D par le jeu (formes, phares, prises d'air, jantes…).

Pour avoir une carrosserie exacte, tu peux **importer ton propre fichier `.glb`** pour n'importe quelle voiture :
Garage → choisis la voiture → **Importer…**. Le modèle est mis à l'échelle automatiquement, les roues sont détectées
par leur nom (`wheel`, `tire`, `rim`, `roue`…) et il reste enregistré dans le navigateur.
Coche « retourner 180° » si la voiture apparaît à l'envers. « Remettre le modèle d'origine » annule l'import.
⚠️ Utilise seulement des modèles dont la licence le permet.

## 📜 Crédits

- Modèle 3D « Ferrari 458 Italia » : **vicent091036**, licence CC-BY 4.0 (via les exemples de three.js) —
  badges neutralisés dans le jeu.
- Textures herbe, carbone et ombre de voiture : exemples de [three.js](https://github.com/mrdoob/three.js) (MIT).

## 🛠️ Développement

Code source dans `src/` (Three.js pour la 3D, cannon-es pour la physique).

```bash
npm install
npm run build   # régénère dist/game.js
npm run watch   # reconstruit automatiquement à chaque modification
```

| Fichier | Rôle |
|---|---|
| `src/main.js` | Boucle de jeu, caméras, cascades, argent |
| `src/vehicle.js` | Physique de la voiture (moteur, freins, drift, nitro, aéro) |
| `src/cars.js` | Liste des voitures et caractéristiques |
| `src/carmodel.js` | Choix du modèle 3D (importé, réaliste embarqué ou généré) |
| `src/carbuilder.js` | Générateur de carrosseries (surfaces lissées, optiques, jantes, ailerons) |
| `src/interior.js` | Habitacle (planche de bord, écrans, volant, sièges, rétroviseur) |
| `src/carglb.js` | Chargement des modèles `.glb` (458 embarquée + imports) |
| `src/scenery.js` | Ciel, montagnes, arbres, herbe, textures de sol |
| `src/effects.js` | Traces de pneus et fumée |
| `src/world.js` / `src/builder.js` | Construction de la carte |
| `src/quests.js` | Quêtes et statistiques |
| `src/ui.js` | HUD, compteur, minicarte, menus |
| `src/audio.js` | Son moteur synthétisé |
