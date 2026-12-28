package com.divoox.rastreo

import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * C-RASTREO-NATIVO: el puente tal como lo ve JavaScript (`packages/rastreo-nativo/index.ts`). Solo traduce:
 * toda la lógica está en `Puente`. El evento «punto» es una copia de cada lectura para pintar el mapa.
 */
class PuenteModule : Module() {
  private val contexto: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("RastreoNativo")

    Events("punto")

    Function("iniciar") { causa: String ->
      val c = contexto ?: return@Function Puente.APAGADO
      Puente.iniciar(c, causa)
    }

    Function("detener") { motivo: String ->
      val c = contexto ?: return@Function false
      Puente.detener(c, motivo)
    }

    Function("actualizarSesion") { token: String, servidor: String ->
      val c = contexto ?: return@Function false
      Puente.actualizarSesion(c, token, servidor)
    }

    Function("ponerViaje") { viajeId: String?, modo: String ->
      val c = contexto ?: return@Function false
      Puente.ponerViaje(c, viajeId, modo)
    }

    Function("estado") {
      val c = contexto ?: return@Function null
      Puente.estado(c)
    }
  }
}
