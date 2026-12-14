/**
 * C-ESPERA-PUNTOS (13 dic 2026) — todos los países. El libro de los puntos de espera es inmutable:
 * un movimiento no se edita ni se borra, aunque alguien se salte el servidor. Lo que cambia se anota
 * con otro movimiento (devueltos), como en el libro del dinero.
 */
export const ESQUEMA_ESPERA_PUNTOS: readonly string[] = [
  `CREATE TRIGGER IF NOT EXISTS espera_puntos_no_se_edita
   BEFORE UPDATE ON espera_puntos
   BEGIN SELECT RAISE(ABORT, 'espera_puntos_no_se_edita'); END`,
  `CREATE TRIGGER IF NOT EXISTS espera_puntos_no_se_borra
   BEFORE DELETE ON espera_puntos
   BEGIN SELECT RAISE(ABORT, 'espera_puntos_no_se_borra'); END`,
  // C-ESPERA-PUNTOS-PROMO: el historial de cambios de la promoción tampoco se toca.
  `CREATE TRIGGER IF NOT EXISTS espera_puntos_promo_historial_no_se_edita
   BEFORE UPDATE ON espera_puntos_promo_historial
   BEGIN SELECT RAISE(ABORT, 'espera_puntos_promo_historial_no_se_edita'); END`,
  `CREATE TRIGGER IF NOT EXISTS espera_puntos_promo_historial_no_se_borra
   BEFORE DELETE ON espera_puntos_promo_historial
   BEGIN SELECT RAISE(ABORT, 'espera_puntos_promo_historial_no_se_borra'); END`,
  // C-RACHA-DIVOOX: el historial de cambios de la configuración de la racha tampoco se toca.
  `CREATE TRIGGER IF NOT EXISTS racha_config_historial_no_se_edita
   BEFORE UPDATE ON racha_config_historial
   BEGIN SELECT RAISE(ABORT, 'racha_config_historial_no_se_edita'); END`,
  `CREATE TRIGGER IF NOT EXISTS racha_config_historial_no_se_borra
   BEFORE DELETE ON racha_config_historial
   BEGIN SELECT RAISE(ABORT, 'racha_config_historial_no_se_borra'); END`,
];
