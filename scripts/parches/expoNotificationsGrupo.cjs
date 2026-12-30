// C-AVISO-CON-GRUPO (27 dic 2026) — todos los países · Android, Divoox y Driver.
//
// La primera edición de Android 16 agrupa por su cuenta los avisos sueltos de una app y calla el nuevo
// ANTES de decidir si suena (NotificationManagerService.addAutogroupKeyLocked, motivo 2048). Bastaba un
// aviso en la bandeja para que la llamada o la oferta siguiente llegara muda. Un aviso con grupo propio
// no entra ahí. Expo Push y Firebase no tienen ningún campo de grupo: solo lo puede poner la app.
//
// Parche propio a expo-notifications (licencia MIT), solo desde Android 16:
//
//  1. ExpoFirebaseMessagingService: con la app detrás o cerrada, el aviso lo pintaba Firebase sin grupo.
//     Ahora lo arma el MISMO constructor de Firebase (canal, etiqueta, ícono, color y lo que abre al
//     tocarlo salen idénticos), se le pone su grupo y se publica. Después Firebase sigue su camino (no
//     repetir mensajes, acuse, métricas) con su propia marca «gcm.n.noui», que le dice que no pinte otro.
//     Si algo falla antes de publicarlo, no se marca nada y lo pinta Firebase, como siempre.
//  2. ExpoNotificationBuilder: los avisos que pone la propia app (el timbre con la app abierta, el
//     respaldo de la oferta, el recordatorio de iniciar) también llevan su grupo.
//
// El grupo es uno por aviso y sale de su etiqueta: así «Llamada perdida» sigue reemplazando a la que
// suena, dentro del mismo grupo.
//
// Expo trae la librería ya compilada: solo entra en la app que la compila desde su código
// (`buildFromSource` en su package.json). Merchant no la enciende todavía.
const fs = require('node:fs');
const path = require('node:path');
const { aplicarA } = require('./expoLocationRastreo.cjs');

const MARCA_GRUPO = 'DIVOOX-AVISO-CON-GRUPO';
const BASE = 'android/src/main/java/expo/modules/notifications';
const RUTA_SERVICIO = `${BASE}/service/ExpoFirebaseMessagingService.kt`;
const RUTA_CONSTRUCTOR = `${BASE}/notifications/presentation/builders/ExpoNotificationBuilder.kt`;

const CAMBIOS_SERVICIO = [
  {
    ancla: `import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage`,
    nuevo: `import android.app.ActivityManager
import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.util.Log
import com.google.firebase.messaging.CommonNotificationBuilder
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.NotificationParams
import com.google.firebase.messaging.RemoteMessage`,
  },
  {
    ancla: `  override fun onDeletedMessages() = firebaseMessagingDelegate.onDeletedMessages()
}`,
    nuevo: `  override fun onDeletedMessages() = firebaseMessagingDelegate.onDeletedMessages()

  // ${MARCA_GRUPO}: el aviso sale con grupo propio; si no se puede, lo pinta Firebase como siempre.
  override fun handleIntent(intent: Intent) {
    val pintado = try {
      divooxPintarConGrupo(intent)
    } catch (e: Throwable) {
      Log.w("expo-notifications", "${MARCA_GRUPO}: lo pinta Firebase", e)
      false
    }
    // Ya está en la bandeja: Firebase hace lo suyo sin pintar otro.
    if (pintado) intent.putExtra("gcm.n.noui", "1")
    super.handleIntent(intent)
  }

  /** Publica el aviso con su grupo. false = no se publicó nada y le toca a Firebase. */
  private fun divooxPintarConGrupo(intent: Intent): Boolean {
    if (Build.VERSION.SDK_INT < 36) return false
    if (intent.action != "com.google.android.c2dm.intent.RECEIVE") return false
    val clase = intent.getStringExtra("message_type")
    if (clase != null && clase != "gcm") return false
    val datos = intent.extras ?: return false
    if (!NotificationParams.isNotification(datos)) return false
    val params = NotificationParams(datos)
    // Con foto, Firebase la descarga: ese camino no se toca.
    if (params.getBoolean("gcm.n.noui") || params.hasImage()) return false
    if (divooxAppDelante()) return false
    val mensaje = datos.getString("google.message_id") ?: return false
    synchronized(divooxPintados) {
      // El mismo mensaje entregado dos veces: ya está puesto, nadie lo pinta de nuevo.
      if (divooxPintados.contains(mensaje)) return true
      val meta = packageManager.getApplicationInfo(packageName, PackageManager.GET_META_DATA).metaData
        ?: Bundle.EMPTY
      val canal = CommonNotificationBuilder.getOrCreateChannel(this, params.notificationChannelId, meta)
      val aviso = CommonNotificationBuilder.createNotificationInfo(this, this, params, canal, meta)
      val armado = aviso.notificationBuilder
        .setGroup("divoox-aviso-" + (aviso.tag ?: aviso.id.toString()))
        .build()
      (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
        .notify(aviso.tag, aviso.id, armado)
      // Desde aquí está publicado: nada más puede fallar.
      if (divooxPintados.size >= 20) divooxPintados.removeFirst()
      divooxPintados.addLast(mensaje)
    }
    return true
  }

  /** La misma regla de Firebase (DisplayNotification.isAppForeground): a la vista y sin bloqueo. */
  private fun divooxAppDelante(): Boolean {
    val bloqueo = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    if (bloqueo.inKeyguardRestrictedInputMode()) return false
    val procesos = (getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).runningAppProcesses
    return procesos?.firstOrNull { it.pid == Process.myPid() }?.importance ==
      ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }

  companion object {
    private val divooxPintados = ArrayDeque<String>()
  }
}`,
  },
];

const CAMBIOS_CONSTRUCTOR = [
  {
    ancla: `      builder.setLargeIcon(largeIcon)
    }
    return builder.build()`,
    nuevo: `      builder.setLargeIcon(largeIcon)
    }
    // ${MARCA_GRUPO}: grupo propio también para el aviso que pone la app.
    if (Build.VERSION.SDK_INT >= 36) {
      builder.setGroup("divoox-aviso-" + notification.notificationRequest.identifier)
    }
    return builder.build()`,
  },
];

/** Aplica el parche. Devuelve las carpetas tocadas. Lanza si no se puede aplicar. */
function aplicarParcheGrupo(raiz) {
  const carpetas = [
    'node_modules/expo-notifications',
    'apps/cliente/node_modules/expo-notifications',
    'apps/repartidor/node_modules/expo-notifications',
  ]
    .map((c) => path.join(raiz, c))
    .filter((c) => fs.existsSync(path.join(c, RUTA_SERVICIO)));
  if (!carpetas.length)
    throw new Error(`${MARCA_GRUPO}: no se encontró expo-notifications en ${raiz}`);
  return carpetas.filter((c) => {
    const a = aplicarA(
      path.join(c, RUTA_SERVICIO),
      CAMBIOS_SERVICIO,
      MARCA_GRUPO,
      'expo-notifications',
    );
    const b = aplicarA(
      path.join(c, RUTA_CONSTRUCTOR),
      CAMBIOS_CONSTRUCTOR,
      MARCA_GRUPO,
      'expo-notifications',
    );
    return a || b;
  });
}

module.exports = {
  MARCA_GRUPO,
  RUTA_SERVICIO,
  RUTA_CONSTRUCTOR,
  CAMBIOS_SERVICIO,
  CAMBIOS_CONSTRUCTOR,
  aplicarParcheGrupo,
};
