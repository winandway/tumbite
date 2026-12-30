package com.divoox.rastreo

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * C-RASTREO-NATIVO: al encender el teléfono o actualizar Driver, si el conductor estaba en línea CON ESTE
 * MOTOR, sale el aviso «Toca para seguir recibiendo viajes». NO levanta el servicio desde atrás: tocar el
 * aviso abre Driver, y Driver rearma el rastreo al abrirse.
 *
 * Un solo receptor actúa. El paquete trae otro, el del motor de siempre, que solo actúa si su tarea de
 * ubicación sigue registrada. Este solo actúa si el motor nativo está encendido, tiene sesión y esa tarea
 * NO está registrada. Nunca los dos, nunca dos avisos. Con el motor apagado o sin sesión no hace nada.
 */
class ArranqueReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action !in ACCIONES) return
    try {
      if (!Sesion.debeRastrear(context)) return
      if (mandaElMotorDeSiempre(context)) {
        Bitacora.anotar(Bitacora.ENCENDIDO_OMITIDO, "manda el motor de siempre")
        return
      }
      Bitacora.anotar(Bitacora.TELEFONO_ENCENDIDO, intent.action)
      Sesion.pedirReanudar(context, true)
      Avisos.abreDriver(context)
    } catch (e: RuntimeException) {
      // Un receptor que lanza tumba el proceso: aquí no pasa.
      Bitacora.anotar(Bitacora.ENCENDIDO_OMITIDO, "${e.javaClass.simpleName}: ${e.message}")
    }
  }

  /** ¿Sigue registrada la tarea de ubicación del motor de siempre? Entonces actúa su receptor, no este. */
  private fun mandaElMotorDeSiempre(ctx: Context): Boolean {
    val tareas = ctx.applicationContext.getSharedPreferences(TAREAS_DE_EXPO, Context.MODE_PRIVATE)
    return tareas.all.values.any { (it as? String)?.contains("\"" + TAREA_DE_SIEMPRE + "\"") == true }
  }

  companion object {
    /** Donde expo-task-manager guarda sus tareas, y el nombre de la tarea de ubicación de Driver. */
    const val TAREAS_DE_EXPO = "TaskManagerModule"
    const val TAREA_DE_SIEMPRE = "tumbite-ubicacion-fondo"

    val ACCIONES = setOf(
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED,
      "android.intent.action.QUICKBOOT_POWERON",
      "com.htc.intent.action.QUICKBOOT_POWERON",
    )
  }
}
