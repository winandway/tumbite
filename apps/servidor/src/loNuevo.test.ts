import { describe, expect, it } from 'vitest';
import type { Env } from './env';
import {
  loNuevoEnAvisos,
  loNuevoParaConductor,
  loNuevoParaGerente,
  mejorasDeDriver,
} from './loNuevo';
import { problemasDeTexto } from './marketing';
import { NOVEDADES_CONDUCTORES, type NovedadConductores } from './novedadesConductores';
import { mundo as mundoGerente } from './pruebas/agentesMundo';
import { mundo } from './pruebas/ayuda';
import { pasaLaMadrugada, zonaConHora } from './pruebas/madrugada';
import { appVieja } from './whatsappFalta';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard: «Sí, constrúyela») — todos los países · Divoox Driver. Lo que
 * mejora cada versión sale de las novedades; mirar no escribe; y la mínima de rutina empieza de madrugada.
 */
type M = ReturnType<typeof mundo>;
const app = (v: string, plataforma = 'android') => ({
  'x-tumbite-app': `repartidor/${v} ${plataforma}`,
  'x-idioma': 'es',
});
const HOY = new Date().toISOString().slice(0, 10);
const novedad = (
  nombre: string,
  version: string,
  orden: number,
  extra: Partial<NovedadConductores> & { versionIos?: string; fecha?: string } = {},
): NovedadConductores => ({
  clave: `novedad-${extra.fecha ?? HOY}-${nombre}`,
  desde: 'prueba',
  tituloEs: nombre,
  cuerpoEs: nombre,
  tituloEn: nombre,
  cuerpoEn: nombre,
  ...(extra.pais ? { pais: extra.pais } : {}),
  enApp: {
    version,
    ...(extra.versionIos ? { versionIos: extra.versionIos } : {}),
    orden,
    queEs: `Cambio ${nombre}.`,
    dondeEs: `Sitio ${nombre}.`,
    queEn: `Change ${nombre}.`,
    dondeEn: `Place ${nombre}.`,
  },
});
const LISTA = [
  novedad('uno', '0.1.249', 1),
  novedad('dos', '0.1.249', 2),
  novedad('tres', '0.1.251', 1, { versionIos: '0.1.40' }),
  novedad('cuatro', '0.1.252', 3),
  novedad('ve', '0.1.252', 1, { pais: 'VE' }),
  { ...novedad('sin-app', '0.1.252', 1), enApp: undefined } as NovedadConductores,
];
const ultima = (m: { DB: D1Database }, v: string) =>
  m.DB.prepare(
    `INSERT INTO versiones_app (app, ultima) VALUES ('repartidor', ?1)
     ON CONFLICT(app) DO UPDATE SET ultima = excluded.ultima`,
  )
    .bind(v)
    .run();

describe('C-LO-NUEVO-EN-TU-APP · los textos de las novedades', () => {
  const conApp = NOVEDADES_CONDUCTORES.filter((n) => n.enApp);
  it('cortos, en los dos idiomas, sin palabras técnicas ni emojis, con versión y orden', () => {
    expect(conApp.length).toBeGreaterThan(0);
    for (const { clave, enApp: e } of conApp) {
      if (!e) continue;
      expect(e.version, clave).toMatch(/^0\.1\.\d+$/);
      expect(Number.isInteger(e.orden) && e.orden >= 1, clave).toBe(true);
      for (const x of [e.queEs, e.dondeEs, e.queEn, e.dondeEn]) {
        expect(problemasDeTexto(x, 90, clave), x).toEqual([]);
        // Nada se promete sobre la ubicación: no está resuelta.
        expect(x, clave).not.toMatch(/ubicaci|location|gps/i);
      }
    }
  });
  it('las novedades de antes no se tocan: ninguna sale en la app', () => {
    for (const n of NOVEDADES_CONDUCTORES)
      if (n.clave < 'novedad-2026-12-30') expect(n.enApp, n.clave).toBeUndefined();
  });
});

describe('C-LO-NUEVO-EN-TU-APP · la ventana después de actualizar', () => {
  const pedir = (m: M, id: string, p: Partial<Parameters<typeof loNuevoParaConductor>[1]>) =>
    loNuevoParaConductor(
      m.DB,
      {
        usuarioId: id,
        plataforma: 'android',
        instalada: '0.1.252',
        desde: '0.1.248',
        idioma: 'es',
        ...p,
      },
      LISTA,
    );

  it('un solo resumen de tres, con dónde está, en su idioma', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    expect((await pedir(m, c.id, {})).mejoras).toEqual([
      { que: 'Cambio tres.', donde: 'Sitio tres.' },
      { que: 'Cambio uno.', donde: 'Sitio uno.' },
      { que: 'Cambio dos.', donde: 'Sitio dos.' },
    ]);
    const en = await pedir(m, c.id, { desde: '0.1.250', instalada: '0.1.251', idioma: 'en' });
    expect(en.mejoras).toEqual([{ que: 'Change tres.', donde: 'Place tres.' }]);
  });
  it('la de un país solo le sale a quien es de ese país', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES ('VE-X', 'Ciudad', 'VE', 'USD', 'America/Caracas', 10, -68, 1)",
    ).run();
    await m.DB.prepare('INSERT OR IGNORE INTO repartidores (usuario_id) VALUES (?)')
      .bind(c.id)
      .run();
    await m.DB.prepare(
      "UPDATE repartidores SET zona_id = 'VE-X', ciudad_elegida_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(c.id)
      .run();
    const que = async () => (await pedir(m, c.id, { desde: '0.1.251' })).mejoras.map((x) => x.que);
    expect(await que()).toEqual(['Cambio ve.', 'Cambio cuatro.']);
    await m.DB.prepare("UPDATE repartidores SET zona_id = 'US-FL-MIAMI'").run();
    expect(await que()).toEqual(['Cambio cuatro.']);
  });
  it('el iPhone lleva su propia cuenta; la web, nada', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    const ios = await pedir(m, c.id, { plataforma: 'ios', desde: null, instalada: '0.1.40' });
    expect(ios.mejoras.map((x) => x.que)).toEqual(['Cambio tres.']);
    const viejo = await pedir(m, c.id, { plataforma: 'ios', desde: null, instalada: '0.1.0' });
    expect(viejo.mejoras).toEqual([]);
    expect((await pedir(m, c.id, { plataforma: 'web', desde: null })).mejoras).toEqual([]);
  });
  it('la ruta: solo con sesión de conductor, con la versión de su cabecera, y sin escribir', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    const RUTA = '/datos/conductor/lo-nuevo?desde=0.1.248';
    expect((await m.llamar('GET', RUTA, undefined, undefined, app('0.1.249'))).estado).toBe(401);
    const antes = await huella(m);
    const r = await m.llamar('GET', RUTA, undefined, c.token, app('0.1.249'));
    expect(r.estado).toBe(200);
    expect(r.datos.version).toBe('0.1.249');
    expect(r.datos.mejoras.length).toBeGreaterThan(0);
    const mismo = '/datos/conductor/lo-nuevo?desde=0.1.249';
    expect(
      (await m.llamar('GET', mismo, undefined, c.token, app('0.1.249'))).datos.mejoras,
    ).toEqual([]);
    const roto = '/datos/conductor/lo-nuevo?desde=basura';
    expect((await m.llamar('GET', roto, undefined, c.token, app('0.1.249'))).datos.mejoras).toEqual(
      [],
    );
    expect(await huella(m)).toEqual(antes);
  });
});

/** Lo que no puede cambiar por mirar: avisos, destinos, versiones y novedades guardadas. */
async function huella(m: M) {
  const n = async (t: string) =>
    (await m.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>())?.n;
  return Promise.all(
    ['avisos_generales', 'avisos_generales_destinos', 'versiones_app', 'avisos_recibos'].map(n),
  );
}

describe('C-LO-NUEVO-EN-TU-APP · la tarjeta de actualizar', () => {
  it('la ruta pública dice qué mejora solo en Driver, y nunca algo que no está en la tienda', async () => {
    expect(mejorasDeDriver('android', '0.1.250', LISTA).map((x) => x.version)).toEqual([
      '0.1.249',
      '0.1.249',
    ]);
    // Sin sesión no se sabe el país: la de un solo país no va.
    expect(mejorasDeDriver('android', '0.1.252', LISTA).map((x) => x.es.que)).not.toContain(
      'Cambio ve.',
    );
    const m = mundo();
    await ultima(m, '0.1.248');
    const leer = async (a: string) =>
      (await m.llamar('GET', `/datos/version-app/${a}?plataforma=android`)).datos;
    expect((await leer('repartidor')).mejoras).toEqual([]);
    await ultima(m, '0.1.249');
    expect((await leer('repartidor')).mejoras.length).toBeGreaterThan(0);
    expect(await leer('cliente')).not.toHaveProperty('mejoras');
    expect(await leer('cliente')).not.toHaveProperty('minimas');
  });
});

describe('C-LO-NUEVO-EN-TU-APP · guardado en «Avisos» y listo para el Gerente', () => {
  it('una entrada por versión instalada, sin fila en la base y sin nada que anotar al abrirla', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    const p = { usuarioId: c.id, plataforma: 'android', idioma: 'es' as const };
    const lista = await loNuevoEnAvisos(m.DB, { ...p, instalada: '0.1.251' }, LISTA);
    expect(lista.map((x) => x.id)).toEqual(['lo-nuevo-0-1-251', 'lo-nuevo-0-1-249']);
    expect(lista[1]).toMatchObject({ abierto: true, urgente: false, boton: null });
    // Con el inicio del día, abrir la campana de mañana sí la deja en cero.
    for (const x of lista) expect(x.en).toMatch(/ 00:00:00$/);
    expect(lista[1]?.cuerpo).toBe(
      'Cambio uno.\nDónde está: Sitio uno.\n\nCambio dos.\nDónde está: Sitio dos.',
    );
    expect(await loNuevoEnAvisos(m.DB, { ...p, instalada: '0.1.248' }, LISTA)).toEqual([]);
    expect(await loNuevoEnAvisos(m.DB, { ...p, instalada: null }, LISTA)).toEqual([]);
    const enUnMes = Date.now() + 40 * 86_400_000;
    expect(
      await loNuevoEnAvisos(m.DB, { ...p, instalada: '0.1.251', ahora: enUnMes }, LISTA),
    ).toEqual([]);
  });
  it('sale en la campana de esa versión; en una anterior, no; y mirar no manda ni escribe', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    const antes = await huella(m);
    const avisos = async (v: string) =>
      (
        (await m.llamar('GET', '/datos/repartidor/avisos', undefined, c.token, app(v))).datos
          .avisos as { general?: { id: string } }[]
      ).flatMap((x) => x.general?.id ?? []);
    // Comparado con la función: la novedad deja de salir al mes de su fecha.
    const suyas = await loNuevoEnAvisos(m.DB, {
      usuarioId: c.id,
      plataforma: 'android',
      instalada: '0.1.249',
      idioma: 'es',
    });
    expect(await avisos('0.1.249')).toEqual(suyas.map((x) => x.id));
    expect(await avisos('0.1.248')).toEqual([]);
    expect(await huella(m)).toEqual(antes);
  });
  it('al Gerente le llega el mismo texto, solo cuando esa versión ya está en la tienda', async () => {
    const m = mundo();
    const g = (extra = {}) =>
      loNuevoParaGerente(m.DB, { pais: 'US', idioma: 'es', ...extra }, LISTA);
    expect(await g()).toBeNull();
    await ultima(m, '0.1.250');
    expect(await g()).toEqual({
      version: '0.1.249',
      texto:
        'Lo nuevo en Divoox Driver 0.1.249\n\nCambio uno.\nDónde está: Sitio uno.\n\nCambio dos.\nDónde está: Sitio dos.',
    });
    await ultima(m, '0.1.252');
    expect((await g({ pais: 'VE' }))?.texto).toContain('Cambio ve.');
    expect((await g())?.texto).not.toContain('Cambio ve.');
  });
  it('su ruta es para todo Gerente, sin el permiso de mandar avisos; sin sesión, no', async () => {
    const m = await mundoGerente();
    expect((await m.e.m.crudo('/datos/agent/driver-news', {})).status).toBe(401);
    const a = await m.agente('Gerente De Ejemplo');
    await ultima(m, '0.1.249');
    const r = await m.como(a.cookie, 'GET', 'driver-news');
    expect(r.estado).toBe(200);
    // Comparado con la función (y no con un texto fijo): la novedad deja de salir al mes de su fecha.
    const suya = await loNuevoParaGerente(m.DB, { pais: 'VE', idioma: 'en' });
    expect(r.datos).toEqual({ novedad: suya });
  });
});

describe('C-LO-NUEVO-EN-TU-APP · la mínima de rutina, de madrugada y a la hora de su ciudad', () => {
  const VIEJA = '0.1.248';
  async function escenario(hora: number) {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const c = await m.cuenta('repartidor');
    await m.DB.prepare(
      "INSERT OR REPLACE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES ('VE-H', 'Ciudad', 'VE', 'USD', ?, 10, -68, 1)",
    )
      .bind(zonaConHora(hora))
      .run();
    await m.DB.prepare('INSERT OR IGNORE INTO repartidores (usuario_id) VALUES (?)')
      .bind(c.id)
      .run();
    await m.DB.prepare(
      "UPDATE repartidores SET zona_id = 'VE-H', ciudad_elegida_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(c.id)
      .run();
    await m.DB.prepare(
      "INSERT INTO rastro_cuenta (usuario_id, tipo, app, version, plataforma) VALUES (?, 'entrada', 'repartidor', ?, 'android')",
    )
      .bind(c.id, VIEJA)
      .run();
    const poner = (v: string, critica = false) =>
      m.llamar(
        'PUT',
        '/datos/admin/versiones-app',
        { app: 'repartidor', ultima: v, minima: v, critica, confirmar: true },
        admin.token,
      );
    const puerta = async (v = VIEJA) =>
      (
        await m.llamar(
          'POST',
          '/datos/repartidor/conectar',
          { conectado: true, lat: 10, lng: -68 },
          c.token,
          app(v),
        )
      ).estado === 426;
    const enCurso = async (v = VIEJA) =>
      (await m.llamar('GET', '/datos/conductor/trabajo-en-curso', undefined, c.token, app(v)))
        .datos;
    return { m, c, poner, puerta, enCurso };
  }

  it('puesta al mediodía, no corta a nadie; tampoco a las Driver ya instaladas', async () => {
    const e = await escenario(12);
    await e.poner('0.1.249');
    expect(await e.puerta()).toBe(false);
    // Las ya instaladas leen `minima` y preguntan esto: «sí» quiere decir que todavía no se bloquea.
    expect(await e.enCurso()).toMatchObject({ enCurso: true, enTurno: true, trabajando: false });
  });
  it('el WhatsApp «actualiza» espera también a su madrugada', async () => {
    const e = await escenario(12);
    await e.poner('0.1.249');
    expect(await appVieja({} as Env, e.m.DB, e.c.id)).toBe(false);
    await pasaLaMadrugada(e.m.DB);
    expect(await appVieja({} as Env, e.m.DB, e.c.id)).toBe(true);
  });
  it('puesta dentro de la madrugada, obliga ya', async () => {
    const e = await escenario(3);
    await e.poner('0.1.249');
    expect(await e.puerta()).toBe(true);
    expect(await e.enCurso()).toMatchObject({ enCurso: false, enTurno: false });
  });
  it('pasada su madrugada obliga a cualquier hora, y la siguiente subida no lo suelta', async () => {
    const e = await escenario(12);
    await e.poner('0.1.249');
    await e.m.DB.prepare(
      "UPDATE versiones_app SET minima_historial = replace(minima_historial, substr(json_extract(minima_historial, '$[0].desde'), 1, 10), date('now', '-3 days'))",
    ).run();
    expect(await e.puerta()).toBe(true);
    await e.poner('0.1.250');
    expect(await e.puerta()).toBe(true);
    // El que ya tenía la 249 sí espera a la madrugada de la 250.
    expect(await e.puerta('0.1.249')).toBe(false);
  });
  it('la crítica no espera la madrugada', async () => {
    const e = await escenario(12);
    await e.poner('0.1.249', true);
    expect(await e.puerta()).toBe(true);
    expect(await e.enCurso()).toMatchObject({ enCurso: false });
  });
  it('la variable general y la mínima puesta antes de esta regla obligan ya', async () => {
    const e = await escenario(12);
    await e.m.DB.prepare(
      "INSERT OR REPLACE INTO versiones_app (app, ultima, minima) VALUES ('repartidor', '0.1.249', '0.1.249')",
    ).run();
    expect(await e.puerta()).toBe(true);
  });
});
