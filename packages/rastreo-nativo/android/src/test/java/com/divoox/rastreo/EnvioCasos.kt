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
    val preguntas = mutableListOf<String>()
    var contesta: () -> RespuestaHttp = { RespuestaHttp(200, null, """{"ok":true}""") }
    var actual: () -> RespuestaHttp = { RespuestaHttp(200, null, """{"operacion":{"id":"viaje-de-prueba-1"}}""") }

    override fun post(url: String, token: String, cuerpo: String): RespuestaHttp {
      pedidos.add(Triple(url, token, JSONObject(cuerpo)))
      return contesta()
    }

    override fun get(url: String, token: String): RespuestaHttp {
      // Solo cuentan las preguntas que tuvieron respuesta.
      return actual().also { preguntas.add(url) }
    }

    fun sinRed() {
      contesta = { throw IOException("sin red") }
      actual = { throw IOException("sin red") }
    }

    fun conRed() {
      contesta = { RespuestaHttp(200, null, """{"ok":true}""") }
      actual = { RespuestaHttp(200, null, """{"operacion":{"id":"viaje-de-prueba-1"}}""") }
    }
  }

  private class Mesa(modo: Modo = Modo.ACTIVO, viaje: String? = "viaje-de-prueba-1") {
    val red = Doble()
    val cola = ColaEnMemoria()
    var reloj = 1_000_000_000_000L
    var sesion: DatosSesion? = DatosSesion("ficha-de-prueba", "https://servidor.invalid/", modo, viaje)
    var terminadas = 0
    var desconectadas = 0
    val perdidos = mutableListOf<String>()
    val notas = mutableListOf<String>()
    val envio = Envio(
      red,
      cola,
      { sesion },
      { reloj },
      { que, d -> notas.add("$que · $d") },
      { terminadas += 1 },
      { perdidos.add(it) },
      { desconectadas += 1 },
    )

    fun lectura(lat: Double = 10.0, precision: Double? = 8.0, edad: Long = 400) =
      Lectura(lat, -67.0, precision, false, reloj - edad, reloj, edad)

    /** `n` lecturas moviéndose (unos cien metros cada una), una cada 15 segundos. */
    fun rodar(n: Int, desde: Int = 0): List<Envio.Resultado> = (0 until n).map {
      reloj += 15_000
      envio.alLeer(lectura(lat = 10.0 + (desde + it + 1) * 0.001))
    }

    fun ruta(i: Int) = red.pedidos[i].first.removePrefix("https://servidor.invalid")
    fun puntos(i: Int) = red.pedidos[i].third.getJSONArray("puntos")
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
      igual(m.cola.tamano(), 1, "el punto sigue guardado")
      m.red.contesta = { RespuestaHttp(200, null, "{}") }
      m.reloj += 15_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "el siguiente")
      igual(m.cola.tamano(), 0, "y salió")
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

    caso("el viaje ya no es suyo: se avisa y la posición sigue saliendo, sin ese viaje") {
      val m = Mesa()
      // Como el servidor: rechaza el viaje, pero recibe la posición sin él.
      m.red.contesta = {
        if (m.red.pedidos.last().third.has("viajeId")) {
          RespuestaHttp(409, null, """{"codigo":"viaje_no_es_tuyo"}""")
        } else {
          RespuestaHttp(200, null, "{}")
        }
      }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "resultado")
      igual(m.perdidos, listOf("viaje-de-prueba-1"), "aviso de viaje perdido")
      igual(m.terminadas, 0, "sesiones terminadas")
      igual(m.red.pedidos.size, 2, "el mismo punto, otra vez, sin el viaje")
      igual(m.red.pedidos.last().third.has("viajeId"), false, "ya sin el viaje rechazado")
      igual(m.cola.tamano(), 0, "cola vacía")
      m.rodar(1)
      igual(m.red.pedidos.last().third.has("viajeId"), false, "el siguiente tampoco lo lleva")
      // Con un viaje nuevo, vuelve a viajar el campo.
      m.sesion = m.sesion!!.copy(viajeId = "viaje-de-prueba-2")
      m.red.conRed()
      m.rodar(1, desde = 3)
      igual(m.red.pedidos.last().third.optString("viajeId"), "viaje-de-prueba-2", "viaje nuevo")
    }

    // ───────── «200» no es «guardado»: el piso del servidor ─────────

    /** Un conductor quieto: una lectura cada 10 s durante `segundos`. Devuelve en qué segundo salió cada petición. */
    fun quieto(m: Mesa, segundos: Int): List<Int> {
      val salidas = mutableListOf<Int>()
      var s = 0
      while (s <= segundos) {
        val antes = m.red.pedidos.size
        m.envio.alLeer(m.lectura())
        if (m.red.pedidos.size > antes) salidas.add(s)
        s += 10
        m.reloj += 10_000
      }
      return salidas
    }

    /**
     * El servidor de mentira, con SU piso: guarda si pasaron 90 s desde lo último guardado (hora de
     * llegada) y si no, no. `sube` y `baja` son lo que tarda la petición en llegar y la respuesta en
     * volver (el reloj de la mesa avanza). `dice` = contesta «guardado» y lo que falta; si no, solo «ok».
     */
    class Servidor(val m: Mesa, val dice: Boolean, val sube: Long, val baja: Long, var guardadoEn: Long? = null) {
      val guardados = mutableListOf<Long>()
      init {
        m.red.contesta = {
          m.reloj += sube
          val g = guardadoEn
          val guarda = g == null || m.reloj - g >= 90_000
          val falta = if (g == null) 0 else (90_000 - (m.reloj - g) + 999) / 1000
          if (guarda) {
            guardadoEn = m.reloj
            guardados.add(m.reloj)
          }
          m.reloj += baja
          val cuerpo = when {
            !dice -> """{"ok":true}"""
            guarda -> """{"ok":true,"guardado":true,"conectado":true}"""
            else -> """{"ok":true,"guardado":false,"faltaS":$falta,"conectado":true}"""
          }
          RespuestaHttp(200, null, cuerpo)
        }
      }

      /** El conductor quieto, una lectura por segundo, durante `segundos`. */
      fun correr(segundos: Int) {
        val fin = m.reloj + segundos * 1000L
        while (m.reloj < fin) {
          m.envio.alLeer(m.lectura())
          m.reloj += 1_000
        }
      }

      /** Los huecos, en segundos, entre un guardado y el siguiente (el primero, desde `desde`). */
      fun huecos(desde: Long): List<Long> = (listOf(desde) + guardados).zipWithNext { a, b -> (b - a) / 1000 }
    }

    caso("libre y quieto, respuestas de 8 s, el servidor dice si guardó: nunca más de 100 s entre guardados y casi una petición por guardado") {
      val m = Mesa(Modo.LIBRE, null)
      val s = Servidor(m, dice = true, sube = 4_000, baja = 4_000)
      val arranque = m.reloj
      s.correr(900)
      val huecos = s.huecos(arranque)
      igual(huecos.first() <= 10, true, "el primero se guarda enseguida (${huecos.first()} s)")
      igual(huecos.drop(1).all { it in 90..100 }, true, "huecos en régimen $huecos")
      igual(s.guardados.size >= 9, true, "guardados en 15 min (${s.guardados.size})")
      igual(m.red.pedidos.size <= s.guardados.size + 3, true, "peticiones ${m.red.pedidos.size} para ${s.guardados.size} guardados")
    }

    caso("lo medido el 28 dic: otro guardó 85 s antes y las respuestas tardan 8 s. Ni un hueco de más de 120 s tras el arranque, ni de más de 100 después") {
      val m = Mesa(Modo.LIBRE, null)
      val antes = m.reloj - 85_000
      val s = Servidor(m, dice = true, sube = 4_000, baja = 4_000, guardadoEn = antes)
      s.correr(900)
      val huecos = s.huecos(antes)
      igual(huecos.first() <= 120, true, "primer hueco tras el arranque (${huecos.first()} s)")
      igual(huecos.drop(1).all { it in 90..100 }, true, "huecos en régimen $huecos")
    }

    caso("un «no guardado» con lo que falta: el reintento sale justo cuando se cumple el piso, no 30 s después") {
      val m = Mesa(Modo.LIBRE, null)
      val antes = m.reloj - 80_000
      val s = Servidor(m, dice = true, sube = 200, baja = 200, guardadoEn = antes)
      s.correr(60)
      igual(s.guardados.size, 1, "guardados")
      val hueco = (s.guardados.first() - antes) / 1000
      igual(hueco in 90..93, true, "guardó a los $hueco s de lo anterior")
      igual(m.red.pedidos.size, 2, "dos peticiones: la que no guardó y la que sí")
    }

    caso("servidor de antes (no dice si guardó), respuestas de 8 s: repite a los 30 s hasta un piso contado desde la RESPUESTA y nunca dice «confirmado»") {
      val m = Mesa(Modo.LIBRE, null)
      val s = Servidor(m, dice = false, sube = 4_000, baja = 4_000)
      val arranque = m.reloj
      s.correr(900)
      val huecos = s.huecos(arranque)
      // Sin que el servidor lo diga no se puede saber cuál de los envíos del arranque guardó: al pasar al
      // piso puede quedar UN hueco más largo (aquí, 131 s). Después, piso más margen más ida y vuelta.
      igual(huecos.drop(1).all { it <= 135 }, true, "huecos $huecos")
      igual(huecos.count { it > 105 } <= 1, true, "un solo hueco largo, el del paso al piso $huecos")
      igual(huecos.takeLast(5).all { it in 90..102 }, true, "huecos en régimen $huecos")
      igual(m.notas.none { it.contains("confirmado") }, true, "nunca «guardado confirmado»")
      igual(m.notas.count { it.contains("guardado supuesto") }, 1, "«guardado supuesto», una vez")
    }

    caso("el servidor dice si guardó: las notas nunca hablan de supuesto ni de confirmado") {
      val m = Mesa(Modo.LIBRE, null)
      Servidor(m, dice = true, sube = 200, baja = 200).correr(300)
      igual(m.notas.none { it.contains("supuesto") || it.contains("confirmado") }, true, "notas")
    }

    caso("con viaje y quieto, servidor de antes: repite hasta pasar su piso de 60 s más el margen y luego vuelve al latido") {
      val m = Mesa()
      igual(quieto(m, 330), listOf(0, 30, 60, 90, 210, 330), "segundos de cada envío")
    }

    caso("sin respuesta (sin red) y quieto: no entra un punto por lectura, sino uno cada 30 s") {
      val m = Mesa(Modo.LIBRE, null)
      m.red.sinRed()
      repeat(95) {
        m.envio.alLeer(m.lectura())
        m.reloj += 1_000
      }
      igual(m.cola.tamano(), 4, "puntos en la cola en 95 s")
    }

    caso("el servidor dijo «lectura vieja»: la cuenta de lo no confirmado empieza de nuevo") {
      val m = Mesa(Modo.LIBRE, null)
      quieto(m, 200)
      val antes = m.red.pedidos.size
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"lecturaVieja":true}""") }
      m.envio.alLeer(m.lectura(), forzada = true)
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true}""") }
      m.reloj += 10_000
      val desde = m.red.pedidos.size
      igual(desde, antes + 1, "salió la vieja")
      igual(quieto(m, 100), listOf(0, 30, 60, 90), "vuelve a repetir a los 30 s")
      igual(m.notas.count { it.contains("guardado supuesto") }, 1, "tras la vieja no hereda lo supuesto")
    }

    caso("desconectarse olvida lo confirmado: la conexión siguiente no hereda la cuenta") {
      val m = Mesa(Modo.LIBRE, null)
      quieto(m, 200)
      m.envio.olvidar()
      igual(quieto(m, 100), listOf(0, 30, 60, 90), "segundos de cada envío")
    }

    caso("las coordenadas nunca quedan escritas en las notas") {
      val m = Mesa()
      m.envio.alLeer(m.lectura())
      m.rodar(3)
      m.red.sinRed()
      m.rodar(2, desde = 3)
      igual(m.notas.isNotEmpty(), true, "hay notas")
      igual(m.notas.any { it.contains("10.0") || it.contains("67.0") || it.contains("lat") }, false, "coordenadas en las notas")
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

    // ───────── La cola, el lote y el reintento ─────────

    caso("un envío que falla NO pierde el punto: queda en la cola y sale después") {
      val m = Mesa()
      m.red.sinRed()
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.REINTENTAR, "sin red")
      igual(m.cola.tamano(), 1, "guardado")
      igual(m.envio.enCola, 1, "lo que dice el estado")
      m.red.conRed()
      m.reloj += 30_000
      igual(m.envio.tocaEnvio(), Envio.Resultado.RECIBIDO, "al tocar el reloj de envío")
      igual(m.cola.tamano(), 0, "cola vacía")
      igual(m.red.pedidos.last().third.getLong("edadMs"), 30_400L, "viaja con la edad verdadera")
    }

    caso("sin red y rodando: al volver sale UN lote, en orden, cada punto con su edad, tras preguntar por el viaje") {
      val m = Mesa()
      m.red.sinRed()
      m.rodar(3)
      igual(m.cola.tamano(), 3, "guardados")
      val intentos = m.red.pedidos.size
      m.red.conRed()
      m.reloj += 1_000
      igual(m.envio.alVolverLaRed(), Envio.Resultado.RECIBIDO, "al volver la red")
      igual(m.red.pedidos.size, intentos + 1, "un solo envío")
      igual(m.ruta(intentos), Envio.RUTA_LOTE, "ruta del lote")
      igual(m.red.preguntas.single(), "https://servidor.invalid" + Envio.RUTA_VIAJE_ACTUAL, "la pregunta, antes")
      val puntos = m.puntos(intentos)
      igual(puntos.length(), 3, "puntos")
      igual((0..2).map { puntos.getJSONObject(it).getDouble("lat") }, listOf(10.001, 10.002, 10.003), "orden")
      igual((0..2).map { puntos.getJSONObject(it).getLong("edadMs") }, listOf(31_400L, 16_400L, 1_400L), "edades")
      igual(m.red.pedidos.last().third.getString("viajeId"), "viaje-de-prueba-1", "viaje del lote")
      igual(m.cola.tamano(), 0, "cola vacía: sin repetidos")
      m.reloj += 30_000
      igual(m.envio.tocaEnvio(), Envio.Resultado.NADA, "nada más que mandar")
    }

    caso("el reintento se espacia: antes de tiempo no sale nada; al volver la red, sale ya") {
      val m = Mesa()
      m.red.sinRed()
      m.envio.alLeer(m.lectura())
      val n = m.red.pedidos.size
      m.reloj += 4_000
      igual(m.envio.tocaEnvio(), Envio.Resultado.EN_COLA, "a los 4 s")
      igual(m.red.pedidos.size, n, "sin petición")
      m.reloj += 1_000
      igual(m.envio.tocaEnvio(), Envio.Resultado.REINTENTAR, "a los 5 s lo intenta")
      igual(m.envio.fallosSeguidos, 2, "fallos seguidos")
      m.reloj += 9_000
      igual(m.envio.tocaEnvio(), Envio.Resultado.EN_COLA, "el segundo reintento espera el doble")
      m.red.conRed()
      igual(m.envio.alVolverLaRed(), Envio.Resultado.RECIBIDO, "volvió la red: no espera")
      igual(m.envio.fallosSeguidos, 0, "fallos a cero")
    }

    caso("la pregunta dice que el viaje ya no es suyo: se avisa y el lote sale sin el viaje") {
      val m = Mesa()
      m.red.sinRed()
      m.rodar(2)
      m.red.conRed()
      m.red.actual = { RespuestaHttp(200, null, """{"operacion":null,"perdido":{"motivo":"cancelado"}}""") }
      igual(m.envio.alVolverLaRed(), Envio.Resultado.RECIBIDO, "resultado")
      igual(m.perdidos, listOf("viaje-de-prueba-1"), "aviso de viaje perdido")
      igual(m.red.pedidos.last().third.has("viajeId"), false, "sin el viaje")
      igual(m.red.pedidos.last().third.getJSONArray("puntos").length(), 2, "pero con sus puntos")
    }

    caso("la pregunta no da una respuesta clara (error o basura): el viaje se sigue dando por suyo") {
      for (r in listOf(RespuestaHttp(500, null, ""), RespuestaHttp(200, null, "no es json"))) {
        val m = Mesa()
        m.red.sinRed()
        m.rodar(2)
        m.red.conRed()
        m.red.actual = { r }
        igual(m.envio.alVolverLaRed(), Envio.Resultado.RECIBIDO, "resultado")
        igual(m.perdidos.size, 0, "sin aviso")
        igual(m.red.pedidos.last().third.getString("viajeId"), "viaje-de-prueba-1", "con el viaje")
      }
    }

    caso("ni la pregunta sale (sin red): no se gasta otro intento con el lote y nada se pierde") {
      val m = Mesa()
      m.red.sinRed()
      m.rodar(2)
      val n = m.red.pedidos.size
      m.reloj += 60_000
      igual(m.envio.tocaEnvio(), Envio.Resultado.REINTENTAR, "resultado")
      igual(m.red.pedidos.size, n, "el lote no salió")
      igual(m.cola.tamano(), 2, "guardados")
      igual(m.perdidos.size, 0, "sin aviso")
    }

    caso("puntos de dos viajes: cada envío lleva un solo viaje, y solo se pregunta por el que está en curso") {
      val m = Mesa()
      m.red.sinRed()
      m.rodar(2)
      m.sesion = m.sesion!!.copy(viajeId = "viaje-de-prueba-2")
      m.rodar(2, desde = 2)
      val n = m.red.pedidos.size
      m.red.conRed()
      m.red.actual = { RespuestaHttp(200, null, """{"operacion":{"id":"viaje-de-prueba-2"}}""") }
      igual(m.envio.alVolverLaRed(), Envio.Resultado.RECIBIDO, "resultado")
      igual(m.red.pedidos.size, n + 2, "dos envíos")
      igual(m.red.pedidos[n].third.getString("viajeId"), "viaje-de-prueba-1", "primero el viaje viejo")
      igual(m.red.pedidos[n + 1].third.getString("viajeId"), "viaje-de-prueba-2", "después el nuevo")
      igual(m.red.preguntas.size, 1, "una sola pregunta")
      igual(m.cola.tamano(), 0, "cola vacía")
    }

    caso("un lote que el servidor rechaza por formato no tranca la cola") {
      val m = Mesa()
      m.red.sinRed()
      m.rodar(2)
      m.red.conRed()
      m.red.contesta = { RespuestaHttp(400, null, """{"error":"cuerpo inválido"}""") }
      igual(m.envio.alVolverLaRed(), Envio.Resultado.DESCARTADO, "resultado")
      igual(m.cola.tamano(), 0, "se soltó")
      m.red.conRed()
      igual(m.rodar(1, desde = 5).single(), Envio.Resultado.RECIBIDO, "lo siguiente sale")
    }

    caso("más puntos que el tope del servidor: salen en varios lotes de 300, en orden") {
      val m = Mesa()
      m.red.sinRed()
      m.rodar(650)
      val n = m.red.pedidos.size
      m.red.conRed()
      igual(m.envio.alVolverLaRed(), Envio.Resultado.RECIBIDO, "resultado")
      igual((n until m.red.pedidos.size).map { m.puntos(it).length() }, listOf(300, 300, 50), "tamaños")
      igual(m.puntos(n).getJSONObject(0).getDouble("lat"), 10.001, "el más viejo primero")
      igual(m.cola.tamano(), 0, "cola vacía")
    }

    caso("libre: lo guardado hace más de media hora ya no sale; lo del viaje en curso, sí, con su edad") {
      val libre = Mesa(Modo.LIBRE, null)
      libre.red.sinRed()
      libre.envio.alLeer(libre.lectura())
      val n = libre.red.pedidos.size
      libre.red.conRed()
      libre.reloj += 31 * 60_000
      igual(libre.envio.alVolverLaRed(), Envio.Resultado.NADA, "libre")
      igual(libre.red.pedidos.size, n, "sin petición")

      val viaje = Mesa()
      viaje.red.sinRed()
      viaje.envio.alLeer(viaje.lectura())
      viaje.red.conRed()
      viaje.reloj += 31 * 60_000
      igual(viaje.envio.alVolverLaRed(), Envio.Resultado.RECIBIDO, "en viaje")
      igual(viaje.red.pedidos.last().third.getLong("edadMs"), 31 * 60_000L + 400, "edad verdadera")
    }

    caso("el reloj del teléfono retrocedió: el punto guardado viaja como viejo, nunca como nuevo") {
      val m = Mesa()
      m.red.sinRed()
      m.envio.alLeer(m.lectura())
      m.red.conRed()
      m.reloj -= 10 * 60_000
      m.envio.alVolverLaRed()
      igual(m.red.pedidos.last().third.getLong("edadMs"), Reglas.EDAD_RELOJ_DUDOSO_MS, "edad")
    }

    caso("«ok» pero el servidor dice lectura vieja: no cuenta como envío y la próxima sale aunque esté quieto") {
      val m = Mesa(Modo.LIBRE, null)
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"lecturaVieja":true}""") }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "primero")
      igual(m.envio.ultimoRecibidoEn, null, "no cuenta como recibido")
      m.red.conRed()
      m.reloj += 15_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "la siguiente, quieto")
      igual(m.envio.ultimoRecibidoEn, m.reloj, "ahora sí")
    }

    caso("sesión terminada en medio de la cola: avisa una vez y, al olvidar, no sale nada más") {
      val m = Mesa()
      m.red.sinRed()
      m.rodar(3)
      m.red.conRed()
      m.red.contesta = { RespuestaHttp(401, "terminada", """{"codigo":"sesion_terminada"}""") }
      igual(m.envio.alVolverLaRed(), Envio.Resultado.SESION_TERMINADA, "resultado")
      igual(m.terminadas, 1, "sesiones terminadas")
      m.envio.olvidar()
      igual(m.cola.tamano(), 0, "cola vacía")
      val n = m.red.pedidos.size
      m.reloj += 60_000
      igual(m.envio.tocaEnvio(), Envio.Resultado.NADA, "nada")
      igual(m.red.pedidos.size, n, "sin petición")
    }

    // ───────── Los dos relojes y el latido ─────────

    caso("reloj de vida: con lectura reciente no pide nada; al minuto sin lecturas, pide una fresca") {
      val m = Mesa(Modo.LIBRE, null)
      igual(m.envio.tocaVida(), true, "sin ninguna lectura todavía")
      m.envio.alLeer(m.lectura())
      m.reloj += 59_000
      igual(m.envio.tocaVida(), false, "a los 59 s")
      m.reloj += 1_000
      igual(m.envio.tocaVida(), true, "al minuto")
      m.sesion = null
      igual(m.envio.tocaVida(), false, "sin sesión no se pide nada")
    }

    caso("la fresca llega: sale como punto normal aunque esté quieto, sin marca de latido") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura())
      // Antes de los 30 s de la repetición sin confirmar: una lectura normal no sale.
      m.reloj += 20_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.OMITIDO, "una lectura normal, quieto, no sale")
      igual(m.envio.alResponderFresca(m.lectura()), Envio.Resultado.RECIBIDO, "la fresca sí")
      igual(m.red.pedidos.size, 2, "peticiones")
      igual(m.red.pedidos.last().third.has("latido"), false, "no es latido")
      igual(m.envio.ultimoRecibidoEn, m.reloj, "cuenta como envío")
    }

    caso("la fresca NO llega: sale el latido con la última posición y su edad VERDADERA") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura(edad = 400))
      val recibido = m.envio.ultimoRecibidoEn
      m.reloj += 75_000
      igual(m.envio.alResponderFresca(null), Envio.Resultado.LATIDO, "resultado")
      val (url, _, cuerpo) = m.red.pedidos.last()
      igual(url, "https://servidor.invalid" + Envio.RUTA_PUNTO, "misma ruta")
      igual(cuerpo.getBoolean("latido"), true, "marca de latido")
      igual(cuerpo.getDouble("lat"), 10.0, "la última posición")
      igual(cuerpo.getLong("edadMs"), 75_400L, "edad verdadera: nunca disfrazada de nueva")
      igual(m.envio.ultimoLatidoEn, m.reloj, "último latido")
      igual(m.envio.ultimoRecibidoEn, recibido, "el latido NO cuenta como posición recibida")
      igual(m.cola.tamano(), 0, "el latido no entra en la cola")
    }

    caso("sin GPS: sale UN latido mientras la posición sirve; ya vieja para el servidor, ninguno más") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura(edad = 400))
      val salidas = mutableListOf<Envio.Resultado>()
      repeat(60) {
        m.reloj += Reglas.RELOJ_VIDA_MS
        salidas.add(m.envio.alResponderFresca(null))
      }
      igual(salidas.first(), Envio.Resultado.LATIDO, "al minuto, con la posición todavía fresca")
      igual(salidas.count { it == Envio.Resultado.LATIDO }, 1, "latidos en una hora sin GPS")
      igual(m.red.pedidos.size, 2, "peticiones en una hora: el punto y un latido")
      // Vuelve el GPS: la primera lectura sale enseguida.
      m.reloj += 10_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "al volver el GPS")
    }

    caso("una fresca que no sirve (precisión imposible) cuenta como que no llegó: latido") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura())
      m.reloj += 61_000
      igual(m.envio.alResponderFresca(m.lectura(precision = 250_000.0)), Envio.Resultado.LATIDO, "resultado")
      igual(m.red.pedidos.last().third.getLong("edadMs"), 61_400L, "edad de la última buena")
    }

    caso("latido sin ninguna posición todavía: no se inventa una, no sale nada") {
      val m = Mesa(Modo.LIBRE, null)
      igual(m.envio.alResponderFresca(null), Envio.Resultado.NADA, "resultado")
      igual(m.red.pedidos.size, 0, "peticiones")
    }

    caso("latido sin red: se pierde ese, no entra en la cola ni atrasa el reintento de los puntos") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura())
      m.red.sinRed()
      m.reloj += 61_000
      igual(m.envio.alResponderFresca(null), Envio.Resultado.REINTENTAR, "resultado")
      igual(m.cola.tamano(), 0, "cola")
      igual(m.envio.fallosSeguidos, 0, "fallos del envío")
    }

    caso("latido con 401 marcado: termina la sesión; con 401 sin marca, no") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura())
      m.red.contesta = { RespuestaHttp(401, null, "{}") }
      igual(m.envio.alResponderFresca(null), Envio.Resultado.REINTENTAR, "sin marca")
      igual(m.terminadas, 0, "sesiones terminadas")
      m.red.contesta = { RespuestaHttp(401, "terminada", "{}") }
      igual(m.envio.alResponderFresca(null), Envio.Resultado.SESION_TERMINADA, "con marca")
      igual(m.terminadas, 1, "sesiones terminadas")
    }

    caso("libre y el servidor contesta «conectado: false»: avisa UNA vez y, al olvidar, no sale nada más") {
      val m = Mesa(Modo.LIBRE, null)
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"conectado":false}""") }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.DESCONECTADO, "resultado")
      igual(m.desconectadas, 1, "avisos de desconexión")
      igual(m.terminadas, 0, "no es sesión terminada")
      m.envio.olvidar()
      igual(m.cola.tamano(), 0, "cola vacía")
      val antes = m.red.pedidos.size
      m.sesion = null
      m.rodar(3)
      igual(m.red.pedidos.size, antes, "sin sesión no sale nada más")
    }

    caso("libre y «conectado: true», o sin el campo (servidor de antes): sigue como siempre") {
      for (cuerpo in listOf("""{"ok":true,"conectado":true}""", """{"ok":true}""", """{"ok":true,"conectado":"no"}""", "basura")) {
        val m = Mesa(Modo.LIBRE, null)
        m.red.contesta = { RespuestaHttp(200, null, cuerpo) }
        igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "resultado con $cuerpo")
        igual(m.desconectadas, 0, "avisos con $cuerpo")
      }
    }

    caso("con viaje en curso, «conectado: false» NO apaga nada: el punto del viaje cuenta") {
      val m = Mesa()
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"conectado":false}""") }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "resultado")
      igual(m.desconectadas, 0, "avisos de desconexión")
    }

    caso("en una ruta de Flex (con trabajo y SIN viaje) un «conectado: false» no apaga nada, ni en el punto ni en el latido") {
      val m = Mesa(Modo.ACTIVO, null)
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"guardado":true,"conectado":false}""") }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "punto")
      m.reloj += 61_000
      igual(m.envio.alResponderFresca(null), Envio.Resultado.LATIDO, "latido")
      igual(m.desconectadas, 0, "avisos de desconexión")
      igual(m.red.pedidos.last().third.has("viajeId"), false, "sin viaje en el envío")
    }

    caso("esperando viajes, la respuesta que NO trae «conectado» (el servidor no lo sabe) no apaga aunque no guarde") {
      val m = Mesa(Modo.LIBRE, null)
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"lecturaVieja":true,"guardado":false}""") }
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "resultado")
      igual(m.desconectadas, 0, "avisos de desconexión")
    }

    caso("un lote que vuelve con «conectado: false» estando libre: también apaga") {
      val m = Mesa(Modo.LIBRE, null)
      m.red.sinRed()
      m.rodar(4, desde = 40)
      m.red.conRed()
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"recibidos":4,"conectado":false}""") }
      m.reloj += 600_000
      m.envio.alLeer(m.lectura(lat = 10.9))
      igual(m.desconectadas >= 1, true, "avisos de desconexión (${m.desconectadas})")
    }

    caso("el latido que vuelve con «conectado: false» estando libre: apaga; con viaje, no") {
      val libre = Mesa(Modo.LIBRE, null)
      libre.envio.alLeer(libre.lectura())
      libre.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"conectado":false}""") }
      libre.reloj += 61_000
      igual(libre.envio.alResponderFresca(null), Envio.Resultado.DESCONECTADO, "latido libre")
      igual(libre.desconectadas, 1, "avisos libre")
      val enViaje = Mesa()
      enViaje.envio.alLeer(enViaje.lectura())
      enViaje.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"conectado":false}""") }
      enViaje.reloj += 61_000
      igual(enViaje.envio.alResponderFresca(null), Envio.Resultado.LATIDO, "latido en viaje")
      igual(enViaje.desconectadas, 0, "avisos en viaje")
    }

    // ───────── En viaje: nunca menos puntos que el motor de siempre ─────────

    caso("en viaje, cuatro lecturas separadas 200 m cada 10 s: salen las cuatro (lo medido el 28 dic: salió una sola)") {
      val m = Mesa()
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "la primera")
      repeat(4) { i ->
        m.reloj += 10_000
        // 0,0018 grados de latitud son unos 200 m.
        igual(m.envio.alLeer(m.lectura(lat = 10.0 + (i + 1) * 0.0018)), Envio.Resultado.RECIBIDO, "lectura ${i + 1}")
      }
      igual(m.red.pedidos.size, 5, "peticiones")
      igual(m.notas.none { it.contains("no toca") }, true, "ninguna omitida")
    }

    caso("en viaje, lo mismo con el servidor de hoy (dice «guardado») y respuestas lentas: salen las cuatro") {
      val m = Mesa()
      m.red.contesta = {
        m.reloj += 3_000
        RespuestaHttp(200, null, """{"ok":true,"guardado":true,"conectado":true}""")
      }
      m.envio.alLeer(m.lectura())
      repeat(4) { i ->
        m.reloj += 10_000
        m.envio.alLeer(m.lectura(lat = 10.0 + (i + 1) * 0.0018))
      }
      igual(m.red.pedidos.size, 5, "peticiones")
    }

    caso("al aceptar un viaje (esperando → con trabajo) la lectura siguiente sale ya, aunque esté quieto y recién mandado") {
      val m = Mesa(Modo.LIBRE, null)
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"guardado":true,"conectado":true}""") }
      m.envio.alLeer(m.lectura())
      m.reloj += 10_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.OMITIDO, "quieto y libre: no toca")
      m.sesion = m.sesion?.copy(modo = Modo.ACTIVO, viajeId = "viaje-de-prueba-1")
      m.reloj += 10_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "la primera con viaje")
      igual(m.red.pedidos.last().third.optString("viajeId"), "viaje-de-prueba-1", "lleva el viaje")
      m.reloj += 10_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.OMITIDO, "después, quieto: no toca")
      igual(m.red.pedidos.size, 2, "peticiones")
    }

    caso("la lectura omitida dice cuánto se movió y hace cuánto salió la última, sin coordenadas") {
      val m = Mesa()
      m.envio.alLeer(m.lectura())
      m.reloj += 10_000
      // 0,0001 grados de latitud son unos 11 m: por debajo de los 25 m del viaje.
      m.envio.alLeer(m.lectura(lat = 10.0001))
      val nota = m.notas.last { it.contains("no toca") }
      igual(nota.contains("no toca (modo activo, 11 m, 10 s)"), true, "la nota: $nota")
      igual(nota.contains("10.0"), false, "sin coordenadas")
    }

    caso("un viaje entero (arranca, rueda, semáforos, rueda): el motor nativo nunca manda menos puntos que el de siempre") {
      for (cuerpo in listOf("""{"ok":true}""", """{"ok":true,"guardado":true}""", """{"ok":true,"guardado":false,"faltaS":40}""")) {
        val m = Mesa()
        m.red.contesta = { RespuestaHttp(200, null, cuerpo) }
        // El motor de siempre: la misma regla (`tocaMandarSegunModo`), contra el último que mandó.
        var deSiempre = 0
        var uLat = 0.0
        var uEn: Long? = null
        var lat = 10.0
        // Una lectura por segundo: 60 s parado, 4 min a unos 10 m/s, 90 s en un semáforo, 3 min a 5 m/s, 60 s parado.
        val tramos = listOf(60 to 0.0, 240 to 0.00009, 90 to 0.0, 180 to 0.000045, 60 to 0.0)
        for ((segundos, paso) in tramos) repeat(segundos) {
          lat += paso
          if (Reglas.tocaMandar(Modo.ACTIVO, uLat, -67.0, uEn, lat, -67.0, m.reloj)) {
            deSiempre += 1
            uLat = lat
            uEn = m.reloj
          }
          m.envio.alLeer(m.lectura(lat = lat))
          m.reloj += 1_000
        }
        val nativo = m.red.pedidos.sumOf { if (it.third.has("puntos")) it.third.getJSONArray("puntos").length() else 1 }
        igual(deSiempre >= 100, true, "el de siempre mandó $deSiempre")
        igual(nativo >= deSiempre, true, "nativo $nativo contra $deSiempre del de siempre, con $cuerpo")
      }
    }

    caso("los relojes: el de envío y el de vida tocan solos y un toque que falla no los para") {
      var envios = 0
      var vidas = 0
      val reloj = Latido({ envios += 1; throw IllegalStateException("fallo de prueba") }, { vidas += 1 }, 20, 40)
      reloj.arrancar()
      reloj.arrancar()
      Thread.sleep(400)
      reloj.parar()
      val (e, v) = envios to vidas
      igual(e >= 5, true, "toques de envío ($e)")
      igual(v >= 3, true, "toques de vida ($v)")
      igual(e <= 25, true, "un solo reloj aunque se arranque dos veces ($e)")
      Thread.sleep(100)
      igual(envios, e, "parado no toca más")
      igual(reloj.andando(), false, "parado")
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
