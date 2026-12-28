package com.divoox.rastreo

import android.content.Context

/**
 * C-RASTREO-NATIVO: los puntos que todavía no recibió el servidor, en disco. Sobrevive a la muerte del
 * proceso. Cada punto con su hora de lectura y el viaje al que pertenece. Topes: `Reglas.recorteDeCola`
 * (500 puntos o 30 minutos; del viaje en curso no se suelta nada).
 *
 * ESQUELETO: solo el contrato; no guarda nada. Paso 2 del plano: SQLite propia, un punto por fila.
 */
class Cola(@Suppress("UNUSED_PARAMETER") ctx: Context) {
  /** Un punto guardado, con el número de su fila para poder soltar ESE punto y no «los primeros». */
  data class Fila(val id: Long, val lectura: Lectura, val viajeId: String?)

  @Suppress("UNUSED_PARAMETER")
  fun agregar(lectura: Lectura, viajeId: String?): Boolean = false

  fun tamano(): Int = 0

  /** Los más viejos primero, hasta `max` (el servidor recibe hasta 300 por envío). */
  @Suppress("UNUSED_PARAMETER")
  fun lote(max: Int): List<Fila> = emptyList()

  /** El servidor los recibió (o ya no sirven): se sueltan esas filas. */
  @Suppress("UNUSED_PARAMETER")
  fun soltar(ids: List<Long>) = Unit

  /** Aplica los topes de la cola. */
  @Suppress("UNUSED_PARAMETER")
  fun recortar(ahora: Long, viajeEnCurso: String?) = Unit

  fun vaciar() = Unit
}
