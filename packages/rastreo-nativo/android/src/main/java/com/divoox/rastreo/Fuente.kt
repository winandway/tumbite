package com.divoox.rastreo

/**
 * C-RASTREO-NATIVO: de dónde salen las lecturas. La lectura llega a un callback DENTRO del servicio, en
 * hilo propio: no pasa por una difusión, ni por la cola de trabajos de Android, ni por JavaScript. Las de
 * verdad (`FuenteFused`, `FuenteSistema`) están en `FuenteUbicacion.kt`; en las pruebas, un doble.
 */
interface FuenteUbicacion {
  /** Empieza a entregar lecturas. false = no se pudo (sin permiso, sin GPS). */
  fun iniciar(alLeer: (Lectura) -> Unit): Boolean

  /** Pide UNA lectura fresca con tope de tiempo (el reloj de vida). null = no llegó a tiempo. */
  fun unaFresca(topeMs: Long, alTerminar: (Lectura?) -> Unit)

  fun detener()

  companion object {
    /** Cada cuánto se le pide una lectura a Android (lo mismo que el motor de siempre). */
    const val CADA_MS = 15_000L
    const val MINIMO_ENTRE_LECTURAS_MS = 5_000L
  }
}
