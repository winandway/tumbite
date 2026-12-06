import { FIN_BONO_BIENVENIDA_SQL } from '@tumbite/compartido';

/**
 * C-FIN-BONO-12DIC (6 dic 2026, orden de Richard por Gerencia: «a partir del día 12… ya nosotros no
 * vamos a regalar $5»). Dos valores en `config`:
 * - `bono_bienvenida_fin`: desde cuándo (UTC, «AAAA-MM-DD HH:MM:SS») ninguna cuenta NUEVA recibe el
 *   regalo de bienvenida. Sin valor, el de fábrica: 2026-12-12 04:00:00 UTC (00:00 de Venezuela), el
 *   mismo de `FIN_BONO_BIENVENIDA` (compartido), con el que la web y Camila dejan de anunciarlo.
 * - `bono_bienvenida_gracia_hasta`: hasta cuándo se respeta lo prometido a las cuentas de ANTES del
 *   corte que todavía no lo recibieron (por ejemplo, el celular sin confirmar). Lo decide Richard; sin
 *   valor, se respeta sin límite.
 */
export const CLAVE_FIN_BONO = 'bono_bienvenida_fin';
export const CLAVE_GRACIA_BONO = 'bono_bienvenida_gracia_hasta';

export type CorteBono = { fin: string; gracia: string | null };

const FECHA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

export async function corteBono(db: D1Database): Promise<CorteBono> {
  const { results } = await db
    .prepare('SELECT clave, valor FROM config WHERE clave IN (?, ?)')
    .bind(CLAVE_FIN_BONO, CLAVE_GRACIA_BONO)
    .all<{ clave: string; valor: string | null }>();
  const valor = (k: string) => {
    const v = (results.find((r) => r.clave === k)?.valor ?? '').trim();
    return FECHA.test(v) ? v : null;
  };
  return {
    fin: valor(CLAVE_FIN_BONO) ?? FIN_BONO_BIENVENIDA_SQL,
    gracia: valor(CLAVE_GRACIA_BONO),
  };
}

const ahoraSql = (ahora: Date) => ahora.toISOString().replace('T', ' ').slice(0, 19);

/**
 * Por qué una cuenta ya no recibe el regalo de bienvenida, o null si todavía puede: «bono_terminado»
 * si nació desde el corte; «plazo_vencido» si nació antes pero el plazo de gracia ya pasó.
 */
export function motivoFinBono(
  creadoEn: string | null | undefined,
  corte: CorteBono,
  ahora: Date = new Date(),
): 'bono_terminado' | 'plazo_vencido' | null {
  const creado = (creadoEn ?? '').replace('T', ' ').slice(0, 19);
  if (creado && creado >= corte.fin) return 'bono_terminado';
  if (corte.gracia && ahoraSql(ahora) >= corte.gracia) return 'plazo_vencido';
  return null;
}

/** Lo mismo leyendo la configuración: el atajo para los caminos que entregan. */
export async function bonoCerradoPara(
  db: D1Database,
  creadoEn: string | null | undefined,
  ahora: Date = new Date(),
): Promise<'bono_terminado' | 'plazo_vencido' | null> {
  return motivoFinBono(creadoEn, await corteBono(db), ahora);
}

/** Para las listas que buscan a quién entregar: solo cuentas de antes del corte (sin parámetros). */
export const SQL_ANTES_DEL_FIN = (columna: string) =>
  `${columna} < COALESCE((SELECT c.valor FROM config c WHERE c.clave = '${CLAVE_FIN_BONO}'), '${FIN_BONO_BIENVENIDA_SQL}')`;
