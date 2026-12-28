package com.divoox.rastreo

import android.content.Context

/**
 * C-RASTREO-NATIVO: los vigilantes que levantan el servicio cuando debería estar y no está.
 *
 *  1. Trabajo periódico cada 15 minutos (el mínimo de Android).
 *  2. Alarma INEXACTA al quitar Driver de las recientes. Nunca alarmas exactas: piden un permiso nuevo.
 *  3. Auto-revisión: «debería estar rastreando y no lo estoy».
 *
 * ESQUELETO: solo el contrato; no programa nada. Paso 4 del plano.
 */
object Vigia {
  @Suppress("UNUSED_PARAMETER")
  fun programar(ctx: Context) = Unit

  /** Desconectarse cancela los tres. */
  @Suppress("UNUSED_PARAMETER")
  fun cancelar(ctx: Context) = Unit

  @Suppress("UNUSED_PARAMETER")
  fun alQuitarDeRecientes(ctx: Context) {
    Bitacora.anotar(Bitacora.QUITADA_DE_RECIENTES)
  }

  /** true = está como debe. false = debería rastrear y no lo hace (y se pidió levantarlo). */
  fun revisar(ctx: Context): Boolean {
    if (!Sesion.debeRastrear(ctx)) return true
    if (ServicioRastreo.vivo()) return true
    ServicioRastreo.arrancar(ctx, "vigia")
    return false
  }
}
