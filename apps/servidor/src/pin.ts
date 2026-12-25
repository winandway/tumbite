import { ErrorDatos } from './validar';

/** Equivocaciones permitidas antes de bloquear el PIN de un pedido (F19 de la auditoría). */
export const MAX_INTENTOS_PIN = 5;

/**
 * Verifica el PIN de entrega de un pedido (en mano o recogida en el local). Si el pedido no tiene
 * PIN, pasa. Cada equivocación cuenta; a la quinta el PIN queda bloqueado aunque después llegue
 * el correcto: el cliente confirma desde su app o el equipo lo resuelve. C-INTENTOS.
 */
export async function verificarPinEntrega(
  db: D1Database,
  pedidoId: string,
  pin: string | null | undefined,
  mensajeIncorrecto: string,
): Promise<void> {
  const existe = await db
    .prepare('SELECT 1 AS hay FROM pines_entrega WHERE pedido_id = ?')
    .bind(pedidoId)
    .first<{ hay: number }>();
  if (!existe) return;
  // C-INTENTO-RESERVADO (24 dic 2026, auditoría): el intento se cuenta antes de comparar, en la misma
  // sentencia que comprueba el tope. Con «leer y después sumar», una ráfaga de PIN a la vez leía todos
  // el mismo cero y se podía adivinar un PIN de cuatro dígitos para marcar entregado.
  const fila = await db
    .prepare(
      `UPDATE pines_entrega SET intentos = COALESCE(intentos, 0) + 1
        WHERE pedido_id = ? AND COALESCE(intentos, 0) < ? RETURNING pin`,
    )
    .bind(pedidoId, MAX_INTENTOS_PIN)
    .first<{ pin: string }>();
  if (!fila)
    throw new ErrorDatos(
      'Demasiados intentos con el PIN. Pídele al cliente que confirme la entrega desde su app o escribe a soporte.',
      'pin',
      409,
    );
  if (!pin || pin !== fila.pin) throw new ErrorDatos(mensajeIncorrecto, 'pin', 409);
  // El acierto no gasta intento: se devuelve el que se reservó.
  await db
    .prepare(
      "UPDATE pines_entrega SET usado_en = datetime('now'), intentos = MAX(COALESCE(intentos, 1) - 1, 0) WHERE pedido_id = ?",
    )
    .bind(pedidoId)
    .run();
}

/**
 * C-PIN-SIN-FOTO: un pedido pedido «en mano con PIN» no se entrega con la foto (en la puerta ni en
 * lugar seguro) mientras el PIN no se haya usado. Si el PIN quedó bloqueado por intentos, sigue el
 * camino de siempre: el cliente confirma o lo resuelve soporte.
 */
export async function sinFotoConPin(db: D1Database, pedidoId: string): Promise<void> {
  const fila = await db
    .prepare('SELECT intentos, usado_en FROM pines_entrega WHERE pedido_id = ?')
    .bind(pedidoId)
    .first<{ intentos: number | null; usado_en: string | null }>();
  if (!fila || fila.usado_en) return;
  if (Number(fila.intentos ?? 0) >= MAX_INTENTOS_PIN)
    throw new ErrorDatos(
      'Demasiados intentos con el PIN. Pídele al cliente que confirme la entrega desde su app o escribe a soporte.',
      'pin',
      409,
    );
  throw new ErrorDatos(
    'Este pedido se entrega en mano con el PIN del cliente. Pídeselo y escríbelo para entregar.',
    'pin',
    409,
  );
}
