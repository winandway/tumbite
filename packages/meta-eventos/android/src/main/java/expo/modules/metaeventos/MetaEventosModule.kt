package expo.modules.metaeventos

import android.os.Bundle
import android.util.Log
import com.facebook.FacebookSdk
import com.facebook.appevents.AppEventsLogger
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.math.BigDecimal
import java.util.Currency

/**
 * C-META-MEDICION (30 nov 2026): los eventos de la app para el Administrador de eventos de Meta.
 * El SDK arranca solo (su proveedor de inicio) con el ID de la app y el token de cliente que pone el
 * plugin plugins/meta-sdk-android.js; la instalación y cada apertura las cuenta él mismo
 * (AutoLogAppEventsEnabled). Aquí solo los eventos con nombre: registro, viaje pedido, compra…
 */
class MetaEventosModule : Module() {
  private val logger: AppEventsLogger by lazy {
    AppEventsLogger.newLogger(appContext.reactContext ?: throw Exceptions.ReactContextLost())
  }

  private fun seguro(f: () -> Unit) {
    try {
      if (FacebookSdk.isInitialized()) f()
    } catch (e: Exception) {
      Log.w("MetaEventos", "no se pudo medir: ${e.message}")
    }
  }

  private fun bundleDe(params: Map<String, Any?>?): Bundle {
    val b = Bundle()
    params?.forEach { (k, v) ->
      when (v) {
        is String -> b.putString(k, v)
        is Int -> b.putInt(k, v)
        is Double -> b.putDouble(k, v)
        is Number -> b.putDouble(k, v.toDouble())
        is Boolean -> b.putString(k, v.toString())
        else -> {}
      }
    }
    return b
  }

  override fun definition() = ModuleDefinition {
    Name("MetaEventos")

    // Sin token de cliente (compilación sin META_CLIENT_TOKEN) el SDK no arranca: nada se mide y
    // nada falla. Medir nunca tumba la app.
    Function("evento") { nombre: String, params: Map<String, Any?>? ->
      seguro { logger.logEvent(nombre, bundleDe(params)) }
    }

    Function("compra") { monto: Double, moneda: String, params: Map<String, Any?>? ->
      seguro {
        logger.logPurchase(BigDecimal.valueOf(monto), Currency.getInstance(moneda), bundleDe(params))
      }
    }
  }
}
