import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { ocupar } from './pruebas/enCurso';

/**
 * C-EMERGENCIA-UBICACION-CON-HORA (26 dic 2026) — todos los países. La ubicación de una emergencia
 * siempre lleva su antigüedad; si el pasajero no la mandó, va la del conductor dicha como tal; y la
 * lectura fresca que llega después actualiza la MISMA alerta. Todo por las rutas, sin red real.
 */
const TWILIO = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
  ADMIN_CORREOS: 'equipo@divoox.com',
  YAD_TOKEN: 'yad_prueba',
};
const ZONA = 'US-FL-MIAMI';
/** Inventada: el proveedor es simulado. */
const LLAVE = 'llave-de-prueba-0123456789';
const RESPONSABLE = '+584120000000';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const LEJOS = { lat: 25.9, lng: -80.3 };

afterEach(() => vi.unstubAllGlobals());

type Envolver = (db: D1Database) => D1Database;
async function escenario(envolver?: Envolver, env: Record<string, string> = {}) {
  const sms: { para: string; texto: string }[] = [];
  const correos: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init?.body));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return new Response(JSON.stringify({ sid: `SM${sms.length}` }), { status: 200 });
    }
    correos.push(String(init?.body ?? ''));
    return new Response('{}', { status: 200 });
  });
  const m = mundo({ ...TWILIO, ...env }, { host: 'staging.tumbite.com', envolver });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.llamar(
    'PATCH',
    `/datos/admin/zonas/${ZONA}`,
    { responsableNombre: 'Responsable Zona', responsableTelefono: '+58 412 000 0000' },
    admin.token,
  );
  const alResponsable = () => sms.filter((s) => s.para === RESPONSABLE).map((s) => s.texto);
  return { m, admin, sms, correos, alResponsable };
}

async function conViaje(envolver?: Envolver, env: Record<string, string> = {}) {
  const e = await escenario(envolver, env);
  const { m, admin } = e;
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
  const cliente = await m.cuenta('cliente', 'Pasajero Uno');
  const cond = await conductorDeMoto(m, ORIGEN);
  const cot = await m.llamar(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
    cliente.token,
  );
  const id = (
    await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      cliente.token,
    )
  ).datos.viaje.id as string;
  expect(await cond.paso(id, 'aceptar')).toBe(200);
  return { ...e, cliente, cond, id };
}
type Mundo = ReturnType<typeof mundo>;
const ubicar = (m: Mundo, id: string, p: { lat: number; lng: number }, hace: string) =>
  m.DB.prepare(
    `INSERT INTO repartidores (usuario_id, lat, lng, ubicacion_en, zona_id) VALUES (?1, ?2, ?3, datetime('now', ?4), '${ZONA}')
     ON CONFLICT(usuario_id) DO UPDATE SET lat = ?2, lng = ?3, ubicacion_en = datetime('now', ?4)`,
  )
    .bind(id, p.lat, p.lng, hace)
    .run();
type Rota = { modo: 'bien' | 'falla' | 'cuelga'; veces: number };
/** La base, pero la consulta de la ubicación guardada falla o no contesta nunca. */
const ubicacionRota = (estado: Rota) => (db: D1Database) =>
  new Proxy(db, {
    get(t, k) {
      const v = Reflect.get(t, k) as unknown;
      if (k !== 'prepare')
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      return (sql: string) => {
        if (estado.modo === 'bien' || !sql.startsWith('SELECT lat, lng, ubicacion_en AS en'))
          return t.prepare(sql);
        estado.veces++;
        const first = () =>
          estado.modo === 'falla'
            ? Promise.reject(new Error('D1_ERROR: prueba'))
            : new Promise(() => undefined);
        return { bind: () => ({ first }) };
      };
    },
  });
const viajes = (m: Mundo) =>
  m.DB.prepare('SELECT id, rol, lat, lng, ubicacion_en, toques FROM emergencias_viaje').all<{
    id: string;
    rol: string;
    lat: number | null;
    lng: number | null;
    ubicacion_en: string | null;
    toques: number;
  }>();
const incidentes = (m: Mundo) =>
  m.DB.prepare(
    "SELECT id, lat, lng, ubicacion_en FROM incidentes_repartidor WHERE tipo = 'emergencia'",
  ).all<{ id: string; lat: number | null; ubicacion_en: string | null }>();

describe('C-EMERGENCIA-UBICACION-CON-HORA · lo que llega con las apps instaladas', () => {
  it('el pasajero sin ubicación: va la del conductor, dicha como tal y con su hora, y no se guarda como suya', async () => {
    const { m, cliente, cond, id, alResponsable, correos, admin } = await conViaje();
    await ubicar(m, cond.id, ORIGEN, '-65 seconds');
    const r = await m.llamar('POST', `/datos/viajes/${id}/emergencia`, {}, cliente.token);
    expect(r.estado).toBe(200);
    expect(alResponsable()).toHaveLength(1);
    expect(alResponsable()[0]).toContain('query=25.7617,-80.1918');
    expect(alResponsable()[0]).toContain(
      'ubicación del conductor, hace 1 min, la del pasajero no llegó: https://',
    );
    expect(correos.some((c) => c.includes('ubicación del conductor, hace 1 min'))).toBe(true);
    const f = (await viajes(m)).results;
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ rol: 'pasajero', lat: null, lng: null, ubicacion_en: null });
    const lista = await m.llamar('GET', '/datos/admin/viajes?lista=0', undefined, admin.token);
    expect(lista.datos.emergencias[0].lat).toBeNull();
  });

  it('el conductor desde el viaje (la app no manda nada): su última conocida, con su hora', async () => {
    const { m, cond, id, alResponsable } = await conViaje();
    await ubicar(m, cond.id, ORIGEN, '-12 minutes');
    await m.llamar('POST', `/datos/conductor/operaciones/${id}/emergencia`, {}, cond.token);
    expect(alResponsable()[0]).toContain(
      'ubicación del conductor, hace 12 min, no es reciente: https://',
    );
    expect((await viajes(m)).results[0]).toMatchObject({ rol: 'conductor', lat: ORIGEN.lat });
  });

  it('Driver instalada manda el botón del viaje SIN cuerpo: caso guardado, SMS y aviso, con su última ubicación', async () => {
    const { m, cond, id, alResponsable } = await conViaje();
    await ubicar(m, cond.id, ORIGEN, '-12 minutes');
    const responsable = await m.cuenta('repartidor', 'Responsable Zona');
    await m.DB.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?')
      .bind(RESPONSABLE, responsable.id)
      .run();
    // Como la app de hoy (packages/compartido/src/api.ts): sin cuerpo no pone «content-type».
    const r = await m.crudo(`/datos/conductor/operaciones/${id}/emergencia`, {
      method: 'POST',
      headers: { authorization: `Bearer ${cond.token}`, 'x-idioma': 'es' },
    });
    expect(r.status).toBe(200);
    const f = (await viajes(m)).results;
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ rol: 'conductor', lat: ORIGEN.lat });
    expect(f[0]!.ubicacion_en).toBeTruthy();
    expect(alResponsable()).toHaveLength(1);
    expect(alResponsable()[0]).toContain(
      'ubicación del conductor, hace 12 min, no es reciente: https://',
    );
    // El aviso al celular del responsable (queda guardado en su campana): UNO por toque. La otra fila que
    // tiene es la bienvenida de Camila, por crear aquí su cuenta de repartidor.
    const campana = await m.DB.prepare(
      "SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'panico'",
    )
      .bind(responsable.id)
      .all<{ titulo_es: string; cuerpo_es: string }>();
    expect(campana.results).toHaveLength(1);
    expect(campana.results[0]!.titulo_es).toContain('PÁNICO');
  });

  it.each([
    ['vacío', undefined],
    ['roto', '{"lat": 25.9, "lng":'],
    ['que no es un objeto', '"hola"'],
    ['con ubicación inválida', JSON.stringify({ lat: 999, lng: -80.3, edadS: 'ayer' })],
    ['con lat sin lng', JSON.stringify({ lat: 25.9 })],
  ])('cuerpo %s: las tres rutas guardan y avisan igual', async (_n, body) => {
    const { m, cliente, cond, id, alResponsable } = await conViaje();
    const rep = await m.cuenta('repartidor', 'Rita Riesgo');
    await ubicar(m, rep.id, ORIGEN, '-3 minutes');
    const tocar = (ruta: string, token: string) =>
      m.crudo(ruta, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body,
      });
    expect((await tocar(`/datos/viajes/${id}/emergencia`, cliente.token)).status).toBe(200);
    expect((await tocar(`/datos/conductor/operaciones/${id}/emergencia`, cond.token)).status).toBe(
      200,
    );
    expect((await tocar('/datos/repartidor/emergencia', rep.token)).status).toBe(201);
    expect((await viajes(m)).results).toHaveLength(2);
    expect((await incidentes(m)).results).toHaveLength(1);
    expect(alResponsable()).toHaveLength(3);
    // La mala se descarta: manda la que Divoox tiene, con su dueño.
    for (const t of alResponsable()) expect(t).toContain('query=25.7617,-80.1918');
  });

  it('una casilla mala no se lleva a las demás: el pedido sigue en el aviso', async () => {
    const { m, alResponsable } = await escenario();
    const rep = await m.cuenta('repartidor', 'Rita Riesgo');
    await ubicar(m, rep.id, ORIGEN, '-3 minutes');
    await m.llamar(
      'POST',
      '/datos/repartidor/emergencia',
      { lat: 999, lng: -80.3, pedidoId: 'P-123' },
      rep.token,
    );
    expect(alResponsable()[0]).toContain('Pedido P-123');
  });

  it('la app vieja del pasajero no dice la hora: «hora desconocida», y la del conductor al lado', async () => {
    const { m, cliente, cond, id, alResponsable } = await conViaje();
    await ubicar(m, cond.id, ORIGEN, '-3 minutes');
    await m.llamar('POST', `/datos/viajes/${id}/emergencia`, LEJOS, cliente.token);
    expect(alResponsable()[0]).toContain(
      'ubicación del pasajero, hora desconocida: https://www.google.com/maps/search/?api=1&query=25.9,-80.3',
    );
    expect(alResponsable()[0]).toContain('Ubicación del conductor, hace 3 min: https://');
  });

  it('la app vieja del repartidor: si Divoox tiene una mejor y reciente, manda esa y no calla la otra', async () => {
    const { m, alResponsable, correos } = await escenario();
    const rep = await m.cuenta('repartidor', 'Rita Riesgo');
    await ocupar(m, rep.id);
    await ubicar(m, rep.id, ORIGEN, '-2 minutes');
    const r = await m.llamar('POST', '/datos/repartidor/emergencia', LEJOS, rep.token);
    expect(r.estado).toBe(201);
    expect(alResponsable()[0]).toContain(
      'ubicación del repartidor, hace 2 min: https://www.google.com/maps/search/?api=1&query=25.7617,-80.1918',
    );
    expect(alResponsable()[0]).toContain('La que mandó el teléfono, hora desconocida: https://');
    expect(correos.some((c) => c.includes('hace 2 min') && c.includes('hora desconocida'))).toBe(
      true,
    );
    const f = (await incidentes(m)).results;
    expect(f).toHaveLength(1);
    expect(f[0]!.lat).toBe(ORIGEN.lat);
    expect(f[0]!.ubicacion_en).toBeTruthy();
  });

  it('desconectado hace horas: la del teléfono va sin hora y la vieja de Divoox se dice con la suya', async () => {
    const { m, alResponsable } = await escenario();
    const rep = await m.cuenta('repartidor', 'Rita Riesgo');
    await ocupar(m, rep.id);
    await ubicar(m, rep.id, ORIGEN, '-3 hours');
    await m.llamar('POST', '/datos/repartidor/emergencia', LEJOS, rep.token);
    expect(alResponsable()[0]).toContain(
      'ubicación del repartidor, hora desconocida: https://www.google.com/maps/search/?api=1&query=25.9,-80.3',
    );
    expect(alResponsable()[0]).toContain('La última que tenía Divoox, hace 3 h: https://');
  });

  it('sin ninguna, lo dice; y un dato roto del teléfono no frena la emergencia', async () => {
    const { m, alResponsable } = await escenario();
    const rep = await m.cuenta('repartidor', 'Rita Riesgo');
    await ocupar(m, rep.id);
    await m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, '${ZONA}')
       ON CONFLICT(usuario_id) DO UPDATE SET lat = NULL, lng = NULL, ubicacion_en = NULL`,
    )
      .bind(rep.id)
      .run();
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/emergencia',
      { lat: null, lng: 999, edadS: -4 },
      rep.token,
    );
    expect(r.estado).toBe(201);
    expect(alResponsable()[0]).toContain('sin ubicación: no llegó la del repartidor');
  });

  it.each([
    [
      'terminado',
      /destino del viaje, que ya terminó hace 5 min, la ubicación del pasajero no llegó: https:\/\/\S+query=25\.79,-80\.13/,
    ],
    ['cancelado', /sin ubicación/],
  ] as const)(
    'viaje %s y el pasajero sin ubicación: nunca la del conductor, que ya no va con él',
    async (estado, dice) => {
      const { m, cliente, cond, id, alResponsable } = await conViaje();
      if (estado === 'terminado') {
        for (const paso of ['llegue', 'iniciar', 'terminar'])
          expect(await cond.paso(id, paso), paso).toBe(200);
        await m.DB.prepare(
          "UPDATE viajes SET terminado_en = datetime('now', '-5 minutes') WHERE operacion_id = ?",
        )
          .bind(id)
          .run();
      } else
        expect(
          (
            await m.llamar('POST', `/datos/viajes/${id}/cancelar`, {}, cliente.token, {
              'idempotency-key': 'cancelar-de-prueba',
            })
          ).estado,
        ).toBe(200);
      await ubicar(m, cond.id, LEJOS, '-1 minutes');
      const antes = alResponsable().length;
      await m.llamar('POST', `/datos/viajes/${id}/emergencia`, {}, cliente.token);
      const texto = alResponsable()[antes] ?? '';
      expect(texto).toMatch(dice);
      expect(texto).not.toContain('25.9,-80.3');
      const f = (await viajes(m)).results;
      expect(f).toHaveLength(1);
      expect(f[0]).toMatchObject({ lat: null, lng: null, ubicacion_en: null });
    },
  );

  it('la repetición «sin atender» lleva la antigüedad de ese momento', async () => {
    const { m, admin, cliente, cond, id } = await conViaje();
    const push: { title?: string; body?: string }[] = [];
    await m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, capacidades) VALUES (?, ?, 'android', 'ofertas-bucle,canal-panico,canal-dinero')",
    )
      .bind('ExponentPushToken[equipo-emergencia]', admin.id)
      .run();
    await m.DB.prepare("UPDATE zonas SET responsable_telefono = '' WHERE id = ?").bind(ZONA).run();
    await m.DB.prepare("UPDATE usuarios SET correo = 'equipo@divoox.com' WHERE id = ?")
      .bind(admin.id)
      .run();
    await ubicar(m, cond.id, ORIGEN, '-65 seconds');
    await m.llamar('POST', `/datos/viajes/${id}/emergencia`, {}, cliente.token);
    vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
      const j = JSON.parse(String(init?.body ?? 'null')) as unknown;
      push.push(...((Array.isArray(j) ? j : [j]) as typeof push));
      return new Response(JSON.stringify({ data: [{ status: 'ok', id: 'x' }] }), { status: 200 });
    });
    await m.DB.prepare(
      "UPDATE emergencias_viaje SET creado_en = datetime('now', '-2 minutes')",
    ).run();
    await ubicar(m, cond.id, ORIGEN, '-185 seconds');
    const { insistirPanicos } = await import('./panicoZona');
    await insistirPanicos({ ...TWILIO, DB: m.DB } as unknown as Env, m.DB);
    const r = push.filter((p) => /unanswered|sin atender/.test(p.title ?? ''));
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]!.body).toMatch(/driver’s location, 3 min ago|ubicación del conductor, hace 3 min/);
  });
});

/** Lo que de verdad sale hacia el proveedor de Venezuela: el equipo y el responsable tienen +58. */
async function conVenezuela() {
  const e = await conViaje(undefined, {
    SMSMASIVO_API_KEY: LLAVE,
    SMSMASIVO_ENCENDIDO: 'si',
  });
  const EQUIPO = '+584165550100';
  await e.m.DB.prepare(
    "UPDATE usuarios SET correo = 'equipo@divoox.com', telefono = ? WHERE id = ?",
  )
    .bind(EQUIPO, e.admin.id)
    .run();
  const salio: { para: string; texto: string }[] = [];
  vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
    const j = JSON.parse(String(init?.body ?? 'null')) as {
      channel?: string;
      to: string;
      message: string;
    };
    if (j?.channel === 'SMS') salio.push({ para: j.to, texto: j.message });
    return Response.json({ requestId: `req-${salio.length}`, status: 'ACCEPTED' }, { status: 202 });
  });
  /** Los del equipo y los del responsable, aparte; nada sale a nadie más. */
  const leer = () => {
    const cifras = (t: string) => t.replace(/\D/g, '').slice(-10);
    const a = (p: string) => salio.filter((s) => cifras(s.para) === cifras(p)).map((s) => s.texto);
    expect(a(EQUIPO).length + a(RESPONSABLE).length).toBe(salio.length);
    return { equipo: a(EQUIPO), responsable: a(RESPONSABLE) };
  };
  return { ...e, leer };
}

describe('C-EMERGENCIA-UBICACION-CON-HORA · el SMS que sale a +58 dice de quién es la ubicación', () => {
  const revisar = (textos: string[], enlace: string, dice: string) => {
    expect(textos).toHaveLength(1);
    expect(textos[0]!.length).toBeLessThanOrEqual(160);
    expect(textos[0]).toContain(`https://maps.google.com/?q=${enlace} ${dice}.`);
  };

  it('pasajero sin ubicación: al equipo y al responsable les dice «conductor» y su hora', async () => {
    const { m, cliente, cond, id, leer } = await conVenezuela();
    await ubicar(m, cond.id, ORIGEN, '-2410 seconds');
    await m.llamar('POST', `/datos/viajes/${id}/emergencia`, {}, cliente.token);
    const { equipo, responsable } = leer();
    for (const t of [equipo, responsable]) revisar(t, '25.76170,-80.19180', 'conductor hace 40min');
  });

  it('pasajero con su ubicación: a los dos les dice «pasajero» y su hora', async () => {
    const { m, cliente, id, leer } = await conVenezuela();
    await m.llamar(
      'POST',
      `/datos/viajes/${id}/emergencia`,
      { ...LEJOS, edadS: 125 },
      cliente.token,
    );
    const { equipo, responsable } = leer();
    for (const t of [equipo, responsable]) revisar(t, '25.90000,-80.30000', 'pasajero hace 2min');
  });

  it('el repartidor: a los dos «repartidor» y su hora; la ubicación nueva también', async () => {
    const { m, leer } = await conVenezuela();
    const rep = await m.cuenta('repartidor', 'Rita Riesgo');
    // Por qué cambió (27 dic 2026, C-EMERGENCIA-CONDUCTOR-SE-ATIENDE): no tenía nada en curso, y sin nada
    // en curso sale un solo SMS, al responsable (la prueba siguiente). En curso, los dos de siempre.
    await ocupar(m, rep.id);
    await ubicar(m, rep.id, ORIGEN, '-3 hours');
    const r = await m.llamar('POST', '/datos/repartidor/emergencia', {}, rep.token);
    for (const t of Object.values(leer())) revisar(t, '25.76170,-80.19180', 'repartidor hace 3h');
    await m.llamar(
      'POST',
      `/datos/repartidor/emergencia/${String(r.datos.panicoId)}/ubicacion`,
      { ...LEJOS, edadS: 1 },
      rep.token,
    );
    for (const t of Object.values(leer()))
      revisar(t.slice(1), '25.90000,-80.30000', 'repartidor hace 1min');
  });

  it('el repartidor SIN nada en curso: un solo SMS, al responsable, y lo dice; la ubicación nueva no manda otro', async () => {
    const { m, leer } = await conVenezuela();
    const rep = await m.cuenta('repartidor', 'Rita Riesgo');
    await ubicar(m, rep.id, ORIGEN, '-3 hours');
    const r = await m.llamar('POST', '/datos/repartidor/emergencia', {}, rep.token);
    const unSolo = () => {
      const { equipo, responsable } = leer();
      expect(equipo).toEqual([]);
      expect(responsable).toHaveLength(1);
      expect(responsable[0]!.length).toBeLessThanOrEqual(160);
      expect(responsable[0]).toContain('sin viaje en curso, puede ser un toque sin querer');
    };
    unSolo();
    const nueva = await m.llamar(
      'POST',
      `/datos/repartidor/emergencia/${String(r.datos.panicoId)}/ubicacion`,
      { ...LEJOS, edadS: 1 },
      rep.token,
    );
    expect(nueva.datos).toMatchObject({ actualizada: true });
    unSolo();
  });
});

describe('C-EMERGENCIA-SIN-FRENO · «Llamar ya» a +58 lleva el teléfono entero', () => {
  const ZONA_LARGA = 'Ciudad Güígüe de los Ángeles del Paragüipoa Norte';
  /** Los mismos nombres con y sin tildes: el SMS tiene que salir idéntico. */
  const NOMBRES = {
    'con tildes': [
      'María Ángela Ñúñez de los Ríos y Peñalver',
      'José Ramón Güerére Íñiguez del Ávila',
    ],
    'sin tildes': [
      'Maria Angela Nunez de los Rios y Penalver',
      'Jose Ramon Guerere Iniguez del Avila',
    ],
  } as const;
  async function llamarYa(nombres: keyof typeof NOMBRES, motivo: 'ayuda' | 'sin_respuesta') {
    const { m, cliente, id, leer } = await conVenezuela();
    const [ella, dueno] = NOMBRES[nombres];
    await m.DB.batch([
      m.DB.prepare(
        "UPDATE viajes SET pasajero_nombre = ?, pasajero_telefono = '+584145550177' WHERE operacion_id = ?",
      ).bind(ella, id),
      m.DB.prepare("UPDATE usuarios SET nombre = ?, telefono = '+584145550188' WHERE id = ?").bind(
        dueno,
        cliente.id,
      ),
      m.DB.prepare('UPDATE zonas SET nombre = ? WHERE id = ?').bind(ZONA_LARGA, ZONA),
    ]);
    const r = await m.llamar('POST', `/datos/viajes/${id}/emergencia`, {}, cliente.token);
    const antes = leer().equipo.length;
    await m.llamar(
      'POST',
      `/datos/viajes/${id}/emergencia/${String(r.datos.panicoId)}/respuesta`,
      { respuesta: motivo },
      cliente.token,
    );
    const textos = leer().equipo.slice(antes);
    expect(textos).toHaveLength(1);
    return textos[0]!;
  }

  it.each([
    ['sin_respuesta', 'SIN RESPUESTA'],
    ['ayuda', 'PIDE AYUDA'],
  ] as const)(
    '%s, viaje para otra persona, nombres y zona largos: su teléfono entero en un solo SMS',
    async (motivo, dice) => {
      const texto = await llamarYa('con tildes', motivo);
      // Un SMS de 160 solo cuenta de uno en uno si todo está en el alfabeto básico.
      expect(texto).toMatch(/^[\x20-\x7e]+$/);
      expect(texto.length).toBeLessThanOrEqual(160);
      expect(texto).toContain(`${dice}: pasajero tel +584145550177, Maria Angela`);
      expect(texto).toContain('Lo pidio Jose Ramon');
      expect(texto).toContain('+584145550188');
      expect(texto).toMatch(/Llamar ya\.$/);
      expect(await llamarYa('sin tildes', motivo)).toBe(texto);
    },
  );
});

describe('C-EMERGENCIA-UBICACION-CON-HORA · una base que todavía no tiene la columna de la hora', () => {
  it('la emergencia, el segundo toque, la repetición y el reporte de incidente entran igual', async () => {
    const { m, cliente, id, alResponsable } = await conViaje();
    const rep = await m.cuenta('repartidor', 'Rita Riesgo');
    await ubicar(m, rep.id, ORIGEN, '-1 minutes');
    for (const tabla of ['emergencias_viaje', 'incidentes_repartidor'])
      await m.DB.prepare(`ALTER TABLE ${tabla} DROP COLUMN ubicacion_en`).run();
    for (const toques of [1, 2]) {
      const r = await m.llamar('POST', `/datos/viajes/${id}/emergencia`, LEJOS, cliente.token);
      expect(r.estado).toBe(200);
      expect(r.datos.toques).toBe(toques);
    }
    expect(alResponsable()).toHaveLength(1);
    expect((await m.llamar('POST', '/datos/repartidor/emergencia', {}, rep.token)).estado).toBe(
      201,
    );
    const i = await m.llamar(
      'POST',
      '/datos/repartidor/incidentes',
      { motivo: 'robo', detalle: 'Prueba de reporte', ...LEJOS },
      rep.token,
    );
    expect(i.estado).toBeLessThan(300);
    expect(
      await m.DB.prepare(
        "SELECT COUNT(*) AS n FROM incidentes_repartidor WHERE tipo = 'incidente'",
      ).first<{ n: number }>(),
    ).toEqual({ n: 1 });
    await m.DB.prepare(
      "UPDATE emergencias_viaje SET creado_en = datetime('now', '-2 minutes')",
    ).run();
    const { insistirPanicos } = await import('./panicoZona');
    await expect(
      insistirPanicos({ ...TWILIO, DB: m.DB } as unknown as Env, m.DB),
    ).resolves.toBeGreaterThanOrEqual(0);
    expect(
      await m.DB.prepare(
        "SELECT COUNT(*) AS n FROM flex_avisos WHERE tipo = 'panico_repetido'",
      ).first<{ n: number }>(),
    ).toEqual({ n: 1 });
  });
});

describe('C-EMERGENCIA-UBICACION-CON-HORA · buscar la ubicación nunca frena el aviso', () => {
  it.each(['falla', 'cuelga'] as const)('la consulta %s: el aviso sale igual', async (modo) => {
    const estado: Rota = { modo: 'bien', veces: 0 };
    const { m, cliente, id, alResponsable } = await conViaje(ubicacionRota(estado));
    const rep = await m.cuenta('repartidor', 'Rita Riesgo');
    await ocupar(m, rep.id);
    await ubicar(m, rep.id, ORIGEN, '-1 minutes');
    estado.modo = modo;
    const antes = Date.now();
    const r = await m.llamar('POST', `/datos/viajes/${id}/emergencia`, {}, cliente.token);
    expect(r.estado).toBe(200);
    expect(r.datos.numero).toBe('911');
    expect(alResponsable()).toHaveLength(1);
    expect(alResponsable()[0]).toContain(
      'sin ubicación: no llegó la del pasajero ni hay una del conductor',
    );
    const d = await m.llamar('POST', '/datos/repartidor/emergencia', LEJOS, rep.token);
    expect(d.estado).toBe(201);
    expect(alResponsable()).toHaveLength(2);
    expect(alResponsable()[1]).toContain('ubicación del repartidor, hora desconocida: ');
    expect(estado.veces).toBe(2);
    expect(Date.now() - antes).toBeLessThan(6000);
  });

  it('«¿Todo bien?» → «ayuda» pasa por el mismo aviso, con la del conductor', async () => {
    const { m, cliente, cond, id, alResponsable } = await conViaje();
    await ubicar(m, cond.id, ORIGEN, '-65 seconds');
    await m.DB.prepare(
      "INSERT INTO alertas_viaje (id, operacion_id, tipo) VALUES ('alerta-1', ?, 'desvio')",
    )
      .bind(id)
      .run();
    const r = await m.llamar(
      'POST',
      `/datos/viajes/${id}/alerta`,
      { respuesta: 'ayuda' },
      cliente.token,
    );
    expect(r.estado).toBe(200);
    expect(alResponsable()[0]).toContain('ubicación del conductor, hace 1 min');
  });

  it.each([undefined, '{"respuesta":'])(
    '«¿Todo bien?» con el cuerpo vacío o roto: se toma como «ayuda» y avisa',
    async (body) => {
      const { m, cliente, id, alResponsable } = await conViaje();
      await m.DB.prepare(
        "INSERT INTO alertas_viaje (id, operacion_id, tipo) VALUES ('alerta-1', ?, 'desvio')",
      )
        .bind(id)
        .run();
      const r = await m.crudo(`/datos/viajes/${id}/alerta`, {
        method: 'POST',
        headers: { authorization: `Bearer ${cliente.token}` },
        body,
      });
      expect(r.status).toBe(200);
      expect(alResponsable()).toHaveLength(1);
    },
  );
});

describe('C-EMERGENCIA-UBICACION-CON-HORA · lo que mandarán las apps nuevas', () => {
  it('lectura de hace 3 horas, dicha; la fresca entra en la MISMA alerta y avisa una sola vez', async () => {
    const { m, alResponsable } = await escenario();
    const rep = await m.cuenta('repartidor', 'Rita Riesgo');
    await ocupar(m, rep.id);
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/emergencia',
      { ...LEJOS, edadS: 3 * 3600 },
      rep.token,
    );
    expect(alResponsable()[0]).toContain('ubicación del repartidor, hace 3 h, no es reciente: ');
    const ruta = `/datos/repartidor/emergencia/${String(r.datos.panicoId)}/ubicacion`;
    const nueva = { lat: 25.771, lng: -80.191, edadS: 2 };
    const u = await m.llamar('POST', ruta, nueva, rep.token);
    expect(u.estado).toBe(200);
    expect(u.datos.actualizada).toBe(true);
    expect((await incidentes(m)).results).toHaveLength(1);
    expect((await incidentes(m)).results[0]!.lat).toBe(25.771);
    expect(alResponsable()).toHaveLength(2);
    expect(alResponsable()[1]).toContain('ubicación nueva de la misma alerta');
    expect(alResponsable()[1]).toContain(
      'ubicación del repartidor, hace menos de 1 min: https://www.google.com/maps/search/?api=1&query=25.771,-80.191',
    );
    // Otra más: ni otro aviso, ni hacia atrás.
    await m.llamar('POST', ruta, { ...nueva, edadS: 0 }, rep.token);
    expect(
      (await m.llamar('POST', ruta, { ...LEJOS, edadS: 900 }, rep.token)).datos.actualizada,
    ).toBe(false);
    expect((await m.llamar('POST', ruta, LEJOS, rep.token)).datos.actualizada).toBe(false);
    expect((await m.llamar('POST', ruta, {}, rep.token)).datos.actualizada).toBe(false);
    expect((await incidentes(m)).results[0]!.lat).toBe(25.771);
    expect(alResponsable()).toHaveLength(2);
  });

  it('si el primer aviso ya iba con una de ese momento, la nueva se guarda sin molestar a nadie', async () => {
    const { m, cliente, id, alResponsable } = await conViaje();
    const r = await m.llamar(
      'POST',
      `/datos/viajes/${id}/emergencia`,
      { ...LEJOS, edadS: 30 },
      cliente.token,
    );
    const u = await m.llamar(
      'POST',
      `/datos/viajes/${id}/emergencia/${String(r.datos.panicoId)}/ubicacion`,
      { lat: 25.901, lng: -80.301, edadS: 1 },
      cliente.token,
    );
    expect(u.datos.actualizada).toBe(true);
    const f = (await viajes(m)).results;
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ lat: 25.901, toques: 1 });
    expect(alResponsable()).toHaveLength(1);
  });

  it('solo la actualiza quien tocó el botón, en ese viaje, y nunca una cerrada', async () => {
    const { m, cliente, cond, id } = await conViaje();
    const r = await m.llamar('POST', `/datos/viajes/${id}/emergencia`, {}, cliente.token);
    const panico = String(r.datos.panicoId);
    const cuerpo = { ...LEJOS, edadS: 1 };
    const otro = await m.cuenta('cliente', 'Otro Prueba');
    for (const [ruta, token] of [
      [`/datos/viajes/${id}/emergencia/${panico}/ubicacion`, otro.token],
      [`/datos/viajes/otro-viaje/emergencia/${panico}/ubicacion`, cliente.token],
      [`/datos/conductor/operaciones/${id}/emergencia/${panico}/ubicacion`, cond.token],
      [`/datos/repartidor/emergencia/${panico}/ubicacion`, cond.token],
    ] as const)
      expect((await m.llamar('POST', ruta, cuerpo, token)).estado, ruta).toBe(404);
    await m.DB.prepare("UPDATE emergencias_viaje SET atendida_en = datetime('now')").run();
    const cerrada = await m.llamar(
      'POST',
      `/datos/viajes/${id}/emergencia/${panico}/ubicacion`,
      cuerpo,
      cliente.token,
    );
    expect(cerrada.datos.actualizada).toBe(false);
    expect((await viajes(m)).results[0]!.lat).toBeNull();
  });
});
