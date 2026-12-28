package com.divoox.rastreo

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

/**
 * C-RASTREO-NATIVO (28 dic 2026) — todos los países · Driver Android. El servicio en primer plano que es
 * dueño del rastreo: captura, guarda y envía sin pasar por JavaScript.
 *
 *  - Tipo `location` y `stopWithTask="false"` (en el manifiesto del módulo).
 *  - Se pone en primer plano en `onCreate` y en CADA `onStartCommand`, y devuelve `START_STICKY`.
 *  - Nunca se apaga callado: el único camino para parar es `apagar(motivo)`, que lo deja anotado. Si
 *    Android no lo deja ir a primer plano, lo anota y avisa al conductor; no se rinde solo.
 *  - Nunca se rastrea a alguien desconectado: sin sesión, se apaga (después de pasar por primer plano,
 *    porque Android cierra la app si un servicio pedido en primer plano se para antes).
 *
 * PRIMER CORTE DEL NÚCLEO: la fuente entrega cada lectura a un callback dentro del servicio y el envío
 * la manda por HTTP nativo desde un hilo propio, un punto por petición. Sin cola ni relojes todavía.
 * Ningún camino lo arranca mientras `Motor.encendido` sea false (solo la copia de pruebas lo enciende).
 */
class ServicioRastreo : Service() {
  private var enPrimerPlano = false
  private var fuente: FuenteUbicacion? = null
  private var hiloEnvio: ExecutorService? = null

  override fun onCreate() {
    super.onCreate()
    instancia = this
    ponerEnPrimerPlano("crear")
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // Android lo recrea con intent null (START_STICKY): la causa es el sistema.
    val causa = intent?.getStringExtra(EXTRA_CAUSA) ?: "sistema"
    ponerEnPrimerPlano(causa)
    if (!Sesion.debeRastrear(this)) {
      apagar("sin_sesion")
      return START_NOT_STICKY
    }
    armarNucleo()
    return START_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    // stopWithTask="false": el servicio sigue. Solo se deja dicho y se arma el vigilante.
    Vigia.alQuitarDeRecientes(this)
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    if (instancia === this) instancia = null
    desarmarNucleo()
    enPrimerPlano = false
    Bitacora.anotar(Bitacora.SERVICIO_DESTRUIDO)
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  /**
   * La fuente y el envío, una sola vez por vida del servicio. La lectura llega al hilo de la fuente y
   * pasa al hilo del envío: una petición lenta no frena las lecturas.
   */
  @Synchronized
  private fun armarNucleo() {
    if (fuente != null) return
    val hilo = Executors.newSingleThreadExecutor()
    val envio = Envio(
      transporte = TransporteOkHttp(),
      sesion = { Sesion.leer(this) },
      ahora = { System.currentTimeMillis() },
      anotar = { que, detalle -> Bitacora.anotar(que, detalle) },
      alTerminarSesion = { alTerminarSesion() },
    )
    val nueva = FuenteUbicacion.para(this)
    val arranco = nueva.iniciar { lectura ->
      ultimaLecturaEn = lectura.recibidaEn
      Bitacora.anotar(
        Bitacora.LECTURA,
        "%.5f,%.5f ±%s m edad=%d ms%s".format(
          Locale.US,
          lectura.lat,
          lectura.lng,
          lectura.precisionM?.toInt()?.toString() ?: "?",
          lectura.edadAlRecibirMs,
          if (lectura.simulada) " SIMULADA" else "",
        ),
      )
      Puente.avisarPunto(lectura)
      try {
        hilo.execute {
          if (envio.alLeer(lectura) == Envio.Resultado.RECIBIDO) ultimoEnvioEn = envio.ultimoRecibidoEn
        }
      } catch (e: RejectedExecutionException) {
        // el servicio se está apagando
      }
    }
    if (!arranco) {
      // Sin permiso o sin servicios de Google: queda dicho y el conductor lo ve. El servicio no se rinde:
      // el siguiente arranque (al volver a la app) lo intenta otra vez.
      hilo.shutdown()
      Avisos.abreDriver(this)
      return
    }
    fuente = nueva
    hiloEnvio = hilo
  }

  @Synchronized
  private fun desarmarNucleo() {
    fuente?.detener()
    fuente = null
    hiloEnvio?.shutdown()
    hiloEnvio = null
  }

  /** El servidor dijo, con su marca, que la sesión terminó: se borra el token, se avisa y se para. */
  private fun alTerminarSesion() {
    Bitacora.anotar(Bitacora.SESION_TERMINADA)
    Sesion.borrar(this)
    Avisos.sesionTerminada(this)
    Handler(Looper.getMainLooper()).post { apagar("sesion_terminada") }
  }

  /** Pasa a primer plano o deja dicho por qué no. Nunca lanza y nunca apaga el servicio. */
  private fun ponerEnPrimerPlano(causa: String): Boolean {
    val estaba = enPrimerPlano
    return try {
      val aviso = Avisos.fijo(this)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(Avisos.ID_FIJO, aviso, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
      } else {
        startForeground(Avisos.ID_FIJO, aviso)
      }
      enPrimerPlano = true
      if (!estaba) {
        Bitacora.anotar(Bitacora.PRIMER_PLANO, causa)
        Avisos.quitarAbreDriver(this)
      }
      true
    } catch (e: RuntimeException) {
      // ForegroundServiceStartNotAllowedException (la app iba detrás) o SecurityException (un permiso).
      enPrimerPlano = false
      Bitacora.anotar(Bitacora.PRIMER_PLANO_NEGADO, "$causa · ${e.javaClass.simpleName}: ${e.message}")
      Avisos.abreDriver(this)
      false
    }
  }

  /** El ÚNICO camino para parar el servicio. Siempre deja dicho por qué. */
  private fun apagar(motivo: String) {
    Bitacora.anotar(Bitacora.SERVICIO_APAGADO, motivo)
    desarmarNucleo()
    enPrimerPlano = false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    stopSelf()
  }

  companion object {
    const val EXTRA_CAUSA = "divoox_causa"

    @Volatile
    private var instancia: ServicioRastreo? = null

    /** La última lectura del GPS y el último envío que el servidor recibió (reloj del teléfono, ms). */
    @Volatile
    var ultimaLecturaEn: Long? = null
      private set

    @Volatile
    var ultimoEnvioEn: Long? = null
      private set

    /** ¿El servicio corre en este proceso y está en primer plano? */
    fun vivo(): Boolean = instancia?.enPrimerPlano == true

    /**
     * Pide levantar el servicio. Devuelve «apagado» (motor apagado), «sin_sesion», «pedido» o «negado».
     * Nunca lanza: si Android dice que no, queda anotado y el conductor ve «Abre Driver».
     */
    fun arrancar(ctx: Context, causa: String): String {
      val app = ctx.applicationContext
      if (!Motor.encendido(app)) return "apagado"
      if (!Sesion.debeRastrear(app)) return "sin_sesion"
      return try {
        val intent = Intent(app, ServicioRastreo::class.java).putExtra(EXTRA_CAUSA, causa)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          app.startForegroundService(intent)
        } else {
          app.startService(intent)
        }
        Bitacora.anotar(Bitacora.ARRANQUE_PEDIDO, causa)
        "pedido"
      } catch (e: RuntimeException) {
        Bitacora.anotar(Bitacora.ARRANQUE_NEGADO, "$causa · ${e.javaClass.simpleName}: ${e.message}")
        Avisos.abreDriver(app)
        "negado"
      }
    }

    /**
     * Desconectarse o cerrar sesión: se borra la sesión, se cancelan los vigilantes y se apaga el
     * servicio. Si un arranque venía en camino, se apaga él mismo al llegar (ya no hay sesión): pararlo
     * desde fuera antes de que pase por primer plano cierra la app.
     */
    fun detener(ctx: Context, motivo: String) {
      val app = ctx.applicationContext
      Sesion.borrar(app)
      Vigia.cancelar(app)
      Avisos.quitarAbreDriver(app)
      instancia?.apagar(motivo)
    }
  }
}
