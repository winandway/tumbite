import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import type { Env } from '../env';
import { barriosDe, buscarBarrios } from './barrios';
import { lugaresALaVista } from './lugarALaVista';
import { escena } from '../pruebas/camiones';

/**
 * C-CAMIONES-BARRIOS (Richard, 27 dic 2026) — Venezuela. Buscó el barrio Rosa Virginia y no salía: ahora
 * los barrios se eligen por su nombre. Con los archivos de verdad, los mismos que publica el sitio.
 */
const env = {
  ASSETS: {
    fetch: async (u: string) => {
      const f = `apps/panel/public${new URL(u).pathname}`;
      return existsSync(f)
        ? new Response(readFileSync(f, 'utf8'))
        : new Response('<!doctype html>', { status: 200 });
    },
  },
} as unknown as Env;
const VIGIA = { id: 'v', nombre: 'El Vigía (Mérida)', pais: 'VE', lat: 8.6135, lng: -71.657 };
const nombres = async (q: string, zona = VIGIA) =>
  buscarBarrios(await barriosDe(env, zona), q).map((b) => b.nombre);

describe('C-CAMIONES-BARRIOS', () => {
  it('Rosa Virginia sale, como la escriba la persona, y sin un punto inventado', async () => {
    for (const q of ['Rosa Virginia', 'barrio rosa vir', 'Urb. Rosa Virginia, El Vigía'])
      expect(await nombres(q)).toContain('Rosa Virginia');
    const [b] = buscarBarrios(await barriosDe(env, VIGIA), 'Rosa Virginia');
    expect(b?.punto).toBe(null);
  });

  it('los que están en el mapa abierto traen su punto, dentro de la ciudad', async () => {
    const [b] = buscarBarrios(await barriosDe(env, VIGIA), 'La Blanca');
    expect(b?.nombre).toBe('La Blanca');
    expect(b?.punto?.lat).toBeCloseTo(8.631, 1);
  });

  it('sirve en las demás ciudades y no mezcla las de lejos', async () => {
    const caracas = { id: 'c', nombre: 'Caracas', pais: 'VE', lat: 10.49, lng: -66.88 };
    expect(await nombres('Chacao', caracas)).toContain('Chacao');
    expect(await nombres('Rosa Virginia', caracas)).not.toContain('Rosa Virginia');
    expect((await barriosDe(env, caracas)).length).toBeGreaterThan(100);
  });

  it('la app los encuentra por el servidor: la ruta no la tapa la de un camión', async () => {
    const s = await escena();
    await s.encender();
    await s.m.DB.prepare('UPDATE zonas SET nombre = ? WHERE id = ?')
      .bind(VIGIA.nombre, CCS.id)
      .run();
    const r = await s.yo('GET', `/datos/camiones/barrios?zona=${CCS.id}&q=Barrio%20Rosa%20Vir`);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.barrios).toContainEqual({ nombre: 'Rosa Virginia', punto: null });
  });

  it('un fallo del momento al leer los barrios no deja a la ciudad sin ellos', async () => {
    const zona = { ...VIGIA, nombre: 'Coro', lat: 11.4045, lng: -69.6734 };
    const caido = { ASSETS: { fetch: async () => new Response('', { status: 503 }) } };
    expect(await barriosDe(caido as unknown as Env, zona)).toEqual([]);
    expect((await barriosDe(env, zona)).length).toBeGreaterThan(0);
  });

  it('sin archivos, o fuera de Venezuela, no rompe', async () => {
    expect(await barriosDe({} as Env, { ...VIGIA, lat: 1, lng: 1 })).toHaveLength(98);
    expect(await barriosDe(env, { ...VIGIA, pais: 'US' })).toEqual([]);
  });

  it('el conductor ve el barrio que escribió el cliente, y nunca un conjunto ni la dirección', async () => {
    const s = await escena();
    const ver = (recoger: string, recogida: { lat: number; lng: number } | null) =>
      lugaresALaVista(env, s.m.DB, {
        zona: VIGIA,
        zonaEntrega: VIGIA,
        recogida,
        entrega: null,
        recoger,
        entregar: 'El Vigía',
      }).then((x) => x.recoger);
    const pin = { lat: 8.6136, lng: -71.66 };
    expect(await ver('Barrio Rosa Virginia, El Vigía · Ref.: casa 4', pin)).toBe(
      'Rosa Virginia, El Vigía',
    );
    expect(await ver('Rosa Virginia · Ref.: casa 4', pin)).toBe('Rosa Virginia, El Vigía');
    // El pin en otra punta de la ciudad desmiente un barrio con su punto: no se le dice.
    expect(await ver('La Blanca', { lat: 8.55, lng: -71.72 })).not.toContain('La Blanca');
    expect(await ver('Casa 4, Rosa Virginia', null)).toBe('Rosa Virginia, El Vigía');
  });
});
