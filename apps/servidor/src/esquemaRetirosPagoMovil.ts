/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026, orden de Richard) — todos los países sin retiro por Stripe
 * (hoy Venezuela). Los disparadores que mueven el dinero del retiro que paga el Gerente de Zona.
 * Los crea esquema.ts al arrancar, igual que los del Agente Divoox: no van en schema.sql porque el
 * divisor de sentencias de la plataforma corta mal los disparadores.
 *
 * - Pedir el retiro APARTA el monto de las ganancias en la misma sentencia (id fijo: nunca dos veces).
 * - Un retiro cerrado (pagado o anulado) no cambia nunca más.
 * - Anularlo (solo el equipo) DEVUELVE el monto una sola vez (id fijo).
 * - Pagado exige el Gerente, la captura y la hora (CHECK de la tabla) y, una vez pagado, ni la
 *   captura ni el monto ni quién lo pagó se cambian.
 */
export const ESQUEMA_RETIROS_PAGO_MOVIL: readonly string[] = [
  `CREATE TRIGGER IF NOT EXISTS retiros_pago_movil_aparta
AFTER INSERT ON retiros_pago_movil
BEGIN
  INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
  VALUES ('mov-rpm-' || NEW.id, NEW.conductor_id, -NEW.monto, 'retiro', 'retiro-pago-movil:' || NEW.id);
END`,
  `CREATE TRIGGER IF NOT EXISTS retiros_pago_movil_transicion
BEFORE UPDATE OF estado ON retiros_pago_movil
WHEN NEW.estado <> OLD.estado AND OLD.estado <> 'pendiente'
BEGIN
  SELECT RAISE(ABORT, 'retiro por pago movil: ya esta cerrado');
END`,
  `CREATE TRIGGER IF NOT EXISTS retiros_pago_movil_pagado_fijo
BEFORE UPDATE ON retiros_pago_movil
WHEN OLD.estado = 'pagado' AND (NEW.monto <> OLD.monto OR NEW.captura IS NOT OLD.captura
  OR NEW.agente_id IS NOT OLD.agente_id OR NEW.conductor_id <> OLD.conductor_id)
BEGIN
  SELECT RAISE(ABORT, 'retiro por pago movil: lo pagado no se cambia');
END`,
  `CREATE TRIGGER IF NOT EXISTS retiros_pago_movil_devuelve
AFTER UPDATE OF estado ON retiros_pago_movil
WHEN OLD.estado = 'pendiente' AND NEW.estado = 'anulado'
BEGIN
  INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
  VALUES ('mov-rpm-dev-' || NEW.id, NEW.conductor_id, NEW.monto, 'retiro', 'retiro-pago-movil-devuelto:' || NEW.id);
END`,
];

export const DISPARADORES_RETIRO_PAGO_MOVIL = ESQUEMA_RETIROS_PAGO_MOVIL.map(
  (sql) => /CREATE TRIGGER IF NOT EXISTS (\w+)/.exec(sql)?.[1] ?? '',
);
