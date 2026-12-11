import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, conductorListoVe, escenarioVe, pedirMotoVe } from './pruebas/motoVe';
import { apartarFundador, cerrarFundador, nombrarBronce } from './fundador';
import { saldoDeCliente } from './saldoCliente';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia) — Venezuela (la pieza sirve a
 * cualquier zona; aquí, Caracas de pruebas). «Tu primera carrera va por Divoox»: Divoox NO pone dinero.
 * El conductor apuntado invita la primera carrera de un cliente nuevo hasta 2 US$; el cliente paga en
 * mano solo lo que pase; nada se acredita a nadie; Divoox no cobra comisión sobre la parte invitada.
 * Por la API, como las apps.
 */
type E = Awaited<ReturnType<typeof escenarioVe>>;

async function ciudad(p: { topeClientes?: number; topeDiario?: number } = {}) {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  const r = await e.m.llamar(
    'PUT',
    `/datos/admin/fundador/zonas/${CCS.id}`,
    {
      activa: true,
      topeClientes: p.topeClientes ?? 500,
      topeDiario: p.topeDiario ?? 6,
      montoMax: 200,
      motivo: 'Lanzamiento de la ciudad',
    },
    e.admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  return e;
}

/** Un cliente NUEVO de la ciudad, con su celular confirmado (como al registrarse con el código). */
async function clienteNuevo(e: E) {
  const c = await e.m.cuenta('cliente', 'Pasajero nuevo');
  await e.m.DB.prepare(
    "UPDATE usuarios SET telefono = ?, telefono_verificado_en = datetime('now'), zona_id = ? WHERE id = ?",
  )
    .bind(`+58414${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`, CCS.id, c.id)
    .run();
  return c;
}

const apuntar = (c: Awaited<ReturnType<typeof conductorListoVe>>) =>
  c.yo('POST', '/datos/conductor/fundador/apuntarme', { acepto: true });

/** Hasta terminar, con el PIN del pasajero. */
async function viajeCompleto(
  e: E,
  c: Awaited<ReturnType<typeof conductorListoVe>>,
  id: string,
  token: string,
) {
  expect((await c.paso(id, 'aceptar')).estado).toBe(200);
  expect((await c.paso(id, 'llegue')).estado).toBe(200);
  const pin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, token)).datos.viaje.pin;
  expect((await c.paso(id, 'iniciar', { pin })).estado).toBe(200);
  // El recorrido real de la prueba (la medición de viaje real lo exige para dar puntos).
  await e.m.DB.prepare(
    `UPDATE viajes SET distancia_m_real = (SELECT distancia_m FROM cotizaciones_viaje q WHERE q.id = viajes.cotizacion_id),
            iniciado_en = datetime('now', '-15 minutes'), pasajero_cerca = 5
      WHERE operacion_id = ?`,
  )
    .bind(id)
    .run();
  const t = await c.paso(id, 'terminar');
  expect(t.estado, JSON.stringify(t.datos)).toBe(200);
  return t;
}

const prepagoDe = async (e: E, id: string) =>
  Number(
    (
      await e.m.DB.prepare(
        "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
      )
        .bind(id)
        .first<{ s: number }>()
    )?.s ?? 0,
  );

/** Pide un viaje de Moto como un cliente dado (pedirMotoVe usa el cliente del escenario). */
async function pedirComo(e: E, cliente: { token: string; id: string }) {
  return pedirMotoVe({ ...e, cliente }, 'efectivo');
}

describe('C-PROMO-CONDUCTOR-FUNDADOR: la primera carrera la invita el conductor, Divoox no pone dinero', () => {
  it('el cliente ve «Tu primera carrera va por Divoox», paga solo lo que pasa de 2 $ y nada se acredita a nadie', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    expect((await apuntar(c)).estado).toBe(200);
    const cli = await clienteNuevo(e);
    const v = await pedirComo(e, cli);
    expect(v.cotizacion.regalo?.nombreEs).toBe(
      'Tu primera carrera va por Divoox · hasta 2 dólares',
    );
    expect(v.cotizacion.regalo?.monto).toBe(Math.min(v.total, 200));
    const antes = await prepagoDe(e, c.rep.id);
    const t = await viajeCompleto(e, c, v.id, cli.token);
    const enMano = Math.max(0, v.total - 200);
    // C-SIN-VUELTO: lo que sobra del tope desaparece; el cliente paga en mano solo lo que pasa de 2 $.
    expect(t.datos.cobrar_en_mano ?? t.datos.cobrarEnMano).toBe(enMano);
    // C-SIN-SALDO: ni el cliente ni el conductor reciben nada de Divoox.
    expect(await saldoDeCliente(e.m.DB, cli.id)).toBe(0);
    const usos = await e.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM usos_cupon_divoox WHERE operacion_id = ?',
    )
      .bind(v.id)
      .first<{ n: number }>();
    expect(Number(usos?.n)).toBe(0);
    const credito = await e.m.DB.prepare(
      // Nada positivo a nombre del cliente ni del conductor (la comisión de Divoox va a su bolsillo).
      "SELECT COUNT(*) AS n FROM libro WHERE referencia LIKE ? AND monto > 0 AND bolsillo NOT IN ('reservado', 'comisiones')",
    )
      .bind(`%${v.id}%`)
      .first<{ n: number }>();
    const filas = await e.m.DB.prepare(
      'SELECT cuenta_id = ? AS es_conductor, bolsillo, monto, concepto, referencia FROM libro WHERE referencia LIKE ?',
    )
      .bind(c.rep.id, `%${v.id}%`)
      .all();
    expect(Number(credito?.n), JSON.stringify(filas.results)).toBe(0);
    // Sin comisión sobre la parte invitada: con un viaje de hasta 2 $ el prepago no se toca.
    const cobrado = antes - (await prepagoDe(e, c.rep.id));
    // La comisión (10 % en Venezuela) solo sobre lo que el cliente paga en mano.
    expect(cobrado).toBe(Math.round(enMano * 0.1));
    // 100 puntos y el título «Conductor Fundador · Inicio» que ve el cliente.
    const yo = (await c.yo('GET', '/datos/conductor/fundador')).datos.fundador;
    expect(yo).toMatchObject({ apuntado: true, puntos: 100, carreras: 1, nivel: 'inicio' });
    const fila = await e.m.DB.prepare(
      'SELECT estado, cubre FROM fundador_viajes WHERE operacion_id = ?',
    )
      .bind(v.id)
      .first<{ estado: string; cubre: number }>();
    expect(fila).toEqual({ estado: 'terminado', cubre: Math.min(v.total, 200) });
  });

  it('una sola carrera invitada por cliente: la segunda se paga completa', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    await apuntar(c);
    const cli = await clienteNuevo(e);
    await viajeCompleto(e, c, (await pedirComo(e, cli)).id, cli.token);
    const otra = await pedirComo(e, cli);
    expect(otra.cotizacion.regalo ?? null).toBeNull();
  });

  it('a un conductor NO apuntado nunca le llega una carrera invitada', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    const cli = await clienteNuevo(e);
    const v = await pedirComo(e, cli);
    const oferta = await e.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?',
    )
      .bind(v.id, c.rep.id)
      .first<{ n: number }>();
    expect(Number(oferta?.n)).toBe(0);
    expect((await c.paso(v.id, 'aceptar')).estado).toBe(409);
    // Y aunque la oferta le hubiera quedado a su nombre, aceptar la frena.
    await e.m.DB.prepare(
      "INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado) VALUES (?, ?, ?, 'ofrecida')",
    )
      .bind(v.id, c.rep.id, c.vehiculo)
      .run()
      .catch(() => undefined);
    expect((await c.paso(v.id, 'aceptar')).estado).toBe(409);
  });

  it('tope del día por conductor: pasado el tope, no se le ofrecen más carreras invitadas', async () => {
    const e = await ciudad({ topeDiario: 1 });
    const c = await conductorListoVe(e, 1000);
    await apuntar(c);
    const uno = await clienteNuevo(e);
    await viajeCompleto(e, c, (await pedirComo(e, uno)).id, uno.token);
    const dos = await clienteNuevo(e);
    const v = await pedirComo(e, dos);
    expect(v.cotizacion.regalo?.codigo).toBe('DIVOOX-PRIMERA');
    expect((await c.paso(v.id, 'aceptar')).estado).toBe(409);
  });

  it('tope de clientes de la ciudad: al llenarse, el siguiente cliente nuevo ya no entra', async () => {
    const e = await ciudad({ topeClientes: 2 });
    const ctx = { zonaId: CCS.id, servicio: 'moto', moneda: 'USD', total: 300 };
    const tomados = [];
    for (let i = 0; i < 3; i++) {
      const cli = await clienteNuevo(e);
      tomados.push(
        await apartarFundador(e.m.DB, { ...ctx, clienteId: cli.id, operacionId: `op-tope-${i}` }),
      );
    }
    expect(tomados.map((x) => x?.monto ?? null)).toEqual([200, 200, null]);
    const r = await e.m.llamar('GET', '/datos/admin/fundador', undefined, e.admin.token);
    expect(r.datos.zonas[0]).toMatchObject({ clientes: 2, lleno: true });
  });

  it('la tarjeta del inicio sale al cliente nuevo (hasta 2 $) y desaparece después de su carrera', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    await apuntar(c);
    const cli = await clienteNuevo(e);
    const ver = async () =>
      (await e.m.llamar('GET', '/datos/cliente/primera-carrera', undefined, cli.token)).datos
        .primeraCarrera;
    expect(await ver()).toEqual({ montoMax: 200, moneda: 'USD' });
    await viajeCompleto(e, c, (await pedirComo(e, cli)).id, cli.token);
    expect(await ver()).toBeNull();
    // El conductor no ve la tarjeta del cliente.
    const r = await c.yo('GET', '/datos/cliente/primera-carrera');
    expect(r.datos.primeraCarrera).toBeNull();
  });

  it('el cliente que ya existía antes del encendido no entra', async () => {
    const e = await ciudad();
    await e.m.DB.prepare(
      "UPDATE usuarios SET telefono = '+584140000001', telefono_verificado_en = datetime('now'), creado_en = datetime('now', '-1 day') WHERE id = ?",
    )
      .bind(e.cliente.id)
      .run();
    const v = await pedirMotoVe(e, 'efectivo');
    expect(v.cotizacion.regalo ?? null).toBeNull();
  });

  it('nunca hay vuelto: un viaje de 1,35 $ queda cubierto en 1,35 $ (lo demás desaparece)', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    await apuntar(c);
    const cli = await clienteNuevo(e);
    const v = await pedirComo(e, cli);
    await c.paso(v.id, 'aceptar');
    const r = await cerrarFundador(e.m.DB, v.id, { totalFinal: 135, real: true });
    expect(r?.cubre).toBe(135);
  });

  it('Conductor Fundador Bronce: 15 días sin cobro una sola vez, aunque lo nombren dos veces', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    await e.m.DB.prepare("UPDATE usuarios SET telefono = '+584145550199' WHERE id = ?")
      .bind(c.rep.id)
      .run();
    const nombra = (motivo: string) =>
      e.m.llamar(
        'POST',
        '/datos/admin/fundador/bronce',
        { telefono: '0414-555-0199', zonaId: CCS.id, motivo },
        e.admin.token,
      );
    const r1 = await nombra('Premio del Gerente de Zona');
    expect(r1.estado, JSON.stringify(r1.datos)).toBe(200);
    expect(r1.datos.nombrado.diasNuevos).toBe(true);
    const hasta = r1.datos.nombrado.sinCobroHasta as string;
    const dias = (Date.parse(`${hasta}Z`) - Date.now()) / 86_400_000;
    expect(dias).toBeGreaterThan(14.9);
    expect(dias).toBeLessThan(15.1);
    // Se le acabaron (como si hubieran pasado los 15 días) y lo vuelven a nombrar: no hay días nuevos.
    await e.m.DB.prepare(
      "UPDATE fundador_conductores SET sin_cobro_desde = datetime('now', '-20 days'), sin_cobro_hasta = datetime('now', '-5 days') WHERE conductor_id = ?",
    )
      .bind(c.rep.id)
      .run();
    const r2 = await nombrarBronce(e.m.DB, {
      telefono: '+58 414 555 0199',
      zonaId: CCS.id,
      autorId: e.admin.id,
      motivo: 'Otra vez',
    });
    expect(r2.diasNuevos).toBe(false);
    const yo = (await c.yo('GET', '/datos/conductor/fundador')).datos.fundador;
    expect(yo).toMatchObject({ nivel: 'bronce', sinCobroHasta: null, apuntado: false });
  });

  it('en sus días sin cobro, Divoox no le cobra la comisión (ni con el prepago en cero)', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    await e.m.DB.prepare(
      `INSERT INTO fundador_conductores (conductor_id, zona_id, bronce_en, sin_cobro_desde, sin_cobro_hasta)
       VALUES (?, ?, datetime('now'), datetime('now', '-1 minute'), datetime('now', '+15 days'))`,
    )
      .bind(c.rep.id, CCS.id)
      .run();
    const antes = await prepagoDe(e, c.rep.id);
    await viajeCompleto(e, c, (await pedirMotoVe(e, 'efectivo')).id, e.cliente.token);
    expect(await prepagoDe(e, c.rep.id)).toBe(antes);
  });

  it('el perfil que ve el cliente muestra «Conductor Fundador · Inicio» con su chulito', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    await apuntar(c);
    const cli = await clienteNuevo(e);
    await viajeCompleto(e, c, (await pedirComo(e, cli)).id, cli.token);
    const otro = await pedirMotoVe(e, 'efectivo');
    expect((await c.paso(otro.id, 'aceptar')).estado).toBe(200);
    const p = await e.m.llamar(
      'GET',
      `/datos/viajes/${otro.id}/conductor/perfil`,
      undefined,
      e.cliente.token,
    );
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);
    expect(p.datos.perfil.fundador).toBe('inicio');
  });

  it('solo el dueño enciende la ciudad o nombra un Bronce, y con motivo', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    // Otra cuenta del equipo, que no es el dueño.
    await e.m.DB.prepare("UPDATE usuarios SET rol = 'admin' WHERE id = ?").bind(e.cliente.id).run();
    const otro = e.cliente;
    const r = await e.m.llamar(
      'PUT',
      `/datos/admin/fundador/zonas/${CCS.id}`,
      { activa: true, motivo: 'Lanzamiento' },
      otro.token,
    );
    expect(r.estado).toBe(403);
    const sinMotivo = await e.m.llamar(
      'PUT',
      `/datos/admin/fundador/zonas/${CCS.id}`,
      { activa: true },
      e.admin.token,
    );
    expect(sinMotivo.estado).toBe(422);
  });
});
