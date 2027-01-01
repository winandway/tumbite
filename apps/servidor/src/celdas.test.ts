import { afterEach, describe, expect, it, vi } from 'vitest';
import { conReintentoOcupada } from './baseOcupada';
import { app } from './app';
import {
  CABECERA_CELDA,
  CABECERA_ZONA,
  CELDAS,
  celdaDelToken,
  celdaDeZona,
  crearEntrada,
  elegirCelda,
} from './celdas';
import type { Env } from './env';
import { crearBasePruebas } from './pruebas/d1';
import { asegurarEsquema, CLAVE_HUELLA_ESQUEMA } from './esquema';
import { CLAVE_REPARACION_PAIS } from './reparacionPais';
import { CLAVE_MARCA_VISTA_PREVIA, olvidarVistaPreviaConfirmada } from './vistaPrevia';

/**
 * C-BASE-POR-PAIS (9 dic 2026) — todos los países. Cada país con celda propia tiene SU base, con el
 * esquema entero (docs/investigaciones-rea/2026-12-09-base-por-pais.md). La entrada del Worker elige
 * la base de la petición y la app no se entera: base(c) devuelve la de su país.
 */
afterEach(() => vi.unstubAllGlobals());

const PRUEBAS = 'https://staging.tumbite.com';
const PRODUCCION = 'https://divoox.com';
const ejecucion = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
  props: {},
} as unknown as ExecutionContext;

/** Una app de mentira que solo dice qué base le llegó. */
function espia() {
  const vistas: { db: unknown; celda: string | undefined }[] = [];
  const entrada = crearEntrada({
    fetch: (_r: Request, env: Env) => {
      vistas.push({ db: env.DB, celda: env.CELDA });
      return new Response('ok');
    },
  });
  return { vistas, entrada };
}
const pedir = (url: string, cabeceras: Record<string, string> = {}) =>
  new Request(url, { headers: cabeceras });

describe('C-BASE-POR-PAIS: el enrutador de la entrada', () => {
  const DB = crearBasePruebas();
  const DB_US = { nombre: 'eeuu' } as unknown as D1Database;

  it('EE. UU. tiene su celda y el token dice su país con dos letras y un punto', () => {
    expect(CELDAS.US).toBe('DB_US');
    expect(celdaDelToken('us.abcDEF_-123')).toBe('US');
    expect(celdaDelToken('abcDEF_-123')).toBeNull();
    expect(celdaDelToken('')).toBeNull();
    expect(celdaDelToken('usa.abc')).toBeNull();
  });

  it('un token «us.» con la celda encendida llega a DB_US y jamás a la principal', async () => {
    const { vistas, entrada } = espia();
    const env = { DB, DB_US, CELDAS_ENCENDIDAS: 'US' } as Env;
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/yo`, { authorization: 'Bearer us.XYZ' }),
      env,
      ejecucion,
    );
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/yo`, { cookie: 'tumbite_sesion=us.XYZ' }),
      env,
      ejecucion,
    );
    expect(vistas).toEqual([
      { db: DB_US, celda: 'US' },
      { db: DB_US, celda: 'US' },
    ]);
    // El env original no se toca (lo comparten todas las peticiones del proceso).
    expect(env.DB).toBe(DB);
  });

  it('el subdominio del país elige la celda (paso 3 del plan: us.divoox.com)', async () => {
    const { vistas, entrada } = espia();
    const env = { DB, DB_US, CELDAS_ENCENDIDAS: 'US' } as Env;
    await entrada.fetch(pedir('https://us.divoox.com/datos/salud'), env, ejecucion);
    await entrada.fetch(pedir('https://www.divoox.com/datos/salud'), env, ejecucion);
    expect(vistas.map((v) => v.celda)).toEqual(['US', undefined]);
  });

  it('el país del token manda sobre el subdominio (la cuenta vive en su celda)', () => {
    const env = { DB, DB_US, CELDAS_ENCENDIDAS: 'US' } as Env;
    const r = elegirCelda(
      pedir('https://ve.divoox.com/datos/yo', { authorization: 'Bearer us.XYZ' }),
      env,
    );
    // La base del estado va envuelta (C-TOPES-DE-TODOS-LOS-ESTADOS): se mira cuál es por su nombre.
    expect('env' in r && (r.env.DB as unknown as { nombre: string }).nombre).toBe('eeuu');
  });

  it('celda encendida sin su base conectada: 503 y la app no corre (nunca un país en la base de otro)', async () => {
    const { vistas, entrada } = espia();
    const env = { DB, CELDAS_ENCENDIDAS: 'US' } as Env;
    const r = await entrada.fetch(
      pedir(`${PRODUCCION}/datos/yo`, { authorization: 'Bearer us.XYZ' }),
      env,
      ejecucion,
    );
    expect(r.status).toBe(503);
    expect(vistas).toEqual([]);
  });

  it('celda apagada o país sin celda: el env de siempre (producción idéntica a hoy)', async () => {
    const { vistas, entrada } = espia();
    const apagada = { DB, DB_US } as Env;
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/yo`, { authorization: 'Bearer us.XYZ' }),
      apagada,
      ejecucion,
    );
    const encendida = { DB, DB_US, CELDAS_ENCENDIDAS: 'US' } as Env;
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/yo`, { authorization: 'Bearer ve.XYZ' }),
      encendida,
      ejecucion,
    );
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/yo`, { authorization: 'Bearer XYZ' }),
      encendida,
      ejecucion,
    );
    expect(vistas).toEqual([
      { db: conReintentoOcupada(DB), celda: undefined },
      { db: conReintentoOcupada(DB), celda: undefined },
      { db: conReintentoOcupada(DB), celda: undefined },
    ]);
  });

  it('la cabecera de celda sirve en pruebas y se ignora en producción', async () => {
    const { vistas, entrada } = espia();
    const env = { DB, DB_US, CELDAS_ENCENDIDAS: 'US' } as Env;
    await entrada.fetch(
      pedir(`${PRUEBAS}/datos/salud`, { [CABECERA_CELDA]: 'US' }),
      env,
      ejecucion,
    );
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/salud`, { [CABECERA_CELDA]: 'US' }),
      env,
      ejecucion,
    );
    expect(vistas.map((v) => v.celda)).toEqual(['US', undefined]);
  });

  it('en la vista previa, la celda exige la marca de SU base («…-us»)', () => {
    const env = {
      DB,
      DB_US,
      CELDAS_ENCENDIDAS: 'US',
      VISTA_PREVIA_BASE: 'divoox-preview-base-por-pais',
    } as Env;
    const r = elegirCelda(
      pedir('https://divoox-preview-base-por-pais.windoce1.workers.dev/datos/salud', {
        [CABECERA_CELDA]: 'US',
      }),
      env,
    );
    expect('env' in r && r.env.VISTA_PREVIA_BASE).toBe('divoox-preview-base-por-pais-us');
  });
});

describe('C-BASE-POR-PAIS: en Venezuela la celda es el ESTADO (orden del 9 dic, tarde)', () => {
  const DB = crearBasePruebas();
  const DB_VE_MERIDA = { nombre: 'merida' } as unknown as D1Database;
  const DB_VE_BOLIVAR = { nombre: 'bolivar' } as unknown as D1Database;
  const encendido = {
    DB,
    DB_VE_MERIDA,
    DB_VE_BOLIVAR,
    CELDAS_ENCENDIDAS: 'VE-MER,VE-BOL',
  } as Env;

  it('cada estado tiene su base con el nombre que va en el panel', () => {
    // C-TERRITORIOS-VE: EE. UU. y los 25 territorios de Venezuela (territorios.test.ts los recorre).
    expect(Object.keys(CELDAS)).toHaveLength(26);
    expect(CELDAS).toMatchObject({
      US: 'DB_US',
      'VE-MER': 'DB_VE_MERIDA',
      'VE-BOL': 'DB_VE_BOLIVAR',
      'VE-ARA': 'DB_VE_ARAGUA',
      'VE-CAR': 'DB_VE_CARABOBO',
    });
    expect(celdaDelToken('vemer.abc')).toBe('VE-MER');
    expect(celdaDelToken('vecar.abc')).toBe('VE-CAR');
    expect(celdaDelToken('vezzz.abc')).toBeNull();
  });

  it('la zona decide la celda: zona → estado → base', () => {
    expect(celdaDeZona('VE-MER-ELVIGIA')).toBe('VE-MER');
    expect(celdaDeZona('VE-NUEVABOLIVIA')).toBe('VE-MER');
    expect(celdaDeZona('VE-BOL-UPATA')).toBe('VE-BOL');
    expect(celdaDeZona('VE-ARA-MARACAY')).toBe('VE-ARA');
    expect(celdaDeZona('VE-CAR-VALENCIA')).toBe('VE-CAR');
    expect(celdaDeZona('US-NOVI')).toBe('US');
    // Las zonas viejas sin estado en el id, por su estado en `zonas.region` (producción, 15 dic):
    // Agua Blanca, Guachizón y Mérida son de Mérida (L); Guacara, Bejuma, Mariara y Miranda, de
    // Carabobo (G). Antes Guacara y compañía quedaban en la central: sus 66 cuentas se habrían
    // quedado fuera de la base de Carabobo.
    expect(celdaDeZona('VE-AGUABLANCA')).toBe('VE-MER');
    expect(celdaDeZona('VE-GUACHIZON')).toBe('VE-MER');
    expect(celdaDeZona('VE-MERIDA')).toBe('VE-MER');
    for (const z of ['VE-GUACARA', 'VE-BEJUMA', 'VE-MARIARA', 'VE-MIRANDA'])
      expect(celdaDeZona(z)).toBe('VE-CAR');
    // Sin su estado oficial a la mano (Zulia, Táchira) o de revisión: la central. Con `zonas.region`,
    // su territorio (C-TERRITORIOS-VE, territorios.test.ts).
    expect(celdaDeZona('VE-CAJASECA')).toBeNull();
    expect(celdaDeZona('VE-UMUQUENA')).toBeNull();
    expect(celdaDeZona('VE-ZZ-REVIEW')).toBeNull();
    expect(celdaDeZona('')).toBeNull();
  });

  it('sin sesión, la zona de la petición elige la base y la central viaja aparte', async () => {
    const { vistas, entrada } = espia();
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/publico/comercios`, { [CABECERA_ZONA]: 'VE-BOL-UPATA' }),
      encendido,
      ejecucion,
    );
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/publico/comercios`, { [CABECERA_ZONA]: 'VE-MER-ELVIGIA' }),
      encendido,
      ejecucion,
    );
    expect(vistas).toEqual([
      { db: DB_VE_BOLIVAR, celda: 'VE-BOL' },
      { db: DB_VE_MERIDA, celda: 'VE-MER' },
    ]);
    const r = elegirCelda(
      pedir(`${PRODUCCION}/datos/publico/comercios`, { [CABECERA_ZONA]: 'VE-BOL-UPATA' }),
      encendido,
    );
    expect('env' in r && r.env.DB_CENTRAL).toBe(DB);
  });

  it('con sesión, manda el token: una sesión de la central nunca cae en un estado por la zona', async () => {
    const { vistas, entrada } = espia();
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/admin/resumen`, {
        authorization: 'Bearer XYZ',
        [CABECERA_ZONA]: 'VE-BOL-UPATA',
      }),
      encendido,
      ejecucion,
    );
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/cuentas/yo`, {
        authorization: 'Bearer vemer.XYZ',
        [CABECERA_ZONA]: 'VE-BOL-UPATA',
      }),
      encendido,
      ejecucion,
    );
    expect(vistas).toEqual([
      { db: conReintentoOcupada(DB), celda: undefined },
      { db: DB_VE_MERIDA, celda: 'VE-MER' },
    ]);
  });

  it('un estado apagado sigue en la central aunque su zona llegue en la petición', async () => {
    const { vistas, entrada } = espia();
    await entrada.fetch(
      pedir(`${PRODUCCION}/datos/publico/comercios`, { [CABECERA_ZONA]: 'VE-CAR-VALENCIA' }),
      encendido,
      ejecucion,
    );
    // C-BASE-OCUPADA: la app recibe la misma base, envuelta con el reintento único (siempre la misma).
    expect(vistas).toEqual([{ db: conReintentoOcupada(DB), celda: undefined }]);
    expect(vistas[0]?.db).toBe(conReintentoOcupada(DB));
  });
});

describe('C-BASE-POR-PAIS: con el servidor real y dos bases', () => {
  it('la celda de EE. UU. crea su esquema aunque la principal ya esté lista', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const DB = crearBasePruebas();
    const DB_US = crearBasePruebas();
    const entrada = crearEntrada(app);
    const env = { DB, DB_US, CELDAS_ENCENDIDAS: 'US' } as Env;
    await entrada.fetch(pedir(`${PRUEBAS}/datos/salud`), env, ejecucion);
    await entrada.fetch(
      pedir(`${PRUEBAS}/datos/salud`, { [CABECERA_CELDA]: 'US' }),
      env,
      ejecucion,
    );
    const huella = (db: D1Database) =>
      db.prepare('SELECT valor FROM config WHERE clave = ?').bind(CLAVE_HUELLA_ESQUEMA).first();
    expect(await huella(DB)).toBeTruthy();
    expect(await huella(DB_US)).toBeTruthy();
    // La reparación de países también corre en cada celda (no una vez por proceso).
    const reparada = (db: D1Database) =>
      db.prepare('SELECT 1 AS si FROM config WHERE clave = ?').bind(CLAVE_REPARACION_PAIS).first();
    expect(await reparada(DB)).toBeTruthy();
    expect(await reparada(DB_US)).toBeTruthy();
  });

  it('vista previa: cada celda atiende solo con SU marca; la de EE. UU. sin marca da 503', async () => {
    olvidarVistaPreviaConfirmada();
    const HOST = 'https://divoox-preview-base-por-pais.windoce1.workers.dev';
    const marcar = (db: D1Database, nombre: string) =>
      db
        .prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
        .bind(CLAVE_MARCA_VISTA_PREVIA, nombre)
        .run();
    const DB = crearBasePruebas();
    const DB_US = crearBasePruebas();
    await marcar(DB, 'divoox-preview-base-por-pais');
    const entrada = crearEntrada(app);
    const env = {
      DB,
      DB_US,
      CELDAS_ENCENDIDAS: 'US',
      VISTA_PREVIA_BASE: 'divoox-preview-base-por-pais',
    } as Env;
    const salud = (cab: Record<string, string> = {}) =>
      entrada.fetch(pedir(`${HOST}/datos/version`, cab), env, ejecucion);
    expect((await salud()).status).toBe(200);
    // DB_US sin marca (por ejemplo, la base de otro sitio conectada por error): no atiende.
    expect((await salud({ [CABECERA_CELDA]: 'US' })).status).toBe(503);
    await marcar(DB_US, 'divoox-preview-base-por-pais-us');
    expect((await salud({ [CABECERA_CELDA]: 'US' })).status).toBe(200);
  });

  it('una cuenta creada en la celda de EE. UU. vive solo allí y su sesión lleva «us.»', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const DB = crearBasePruebas();
    const DB_US = crearBasePruebas();
    const entrada = crearEntrada(app);
    const env = { DB, DB_US, CELDAS_ENCENDIDAS: 'US' } as Env;
    const r = await entrada.fetch(
      new Request(`${PRUEBAS}/datos/cuentas/registro`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [CABECERA_CELDA]: 'US' },
        body: JSON.stringify({
          nombre: 'Cliente Ejemplo',
          correo: 'celda.eeuu@ejemplo.test',
          clave: 'clave-segura-1',
          rol: 'cliente',
          idioma: 'en',
        }),
      }),
      env,
      ejecucion,
    );
    const datos = (await r.json()) as { token?: string; usuario?: { id: string } };
    expect(r.status, JSON.stringify(datos)).toBe(201);
    expect(datos.token?.startsWith('us.')).toBe(true);
    const en = (db: D1Database) =>
      db
        .prepare('SELECT id FROM usuarios WHERE correo = ?')
        .bind('celda.eeuu@ejemplo.test')
        .first();
    expect(await en(DB_US)).toBeTruthy();
    expect(await en(DB)).toBeNull();
    // Con su token, sin cabecera, vuelve sola a su celda.
    const yo = await entrada.fetch(
      pedir(`${PRUEBAS}/datos/cuentas/yo`, { authorization: `Bearer ${datos.token}` }),
      env,
      ejecucion,
    );
    expect(yo.status).toBe(200);
    // Y en la principal ese token no abre nada.
    const fuera = await app.request(
      `${PRUEBAS}/datos/cuentas/yo`,
      { headers: { authorization: `Bearer ${datos.token}` } },
      { DB } as Env,
    );
    expect(fuera.status).toBe(401);
  });

  it('Mérida: la cuenta nace en su estado, el directorio central la anota y entrar sin sesión la encuentra', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const DB = crearBasePruebas();
    const DB_VE_MERIDA = crearBasePruebas();
    await asegurarEsquema(DB);
    const entrada = crearEntrada(app);
    const env = { DB, DB_VE_MERIDA, CELDAS_ENCENDIDAS: 'VE-MER' } as Env;
    const correo = 'celda.merida@ejemplo.test';
    const r = await entrada.fetch(
      new Request(`${PRUEBAS}/datos/cuentas/registro`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [CABECERA_ZONA]: 'VE-MER-ELVIGIA' },
        body: JSON.stringify({
          nombre: 'Cliente Ejemplo',
          correo,
          clave: 'clave-segura-1',
          rol: 'cliente',
          idioma: 'es',
        }),
      }),
      env,
      ejecucion,
    );
    const datos = (await r.json()) as { token?: string };
    expect(r.status, JSON.stringify(datos)).toBe(201);
    expect(datos.token?.startsWith('vemer.')).toBe(true);
    const en = (db: D1Database) =>
      db.prepare('SELECT id FROM usuarios WHERE correo = ?').bind(correo).first();
    expect(await en(DB_VE_MERIDA)).toBeTruthy();
    expect(await en(DB)).toBeNull();
    const dir = await DB.prepare('SELECT celda FROM directorio_cuentas WHERE correo = ?')
      .bind(correo)
      .first<{ celda: string }>();
    expect(dir?.celda).toBe('VE-MER');
    // Otro celular, sin sesión y sin zona: el directorio lo lleva a Mérida.
    const entrar = await entrada.fetch(
      new Request(`${PRUEBAS}/datos/cuentas/entrar`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ correo: correo.toUpperCase(), clave: 'clave-segura-1' }),
      }),
      env,
      ejecucion,
    );
    const sesion = (await entrar.json()) as { token?: string };
    expect(entrar.status, JSON.stringify(sesion)).toBe(200);
    expect(sesion.token?.startsWith('vemer.')).toBe(true);
    // Al borrar la cuenta (desde su estado), su fila del directorio central también se va.
    const borrar = await entrada.fetch(
      new Request(`${PRUEBAS}/datos/cuentas/yo`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${sesion.token}` },
      }),
      env,
      ejecucion,
    );
    expect(borrar.status, await borrar.clone().text()).toBeLessThan(300);
    const queda = await DB.prepare('SELECT 1 FROM directorio_cuentas WHERE correo = ?')
      .bind(correo)
      .first();
    expect(queda).toBeNull();
  });

  it('con las celdas apagadas, entrar no consulta el directorio (cero lecturas de más)', async () => {
    const DB = crearBasePruebas();
    const preparar = vi.spyOn(DB, 'prepare');
    const { vistas, entrada } = espia();
    await entrada.fetch(
      new Request(`${PRODUCCION}/datos/cuentas/entrar`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ correo: 'x@ejemplo.test', clave: 'x' }),
      }),
      { DB } as Env,
      ejecucion,
    );
    expect(preparar).not.toHaveBeenCalled();
    // C-BASE-OCUPADA: la app recibe la misma base, envuelta con el reintento único (siempre la misma).
    expect(vistas).toEqual([{ db: conReintentoOcupada(DB), celda: undefined }]);
    expect(vistas[0]?.db).toBe(conReintentoOcupada(DB));
  });
});

it('sin ruta comprobable devuelve 503, sin invocar la aplicación y sin memorizar el fallo', async () => {
  const DB = crearBasePruebas();
  const env = { DB, DB_US: crearBasePruebas(), CELDAS_ENCENDIDAS: 'US' } as Env;
  const { vistas, entrada } = espia();
  const llamar = () =>
    entrada.fetch(pedir(PRUEBAS + '/datos/yo', { authorization: 'Bearer us.XYZ' }), env, ejecucion);
  const leer = vi.spyOn(DB, 'prepare').mockImplementationOnce(() => {
    throw new Error('sin directorio');
  });
  expect((await llamar()).status).toBe(503);
  expect(vistas).toHaveLength(0);
  expect((await llamar()).status).toBe(200);
  expect(vistas[0]?.celda).toBe('US');
  leer.mockRestore();
});

it('un 401 consulta de nuevo el directorio y repite solo una vez si cambió la ruta', async () => {
  const DB = crearBasePruebas();
  const env = { DB, DB_US: crearBasePruebas(), CELDAS_ENCENDIDAS: 'US' } as Env;
  const vistas: (string | undefined)[] = [];
  const { sha256 } = await import('./cripto');
  const id = await sha256('sesion');
  const entrada = crearEntrada({
    fetch: async (_, e) => {
      vistas.push(e.CELDA);
      await DB.prepare("INSERT OR REPLACE INTO sesiones_en_celda(id,celda) VALUES(?,'US')")
        .bind(id)
        .run();
      return new Response('', { status: 401 });
    },
  });
  const llamar = () =>
    entrada.fetch(pedir(PRUEBAS + '/datos/yo', { authorization: 'Bearer sesion' }), env, ejecucion);
  expect((await llamar()).status).toBe(401);
  expect(vistas).toEqual([undefined, 'US']);
  expect((await llamar()).status).toBe(401);
  expect(vistas).toEqual([undefined, 'US', 'US']);
});
