import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agrupador } from './agrupador';
import {
  CODIGO_BASE_OCUPADA,
  _probarBaseOcupada,
  conReintentoOcupada,
  esBaseOcupada,
  soloLee,
} from './baseOcupada';
import { conBasesConReintento } from './celdas';
import { equipoDelLider, olvidarVistasEquipo } from './equipoLider';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { crearBasePruebas } from './pruebas/d1';

/**
 * C-BASE-OCUPADA (15 dic 2026, emergencia; Richard: «Verificaciones cada ratico da Algo salió mal de
 * nuestro lado») — todos los países.
 *
 * Causa real (producción, solo lectura, tabla errores_servidor): D1 respondía «D1 DB is overloaded.
 * Too many resources consumed within a 10 second window» en ráfagas de un segundo que tumbaban a la vez
 * el estado del conductor, sus ofertas, su billetera, la luz de Verificaciones y la vista del equipo del
 * Gerente. La vista del equipo (244 personas) arma la luz de cada una en tandas de doscientas lecturas;
 * cuando la tanda chocaba con la saturación, el servidor repetía las doscientas lecturas UNA POR UNA Y A
 * LA VEZ (la pila del error lo dice: «Promise.all (index 47)» dentro de «vaciar»), y el atasco crecía.
 * Además cada petición que caía en la ventana era un 500 «Algo salió mal».
 */

const OCUPADA =
  'D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.';

/** Una base que se satura cuando se le pide (por consulta o por tanda), y cuenta lo que le llega. */
function baseQueSeSatura(real: D1Database) {
  const estado = {
    mensaje: OCUPADA,
    /** Cuántas veces más falla cada consulta o tanda que cumpla `cuales`. */
    veces: 0,
    cuales: (() => true) as (sql: string) => boolean,
    consultas: 0,
    tandas: 0,
  };
  const sqlDe = new WeakMap<object, string>();
  const falla = (sql: string) => {
    if (estado.veces > 0 && estado.cuales(sql)) {
      estado.veces--;
      throw new Error(estado.mensaje);
    }
  };
  const envolver = (st: D1PreparedStatement, sql: string): D1PreparedStatement => {
    const p = new Proxy(st, {
      get(t, prop) {
        if (prop === 'bind') return (...a: unknown[]) => envolver(t.bind(...a), sql);
        if (prop === 'all' || prop === 'run' || prop === 'first' || prop === 'raw') {
          const f = Reflect.get(t, prop, t) as (...x: unknown[]) => Promise<unknown>;
          return async (...a: unknown[]) => {
            estado.consultas++;
            falla(sql);
            return f.apply(t, a);
          };
        }
        const v = Reflect.get(t, prop, t) as unknown;
        return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
      },
    });
    sqlDe.set(p, sql);
    return p;
  };
  const reales = new WeakMap<object, D1PreparedStatement>();
  const db = new Proxy(real, {
    get(t, prop) {
      if (prop === 'prepare')
        return (sql: string) => {
          const r = t.prepare(sql);
          const p = envolver(r, sql);
          reales.set(p, r);
          return p;
        };
      if (prop === 'batch')
        return async (stmts: D1PreparedStatement[]) => {
          estado.tandas++;
          falla(stmts.map((s) => sqlDe.get(s) ?? '').join(';'));
          return t.batch(stmts);
        };
      const v = Reflect.get(t, prop, t) as unknown;
      return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
    },
  });
  return { db, estado };
}

let esperas: number[] = [];
beforeEach(() => {
  esperas = [];
  _probarBaseOcupada({
    dormir: async (ms) => {
      esperas.push(ms);
    },
    azar: () => 0.5,
  });
});
afterEach(() => vi.useRealTimers());

describe('C-BASE-LECTURA-CORTADA · conexión perdida con D1', () => {
  const corte = 'D1_ERROR: Network connection lost.';
  function preparar(veces = 1, mensaje = corte) {
    const { db, estado } = baseQueSeSatura(crearBasePruebas());
    estado.mensaje = mensaje;
    estado.veces = veces;
    return { base: conReintentoOcupada(db), estado };
  }

  it.each([
    ['/datos/billetera', 'FROM movimientos m'],
    ['/datos/repartidor/destino', 'FROM modo_destino WHERE repartidor_id'],
  ])('recupera la lectura real de %s en una sola petición', async (ruta, fragmento) => {
    let estado!: ReturnType<typeof baseQueSeSatura>['estado'];
    const m = mundo(
      {},
      {
        entrada: true,
        envolver: (db) => {
          const b = baseQueSeSatura(db);
          estado = b.estado;
          return b.db;
        },
      },
    );
    const { token } = await m.cuenta('repartidor');
    estado.mensaje = corte;
    estado.cuales = (sql) => sql.includes(fragmento);
    estado.veces = 1;
    const r = await m.llamar('GET', ruta, undefined, token);
    expect(estado.veces).toBe(0);
    expect(r.estado).toBe(200);
    expect(esperas).toEqual([625]);
  });

  it('recupera una lectura individual con sus parámetros, sin clasificarla como saturación', async () => {
    const { base, estado } = preparar();
    expect(esBaseOcupada(new Error(corte))).toBe(false);
    expect(await base.prepare(' SELECT ? AS n').bind(7).first('n')).toBe(7);
    expect(estado.consultas).toBe(2);
    expect(esperas).toEqual([625]);
  });

  it('propaga el segundo corte, sin un tercer intento aunque la base se envuelva dos veces', async () => {
    const { base, estado } = preparar(3);
    await expect(conReintentoOcupada(base).prepare('SELECT 1').all()).rejects.toThrow(corte);
    expect(estado.consultas).toBe(2);
    expect(esperas).toHaveLength(1);
  });

  it.each([
    "INSERT INTO config (clave,valor) VALUES ('x','y')",
    'UPDATE config SET valor = ?',
    'DELETE FROM config',
    'WITH x AS (SELECT 1) DELETE FROM config',
    'WITH x AS (SELECT 1) SELECT * FROM x',
    'SELECT 1; DELETE FROM config',
    'SELECT 1; SELECT 2',
    "SELECT '--'; UPDATE config SET valor = 2",
    'SELECT 1 /* ambiguo */',
    'EXPLAIN SELECT 1',
  ])('no repite escrituras ni sentencias ambiguas: %s', async (sql) => {
    const { base, estado } = preparar();
    await expect(base.prepare(sql).all()).rejects.toThrow(corte);
    expect(estado.consultas).toBe(1);
    expect(esperas).toHaveLength(0);
  });

  it('no repite lotes, ni siquiera si solo contienen lecturas', async () => {
    const { base, estado } = preparar();
    await expect(base.batch([base.prepare('SELECT 1')])).rejects.toThrow(corte);
    expect(estado.tandas).toBe(1);
    expect(esperas).toHaveLength(0);
  });

  it.each(['Network connection lost.', 'D1_ERROR: otro error'])(
    'no amplía el permiso a %s',
    async (mensaje) => {
      const { base, estado } = preparar(1, mensaje);
      await expect(base.prepare('SELECT 1').first()).rejects.toThrow(mensaje);
      expect(estado.consultas).toBe(1);
      expect(esperas).toHaveLength(0);
    },
  );
});

describe('C-BASE-OCUPADA · qué es la saturación y qué se puede repetir', () => {
  it('reconoce los mensajes de saturación de D1 y nada más', () => {
    expect(esBaseOcupada(new Error(OCUPADA))).toBe(true);
    expect(
      esBaseOcupada(new Error('D1_ERROR: D1 DB is overloaded. Requests queued for too long.')),
    ).toBe(true);
    expect(esBaseOcupada(new Error('D1_ERROR: no such column: x'))).toBe(false);
    expect(esBaseOcupada(new Error('UNIQUE constraint failed'))).toBe(false);
  });
  it('solo una lectura se repite; una escritura jamás', () => {
    expect(soloLee('SELECT 1')).toBe(true);
    expect(soloLee('  WITH g AS (SELECT 1) SELECT * FROM g')).toBe(true);
    expect(soloLee("SELECT 'UPDATE' AS palabra")).toBe(true);
    expect(soloLee('UPDATE repartidores SET lat = 1')).toBe(false);
    expect(soloLee('INSERT INTO x VALUES (1)')).toBe(false);
    expect(soloLee('WITH g AS (SELECT 1) DELETE FROM x')).toBe(false);
    expect(soloLee('-- comentario\nINSERT INTO x VALUES (1)')).toBe(false);
  });
});

describe('C-BASE-OCUPADA · el servidor repite UNA vez la lectura que chocó', () => {
  it('una lectura que choca con la saturación se repite una vez, tras una espera con azar', async () => {
    const { db, estado } = baseQueSeSatura(crearBasePruebas());
    const base = conReintentoOcupada(db);
    estado.veces = 1;
    expect(await base.prepare('SELECT 1 AS uno').first('uno')).toBe(1);
    expect(estado.consultas).toBe(2);
    expect(esperas).toHaveLength(1);
    expect(esperas[0]).toBeGreaterThanOrEqual(250);
    expect(esperas[0]).toBeLessThan(1000);
  });
  it('si vuelve a chocar, no insiste más: una sola repetición', async () => {
    const { db, estado } = baseQueSeSatura(crearBasePruebas());
    const base = conReintentoOcupada(db);
    estado.veces = 5;
    await expect(base.prepare('SELECT 1').all()).rejects.toThrow(/overloaded/);
    expect(estado.consultas).toBe(2);
  });
  it('una escritura nunca se repite (podría escribir dos veces)', async () => {
    const { db, estado } = baseQueSeSatura(crearBasePruebas());
    const base = conReintentoOcupada(db);
    estado.veces = 1;
    await expect(
      base.prepare("INSERT INTO config (clave, valor) VALUES ('x-ocupada', '1')").run(),
    ).rejects.toThrow(/overloaded/);
    expect(estado.consultas).toBe(1);
  });
  it('una tanda de solo lecturas se repite una vez; con una escritura dentro, no', async () => {
    const { db, estado } = baseQueSeSatura(crearBasePruebas());
    const base = conReintentoOcupada(db);
    estado.veces = 1;
    const r = await base.batch([base.prepare('SELECT 1 AS a'), base.prepare('SELECT 2 AS b')]);
    expect(r).toHaveLength(2);
    expect(estado.tandas).toBe(2);
    estado.veces = 1;
    await expect(
      base.batch([
        base.prepare('SELECT 1'),
        base.prepare("INSERT INTO config (clave, valor) VALUES ('y-ocupada', '1')"),
      ]),
    ).rejects.toThrow(/overloaded/);
    expect(estado.tandas).toBe(3);
  });
  it('otro error no se repite', async () => {
    const base = conReintentoOcupada(crearBasePruebas());
    await expect(base.prepare('SELECT nada FROM no_existe').all()).rejects.toThrow();
    expect(esperas).toHaveLength(0);
  });
  it('siempre la MISMA envoltura por base (las vistas guardadas se buscan por la base)', () => {
    const real = crearBasePruebas();
    const a = conBasesConReintento({ DB: real } as Env);
    const b = conBasesConReintento({ DB: real } as Env);
    expect(a.DB).toBe(b.DB);
    expect(conReintentoOcupada(a.DB)).toBe(a.DB);
  });
});

describe('C-BASE-OCUPADA · la tanda de lecturas no se multiplica con la base saturada', () => {
  it('si la tanda choca con la saturación, NO repite cada lectura suelta y a la vez', async () => {
    const { db, estado } = baseQueSeSatura(crearBasePruebas());
    const juntas = agrupador(db);
    estado.veces = 1;
    const lecturas = Array.from({ length: 50 }, (_, i) =>
      juntas.prepare('SELECT ? AS n').bind(i).first<{ n: number }>(),
    );
    const r = await Promise.allSettled(lecturas);
    expect(r.every((x) => x.status === 'rejected')).toBe(true);
    // Antes: 1 tanda + 50 lecturas sueltas a la vez contra una base que ya no daba abasto.
    expect(estado.consultas).toBe(0);
    expect(estado.tandas).toBe(1);
  });
  it('un error que no es de saturación sigue separando la mala de las buenas (como antes)', async () => {
    const juntas = agrupador(crearBasePruebas());
    const [buena, mala] = await Promise.allSettled([
      juntas.prepare('SELECT 1 AS n').first<{ n: number }>(),
      juntas.prepare('SELECT nada FROM no_existe').first(),
    ]);
    expect(buena.status).toBe('fulfilled');
    expect(mala.status).toBe('rejected');
  });
});

describe('C-BASE-OCUPADA · la vista del equipo', () => {
  async function equipoSembrado(real: D1Database) {
    const lider = crypto.randomUUID();
    await real
      .prepare(
        "INSERT INTO usuarios (id, nombre, correo, clave_hash, rol) VALUES (?, 'Gerente Prueba', ?, 'x', 'repartidor')",
      )
      .bind(lider, `${lider}@ejemplo.com`)
      .run();
    await real
      .prepare(
        "INSERT INTO equipos (id, nombre, zona_id, lider_id, codigo) VALUES (?, 'Equipo Prueba', 'US-FL-MIAMI', ?, ?)",
      )
      .bind(`eq-${lider}`, lider, `COD${lider.slice(0, 6)}`)
      .run();
    return lider;
  }

  /** Una base con el esquema completo (la migración de columnas corre en la primera petición). */
  async function baseMigrada() {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    await m.llamar('GET', '/datos/version');
    return m.DB;
  }

  it('con la base saturada entrega la última vista en vez de un error', async () => {
    const real = await baseMigrada();
    const lider = await equipoSembrado(real);
    const { db, estado } = baseQueSeSatura(real);
    olvidarVistasEquipo(db);
    const primera = await equipoDelLider(db, lider);
    expect(primera?.nombre).toBe('Equipo Prueba');
    // Pasa el minuto de la vista guardada y la base se satura justo en la lectura grande del equipo.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 2 * 60_000);
    estado.cuales = (sql) => sql.includes('WITH gente');
    estado.veces = 10;
    const segunda = await equipoDelLider(db, lider);
    expect(segunda).toEqual(primera);
  });

  it('las copias del servidor comparten la vista: la segunda no la vuelve a armar', async () => {
    const real = await baseMigrada();
    const lider = await equipoSembrado(real);
    const guardado = new Map<string, string>();
    vi.stubGlobal('caches', {
      default: {
        match: async (k: string) => (guardado.has(k) ? new Response(guardado.get(k)) : undefined),
        put: async (k: string, r: Response) => {
          guardado.set(k, await r.text());
        },
        delete: async (k: string) => guardado.delete(k),
      },
    });
    try {
      let grandes = 0;
      const copia = () => {
        const b = baseQueSeSatura(real);
        b.estado.cuales = (sql) => {
          if (sql.includes('WITH gente')) grandes++;
          return false;
        };
        b.estado.veces = 1_000;
        return b.db;
      };
      // Dos copias = dos bases envueltas distintas (cada una con su memoria).
      const a = await equipoDelLider(copia(), lider);
      const b = await equipoDelLider(copia(), lider);
      expect(b).toEqual(a);
      expect(grandes).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('C-BASE-OCUPADA · el panel y las apps no ven «Algo salió mal»', () => {
  it('con la base saturada responde 503 «Estamos con mucho movimiento. Reintentando…» con su código', async () => {
    let estado!: ReturnType<typeof baseQueSeSatura>['estado'];
    const m = mundo(
      {},
      {
        host: 'staging.tumbite.com',
        envolver: (db) => {
          const b = baseQueSeSatura(db);
          estado = b.estado;
          return b.db;
        },
      },
    );
    await m.llamar('GET', '/datos/version');
    estado.veces = 1_000_000;
    const r = await m.llamar('GET', '/datos/publico/lineas/ciudades', undefined, undefined, {
      'x-idioma': 'es',
    });
    expect(r.estado).toBe(503);
    expect(r.datos.codigo).toBe(CODIGO_BASE_OCUPADA);
    expect(r.datos.error).toBe('Estamos con mucho movimiento. Reintentando…');
  });
});

describe('C-BASE-OCUPADA-AMABLE · el texto que ve la persona', () => {
  it('es amable, sin palabras técnicas, y tiene su traducción al inglés', async () => {
    const { MENSAJE_BASE_OCUPADA } = await import('./baseOcupada');
    const { enIdiomaDePeticion } = await import('./mensajesEn');
    expect(MENSAJE_BASE_OCUPADA).toBe('Estamos con mucho movimiento. Reintentando…');
    expect(MENSAJE_BASE_OCUPADA).not.toMatch(/base|d1|servidor|error/i);
    const en = enIdiomaDePeticion(MENSAJE_BASE_OCUPADA, 'en');
    expect(en).not.toBe(MENSAJE_BASE_OCUPADA);
    expect(en).not.toMatch(/database|system|server|error/i);
  });
});
