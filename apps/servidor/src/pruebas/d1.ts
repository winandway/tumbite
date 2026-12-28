import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Base de datos de pruebas: imita la interfaz de D1 sobre SQLite en memoria.
 * Carga el mismo schema.sql que corre en producción.
 */
import { reiniciarEsquema } from '../esquema';

import { LIMITES_D1, MESAS_CTE_MAX } from '../limitesD1';
import { mesasDeSql } from './mesasCte';

/**
 * C-RELOJ-DE-PRUEBAS (27 dic 2026): para la hora de ESTA base en un instante. La base mira la hora del
 * sistema en cada `datetime('now')`, así que una prueba que necesita «hace diez minutos, pero hoy» no
 * se puede cumplir justo después de la medianoche UTC. Se usa junto con `vi.setSystemTime`, para que
 * el servidor y la base vean la misma hora. También manda en los valores por defecto que usan
 * `datetime('now')`; NO para `CURRENT_TIMESTAMP`, que SQLite resuelve por su cuenta.
 */
const RELOJES = new WeakMap<object, (instante: Date) => void>();
export function pararRelojDeLaBase(base: D1Database, instante: Date) {
  const parar = RELOJES.get(base);
  if (!parar) throw new Error('pararRelojDeLaBase: esta base no salió de crearBasePruebas');
  parar(instante);
}

function relojDeLaBase(db: DatabaseSync) {
  return (instante: Date) => {
    // Las cuentas de fechas las sigue haciendo SQLite, en una base aparte con su hora de fábrica (se
    // abre solo aquí: la prueba que no para el reloj no paga nada).
    const calculo = new DatabaseSync(':memory:');
    const fijo = instante.toISOString().slice(0, 23).replace('T', ' ');
    for (const nombre of ['datetime', 'date', 'time', 'strftime', 'julianday', 'unixepoch'])
      db.function(nombre, { varargs: true, deterministic: true }, (...dados) => {
        const v = dados.map((x) => (typeof x === 'string' && x.toLowerCase() === 'now' ? fijo : x));
        // Sin fecha, SQLite entiende «ahora».
        if (v.length === (nombre === 'strftime' ? 1 : 0)) v.push(fijo);
        const huecos = v.map(() => '?').join(', ');
        const fila = calculo.prepare(`SELECT ${nombre}(${huecos}) AS r`).get(...v);
        const r = (fila?.r ?? null) as string | number | null;
        // `unixepoch` es un entero en SQLite: devuelto como número llegaría decimal y 90 / 60 daría 1.5.
        return nombre === 'unixepoch' && Number.isInteger(r) ? BigInt(r as number) : r;
      });
  };
}

/**
 * `archivo`: abre esa base SQLite (una COPIA) en vez de una vacía; sirve para probar una
 * restauración aislada con datos reales del recorrido (restauracionAislada.test.ts).
 */
export function crearBasePruebas(archivo?: string): D1Database {
  reiniciarEsquema();
  const db = new DatabaseSync(archivo ?? ':memory:');
  // C-LIMITE-PROFUNDIDAD y C-LIMITES-D1 (16 dic 2026): los topes de Cloudflare D1, medidos en
  // producción (cien niveles por expresión, cinco partes por unión, cien columnas, 127 argumentos,
  // patrones LIKE de 50 bytes, sentencias de 100 000 bytes). SQLite trae topes mucho más altos: con
  // ellos la pregunta corta pasó todas las pruebas y en producción fallaba en cada llamada.
  for (const [tope, valor] of Object.entries(LIMITES_D1))
    db.limits[tope as keyof typeof LIMITES_D1] = valor;
  if (!archivo) {
    const schema = readFileSync(
      fileURLToPath(new URL('../../../../schema.sql', import.meta.url).href),
      'utf8',
    );
    db.exec(schema);
    // C-FIN-BONO-12DIC: las pruebas crean cuentas con la hora REAL; sin esto, desde el 12 dic 2026 todas
    // las pruebas del regalo de bienvenida verían el corte. Las del corte (finBono.test.ts) borran esta
    // fila y usan la fecha de fábrica.
    db.exec(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('bono_bienvenida_fin_clientes', '2999-01-01 00:00:00')",
    );
  }

  // C-MESAS-CTE (26 dic 2026): lo que rechaza el SQLite de la nube y el de esta computadora deja pasar.
  const medidas = new Set<string>();
  function medirMesas(sql: string) {
    if (medidas.has(sql) || !/\bWITH\b/i.test(sql)) return;
    const vistas = db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'view'").all();
    const indices = db
      .prepare("SELECT tbl_name, COUNT(*) AS n FROM sqlite_master WHERE type = 'index' GROUP BY 1")
      .all();
    const mesas = mesasDeSql(sql, {
      vistas: new Map(
        vistas.map((v) => [
          String(v.name).toLowerCase(),
          String(v.sql).replace(/^[\s\S]*?\bAS\b/i, ''),
        ]),
      ),
      indices: new Map(indices.map((i) => [String(i.tbl_name).toLowerCase(), Number(i.n)])),
    });
    if (mesas > MESAS_CTE_MAX)
      throw new Error(
        `C-MESAS-CTE: VIEWs and/or subqueries nested too deep (${mesas} mesas al abrir un WITH; tope ${MESAS_CTE_MAX}, la base rechaza desde 100)`,
      );
    medidas.add(sql);
  }

  function sentencia(sql: string, valores: unknown[] = []) {
    medirMesas(sql);
    const params = valores.map((v) =>
      v === undefined ? null : typeof v === 'boolean' ? Number(v) : v,
    ) as never[];
    const s = {
      bind: (...nuevos: unknown[]) => {
        // Como Cloudflare D1 (C-LIMITE-PARAMETROS): más de 100 parámetros por consulta es un error.
        if (nuevos.length > 100)
          throw new Error(`D1_ERROR: too many SQL variables (${nuevos.length} > 100)`);
        return sentencia(sql, nuevos);
      },
      async first<T>(columna?: string) {
        const fila = db.prepare(sql).get(...params) as Record<string, unknown> | undefined;
        if (!fila) return null;
        return (columna ? fila[columna] : { ...fila }) as T;
      },
      async all<T>() {
        return {
          results: db
            .prepare(sql)
            .all(...params)
            .map((f: object) => ({ ...f })) as T[],
          success: true,
          meta: {},
        };
      },
      async run() {
        const r = db.prepare(sql).run(...params);
        return {
          success: true,
          meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) },
          results: [],
        };
      },
      async raw() {
        return db
          .prepare(sql)
          .all(...params)
          .map((f: object) => Object.values(f));
      },
      __ejecutar() {
        const st = db.prepare(sql);
        // Como D1: un SELECT dentro de un lote devuelve sus filas.
        if (/^\s*(SELECT|WITH)/i.test(sql))
          return {
            changes: 0,
            lastInsertRowid: 0,
            filas: st.all(...params).map((f: object) => ({ ...f })),
          };
        return { ...st.run(...params), filas: [] as object[] };
      },
    };
    return s;
  }

  const base = {
    prepare: (sql: string) => sentencia(sql),
    async batch(lista: ReturnType<typeof sentencia>[]) {
      db.exec('BEGIN');
      try {
        const r = lista.map((s) => s.__ejecutar());
        db.exec('COMMIT');
        // Como D1: cada resultado del lote dice cuántas filas cambió.
        return r.map((x) => ({
          success: true,
          meta: { changes: Number(x.changes), last_row_id: Number(x.lastInsertRowid) },
          results: x.filas,
        }));
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    async exec(sql: string) {
      db.exec(sql);
      return { count: 1, duration: 0 };
    },
  } as unknown as D1Database;
  RELOJES.set(base, relojDeLaBase(db));
  return base;
}
