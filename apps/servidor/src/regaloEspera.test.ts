import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';

/**
 * C-REGALO-ESPERA (30 nov 2026, prueba real de los 5 $ en Puerto Ordaz) — todos los países. El conductor
 * nuevo con su moto registrada y sin enviar veía primero «Recarga saldo para la comisión» (Driver muestra
 * una cosa a la vez) y nunca lo que de verdad lo frenaba: enviar su moto a revisión. Y se le pedía pagar
 * lo que el regalo de arranque de su ciudad le iba a cubrir.
 */
async function conductor({ regalo }: { regalo: boolean }) {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
  if (regalo)
    await m.DB.prepare(
      `INSERT INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, tope_diario, encendido_en)
       VALUES (?, 500, 30000, 1, 5000, datetime('now', '-1 day'))`,
    )
      .bind(CCS.id)
      .run();
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, rep.token);
  expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
  await m.DB.prepare(
    "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, revisado_en) VALUES (?, 'aprobado', 'kyc/doc', 'kyc/cara', datetime('now', '-2 hours'), datetime('now'))",
  )
    .bind(rep.id)
    .run();
  const v = await yo('POST', '/datos/conductor/vehiculos', {
    tipo: 'moto',
    marca: 'Motos Divoox',
    modelo: 'M150',
    anio: 2023,
    color: 'Negro',
    placa: `AB${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
    placaEstado: 'FL',
  });
  await m.DB.prepare('UPDATE repartidores SET vehiculo_activo_id = ? WHERE usuario_id = ?')
    .bind(v.datos.id, rep.id)
    .run();
  const faltas = async () =>
    (await yo('GET', '/datos/conductor/que-te-falta')).datos.faltas as {
      clave: string;
      regalo?: number;
    }[];
  return { faltas };
}

describe('C-REGALO-ESPERA: «Te falta» dice primero lo que lo frena y que su regalo lo espera', () => {
  it('enviar la moto va antes que el saldo, y el saldo dice que el regalo lo cubre', async () => {
    const { faltas } = await conductor({ regalo: true });
    const f = await faltas();
    const claves = f.map((x) => x.clave);
    expect(claves).toContain('vehiculo_sin_enviar');
    expect(claves).toContain('sin_saldo');
    expect(claves.indexOf('vehiculo_sin_enviar')).toBeLessThan(claves.indexOf('sin_saldo'));
    expect(f.find((x) => x.clave === 'sin_saldo')?.regalo).toBe(500);
  });

  it('sin regalo en su ciudad, el saldo se pide como siempre', async () => {
    const { faltas } = await conductor({ regalo: false });
    const saldo = (await faltas()).find((x) => x.clave === 'sin_saldo');
    expect(saldo).toBeDefined();
    expect(saldo?.regalo).toBeUndefined();
  });
});
