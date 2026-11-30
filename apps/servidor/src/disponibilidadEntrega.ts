/**
 * C-ENTREGA-CON-REPARTIDOR (30 nov 2026, tarea del experto en Apple; alcance decidido por Gerencia):
 * estar abierto no basta para aceptar un pedido A DOMICILIO. Antes de autorizar el pago, el servidor
 * comprueba que en la zona del comercio haya ahora mismo al menos un repartidor conectado, sin pausa
 * y con ubicación reciente. Si no hay, el pedido no se crea y no se cobra nada; el cliente puede
 * elegir recoger en el local.
 * - Es una regla OPERATIVA POR ZONA, igual para todas las cuentas (nunca una excepción por cuenta):
 *   rige en las zonas con operación comercial, es decir, activas, de un país de la lista
 *   `config.exigir_repartidor_paises` (por defecto «VE»: Ciudad Guayana y las demás zonas abiertas de
 *   Venezuela) y que no son zonas internas de pruebas (nombre con «(pruebas)» o «(test)», como Novi).
 *   Novi y la zona de revisión de las tiendas quedan como estaban.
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

/** Países donde rige la regla, de `config.exigir_repartidor_paises` (códigos separados por coma). */
export const PAISES_POR_DEFECTO = 'VE';

/** ¿La zona tiene operación comercial donde rige la regla? (activa, de un país de la lista, no de pruebas) */
export async function zonaExigeRepartidor(db: D1Database, zonaId: string): Promise<boolean> {
  const [zona, paises] = await Promise.all([
    db
      .prepare('SELECT pais, nombre, activa FROM zonas WHERE id = ?')
      .bind(zonaId)
      .first<{ pais: string | null; nombre: string | null; activa: number | null }>(),
    db
      .prepare("SELECT valor FROM config WHERE clave = 'exigir_repartidor_paises'")
      .first<{ valor: string }>(),
  ]);
  if (!zona || Number(zona.activa ?? 0) !== 1) return false;
  if (/\((pruebas|test)\)/i.test(String(zona.nombre ?? ''))) return false;
  const lista = (paises?.valor ?? PAISES_POR_DEFECTO)
    .split(',')
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);
  return lista.includes(String(zona.pais ?? '').toUpperCase());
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
