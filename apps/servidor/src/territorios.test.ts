import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LugarCuenta } from '@tumbite/compartido';
// @ts-expect-error -- guion local en JavaScript, sin tipos
import { planCatalogo } from '../../../scripts/celdas/normalizar-catalogo.mjs';
import { app } from './app';
import { CELDAS, celdaDeZona, celdaDelToken, crearEntrada, olvidarCatalogoZonas } from './celdas';
import type { Env } from './env';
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
    // La salud avisa CUÁL estado se cayó (503 para el vigilante), y dice que Mérida responde.
    const salud = await entrada.fetch(
      new Request('https://staging.tumbite.com/datos/salud'),
      env,
      ejecucion,
    );
    const cuerpo = JSON.stringify(await salud.json());
    expect(salud.status).toBe(503);
    expect(cuerpo).toMatch(/"celda":"VE-CAR","responde":false/);
    expect(cuerpo).toMatch(/"celda":"VE-MER","responde":true/);
  });
});
