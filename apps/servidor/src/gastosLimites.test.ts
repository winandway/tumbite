import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
// Primero: carga la app entera en su orden (hay módulos que se importan entre sí).
import { mundo } from './pruebas/ayuda';
import { claveContadorSugerencias } from './cuotaBuscador';
import { GOOGLE_COMPROBADO, type Limite, limitesPropios } from './gastosLimites';
import { TOPE_RUTAS_CALLES_DIA, claveContadorRutas } from './rutaPorCalles';
import { contarFilas } from './presupuestoFilas';
import { crearBasePruebas } from './pruebas/d1';

/**
 * C-GASTOS-CONECTADOS (1 ene 2027, Richard: «a veces nos olvidamos de eso»; todos los países). Los
 * límites que nos pusimos: los nuestros se leen de donde viven; los de Google están anotados a mano.
 */
afterEach(() => vi.restoreAllMocks());

const leer = async (
  env: Partial<Env> = {},
  DB = crearBasePruebas(),
  estados: D1Database[] = [],
) => {
  const l = await limitesPropios(env as Env, DB, [
    { celda: null, db: DB },
    ...estados.map((db, i) => ({ celda: `E${i}`, db })),
  ]);
  return { l, de: (id: string) => l.find((x) => x.id === id) as Limite };
};
const contar = (DB: D1Database, clave: string, n: number) =>
  DB.prepare('INSERT INTO contadores (clave, n) VALUES (?, ?)').bind(clave, n).run();

describe('C-GASTOS-CONECTADOS · los límites que nos pusimos', () => {
  it('los nuestros salen de su constante, su variable o sus ajustes: si cambian allá, cambian aquí', async () => {
    const DB = crearBasePruebas();
    expect((await leer({}, DB)).de('rutas-precio').limite).toEqual([
      { n: TOPE_RUTAS_CALLES_DIA, unidad: 'consultas' },
    ]);
    await DB.prepare(
      `INSERT INTO config (clave, valor) VALUES ('camila', '{"topeDiarioCentavos":250}')`,
    ).run();
    const { de } = await leer(
      {
        TOPE_RUTAS_CALLES_DIA: '77',
        SMS_PRESUPUESTO_DIA_USD: '4',
        TOPE_SUGERENCIAS_DIA: '9000',
      } as Partial<Env>,
      DB,
    );
    expect(de('rutas-precio').limite).toEqual([{ n: 77, unidad: 'consultas' }]);
    expect(de('sms-codigos').limite).toEqual([{ n: 4, unidad: 'usd' }]);
    expect(de('google-sugerencias').limite).toEqual([{ n: 9000, unidad: 'consultas' }]);
    expect(de('ia-camila').limite).toEqual([{ n: 2.5, unidad: 'usd' }]);
  });

  it('los de Google dicen «anotado a mano» con su fecha; el aviso de gasto avisa y no corta', async () => {
    const { l, de } = await leer();
    const google = l.filter((x) => x.id.startsWith('google-'));
    expect(google).toHaveLength(7);
    for (const g of google) expect(g.comprobado, g.id).toBe(GOOGLE_COMPROBADO);
    for (const x of l.filter((y) => !y.id.startsWith('google-')))
      expect(x.comprobado, x.id).toBeUndefined();
    expect(l.filter((x) => x.soloAvisa).map((x) => x.id)).toEqual(['google-gasto']);
    expect(de('google-gasto').es.siLlega).toMatch(/no corta/i);
    expect(de('google-gasto').desde).toBeNull();
    expect(de('google-lugar').desde).toBe('antes');
    expect(de('google-cercanos')).toMatchObject({ antes: 75_000, desde: '2027-01-01' });
  });

  it('lo usado hoy solo sale si tenemos contador; con varios estados, el que más va', async () => {
    const DB = crearBasePruebas();
    const estado = crearBasePruebas();
    await contar(DB, claveContadorRutas(), 12);
    await contar(estado, claveContadorRutas(), 40);
    await contar(DB, claveContadorSugerencias(), 130);
    const { de } = await leer({}, DB, [estado]);
    expect(de('rutas-precio')).toMatchObject({
      usado: { n: 40, unidad: 'consultas' },
      porEstado: true,
    });
    expect(de('google-sugerencias').usado).toMatchObject({ n: 130, aproximado: true });
    for (const id of ['google-cercanos', 'google-texto', 'google-fotos', 'google-lugar'])
      expect(de(id).usado, id).toBeUndefined();
  });

  it('si un contador no se puede leer, lo dice y el resto sale igual; nunca un cero', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const DB = crearBasePruebas();
    await DB.prepare('DROP TABLE one_gasto').run();
    const { de } = await leer({}, DB);
    expect(de('ia-one')).toMatchObject({ usado: null, limite: [{ n: 5, unidad: 'usd' }] });
    expect(de('ia-camila').usado).toMatchObject({ n: 0 });
  });

  it('todo lleva español e inglés, sin nombres técnicos ni marcas de IA', async () => {
    const { l } = await leer();
    expect(new Set(l.map((x) => x.id)).size).toBe(l.length);
    for (const x of l)
      for (const t of [x.es, x.en]) {
        for (const parte of [t.nombre, t.siLlega, t.evita, t.donde])
          expect(parte.length, x.id).toBeGreaterThan(3);
        expect(Object.values(t).join(' '), x.id).not.toMatch(
          /SearchNearby|SearchText|GetPlace|ComputeRoutes|Autocomplete|TOPE_|[a-z]_[a-z]|DeepSeek|Gemini|\bAPI\b/,
        );
      }
  });

  it('mirarlos no escribe en la base', async () => {
    const { db, cuenta } = contarFilas(crearBasePruebas());
    await leer({}, db);
    expect(cuenta.escritas).toBe(0);
  });

  it('van en la respuesta de «Gastos», solo para el equipo', async () => {
    const m = mundo({});
    const admin = await m.cuenta('admin');
    const r = await m.llamar('GET', '/datos/admin/gastos', undefined, admin.token);
    expect(r.datos.limites.map((x: Limite) => x.id)).toEqual(
      expect.arrayContaining(['google-cercanos', 'rutas-precio', 'ia-camila', 'sms-codigos']),
    );
  });
});
