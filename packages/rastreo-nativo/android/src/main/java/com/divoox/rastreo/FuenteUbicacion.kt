package com.divoox.rastreo

import android.content.Context

/** Una lectura del GPS, con la hora en que se tomó y la hora en que el servicio la recibió (ms). */
data class Lectura(
  val lat: Double,
  val lng: Double,
  val precisionM: Double?,
  val simulada: Boolean,
  val leidaEn: Long,
  val recibidaEn: Long,
)

/**
 * C-RASTREO-NATIVO: de dónde salen las lecturas. La lectura llega a un callback DENTRO del servicio, en
 * hilo propio: no pasa por una difusión, ni por la cola de trabajos de Android, ni por JavaScript.
 *
 * ESQUELETO: solo el contrato. Paso 2 del plano: Fused de Google Play Services con callback y, sin Play
 * Services, `LocationManager`.
 */
interface FuenteUbicacion {
  /** Empieza a entregar lecturas. false = no se pudo (sin permiso, GPS apagado). */
  fun iniciar(alLeer: (Lectura) -> Unit): Boolean

  /** Pide UNA lectura fresca con tope de tiempo (el reloj de vida). null = no llegó a tiempo. */
  fun unaFresca(topeMs: Long, alTerminar: (Lectura?) -> Unit)

  fun detener()

  companion object {
    @Suppress("UNUSED_PARAMETER")
    fun para(ctx: Context): FuenteUbicacion = FuenteSinArmar
  }
}

/** La fuente del esqueleto: no entrega nada. */
internal object FuenteSinArmar : FuenteUbicacion {
  override fun iniciar(alLeer: (Lectura) -> Unit): Boolean = false

  override fun unaFresca(topeMs: Long, alTerminar: (Lectura?) -> Unit) = alTerminar(null)

  override fun detener() = Unit
}
