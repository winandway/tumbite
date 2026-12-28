package com.divoox.rastreo

import java.io.IOException
import org.json.JSONObject

/**
 * C-RASTREO-NATIVO: el envío, EJECUTADO con un transporte de mentira (sin Android y sin red). Lo corren
 * la prueba de Gradle (`EnvioCasosTest`) y el guion `scripts/rastreo-nativo/casos-kotlin.sh`.
 */
object EnvioCasos {
  private class Doble : Transporte {
    val pedidos = mutableListOf<Triple<String, String, JSONObject>>()
    var contesta: () -> RespuestaHttp = { RespuestaHttp(200, null, """{"ok":true}""") }

    override fun post(url: String, token: String, cuerpo: String): RespuestaHttp {
      pedidos.add(Triple(url, token, JSONObject(cuerpo)))
      return contesta()
    }
  }

  private class Mesa(modo: Modo = Modo.ACTIVO, viaje: String? = "viaje-de-prueba-1") {
    val red = Doble()
    var reloj = 1_000_000_000_000L
    var sesion: DatosSesion? = DatosSesion("ficha-de-prueba", "https://servidor.invalid/", modo, viaje)
    var terminadas = 0
    val notas = mutableListOf<String>()
    val envio = Envio(red, { sesion }, { reloj }, { que, d -> notas.add("$que · $d") }, { terminadas += 1 })

    fun lectura(lat: Double = 10.0, precision: Double? = 8.0, edad: Long = 400) =
      Lectura(lat, -67.0, precision, false, reloj - edad, reloj, edad)
  }

  private val fallos = mutableListOf<String>()
  private var corridos = 0

  private fun caso(nombre: String, f: () -> Unit) {
    corridos += 1
    try {
      f()
    } catch (e: Throwable) {
      fallos.add("envio · $nombre: ${e.message}")
    }
  }

  private fun igual(dio: Any?, espera: Any?, que: String) {
    if (dio != espera) throw AssertionError("$que: dio $dio, se esperaba $espera")
  }

  fun correr(): Pair<List<String>, Int> {
    fallos.clear()
    corridos = 0

    caso("un punto sale a la ruta de siempre, con el token y el cuerpo de JavaScript") {
      val m = Mesa()
      val l = m.lectura()
      m.reloj += 250
      igual(m.envio.alLeer(l), Envio.Resultado.RECIBIDO, "resultado")
      val (url, token, cuerpo) = m.red.pedidos.single()
      igual(url, "https://servidor.invalid/datos/repartidor/ubicacion", "dirección")
      igual(token, "ficha-de-prueba", "token")
      igual(cuerpo.getDouble("lat"), 10.0, "lat")
      igual(cuerpo.getDouble("lng"), -67.0, "lng")
      igual(cuerpo.getDouble("precision"), 8.0, "precisión")
      igual(cuerpo.getBoolean("simulada"), false, "simulada")
      igual(cuerpo.getLong("edadMs"), 650L, "edad verdadera: la que traía más lo que esperó")
      igual(cuerpo.getLong("enviadaEn"), m.reloj, "hora del envío")
      igual(cuerpo.getString("viajeId"), "viaje-de-prueba-1", "viaje")
      igual(cuerpo.has("leidaEn"), false, "sin la hora del GPS: la edad ya va medida")
      igual(m.envio.ultimoRecibidoEn, m.reloj, "último recibido")
    }

    caso("401 con la marca del servidor: termina la sesión, una sola vez") {
      val m = Mesa()
      m.red.contesta = { RespuestaHttp(401, "terminada", """{"codigo":"sesion_terminada"}""") }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.SESION_TERMINADA, "resultado")
      igual(m.terminadas, 1, "sesiones terminadas")
    }

    caso("401 solo con el código en el cuerpo: también termina la sesión") {
      val m = Mesa()
      m.red.contesta = { RespuestaHttp(401, null, """{"codigo":"sesion_terminada"}""") }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.SESION_TERMINADA, "resultado")
      igual(m.terminadas, 1, "sesiones terminadas")
    }

    caso("401 sin marca: se reintenta y NO borra nada") {
      val m = Mesa()
      m.red.contesta = { RespuestaHttp(401, null, """{"error":"otra cosa"}""") }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.REINTENTAR, "resultado")
      igual(m.terminadas, 0, "sesiones terminadas")
      // Y el siguiente sale igual: no quedó nada roto ni dado por mandado.
      m.red.contesta = { RespuestaHttp(200, null, "{}") }
      m.reloj += 15_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "el siguiente")
    }

    caso("500, 403, 429 y una respuesta que no es JSON: se reintenta, nunca termina la sesión") {
      for (r in listOf(
        RespuestaHttp(500, null, "<html>caído</html>"),
        RespuestaHttp(403, null, "{}"),
        RespuestaHttp(429, "terminada", """{"codigo":"sesion_terminada"}"""),
        RespuestaHttp(502, null, ""),
      )) {
        val m = Mesa()
        m.red.contesta = { r }
        igual(m.envio.alLeer(m.lectura()), Envio.Resultado.REINTENTAR, "estado ${r.estado}")
        igual(m.terminadas, 0, "sesiones terminadas con ${r.estado}")
      }
    }

    caso("sin red: se reintenta, no lanza y no termina la sesión") {
      val m = Mesa()
      m.red.contesta = { throw IOException("sin red") }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.REINTENTAR, "resultado")
      igual(m.terminadas, 0, "sesiones terminadas")
      igual(m.envio.ultimoRecibidoEn, null, "nada recibido")
    }

    caso("quieto y recién mandado: no sale otra petición hasta el latido") {
      val m = Mesa(Modo.LIBRE, null)
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "primero")
      m.reloj += 15_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.OMITIDO, "quieto a los 15 s")
      igual(m.red.pedidos.size, 1, "peticiones")
      m.reloj += Reglas.LATIDO_MS
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "pasado el latido")
      igual(m.red.pedidos.size, 2, "peticiones")
      igual(m.red.pedidos.last().third.has("viajeId"), false, "sin viaje no viaja el campo")
    }

    caso("un envío que falló no cuenta como mandado: el siguiente sale aunque no se haya movido") {
      val m = Mesa()
      m.red.contesta = { RespuestaHttp(503, null, "{}") }
      m.envio.alLeer(m.lectura())
      m.red.contesta = { RespuestaHttp(200, null, "{}") }
      m.reloj += 5_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "el siguiente")
    }

    caso("un punto que el servidor rechazaría no sale") {
      val m = Mesa()
      igual(m.envio.alLeer(m.lectura(precision = 250_000.0)), Envio.Resultado.NO_ADMITIDO, "precisión")
      igual(m.envio.alLeer(m.lectura(lat = 95.0)), Envio.Resultado.NO_ADMITIDO, "latitud")
      igual(m.red.pedidos.size, 0, "peticiones")
    }

    caso("desconectado o sin sesión: no sale nada") {
      val m = Mesa(Modo.APAGADO)
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.OMITIDO, "desconectado")
      m.sesion = null
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.SIN_SESION, "sin sesión")
      igual(m.red.pedidos.size, 0, "peticiones")
    }

    caso("el viaje ya no es suyo: la posición sigue saliendo, sin ese viaje") {
      val m = Mesa()
      m.red.contesta = { RespuestaHttp(409, null, """{"codigo":"viaje_no_es_tuyo"}""") }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.VIAJE_NO_ES_TUYO, "resultado")
      igual(m.terminadas, 0, "sesiones terminadas")
      m.red.contesta = { RespuestaHttp(200, null, "{}") }
      m.reloj += 5_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "el siguiente")
      igual(m.red.pedidos.last().third.has("viajeId"), false, "ya sin el viaje rechazado")
      // Con un viaje nuevo, vuelve a viajar el campo.
      m.sesion = m.sesion!!.copy(viajeId = "viaje-de-prueba-2")
      m.reloj += Reglas.LATIDO_MS
      m.envio.alLeer(m.lectura())
      igual(m.red.pedidos.last().third.optString("viajeId"), "viaje-de-prueba-2", "viaje nuevo")
    }

    caso("el token nunca queda escrito en las notas") {
      val m = Mesa()
      m.envio.alLeer(m.lectura())
      m.red.contesta = { RespuestaHttp(401, null, "{}") }
      m.reloj += Reglas.LATIDO_MS
      m.envio.alLeer(m.lectura())
      igual(m.notas.any { it.contains("ficha-de-prueba") }, false, "token en las notas")
      igual(m.notas.any { it.startsWith("respuesta · 200 recibido") }, true, "nota de la respuesta")
    }

    return fallos.toList() to corridos
  }

  @JvmStatic
  fun main(args: Array<String>) {
    val (rojos, n) = correr()
    rojos.forEach { println("ROJO  $it") }
    println("Kotlin: $n casos del envío, ${rojos.size} en rojo")
    if (rojos.isNotEmpty() || n == 0) kotlin.system.exitProcess(1)
  }
}
