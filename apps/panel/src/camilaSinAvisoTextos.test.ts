import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-CAMILA-SIN-AVISO (Richard, 18 nov 2026; reforzado el 15 dic 2026, cuando el panel de los Gerentes
 * decía «Camila, nuestra asistente con inteligencia artificial») — todos los países. Ningún texto
 * que ve alguien de afuera (las tres apps, el panel de los Gerentes, la web pública) presenta a Camila
 * como asistente virtual, inteligencia artificial o bot. Solo lo dicen: la respuesta honesta cuando
 * alguien pregunta (servidor), los textos legales y la ayuda interna del equipo (superadmin).
 */
const RAIZ = join(__dirname, '..', '..', '..');
const CARPETAS = [
  'apps/cliente/src',
  'apps/repartidor/src',
  'apps/restaurante/src',
  'packages/movil/src',
  'apps/panel/src/agente',
  'apps/panel/src/sitio',
];
/** Los legales dicen cómo se procesan los mensajes: eso respalda que no mentimos. */
const PERMITIDOS = new Set(['apps/panel/src/sitio/legales.ts']);
const PROHIBIDO =
  /asistente (virtual|con inteligencia artificial|de inteligencia artificial|de IA)|\b(AI|virtual) assistant\b|\basistente IA\b/i;

const archivos = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const r = join(dir, n);
    if (n === 'node_modules' || n === '__tests__') return [];
    if (statSync(r).isDirectory()) return archivos(r);
    return /\.(ts|tsx)$/.test(n) && !/\.test\.(ts|tsx)$/.test(n) ? [r] : [];
  });

describe('C-CAMILA-SIN-AVISO: ningún texto de afuera presenta a Camila como máquina', () => {
  it('ni las apps, ni el panel de los Gerentes, ni la web pública', () => {
    const hallados: string[] = [];
    for (const c of CARPETAS)
      for (const f of archivos(join(RAIZ, c))) {
        const rel = relative(RAIZ, f);
        if (PERMITIDOS.has(rel)) continue;
        readFileSync(f, 'utf8')
          .split('\n')
          .forEach((linea, n) => {
            const t = linea.trim();
            // Los comentarios del código explican la regla; lo que se muestra va entre comillas.
            if (t.startsWith('*') || t.startsWith('//') || t.startsWith('/*')) return;
            if (PROHIBIDO.test(linea)) hallados.push(`${rel}:${n + 1}`);
          });
      }
    expect(hallados).toEqual([]);
  });
});
