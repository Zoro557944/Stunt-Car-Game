// Numéro de version du jeu, renouvelé à chaque compilation (npm run build) :
// - src/version.js : la version intégrée dans dist/game.js ;
// - version.json   : la version publiée sur le site, que le jeu consulte régulièrement.
// Si les deux diffèrent, le jeu bloque l'ancienne version et demande de relancer la page.
import fs from 'fs';

const id = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
fs.writeFileSync('src/version.js', `// Fichier généré par tools/version.mjs (ne pas modifier à la main)\nexport const BUILD_ID = '${id}';\n`);
fs.writeFileSync('version.json', JSON.stringify({ build: id }) + '\n');
console.log('version du jeu :', id);
