import { describe, expect, it } from 'vitest';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { mundo } from './pruebas/agentesMundo';

/**
 * C-CAJA-SIN-NEGATIVO (9 dic 2026, Richard: «nos guiamos por lo que le entregamos a él y lo que él
 * subió con las capturas y lo que nosotros debemos») — Venezuela (todo país donde el Gerente paga en
 * su moneda). Comprobado en ROJO: Yuswaldo quedó en −14.438,55 Bs porque pagó tres retiros antes de
 * que Divoox le cargara fondo; el servidor lo dejaba.
 * - Un Gerente solo marca pagado un retiro si su fondo en bolívares lo cubre (en la misma sentencia).
 * - Si no alcanza, el retiro espera y el Gerente y el equipo reciben «falta fondo» (campana).
 * - «Avisarme cuando el fondo baje de» también en bolívares, y llega a la campana del equipo.
 * - En la caja del superadmin: lo que Divoox debe en su zona frente al fondo que le queda.
 * C-EFECTIVO-EN: en qué se entrega el efectivo NO depende del modo prepago de la venta de saldo.
 */

type M = Awaited<ReturnType<typeof mundo>>;
const PM = { banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' };

async function conTasa(tasa = 1_000, ciudad: Record<string, unknown> = { pagaEn: 'VES' }) {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', ?)",
  )
    .bind(tasa)
    .run();
  expect((await m.ciudad(ciudad)).estado).toBe(200);
  const a = await m.agente('Gerente de Ejemplo');
  return { m, a };
}

async function cargarBs(m: M, agenteId: string, bolivares: number) {
  const r = await m.admin('POST', `agentes/${agenteId}/libro`, {
    concepto: 'fondo',
    caja: 'pagar',
    bolivares,
    comprobante: `TRF${Math.round(Math.random() * 1e9)}`,
    captura: await m.capturaFondo(agenteId),
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
}

/** El conductor pide su retiro por pago móvil; el Gerente adjunta la captura e intenta pagarlo. */
async function retiro(m: M, a: { cookie: string }, usd: number, nombre = 'Carlos Rojas') {
  const c = await m.conductor(nombre, usd + 1_000);
  const p = await m.e.m.llamar(
    'POST',
    '/datos/repartidor/retiro-pago-movil',
    { monto: usd, ...PM },
    c.token,
  );
  expect(p.estado, JSON.stringify(p.datos)).toBe(201);
  const id = p.datos.retiro.id as string;
  const pagar = async (bs: number) => {
    const s = await m.e.m.crudo(`/datos/agent/withdrawals/${id}/proof`, {
      method: 'POST',
      headers: { cookie: a.cookie, 'content-type': 'image/webp', 'cf-connecting-ip': '10.9.9.9' },
      body: FOTO_PRUEBA as BodyInit,
    });
    const subida = (await s.json()) as { captura: string };
    return m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
      montoCaptura: bs,
      captura: subida.captura,
      referencia: '00038906',
    });
  };
  return { c, id, pagar };
}

const avisosEquipo = async (m: M) =>
  (await m.e.m.llamar('GET', '/datos/panel/avisos', undefined, m.e.admin.token)).datos.campana
    .avisos as { tipo: string; id: string; titulo?: string }[];

describe('C-CAJA-SIN-NEGATIVO: el Gerente solo paga con el fondo que tiene', () => {
  it('sin fondo que alcance, el retiro espera, nada se resta y llega «falta fondo» al equipo', async () => {
    const { m, a } = await conTasa(1_000);
    await cargarBs(m, a.id, 500_000); // Bs 5.000
    const r = await retiro(m, a, 700); // 7 USD = Bs 7.000 a la tasa de hoy
    const p = await r.pagar(700_000);
    expect(p.estado, JSON.stringify(p.datos)).toBe(409);
    expect(p.datos.campo).toBe('fondo');
    expect(String(p.datos.error)).toMatch(/fund/i); // la prueba lee la respuesta en inglés
    const f = await m.DB.prepare('SELECT estado FROM retiros_pago_movil WHERE id = ?')
      .bind(r.id)
      .first<{ estado: string }>();
    expect(f?.estado).toBe('pendiente');
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.fondoBs.disponible).toBe(500_000);
    // El equipo lo ve en su campana, una sola vez aunque el Gerente repita el toque.
    await r.pagar(700_000);
    const avisos = (await avisosEquipo(m)).filter((x) => x.tipo === 'caja');
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.titulo).toMatch(/Gerente de Ejemplo/);
  });

  it('con cero fondo tampoco: no se aceptan pagos «de su bolsillo»', async () => {
    const { m, a } = await conTasa(1_000);
    const r = await retiro(m, a, 500);
    expect((await r.pagar(500_000)).estado).toBe(409);
  });

  it('con fondo que alcanza, paga y el fondo baja; el segundo que ya no cabe espera', async () => {
    const { m, a } = await conTasa(1_000);
    await cargarBs(m, a.id, 1_000_000); // Bs 10.000
    const x = await retiro(m, a, 700, 'Carlos Rojas');
    expect((await x.pagar(700_000)).estado).toBe(200);
    const y = await retiro(m, a, 400, 'Luis Pérez');
    expect((await y.pagar(400_000)).estado).toBe(409);
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.fondoBs.disponible).toBe(300_000);
    expect(caja.fondoBs.disponible).toBeGreaterThanOrEqual(0);
  });

  it('«Avisarme cuando el fondo baje de» en bolívares llega a la campana del equipo', async () => {
    const { m, a } = await conTasa(1_000);
    await cargarBs(m, a.id, 1_000_000);
    const ajuste = await m.admin('PUT', `agentes/${a.id}/aviso-fondo-bs`, { bolivares: 400_000 });
    expect(ajuste.estado, JSON.stringify(ajuste.datos)).toBe(200);
    const x = await retiro(m, a, 700);
    expect((await x.pagar(700_000)).estado).toBe(200);
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.fondoBs).toMatchObject({ umbral: 400_000, bajo: true });
    expect((await avisosEquipo(m)).some((x) => x.tipo === 'caja')).toBe(true);
  });

  it('la caja muestra lo que Divoox debe en su zona frente al fondo que le queda', async () => {
    const { m, a } = await conTasa(1_000);
    await cargarBs(m, a.id, 500_000);
    await m.conductor('Ana Gómez', 1_200);
    await m.conductor('Pedro Díaz', 800);
    const r = await retiro(m, a, 600, 'Luis Pérez'); // ganancias 1.600, 600 apartado en el retiro
    void r;
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.deuda).toMatchObject({
      conductores: 3,
      // 1.200 + 800 + (1.600 − 600 apartado) = 3.000 USD por pagar en billeteras.
      enBilleteras: 3_000,
      retirosPendientes: 1,
      montoRetiros: 600,
      total: 3_600,
      totalBs: 3_600_000,
      fondoQueQueda: 500_000,
      alcanza: false,
    });
    expect(caja.deuda.lista.map((x: { nombre: string }) => x.nombre).sort()).toEqual([
      'Ana Gómez',
      'Luis Pérez',
      'Pedro Díaz',
    ]);
  });
});

describe('C-EFECTIVO-EN: en qué se entrega el efectivo, aparte del modo de la venta de saldo', () => {
  it('Guayana: fondo en Bs, saldo USD en 0, efectivo en bolívares: el cobro de 14 USD se paga', async () => {
    const { m, a } = await conTasa(1_000, { pagaEn: 'USD', efectivoEn: 'VES' });
    await cargarBs(m, a.id, 5_000_000);
    const c = await m.conductor('Modesto Ejemplo', 3_000);
    const p = await m.pedir(c.token, 1_400);
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    expect(p.datos.cobro).toMatchObject({ pagaEn: 'VES', refMonto: 1_400_000 });
    const v = await m.como(a.cookie, 'POST', 'payouts/lookup', { codigo: p.datos.cobro.codigo });
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const r = await m.como(a.cookie, 'POST', `payouts/${p.datos.cobro.id}/pay`, {
      codigo: p.datos.cobro.codigo,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.fondoBs.disponible).toBe(5_000_000 - 1_400_000);
    // La venta de saldo sigue como estaba: en dólares, sin prepago.
    const yo = await m.como(a.cookie, 'GET', 'me');
    expect(yo.datos.agente.saldoPrepago ?? false).toBe(false);
  });

  it('sin el campo nuevo, la ciudad sigue igual que antes (hereda paga_en)', async () => {
    const { m } = await conTasa(1_000, { pagaEn: 'USD' });
    const c = await m.conductor('Carlos Rojas', 3_000);
    const p = await m.pedir(c.token, 1_400);
    expect(p.estado).toBe(201);
    expect(p.datos.cobro).toMatchObject({ pagaEn: 'USD', refMonto: null });
  });

  it('fondo en otra moneda: el panel lo dice claro y avisa a Divoox', async () => {
    const { m, a } = await conTasa(1_000, { pagaEn: 'USD' });
    await cargarBs(m, a.id, 5_000_000); // tiene bolívares, pero la ciudad entrega dólares
    const c = await m.conductor('Carlos Rojas', 3_000);
    const p = await m.pedir(c.token, 1_400);
    const r = await m.como(a.cookie, 'POST', `payouts/${p.datos.cobro.id}/pay`, {
      codigo: p.datos.cobro.codigo,
    });
    expect(r.estado).toBe(409);
    expect(String(r.datos.error)).toMatch(/bolívares/);
    expect(String(r.datos.error)).toMatch(/dollars/);
    expect((await avisosEquipo(m)).some((x) => x.tipo === 'caja')).toBe(true);
  });
});
