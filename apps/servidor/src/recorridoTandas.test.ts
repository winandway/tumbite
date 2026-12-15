import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * C-RECORRIDO-TANDAS (16 nov 2026) — todos los países. El recorrido completo en un solo carril pasó
 * de su límite de 20 minutos tres veces seguidas y frenó la publicación (76 pruebas, ~15,5 min de
 * pruebas más la compilación). Ahora corre en tres tandas en paralelo, armadas por tiempo medido.
 * Candado: ninguna prueba se queda sin correr ni corre dos veces, cada tanda tiene su límite y su
 * aviso al 70 % con el mismo número, y el aviso sale justo al pasar ese umbral.
 * 21 nov 2026: la tanda 3 («todo lo demás») ya rozaba los 20 minutos (19 min 39 s en una corrida verde)
 * y se cortó tres veces seguidas, frenando toda publicación: «todo lo demás» se parte en dos (3 y 4).
 */
const raiz = (f: string) => fileURLToPath(new URL(`../../../${f}`, import.meta.url).href);

type Tandas = {
  tanda: (n: number) => string[];
  pesoDe: (f: string) => number;
  archivosDeRecorrido: () => string[];
};
type ConTiempo = {
  UMBRAL: number;
  avisoDeTiempo: (nombre: string, segundos: number, limiteMin: number) => string | null;
};

describe('C-RECORRIDO-TANDAS', () => {
  it('las cinco tandas cubren todas las pruebas del recorrido, cada una una sola vez', async () => {
    const t = (await import(raiz('scripts/recorrido/tandas.mjs'))) as Tandas;
    const todas = t.archivosDeRecorrido();
    expect(todas.length).toBeGreaterThan(30);
    const repartidas = [1, 2, 3, 4, 5].flatMap((n) => t.tanda(n));
    expect([...repartidas].sort()).toEqual(todas);
    expect(new Set(repartidas).size).toBe(repartidas.length);
    for (const n of [1, 2, 3, 4, 5]) expect(t.tanda(n).length, `tanda ${n}`).toBeGreaterThan(0);
    // «Todo lo demás» se reparte parejo POR TIEMPO entre la 3 y la 4 (1 dic 2026: por cantidad de
    // archivos el rediseño de Driver y otros dos pesados cayeron juntos en la 4, 18 de sus 20 min).
    const peso = (n: number) => t.tanda(n).reduce((s, f) => s + t.pesoDe(f), 0);
    const total = peso(3) + peso(4);
    expect(Math.abs(peso(3) - peso(4)) / total).toBeLessThan(0.15);
    // El rediseño de Driver (el más pesado) no comparte tanda con los dos que le siguen.
    const conDriver = t.tanda(3).includes('redisenoDriver.spec.ts') ? 3 : 4;
    for (const f of ['regresoPasajero.spec.ts', 'conectarDeslizando.spec.ts'])
      expect(t.tanda(conDriver)).not.toContain(f);
  });

  it('1 dic 2026: lo pesado de «todo lo demás» va a las tandas 1 y 2 (la 3 rozaba los 20 minutos)', async () => {
    // La tanda 3 tenía ~17 min de pruebas (rediseño de Driver, Camila, regalos, correo) y se cortó a
    // los 20 min con una máquina lenta; la 1 y la 2 terminaban en ~11. Medido en la corrida 46544587238.
    const t = (await import(raiz('scripts/recorrido/tandas.mjs'))) as Tandas;
    // 12 dic 2026 (plan CI/CD): la 1 era la más larga de todo verify (802 s); el pedido de punta a
    // punta queda solo y Camila y el correo pasan juntas a la tanda 5.
    expect(t.tanda(1)).toEqual(['recorrido.spec.ts']);
    // 15 dic 2026: el Inicio nuevo de Driver (~343 s) y «Aceptar» (~160 s) cierran la 5, después de
    // Camila y el correo.
    expect(t.tanda(5)).toEqual([
      'camila.spec.ts',
      'correoObligatorio.spec.ts',
      'inicioMapaProtagonista.spec.ts',
      'aceptarSiempreVisible.spec.ts',
    ]);
    // Y la 3 y la 4 quedan con margen: cada una por debajo de 760 s medidos (el corte es a los 20 min,
    // con unos 4 de compilación y espacio para un reintento).
    for (const n of [3, 4])
      expect(t.tanda(n).reduce((suma, f) => suma + t.pesoDe(f), 0)).toBeLessThan(760);
    expect(t.tanda(2)).toEqual(
      expect.arrayContaining(['regalosDivoox.spec.ts', 'agenteDivoox.spec.ts']),
    );
    for (const n of [3, 4])
      for (const pesado of ['camila', 'correoObligatorio', 'regalosDivoox', 'agenteDivoox'])
        expect(t.tanda(n)).not.toContain(`${pesado}.spec.ts`);
  });

  it('la corrida tiene las cinco tandas en paralelo, cada una con su aviso al 70 % de su límite', () => {
    const y = readFileSync(raiz('.github/workflows/verify.yml'), 'utf8');
    expect(y).toMatch(/recorrido:\n\s+runs-on: ubuntu-latest\n\s+strategy:/);
    expect(y).toMatch(/tanda: \[1, 2, 3, 4, 5\]\n/);
    expect(y).not.toMatch(/needs: verify/);
    const limite = /con-tiempo\.mjs (\d+) /.exec(y)?.[1];
    const corte =
      /npm run recorrido -- \$\(node scripts\/recorrido\/tandas\.mjs[^\n]*\n\s+timeout-minutes: (\d+)/.exec(
        y,
      )?.[1];
    expect(limite).toBeTruthy();
    expect(corte).toBe(limite);
    // El recorrido ya no corre entero en un solo carril.
    expect(y.match(/npm run recorrido/g)).toHaveLength(1);
  });

  it('avisa al pasar el 70 % del límite, y no antes', async () => {
    const c = (await import(raiz('scripts/recorrido/con-tiempo.mjs'))) as ConTiempo;
    expect(c.UMBRAL).toBe(0.7);
    expect(c.avisoDeTiempo('Recorrido, tanda 3', 14 * 60, 20)).toBeNull();
    const aviso = c.avisoDeTiempo('Recorrido, tanda 3', 14 * 60 + 30, 20);
    expect(aviso).toContain('Recorrido, tanda 3');
    expect(aviso).toContain('73 %');
  });
});
