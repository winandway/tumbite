package com.divoox.rastreo

import android.content.Context
import android.content.pm.PackageManager

/**
 * C-MOTOR-UNICO (30 dic 2026, orden de Richard): el motor nativo es EL motor de Driver en Android, para
 * todos y en la misma versión que revisa Google. No hay interruptor en el servidor ni una copia de
 * pruebas que se porte distinto.
 *
 *  1. La marca del manifiesto dice si el motor está en el paquete (`plugins/rastreo-nativo-android.js`).
 *  2. «Tomado»: Driver lo toma al conectarse o al abrirse, con la app delante y sin viaje en curso
 *     (`elegir`). Hasta ese momento sigue el de siempre: quien recibió la actualización con la app cerrada
 *     no se queda sin rastreo mientras no la abre.
 *
 * Nunca corren los dos motores a la vez: quien enciende este apaga antes el de siempre, y al revés.
 */
object Motor {
  const val MARCA = "com.divoox.rastreo.MOTOR"
  const val MARCA_CUADRO = "com.divoox.rastreo.CUADRO_BATERIA"
  const val INCLUIDO = "si"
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

  /** ¿El motor está en este paquete? */
  fun presente(ctx: Context): Boolean = marca(ctx) == INCLUIDO

  /** ¿Ya lo tomó Driver en este teléfono? */
  fun encendido(ctx: Context): Boolean = presente(ctx) && elegido(ctx)

  /** Driver toma (o suelta) este motor. Sin el motor en el paquete no guarda nada. */
  fun elegir(ctx: Context, si: Boolean) {
    if (!presente(ctx)) return
    if (elegido(ctx) == si) return
    archivo(ctx).edit().putBoolean(ELEGIDO, si).apply()
    elegidoLeido = si
  }

  /** ¿Este paquete lleva el cuadro directo de exención de batería (y su permiso)? */
  fun conCuadroDeBateria(ctx: Context): Boolean = presente(ctx) && dato(ctx, MARCA_CUADRO) == "si"
}
