import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ORIGEN_CCS, abrirCaracas, conductorListoEn, escenarioVe } from './pruebas/motoVe';

/**
 * C-SONDEO-LIVIANO (18 dic 2026) — todos los países · servidor. «Qué te falta» preguntaba dos veces a la
 * vista de conductores elegibles en la misma consulta (unos 3,4 ms de la base por lectura en D1, casi
 * todo en prepararla). Ahora pregunta una vez y saca de ahí las dos respuestas: si recibe algo y si
 * recibe algo que no sea Comida. Tienen que dar lo mismo que antes.
 */
afterEach(() => vi.unstubAllGlobals());

describe('C-SONDEO-LIVIANO · «qué te falta» lee la vista de elegibles una sola vez', () => {
  it('el conductor listo recibe viajes, y las dos respuestas salen igual que con las dos preguntas de antes', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const e = await escenarioVe();
    const { m } = e;
    await abrirCaracas(e);
    const ana = (
      await conductorListoEn(e, {
        zonaId: CCS.id,
        origen: ORIGEN_CCS,
        saldo: 2000,
        nombre: 'Conductor Ana',
      })
    ).rep;
    const sinVehiculo = await m.cuenta('repartidor', 'Conductor sin vehículo');
    const r = await m.llamar('GET', '/datos/conductor/que-te-falta', undefined, ana.token);
    expect(r.estado).toBe(200);
    // Ana está conectada, con ubicación y con Moto (no solo Comida) en una ciudad sin comercios: recibe.
    expect(r.datos.recibeViajes, JSON.stringify(r.datos.faltas)).toBe(true);
    const otra = await m.llamar(
      'GET',
      '/datos/conductor/que-te-falta',
      undefined,
      sinVehiculo.token,
    );
    expect(otra.datos.recibeViajes).toBe(false);
    // La regla de antes (dos preguntas) y la de ahora (una) para cada conductor de la base.
    const { results } = await m.DB.prepare(
      `SELECT d.usuario_id AS id,
         EXISTS (SELECT 1 FROM conductores_elegibles e WHERE e.conductor_id = d.usuario_id) AS antes_elegible,
         EXISTS (SELECT 1 FROM conductores_elegibles e WHERE e.conductor_id = d.usuario_id
                   AND e.servicio_id != 'comida') AS antes_sin_comida,
         (SELECT MAX(CASE WHEN e.servicio_id != 'comida' THEN 2 ELSE 1 END) FROM conductores_elegibles e
           WHERE e.conductor_id = d.usuario_id) AS nivel
       FROM repartidores d`,
    ).all<{ id: string; antes_elegible: number; antes_sin_comida: number; nivel: number | null }>();
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results.some((x) => x.antes_elegible === 1)).toBe(true);
    for (const x of results) {
      const nivel = Number(x.nivel ?? 0);
      expect(nivel >= 1 ? 1 : 0, x.id).toBe(x.antes_elegible);
      expect(nivel === 2 ? 1 : 0, x.id).toBe(x.antes_sin_comida);
    }
  });
});
