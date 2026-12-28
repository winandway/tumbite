package com.divoox.rastreo

/**
 * C-RASTREO-NATIVO: los dos relojes del servicio. Driver deja de depender de que Android entregue una
 * lectura para mandar.
 *
 *  1. Reloj de envío (`Reglas.RELOJ_ENVIO_MS`): mira la cola y manda lo pendiente.
 *  2. Reloj de vida (`Reglas.RELOJ_VIDA_MS`): si la última lectura es reciente, nada. Si no, pide una
 *     fresca con tope (`Reglas.TOPE_LECTURA_FRESCA_MS`). Si no llega, manda un latido «sigo vivo» con la
 *     última posición y SU EDAD VERDADERA: nunca disfraza una posición vieja de nueva.
 *
 * ESQUELETO: solo el contrato; no programa nada. Paso 2 del plano: hilo propio dentro del servicio.
 */
class Latido(
  @Suppress("unused") private val alTocarEnvio: () -> Unit,
  @Suppress("unused") private val alTocarVida: () -> Unit,
) {
  fun arrancar() = Unit

  fun parar() = Unit
}
