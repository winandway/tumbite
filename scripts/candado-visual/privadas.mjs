// C-CANDADO-VISUAL-PRIVADO (30 nov 2026): las capturas de referencia del superadmin NO se guardan a la
// vista (el repositorio es público y el panel interno no se muestra; C-DOCS-SIN-INTERNO). Van cifradas
// con AES-256-GCM en e2e/visual/referencias-privadas/*.png.cifrada; la nube las descifra en
// e2e/visual/.privadas (fuera de git) con el secreto CANDADO_VISUAL_CLAVE antes de comparar, y las
// vuelve a cifrar después de regenerarlas. Solo se reescribe la cifrada de una captura que CAMBIÓ (cada
// cifrado sale distinto, y si no el candado vería un cambio sin motivo en cada corrida).
// Uso: node scripts/candado-visual/privadas.mjs descifrar|cifrar
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..', '..');
export const CIFRADAS = join(RAIZ, 'e2e', 'visual', 'referencias-privadas');
export const CLARAS = join(RAIZ, 'e2e', 'visual', '.privadas');
const EXT = '.cifrada';

/** La clave de 32 bytes (en base64) del secreto CANDADO_VISUAL_CLAVE; null si no está. */
export function claveDe(texto) {
  if (!texto) return null;
  const k = Buffer.from(texto.trim(), 'base64');
  if (k.length !== 32) throw new Error('CANDADO_VISUAL_CLAVE debe ser de 32 bytes en base64.');
  return k;
}

export function cifrar(clave, datos) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', clave, iv);
  const cuerpo = Buffer.concat([c.update(datos), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), cuerpo]);
}

export function descifrar(clave, sobre) {
  const d = createDecipheriv('aes-256-gcm', clave, sobre.subarray(0, 12));
  d.setAuthTag(sobre.subarray(12, 28));
  return Buffer.concat([d.update(sobre.subarray(28)), d.final()]);
}

/** Descifra todas las referencias privadas en la carpeta clara. Devuelve cuántas. */
export function descifrarTodas(clave, de = CIFRADAS, a = CLARAS) {
  mkdirSync(a, { recursive: true });
  if (!existsSync(de)) return 0;
  let n = 0;
  for (const f of readdirSync(de).filter((x) => x.endsWith(EXT))) {
    writeFileSync(join(a, f.slice(0, -EXT.length)), descifrar(clave, readFileSync(join(de, f))));
    n++;
  }
  return n;
}

/** Cifra las capturas claras que son nuevas o cambiaron. Devuelve los nombres reescritos. */
export function cifrarCambiadas(clave, de = CLARAS, a = CIFRADAS) {
  mkdirSync(a, { recursive: true });
  if (!existsSync(de)) return [];
  const hechas = [];
  for (const f of readdirSync(de).filter((x) => x.endsWith('.png'))) {
    const clara = readFileSync(join(de, f));
    const destino = join(a, f + EXT);
    if (existsSync(destino) && descifrar(clave, readFileSync(destino)).equals(clara)) continue;
    writeFileSync(destino, cifrar(clave, clara));
    hechas.push(f);
  }
  return hechas;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const accion = process.argv[2];
  const clave = claveDe(process.env.CANDADO_VISUAL_CLAVE);
  if (!clave) {
    console.error('C-CANDADO-VISUAL-PRIVADO: falta el secreto CANDADO_VISUAL_CLAVE.');
    process.exit(1);
  }
  if (accion === 'descifrar')
    console.log(`candado-visual: ${descifrarTodas(clave)} referencias privadas listas.`);
  else if (accion === 'cifrar') {
    const h = cifrarCambiadas(clave);
    console.log(
      `candado-visual: ${h.length} referencias privadas cifradas de nuevo${h.length ? `: ${h.join(', ')}` : ''}.`,
    );
  } else {
    console.error('Uso: node scripts/candado-visual/privadas.mjs descifrar|cifrar');
    process.exit(1);
  }
}
