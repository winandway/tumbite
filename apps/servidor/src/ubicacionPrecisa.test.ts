import { describe, expect, it } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { candidatosParaOperacion } from './operaciones';
import { compararLibres, hayQueReescribirPosicion } from './rutas/operacion';

/**
 * C-UBICACION-PRECISA (17 dic 2026, Gerencia) — todos los países. Un conductor con la ubicación
 * aproximada (la cuadrícula de 1 a 3 km de Android 12+ con «Ubicación precisa» apagada) no recibe
 * ofertas; con un GPS flojo (más de 200 m) recibe, pero DESPUÉS de quien tiene buena precisión.
 * El servidor guarda la precisión de la última lectura en la ficha (mismo UPDATE de siempre).
 */
const PUNTO = { lat: 25.7617, lng: -80.1918 };

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.llamar('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
  const nuevo = async (precision: number | null, donde = PUNTO) => {
    const c = await conductorDeMoto(m, donde, 'US-FL-MIAMI', 'carro');
    await m.DB.prepare('UPDATE repartidores SET precision_m = ? WHERE usuario_id = ?')
      .bind(precision, c.id)
      .run();
    return c;
  };
  const lista = async () =>
    (
      await candidatosParaOperacion(env, m.DB, {
        id: 'op-que-no-existe',
        servicioId: 'carro',
        zonaId: 'US-FL-MIAMI',
        lat: PUNTO.lat,
        lng: PUNTO.lng,
      })
    ).candidatos.map((c) => c.conductorId);
  return { m, nuevo, lista };
}

describe('C-UBICACION-PRECISA · el servidor guarda y usa la precisión', () => {
  it('la lectura del conductor deja su precisión en la ficha', async () => {
    const { m, nuevo } = await escenario();
    const c = await nuevo(null);
    expect((await m.ubicar(c.token, PUNTO, 1800)).estado).toBe(200);
    const f = await m.DB.prepare('SELECT precision_m FROM repartidores WHERE usuario_id = ?')
      .bind(c.id)
      .first<{ precision_m: number | null }>();
    expect(f?.precision_m).toBe(1800);
  });

  it('quieto, pero con otra clase de precisión: se escribe (no se queda la vieja)', () => {
    const ficha = {
      lat: 25.7617,
      lng: -80.1918,
      ubicacion_en: '2026-12-17 12:00:00',
      precision_m: 10,
    };
    const ahora = Date.parse('2026-12-17T12:00:10Z');
    expect(hayQueReescribirPosicion(ficha, { ...PUNTO, precision: 2000 }, ahora)).toBe(true);
    expect(hayQueReescribirPosicion(ficha, { ...PUNTO, precision: 12 }, ahora)).toBe(false);
  });

  it('un viaje no se ofrece a quien tiene la ubicación aproximada', async () => {
    const { nuevo, lista } = await escenario();
    const buena = await nuevo(12);
    const aproximada = await nuevo(2500);
    const ids = await lista();
    expect(ids).toContain(buena.id);
    expect(ids).not.toContain(aproximada.id);
  });

  it('con GPS flojo recibe, pero después de quien tiene buena precisión aunque esté más lejos', async () => {
    const { nuevo, lista } = await escenario();
    const floja = await nuevo(450, PUNTO);
    const buenaLejos = await nuevo(10, { lat: PUNTO.lat + 0.02, lng: PUNTO.lng });
    expect(await lista()).toEqual([buenaLejos.id, floja.id]);
  });

  it('las apps viejas (sin precisión) siguen igual: nadie las castiga', async () => {
    const { nuevo, lista } = await escenario();
    const vieja = await nuevo(null, PUNTO);
    const buena = await nuevo(10, { lat: PUNTO.lat + 0.02, lng: PUNTO.lng });
    expect(await lista()).toEqual([vieja.id, buena.id]);
  });

  it('en comida, la buena va antes que la floja y la distancia de la floja no manda', () => {
    const base = { lat: 0, lng: 0, puntos: 0 };
    const floja = { ...base, id: 'floja', km: 0.1, precision_m: 600 };
    const buena = { ...base, id: 'buena', km: 3, precision_m: 8 };
    expect([floja, buena].sort((a, b) => compararLibres(a, b, false)).map((d) => d.id)).toEqual([
      'buena',
      'floja',
    ]);
  });
});
