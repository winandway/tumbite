/**
 * C-ENTREGA-CON-REPARTIDOR (30 nov 2026, tarea del experto en Apple): estar abierto no basta para
 * aceptar un pedido A DOMICILIO. Antes de autorizar el pago, el servidor comprueba que en la zona del
 * comercio haya ahora mismo al menos un repartidor conectado, sin pausa y con ubicación reciente.
 * Si no hay, el pedido no se crea y no se toca Stripe; el cliente puede elegir recoger en el local.
 * - Recoger en el local: no necesita repartidor (solo abierto, en horario y con señal).
 * - Pedido programado: no se exige (el repartidor hace falta a su hora, no ahora).
 * - Comercio con su propia flota (`flota_modo` distinto de «divoox»): reparte el comercio.
 * - Apagado con la variable EXIGIR_REPARTIDOR_AL_PEDIR = '0' (las pruebas automáticas la apagan y la
 *   encienden donde la prueban) o con `config.exigir_repartidor_al_pedir` = '0'. Sin valor: encendido.
 */
export const MINUTOS_UBICACION_RECIENTE = 10;
export const MENSAJE_SIN_REPARTIDOR =
  'Ahora no hay repartidores disponibles cerca de este restaurante. Intenta en unos minutos o elige recoger en el local.';

export async function exigeRepartidorAlPedir(
  env: { EXIGIR_REPARTIDOR_AL_PEDIR?: string },
  db: D1Database,
): Promise<boolean> {
  if (env.EXIGIR_REPARTIDOR_AL_PEDIR === '0') return false;
  const f = await db
    .prepare("SELECT valor FROM config WHERE clave = 'exigir_repartidor_al_pedir'")
    .first<{ valor: string }>();
  return f?.valor !== '0';
}

export async function hayRepartidorDisponible(db: D1Database, zonaId: string): Promise<boolean> {
  return Boolean(
    await db
      .prepare(
        `SELECT 1 FROM repartidores WHERE zona_id = ? AND conectado = 1 AND COALESCE(pausado, 0) = 0
           AND ubicacion_en > datetime('now', ?) LIMIT 1`,
      )
      .bind(zonaId, `-${MINUTOS_UBICACION_RECIENTE} minutes`)
      .first(),
  );
}
