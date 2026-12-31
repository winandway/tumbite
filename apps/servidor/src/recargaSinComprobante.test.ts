import { describe, expect, it } from 'vitest';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { mundo } from './pruebas/agentesMundo';
import { type Agente, COLUMNAS_AGENTE, saldoAgente, venderSaldo } from './agentes';
import { billeteraVentas } from './billeteraVentas';
import {
  aprobarRecarga,
  bandejaRecargas,
  rechazarRecarga,
  recargaDelConductor,
  recargasParaGerencia,
} from './recargasPagoMovil';
import { acreditarSinComprobante } from './recargaSinComprobante';

/**
 * C-RECARGA-SIN-COMPROBANTE (30 dic 2026, Richard: «Sí, con candados»). El conductor pagó al pago móvil
 * del Gerente y su comprobante nunca llegó: el Gerente lo escribe con su referencia y su captura.
 * Nace apagado; la referencia no se repite en todo el país; tiene tope; sale del saldo del Gerente; y
 * dos toques acreditan UNA vez.
 */
const TASA = 400;
let red = 0;
const otraRed = () => `10.47.${Math.floor(++red / 200)}.${(red % 200) + 1}`;
const REGLAS = { activa: true, maximo: 1_000, maximoDia: 2_000 };

async function listo(
  o: { fondo?: number; pagaEn?: 'USD' | 'VES'; reglas?: typeof REGLAS | null } = {},
) {
  const m = await mundo();
  await m.DB.prepare(
    `INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', ${TASA})`,
  ).run();
  expect((await m.ciudad({ pagaEn: o.pagaEn ?? 'VES' })).estado).toBe(200);
  const a = await m.agente('Gerente De Ejemplo');
  if (o.fondo !== 0) expect((await m.fondo(a.id, o.fondo ?? 10_000)).estado).toBe(200);
  await m.DB.prepare(
    "INSERT INTO gerente_contacto (usuario_id, pm_banco, pm_telefono, pm_documento) VALUES (?, '0102', '04140000000', 'V-00000000')",
  )
    .bind(a.usuarioId)
    .run();
  const encender = async (r: typeof REGLAS) =>
    expect((await m.admin('PUT', 'paises/VE', { recargaSinComprobante: r })).estado).toBe(200);
  if (o.reglas !== null) await encender(o.reglas ?? REGLAS);
  const c = await m.conductor('Conductor De Ejemplo');
  const buscar = (telefono: string, cookie = a.cookie) =>
    m.como(cookie, 'POST', 'drivers/find', { telefono });
  const subir = async (conductorId = c.id, cookie = a.cookie) => {
    const res = await m.e.m.crudo(
      `/datos/agent/recharges/missing/photo?conductor=${encodeURIComponent(conductorId)}`,
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'image/webp', 'cf-connecting-ip': otraRed() },
        body: FOTO_PRUEBA as BodyInit,
      },
    );
    return { estado: res.status, datos: (await res.json()) as { captura: string } };
  };
  const cuerpo = async (x: Record<string, unknown> = {}) => ({
    idem: crypto.randomUUID(),
    conductorId: c.id,
    bs: 200_000,
    tasaVista: TASA,
    referencia: '004512345678',
    captura: 'captura' in x ? x.captura : (await subir()).datos.captura,
    pin: '2580',
    ...x,
  });
  const enviar = (d: Record<string, unknown>, cookie = a.cookie) =>
    m.e.m.llamar('POST', '/datos/agent/recharges/missing', d, undefined, {
      cookie,
      'cf-connecting-ip': otraRed(),
    });
  const saldo = async (id = c.id) =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s ?? 0,
    );
  const filas = async () =>
    (
      await m.DB.prepare(
        'SELECT id, estado, origen, referencia FROM recargas_pago_movil ORDER BY creado_en, id',
      ).all<{ id: string; estado: string; origen: string | null; referencia: string }>()
    ).results;
  const yaPague = async (quien: { id: string; token?: string }, referencia: string) => {
    const token = (quien as { token: string }).token;
    const res = await m.e.m.crudo('/datos/repartidor/recargas-pago-movil/captura', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'image/webp',
        'cf-connecting-ip': otraRed(),
      },
      body: FOTO_PRUEBA as BodyInit,
    });
    const { captura } = (await res.json()) as { captura: string };
    return m.e.m.llamar(
      'POST',
      '/datos/repartidor/recargas-pago-movil',
      { monto: 500, pagadoEn: 'VES', tasaVista: TASA, referencia, bancoOrigen: '0105', captura },
      token,
    );
  };
  if (o.reglas !== null) expect((await buscar(c.telefono)).estado).toBe(200);
  return { m, a, c, buscar, subir, cuerpo, enviar, saldo, filas, yaPague, encender };
}

describe('C-RECARGA-SIN-COMPROBANTE', () => {
  it('nace APAGADO: no aparece, no deja subir la captura ni acreditar', async () => {
    const p = await listo({ reglas: null });
    await p.buscar(p.c.telefono);
    expect((await p.m.como(p.a.cookie, 'GET', 'recharges')).datos.sinComprobante).toBeNull();
    expect((await p.subir()).estado).toBe(409);
    // Con todo en regla (la captura subida mientras estaba encendido): lo único que falta es el permiso.
    await p.encender(REGLAS);
    const d = await p.cuerpo();
    await p.encender({ ...REGLAS, activa: false });
    const r = await p.enviar(d);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toMatch(/apagado|turned off/);
    expect(await p.saldo()).toBe(0);
    expect(await p.filas()).toEqual([]);
  });

  it('acredita con la venta de siempre: baja su saldo, queda en la bandeja y dice quién la escribió', async () => {
    const p = await listo();
    const o = (await p.m.como(p.a.cookie, 'GET', 'recharges')).datos.sinComprobante;
    expect(o).toMatchObject({ maximo: 1_000, tasa: { tasa: TASA } });
    const r = await p.enviar(await p.cuerpo());
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.recarga).toMatchObject({
      estado: 'aprobada',
      acreditado: 500,
      delGerente: true,
    });
    expect(await p.saldo()).toBe(500);
    expect(await saldoAgente(p.m.DB, p.a.id, 'fondo')).toBe(9_500);
    expect(await saldoAgente(p.m.DB, p.a.id, 'deuda')).toBe(0);
    const v = await p.m.DB.prepare(
      'SELECT id, medio, paga_en, ref_monto FROM ventas_saldo_agente',
    ).first<{ id: string }>();
    expect(v).toMatchObject({ medio: 'pago_movil', paga_en: 'VES', ref_monto: 200_000 });
    expect(v?.id).toContain('-rpm-');
    const foto = await p.m.e.m.crudo(`/datos/agent/recharges/${r.datos.recarga.id}/photo`, {
      headers: { cookie: p.a.cookie },
    });
    expect(foto.status).toBe(200);
    const admin = await p.m.admin('GET', 'recargas-pago-movil');
    expect(admin.datos.atendidas[0]).toMatchObject({ delGerente: true });
  });

  it('doble toque: a la vez y después, UNA sola venta', async () => {
    const p = await listo();
    const d = await p.cuerpo();
    const [x, y] = await Promise.all([p.enviar(d), p.enviar(d)]);
    expect([x.estado, y.estado], JSON.stringify([x.datos, y.datos])).toEqual([201, 201]);
    expect((await p.enviar(d)).estado).toBe(201);
    expect(await p.saldo()).toBe(500);
    expect(await p.filas()).toHaveLength(1);
    // La misma llave con otro monto no es el mismo intento.
    expect((await p.enviar({ ...d, bs: 240_000 })).estado).toBe(409);
    // Dos teléfonos con llaves distintas y la misma referencia: tampoco.
    const otra = await p.cuerpo({ referencia: '998877665544' });
    const dos = await Promise.all([
      p.enviar(otra),
      p.enviar({ ...otra, idem: crypto.randomUUID() }),
    ]);
    expect(dos.map((r) => r.estado).sort()).toEqual([201, 409]);
    expect(await p.saldo()).toBe(1_000);
  });

  it('dos toques en el mismo instante: el que llega segundo termina el mismo pago, no da error', async () => {
    const p = await listo();
    const d = await p.cuerpo();
    expect((await p.enviar(d)).estado).toBe(201);
    // El segundo miró antes de que el primero guardara: su primera lectura no ve nada.
    let ciega = true;
    const DB = new Proxy(p.m.DB, {
      get: (db, k) =>
        k === 'prepare'
          ? (sql: string) => {
              const vacia = ciega && sql.startsWith('SELECT * FROM recargas_pago_movil WHERE id');
              if (vacia) ciega = false;
              return db.prepare(vacia ? sql.replace('WHERE id = ?', "WHERE id = ? || '-no'") : sql);
            }
          : (Reflect.get(db, k) as unknown),
    });
    const a = (await p.m.DB.prepare(`SELECT ${COLUMNAS_AGENTE} FROM agentes a WHERE a.id = ?`)
      .bind(p.a.id)
      .first<Agente>())!;
    const r = await acreditarSinComprobante({ DB } as never, DB, a, d as never, { autorId: 'x' });
    expect(ciega).toBe(false);
    expect(r.nueva).toBe(false);
    expect(await p.saldo()).toBe(500);
    expect(await p.filas()).toHaveLength(1);
  });

  it('si se cortó después de guardar, el mismo toque la termina', async () => {
    const p = await listo();
    const d = await p.cuerpo();
    await p.enviar(d);
    // Como si la caída hubiera sido antes de cerrar: la venta está hecha y la recarga sigue esperando.
    await p.m.DB.prepare(
      "UPDATE recargas_pago_movil SET estado = 'pendiente', venta_id = NULL",
    ).run();
    expect((await p.enviar(d)).estado).toBe(201);
    expect(await p.saldo()).toBe(500);
    expect((await p.filas())[0]?.estado).toBe('aprobada');
  });

  it('referencia repetida: contra una recarga normal, con ceros delante, y con solo las últimas cifras', async () => {
    const p = await listo();
    const n = await p.yaPague(p.c, '004512345678');
    expect(n.estado, JSON.stringify(n.datos)).toBe(201);
    expect(
      (
        await p.m.como(p.a.cookie, 'POST', `recharges/${n.datos.recarga.id}/approve`, {
          pin: '2580',
        })
      ).estado,
    ).toBe(200);
    for (const referencia of ['004512345678', '4512345678', '0000 4512-345678', '345678']) {
      const r = await p.enviar(await p.cuerpo({ referencia }));
      expect(r.estado, referencia).toBe(409);
      expect(r.datos.campo).toBe('referencia');
    }
    expect(await p.saldo()).toBe(500);
  });

  it('referencia repetida en TODO el país: la usó otro Gerente en otra ciudad', async () => {
    const p = await listo();
    await p.m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('VE-OTRA', 'Zona Otra', 'VE', 'USD', 'America/Caracas', 9, -70, 20, 1)",
    ).run();
    await p.m.DB.prepare(
      `INSERT INTO recargas_pago_movil (id, conductor_id, zona_id, agente_id, monto, pagado_en, tasa, bs, referencia, banco_origen, captura, estado)
       SELECT 'rpm-de-otra-ciudad', 'otro-conductor', z.id, 'otro-agente', 300, 'VES', 400, 120000, '4512345678', '0105', 'x', 'aprobada'
         FROM zonas z WHERE z.pais = 'VE' AND z.id <> (SELECT zona_id FROM agentes WHERE id = ?) LIMIT 1`,
    )
      .bind(p.a.id)
      .run();
    expect(await p.filas()).toHaveLength(1);
    const r = await p.enviar(await p.cuerpo());
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('referencia');
    // Las últimas seis cifras iguales, pero de otra persona y otro Gerente: es otro pago.
    expect((await p.enviar(await p.cuerpo({ referencia: '777712345678' }))).estado).toBe(201);
  });

  it('si después el conductor envía ese mismo pago, no entra otra vez', async () => {
    const p = await listo();
    expect((await p.enviar(await p.cuerpo({ referencia: '12345678' }))).estado).toBe(201);
    for (const referencia of ['12345678', '004512345678']) {
      const r = await p.yaPague(p.c, referencia);
      expect(r.estado, referencia).toBe(409);
      expect(r.datos.campo).toBe('referencia');
    }
    expect((await p.yaPague(p.c, '555500001111')).estado).toBe(201);
    expect(await p.saldo()).toBe(500);
  });

  it('contra las ventas directas: mismo conductor y mismo monto, en los dos sentidos', async () => {
    const p = await listo();
    const directa = (monto: number) =>
      p.m.como(p.a.cookie, 'POST', 'sales', {
        conductorId: p.c.id,
        monto,
        idem: crypto.randomUUID(),
        medio: 'pago_movil',
        cobradoEn: 'VES',
      });
    expect((await directa(500)).estado).toBe(201);
    const r = await p.enviar(await p.cuerpo());
    expect(r.estado).toBe(409);
    expect(r.datos.error).toMatch(/Vender saldo|Sell balance/);
    expect(await p.saldo()).toBe(500);
    // Otro monto es otro pago; y después, la venta directa de ese monto no lo acredita otra vez.
    expect((await p.enviar(await p.cuerpo({ bs: 320_000 }))).estado).toBe(201);
    expect((await directa(800)).estado).toBe(409);
    expect(await p.saldo()).toBe(1_300);
    expect((await directa(300)).estado).toBe(201);
  });

  it('saldo insuficiente: no se acredita, no queda nada esperando y la referencia sigue libre', async () => {
    const p = await listo({ fondo: 300 });
    const d = await p.cuerpo();
    const r = await p.enviar(d);
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('saldo');
    expect(await p.saldo()).toBe(0);
    expect((await p.filas()).filter((f) => f.estado !== 'rechazada')).toEqual([]);
    expect((await p.m.fondo(p.a.id, 5_000)).estado).toBe(200);
    expect((await p.enviar({ ...d, idem: crypto.randomUUID() })).estado).toBe(201);
  });

  it('donde el Gerente vende a cuenta, el tope de lo que debe también manda y la referencia se libera', async () => {
    const p = await listo({ pagaEn: 'USD', fondo: 0 });
    await p.m.DB.prepare('UPDATE agentes SET tope_deuda = 400 WHERE id = ?').bind(p.a.id).run();
    const d = await p.cuerpo();
    expect((await p.enviar(d)).estado).toBe(409);
    expect(await p.saldo()).toBe(0);
    expect((await p.filas()).map((f) => f.estado)).toEqual(['rechazada']);
    await p.m.DB.prepare('UPDATE agentes SET tope_deuda = 9000 WHERE id = ?').bind(p.a.id).run();
    expect((await p.enviar({ ...d, idem: crypto.randomUUID() })).estado).toBe(201);
    expect(await saldoAgente(p.m.DB, p.a.id, 'deuda')).toBe(500);
  });

  it('monto fuera de tope: por recarga, por día y por debajo del mínimo', async () => {
    const p = await listo();
    for (const bs of [400_400, 20_000]) {
      const r = await p.enviar(await p.cuerpo({ bs }));
      expect(r.estado, String(bs)).toBe(409);
      expect(r.datos.campo).toBe('bs');
    }
    expect((await p.enviar(await p.cuerpo({ bs: 400_000 }))).estado).toBe(201);
    expect(
      (await p.enviar(await p.cuerpo({ bs: 360_000, referencia: '111122223333' }))).estado,
    ).toBe(201);
    const r = await p.enviar(await p.cuerpo({ bs: 100_000, referencia: '444455556666' }));
    expect(r.estado).toBe(409);
    expect(r.datos.error).toMatch(/24 (horas|hours)/);
    expect(await p.saldo()).toBe(1_900);
  });

  it('exige referencia completa, captura propia y sin usar, PIN y conductor recién buscado', async () => {
    const p = await listo();
    expect((await p.enviar(await p.cuerpo({ referencia: '0012345' }))).datos.campo).toBe(
      'referencia',
    );
    for (const captura of [`recarga-pm/${p.c.id}/gerente-no-existe`, `recarga-pm/otro/gerente-1`]) {
      const r = await p.enviar(await p.cuerpo({ captura }));
      expect(r.estado).toBe(422);
      expect(r.datos.campo).toBe('captura');
    }
    expect((await p.enviar(await p.cuerpo({ pin: '0000' }))).estado).toBeGreaterThanOrEqual(400);
    const otro = await p.m.conductor('Otro Conductor');
    expect((await p.subir(otro.id)).estado).toBe(409);
    expect(await p.filas()).toEqual([]);
    const d = await p.cuerpo();
    expect((await p.enviar(d)).estado).toBe(201);
    const r = await p.enviar(
      await p.cuerpo({ captura: d.captura, referencia: '888877776666', bs: 240_000 }),
    );
    expect(r.datos.campo).toBe('captura');
  });

  it('si el conductor ya tiene un pago esperando, se atiende esa tarjeta', async () => {
    const p = await listo();
    expect((await p.yaPague(p.c, '999988887777')).estado).toBe(201);
    const r = await p.enviar(await p.cuerpo());
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('pendiente');
  });

  it('deshacer devuelve el saldo; al volver a confirmar no cambia el monto, y apagado no acredita', async () => {
    const p = await listo();
    const r = await p.enviar(await p.cuerpo());
    const id = r.datos.recarga.id as string;
    const u = await p.m.como(p.a.cookie, 'POST', `sales/${r.datos.recibo.ventaId}/undo`, {
      pin: '2580',
    });
    expect(u.estado, JSON.stringify(u.datos)).toBe(200);
    expect(await p.saldo()).toBe(0);
    const aprobar = (recibido?: number) =>
      p.m.como(p.a.cookie, 'POST', `recharges/${id}/approve`, { pin: '2580', recibido });
    expect((await aprobar(390_000)).estado).toBe(409);
    await p.encender({ ...REGLAS, activa: false });
    expect((await aprobar()).estado).toBe(409);
    expect(await p.saldo()).toBe(0);
    await p.encender(REGLAS);
    // «No llegó» la cierra sin escribirle al conductor (él nunca la envió).
    const antes = await p.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id = ?',
    )
      .bind(p.c.id)
      .first<{ n: number }>();
    expect(
      (await p.m.como(p.a.cookie, 'POST', `recharges/${id}/reject`, { motivo: 'Me equivoqué' }))
        .estado,
    ).toBe(200);
    expect(
      await p.m.DB.prepare('SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id = ?')
        .bind(p.c.id)
        .first(),
    ).toEqual(antes);
  });

  it('el mismo pago a DOS conductores: la recarga normal traía solo cuatro cifras', async () => {
    const p = await listo();
    const otro = await p.m.conductor('Otro Conductor');
    expect((await p.yaPague(otro, '5678')).estado).toBe(201);
    const r = await p.enviar(await p.cuerpo());
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('referencia');
    // Pidió 2.000,00 y llegaron 2.001,00: se compara con lo que LLEGÓ.
    await p.m.DB.prepare('UPDATE recargas_pago_movil SET recibido = 200100').run();
    expect((await p.enviar(await p.cuerpo({ bs: 200_100 }))).estado).toBe(409);
    // Cuatro cifras iguales con otros bolívares es otro pago.
    expect((await p.enviar(await p.cuerpo({ bs: 240_000 }))).estado).toBe(201);
  });

  it('la venta directa mira la recarga DENTRO de su sentencia: dos teléfonos a la vez no acreditan dos veces', async () => {
    const p = await listo();
    expect((await p.enviar(await p.cuerpo())).estado).toBe(201);
    const a = (await p.m.DB.prepare(`SELECT ${COLUMNAS_AGENTE} FROM agentes a WHERE a.id = ?`)
      .bind(p.a.id)
      .first<Agente>())!;
    // Se llama sin la ruta: ninguna revisión previa puede salvarla.
    await expect(
      venderSaldo({ DB: p.m.DB } as never, p.m.DB, a, {
        conductorId: p.c.id,
        monto: 500,
        idem: crypto.randomUUID(),
        medio: 'pago_movil',
        cobradoEn: 'VES',
      }),
    ).rejects.toThrow(/ya se registró/);
    expect(await p.saldo()).toBe(500);
  });

  it('ya le vendió ese monto en efectivo: pregunta una vez; si es otro pago, entra', async () => {
    const p = await listo();
    const efectivo = () =>
      p.m.como(p.a.cookie, 'POST', 'sales', {
        conductorId: p.c.id,
        monto: 500,
        idem: crypto.randomUUID(),
        medio: 'efectivo',
        cobradoEn: 'USD',
      });
    expect((await efectivo()).estado).toBe(201);
    const d = await p.cuerpo();
    const r = await p.enviar(d);
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('efectivo');
    expect(await p.saldo()).toBe(500);
    expect((await p.enviar({ ...d, esOtroPago: true })).estado).toBe(201);
    expect((await efectivo()).estado).toBe(201);
    expect(await p.saldo()).toBe(1_500);
  });

  it('el conductor no ve las notas de su Gerente; la acreditada sí', async () => {
    const p = await listo({ pagaEn: 'USD', fondo: 0 });
    await p.m.DB.prepare('UPDATE agentes SET tope_deuda = 400 WHERE id = ?').bind(p.a.id).run();
    const d = await p.cuerpo();
    expect((await p.enviar(d)).estado).toBe(409);
    // Su Gerente de Operaciones ve la rechazada, pero ninguna cifra de lo que debe el Gerente.
    const { atendidas } = await bandejaRecargas(p.m.DB, p.a.id, true);
    expect(atendidas[0]?.motivo).toBe('No se acreditó: la venta no pasó en ese momento.');
    const suyas = async () => (await recargaDelConductor(p.m.DB, p.c.id)).recargas;
    expect(await suyas()).toEqual([]);
    await p.m.DB.prepare('UPDATE agentes SET tope_deuda = 9000 WHERE id = ?').bind(p.a.id).run();
    expect((await p.enviar({ ...d, idem: crypto.randomUUID() })).estado).toBe(201);
    expect(await suyas()).toMatchObject([{ estado: 'aprobada', monto: 500 }]);
  });

  it('la que quedó esperando no la ve ni la toca su Gerente de Operaciones', async () => {
    const p = await listo();
    const r = await p.enviar(await p.cuerpo());
    const id = r.datos.recarga.id as string;
    await p.m.como(p.a.cookie, 'POST', `sales/${r.datos.recibo.ventaId}/undo`, { pin: '2580' });
    const a = (await p.m.DB.prepare(`SELECT ${COLUMNAS_AGENTE} FROM agentes a WHERE a.id = ?`)
      .bind(p.a.id)
      .first<Agente>())!;
    const operador = { ...a, operador: { id: 'op' } };
    const env = { DB: p.m.DB } as never;
    await expect(aprobarRecarga(env, p.m.DB, operador, id, { autorId: 'op' })).rejects.toThrow(
      /solo lo puede hacer/,
    );
    await expect(
      rechazarRecarga(env, p.m.DB, operador, id, { autorId: 'op', motivo: 'No está' }),
    ).rejects.toThrow(/solo lo puede hacer/);
    expect((await bandejaRecargas(p.m.DB, a.id, true)).pendientes).toEqual([]);
    expect((await bandejaRecargas(p.m.DB, a.id)).pendientes).toHaveLength(1);
  });

  it('acreditar, deshacer y confirmar otra vez: la billetera cuadra con UNA venta viva', async () => {
    const p = await listo();
    const r = await p.enviar(await p.cuerpo());
    const id = r.datos.recarga.id as string;
    await p.m.como(p.a.cookie, 'POST', `sales/${r.datos.recibo.ventaId}/undo`, { pin: '2580' });
    expect(
      (await p.m.como(p.a.cookie, 'POST', `recharges/${id}/approve`, { pin: '2580' })).estado,
    ).toBe(200);
    expect(await p.saldo()).toBe(500);
    expect(await saldoAgente(p.m.DB, p.a.id, 'fondo')).toBe(9_500);
    const b = await billeteraVentas(p.m.DB, p.a.id);
    expect(b.cuadre.cuadra, JSON.stringify(b.cuadre)).toBe(true);
  });

  it('avisa en la tarjeta si el conductor envía después un pago igual con otro número', async () => {
    const p = await listo();
    expect((await p.enviar(await p.cuerpo())).estado).toBe(201);
    expect((await p.yaPague(p.c, '555500001111')).estado).toBe(201);
    const { pendientes } = await bandejaRecargas(p.m.DB, p.a.id);
    expect(pendientes[0]?.parecida).toBe('004512345678');
    await p.m.DB.prepare(
      "UPDATE recargas_pago_movil SET escalada_en = datetime('now') WHERE estado = 'pendiente'",
    ).run();
    expect((await recargasParaGerencia(p.m.DB))[0]?.parecida).toBe('004512345678');
  });

  it('si ya quedó acreditado y lo escribe de nuevo, le dice que el saldo ya está', async () => {
    // Con el saldo justo: el segundo intento ya no tiene saldo, y aun así le dice la verdad.
    const p = await listo({ fondo: 500 });
    expect((await p.enviar(await p.cuerpo())).estado).toBe(201);
    const r = await p.enviar(await p.cuerpo());
    expect(r.estado).toBe(409);
    expect(r.datos.error).toMatch(/ya lo registraste|already registered/);
    expect(await p.saldo()).toBe(500);
  });

  it('en bolívares pero anotado «efectivo» (la opción de fábrica) es el mismo pago, en los dos sentidos', async () => {
    const p = await listo();
    const enBs = (monto: number) =>
      p.m.como(p.a.cookie, 'POST', 'sales', {
        conductorId: p.c.id,
        monto,
        idem: crypto.randomUUID(),
        medio: 'efectivo',
        cobradoEn: 'VES',
      });
    expect((await enBs(500)).estado).toBe(201);
    const r = await p.enviar(await p.cuerpo({ esOtroPago: true }));
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('conductor');
    expect((await p.enviar(await p.cuerpo({ bs: 320_000 }))).estado).toBe(201);
    expect((await enBs(800)).estado).toBe(409);
    expect(await p.saldo()).toBe(1_300);
  });
});
