import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LugarCuenta } from '@tumbite/compartido';
import { app } from './app';
import { CABECERA_ZONA, crearEntrada, destinoDeLaPeticion } from './celdas';
import type { Env } from './env';
import { crearBasePruebas } from './pruebas/d1';

/**
 * C-CELDA-LA-DECIDE-EL-SERVIDOR (16 dic 2026, Richard por Gerencia: «la base de datos debe ser por
 * estado… uno falla, quedan otros trabajando») — Venezuela · servidor.
 *
 * Lo que pasaba: sin sesión, la cabecera `x-divoox-zona` del teléfono elegía la base, también en
 * producción. Cualquiera podía hacer nacer una cuenta en el estado que quisiera. Y las apps no la
 * mandan: con los estados encendidos, toda cuenta nueva nacía en la central, nunca en su estado.
 *
 * Ahora la base de una cuenta nueva la decide el servidor con la misma pieza que fija su zona
 * (`zonaDelRegistro`). La cabecera vale solo en pruebas, la computadora y las vistas previas.
 *
 * Comprobado en ROJO: con `celdaSinSesion` leyendo la cabecera en producción, la primera prueba da
 * VE-CAR; sin `celdaDelRegistro` en la entrada, la cuenta de Valencia nace en la central.
 */
afterEach(() => vi.unstubAllGlobals());

const VALENCIA: LugarCuenta = {
  pais: 'VE',
  estado: 'G',
  municipio: 'Valencia',
  ciudad: 'Valencia',
  lugarId: 'gn:3625549',
  lat: 10.162,
  lng: -68.0077,
};

const ejecucion = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
  props: {},
} as unknown as ExecutionContext;

const ZONA_VALENCIA = `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
  VALUES ('VE-CAR-VALENCIA', 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 30, 1)`;

async function mundo(encendidas: string) {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  const DB = crearBasePruebas();
  const DB_VE_CARABOBO = crearBasePruebas();
  // Lo global vive en la central y se copia a cada estado (replicaGlobal): las dos tienen la zona.
  await DB.prepare(ZONA_VALENCIA).run();
  await DB_VE_CARABOBO.prepare(ZONA_VALENCIA).run();
  const env = { DB, DB_VE_CARABOBO, CELDAS_ENCENDIDAS: encendidas } as Env;
  const entrada = crearEntrada(app);
  async function registrar(host: string, cabeceras: Record<string, string> = {}) {
    const correo = `p-${Math.random().toString(36).slice(2)}@ejemplo.com`;
    const res = await entrada.fetch(
      new Request(`${host}/datos/cuentas/registro`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'cf-connecting-ip': '10.88.0.1',
          ...cabeceras,
        },
        body: JSON.stringify({
          nombre: 'Persona Ejemplo',
          correo,
          clave: 'clave-segura-1',
          rol: 'cliente',
          idioma: 'es',
          lugar: VALENCIA,
        }),
      }),
      env,
      ejecucion,
    );
    expect(res.status, await res.clone().text()).toBe(201);
    return correo;
  }
  return { DB, DB_VE_CARABOBO, registrar };
}

const hay = async (db: D1Database, correo: string) =>
  Boolean(await db.prepare('SELECT 1 FROM usuarios WHERE correo = ?').bind(correo).first());

describe('C-CELDA-LA-DECIDE-EL-SERVIDOR', { timeout: 30_000 }, () => {
  it('en producción, la cabecera de zona del teléfono no elige la base', () => {
    const req = new Request('https://divoox.com/datos/cuentas/registro', {
      method: 'POST',
      headers: { [CABECERA_ZONA]: 'VE-CAR-VALENCIA' },
    });
    expect(destinoDeLaPeticion(req).datos).toBeNull();
    // En el sitio de pruebas sigue sirviendo para probar a mano.
    const pruebas = new Request('https://staging.tumbite.com/datos/cuentas/registro', {
      method: 'POST',
      headers: { [CABECERA_ZONA]: 'VE-CAR-VALENCIA' },
    });
    expect(destinoDeLaPeticion(pruebas).datos).toBe('VE-CAR');
  });

  it('una cuenta de Valencia nace en la base de Carabobo, sin cabecera, y queda en el directorio', async () => {
    const m = await mundo('VE-CAR');
    const correo = await m.registrar('https://divoox.com');
    expect(await hay(m.DB_VE_CARABOBO, correo)).toBe(true);
    expect(await hay(m.DB, correo)).toBe(false);
    const dir = await m.DB.prepare('SELECT celda FROM directorio_cuentas WHERE correo = ?')
      .bind(correo)
      .first<{ celda: string }>();
    expect(dir?.celda).toBe('VE-CAR');
  });

  it('con Carabobo apagado, la misma cuenta nace en la central', async () => {
    const m = await mundo('VE-ARA');
    const correo = await m.registrar('https://divoox.com');
    expect(await hay(m.DB, correo)).toBe(true);
    expect(await hay(m.DB_VE_CARABOBO, correo)).toBe(false);
  });
});
