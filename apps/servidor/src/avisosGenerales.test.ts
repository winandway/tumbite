import { afterEach, describe, expect, it } from 'vitest';
import { PERMISO_AVISOS_CONDUCTORES, TOPE_AVISOS_GENERALES_DIA } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { mundo as mundoAgentes } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';
import { usarTransporteAvisos } from './notificaciones';
import type { Env } from './env';
import {
  horaCiudadAUtc,
  procesarAvisosGenerales,
  revisarAvisoGeneral,
  sembrarNovedades,
} from './avisosGenerales';
import { NOVEDADES_CONDUCTORES } from './novedadesConductores';

/**
 * C-AVISOS-GENERALES (13 dic 2026, Richard por Gerencia: «programar las notificaciones generales para
 * todos los conductores de todo lo que se haga») — todos los países. Fija: solo el equipo (o el
 * Gerente de su ciudad con permiso) escribe; el texto pasa la revisión; a quién llega (país, ciudad,
 * versión, solo Driver); la confirmación del número; el tope de dos al día; lotes con reintentos;
 * programado a la hora de la ciudad; la bandeja con su punto; abrir cuenta una vez; la salud; y las
 * novedades del tren como borrador que nunca salen solas.
 */
type Mensaje = { to: string; title: string; body: string; data: Record<string, string> };

function expoFalso(opciones: { caido?: boolean; muertos?: string[] } = {}) {
  const lotes: Mensaje[][] = [];
  let n = 0;
  usarTransporteAvisos(async (url, init) => {
    if (String(url).includes('getReceipts'))
      return new Response(JSON.stringify({ data: {} }), { status: 200 });
    if (opciones.caido) throw new Error('fetch failed');
    const lote = JSON.parse(String(init.body)) as Mensaje[];
    lotes.push(lote);
    return new Response(
      JSON.stringify({
        data: lote.map((m) =>
          opciones.muertos?.includes(m.to)
            ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }
            : { status: 'ok', id: `ticket-${++n}` },
        ),
      }),
      { status: 200 },
    );
  });
  return { lotes, mensajes: () => lotes.flat() };
}

const SF = 'VE-SF';
const MIA = 'US-FL-MIAMI';

type M = ReturnType<typeof mundo>;

async function zonas(m: M) {
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'San Félix', 'VE', 'USD', 'America/Caracas', 8.35, -62.65, 30, 1)",
  )
    .bind(SF)
    .run();
}

/** Un conductor con su ciudad, su idioma y (si se da) su Driver instalado en esa versión. */
async function conductor(
  m: M,
  zona: string,
  opciones: { idioma?: 'es' | 'en'; version?: string; token?: string } = {},
) {
  const c = await m.cuenta('repartidor');
  await m.DB.prepare('UPDATE usuarios SET zona_id = ?, idioma = ? WHERE id = ?')
    .bind(zona, opciones.idioma ?? 'es', c.id)
    .run();
  if (opciones.token)
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: opciones.token, plataforma: 'android' },
      c.token,
      { 'x-tumbite-app': `repartidor/${opciones.version ?? '0.1.100'} android` },
    );
  return c;
}

const aviso = (extra: Record<string, unknown> = {}) => ({
  tituloEs: 'Novedad en Divoox Driver',
  cuerpoEs: 'Ya puedes cambiar tu foto de perfil desde «Mi perfil». El equipo la revisa enseguida.',
  tituloEn: 'New in Divoox Driver',
  cuerpoEn:
    'You can now change your profile photo from «My profile». The team reviews it right away.',
  ...extra,
});

const env = (m: M) => ({ DB: m.DB }) as unknown as Env;

async function crearYEnviar(
  m: M,
  token: string,
  extra: Record<string, unknown> = {},
  envio: Record<string, unknown> = {},
) {
  const r = await m.llamar('POST', '/datos/admin/avisos-conductores', aviso(extra), token);
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const id = r.datos.id as string;
  const q = new URLSearchParams({
    pais: String(extra.pais ?? ''),
    zona: String(extra.zonaId ?? ''),
    versionOp: String(extra.versionOp ?? ''),
    version: String(extra.version ?? ''),
  });
  const a = await m.llamar('GET', `/datos/admin/avisos-conductores/alcance?${q}`, undefined, token);
  const e = await m.llamar(
    'POST',
    `/datos/admin/avisos-conductores/${id}/enviar`,
    { confirmados: a.datos.conductores, ...envio },
    token,
  );
  return { id, alcance: a.datos, envio: e };
}

describe('C-AVISOS-GENERALES: avisos a todos los conductores', () => {
  afterEach(() => usarTransporteAvisos(null));

  it('solo el equipo entra; el texto pasa la revisión y queda como borrador sin mandar nada', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const rep = await m.cuenta('repartidor');
    const x = expoFalso();
    expect(
      (await m.llamar('GET', '/datos/admin/avisos-conductores', undefined, rep.token)).estado,
    ).toBe(403);
    const malo = await m.llamar(
      'POST',
      '/datos/admin/avisos-conductores',
      aviso({ tituloEs: 'NUEVO EN TUMBITE 🎉' }),
      admin.token,
    );
    expect(malo.estado).toBe(422);
    const proveedor = await m.llamar(
      'POST',
      '/datos/admin/avisos-conductores',
      aviso({ cuerpoEs: 'Los avisos ahora salen por Expo y llegan más rápido.' }),
      admin.token,
    );
    expect(proveedor.estado).toBe(422);
    const boton = await m.llamar(
      'POST',
      '/datos/admin/avisos-conductores',
      aviso({ boton: 'pagarle-a-alguien' }),
      admin.token,
    );
    expect(boton.estado).toBe(422);
    const bien = await m.llamar('POST', '/datos/admin/avisos-conductores', aviso(), admin.token);
    expect(bien.estado, JSON.stringify(bien.datos)).toBe(201);
    const l = await m.llamar('GET', '/datos/admin/avisos-conductores', undefined, admin.token);
    expect(l.estado).toBe(200);
    expect(l.datos.avisos.find((a: { id: string }) => a.id === bien.datos.id).estado).toBe(
      'borrador',
    );
    expect(x.mensajes()).toHaveLength(0);
  });

  it('cuenta por país, ciudad y versión, solo conductores y solo el Driver', async () => {
    const m = mundo();
    await zonas(m);
    const admin = await m.cuenta('admin');
    await conductor(m, SF, { token: 'ExponentPushToken[sf-vieja]', version: '0.1.90' });
    await conductor(m, SF, { token: 'ExponentPushToken[sf-nueva]', version: '0.1.100' });
    await conductor(m, SF);
    await conductor(m, MIA, { token: 'ExponentPushToken[mia]', version: '0.1.100' });
    const cli = await m.cuenta('cliente');
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(SF, cli.id).run();
    const contar = async (q: string) =>
      (
        await m.llamar(
          'GET',
          `/datos/admin/avisos-conductores/alcance?${q}`,
          undefined,
          admin.token,
        )
      ).datos;
    expect(await contar('')).toMatchObject({ conductores: 4, conCelular: 3, celulares: 3 });
    expect((await contar('pais=VE')).conductores).toBe(3);
    expect((await contar(`zona=${SF}`)).conductores).toBe(3);
    expect((await contar(`zona=${SF}&versionOp=menor&version=0.1.100`)).conductores).toBe(1);
    expect((await contar('versionOp=desde&version=0.1.100')).conductores).toBe(2);
  });

  it('pide el número confirmado; sale al Driver de cada uno en su idioma, con su botón, y llega a su bandeja', async () => {
    const m = mundo();
    await zonas(m);
    const admin = await m.cuenta('admin');
    const es = await conductor(m, SF, { token: 'ExponentPushToken[es]', idioma: 'es' });
    const en = await conductor(m, SF, { token: 'ExponentPushToken[en]', idioma: 'en' });
    const cli = await m.cuenta('cliente');
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: 'ExponentPushToken[cli]', plataforma: 'ios' },
      cli.token,
      {
        'x-tumbite-app': 'cliente/0.1.80 ios',
      },
    );
    const x = expoFalso();
    const r = await m.llamar(
      'POST',
      '/datos/admin/avisos-conductores',
      aviso({ zonaId: SF, boton: 'foto' }),
      admin.token,
    );
    const mal = await m.llamar(
      'POST',
      `/datos/admin/avisos-conductores/${r.datos.id}/enviar`,
      { confirmados: 7 },
      admin.token,
    );
    expect(mal.estado).toBe(409);
    expect(x.mensajes()).toHaveLength(0);
    const ok = await m.llamar(
      'POST',
      `/datos/admin/avisos-conductores/${r.datos.id}/enviar`,
      { confirmados: 2 },
      admin.token,
    );
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(200);
    const enviados = x.mensajes();
    expect(enviados.map((e) => e.to).sort()).toEqual([
      'ExponentPushToken[en]',
      'ExponentPushToken[es]',
    ]);
    expect(enviados.find((e) => e.to === 'ExponentPushToken[en]')?.title).toBe(
      'New in Divoox Driver',
    );
    expect(enviados.find((e) => e.to === 'ExponentPushToken[es]')?.title).toBe(
      'Novedad en Divoox Driver',
    );
    expect(enviados[0]?.data).toMatchObject({
      tipo: 'aviso_general',
      avisoId: r.datos.id,
      boton: 'foto',
    });
    // Su bandeja: el aviso completo con el punto de lo nuevo; abrir «Avisos» lo deja en cero.
    const b = await m.llamar('GET', '/datos/repartidor/avisos', undefined, es.token, {
      'x-idioma': 'es',
    });
    const g = b.datos.avisos.find((a: { tipo: string }) => a.tipo === 'aviso_general');
    expect(g?.general).toMatchObject({
      titulo: 'Novedad en Divoox Driver',
      boton: 'foto',
      abierto: false,
    });
    expect(g?.general?.textoBoton).toBe('Cambiar mi foto');
    expect(b.datos.sinLeer).toBeGreaterThanOrEqual(1);
    await m.llamar(
      'POST',
      '/datos/campana/visto',
      { campana: 'repartidor', hasta: g.en },
      es.token,
    );
    expect(
      (await m.llamar('GET', '/datos/repartidor/avisos', undefined, es.token)).datos.sinLeer,
    ).toBe(0);
    // Abrirlo cuenta una sola vez, y el historial lo dice.
    const abrir = () =>
      m.llamar('POST', `/datos/repartidor/avisos-generales/${r.datos.id}/abierto`, {}, es.token);
    expect((await abrir()).datos.anotado).toBe(true);
    expect((await abrir()).datos.anotado).toBe(false);
    const h = await m.llamar('GET', '/datos/admin/avisos-conductores', undefined, admin.token);
    const fila = h.datos.avisos.find((a: { id: string }) => a.id === r.datos.id);
    expect(fila.estado).toBe('enviado');
    expect(fila.cifras).toMatchObject({ destinatarios: 2, enviados: 2, abrieron: 1, fallidos: 0 });
    expect(en.id).toBeTruthy();
  });

  it('como mucho dos avisos al celular en 24 horas; el tercero queda en su bandeja; el urgente pasa', async () => {
    const m = mundo();
    await zonas(m);
    const admin = await m.cuenta('admin');
    const c = await conductor(m, SF, { token: 'ExponentPushToken[tope]' });
    const x = expoFalso();
    for (let i = 0; i < TOPE_AVISOS_GENERALES_DIA; i++)
      expect((await crearYEnviar(m, admin.token)).envio.estado).toBe(200);
    expect(x.mensajes()).toHaveLength(TOPE_AVISOS_GENERALES_DIA);
    const tercero = await crearYEnviar(m, admin.token);
    expect(tercero.envio.estado).toBe(200);
    expect(x.mensajes()).toHaveLength(TOPE_AVISOS_GENERALES_DIA);
    const b = await m.llamar('GET', '/datos/repartidor/avisos', undefined, c.token);
    expect(b.datos.avisos.filter((a: { tipo: string }) => a.tipo === 'aviso_general')).toHaveLength(
      3,
    );
    const urgente = await crearYEnviar(m, admin.token, { urgente: true });
    expect(urgente.envio.estado).toBe(200);
    expect(x.mensajes()).toHaveLength(TOPE_AVISOS_GENERALES_DIA + 1);
    const h = await m.llamar('GET', '/datos/admin/avisos-conductores', undefined, admin.token);
    expect(h.datos.avisos.find((a: { id: string }) => a.id === tercero.id).cifras.soloBandeja).toBe(
      1,
    );
  });

  it('si el envío falla reintenta dos veces y después lo deja fallido con su motivo; un teléfono borrado se apaga', async () => {
    const m = mundo();
    await zonas(m);
    const admin = await m.cuenta('admin');
    await conductor(m, SF, { token: 'ExponentPushToken[cae]' });
    await conductor(m, SF, { token: 'ExponentPushToken[borrado]' });
    expoFalso({ caido: true });
    const { id } = await crearYEnviar(m, admin.token);
    const estado = () =>
      m.DB.prepare(
        "SELECT d.estado, d.intentos, d.error FROM avisos_generales_destinos d JOIN dispositivos t ON t.usuario_id = d.usuario_id WHERE d.aviso_id = ? AND t.token = 'ExponentPushToken[cae]'",
      )
        .bind(id)
        .first<{ estado: string; intentos: number; error: string }>();
    expect(await estado()).toMatchObject({ estado: 'pendiente', intentos: 1 });
    const adelantar = () =>
      m.DB.prepare(
        "UPDATE avisos_generales_destinos SET proximo_intento = datetime('now', '-1 minute') WHERE estado = 'pendiente'",
      ).run();
    await adelantar();
    await procesarAvisosGenerales(env(m), m.DB);
    expect(await estado()).toMatchObject({ estado: 'pendiente', intentos: 2 });
    expoFalso({ caido: true, muertos: ['ExponentPushToken[borrado]'] });
    await adelantar();
    await procesarAvisosGenerales(env(m), m.DB);
    const final = await estado();
    expect(final?.estado).toBe('fallido');
    expect(final?.error).toMatch(/fetch failed/);
    // Ya no queda nadie pendiente: el aviso se cierra.
    const a = await m.DB.prepare('SELECT estado FROM avisos_generales WHERE id = ?')
      .bind(id)
      .first<{ estado: string }>();
    expect(a?.estado).toBe('enviado');
  });

  it('programado a la hora de la ciudad: no sale antes; el reloj lo manda a su hora; la salud avisa si se atrasa', async () => {
    const m = mundo();
    await zonas(m);
    const admin = await m.cuenta('admin');
    await conductor(m, SF, { token: 'ExponentPushToken[prog]' });
    const x = expoFalso();
    const manana = new Date(Date.now() + 26 * 3_600_000 - 4 * 3_600_000).toISOString().slice(0, 16);
    const { id, envio } = await crearYEnviar(m, admin.token, { zonaId: SF }, { cuando: manana });
    expect(envio.estado, JSON.stringify(envio.datos)).toBe(200);
    expect(envio.datos.estado).toBe('programado');
    expect(horaCiudadAUtc('2026-12-14T09:30', 'America/Caracas')).toBe('2026-12-14 13:30:00');
    await procesarAvisosGenerales(env(m), m.DB);
    expect(x.mensajes()).toHaveLength(0);
    const pasada = await m.llamar('POST', '/datos/admin/avisos-conductores', aviso(), admin.token);
    const ayer = await m.llamar(
      'POST',
      `/datos/admin/avisos-conductores/${pasada.datos.id}/enviar`,
      { confirmados: 1, cuando: '2020-01-01T10:00', zonaHoraria: 'America/Caracas' },
      admin.token,
    );
    expect(ayer.estado).toBe(422);
    // Se atrasa: la pieza se pone roja pero el sitio sigue sano (200).
    await m.DB.prepare(
      "UPDATE avisos_generales SET programado_para = datetime('now', '-20 minutes') WHERE id = ?",
    )
      .bind(id)
      .run();
    const s = await m.llamar('GET', '/datos/salud');
    expect(s.datos.piezas.avisosGenerales).toBe('error');
    await procesarAvisosGenerales(env(m), m.DB);
    expect(x.mensajes()).toHaveLength(1);
    expect((await m.llamar('GET', '/datos/salud')).datos.piezas.avisosGenerales).toBe('ok');
  });

  it('las novedades del tren quedan como borrador una sola vez, nunca salen solas y lo descartado no vuelve', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    await conductor(m, MIA, { token: 'ExponentPushToken[nov]' });
    const x = expoFalso();
    expect(await sembrarNovedades(m.DB)).toBe(NOVEDADES_CONDUCTORES.length);
    expect(await sembrarNovedades(m.DB)).toBe(0);
    await procesarAvisosGenerales(env(m), m.DB);
    expect(x.mensajes()).toHaveLength(0);
    const l = await m.llamar('GET', '/datos/admin/avisos-conductores', undefined, admin.token);
    const deTren = l.datos.avisos.filter((a: { origen: string }) => a.origen === 'tren');
    expect(deTren).toHaveLength(NOVEDADES_CONDUCTORES.length);
    for (const a of deTren) {
      expect(a.estado).toBe('borrador');
      expect(a.desde).toBeTruthy();
    }
    const claves = deTren.map((a: { id: string }) => a.id);
    expect(
      (
        await m.llamar(
          'POST',
          `/datos/admin/avisos-conductores/${claves[0]}/descartar`,
          {},
          admin.token,
        )
      ).estado,
    ).toBe(200);
    // Llega otra novedad en el tren siguiente: entra solo la nueva; la descartada no vuelve.
    const nueva = {
      clave: 'novedad-prueba-tren-siguiente',
      desde: 'Prueba',
      tituloEs: 'Otra novedad',
      cuerpoEs: 'Una novedad de prueba para el tren siguiente.',
      tituloEn: 'Another update',
      cuerpoEn: 'A test update for the next release.',
    };
    expect(await sembrarNovedades(m.DB, [...NOVEDADES_CONDUCTORES, nueva])).toBe(1);
    const l2 = await m.llamar('GET', '/datos/admin/avisos-conductores', undefined, admin.token);
    expect(l2.datos.avisos.filter((a: { origen: string }) => a.origen === 'tren')).toHaveLength(
      NOVEDADES_CONDUCTORES.length,
    );
  });

  it('cada novedad del catálogo pasa la misma revisión del panel y su clave es única', () => {
    const claves = new Set<string>();
    for (const n of NOVEDADES_CONDUCTORES) {
      expect(revisarAvisoGeneral(n), n.clave).toEqual([]);
      expect(claves.has(n.clave), n.clave).toBe(false);
      claves.add(n.clave);
    }
    // Los tres de lo ya publicado (13 dic 2026) están como borrador.
    expect([...claves]).toEqual(
      expect.arrayContaining([
        'novedad-2026-12-13-desconexion',
        'novedad-2026-12-10-foto-perfil',
        'novedad-2026-12-13-recarga-pago-movil',
      ]),
    );
  });
});

describe('C-AVISOS-GENERALES: el Gerente de Zona, solo su ciudad y con su permiso', () => {
  afterEach(() => usarTransporteAvisos(null));

  it('sin el permiso, 403; con él, solo cuenta y manda a su ciudad aunque pida otra', async () => {
    const g = await mundoAgentes();
    const a = await g.agente('Gerente De Ejemplo');
    const aqui = await g.conductor('Conductor De Aquí');
    await g.conductor('Conductor De Otra Ciudad', 0, SF);
    await g.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'San Félix', 'VE', 'USD', 'America/Caracas', 8.35, -62.65, 30, 1)",
    )
      .bind(SF)
      .run();
    await g.e.m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: 'ExponentPushToken[aqui]', plataforma: 'android' },
      aqui.token,
      {
        'x-tumbite-app': 'repartidor/0.1.100 android',
      },
    );
    const x = expoFalso();
    expect((await g.como(a.cookie, 'GET', 'driver-notices')).estado).toBe(403);
    const p = await g.admin('PUT', 'permisos-gerentes', {
      tipo: 'gerente',
      id: a.id,
      permiso: PERMISO_AVISOS_CONDUCTORES,
      activo: true,
    });
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);
    const alcance = await g.como(a.cookie, 'GET', `driver-notices/reach?zona=${SF}`);
    expect(alcance.estado).toBe(200);
    expect(alcance.datos.conductores).toBe(1);
    const urgente = await g.como(a.cookie, 'POST', 'driver-notices', aviso({ urgente: true }));
    expect(urgente.estado).toBe(403);
    const r = await g.como(a.cookie, 'POST', 'driver-notices', aviso({ zonaId: SF }));
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const e = await g.como(a.cookie, 'POST', `driver-notices/${r.datos.id}/send`, {
      confirmados: 1,
    });
    expect(e.estado, JSON.stringify(e.datos)).toBe(200);
    expect(x.mensajes().map((mm) => mm.to)).toEqual(['ExponentPushToken[aqui]']);
    const fila = await g.DB.prepare('SELECT zona_id, origen FROM avisos_generales WHERE id = ?')
      .bind(r.datos.id)
      .first<{ zona_id: string; origen: string }>();
    expect(fila).toEqual({ zona_id: EL_VIGIA.id, origen: 'gerente' });
  });
});

describe('C-AVISOS-ESCALONADOS: un aviso masivo no abre todos los Driver a la vez', () => {
  afterEach(() => usarTransporteAvisos(null));
  it('100 conductores: al enviar salen 40; el reloj manda 40 por minuto; nadie queda sin aviso', async () => {
    const m = mundo();
    await zonas(m);
    const admin = await m.cuenta('admin');
    const lote: D1PreparedStatement[] = [];
    for (let i = 0; i < 100; i++) {
      const id = `esc-${i}-${crypto.randomUUID()}`;
      lote.push(
        m.DB.prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id, idioma) VALUES (?, ?, 'Conductor Ejemplo', 'repartidor', 'x', ?, 'es')",
        ).bind(id, `${id}@ejemplo.com`, SF),
        m.DB.prepare('INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)').bind(id, SF),
        m.DB.prepare(
          "INSERT INTO dispositivos (token, usuario_id, plataforma, app, version) VALUES (?, ?, 'android', 'repartidor', '0.1.100')",
        ).bind(`ExponentPushToken[${id}]`, id),
      );
    }
    await m.DB.batch(lote);
    const x = expoFalso();
    const { envio } = await crearYEnviar(m, admin.token, { zonaId: SF });
    expect(envio.estado, JSON.stringify(envio.datos)).toBe(200);
    expect(envio.datos.conductores).toBe(100);
    expect(x.mensajes(), 'al tocar «Enviar»').toHaveLength(40);
    await procesarAvisosGenerales(env(m), m.DB);
    expect(x.mensajes(), 'primer minuto del reloj').toHaveLength(80);
    await procesarAvisosGenerales(env(m), m.DB);
    expect(x.mensajes()).toHaveLength(100);
    expect(new Set(x.mensajes().map((e) => e.to)).size).toBe(100);
  });
});
