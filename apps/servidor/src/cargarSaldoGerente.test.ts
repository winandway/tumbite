import { describe, expect, it } from 'vitest';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { mundo } from './pruebas/agentesMundo';

/**
 * C-CARGAR-SALDO-GERENTE (8 dic 2026, Richard: «no encontré cómo cargarle fondo a un Gerente») — todos
 * los países; los bolívares, donde hay tasa de referencia (Venezuela). El equipo carga el saldo del
 * Gerente en dólares o en bolívares: si pagó en bolívares, el servidor convierte con la tasa del día de
 * SU país (el monto en dólares que mande el panel no cuenta) y guarda lo pagado, la tasa y la captura.
 * Comprobado en ROJO: sin la conversión, la carga en bolívares se rechaza por falta de monto.
 */

type M = Awaited<ReturnType<typeof mundo>>;

async function conTasa() {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', 365)",
  ).run();
  await m.ciudad();
  const a = await m.agente();
  return { m, a };
}

const zonaDe = async (m: M, id: string) =>
  (
    await m.DB.prepare('SELECT zona_id FROM agentes WHERE id = ?')
      .bind(id)
      .first<{ zona_id: string }>()
  )?.zona_id as string;

describe('C-CARGAR-SALDO-GERENTE: cargar saldo a un Gerente de Zona', () => {
  it('en bolívares: se convierte con la tasa del día y queda con lo pagado, la tasa y la captura', async () => {
    const { m, a } = await conTasa();
    const ficha = await m.admin('GET', `agentes/${a.id}`);
    expect(ficha.datos.tasa).toMatchObject({ tasa: 365 });

    const res = await m.e.m.crudo(`/datos/admin/agentes/${a.id}/captura`, {
      method: 'POST',
      headers: { authorization: `Bearer ${m.e.admin.token}`, 'content-type': 'image/webp' },
      body: FOTO_PRUEBA,
    });
    const subida = (await res.json()) as { captura: string };
    expect(res.status, JSON.stringify(subida)).toBe(201);
    const captura = subida.captura;

    // 36.500 bolívares a 365 = 100 dólares. El monto en dólares que mande el panel no cuenta.
    const r = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'vender',
      bolivares: 3_650_000,
      monto: 1,
      comprobante: 'PM-778899',
      captura,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).toMatchObject({ monto: 10_000, bolivares: 3_650_000, tasa: 365 });
    expect(r.datos.agente.fondo).toBe(10_000);

    const h = (await m.admin('GET', `agentes/${a.id}`)).datos.historial[0];
    expect(h).toMatchObject({ concepto: 'fondo', monto: 10_000, refMonto: 3_650_000 });
    expect(h.captura).toBe(`/datos/admin/agentes/${a.id}/captura/${captura}`);
    const foto = await m.e.m.crudo(h.captura, {
      headers: { authorization: `Bearer ${m.e.admin.token}` },
    });
    expect(foto.status).toBe(200);
    expect(foto.headers.get('content-type')).toMatch(/^image\//);

    // El Gerente nunca ve la captura del equipo en su propio panel.
    const suyo = await m.como(a.cookie, 'GET', 'me');
    expect(suyo.estado).toBe(200);
    expect(JSON.stringify(suyo.datos)).not.toContain(captura);
  });

  it('un fondo grande en bolívares espera la segunda firma con su tasa', async () => {
    const { m, a } = await conTasa();
    const c = await m.admin('PUT', `agentes-ciudad/${await zonaDe(m, a.id)}`, {
      activo: true,
      pagaEn: 'USD',
      minimo: 500,
      topeConductorDia: 20_000,
      dobleFirmaDesde: 5_000,
    });
    expect(c.estado, JSON.stringify(c.datos)).toBe(200);
    const r = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'vender',
      bolivares: 3_650_000,
      comprobante: 'PM-GRANDE-1',
      captura: await m.capturaFondo(a.id),
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(202);
    const espera = await m.DB.prepare(
      'SELECT monto, bolivares, tasa FROM agente_fondos_por_firmar WHERE agente_id = ?',
    )
      .bind(a.id)
      .first();
    expect(espera).toMatchObject({ monto: 10_000, bolivares: 3_650_000, tasa: 365 });
  });

  it('sin tasa del día no adivina: pide el monto en dólares', async () => {
    const m = await mundo();
    await m.ciudad();
    const a = await m.agente();
    const r = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'vender',
      bolivares: 3_650_000,
      comprobante: 'PM-SIN-TASA',
      captura: await m.capturaFondo(a.id),
    });
    expect(r.estado).toBe(409);
    expect(JSON.stringify(r.datos)).toMatch(/dollars|dólares/);
  });

  it('en dólares sigue igual, y una captura que no existe no se sirve', async () => {
    const { m, a } = await conTasa();
    const r = await m.fondo(a.id, 2_000, 'TRF-1');
    expect(r.estado).toBe(200);
    expect(r.datos.agente.fondo).toBe(2_000);
    const nada = await m.e.m.llamar(
      'GET',
      `/datos/admin/agentes/${a.id}/captura/no-existe-123`,
      undefined,
      m.e.admin.token,
    );
    expect(nada.estado).toBe(404);
  });
});
