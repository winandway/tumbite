package expo.modules.guardarclave

import android.os.Build
import android.view.autofill.AutofillManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * C-SESION-SOBREVIVE-ACTUALIZACION (21 dic 2026, Richard: «no guarda la contraseña… no es amigable
 * con Android»). Android solo ofrece «¿Guardar contraseña?» cuando la app le dice que el formulario
 * terminó (AutofillManager.commit) o cuando se cierra la pantalla nativa. En React Native la pantalla
 * de entrar es parte de la misma actividad, así que el aviso nunca salía. La app llama `confirmar()`
 * apenas el servidor acepta la clave, como recomienda Android para los formularios de entrada.
 * Nunca tumba la app: sin servicio de autocompletar (o en Android 7) devuelve false.
 */
class GuardarClaveModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GuardarClave")

    Function("confirmar") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@Function false
      val actividad = appContext.currentActivity ?: return@Function false
      val manager = actividad.getSystemService(AutofillManager::class.java) ?: return@Function false
      if (!manager.isEnabled) return@Function false
      actividad.runOnUiThread {
        try {
          manager.commit()
        } catch (e: Exception) {
          android.util.Log.w("GuardarClave", "commit del autocompletar", e)
        }
      }
      true
    }
  }
}
