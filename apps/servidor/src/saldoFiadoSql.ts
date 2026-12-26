import { nuevoId, nuevoToken } from './cripto';

/**
 * C-FIADO-RECIBO — todos los países. Las piezas de SQL del fiado y del recibo, sin nada más: las usan
 * la carga manual (`saldoConductores.ts`) y los movimientos de la deuda (`saldoFiado.ts`).
 *
 * La deuda del fiado NO vive en el libro ni en ganancias: es lo fiado sin anular menos lo pagado sin
 * anular, por persona y por moneda. Nunca se convierte de una moneda a otra y nunca se cobra sola.
 */
/**
 * `quien` y `moneda` son un parámetro (`?2`) o una columna SIEMPRE con su tabla o su alias delante
 * (`u.id`, `fiados_conductor.moneda`). Una columna a secas, o un alias `deuda_f` o `deuda_p`, la
 * tomaría la consulta de adentro y la deuda saldría como la suma de todas las personas (pasó el
 * 26 dic 2026 en «Quién debe fiado» y al anular un fiado).
 */
export const sqlDeudaFiado = (quien: string, moneda: string) => {
  for (const v of [quien, moneda])
    if (!/^(\?\d+|(?!deuda_[fp]\.)[a-z_]+\.[a-z_]+)$/.test(v))
      throw new Error(
        `sqlDeudaFiado: «${v}» tiene que ser un parámetro o una columna con su tabla`,
      );
  return `((SELECT COALESCE(SUM(deuda_f.monto), 0) FROM fiados_conductor deuda_f
      WHERE deuda_f.conductor_id = ${quien} AND deuda_f.moneda = ${moneda} AND deuda_f.anulado_en IS NULL)
  - (SELECT COALESCE(SUM(deuda_p.monto), 0) FROM pagos_fiado deuda_p
      WHERE deuda_p.conductor_id = ${quien} AND deuda_p.moneda = ${moneda} AND deuda_p.anulado_en IS NULL))`;
};

export async function deudaFiado(db: D1Database, conductorId: string, moneda: string) {
  const f = await db
    .prepare(`SELECT ${sqlDeudaFiado('?1', '?2')} AS debe`)
    .bind(conductorId, moneda)
    .first<{ debe: number }>();
  return Number(f?.debe ?? 0);
}

export type ClaseRecibo =
  'carga' | 'paso_a_fiado' | 'pago_fiado' | 'anulacion_fiado' | 'anulacion_pago';

/** Qué tiene que ser verdad DESPUÉS del movimiento para que su recibo nazca (va en el mismo lote). */
const SI_PASO = new Map<ClaseRecibo, string>([
  ['carga', 'EXISTS (SELECT 1 FROM cargas_saldo_conductor x WHERE x.id = ?4)'],
  [
    'paso_a_fiado',
    `EXISTS (SELECT 1 FROM fiados_conductor x WHERE x.id = ?4 AND x.origen = 'paso')`,
  ],
  ['pago_fiado', 'EXISTS (SELECT 1 FROM pagos_fiado x WHERE x.id = ?4)'],
  [
    'anulacion_fiado',
    'EXISTS (SELECT 1 FROM fiados_conductor x WHERE x.id = ?4 AND x.anulado_en IS NOT NULL)',
  ],
  [
    'anulacion_pago',
    'EXISTS (SELECT 1 FROM pagos_fiado x WHERE x.id = ?4 AND x.anulado_en IS NOT NULL)',
  ],
]);

/**
 * El recibo de un movimiento, para ir en SU mismo lote: número consecutivo, llave del enlace público
 * (256 bits al azar) y lo que la persona queda debiendo después. Uno solo por movimiento (la llave
 * `clase + referencia` lo impide): repetir el pedido no saca otro número.
 */
export function sentenciaRecibo(
  db: D1Database,
  r: {
    clase: ClaseRecibo;
    referencia: string;
    conductorId: string;
    zonaId: string | null;
    pais: string;
    moneda: string;
    monto: number;
    motivo: string;
    autorId: string | null;
  },
) {
  return db
    .prepare(
      `INSERT OR IGNORE INTO recibos_saldo
         (id, numero, llave, clase, referencia, conductor_id, zona_id, pais, moneda, monto, motivo, debe_despues, autor_id)
       SELECT ?1, (SELECT COALESCE(MAX(n.numero), 0) + 1 FROM recibos_saldo n), ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
              ${sqlDeudaFiado('?5', '?8')}, ?11
        WHERE ${SI_PASO.get(r.clase) ?? '0'}`,
    )
    .bind(
      nuevoId(),
      nuevoToken(),
      r.clase,
      r.referencia,
      r.conductorId,
      r.zonaId,
      r.pais,
      r.moneda,
      r.monto,
      r.motivo,
      r.autorId,
    );
}

/** El fiado que nace con una carga «Fiado»: mismo id que la carga, y solo si la carga entró. */
export function sentenciaFiadoDeCarga(
  db: D1Database,
  f: {
    id: string;
    conductorId: string;
    zonaId: string | null;
    pais: string;
    moneda: string;
    monto: number;
    nota: string;
    autorId: string | null;
  },
) {
  return db
    .prepare(
      `INSERT OR IGNORE INTO fiados_conductor (id, conductor_id, zona_id, pais, moneda, monto, origen, nota, autor_id)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, 'carga', ?7, ?8
        WHERE EXISTS (SELECT 1 FROM cargas_saldo_conductor x WHERE x.id = ?1)`,
    )
    .bind(
      f.id,
      f.conductorId,
      f.zonaId,
      f.pais,
      f.moneda,
      f.monto,
      f.nota.slice(0, 200),
      f.autorId,
    );
}

export async function reciboDe(db: D1Database, clase: ClaseRecibo, referencia: string) {
  const f = await db
    .prepare(
      'SELECT id, numero, llave, debe_despues FROM recibos_saldo WHERE clase = ? AND referencia = ?',
    )
    .bind(clase, referencia)
    .first<{ id: string; numero: number; llave: string; debe_despues: number | null }>();
  return f
    ? {
        id: f.id,
        numero: Number(f.numero),
        llave: f.llave,
        debeDespues: Number(f.debe_despues ?? 0),
      }
    : null;
}
