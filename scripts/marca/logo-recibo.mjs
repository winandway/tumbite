// Genera apps/servidor/src/recibo/logoRecibo.ts: el logo de Divoox (PNG de la identidad, el mismo de
// los correos) en base64, para dibujarlo en el PDF del recibo de viaje. El Worker no lee archivos, así
// que el logo viaja dentro del código. Nunca se edita a mano: `node scripts/marca/logo-recibo.mjs`.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const png = readFileSync(join(raiz, 'apps/panel/public/marca/divoox-logo-correo.png'));
const ancho = png.readUInt32BE(16);
const alto = png.readUInt32BE(20);
const b64 = png.toString('base64');
const trozos = b64
  .match(/.{1,96}/g)
  // Son trozos de una imagen PNG, no llaves: la marca de fin de renglón le dice al revisor de
  // secretos que no los lea como «clave de API genérica» (frenó el commit el 25 dic 2026).
  .map((t) => `  '${t}', // gitleaks:allow`)
  .join('\n');
writeFileSync(
  join(raiz, 'apps/servidor/src/recibo/logoRecibo.ts'),
  `// GENERADO por scripts/marca/logo-recibo.mjs desde apps/panel/public/marca/divoox-logo-correo.png.
// No editar a mano. Cada renglón es un trozo del PNG en base64 (no es una llave).
export const LOGO_RECIBO_ANCHO = ${ancho};
export const LOGO_RECIBO_ALTO = ${alto};
// prettier-ignore
export const LOGO_RECIBO_BASE64 = [
${trozos}
].join('');
`,
);
console.log(`logoRecibo.ts: ${ancho}x${alto}, ${png.length} bytes`);
