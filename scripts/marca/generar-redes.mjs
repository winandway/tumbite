// C-REDES-SOCIALES: dibuja los íconos de las redes para las apps (PNG de un solo color que la app
// tiñe con tintColor) a partir de los MISMOS trazos de packages/compartido/src/redesSociales.ts.
// Uso: node scripts/marca/generar-redes.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const fuente = readFileSync(join(raiz, 'packages/compartido/src/redesSociales.ts'), 'utf8');
const redes = [...fuente.matchAll(/id: '(\w+)'[\s\S]*?trazo:\s*'([^']+)'/g)];
if (redes.length !== 4) throw new Error(`Se esperaban 4 redes y hay ${redes.length}`);
for (const [, id, trazo] of redes) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="96" height="96"><path fill="#000" d="${trazo}"/></svg>`;
  const salida = join(raiz, 'packages/movil/assets/redes', `${id}.png`);
  await sharp(Buffer.from(svg)).png().toFile(salida);
  console.log('listo', salida);
}
