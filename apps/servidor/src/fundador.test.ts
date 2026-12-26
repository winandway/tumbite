import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, conductorListoVe, escenarioVe, pedirMotoVe } from './pruebas/motoVe';
import { barrerFundador, cerrarFundador, nombrarBronce } from './fundador';
import { saldoDeCliente } from './saldoCliente';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia) — Venezuela (la pieza sirve a
 * cualquier zona; aquí, Caracas de pruebas). «El Aguinaldo Divoox»: Divoox NO pone dinero. Un
 * Conductor Fundador (el que aceptó la invitación en Driver) invita la primera carrera de cada cliente nuevo hasta 2 US$ (los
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

/** Acepta en Driver con su chulito «Quiero ser Conductor Fundador». */
const aceptar = (c: C) => c.yo('POST', '/datos/conductor/fundador/apuntarme', { acepto: true });

/** Un conductor aprobado en Moto que ACEPTÓ el programa (solo estos reciben invitadas). */
async function fundadorListo(e: E, saldo: number, nombre?: string) {
  const c = await conductorListoVe(e, saldo, nombre);
  const r = await aceptar(c);
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  return c;
}

/** El equipo abre la invitación a los conductores de la zona (sin encender para clientes). */
const convocar = (e: E, motivo = 'Invitar a los conductores antes del lanzamiento') =>
  e.m.llamar('POST', `/datos/admin/fundador/zonas/${CCS.id}/convocar`, { motivo }, e.admin.token);

const panel = async (e: E) =>
  (await e.m.llamar('GET', '/datos/admin/fundador', undefined, e.admin.token)).datos;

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
    const c = await fundadorListo(e, 1000);
    expect(await estadoDe(c)).toMatchObject({ apuntado: true, activa: true, nivel: 'ninguno' });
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
    const c = await fundadorListo(e, 1000);
    const cli = await clienteNuevo(e);
    await viajeCompleto(e, c, (await pedirComo(e, cli)).id, cli.token);
    const otra = await pedirComo(e, cli);
    expect(otra.cotizacion.regalo ?? null).toBeNull();
  });

  it('sin un Conductor Fundador libre cerca, la invitación espera (no se pierde) y el viaje va normal', async () => {
    const e = await ciudad();
    // Un conductor cerca, aprobado, pero que no aceptó el programa.
    const b = await conductorListoVe(e, 1000, 'Libre Normal');
    expect(await estadoDe(b)).toMatchObject({ apuntado: false, invitacion: true });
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
    // El viaje normal sí le llega al conductor que no aceptó.
    expect(await ofrecidoA(e, v.id)).toContain(b.rep.id);
  });

  it('a un conductor sacado nunca le llega una carrera invitada: va solo al que participa', async () => {
    const e = await ciudad();
    const a = await fundadorListo(e, 1000, 'Fundador Uno');
    const b = await fundadorListo(e, 1000, 'Libre Normal');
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
    const c = await fundadorListo(e, 1000);
    const uno = await clienteNuevo(e);
    await viajeCompleto(e, c, (await pedirComo(e, uno)).id, uno.token);
    const dos = await clienteNuevo(e);
    const v = await pedirComo(e, dos);
    expect(v.cotizacion.regalo ?? null).toBeNull();
    expect(v.cotizacion.primeraCarreraEspera).toBe(true);
  });

  it('solo participa quien acepta con su chulito; «Ahora no» deja la invitación abierta y sin aprobación vigente no entra', async () => {
    const e = await ciudad();
    const a = await conductorListoVe(e, 1000, 'Lo Piensa');
    // Driver le abre el aviso con la invitación; todavía no participa.
    expect(await estadoDe(a)).toMatchObject({
      abierta: true,
      invitacion: true,
      mostrarAviso: true,
      apuntado: false,
      respuesta: null,
    });
    // Sin Fundador, la invitación del cliente espera y el viaje va normal (también a este conductor).
    const uno = await clienteNuevo(e);
    const vUno = await pedirComo(e, uno);
    expect(vUno.cotizacion.primeraCarreraEspera).toBe(true);
    await viajeCompleto(e, a, vUno.id, uno.token);
    // Sin el chulito no se acepta.
    expect((await a.yo('POST', '/datos/conductor/fundador/apuntarme', {})).estado).toBe(400);
    // «Ahora no»: el aviso no se abre solo otra vez, pero la tarjeta le deja aceptar después.
    const no = await a.yo('POST', '/datos/conductor/fundador/ahora-no', {});
    expect(no.estado, JSON.stringify(no.datos)).toBe(200);
    expect(no.datos.fundador).toMatchObject({
      invitacion: true,
      mostrarAviso: false,
      respuesta: 'ahora_no',
    });
    const dos = await clienteNuevo(e);
    const vDos = await pedirComo(e, dos);
    expect(vDos.cotizacion.primeraCarreraEspera).toBe(true);
    await viajeCompleto(e, a, vDos.id, dos.token);
    // Cambia de idea y acepta: desde ahora participa, y ya no puede decir «Ahora no».
    const si = await aceptar(a);
    expect(si.estado).toBe(200);
    expect(si.datos.fundador).toMatchObject({ apuntado: true, respuesta: 'acepta' });
    expect((await a.yo('POST', '/datos/conductor/fundador/ahora-no', {})).estado).toBe(409);
    const tres = await clienteNuevo(e);
    const v = await pedirComo(e, tres);
    expect(v.cotizacion.regalo?.codigo).toBe('DIVOOX-PRIMERA');
    expect(await ofrecidoA(e, v.id)).toEqual([a.rep.id]);
    // Con su Moto suspendida ya no participa (y su app no muestra el programa).
    await e.m.DB.prepare(
      "UPDATE habilitaciones SET estado = 'suspendida' WHERE conductor_id = ? AND servicio_id = 'moto'",
    )
      .bind(a.rep.id)
      .run();
    expect(await estadoDe(a)).toBeNull();
    const cuatro = await clienteNuevo(e);
    expect((await pedirComo(e, cuatro)).cotizacion.primeraCarreraEspera).toBe(true);
    // Aprobado otra vez pero con la cuenta apagada por el equipo: tampoco.
    await e.m.DB.prepare(
      "UPDATE habilitaciones SET estado = 'aprobada' WHERE conductor_id = ? AND servicio_id = 'moto'",
    )
      .bind(a.rep.id)
      .run();
    await e.m.DB.prepare('UPDATE usuarios SET activo = 0 WHERE id = ?').bind(a.rep.id).run();
    const cinco = await clienteNuevo(e);
    expect((await pedirComo(e, cinco)).cotizacion.primeraCarreraEspera).toBe(true);
  });

  it('primero se invita a los conductores: avisados al celular, el contador cuenta y los clientes no ven nada hasta el encendido', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const a = await conductorListoVe(e, 1000, 'Acepta Rápido');
    const b = await conductorListoVe(e, 1000, 'Ahora No');
    const c = await conductorListoVe(e, 1000, 'Sin Responder');
    // Sin la invitación abierta, nadie ve nada.
    expect(await estadoDe(a)).toBeNull();
    expect((await aceptar(a)).estado).toBe(409);
    // Sin motivo no se abre.
    expect((await convocar(e, '')).estado).toBe(422);
    const r = await convocar(e);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.avisos).toEqual({ avisados: 3, quedan: 0 });
    // El aviso quedó en la campana de cada uno (y salió a su celular).
    const campana = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM avisos_enviados WHERE tipo = 'fundador_invitacion'",
    ).first<{ n: number }>();
    expect(Number(campana?.n)).toBe(3);
    // Tocar otra vez no avisa dos veces.
    expect((await convocar(e)).datos.avisos).toEqual({ avisados: 0, quedan: 0 });
    // Los conductores ya la ven; la promoción todavía no corre para clientes.
    expect(await estadoDe(a)).toMatchObject({ abierta: true, activa: false, mostrarAviso: true });
    for (const x of [a, b])
      expect((await x.yo('POST', '/datos/conductor/fundador/visto', {})).estado).toBe(200);
    // Ver dos veces no escribe otra vez.
    expect((await a.yo('POST', '/datos/conductor/fundador/visto', {})).estado).toBe(200);
    expect((await aceptar(a)).datos.fundador).toMatchObject({ apuntado: true, activa: false });
    expect((await b.yo('POST', '/datos/conductor/fundador/ahora-no', {})).estado).toBe(200);
    const cli = await clienteNuevo(e);
    expect(await tarjeta(e, cli.token)).toBeNull();
    const v = await pedirComo(e, cli);
    expect(v.cotizacion.regalo ?? null).toBeNull();
    expect(v.cotizacion.primeraCarreraEspera ?? false).toBe(false);
    // Ese viaje va normal, sin invitación, y se termina como cualquiera.
    const [quien] = await ofrecidoA(e, v.id);
    const conQuien = [a, b, c].find((x) => x.rep.id === quien);
    if (!conQuien) throw new Error(`el viaje se ofreció a otro: ${quien}`);
    await viajeCompleto(e, conQuien, v.id, cli.token);
    // El contador del panel, en vivo.
    expect((await panel(e)).zonas[0]).toMatchObject({
      convocadaEn: expect.any(String),
      activa: false,
      pueden: 3,
      avisados: 3,
      vieron: 2,
      participantes: 1,
      ahoraNo: 1,
      sinResponder: 1,
    });
    const filas = (await panel(e)).conductores as {
      conductorId: string;
      respuesta: string | null;
    }[];
    expect(filas.find((f) => f.conductorId === b.rep.id)?.respuesta).toBe('ahora_no');
    expect(filas.find((f) => f.conductorId === c.rep.id)?.respuesta).toBeNull();
    // Sacado el de «Ahora no», el contador nunca dice más avisados que los que pueden aceptar.
    expect((await sacar(e, b)).estado).toBe(200);
    expect((await panel(e)).zonas[0]).toMatchObject({
      pueden: 2,
      avisados: 2,
      vieron: 1,
      ahoraNo: 0,
      sinResponder: 1,
    });
    // Un conductor aprobado después: el botón avisa solo a él.
    await conductorListoVe(e, 1000, 'Llega Después');
    expect((await convocar(e)).datos.avisos).toEqual({ avisados: 1, quedan: 0 });
    // El dueño enciende para los clientes: los nuevos desde ahí tienen su invitación.
    const prender = await e.m.llamar(
      'PUT',
      `/datos/admin/fundador/zonas/${CCS.id}`,
      { activa: true, motivo: 'Lanzamiento con los conductores que aceptaron' },
      e.admin.token,
    );
    expect(prender.estado).toBe(200);
    const nuevo = await clienteNuevo(e);
    const v2 = await pedirComo(e, nuevo);
    expect(v2.cotizacion.regalo?.codigo).toBe('DIVOOX-PRIMERA');
    expect(await ofrecidoA(e, v2.id)).toEqual([a.rep.id]);
  });

  it('la salida es solo por administración: el equipo lo saca con motivo, queda quién y cuándo, y no recibe invitadas', async () => {
    const e = await ciudad();
    const a = await fundadorListo(e, 1000, 'No Quiere');
    // El conductor que aceptó no tiene cómo salirse solo.
    expect((await a.yo('POST', '/datos/conductor/fundador/salirme', {})).estado).toBe(404);
    expect((await a.yo('POST', '/datos/conductor/fundador/ahora-no', {})).estado).toBe(409);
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
    // Sacado: su app ya no muestra el programa, no puede volver a aceptar solo y la invitada espera.
    expect(await estadoDe(a)).toBeNull();
    expect((await aceptar(a)).estado).toBe(409);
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
    const a = await fundadorListo(e, 1000, 'Primero Premio');
    const b = await fundadorListo(e, 1000, 'Segundo Premio');
    for (const c of [a, b])
      expect(await estadoDe(c)).toMatchObject({ apuntado: true, premiosTope: 1, premiosLibres: 1 });
    // El nombrado Bronce a mano no gasta premio.
    // El nombrado a mano no aceptó el programa: no entra al reparto.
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
      sacados: 0,
      activa: false,
    });
  });

  it('al completar sus 20 sube a Bronce con 15 días sin cobro y, con el último premio, la promoción termina sola', async () => {
    const e = await ciudad({ topeConductores: 1, carrerasMax: 2 });
    const c = await fundadorListo(e, 1000);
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
    const c = await fundadorListo(e, 1000);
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
    const c = await fundadorListo(e, 1000);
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
    const a = await fundadorListo(e, 1000, 'Adelantado Uno');
    const uno = await clienteNuevo(e);
    await viajeCompleto(e, a, (await pedirComo(e, uno)).id, uno.token);
    // Un segundo participante con 0 carreras, igual de cerca: no gana el reparto.
    await fundadorListo(e, 1000, 'Recién Llegado');
    const dos = await clienteNuevo(e);
    const v = await pedirComo(e, dos);
    expect(await ofrecidoA(e, v.id)).toEqual([a.rep.id]);
  });

  it('la tarjeta del inicio sale al cliente nuevo (hasta 2 $) y desaparece después de su carrera', async () => {
    const e = await ciudad();
    const c = await fundadorListo(e, 1000);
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

  // C-DEUDA-TARJETA-NO-DESCUENTA: la invitación cubre la carrera, nunca una cancelación anterior del
  // pasajero. Esa deuda la paga él en mano; si la invitación la cubriera, la pondría el conductor.
  it('la invitación no cubre una deuda anterior del pasajero: cubre solo la carrera', async () => {
    const e = await ciudad();
    const c = await fundadorListo(e, 1000);
    const cli = await clienteNuevo(e);
    // Un viaje anterior cualquiera, ya terminado, del que cuelga la deuda del pasajero.
    const otroCliente = await clienteNuevo(e);
    const otro = await pedirComo(e, otroCliente);
    await viajeCompleto(e, c, otro.id, otroCliente.token);
    await e.m.DB.prepare(
      `INSERT INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda)
       SELECT 'deuda-vieja', ?, ?, 'cancelacion', 150, q.moneda
         FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE v.operacion_id = ?`,
    )
      .bind(cli.id, otro.id, otro.id)
      .run();
    const v = await pedirComo(e, cli);
    expect((await c.paso(v.id, 'aceptar')).estado).toBe(200);
    // Un tope alto, para que se vea qué cubre la invitación y no el tope.
    await e.m.DB.prepare('UPDATE fundador_viajes SET maximo = 100000 WHERE operacion_id = ?')
      .bind(v.id)
      .run();
    await terminarAceptado(e, c, v.id, cli.token);
    const f = await e.m.DB.prepare(
      `SELECT fv.cubre, v.total_final_centavos AS total,
              (SELECT COALESCE(SUM(monto), 0) FROM deudas_pasajero WHERE cobrada_en = v.operacion_id) AS deuda
         FROM fundador_viajes fv JOIN viajes v ON v.operacion_id = fv.operacion_id WHERE fv.operacion_id = ?`,
    )
      .bind(v.id)
      .first<{ cubre: number; total: number; deuda: number }>();
    expect(f?.deuda).toBe(150);
    expect(f?.cubre).toBe(Number(f?.total) - 150);
  });

  it('nunca hay vuelto: un viaje de 1,35 $ queda cubierto en 1,35 $ (lo demás desaparece)', async () => {
    const e = await ciudad();
    const c = await fundadorListo(e, 1000);
    const cli = await clienteNuevo(e);
    const v = await pedirComo(e, cli);
    await c.paso(v.id, 'aceptar');
    const r = await cerrarFundador(e.m.DB, v.id, { totalFinal: 135, real: true });
    expect(r?.cubre).toBe(135);
  });

  it('Conductor Fundador Bronce: 15 días sin cobro una sola vez, aunque lo nombren dos veces', async () => {
    const e = await ciudad();
    const c = await fundadorListo(e, 1000);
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
    // Nombrado a mano y además aceptó el programa: sigue participando.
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
    const c = await fundadorListo(e, 1000);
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
