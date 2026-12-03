import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-INICIO-CUENTA-CARGADA (2 dic 2026, Gerencia: «el recorrido completo de Comida» se caía en la selfie
 * de vez en cuando) — todos los países. Causa real (rastro de la vista previa de fase-gerente-equipo):
 * la prueba deslizaba «Conectarme» antes de que llegaran el estado, lo que le falta y sus papeles; la
 * barra de activación aparecía tarde, empujaba la hoja y el arrastre caía en el vacío (ninguna llamada
 * a conectar). Arreglo de raíz, sin subir tiempos de espera:
 * - Driver pinta una marca sin tamaño («inicio-cuenta-cargada») cuando ya llegó todo lo que mueve la hoja;
 * - la prueba la espera antes de deslizar;
 * - `deslizar` no arrastra hasta que el pulgar está quieto (vale para todos los deslizadores).
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-INICIO-CUENTA-CARGADA', () => {
  it('Driver marca cuándo la cuenta terminó de cargar (estado, faltas y papeles)', () => {
    const s = leer('apps/repartidor/src/Inicio.tsx');
    expect(s).toContain('{estado && faltas !== null && papeles.v ? (');
    expect(s).toContain('testID="inicio-cuenta-cargada"');
  });
  it('el recorrido espera esa marca antes de deslizar para conectarse', () => {
    const s = leer('e2e/recorrido/recorrido.spec.ts');
    const espera = s.indexOf("getByTestId('inicio-cuenta-cargada')");
    expect(espera).toBeGreaterThan(-1);
    expect(espera).toBeLessThan(s.indexOf("await deslizar(rep, 'conectarme');"));
  });
  it('deslizar espera a que el pulgar esté quieto antes de arrastrar', () => {
    const s = leer('e2e/recorrido/deslizar.ts');
    const cuerpo = s.slice(
      s.indexOf('export async function deslizar'),
      s.indexOf('p.mouse.down()'),
    );
    expect(cuerpo).toContain('await esperarQuieto(pulgar);');
  });
  it('el corazón de favoritos: quieto antes del toque y nunca un segundo toque si ya cambió', () => {
    const s = leer('e2e/recorrido/recorrido.spec.ts');
    const tramo = s.slice(
      s.indexOf('// Favoritos:'),
      s.indexOf("await cli.goto('/app/favorites')"),
    );
    expect(tramo).toContain('await esperarQuieto(corazon);');
    expect(tramo).toContain('if (!(await quitar.isVisible())) await corazon.click(');
  });
});
