package com.divoox.rastreo

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock

/**
 * C-RASTREO-NATIVO: los vigilantes que levantan el servicio cuando debería estar y no está.
 *
 *  1. Alarma a los diez segundos, al quitar Driver de las recientes y al destruirse el servicio, SOLO si
 *     el conductor sigue en línea (si lo paró él, no hay sesión y no se programa nada). INEXACTA, con
 *     disparo en reposo: no pide permiso. Android puede atrasarla o, sin exención de batería, no dejar
 *     arrancar el servicio al dispararse: por eso se MIDE (una línea al programarla y otra al
 *     dispararse) y, si Android se niega, el conductor ve «Toca para seguir recibiendo viajes».
 *  2. Auto-revisión: «debería estar rastreando y no lo estoy» (`revisar`), cada quince minutos (`alPulso`).
 *
 * El camino exacto queda preparado detrás de `ALARMA_EXACTA`, apagada. Solo se usaría si Android ya lo
 * permite para esta app (sin declarar permiso nuevo); si no, cae a la inexacta. Todo va atrapado.
 */
object Vigia {
  const val ACCION_REVIVIR = "com.divoox.rastreo.REVIVIR"
  const val EXTRA_MOTIVO = "divoox_motivo"
  const val ESPERA_MS = 10_000L

  /** Apagada. Encenderla es una decisión con el auditor de tiendas, después de medir la inexacta. */
  const val ALARMA_EXACTA = false
  private const val PEDIDO = 481_910

  @Suppress("UNUSED_PARAMETER")
  fun programar(ctx: Context) = Unit

  /** Desconectarse cancela lo que haya pendiente. */
  fun cancelar(ctx: Context) {
    try {
      alarmas(ctx).cancel(intento(ctx, "cancelar"))
    } catch (e: RuntimeException) {
      // no había ninguna
    }
  }

  fun alQuitarDeRecientes(ctx: Context) {
    Bitacora.anotar(Bitacora.QUITADA_DE_RECIENTES)
    programarAlarma(ctx, "recientes")
  }

  fun alDestruirse(ctx: Context) = programarAlarma(ctx, "destruido")

  /** true = está como debe. false = debería rastrear y no lo hace (y se pidió levantarlo). */
  fun revisar(ctx: Context): Boolean {
    if (!Sesion.debeRastrear(ctx)) return true
    if (ServicioRastreo.vivo()) return true
    ServicioRastreo.arrancar(ctx, "vigia")
    return false
  }

  /**
   * El pulso de quince minutos (`plugins/rastreo-fondo-android.js`, lo llama por su nombre). true = manda
   * este motor y ya se ocupó: si el servicio no estaba, se pidió; si vive, se le da un toque para que
   * mande lo pendiente aunque su reloj esté dormido. false = no manda, le toca al motor de siempre.
   */
  fun alPulso(ctx: Context): Boolean {
    if (!Sesion.debeRastrear(ctx)) return false
    if (revisar(ctx)) ServicioRastreo.empujar()
    return true
  }

  /** La alarma se disparó (`RevivirReceiver`). Queda dicho cómo encontró al servicio y qué pasó. */
  fun alDispararse(ctx: Context, motivo: String) {
    if (!Sesion.debeRastrear(ctx)) {
      Bitacora.anotar(Bitacora.ALARMA_DISPARADA, "$motivo · ya no está en línea")
      return
    }
    if (ServicioRastreo.vivo()) {
      Bitacora.anotar(Bitacora.ALARMA_DISPARADA, "$motivo · el servicio seguía vivo")
      return
    }
    val respuesta = ServicioRastreo.arrancar(ctx, "alarma")
    Bitacora.anotar(Bitacora.ALARMA_DISPARADA, "$motivo · servicio caído · arranque $respuesta")
  }

  private fun programarAlarma(ctx: Context, motivo: String) {
    // Nunca contra la voluntad del conductor: si se desconectó o cerró sesión, no hay nada que revivir.
    if (!Sesion.debeRastrear(ctx)) return
    try {
      val alarmas = alarmas(ctx)
      val cuando = SystemClock.elapsedRealtime() + ESPERA_MS
      val pendiente = intento(ctx, motivo)
      val exacta = ALARMA_EXACTA && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && alarmas.canScheduleExactAlarms()
      if (exacta) {
        alarmas.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, cuando, pendiente)
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        alarmas.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, cuando, pendiente)
      } else {
        alarmas.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, cuando, pendiente)
      }
      Bitacora.anotar(
        Bitacora.ALARMA_PROGRAMADA,
        "$motivo · en $ESPERA_MS ms · ${if (exacta) "exacta" else "inexacta"}",
      )
    } catch (e: RuntimeException) {
      Bitacora.anotar(Bitacora.ALARMA_NEGADA, "$motivo · ${e.javaClass.simpleName}: ${e.message}")
    }
  }

  private fun alarmas(ctx: Context) =
    ctx.applicationContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  /** Siempre el mismo pedido: programar otra vez reemplaza la anterior, nunca se acumulan. */
  private fun intento(ctx: Context, motivo: String): PendingIntent {
    val app = ctx.applicationContext
    val aviso = Intent(app, RevivirReceiver::class.java).setAction(ACCION_REVIVIR).putExtra(EXTRA_MOTIVO, motivo)
    return PendingIntent.getBroadcast(
      app,
      PEDIDO,
      aviso,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }
}
