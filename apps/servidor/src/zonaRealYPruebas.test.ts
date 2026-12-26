import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { zonaPara, zonaParaCuenta } from './rutas/zonas';
import { cobertura, coberturaParaCuenta } from './territorio';

/**
 * C-ZONA-REAL-Y-PRUEBAS (26 dic 2026, Richard por Gerencia: «Novi se abre para Carro y para Comida»
 * sin romper las cuentas de prueba ni la de revisión de Apple) — todos los países, solo servidor.
 * Una ciudad real y su zona interna de pruebas («Novi (pruebas)») conviven en la misma área: el
 * público cae en la real; las cuentas marcadas como de prueba, en la de pruebas. Antes, con el mismo
 * centro, ganaba la que la base trajera primero. Cada prueba se vio en ROJO (ver el candado).
 */
const NOVI = { lat: 42.4806, lng: -83.4755 };
const PRUEBAS = 'US-MI-NOVI';

async function escenario(realId: string | null = 'US-MI-NOVI-CITY') {
  const m = mundo({}, { host: 'divoox.com' });
  const zona = (id: string, nombre: string) =>
    m.DB.prepare(
      `INSERT OR REPLACE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, ?, 'US', 'USD', 'America/Detroit', ?, ?, 40, 1)`,
    )
      .bind(id, nombre, NOVI.lat, NOVI.lng)
      .run();
  await zona(PRUEBAS, 'Novi (pruebas)');
  if (realId) await zona(realId, 'Novi');
  const cuenta = async (rol: 'cliente' | 'repartidor', nombre: string, esPrueba: boolean) => {
    const c = await m.cuenta(rol, nombre);
    await m.DB.prepare('UPDATE usuarios SET es_prueba = ? WHERE id = ?')
      .bind(esPrueba ? 1 : 0, c.id)
      .run();
    return c;
  };
  return { m, cuenta };
}

describe('C-ZONA-REAL-Y-PRUEBAS · la ciudad real y su zona de pruebas en la misma área', () => {
  // El id de la real ordena antes y después del de pruebas: el resultado no depende del orden.
  for (const realId of ['US-MI-NOVI-CITY', 'US-MI-A-NOVI'])
    it(`el público cae en la ciudad real (${realId}), nunca en la de pruebas`, async () => {
      const { m, cuenta } = await escenario(realId);
      expect((await cobertura(m.DB, NOVI.lat, NOVI.lng)).zona?.id).toBe(realId);
      expect((await zonaPara(m.DB, NOVI.lat, NOVI.lng))?.id).toBe(realId);
      // Sin sesión y con una cuenta real: la ciudad real.
      expect((await zonaParaCuenta(m.DB, null, NOVI.lat, NOVI.lng))?.id).toBe(realId);
      const real = await cuenta('cliente', 'Clara Cliente', false);
      expect((await zonaParaCuenta(m.DB, real.id, NOVI.lat, NOVI.lng))?.id).toBe(realId);
    });

  it('una cuenta marcada como de prueba cae en la zona de pruebas', async () => {
    const { m, cuenta } = await escenario();
    const prueba = await cuenta('cliente', 'Cuenta de Prueba', true);
    expect((await zonaParaCuenta(m.DB, prueba.id, NOVI.lat, NOVI.lng))?.id).toBe(PRUEBAS);
    expect((await coberturaParaCuenta(m.DB, prueba.id, NOVI.lat, NOVI.lng)).zona?.id).toBe(PRUEBAS);
  });

  it('sin ciudad real, la zona de pruebas sigue atendiendo a todos como hasta hoy', async () => {
    const { m, cuenta } = await escenario(null);
    const real = await cuenta('cliente', 'Clara Cliente', false);
    expect((await zonaPara(m.DB, NOVI.lat, NOVI.lng))?.id).toBe(PRUEBAS);
    expect((await zonaParaCuenta(m.DB, real.id, NOVI.lat, NOVI.lng))?.id).toBe(PRUEBAS);
    // Y no hay «otra» zona de pruebas que mirar: la que ganó es ella misma.
    expect((await cobertura(m.DB, NOVI.lat, NOVI.lng)).dePruebaAqui ?? null).toBeNull();
  });

  it('una ciudad real más cerca no pierde contra la de pruebas, ni una apagada le gana a la de pruebas', async () => {
    const { m } = await escenario(null);
    // Apagada (todavía no abierta): la de pruebas, que está activa, sigue ganando.
    await m.DB.prepare(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('US-MI-NOVI-CITY', 'Novi', 'US', 'USD', 'America/Detroit', ?, ?, 40, 0)`,
    )
      .bind(NOVI.lat, NOVI.lng)
      .run();
    expect((await zonaPara(m.DB, NOVI.lat, NOVI.lng))?.id).toBe(PRUEBAS);
    await m.DB.prepare("UPDATE zonas SET activa = 1 WHERE id = 'US-MI-NOVI-CITY'").run();
    expect((await zonaPara(m.DB, NOVI.lat, NOVI.lng))?.id).toBe('US-MI-NOVI-CITY');
  });

  it('al mandar su ubicación, el conductor de prueba se queda en la zona de pruebas y el real pasa a la ciudad real', async () => {
    const { m } = await escenario();
    const ubicar = async (esPrueba: boolean) => {
      const c = await conductorDeMoto(m, NOVI, PRUEBAS, 'carro');
      await m.DB.batch([
        m.DB.prepare('UPDATE usuarios SET es_prueba = ? WHERE id = ?').bind(esPrueba ? 1 : 0, c.id),
        m.DB.prepare(
          "UPDATE repartidores SET ubicacion_en = datetime('now', '-10 minutes'), lat = ?, lng = ? WHERE usuario_id = ?",
        ).bind(NOVI.lat - 0.02, NOVI.lng, c.id),
      ]);
      const r = await m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { lat: NOVI.lat, lng: NOVI.lng },
        c.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      const f = await m.DB.prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
        .bind(c.id)
        .first<{ zona_id: string }>();
      return f?.zona_id;
    };
    expect(await ubicar(true)).toBe(PRUEBAS);
    expect(await ubicar(false)).toBe('US-MI-NOVI-CITY');
  });
});
