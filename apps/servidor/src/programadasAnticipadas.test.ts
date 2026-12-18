import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AJUSTES_PROGRAMADAS_FABRICA,
  CIUDAD_PRUEBAS_VENEZUELA as CCS,
  idOfertaProgramada,
} from '@tumbite/compartido';
import type { Env } from './env';
import {
  ORIGEN_CCS,
  abrirCaracas,
  conductorListoVe,
  escenarioVe,
  type EscenarioVe,
} from './pruebas/motoVe';
import { activarViajesProgramados } from './rutas/viajesProgramados';
import { repartirOperaciones } from './operaciones';
import { TAREAS_RELOJ } from './rutas/operacion';
import {
  TAREA_PROGRAMADAS_ANTICIPADAS,
  ofrecerProgramadas,
  vigilarReservas,
} from './programadasAnticipadas';
import { olvidarAjustesProgramadas } from './programadasAjustes';
import { reservaDeViaje } from './finanzas/conductor';

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026, Richard; idea de Yuswaldo Silva) — todos los países, Moto y
 * Carro. La carrera programada se ofrece con tiempo, en tandas lentas; el primero que acepta se la
 * queda (con la comisión apartada); lo que nadie toma queda en la pestaña «Programadas»; el
 * conductor recibe recordatorios; si 15 minutos antes no está conectado, se reofrece y cuenta falta;
 * con varias faltas pierde el acceso; tope por día y sin choques; el cliente ve quién va.
 */
afterEach(() => vi.unstubAllGlobals());

const DESTINO = { lat: 10.4806, lng: -66.8406, direccion: 'Destino' };
const enMinutos = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
const envDe = (e: EscenarioVe) => ({ DB: e.m.DB, ...e.m.extra }) as unknown as Env;

/** Los avisos a los teléfonos (Expo) que salieron durante la prueba. */
function capturarAvisos() {
  const avisos: { to: string; title: string; body: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const cuerpo = JSON.parse(String(init?.body)) as {
        to: string;
        title: string;
        body: string;
      }[];
      avisos.push(...cuerpo);
      return new Response(JSON.stringify({ data: cuerpo.map(() => ({ status: 'ok' })) }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 200 });
  });
  return avisos;
}

async function escenario() {
  const avisos = capturarAvisos();
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  return { e, avisos };
}

/** El cliente reserva una Moto para dentro de `minutos`. */
async function reservar(e: EscenarioVe, minutos: number) {
  const cot = await e.m.llamar(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'moto', origen: ORIGEN_CCS, destino: DESTINO },
    e.cliente.token,
  );
  expect(cot.estado).toBe(201);
  const r = await e.m.llamar(
    'POST',
    '/datos/viajes',
    {
      cotizacionId: cot.datos.cotizacion.id,
      metodoPago: 'efectivo',
      programadoPara: enMinutos(minutos),
    },
    e.cliente.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return { id: r.datos.viaje.id as string, total: cot.datos.cotizacion.total as number };
}

async function telefono(e: EscenarioVe, usuarioId: string, token: string) {
  await e.m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, app, idioma) VALUES (?, ?, 'android', 'repartidor', 'es')",
  )
    .bind(token, usuarioId)
    .run();
}

const ajustar = async (e: EscenarioVe, cambios: Partial<typeof AJUSTES_PROGRAMADAS_FABRICA>) => {
  const r = await e.m.llamar(
    'PUT',
    '/datos/admin/programadas-ajustes',
    { ...AJUSTES_PROGRAMADAS_FABRICA, ...cambios },
    e.admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  olvidarAjustesProgramadas(e.m.DB);
};

const reservaActiva = (e: EscenarioVe, id: string) =>
  e.m.DB.prepare(
    "SELECT conductor_id, recordatorio FROM reservas_programadas WHERE programado_id = ? AND estado = 'activa'",
  )
    .bind(id)
    .first<{ conductor_id: string; recordatorio: number }>();

describe('C-PROGRAMADA-ANTICIPADA', () => {
  it('la oferta sale a los conductores de la ciudad, dura 60 s y Driver la ve con día, hora y precio', async () => {
    const { e, avisos } = await escenario();
    const c = await conductorListoVe(e, 1000, 'Conductor Uno');
    await telefono(e, c.rep.id, 'ExponentPushToken[uno]');
    const { id, total } = await reservar(e, 180);
    // Hoy no se crea el viaje: solo la reserva.
    expect(
      await e.m.DB.prepare('SELECT 1 FROM operaciones WHERE id = ?').bind(id).first(),
    ).toBeNull();
    expect((await ofrecerProgramadas(envDe(e), e.m.DB)).ofrecidas).toBe(1);
    const o = await e.m.DB.prepare(
      'SELECT estado, CAST(ROUND((julianday(expira_en) - julianday(creada_en)) * 86400) AS INTEGER) AS s FROM ofertas_programadas WHERE programado_id = ?',
    )
      .bind(id)
      .first<{ estado: string; s: number }>();
    expect(o).toEqual({ estado: 'ofrecida', s: 60 });
    expect(
      avisos.some((a) => a.to === 'ExponentPushToken[uno]' && /Carrera programada/.test(a.title)),
    ).toBe(true);
    const lista = await c.yo('GET', '/datos/conductor/operaciones/ofertas');
    const of = lista.datos.ofertas[0];
    expect(of.operacionId).toBe(idOfertaProgramada(id));
    expect(of.programadoPara).toBeTruthy();
    expect(of.programada).toMatchObject({ id, precio: total });
    expect(of.segundosTotales).toBe(60);
    // El toque del aviso pregunta si sigue: sí.
    const estado = await c.yo('GET', `/datos/conductor/ofertas/${idOfertaProgramada(id)}/estado`);
    expect(estado.datos.disponible).toBe(true);
  });

  it('el primero que acepta se la queda; el segundo ve «Ya la tomó otro conductor»; la comisión queda apartada', async () => {
    const { e } = await escenario();
    const a = await conductorListoVe(e, 1000, 'Conductor Primero');
    const b = await conductorListoVe(e, 1000, 'Conductor Segundo');
    const { id } = await reservar(e, 180);
    await ofrecerProgramadas(envDe(e), e.m.DB);
    const r1 = await a.paso(idOfertaProgramada(id), 'aceptar');
    expect(r1.estado, JSON.stringify(r1.datos)).toBe(200);
    expect(r1.datos).toMatchObject({ programada: true, resultado: 'tomada' });
    const r2 = await b.paso(idOfertaProgramada(id), 'aceptar');
    expect(r2.estado).toBe(409);
    expect(String(r2.datos.error)).toContain('Another driver already took it');
    expect((await reservaActiva(e, id))?.conductor_id).toBe(a.rep.id);
    const vp = await e.m.DB.prepare(
      'SELECT conductor_preferido_id FROM viajes_programados WHERE id = ?',
    )
      .bind(id)
      .first<{ conductor_preferido_id: string }>();
    expect(vp?.conductor_preferido_id).toBe(a.rep.id);
    // C-VIAJE-COMISION: apartada del prepago del que la tomó; nada del segundo.
    expect((await reservaDeViaje(e.m.DB, id, a.rep.id)).apartada).toBe(true);
    expect((await reservaDeViaje(e.m.DB, id, b.rep.id)).monto).toBe(0);
    // A los demás se les cierra la oferta.
    const otra = await e.m.DB.prepare(
      'SELECT estado FROM ofertas_programadas WHERE programado_id = ? AND conductor_id = ?',
    )
      .bind(id, b.rep.id)
      .first<{ estado: string }>();
    expect(otra?.estado).toBe('tomada');
    const estadoB = await b.yo('GET', `/datos/conductor/ofertas/${idOfertaProgramada(id)}/estado`);
    expect(estadoB.datos.disponible).toBe(false);
  });

  it('dos que aceptan a la vez: una sola reserva y la comisión del que perdió vuelve', async () => {
    const { e } = await escenario();
    const a = await conductorListoVe(e, 1000, 'Conductor Andrés');
    const b = await conductorListoVe(e, 1000, 'Conductor Beatriz');
    const { id } = await reservar(e, 180);
    await ofrecerProgramadas(envDe(e), e.m.DB);
    const [ra, rb] = await Promise.all([
      a.yo('POST', `/datos/conductor/programadas/${id}/aceptar`),
      b.yo('POST', `/datos/conductor/programadas/${id}/aceptar`),
    ]);
    expect([ra.estado, rb.estado].sort()).toEqual([200, 409]);
    const { results } = await e.m.DB.prepare(
      'SELECT conductor_id FROM reservas_programadas WHERE programado_id = ?',
    )
      .bind(id)
      .all();
    expect(results).toHaveLength(1);
    const perdio = ra.estado === 409 ? a : b;
    expect((await reservaDeViaje(e.m.DB, id, perdio.rep.id)).apartada).toBe(false);
  });

  it('las tandas tienen techo por minuto: nunca más avisos que los de Configuración', async () => {
    const { e } = await escenario();
    await ajustar(e, { avisosPorMinuto: 5 });
    for (const n of ['Ana', 'Beto', 'Carla', 'Dario', 'Elena', 'Fabio', 'Gloria'])
      await conductorListoVe(e, 1000, `Conductor ${n}`);
    const { id } = await reservar(e, 180);
    expect((await ofrecerProgramadas(envDe(e), e.m.DB)).ofrecidas).toBe(5);
    // Con la tanda abierta, la vuelta siguiente espera.
    expect((await ofrecerProgramadas(envDe(e), e.m.DB)).ofrecidas).toBe(0);
    // Vencida la tanda, salen los que faltan.
    await e.m.DB.prepare(
      "UPDATE ofertas_programadas SET expira_en = datetime('now', '-1 second') WHERE programado_id = ?",
    )
      .bind(id)
      .run();
    expect((await ofrecerProgramadas(envDe(e), e.m.DB)).ofrecidas).toBe(2);
    expect((await ofrecerProgramadas(envDe(e), e.m.DB)).ofrecidas).toBe(0);
  });

  it('lo que nadie aceptó queda en la pestaña «Programadas»; tomada, pasa a «mías» y al cliente le llega quién va', async () => {
    const { e, avisos } = await escenario();
    await e.m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, idioma) VALUES ('ExponentPushToken[cliente]', ?, 'android', 'es')",
    )
      .bind(e.cliente.id)
      .run();
    const c = await conductorListoVe(e, 1000, 'Pedro Pérez');
    const { id, total } = await reservar(e, 240);
    const p0 = await c.yo('GET', '/datos/conductor/programadas');
    expect(p0.estado).toBe(200);
    expect(p0.datos.disponibles.map((x: { id: string }) => x.id)).toEqual([id]);
    expect(p0.datos.disponibles[0]).toMatchObject({ precio: total, servicio: 'moto' });
    expect(p0.datos.mias).toEqual([]);
    expect((await c.yo('POST', `/datos/conductor/programadas/${id}/aceptar`)).estado).toBe(200);
    const p1 = await c.yo('GET', '/datos/conductor/programadas');
    expect(p1.datos.disponibles).toEqual([]);
    expect(p1.datos.mias[0]).toMatchObject({ id, soltarEsFalta: false });
    expect(
      avisos.some(
        (a) => a.to === 'ExponentPushToken[cliente]' && /ya tiene conductor/.test(a.title),
      ),
    ).toBe(true);
    const lista = await e.m.llamar('GET', '/datos/viajes/programados', undefined, e.cliente.token);
    expect(lista.datos.programados[0].conductor).toMatchObject({ nombre: 'Pedro' });
    expect(lista.datos.programados[0].conductor.placa).toBeTruthy();
  });

  it('nunca dos que choquen en la hora, y nunca más del tope del día', async () => {
    const { e } = await escenario();
    await ajustar(e, { topeDia: 2, minutosEntre: 90 });
    const c = await conductorListoVe(e, 1000, 'Conductor Agenda');
    const a = await reservar(e, 180);
    const choque = await reservar(e, 220);
    expect((await c.yo('POST', `/datos/conductor/programadas/${a.id}/aceptar`)).estado).toBe(200);
    const r = await c.yo('POST', `/datos/conductor/programadas/${choque.id}/aceptar`);
    expect(r.estado).toBe(409);
    expect(String(r.datos.error)).toContain('too close to that time');
    // Para el tope, dos más separadas (mismo día local o no, el tope solo cuenta las del mismo día).
    await ajustar(e, { topeDia: 1, minutosEntre: 30 });
    const r2 = await c.yo('POST', `/datos/conductor/programadas/${choque.id}/aceptar`);
    // Si 3 h y 3 h 40 caen el mismo día de Caracas, frena el tope; si no, entra.
    expect([200, 409]).toContain(r2.estado);
    if (r2.estado === 409) expect(String(r2.datos.error)).toContain('the maximum');
  });

  it('tampoco choca con un viaje fijo de su agenda de confianza (la misma agenda, sin duplicarla)', async () => {
    const { e } = await escenario();
    const c = await conductorListoVe(e, 1000, 'Conductor Fijo');
    const { id } = await reservar(e, 300);
    const p = await e.m.DB.prepare('SELECT programado_para FROM viajes_programados WHERE id = ?')
      .bind(id)
      .first<{ programado_para: string }>();
    // La hora de Caracas de la programada, para el viaje fijo de todos los días a esa misma hora.
    const hora = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Caracas',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(`${String(p?.programado_para).replace(' ', 'T')}Z`));
    await e.m.DB.prepare(
      `INSERT INTO rutinas_viaje (id, cliente_id, nombre, servicio_id, zona_id, origen_lat, origen_lng, origen_direccion,
         destino_lat, destino_lng, destino_direccion, dias, hora_ida, conductor_id)
       VALUES ('rut-fija', ?, 'Colegio', 'moto', ?, 10.48, -66.9, 'Casa', 10.49, -66.84, 'Colegio', '1,2,3,4,5,6,7', ?, ?)`,
    )
      .bind(e.cliente.id, CCS.id, hora, c.rep.id)
      .run();
    const r = await c.yo('POST', `/datos/conductor/programadas/${id}/aceptar`);
    expect(r.estado).toBe(409);
    expect(String(r.datos.error)).toContain('too close to that time');
    // Y el viaje fijo no gasta el tope de programadas del día: otra lejos de esa hora sí entra.
    await ajustar(e, { topeDia: 1, minutosEntre: 30 });
    const lejos = await reservar(e, 300 + 120);
    expect((await c.yo('POST', `/datos/conductor/programadas/${lejos.id}/aceptar`)).estado).toBe(
      200,
    );
  });

  it('soltarla con tiempo no castiga; soltarla tarde es una falta; y la comisión vuelve', async () => {
    const { e } = await escenario();
    const c = await conductorListoVe(e, 1000, 'Conductor Suelta');
    const lejos = await reservar(e, 600);
    const cerca = await reservar(e, 90);
    for (const x of [lejos, cerca])
      expect((await c.yo('POST', `/datos/conductor/programadas/${x.id}/aceptar`)).estado).toBe(200);
    const s1 = await c.yo('POST', `/datos/conductor/programadas/${lejos.id}/soltar`);
    expect(s1.datos).toMatchObject({ ok: true, falta: false });
    const s2 = await c.yo('POST', `/datos/conductor/programadas/${cerca.id}/soltar`);
    expect(s2.datos).toMatchObject({ ok: true, falta: true });
    expect((await reservaDeViaje(e.m.DB, lejos.id, c.rep.id)).apartada).toBe(false);
    expect((await reservaDeViaje(e.m.DB, cerca.id, c.rep.id)).apartada).toBe(false);
    // Vuelve a la pestaña de los demás (no a la suya).
    const otro = await conductorListoVe(e, 1000, 'Conductor Otro');
    const p = await otro.yo('GET', '/datos/conductor/programadas');
    expect(p.datos.disponibles.map((x: { id: string }) => x.id)).toContain(lejos.id);
    const propia = await c.yo('GET', '/datos/conductor/programadas');
    expect(propia.datos.disponibles.map((x: { id: string }) => x.id)).not.toContain(lejos.id);
    // Y tampoco la vuelve a tomar por la oferta vieja o el aviso: ahora es para otro.
    const otraVez = await c.yo('POST', `/datos/conductor/programadas/${lejos.id}/aceptar`);
    expect(otraVez.estado).toBe(409);
    expect(String(otraVez.datos.error)).toContain('it’s now for another driver');
    expect((await otro.yo('POST', `/datos/conductor/programadas/${lejos.id}/aceptar`)).estado).toBe(
      200,
    );
  });

  it('rechazar la oferta la saca de su lista; dejarla vencer no', async () => {
    const { e } = await escenario();
    const a = await conductorListoVe(e, 1000, 'Conductor Rechaza');
    const b = await conductorListoVe(e, 1000, 'Conductor Deja');
    const x = await reservar(e, 300);
    expect((await ofrecerProgramadas(envDe(e), e.m.DB)).ofrecidas).toBe(2);
    expect((await a.yo('POST', `/datos/conductor/programadas/${x.id}/rechazar`)).estado).toBe(200);
    // B no toca nada y la oferta vence.
    await e.m.DB.prepare(
      "UPDATE ofertas_programadas SET expira_en = datetime('now', '-1 second') WHERE programado_id = ?",
    )
      .bind(x.id)
      .run();
    const ids = async (c: typeof a) =>
      (await c.yo('GET', '/datos/conductor/programadas')).datos.disponibles.map(
        (y: { id: string }) => y.id,
      );
    expect(await ids(a)).not.toContain(x.id);
    expect(await ids(b)).toContain(x.id);
    expect((await a.yo('POST', `/datos/conductor/programadas/${x.id}/aceptar`)).estado).toBe(409);
    expect((await b.yo('POST', `/datos/conductor/programadas/${x.id}/aceptar`)).estado).toBe(200);
  });

  it('con las faltas de Configuración pierde el acceso a las programadas', async () => {
    const { e } = await escenario();
    await ajustar(e, { faltasLimite: 2 });
    const c = await conductorListoVe(e, 1000, 'Conductor Faltón');
    for (const min of [70, 80]) {
      const x = await reservar(e, min);
      expect((await c.yo('POST', `/datos/conductor/programadas/${x.id}/aceptar`)).estado).toBe(200);
      expect((await c.yo('POST', `/datos/conductor/programadas/${x.id}/soltar`)).datos.falta).toBe(
        true,
      );
    }
    const x = await reservar(e, 300);
    const r = await c.yo('POST', `/datos/conductor/programadas/${x.id}/aceptar`);
    expect(r.estado).toBe(409);
    expect(String(r.datos.error)).toContain('you lost access');
    const p = await c.yo('GET', '/datos/conductor/programadas');
    expect(p.datos.acceso).toMatchObject({ ok: false, faltas: 2 });
    expect(p.datos.disponibles).toEqual([]);
    // Y las tandas ya no se la ofrecen.
    expect((await ofrecerProgramadas(envDe(e), e.m.DB)).ofrecidas).toBe(0);
  });

  it('recordatorios un día, una hora y 30 minutos antes, cada uno una sola vez', async () => {
    const { e, avisos } = await escenario();
    const c = await conductorListoVe(e, 1000, 'Conductor Recuerda');
    await telefono(e, c.rep.id, 'ExponentPushToken[recuerda]');
    const { id } = await reservar(e, 2000);
    expect((await c.yo('POST', `/datos/conductor/programadas/${id}/aceptar`)).estado).toBe(200);
    const mover = (min: number) =>
      e.m.DB.prepare(
        `UPDATE viajes_programados SET programado_para = datetime('now', '+${min} minutes') WHERE id = ?`,
      )
        .bind(id)
        .run();
    const titulos = () =>
      avisos.filter((a) => a.to === 'ExponentPushToken[recuerda]').map((a) => a.title);
    await mover(1400);
    await vigilarReservas(envDe(e), e.m.DB);
    await vigilarReservas(envDe(e), e.m.DB);
    expect(titulos().filter((t) => /Mañana/.test(t))).toHaveLength(1);
    await mover(55);
    await vigilarReservas(envDe(e), e.m.DB);
    expect(titulos().filter((t) => /en 1 hora/.test(t))).toHaveLength(1);
    await mover(28);
    await vigilarReservas(envDe(e), e.m.DB);
    await vigilarReservas(envDe(e), e.m.DB);
    expect(titulos().filter((t) => /en 30 minutos/.test(t))).toHaveLength(1);
    expect((await reservaActiva(e, id))?.recordatorio).toBe(3);
  });

  it('al nacer el viaje se le ofrece primero a él como «tu carrera programada» y, al aceptarlo, la reserva se cumple', async () => {
    const { e } = await escenario();
    const c = await conductorListoVe(e, 1000, 'Conductor Cumple');
    const otro = await conductorListoVe(e, 1000, 'Conductor Cerca');
    const { id } = await reservar(e, 180);
    expect((await c.yo('POST', `/datos/conductor/programadas/${id}/aceptar`)).estado).toBe(200);
    const antes = await reservaDeViaje(e.m.DB, id, c.rep.id);
    await e.m.DB.prepare(
      "UPDATE viajes_programados SET programado_para = datetime('now', '+25 minutes') WHERE id = ?",
    )
      .bind(id)
      .run();
    await activarViajesProgramados(envDe(e), e.m.DB);
    await repartirOperaciones(envDe(e), e.m.DB);
    const of = await c.yo('GET', '/datos/conductor/operaciones/ofertas');
    expect(of.datos.ofertas[0]).toMatchObject({
      operacionId: id,
      programadaTuya: true,
      deConfianza: false,
    });
    expect((await otro.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas).toEqual(
      [],
    );
    expect((await c.paso(id, 'aceptar')).estado).toBe(200);
    // La comisión no se cobra dos veces: la misma vuelta apartada.
    expect((await reservaDeViaje(e.m.DB, id, c.rep.id)).monto).toBe(antes.monto);
    await vigilarReservas(envDe(e), e.m.DB);
    const r = await e.m.DB.prepare(
      'SELECT estado FROM reservas_programadas WHERE programado_id = ?',
    )
      .bind(id)
      .first<{ estado: string }>();
    expect(r?.estado).toBe('cumplida');
  });

  it('si dejó vencer la confirmación, se le vuelve a ofrecer mientras falten más de 15 minutos', async () => {
    const { e } = await escenario();
    const c = await conductorListoVe(e, 1000, 'Conductor Distraído');
    await conductorListoVe(e, 1000, 'Conductor Al Lado');
    const { id } = await reservar(e, 180);
    expect((await c.yo('POST', `/datos/conductor/programadas/${id}/aceptar`)).estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE viajes_programados SET programado_para = datetime('now', '+25 minutes') WHERE id = ?",
    )
      .bind(id)
      .run();
    await activarViajesProgramados(envDe(e), e.m.DB);
    await repartirOperaciones(envDe(e), e.m.DB);
    await e.m.DB.prepare(
      "UPDATE ofertas_operacion SET estado = 'vencida', expira_en = datetime('now', '-1 second') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    await repartirOperaciones(envDe(e), e.m.DB);
    const { results } = await e.m.DB.prepare(
      "SELECT conductor_id FROM ofertas_operacion WHERE operacion_id = ? AND estado = 'ofrecida'",
    )
      .bind(id)
      .all<{ conductor_id: string }>();
    expect(results.map((r) => r.conductor_id)).toEqual([c.rep.id]);
  });

  it('15 minutos antes sin conexión: se reofrece como normal, es una falta y la comisión vuelve', async () => {
    const { e } = await escenario();
    const c = await conductorListoVe(e, 1000, 'Conductor Ausente');
    const otro = await conductorListoVe(e, 1000, 'Conductor Presente');
    const { id } = await reservar(e, 180);
    expect((await c.yo('POST', `/datos/conductor/programadas/${id}/aceptar`)).estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE viajes_programados SET programado_para = datetime('now', '+25 minutes') WHERE id = ?",
    )
      .bind(id)
      .run();
    await activarViajesProgramados(envDe(e), e.m.DB);
    await e.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(c.rep.id)
      .run();
    await e.m.DB.prepare(
      "UPDATE viajes SET programado_para = datetime('now', '+12 minutes') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    await e.m.DB.prepare(
      "UPDATE viajes_programados SET programado_para = datetime('now', '+12 minutes') WHERE id = ?",
    )
      .bind(id)
      .run();
    await vigilarReservas(envDe(e), e.m.DB);
    const r = await e.m.DB.prepare(
      'SELECT estado, motivo FROM reservas_programadas WHERE programado_id = ?',
    )
      .bind(id)
      .first<{ estado: string; motivo: string }>();
    expect(r).toEqual({ estado: 'falta', motivo: 'sin_conexion' });
    expect((await reservaDeViaje(e.m.DB, id, c.rep.id)).apartada).toBe(false);
    const v = await e.m.DB.prepare(
      'SELECT conductor_preferido_id FROM viajes WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ conductor_preferido_id: string | null }>();
    expect(v?.conductor_preferido_id).toBeNull();
    expect(
      (await otro.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas[0]?.operacionId,
    ).toBe(id);
  });

  it('el cliente cancela: la reserva se cierra, la comisión vuelve y el conductor lo sabe', async () => {
    const { e, avisos } = await escenario();
    const c = await conductorListoVe(e, 1000, 'Conductor Cancelado');
    await telefono(e, c.rep.id, 'ExponentPushToken[cancelado]');
    const { id } = await reservar(e, 300);
    expect((await c.yo('POST', `/datos/conductor/programadas/${id}/aceptar`)).estado).toBe(200);
    const r = await e.m.llamar(
      'POST',
      `/datos/viajes/programados/${id}/cancelar`,
      {},
      e.cliente.token,
    );
    expect(r.datos).toMatchObject({ ok: true, cargo: 0 });
    expect(await reservaActiva(e, id)).toBeNull();
    expect((await reservaDeViaje(e.m.DB, id, c.rep.id)).apartada).toBe(false);
    expect(
      avisos.some((a) => a.to === 'ExponentPushToken[cancelado]' && /cancelada/.test(a.title)),
    ).toBe(true);
  });

  it('apagado en Configuración no sale ninguna oferta ni se puede tomar', async () => {
    const { e } = await escenario();
    await ajustar(e, { encendido: false });
    const c = await conductorListoVe(e, 1000, 'Conductor Apagado');
    const { id } = await reservar(e, 180);
    expect((await ofrecerProgramadas(envDe(e), e.m.DB)).ofrecidas).toBe(0);
    expect((await c.yo('POST', `/datos/conductor/programadas/${id}/aceptar`)).estado).toBe(409);
    expect((await c.yo('GET', '/datos/conductor/programadas')).datos.disponibles).toEqual([]);
  });

  it('el reloj la corre cada vuelta (está en sus tareas)', () => {
    expect(TAREAS_RELOJ).toContain(TAREA_PROGRAMADAS_ANTICIPADAS);
  });

  it('Configuración guarda con auditoría y rechaza valores fuera de rango', async () => {
    const { e } = await escenario();
    const mal = await e.m.llamar(
      'PUT',
      '/datos/admin/programadas-ajustes',
      { ...AJUSTES_PROGRAMADAS_FABRICA, segundosOferta: 5 },
      e.admin.token,
    );
    expect(mal.estado).toBe(400);
    await ajustar(e, { segundosOferta: 90 });
    const g = await e.m.llamar('GET', '/datos/admin/programadas-ajustes', undefined, e.admin.token);
    expect(g.datos).toMatchObject({ segundosOferta: 90, actualizadoPor: 'Soporte Divoox' });
    const a = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'programadas_ajustes.cambiar'",
    ).first<{ n: number }>();
    expect(a?.n).toBe(1);
    // Un conductor no entra.
    const c = await conductorListoVe(e, 0, 'Conductor Curioso');
    expect((await c.yo('GET', '/datos/admin/programadas-ajustes')).estado).toBe(403);
  });
});
