package expo.modules.actualizarplay

import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * C-ACTUALIZAR-OBLIGATORIO (16 dic 2026): la actualización dentro de la app con el flujo INMEDIATO
 * de Google Play (pantalla completa de Play: descarga, instala y reinicia la app). Solo sirve si la
 * app vino de Google Play; si no (instalador directo, cuenta sin la descarga, Play todavía sin la
 * versión), `inmediato()` devuelve false y la app abre la ficha de la tienda como siempre.
 * Nunca tumba la app: cualquier falla responde false.
 */
class ActualizarPlayModule : Module() {
  private val manager: AppUpdateManager? by lazy {
    appContext.reactContext?.let { AppUpdateManagerFactory.create(it) }
  }

  override fun definition() = ModuleDefinition {
    Name("ActualizarPlay")

    // Abre el flujo inmediato si Play ofrece una versión nueva (o si uno ya empezado quedó a medias,
    // como pide Google al volver a la app). true = Play tomó la pantalla.
    AsyncFunction("inmediato") { promise: Promise ->
      val m = manager
      val actividad = appContext.currentActivity
      if (m == null || actividad == null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      try {
        m.appUpdateInfo
          .addOnSuccessListener { info ->
            val disponible = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE ||
              info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
            if (!disponible || !info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
              promise.resolve(false)
              return@addOnSuccessListener
            }
            try {
              m.startUpdateFlow(info, actividad, AppUpdateOptions.defaultOptions(AppUpdateType.IMMEDIATE))
              promise.resolve(true)
            } catch (e: Exception) {
              promise.resolve(false)
            }
          }
          .addOnFailureListener { promise.resolve(false) }
      } catch (e: Exception) {
        promise.resolve(false)
      }
    }
  }
}
