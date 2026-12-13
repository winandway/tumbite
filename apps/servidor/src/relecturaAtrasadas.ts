import type { Env } from './env';
import { sqlIphoneSinSi } from './verificacionIa';

/**
 * C-LECTURA-SIN-CASILLA (12 dic 2026, decisión de Richard por Gerencia) — todos los países. Las fotos
 * de verificación que quedaron SIN lectura automática porque el conductor no había marcado la casilla
 * (o la marcó con un texto anterior) se leen ahora, una sola vez, de a poco:
 *  - UN conductor por vuelta del reloj (como mucho 60 por hora, hasta 8 fotos cada uno), con el mismo
 *    modelo barato y el mismo tope de gasto del día de siempre;
 *  - nunca a quien eligió «revisión solo por una persona» (un «no» guardado), ni al conductor de
 *    iPhone que todavía no dio su «sí» en el aviso (C-IPHONE-ESPERA-EL-SI);
 *  - si el tope del día se llena, se pausa hasta mañana (una lectura por vuelta, cero escrituras);
 *  - cuando no queda ninguna, se apaga sola («fin»): desde ahí cada vuelta lee una fila y no escribe.
 * Lo nuevo ya se lee al subirse; esto es solo lo atrasado.
 */
export const CLAVE_RELECTURA = 'relectura_atrasadas:1';
/** Los motivos por los que una foto quedó sin lectura y ahora sí se puede leer. */
export const MOTIVOS_ATRASADA = [
  '',
  'aviso_anterior',
  'sin_permiso',
  'espera_si',
  'tope_dia',
] as const;
export const CONDUCTORES_POR_VUELTA = 1;

type Revisar = (
  env: Env,
  db: D1Database,
  u: { id: string; idioma?: string | null },
) => Promise<number>;

const hoy = () => new Date().toISOString().slice(0, 10);

export async function releerAtrasadas(
  env: Env,
  db: D1Database,
  revisar: Revisar,
): Promise<{ conductores: number; fotos: number; estado: 'fin' | 'pausa' | 'sigue' }> {
  const marca = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_RELECTURA)
    .first<{ valor: string }>();
  if (marca?.valor === 'fin') return { conductores: 0, fotos: 0, estado: 'fin' };
  if (marca?.valor === `pausa:${hoy()}`) return { conductores: 0, fotos: 0, estado: 'pausa' };
  const motivos = MOTIVOS_ATRASADA.map(() => '?').join(',');
  const { results } = await db
    .prepare(
      `SELECT DISTINCT f.conductor_id AS id, u.idioma FROM verificacion_fotos f
         JOIN usuarios u ON u.id = f.conductor_id AND u.activo = 1
        WHERE f.ia_color = 'sin_ia' AND f.estado IN ('vigente', 'repetir') AND f.ia_motivo IN (${motivos})
          AND NOT EXISTS (SELECT 1 FROM verificacion_permiso_ia p
                           WHERE p.conductor_id = f.conductor_id AND p.acepto = 0)
          AND NOT ${sqlIphoneSinSi('f.conductor_id')}
        LIMIT ?`,
    )
    .bind(...MOTIVOS_ATRASADA, CONDUCTORES_POR_VUELTA)
    .all<{ id: string; idioma: string | null }>();
  const guardar = (valor: string) =>
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      )
      .bind(CLAVE_RELECTURA, valor)
      .run();
  if (!results.length) {
    await guardar('fin');
    return { conductores: 0, fotos: 0, estado: 'fin' };
  }
  let fotos = 0;
  for (const u of results) fotos += await revisar(env, db, u);
  // Si el tope del día cortó la lectura, lo que quedó espera a mañana sin volver a intentarse hoy.
  const ids = results.map(() => '?').join(',');
  const tope = await db
    .prepare(
      `SELECT 1 AS si FROM verificacion_fotos WHERE conductor_id IN (${ids}) AND ia_color = 'sin_ia'
          AND estado IN ('vigente', 'repetir') AND ia_motivo = 'tope_dia' LIMIT 1`,
    )
    .bind(...results.map((u) => u.id))
    .first<{ si: number }>();
  if (tope) await guardar(`pausa:${hoy()}`);
  return { conductores: results.length, fotos, estado: tope ? 'pausa' : 'sigue' };
}
