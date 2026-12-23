import { describe, expect, it } from 'vitest';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { type Mundo, listoParaPagar, mundo } from './pruebas/agentesMundo';

/**
 * C-CAJA-GERENTE (8 dic 2026, Richard: «solo vale lo que está en el sistema») — todos los países donde
 * el Gerente paga retiros (hoy Venezuela). Richard le manda bolívares al Gerente para pagar los
 * retiros de los conductores; el Gerente pagaba por fuera y decía que no tenía dinero.
 * - Cada envío de Divoox se anota con su captura (obligatoria) y, si fue en bolívares, la tasa.
 * - La caja del Gerente: enviado, pagado válido (solo retiros pagados en el sistema con captura cuyo
 *   monto cuadra), en revisión y «debe tener en la mano». Exportable.
 * - El Gerente ve el dinero de Divoox que tiene en la mano; no marca pagado sin captura ni sin monto.
 * - Con dinero en la mano y retiros esperando más de 24 horas, el equipo recibe la alerta.
 * Comprobado en ROJO: sin el monto de la captura, un pago que no cuadra contaba como pagado.
 */

const PM = { banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' };
const TASA = 365;

async function conTasa() {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', 365)",
  ).run();
  await m.ciudad();
  const a = await m.agente('Gerente de Ejemplo');
  return { m, a };
}

const subirCapturaFondo = async (m: Mundo, agenteId: string) => {
  const res = await m.e.m.crudo(`/datos/admin/agentes/${agenteId}/captura`, {
    method: 'POST',
    headers: { authorization: `Bearer ${m.e.admin.token}`, 'content-type': 'image/webp' },
    body: FOTO_PRUEBA,
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { captura: string }).captura;
};

/** C-REFERENCIA-OBLIGATORIA: cada pago lleva su número de referencia, distinto en cada retiro. */
let referencias = 0;
/** Un conductor pide su retiro y el Gerente lo paga declarando lo que dice su captura. */
async function retiroPagado(
  m: Mundo,
  a: { cookie: string },
  nombre: string,
  monto: number,
  montoCaptura: number | undefined,
) {
  const c = await m.conductor(nombre, monto);
  const p = await m.e.m.llamar(
    'POST',
    '/datos/repartidor/retiro-pago-movil',
    { monto, ...PM },
    c.token,
  );
  expect(p.estado, JSON.stringify(p.datos)).toBe(201);
  const id = p.datos.retiro.id as string;
  const res = await m.e.m.crudo(`/datos/agent/withdrawals/${id}/proof`, {
    method: 'POST',
    headers: { cookie: a.cookie, 'content-type': 'image/webp', 'cf-connecting-ip': '10.9.9.8' },
    body: FOTO_PRUEBA as BodyInit,
  });
  const captura = ((await res.json()) as { captura: string }).captura;
  const r = await m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
    captura,
    referencia: String(7_000_000 + ++referencias),
    ...(montoCaptura === undefined ? {} : { montoCaptura }),
  });
  return { id, r };
}

describe('C-CAJA-GERENTE: solo vale lo que está en el sistema', () => {
  it('enviado − pagado válido = lo que debe tener en la mano; lo que no cuadra queda en revisión', async () => {
    const { m, a } = await conTasa();
    // Divoox le manda 36.500 bolívares (100 dólares a 365) con su captura.
    const captura = await subirCapturaFondo(m, a.id);
    const envio = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'vender',
      bolivares: 3_650_000,
      comprobante: '000038905',
      captura,
    });
    expect(envio.estado, JSON.stringify(envio.datos)).toBe(200);
    // C-CAJA-SIN-NEGATIVO: los retiros se pagan de su fondo en bolívares; sin él, esperan.
    const fondoBs = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 3_650_000,
      comprobante: '000038999',
      captura: await subirCapturaFondo(m, a.id),
    });
    expect(fondoBs.estado, JSON.stringify(fondoBs.datos)).toBe(200);

    // Paga 20 dólares: transfirió 7.300 bolívares y su captura lo dice. Vale.
    const bien = await retiroPagado(m, a, 'Carlos Rojas', 2_000, 2_000 * TASA);
    expect(bien.r.estado, JSON.stringify(bien.r.datos)).toBe(200);
    expect(bien.r.datos.retiro.estadoCaptura).toBe('coincide');
    // Paga 10 dólares pero su captura dice 1.000 bolívares (debían ser 3.650): en revisión.
    const mal = await retiroPagado(m, a, 'Ana Pérez', 1_000, 100_000);
    expect(mal.r.estado, JSON.stringify(mal.r.datos)).toBe(200);
    expect(mal.r.datos.retiro.estadoCaptura).toBe('revisar');

    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.totales).toMatchObject({
      enviado: 10_000,
      pagadoValido: 2_000,
      enRevision: 1_000,
      // C-CAJA-EN-MANO-UNA-CAJA: los dos retiros se pagaron en bolívares, desde su fondo en Bs.;
      // no bajan los dólares que debe tener en la mano.
      pagadoValidoUsd: 0,
      pagadoValidoDesdeFondoBs: 2_000,
      enMano: 10_000,
      enviosSinCaptura: 0,
    });
    expect(caja.envios[0]).toMatchObject({
      monto: 10_000,
      bolivares: 3_650_000,
      tasa: 365,
      referencia: '000038905',
      conCaptura: true,
    });
    // Cada línea abre su captura.
    expect(
      (
        await m.e.m.crudo(caja.envios[0].captura, {
          headers: { authorization: `Bearer ${m.e.admin.token}` },
        })
      ).status,
    ).toBe(200);
    const linea = caja.pagos.find((p: { id: string }) => p.id === mal.id);
    expect(linea).toMatchObject({
      estado: 'revisar',
      esperado: 1_000 * TASA,
      montoCaptura: 100_000,
    });
    expect((await m.admin('GET', linea.captura.replace('/datos/admin/', ''))).estado).toBe(200);

    // El Gerente ve el dinero de Divoox que tiene en la mano.
    const suyo = (await m.como(a.cookie, 'GET', 'withdrawals')).datos;
    expect(suyo.caja).toMatchObject({ enMano: 10_000, enRevision: 1 });

    // El equipo mira la captura: sí era ese pago. Ahora cuenta.
    expect(
      (await m.admin('POST', `retiros-pago-movil/${mal.id}/revision`, { resultado: 'ok' })).estado,
    ).toBe(200);
    const despues = (await m.admin('GET', `agentes/${a.id}/caja`)).datos.totales;
    expect(despues).toMatchObject({ pagadoValido: 3_000, enRevision: 0, enMano: 10_000 });
    // «No coincide»: deja de contar como pagado.
    await m.admin('POST', `retiros-pago-movil/${bien.id}/revision`, { resultado: 'no_coincide' });
    expect((await m.admin('GET', `agentes/${a.id}/caja`)).datos.totales).toMatchObject({
      pagadoValido: 1_000,
      noCoincide: 2_000,
      enMano: 10_000,
    });

    // Exportable.
    const csv = await m.e.m.crudo(`/datos/admin/agentes/${a.id}/caja?formato=csv`, {
      headers: { authorization: `Bearer ${m.e.admin.token}` },
    });
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toMatch(/text\/csv/);
    const texto = await csv.text();
    expect(texto).toContain('Debe tener en la mano (USD),100.00');
    expect(texto).toContain('Enviado por Divoox');
    expect(texto).toContain('000038905');
  });

  it('el Gerente no marca pagado sin captura ni sin el monto que dice la captura', async () => {
    const { m, a } = await conTasa();
    const sinMonto = await retiroPagado(m, a, 'Carlos Rojas', 2_000, undefined);
    expect(sinMonto.r.estado).toBe(400);
    const sinCaptura = await m.como(a.cookie, 'POST', `withdrawals/${sinMonto.id}/pay`, {
      captura: '',
      montoCaptura: 730_000,
    });
    expect(sinCaptura.estado).toBe(400);
  });

  it('un envío viejo sin captura se completa después; la recarga para vender no la pide', async () => {
    const { m, a } = await conTasa();
    // C-SALDO-VENDER-SIN-CAPTURA: el saldo para vender es digital; su recarga entra sin captura y la
    // caja no la cuenta como un envío al que le falta.
    const sin = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      monto: 5_000,
      motivo: 'Recarga sin captura',
    });
    expect(sin.estado).toBe(200);
    // Un envío anotado antes de esta regla (sin captura): queda marcado «falta captura».
    await m.DB.prepare(
      `INSERT INTO agente_libro (id, agente_id, cuenta, monto, concepto, referencia, motivo, bolivares, tasa)
       VALUES ('libro-viejo', ?, 'fondo', 13000, 'fondo', ?, 'Pago móvil del 7 dic', 4750000, 365.38)`,
    )
      .bind(a.id, `fondo:${a.id}:000038905`)
      .run();
    let caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.totales.enviosSinCaptura).toBe(1);
    const viejo = caja.envios.find((x: { id: string }) => x.id === 'libro-viejo');
    expect(viejo).toMatchObject({ conCaptura: false, captura: null, recargaDirecta: false });
    const captura = await subirCapturaFondo(m, a.id);
    const r = await m.admin('POST', `agentes/${a.id}/libro/libro-viejo/captura`, { captura });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.totales.enviosSinCaptura).toBe(0);
    expect(caja.envios.find((x: { id: string }) => x.id === 'libro-viejo').conCaptura).toBe(true);
    // Una vez puesta, no se reemplaza.
    expect(
      (await m.admin('POST', `agentes/${a.id}/libro/libro-viejo/captura`, { captura })).estado,
    ).toBe(409);
  });

  it('con dinero de Divoox en la mano y retiros esperando más de 24 horas, el equipo ve la alerta', async () => {
    const { m, a } = await conTasa();
    const captura = await subirCapturaFondo(m, a.id);
    await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      monto: 5_000,
      comprobante: 'TRF-ALERTA',
      captura,
    });
    // C-FALTA-FONDO-CIUDAD: en Venezuela los retiros se pagan del fondo en bolívares; sin él, los
    // dólares para vender no cuentan como «dinero en la mano» (eso lo prueba cajaFaltaFondoCiudad).
    await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 1_000_000,
      comprobante: '000038910',
      captura: await subirCapturaFondo(m, a.id),
    });
    const c = await m.conductor('Luis Díaz', 1_500);
    const p = await m.e.m.llamar(
      'POST',
      '/datos/repartidor/retiro-pago-movil',
      { monto: 1_500, ...PM },
      c.token,
    );
    expect((await m.admin('GET', 'agentes/caja/alertas')).datos.alertas).toHaveLength(0);
    await m.DB.prepare(
      "UPDATE retiros_pago_movil SET creado_en = datetime('now', '-25 hours') WHERE id = ?",
    )
      .bind(p.datos.retiro.id)
      .run();
    const alertas = (await m.admin('GET', 'agentes/caja/alertas')).datos.alertas;
    expect(alertas).toEqual([
      expect.objectContaining({
        agenteId: a.id,
        enMano: 1_000_000,
        moneda: 'VES',
        retiros: 1,
        monto: 1_500,
      }),
    ]);
    expect((await m.admin('GET', `agentes/${a.id}/caja`)).datos.alerta).toBe(true);
  });

  it('el cobro en efectivo que pagó en el sistema con el código del conductor también cuenta como pagado', async () => {
    const m = await mundo();
    const { a, cobro } = await listoParaPagar(m);
    expect((await m.fondo(a.id, 5_000, 'TRF-EFECTIVO')).estado).toBe(200);
    const pago = await m.como(a.cookie, 'POST', `payouts/${cobro.id}/pay`, {
      codigo: cobro.codigo,
    });
    expect(pago.estado, JSON.stringify(pago.datos)).toBe(200);
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.totales).toMatchObject({ enviado: 5_000, pagadoValido: 2_000, enMano: 3_000 });
    expect(caja.pagos[0]).toMatchObject({ tipo: 'efectivo', estado: 'coincide', captura: null });
  });
});
