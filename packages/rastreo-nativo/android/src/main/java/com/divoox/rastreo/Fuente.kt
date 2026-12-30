package com.divoox.rastreo

/**
 * C-RASTREO-NATIVO: de dónde salen las lecturas. La lectura llega a un callback DENTRO del servicio, en
 * hilo propio: no pasa por una difusión, ni por la cola de trabajos de Android, ni por JavaScript. Las de
 * verdad (`FuenteFused`, `FuenteSistema`) están en `FuenteUbicacion.kt`; en las pruebas, un doble.
 */
interface FuenteUbicacion {
  /**
   * Empieza a entregar lecturas. false = no se pudo (sin permiso, sin GPS). `alFallar` avisa si Android
   * rechaza el pedido más tarde. Quien vuelve a pedir llama antes a `detener`: nunca dos suscripciones.
   */
  fun iniciar(alLeer: (Lectura) -> Unit, alFallar: (String) -> Unit = {}): Boolean

  /** Pide UNA lectura fresca con tope de tiempo (el reloj de vida). null = no llegó a tiempo. */
  fun unaFresca(topeMs: Long, alTerminar: (Lectura?) -> Unit)

  fun detener()

  companion object {
    /** Cada cuánto se le pide una lectura a Android, y el mínimo entre dos. */
    const val CADA_MS = 10_000L
    const val MINIMO_ENTRE_LECTURAS_MS = 5_000L
  }
}

/**
 * «Arreglar» y el reloj de vida usan la misma fuente. Si coinciden, comparten la petición en curso.
 * El tope independiente del hilo del GPS libera el turno si Android destruye ese hilo al cambiar de red.
 */
internal class SolicitudFresca(
  private val fuente: FuenteUbicacion,
  private val vigente: () -> Boolean,
  private val iniciar: () -> Unit,
  private val programarTope: (Long, () -> Unit) -> Unit,
  private val responder: (Lectura?, Boolean) -> Unit,
  private val terminar: () -> Unit,
  private val fallo: (RuntimeException) -> Unit,
) {
  private class Turno(var manual: Boolean)
  private var pendiente: Turno? = null

  fun pedir(manual: Boolean = false): Boolean {
    if (!vigente()) return false
    val turno = synchronized(this) {
      pendiente?.let {
        if (manual) it.manual = true
        return true
      }
      Turno(manual).also { pendiente = it }
    }
    fun resolver(lectura: Lectura?) {
      val porBoton = synchronized(this) {
        if (pendiente !== turno) return
        pendiente = null
        turno.manual
      }
      try {
        if (vigente()) responder(lectura, porBoton)
      } finally {
        terminar()
      }
    }
    return try {
      iniciar()
      programarTope(Reglas.TOPE_LECTURA_FRESCA_MS) { resolver(null) }
      if (!vigente()) {
        resolver(null)
        return false
      }
      fuente.unaFresca(Reglas.TOPE_LECTURA_FRESCA_MS, ::resolver)
      true
    } catch (e: RuntimeException) {
      fallo(e)
      resolver(null)
      false
    }
  }
}
