package com.divoox.rastreo

import android.content.Context
import android.os.Bundle
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

/**
 * C-RASTREO-NATIVO: el puente tal como lo ve JavaScript (`packages/rastreo-nativo/index.ts`). Solo traduce:
 * toda la lógica está en `Puente`. El evento «punto» es una copia de cada lectura para pintar el mapa.
 */
class PuenteModule : Module() {
  private val contexto: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("RastreoNativo")

    Events("punto", "viajePerdido")

    OnCreate {
      val modulo = WeakReference(this@PuenteModule)
      Puente.alPunto = { l ->
        val cuerpo = Bundle().apply {
          putDouble("lat", l.lat)
          putDouble("lng", l.lng)
          if (l.precisionM != null) putDouble("precision", l.precisionM)
          putBoolean("simulada", l.simulada)
          putDouble("leidaEn", l.leidaEn.toDouble())
        }
        modulo.get()?.sendEvent("punto", cuerpo)
      }
      Puente.alViajePerdido = { viaje ->
        modulo.get()?.sendEvent("viajePerdido", Bundle().apply { putString("viajeId", viaje) })
      }
    }

    OnDestroy {
      Puente.alPunto = null
      Puente.alViajePerdido = null
    }

    Function("iniciar") { causa: String ->
      val c = contexto ?: return@Function Puente.APAGADO
      Puente.iniciar(c, causa)
    }

    Function("prepararRelevo") { lat: Double, lng: Double, precision: Double, leidaEn: Double, confirmadaEn: Double ->
      val c = contexto ?: return@Function false
      Puente.prepararRelevo(c, lat, lng, precision, leidaEn, confirmadaEn)
    }

    AsyncFunction("solicitarUbicacionAhora") {
      val c = contexto ?: return@AsyncFunction false
      Puente.solicitarUbicacionAhora(c)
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

    Function("elegirMotor") { si: Boolean ->
      val c = contexto ?: return@Function false
      Puente.elegirMotor(c, si)
    }

    Function("anotarParadaDeSiempre") { motivo: String ->
      Puente.anotarParadaDeSiempre(motivo)
    }

    Function("pedirExencionBateria") {
      val c = contexto ?: return@Function Bateria.SIN_CUADRO
      Puente.pedirExencionBateria(c)
    }

    // C-BURBUJA-DRIVER
    Function("burbuja") { Puente.burbuja() }

    Function("pedirPermisoBurbuja") {
      val c = contexto ?: return@Function false
      Puente.pedirPermisoBurbuja(c)
    }

    Function("ofertaEnBurbuja") { Puente.ofertaEnBurbuja() }

    // C-BITACORA-CORTES: solo leen. Sirven con cualquiera de los dos motores, también con este apagado.
    Function("telefono") {
      val c = contexto ?: return@Function null
      Telefono.estado(c)
    }

    Function("aparato") { Telefono.aparato() }

    Function("ultimaMuerte") {
      val c = contexto ?: return@Function null
      Telefono.ultimaMuerte(c)
    }
  }
}
