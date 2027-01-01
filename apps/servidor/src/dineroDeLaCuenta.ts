/**
 * C-DINERO-SIGUE-A-LA-CUENTA (18 dic 2026): el dinero de una persona vive SIEMPRE en la base de su
 * cuenta, nunca en la de la zona donde se movió ni en la del viaje o pedido que lo causó. Si no, al mudar
 * un estado el saldo de una cuenta de otro estado (una clienta de Mérida que recargó en Valencia, un
 * conductor de Aragua que cobró un viaje en Valencia) quedaría partido entre dos bases. Tabla → la
 * columna de la cuenta dueña del dinero. El plan decide el dueño de estas filas SOLO por esa columna.
 * Vive aparte, sin dependencias, para que el arranque de cada base (esquema.ts, C-DINERO-SIN-REFLEJOS)
 * y la mudanza la lean sin importarse entre sí.
 */
export const DINERO_DE_LA_CUENTA: ReadonlyMap<string, string> = new Map([
  ['libro', 'cuenta_id'],
  ['movimientos', 'usuario_id'],
  ['saldo_cliente_movimientos', 'cliente_id'],
  ['saldo_cliente_lotes', 'cliente_id'],
  ['saldo_cliente_consumos', 'cliente_id'],
  ['promo_gerente_libro', 'persona_id'],
  ['cargas_saldo_conductor', 'conductor_id'],
  // C-FIADO-RECIBO: la deuda del fiado, sus pagos y los recibos viajan con la cuenta.
  ['fiados_conductor', 'conductor_id'],
  ['pagos_fiado', 'conductor_id'],
  ['recibos_saldo', 'conductor_id'],
  ['pagos_regalo_conductor', 'conductor_id'],
  ['metas_bono_premios', 'conductor_id'],
  ['rewards_reservas', 'repartidor_id'],
  ['retiros_pago_movil', 'conductor_id'],
  ['recargas_pago_movil', 'conductor_id'],
  ['deudas_pasajero', 'cliente_id'],
  ['usos_saldo_divoox', 'cliente_id'],
  ['usos_cupon_divoox', 'cliente_id'],
  ['regalos_en_revision', 'cliente_id'],
  ['creditos_regalo', 'usuario_id'],
  ['premios_referido', 'beneficiario_id'],
  ['retiros', 'usuario_id'],
  ['recargas', 'usuario_id'],
  // C-DINERO-CON-DUENO (1 ene 2027): los puntos se suman por conductor y el regalo de campaña se da UNA
  // vez por cuenta: por la ciudad donde pasó, quedarían partidos o se daría dos veces.
  ['puntos_movimientos', 'repartidor_id'],
  ['fundador_puntos', 'conductor_id'],
  ['campana_regalos_dados', 'usuario_id'],
]);

/**
 * C-DINERO-SIN-REFLEJOS (18 dic 2026): una cuenta que se mudó a otra base queda aquí como «reflejo»
 * (clave_hash '!reflejo'). La base misma rechaza todo dinero nuevo a su nombre: su saldo vive en UNA sola
 * base y nada (un guion, una pantalla vieja del panel, un reloj) puede partirlo. La mudanza copia sin
 * disparadores, así que no la frena.
 */
export const CUENTA_EN_OTRA_BASE = 'cuenta_vive_en_otra_base';
export const MENSAJE_CUENTA_EN_OTRA_BASE =
  'Esta cuenta acaba de cambiar de ciudad. Vuelve a cargar la pantalla e inténtalo otra vez.';
export function disparadoresDineroSinReflejos(tablas: ReadonlySet<string>): string[] {
  // C-REFLEJO-NO-REVIVE (18 dic 2026): un reflejo solo vuelve a ser la cuenta de verdad dentro de una
  // mudanza (que copia sin disparadores). Si algo le pusiera una clave aquí (cambiar la clave desde el
  // panel en la base equivocada, un guion que rearma sus cuentas), la cuenta viviría en dos bases y su
  // dinero se partiría: la base lo rechaza.
  const revive = tablas.has('usuarios')
    ? [
        `CREATE TRIGGER IF NOT EXISTS usuarios_reflejo_no_revive
BEFORE UPDATE OF clave_hash ON usuarios
WHEN OLD.clave_hash = '!reflejo' AND NEW.clave_hash IS NOT '!reflejo'
BEGIN
  SELECT RAISE(ABORT, '${CUENTA_EN_OTRA_BASE}');
END`,
        // C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA: el reflejo no cambia en la base vieja (suspenderlo, su ciudad,
        // su correo). Lo del equipo va a la base de la cuenta; una vuelta masiva del reloj (la zona, la
        // ciudad) simplemente lo salta, sin tumbar a las demás cuentas. La mudanza copia sin disparadores.
        `CREATE TRIGGER IF NOT EXISTS usuarios_reflejo_quieto
BEFORE UPDATE ON usuarios
WHEN OLD.clave_hash = '!reflejo' AND NEW.clave_hash IS '!reflejo'
BEGIN
  SELECT RAISE(IGNORE);
END`,
      ]
    : [];
  return [...revive, ...dineroSinReflejos(tablas)];
}

function dineroSinReflejos(tablas: ReadonlySet<string>): string[] {
  return [...DINERO_DE_LA_CUENTA]
    .filter(([t]) => tablas.has(t))
    .map(
      ([t, c]) => `CREATE TRIGGER IF NOT EXISTS ${t}_sin_reflejos
BEFORE INSERT ON ${t}
WHEN NEW.${c} IS NOT NULL
 AND EXISTS (SELECT 1 FROM usuarios WHERE id = NEW.${c} AND clave_hash = '!reflejo')
BEGIN
  SELECT RAISE(ABORT, '${CUENTA_EN_OTRA_BASE}');
END`,
    );
}
