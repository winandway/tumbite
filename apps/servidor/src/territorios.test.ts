import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LugarCuenta } from '@tumbite/compartido';
// @ts-expect-error -- guion local en JavaScript, sin tipos
import { planCatalogo } from '../../../scripts/celdas/normalizar-catalogo.mjs';
import { app } from './app';
import {
  CELDAS,
  celdaDeZona,
  celdaDelToken,
  crearEntrada,
  exigirOperacionEnSuEstado,
  olvidarCatalogoZonas,
} from './celdas';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { crearBasePruebas } from './pruebas/d1';
import { TERRITORIOS_VE, territorioDeRegion } from './territorios';

/**
 * C-TERRITORIOS-VE (16 dic 2026, plan territorial V4.1 aprobado por Richard) — Venezuela · servidor.
 *
 * Veinticinco territorios, cada uno con su base: los 23 estados, el Distrito Capital y las
 * Dependencias Federales. La base de una zona la decide su estado OFICIAL (`zonas.region`), nunca su
 * nombre: hay una zona «Miranda» que es un municipio de Carabobo.
 *
 * Comprobado en ROJO: con `celdaDeZona` ignorando `region`, Caja Seca (Zulia) cae en la central y la
 * prueba de la región falla; sin la envoltura de reintento por base de cada territorio, la caída de
 * Carabobo se lleva el registro de Mérida.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  olvidarCatalogoZonas();
});

describe('C-TERRITORIOS-VE: los 25 territorios', () => {
  it('veinticinco, sin repetir código oficial, celda, base ni prefijo de sesión', () => {
    expect(TERRITORIOS_VE).toHaveLength(25);
    const unico = (xs: string[]) => expect(new Set(xs).size).toBe(xs.length);
    unico(TERRITORIOS_VE.map((t) => t.iso));
    unico(TERRITORIOS_VE.map((t) => t.celda));
    unico(TERRITORIOS_VE.map((t) => t.base));
    unico(TERRITORIOS_VE.flatMap((t) => [t.iso, ...t.alias]));
    for (const t of TERRITORIOS_VE) {
      // El nombre que acepta el panel de YaDominios: mayúsculas, letras, números y guion bajo.
      expect(t.base).toMatch(/^DB_VE_[A-Z0-9_]+$/);
      expect(Reflect.get(CELDAS, t.celda)).toBe(t.base);
      // El prefijo de su sesión se reconoce («VE-DCA» → «vedca.»).
      const prefijo = t.celda.replace('-', '').toLowerCase();
      expect(celdaDelToken(`${prefijo}.abc123`)).toBe(t.celda);
    }
    expect(TERRITORIOS_VE.map((t) => t.nombre)).toContain('Dependencias Federales');
    expect(TERRITORIOS_VE.map((t) => t.nombre)).toContain('Distrito Capital');
  });

  it('el estado oficial manda sobre el nombre y sobre el id de la zona', () => {
    // «Miranda» es un municipio de Carabobo (G), no el estado Miranda (M).
    expect(celdaDeZona('VE-MIRANDA', 'G')).toBe('VE-CAR');
    expect(celdaDeZona('VE-OCUMAREDELTUY', 'M')).toBe('VE-MIR');
    expect(celdaDeZona('VE-CAJASECA', 'V')).toBe('VE-ZUL');
    expect(celdaDeZona('VE-CARACAS', 'A')).toBe('VE-DCA');
    expect(celdaDeZona('VE-UMUQUENA', 'S')).toBe('VE-TAC');
    // El código largo de antes también vale hasta normalizar el catálogo.
    expect(celdaDeZona('VE-CAR-VALENCIA', 'CAR')).toBe('VE-CAR');
    // Sin region, la regla del id: los once pueblos de Bolívar.
    expect(celdaDeZona('VE-BOL-UPATA', '')).toBe('VE-BOL');
    // Un estado que no existe no inventa base.
    expect(celdaDeZona('VE-ZZ-REVIEW', 'ZZ')).toBeNull();
    expect(territorioDeRegion('Q')).toBeNull();
    // Una zona de EE. UU. nunca cae en un territorio venezolano.
    expect(celdaDeZona('US-NOVI', 'L')).toBe('US');
  });

  it('el catálogo de producción (16 dic) se normaliza sin adivinar ninguna zona', () => {
    const zona = (id: string, region: string, activa = 1) => ({ id, nombre: id, region, activa });
    const bolivar = [
      'CAICARA',
      'CIUDADBOLIVAR',
      'CIUDADPIAR',
      'ELCALLAO',
      'ELPALMAR',
      'GUASIPATI',
      'GUAYANA',
      'MARIPA',
      'SANTAELENA',
      'TUMEREMO',
      'UPATA',
    ];
    const { cambios, sinResolver } = planCatalogo([
      ...bolivar.map((b) => zona(`VE-BOL-${b}`, '')),
      zona('VE-ARA-MARACAY', 'ARA'),
      zona('VE-CAR-VALENCIA', 'CAR'),
      zona('VE-MER-ELVIGIA', 'MER'),
      zona('VE-MER-TUCANI', 'MER'),
      zona('VE-MIRANDA', 'G'),
      zona('VE-CAJASECA', 'V'),
      zona('VE-ZZ-REVIEW', 'ZZ', 0),
      zona('VE-SINESTADO', '', 1),
      zona('US-NOVI', ''),
    ]);
    expect(cambios).toHaveLength(15);
    expect(cambios.filter((c: { despues: string }) => c.despues === 'F')).toHaveLength(11);
    expect(cambios.find((c: { id: string }) => c.id === 'VE-MER-ELVIGIA')).toMatchObject({
      despues: 'L',
    });
    // Lo que ya está bien no se toca; lo que no tiene evidencia se le deja a una persona.
    expect(cambios.find((c: { id: string }) => c.id === 'VE-MIRANDA')).toBeUndefined();
    expect(sinResolver.map((z: { id: string }) => z.id)).toEqual(['VE-SINESTADO']);
  });
});

/** A2 de la V4.1: se cae la base de un territorio y los demás siguen registrando. */
describe('C-TERRITORIOS-VE: la caída de un estado no tumba a los demás (A2)', () => {
  const ejecucion = {
    waitUntil: () => undefined,
    passThroughOnException: () => undefined,
    props: {},
  } as unknown as ExecutionContext;
  const ZONAS = [
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region)
      VALUES ('VE-CAR-VALENCIA', 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 30, 1, 'G')`,
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region)
      VALUES ('VE-MER-ELVIGIA', 'El Vigía', 'VE', 'USD', 'America/Caracas', 8.62, -71.65, 30, 1, 'L')`,
  ];
  const lugar = (
    estado: string,
    ciudad: string,
    lugarId: string,
    lat: number,
    lng: number,
  ): LugarCuenta => ({
    pais: 'VE',
    estado,
    municipio: ciudad,
    ciudad,
    lugarId,
    lat,
    lng,
  });
  const caida = () => {
    const falla = () => {
      throw new Error('D1_ERROR: la base no responde (caída inducida)');
    };
    return { prepare: falla, batch: falla, exec: falla, dump: falla } as unknown as D1Database;
  };

  it('con Carabobo caído, Mérida registra y su cuenta nace en su base', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const DB = crearBasePruebas();
    const DB_VE_MERIDA = crearBasePruebas();
    for (const db of [DB, DB_VE_MERIDA]) {
      // La columna `region` llega por COLUMNAS (esquema.ts) en la primera petición; aquí, a mano.
      await db
        .prepare("ALTER TABLE zonas ADD COLUMN region TEXT NOT NULL DEFAULT ''")
        .run()
        .catch(() => null);
      for (const z of ZONAS) await db.prepare(z).run();
    }
    const env = {
      DB,
      DB_VE_MERIDA,
      DB_VE_CARABOBO: caida(),
      CELDAS_ENCENDIDAS: 'VE-MER,VE-CAR',
    } as Env;
    const entrada = crearEntrada(app);
    const registrar = (l: LugarCuenta) =>
      entrada.fetch(
        new Request('https://staging.tumbite.com/datos/cuentas/registro', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.88.0.2' },
          body: JSON.stringify({
            nombre: 'Persona Ejemplo',
            correo: `p-${Math.random().toString(36).slice(2)}@ejemplo.com`,
            clave: 'clave-segura-1',
            rol: 'cliente',
            idioma: 'es',
            lugar: l,
          }),
        }),
        env,
        ejecucion,
      );
    const enCarabobo = await registrar(lugar('G', 'Valencia', 'gn:3625549', 10.162, -68.0077));
    expect(enCarabobo.status).toBeGreaterThanOrEqual(500);
    const enMerida = await registrar(lugar('L', 'El Vigía', 'gn:3641099', 8.614, -71.657));
    expect(enMerida.status, await enMerida.clone().text()).toBe(201);
    const cuenta = await DB_VE_MERIDA.prepare(
      "SELECT count(*) AS n FROM usuarios WHERE clave_hash <> '!reflejo'",
    ).first<{ n: number }>();
    expect(cuenta?.n).toBe(1);
    // La salud avisa CUÁL estado se cayó (la pieza «celdas» en rojo, con aviso al equipo) y dice que
    // Mérida responde. El sitio NO se da por caído: los demás estados siguen (V4, página 6).
    const salud = await entrada.fetch(
      new Request('https://staging.tumbite.com/datos/salud'),
      env,
      ejecucion,
    );
    const cuerpo = JSON.stringify(await salud.json());
    expect(salud.status).toBe(200);
    expect(cuerpo).toMatch(/"celdas":"error"/);
    expect(cuerpo).toMatch(/"celda":"VE-CAR","responde":false/);
    expect(cuerpo).toMatch(/"celda":"VE-MER","responde":true/);
  });
});

/** Gerencia, 16 dic: la escritura del catálogo va por la ruta de administración, nunca por SQL suelto. */
describe('C-TERRITORIOS-VE: la ruta del estado oficial de las zonas', () => {
  it('muestra el plan, escribe solo lo pedido, deja la foto en la auditoría y no repite', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const repartidor = await m.cuenta('repartidor', 'Persona Ejemplo');
    const zona = (id: string, region: string) =>
      m.DB.prepare(
        `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region, idioma)
         VALUES (?, ?, 'VE', 'USD', 'America/Caracas', 10.2, -68, 20, 1, ?, 'es')`,
      )
        .bind(id, id, region)
        .run();
    await zona('VE-BOL-UPATA', '');
    await zona('VE-MER-ELVIGIA', 'MER');
    await zona('VE-MIRANDA', 'G');
    await zona('VE-SINESTADO', '');
    const ruta = '/datos/admin/zonas/estados-oficiales';

    expect((await m.llamar('GET', ruta, undefined, repartidor.token)).estado).toBe(403);
    const plan = await m.llamar('GET', ruta, undefined, admin.token);
    expect(plan.estado).toBe(200);
    expect(plan.datos.cambios.map((x: { id: string }) => x.id).sort()).toEqual([
      'VE-BOL-UPATA',
      'VE-MER-ELVIGIA',
    ]);
    expect(plan.datos.sinResolver.map((x: { id: string }) => x.id)).toEqual(['VE-SINESTADO']);

    // Solo lo pedido: El Vigía queda como estaba.
    const r = await m.llamar('POST', ruta, { ids: ['VE-BOL-UPATA', 'VE-MIRANDA'] }, admin.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.aplicados).toEqual([{ id: 'VE-BOL-UPATA', antes: '', despues: 'F' }]);
    const region = async (id: string) =>
      (
        await m.DB.prepare('SELECT region FROM zonas WHERE id = ?')
          .bind(id)
          .first<{ region: string }>()
      )?.region;
    expect(await region('VE-BOL-UPATA')).toBe('F');
    expect(await region('VE-MER-ELVIGIA')).toBe('MER');
    expect(await region('VE-MIRANDA')).toBe('G');
    const foto = await m.DB.prepare(
      "SELECT objeto, antes_json, despues_json FROM auditoria_admin WHERE accion = 'zonas.estado_oficial'",
    ).all<{ objeto: string; antes_json: string; despues_json: string }>();
    expect(foto.results).toEqual([
      {
        objeto: 'zona:VE-BOL-UPATA',
        antes_json: JSON.stringify({ region: '' }),
        despues_json: JSON.stringify({ region: 'F', fuente: 'id' }),
      },
    ]);
    // Repetir no escribe dos veces.
    expect((await m.llamar('POST', ruta, { ids: ['VE-BOL-UPATA'] }, admin.token)).estado).toBe(409);
  });
});

/**
 * C-VIAJE-EN-SU-ESTADO y C-MODO-VISITANTE: el viaje vive en el estado donde EMPIEZA. La entrada lleva la
 * cuenta allí antes (rutas/modoVisitante.test.ts); si aun así la operación llega a otra base, la
 * guardia NO dice «pide en el estado de tu cuenta» (el 409 «fuera_de_su_estado» se retiró): pide
 * reintentar (503 «cuenta_en_camino») para que el reintento pase otra vez por la entrada.
 */
describe('C-VIAJE-EN-SU-ESTADO: el viaje y el pedido, en el estado donde empiezan', () => {
  const env = (celda: string | undefined, encendidas: string) =>
    ({ DB: crearBasePruebas(), CELDA: celda, CELDAS_ENCENDIDAS: encendidas }) as Env;
  const reintento = { estado: 503, codigo: 'cuenta_en_camino' };

  it('con todos los estados apagados no cambia nada', async () => {
    await expect(
      exigirOperacionEnSuEstado(env(undefined, ''), 'VE-ARA-MARACAY'),
    ).resolves.toBeUndefined();
  });

  it('en su estado pasa; en otra base, reintento (nunca «fuera de su estado»)', async () => {
    const carabobo = env('VE-CAR', 'VE-CAR,VE-ARA');
    await expect(exigirOperacionEnSuEstado(carabobo, 'VE-CAR-VALENCIA')).resolves.toBeUndefined();
    const e = await exigirOperacionEnSuEstado(carabobo, 'VE-ARA-MARACAY').catch((x: unknown) => x);
    expect(e).toMatchObject(reintento);
    expect(String((e as Error).message)).not.toContain('otro estado');
  });

  it('entre la central y un estado encendido también; entre dos apagados, no', async () => {
    await expect(
      exigirOperacionEnSuEstado(env(undefined, 'VE-MER'), 'VE-MER-ELVIGIA'),
    ).rejects.toMatchObject(reintento);
    await expect(
      exigirOperacionEnSuEstado(env('VE-MER', 'VE-MER'), 'VE-ZUL-MARACAIBO'),
    ).rejects.toMatchObject(reintento);
    await expect(
      exigirOperacionEnSuEstado(env(undefined, 'VE-MER'), 'VE-ZUL-MARACAIBO'),
    ).resolves.toBeUndefined();
  });
});
