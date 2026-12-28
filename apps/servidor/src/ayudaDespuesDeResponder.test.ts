import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearApi } from '@tumbite/compartido';
import type { Env } from './env';
import { PANICO_REPETIR_MIN, insistirPanicos } from './panicoZona';
import { mundo } from './pruebas/ayuda';
import { TOPE_PANICO_DIA } from './sms';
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
  ADMIN_CORREOS: 'dueno@divoox.com',
  YAD_TOKEN: 'token-de-prueba',
};
const ZONA = 'US-FL-MIAMI';
const EQUIPO = '+13055550111';
const CELULAR = 'ExponentPushToken[responsable-1]';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Calle 5, casa 12' };
/** Peticiones de ayuda con SMS por caso y por persona. */
const AYUDAS_CON_SMS = 3;
/** Y por persona al día, con todos sus casos. */
const AYUDAS_CON_SMS_DIA = 6;
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Clínica, entrada principal' };

afterEach(() => vi.unstubAllGlobals());

/** Un viaje EN CURSO pedido para otra persona: da las tres puertas que contestan «¿Estás bien?». */
async function conViaje() {
  const sms: { para: string; texto: string }[] = [];
  const expo: { to: string; title: string }[] = [];
  const correos: string[] = [];
  /** Nada sale: ni el SMS ni el aviso al celular. */
  const red = { caida: false, demoraMs: 0 };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (red.demoraMs) await new Promise((listo) => setTimeout(listo, red.demoraMs));
    if (red.caida) return new Response('{}', { status: 500 });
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
    correos.push(String(init?.body ?? ''));
    return Response.json({ success: true, message_id: `c${correos.length}` });
  });
  const m = mundo(EXTRA, { host: 'staging.tumbite.com' });
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await q(
    "UPDATE usuarios SET correo = 'dueno@divoox.com', telefono = ? WHERE id = ?",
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
  return { m, sms, expo, correos, red, admin, cliente, cond, id, puertas, q };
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

      // 121 segundos y no 120: con dos minutos exactos, la cuenta en minutos del servidor a veces da 1 (decimales).
      // A los 2 minutos sin atender, insiste.
      const env = { ...EXTRA, DB: e.m.DB } as unknown as Env;
      expect(await insistirPanicos(env, e.m.DB)).toBe(0);
      await e.q(
        "UPDATE flex_avisos SET creado_en = datetime('now', '-121 seconds') WHERE clave = ?",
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

  it.each(PUERTAS)(
    '%s: subió por no contestar y ahora confirma que necesita ayuda: el equipo se entera',
    async (puerta) => {
      const e = await conViaje();
      const { contestar } = await tocar(e, puerta);
      await contestar('sin_respuesta');
      await contestar('ayuda');
      expect(pidenAyuda(e)).toHaveLength(1);
      expect(alCelular(e)).toHaveLength(1);
    },
  );

  it.each(PUERTAS)(
    '%s: si el aviso no sale por ningún lado no le dice que sí, y al repetir se manda',
    async (puerta) => {
      const e = await conViaje();
      const { contestar } = await tocar(e, puerta);
      e.red.caida = true;
      await expect(contestar('ayuda')).rejects.toMatchObject({ estado: 503 });
      // El caso no se pierde: está abierto y en rojo en el panel.
      expect(await alarma(e)).toMatchObject({ cantidad: 1, enRojo: 1 });
      e.red.caida = false;
      await contestar('ayuda');
      expect(pidenAyuda(e)).toHaveLength(1);
      expect(await casos(e)).toHaveLength(1);
      await contestar('ayuda');
      expect(pidenAyuda(e)).toHaveLength(1);
    },
  );

  it('reabrir guarda en el historial quién lo cerró, cuándo y cómo, y que volvió a pedir ayuda', async () => {
    const e = await conViaje();
    const { caso, contestar } = await tocar(e, 'pasajero');
    await contestar('bien');
    await cerrar(e, caso);
    const cerrada = (await casos(e))[0]!;
    await contestar('ayuda');
    await contestar('ayuda');
    expect((await casos(e))[0]).toMatchObject({
      atendida_en: null,
      atendida_por: null,
      cierre: null,
    });
    const { results } = await e.m.DB.prepare('SELECT * FROM auditoria_admin WHERE objeto = ?')
      .bind(`emergencia:${caso}`)
      .all<Record<string, string>>();
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ accion: 'emergencia_reabierta', actor_id: e.cliente.id });
    expect(results[0]!.creado_en).toBeTruthy();
    expect(JSON.parse(results[0]!.antes_json!)).toMatchObject({
      atendida_por: e.admin.id,
      atendida_en: cerrada.atendida_en,
      cierre: 'hablado_bien',
      respuesta: 'bien',
    });
    expect(JSON.parse(results[0]!.despues_json!)).toEqual({ respuesta: 'ayuda' });
  });

  it('sin viaje en curso, «Necesito ayuda» avisa igual', async () => {
    const e = await conViaje();
    const { contestar } = await tocar(e, 'pasajero');
    await contestar('bien');
    const fin = await e.m.crudo(`/datos/viajes/${e.id}/cancelar`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${e.cliente.token}`,
        'content-type': 'application/json',
        'idempotency-key': 'cancelar-ayuda-cliente',
      },
      body: '{}',
    });
    expect(fin.status).toBe(200);
    e.sms.length = 0;
    e.expo.length = 0;
    await contestar('ayuda');
    expect(pidenAyuda(e)).toHaveLength(1);
    expect(alCelular(e)).toHaveLength(1);
  });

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

describe('C-AYUDA-DESPUES-DE-RESPONDER · lo que devolvió la revisión', () => {
  const boton = (e: Escenario, puerta: Puerta) => {
    const { base, token } = e.puertas[puerta];
    return api(e, token).pedir<{ panicoId: string }>('POST', base, {});
  };

  /** SMS de pánico que ya salieron hoy por otras personas. */
  const gastar = (e: Escenario, cuantos: number) =>
    e.q(
      "INSERT INTO sms_enviados (id, usuario_id, pedido_id, tipo, estado) SELECT 'x' || value, ?, NULL, 'equipo_panico', 'enviado' FROM json_each(?)",
      e.admin.id,
      JSON.stringify(Array.from({ length: cuantos }, (_, i) => i)),
    );
  const delCupoDeTodos = async (e: Escenario) =>
    Number(
      (
        await e.m.DB.prepare(
          "SELECT COUNT(*) AS n FROM sms_enviados WHERE tipo = 'equipo_panico'",
        ).first<{ n: number }>()
      )?.n,
    );

  it.each(PUERTAS)(
    '%s: el botón otra vez después de «estoy bien» es pedir ayuda: rojo y aviso',
    async (puerta) => {
      const e = await conViaje();
      const { caso, contestar } = await tocar(e, puerta);
      await contestar('bien');
      expect(await alarma(e)).toMatchObject({ enRojo: 0 });
      expect((await boton(e, puerta)).panicoId).toBe(caso);
      expect(await casos(e)).toHaveLength(1);
      expect((await casos(e))[0]).toMatchObject({ respuesta: 'ayuda', toques: 2 });
      expect(await alarma(e)).toMatchObject({ cantidad: 1, enRojo: 1 });
      expect(pidenAyuda(e)).toHaveLength(1);
      expect(alCelular(e)).toHaveLength(1);
    },
  );

  it('dos toques seguidos sin haber contestado siguen siendo un caso sin más avisos', async () => {
    const e = await conViaje();
    await tocar(e, 'pasajero');
    await boton(e, 'pasajero');
    expect((await casos(e))[0]).toMatchObject({ respuesta: null, toques: 2 });
    expect(e.sms).toEqual([]);
    expect(e.expo).toEqual([]);
  });

  it.each(PUERTAS)(
    '%s: alternar «bien» y «ayuda» no gasta los SMS de todos; el celular y el rojo salen siempre',
    async (puerta) => {
      const e = await conViaje();
      const { contestar } = await tocar(e, puerta);
      const veces = 8;
      for (let i = 0; i < veces; i++) {
        await contestar('bien');
        await contestar('ayuda'); // nunca 503: si no sale el SMS, salió al celular
        expect(await alarma(e)).toMatchObject({ cantidad: 1, enRojo: 1 });
      }
      expect(pidenAyuda(e)).toHaveLength(AYUDAS_CON_SMS);
      // Equipo y responsable, hasta su límite; y ninguno salió del cupo del día de todos.
      expect(e.sms).toHaveLength(2 * AYUDAS_CON_SMS);
      expect(await delCupoDeTodos(e)).toBe(2);
      expect(alCelular(e)).toHaveLength(veces);
      expect(await casos(e)).toHaveLength(1);
    },
  );

  it('quien alterna sin parar por el enlace sin cuenta no agota el cupo de otra persona', async () => {
    const e = await conViaje();
    const { contestar } = await tocar(e, 'enlace del viaje compartido');
    const mitad = TOPE_PANICO_DIA / 2;
    await gastar(e, mitad);
    for (let i = 0; i < mitad + 2; i++) {
      await contestar('bien');
      await contestar('ayuda');
    }
    e.sms.length = 0;
    // El conductor del mismo viaje: su toque sin confirmar y su ayuda confirmada salen por SMS.
    await boton(e, 'conductor');
    expect(e.sms.filter((s) => s.para === EQUIPO)).toHaveLength(1);
    const conductor = await tocar(e, 'conductor');
    await conductor.contestar('ayuda');
    expect(pidenAyuda(e)).toHaveLength(1);
  }, 60_000);

  it('varios casos de una persona en horas distintas: seis rondas con SMS al día, y otra persona sí recibe el suyo', async () => {
    const e = await conViaje();
    const { caso } = await tocar(e, 'pasajero');
    const { base, token } = e.puertas.pasajero;
    const casosViejos = 5;
    for (let i = 0; i < casosViejos; i++) {
      const id = `caso-de-otra-hora-${i}`;
      await e.q(
        "INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol, creado_en) SELECT ?, operacion_id, actor_id, rol, datetime('now', '-3 days') FROM emergencias_viaje WHERE id = ?",
        id,
        caso,
      );
      for (const respuesta of ['ayuda', 'bien', 'ayuda'])
        await api(e, token).pedir('POST', `${base}/${id}/respuesta`, { respuesta });
      // Pasan dos horas: ni el límite del caso ni el de la hora la frenan.
      await e.q(
        "UPDATE flex_avisos SET creado_en = datetime(creado_en, '-2 hours') WHERE clave LIKE 'panico:%:ayuda:%'",
      );
    }
    expect(pidenAyuda(e)).toHaveLength(AYUDAS_CON_SMS_DIA);
    // El aviso al celular y el rojo, en todas.
    expect(alCelular(e)).toHaveLength(2 * casosViejos);
    expect((await alarma(e)).enRojo).toBe(casosViejos);
    // Otra persona, ese mismo día.
    const otra = await tocar(e, 'conductor');
    await otra.contestar('ayuda');
    expect(pidenAyuda(e)).toHaveLength(1);
    // Y al día siguiente vuelve a tener los suyos.
    await e.q(
      "UPDATE flex_avisos SET creado_en = datetime(creado_en, '-1 day') WHERE clave LIKE 'panico:%:ayuda:%'",
    );
    const { contestar } = await tocar(e, 'pasajero');
    await contestar('ayuda');
    expect(pidenAyuda(e)).toHaveLength(1);
  });

  it.each(PUERTAS)('%s: reabrir avisa por los mismos canales que un caso nuevo', async (puerta) => {
    const e = await conViaje();
    // Quien atiende los pánicos de la ciudad, con su permiso y sus alertas aceptadas.
    await e.q(
      "INSERT INTO agentes (id, nombre, telefono, correo, zona_id, estado) VALUES ('ag-1', 'Gerente De Ejemplo', '+584120000009', 'gerente@ejemplo.com', ?, 'activo')",
      ZONA,
    );
    await e.q(
      "INSERT INTO permisos_gerente (sujeto_tipo, sujeto_id, permiso, activo, cambiado_por) VALUES ('gerente', 'ag-1', 'panico.zona', 1, 'prueba')",
    );
    await e.q(
      "INSERT INTO panico_alertas_zona (sujeto_tipo, sujeto_id, activo) VALUES ('gerente', 'ag-1', 1)",
    );
    const { caso, contestar } = await tocar(e, puerta);
    const canales = async () =>
      (
        await e.m.DB.prepare(
          'SELECT canal, estado, COUNT(*) AS n FROM panico_avisos WHERE emergencia_id = ? GROUP BY canal, estado',
        )
          .bind(caso)
          .all<{ canal: string; estado: string; n: number }>()
      ).results.map((x) => `${x.canal} ${x.estado} ${x.n}`);
    const nuevo = await canales();
    expect(nuevo).toContain('sms enviado 1');
    e.correos.length = 0;
    await contestar('bien');
    await cerrar(e, caso);
    await contestar('ayuda');
    expect(e.sms.map((s) => s.para).sort()).toEqual([
      '+13055550111',
      '+584120000000',
      '+584120000009',
    ]);
    expect(alCelular(e)).toHaveLength(1);
    expect(await canales()).toEqual(nuevo.map((x) => x.replace(/1$/, '2')));
    expect(e.correos.filter((x) => x.includes('dueno@divoox.com'))).toHaveLength(1);
  });

  it.each(PUERTAS)(
    '%s: con el cupo del día gastado en toques, la ayuda confirmada sale por SMS',
    async (puerta) => {
      const e = await conViaje();
      await gastar(e, TOPE_PANICO_DIA);
      e.sms.length = 0;
      await boton(e, puerta);
      expect(e.sms).toEqual([]); // sin confirmar: el tope del día sigue mandando
      const { contestar } = await tocar(e, puerta);
      await contestar('ayuda');
      expect(pidenAyuda(e)).toHaveLength(1);
      // Y la que se reabre, a todos.
      await contestar('bien');
      e.sms.length = 0;
      await contestar('ayuda');
      expect(e.sms).toHaveLength(2);
      expect(await delCupoDeTodos(e)).toBe(TOPE_PANICO_DIA);
    },
  );

  it('un caso de hace tres días que se reabre avisa al celular, suena en el panel y repite', async () => {
    const e = await conViaje();
    const { caso, contestar } = await tocar(e, 'pasajero');
    await contestar('bien');
    await cerrar(e, caso);
    await e.q(
      "UPDATE emergencias_viaje SET creado_en = datetime('now', '-3 days') WHERE id = ?",
      caso,
    );
    await contestar('ayuda');
    expect(alCelular(e)).toHaveLength(1);
    expect(await alarma(e)).toMatchObject({ cantidad: 1, enRojo: 1 });
    const env = { ...EXTRA, DB: e.m.DB } as unknown as Env;
    for (const minutos of PANICO_REPETIR_MIN) {
      await e.q(
        `UPDATE flex_avisos SET creado_en = datetime('now', '-${minutos} minutes') WHERE clave = ?`,
        `panico:${caso}:reabierta`,
      );
      expect(await insistirPanicos(env, e.m.DB)).toBe(1);
    }
  });
});

describe('C-AYUDA-DESPUES-DE-RESPONDER · muchas respuestas a la vez', () => {
  const ALAVEZ = 8;

  it.each(PUERTAS)('%s: un solo juego de avisos, y a todas se les dice que sí', async (puerta) => {
    const e = await conViaje();
    const { caso, contestar } = await tocar(e, puerta);
    // El proveedor tarda, como en la calle: todas llegan antes de que salga el primer aviso.
    e.red.demoraMs = 250;
    const todas = () => Promise.all(Array.from({ length: ALAVEZ }, () => contestar('ayuda')));
    expect(await todas()).toHaveLength(ALAVEZ);
    expect(e.sms).toHaveLength(1);
    expect(pidenAyuda(e)).toHaveLength(1);
    expect(alCelular(e)).toHaveLength(1);
    // Cerrado y otra vez todas juntas: se reabre una vez, al equipo y al responsable.
    await contestar('bien');
    await cerrar(e, caso);
    e.sms.length = 0;
    e.expo.length = 0;
    await todas();
    expect(e.sms.map((s) => s.para).sort()).toEqual([EQUIPO, '+584120000000']);
    expect(alCelular(e)).toHaveLength(1);
    expect(await alarma(e)).toMatchObject({ cantidad: 1, enRojo: 1 });
  });

  it('si la base no deja tomar el turno, se avisa igual', async () => {
    const e = await conViaje();
    const { contestar } = await tocar(e, 'pasajero');
    await e.q(
      "CREATE TRIGGER sin_turno BEFORE INSERT ON flex_avisos WHEN NEW.clave LIKE '%:turno_ayuda' BEGIN SELECT RAISE(ABORT, 'base ocupada'); END",
    );
    await contestar('ayuda');
    expect(pidenAyuda(e)).toHaveLength(1);
    expect(alCelular(e)).toHaveLength(1);
  });

  it('quien tenía el turno murió sin avisar: la siguiente avisa', async () => {
    const e = await conViaje();
    const { caso, contestar } = await tocar(e, 'pasajero');
    await e.q(
      "INSERT INTO flex_avisos (clave, usuario_id, tipo, ruta_id, creado_en) VALUES (?, ?, 'panico_turno', 'otra', datetime('now', '-11 seconds'))",
      `panico:${caso}:turno_ayuda`,
      e.cliente.id,
    );
    await contestar('ayuda');
    expect(pidenAyuda(e)).toHaveLength(1);
  });
});

describe('C-AYUDA-DESPUES-DE-RESPONDER · unida con C-EMERGENCIA-SIN-FRENO', () => {
  it.each(PUERTAS)(
    '%s: «ayuda», «sin querer» y otra vez «ayuda»: nunca deja de estar en rojo y el equipo se entera de nuevo',
    async (puerta) => {
      const e = await conViaje();
      const { contestar } = await tocar(e, puerta);
      await contestar('ayuda');
      await contestar('bien');
      expect(await alarma(e)).toMatchObject({ cantidad: 1, enRojo: 1 });
      expect(pidenAyuda(e)).toHaveLength(1);
      await contestar('ayuda');
      expect(pidenAyuda(e)).toHaveLength(2);
      expect(alCelular(e)).toHaveLength(2);
      await contestar('ayuda');
      expect(pidenAyuda(e)).toHaveLength(2);
    },
  );

  it('el primer toque murió antes de avisar y pidió ayuda: el reloj completa lo que falta y no repite', async () => {
    const e = await conViaje();
    const { caso, contestar } = await tocar(e, 'pasajero');
    await e.q("DELETE FROM flex_avisos WHERE tipo = 'panico_salio'");
    await e.q("UPDATE emergencias_viaje SET creado_en = datetime('now', '-1 minutes')");
    await contestar('ayuda');
    const equipo = () => e.sms.filter((s) => s.para === EQUIPO);
    expect(equipo()).toHaveLength(1);
    const { completarAvisosPanico } = await import('./panicoAvisosCaso');
    const env = { ...EXTRA, DB: e.m.DB } as unknown as Env;
    // Mientras la ayuda está saliendo, el reloj no se mete.
    await completarAvisosPanico(env, e.m.DB);
    expect(e.sms).toHaveLength(1);
    // En la vuelta siguiente manda solo lo que no consta, con el cupo de la ayuda confirmada.
    await e.q(
      "UPDATE flex_avisos SET creado_en = datetime('now', '-1 minutes') WHERE clave = ?",
      `panico:${caso}:completa`,
    );
    await e.q("UPDATE emergencias_viaje SET creado_en = datetime('now', '-121 seconds')");
    await completarAvisosPanico(env, e.m.DB);
    expect(equipo()).toHaveLength(1);
    expect(e.sms).toHaveLength(2);
    expect(alCelular(e)).toHaveLength(1);
    const { results } = await e.m.DB.prepare(
      "SELECT tipo FROM sms_enviados WHERE tipo = 'equipo_panico_ayuda'",
    ).all();
    expect(results).toHaveLength(2);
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

  it('avisa a los mismos y por los mismos canales que el botón, y nace en rojo', async () => {
    const salidas = (e: Escenario) => ({
      sms: e.sms.map((s) => `${s.para} ${s.texto.slice(0, 20)}`).sort(),
      celular: e.expo.map((x) => x.to).sort(),
    });
    const porBoton = await conViaje();
    porBoton.sms.length = 0;
    porBoton.expo.length = 0;
    const { base, token } = porBoton.puertas.pasajero;
    await api(porBoton, token).pedir('POST', base, {});
    const delBoton = salidas(porBoton);
    expect(delBoton.sms).toHaveLength(2);
    expect(delBoton.celular).toEqual([CELULAR]);

    const { e, contestar } = await conPregunta();
    await contestar('ayuda');
    expect(salidas(e)).toEqual(delBoton);
    expect(await alarma(e)).toMatchObject({ cantidad: 1, enRojo: 1 });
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

  it('con las marcas de los avisos que ya salieron, el SMS y el aviso salen otra vez', async () => {
    const { e, contestar } = await conPregunta();
    const boton = await tocar(e, 'pasajero');
    const marcas = async () =>
      (
        await e.m.DB.prepare('SELECT clave FROM flex_avisos WHERE instr(clave, ?) = 1')
          .bind(`panico:${boton.caso}:salio:`)
          .all<{ clave: string }>()
      ).results.map((x) => x.clave.split(':').pop());
    // El primer toque dejó anotado que su SMS y su aviso al celular ya salieron.
    expect(await marcas()).toEqual(expect.arrayContaining(['equipo_sms', 'zona_celular']));
    for (const canal of ['zona_sms', 'alertas', 'correo'])
      await e.q(
        "INSERT OR IGNORE INTO flex_avisos (clave, usuario_id, tipo) VALUES (?, ?, 'panico_salio')",
        `panico:${boton.caso}:salio:${canal}`,
        e.cliente.id,
      );
    await e.q(
      "UPDATE emergencias_viaje SET creado_en = datetime('now', '-121 seconds') WHERE id = ?",
      boton.caso,
    );
    await contestar('bien');
    await boton.contestar('bien');
    await contestar('ayuda');
    expect(await casos(e)).toHaveLength(1);
    expect(pidenAyuda(e)).toHaveLength(1);
    expect(alCelular(e)).toHaveLength(1);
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
