package com.divoox.pruebamotor

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import com.divoox.rastreo.Modo
import com.divoox.rastreo.Sesion
import com.divoox.rastreo.Telefono
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** PRUEBA DE TRANSISTOR: lo que JavaScript necesita del adaptador y de la medida. Solo traduce. */
class PruebaMotorModule : Module() {
  private val c: Context
    get() = requireNotNull(appContext.reactContext).applicationContext

  override fun definition() = ModuleDefinition {
    Name("PruebaMotor")
    Events("viajePerdido")
    OnCreate { Puerta.alPerderViaje = { v -> sendEvent("viajePerdido", Bundle().apply { putString("viajeId", v) }) } }
    OnDestroy { Puerta.alPerderViaje = null }

    Function("puerta") {
      mapOf("puerto" to Puerta.puerto(c), "cabecera" to Puerta.CABECERA, "secreto" to Puerta.secreto(c))
    }

    /** Solo el sitio de pruebas: con otro servidor no se guarda ninguna sesión. */
    Function("guardarSesion") { token: String, servidor: String ->
      if (servidor.trimEnd('/') != Puerta.SERVIDOR) return@Function false
      if (Sesion.leer(c)?.token != token) Puerta.olvidar()
      Sesion.guardar(c, token, Puerta.SERVIDOR)
    }
    /**
     * La copia con nuestro motor: su sesión apunta a la puerta de este teléfono. Va directo a `Sesion`
     * porque el puente, con razón, solo acepta direcciones seguras; de aquí hacia afuera sale con https.
     */
    Function("guardarSesionPropia") { token: String ->
      if (token.isBlank()) false
      else Sesion.guardar(c, token, "http://127.0.0.1:${Puerta.puerto(c)}/paso/${Puerta.secreto(c)}")
    }
    Function("ponerViaje") { viajeId: String?, modo: String -> Sesion.ponerViaje(c, viajeId, Modo.de(modo)) }
    Function("borrarSesion") { motivo: String ->
      Sesion.borrar(c, motivo)
      Puerta.olvidar()
    }
    Function("conectar") { causa: String -> Medida.conectar(c, causa) }
    Function("desconectar") { motivo: String -> Medida.desconectar(c, motivo) }
    Function("anotar") { que: String -> Medida.nota(c, que) }

    Function("estado") {
      val servicios = Telefono.serviciosPropios(c).filterKeys { it.startsWith("com.transistorsoft.") }
      mapOf(
        "vivo" to servicios.values.any { it },
        "conSesion" to (Sesion.leer(c)?.let { it.modo != Modo.APAGADO } ?: false),
        "paradoPor" to Sesion.paradoPor(c),
        "ultimoEnvioEn" to Medida.ultimaAceptadaEn?.toDouble(),
        "ultimaRespuesta" to Medida.ultimaRespuesta,
      )
    }

    /** El mismo cuadro directo de batería que lleva nuestro motor: las dos copias en igualdad. */
    Function("pedirExencionBateria") {
      val energia = c.getSystemService(Context.POWER_SERVICE) as PowerManager
      if (energia.isIgnoringBatteryOptimizations(c.packageName)) return@Function "ya"
      try {
        c.startActivity(
          Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + c.packageName))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
        "pedido"
      } catch (e: RuntimeException) {
        "negado"
      }
    }

    AsyncFunction("resumen") {
      val r = Medida.resumen(c)
      mapOf(
        "horas" to r.horas, "huecos" to r.huecos, "huecosPorHora" to r.huecosPorHora,
        "huecoMayorS" to r.huecoMayorS.toDouble(), "segundosEnHuecos" to r.segundosEnHuecos.toDouble(),
        "aceptadas" to r.aceptadas, "enviosFallidos" to r.enviosFallidos,
        "edadMedianaMs" to r.edadMedianaMs?.toDouble(), "edadP95Ms" to r.edadP95Ms?.toDouble(),
        "edadMayorMs" to r.edadMayorMs?.toDouble(), "bateriaGastada" to r.bateriaGastada,
        "horasSinCargar" to r.horasSinCargar, "mudos" to r.mudos, "mudoMayorS" to r.mudoMayorS.toDouble(),
      )
    }
    AsyncFunction("borrarMedida") { Medida.borrar(c) }
    Function("compartir") { Medida.compartir(c) }
  }
}
