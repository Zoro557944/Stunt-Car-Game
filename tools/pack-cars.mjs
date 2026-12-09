// Emballe chaque modèle assets/cars/<id>.glb dans dist/cars/<id>.js (base64) :
// le jeu les charge à la demande par une balise <script>, ce qui fonctionne aussi en ouvrant
// index.html directement (file://), sans serveur.
import fs from 'fs';
import path from 'path';

const src = 'assets/cars';
const out = 'dist/cars';
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(src)) {
  if (!f.endsWith('.glb')) continue;
  const id = path.basename(f, '.glb');
  const b64 = fs.readFileSync(path.join(src, f)).toString('base64');
  fs.writeFileSync(path.join(out, id + '.js'), `window.__carModel(${JSON.stringify(id)},"${b64}");\n`);
}
console.log('modèles emballés :', fs.readdirSync(out).length);
