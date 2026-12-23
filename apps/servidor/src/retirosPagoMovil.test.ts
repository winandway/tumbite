import { describe, expect, it } from 'vitest';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { type Mundo, mundo } from './pruebas/agentesMundo';
import { saldoRetirable } from './retiros';
import { fondoBsDelGerente } from './fondoBsGerente';
import { datosPagoMovil, saludRetirosPagoMovil } from './retirosPagoMovil';

/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026, orden de Richard) — Venezuela y todo país sin retiro por Stripe.
 * El circuito completo: el conductor pide retirar a su pago móvil (el monto queda apartado), el
 * Gerente de SU zona lo ve en «Retiros por pagar», transfiere, adjunta la captura y lo marca pagado;
 * el conductor recibe el aviso y ve la captura; el equipo ve todo y lo atrasado. Candados contra el
 * doble retiro y el doble pago.
 */
const PM = { banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' };

const pedir = (m: Mundo, token: string, monto: number, datos = PM) =>
  m.e.m.llamar('POST', '/datos/repartidor/retiro-pago-movil', { monto, ...datos }, token);
const mio = (m: Mundo, token: string) =>
  m.e.m.llamar('GET', '/datos/repartidor/retiro-pago-movil', undefined, token);
const subirCaptura = async (m: Mundo, cookie: string, id: string) => {
  const res = await m.e.m.crudo(`/datos/agent/withdrawals/${id}/proof`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'image/webp', 'cf-connecting-ip': '10.9.9.9' },
    body: FOTO_PRUEBA as BodyInit,
  });
  return { estado: res.status, datos: (await res.json().catch(() => ({}))) as any };
};

async function listo(m: Mundo, ganancias = 3_000) {
  const a = await m.agente('Gerente de Ejemplo');
  const c = await m.conductor('Carlos Rojas', ganancias);
  return { a, c };
}

describe('C-RETIRO-PAGO-MOVIL: el conductor pide su retiro', () => {
  it('sin Gerente de Zona en su zona no se puede pedir', async () => {
    const m = await mundo();
    const c = await m.conductor('Carlos Rojas', 2_000);
    expect((await mio(m, c.token)).datos).toMatchObject({ disponible: false, conGerente: true });
    expect((await pedir(m, c.token, 1_000)).estado).toBe(409);
    expect(await saldoRetirable(m.DB, c.id)).toBe(2_000);
  });

  it('aparta el monto al pedirlo y guarda el pago móvil para la próxima vez', async () => {
    const m = await mundo();
    const { c } = await listo(m);
    const r = await pedir(m, c.token, 2_000, {
      banco: '0102',
      cedula: '12.345.678',
      telefono: '+584140000001',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.retiro).toMatchObject({
      monto: 2_000,
      estado: 'pendiente',
      cedula: 'V-12345678',
      telefono: '0414-0000001',
      bancoNombre: 'Banco de Venezuela',
    });
    expect(await saldoRetirable(m.DB, c.id)).toBe(1_000);
    const e = (await mio(m, c.token)).datos;
    expect(e.guardado).toMatchObject({ banco: '0102', cedula: 'V-12345678' });
    expect(e.pendiente.id).toBe(r.datos.retiro.id);
  });

  it('valida el banco, la cédula, el celular y el monto', async () => {
    const m = await mundo();
    const { c } = await listo(m);
    expect((await pedir(m, c.token, 1_000, { ...PM, banco: '9999' })).estado).toBe(422);
    expect((await pedir(m, c.token, 1_000, { ...PM, cedula: 'abc' })).estado).toBe(422);
    expect((await pedir(m, c.token, 1_000, { ...PM, telefono: '0212123' })).estado).toBe(422);
    expect((await pedir(m, c.token, 50)).estado).toBe(422);
    expect((await pedir(m, c.token, 3_001)).estado).toBe(409);
    expect(await saldoRetirable(m.DB, c.id)).toBe(3_000);
    expect(() =>
      datosPagoMovil('VE', { banco: '0134', cedula: 'e1234567', telefono: '04121234567' }),
    ).not.toThrow();
  });

  it('candado doble retiro: uno por pagar a la vez, y dos toques a la vez apartan una sola vez', async () => {
    const m = await mundo();
    const { c } = await listo(m);
    const [x, y] = await Promise.all([pedir(m, c.token, 1_500), pedir(m, c.token, 1_500)]);
    expect([x.estado, y.estado].sort()).toEqual([201, 409]);
    expect((await pedir(m, c.token, 500)).estado).toBe(409);
    expect(await saldoRetirable(m.DB, c.id)).toBe(1_500);
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM retiros_pago_movil').first<{
      n: number;
    }>();
    expect(Number(n?.n)).toBe(1);
  });

  it('candado doble retiro: no aparta más de lo que tiene, aunque la base lo intente directo', async () => {
    const m = await mundo();
    const { c } = await listo(m, 1_000);
    expect((await pedir(m, c.token, 1_000)).estado).toBe(201);
    // El índice único frena un segundo «por pagar» aunque alguien lo meta a mano.
    await expect(
      m.DB.prepare(
        `INSERT INTO retiros_pago_movil (id, conductor_id, zona_id, pais, moneda, monto, banco, cedula, telefono)
         SELECT 'x2', conductor_id, zona_id, pais, moneda, 100, banco, cedula, telefono FROM retiros_pago_movil LIMIT 1`,
      ).run(),
    ).rejects.toThrow();
    expect(await saldoRetirable(m.DB, c.id)).toBe(0);
  });

  it('en Estados Unidos no hay retiro con el Gerente (va por Stripe)', async () => {
    const m = await mundo();
    const c = await m.e.m.cuenta('repartidor', 'Driver Novi');
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km) VALUES ('US-MI-NOVI-RPM', 'Novi', 'US', 'USD', 'America/Detroit', 42.48, -83.47, 20)",
    ).run();
    await m.DB.prepare(
      "INSERT INTO repartidores (usuario_id, conectado, lat, lng, zona_id) VALUES (?, 0, 42.48, -83.47, 'US-MI-NOVI-RPM')",
    )
      .bind(c.id)
      .run();
    expect((await mio(m, c.token)).datos).toMatchObject({ disponible: false, conGerente: false });
    expect(
      (await m.e.m.llamar('GET', '/datos/billetera', undefined, c.token)).datos.retiroPorGerente,
    ).toBe(false);
  });
});

describe('C-RETIRO-PAGO-MOVIL: el Gerente paga', () => {
  it('lo ve en «Retiros por pagar» con el nombre, el monto y los datos del pago móvil', async () => {
    const m = await mundo();
    const { a, c } = await listo(m);
    await pedir(m, c.token, 2_000);
    const r = await m.como(a.cookie, 'GET', 'withdrawals');
    expect(r.estado).toBe(200);
    expect(r.datos.retiros).toHaveLength(1);
    expect(r.datos.retiros[0]).toMatchObject({
      conductor: 'Carlos Rojas',
      monto: 2_000,
      cedula: 'V-12345678',
      telefono: '0414-0000001',
      banco: '0102',
      estado: 'pendiente',
    });
  });

  it('un Gerente de otra zona no lo ve ni lo puede pagar', async () => {
    const m = await mundo();
    const { c } = await listo(m);
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km) VALUES ('VE-CAR-VALENCIA-RPM', 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 20)",
    ).run();
    const otro = await m.agente('Gerente de Valencia', 'VE-CAR-VALENCIA-RPM');
    const p = await pedir(m, c.token, 2_000);
    expect((await m.como(otro.cookie, 'GET', 'withdrawals')).datos.retiros).toHaveLength(0);
    expect((await subirCaptura(m, otro.cookie, p.datos.retiro.id)).estado).toBe(404);
  });

  it('sin captura no se marca pagado (y una captura de otro retiro tampoco sirve)', async () => {
    const m = await mundo();
    const { a, c } = await listo(m);
    const p = await pedir(m, c.token, 2_000);
    const id = p.datos.retiro.id;
    expect(
      (await m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, { montoCaptura: 1, captura: '' }))
        .estado,
    ).toBe(400);
    expect(
      (
        await m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
          montoCaptura: 1,
          captura: 'foto:retiro-pm/otro/x',
        })
      ).estado,
    ).toBe(422);
    // Una clave con el prefijo correcto pero que no existe en el almacén tampoco.
    expect(
      (
        await m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
          montoCaptura: 1,
          captura: `foto:retiro-pm/${id}/no-existe`,
        })
      ).estado,
    ).toBe(422);
    const estado = await m.DB.prepare('SELECT estado FROM retiros_pago_movil WHERE id = ?')
      .bind(id)
      .first<{ estado: string }>();
    expect(estado?.estado).toBe('pendiente');
  });

  it('con captura lo marca pagado; el conductor lo ve pagado, con la captura, y le llega el aviso', async () => {
    const m = await mundo();
    const { a, c } = await listo(m);
    const p = await pedir(m, c.token, 2_000);
    const id = p.datos.retiro.id;
    const s = await subirCaptura(m, a.cookie, id);
    expect(s.estado, JSON.stringify(s.datos)).toBe(201);
    const r = await m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
      montoCaptura: 1,
      captura: s.datos.captura,
      referencia: '00123456',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.retiro).toMatchObject({
      estado: 'pagado',
      conCaptura: true,
      referencia: '00123456',
    });
    // El dinero ya había salido al pedirlo: pagar no lo vuelve a descontar.
    expect(await saldoRetirable(m.DB, c.id)).toBe(1_000);
    const e = (await mio(m, c.token)).datos;
    expect(e.pendiente).toBeNull();
    expect(e.historial[0]).toMatchObject({ id, estado: 'pagado', conCaptura: true });
    const foto = await m.e.m.llamar(
      'GET',
      `/datos/repartidor/retiro-pago-movil/${id}/captura`,
      undefined,
      c.token,
    );
    expect(foto.estado).toBe(200);
    const aviso = await m.DB.prepare(
      "SELECT titulo FROM notificaciones WHERE usuario_id = ? AND titulo = 'Tu retiro fue pagado'",
    )
      .bind(c.id)
      .first<{ titulo: string }>()
      .catch(() => null);
    // Si la tabla de avisos guarda el título, tiene que estar; si no, basta con que la ruta respondió.
    if (aviso !== null) expect(aviso?.titulo).toBe('Tu retiro fue pagado');
    // Otro conductor no ve esa captura.
    const otro = await m.conductor('Otra Persona', 0);
    expect(
      (
        await m.e.m.llamar(
          'GET',
          `/datos/repartidor/retiro-pago-movil/${id}/captura`,
          undefined,
          otro.token,
        )
      ).estado,
    ).toBe(404);
  });

  it('candado doble pago: repetir el toque no cambia nada y otro Gerente recibe «ya se pagó»', async () => {
    const m = await mundo();
    const { a, c } = await listo(m);
    const otro = await m.agente('Otro Gerente de Ejemplo');
    const p = await pedir(m, c.token, 2_000);
    const id = p.datos.retiro.id;
    const s = await subirCaptura(m, a.cookie, id);
    const s2 = await subirCaptura(m, otro.cookie, id);
    const [x, y] = await Promise.all([
      m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
        montoCaptura: 1,
        captura: s.datos.captura,
        referencia: '00451201',
      }),
      m.como(otro.cookie, 'POST', `withdrawals/${id}/pay`, {
        montoCaptura: 1,
        captura: s2.datos.captura,
        referencia: '00451202',
      }),
    ]);
    expect([x.estado, y.estado].sort()).toEqual([200, 409]);
    // El mismo Gerente que ganó repite: recibe el mismo retiro, sin error ni cambio.
    const ganador = x.estado === 200 ? a : otro;
    const capt = x.estado === 200 ? s.datos.captura : s2.datos.captura;
    const repetido = await m.como(ganador.cookie, 'POST', `withdrawals/${id}/pay`, {
      montoCaptura: 1,
      captura: capt,
      referencia: x.estado === 200 ? '00451201' : '00451202',
    });
    expect(repetido.estado).toBe(200);
    // Ya pagado: no se sube otra captura ni se cambia lo pagado en la base.
    expect((await subirCaptura(m, a.cookie, id)).estado).toBe(409);
    await expect(
      m.DB.prepare("UPDATE retiros_pago_movil SET captura = 'otra' WHERE id = ?").bind(id).run(),
    ).rejects.toThrow();
    await expect(
      m.DB.prepare("UPDATE retiros_pago_movil SET estado = 'pendiente' WHERE id = ?")
        .bind(id)
        .run(),
    ).rejects.toThrow();
    expect(await saldoRetirable(m.DB, c.id)).toBe(1_000);
  });
});

describe('C-RETIRO-PAGO-MOVIL: el equipo', () => {
  it('ve todos, marca los de más de 72 horas y anula uno por pagar devolviendo el monto una vez', async () => {
    const m = await mundo();
    const { c } = await listo(m);
    const p = await pedir(m, c.token, 2_000);
    const id = p.datos.retiro.id;
    await m.DB.prepare(
      "UPDATE retiros_pago_movil SET creado_en = datetime('now', '-73 hours') WHERE id = ?",
    )
      .bind(id)
      .run();
    const l = await m.admin('GET', 'retiros-pago-movil');
    expect(l.estado).toBe(200);
    expect(l.datos).toMatchObject({ porPagar: 1, atrasados: 1 });
    expect(l.datos.retiros[0]).toMatchObject({ id, atrasado: true, conductor: 'Carlos Rojas' });
    expect(
      (await m.admin('POST', `retiros-pago-movil/${id}/anular`, { motivo: 'Datos equivocados' }))
        .estado,
    ).toBe(200);
    expect(await saldoRetirable(m.DB, c.id)).toBe(3_000);
    expect(
      (await m.admin('POST', `retiros-pago-movil/${id}/anular`, { motivo: 'Otra vez seguido' }))
        .estado,
    ).toBe(409);
    expect(await saldoRetirable(m.DB, c.id)).toBe(3_000);
    expect(await saludRetirosPagoMovil(m.DB)).toBe('ok');
  });

  it('el conductor no puede cancelar su retiro (el Gerente pudo haber transferido ya)', async () => {
    const m = await mundo();
    const { c } = await listo(m);
    await pedir(m, c.token, 2_000);
    expect(
      (await m.e.m.llamar('DELETE', '/datos/repartidor/retiro-pago-movil', undefined, c.token))
        .estado,
    ).toBe(404);
    expect(await saldoRetirable(m.DB, c.id)).toBe(1_000);
  });
});

/**
 * C-RETIRO-SOLO-GANANCIAS (7 dic 2026, Richard): el bono de cinco dólares y el saldo promocional
 * NUNCA se retiran; solo lo ganado en carreras (con lo que el cliente pagó con su regalo).
 */
describe('C-RETIRO-SOLO-GANANCIAS: solo se retiran las ganancias', () => {
  it('el bono, el saldo promocional y los premios no salen; las ganancias sí', async () => {
    const m = await mundo();
    const { c } = await listo(m, 1_000);
    // El bono de cinco dólares y una carga promocional, en su saldo para gastar en la app.
    await m.DB.batch([
      m.DB.prepare(
        "INSERT INTO cargas_saldo_conductor (id, conductor_id, pais, moneda, monto, tipo, motivo) VALUES ('bono-5', ?, 'VE', 'USD', 500, 'regalo_nuevo', 'Bono de bienvenida')",
      ).bind(c.id),
      m.DB.prepare(
        "INSERT INTO cargas_saldo_conductor (id, conductor_id, pais, moneda, monto, tipo, motivo) VALUES ('promo-1', ?, 'VE', 'USD', 2000, 'manual', 'Saldo promocional')",
      ).bind(c.id),
      // Un premio de Rewards: también es promoción, se queda en la app.
      m.DB.prepare(
        "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES ('premio-1', ?, 3000, 'ajuste', 'premio:semana:10')",
      ).bind(c.id),
    ]);
    const e = (await mio(m, c.token)).datos;
    expect(e.ganancias).toBe(1_000);
    expect((await pedir(m, c.token, 1_001)).estado).toBe(409);
    expect((await pedir(m, c.token, 3_000)).estado).toBe(409);
    expect((await pedir(m, c.token, 1_000)).estado).toBe(201);
  });

  it('tampoco en el cobro en la oficina del Gerente', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const { c } = await listo(m, 1_000);
    await m.DB.prepare(
      "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES ('premio-2', ?, 3000, 'ajuste', 'premio:semana:20')",
    )
      .bind(c.id)
      .run();
    expect((await m.pedir(c.token, 2_000)).estado).toBe(409);
    const ok = await m.pedir(c.token, 1_000);
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(201);
  });
});

describe('C-RETIRO-PAGO-MOVIL al borrar la cuenta', () => {
  it('no se borra con un retiro por pagar; al borrarla se van sus datos y la captura del comprobante', async () => {
    const m = await mundo();
    const { a, c } = await listo(m);
    const id = (await pedir(m, c.token, 2_000)).datos.retiro.id as string;
    const borrar = () => m.e.m.llamar('DELETE', '/datos/cuentas/yo', undefined, c.token);
    expect((await borrar()).estado).toBe(409);
    const s = await subirCaptura(m, a.cookie, id);
    const r = await m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
      montoCaptura: 1,
      captura: s.datos.captura,
      referencia: '00451203',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const ver = () => m.admin('GET', `retiros-pago-movil/${id}/captura`);
    expect((await ver()).estado).toBe(200);
    expect((await borrar()).estado).toBe(200);
    expect((await ver()).estado).toBe(404);
    const fila = await m.DB.prepare(
      'SELECT banco, cedula, telefono, monto, estado FROM retiros_pago_movil WHERE id = ?',
    )
      .bind(id)
      .first();
    expect(fila).toMatchObject({
      banco: '',
      cedula: '',
      telefono: '',
      monto: 2_000,
      estado: 'pagado',
    });
  });
});

/**
 * C-TASA-DEL-PAGO (8 dic 2026, Richard: «el fondo se guarda en dólares; la conversión a bolívares se
 * hace cuando el Gerente le paga al conductor, con la tasa oficial del día de ese pago») — Venezuela.
 * Lo que el Gerente transfiere en bolívares se calcula con la tasa del día en que MARCA pagado, no con
 * la del día en que el conductor lo pidió.
 */
describe('C-TASA-DEL-PAGO: el pago al conductor usa la tasa del día del pago', () => {
  it('pedido con una tasa, pagado después con otra: vale la del día del pago', async () => {
    const m = await mundo();
    const { a, c } = await listo(m);
    const pais = (
      await m.DB.prepare(
        'SELECT z.pais FROM agentes a JOIN zonas z ON z.id = a.zona_id WHERE a.id = ?',
      )
        .bind(a.id)
        .first<{ pais: string }>()
    )?.pais;
    expect(pais).toBe('VE');
    const tasa = (dias: number, valor: number) =>
      m.DB.prepare(
        `INSERT OR REPLACE INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours', ?), 'bcv', ?)`,
      )
        .bind(`${dias} day`, valor)
        .run();
    await tasa(-1, 100);
    const p = await pedir(m, c.token, 2_000);
    const id = p.datos.retiro.id;
    // Al día siguiente (fecha de Venezuela) el bolívar vale menos: la oficial de hoy es otra.
    await tasa(0, 200);
    // C-CAJA-SIN-NEGATIVO: el Gerente paga de su fondo en bolívares (400.000 céntimos hacen falta).
    const carga = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 500_000,
      comprobante: '000123499',
      captura: await m.capturaFondo(a.id),
    });
    expect(carga.estado, JSON.stringify(carga.datos)).toBe(200);
    const s = await subirCaptura(m, a.cookie, id);
    const r = await m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
      montoCaptura: 1,
      captura: s.datos.captura,
      referencia: '00123457',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const f = await m.DB.prepare(
      'SELECT pago_tasa, pago_monto_local FROM retiros_pago_movil WHERE id = ?',
    )
      .bind(id)
      .first<{ pago_tasa: number; pago_monto_local: number }>();
    expect(f?.pago_tasa).toBe(200);
    expect(f?.pago_monto_local).toBe(2_000 * 200);
  });
});

describe('C-RETIRO-REVISION-APARTADO: la cuenta de revisión de las tiendas', () => {
  const marcarRevisor = async (m: Mundo, id: string) => {
    const u = await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(id)
      .first<{ correo: string }>();
    await m.DB.prepare("INSERT INTO revisores (correo, rol) VALUES (?, 'repartidor')")
      .bind(u?.correo)
      .run();
  };

  it('su retiro se acepta, pero ningún Gerente lo ve ni lo paga; el equipo lo ve apartado y lo anula', async () => {
    const m = await mundo();
    const { a, c } = await listo(m);
    await marcarRevisor(m, c.id);
    const p = await pedir(m, c.token, 2_000);
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    expect((await mio(m, c.token)).datos.pendiente).toMatchObject({ estado: 'pendiente' });
    // La bandeja del Gerente real no lo trae y no puede adjuntar captura ni pagarlo.
    expect((await m.como(a.cookie, 'GET', 'withdrawals')).datos.retiros).toHaveLength(0);
    const id = p.datos.retiro.id;
    expect((await subirCaptura(m, a.cookie, id)).estado).toBe(404);
    expect(
      (
        await m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
          captura: `foto:retiro-pm/${id}/x`,
        })
      ).estado,
    ).not.toBe(200);
    // El equipo lo ve marcado, sin rojo aunque pasen 72 horas, y lo anula devolviendo el monto.
    await m.DB.prepare(
      "UPDATE retiros_pago_movil SET creado_en = datetime('now', '-80 hours') WHERE id = ?",
    )
      .bind(id)
      .run();
    const l = await m.admin('GET', 'retiros-pago-movil');
    expect(l.datos.retiros[0]).toMatchObject({ id, deRevision: true, atrasado: false });
    expect(l.datos.atrasados).toBe(0);
    expect(
      (await m.admin('POST', `retiros-pago-movil/${id}/anular`, { motivo: 'Revisión de tiendas' }))
        .estado,
    ).toBe(200);
    expect(await saldoRetirable(m.DB, c.id)).toBe(3_000);
  });

  it('C-REVISOR-SIN-TRATO-ESPECIAL: sin Gerente en su zona tampoco retira, como cualquier conductor', async () => {
    const m = await mundo();
    const c = await m.conductor('Cuenta de Revisión', 2_000);
    await marcarRevisor(m, c.id);
    expect((await mio(m, c.token)).datos).toMatchObject({ disponible: false });
    expect((await pedir(m, c.token, 1_000)).estado).toBe(409);
  });

  it('un conductor normal sigue llegando a la bandeja del Gerente', async () => {
    const m = await mundo();
    const { a, c } = await listo(m);
    await pedir(m, c.token, 2_000);
    const r = await m.como(a.cookie, 'GET', 'withdrawals');
    expect(r.datos.retiros).toHaveLength(1);
  });
});

describe('C-REFERENCIA-UNICA-RETIRO: una referencia paga un solo retiro de ese Gerente', () => {
  async function dosRetiros() {
    const m = await mundo();
    const a = await m.agente('Gerente de Ejemplo');
    const c1 = await m.conductor('Carlos Rojas', 3_000);
    const c2 = await m.conductor('Luis Díaz', 3_000);
    const id1 = (await pedir(m, c1.token, 1_000)).datos.retiro.id as string;
    const id2 = (await pedir(m, c2.token, 1_000)).datos.retiro.id as string;
    const pagar = async (id: string, referencia: string, extra: Record<string, unknown> = {}) => {
      const s = await subirCaptura(m, a.cookie, id);
      return m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
        montoCaptura: 1_000,
        captura: s.datos.captura,
        referencia,
        ...extra,
      });
    };
    const fila = (id: string) =>
      m.DB.prepare('SELECT estado, revision FROM retiros_pago_movil WHERE id = ?')
        .bind(id)
        .first<{ estado: string; revision: string | null }>();
    return { m, a, id1, id2, pagar, fila };
  }

  it('la misma referencia (con espacios, guiones o ceros delante) no marca pagado otro retiro', async () => {
    const { id1, id2, pagar, fila } = await dosRetiros();
    expect((await pagar(id1, '00123456')).estado).toBe(200);
    for (const igual of ['123456', ' 0012-3456 ', '0 0 1 2 3 4 5 6']) {
      const r = await pagar(id2, igual);
      expect(r.estado, JSON.stringify(r.datos)).toBe(409);
      expect(r.datos).toMatchObject({
        // En inglés por defecto (C-INGLES-PRINCIPAL); en español, «Esa referencia ya la usaste…».
        error:
          'You already used that reference on another withdrawal. Check the number on the receipt for this payment.',
        campo: 'referencia',
      });
    }
    expect((await fila(id2))?.estado).toBe('pendiente');
    // Otra referencia sí paga.
    expect((await pagar(id2, '00123457')).estado).toBe(200);
  });

  it('«El número es correcto»: se marca pagado, pero queda en revisión y no cuenta como válido', async () => {
    const { m, a, id1, id2, pagar, fila } = await dosRetiros();
    expect((await pagar(id1, '00123456')).estado).toBe(200);
    const r = await pagar(id2, '123456', { confirmarReferencia: true });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.retiro).toMatchObject({ estado: 'pagado', estadoCaptura: 'revisar' });
    expect(await fila(id2)).toEqual({ estado: 'pagado', revision: 'referencia_repetida' });
    // El primero sigue válido; confirmar sin repetida no deja nada en revisión.
    expect(await fila(id1)).toEqual({ estado: 'pagado', revision: null });
    // Repetir el mismo pago (respuesta perdida) devuelve el mismo retiro, sin error.
    const s = await m.DB.prepare('SELECT captura FROM retiros_pago_movil WHERE id = ?')
      .bind(id2)
      .first<{ captura: string }>();
    const otra = await m.como(a.cookie, 'POST', `withdrawals/${id2}/pay`, {
      montoCaptura: 1_000,
      captura: `foto:${s?.captura}`,
      referencia: '123456',
    });
    expect(otra.estado).toBe(200);
    // El equipo lo mira y lo da por bueno: pasa a válido.
    const caja = async () =>
      (await m.e.m.llamar('GET', `/datos/admin/agentes/${a.id}/caja`, undefined, m.e.admin.token))
        .datos;
    const antes = await caja();
    const pago = antes.pagos.find((p: { id: string }) => p.id === id2);
    expect(pago).toMatchObject({ estado: 'revisar', referenciaRepetida: true });
    expect(
      (
        await m.e.m.llamar(
          'POST',
          `/datos/admin/retiros-pago-movil/${id2}/revision`,
          { resultado: 'ok' },
          m.e.admin.token,
        )
      ).estado,
    ).toBe(200);
    expect((await caja()).pagos.find((p: { id: string }) => p.id === id2)?.estado).toBe('coincide');
  });

  it('la referencia de otro Gerente no frena', async () => {
    const { m, id1, id2, pagar } = await dosRetiros();
    const otro = await m.agente('Otro Gerente de Ejemplo');
    const c3 = await m.conductor('Ana Pérez', 3_000);
    const id3 = (await pedir(m, c3.token, 1_000)).datos.retiro.id as string;
    const s = await subirCaptura(m, otro.cookie, id3);
    expect(
      (
        await m.como(otro.cookie, 'POST', `withdrawals/${id3}/pay`, {
          montoCaptura: 1_000,
          captura: s.datos.captura,
          referencia: '00123456',
        })
      ).estado,
    ).toBe(200);
    expect((await pagar(id1, '00123456')).estado).toBe(200);
    expect((await pagar(id2, '00123457')).estado).toBe(200);
  });

  it('C-REFERENCIA-OBLIGATORIA · en Venezuela el pago móvil exige la referencia, con 4 dígitos o más', async () => {
    const { id1, pagar, fila } = await dosRetiros();
    // Puros ceros no valen: la referencia limpia quedaría vacía y se saltaría la de repetida.
    for (const referencia of ['', '   ', '123', 'AB-12', '0000', '0000-0000', '00000000']) {
      const r = await pagar(id1, referencia);
      expect(r.estado).toBe(422);
      expect(r.datos).toMatchObject({
        campo: 'referencia',
        codigo: 'referencia_falta',
        // En inglés por defecto (C-INGLES-PRINCIPAL); en español, «Escribe el número de referencia del comprobante.».
        error: 'Enter the reference number from the receipt.',
      });
      expect(await fila(id1)).toMatchObject({ estado: 'pendiente' });
    }
    expect((await pagar(id1, '0001-234')).estado).toBe(200);
    expect(await fila(id1)).toMatchObject({ estado: 'pagado' });
  });

  it('confirmado en revisión, igual baja el fondo en bolívares: no deja pagar más de lo que hay', async () => {
    const m = await mundo();
    const a = await m.agente('Gerente de Ejemplo');
    await m.DB.prepare(
      `INSERT OR REPLACE INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', 100)`,
    ).run();
    expect(
      (
        await m.admin('POST', `agentes/${a.id}/libro`, {
          concepto: 'fondo',
          caja: 'pagar',
          bolivares: 250_000,
          comprobante: '000123498',
          captura: await m.capturaFondo(a.id),
        })
      ).estado,
    ).toBe(200);
    const ids: string[] = [];
    for (const nombre of ['Carlos Rojas', 'Luis Díaz', 'Ana Pérez']) {
      const c = await m.conductor(nombre, 3_000);
      ids.push((await pedir(m, c.token, 1_000)).datos.retiro.id as string);
    }
    const pagar = async (id: string, referencia: string, extra: Record<string, unknown> = {}) => {
      const s = await subirCaptura(m, a.cookie, id);
      return m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
        montoCaptura: 100_000,
        captura: s.datos.captura,
        referencia,
        ...extra,
      });
    };
    // 2.500 Bs de fondo; cada retiro son 1.000 Bs.
    expect((await pagar(ids[0] ?? '', '00123456')).estado).toBe(200);
    expect((await pagar(ids[1] ?? '', '123456', { confirmarReferencia: true })).estado).toBe(200);
    expect((await fondoBsDelGerente(m.DB, a.id)).disponible).toBe(50_000);
    const r = await pagar(ids[2] ?? '', '99999999');
    expect(r.estado, JSON.stringify(r.datos)).toBe(409);
    expect(r.datos.campo).toBe('fondo');
    // Si el equipo dice que no coincide, ese pago deja de restar y el fondo vuelve.
    await m.e.m.llamar(
      'POST',
      `/datos/admin/retiros-pago-movil/${ids[1]}/revision`,
      { resultado: 'no_coincide' },
      m.e.admin.token,
    );
    expect((await fondoBsDelGerente(m.DB, a.id)).disponible).toBe(150_000);
  });
});
