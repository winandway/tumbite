import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { cambiarEstadoViaje, repartirOperaciones } from './operaciones';
import {
  CODIGO_VIAJE_NO_ES_TUYO,
  MINUTOS_SIGUES_EN_CAMINO,
  TIPO_AVISO_SIGUES_EN_CAMINO,
  senalDelConductor,
  textoSiguesEnCamino,
} from './unViajeUnConductor';
import { recorridoDeMas } from './rutas/operacion';
import { guardarEstadoPlantilla } from './whatsappFalta';
import { AVISO } from './whatsappPlantillasAvisos';

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard vía Gerencia) — todos los países, Moto, Carro
 * y Envíos. «Cuando el conductor acepte la carrera, no se la quite, a menos que el cliente cancele la
 * carrera o el mismo conductor la cancele… que no se la quite por falta de conexión».
 *
 * Caso real (viaje c3339768): el reloj le quitó el viaje al conductor a los 8 minutos sin ubicación;
 * el pasajero canceló y volvió a pedir dos veces; pasaron tres conductores. Cada prueba de abajo se
 * vio en ROJO reintroduciendo la regla vieja (salidas en el bloc de la sesión, rojo-un-viaje-*.txt).
 */
afterEach(() => vi.unstubAllGlobals());

const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
};

type Llamadas = { expo: number; whatsapp: { nombre: string; valores: string[] }[] };
function simular(): Llamadas {
  const l: Llamadas = { expo: 0, whatsapp: [] };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('exp.host')) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      l.expo += n;
      return new Response(
        JSON.stringify({ data: Array.from({ length: n }, () => ({ status: 'ok' })) }),
        { status: 200 },
      );
    }
    if (u.includes('graph.facebook.com') && init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as {
        template: { name: string; components?: { parameters?: { text?: string }[] }[] };
      };
      l.whatsapp.push({
        nombre: b.template.name,
        valores: (b.template.components ?? []).flatMap((c) =>
          (c.parameters ?? []).map((p) => p.text ?? ''),
        ),
      });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.u${l.whatsapp.length}` }] }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 200 });
  });
  return l;
}

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };

async function escenario(opciones: { conApp: boolean } = { conApp: true }) {
  const llamadas = simular();
  const m = mundo(META, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.llamar('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: 'US-FL-MIAMI',
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const cond = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const prepararCelular = async (id: string, conApp: boolean, tel: string) => {
    if (conApp)
      await q(
        "INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES (?, ?, 'android', 'repartidor')",
        `ExponentPushToken[${id}]`,
        id,
      );
    // Confirmó su celular por WhatsApp (la regla de permiso de la pieza de avisos).
    await q(
      "UPDATE usuarios SET idioma = 'es', telefono = ?, telefono_verificado_en = datetime('now', '-1 hour') WHERE id = ?",
      tel,
      id,
    );
    await q(
      `INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, enviados_hoy, canal, referencia)
       VALUES (?, ?, '-', 5, 1, 'whatsapp', ?)`,
      id,
      tel,
      `wamid.codigo-${id}`,
    );
  };
  await prepararCelular(cond.id, opciones.conApp, '+13055550123');
  const aprobar = async (nombre: string) =>
    guardarEstadoPlantilla(m.DB, nombre, 'es', {
      estado: 'APPROVED',
      categoria: 'UTILITY',
      motivo: null,
      fuente: 'meta',
    });
  const pedir = async () => {
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    return m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      cliente.token,
    );
  };
  const id = (await pedir()).datos.viaje.id as string;
  expect(await cond.paso(id, 'aceptar')).toBe(200);
  /** El conductor lleva `min` minutos sin mandar su ubicación (y el viaje, asignado desde antes). */
  const sinUbicacion = async (min: number) => {
    await q(
      `UPDATE repartidores SET ubicacion_en = datetime('now', '-${min} minutes') WHERE usuario_id = ?`,
      cond.id,
    );
    await q(
      `UPDATE viajes SET asignado_en = datetime('now', '-${min + 1} minutes') WHERE operacion_id = ?`,
      id,
    );
  };
  const reloj = () => repartirOperaciones(m.extra as unknown as Env, m.DB);
  const avisosDe = async (usuario: string, filtro: string) =>
    (
      await m.DB.prepare(
        `SELECT titulo_es, cuerpo_es, titulo_en, cuerpo_en FROM avisos_enviados
          WHERE usuario_id = ?1 AND (json_extract(datos_json, '$.tipo') = ?2 OR json_extract(datos_json, '$.paso') = ?2)`,
      )
        .bind(usuario, filtro)
        .all<{ titulo_es: string; cuerpo_es: string; titulo_en: string; cuerpo_en: string }>()
    ).results;
  const viaje = async () =>
    m.DB.prepare(
      'SELECT v.estado, o.conductor_id FROM viajes v JOIN operaciones o ON o.id = v.operacion_id WHERE o.id = ?',
    )
      .bind(id)
      .first<{ estado: string; conductor_id: string | null }>();
  let n = 0;
  const comoConductor = (token: string, ruta: string, cuerpo: unknown = {}) =>
    m.llamar('POST', ruta, cuerpo, token, { 'idempotency-key': `clave-uvuc-${++n}` });
  const comoCliente = (ruta: string, cuerpo: unknown = {}) =>
    m.llamar('POST', ruta, cuerpo, cliente.token, { 'idempotency-key': `clave-cli-${++n}` });
  return {
    m,
    q,
    cliente,
    cond,
    id,
    llamadas,
    aprobar,
    pedir,
    sinUbicacion,
    reloj,
    avisosDe,
    viaje,
    comoConductor,
    comoCliente,
    prepararCelular,
  };
}

describe('C-UN-VIAJE-UN-CONDUCTOR · la falta de señal NUNCA quita un viaje aceptado', () => {
  it('30 minutos sin ubicación con el viaje asignado: sigue siendo suyo (corte largo)', async () => {
    const e = await escenario();
    await e.sinUbicacion(30);
    await e.reloj();
    await e.reloj();
    expect(await e.viaje()).toEqual({ estado: 'asignado', conductor_id: e.cond.id });
  });

  it('también ya en la recogida («llegué») y con cortes cortos repetidos', async () => {
    const e = await escenario();
    expect(await e.cond.paso(e.id, 'llegue')).toBe(200);
    for (const min of [1, 6, 2, 12, 45]) {
      await e.sinUbicacion(min);
      await e.reloj();
    }
    expect(await e.viaje()).toEqual({ estado: 'conductor_llego', conductor_id: e.cond.id });
  });

  it('la base tampoco deja que el sistema lo devuelva a «buscando» (la regla vieja ya no entra)', async () => {
    const e = await escenario();
    await expect(
      cambiarEstadoViaje(e.m.DB, {
        operacionId: e.id,
        desde: 'asignado',
        hacia: 'buscando',
        actor: 'sistema',
        actorId: null,
        clave: `sin-senal:${e.id}`,
        motivo: 'sin_senal',
      }),
    ).rejects.toThrow(/transicion_de_viaje_no_permitida/);
    expect(await e.viaje()).toEqual({ estado: 'asignado', conductor_id: e.cond.id });
  });
});

describe('C-UN-VIAJE-UN-CONDUCTOR · «¿Sigues en camino?» solo informa', () => {
  it('a los 4 minutos, con avisos de Driver: UN aviso por la app, nada por WhatsApp y el viaje sigue suyo', async () => {
    const e = await escenario({ conApp: true });
    await e.aprobar(AVISO.conductorSiguesEnCamino);
    const expoAntes = e.llamadas.expo;
    await e.sinUbicacion(MINUTOS_SIGUES_EN_CAMINO + 1);
    await e.reloj();
    await e.reloj();
    const avisos = await e.avisosDe(e.cond.id, TIPO_AVISO_SIGUES_EN_CAMINO);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.titulo_es).toBe('¿Sigues en camino?');
    expect(avisos[0]?.cuerpo_es).toContain('sigue siendo tuyo');
    expect(avisos[0]?.titulo_en).toBe('Are you still on your way?');
    expect(e.llamadas.expo).toBe(expoAntes + 1);
    expect(e.llamadas.whatsapp).toEqual([]);
    expect(await e.viaje()).toEqual({ estado: 'asignado', conductor_id: e.cond.id });
  });

  it('sin avisos de Driver: va por WhatsApp de utilidad, una sola vez', async () => {
    const e = await escenario({ conApp: false });
    await e.aprobar(AVISO.conductorSiguesEnCamino);
    await e.sinUbicacion(MINUTOS_SIGUES_EN_CAMINO + 1);
    await e.reloj();
    await e.reloj();
    expect(e.llamadas.whatsapp.map((w) => w.nombre)).toEqual([AVISO.conductorSiguesEnCamino]);
    expect(await e.avisosDe(e.cond.id, TIPO_AVISO_SIGUES_EN_CAMINO)).toHaveLength(1);
  });

  it('sin la plantilla aprobada en Meta no sale WhatsApp y el registro lo dice', async () => {
    const e = await escenario({ conApp: false });
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await e.sinUbicacion(MINUTOS_SIGUES_EN_CAMINO + 1);
    await e.reloj();
    expect(e.llamadas.whatsapp).toEqual([]);
    expect(aviso.mock.calls.flat().join(' ')).toContain(AVISO.conductorSiguesEnCamino);
  });

  it('antes de los 3 minutos no se avisa nada', async () => {
    const e = await escenario();
    await e.sinUbicacion(1);
    await e.reloj();
    expect(await e.avisosDe(e.cond.id, TIPO_AVISO_SIGUES_EN_CAMINO)).toHaveLength(0);
  });

  it('en un envío habla del envío y del cliente', () => {
    expect(textoSiguesEnCamino(true, 'es').cuerpo).toContain('El envío sigue siendo tuyo');
    expect(textoSiguesEnCamino(true, 'en').cuerpo).toContain('so the customer can see you');
  });
});

describe('C-UN-VIAJE-UN-CONDUCTOR · el pasajero ve «señal débil» con el último punto', () => {
  it('a los 3 minutos sin ubicación: señal débil, minutos y el último punto en el mapa; el botón «Buscar otro» está', async () => {
    const e = await escenario();
    await e.sinUbicacion(3);
    const v = (await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token)).datos
      .viaje;
    expect(v.estado).toBe('asignado');
    expect(v.conductor.senal).toEqual({ debil: true, minutos: 3 });
    expect(v.conductor.ubicacion).toEqual({ lat: ORIGEN.lat, lng: ORIGEN.lng });
    expect(v.puedePedirOtro).toBe(true);
  });

  it('con señal al día, nada de «señal débil»', async () => {
    const e = await escenario();
    const v = (await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token)).datos
      .viaje;
    expect(v.conductor.senal.debil).toBe(false);
  });

  it('la regla de mostrar: desde 2 minutos, y solo con el viaje aceptado', () => {
    expect(senalDelConductor('asignado', 1.9).debil).toBe(false);
    expect(senalDelConductor('asignado', 2).debil).toBe(true);
    expect(senalDelConductor('en_curso', 7.4)).toEqual({ debil: true, minutos: 7 });
    expect(senalDelConductor('buscando', 30).debil).toBe(false);
  });
});

describe('C-UN-VIAJE-UN-CONDUCTOR · solo el pasajero o el conductor cambian al conductor', () => {
  it('«Buscar otro conductor»: el viaje vuelve a buscar sin cargo y el conductor ve al instante que ya no es suya', async () => {
    const e = await escenario({ conApp: false });
    await e.aprobar(AVISO.conductorCarreraYaNoEsTuya);
    await e.sinUbicacion(4);
    await e.m.DB.prepare(
      "UPDATE viajes SET origen_direccion = 'Calle 5 · Ref.: portón negro' WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    const r = await e.comoCliente(`/datos/viajes/${e.id}/otro-conductor`);
    expect(r.estado).toBe(200);
    expect(await e.viaje()).toEqual({ estado: 'buscando', conductor_id: null });
    const [a] = await e.avisosDe(e.cond.id, 'otro_conductor_pedido');
    expect(a?.titulo_es).toBe('Esta carrera ya no es tuya, no vayas');
    expect(a?.cuerpo_es).toBe(
      'El pasajero pidió otro conductor. Quedas libre para recibir otras ofertas.',
    );
    expect(a?.titulo_en).toBe('This ride is no longer yours. Don’t go.');
    // Sin avisos de Driver en el celular: WhatsApp de respaldo con el porqué.
    expect(e.llamadas.whatsapp).toEqual([
      {
        nombre: AVISO.conductorCarreraYaNoEsTuya,
        valores: ['Conductor', 'El pasajero pidió otro conductor.'],
      },
    ]);
    // Su app, al preguntar por su viaje, recibe `perdido` (la pantalla roja).
    const actual = (
      await e.m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, e.cond.token)
    ).datos;
    expect(actual.operacion).toBeNull();
    // C-REFERENCIA-PRIVADA: ya no es suyo; deja de ver la referencia de la persona.
    expect(actual.perdido).toMatchObject({
      id: e.id,
      motivo: 'cliente_pidio_otro',
      envio: false,
      recogida: 'Calle 5',
    });
    // Y no se le vuelve a ofrecer a él.
    await e.reloj();
    const ofertas = (
      await e.m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, e.cond.token)
    ).datos;
    expect(JSON.stringify(ofertas)).not.toContain(e.id);
  });

  it('el pasajero cancela: el conductor recibe «Esta carrera ya no es tuya, no vayas» (app y WhatsApp de respaldo) y su pantalla roja', async () => {
    const e = await escenario({ conApp: false });
    await e.aprobar(AVISO.conductorCarreraYaNoEsTuya);
    expect((await e.comoCliente(`/datos/viajes/${e.id}/cancelar`)).estado).toBe(200);
    const [a] = await e.avisosDe(e.cond.id, 'cancelado_pasajero');
    expect(a?.titulo_es).toBe('Esta carrera ya no es tuya, no vayas');
    expect(a?.cuerpo_es).toBe(
      'El pasajero canceló el viaje. Quedas libre para recibir otras ofertas.',
    );
    expect(e.llamadas.whatsapp.map((w) => w.nombre)).toEqual([AVISO.conductorCarreraYaNoEsTuya]);
    const actual = (
      await e.m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, e.cond.token)
    ).datos;
    expect(actual.perdido).toMatchObject({ id: e.id, motivo: 'cliente_cancelo' });
  });

  it('con avisos de Driver en el celular, el aviso va por la app y no por WhatsApp', async () => {
    const e = await escenario({ conApp: true });
    await e.aprobar(AVISO.conductorCarreraYaNoEsTuya);
    expect((await e.comoCliente(`/datos/viajes/${e.id}/cancelar`)).estado).toBe(200);
    expect(await e.avisosDe(e.cond.id, 'cancelado_pasajero')).toHaveLength(1);
    expect(e.llamadas.whatsapp).toEqual([]);
  });

  it('ya empezado, no se puede pedir otro conductor', async () => {
    const e = await escenario();
    expect(await e.cond.paso(e.id, 'llegue')).toBe(200);
    await e.q('UPDATE viajes SET pin_requerido = 0 WHERE operacion_id = ?', e.id);
    expect(await e.cond.paso(e.id, 'iniciar')).toBe(200);
    const r = await e.comoCliente(`/datos/viajes/${e.id}/otro-conductor`);
    expect(r.estado).toBe(409);
    expect(await e.viaje()).toEqual({ estado: 'en_curso', conductor_id: e.cond.id });
  });

  it('un viaje que sigue con su conductor no da `perdido`', async () => {
    const e = await escenario();
    const actual = (
      await e.m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, e.cond.token)
    ).datos;
    expect(actual.operacion?.id).toBe(e.id);
    expect(actual.perdido).toBeUndefined();
  });
});

describe('C-UN-VIAJE-UN-CONDUCTOR · nunca dos conductores con el mismo viaje', () => {
  it('dos conductores aceptan a la vez: uno solo se lo lleva', async () => {
    const e = await escenario();
    // Un viaje nuevo ofrecido a los dos al mismo tiempo.
    expect((await e.comoCliente(`/datos/viajes/${e.id}/cancelar`)).estado).toBe(200);
    const otro = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const nuevo = (await e.pedir()).datos.viaje.id as string;
    for (const c of [e.cond, otro])
      await e.q(
        `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en)
         VALUES (?, ?, ?, 'ofrecida', datetime('now', '+1 minute'))
         ON CONFLICT(operacion_id, conductor_id) DO UPDATE SET estado = 'ofrecida', expira_en = excluded.expira_en`,
        nuevo,
        c.id,
        c.vehiculo,
      );
    const [a, b] = await Promise.all([e.cond.paso(nuevo, 'aceptar'), otro.paso(nuevo, 'aceptar')]);
    expect([a, b].filter((s) => s === 200)).toHaveLength(1);
    const activos = await e.m.DB.prepare(
      `SELECT COUNT(*) AS n FROM asignaciones_operacion WHERE operacion_id = ? AND fin IS NULL`,
    )
      .bind(nuevo)
      .first<{ n: number }>();
    expect(Number(activos?.n)).toBe(1);
  });

  it('el conductor que ya no es el dueño: su «llegué», «inicié» y su ubicación se rechazan con `viaje_no_es_tuyo`', async () => {
    const e = await escenario();
    const otro = await conductorDeMoto(e.m, ORIGEN, 'US-FL-MIAMI', 'carro');
    expect((await e.comoCliente(`/datos/viajes/${e.id}/otro-conductor`)).estado).toBe(200);
    await e.q(
      `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en)
       VALUES (?, ?, ?, 'ofrecida', datetime('now', '+1 minute'))
       ON CONFLICT(operacion_id, conductor_id) DO UPDATE SET estado = 'ofrecida', expira_en = excluded.expira_en`,
      e.id,
      otro.id,
      otro.vehiculo,
    );
    expect(await otro.paso(e.id, 'aceptar')).toBe(200);
    // El primero vuelve con señal y la app manda lo que tenía guardado.
    for (const paso of ['llegue', 'iniciar']) {
      const r = await e.comoConductor(e.cond.token, `/datos/conductor/operaciones/${e.id}/${paso}`);
      expect(r.estado).toBe(409);
      expect(r.datos.codigo).toBe(CODIGO_VIAJE_NO_ES_TUYO);
      expect(r.datos.error).toContain('no longer yours');
    }
    const u = await e.comoConductor(e.cond.token, '/datos/repartidor/ubicacion', {
      ...ORIGEN,
      viajeId: e.id,
    });
    expect(u.estado).toBe(409);
    expect(u.datos.codigo).toBe(CODIGO_VIAJE_NO_ES_TUYO);
    const lote = await e.comoConductor(e.cond.token, '/datos/repartidor/ubicaciones', {
      puntos: [ORIGEN, ORIGEN],
      viajeId: e.id,
    });
    expect(lote.estado).toBe(409);
    expect(lote.datos.codigo).toBe(CODIGO_VIAJE_NO_ES_TUYO);
    // El dueño sigue siendo el segundo, y él sí puede.
    expect(await e.viaje()).toEqual({ estado: 'asignado', conductor_id: otro.id });
    expect(await otro.paso(e.id, 'llegue')).toBe(200);
  });
});

describe('C-UBICACION-VIAJE-TERMINADO · la ubicación tardía de quien acaba de terminar su viaje', () => {
  /** El viaje llega a «terminada» por el camino de verdad: llegué, código del pasajero, inicié, terminé. */
  async function terminado() {
    const e = await escenario();
    expect(await e.cond.paso(e.id, 'llegue')).toBe(200);
    const pin = (await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token)).datos
      .viaje.pin;
    expect(await e.cond.paso(e.id, 'iniciar', { pin })).toBe(200);
    expect(await e.cond.paso(e.id, 'terminar')).toBe(200);
    return e;
  }

  it('la ubicación (suelta o en lote) con el viaje que él mismo terminó se recibe, nunca `viaje_no_es_tuyo`', async () => {
    const e = await terminado();
    const u = await e.comoConductor(e.cond.token, '/datos/repartidor/ubicacion', {
      ...ORIGEN,
      viajeId: e.id,
    });
    expect(u.estado).toBe(200);
    expect(u.datos.codigo).not.toBe(CODIGO_VIAJE_NO_ES_TUYO);
    const lote = await e.comoConductor(e.cond.token, '/datos/repartidor/ubicaciones', {
      puntos: [ORIGEN, ORIGEN],
      viajeId: e.id,
    });
    expect(lote.estado).toBe(200);
    expect(lote.datos.codigo).not.toBe(CODIGO_VIAJE_NO_ES_TUYO);
  });

  it('quien suelta el viaje él mismo tampoco recibe «ya no es tuyo» por su ubicación de después', async () => {
    const e = await escenario();
    expect(await e.cond.paso(e.id, 'liberar', { motivo: 'prueba' })).toBe(200);
    const u = await e.comoConductor(e.cond.token, '/datos/repartidor/ubicacion', {
      ...ORIGEN,
      viajeId: e.id,
    });
    expect(u.estado).toBe(200);
  });

  it('no abre la puerta: el viaje cancelado por el pasajero, o el de otro conductor, sigue rechazándose', async () => {
    const e = await escenario();
    expect((await e.comoCliente(`/datos/viajes/${e.id}/cancelar`)).estado).toBe(200);
    const cancelado = await e.comoConductor(e.cond.token, '/datos/repartidor/ubicacion', {
      ...ORIGEN,
      viajeId: e.id,
    });
    expect(cancelado.estado).toBe(409);
    expect(cancelado.datos.codigo).toBe(CODIGO_VIAJE_NO_ES_TUYO);
    const t = await terminado();
    const otro = await conductorDeMoto(t.m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const ajeno = await t.comoConductor(otro.token, '/datos/repartidor/ubicacion', {
      ...ORIGEN,
      viajeId: t.id,
    });
    expect(ajeno.estado).toBe(409);
    expect(ajeno.datos.codigo).toBe(CODIGO_VIAJE_NO_ES_TUYO);
  });
});

describe('C-UN-VIAJE-UN-CONDUCTOR · puntos guardados sin señal, mandados en lote', () => {
  it('el lote del dueño se recibe y la última posición cuenta como señal', async () => {
    const e = await escenario();
    await e.sinUbicacion(10);
    const puntos = [0, 1, 2, 3].map((k) => ({
      lat: ORIGEN.lat + k * 0.001,
      lng: ORIGEN.lng,
      precision: 8,
      edadMs: (3 - k) * 5000,
    }));
    const r = await e.comoConductor(e.cond.token, '/datos/repartidor/ubicaciones', {
      puntos,
      viajeId: e.id,
    });
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ ok: true, recibidos: 4 });
    const v = (await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token)).datos
      .viaje;
    expect(v.conductor.senal.debil).toBe(false);
    expect(await e.viaje()).toEqual({ estado: 'asignado', conductor_id: e.cond.id });
  });

  it('el recorrido de más del camino sobre la recta (sin temblores ni saltos imposibles)', () => {
    const desde = { lat: 0, lng: 0 };
    // Ida y vuelta a ~111 m: la recta es 0, el camino ~222 m.
    expect(recorridoDeMas(desde, [{ lat: 0.001, lng: 0 }, desde])).toBeGreaterThan(200);
    // Un salto de más de 2 km no cuenta.
    expect(recorridoDeMas(desde, [{ lat: 1, lng: 0 }, desde])).toBe(0);
  });
});

describe('C-UN-VIAJE-UN-CONDUCTOR · nunca un pedido repetido', () => {
  it('con una carrera activa, pedir otra igual se rechaza y devuelve la activa con su conductor y su placa', async () => {
    const e = await escenario();
    const r = await e.pedir();
    expect(r.estado).toBe(409);
    expect(r.datos.codigo).toBe('carrera_activa');
    expect(r.datos.viaje.id).toBe(e.id);
    expect(r.datos.viaje.conductor.nombre).toBe('Conductor');
    expect(r.datos.viaje.conductor.placa).toMatch(/^M/);
    const cuantos = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM operaciones WHERE cliente_id = ? AND estado_general IN ('buscando','asignada','en_curso')",
    )
      .bind(e.cliente.id)
      .first<{ n: number }>();
    expect(Number(cuantos?.n)).toBe(1);
  });
});
