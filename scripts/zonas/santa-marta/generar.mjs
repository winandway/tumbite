// Desde la raíz: node scripts/zonas/santa-marta/generar.mjs > /tmp/Divoox-Santa-Marta.html
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
const raiz = 'scripts/zonas/santa-marta/';
const { outputFiles } = await build({
  entryPoints: [raiz + 'mapa.ts'],
  bundle: true,
  minify: true,
  write: false,
  platform: 'browser',
});
const css = readFileSync('node_modules/leaflet/dist/leaflet.css', 'utf8').replace(
  /url\(images\/[^)]+\)/g,
  'none',
);
const licencia = readFileSync('node_modules/leaflet/LICENSE', 'utf8');
process.stdout.write(
  readFileSync(raiz + 'index.html', 'utf8')
    .replace('/* LEAFLET */', () => css)
    .replace(
      '/* MAPA */',
      () => '/*' + licencia + '*/\n' + outputFiles[0].text.replace(/<\/script/gi, '<\\/script'),
    ),
);
