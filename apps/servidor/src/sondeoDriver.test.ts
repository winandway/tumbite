import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { SONDEO_LENTO_MS, SONDEO_RAPIDO_MS, ritmoDesde } from './sondeoDriver';

describe('C-SONDEO-DEL-SERVIDOR', () => {
  it('el estado del conductor dice cada cuánto preguntar: 5 s el carril rápido y 30 s el lento', async () => {
    const m = mundo();
    const rep = await m.cuenta('repartidor');
    const r = await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
    expect(r.estado).toBe(200);
    expect(r.datos.sondeoMs).toBe(SONDEO_RAPIDO_MS);
    expect(r.datos.sondeoLentoMs).toBe(SONDEO_LENTO_MS);
  });

  it('el equipo lo sube desde la configuración, con topes: la oferta nunca espera más de 15 s', async () => {
    const m = mundo();
    const rep = await m.cuenta('repartidor');
    await m.DB.prepare(
      'INSERT INTO config (clave, valor) VALUES (\'driver_sondeo\', \'{"rapidoMs":8000,"lentoMs":60000}\')',
    ).run();
    const r = await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
    expect([r.datos.sondeoMs, r.datos.sondeoLentoMs]).toEqual([8000, 60000]);
    expect(ritmoDesde('{"rapidoMs":90000,"lentoMs":999999}')).toEqual({
      sondeoMs: 15_000,
      sondeoLentoMs: 120_000,
    });
    expect(ritmoDesde('no es json')).toEqual({ sondeoMs: 5000, sondeoLentoMs: 30000 });
  });
});
