package com.divoox.rastreo

/**
 * C-RASTREO-NATIVO: manda lo pendiente de la cola al servidor, por HTTP nativo y desde hilo propio, a las
 * MISMAS rutas de hoy. Un punto solo va a `RUTA_PUNTO`; varios, en lote, a `RUTA_LOTE`. Si falla, espera
 * `Reglas.esperaReintento` y vuelve; al volver la red, sale sin esperar. Con un 401 marcado por el
 * servidor para, borra la sesión y avisa: nunca insiste con un token malo.
 *
 * ESQUELETO: solo el contrato; no abre ninguna conexión. Paso 2 del plano: OkHttp (ya viene en el paquete).
 */
class Envio(
  @Suppress("unused") private val cola: Cola,
) {
  enum class Resultado { NADA_QUE_MANDAR, RECIBIDO, REINTENTAR, SESION_TERMINADA, VIAJE_NO_ES_TUYO }

  /** Lo llama el reloj de envío. No espera a que llegue un punto. */
  fun mandarPendiente(): Resultado = Resultado.NADA_QUE_MANDAR

  /** Volvió la red: el reintento sale ya. */
  fun alVolverLaRed() = Unit

  companion object {
    const val RUTA_PUNTO = "/datos/repartidor/ubicacion"
    const val RUTA_LOTE = "/datos/repartidor/ubicaciones"
    /** «¿El viaje sigue siendo mío?»: se pregunta antes de mandar un lote guardado sin señal. */
    const val RUTA_VIAJE_ACTUAL = "/datos/conductor/operaciones/actual"
  }
}
