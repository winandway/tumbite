import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { abrirCaracas, conductorListoVe, escenarioVe } from './pruebas/motoVe';
import { avisarSiQuedoActivo } from './activacion';
import type { Env } from './env';
import {
  ESPERA_ENTRE_INTENTOS_S,
  INTENTOS_POR_DIA,
  SEGUNDOS_CUENTA_REGRESIVA,
  diagnosticoDe,
  queRevisar,
} from './timbreBienvenida';

/**
 * C-TIMBRE-BIENVENIDA (18 dic 2026, Richard por Gerencia) — todos los países. «La prueba de timbre se le
 * tiene que hacer apenas la persona crea la cuenta… decirle: te vamos a mandar una oferta en unos 20
 * segundos, prepárate… tiene que estar registrada: qué funcionó, qué no, le llegó… en caliente». Lo que no
 * se puede romper:
 * - solo sale con la cuenta aprobada Y el conductor CONECTADO y libre; nada sale antes de la cuenta regresiva;
 * - llega por el mismo camino de una oferta real (aviso con sonido de oferta + la pantalla de oferta);
 * - NO es un viaje: sin operación, oferta real, cobro, comisión, bono ni ocupación;
 * - queda registrada por conductor (aviso, recibo, vista, aceptó y en cuántos segundos, versión) y la
 *   ficha del panel dice «probado» o «falló» con su porqué;
 * - si falla, la app sabe qué decirle que revise, y puede repetir (con tope por día);
 * - al aprobarse la cuenta, el aviso habla de la prueba SOLO a quien tiene la app que la sabe hacer.
 */
const ZONA = 'US-FL-MIAMI';
const AQUI = { lat: 25.7617, lng: -80.1918 };
const TARIFA = { base: 300, porKm: 120, porMinuto: 25, minimo: 800, cargoCancelacion: 500 };

afterEach(() => vi.unstubAllGlobals());

type Mensaje = {
  to: string;
  title: string;
  body: string;
  sound?: string;
  channelId?: string;
  data?: Record<string, string>;
};
function capturarAvisos() {
  const avisos: Mensaje[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const cuerpo = JSON.parse(String(init?.body)) as Mensaje[];
      avisos.push(...cuerpo);
      return new Response(
        JSON.stringify({
          data: cuerpo.map((_, i) => ({ status: 'ok', id: `t-${avisos.length}-${i}` })),
        }),
        { status: 200 },
      );
    }
    return new Response('{}', { status: 200 });
  });
  return avisos;
}

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/moto/zonas/${ZONA}`,
    { estado: 'disponible' },
    admin.token,
  );
  const t = await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  expect(t.estado).toBeLessThan(300);
  return { m, admin };
}
type E = Awaited<ReturnType<typeof escenario>>;

/** Un conductor con la cuenta aprobada y activa, conectado y con su teléfono (con la app nueva o la vieja). */
async function conductor(
  e: E,
  o: { telefono?: boolean; conectado?: boolean; aprobada?: boolean; appNueva?: boolean } = {},
) {
  const c = await conductorDeMoto(e.m, AQUI);
  await e.m.DB.prepare('UPDATE usuarios SET nombre = ?, idioma = ? WHERE id = ?')
    .bind('Ana Conductora', 'es', c.id)
    .run();
  if (o.aprobada !== false)
    await e.m.DB.prepare(
      "UPDATE repartidores SET activacion_avisada_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(c.id)
      .run();
  if (o.conectado === false)
    await e.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(c.id)
      .run();
  if (o.telefono !== false)
    await e.m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, idioma, app, version, capacidades) VALUES (?, ?, 'android', 'es', 'repartidor', '28.1.0', ?)",
    )
      .bind(
        `ExponentPushToken[${c.id}]`,
        c.id,
        o.appNueva === false ? 'ofertas-bucle' : 'ofertas-bucle,timbre-bienvenida',
      )
      .run();
  return c;
}
type C = Awaited<ReturnType<typeof conductor>>;

const estado = (e: E, c: C) =>
  e.m.llamar('GET', '/datos/conductor/timbre-bienvenida', undefined, c.token);
const iniciar = (e: E, c: C) =>
  e.m.llamar('POST', '/datos/conductor/timbre-bienvenida/iniciar', {}, c.token);
const lanzar = (e: E, c: C, id: string) =>
  e.m.llamar('POST', `/datos/conductor/timbre-bienvenida/${id}/lanzar`, {}, c.token);
const ofertas = (e: E, c: C) =>
  e.m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, c.token, {
    'x-idioma': 'es',
  });
/** Pasa el tiempo de la cuenta regresiva (la app cuenta 20 s; aquí se adelanta el reloj de la fila). */
const pasaLaCuenta = (e: E, id: string, s = SEGUNDOS_CUENTA_REGRESIVA) =>
  e.m.DB.prepare("UPDATE pruebas_timbre SET creada_en = datetime('now', ?) WHERE id = ?")
    .bind(`-${s} seconds`, id)
    .run();
/** La oferta de prueba se acabó sin respuesta (dura lo de una oferta real, ~35 s: ya pasó más que la espera). */
const venceLaOferta = (e: E, id: string) =>
  e.m.DB.prepare(
    "UPDATE pruebas_timbre SET creada_en = datetime('now', '-60 seconds'), expira_en = datetime('now', '-1 seconds') WHERE id = ?",
  )
    .bind(id)
    .run();
const antiguo = (e: E, id: string, s = 60) =>
  e.m.DB.prepare(
    "UPDATE pruebas_timbre SET creada_en = datetime('now', ?), expira_en = datetime('now', ?) WHERE id = ?",
  )
    .bind(`-${s} seconds`, `-${s - 1} seconds`, id)
    .run();
const ficha = (e: E, id: string) =>
  e.m.llamar('GET', `/datos/admin/conductores/${id}/kyc`, undefined, e.admin.token);

/** Todo el camino feliz hasta que la oferta de prueba está en la pantalla del conductor. */
async function hastaLaOferta(e: E, c: C) {
  const i = await iniciar(e, c);
  expect(i.estado).toBe(200);
  const id = i.datos.id as string;
  await pasaLaCuenta(e, id);
  const l = await lanzar(e, c, id);
  expect(l.estado).toBe(200);
  return id;
}

const cuentas = async (e: E) => {
  const q = async (t: string) =>
    (await e.m.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>())!.n;
  return {
    operaciones: await q('operaciones'),
    viajes: await q('viajes'),
    ofertas: await q('ofertas_operacion'),
    ocupacion: await q('conductor_ocupacion'),
    libro: await q('libro'),
    movimientos: await q('movimientos'),
  };
};

describe('C-TIMBRE-BIENVENIDA: la prueba del propio conductor, en caliente', () => {
  it('camino feliz: cuenta de 20 s, aviso de oferta, «Aceptar» = «Me llegó», y queda registrado', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const c = await conductor(e);
    const antes = await cuentas(e);

    // La tarjeta se ofrece: cuenta aprobada, conectado y todavía sin confirmar.
    const s0 = await estado(e, c);
    expect(s0.datos).toMatchObject({ puede: true, mostrarTarjeta: true, verificado: null });
    expect(s0.datos.segundosCuenta).toBe(20);

    const i = await iniciar(e, c);
    expect(i.estado).toBe(200);
    expect(i.datos).toMatchObject({ segundos: 20, servicio: 'moto' });
    const id = i.datos.id as string;
    // Durante la cuenta no hay aviso ni oferta: la app todavía cuenta «3, 2, 1».
    expect(avisos).toHaveLength(0);
    expect((await ofertas(e, c)).datos.ofertas).toHaveLength(0);

    await pasaLaCuenta(e, id);
    const l = await lanzar(e, c, id);
    expect(l.estado).toBe(200);
    // El aviso es el de una oferta real con el texto de la prueba: a esta Driver, por datos (C-OFERTA-MUDA).
    const aviso = avisos.find((x) => x.to === `ExponentPushToken[${c.id}]`);
    expect(aviso).toBeTruthy();
    expect(aviso?.data).toMatchObject({
      tipo: 'oferta_pantalla',
      titulo: 'PRUEBA DE TIMBRE',
      operacionId: id,
    });
    // Y la oferta de prueba sale en su lista de ofertas, sin precio.
    const lista = (await ofertas(e, c)).datos.ofertas as Record<string, unknown>[];
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ operacionId: id, gananciaCentavos: 0 });

    // Aceptar = «Me llegó».
    const aceptar = await e.m.llamar(
      'POST',
      `/datos/conductor/operaciones/${id}/aceptar`,
      {},
      c.token,
      { 'idempotency-key': 'tb-1' },
    );
    expect(aceptar.estado).toBe(200);
    const s1 = await estado(e, c);
    expect(s1.datos.verificado).toMatchObject({ segundos: expect.any(Number) });
    expect(s1.datos.mostrarTarjeta).toBe(false);
    expect(s1.datos.puede).toBe(true); // Ajustes: puede repetirla cuando quiera
    expect(s1.datos.intento).toMatchObject({ id, diagnostico: 'ok', versionApp: '28.1.0' });

    // La ficha del panel: «Timbre: probado ✓» con su fecha, versión y origen.
    const f = await ficha(e, c.id);
    expect(f.datos.timbre).toMatchObject({
      estado: 'verificado',
      diagnostico: 'ok',
      versionApp: '28.1.0',
      origen: 'bienvenida',
      intentos: 1,
    });
    expect(f.datos.timbre.en).toBeTruthy();

    // NO es un viaje: nada se creó ni se ocupó ni se cobró.
    expect(await cuentas(e)).toEqual(antes);
  });

  it('solo estando CONECTADO y con la cuenta aprobada', async () => {
    const e = await escenario();
    capturarAvisos();
    const desconectado = await conductor(e, { conectado: false });
    const r = await iniciar(e, desconectado);
    expect(r.estado).toBe(409);
    expect(r.datos.motivo).toBe('desconectado');
    expect((await estado(e, desconectado)).datos).toMatchObject({
      puede: false,
      motivoNo: 'desconectado',
      mostrarTarjeta: false,
    });
    const sinAprobar = await conductor(e, { aprobada: false });
    expect((await iniciar(e, sinAprobar)).datos.motivo).toBe('cuenta_sin_aprobar');
  });

  it('nada sale antes de la cuenta regresiva, y un segundo toque no manda otro aviso', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const c = await conductor(e);
    const id = (await iniciar(e, c)).datos.id as string;
    const pronto = await lanzar(e, c, id);
    expect(pronto.estado).toBe(409);
    expect(pronto.datos.motivo).toBe('todavia');
    expect(avisos).toHaveLength(0);
    await pasaLaCuenta(e, id);
    expect((await lanzar(e, c, id)).estado).toBe(200);
    const otra = await lanzar(e, c, id);
    expect(otra.estado).toBe(200);
    expect(otra.datos.yaEnviada).toBe(true);
    expect(avisos.filter((x) => x.to === `ExponentPushToken[${c.id}]`)).toHaveLength(1);
  });

  it('una cuenta regresiva abandonada (la app se cerró) vence y no cuenta como fallo', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e);
    const id = (await iniciar(e, c)).datos.id as string;
    await pasaLaCuenta(e, id, 4 * 60);
    const r = await lanzar(e, c, id);
    expect(r.estado).toBe(410);
    const f = await ficha(e, c.id);
    expect(f.datos.timbre).toMatchObject({ estado: 'sin_probar', intentos: 0 });
  });

  it('una prueba ajena no se puede lanzar', async () => {
    const e = await escenario();
    capturarAvisos();
    const a = await conductor(e);
    const b = await conductor(e);
    const id = (await iniciar(e, a)).datos.id as string;
    await pasaLaCuenta(e, id);
    expect((await lanzar(e, b, id)).estado).toBe(404);
  });

  it('si se desconecta o le entra un viaje durante la cuenta, no se le toca', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const c = await conductor(e);
    const id = (await iniciar(e, c)).datos.id as string;
    await pasaLaCuenta(e, id);
    await e.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(c.id)
      .run();
    const r = await lanzar(e, c, id);
    expect(r.estado).toBe(409);
    expect(r.datos.motivo).toBe('desconectado');
    expect(avisos).toHaveLength(0);
  });
});

describe('C-TIMBRE-BIENVENIDA: si falla, la app sabe qué decir', () => {
  it('sin celular registrado para avisos: «sin_aviso», que revise las notificaciones', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e, { telefono: false });
    const id = await hastaLaOferta(e, c);
    await venceLaOferta(e, id);
    const s = await estado(e, c);
    expect(s.datos.intento).toMatchObject({ id, diagnostico: 'sin_aviso' });
    expect(s.datos.intento.revisar).toContain('notificaciones');
    expect(s.datos.mostrarTarjeta).toBe(true); // puede probar otra vez
    expect((await ficha(e, c.id)).datos.timbre).toMatchObject({
      estado: 'fallo',
      diagnostico: 'sin_aviso',
    });
  });

  it('el aviso llegó pero la oferta nunca apareció: revisar sonido y ahorro de batería', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e);
    const id = await hastaLaOferta(e, c);
    // Expo confirma la entrega y la app nunca trajo la oferta a la pantalla.
    await e.m.DB.prepare("UPDATE avisos_recibos SET estado = 'entregado' WHERE aviso_id LIKE ?")
      .bind(`oferta:${id}:%`)
      .run();
    await venceLaOferta(e, id);
    const s = await estado(e, c);
    expect(s.datos.intento.diagnostico).toBe('aviso_llego_sin_oferta');
    expect(s.datos.intento.revisar).toEqual(expect.arrayContaining(['sonido', 'bateria']));
  });

  it('la app la mostró y no la tocó: «vista_sin_aceptar»', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e);
    const id = await hastaLaOferta(e, c);
    expect((await ofertas(e, c)).datos.ofertas).toHaveLength(1); // la trae a la pantalla = la vio
    await venceLaOferta(e, id);
    const s = await estado(e, c);
    expect(s.datos.intento.diagnostico).toBe('vista_sin_aceptar');
  });

  it('el diagnóstico y lo que hay que revisar salen de funciones puras', () => {
    const base = {
      id: 'x',
      tanda: 'bv_1',
      servicio_id: 'moto',
      creada_en: '2026-12-18 10:00:00',
      expira_en: '2026-12-18 10:00:30',
      aviso_estado: 'enviado',
      version_app: '28.1.0',
      canal_ofertas: 1,
      vista_en: null,
      respuesta: null,
      respondida_en: null,
      segundos: null,
      recibo: null,
      recibo_error: null,
      abierta: 0,
      edad_s: 90,
    } as const;
    expect(diagnosticoDe({ ...base, respuesta: 'aceptada' })).toBe('ok');
    expect(diagnosticoDe({ ...base, abierta: 1 })).toBe('en_curso');
    expect(diagnosticoDe({ ...base, aviso_estado: 'sin_telefono' })).toBe('sin_aviso');
    expect(diagnosticoDe({ ...base, aviso_estado: 'no_enviado' })).toBe('aviso_fallo');
    expect(diagnosticoDe({ ...base, recibo: 'fallo' })).toBe('aviso_fallo');
    expect(diagnosticoDe({ ...base, recibo: 'entregado' })).toBe('aviso_llego_sin_oferta');
    expect(diagnosticoDe({ ...base, vista_en: '2026-12-18 10:00:05' })).toBe('vista_sin_aceptar');
    expect(diagnosticoDe(base)).toBe('sin_senal');
    expect(diagnosticoDe({ ...base, aviso_estado: 'programada', edad_s: 10 })).toBe('esperando');
    expect(diagnosticoDe({ ...base, aviso_estado: 'programada', edad_s: 400 })).toBe('abandonada');
    expect(queRevisar('ok')).toEqual([]);
    expect(queRevisar('sin_aviso')).toContain('notificaciones');
  });
});

describe('C-TIMBRE-BIENVENIDA: repetir, con tope', () => {
  it('«Probar otra vez» sale pasada la espera, no antes; y hay tope por día', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e);
    const id1 = await hastaLaOferta(e, c);
    // Justo después de la anterior: muy pronto.
    const pronto = await iniciar(e, c);
    expect(pronto.estado).toBe(409);
    expect(pronto.datos.motivo).toBe('muy_pronto');
    await antiguo(e, id1, ESPERA_ENTRE_INTENTOS_S + 5);
    const otra = await iniciar(e, c);
    expect(otra.estado).toBe(200);
    // Un intento anterior sin lanzar se abandona al empezar el siguiente.
    const id2 = otra.datos.id as string;
    const nuevo = await iniciar(e, c);
    expect(nuevo.estado).toBe(200);
    const { results } = await e.m.DB.prepare('SELECT aviso_estado FROM pruebas_timbre WHERE id = ?')
      .bind(id2)
      .all<{ aviso_estado: string }>();
    expect(results[0]?.aviso_estado).toBe('abandonada');
  });

  it('tope de intentos por día', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e);
    for (let i = 0; i < INTENTOS_POR_DIA; i++)
      await e.m.DB.prepare(
        `INSERT INTO pruebas_timbre (id, tanda, zona_id, servicio_id, conductor_id, expira_en, creada_en, aviso_estado)
         VALUES (?, 'bv_x', ?, 'moto', ?, datetime('now', '-1 hours'), datetime('now', '-' || ? || ' minutes'), 'enviado')`,
      )
        .bind(`ptb_t${i}`, ZONA, c.id, 30 + i)
        .run();
    const r = await iniciar(e, c);
    expect(r.estado).toBe(409);
    expect(r.datos.motivo).toBe('muchos_intentos');
  });
});

describe('C-TIMBRE-BIENVENIDA: nunca estorba a un viaje', () => {
  it('con una oferta real abierta o en un viaje, la prueba no sale', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e);
    await e.m.DB.prepare(
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
    )
      .bind(c.id)
      .run();
    const r = await iniciar(e, c);
    expect(r.estado).toBe(409);
    expect(r.datos.motivo).toBe('ocupado');
  });
});

describe('C-TIMBRE-BIENVENIDA: la ficha del panel', () => {
  it('sin probar: la ficha lo dice; la prueba de la ciudad también cuenta como probado', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e);
    expect((await ficha(e, c.id)).datos.timbre).toMatchObject({
      estado: 'sin_probar',
      intentos: 0,
    });
    // La prueba de la ciudad (masiva) también deja al conductor «probado».
    await e.m.DB.prepare(
      `INSERT INTO pruebas_timbre (id, tanda, zona_id, servicio_id, conductor_id, expira_en, aviso_estado,
                                   respuesta, respondida_en, segundos, version_app)
       VALUES ('ptb_zona1', 'tanda-ciudad', ?, 'moto', ?, datetime('now', '-1 hours'), 'enviado',
               'aceptada', datetime('now'), 9, '27.0.0')`,
    )
      .bind(ZONA, c.id)
      .run();
    expect((await ficha(e, c.id)).datos.timbre).toMatchObject({
      estado: 'verificado',
      origen: 'ciudad',
      segundos: 9,
    });
  });
});

describe('C-TIMBRE-BIENVENIDA: el aviso al aprobar la cuenta', () => {
  const aviso = (db: D1Database, id: string) =>
    db
      .prepare(
        `SELECT titulo_es, titulo_en, cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'conductor_activado'`,
      )
      .bind(id)
      .first<{ titulo_es: string; titulo_en: string; cuerpo_es: string; cuerpo_en: string }>();

  it('con la app nueva: «Tu cuenta está lista… haz la prueba de timbre»', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const c = await conductorListoVe(e, 1000);
    await e.m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, idioma, app, capacidades) VALUES (?, ?, 'android', 'es', 'repartidor', 'ofertas-bucle,timbre-bienvenida')",
    )
      .bind(`ExponentPushToken[${c.rep.id}]`, c.rep.id)
      .run();
    await e.m.DB.prepare(
      'UPDATE repartidores SET activacion_avisada_en = NULL WHERE usuario_id = ?',
    )
      .bind(c.rep.id)
      .run();
    await e.m.DB.prepare("DELETE FROM avisos_enviados WHERE tipo = 'conductor_activado'").run();
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ data: [] }), { status: 200 }));
    await avisarSiQuedoActivo({ DB: e.m.DB } as unknown as Env, e.m.DB, c.rep.id);
    const a = await aviso(e.m.DB, c.rep.id);
    expect(a?.titulo_es).toBe('Tu cuenta está lista');
    expect(a?.cuerpo_es).toContain('prueba de timbre');
    expect(a?.titulo_en).toBe('Your account is ready');
    expect(a?.cuerpo_en).toContain('ring test');
  });

  it('con la app vieja (sin la capacidad): el aviso de siempre, sin hablar de la prueba', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 1000);
    await e.m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, idioma, app, capacidades) VALUES (?, ?, 'android', 'es', 'repartidor', 'ofertas-bucle')",
    )
      .bind(`ExponentPushToken[${c.rep.id}]`, c.rep.id)
      .run();
    await e.m.DB.prepare(
      'UPDATE repartidores SET activacion_avisada_en = NULL WHERE usuario_id = ?',
    )
      .bind(c.rep.id)
      .run();
    await e.m.DB.prepare("DELETE FROM avisos_enviados WHERE tipo = 'conductor_activado'").run();
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ data: [] }), { status: 200 }));
    await avisarSiQuedoActivo({ DB: e.m.DB } as unknown as Env, e.m.DB, c.rep.id);
    const a = await aviso(e.m.DB, c.rep.id);
    expect(a?.titulo_es).toBe('Tu cuenta fue activada');
    expect(a?.cuerpo_es).not.toContain('timbre');
  });
});
