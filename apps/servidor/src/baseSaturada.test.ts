import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MS_ESPERA_TRAS_SATURADA, MS_VISTA_GUARDADA, equipoDelLider } from './equipoLider';
import { mundo } from './pruebas/ayuda';

/**
 * C-BASE-SATURADA (14 dic 2026, emergencia; Gerencia por orden de Richard) — todos los países.
 *
 * Qué pasó en producción: desde el 8 dic la base respondió en ráfagas «D1 DB is overloaded. Too many
 * resources consumed within a 10 second window» (106 veces el 14 dic, en 15 minutos distintos). La
 * analítica de D1 mostró la cadena del 14 dic a las 17:07 UTC: 357 vistas del equipo del Gerente en
 * un minuto y, detrás, unas 3.700 barras de «qué le falta» (la consulta más cara: recorría DOS veces la
 * vista del reparto). Cada vista que fallaba por la saturación no quedaba guardada y la siguiente
 * petición volvía a pedir las ~200 barras: la saturación se alimentaba sola. Driver mostraba «Algo
 * salió mal de nuestro lado» en el estado y las ofertas.
 *
 * Candados: (1) la vista del equipo se arma una sola vez a la vez, con la base llena devuelve la
 * última buena y no vuelve a la base durante la espera; (2) el servidor contesta la saturación como
 * 503 «base_saturada» con Retry-After (las apps reintentan solas y callan); (3) la salud tiene la
 * pieza «baseSaturada» con la ruta y el minuto; (4) la barra recorre la vista del reparto UNA vez.
 */
const SATURADA =
  'D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.';

afterEach(() => vi.restoreAllMocks());

/** La base de verdad, con un interruptor que la «llena»: cada tanda falla como en producción. */
function conInterruptor(db: D1Database) {
  const estado = { llena: false, soloTandas: false, tandas: 0, lecturasSueltas: 0 };
  const envolver = (st: D1PreparedStatement): D1PreparedStatement =>
    new Proxy(st, {
      get(t, prop) {
        if (prop === 'bind') return (...a: unknown[]) => envolver(t.bind(...a));
        if (prop === 'all' || prop === 'first' || prop === 'run')
          return (...a: unknown[]) => {
            if (estado.llena) {
              estado.lecturasSueltas++;
              return Promise.reject(new Error(SATURADA));
            }
            return (t[prop] as (...x: unknown[]) => unknown).apply(t, a);
          };
        const v = Reflect.get(t, prop) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      },
    });
  const envuelta = new Proxy(db, {
    get(t, prop) {
      if (prop === 'prepare') return (sql: string) => envolver(t.prepare(sql));
      if (prop === 'batch')
        return (sts: D1PreparedStatement[]) => {
          estado.tandas++;
          if (estado.llena || estado.soloTandas) return Promise.reject(new Error(SATURADA));
          return t.batch(sts);
        };
      const v = Reflect.get(t, prop) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  });
  return { db: envuelta, estado };
}

async function equipoCon(personas: number) {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const lider = await m.cuenta('repartidor', 'Lidia Líder');
  const zona = 'US-FL-MIAMI';
  const equipoId = `eq-${crypto.randomUUID()}`;
  await m.DB.prepare(
    "INSERT INTO equipos (id, nombre, codigo, lider_id, zona_id, activo) VALUES (?, 'Equipo Ejemplo', 'EJEMPLO01', ?, ?, 1)",
  )
    .bind(equipoId, lider.id, zona)
    .run();
  const lote: D1PreparedStatement[] = [];
  for (let i = 0; i < personas; i++) {
    const id = `c-${i}-${crypto.randomUUID()}`;
    lote.push(
      m.DB.prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id) VALUES (?, ?, ?, 'repartidor', 'x', ?)",
      ).bind(id, `${id}@ejemplo.com`, `Conductor ${i}`, zona),
      m.DB.prepare('INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)').bind(id, zona),
      m.DB.prepare('INSERT INTO miembros_equipo (usuario_id, equipo_id) VALUES (?, ?)').bind(
        id,
        equipoId,
      ),
    );
  }
  await m.DB.batch(lote);
  return { m, lider };
}

describe('C-BASE-SATURADA · la base llena no se alimenta sola y nadie ve un error', () => {
  it('el equipo del Gerente: con la base llena, una sola armada, sin tormenta y con la última vista buena', async () => {
    const { m, lider } = await equipoCon(30);
    const { db, estado } = conInterruptor(m.DB);
    // Sin ninguna vista buena: diez pedidos a la vez reciben «base saturada» y cada uno se rinde en su
    // primera tanda (antes, cada tanda fallida repetía sus ~200 lecturas una por una).
    estado.llena = true;
    const a = await Promise.allSettled(
      Array.from({ length: 10 }, () => equipoDelLider(db, lider.id)),
    );
    expect(a.every((x) => x.status === 'rejected')).toBe(true);
    expect(String((a[0] as PromiseRejectedResult).reason)).toContain('D1 DB is overloaded');
    const trasLaPrimera = estado.tandas;
    expect(trasLaPrimera, 'tandas de diez pedidos simultáneos').toBeLessThanOrEqual(20);
    // Solo la lectura del equipo de cada petición (cuál es); ninguna barra se repite una por una.
    expect(estado.lecturasSueltas, 'lecturas sueltas con la base llena').toBeLessThanOrEqual(10);
    // Durante la espera, otro pedido NO vuelve a la base.
    await expect(equipoDelLider(db, lider.id)).rejects.toThrow('D1 DB is overloaded');
    expect(estado.tandas).toBe(trasLaPrimera);
    // Pasada la espera y con la base libre, la vista vuelve.
    const ahora = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(ahora + MS_ESPERA_TRAS_SATURADA + 1);
    estado.llena = false;
    const buena = await equipoDelLider(db, lider.id);
    expect(buena?.personas).toHaveLength(30);
    // Vencida la vista guardada y con la base llena otra vez (la lectura corta de cuál es el equipo
    // todavía entra; las tandas de las barras no): devuelve la última buena, sin error.
    vi.spyOn(Date, 'now').mockReturnValue(ahora + MS_ESPERA_TRAS_SATURADA + MS_VISTA_GUARDADA + 2);
    estado.soloTandas = true;
    const tandas = estado.tandas;
    const vieja = await equipoDelLider(db, lider.id);
    expect(vieja?.personas).toHaveLength(30);
    expect(estado.tandas - tandas).toBeLessThanOrEqual(2);
    // Y durante la espera tampoco vuelve a la base.
    const otra = await equipoDelLider(db, lider.id);
    expect(otra?.personas).toHaveLength(30);
    expect(estado.tandas - tandas).toBeLessThanOrEqual(2);
    // Con una vista buena y otra petición armándola, las demás reciben la guardada sin ir a la base.
    vi.spyOn(Date, 'now').mockReturnValue(
      ahora + 2 * MS_ESPERA_TRAS_SATURADA + 2 * MS_VISTA_GUARDADA,
    );
    estado.soloTandas = false;
    const antes = estado.tandas;
    const juntas = await Promise.all(
      Array.from({ length: 10 }, () => equipoDelLider(db, lider.id)),
    );
    expect(juntas.every((v) => v?.personas.length === 30)).toBe(true);
    const unaVista = estado.tandas - antes;
    expect(unaVista, 'diez pedidos con vista guardada').toBeLessThanOrEqual(6);
  });

  it('el servidor contesta la base llena como 503 «base_saturada» con Retry-After, en el idioma de la persona', async () => {
    let llena = false;
    const m = mundo(
      {},
      {
        envolver: (db) =>
          new Proxy(db, {
            get(t, prop) {
              if (prop === 'prepare')
                return (sql: string) => {
                  if (llena && !sql.includes('errores_servidor')) throw new Error(SATURADA);
                  return t.prepare(sql);
                };
              const v = Reflect.get(t, prop) as unknown;
              return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
            },
          }),
      },
    );
    const u = await m.cuenta('repartidor');
    llena = true;
    const r = await m.llamar('GET', '/datos/repartidor/estado', undefined, u.token);
    llena = false;
    expect(r.estado).toBe(503);
    expect(r.datos).toMatchObject({ codigo: 'base_saturada' });
    expect(String(r.datos.error)).not.toMatch(/salió mal|went wrong/i);
    // Queda escrita con su ruta (la usa el canario).
    const f = await m.DB.prepare(
      "SELECT ruta FROM errores_servidor WHERE mensaje LIKE '%overloaded%' ORDER BY id DESC LIMIT 1",
    ).first<{ ruta: string }>();
    expect(f?.ruta).toBe('/datos/repartidor/estado');
  });

  it('la salud tiene la pieza «baseSaturada» con la ruta y el minuto; un error suelto no la pone roja', async () => {
    const m = mundo();
    const meter = (ruta: string, n: number) =>
      m.DB.batch(
        Array.from({ length: n }, () =>
          m.DB.prepare(
            "INSERT INTO errores_servidor (metodo, ruta, mensaje, pila) VALUES ('GET', ?, ?, '')",
          ).bind(ruta, SATURADA),
        ),
      );
    await meter('/datos/repartidor/estado', 1);
    let salud = (await m.llamar('GET', '/datos/salud')).datos;
    expect(salud.piezas.baseSaturada).toBe('ok');
    await meter('/datos/repartidor/estado', 4);
    await meter('/datos/agent/team', 2);
    salud = (await m.llamar('GET', '/datos/salud')).datos;
    expect(salud.piezas.baseSaturada).toBe('error');
    expect(salud.detalles.baseSaturada).toMatchObject({
      ultimaHora: 7,
      rutas: [
        { ruta: '/datos/repartidor/estado', veces: 5 },
        { ruta: '/datos/agent/team', veces: 2 },
      ],
    });
    expect(salud.detalles.baseSaturada.ultimoMinuto).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  });

  it('la barra de «qué le falta» recorre la vista del reparto UNA sola vez', () => {
    const fuente = readFileSync(join(__dirname, 'queTeFalta.ts'), 'utf8');
    expect(fuente.match(/FROM conductores_elegibles/g) ?? []).toHaveLength(1);
  });
});
