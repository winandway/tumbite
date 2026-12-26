import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import { CELDAS, crearEntrada, olvidarCatalogoZonas } from './celdas';
import type { Env } from './env';
import { crearBasePruebas } from './pruebas/d1';
import { TERRITORIOS_VE } from './territorios';

/**
 * Pruebas de aceptación A1 y A6 del plan territorial V4.1 (16 dic 2026, aprobado por Richard) —
 * Venezuela · servidor. Texto exacto en las notas compartidas de Gerencia («2026-12-16-pruebas-a1-a7.md»).
 *
 * A1. «Alta, login y operación sintética para cada una de las 23 bases y destinos adicionales;
 *     ninguna cuenta en base ajena.» Aquí: los 25 territorios encendidos a la vez, cada uno con su base.
 *     Las Dependencias Federales no tienen ningún poblado en el catálogo de lugares: su base existe y
 *     queda lista, pero nadie puede registrarse ahí (no hay dirección que elegir). Se comprueba también.
 * A6. «Registro concurrente sin duplicados; tokens y cabeceras manipulados no cambian destino.»
 */
afterEach(() => {
  vi.unstubAllGlobals();
  olvidarCatalogoZonas();
});

const ejecucion = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
  props: {},
} as unknown as ExecutionContext;
const HOST = 'https://staging.tumbite.com';

/** El primer poblado de cada estado en el catálogo público de lugares (el mismo que usan las apps). */
function poblado(iso: string): { id: number; nombre: string; lat: number; lng: number } | null {
  try {
    const d = JSON.parse(
      readFileSync(join(__dirname, '../../panel/public/lugares/VE', `${iso}.json`), 'utf8'),
    ) as { f: [number, string, number, number, number][] };
    const f = d.f[0];
    return f ? { id: f[0], nombre: f[1], lat: f[3] / 1000, lng: f[4] / 1000 } : null;
  } catch {
    return null;
  }
}

async function paisEntero() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  const DB = crearBasePruebas();
  const env: Record<string, unknown> = {
    DB,
    CELDAS_ENCENDIDAS: TERRITORIOS_VE.map((t) => t.celda).join(','),
  };
  const zonas: { iso: string; zona: string; lugar: NonNullable<ReturnType<typeof poblado>> }[] = [];
  for (const t of TERRITORIOS_VE) {
    const base = crearBasePruebas();
    env[t.base] = base;
    const p = poblado(t.iso);
    if (!p) continue;
    const zona = `${t.celda}-PRUEBA`;
    zonas.push({ iso: t.iso, zona, lugar: p });
    // Lo global (el catálogo de zonas) vive en la central y se copia a cada estado.
    for (const db of [DB, base]) {
      await db
        .prepare("ALTER TABLE zonas ADD COLUMN region TEXT NOT NULL DEFAULT ''")
        .run()
        .catch(() => null);
      await db
        .prepare(
          `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region)
           VALUES (?, ?, 'VE', 'USD', 'America/Caracas', ?, ?, 25, 1, ?)`,
        )
        .bind(zona, p.nombre, p.lat, p.lng, t.iso)
        .run();
    }
  }
  return { DB, env: env as Env, zonas, entrada: crearEntrada(app) };
}

const pedir = (
  entrada: ReturnType<typeof crearEntrada>,
  env: Env,
  metodo: string,
  ruta: string,
  cuerpo?: unknown,
  cabeceras: Record<string, string> = {},
) =>
  entrada.fetch(
    new Request(`${HOST}${ruta}`, {
      method: metodo,
      headers: { 'content-type': 'application/json', ...cabeceras },
      ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
    }),
    env,
    ejecucion,
  );

describe('V4.1 · A1: alta, login y operación en cada territorio; ninguna cuenta en base ajena', () => {
  it('veinticuatro territorios con poblados registran y entran en su base; Dependencias Federales queda lista y vacía', async () => {
    const { DB, env, zonas, entrada } = await paisEntero();
    expect(zonas.map((z) => z.iso).sort()).toEqual(
      TERRITORIOS_VE.map((t) => t.iso)
        .filter((x) => x !== 'W')
        .sort(),
    );
    const bases = TERRITORIOS_VE.map((t) => Reflect.get(env, t.base) as D1Database);
    for (const { iso, lugar } of zonas) {
      const t = TERRITORIOS_VE.find((x) => x.iso === iso)!;
      const correo = `a1-${iso.toLowerCase()}@ejemplo.com`;
      const alta = await pedir(
        entrada,
        env,
        'POST',
        '/datos/cuentas/registro',
        {
          nombre: 'Persona Ejemplo',
          correo,
          clave: 'clave-segura-1',
          rol: 'cliente',
          idioma: 'es',
          lugar: {
            pais: 'VE',
            estado: iso,
            municipio: lugar.nombre,
            ciudad: lugar.nombre,
            lugarId: `gn:${lugar.id}`,
            lat: lugar.lat,
            lng: lugar.lng,
          },
        },
        { 'cf-connecting-ip': `10.77.0.${iso.charCodeAt(0)}` },
      );
      expect(alta.status, `${t.nombre}: ${await alta.clone().text()}`).toBe(201);
      const prefijo = `${t.celda.replace('-', '').toLowerCase()}.`;
      // Login desde otro celular: el directorio central lo lleva a su estado.
      const entrar = await pedir(entrada, env, 'POST', '/datos/cuentas/entrar', {
        correo,
        clave: 'clave-segura-1',
      });
      const sesion = (await entrar.json()) as { token?: string };
      expect(entrar.status, t.nombre).toBe(200);
      expect(sesion.token?.startsWith(prefijo), t.nombre).toBe(true);
      // Operación sintética: leer su propia cuenta con la sesión de su estado.
      const yo = await pedir(entrada, env, 'GET', '/datos/cuentas/yo', undefined, {
        authorization: `Bearer ${sesion.token}`,
      });
      expect(yo.status, t.nombre).toBe(200);
      // Ninguna cuenta en base ajena: solo en la suya (ni en la central ni en otro estado).
      const donde: string[] = [];
      for (const [i, db] of bases.entries()) {
        const fila = await db
          .prepare("SELECT 1 FROM usuarios WHERE correo = ? AND clave_hash <> '!reflejo'")
          .bind(correo)
          .first();
        if (fila) donde.push(TERRITORIOS_VE[i]!.celda);
      }
      expect(donde, t.nombre).toEqual([t.celda]);
      expect(
        await DB.prepare("SELECT 1 FROM usuarios WHERE correo = ? AND clave_hash <> '!reflejo'")
          .bind(correo)
          .first(),
        t.nombre,
      ).toBeNull();
    }
    // Las Dependencias Federales: su base existe y está vacía.
    const dfe = Reflect.get(env, CELDAS['VE-DFE']) as D1Database;
    const vacia = await dfe.prepare('SELECT count(*) AS n FROM usuarios').first<{ n: number }>();
    expect(vacia?.n).toBe(0);
    // 26 dic 2026: en la nube tardó 63,9 s con el tope en 60 y tumbó el tren 35 sin que nada fallara
    // (son veinticinco bases y un alta con clave por territorio). El tope es del reloj, no del resultado.
  }, 180_000);
});

describe('V4.1 · A6: registro concurrente sin duplicados; tokens y cabeceras manipulados no cambian destino', () => {
  it('dos registros a la vez con el mismo correo dejan UNA cuenta', async () => {
    const { env, zonas, entrada } = await paisEntero();
    const merida = zonas.find((z) => z.iso === 'L')!;
    const cuerpo = {
      nombre: 'Persona Ejemplo',
      correo: 'a6-doble@ejemplo.com',
      clave: 'clave-segura-1',
      rol: 'cliente',
      idioma: 'es',
      lugar: {
        pais: 'VE',
        estado: 'L',
        municipio: merida.lugar.nombre,
        ciudad: merida.lugar.nombre,
        lugarId: `gn:${merida.lugar.id}`,
        lat: merida.lugar.lat,
        lng: merida.lugar.lng,
      },
    };
    const [a, b] = await Promise.all([
      pedir(entrada, env, 'POST', '/datos/cuentas/registro', cuerpo, {
        'cf-connecting-ip': '10.66.0.1',
      }),
      pedir(entrada, env, 'POST', '/datos/cuentas/registro', cuerpo, {
        'cf-connecting-ip': '10.66.0.2',
      }),
    ]);
    expect([a.status, b.status].filter((s) => s === 201)).toHaveLength(1);
    const base = Reflect.get(env, CELDAS['VE-MER']) as D1Database;
    const n = await base
      .prepare('SELECT count(*) AS n FROM usuarios WHERE correo = ?')
      .bind('a6-doble@ejemplo.com')
      .first<{ n: number }>();
    expect(n?.n).toBe(1);
  }, 60_000);

  it('un token de Mérida con el prefijo de Carabobo no entra a nada; la cabecera de zona no mueve la sesión', async () => {
    const { env, zonas, entrada } = await paisEntero();
    const merida = zonas.find((z) => z.iso === 'L')!;
    const alta = await pedir(
      entrada,
      env,
      'POST',
      '/datos/cuentas/registro',
      {
        nombre: 'Persona Ejemplo',
        correo: 'a6-token@ejemplo.com',
        clave: 'clave-segura-1',
        rol: 'cliente',
        idioma: 'es',
        lugar: {
          pais: 'VE',
          estado: 'L',
          municipio: merida.lugar.nombre,
          ciudad: merida.lugar.nombre,
          lugarId: `gn:${merida.lugar.id}`,
          lat: merida.lugar.lat,
          lng: merida.lugar.lng,
        },
      },
      { 'cf-connecting-ip': '10.66.0.3' },
    );
    const { token } = (await alta.json()) as { token: string };
    expect(token.startsWith('vemer.')).toBe(true);
    const cambiado = `vecar.${token.slice('vemer.'.length)}`;
    const conOtro = await pedir(entrada, env, 'GET', '/datos/cuentas/yo', undefined, {
      authorization: `Bearer ${cambiado}`,
    });
    expect(conOtro.status).toBe(401);
    // Con su token de verdad y la cabecera de otra zona, sigue siendo su cuenta de Mérida.
    const conCabecera = await pedir(entrada, env, 'GET', '/datos/cuentas/yo', undefined, {
      authorization: `Bearer ${token}`,
      'x-divoox-zona': 'VE-CAR-PRUEBA',
    });
    expect(conCabecera.status).toBe(200);
    expect(JSON.stringify(await conCabecera.json())).toContain('a6-token@ejemplo.com');
  }, 60_000);
});
