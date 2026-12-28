import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-CAMIONES-SEGUIR-LA-CARGA (27 dic 2026, Richard: «todos los formularios deben guardar lo escrito») —
 * Venezuela, visible desde cualquier país. Ninguna casilla de texto de Camiones, ni del cliente ni del
 * conductor, escribe en un estado que se pierde al salir.
 */
const RAIZ = join(__dirname, '../../../..');
const CARPETAS = ['apps/cliente/src/camiones', 'apps/repartidor/src/camiones'];

describe('C-CAMIONES-SEGUIR-LA-CARGA: lo escrito se guarda', () => {
  const pantallas = CARPETAS.flatMap((c) =>
    readdirSync(join(RAIZ, c))
      .filter((f) => f.endsWith('.tsx'))
      .map((f) => [`${c}/${f}`, readFileSync(join(RAIZ, c, f), 'utf8')] as const),
  ).filter(([, x]) => x.includes('onChangeText='));
  /** Piezas sin estado propio: escriben en el borrador de la pantalla que las usa. */
  const DENTRO_DE = new Map([
    ['PreguntasCarga.tsx', 'apps/cliente/src/camiones/PantallaPublicar.tsx'],
    ['ExtrasCarga.tsx', 'apps/cliente/src/camiones/PantallaPublicar.tsx'],
  ]);

  it('encuentra las pantallas que tienen casillas', () => {
    expect(pantallas.length).toBeGreaterThan(6);
  });
  it.each(pantallas)('%s', (nombre, suyo) => {
    const pieza = nombre.split('/').pop() ?? '';
    const pantalla = DENTRO_DE.get(pieza);
    const x = pantalla ? readFileSync(join(RAIZ, pantalla), 'utf8') : suyo;
    if (pantalla) expect(x).toContain(`from './${pieza.replace('.tsx', '')}'`);
    // `onChangeText={setAlgo}` es un useState suelto: al salir de la pantalla se borra.
    expect(suyo).not.toMatch(/onChangeText=\{set[A-Z]/);
    expect(x).toMatch(/useBorrador|useContestar/);
  });
});
