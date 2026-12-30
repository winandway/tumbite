package com.divoox.rastreo

import android.content.Context

/**
 * C-RASTREO-NATIVO: el aviso de prioridad alta del servidor levanta el servicio por vía NATIVA, dentro de
 * la ventana que Android da a ese aviso (hoy va a JavaScript y no levanta nada). Antes de arrancar
 * comprueba que la prioridad no llegó degradada: un aviso degradado no trae esa ventana.
 *
 * No depende de Firebase: quien recibe el aviso le pasa lo que hace falta. ESQUELETO: nadie lo llama
 * todavía. Paso 4 del plano: conectarlo al servicio de avisos y que el aviso muestre una notificación.
 */
object DespertarFcm {
  /** El mismo valor que `RemoteMessage.PRIORITY_HIGH`. */
  const val PRIORIDAD_ALTA = 1

  /** Devuelve lo que contestó el arranque, o por qué no se intentó. */
  fun alLlegar(ctx: Context, prioridad: Int, prioridadOriginal: Int): String {
    if (!Sesion.debeRastrear(ctx)) return "sin_sesion"
    if (ServicioRastreo.vivo()) return "vivo"
    if (prioridad != PRIORIDAD_ALTA) {
      Bitacora.anotar(Bitacora.AVISO_DEGRADADO, "llegó $prioridad, salió $prioridadOriginal")
      return "degradado"
    }
    return ServicioRastreo.arrancar(ctx, "aviso")
  }
}
