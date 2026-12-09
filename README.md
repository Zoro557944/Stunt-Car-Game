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
- **Collines** et **campagne** : grandes collines, bosses, arbres, autoroute périphérique avec tremplins.
- **30+ étoiles dorées** cachées (certaines sur les toits ou en plein vol).

## 💰 Argent & progression

- Tu gagnes de l'argent **en roulant** (plus tu vas vite, plus tu gagnes), en **sautant** (temps en l'air, distance),
  en faisant des **figures** (saltos, tonneaux, vrilles), des **drifts**, en **atterrissant sur des toits**
  et en trouvant des étoiles.
- **126 quêtes** : distance (1 à 500 km), vitesse, temps en l'air, longueur de saut, nombre de sauts, hauteur,
  figures, atterrissages parfaits, toits précis, exploration des zones, drift, argent gagné, collection de voitures,
  marques (Lamborghini, Ferrari…), étoiles, nitro, défis par zone, combos…
- **24 supercars** : Corvette C8 / Z06, Nissan GT-R, Viper ACR, 911 GT3 RS, Aston Martin Vantage, Audi R8,
  Maserati MC20, Huracán EVO / STO, AMG GT Black Series, 488 Pista, 720S, Ford GT, SF90, Aventador SVJ, Revuelto,
  Senna, 918 Spyder, LaFerrari, Huayra BC, Rimac Nevera, Koenigsegg Jesko, Bugatti Chiron Super Sport.
  Chaque voiture a sa puissance, son poids, sa vitesse max, son adhérence et sa transmission (propulsion / 4 roues motrices).
- Peinture personnalisable dans le garage.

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
| `src/carmodel.js` | Modèles 3D des voitures (extérieur + cockpit) |
| `src/world.js` / `src/builder.js` | Construction de la carte |
| `src/quests.js` | Quêtes et statistiques |
| `src/ui.js` | HUD, compteur, minicarte, menus |
| `src/audio.js` | Son moteur synthétisé |
