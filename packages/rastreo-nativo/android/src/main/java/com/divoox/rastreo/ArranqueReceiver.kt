package com.divoox.rastreo

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * C-RASTREO-NATIVO: al encender el teléfono o actualizar Driver, levanta el SERVICIO (no solo la
 * suscripción) si el conductor estaba en línea. Son momentos en que Android deja arrancar un servicio en
 * primer plano sin abrir la app. Con el motor apagado o sin sesión no hace nada.
 */
class ArranqueReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action !in ACCIONES) return
    if (!Sesion.debeRastrear(context)) return
    Vigia.programar(context)
    ServicioRastreo.arrancar(context, "encendido")
  }

  companion object {
    val ACCIONES = setOf(
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED,
      "android.intent.action.QUICKBOOT_POWERON",
      "com.htc.intent.action.QUICKBOOT_POWERON",
    )
  }
}
