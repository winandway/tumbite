package com.divoox.rastreo

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

/**
 * C-RASTREO-NATIVO: el cuadro DIRECTO de exención de batería de Android («¿Permitir que Driver se
 * ejecute siempre en segundo plano?»). Va declarado de frente, con su permiso, y solo existe si la
 * compilación lo lleva (`Motor.conCuadroDeBateria`): hay una variante de compilación sin él, que deja el
 * camino de siempre por la lista de ajustes.
 *
 * Contesta «sin_cuadro» (esta compilación no lo lleva: usa el camino de siempre), «ya» (ya está exenta),
 * «pedido» (se abrió el cuadro) o «negado» (Android no lo abrió: usa el camino de siempre). Nunca lanza.
 */
object Bateria {
  const val SIN_CUADRO = "sin_cuadro"

  fun pedirExencion(ctx: Context): String {
    val app = ctx.applicationContext
    if (!Motor.conCuadroDeBateria(app) || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return SIN_CUADRO
    return try {
      val energia = app.getSystemService(Context.POWER_SERVICE) as PowerManager
      if (energia.isIgnoringBatteryOptimizations(app.packageName)) return "ya"
      val cuadro = Intent(
        Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
        Uri.parse("package:" + app.packageName),
      ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      app.startActivity(cuadro)
      Bitacora.anotar(Bitacora.CUADRO_BATERIA, "pedido")
      "pedido"
    } catch (e: RuntimeException) {
      Bitacora.anotar(Bitacora.CUADRO_BATERIA, "negado · ${e.javaClass.simpleName}")
      "negado"
    }
  }
}
