// C-CARGAR-SALDO-GERENTE (8 dic 2026, Richard: «cargar fondo a un Gerente está demasiado escondido»)
// — todos los países; los bolívares, solo en la pasada en español (Venezuela). La captura de la ayuda
// interna del formulario «Cargar saldo» sale del recorrido real del Gerente de Zona
// (e2e/recorrido/agenteDivoox.spec.ts, que la guarda como super-cargar-saldo-<es|en>.png):
//   agentes-super-cargar-saldo-es.webp → bolívares con la conversión a la vista (ciudad de ejemplo de Venezuela)
//   agentes-super-cargar-saldo-en.webp → dólares (ciudad de ejemplo de Estados Unidos)
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas: el superadmin no va al repositorio)
// Uso:
//   CAPTURAS=1 npm run recorrido -- agenteDivoox
//   node scripts/recorrido/capturas-cargar-saldo-gerente.mjs
//   node scripts/docs/subir-ayuda-interna.mjs --solo=agentes-super-cargar-saldo
//   node scripts/docs/subir-ayuda-interna.mjs --solo=agentes-super-caja-gerente
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: carpetas fijas del repositorio y de la carpeta privada */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const CARPETA = join(RAIZ, 'docs', 'capturas', 'agente-divoox');
mkdirSync(ORIGINALES_PRIVADAS, { recursive: true });
mkdirSync(CAPTURAS_PRIVADAS, { recursive: true });

// C-CAJA-GERENTE (8 dic 2026): también la «Caja del Gerente» de su ficha (super-caja-gerente).
const PIEZAS = ['cargar-saldo', 'caja-gerente'];
const SALIDAS = PIEZAS.flatMap((pieza) =>
  ['es', 'en'].map((idioma) => [pieza, idioma, `agentes-super-${pieza}-${idioma}.webp`]),
);
let faltan = 0;
for (const [pieza, idioma, webp] of SALIDAS) {
  const png = join(CARPETA, `super-${pieza}-${idioma}.png`);
  if (!existsSync(png)) {
    console.error(`Falta ${png}: corre antes «CAPTURAS=1 npm run recorrido -- agenteDivoox».`);
    faltan++;
    continue;
  }
  const original = join(ORIGINALES_PRIVADAS, webp.replace(/\.webp$/, '.png'));
  copyFileSync(png, original);
  execFileSync('cwebp', ['-quiet', '-q', '82', original, '-o', join(CAPTURAS_PRIVADAS, webp)]);
  console.log(`lista: ${webp}`);
}
process.exit(faltan ? 1 : 0);
