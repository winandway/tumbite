import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { TEXTO_PRUEBA, esIdPrueba } from '../pruebaTimbre';

/**
 * C-PRUEBA-TIMBRE (17 dic 2026, Richard por Gerencia; nace en El Vigía, donde conductores conectados no
 * recibían ofertas o no les sonaban y nadie se enteraba): «Probar timbre de la zona». Una oferta de
 * PRUEBA a cada conductor de una ciudad con el servicio activo, conectado o no. Lo que no se puede romper:
 * - llega por el MISMO camino que una oferta real (aviso al celular con sonido de oferta y la misma
 *   pantalla de oferta de Driver), con las apps ya instaladas;
 * - NO es un viaje: sin operación, sin oferta real, sin cobro, sin comisión, sin bono, sin ocupar al
 *   conductor ni mover su tasa; aceptar solo cuenta «Me llegó», ignorar o rechazar no cuenta en su contra;
 * - nunca a quien está en un viaje u oferta real, y una oferta real le gana a la prueba abierta;
 * - una prueba por conductor cada 24 horas; «Repetir a los que faltan» no toca a quien ya confirmó.
 */
const ZONA = 'US-FL-MIAMI';
const AQUI = { lat: 25.7617, lng: -80.1918 };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Casa' };
const ORIGEN = { ...AQUI, direccion: 'Parada' };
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
  const cliente = await m.cuenta('cliente', 'Marta Pérez');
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
  return { m, admin, cliente };
}
type E = Awaited<ReturnType<typeof escenario>>;

/** Un conductor con su teléfono registrado (o sin él), conectado o no. */
async function conductor(
  e: E,
  opciones: { telefono?: boolean; conectado?: boolean; version?: string; nombre?: string } = {},
) {
  const c = await conductorDeMoto(e.m, AQUI);
  const n = opciones.nombre ?? `Conductor ${Math.random().toString(36).slice(2, 6)}`;
  await e.m.DB.prepare('UPDATE usuarios SET nombre = ?, idioma = ? WHERE id = ?')
    .bind(n, 'es', c.id)
    .run();
  if (opciones.conectado === false)
    await e.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(c.id)
      .run();
  if (opciones.telefono !== false)
    await e.m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, idioma, app, version, capacidades) VALUES (?, ?, 'android', 'es', 'repartidor', ?, 'ofertas-bucle')",
    )
      .bind(`ExponentPushToken[${c.id}]`, c.id, opciones.version ?? '27.0.0')
      .run();
  return { ...c, token: c.token, nombre: n };
}

const probar = (e: E, modo: 'todos' | 'faltan' = 'todos', servicio = 'moto', zona = ZONA) =>
  e.m.llamar('POST', '/datos/admin/prueba-timbre', { zona, servicio, modo }, e.admin.token);
const leer = (e: E, servicio = 'moto') =>
  e.m.llamar(
    'GET',
    `/datos/admin/prueba-timbre?zona=${ZONA}&servicio=${servicio}`,
    undefined,
    e.admin.token,
  );
const ofertasDe = (e: E, token: string, idioma = 'es') =>
  e.m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, token, {
    'x-idioma': idioma,
  });
const fila = (r: Awaited<ReturnType<typeof leer>>, id: string) =>
  (r.datos.conductores as { conductorId: string; estado: string }[]).find(
    (x) => x.conductorId === id,
  );

const contar = async (e: E) => {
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

describe('C-PRUEBA-TIMBRE: la oferta de prueba llega como una oferta real', () => {
  it('el aviso es el de una oferta (sonido, canal, vigencia) con el texto de la prueba', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    // Una Driver sin la oferta por datos (C-OFERTA-MUDA): el aviso normal, con su canal.
    const a = await conductor(e, { version: '0.1.159' });
    const r = await probar(e);
    expect(r.estado).toBe(200);
    expect(r.datos.enviadas).toBe(1);
    const aviso = avisos.find((x) => x.to === `ExponentPushToken[${a.id}]`);
    expect(aviso?.title).toBe(TEXTO_PRUEBA.es.titulo);
    expect(aviso?.body).toBe('PRUEBA DE TIMBRE · toca Aceptar para confirmar que te llegó');
    // El mismo sonido y el mismo canal que una oferta real (conductor con el canal de ofertas).
    expect(aviso).toMatchObject({ channelId: 'ofertas', sound: 'oferta_larga.wav' });
    expect(aviso?.data?.tipo).toBe('oferta_operacion');
    expect(esIdPrueba(String(aviso?.data?.operacionId))).toBe(true);
    // El ticket de Expo queda guardado como el de una oferta real (para pedir su recibo de entrega).
    const t = await e.m.DB.prepare(
      "SELECT aviso_id FROM avisos_recibos WHERE usuario_id = ? AND aviso_id LIKE 'oferta:ptb_%'",
    )
      .bind(a.id)
      .first<{ aviso_id: string }>();
    expect(t?.aviso_id).toContain(String(aviso?.data?.operacionId));
  });

  it('llega a conectados y desconectados; el que no tiene teléfono sale como «sin aviso»', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const on = await conductor(e);
    const off = await conductor(e, { conectado: false });
    const sin = await conductor(e, { telefono: false });
    const r = await probar(e);
    expect(r.datos.enviadas).toBe(3);
    expect(avisos.map((x) => x.to).sort()).toEqual(
      [`ExponentPushToken[${on.id}]`, `ExponentPushToken[${off.id}]`].sort(),
    );
    expect(fila(r, sin.id)?.estado).toBe('sin_aviso');
    expect(fila(r, off.id)).toMatchObject({ conectado: false });
  });

  it('con las apps ya instaladas: sale en la lista de ofertas de siempre, sin precio, y se marca como vista', async () => {
    const e = await escenario();
    capturarAvisos();
    const a = await conductor(e);
    await probar(e);
    const r = await ofertasDe(e, a.token);
    expect(r.datos.ofertas).toHaveLength(1);
    const o = r.datos.ofertas[0];
    expect(esIdPrueba(o.operacionId)).toBe(true);
    expect(o).toMatchObject({
      servicioId: 'moto',
      gananciaCentavos: 0,
      comisionDivoox: 0,
      tarifaServicio: 0,
      origen: 'PRUEBA DE TIMBRE · toca Aceptar para confirmar que te llegó',
    });
    expect(o.segundosRestantes).toBeGreaterThan(0);
    const v = await leer(e);
    expect(fila(v, a.id)?.estado).toBe('vista');
  });

  it('en inglés la oferta y el aviso dicen la prueba en inglés', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const a = await conductor(e, { version: '0.1.159' });
    await e.m.DB.prepare("UPDATE dispositivos SET idioma = 'en' WHERE usuario_id = ?")
      .bind(a.id)
      .run();
    await probar(e);
    expect(avisos.find((x) => x.to.includes(a.id))?.title).toBe(TEXTO_PRUEBA.en.titulo);
    const o = (await ofertasDe(e, a.token, 'en')).datos.ofertas[0];
    expect(o.origen).toBe(TEXTO_PRUEBA.en.cuerpo);
  });

  it('el toque del aviso ve la prueba como una oferta disponible', async () => {
    const e = await escenario();
    capturarAvisos();
    const a = await conductor(e);
    await probar(e);
    const id = (await ofertasDe(e, a.token)).datos.ofertas[0].operacionId as string;
    const r = await e.m.llamar('GET', `/datos/conductor/ofertas/${id}/estado`, undefined, a.token);
    expect(r.estado).toBe(200);
    expect(r.datos.disponible).toBe(true);
  });
});

describe('C-PRUEBA-TIMBRE: no es un viaje', () => {
  it('aceptar cuenta «Me llegó» y no crea viaje, oferta real, ocupación, cobro, comisión ni cambia al conductor', async () => {
    const e = await escenario();
    capturarAvisos();
    const a = await conductor(e);
    await e.m.DB.prepare('UPDATE repartidores SET puntos = 7 WHERE usuario_id = ?')
      .bind(a.id)
      .run();
    const antes = await contar(e);
    const yoAntes = await e.m.DB.prepare('SELECT * FROM repartidores WHERE usuario_id = ?')
      .bind(a.id)
      .first();
    await probar(e);
    const id = (await ofertasDe(e, a.token)).datos.ofertas[0].operacionId as string;
    expect(await a.paso(id, 'aceptar')).toBe(200);
    expect(await contar(e)).toEqual(antes);
    const yoDespues = await e.m.DB.prepare('SELECT * FROM repartidores WHERE usuario_id = ?')
      .bind(a.id)
      .first();
    expect(yoDespues).toEqual(yoAntes);
    const v = await leer(e);
    expect(fila(v, a.id)).toMatchObject({
      estado: 'verificado',
      respuesta: 'aceptada',
      confirmadaEn: expect.any(String),
    });
    expect((fila(v, a.id) as unknown as { segundos: number }).segundos).toBeGreaterThanOrEqual(0);
    // Ya no sale en su pantalla y un segundo toque no rompe nada.
    expect((await ofertasDe(e, a.token)).datos.ofertas).toHaveLength(0);
    expect(await a.paso(id, 'aceptar')).toBe(200);
  });

  it('rechazarla no mueve el despacho ni cuenta en su contra; ignorarla tampoco', async () => {
    const e = await escenario();
    capturarAvisos();
    const rechaza = await conductor(e);
    const ignora = await conductor(e);
    const antes = await contar(e);
    await probar(e);
    const id = (await ofertasDe(e, rechaza.token)).datos.ofertas[0].operacionId as string;
    expect(await rechaza.paso(id, 'rechazar')).toBe(200);
    // Vence sin respuesta.
    await e.m.DB.prepare(
      "UPDATE pruebas_timbre SET expira_en = datetime('now', '-5 seconds')",
    ).run();
    expect((await ofertasDe(e, ignora.token)).datos.ofertas).toHaveLength(0);
    expect(await contar(e)).toEqual(antes);
    const sigue = await e.m.DB.prepare('SELECT conectado FROM repartidores WHERE usuario_id = ?')
      .bind(ignora.id)
      .first<{ conectado: number }>();
    expect(sigue?.conectado).toBe(1);
    const v = await leer(e);
    expect(fila(v, rechaza.id)?.estado).toBe('verificado');
    expect(fila(v, ignora.id)?.estado).toBe('sin_respuesta');
  });

  it('no puede tomar la prueba de otro conductor, ni una vencida', async () => {
    const e = await escenario();
    capturarAvisos();
    const a = await conductor(e);
    const b = await conductor(e);
    await probar(e);
    const id = (await ofertasDe(e, a.token)).datos.ofertas[0].operacionId as string;
    expect(await b.paso(id, 'aceptar')).toBe(409);
    await e.m.DB.prepare(
      "UPDATE pruebas_timbre SET expira_en = datetime('now', '-5 seconds')",
    ).run();
    expect(await a.paso(id, 'aceptar')).toBe(409);
  });
});

describe('C-PRUEBA-TIMBRE: cuidados', () => {
  it('nunca a quien está en un viaje u oferta real', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const pedir = async (token = e.cliente.token) => {
      const cot = (
        await e.m.llamar(
          'POST',
          '/datos/viajes/cotizar',
          { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
          token,
        )
      ).datos.cotizacion as { id: string };
      const v = await e.m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo' },
        token,
      );
      expect(v.estado).toBe(201);
      return v.datos.viaje.id as string;
    };
    // El primero está en un viaje de verdad (lo aceptó).
    const enViaje = await conductor(e);
    expect(await enViaje.paso(await pedir(), 'aceptar')).toBe(200);
    // El segundo tiene una oferta REAL abierta.
    const conOferta = await conductor(e);
    await pedir((await e.m.cuenta('cliente', 'Otra Pasajera')).token);
    const real = await e.m.DB.prepare(
      "SELECT conductor_id FROM ofertas_operacion WHERE estado = 'ofrecida'",
    ).first<{ conductor_id: string }>();
    expect(real?.conductor_id).toBe(conOferta.id);
    const libre = await conductor(e);
    avisos.length = 0;
    const r = await probar(e);
    const ocupados = (r.datos.omitidos as { conductorId: string; motivo: string }[])
      .filter((o) => o.motivo === 'ocupado')
      .map((o) => o.conductorId);
    expect(ocupados.sort()).toEqual([enViaje.id, conOferta.id].sort());
    expect(r.datos.enviadas).toBe(1);
    expect(avisos.map((x) => x.to)).toEqual([`ExponentPushToken[${libre.id}]`]);
    expect(fila(await leer(e), enViaje.id)?.estado).toBe('ocupado');
  });

  it('una oferta real le gana a la prueba abierta: la app ve la real y la prueba no sale', async () => {
    const e = await escenario();
    capturarAvisos();
    const a = await conductor(e);
    await probar(e);
    expect((await ofertasDe(e, a.token)).datos.ofertas[0].operacionId).toMatch(/^ptb_/);
    const cot = (
      await e.m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
        e.cliente.token,
      )
    ).datos.cotizacion as { id: string };
    const v = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      e.cliente.token,
    );
    expect(v.estado).toBe(201);
    const ofertas = (await ofertasDe(e, a.token)).datos.ofertas as { operacionId: string }[];
    expect(ofertas).toHaveLength(1);
    expect(ofertas[0]!.operacionId).toBe(v.datos.viaje.id);
  });

  it('una prueba por conductor cada 24 horas; «Repetir a los que faltan» no toca a quien ya confirmó', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const confirma = await conductor(e);
    const falta = await conductor(e);
    await probar(e);
    const id = (await ofertasDe(e, confirma.token)).datos.ofertas[0].operacionId as string;
    expect(await confirma.paso(id, 'aceptar')).toBe(200);
    // Otra vez «todos»: nadie recibe nada (ya tuvieron una hoy).
    avisos.length = 0;
    const otra = await probar(e, 'todos');
    expect(otra.datos.enviadas).toBe(0);
    expect(avisos).toHaveLength(0);
    // La del que falta sigue abierta: «faltan» no le manda otra encima.
    const abierta = await probar(e, 'faltan');
    expect(abierta.datos.enviadas).toBe(0);
    // Vence la del que no respondió y pasa un rato: ahora sí, solo a él.
    // (La guardia de ritmo de las tandas deja salir una nueva pasados unos segundos de la última.)
    await e.m.DB.prepare(
      "UPDATE pruebas_timbre SET creada_en = datetime('now', '-30 seconds') WHERE conductor_id <> ?",
    )
      .bind(falta.id)
      .run();
    await e.m.DB.prepare(
      "UPDATE pruebas_timbre SET expira_en = datetime('now', '-5 minutes'), creada_en = datetime('now', '-6 minutes') WHERE conductor_id = ?",
    )
      .bind(falta.id)
      .run();
    avisos.length = 0;
    const faltan = await probar(e, 'faltan');
    expect(faltan.datos.enviadas).toBe(1);
    expect(avisos.map((x) => x.to)).toEqual([`ExponentPushToken[${falta.id}]`]);
    const v = await leer(e);
    expect(fila(v, confirma.id)?.estado).toBe('verificado');
    expect(
      (v.datos.conductores as { repeticion: number; conductorId: string }[]).find(
        (x) => x.conductorId === falta.id,
      )?.repeticion,
    ).toBe(1);
    // Pasadas 24 horas, quien ya confirmó vuelve a poder probarse (otro día).
    await e.m.DB.prepare(
      "UPDATE pruebas_timbre SET creada_en = datetime('now', '-25 hours'), expira_en = datetime('now', '-25 hours')",
    ).run();
    const manana = await probar(e, 'todos');
    expect(manana.datos.enviadas).toBe(2);
  });

  it('«faltan» sin una primera prueba no manda nada (no es la prueba de todos)', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    await conductor(e);
    const r = await probar(e, 'faltan');
    expect(r.datos.enviadas).toBe(0);
    expect(avisos).toHaveLength(0);
  });
});

describe('C-PRUEBA-TIMBRE: el resultado de cada conductor', () => {
  it('dice la versión de su app, si tiene el canal de ofertas, si el aviso llegó y qué falta', async () => {
    const e = await escenario();
    capturarAvisos();
    const a = await conductor(e, { version: '27.1.0' });
    const b = await conductor(e, { version: '25.0.0' });
    await e.m.DB.prepare('UPDATE dispositivos SET capacidades = NULL WHERE usuario_id = ?')
      .bind(b.id)
      .run();
    await probar(e);
    // Expo dijo que el aviso de A se entregó, y A no tocó nada: «el aviso llegó pero la app no la mostró».
    await e.m.DB.prepare("UPDATE avisos_recibos SET estado = 'entregado' WHERE usuario_id = ?")
      .bind(a.id)
      .run();
    // Y el de B falló (el teléfono ya no existe).
    await e.m.DB.prepare(
      "UPDATE avisos_recibos SET estado = 'fallo', error = 'DeviceNotRegistered' WHERE usuario_id = ?",
    )
      .bind(b.id)
      .run();
    const v = await leer(e);
    expect(fila(v, a.id)).toMatchObject({
      versionApp: '27.1.0',
      canalOfertas: true,
      estado: 'abierta',
      recibo: 'entregado',
    });
    expect(fila(v, b.id)).toMatchObject({
      versionApp: '25.0.0',
      canalOfertas: false,
      estado: 'aviso_fallo',
      reciboError: 'DeviceNotRegistered',
    });
    await e.m.DB.prepare(
      "UPDATE pruebas_timbre SET expira_en = datetime('now', '-5 seconds')",
    ).run();
    const despues = await leer(e);
    expect(fila(despues, a.id)?.estado).toBe('aviso_llego');
    expect(despues.datos.resumen.faltan).toBe(2);
  });

  it('solo quien tiene permiso lo manda, y solo en las ciudades de su alcance', async () => {
    const e = await escenario();
    const cli = await e.m.llamar(
      'POST',
      '/datos/admin/prueba-timbre',
      { zona: ZONA, servicio: 'moto' },
      e.cliente.token,
    );
    expect(cli.estado).toBeGreaterThanOrEqual(401);
    expect(cli.estado).toBeLessThanOrEqual(403);
    const noExiste = await probar(e, 'todos', 'moto', 'ZZ-NO-EXISTE');
    expect(noExiste.estado).toBe(404);
    const malo = await probar(e, 'todos', 'comida');
    expect(malo.estado).toBe(400);
  });
});
