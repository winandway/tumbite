import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearApi } from '@tumbite/compartido';
import type { Env } from './env';
import { insistirPanicos } from './panicoZona';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-AYUDA-DESPUES-DE-RESPONDER (27 dic 2026, hallado leyendo el código) — todos los países. Quien contestó
 * «Todo bien» o «Fue sin querer» y después pide ayuda por el mismo aviso tiene que llegar al equipo. Se
 * llama con el mismo cliente (`crearApi`), rutas y cuerpos de las apps ya instaladas.
 */
const EXTRA = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
  ADMIN_CORREOS: 'dueno@ejemplo.com',
};
const ZONA = 'US-FL-MIAMI';
const EQUIPO = '+13055550111';
const CELULAR = 'ExponentPushToken[responsable-1]';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Calle 5, casa 12' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Clínica, entrada principal' };

afterEach(() => vi.unstubAllGlobals());

/** Un viaje EN CURSO pedido para otra persona: da las tres puertas que contestan «¿Estás bien?». */
async function conViaje() {
  const sms: { para: string; texto: string }[] = [];
  const expo: { to: string; title: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init?.body));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return Response.json({ sid: `SM${sms.length}` });
    }
    if (String(url).includes('exp.host')) {
      const lote = JSON.parse(String(init?.body)) as typeof expo;
      expo.push(...lote);
      return Response.json({ data: lote.map(() => ({ status: 'ok' })) });
    }
    return new Response('{}', { status: 200 });
  });
  const m = mundo(EXTRA, { host: 'staging.tumbite.com' });
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await q(
    "UPDATE usuarios SET correo = 'dueno@ejemplo.com', telefono = ? WHERE id = ?",
    EQUIPO,
    admin.id,
  );
  await m.llamar(
    'PATCH',
    `/datos/admin/zonas/${ZONA}`,
    { responsableNombre: 'Responsable Zona', responsableTelefono: '+58 412 000 0000' },
    admin.token,
  );
  const responsable = await m.cuenta('repartidor', 'Responsable Zona');
  await q("UPDATE usuarios SET telefono = '+584120000000' WHERE id = ?", responsable.id);
  await q(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, capacidades) VALUES (?, ?, 'android', 'canal-panico')",
    CELULAR,
    responsable.id,
  );
  for (const ruta of ['/datos/admin/servicios/moto', `/datos/admin/servicios/moto/zonas/${ZONA}`])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'moto',
      zona: ZONA,
      tarifa: { base: 150, porKm: 60, porMinuto: 12, minimo: 400 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const cliente = await m.cuenta('cliente', 'Pasajera De Ejemplo');
  const cond = await conductorDeMoto(m, ORIGEN);
  const cot = await m.llamar(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
    cliente.token,
  );
  const viaje = await m.llamar(
    'POST',
    '/datos/viajes',
    {
      cotizacionId: cot.datos.cotizacion.id,
      metodoPago: 'efectivo',
      paraOtro: {
        nombre: 'Persona De Ejemplo',
        telefono: '3055550123',
        conQuienPide: true,
        ubicacion: { lat: 25.7619, lng: -80.1917 },
      },
    },
    cliente.token,
  );
  expect(viaje.estado).toBe(201);
  const id = viaje.datos.viaje.id as string;
  expect(await cond.paso(id, 'aceptar')).toBe(200);
  const codigo = sms.map((s) => /\/ride\/([A-Za-z0-9_-]+)/.exec(s.texto)?.[1]).find(Boolean) ?? '';
  expect(codigo).not.toBe('');
  const puertas = {
    pasajero: { base: `/datos/viajes/${id}/emergencia`, token: cliente.token },
    conductor: { base: `/datos/conductor/operaciones/${id}/emergencia`, token: cond.token },
    'enlace del viaje compartido': {
      base: `/datos/publico/viaje/${codigo}/emergencia`,
      token: undefined as string | undefined,
    },
  };
  return { m, sms, expo, admin, cliente, cond, id, puertas, q };
}
type Escenario = Awaited<ReturnType<typeof conViaje>>;
type Puerta = keyof Escenario['puertas'];
const PUERTAS: Puerta[] = ['pasajero', 'conductor', 'enlace del viaje compartido'];

/** Como la app: el mismo `crearApi`, con su sesión, su versión y su idioma. */
const api = (e: Escenario, token: string | undefined) =>
  crearApi({
    base: '',
    idioma: () => 'es',
    ...(token
      ? {
          token: () => token,
          app: () =>
            token === e.cond.token ? 'repartidor/0.1.200 android' : 'cliente/0.1.112 android',
        }
      : {}),
    fetch: (async (url: string, init: RequestInit) =>
      e.m.crudo(url, init)) as unknown as typeof fetch,
  });

/** Toca el botón y devuelve cómo contestar, con la ruta y el cuerpo de la ventana «¿Estás bien?». */
async function tocar(e: Escenario, puerta: Puerta) {
  const { base, token } = e.puertas[puerta];
  const r = await api(e, token).pedir<{ panicoId: string }>('POST', base, {});
  const contestar = (respuesta: 'bien' | 'ayuda' | 'sin_respuesta') =>
    api(e, token).pedir('POST', `${base}/${r.panicoId}/respuesta`, { respuesta });
  e.sms.length = 0;
  e.expo.length = 0;
  return { caso: r.panicoId, contestar, ruta: `${base}/${r.panicoId}/respuesta`, token };
}
const casos = async (e: Escenario) =>
  (await e.m.DB.prepare('SELECT * FROM emergencias_viaje').all<Record<string, unknown>>()).results;
const alarma = async (e: Escenario) =>
  (await e.m.llamar('GET', '/datos/admin/panico/sin-atender', undefined, e.admin.token)).datos as {
    cantidad: number;
    enRojo: number;
    ultimo: string | null;
  };
const pidenAyuda = (e: Escenario) =>
  e.sms.filter((s) => s.para === EQUIPO && s.texto.includes('PIDE AYUDA'));
const alCelular = (e: Escenario) => e.expo.filter((x) => x.to === CELULAR);
const cerrar = (e: Escenario, caso: string) =>
  e.m.llamar(
    'POST',
    `/datos/admin/viajes/emergencias/${caso}/atender`,
    { cierre: 'hablado_bien' },
    e.admin.token,
  );

describe('C-AYUDA-DESPUES-DE-RESPONDER · la ventana «¿Estás bien?»', () => {
  it.each(PUERTAS)(
    '%s: el equipo ya cerró el caso y ahora pide ayuda: se reabre, avisa y vuelve a insistir',
    async (puerta) => {
      const e = await conViaje();
      const { caso, contestar } = await tocar(e, puerta);
      await contestar('bien');
      expect((await cerrar(e, caso)).estado).toBe(200);
      // Alguien había abierto el primer aviso y ya se había repetido: nada de eso lo calla ahora.
      for (const marca of ['visto', '1', '2', '3'])
        await e.q(
          "INSERT INTO flex_avisos (clave, usuario_id, tipo, creado_en) VALUES (?, ?, 'panico_repetido', datetime('now', '-20 minutes'))",
          `panico:${caso}:${marca}`,
          e.cliente.id,
        );
      await e.q(
        "UPDATE emergencias_viaje SET creado_en = datetime('now', '-20 minutes') WHERE id = ?",
        caso,
      );
      expect(await alarma(e)).toMatchObject({ cantidad: 0, ultimo: null });

      await contestar('ayuda');
      const [fila, ...otras] = await casos(e);
      expect(otras).toEqual([]);
      expect(fila).toMatchObject({ id: caso, atendida_en: null, respuesta: 'ayuda' });
      expect(await alarma(e)).toMatchObject({ cantidad: 1, enRojo: 1 });
      expect(pidenAyuda(e)).toHaveLength(1);
      expect(alCelular(e)).toHaveLength(1);

      // A los 2 minutos sin atender, insiste.
      const env = { ...EXTRA, DB: e.m.DB } as unknown as Env;
      expect(await insistirPanicos(env, e.m.DB)).toBe(0);
      await e.q(
        "UPDATE flex_avisos SET creado_en = datetime('now', '-2 minutes') WHERE clave = ?",
        `panico:${caso}:reabierta`,
      );
      expect(await insistirPanicos(env, e.m.DB)).toBe(1);
      expect(await insistirPanicos(env, e.m.DB)).toBe(0);
    },
  );

  it.each(PUERTAS)(
    '%s: subió por no contestar, dijo «Fue sin querer» y ahora pide ayuda: el equipo se entera otra vez',
    async (puerta) => {
      const e = await conViaje();
      const { caso, contestar } = await tocar(e, puerta);
      await contestar('sin_respuesta');
      await contestar('bien');
      expect(await alarma(e)).toMatchObject({ enRojo: 0 });
      await contestar('ayuda');
      expect(await casos(e)).toHaveLength(1);
      expect((await casos(e))[0]).toMatchObject({ id: caso, respuesta: 'ayuda' });
      expect(await alarma(e)).toMatchObject({ cantidad: 1, enRojo: 1 });
      expect(pidenAyuda(e)).toHaveLength(1);
      expect(alCelular(e)).toHaveLength(1);
    },
  );

  it.each(PUERTAS)(
    '%s: repetir «Necesito ayuda» no crea otro caso, ni da error, ni repite el SMS',
    async (puerta) => {
      const e = await conViaje();
      const { contestar } = await tocar(e, puerta);
      await contestar('ayuda');
      await contestar('ayuda');
      await contestar('ayuda');
      expect(await casos(e)).toHaveLength(1);
      expect(pidenAyuda(e)).toHaveLength(1);
    },
  );

  it.each(PUERTAS)('%s: un cuerpo vacío o roto no da error', async (puerta) => {
    const e = await conViaje();
    const { caso, contestar, ruta, token } = await tocar(e, puerta);
    await api(e, token).pedir('POST', ruta);
    const roto = await e.m.crudo(ruta, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: '{"respuesta":',
    });
    expect(roto.ok).toBe(true);
    // Lo que no se entiende cuenta como «sin respuesta»: el caso está en rojo, abierto y sin respuesta.
    expect((await casos(e))[0]).toMatchObject({ id: caso, respuesta: null, atendida_en: null });
    expect(await alarma(e)).toMatchObject({ enRojo: 1 });
    // Y si ya había contestado, no le borra la respuesta.
    await contestar('bien');
    await api(e, token).pedir('POST', ruta);
    expect((await casos(e))[0]).toMatchObject({ respuesta: 'bien' });
  });
});

describe('C-AYUDA-DESPUES-DE-RESPONDER · «¿Todo bien?» cuando el viaje se desvía (pasajero)', () => {
  /** El viaje se sale de la ruta y la app del pasajero pregunta. */
  async function conPregunta() {
    const e = await conViaje();
    await e.q(
      "INSERT INTO alertas_viaje (id, operacion_id, tipo) VALUES ('al-1', ?, 'desvio')",
      e.id,
    );
    e.sms.length = 0;
    e.expo.length = 0;
    const ruta = `/datos/viajes/${e.id}/alerta`;
    const contestar = (respuesta: 'bien' | 'ayuda', punto: object = {}) =>
      api(e, e.cliente.token).pedir<{ numero?: string }>('POST', ruta, { respuesta, ...punto });
    return { e, ruta, contestar };
  }

  it('contestó «Estoy bien» y después pide ayuda: es una emergencia y el equipo se entera', async () => {
    const { e, contestar } = await conPregunta();
    await contestar('bien');
    expect(await casos(e)).toEqual([]);
    expect((await contestar('ayuda', { lat: 25.77, lng: -80.19 })).numero).toBe('911');
    expect(await casos(e)).toHaveLength(1);
    expect((await casos(e))[0]).toMatchObject({ rol: 'pasajero', lat: 25.77, lng: -80.19 });
    expect(e.sms.filter((s) => s.para === EQUIPO)).toHaveLength(1);
    expect(alCelular(e)).toHaveLength(1);
  });

  it('repetir «Necesito ayuda», también minutos después, sigue siendo un solo caso y sin error', async () => {
    const { e, contestar } = await conPregunta();
    await contestar('ayuda');
    expect((await contestar('ayuda')).numero).toBe('911');
    await e.q(
      "UPDATE emergencias_viaje SET creado_en = datetime('now', '-8 minutes'), ultimo_toque_en = datetime('now', '-7 minutes')",
    );
    expect((await contestar('ayuda')).numero).toBe('911');
    expect(await casos(e)).toHaveLength(1);
  });

  it('con su caso del botón en verde, pedir ayuda aquí lo sube a rojo y avisa', async () => {
    const { e, contestar } = await conPregunta();
    const boton = await tocar(e, 'pasajero');
    await boton.contestar('bien');
    await contestar('ayuda');
    expect(await casos(e)).toHaveLength(1);
    expect((await casos(e))[0]).toMatchObject({ id: boton.caso, respuesta: 'ayuda' });
    expect(pidenAyuda(e)).toHaveLength(1);
  });

  it('un cuerpo vacío o con la ubicación mala no pierde la ayuda', async () => {
    const { e, ruta, contestar } = await conPregunta();
    await api(e, e.cliente.token).pedir('POST', ruta);
    expect(await casos(e)).toHaveLength(1);
    const otro = await conPregunta();
    await otro.contestar('ayuda', { lat: 999, lng: -80.19 });
    expect((await casos(otro.e))[0]).toMatchObject({ lat: null, lng: null });
    // Otra cuenta sigue sin poder contestar por ella.
    const ajeno = await e.m.cuenta('cliente', 'Otra Persona');
    expect((await e.m.llamar('POST', ruta, { respuesta: 'ayuda' }, ajeno.token)).estado).toBe(404);
    await contestar('ayuda');
    expect(await casos(e)).toHaveLength(1);
  });
});
