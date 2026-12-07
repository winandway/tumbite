/**
 * C-AGENTE-DIVOOX (18 nov 2026): los disparadores que mueven el dinero del Agente Divoox. Los crea
 * esquema.ts al arrancar (todos idempotentes), igual que los de la Fase 3: no van en schema.sql
 * porque el divisor de sentencias de la plataforma corta mal los disparadores.
 *
 * Con ellos cada operación es UNA sentencia: pedir el código aparta las ganancias, vencer o cancelar
 * las devuelve una sola vez (ids fijos), pagar baja el fondo del agente, y vender saldo acredita al
 * conductor y sube la deuda del agente. Si falta uno, la pieza «agentes» de la salud se pone en rojo.
 */
export const ESQUEMA_AGENTES: readonly string[] = [
  // Apartar: al nacer el cobro, el monto sale de las ganancias en la misma sentencia.
  `CREATE TRIGGER IF NOT EXISTS cobros_efectivo_aparta
AFTER INSERT ON cobros_efectivo
BEGIN
  INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
  VALUES ('mov-cobro-' || NEW.id, NEW.conductor_id, -NEW.monto, 'retiro', 'cobro-efectivo:' || NEW.id);
END`,
  // Un cobro cerrado (pagado, vencido o cancelado) no cambia nunca más.
  `CREATE TRIGGER IF NOT EXISTS cobros_efectivo_transicion
BEFORE UPDATE OF estado ON cobros_efectivo
WHEN NEW.estado <> OLD.estado AND OLD.estado <> 'activo'
BEGIN
  SELECT RAISE(ABORT, 'cobro en efectivo: ya está cerrado');
END`,
  // Vencido o cancelado: el monto vuelve a las ganancias, una sola vez (id fijo).
  // Con el mismo concepto «retiro» (en positivo): así lo «retirado» del día en la conciliación es
  // lo que de verdad salió, sin contar lo que volvió.
  `CREATE TRIGGER IF NOT EXISTS cobros_efectivo_devuelve
AFTER UPDATE OF estado ON cobros_efectivo
WHEN OLD.estado = 'activo' AND NEW.estado IN ('vencido', 'cancelado')
BEGIN
  INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
  VALUES ('mov-cobro-dev-' || NEW.id, NEW.conductor_id, NEW.monto, 'retiro', 'cobro-efectivo-devuelto:' || NEW.id);
END`,
  // Pagado: baja el fondo del agente en la misma sentencia (queda en su libro).
  `CREATE TRIGGER IF NOT EXISTS cobros_efectivo_paga
AFTER UPDATE OF estado ON cobros_efectivo
WHEN OLD.estado = 'activo' AND NEW.estado = 'pagado'
BEGIN
  INSERT INTO agente_libro (id, agente_id, cuenta, monto, concepto, referencia)
  VALUES ('al-pago-' || NEW.id, NEW.agente_id, 'fondo', -NEW.monto, 'pago_conductor', 'cobro:' || NEW.id);
END`,
  // La venta acredita el saldo del conductor y sube lo que el agente le debe a Divoox, todo junto.
  `CREATE TRIGGER IF NOT EXISTS ventas_saldo_agente_acredita
AFTER INSERT ON ventas_saldo_agente
BEGIN
  INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
  VALUES ('lib-venta-agente-' || NEW.id, NEW.conductor_id, 'prepago', NEW.pais, NEW.moneda, NEW.monto,
          'recarga_agente', 'venta-agente:' || NEW.id, 'agente:' || NEW.agente_id);
  INSERT INTO agente_libro (id, agente_id, cuenta, monto, concepto, referencia)
  VALUES ('al-venta-' || NEW.id, NEW.agente_id, 'deuda', NEW.monto, 'venta_saldo', 'venta:' || NEW.id);
END`,
  // C-VENTA-COMERCIO (1 dic 2026): la venta a un comercio acredita SU saldo (cuenta del restaurante,
  // bolsillo prepago) y sube la MISMA deuda del Gerente, todo junto. Ids fijos: nunca se duplica.
  `CREATE TRIGGER IF NOT EXISTS ventas_saldo_comercio_acredita
AFTER INSERT ON ventas_saldo_comercio
BEGIN
  INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
  VALUES ('lib-venta-comercio-' || NEW.id, 'restaurante:' || NEW.restaurante_id, 'prepago', NEW.pais, NEW.moneda, NEW.monto,
          'recarga_gerente', 'venta-comercio:' || NEW.id, 'agente:' || NEW.agente_id);
  INSERT INTO agente_libro (id, agente_id, cuenta, monto, concepto, referencia)
  VALUES ('al-venta-comercio-' || NEW.id, NEW.agente_id, 'deuda', NEW.monto, 'venta_saldo_comercio', 'venta-comercio:' || NEW.id);
END`,
  // C-AGENTE-DESHACER (30 nov 2026): anular una venta quita ese saldo al conductor y baja la deuda del
  // agente, todo junto y una sola vez (ids fijos). La condición (10 minutos, saldo sin gastar) la pone
  // la sentencia que inserta la anulación.
  `CREATE TRIGGER IF NOT EXISTS ventas_saldo_agente_anula
AFTER INSERT ON ventas_saldo_agente_anuladas
BEGIN
  INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
  VALUES ('lib-anula-agente-' || NEW.venta_id, NEW.conductor_id, 'prepago', NEW.pais, NEW.moneda, -NEW.monto,
          'recarga_agente_anulada', 'venta-agente-anulada:' || NEW.venta_id, 'agente:' || NEW.agente_id);
  INSERT INTO agente_libro (id, agente_id, cuenta, monto, concepto, referencia)
  VALUES ('al-anula-' || NEW.venta_id, NEW.agente_id, 'deuda', -NEW.monto, 'venta_anulada', 'venta-anulada:' || NEW.venta_id);
END`,
  // C-PROMO-GERENTE (6 dic 2026): el saldo promocional del Gerente nunca queda en negativo (ni por dos
  // toques a la vez): dar o retirar más de lo que hay se frena en la base, no solo en el código.
  `CREATE TRIGGER IF NOT EXISTS promo_gerente_no_negativo
BEFORE INSERT ON promo_gerente_libro
WHEN NEW.monto < 0 AND (SELECT COALESCE(SUM(p.monto), 0) FROM promo_gerente_libro p
                         WHERE p.agente_id = NEW.agente_id AND p.moneda = NEW.moneda) + NEW.monto < 0
BEGIN
  SELECT RAISE(ABORT, 'saldo promocional: no alcanza');
END`,
  // Lo anotado no se cambia ni se borra: es el registro de quién dio qué, cuándo y por qué.
  `CREATE TRIGGER IF NOT EXISTS promo_gerente_no_cambia
BEFORE UPDATE ON promo_gerente_libro
BEGIN
  SELECT RAISE(ABORT, 'saldo promocional: lo anotado no se cambia');
END`,
  `CREATE TRIGGER IF NOT EXISTS promo_gerente_no_borra
BEFORE DELETE ON promo_gerente_libro
BEGIN
  SELECT RAISE(ABORT, 'saldo promocional: lo anotado no se borra');
END`,
  // Darlo a un conductor acredita su saldo para comisiones (bolsillo prepago, que nunca se retira en
  // efectivo ni pasa a ganancias) en la MISMA sentencia. Sin fila en ventas_saldo_agente ni en
  // agente_libro: no es una venta del Gerente.
  `CREATE TRIGGER IF NOT EXISTS promo_gerente_acredita_conductor
AFTER INSERT ON promo_gerente_libro
WHEN NEW.concepto = 'entrega' AND NEW.persona_tipo = 'conductor'
BEGIN
  INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
  VALUES ('lib-promo-' || NEW.id, NEW.persona_id, 'prepago', NEW.pais, NEW.moneda, -NEW.monto,
          'carga_promocional', 'promo-gerente:' || NEW.id, 'agente:' || NEW.agente_id);
END`,
];

export const DISPARADORES_AGENTE = ESQUEMA_AGENTES.map(
  (sql) => /CREATE TRIGGER IF NOT EXISTS (\w+)/.exec(sql)?.[1] ?? '',
);
