import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * C-GUIONES-SALUD-PROPIA (16 dic 2026) — todos los países. Los guiones de punta a punta revisan SUS
 * piezas de /datos/salud; con un 503 dicen qué piezas estaban en rojo en vez de caer mudos con
 * «salud: 503». Vista en ROJO: con `ok(...)` sobre /datos/salud (como estaban Moto en Venezuela,
 * Comida en Venezuela y Perú), un 503 por una pieza ajena tumbaba el guion sin decir cuál.
 */
const raiz = (f: string) => fileURLToPath(new URL(`../../../${f}`, import.meta.url).href);
type Modulo = {
  piezasEnRojo: (d: unknown) => string[];
  saludDelGuion: (
    r: { estado: number; d: Record<string, unknown> },
    avisar?: (t: string) => void,
  ) => { piezas: Record<string, string> };
};
const modulo = async () => (await import(raiz('scripts/staging/saludGuion.mjs'))) as Modulo;

describe('C-GUIONES-SALUD-PROPIA', () => {
  it('con un 503 por una pieza ajena, el guion sigue a sus piezas y dice cuál estaba en rojo', async () => {
    const { saludDelGuion } = await modulo();
    const avisos: string[] = [];
    const d = saludDelGuion(
      {
        estado: 503,
        d: {
          ok: false,
          piezas: { servicios: 'ok', viajes: 'ok', cobros: 'error', banners: 'error' },
        },
      },
      (t) => avisos.push(t),
    );
    expect(d.piezas.servicios).toBe('ok');
    expect(avisos.join(' ')).toContain('banners, cobros');
  });
  it('un 500, un 404 o una respuesta sin piezas siguen siendo fallos', async () => {
    const { saludDelGuion } = await modulo();
    expect(() => saludDelGuion({ estado: 500, d: { error: 'x' } })).toThrow('salud: 500 x');
    expect(() => saludDelGuion({ estado: 404, d: {} })).toThrow('salud: 404');
    expect(() => saludDelGuion({ estado: 503, d: {} })).toThrow('sin piezas');
  });
  it('ningún guion de staging exige el 200 de la salud entera sin decir la causa', () => {
    const carpeta = raiz('scripts/staging');
    const conSalud = readdirSync(carpeta)
      .filter((f) => f.endsWith('.mjs'))
      .filter((f) => readFileSync(`${carpeta}/${f}`, 'utf8').includes("'/datos/salud'"));
    expect(conSalud.length).toBeGreaterThanOrEqual(7);
    for (const f of conSalud) {
      const t = readFileSync(`${carpeta}/${f}`, 'utf8');
      expect(t, f).toContain('saludDelGuion(');
      expect(t, f).not.toMatch(/ok\(\s*await pedir\('GET', '\/datos\/salud'\)/);
    }
  });
});
