import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import type { Env } from './env';
import { SEGUNDOS_TIMBRE, llamadaAppDelViaje, telefonoDelOtro } from './rutas/llamadaApp';

/**
 * C-LLAMADA-APP (16 dic 2026): la llamada por internet de app a app entre el pasajero y el conductor
 * de un viaje. El servidor firma el permiso de LiveKit de cada llamada: solo para los dos del viaje,
 * solo con el viaje activo, solo en los países encendidos (o en el sitio de pruebas), sin números.
 */
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
/** Valores de mentira (no son de ninguna cuenta). */
const LLAVE_DE_MENTIRA = 'APIprueba123';
const LIVEKIT = {
  LIVEKIT_URL: 'wss://divoox-prueba.livekit.cloud',
  LIVEKIT_API_KEY: LLAVE_DE_MENTIRA,
  LIVEKIT_API_SECRET: 'x'.repeat(32),
};

type Push = { to: string; title: string; body: string; data: Record<string, string> };
/** Expo simulado: lo que sale como aviso al celular. */
function simular() {
  const avisos: Push[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const cuerpo = JSON.parse(String(init?.body)) as Push | Push[];
      avisos.push(...(Array.isArray(cuerpo) ? cuerpo : [cuerpo]));
      return new Response(JSON.stringify({ data: [{ status: 'ok', id: 'ticket-1' }] }));
    }
    return new Response('{}');
  });
  return avisos;
}
afterEach(() => vi.unstubAllGlobals());

const b64 = (s: string) =>
  JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>;

/** El permiso de LiveKit: su contenido y que la firma sea la del secreto del proyecto. */
async function leerPermiso(token: string) {
  const [cab, cuerpo, firma] = token.split('.') as [string, string, string];
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(LIVEKIT.LIVEKIT_API_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const bytes = Uint8Array.from(atob(firma.replace(/-/g, '+').replace(/_/g, '/')), (x) =>
    x.charCodeAt(0),
  );
  const valida = await crypto.subtle.verify(
    'HMAC',
    llave,
    bytes,
    new TextEncoder().encode(`${cab}.${cuerpo}`),
  );
  return { cabecera: b64(cab), datos: b64(cuerpo), valida };
}

async function escenario(opciones: { host?: string; livekit?: boolean } = {}) {
  const m = mundo(opciones.livekit === false ? {} : LIVEKIT, {
    ...(opciones.host ? { host: opciones.host } : {}),
  });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  const intruso = await m.cuenta('cliente', 'Otra Persona');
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
  // El pasajero tiene la app de clientes con avisos (para ver que la llamada le suena).
  await m.DB.prepare(
    "INSERT INTO dispositivos (usuario_id, token, plataforma, app) VALUES (?, 'ExponentPushToken[pasajero]', 'android', 'cliente')",
  )
    .bind(cliente.id)
    .run();
  const cond = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion;
  const id = (
    await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      cliente.token,
    )
  ).datos.viaje.id as string;
  expect(await cond.paso(id, 'aceptar')).toBe(200);
  const llamar = (token: string) => m.llamar('POST', `/datos/viajes/${id}/llamada-app`, {}, token);
  const contestar = (llamada: string, token: string) =>
    m.llamar('POST', `/datos/viajes/${id}/llamada-app/${llamada}/contestar`, {}, token);
  const terminar = (llamada: string, token: string) =>
    m.llamar('POST', `/datos/viajes/${id}/llamada-app/${llamada}/terminar`, {}, token);
  const estado = async (llamada: string, token: string) =>
    (await m.llamar('GET', `/datos/viajes/${id}/llamada-app/${llamada}`, undefined, token)).datos
      .estado as string;
  const delPasajero = async () =>
    (await m.llamar('GET', '/datos/viajes/actual', undefined, cliente.token)).datos.viaje
      .llamadaApp as { disponible: boolean; entrante: { id: string; de: string } | null };
  const delConductor = async () =>
    (await m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, cond.token)).datos
      .operacion.llamada_app as {
      disponible: boolean;
      entrante: { id: string; de: string } | null;
    };
  return {
    m,
    admin,
    cliente,
    intruso,
    cond,
    id,
    llamar,
    contestar,
    terminar,
    estado,
    delPasajero,
    delConductor,
  };
}

describe('C-LLAMADA-APP', () => {
  it('el conductor llama, suena en la app del pasajero, contesta y cuelgan; cada uno con su permiso firmado', async () => {
    const avisos = simular();
    const e = await escenario({ host: 'staging.tumbite.com' });
    expect((await e.delConductor()).disponible).toBe(true);
    const r = await e.llamar(e.cond.token);
    expect(r.estado).toBe(200);
    const ll = r.datos.llamada as {
      id: string;
      estado: string;
      url: string;
      sala: string;
      token: string;
    };
    expect(ll.estado).toBe('llamando');
    expect(ll.url).toBe(LIVEKIT.LIVEKIT_URL);
    expect(ll.sala).toBe(`viaje-${e.id}-${ll.id}`);
    // Ningún número de teléfono en lo que recibe la app.
    expect(JSON.stringify(r.datos)).not.toMatch(/\+\d{8,}/);
    const p = await leerPermiso(ll.token);
    expect(p.valida).toBe(true);
    expect(p.cabecera).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(p.datos).toMatchObject({
      iss: LIVEKIT.LIVEKIT_API_KEY,
      sub: 'conductor',
      video: {
        room: ll.sala,
        roomJoin: true,
        canPublishData: false,
        canPublishSources: ['microphone'],
      },
    });
    expect(Number(p.datos.exp) - Number(p.datos.nbf)).toBeLessThanOrEqual(11 * 60);

    // Suena en la app del pasajero: aviso con la llamada y, en su viaje, la llamada entrante.
    const aviso = avisos.find((a) => a.data?.llamadaApp === ll.id);
    expect(aviso?.to).toBe('ExponentPushToken[pasajero]');
    expect(aviso?.data).toMatchObject({ tipo: 'viaje', viajeId: e.id });
    expect(await e.delPasajero()).toMatchObject({
      disponible: true,
      entrante: { id: ll.id, de: 'conductor' },
    });
    // Al conductor no le «suena» su propia llamada.
    expect((await e.delConductor()).entrante).toBeNull();

    // Quien llama no puede contestar su propia llamada; el pasajero sí.
    expect((await e.contestar(ll.id, e.cond.token)).estado).toBe(404);
    const c = await e.contestar(ll.id, e.cliente.token);
    expect(c.estado).toBe(200);
    expect(c.datos.llamada.sala).toBe(ll.sala);
    const pp = await leerPermiso(c.datos.llamada.token as string);
    expect(pp.valida).toBe(true);
    expect(pp.datos).toMatchObject({ sub: 'pasajero', video: { room: ll.sala } });
    expect(await e.estado(ll.id, e.cond.token)).toBe('en_curso');
    expect((await e.delPasajero()).entrante).toBeNull();

    expect((await e.terminar(ll.id, e.cliente.token)).datos.estado).toBe('terminada');
    expect(await e.estado(ll.id, e.cond.token)).toBe('terminada');
    // Queda en la ficha del viaje.
    const fila = await e.m.DB.prepare(
      'SELECT de_rol, estado FROM llamadas_viaje WHERE operacion_id = ?',
    )
      .bind(e.id)
      .all<{ de_rol: string; estado: string }>();
    expect(fila.results).toEqual([{ de_rol: 'conductor', estado: 'app_terminada' }]);
  });

  it('nadie más entra: otra cuenta no llama, no contesta, no ve ni cuelga la llamada', async () => {
    simular();
    const e = await escenario({ host: 'staging.tumbite.com' });
    const ll = (await e.llamar(e.cliente.token)).datos.llamada as { id: string };
    expect((await e.llamar(e.intruso.token)).estado).toBe(404);
    expect((await e.contestar(ll.id, e.intruso.token)).estado).toBe(404);
    expect((await e.terminar(ll.id, e.intruso.token)).estado).toBe(404);
    const ver = await e.m.llamar(
      'GET',
      `/datos/viajes/${e.id}/llamada-app/${ll.id}`,
      undefined,
      e.intruso.token,
    );
    expect(ver.estado).toBe(404);
    // El conductor la rechaza: la llamada queda rechazada para quien llamó.
    expect((await e.terminar(ll.id, e.cond.token)).datos.estado).toBe('rechazada');
    expect(await e.estado(ll.id, e.cliente.token)).toBe('rechazada');
  });

  it('si los dos tocan «Llamar» a la vez, quedan en la misma llamada', async () => {
    simular();
    const e = await escenario({ host: 'staging.tumbite.com' });
    const a = (await e.llamar(e.cond.token)).datos.llamada as { id: string; sala: string };
    const b = (await e.llamar(e.cliente.token)).datos.llamada as {
      id: string;
      sala: string;
      estado: string;
    };
    expect(b.id).toBe(a.id);
    expect(b.sala).toBe(a.sala);
    expect(b.estado).toBe('en_curso');
  });

  it(`sin contestar en ${SEGUNDOS_TIMBRE} s queda sin respuesta y ya no se puede contestar`, async () => {
    simular();
    const e = await escenario({ host: 'staging.tumbite.com' });
    const ll = (await e.llamar(e.cond.token)).datos.llamada as { id: string };
    await e.m.DB.prepare(
      "UPDATE llamadas_viaje SET creado_en = datetime('now', '-60 seconds') WHERE id = ?",
    )
      .bind(ll.id)
      .run();
    expect(await e.estado(ll.id, e.cond.token)).toBe('sin_respuesta');
    expect((await e.delPasajero()).entrante).toBeNull();
    expect((await e.contestar(ll.id, e.cliente.token)).estado).toBe(409);
    // Volver a llamar abre otra y deja la vieja cerrada como sin respuesta.
    const otra = (await e.llamar(e.cond.token)).datos.llamada as { id: string };
    expect(otra.id).not.toBe(ll.id);
    const vieja = await e.m.DB.prepare('SELECT estado FROM llamadas_viaje WHERE id = ?')
      .bind(ll.id)
      .first<{ estado: string }>();
    expect(vieja?.estado).toBe('app_sin_respuesta');
  });

  it('C-LLAMADA-SUENA: timbra por su canal y, si cuelga quien llamaba, el pasajero recibe la perdida', async () => {
    const avisos = simular() as (Push & { channelId: string; tag?: string })[];
    const e = await escenario({ host: 'staging.tumbite.com' });
    await e.m.DB.prepare(
      "UPDATE dispositivos SET capacidades = 'canal-llamada,canal-llamada-perdida' WHERE usuario_id = ?",
    )
      .bind(e.cliente.id)
      .run();
    const ll = (await e.llamar(e.cond.token)).datos.llamada as { id: string };
    expect(avisos.find((a) => a.data?.llamadaApp === ll.id)).toMatchObject({
      channelId: 'llamada',
      tag: `llamada-${ll.id}`,
    });
    await e.terminar(ll.id, e.cond.token);
    const perdida = avisos.filter((a) => a.channelId === 'llamada_perdida');
    expect(perdida).toHaveLength(1);
    expect(perdida[0]).toMatchObject({
      to: 'ExponentPushToken[pasajero]',
      tag: `llamada-${ll.id}`,
      data: { tipo: 'viaje', viajeId: e.id },
    });
  });

  it('C-LLAMADA-SUENA: contestada, rechazada o contestada en ese mismo instante, no hay «Llamada perdida»', async () => {
    const avisos = simular() as (Push & { channelId: string })[];
    const e = await escenario({ host: 'staging.tumbite.com' });
    await e.m.DB.prepare(
      "UPDATE dispositivos SET capacidades = 'canal-llamada,canal-llamada-perdida' WHERE usuario_id = ?",
    )
      .bind(e.cliente.id)
      .run();
    const llamar = async () => (await e.llamar(e.cond.token)).datos.llamada.id as string;
    const perdidas = () => avisos.filter((a) => a.channelId === 'llamada_perdida').length;

    const hablada = await llamar();
    await e.contestar(hablada, e.cliente.token);
    expect((await e.terminar(hablada, e.cond.token)).datos.estado).toBe('terminada');
    expect(perdidas()).toBe(0);

    const rechazada = await llamar();
    expect((await e.terminar(rechazada, e.cliente.token)).datos.estado).toBe('rechazada');
    expect(perdidas()).toBe(0);

    // Le contestan entre que el servidor lee la llamada y la cierra: ese cierre ya no cambia nada.
    const justo = await llamar();
    const preparar = e.m.DB.prepare.bind(e.m.DB);
    let contestada = false;
    const espia = vi.spyOn(e.m.DB, 'prepare').mockImplementation((sql: string) => {
      if (!contestada && /UPDATE llamadas_viaje/i.test(sql)) {
        contestada = true;
        const cerrar = preparar(sql);
        const enlazar = cerrar.bind.bind(cerrar);
        cerrar.bind = (...v: unknown[]) => {
          const lista = enlazar(...v);
          const correr = lista.run.bind(lista);
          lista.run = (async () => {
            await preparar("UPDATE llamadas_viaje SET estado = 'app_en_curso' WHERE id = ?")
              .bind(justo)
              .run();
            return correr();
          }) as typeof lista.run;
          return lista;
        };
        return cerrar;
      }
      return preparar(sql);
    });
    await e.terminar(justo, e.cond.token);
    espia.mockRestore();
    expect(contestada).toBe(true);
    expect(perdidas()).toBe(0);
  });

  it('con el viaje terminado o cancelado no hay llamada nueva, pero se puede colgar', async () => {
    simular();
    const e = await escenario({ host: 'staging.tumbite.com' });
    const ll = (await e.llamar(e.cond.token)).datos.llamada as { id: string };
    const cancelar = await e.m.crudo(`/datos/viajes/${e.id}/cancelar`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${e.cliente.token}`,
        'content-type': 'application/json',
        'idempotency-key': 'cancelar-llamada-app',
      },
      body: '{}',
    });
    expect(cancelar.status).toBe(200);
    expect((await e.llamar(e.cliente.token)).estado).toBe(409);
    expect((await e.contestar(ll.id, e.cliente.token)).estado).toBe(409);
    expect((await e.terminar(ll.id, e.cond.token)).datos.estado).toBe('colgada');
  });

  it('por país: en producción Estados Unidos no la tiene hasta que Configuración la enciende', async () => {
    simular();
    // Los viajes de prueba solo se abren en el sitio de pruebas: la decisión de producción se mira
    // con el mismo viaje y el entorno de producción (sin la marca del sitio de pruebas).
    const e = await escenario({ host: 'staging.tumbite.com' });
    const produccion = { ...LIVEKIT } as unknown as Env;
    const viaje = { operacionId: e.id, pais: 'US', estado: 'asignado', yo: e.cond.id };
    expect((await llamadaAppDelViaje(produccion, e.m.DB, viaje)).disponible).toBe(false);
    expect(
      (await llamadaAppDelViaje(produccion, e.m.DB, { ...viaje, pais: 'VE' })).disponible,
    ).toBe(true);
    // Configuración: nace con Venezuela; el conductor no puede cambiarla.
    const antes = await e.m.llamar('GET', '/datos/admin/llamada-app', undefined, e.admin.token);
    expect(antes.datos).toMatchObject({ paises: ['VE'], configurada: true });
    expect(antes.datos.paisesConCiudades).toContain('US');
    expect(
      (await e.m.llamar('PUT', '/datos/admin/llamada-app', { paises: ['US'] }, e.cond.token))
        .estado,
    ).toBe(403);
    const r = await e.m.llamar(
      'PUT',
      '/datos/admin/llamada-app',
      { paises: ['ve', 'US'] },
      e.admin.token,
    );
    expect(r.datos.paises).toEqual(['US', 'VE']);
    const aud = await e.m.DB.prepare(
      "SELECT despues_json FROM auditoria_admin WHERE accion = 'llamada_app.paises'",
    ).first<{ despues_json: string }>();
    expect(JSON.parse(String(aud?.despues_json))).toEqual({ paises: ['US', 'VE'] });
    expect((await llamadaAppDelViaje(produccion, e.m.DB, viaje)).disponible).toBe(true);
    // Apagada en todos los países: ni Venezuela.
    await e.m.llamar('PUT', '/datos/admin/llamada-app', { paises: [] }, e.admin.token);
    expect(
      (await llamadaAppDelViaje(produccion, e.m.DB, { ...viaje, pais: 'VE' })).disponible,
    ).toBe(false);
    // Con el viaje terminado, tampoco.
    expect(
      (
        await llamadaAppDelViaje({ ...produccion, SITIO_DE_PRUEBAS: 'si' }, e.m.DB, {
          ...viaje,
          estado: 'terminado',
        })
      ).disponible,
    ).toBe(false);
  });

  it('sin la cuenta de LiveKit puesta no se ofrece, ni en el sitio de pruebas', async () => {
    simular();
    const e = await escenario({ host: 'staging.tumbite.com', livekit: false });
    expect((await e.delConductor()).disponible).toBe(false);
    expect((await e.delPasajero()).disponible).toBe(false);
    expect((await e.llamar(e.cliente.token)).estado).toBe(409);
  });

  it('C-LLAMADA-NUMERO: en Venezuela cada uno ve el celular del otro solo con el viaje activo; nadie más', async () => {
    simular();
    const e = await escenario({ host: 'staging.tumbite.com' });
    await e.m.DB.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?')
      .bind('+584121234567', e.cliente.id)
      .run();
    await e.m.DB.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?')
      .bind('+584247654321', e.cond.id)
      .run();
    const produccion = { ...LIVEKIT } as unknown as Env;
    const viaje = { operacionId: e.id, pais: 'VE', estado: 'asignado' };
    // El conductor ve el del pasajero y el pasajero el del conductor.
    expect(await telefonoDelOtro(produccion, e.m.DB, { ...viaje, yo: e.cond.id })).toBe(
      '+584121234567',
    );
    expect(await telefonoDelOtro(produccion, e.m.DB, { ...viaje, yo: e.cliente.id })).toBe(
      '+584247654321',
    );
    // Viaja con lo que la app ya carga del viaje (sirve aunque después se caiga el internet).
    expect(
      (await llamadaAppDelViaje(produccion, e.m.DB, { ...viaje, yo: e.cond.id })).telefonoOtro,
    ).toBe('+584121234567');
    // Otra cuenta, un viaje terminado o un país apagado: ningún número.
    expect(await telefonoDelOtro(produccion, e.m.DB, { ...viaje, yo: e.intruso.id })).toBeNull();
    expect(
      await telefonoDelOtro(produccion, e.m.DB, { ...viaje, estado: 'terminado', yo: e.cond.id }),
    ).toBeNull();
    expect(
      await telefonoDelOtro(produccion, e.m.DB, { ...viaje, pais: 'US', yo: e.cond.id }),
    ).toBeNull();
    // Sin LiveKit no hay llamada por la app, pero el número sigue (la línea del teléfono no lo usa).
    const sinLivekit = {} as Env;
    expect(await llamadaAppDelViaje(sinLivekit, e.m.DB, { ...viaje, yo: e.cliente.id })).toEqual({
      disponible: false,
      entrante: null,
      telefonoOtro: '+584247654321',
      numerosVisibles: true,
    });
    // En un país apagado, nadie ve números: la llamada por la app vuelve a decir «Nadie ve tu número».
    expect(
      (await llamadaAppDelViaje(sinLivekit, e.m.DB, { ...viaje, pais: 'US', yo: e.cliente.id }))
        .numerosVisibles,
    ).toBe(false);

    // Configuración: nace con Venezuela; apagarla quita el número sin tocar la llamada por la app.
    const antes = await e.m.llamar('GET', '/datos/admin/llamada-app', undefined, e.admin.token);
    expect(antes.datos).toMatchObject({ paises: ['VE'], paisesNumero: ['VE'], alNumero24h: 0 });
    expect(
      (await e.m.llamar('PUT', '/datos/admin/llamada-app', { paisesNumero: [] }, e.cond.token))
        .estado,
    ).toBe(403);
    const r = await e.m.llamar(
      'PUT',
      '/datos/admin/llamada-app',
      { paisesNumero: [] },
      e.admin.token,
    );
    expect(r.datos).toEqual({ paises: ['VE'], paisesNumero: [] });
    expect(await telefonoDelOtro(produccion, e.m.DB, { ...viaje, yo: e.cond.id })).toBeNull();
    const aud = await e.m.DB.prepare(
      "SELECT despues_json FROM auditoria_admin WHERE accion = 'llamada_numero.paises'",
    ).first<{ despues_json: string }>();
    expect(JSON.parse(String(aud?.despues_json))).toEqual({ paises: [] });

    // Tocar «Llamar a su número» queda anotado (solo los dos del viaje).
    const marcar = (token: string, cuerpo: Record<string, unknown> = {}) =>
      e.m.llamar('POST', `/datos/viajes/${e.id}/llamada-numero`, cuerpo, token);
    expect((await marcar(e.intruso.token)).estado).toBe(404);
    const marcado = await marcar(e.cond.token);
    expect(marcado.estado).toBe(200);
    expect(marcado.datos).toEqual({ ok: true });
    const fila = await e.m.DB.prepare(
      "SELECT de_rol, estado FROM llamadas_viaje WHERE operacion_id = ? AND estado = 'numero_marcado'",
    )
      .bind(e.id)
      .all();
    expect(fila.results).toEqual([{ de_rol: 'conductor', estado: 'numero_marcado' }]);
    // C-LLAMAR-OPCIONES: WhatsApp se anota aparte; un «via» desconocido no entra.
    expect((await marcar(e.cliente.token, { via: 'whatsapp' })).estado).toBe(200);
    expect((await marcar(e.cliente.token, { via: 'telegram' })).estado).toBe(400);
    const despues = await e.m.llamar('GET', '/datos/admin/llamada-app', undefined, e.admin.token);
    expect(despues.datos.alNumero24h).toBe(1);
    expect(despues.datos.alWhatsapp24h).toBe(1);
  });
});
