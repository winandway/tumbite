package com.divoox.rastreo

import android.content.Context
import android.content.pm.PackageManager

/**
 * C-RASTREO-NATIVO: quién usa el motor nativo. Dos llaves, y hacen falta las dos:
 *
 *  1. LA DE COMPILACIÓN: una marca en el manifiesto de la APP, que pone el interruptor de compilación
 *     (`plugins/rastreo-nativo-android.js`) junto con el servicio y los receptores. Sin la marca, el motor
 *     no está en el paquete: esto contesta siempre que no y nada de este módulo arranca.
 *  2. LA DEL SERVIDOR: con la marca «servidor», solo lo usa el conductor que el servidor eligió
 *     (`elegir`, que JavaScript llama al conectarse o al abrir Driver). SALE SIN ELEGIR. Con la marca
 *     «pruebas» (la copia de pruebas) lo usa siempre.
 *
 * Nunca corren los dos motores a la vez: quien enciende este apaga antes el de siempre, y al revés.
 */
object Motor {
  const val MARCA = "com.divoox.rastreo.MOTOR"
  const val MARCA_CUADRO = "com.divoox.rastreo.CUADRO_BATERIA"
  const val SOLO_PRUEBAS = "pruebas"
  const val POR_SERVIDOR = "servidor"
  private const val ARCHIVO = "divoox.rastreo-motor"
  private const val ELEGIDO = "elegido"
  private const val SIN_MARCA = ""

  @Volatile
  private var marcaLeida: String? = null

  @Volatile
  private var elegidoLeido: Boolean? = null

  private fun dato(ctx: Context, nombre: String): String? = try {
    ctx.packageManager
      .getApplicationInfo(ctx.packageName, PackageManager.GET_META_DATA)
      .metaData
      ?.getString(nombre)
  } catch (e: Exception) {
    null
  }

  private fun marca(ctx: Context): String =
    marcaLeida ?: (dato(ctx, MARCA) ?: SIN_MARCA).also { marcaLeida = it }

  private fun archivo(ctx: Context) =
    ctx.applicationContext.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)

  private fun elegido(ctx: Context): Boolean =
    elegidoLeido ?: archivo(ctx).getBoolean(ELEGIDO, false).also { elegidoLeido = it }

  /** ¿El motor está en este paquete? (la llave de compilación) */
  fun presente(ctx: Context): Boolean = marca(ctx) == SOLO_PRUEBAS || marca(ctx) == POR_SERVIDOR

  /** ¿Lo usa este conductor? Las dos llaves. */
  fun encendido(ctx: Context): Boolean = when (marca(ctx)) {
    SOLO_PRUEBAS -> true
    POR_SERVIDOR -> elegido(ctx)
    else -> false
  }

  /** Lo que dijo el servidor para este conductor. Sin el motor en el paquete no guarda nada. */
  fun elegir(ctx: Context, si: Boolean) {
    if (!presente(ctx)) return
    if (elegido(ctx) == si) return
    archivo(ctx).edit().putBoolean(ELEGIDO, si).apply()
    elegidoLeido = si
  }

  /** ¿Este paquete lleva el cuadro directo de exención de batería (y su permiso)? */
  fun conCuadroDeBateria(ctx: Context): Boolean = presente(ctx) && dato(ctx, MARCA_CUADRO) == "si"
}
