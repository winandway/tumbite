import { FIN_BONO_BIENVENIDA_SQL } from '@tumbite/compartido';

/**
 * C-FIN-BONO-12DIC (6 dic 2026, orden de Richard por Gerencia: «a partir del día 12… ya nosotros no
 * vamos a regalar $5»). La fecha de fin del regalo de bienvenida va POR TIPO de cuenta, en `config`
 * (UTC, «AAAA-MM-DD HH:MM:SS»); desde esa hora, ninguna cuenta NUEVA de ese tipo lo recibe:
 * - `bono_bienvenida_fin_clientes`: sin fila, la de fábrica, 2026-12-12 04:00:00 UTC (00:00 de
 *   Venezuela, orden de Richard), la misma de `FIN_BONO_BIENVENIDA` con que la web y Camila dejan de
 *   anunciarlo. Con valor vacío, sin corte.
 * - `bono_bienvenida_fin_conductores` y `bono_bienvenida_fin_comercios`: sin valor, sin corte. Richard
 *   todavía no decide (Gerencia recomienda mantener el de conductores). Cuando decida, se pone el valor
 *   y listo, sin publicar.
 * - `bono_bienvenida_gracia_hasta`: hasta cuándo se respeta lo prometido a las cuentas de ANTES del
 *   corte que todavía no lo recibieron (por ejemplo, el celular sin confirmar). Vacío = sin límite
 *   (propuesta pendiente de Richard: 7 días).
 */
export type TipoBono = 'clientes' | 'conductores' | 'comercios';
export const CLAVES_FIN_BONO: Record<TipoBono, string> = {
  clientes: 'bono_bienvenida_fin_clientes',
  conductores: 'bono_bienvenida_fin_conductores',
  comercios: 'bono_bienvenida_fin_comercios',
};
export const CLAVE_GRACIA_BONO = 'bono_bienvenida_gracia_hasta';
/** La clave de cada tipo y lo que vale cuando no hay fila en la configuración. */
const POR_TIPO = new Map<TipoBono, { clave: string; deFabrica: string | null }>([
  ['clientes', { clave: CLAVES_FIN_BONO.clientes, deFabrica: FIN_BONO_BIENVENIDA_SQL }],
  ['conductores', { clave: CLAVES_FIN_BONO.conductores, deFabrica: null }],
  ['comercios', { clave: CLAVES_FIN_BONO.comercios, deFabrica: null }],
]);

export type CorteBono = { fin: string | null; gracia: string | null };

const FECHA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

export async function corteBono(db: D1Database, tipo: TipoBono): Promise<CorteBono> {
  const t = POR_TIPO.get(tipo) ?? { clave: CLAVES_FIN_BONO.clientes, deFabrica: null };
  const { results } = await db
    .prepare('SELECT clave, valor FROM config WHERE clave IN (?, ?)')
    .bind(t.clave, CLAVE_GRACIA_BONO)
    .all<{ clave: string; valor: string | null }>();
  const fila = (k: string) => results.find((r) => r.clave === k);
  const fecha = (v: string | null | undefined) => {
    const t = (v ?? '').trim();
    return FECHA.test(t) ? t : null;
  };
  const f = fila(t.clave);
  const fin = f ? fecha(f.valor) : t.deFabrica;
  return { fin, gracia: fin ? fecha(fila(CLAVE_GRACIA_BONO)?.valor) : null };
}

const ahoraSql = (ahora: Date) => ahora.toISOString().replace('T', ' ').slice(0, 19);

/**
 * Por qué una cuenta ya no recibe el regalo de bienvenida, o null si todavía puede: «bono_terminado»
 * si nació desde el corte de su tipo; «plazo_vencido» si nació antes pero el plazo de gracia ya pasó.
 * Sin fecha de fin para su tipo, nunca hay corte.
 */
export function motivoFinBono(
  creadoEn: string | null | undefined,
  corte: CorteBono,
  ahora: Date = new Date(),
): 'bono_terminado' | 'plazo_vencido' | null {
  if (!corte.fin) return null;
  const creado = (creadoEn ?? '').replace('T', ' ').slice(0, 19);
  if (creado && creado >= corte.fin) return 'bono_terminado';
  if (corte.gracia && ahoraSql(ahora) >= corte.gracia) return 'plazo_vencido';
  return null;
}

/** Lo mismo leyendo la configuración: el atajo para los caminos que entregan. */
export async function bonoCerradoPara(
  db: D1Database,
  tipo: TipoBono,
  creadoEn: string | null | undefined,
  ahora: Date = new Date(),
): Promise<'bono_terminado' | 'plazo_vencido' | null> {
  return motivoFinBono(creadoEn, await corteBono(db, tipo), ahora);
}

/** El tipo de bono de una cuenta por su papel (los administradores no tienen bono). */
export const tipoBonoDeRol = (rol: string): TipoBono | null =>
  rol === 'cliente'
    ? 'clientes'
    : rol === 'repartidor'
      ? 'conductores'
      : rol === 'restaurante'
        ? 'comercios'
        : null;

/**
 * Para las listas que buscan a quién entregar (sin parámetros): la cuenta nació antes del corte de su
 * tipo, o su tipo no tiene corte. `rol` y `creado` son columnas de `usuarios`.
 */
export const SQL_ANTES_DEL_FIN = (rol: string, creado: string) => `(
  CASE ${rol}
    WHEN 'cliente' THEN COALESCE(
      (SELECT NULLIF(TRIM(c.valor), '') FROM config c WHERE c.clave = '${CLAVES_FIN_BONO.clientes}'),
      CASE WHEN EXISTS (SELECT 1 FROM config c WHERE c.clave = '${CLAVES_FIN_BONO.clientes}') THEN NULL ELSE '${FIN_BONO_BIENVENIDA_SQL}' END)
    WHEN 'repartidor' THEN (SELECT NULLIF(TRIM(c.valor), '') FROM config c WHERE c.clave = '${CLAVES_FIN_BONO.conductores}')
    WHEN 'restaurante' THEN (SELECT NULLIF(TRIM(c.valor), '') FROM config c WHERE c.clave = '${CLAVES_FIN_BONO.comercios}')
  END IS NULL OR ${creado} < CASE ${rol}
    WHEN 'cliente' THEN COALESCE(
      (SELECT NULLIF(TRIM(c.valor), '') FROM config c WHERE c.clave = '${CLAVES_FIN_BONO.clientes}'),
      '${FIN_BONO_BIENVENIDA_SQL}')
    WHEN 'repartidor' THEN (SELECT NULLIF(TRIM(c.valor), '') FROM config c WHERE c.clave = '${CLAVES_FIN_BONO.conductores}')
    WHEN 'restaurante' THEN (SELECT NULLIF(TRIM(c.valor), '') FROM config c WHERE c.clave = '${CLAVES_FIN_BONO.comercios}')
  END)`;

/**
 * C-CORTE-BONO-RUTA (9 dic 2026, orden de Richard por Gerencia): el corte de la bienvenida de clientes
 * y el vencimiento de su saldo se leen y se cambian por una ruta de admin, solo el DUEÑO y con motivo,
 * nunca con SQL a mano. Cada cambio deja en `auditoria_admin` quién, cuándo (creado_en), el valor de
 * antes, el de después y el motivo. Valor vacío = sin corte / sin vencimiento.
 */
export const CLAVES_CORTE_EDITABLES = {
  fin_clientes: CLAVES_FIN_BONO.clientes,
  saldo_vence: 'bono_bienvenida_saldo_vence',
} as const;
export type CorteEditable = keyof typeof CLAVES_CORTE_EDITABLES;

export async function leerCortesBono(db: D1Database) {
  const { results } = await db
    .prepare('SELECT clave, valor, actualizado_en FROM config WHERE clave IN (?, ?)')
    .bind(CLAVES_CORTE_EDITABLES.fin_clientes, CLAVES_CORTE_EDITABLES.saldo_vence)
    .all<{ clave: string; valor: string; actualizado_en: string }>();
  const de = (clave: string) => results.find((r) => r.clave === clave) ?? null;
  const fin = de(CLAVES_CORTE_EDITABLES.fin_clientes);
  const vence = de(CLAVES_CORTE_EDITABLES.saldo_vence);
  return {
    finClientes: {
      valor: fin ? fin.valor : null,
      // Sin fila rige la fecha de fábrica.
      efectivo: (await corteBono(db, 'clientes')).fin,
      actualizadoEn: fin?.actualizado_en ?? null,
    },
    saldoVence: { valor: vence ? vence.valor : null, actualizadoEn: vence?.actualizado_en ?? null },
  };
}

export async function cambiarCorteBono(
  db: D1Database,
  actorId: string,
  d: { clave: CorteEditable; valor: string; motivo: string },
) {
  const clave = CLAVES_CORTE_EDITABLES[d.clave];
  const antes = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(clave)
    .first<{ valor: string }>();
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor, actualizado_en) VALUES (?1, ?2, datetime('now'))
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = excluded.actualizado_en`,
      )
      .bind(clave, d.valor),
    db
      .prepare(
        "INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, 'corte_bono', ?, ?, ?)",
      )
      .bind(
        actorId,
        clave,
        JSON.stringify({ valor: antes ? antes.valor : null }),
        JSON.stringify({ valor: d.valor, motivo: d.motivo }),
      ),
  ]);
  return leerCortesBono(db);
}
