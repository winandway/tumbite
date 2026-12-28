package com.divoox.rastreo

import android.content.Context
import android.content.pm.PackageManager

/**
 * C-RASTREO-NATIVO: el interruptor del motor nativo. SALE APAGADO: el motor de fábrica de Driver sigue
 * siendo el de siempre (expo-location). Mientras esto devuelva false, nada de este módulo arranca.
 *
 * Solo lo enciende una marca en el manifiesto de la APP, y esa marca solo la pone la copia de pruebas
 * (`plugins/rastreo-nativo-pruebas.js`, que `apps/repartidor/app.config.js` aplica únicamente con el perfil
 * «pruebas»). El paquete de la tienda no la lleva: ahí esto es siempre false, y una prueba lo exige.
 *
 * Paso 5 del plano: lo dirá el servidor (apagado, por ciudades o todos). Nunca corren los dos motores a
 * la vez.
 */
object Motor {
  const val MARCA = "com.divoox.rastreo.MOTOR"
  const val SOLO_PRUEBAS = "pruebas"

  @Volatile
  private var leido: Boolean? = null

  fun encendido(ctx: Context): Boolean {
    leido?.let { return it }
    val marca = try {
      ctx.packageManager
        .getApplicationInfo(ctx.packageName, PackageManager.GET_META_DATA)
        .metaData
        ?.getString(MARCA)
    } catch (e: Exception) {
      null
    }
    return (marca == SOLO_PRUEBAS).also { leido = it }
  }
}
