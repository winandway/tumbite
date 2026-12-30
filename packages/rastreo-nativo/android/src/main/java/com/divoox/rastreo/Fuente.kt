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

  /** El conductor tocó «Arreglar»: el rescate siguiente no espera su turno. */
  fun adelantarRescate() {}

  /** Lo más que puede tardar `unaFresca` en contestar, contando el rescate si lo tiene. */
  val topeTotalMs: Long get() = Reglas.TOPE_LECTURA_FRESCA_MS

  companion object {
    /** Cada cuánto se le pide una lectura a Android, y el mínimo entre dos. */
    const val CADA_MS = 10_000L
    const val MINIMO_ENTRE_LECTURAS_MS = 5_000L
  }
}

/**
 * C-RESCATE-GPS (30 dic 2026). La fuente de Google repite a veces una posición vieja: el servicio vive y
 * hay red, pero el servidor no puede guardar nada. Pedirle «una fresca» a la misma fuente no lo arregla.
 * Aquí, si Google contesta sin posición, con una vieja o no contesta, se le pide UNA al GPS del sistema.
 *
 *  - La suscripción sigue siendo una sola, la de Google. El rescate es un pedido suelto con su tope.
 *  - Sigue el ritmo del reloj de vida (una vez por minuto, y solo sin posición reciente). Si el GPS
 *    tampoco da, el rescate siguiente se espacia (`Reglas.tocaRescate`).
 *  - Contesta una sola vez: la del GPS si sirve; si no, la más nueva de las dos, con su edad verdadera.
 */
internal class FuenteConRescate(
  private val principal: FuenteUbicacion,
  /** Pide una al GPS del sistema y devuelve cómo soltarla. El tope lo cumple quien la pide. */
  private val gps: (Long, (Lectura?) -> Unit) -> (() -> Unit),
  private val monotono: () -> Long,
  private val programar: (Long, () -> Unit) -> Unit,
  private val alRescatar: (Boolean) -> Unit = {},
) : FuenteUbicacion by principal {
  /** Deja pasar solo al primero que llega: Google, el GPS, el tope o el que detiene la fuente. */
  private class Turno {
    private var libre = true

    @Synchronized
    fun tomar(): Boolean = libre.also { libre = false }
  }

  private var fallos = 0
  private var ultimoEn: Long? = null
  /** Cómo cortar el pedido en curso y liberar a quien espera. */
  private var enCurso: (() -> Unit)? = null
  /** «Arreglar»: el conductor está esperando, el próximo rescate va aunque no le toque. */
  private var adelantado = false

  override val topeTotalMs: Long get() = Reglas.TOPE_LECTURA_FRESCA_MS + Reglas.RESCATE_GPS_TOPE_MS + HOLGURA_MS

  private fun sirve(l: Lectura?) =
    l != null && l.edadAlRecibirMs <= Reglas.LECTURA_VIEJA_MS && Reglas.seAdmite(l.lat, l.lng, l.precisionM)

  override fun unaFresca(topeMs: Long, alTerminar: (Lectura?) -> Unit) {
    val turno = Turno()
    val alGoogle = { l: Lectura? ->
      if (turno.tomar()) {
        if (sirve(l) || !apartar()) alTerminar(l) else rescatar(l, alTerminar)
      }
    }
    // Si se detiene mientras tanto (se desconectó), nada de encender el GPS después.
    synchronized(this) { enCurso = { if (turno.tomar()) alTerminar(null) } }
    // Los servicios de Google pueden no contestar nunca: el rescate no los espera.
    programar(topeMs) { alGoogle(null) }
    try {
      principal.unaFresca(topeMs, alGoogle)
    } catch (e: RuntimeException) {
      turno.tomar()
      throw e
    }
  }

  @Synchronized
  override fun adelantarRescate() {
    adelantado = true
  }

  @Synchronized
  private fun apartar(): Boolean {
    val ahora = monotono()
    if (!adelantado && !Reglas.tocaRescate(fallos, ultimoEn?.let { ahora - it })) return false
    adelantado = false
    ultimoEn = ahora
    return true
  }

  private fun rescatar(deGoogle: Lectura?, alTerminar: (Lectura?) -> Unit) {
    val turno = Turno()
    // Cortarlo puede llegar mientras `gps` todavía está pidiendo: quien llegue segundo lo suelta.
    var soltar: (() -> Unit)? = null
    var cortado = false
    val sigue = synchronized(this) {
      // `detener` lo deja en null: si pasó justo ahora, no se enciende nada.
      (enCurso != null).also { si ->
        if (si) enCurso = {
          if (turno.tomar()) {
            synchronized(turno) {
              cortado = true
              soltar
            }?.invoke()
            alTerminar(deGoogle)
          }
        }
      }
    }
    if (!sigue) return alTerminar(null)
    val alSoltar = gps(Reglas.RESCATE_GPS_TOPE_MS) { l ->
      if (turno.tomar()) {
        val sirvio = sirve(l)
        synchronized(this) {
          enCurso = null
          fallos = if (sirvio) 0 else fallos + 1
        }
        alRescatar(sirvio)
        alTerminar(if (sirvio) l else listOfNotNull(l, deGoogle).minByOrNull { it.edadAlRecibirMs })
      }
    }
    val tarde = synchronized(turno) {
      soltar = alSoltar
      cortado
    }
    if (tarde) alSoltar()
  }

  override fun detener() {
    synchronized(this) { enCurso.also { enCurso = null } }?.invoke()
    principal.detener()
  }

  private companion object {
    const val HOLGURA_MS = 1_000L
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
    if (manual) fuente.adelantarRescate()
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
      programarTope(fuente.topeTotalMs) { resolver(null) }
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
