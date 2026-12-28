package com.divoox.rastreo

import android.content.Context
import android.os.PowerManager
import android.os.SystemClock

/**
 * C-RASTREO-NATIVO: el candado de energía del servicio. Con la pantalla apagada Android puede dormir el
 * procesador entre que llega una lectura y sale su envío; esto lo mantiene despierto SOLO ese rato.
 *
 *  - Corto y con tope: cada toma vence sola a los `Reglas.CANDADO_TOPE_MS`. Nunca se toma sin tope y
 *    nunca se retiene el turno entero: Google cuenta como excesivo unas dos horas al día.
 *  - Se toma alrededor de cada ciclo (una lectura, un toque de reloj, la vuelta de la red) y se suelta al
 *    terminar. Si las tomas se encadenan sin soltar, a los `Reglas.CANDADO_TOPE_SEGUIDO_MS` se suelta a
 *    la fuerza y queda dicho.
 *  - Sin contador de referencias de Android: la cuenta de ciclos pendientes es propia.
 *  - Se mide: una línea al tomar y otra al soltar, con lo que duró y el total acumulado.
 *  - Nunca lanza. Sin el permiso o sin el servicio de energía, el rastreo sigue igual, sin candado.
 */
object Candado {
  private const val NOMBRE = "divoox:rastreo"

  private var candado: PowerManager.WakeLock? = null
  private var pendientes = 0
  private var tomadoEn = 0L
  private var ultimaTomaEn = 0L

  /** Cuánto lleva tomado en esta vida del proceso, y cuántas veces. Para medirlo. */
  @Volatile
  var totalMs = 0L
    private set

  @Volatile
  var tomas = 0
    private set

  /** Empieza un ciclo. Cada `tomar` lleva su `soltar`. */
  @Synchronized
  fun tomar(ctx: Context, motivo: String) {
    val ahora = SystemClock.elapsedRealtime()
    if (tomadoEn != 0L && ahora - tomadoEn >= Reglas.CANDADO_TOPE_SEGUIDO_MS) {
      cerrar(ahora, "tope_seguido")
    }
    pendientes += 1
    try {
      val c = candado ?: nuevo(ctx).also { candado = it }
      // Con tope SIEMPRE: aunque nadie lo suelte, Android lo suelta solo.
      c.acquire(Reglas.CANDADO_TOPE_MS)
      if (tomadoEn == 0L) {
        tomadoEn = ahora
        tomas += 1
        Bitacora.medir(Bitacora.CANDADO_TOMADO, motivo)
      }
      ultimaTomaEn = ahora
    } catch (e: RuntimeException) {
      // Sin permiso o sin servicio de energía: el rastreo sigue sin candado.
      Bitacora.medir(Bitacora.CANDADO_NEGADO, "${e.javaClass.simpleName}: ${e.message}")
    }
  }

  /** Termina un ciclo. Cuando no queda ninguno pendiente, se suelta. */
  @Synchronized
  fun soltar(motivo: String) {
    if (pendientes > 0) pendientes -= 1
    if (pendientes == 0) cerrar(SystemClock.elapsedRealtime(), motivo)
  }

  /** El servicio se apaga o se destruye: no queda nada tomado. */
  @Synchronized
  fun soltarTodo(motivo: String) {
    cerrar(SystemClock.elapsedRealtime(), motivo)
  }

  private fun nuevo(ctx: Context): PowerManager.WakeLock {
    val energia = ctx.applicationContext.getSystemService(Context.POWER_SERVICE) as PowerManager
    return energia.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, NOMBRE).apply { setReferenceCounted(false) }
  }

  private fun cerrar(ahora: Long, motivo: String) {
    pendientes = 0
    try {
      candado?.let { if (it.isHeld) it.release() }
    } catch (e: RuntimeException) {
      // ya lo había soltado Android por su tope
    }
    if (tomadoEn == 0L) return
    // Lo que estuvo tomado de verdad: hasta ahora, o hasta que venció la última toma.
    val hasta = minOf(ahora, ultimaTomaEn + Reglas.CANDADO_TOPE_MS)
    val duro = (hasta - tomadoEn).coerceAtLeast(0)
    totalMs += duro
    tomadoEn = 0L
    Bitacora.medir(Bitacora.CANDADO_SOLTADO, "$motivo · $duro ms · total $totalMs ms en $tomas tomas")
  }
}
