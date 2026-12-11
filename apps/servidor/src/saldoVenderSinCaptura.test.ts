import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/agentesMundo';

/**
 * C-SALDO-VENDER-SIN-CAPTURA (9 dic 2026, emergencia, orden de Richard) — todos los países. El saldo
 * para vender es digital: lo emite Divoox. No hay transferencia ni nada físico que demostrar, así que
 * la caja «Para vender saldo» es una recarga directa: monto y nota opcional, sin comprobante ni
 * captura. Queda en el historial y en la auditoría con quién, cuándo, cuánto y la nota, y el saldo se
 * ve al instante en el panel del Gerente. La caja «Para pagar conductores» (bolívares que sí salen)
 * sigue pidiendo comprobante y captura.
 * Comprobado en ROJO: la recarga sin captura respondía 422 y ningún Gerente recibía saldo para vender.
 */

async function conTasa() {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', 1000)",
  ).run();
  await m.ciudad({ pagaEn: 'VES' });
  const a = await m.agente('Gerente de Ejemplo');
  return { m, a };
}

describe('C-SALDO-VENDER-SIN-CAPTURA: la recarga del saldo para vender es directa', () => {
  it('sin comprobante ni captura: entra al instante, con historial y auditoría', async () => {
    const { m, a } = await conTasa();
    const r = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'vender',
      monto: 5_000,
      motivo: 'Recarga de la semana',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.agente.fondo).toBe(5_000);
    // El Gerente lo ve al instante en su panel.
    const yo = await m.como(a.cookie, 'GET', 'me');
    expect(yo.estado).toBe(200);
    expect(yo.datos.agente.fondo).toBe(5_000);
    // En el historial: cuánto, la nota y quién la cargó.
    const fila = await m.DB.prepare(
      "SELECT monto, motivo, autor_id, creado_en, referencia, captura FROM agente_libro WHERE agente_id = ? AND concepto = 'fondo'",
    )
      .bind(a.id)
      .first<Record<string, unknown>>();
    expect(fila).toMatchObject({ monto: 5_000, motivo: 'Recarga de la semana', captura: null });
    expect(fila?.autor_id).toBeTruthy();
    expect(fila?.creado_en).toBeTruthy();
    expect(String(fila?.referencia)).toContain('RECARGA-');
    // En la auditoría.
    const aud = await m.DB.prepare(
      "SELECT actor_id, despues_json, creado_en FROM auditoria_admin WHERE accion = 'agente.libro.fondo' AND objeto = ?",
    )
      .bind(`agente:${a.id}`)
      .first<{ actor_id: string; despues_json: string; creado_en: string }>();
    expect(aud?.actor_id).toBe(fila?.autor_id);
    expect(aud?.despues_json).toContain('Recarga de la semana');
    expect(aud?.despues_json).toContain('"recargaDirecta":true');
    expect(aud?.despues_json).toContain('"monto":5000');
    // La caja no la cuenta como un envío al que le falta captura.
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.totales.enviosSinCaptura).toBe(0);
    expect(caja.envios[0]).toMatchObject({ recargaDirecta: true });
    expect(caja.saldoVender).toMatchObject({ disponible: 5_000, moneda: 'USD' });
  });

  it('dos recargas iguales seguidas son dos recargas; la misma clave no se anota dos veces', async () => {
    const { m, a } = await conTasa();
    const una = { concepto: 'fondo', caja: 'vender', monto: 1_000 };
    expect((await m.admin('POST', `agentes/${a.id}/libro`, una)).estado).toBe(200);
    expect((await m.admin('POST', `agentes/${a.id}/libro`, una)).datos.agente.fondo).toBe(2_000);
    const conClave = { ...una, comprobante: 'RECARGA-CLAVE-0001' };
    expect((await m.admin('POST', `agentes/${a.id}/libro`, conClave)).estado).toBe(200);
    expect((await m.admin('POST', `agentes/${a.id}/libro`, conClave)).estado).toBe(409);
  });

  it('fuera de Venezuela (sin tasa) la carga también es directa', async () => {
    const m = await mundo();
    await m.ciudad();
    const a = await m.agente('Gerente Sin Tasa');
    const r = await m.admin('POST', `agentes/${a.id}/libro`, { concepto: 'fondo', monto: 2_500 });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.agente.fondo).toBe(2_500);
  });

  it('la caja «Para pagar conductores» sigue pidiendo comprobante y captura', async () => {
    const { m, a } = await conTasa();
    const sinComprobante = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 100_000,
    });
    expect(sinComprobante.estado).toBe(400);
    const sinCaptura = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 100_000,
      comprobante: '000038905',
    });
    expect(sinCaptura.estado).toBe(422);
    expect(sinCaptura.datos.campo).toBe('captura');
  });

  it('devolver, entregar o compensar siguen pidiendo comprobante', async () => {
    const { m, a } = await conTasa();
    await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'vender',
      monto: 3_000,
    });
    const r = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'devolucion_fondo',
      caja: 'vender',
      monto: 1_000,
    });
    expect(r.estado).toBe(400);
  });
});
