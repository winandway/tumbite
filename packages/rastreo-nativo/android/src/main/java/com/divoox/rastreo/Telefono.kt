package com.divoox.rastreo

import android.Manifest
import android.app.ActivityManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager

/**
 * C-BITACORA-CORTES: cómo está el teléfono y por qué murió el proceso la última vez, leído de Android en
 * el momento. Solo lee: no arranca nada, no pide ningún permiso y sirve con cualquiera de los dos
 * motores de rastreo. Sin ubicación ni datos de la persona. Lo que no se puede leer, falta.
 *
 * Aquí vive también la ÚNICA forma de saber si un servicio está en primer plano: preguntárselo a
 * Android. Nadie guarda una marca propia «ya estoy en primer plano»: el sistema puede quitarlo sin
 * avisar (batería de la app «Restringida») y la marca seguiría diciendo que sí.
 */
object Telefono {
  /** Los servicios de esta app que Android tiene corriendo: nombre de clase → ¿en primer plano? */
  @Suppress("DEPRECATION")
  fun serviciosPropios(ctx: Context): Map<String, Boolean> = try {
    val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    am.getRunningServices(Int.MAX_VALUE)
      .filter { it.service.packageName == ctx.packageName }
      .associate { it.service.className to it.foreground }
  } catch (e: RuntimeException) {
    emptyMap()
  }

  /** ¿Android tiene ESE servicio en primer plano ahora mismo? Estado real, no una marca. */
  fun enPrimerPlano(ctx: Context, clase: Class<*>): Boolean = serviciosPropios(ctx)[clase.name] == true

  private fun <T> leer(f: () -> T?): T? = try {
    f()
  } catch (e: RuntimeException) {
    null
  }

  fun estado(ctx: Context): Map<String, Any?> {
    val app = ctx.applicationContext
    val pm = leer { app.getSystemService(Context.POWER_SERVICE) as PowerManager }
    val am = leer { app.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager }
    val bm = leer { app.getSystemService(Context.BATTERY_SERVICE) as BatteryManager }
    val servicios = serviciosPropios(app)
    val m = HashMap<String, Any?>()
    fun pon(clave: String, valor: Any?) { if (valor != null) m[clave] = valor }
    pon("pantalla", leer { pm?.isInteractive })
    pon("reposo", leer { pm?.isDeviceIdleMode })
    if (Build.VERSION.SDK_INT >= 33) pon("reposoLigero", leer { pm?.isDeviceLightIdleMode })
    pon("ahorro", leer { pm?.isPowerSaveMode })
    pon("exenta", leer { pm?.isIgnoringBatteryOptimizations(app.packageName) })
    pon("cargando", leer { bm?.isCharging })
    pon("bateria", leer { bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)?.takeIf { it in 0..100 } })
    if (Build.VERSION.SDK_INT >= 28) {
      // «Restringida» en los ajustes de batería de la app: distinto de «optimizada».
      pon("restringida", leer { am?.isBackgroundRestricted })
      pon("grupoUso", leer { (app.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager).appStandbyBucket })
    }
    // C-MODO-DESPIERTO: el grupo del experimento. Queda dicho hasta la próxima conexión.
    pon("prueba", ServicioRastreo.grupoPrueba)
    // C-BURBUJA-DRIVER: a la vista, oculta, sin permiso o en el grupo de comparación.
    pon("burbuja", ServicioRastreo.burbuja)
    pon("red", leer { red(app) })
    pon(
      "permisoFondo",
      leer {
        if (Build.VERSION.SDK_INT < 29) true
        else app.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED
      },
    )
    // Algún servicio de la app corriendo, y si Android lo tiene de verdad en primer plano.
    m["servicio"] = servicios.isNotEmpty()
    if (servicios.isNotEmpty()) m["primerPlano"] = servicios.values.any { it }
    return m
  }

  /** Marca y modelo del aparato (no de la persona). */
  fun aparato(): Map<String, Any?> = mapOf("marca" to Build.BRAND, "modelo" to Build.MODEL)

  private fun red(ctx: Context): String {
    val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val caps = cm.getNetworkCapabilities(cm.activeNetwork ?: return "ninguna") ?: return "ninguna"
    return when {
      caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
      caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "datos"
      else -> "otra"
    }
  }

  /** C-RESCATE-GPS: ¿Android comprobó que esta red llega a internet? null = no hay red que mirar. */
  fun redValidada(ctx: Context): Boolean? = leer {
    val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    cm.getNetworkCapabilities(cm.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
  }

  /** ¿Driver está al frente ahora mismo, según Android? Con duda, no. */
  fun appAlFrente(): Boolean = try {
    val estado = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(estado)
    estado.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  } catch (e: RuntimeException) {
    false
  }

  /** ¿Tiene la ubicación «todo el tiempo»? Sin ella Android no deja pasar a primer plano desde atrás. */
  fun ubicacionTodoElTiempo(ctx: Context): Boolean = try {
    Build.VERSION.SDK_INT < 29 ||
      ctx.applicationContext.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) ==
      PackageManager.PERMISSION_GRANTED
  } catch (e: RuntimeException) {
    false
  }

  /**
   * La última muerte del proceso según Android (11 o más): SOLO la razón (de una lista cerrada), la
   * importancia y la hora. La descripción de Android es texto libre y puede nombrar otra app, y el código
   * de salida no hace falta: ninguno de los dos se lee, así que no pueden salir de aquí. null si no hay.
   */
  fun ultimaMuerte(ctx: Context): Map<String, Any?>? {
    if (Build.VERSION.SDK_INT < 30) return null
    return leer {
      val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val info = am.getHistoricalProcessExitReasons(null, 0, 1).firstOrNull() ?: return@leer null
      mapOf(
        "razon" to razon(info.reason),
        "importancia" to info.importance,
        "en" to info.timestamp.toDouble(),
      )
    }
  }

  /** Los nombres de `ApplicationExitInfo.REASON_*`. */
  private fun razon(codigo: Int): String = when (codigo) {
    1 -> "exit_self"
    2 -> "signaled"
    3 -> "low_memory"
    4 -> "crash"
    5 -> "crash_native"
    6 -> "anr"
    7 -> "initialization_failure"
    8 -> "permission_change"
    9 -> "excessive_resource_usage"
    10 -> "user_requested"
    11 -> "user_stopped"
    12 -> "dependency_died"
    13 -> "other"
    14 -> "freezer"
    15 -> "package_state_change"
    16 -> "package_updated"
    else -> "desconocida_$codigo"
  }
}
