import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, conductorListoVe, escenarioVe, pedirMotoVe } from './pruebas/motoVe';
import { barrerFundador, cerrarFundador, nombrarBronce } from './fundador';
import { saldoDeCliente } from './saldoCliente';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia) — Venezuela (la pieza sirve a
 * cualquier zona; aquí, Caracas de pruebas). «El Aguinaldo Divoox»: Divoox NO pone dinero. Un
 * Conductor Fundador (100 cupos) invita la primera carrera de cada cliente nuevo hasta 2 US$ (los
 * clientes no tienen tope); el cliente paga en mano solo lo que pase; nada se acredita a nadie; sin
 * comisión sobre la parte invitada. 20 invitadas por conductor y sube a Bronce (15 días sin cobro).
 * Por la API, como las apps.
 */
type E = Awaited<ReturnType<typeof escenarioVe>>;

async function ciudad(
  p: { topeConductores?: number; carrerasMax?: number; topeDiario?: number } = {},
) {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  const r = await e.m.llamar(
    'PUT',
    `/datos/admin/fundador/zonas/${CCS.id}`,
    {
      activa: true,
      topeConductores: p.topeConductores ?? 100,
      carrerasMax: p.carrerasMax ?? 20,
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

type C = Awaited<ReturnType<typeof conductorListoVe>>;

/** El equipo saca (o vuelve a incluir) a un conductor del programa desde el panel, con motivo. */
const panelConductor = (e: E, c: C, accion: 'sacar' | 'incluir', motivo: string) =>
  e.m.llamar(
    'POST',
    `/datos/admin/fundador/conductores/${c.rep.id}/${accion}`,
    { motivo },
    e.admin.token,
  );
const sacar = (e: E, c: C) => panelConductor(e, c, 'sacar', 'Lo pidió por su Gerente de Zona');

const estadoDe = async (c: C) => (await c.yo('GET', '/datos/conductor/fundador')).datos.fundador;

/** A quién se le ofreció el viaje. */
const ofrecidoA = async (e: E, id: string) =>
  (
    await e.m.DB.prepare('SELECT conductor_id FROM ofertas_operacion WHERE operacion_id = ?')
      .bind(id)
      .all<{ conductor_id: string }>()
  ).results.map((r) => r.conductor_id);

const tarjeta = async (e: E, token: string) =>
  (await e.m.llamar('GET', '/datos/cliente/primera-carrera', undefined, token)).datos
    .primeraCarrera;

/** Hasta terminar, con el PIN del pasajero. */
async function viajeCompleto(
  e: E,
  c: Awaited<ReturnType<typeof conductorListoVe>>,
  id: string,
  token: string,
) {
  expect((await c.paso(id, 'aceptar')).estado).toBe(200);
  return terminarAceptado(e, c, id, token);
}

/** De «llegué» a terminar un viaje ya aceptado, con el PIN del pasajero. */
async function terminarAceptado(e: E, c: C, id: string, token: string) {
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

describe('C-PROMO-CONDUCTOR-FUNDADOR: El Aguinaldo Divoox, la primera carrera la invita el conductor', () => {
  it('el cliente ve «El Aguinaldo Divoox», paga solo lo que pasa de 2 $ y nada se acredita a nadie', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    // Participa por defecto: nadie lo apuntó.
    expect(await estadoDe(c)).toMatchObject({ apuntado: true, activa: true, nivel: 'ninguno' });
    // Las apps viejas todavía tocan «Acepto y me apunto»: responde bien y no escribe nada.
    const viejo = await c.yo('POST', '/datos/conductor/fundador/apuntarme', { acepto: true });
    expect(viejo.estado).toBe(200);
    expect(
      await e.m.DB.prepare('SELECT 1 FROM fundador_conductores WHERE conductor_id = ?')
        .bind(c.rep.id)
        .first(),
    ).toBeNull();
    const cli = await clienteNuevo(e);
    const v = await pedirComo(e, cli);
    expect(v.cotizacion.regalo?.nombreEs).toBe(
      'El Aguinaldo Divoox · tu primera carrera, hasta 2 dólares',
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
    const cli = await clienteNuevo(e);
    await viajeCompleto(e, c, (await pedirComo(e, cli)).id, cli.token);
    const otra = await pedirComo(e, cli);
    expect(otra.cotizacion.regalo ?? null).toBeNull();
  });

  it('sin un Conductor Fundador libre cerca, la invitación espera (no se pierde) y el viaje va normal', async () => {
    const e = await ciudad();
    // Un conductor cerca, pero sacado del programa (lo pidió por su Gerente de Zona).
    const b = await conductorListoVe(e, 1000, 'Libre Normal');
    expect((await sacar(e, b)).estado).toBe(200);
    const cli = await clienteNuevo(e);
    const v = await pedirComo(e, cli);
    expect(v.cotizacion.regalo ?? null).toBeNull();
    expect(v.cotizacion.primeraCarreraEspera).toBe(true);
    const fila = await e.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM fundador_viajes WHERE cliente_id = ?',
    )
      .bind(cli.id)
      .first<{ n: number }>();
    expect(Number(fila?.n)).toBe(0);
    // La invitación sigue ahí para la próxima.
    expect(await tarjeta(e, cli.token)).toMatchObject({ estado: 'viva', montoMax: 200 });
    // El viaje normal sí le llega al conductor sacado.
    expect(await ofrecidoA(e, v.id)).toContain(b.rep.id);
  });

  it('a un conductor sacado nunca le llega una carrera invitada: va solo al que participa', async () => {
    const e = await ciudad();
    const a = await conductorListoVe(e, 1000, 'Fundador Uno');
    const b = await conductorListoVe(e, 1000, 'Libre Normal');
    expect((await sacar(e, b)).estado).toBe(200);
    const cli = await clienteNuevo(e);
    const v = await pedirComo(e, cli);
    expect(v.cotizacion.regalo?.codigo).toBe('DIVOOX-PRIMERA');
    expect(await ofrecidoA(e, v.id)).toEqual([a.rep.id]);
    expect((await b.paso(v.id, 'aceptar')).estado).toBe(409);
    // Y aunque la oferta le hubiera quedado a su nombre, aceptar la frena.
    await e.m.DB.prepare(
      "INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado) VALUES (?, ?, ?, 'ofrecida')",
    )
      .bind(v.id, b.rep.id, b.vehiculo)
      .run()
      .catch(() => undefined);
    expect((await b.paso(v.id, 'aceptar')).estado).toBe(409);
  });

  it('tope del día por conductor: pasado el tope, la invitada del siguiente cliente espera', async () => {
    const e = await ciudad({ topeDiario: 1 });
    const c = await conductorListoVe(e, 1000);
    const uno = await clienteNuevo(e);
    await viajeCompleto(e, c, (await pedirComo(e, uno)).id, uno.token);
    const dos = await clienteNuevo(e);
    const v = await pedirComo(e, dos);
    expect(v.cotizacion.regalo ?? null).toBeNull();
    expect(v.cotizacion.primeraCarreraEspera).toBe(true);
  });

  it('todos participan por defecto: el aprobado después entra solo; sin aprobación vigente o con la cuenta apagada, no', async () => {
    const e = await ciudad();
    // Se aprueba DESPUÉS del encendido y nadie lo apunta: ya participa.
    const a = await conductorListoVe(e, 1000, 'Aprobado Después');
    expect(await estadoDe(a)).toMatchObject({ apuntado: true, sacado: false });
    const uno = await clienteNuevo(e);
    const v = await pedirComo(e, uno);
    expect(v.cotizacion.regalo?.codigo).toBe('DIVOOX-PRIMERA');
    expect(await ofrecidoA(e, v.id)).toEqual([a.rep.id]);
    // Con su Moto suspendida ya no participa (y su app no muestra el programa).
    await e.m.DB.prepare(
      "UPDATE habilitaciones SET estado = 'suspendida' WHERE conductor_id = ? AND servicio_id = 'moto'",
    )
      .bind(a.rep.id)
      .run();
    expect(await estadoDe(a)).toBeNull();
    const dos = await clienteNuevo(e);
    expect((await pedirComo(e, dos)).cotizacion.primeraCarreraEspera).toBe(true);
    // Aprobado otra vez pero con la cuenta apagada por el equipo: tampoco.
    await e.m.DB.prepare(
      "UPDATE habilitaciones SET estado = 'aprobada' WHERE conductor_id = ? AND servicio_id = 'moto'",
    )
      .bind(a.rep.id)
      .run();
    await e.m.DB.prepare('UPDATE usuarios SET activo = 0 WHERE id = ?').bind(a.rep.id).run();
    const tres = await clienteNuevo(e);
    expect((await pedirComo(e, tres)).cotizacion.primeraCarreraEspera).toBe(true);
  });

  it('la salida es solo por administración: el equipo lo saca con motivo, queda quién y cuándo, y no recibe invitadas', async () => {
    const e = await ciudad();
    const a = await conductorListoVe(e, 1000, 'No Quiere');
    // El conductor no tiene cómo salirse solo.
    expect((await a.yo('POST', '/datos/conductor/fundador/salirme', {})).estado).toBe(404);
    // Sin motivo, el equipo no lo puede sacar.
    expect((await panelConductor(e, a, 'sacar', '')).estado).toBe(422);
    const r = await sacar(e, a);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const fila = r.datos.conductores.find(
      (x: { conductorId: string }) => x.conductorId === a.rep.id,
    );
    expect(fila).toMatchObject({
      participa: false,
      sacadoMotivo: 'Lo pidió por su Gerente de Zona',
      sacadoPor: expect.any(String),
    });
    expect(fila.sacadoEn).toMatch(/^\d{4}-\d{2}-\d{2} /);
    expect(r.datos.zonas[0]).toMatchObject({ participantes: 0, sacados: 1 });
    const auditoria = await e.m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'fundador_sacar' AND objeto = ?",
    )
      .bind(`usuarios:${a.rep.id}`)
      .first<{ actor_id: string }>();
    expect(auditoria?.actor_id).toBe(e.admin.id);
    // Sacado: su app ya no muestra el programa y la invitada del cliente espera.
    expect(await estadoDe(a)).toBeNull();
    const cli = await clienteNuevo(e);
    const v = await pedirComo(e, cli);
    expect(v.cotizacion.regalo ?? null).toBeNull();
    expect(v.cotizacion.primeraCarreraEspera).toBe(true);
    // Si fue un error, el equipo lo vuelve a incluir (también queda en la auditoría).
    expect((await panelConductor(e, a, 'incluir', 'Se equivocó de conductor')).estado).toBe(200);
    expect(await estadoDe(a)).toMatchObject({ apuntado: true, sacado: false });
    const otro = await clienteNuevo(e);
    expect((await pedirComo(e, otro)).cotizacion.regalo?.codigo).toBe('DIVOOX-PRIMERA');
  });

  it('100 premios Bronce: los primeros que completan; con el techo entregado nadie más sube y la promoción termina', async () => {
    const e = await ciudad({ topeConductores: 1, carrerasMax: 1 });
    const a = await conductorListoVe(e, 1000, 'Primero Premio');
    const b = await conductorListoVe(e, 1000, 'Segundo Premio');
    for (const c of [a, b])
      expect(await estadoDe(c)).toMatchObject({ apuntado: true, premiosTope: 1, premiosLibres: 1 });
    // El nombrado Bronce a mano no gasta premio.
    const n = await conductorListoVe(e, 1000, 'Nombrado Mano');
    await e.m.DB.prepare("UPDATE usuarios SET telefono = '+584145550177' WHERE id = ?")
      .bind(n.rep.id)
      .run();
    await nombrarBronce(e.m.DB, {
      telefono: '04145550177',
      zonaId: CCS.id,
      autorId: e.admin.id,
      motivo: 'Premio del Gerente de Zona',
    });
    expect(await estadoDe(a)).toMatchObject({ premiosLibres: 1 });
    // El nombrado sale del reparto para esta prueba (así las dos invitadas van a A y a B).
    expect((await sacar(e, n)).estado).toBe(200);
    // Los clientes no tienen tope.
    for (let i = 0; i < 3; i++) {
      const cli = await clienteNuevo(e);
      expect(await tarjeta(e, cli.token)).toMatchObject({ estado: 'viva' });
    }
    // Dos invitadas a la vez: una a cada conductor.
    const uno = await clienteNuevo(e);
    const v1 = await pedirComo(e, uno);
    const [q1] = await ofrecidoA(e, v1.id);
    const primero = q1 === a.rep.id ? a : b;
    const segundo = primero === a ? b : a;
    expect((await primero.paso(v1.id, 'aceptar')).estado).toBe(200);
    const dos = await clienteNuevo(e);
    const v2 = await pedirComo(e, dos);
    expect(v2.cotizacion.regalo?.codigo).toBe('DIVOOX-PRIMERA');
    expect(await ofrecidoA(e, v2.id)).toEqual([segundo.rep.id]);
    expect((await segundo.paso(v2.id, 'aceptar')).estado).toBe(200);
    // El primero en completar gana el único premio; la promoción termina sola.
    await terminarAceptado(e, primero, v1.id, uno.token);
    expect(await estadoDe(primero)).toMatchObject({ nivel: 'bronce', activa: false });
    // El segundo completa después: conserva su título y sus puntos, pero ya no hay premio.
    await terminarAceptado(e, segundo, v2.id, dos.token);
    expect(await estadoDe(segundo)).toMatchObject({
      nivel: 'inicio',
      carreras: 1,
      puntos: 100,
      sinCobroHasta: null,
    });
    const r = await e.m.llamar('GET', '/datos/admin/fundador', undefined, e.admin.token);
    expect(r.datos.zonas[0]).toMatchObject({
      topeConductores: 1,
      premiados: 1,
      premiosCompletos: true,
      bronce: 2,
      sacados: 1,
      activa: false,
    });
  });

  it('al completar sus 20 sube a Bronce con 15 días sin cobro y, con el último premio, la promoción termina sola', async () => {
    const e = await ciudad({ topeConductores: 1, carrerasMax: 2 });
    const c = await conductorListoVe(e, 1000);
    for (let i = 0; i < 2; i++) {
      const cli = await clienteNuevo(e);
      const v = await pedirComo(e, cli);
      expect(v.cotizacion.regalo?.codigo).toBe('DIVOOX-PRIMERA');
      await viajeCompleto(e, c, v.id, cli.token);
    }
    const yo = (await c.yo('GET', '/datos/conductor/fundador')).datos.fundador;
    expect(yo).toMatchObject({ nivel: 'bronce', carreras: 2, puntos: 200, activa: false });
    const dias = (Date.parse(`${yo.sinCobroHasta}Z`) - Date.now()) / 86_400_000;
    expect(dias).toBeGreaterThan(14.9);
    // Terminó: el cliente nuevo ya no tiene invitación y ve «Promoción terminada».
    const tarde = await clienteNuevo(e);
    expect(await tarjeta(e, tarde.token)).toMatchObject({ estado: 'terminada' });
    expect((await pedirComo(e, tarde)).cotizacion.regalo ?? null).toBeNull();
    // Y no se vuelve a encender.
    const otra = await e.m.llamar(
      'PUT',
      `/datos/admin/fundador/zonas/${CCS.id}`,
      { activa: true, motivo: 'Encender otra vez' },
      e.admin.token,
    );
    expect(otra.estado).toBe(409);
  });

  it('quien completó sus 20 ya no recibe invitadas, aunque la promoción siga viva', async () => {
    const e = await ciudad({ topeConductores: 5, carrerasMax: 1 });
    const c = await conductorListoVe(e, 1000);
    const uno = await clienteNuevo(e);
    await viajeCompleto(e, c, (await pedirComo(e, uno)).id, uno.token);
    const dos = await clienteNuevo(e);
    const v = await pedirComo(e, dos);
    expect(v.cotizacion.regalo ?? null).toBeNull();
    expect(v.cotizacion.primeraCarreraEspera).toBe(true);
    expect(await tarjeta(e, dos.token)).toMatchObject({ estado: 'viva' });
  });

  it('radio ajustable: un Conductor Fundador a 20 km no sirve con 9 km, sí con 30 km', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    // Lo llevamos unos 20 km al norte de la recogida (0,18 grados de latitud).
    await e.m.DB.prepare('UPDATE repartidores SET lat = lat + 0.18 WHERE usuario_id = ?')
      .bind(c.rep.id)
      .run();
    const cli = await clienteNuevo(e);
    const lejos = await pedirComo(e, cli);
    expect(lejos.cotizacion.regalo ?? null).toBeNull();
    expect(lejos.cotizacion.primeraCarreraEspera).toBe(true);
    const r = await e.m.llamar(
      'PUT',
      `/datos/admin/fundador/zonas/${CCS.id}`,
      { activa: true, radioKm: 30, motivo: 'Ciudad grande, más radio' },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.zonas[0].radioKm).toBe(30);
    const otro = await clienteNuevo(e);
    expect((await pedirComo(e, otro)).cotizacion.regalo?.codigo).toBe('DIVOOX-PRIMERA');
  });

  it('fecha tope de respaldo: al pasar, la promoción termina y las invitaciones sin usar desaparecen', async () => {
    const e = await ciudad();
    const z = await e.m.DB.prepare(
      "SELECT vence_en, datetime('now', '+30 days') AS treinta FROM fundador_zonas WHERE zona_id = ?",
    )
      .bind(CCS.id)
      .first<{ vence_en: string; treinta: string }>();
    // Nace a 30 días del encendido.
    expect(z?.vence_en.slice(0, 13)).toBe(z?.treinta.slice(0, 13));
    const cli = await clienteNuevo(e);
    expect(await tarjeta(e, cli.token)).toMatchObject({ estado: 'viva' });
    await e.m.DB.prepare(
      "UPDATE fundador_zonas SET vence_en = datetime('now', '-1 minute') WHERE zona_id = ?",
    )
      .bind(CCS.id)
      .run();
    await barrerFundador(e.m.DB);
    expect(await tarjeta(e, cli.token)).toMatchObject({ estado: 'terminada' });
  });

  it('reparto: entre los Fundadores cercanos va primero al que le faltan menos para las 20', async () => {
    const e = await ciudad();
    const a = await conductorListoVe(e, 1000, 'Adelantado Uno');
    const uno = await clienteNuevo(e);
    await viajeCompleto(e, a, (await pedirComo(e, uno)).id, uno.token);
    // Un segundo participante con 0 carreras, igual de cerca: no gana el reparto.
    await conductorListoVe(e, 1000, 'Recién Llegado');
    const dos = await clienteNuevo(e);
    const v = await pedirComo(e, dos);
    expect(await ofrecidoA(e, v.id)).toEqual([a.rep.id]);
  });

  it('la tarjeta del inicio sale al cliente nuevo (hasta 2 $) y desaparece después de su carrera', async () => {
    const e = await ciudad();
    const c = await conductorListoVe(e, 1000);
    const cli = await clienteNuevo(e);
    const ver = () => tarjeta(e, cli.token);
    expect(await ver()).toEqual({ estado: 'viva', montoMax: 200, moneda: 'USD' });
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
    // Nombrado a mano y aprobado en Moto: también participa (todos por defecto).
    expect(yo).toMatchObject({ nivel: 'bronce', sinCobroHasta: null, apuntado: true });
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
