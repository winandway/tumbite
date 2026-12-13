import { HORAS_COMERCIO_URGENTE } from './revisorComercios';

/**
 * C-PENDIENTE-UNA-FUENTE (12 dic 2026, Richard por Gerencia) — todos los países.
 *
 * Sus palabras: «cuando haya un comercio allí, a mí me salga que hay uno, que hay dos, que hay tres
 * comercios para aceptar». El Resumen decía «1 por aprobar» y el menú «Comercios» no mostraba nada: el
 * Resumen contaba todos los comercios en revisión y el menú solo los que el revisor automático ya le
 * había pasado a una persona. Lo que espera en el panel se cuenta con UNA sola condición, que usan el
 * Resumen y el número del menú, así nunca dicen dos cosas distintas.
 *
 * Solo cuentas reales (nunca las marcadas de prueba). Cada condición va por su índice de estado.
 */
export const REAL = (col: string) => `${col} NOT IN (SELECT id FROM usuarios WHERE es_prueba = 1)`;

/** Un comercio por aprobar (alias `r`): en revisión y de un dueño real, le falte algo o no. */
export const SQL_COMERCIO_POR_APROBAR = `r.estado = 'pendiente' AND ${REAL('r.dueno_id')}`;

/** De esos, los que llevan más de un día esperando desde que se registraron (el rojo del menú). */
export const SQL_COMERCIO_POR_APROBAR_VIEJO = `${SQL_COMERCIO_POR_APROBAR}
  AND r.creado_en <= datetime('now', '-${HORAS_COMERCIO_URGENTE} hours')`;

/** Un ticket abierto (alias `t`): el de una persona real o el que llegó sin cuenta. */
export const SQL_TICKET_ABIERTO = `t.estado = 'abierto' AND (t.usuario_id IS NULL OR ${REAL('t.usuario_id')})`;
