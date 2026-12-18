import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { MOTO_VE } from './diagnosticoMotoVe';

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026) — todos los países. La herramienta del sitio de pruebas que
 * usa el guion scripts/staging/probar-programadas.mjs: solo existe con el secreto y fuera de
 * producción, conecta únicamente al conductor fijo de Moto en Venezuela con su moto aprobada y corre
 * una vuelta de la tarea que ofrece las programadas.
 */
const SEC = `reloj-${crypto.randomUUID()}`;

function escenario(host = 'staging.tumbite.com') {
  const m = mundo({ RELOJ_SECRETO: SEC }, { host });
  const interno = async (ruta: string, cuerpo: unknown = {}, conSecreto = true) => {
    const r = await m.crudo(`/datos/interno/diagnostico/${ruta}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(conSecreto ? { 'x-reloj-secreto': SEC } : {}),
      },
      body: JSON.stringify(cuerpo),
    });
    return { estado: r.status, datos: (await r.json()) as any };
  };
  return { m, interno };
}

describe('C-PROGRAMADA-ANTICIPADA: la herramienta del guion de las carreras programadas', () => {
  it('sin el secreto no existe; en producción tampoco', async () => {
    expect((await escenario().interno('programadas/ofrecer', {}, false)).estado).toBe(404);
    expect((await escenario('divoox.com').interno('programadas/ofrecer')).estado).toBe(404);
    expect((await escenario('divoox.com').interno('programadas/conectar')).estado).toBe(404);
  });

  it('conecta solo al conductor fijo, en Venezuela y con su moto aprobada', async () => {
    const { m, interno } = escenario();
    expect((await interno('programadas/conectar', { zonaId: 'US-FL-MIAMI' })).estado).toBe(422);
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, pais, nombre, lat, lng, radio_km, zona_horaria) VALUES (?, 'VE', ?, ?, ?, 25, 'America/Caracas')",
    )
      .bind(CCS.id, CCS.nombre, CCS.lat, CCS.lng)
      .run();
    expect((await interno('moto-ve/armar')).estado).toBe(200);
    const sinMoto = await interno('programadas/conectar', { zonaId: CCS.id });
    expect(sinMoto.estado).toBe(409);
    expect(sinMoto.datos.error).toContain('probar-moto-venezuela');
    await m.DB.batch([
      m.DB.prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, estado) VALUES ('zz-prg-v', ?, 'moto', 'ZZPRG1', 'VE', 'aprobado')",
      ).bind(MOTO_VE.conductor),
      m.DB.prepare(
        "INSERT OR IGNORE INTO repartidores (usuario_id, conectado, zona_id) VALUES (?, 0, 'US-FL-MIAMI')",
      ).bind(MOTO_VE.conductor),
    ]);
    expect((await interno('programadas/conectar', { zonaId: CCS.id })).estado).toBe(200);
    const r = await m.DB.prepare(
      'SELECT conectado, zona_id, vehiculo_activo_id FROM repartidores WHERE usuario_id = ?',
    )
      .bind(MOTO_VE.conductor)
      .first<{ conectado: number; zona_id: string; vehiculo_activo_id: string }>();
    expect(r).toEqual({ conectado: 1, zona_id: CCS.id, vehiculo_activo_id: 'zz-prg-v' });
  });

  it('una vuelta de la tarea que ofrece: sin programadas no ofrece a nadie', async () => {
    const { interno } = escenario();
    const r = await interno('programadas/ofrecer');
    expect(r.estado).toBe(200);
    expect(r.datos.ofrecidas).toBe(0);
  });
});
