import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { asegurarEsquema, reiniciarEsquema } from './esquema';

/**
 * C-SIN-PROMESA-COMPARTIDA (1 dic 2026, vistas previas en rojo: «saldo del pasajero: 500»). Cloudflare
 * no deja terminar en una petición una promesa creada en OTRA: la petición que la esperaba se colgaba y
 * daba 500 («This promise was created by a request that has since ended»). Pasaba al arrancar un
 * servidor nuevo: la migración del esquema y la reparación de país se compartían como promesas. Entre
 * peticiones se comparte el estado o el resultado, nunca una promesa.
 */
const RAIZ = __dirname;
const archivos = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    if (statSync(p).isDirectory()) return n === 'pruebas' ? [] : archivos(p);
    return /\.ts$/.test(n) && !/\.test\.ts$/.test(n) ? [p] : [];
  });

describe('C-SIN-PROMESA-COMPARTIDA', () => {
  afterEach(() => {
    vi.useRealTimers();
    reiniciarEsquema();
  });

  it('ningún archivo del servidor guarda una promesa fuera de una petición', () => {
    const halladas: string[] = [];
    for (const a of archivos(RAIZ))
      readFileSync(a, 'utf8')
        .split('\n')
        .forEach((l, i) => {
          // Solo lo de nivel de módulo (sin sangría): lo de dentro de una función vive en su petición.
          if (/^(let|const|var) \w+\s*(:|=)[^=]*\bPromise\b/.test(l))
            halladas.push(`${relative(RAIZ, a)}:${i + 1}`);
          if (/^(let|const) \w+ = new Map<[^>]*Promise</.test(l))
            halladas.push(`${relative(RAIZ, a)}:${i + 1}`);
        });
    expect(halladas).toEqual([]);
  });

  it('la segunda petición espera el ESTADO de la migración con su propio reloj, no la promesa de la primera', async () => {
    reiniciarEsquema();
    let soltar: () => void = () => undefined;
    const pendiente = new Promise<{ results: { n: number }[] }>((r) => {
      soltar = () => r({ results: [{ n: 0 }] });
    });
    // Una base cuya primera lectura tarda: la migración de la primera petición queda en curso.
    let primera = true;
    const sentencia = {
      bind: () => sentencia,
      first: () => Promise.resolve(null),
      all: () => (primera ? ((primera = false), pendiente) : Promise.resolve({ results: [] })),
      run: () => Promise.resolve({ meta: { changes: 0 } }),
    };
    const db = {
      prepare: () => sentencia,
      batch: () => Promise.resolve([]),
    } as unknown as D1Database;
    const a = asegurarEsquema(db, 'pruebas');
    const b = asegurarEsquema(db, 'pruebas');
    expect(b).not.toBe(a);
    let bListo = false;
    void b.then(() => (bListo = true));
    await new Promise((r) => setTimeout(r, 60));
    expect(bListo).toBe(false); // espera: la migración sigue en curso
    soltar();
    await a.catch(() => undefined);
    await b;
    expect(bListo).toBe(true);
  });
});
