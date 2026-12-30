package com.divoox.rastreo

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.util.Locale

/**
 * C-RASTREO-NATIVO: los dos avisos del servicio. El fijo (lo exige Android a todo servicio en primer
 * plano) y «Toca para seguir recibiendo viajes», que sale cuando Android no deja seguir o después de
 * reiniciar el teléfono: el conductor nunca se queda sin ubicación sin enterarse. Tocar cualquiera abre
 * Driver. El fijo no lleva botón de parar: parar es desconectarse en Driver, que avisa al servidor.
 *
 * ESQUELETO: textos por defecto según el idioma del teléfono. Paso 2 del plano: los textos los entrega
 * JavaScript con la sesión, como hoy.
 */
object Avisos {
  const val CANAL_FIJO = "divoox-rastreo"
  const val CANAL_ALERTA = "divoox-rastreo-alerta"
  const val ID_FIJO = 481_900
  const val ID_ALERTA = 481_901

  /** La marca con que el aviso abre Driver: «vuelve a armar el rastreo». */
  const val EXTRA_REANUDAR = "divoox_reanudar"

  private fun espanol() = Locale.getDefault().language == "es"

  private fun nombreApp(ctx: Context) = ctx.applicationInfo.loadLabel(ctx.packageManager).toString()

  private fun icono(ctx: Context): Int {
    val propio = ctx.resources.getIdentifier("notification_icon", "drawable", ctx.packageName)
    return if (propio != 0) propio else ctx.applicationInfo.icon
  }

  private fun abrirDriver(ctx: Context, reanudar: Boolean = false): PendingIntent? {
    val abrir = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return null
    abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    if (reanudar) abrir.putExtra(EXTRA_REANUDAR, true)
    return PendingIntent.getActivity(
      ctx,
      if (reanudar) ID_ALERTA else ID_FIJO,
      abrir,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun canal(ctx: Context, id: String, importancia: Int) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(id) != null) return
    nm.createNotificationChannel(NotificationChannel(id, nombreApp(ctx), importancia))
  }

  /** El aviso fijo del servicio. Canal de importancia baja: se ve, no suena. */
  fun fijo(ctx: Context): Notification {
    canal(ctx, CANAL_FIJO, NotificationManager.IMPORTANCE_LOW)
    return NotificationCompat.Builder(ctx, CANAL_FIJO)
      .setSmallIcon(icono(ctx))
      .setContentTitle(nombreApp(ctx))
      .setContentText(if (espanol()) "Estás en línea" else "You are online")
      .setOngoing(true)
      // C-AVISO-CON-GRUPO: cada aviso en su propio grupo; Android no lo junta ni lo silencia con otros.
      .setGroup(CANAL_FIJO)
      .setContentIntent(abrirDriver(ctx))
      .build()
  }

  /**
   * «Toca para seguir recibiendo viajes»: Android no dejó seguir (primer plano negado, lecturas que no
   * arrancan) o el teléfono se reinició o Driver se actualizó con el conductor en línea. Tocarlo abre
   * Driver, y Driver rearma el rastreo al abrirse. Un solo aviso, siempre con el mismo número: nunca dos.
   * Devuelve false si no se pudo mostrar.
   */
  fun abreDriver(ctx: Context): Boolean =
    alerta(ctx, if (espanol()) "Toca para seguir recibiendo viajes" else "Tap to keep receiving trips")

  /** La sesión terminó (entró en otro teléfono): ya no se rastrea hasta que vuelva a entrar. */
  fun sesionTerminada(ctx: Context): Boolean =
    alerta(ctx, if (espanol()) "Abre Driver para volver a entrar" else "Open Driver to sign in again")

  /**
   * El servidor lo desconectó (dejó de recibir viajes) y el motor se apagó: UN aviso, con el mismo
   * número que los demás (nunca dos a la vez). Tocarlo abre Driver, que muestra «Desconectado».
   */
  fun desconectado(ctx: Context): Boolean = alerta(
    ctx,
    if (espanol()) "Quedaste desconectado. Toca para volver a recibir viajes"
    else "You're offline. Tap to start receiving trips again",
  )

  private fun alerta(ctx: Context, texto: String): Boolean {
    if (!NotificationManagerCompat.from(ctx).areNotificationsEnabled()) return false
    // Uno solo y una sola vez: si ese mismo aviso ya está a la vista, no se vuelve a publicar.
    if (!Reglas.publicaAviso(alertaPuesta(ctx), texto)) return true
    canal(ctx, CANAL_ALERTA, NotificationManager.IMPORTANCE_HIGH)
    val aviso = NotificationCompat.Builder(ctx, CANAL_ALERTA)
      .setSmallIcon(icono(ctx))
      .setContentTitle(nombreApp(ctx))
      .setContentText(texto)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setGroup(CANAL_ALERTA)
      .setAutoCancel(true)
      // Si vuelve a salir mientras sigue a la vista, no suena otra vez.
      .setOnlyAlertOnce(true)
      .setContentIntent(abrirDriver(ctx, reanudar = true))
      .build()
    return try {
      NotificationManagerCompat.from(ctx).notify(ID_ALERTA, aviso)
      true
    } catch (e: SecurityException) {
      false
    }
  }

  /** El texto del aviso de alerta que está a la vista ahora mismo, o null si no hay ninguno. */
  private fun alertaPuesta(ctx: Context): String? = try {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
      null
    } else {
      (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
        .activeNotifications
        .firstOrNull { it.id == ID_ALERTA }
        ?.notification
        ?.extras
        ?.getCharSequence(Notification.EXTRA_TEXT)
        ?.toString()
    }
  } catch (e: RuntimeException) {
    null
  }

  fun quitarAbreDriver(ctx: Context) = NotificationManagerCompat.from(ctx).cancel(ID_ALERTA)
}
