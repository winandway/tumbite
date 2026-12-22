package expo.modules.ofertabloqueo

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.BasePackage
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.lang.ref.WeakReference

/**
 * C-OFERTA-SOBRE-BLOQUEO: si Driver se abre (o vuelve) desde el aviso de una oferta, la actividad
 * se muestra encima del bloqueo y enciende la pantalla. Cualquier otra apertura no.
 */
class OfertaBloqueoPackage : BasePackage() {
  override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> {
    return listOf(object : ReactActivityLifecycleListener {
      override fun onCreate(activity: Activity?, savedInstanceState: Bundle?) {
        if (activity == null) return
        EstadoBloqueo.actividad = WeakReference(activity)
        if (activity.intent?.getStringExtra(EstadoBloqueo.EXTRA) != null) EstadoBloqueo.aplicar(activity)
      }

      override fun onResume(activity: Activity?) {
        if (activity != null) EstadoBloqueo.actividad = WeakReference(activity)
      }

      override fun onNewIntent(intent: Intent?): Boolean {
        if (intent?.getStringExtra(EstadoBloqueo.EXTRA) != null) {
          EstadoBloqueo.actividad?.get()?.let { EstadoBloqueo.aplicar(it) }
        }
        return false
      }
    })
  }
}
