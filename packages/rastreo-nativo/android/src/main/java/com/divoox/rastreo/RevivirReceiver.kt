package com.divoox.rastreo

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * C-RASTREO-NATIVO: recibe la alarma del vigilante (`Vigia`). No se ofrece a otras apps. Deja dicho que
 * se disparó y, si el conductor sigue en línea y el servicio cayó, pide levantarlo. Si Android no deja
 * (la app va detrás y no tiene exención de batería), el arranque lo anota y sale el aviso para seguir.
 */
class RevivirReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Vigia.ACCION_REVIVIR) return
    try {
      Vigia.alDispararse(context, intent.getStringExtra(Vigia.EXTRA_MOTIVO) ?: "sin_motivo")
    } catch (e: RuntimeException) {
      // Un receptor que lanza tumba el proceso: aquí no pasa.
      Bitacora.anotar(Bitacora.ALARMA_NEGADA, "al dispararse · ${e.javaClass.simpleName}: ${e.message}")
    }
  }
}
