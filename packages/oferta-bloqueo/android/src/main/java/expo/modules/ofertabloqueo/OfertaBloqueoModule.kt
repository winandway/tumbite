package expo.modules.ofertabloqueo

import android.app.Activity
import android.app.KeyguardManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

/**
 * C-OFERTA-SOBRE-BLOQUEO (21 dic 2026, Richard en Novi: «con el teléfono bloqueado… queda sonando
 * hasta que uno desbloquea… y le quedaban cuatro segundos»). La oferta como una llamada que entra:
 * un aviso con intent de pantalla completa que enciende la pantalla y abre Driver ENCIMA del
 * bloqueo, solo mientras dura la oferta. Con el teléfono en uso Android lo muestra como aviso arriba.
 * Sin el permiso (Android 14+, lo da el conductor a mano) sale como aviso normal: nunca se pierde.
 * Toda la app NO queda sobre el bloqueo: solo la abre así un aviso de oferta y se suelta al
 * aceptar (pide desbloquear), rechazar o vencer.
 */
object EstadoBloqueo {
  const val EXTRA = "divoox_oferta_bloqueo"
  const val TAG = "divoox-oferta"
  var actividad: WeakReference<Activity>? = null
  @Volatile var sobreBloqueo = false
  // Aceptó y se pidió desbloquear: mientras el conductor pone su PIN, no se suelta (si no, Driver se
  // iba detrás del bloqueo antes de que llegara el viaje; visto en el emulador el 21 dic 2026).
  @Volatile var desbloqueando = false

  fun aplicar(a: Activity) {
    a.runOnUiThread {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
        a.setShowWhenLocked(true)
        a.setTurnScreenOn(true)
      } else {
        @Suppress("DEPRECATION")
        a.window.addFlags(
          WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
        )
      }
      sobreBloqueo = true
    }
  }

  fun soltar(a: Activity) {
    a.runOnUiThread {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
        a.setShowWhenLocked(false)
        a.setTurnScreenOn(false)
      } else {
        @Suppress("DEPRECATION")
        a.window.clearFlags(
          WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
        )
      }
      sobreBloqueo = false
    }
  }
}

class OfertaBloqueoModule : Module() {
  private val contexto: Context?
    get() = appContext.reactContext?.applicationContext

  private fun servicioDeUbicacion() =
    Class.forName("expo.modules.location.services.LocationTaskService")

  /** null = no se pudo saber: ahí manda la nota del servicio. */
  private fun enPrimerPlano(): Boolean? = try {
    servicioDeUbicacion().getMethod("divooxEnPrimerPlano", Context::class.java)
      .invoke(null, contexto) as? Boolean
  } catch (e: Exception) {
    android.util.Log.w("OfertaBloqueo", "no se pudo mirar el servicio de ubicación", e)
    null
  }

  override fun definition() = ModuleDefinition {
    Name("OfertaBloqueo")

    // ¿Android deja abrir la oferta a pantalla completa? (Android 13 o menos: siempre).
    Function("puedePantallaCompleta") {
      val c = contexto ?: return@Function false
      if (Build.VERSION.SDK_INT < 34) return@Function true
      val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.canUseFullScreenIntent()
    }

    // Abre el ajuste del sistema donde el conductor lo activa (o la ficha de la app si no existe).
    Function("abrirAjuste") {
      val c = contexto ?: return@Function false
      val paquete = Uri.parse("package:${c.packageName}")
      val intento = if (Build.VERSION.SDK_INT >= 34) {
        Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, paquete)
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, paquete)
      }
      intento.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        c.startActivity(intento)
        true
      } catch (e: Exception) {
        try {
          c.startActivity(
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, paquete).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
          )
          true
        } catch (e2: Exception) {
          false
        }
      }
    }

    // El aviso de la oferta, con intent de pantalla completa. Suena con el canal (el de ofertas).
    Function("mostrar") { id: String, titulo: String, cuerpo: String, segundos: Int, canal: String ->
      val c = contexto ?: return@Function false
      if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) return@Function false
      val abrir = c.packageManager.getLaunchIntentForPackage(c.packageName)
        ?: return@Function false
      abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      abrir.putExtra(EstadoBloqueo.EXTRA, id)
      val pendiente = PendingIntent.getActivity(
        c,
        id.hashCode(),
        abrir,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      // Con varios avisos sueltos en la bandeja, Android los junta en un grupo y los silencia, y así
      // no abre la pantalla completa (visto en el emulador con Android 16, 21 dic 2026). Por eso la
      // oferta va en su propio grupo y antes se quitan los avisos de ofertas viejas del mismo canal.
      val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        try {
          nm.activeNotifications
            .filter { it.notification.channelId == canal && !(it.tag == EstadoBloqueo.TAG && it.id == id.hashCode()) }
            .forEach { nm.cancel(it.tag, it.id) }
        } catch (e: Exception) {
          // sin acceso a la bandeja: se sigue con el aviso
        }
      }
      var icono = c.resources.getIdentifier("notification_icon", "drawable", c.packageName)
      if (icono == 0) icono = c.applicationInfo.icon
      val aviso = NotificationCompat.Builder(c, canal)
        .setSmallIcon(icono)
        .setContentTitle(titulo)
        .setContentText(cuerpo)
        .setStyle(NotificationCompat.BigTextStyle().bigText(cuerpo))
        .setCategory(NotificationCompat.CATEGORY_CALL)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setContentIntent(pendiente)
        .setFullScreenIntent(pendiente, true)
        .setGroup("${EstadoBloqueo.TAG}-$id")
        .setAutoCancel(true)
        .setTimeoutAfter(segundos.coerceIn(5, 600) * 1000L)
        .build()
      try {
        NotificationManagerCompat.from(c).notify(EstadoBloqueo.TAG, id.hashCode(), aviso)
        true
      } catch (e: SecurityException) {
        false
      }
    }

    // Quita el aviso de una oferta (o de todas) cuando ya no sirve.
    Function("quitar") { id: String? ->
      val c = contexto ?: return@Function null
      val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (id != null) {
        nm.cancel(EstadoBloqueo.TAG, id.hashCode())
      } else {
        nm.activeNotifications.filter { it.tag == EstadoBloqueo.TAG }.forEach { nm.cancel(it.tag, it.id) }
      }
      null
    }

    // C-OFERTA-CON-VOLUMEN-EN-CERO (27 dic 2026): la alarma propia sale por el volumen multimedia y el
    // aviso por el de notificaciones. Los dos, de 0 a 1; solo se leen, nunca se suben.
    Function("volumenes") {
      val am = contexto?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        ?: return@Function null
      fun parte(canal: Int): Double {
        if (am.isStreamMute(canal)) return 0.0
        return am.getStreamVolume(canal).toDouble() / am.getStreamMaxVolume(canal).coerceAtLeast(1)
      }
      mapOf(
        "multimedia" to parte(AudioManager.STREAM_MUSIC),
        "avisos" to parte(AudioManager.STREAM_NOTIFICATION),
      )
    }

    // ¿El aviso de ESTA oferta sigue puesto?
    Function("avisoPuesto") { id: String ->
      val c = contexto ?: return@Function false
      val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.activeNotifications.any { it.tag == EstadoBloqueo.TAG && it.id == id.hashCode() }
    }

    // ¿Driver está abierto ahora mismo encima del bloqueo por una oferta?
    Function("sobreBloqueo") { EstadoBloqueo.sobreBloqueo }

    // ¿El teléfono está bloqueado?
    Function("bloqueado") {
      val c = contexto ?: return@Function false
      (c.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked
    }

    // Deja de estar encima del bloqueo (rechazó, venció o la tomó otro): vuelve el bloqueo.
    Function("soltar") {
      if (!EstadoBloqueo.desbloqueando) EstadoBloqueo.actividad?.get()?.let { EstadoBloqueo.soltar(it) }
      null
    }

    // C-CAMILA-ANDROID-SIN-PERMISO (27 dic 2026): mientras el chat de ayuda está abierto, el teclado no
    // sube la ventana; al salir vuelve ADJUST_PAN, el modo de app.json. No toca nada de la oferta.
    Function("ventanaQuietaConTeclado") { quieta: Boolean ->
      val a = appContext.currentActivity ?: return@Function false
      @Suppress("DEPRECATION")
      val ajuste = if (quieta) {
        WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
      } else {
        WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN
      }
      a.runOnUiThread { a.window.setSoftInputMode(ajuste) }
      true
    }

    // C-SERVICIO-NO-TUMBA (28 dic 2026): ¿vive el servicio de ubicación en ESTE proceso, y si no, por qué
    // lo negó Android? Lo deja escrito el servicio (scripts/parches/expoServicioNoTumba.cjs). Solo se lee.
    Function("servicioUbicacion") {
      val prefs = contexto?.getSharedPreferences("divoox.servicio-ubicacion", Context.MODE_PRIVATE)
        ?: return@Function null
      if (!prefs.contains("en")) return@Function null
      val deEsteProceso = prefs.getInt("pid", -1) == android.os.Process.myPid()
      mapOf(
        // C-SERVICIO-REVIVE: además de la nota, lo que dice Android ahora mismo.
        "vivo" to (deEsteProceso && prefs.getBoolean("vivo", false) && enPrimerPlano() != false),
        "motivo" to prefs.getString("motivo", null),
        "detalle" to prefs.getString("detalle", null),
        "en" to prefs.getLong("en", 0L).toDouble(),
        "levantadoPor" to prefs.getString("levantadoPor", null),
        "levantadoEn" to prefs.getLong("levantadoEn", 0L).toDouble(),
      )
    }

    // C-SERVICIO-REVIVE (28 dic 2026): ¿el servicio de ubicación está en primer plano AHORA? Lo dice
    // Android, no una nota. null = no se pudo saber.
    Function("servicioEnPrimerPlano") { enPrimerPlano() }

    // C-SERVICIO-REVIVE (28 dic 2026): la batería de Driver en «Restringida». No es lo mismo que
    // «optimizada»: así Android le quita el primer plano al servicio. null = no se pudo saber.
    Function("bateriaRestringida") {
      val c = contexto ?: return@Function null
      try {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
          (c.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).isBackgroundRestricted
      } catch (e: RuntimeException) {
        android.util.Log.w("OfertaBloqueo", "no se pudo mirar la batería", e)
        null
      }
    }

    // C-SERVICIO-REVIVE (28 dic 2026): levanta el servicio de ubicación si está muerto. Nunca toca uno
    // vivo. Lo hace el parche de expo-location (scripts/parches/expoServicioRevive.cjs).
    Function("levantarServicioUbicacion") { causa: String ->
      val c = contexto ?: return@Function null
      try {
        servicioDeUbicacion()
          .getMethod("divooxLevantar", Context::class.java, String::class.java)
          .invoke(null, c, causa) as? String
      } catch (e: Exception) {
        android.util.Log.w("OfertaBloqueo", "no se pudo levantar el servicio de ubicación", e)
        null
      }
    }

    // Aceptó: pide desbloquear para seguir con el viaje; al desbloquear se suelta.
    Function("pedirDesbloqueo") {
      val a = EstadoBloqueo.actividad?.get() ?: return@Function false
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val km = a.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        if (!km.isKeyguardLocked) return@Function true
        EstadoBloqueo.desbloqueando = true
        a.runOnUiThread {
          km.requestDismissKeyguard(
            a,
            object : KeyguardManager.KeyguardDismissCallback() {
              override fun onDismissSucceeded() {
                EstadoBloqueo.desbloqueando = false
                EstadoBloqueo.soltar(a)
              }

              override fun onDismissCancelled() {
                EstadoBloqueo.desbloqueando = false
              }

              override fun onDismissError() {
                EstadoBloqueo.desbloqueando = false
              }
            },
          )
        }
        true
      } else {
        false
      }
    }
  }
}
