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
    fun acuse(guardado: Boolean? = null): RespuestaHttp {
      val respuesta = JSONObject().put("ok", true)
      pedidos.last().third.optJSONArray("puntos")?.let { respuesta.put("recibidos", it.length()) }
      if (guardado != null) respuesta.put("guardado", guardado)
      return RespuestaHttp(200, null, respuesta.toString())
    }
    var contesta: () -> RespuestaHttp = { acuse(true) }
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
      contesta = { acuse(true) }
      actual = { RespuestaHttp(200, null, """{"operacion":{"id":"viaje-de-prueba-1"}}""") }
    }
  }

  private class Mesa(modo: Modo = Modo.ACTIVO, viaje: String? = "viaje-de-prueba-1") {
    val red = Doble()
    val cola = ColaEnMemoria()
    var reloj = 1_000_000_000_000L
    /** Lo que el procesador durmió: `uptimeMillis` no lo cuenta. null = como en un sensor sin esa medida. */
    var dormido: Long? = null
    /** Lo que la hora de pared se movió sola: el reloj de arranque no se entera. */
    var movida = 0L
    var ubicacionLista = true
    fun moverHora(ms: Long) { reloj += ms; movida += ms }
    var sesion: DatosSesion? = DatosSesion("ficha-de-prueba", "https://servidor.invalid/", modo, viaje)
    var terminadas = 0
    var desconectadas = 0
    var avisosRed = 0
    var telefono: JSONObject? = null
    val perdidos = mutableListOf<String>()
    val notas = mutableListOf<String>()
    var disco = ""
    var retenidoMs = 0L
    val sensor = SensorCortes(
      leer = { disco }, guardar = { disco = it }, reloj = { reloj },
      ficha = { JSONObject().put("marca", "prueba").put("modelo","local").put("android","35").put("version","0") },
      telefono = { telefono },
      despierto = { dormido?.let { reloj - movida - it } },
      retenido = { retenidoMs },
    )
    var primerPlano = true
    val candado = mutableListOf<String>()
    var candadoRoto = false
    /** Que el aviso de la respuesta lance, venga de donde venga. */
    var avisoRoto = false
    val prueba = ModoDespierto(
      marca = "HONOR",
      puede = { sesion != null && primerPlano },
      tomar = { if (candadoRoto) error("sin servicio de energía") else candado.add("tomar") },
      soltar = { if (candadoRoto) error("sin servicio de energía") else candado.add(it) },
      monotono = { reloj - movida },
      alFallar = { notas.add("despierto_fallo · $it") },
    )
    /** El servidor contesta con lo que diga el experimento (null = no dice nada). */
    fun experimento(orden: String?) {
      red.contesta = {
        val r = JSONObject().put("ok", true).put("guardado", true)
        if (orden != null) r.put("despierto", JSONObject(orden))
        RespuestaHttp(200, null, r.toString())
      }
    }
    val envio = Envio(
      red,
      cola,
      { sesion },
      { reloj },
      { que, d -> notas.add("$que · $d") },
      { terminadas += 1 },
      { perdidos.add(it) },
      { desconectadas += 1 },
      sensor = sensor,
      alCaerRed = { avisosRed += 1 },
      monotono = { reloj - movida },
      ubicacionLista = { ubicacionLista },
      alResponder = { if (avisoRoto) error("roto") else prueba.alResponder(it) },
    )

    fun lectura(lat: Double = 10.0, precision: Double? = 8.0, edad: Long = 400) =
      Lectura(lat, -67.0, precision, false, reloj - edad, reloj, edad, reloj - movida)

    /** `n` lecturas moviéndose (unos cien metros cada una), una cada 15 segundos. */
    fun rodar(n: Int, desde: Int = 0): List<Envio.Resultado> = (0 until n).map {
      reloj += 15_000
      envio.alLeer(lectura(lat = 10.0 + (desde + it + 1) * 0.001))
    }

    fun ruta(i: Int) = red.pedidos[i].first.removePrefix("https://servidor.invalid")
    fun puntos(i: Int) = red.pedidos[i].third.getJSONArray("puntos")

    fun rodarSinRed() {
      red.sinRed()
      rodar(2)
      red.conRed()
    }
  }

  /** C-BURBUJA-DRIVER: la decisión, con una ventana de mentira. `hilo` junta lo mandado al principal. */
  private class PruebaBurbuja(escondida: Boolean = false) {
    var conectado = true
    var permiso = true
    var alFrente = false
    var rota = false
    var guardada = 0
    var oferta = false
    var miradasOferta = 0
    val registro = mutableListOf<String>()
    val luego = ArrayDeque<() -> Unit>()
    var diferido = false
    val hilo = ArrayDeque<() -> Unit>()
    val hechos = mutableListOf<String>()
    val notas = mutableListOf<String>()
    val modo = ModoBurbuja(
      puede = { conectado },
      permiso = { permiso },
      alFrente = { alFrente },
      poner = { if (rota) error("Android no la deja") else hechos.add("poner") },
      quitar = { if (rota) error("ya no estaba") else hechos.add("quitar") },
      hayOferta = { miradasOferta += 1; if (rota) error("bandeja") else oferta },
      pintarOferta = { hechos.add(if (it) "oferta" else "normal") },
      enUnRato = { luego.addLast(it) },
      escondida = escondida,
      alEsconder = { guardada += 1 },
      enPantalla = { if (diferido) hilo.addLast(it) else it() },
      anotar = { registro.add(it) },
      alFallar = { notas.add(it) },
    )
    fun dice(si: String?) = modo.alResponder(if (si == null) """{"ok":true}""" else """{"ok":true,"burbuja":{"si":$si}}""")
    /** Pasa un segundo. */
    fun segundo() { if (luego.isNotEmpty()) luego.removeFirst()() }
    fun correrHilo() { while (hilo.isNotEmpty()) hilo.removeFirst()() }
  }

  private val fallos = mutableListOf<String>()
  private var corridos = 0

  private class PruebaSolicitud {
    val m = Mesa()
    val respuestas = mutableListOf<(Lectura?) -> Unit>()
    val topes = mutableListOf<() -> Unit>()
    var permisos = true
    var ocupadas = 0
    var fallas = 0
    val solicitud = SolicitudFresca(
      fuente = object : FuenteUbicacion {
        override fun iniciar(alLeer: (Lectura) -> Unit, alFallar: (String) -> Unit): Boolean =
          error("no debe iniciar otra suscripción")
        override fun detener() = error("no debe detener el servicio")
        override fun unaFresca(topeMs: Long, alTerminar: (Lectura?) -> Unit) {
          if (!permisos) throw SecurityException("permiso retirado")
          igual(topeMs, Reglas.TOPE_LECTURA_FRESCA_MS, "tope de la fuente")
          respuestas.add(alTerminar)
        }
      },
      vigente = { m.sesion != null },
      iniciar = { ocupadas++ },
      programarTope = { _, accion -> topes.add(accion) },
      responder = { l, manual -> m.envio.alResponderFresca(l, manual) },
      terminar = { ocupadas-- },
      fallo = { fallas++ },
    )
  }

  /** Google y el GPS del sistema, de mentira, con los topes a mano. */
  private class PruebaRescate {
    var reloj = 1_000_000L
    val google = mutableListOf<(Lectura?) -> Unit>()
    val gps = mutableListOf<(Lectura?) -> Unit>()
    val topesGps = mutableListOf<Long>()
    val topes = mutableListOf<() -> Unit>()
    val dichos = mutableListOf<Boolean>()
    val salidas = mutableListOf<Lectura?>()
    var suscripciones = 0
    var paradas = 0
    var cancelados = 0
    var alPedirGps: () -> Unit = {}
    val fuente = FuenteConRescate(
      principal = object : FuenteUbicacion {
        override fun iniciar(alLeer: (Lectura) -> Unit, alFallar: (String) -> Unit): Boolean {
          suscripciones += 1
          return true
        }
        override fun unaFresca(topeMs: Long, alTerminar: (Lectura?) -> Unit) {
          google.add(alTerminar)
        }
        override fun detener() { paradas += 1 }
      },
      gps = { tope, alTerminar ->
        topesGps.add(tope)
        gps.add(alTerminar)
        alPedirGps();
        { cancelados += 1 }
      },
      monotono = { reloj },
      programar = { _, accion -> topes.add(accion) },
      alRescatar = { dichos.add(it) },
    )
    fun lectura(edad: Long, lat: Double = 10.0) = Lectura(lat, -67.0, 8.0, false, 5_000_000L - edad, 5_000_000L, edad)
    fun pedir() = fuente.unaFresca(Reglas.TOPE_LECTURA_FRESCA_MS) { salidas.add(it) }
  }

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

    // C-RELEVO-PUNTO-UNICO: tiempos y ubicaciones ficticias de los dos arranques en Novi.
    // En 001 la edad monotónica reconstruye 1 ms de diferencia. Se compara la hora GPS original.
    for ((id, punto, demora) in listOf(
      Triple("001", Lectura(42.4772, -83.4874983, 100.0, false, 1798517974416L, 1798517974881L), 503L),
      Triple("003", Lectura(42.4817483, -83.4577, 100.0, false, 1798518532607L, 1798518532769L), 333L),
    )) {
      caso("relevo $id: la primera lectura ya guardada no sale de nuevo") {
        val m = Mesa(Modo.LIBRE, null)
        m.sesion!!.prepararRelevo(punto)
        m.reloj = punto.recibidaEn + demora
        val otra = punto.copy(recibidaEn = m.reloj, edadAlRecibirMs = if (id == "001") 967 else 495)
        igual(m.envio.alLeer(otra), Envio.Resultado.OMITIDO, "misma lectura")
        igual(m.red.pedidos.size, 0, "sin repetir POST")
        igual(m.envio.ultimoRecibidoEn, punto.recibidaEn, "conserva la hora del acuse")
        igual(m.cola.tamano(), 0, "sin repetir en cola")
        m.reloj += 10
        igual(m.envio.alLeer(otra.copy(leidaEn = punto.leidaEn + 1)), Envio.Resultado.RECIBIDO, "otro instante en el mismo sitio")
        igual(m.red.pedidos.size, 1, "primera distinta")
      }
    }

    for (control in listOf("sin acuse", "otro tiempo", "otra posición", "otra precisión", "otro viaje",
      "otra cuenta", "nueva sesión", "activo", "venció", "reloj retrocede", "manual", "cola", "sin hora")) {
      caso("relevo conserva la primera lectura cuando hay $control") {
        val m = Mesa(Modo.LIBRE, null)
        val primera = m.lectura()
        var p = primera
        if (control != "sin acuse") m.sesion!!.prepararRelevo(primera)
        when (control) {
          "otro tiempo" -> p = p.copy(leidaEn = p.leidaEn + 1)
          "otra posición" -> p = p.copy(lng = p.lng + 0.0000001)
          "otra precisión" -> p = p.copy(precisionM = 7.0)
          "otro viaje" -> m.sesion = m.sesion!!.copy(viajeId = "viaje-de-prueba-1")
          "otra cuenta" -> m.sesion = m.sesion!!.copy(token = "otro")
          "nueva sesión" -> m.sesion = m.sesion!!.copy()
          "activo" -> m.sesion = m.sesion!!.copy(modo = Modo.ACTIVO)
          "venció" -> m.reloj += 15_000
          "reloj retrocede" -> m.reloj -= 1
          "cola" -> m.cola.agregar(primera.copy(leidaEn = primera.leidaEn - 5000), null)
          "sin hora" -> p = p.copy(leidaEn = 0)
        }
        igual(m.envio.alLeer(p, manual = control == "manual"), Envio.Resultado.RECIBIDO, "conservada")
        igual(m.red.pedidos.size, 1, "salió")
        if (control == "cola") igual(m.puntos(0).length(), 2, "también lo pendiente")
      }
    }

    caso("cerrar sesión durante la consulta de viaje impide un nuevo envío del lote") {
      val m = Mesa()
      m.rodarSinRed()
      m.red.actual = {
        m.sesion = null
        m.cola.vaciar()
        RespuestaHttp(200, null, """{"operacion":{"id":"viaje-de-prueba-1"}}""")
      }
      val n = m.red.pedidos.size
      m.envio.alVolverLaRed()
      igual(m.red.pedidos.size, n, "peticiones después del cierre")
    }

    caso("cambiar de cuenta durante la consulta no envía puntos ni avisa a la cuenta nueva") {
      val m = Mesa()
      m.rodarSinRed()
      m.red.actual = {
        m.sesion = m.sesion!!.copy(token = "otra-ficha-de-prueba")
        RespuestaHttp(200, null, """{"operacion":null,"perdido":{"motivo":"cancelado"}}""")
      }
      val n = m.red.pedidos.size
      m.envio.alVolverLaRed()
      igual(m.perdidos.size, 0, "avisos anteriores")
      igual(m.red.pedidos.size, n, "envíos con identidad cambiada")
    }

    for (latido in listOf(false, true)) {
      caso("aceptar un viaje mientras vuelve el acuse de desconexión libre, latido=$latido") {
        val m = Mesa(Modo.LIBRE, null)
        if (latido) m.envio.alLeer(m.lectura())
        m.red.contesta = {
          m.sesion = m.sesion!!.copy(modo = Modo.ACTIVO, viajeId = "nuevo")
          RespuestaHttp(200, null, """{"ok":true,"guardado":true,"conectado":false}""")
        }
        if (latido) m.envio.alResponderFresca(null) else m.envio.alLeer(m.lectura())
        igual(m.desconectadas, 0, "se respeta el viaje que acaba de comenzar")
        m.red.conRed()
        m.envio.alLeer(m.lectura())
        igual(m.red.pedidos.last().third.optString("viajeId"), "nuevo", "sigue enviando el viaje")
      }
    }

    caso("un acuse de la sesión cerrada no confirma una posición de la siguiente") {
      val m = Mesa()
      m.red.contesta = {
        m.sesion = null
        m.red.acuse(true)
      }
      m.envio.alLeer(m.lectura())
      igual(m.envio.ultimoRecibidoEn, null, "acuse de sesión anterior")
    }

    caso("lote tras terminar o consulta ilegible conserva identificación para que decida el servidor") {
      for (respuesta in listOf(
        "{}", """{"operacion":null,"perdido":null}""", """{"operacion":{}}""",
        """{"operacion":null,"perdido":{"id":"otro","motivo":"cancelado"}}""",
        """{"operacion":null,"perdido":{"motivo":"cancelado"}}""",
      )) {
        val m = Mesa()
        m.rodarSinRed()
        m.red.actual = { RespuestaHttp(200, null, respuesta) }
        m.envio.alVolverLaRed()
        igual(m.perdidos.size, 0, "aviso falso con $respuesta")
        igual(m.red.pedidos.last().third.optString("viajeId"), "viaje-de-prueba-1", "identificador con $respuesta")
      }
    }

    caso("Arreglar fuerza una ubicación fresca incluso durante la espera de reintento") {
      val m = Mesa()
      m.red.sinRed()
      m.envio.alLeer(m.lectura())
      m.red.conRed()
      m.red.contesta = { m.red.acuse(true) }
      m.reloj += 1_000
      igual(m.envio.alResponderFresca(m.lectura(), manual = true), Envio.Resultado.RECIBIDO, "sin esperar al reloj")
      igual(m.red.pedidos.size, 2, "un único envío adicional")
      igual(m.puntos(1).length(), 2, "se conserva el punto pendiente")
      igual(m.envio.ultimoRecibidoEn, m.reloj, "acuse real")
    }

    caso("el reloj puede pedir una muestra fresca sin adelantar el reintento automático") {
      val m = Mesa()
      m.red.sinRed()
      m.envio.alLeer(m.lectura())
      m.red.conRed()
      m.reloj += 1_000
      igual(m.envio.alResponderFresca(m.lectura()), Envio.Resultado.EN_COLA, "se respeta la pausa")
      igual(m.red.pedidos.size, 1, "sin petición inmediata")
    }

    caso("un acuse sin guardado explícito conserva el reloj del último punto confirmado") {
      val m = Mesa()
      m.red.contesta = { m.red.acuse(true) }
      m.envio.alLeer(m.lectura())
      val confirmado = m.reloj
      m.reloj += 20_000
      m.red.contesta = { m.red.acuse(null) }
      m.envio.alResponderFresca(m.lectura())
      igual(m.envio.ultimoRecibidoEn, confirmado, "no se inventa un guardado")
    }

    caso("Arreglar y el reloj comparten una sola solicitud y ningún acuse se adelanta") {
      with(PruebaSolicitud()) {
        igual(solicitud.pedir(), true, "reloj")
        igual(solicitud.pedir(manual = true), true, "botón")
        igual(respuestas.size, 1, "una muestra")
        igual(m.envio.ultimoRecibidoEn, null, "pedir no es confirmar")
        respuestas.single()(m.lectura())
        topes.single()()
        respuestas.single()(m.lectura())
        igual(ocupadas, 0, "energía liberada una vez")
        igual(m.red.pedidos.size, 1, "un envío")
        igual(m.envio.ultimoRecibidoEn, m.reloj, "respuesta guardada")
      }
    }

    caso("una respuesta tras cerrar sesión nunca vuelve a encender ni mandar la ubicación") {
      with(PruebaSolicitud()) {
        solicitud.pedir(manual = true)
        m.sesion = null
        respuestas.single()(m.lectura())
        igual(solicitud.pedir(manual = true), false, "ya no hay sesión")
        igual(ocupadas, 0, "se liberó la energía")
        igual(m.red.pedidos.size, 0, "sin envíos")
        igual(m.envio.ultimaLecturaEn, null, "sin lectura")
      }
    }

    caso("Arreglar sobrevive a permiso retirado y a un GPS que no contesta") {
      with(PruebaSolicitud()) {
        permisos = false
        igual(solicitud.pedir(manual = true), false, "permiso retirado")
        igual(fallas, 1, "avisa de la excepción")
        igual(ocupadas, 0, "libera el turno fallido")
        permisos = true
        igual(solicitud.pedir(manual = true), true, "se puede repetir")
        topes.last()()
        igual(ocupadas, 0, "libera al vencer el plazo")
        igual(solicitud.pedir(manual = true), true, "nuevo intento")
        respuestas.first()(m.lectura())
        igual(m.red.pedidos.size, 0, "la lectura vencida no reemplaza la siguiente")
        respuestas.last()(m.lectura())
        igual(m.red.pedidos.size, 1, "sale la nueva")
      }
    }

    caso("lote recibido sin guardado explícito sale de cola y no rejuvenece la posición") {
      val m = Mesa()
      m.rodarSinRed()
      m.red.contesta = { m.red.acuse(null) }
      igual(m.envio.alVolverLaRed(), Envio.Resultado.RECIBIDO, "recibidos completos")
      igual(m.envio.ultimoRecibidoEn, null, "sin confirmación de posición")
      igual(m.cola.tamano(), 0, "no se repite el lote")
    }

    caso("A+B · intervalo real, sin duplicar tras reintento o recreación, sin posición ni token") {
      val m = Mesa()
      m.reloj = 1_800_000_000_000L
      m.envio.alLeer(m.lectura())
      val inicio = m.reloj
      m.reloj += 15_000
      m.red.contesta = { throw java.net.NoRouteToHostException() }
      m.envio.alLeer(m.lectura(), true)
      m.reloj += 165_000
      m.red.conRed()
      m.envio.alLeer(m.lectura(), true)
      val lote = m.sensor.lote()
      igual(lote.length(), 1, "un corte")
      val corte = lote.getJSONObject(0)
      igual(corte.getLong("inicio"), inicio, "último envío")
      igual(corte.getLong("s"), 180L, "segundos")
      igual(corte.getString("motor"), "nuevo", "motor")
      igual(corte.getBoolean("conViaje"), true, "con viaje")
      igual(corte.getJSONObject("tramo").getInt("sinRed"), 1, "fallos")
      igual(corte.getJSONObject("tramo").getInt("lecturas"), 1, "no cuenta la lectura de vuelta")
      igual(corte.getLong("ultimaLecturaEn"), inicio + 15_000, "lectura antes de volver")
      check(!m.disco.contains("ficha-de-prueba") && !m.disco.contains("\"lat\"") && !m.disco.contains("\"lng\""))
      val repuesto = SensorCortes({ m.disco }, { m.disco = it }, { m.reloj }, { JSONObject() })
      val id = corte.getString("id")
      igual(repuesto.lote().getJSONObject(0).getString("id"), id, "mismo id")
      repuesto.confirmar(JSONObject("""{"recibidos":["otro"]}"""))
      igual(repuesto.lote().length(), 1, "sin acuse no se borra")
      repuesto.confirmar(JSONObject("""{"recibidos":["$id"]}"""))
      igual(repuesto.lote().length(), 0, "acuse individual")
    }

    caso("C-AVISO-MOTOR-ACTIVO · una posición no guardada no reinicia el reloj de la pantalla") {
      val m = Mesa(Modo.LIBRE, null)
      m.red.contesta = { m.red.acuse(true) }
      m.envio.alLeer(m.lectura(), true)
      val inicial = m.reloj
      igual(m.envio.ultimoRecibidoEn, inicial, "guardada")
      m.reloj += 60_000
      m.red.contesta = { m.red.acuse(false) }
      m.envio.alLeer(m.lectura(), true)
      igual(m.envio.ultimoRecibidoEn, inicial, "no se renovó la posición")
      m.reloj += 60_000
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"simulada":true,"guardado":false}""") }
      m.envio.alLeer(m.lectura(), true)
      igual(m.envio.ultimoRecibidoEn, inicial, "simulada")
      m.reloj += 60_000
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"lecturaVieja":true}""") }
      m.envio.alLeer(m.lectura(), true)
      igual(m.envio.ultimoRecibidoEn, inicial, "vieja")
    }

    caso("A+B · respuesta vieja, latido y servidor caído no cierran un corte") {
      val m = Mesa()
      m.reloj = 1_800_000_000_000L
      m.envio.alLeer(m.lectura())
      m.reloj += 60_000
      m.envio.alResponderFresca(null)
      m.reloj += 60_000
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"lecturaVieja":true,"guardado":false}""") }
      m.envio.alLeer(m.lectura(), true)
      m.reloj += 59_000
      m.red.contesta = { RespuestaHttp(503, null, "{}") }
      m.envio.alLeer(m.lectura(), true)
      igual(m.sensor.lote().length(), 0, "aún no vuelve")
      m.reloj += 31_000
      m.red.conRed()
      m.envio.alLeer(m.lectura(), true)
      val corte = m.sensor.lote().getJSONObject(0)
      igual(corte.getLong("s"), 210L, "segundos")
      igual(corte.getJSONObject("tramo").getInt("error5xx"), 1, "fallos")
    }

    caso("C-ENVIO-NO-ESPERA · los 200 que no guardan la posición quedan contados en el corte") {
      val m = Mesa(Modo.LIBRE, null)
      m.reloj = 1_800_000_000_000L
      m.red.contesta = { m.red.acuse(true) }
      m.envio.alLeer(m.lectura())
      m.reloj += 60_000
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"lecturaVieja":true,"guardado":false}""") }
      m.envio.alLeer(m.lectura(), true)
      m.reloj += 60_000
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"salto":true,"guardado":false}""") }
      m.envio.alLeer(m.lectura(), true)
      m.reloj += 90_000
      m.red.contesta = { m.red.acuse(true) }
      m.envio.alLeer(m.lectura(), true)
      val tramo = m.sensor.lote().getJSONObject(0).getJSONObject("tramo")
      igual(tramo.getInt("vieja"), 1, "lectura vieja")
      igual(tramo.getInt("acuse"), 1, "recibida sin guardar")
    }

    caso("C-ENVIO-NO-ESPERA · con la red cortada, libre, se intenta al menos cada medio minuto") {
      val m = Mesa(Modo.LIBRE, null)
      m.red.sinRed()
      m.envio.alLeer(m.lectura())
      repeat(30) { m.reloj += 10_000; m.envio.alLeer(m.lectura()) }
      val antes = m.red.pedidos.size
      repeat(3) { m.reloj += 10_000; m.envio.alLeer(m.lectura()) }
      igual(m.red.pedidos.size, antes + 1, "un intento cada treinta segundos, no cada dos minutos")
      m.red.conRed()
      m.reloj += 30_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "aprovecha la primera ocasión")
    }

    caso("C-ENVIO-NO-ESPERA · al llegar un aviso sale lo guardado sin esperar la pausa ni al GPS") {
      val m = Mesa(Modo.LIBRE, null)
      m.red.sinRed()
      m.envio.alLeer(m.lectura())
      m.red.conRed()
      m.reloj += 1_000
      igual(m.envio.tocaEnvio(), Envio.Resultado.EN_COLA, "el reloj respeta la pausa")
      val n = m.red.pedidos.size
      igual(m.envio.alResponderFresca(null, manual = true), Envio.Resultado.RECIBIDO, "sale aunque el GPS no conteste")
      igual(m.red.pedidos.size, n + 1, "una sola petición")
      igual(m.envio.alResponderFresca(null, manual = true), Envio.Resultado.LATIDO, "sin nada guardado, sale el latido")
    }

    caso("C-ENVIO-NO-ESPERA · el GPS que repite una posición vieja no engaña al reloj de vida") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura())
      m.reloj += 120_000
      m.envio.alLeer(m.lectura(edad = 120_400))
      igual(m.envio.tocaVida(), true, "la lectura llegó, pero la posición es de hace dos minutos")
      m.envio.alResponderFresca(m.lectura())
      igual(m.envio.tocaVida(), false, "ya hay una fresca")
      m.moverHora(-600_000)
      m.envio.alLeer(m.lectura())
      m.reloj += 61_000
      igual(m.envio.tocaVida(), true, "atrasar la hora del teléfono no duerme el reloj de vida")
    }

    caso("A+B · el reloj de pared adelantado no inventa cortes y el reinicio conserva el intervalo") {
      var hora = 1_800_000_000_000L
      var t = 1_000L
      var disco = ""
      fun nuevo() = SensorCortes({ disco }, { disco = it }, { hora }, { JSONObject() }, monotono = { t })
      val s = nuevo()
      s.recibido(false, null)
      hora += 240_000
      t += 4_000
      s.recibido(false, null)
      igual(s.lote().length(), 0, "cambio del reloj de pared")
      s.lectura(hora, true)
      s.fallo(error = java.net.NoRouteToHostException())
      hora += 190_000
      t += 190_000
      val repuesto = nuevo()
      repuesto.recibido(false, null)
      val c = repuesto.lote().getJSONObject(0)
      igual(c.getString("origen"), "arranque", "tras reinicio")
      igual(c.getLong("s"), 190L, "duración")
      igual(c.getString("causa"), "internet", "sin ruta")
      igual(c.getBoolean("conViaje"), true, "hubo viaje durante el corte")
      hora += 179_999
      t += 179_999
      repuesto.recibido(false, null)
      igual(repuesto.lote().length(), 1, "menos de tres minutos")
    }

    caso("A+B · una excepción genérica no prueba que el teléfono estuviera sin internet") {
      var hora = 1_800_000_000_000L
      val s = SensorCortes({ null }, {}, { hora }, { JSONObject() })
      s.recibido(false, null)
      s.fallo(error = IOException())
      s.fallo(error = java.net.SocketTimeoutException())
      s.fallo(codigo = 429)
      s.fallo(codigo = 422)
      hora += 210_000
      s.recibido(false, null)
      val c = s.lote().getJSONObject(0)
      igual(c.getString("causa"), "envio_fallo", "sin causa de red confirmada")
      val tramo = c.getJSONObject("tramo")
      igual(tramo.getInt("sinRed"), 1, "la falla de conexión queda contada")
      igual(tramo.getInt("tiempoAgotado"), 1, "tiempo")
      igual(tramo.getInt("error429"), 1, "límite")
      igual(tramo.getInt("descartado4xx"), 1, "formato")
    }

    caso("A+B · puntos y sensor distinguen sesión y servidor; la pausa del motor no equivale a salir") {
      val huella = IdentidadCola.huella("https://uno.invalid", "a")
      igual(IdentidadCola.huella("https://uno.invalid/", "a"), huella, "mismo servidor")
      check(huella != IdentidadCola.huella("https://dos.invalid", "a"))
      check(huella != IdentidadCola.huella("https://uno.invalid", "b"))
      check(IdentidadCola.conservar("no_arranco") && IdentidadCola.conservar("cambio_de_motor"))
      check(!IdentidadCola.conservar("desconectado") && !IdentidadCola.conservar("sesion_terminada"))
    }

    caso("A+B · tope de envío, rechazo parcial y borrado solo tras acuse") {
      var hora = 1_800_000_000_000L
      val s = SensorCortes({ null }, {}, { hora }, { JSONObject() })
      s.recibido(false, null)
      repeat(12) { hora += 210_000; s.recibido(false, null) }
      val lote = s.lote()
      igual(lote.length(), 10, "máximo")
      val ids = org.json.JSONArray()
      for (i in 0 until 9) ids.put(lote.getJSONObject(i).getString("id"))
      val descartado = org.json.JSONArray().put(lote.getJSONObject(9).getString("id"))
      s.confirmar(JSONObject().put("recibidos", ids).put("descartados", descartado))
      igual(s.lote().length(), 2, "solo quedan dos")
    }

    caso("A+B · un HTTP exitoso sin cuerpo válido o sin guardado no es una posición confirmada") {
      val m = Mesa()
      m.reloj = 1_800_000_000_000L
      m.envio.alLeer(m.lectura())
      m.reloj += 100_000
      m.red.contesta = { RespuestaHttp(200, null, "<html>error</html>") }
      m.envio.alLeer(m.lectura(), true)
      m.reloj += 90_000
      m.red.contesta = { m.red.acuse(false) }
      m.envio.alLeer(m.lectura(), true)
      m.reloj += 10_000
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"guardado":true}""") }
      m.envio.alLeer(m.lectura(), true)
      igual(m.sensor.lote().length(), 1, "sigue el corte hasta obtener confirmación")
      igual(m.sensor.lote().getJSONObject(0).getLong("s"), 200L, "duración completa")
    }

    caso("A+B · una lectura repetida al recrear el proceso no duplica ni rejuvenece la fila") {
      for (viaje in listOf(null, "viaje-1")) {
        val m = Mesa(viaje = viaje)
        m.red.sinRed()
        m.envio.alLeer(m.lectura(edad = 2))
        val otro = Envio(m.red, m.cola, { m.sesion }, { m.reloj }, { _, _ -> }, {}, monotono = { m.reloj }, ubicacionLista = { true })
        m.reloj += 8_716
        otro.alLeer(m.lectura(edad = 8_718))
        igual(m.cola.tamano(), 1, "un solo pendiente")
        igual(m.cola.lote(1)[0].lectura.edadAlRecibirMs, 2L, "conserva la primera")
        m.cola.agregar(m.lectura(edad = 8_718), "viaje-2")
        igual(m.cola.tamano(), 2, "viajes distintos")
      }
    }

    caso("A+B · un 2xx inválido conserva el punto y todo el lote hasta el acuse completo") {
      for (cantidad in 1..2) {
        val m = Mesa()
        m.red.sinRed()
        m.rodar(cantidad)
        val invalidos = mutableListOf("", "<html>", "{}", """{"ok":false}""", """{"ok":"true"}""")
        if (cantidad > 1) invalidos.addAll(listOf("""{"ok":true}""", """{"ok":true,"recibidos":1}"""))
        for (cuerpo in invalidos) {
          m.red.contesta = { RespuestaHttp(200, null, cuerpo) }
          igual(m.envio.alVolverLaRed(), Envio.Resultado.REINTENTAR, "sin acuse $cuerpo")
          igual(m.cola.tamano(), cantidad, "ninguna pérdida")
        }
        m.red.conRed()
        igual(m.envio.alVolverLaRed(), Envio.Resultado.RECIBIDO, "acuse completo")
        igual(m.cola.tamano(), 0, "sin pendientes")
      }
    }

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
      igual(cuerpo.has("leidaEn"), false, "no confundir con el aviso de un botón")
      igual(cuerpo.getLong("instanteGps"), l.leidaEn, "hora GPS original")
      igual(m.envio.ultimoRecibidoEn, m.reloj, "último recibido")
    }

    for (desfase in listOf(-1L, 1L)) {
      caso("el lote conserva el instante GPS con un desfase de $desfase ms al medir la edad") {
        val m = Mesa()
        val a = m.lectura().copy(edadAlRecibirMs = 400L + desfase)
        val b = a.copy(leidaEn = a.leidaEn + 1L)
        m.cola.agregar(a, m.sesion!!.viajeId)
        m.cola.agregar(b, m.sesion!!.viajeId)
        m.reloj += 42_000L
        igual(m.envio.alVolverLaRed(), Envio.Resultado.RECIBIDO, "al volver la red")
        val puntos = m.puntos(0)
        igual(puntos.length(), 2, "dos instantes legítimos")
        for (i in 0..1) {
          val p = puntos.getJSONObject(i)
          igual(p.getLong("instanteGps"), a.leidaEn + i, "instante intacto")
          igual(p.getLong("edadMs"), 42_400L + desfase, "edad independiente")
          igual(p.getLong("enviadaEn"), m.reloj, "hora del envío")
          igual(p.has("leidaEn"), false, "sin marca de botón")
        }
      }
    }

    caso("sin hora GPS utilizable nunca inventa el instante con la edad") {
      val m = Mesa()
      for (sinHora in listOf(0L, -1L, Long.MAX_VALUE)) {
        val p = Envio.cuerpoDe(m.lectura().copy(leidaEn = sinHora), null, m.reloj)
        igual(p.has("instanteGps"), false, "hora ausente o fuera del rango exacto")
        igual(p.getLong("edadMs"), 400L, "edad sin tocar")
      }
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
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true}""") }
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
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true}""") }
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
          RespuestaHttp(200, null, """{"ok":true}""")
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
      m.red.contesta = { m.red.acuse(null) }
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
      m.red.contesta = { m.red.acuse(null) }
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
      m.red.contesta = { m.red.acuse(null) }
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
      m.red.actual = { RespuestaHttp(200, null, """{"operacion":null,"perdido":{"id":"viaje-de-prueba-1","motivo":"cancelado"}}""") }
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
      m.moverHora(-10 * 60_000L)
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

    caso("C-RESCATE-GPS · sin GPS: el teléfono dice que vive seis horas, espaciado, sin disfrazar la posición, y después calla") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura(edad = 400))
      val leida = m.reloj - 400
      val recibido = m.envio.ultimoRecibidoEn
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"lecturaVieja":true,"guardado":false}""") }
      val horas = mutableListOf<Long>()
      repeat(480) { // ocho horas
        m.reloj += Reglas.RELOJ_VIDA_MS
        val n = m.red.pedidos.size
        m.envio.alResponderFresca(null)
        if (m.red.pedidos.size > n) {
          horas.add(m.reloj)
          val c = m.red.pedidos.last().third
          igual(c.getLong("edadMs"), m.reloj - leida, "edad verdadera")
          igual(c.getBoolean("latido"), true, "va marcado")
        }
      }
      val huecos = horas.zipWithNext { a, b -> (b - a) / 1000 }
      // El primero es el latido de siempre, con la posición todavía buena.
      igual(huecos.drop(1).all { it in 100..240 }, true, "ni callado ni seguido: $huecos")
      igual(horas.size in 175..185, true, "peticiones (${horas.size})")
      igual((horas.last() - leida) in 21_400_000..21_600_000, true, "el último, dentro de las seis horas")
      igual(m.envio.ultimoRecibidoEn, recibido, "un contacto no cuenta como posición recibida")
      igual(m.cola.tamano(), 0, "no entra en la cola")
      // Vuelve el GPS: la primera lectura sale enseguida.
      m.red.conRed()
      m.reloj += 10_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "al volver el GPS")
    }

    for (viaje in listOf(null, "viaje-de-prueba-1")) {
      caso("C-RESCATE-GPS · diez puntos DISTINTOS que Android entrega tarde y juntos: no se pierde ninguno (viaje=$viaje)") {
        val m = Mesa(if (viaje == null) Modo.LIBRE else Modo.ACTIVO, viaje)
        // Libre, lo de siempre: solo cuenta moverse 250 m. Separados más que eso, en los dos modos salen todos.
        val paso = if (viaje == null) 0.003 else 0.0005
        repeat(10) { i -> m.envio.alLeer(m.lectura(lat = 10.0 + i * paso, edad = 200_000L - i * 5_000)) }
        igual(m.red.pedidos.map { it.third.getDouble("lat") }, (0 until 10).map { 10.0 + it * paso }, "los diez, en orden")
        igual(m.red.pedidos.none { it.third.has("latido") }, true, "como puntos")
      }
    }

    for (viaje in listOf(null, "viaje-de-prueba-1")) {
      caso("C-RESCATE-GPS · ubicación apagada o sin permiso: ni un contacto; al encenderla, sigue (viaje=$viaje)") {
        val m = Mesa(if (viaje == null) Modo.LIBRE else Modo.ACTIVO, viaje)
        m.envio.alLeer(m.lectura(edad = 400))
        val leida = m.reloj - 400
        m.ubicacionLista = false
        m.reloj += 600_000
        val n = m.red.pedidos.size
        repeat(20) {
          m.reloj += 60_000
          m.envio.alResponderFresca(null)
          m.envio.alLeer(m.lectura(edad = m.reloj - leida))
        }
        igual(m.red.pedidos.size, n, "peticiones con la ubicación apagada")
        m.ubicacionLista = true
        m.reloj += 60_000
        igual(m.envio.alResponderFresca(null), Envio.Resultado.LATIDO, "al encenderla")
      }
    }

    caso("C-RESCATE-GPS · el teléfono atrasa su hora una hora con una posición de tres: sale con tres, no con dos") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura(edad = 400))
      m.reloj += 3 * 3_600_000L
      m.moverHora(-3_600_000L)
      igual(m.envio.alResponderFresca(null), Envio.Resultado.LATIDO, "sale")
      igual(m.red.pedidos.last().third.getLong("edadMs"), 3 * 3_600_000L + 400, "tres horas son tres horas")
    }

    caso("C-RESCATE-GPS · la hora retrocede media hora con una posición de cincuenta minutos: sale con cincuenta") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura(edad = 400))
      m.reloj += 50 * 60_000L
      m.moverHora(-30 * 60_000L)
      igual(m.envio.tocaVida(), true, "el reloj de vida sigue pidiendo")
      m.envio.alResponderFresca(null)
      igual(m.red.pedidos.last().third.getLong("edadMs"), 50 * 60_000L + 400, "edad")
    }

    caso("C-RESCATE-GPS · la hora retrocede MÁS de lo transcurrido: edad verdadera, y el reloj de vida no se duerme") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura(edad = 400))
      m.reloj += 20 * 60_000L
      m.moverHora(-5 * 3_600_000L)
      igual(m.envio.tocaVida(), true, "el reloj de vida sigue pidiendo")
      m.envio.alResponderFresca(null)
      igual(m.red.pedidos.last().third.getLong("edadMs"), 20 * 60_000L + 400, "edad")
    }

    caso("C-RESCATE-GPS · proceso recién nacido: sin lectura no dice nada; con una que ya venía vieja, cuenta desde su edad") {
      val m = Mesa(Modo.LIBRE, null)
      igual(m.envio.alResponderFresca(null), Envio.Resultado.NADA, "sin lectura")
      igual(m.red.pedidos.size, 0, "peticiones sin lectura")
      m.envio.alLeer(m.lectura(edad = 30 * 60_000L))
      m.reloj += 10 * 60_000L
      m.moverHora(-3_600_000L)
      m.envio.alResponderFresca(null)
      igual(m.red.pedidos.last().third.getLong("edadMs"), 40 * 60_000L, "edad")
      m.reloj += 321 * 60_000L
      igual(m.envio.alResponderFresca(null), Envio.Resultado.NADA, "pasadas las seis horas")
    }

    caso("C-RESCATE-GPS · la lectura esperó en la fila del envío mientras se movía la hora: la espera también cuenta") {
      val m = Mesa(Modo.LIBRE, null)
      val l = m.lectura(edad = 400)
      m.reloj += 30_000
      m.moverHora(-3_600_000L)
      m.envio.alLeer(l)
      m.reloj += 10 * 60_000L
      m.envio.alResponderFresca(null)
      igual(m.red.pedidos.last().third.getLong("edadMs"), 10 * 60_000L + 30_400, "edad")
    }

    caso("C-RESCATE-GPS · «Arreglar» no espera el turno del rescate; el reloj de vida, sí") {
      with(PruebaRescate()) {
        val solicitud = SolicitudFresca(fuente, { true }, {}, { _, _ -> }, { l, _ -> salidas.add(l) }, {}, {})
        solicitud.pedir()
        google.last()(null); gps.last()(null)
        reloj += 60_000
        solicitud.pedir()
        google.last()(null)
        igual(gps.size, 1, "el reloj de vida, al minuto")
        solicitud.pedir(manual = true)
        google.last()(null)
        igual(gps.size, 2, "«Arreglar», enseguida")
        gps.last()(null)
        solicitud.pedir()
        google.last()(null)
        igual(gps.size, 2, "y solo esa vez")
      }
    }

    caso("C-RESCATE-GPS · se detiene justo mientras se pide el GPS: se suelta igual, no queda encendido") {
      with(PruebaRescate()) {
        alPedirGps = { fuente.detener() }
        pedir()
        google.single()(null)
        igual(cancelados, 1, "GPS soltado")
        igual(salidas, listOf<Lectura?>(null), "turno libre")
      }
    }

    caso("C-RESCATE-GPS · Google repite la misma posición vieja cada diez segundos: un contacto cada tanto, no una petición por lectura") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura(edad = 400))
      val leida = m.reloj - 400
      m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"lecturaVieja":true,"guardado":false}""") }
      repeat(60) { // diez minutos
        m.reloj += 10_000
        m.envio.alLeer(m.lectura(edad = m.reloj - leida))
      }
      val n = m.red.pedidos.size - 1
      igual(n in 5..10, true, "peticiones en diez minutos ($n)")
      igual(m.red.pedidos.last().third.getLong("edadMs") > 400_000, true, "con su edad")
      igual(m.sensor.lote().length(), 0, "un contacto no cierra el corte")
      // El corte queda contado con lo que pasó.
      m.red.conRed()
      m.reloj += 10_000
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "la fresca sale ya, aunque esté quieto")
      val corte = m.sensor.lote().getJSONObject(0)
      igual(corte.getJSONObject("antes").getJSONObject("durante").getInt("contactos"), n, "contactos en la bitácora")
    }

    caso("C-RESCATE-GPS · una posición vieja pero NUEVA (el GPS avanzó) sale como punto; la repetida no tapa a la rescatada") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura(edad = 400))
      m.reloj += 600_000
      igual(m.envio.alLeer(m.lectura(lat = 10.1, edad = 120_000)), Envio.Resultado.RECIBIDO, "atrasada, pero dice algo nuevo")
      igual(m.red.pedidos.last().third.has("latido"), false, "sale como punto")
      m.reloj += 10_000
      m.envio.alResponderFresca(m.lectura(lat = 10.2)) // el GPS la rescató
      m.reloj += 30_000
      m.envio.alLeer(m.lectura(lat = 10.1, edad = 160_000)) // Google sigue con la suya
      m.reloj += 30_000
      m.envio.alResponderFresca(null)
      igual(m.red.pedidos.last().third.getDouble("lat"), 10.2, "el latido lleva la más nueva")
    }

    caso("C-RESCATE-GPS · con la posición de más de seis horas no sale nada: con un día, el servidor la tomaría por fresca") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura(edad = 400))
      val n = m.red.pedidos.size
      m.reloj += 21_700_000
      igual(m.envio.alResponderFresca(null), Envio.Resultado.NADA, "seis horas")
      m.reloj += 86_400_000
      igual(m.envio.alResponderFresca(null), Envio.Resultado.NADA, "un día")
      igual(m.envio.alLeer(m.lectura(edad = 108_100_400)), Envio.Resultado.OMITIDO, "ni repetida por Google")
      igual(m.red.pedidos.size, n, "peticiones")
    }

    caso("C-RESCATE-GPS · el contacto oye «conectado: false» y apaga; con viaje, no") {
      for (viaje in listOf(null, "viaje-de-prueba-1")) {
        val m = Mesa(if (viaje == null) Modo.LIBRE else Modo.ACTIVO, viaje)
        m.envio.alLeer(m.lectura())
        m.reloj += 600_000
        m.red.contesta = { RespuestaHttp(200, null, """{"ok":true,"lecturaVieja":true,"guardado":false,"conectado":false}""") }
        m.envio.alResponderFresca(null)
        igual(m.red.pedidos.size, 2, "salió")
        igual(m.desconectadas, if (viaje == null) 1 else 0, "desconexión con viaje=$viaje")
      }
    }

    caso("C-RESCATE-GPS · el contacto que falla se repite en el toque siguiente") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura())
      m.red.sinRed()
      m.reloj += 600_000
      igual(m.envio.alResponderFresca(null), Envio.Resultado.REINTENTAR, "sin red")
      m.red.conRed()
      m.reloj += 60_000
      igual(m.envio.alResponderFresca(null), Envio.Resultado.LATIDO, "al minuto")
    }

    caso("C-RESCATE-GPS · sin red y con Google repitiendo: el contacto se intenta una vez por minuto, no con cada lectura") {
      val m = Mesa(Modo.LIBRE, null)
      m.envio.alLeer(m.lectura(edad = 400))
      val leida = m.reloj - 400
      m.red.sinRed()
      val antes = m.red.pedidos.size
      repeat(60) { // diez minutos
        m.reloj += 10_000
        m.envio.alLeer(m.lectura(edad = m.reloj - leida))
      }
      val n = m.red.pedidos.size - antes
      igual(n in 5..10, true, "intentos en diez minutos ($n)")
    }

    caso("C-RESCATE-GPS · Google da una fresca: no se toca el GPS") {
      with(PruebaRescate()) {
        pedir()
        google.single()(lectura(300))
        topes.forEach { it() }
        igual(gps.size, 0, "GPS")
        igual(salidas.map { it?.edadAlRecibirMs }, listOf(300L), "una sola respuesta")
      }
    }

    for (que in listOf("nula", "vieja", "imposible", "no contesta")) {
      caso("C-RESCATE-GPS · Google $que: se le pide UNA al GPS, con tope, y manda la del GPS") {
        with(PruebaRescate()) {
          fuente.iniciar({}, {})
          pedir()
          when (que) {
            "nula" -> google.single()(null)
            "vieja" -> google.single()(lectura(Reglas.LECTURA_VIEJA_MS + 1))
            "imposible" -> google.single()(lectura(100).copy(precisionM = 250_000.0))
            else -> topes.single()()
          }
          igual(topesGps, listOf(Reglas.RESCATE_GPS_TOPE_MS), "un pedido con su tope")
          igual(salidas.size, 0, "todavía no contesta")
          gps.single()(lectura(200, lat = 10.5))
          google.single()(lectura(50)) // Google tarde: ya no cuenta
          gps.single()(null)
          igual(salidas.map { it?.lat }, listOf(10.5), "una sola respuesta, la del GPS")
          igual(suscripciones, 1, "la suscripción es una y no se tocó")
          igual(paradas, 0, "sin quitarla")
          igual(dichos, listOf(true), "queda dicho que rescató")
        }
      }
    }

    caso("C-RESCATE-GPS · si el GPS tampoco da: contesta lo de Google y el siguiente rescate se espacia") {
      with(PruebaRescate()) {
        val pedidos = (0 until 31).map { // media hora de reloj de vida
          val n = gps.size
          pedir()
          google.last()(lectura(900_000))
          if (gps.size > n) gps.last()(null)
          reloj += 60_000
          gps.size - n
        }
        igual(salidas.size, 31, "siempre contesta")
        igual(salidas.all { it?.edadAlRecibirMs == 900_000L }, true, "con lo que había, sin inventar")
        igual(pedidos.sum(), 5, "rescates en media hora: a los 0, 2, 6, 14 y 24 minutos")
        igual(dichos.any { it }, false, "ninguno sirvió")
        // Uno que sirve pone la espera en cero.
        reloj += 600_000
        pedir(); google.last()(null); gps.last()(lectura(100))
        reloj += 60_000
        val n = gps.size
        pedir(); google.last()(null)
        igual(gps.size, n + 1, "al minuto, otra vez")
      }
    }

    caso("C-RESCATE-GPS · al detener la fuente se cancela el rescate y se libera el turno") {
      with(PruebaRescate()) {
        pedir()
        google.single()(null)
        fuente.detener()
        igual(cancelados, 1, "GPS soltado")
        igual(paradas, 1, "suscripción quitada")
        igual(salidas, listOf<Lectura?>(null), "turno libre")
        gps.single()(lectura(10))
        igual(salidas.size, 1, "la tardía no cuenta")
      }
    }

    caso("C-RESCATE-GPS · se desconecta mientras Google no contesta: nunca se enciende el GPS después") {
      with(PruebaRescate()) {
        pedir()
        fuente.detener()
        igual(salidas, listOf<Lectura?>(null), "turno libre")
        topes.single()()
        google.single()(null)
        igual(gps.size, 0, "GPS después de parar")
        igual(salidas.size, 1, "una sola respuesta")
      }
    }

    caso("C-RESCATE-GPS · «Arreglar» y el reloj esperan a Google más el GPS, no cortan el rescate a los diez segundos") {
      var tope = 0L
      val f = PruebaRescate().fuente
      SolicitudFresca(f, { true }, {}, { t, _ -> tope = t }, { _, _ -> }, {}, {}).pedir()
      igual(tope >= Reglas.TOPE_LECTURA_FRESCA_MS + Reglas.RESCATE_GPS_TOPE_MS, true, "tope del turno ($tope)")
      igual(tope < Reglas.CANDADO_TOPE_MS, true, "dentro del candado de energía ($tope)")
    }

    caso("C-RESCATE-GPS · varios envíos sin ninguna respuesta: Android revisa la red, una vez cada tanto; un 500 no cuenta") {
      val m = Mesa(Modo.LIBRE, null)
      m.red.sinRed()
      repeat(60) { m.reloj += 10_000; m.envio.alLeer(m.lectura()) } // diez minutos
      igual(m.avisosRed, 2, "avisos en diez minutos")
      val otra = Mesa(Modo.LIBRE, null)
      otra.red.contesta = { RespuestaHttp(500, null, "{}") }
      repeat(60) { otra.reloj += 10_000; otra.envio.alLeer(otra.lectura()) }
      igual(otra.avisosRed, 0, "el servidor contestó: la red sirve")
    }

    caso("C-RESCATE-GPS · la red se desbloquea o vuelve a tener salida: cuenta como que volvió, una vez por cambio") {
      val e = EstadoRed()
      igual(e.alValidar(true), false, "la de siempre, ya con salida")
      igual(e.alBloquear(false), false, "nunca estuvo bloqueada")
      igual(e.alBloquear(true), false, "se bloqueó")
      igual(e.bloqueada, true, "queda dicho")
      igual(e.alBloquear(true), false, "sigue")
      igual(e.alBloquear(false), true, "se desbloqueó")
      igual(e.alBloquear(false), false, "no se repite")
      igual(e.alValidar(false), false, "sin salida")
      igual(e.alValidar(true), true, "volvió la salida")
      igual(e.alValidar(true), false, "un cambio de señal no es otra vuelta")
      e.otraRed()
      igual(e.validada to e.bloqueada, null to null, "otra red: se empieza de nuevo")
    }

    caso("C-RESCATE-GPS · la bitácora dice qué pasó DURANTE el corte: rescates, red sin salida y red bloqueada") {
      val m = Mesa(Modo.LIBRE, null)
      m.reloj = 1_800_000_000_000L
      m.telefono = JSONObject().put("red", "wifi").put("redValidada", true)
      m.envio.alLeer(m.lectura())
      m.red.sinRed()
      m.telefono = JSONObject().put("red", "wifi").put("redValidada", false)
      m.reloj += 60_000
      m.envio.alLeer(m.lectura(), true)
      m.telefono = JSONObject().put("red", "ninguna").put("redBloqueada", true)
      m.reloj += 60_000
      m.envio.alLeer(m.lectura(), true)
      m.envio.alRescatar(true)
      m.envio.alRescatar(false)
      m.reloj += 120_000
      m.red.conRed()
      m.envio.alLeer(m.lectura(), true)
      val c = m.sensor.lote().getJSONObject(0)
      igual(c.getString("causa"), "internet", "Android decía que no había red")
      igual(c.getJSONObject("antes").getBoolean("redValidada"), true, "cómo estaba antes")
      val d = c.getJSONObject("antes").getJSONObject("durante")
      igual(d.getInt("sinSalida"), 1, "red sin salida")
      igual(d.getInt("bloqueada"), 1, "red bloqueada para Driver")
      igual(d.getInt("rescates"), 1, "rescates que sirvieron")
      igual(d.getInt("rescatesFallidos"), 1, "rescates que no")
      // El corte siguiente empieza limpio.
      m.reloj += 200_000
      m.envio.alLeer(m.lectura(), true)
      igual(m.sensor.lote().getJSONObject(1).getJSONObject("antes").has("durante"), false, "sin arrastre")
    }

    /**
     * Los tres cortes que llegaban iguales a la bitácora (lecturas, `vieja` alta, ningún fallo de red).
     * Cuatro minutos sin entregar nada y, de golpe, 24 puntos tomados cada diez segundos.
     */
    fun corteEnBloque(durmio: Boolean, conReloj: Boolean): JSONObject {
      val m = Mesa(Modo.LIBRE, null)
      m.reloj = 1_800_000_000_000L
      m.dormido = 0
      m.envio.alLeer(m.lectura())
      m.red.contesta = {
        val vieja = m.red.pedidos.last().third.getLong("edadMs") > Reglas.LECTURA_VIEJA_MS
        RespuestaHttp(200, null, JSONObject().put("ok", true).put("guardado", !vieja).put("lecturaVieja", vieja).toString())
      }
      repeat(8) {
        m.reloj += 30_000
        if (conReloj) m.envio.tocaEnvio()
      }
      if (durmio) m.dormido = 238_000
      for (n in 23 downTo 0) m.envio.alLeer(m.lectura(lat = 10.0 + n * 0.00001, edad = n * 10_000L + 400))
      val c = m.sensor.lote().getJSONObject(0)
      igual(c.getJSONObject("tramo").getInt("vieja"), 15, "las que el servidor llama viejas")
      igual(c.getJSONObject("tramo").getInt("sinRed"), 0, "sin fallos de red")
      return c.getJSONObject("antes").getJSONObject("durante")
    }

    caso("C-ENTREGA-EN-BLOQUE · la bitácora distingue el proceso congelado, el teléfono dormido y Google que entrega tarde") {
      val congelado = corteEnBloque(durmio = false, conReloj = false)
      igual(congelado.getInt("silencioS"), 240, "congelado: Driver no ejecutó nada")
      igual(congelado.getInt("dormidoS"), 0, "congelado: el procesador estaba despierto")
      igual(congelado.getInt("atrasoS"), 230, "edad de la más atrasada al llegar")
      val dormido = corteEnBloque(durmio = true, conReloj = false)
      igual(dormido.getInt("silencioS"), 240, "dormido: Driver tampoco ejecutó")
      igual(dormido.getInt("dormidoS"), 238, "dormido: el procesador también")
      val tarde = corteEnBloque(durmio = false, conReloj = true)
      igual(tarde.getInt("silencioS"), 30, "Google tarde: el reloj de Driver siguió tocando")
      igual(tarde.getInt("atrasoS"), 230, "Google tarde: atraso")
    }

    caso("C-ENTREGA-EN-BLOQUE · cada corte mide lo suyo, sin arrastrar lo del anterior") {
      val m = Mesa(Modo.LIBRE, null)
      m.reloj = 1_800_000_000_000L
      m.dormido = 0
      m.envio.alLeer(m.lectura())
      m.reloj += 300_000
      m.dormido = 290_000
      m.envio.alLeer(m.lectura(), true)
      repeat(7) {
        m.reloj += 30_000
        m.envio.tocaEnvio()
      }
      m.envio.alLeer(m.lectura(), true)
      val d = m.sensor.lote().getJSONObject(1).getJSONObject("antes").getJSONObject("durante")
      igual(d.getInt("dormidoS"), 0, "sin arrastre del sueño anterior")
      igual(d.getInt("silencioS"), 30, "sin arrastre del silencio anterior")
      igual(d.getInt("atrasoS"), 0, "sin arrastre del atraso anterior")
    }

    val si = """{"si":true,"marcas":[]}"""
    caso("C-MODO-DESPIERTO · nace apagado: un servidor que no lo dice, o que dice algo raro, no toma nada") {
      for (dice in listOf(null, "{}", """{"si":"quizas","marcas":[]}""", """{"si":true}""", """{"si":true,"marcas":["TECNO"]}""")) {
        val m = Mesa(Modo.LIBRE, null)
        m.experimento(dice)
        m.envio.alLeer(m.lectura())
        m.prueba.renovar()
        igual(m.candado.toList(), emptyList<String>(), "candado con $dice")
        igual(m.prueba.grupo, null, "grupo con $dice")
      }
    }

    caso("C-MODO-DESPIERTO · lo pide el servidor: se toma, se renueva con el reloj y se suelta apenas deja de pedirlo") {
      val m = Mesa(Modo.LIBRE, null)
      m.experimento("""{"si":true,"marcas":["tecno","honor"]}""")
      m.envio.alLeer(m.lectura())
      igual(m.prueba.grupo, "despierto", "grupo")
      m.reloj += Reglas.RELOJ_ENVIO_MS
      m.prueba.renovar()
      igual(m.candado.toList(), listOf("tomar", "tomar"), "tomado y renovado")
      m.experimento(null)
      m.reloj += 61_000
      igual(m.envio.alResponderFresca(null), Envio.Resultado.LATIDO, "la respuesta del latido también lo dice")
      igual(m.candado.last(), "no_pedido", "soltado al apagarlo")
      igual(m.prueba.grupo, null, "sin grupo")
    }

    caso("C-MODO-DESPIERTO · el grupo de comparación no toma nada y queda dicho cuál es") {
      val m = Mesa(Modo.LIBRE, null)
      m.experimento("""{"si":false,"marcas":[]}""")
      m.envio.alLeer(m.lectura())
      m.prueba.renovar()
      igual(m.prueba.grupo, "control", "grupo")
      igual(m.candado.toList(), emptyList<String>(), "candado")
    }

    caso("C-MODO-DESPIERTO · nunca queda huérfano: sin primer plano, sin respuestas o al parar, se suelta") {
      igual(Reglas.DESPIERTO_TOPE_MS >= 2 * Reglas.RELOJ_ENVIO_MS, true, "aguanta un toque perdido")
      val sinPlano = Mesa(Modo.LIBRE, null)
      sinPlano.experimento(si)
      sinPlano.envio.alLeer(sinPlano.lectura())
      sinPlano.primerPlano = false
      sinPlano.prueba.renovar()
      igual(sinPlano.candado.toList(), listOf("tomar", "sin_primer_plano"), "sin primer plano")

      val callado = Mesa(Modo.LIBRE, null)
      callado.experimento(si)
      callado.envio.alLeer(callado.lectura())
      callado.reloj += Reglas.DESPIERTO_VIGENCIA_MS - 1
      callado.prueba.renovar()
      igual(callado.candado.last(), "tomar", "todavía vale")
      callado.reloj += 1
      callado.prueba.renovar()
      igual(callado.candado.last(), "sin_respuesta", "nadie lo confirma")

      val parado = Mesa(Modo.LIBRE, null)
      parado.experimento(si)
      parado.envio.alLeer(parado.lectura())
      parado.prueba.parar()
      igual(parado.candado.last(), "servicio_parado", "al parar")
      // Una petición que estaba en la calle contesta después de desconectarse.
      parado.prueba.alResponder("""{"ok":true,"despierto":$si}""")
      parado.prueba.renovar()
      igual(parado.candado.toList(), listOf("tomar", "servicio_parado"), "no lo vuelve a tomar")
    }

    caso("C-MODO-DESPIERTO · si el experimento falla, la posición sale igual, la cola se vacía y queda dicho") {
      val m = Mesa(Modo.LIBRE, null)
      m.experimento(si)
      m.avisoRoto = true
      igual(m.envio.alLeer(m.lectura()), Envio.Resultado.RECIBIDO, "el envío")
      igual(m.cola.tamano(), 0, "la cola se soltó")
      igual(m.envio.fallosSeguidos, 0, "no cuenta como fallo de red")
      igual(m.envio.ultimoRecibidoEn, m.reloj, "el acuse vale")
      m.reloj += 61_000
      igual(m.envio.alResponderFresca(null), Envio.Resultado.LATIDO, "el latido")
      igual(m.envio.ultimoLatidoEn, m.reloj, "el acuse del latido vale")
      igual(m.notas.count { it == "despierto_fallo · respuesta · IllegalStateException" }, 2, "queda registrado")
    }

    caso("C-MODO-DESPIERTO · si el candado falla al renovar o al parar, no sale de ahí y queda dicho") {
      val m = Mesa(Modo.LIBRE, null)
      m.experimento(si)
      m.envio.alLeer(m.lectura())
      m.candadoRoto = true
      m.prueba.renovar()
      m.prueba.parar()
      igual(m.notas.count { it == "despierto_fallo · renovar · IllegalStateException" }, 2, "queda registrado")
      m.candadoRoto = false
      m.prueba.renovar()
      igual(m.candado.count { it == "tomar" }, 1, "parado sigue parado")
    }

    caso("C-MODO-DESPIERTO · lo que queda al desconectarse no se le pega a la persona siguiente") {
      val suya = """{"cortes":[{"id":"corte-de-a"}],"espera":{"grupo":"despierto","ms":60000,"pct":2},"inicio":5,"ultima":7,"antes":{"bateria":50}}"""
      for (motivo in listOf("desconectado", "sesion_terminada", "desconectado_por_servidor")) {
        val queda = LibretaGuardada("a", suya).alCerrar(motivo)!!
        igual(queda.para("b"), null, "$motivo: otra persona no la lee")
        // Ni su dueño recupera los cortes ni el corte a medias: solo la suma de batería.
        igual(JSONObject(queda.para("a")!!).keySet(), setOf("espera"), "$motivo: lo que queda")
        // Entra la otra persona con ese disco: su bitácora empieza de cero.
        var disco = ""
        val deB = SensorCortes(leer = { queda.para("b") }, guardar = { disco = it }, reloj = { 1_800_000_000_000L }, ficha = { JSONObject() })
        igual(deB.lote().length(), 0, "$motivo: sin cortes ajenos")
        deB.recibido(false, null)
        igual(disco.contains("despierto") || disco.contains("corte-de-a"), false, "$motivo: nada ajeno en lo que guarda")
      }
      val relevo = LibretaGuardada("a", suya).alCerrar("cambio_de_motor")!!
      igual(JSONObject(relevo.para("a")!!).keySet(), setOf("cortes", "espera"), "el relevo conserva los cortes")
      igual(relevo.para("b"), null, "tampoco en el relevo")
      igual(LibretaGuardada("a", """{"cortes":[],"inicio":5}""").alCerrar("desconectado"), null, "sin batería no queda nada")
      igual(LibretaGuardada(null, suya).alCerrar("desconectado"), null, "sin dueño no queda nada")
      igual(LibretaGuardada(null, suya).para("a"), null, "sin dueño nadie la lee")
    }

    caso("C-MODO-DESPIERTO · el corte dice en qué grupo iba, cuánto se retuvo y la batería gastada esperando") {
      val m = Mesa(Modo.LIBRE, null)
      m.reloj = 1_800_000_000_000L
      fun tel(pct: Int, cargando: Boolean = false) {
        m.telefono = JSONObject().put("bateria", pct).put("cargando", cargando).put("prueba", "despierto")
      }
      fun pasa(ms: Long) { m.reloj += ms; m.envio.alLeer(m.lectura(), true) }
      tel(80); pasa(0)
      tel(79); pasa(120_000)
      // Cargando: ese tramo y el que lo sigue no cuentan. Tampoco uno en que la batería subió.
      tel(79, true); pasa(120_000)
      tel(79); pasa(120_000)
      tel(90); pasa(120_000)
      tel(88); m.retenidoMs = 200_000; pasa(300_000)
      val antes = m.sensor.lote().getJSONObject(0).getJSONObject("antes")
      igual(antes.getString("prueba"), "despierto", "grupo")
      val d = antes.getJSONObject("durante")
      igual(d.getInt("retenidoS"), 200, "retenido")
      igual(d.getInt("esperaS"), 420, "esperando, sin lo cargado")
      igual(d.getInt("esperaPct"), 3, "puntos de batería")
      // El corte siguiente empieza de cero: sumar las filas no cuenta nada dos veces.
      tel(87); pasa(300_000)
      val otro = m.sensor.lote().getJSONObject(1).getJSONObject("antes").getJSONObject("durante")
      igual(otro.has("retenidoS"), false, "sin arrastre de lo retenido")
      igual(otro.getInt("esperaS"), 300, "sin arrastre de la espera")
      igual(otro.getInt("esperaPct"), 1, "sin arrastre de la batería")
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
        igual(m.envio.alLeer(m.lectura()), if (cuerpo == "basura") Envio.Resultado.REINTENTAR else Envio.Resultado.RECIBIDO, "resultado con $cuerpo")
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
      m.red.contesta = {
        val recibidos = m.red.pedidos.last().third.getJSONArray("puntos").length()
        RespuestaHttp(200, null, """{"ok":true,"recibidos":$recibidos,"conectado":false}""")
      }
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

    caso("C-BURBUJA-DRIVER · nace apagada: sin el campo, o con uno que no se entiende, no sale ni se anota") {
      for (cuerpo in listOf("", "no es json", """{"ok":true}""", """{"burbuja":true}""", """{"burbuja":{"si":"true"}}""", """{"burbuja":{}}""")) {
        val b = PruebaBurbuja()
        b.modo.alResponder(cuerpo)
        b.modo.mirar()
        igual(b.hechos.toList(), emptyList<String>(), "ventana con $cuerpo")
        igual(b.modo.estado, null, "estado con $cuerpo")
      }
    }

    caso("C-BURBUJA-DRIVER · el grupo de comparación nunca la ve y queda dicho, tenga o no el permiso") {
      for (permiso in listOf(true, false)) {
        val b = PruebaBurbuja()
        b.permiso = permiso
        b.dice("false")
        b.modo.mirar()
        igual(b.hechos.toList(), emptyList<String>(), "ventana")
        igual(b.modo.estado, "control", "estado")
      }
    }

    caso("C-BURBUJA-DRIVER · sale al dejar Driver, se va al volver, y se va cuando el servidor la apaga") {
      val b = PruebaBurbuja()
      b.alFrente = true
      b.dice("true")
      igual(b.hechos.toList(), emptyList<String>(), "con Driver al frente no sale")
      igual(b.modo.estado, "oculta", "al frente")
      b.alFrente = false
      b.modo.mirar()
      b.modo.mirar()
      b.dice("true")
      igual(b.hechos.toList(), listOf("poner"), "una sola")
      igual(b.modo.estado, "visible", "detrás")
      b.alFrente = true
      b.modo.mirar()
      igual(b.hechos.last(), "quitar", "volvió a Driver")
      b.alFrente = false
      b.modo.mirar()
      b.dice(null)
      igual(b.hechos.toList(), listOf("poner", "quitar", "poner", "quitar"), "apagada por el servidor")
      igual(b.modo.estado, null, "sin experimento")
      b.dice("true")
      b.dice("false")
      igual(b.hechos.last(), "quitar", "pasó al grupo de comparación")
    }

    caso("C-BURBUJA-DRIVER · sin permiso, o sin primer plano, no sale; al tenerlos, sale sola") {
      val b = PruebaBurbuja()
      b.permiso = false
      b.dice("true")
      igual(b.modo.estado, "sin_permiso", "falta el permiso")
      igual(b.hechos.size, 0, "no lo intenta")
      b.permiso = true
      b.modo.mirar()
      igual(b.modo.estado, "visible", "lo dio")
      b.permiso = false
      b.modo.mirar()
      igual(b.hechos.last(), "quitar", "lo quitó en los ajustes")
      igual(b.modo.estado, "sin_permiso", "queda dicho")
      val c = PruebaBurbuja()
      c.conectado = false
      c.dice("true")
      igual(c.hechos.size, 0, "sin primer plano")
      igual(c.modo.estado, "oculta", "estado sin primer plano")
    }

    caso("C-BURBUJA-DRIVER · la que quitó el conductor no vuelve en esa conexión, tampoco si renace el servicio") {
      val b = PruebaBurbuja()
      b.dice("true")
      b.modo.esconder()
      b.modo.mirar()
      b.dice(null)
      b.dice("true")
      igual(b.hechos.toList(), listOf("poner", "quitar"), "no vuelve")
      igual(b.guardada, 1, "queda guardado")
      igual(b.modo.estado, "oculta", "estado")
      val renacido = PruebaBurbuja(escondida = true)
      renacido.dice("true")
      igual(renacido.hechos.size, 0, "renacido")
    }

    caso("C-BURBUJA-DRIVER · parar es definitivo, también con órdenes esperando en el hilo de la pantalla") {
      val b = PruebaBurbuja()
      b.diferido = true
      b.dice("true")
      b.correrHilo()
      igual(b.hechos.toList(), listOf("poner"), "a la vista")
      b.modo.mirar()
      b.modo.esconder()
      b.modo.parar()
      b.dice(null)
      b.dice("true")
      b.correrHilo()
      igual(b.hechos.toList(), listOf("poner", "quitar"), "quitada una vez y para siempre")
      igual(b.guardada, 0, "lo que llega tarde no se le pega a la conexión siguiente")
      // Encendida y apagada antes de que el hilo de la pantalla corra: manda lo último.
      val c = PruebaBurbuja()
      c.diferido = true
      c.dice("true")
      c.dice(null)
      c.correrHilo()
      igual(c.hechos.size, 0, "manda la última respuesta")
    }

    caso("C-BURBUJA-DRIVER · si la ventana falla, la posición sale igual, no se insiste sin fin y queda dicho") {
      val b = PruebaBurbuja()
      b.rota = true
      val red = Doble()
      red.contesta = { RespuestaHttp(200, null, """{"ok":true,"guardado":true,"burbuja":{"si":true}}""") }
      val cola = ColaEnMemoria()
      val sesion = DatosSesion("ficha-de-prueba", "https://servidor.invalid", Modo.LIBRE, null)
      val envio = Envio(red, cola, { sesion }, { 1_000_000L }, { _, _ -> }, {}, monotono = { 1_000_000L },
        ubicacionLista = { true }, alResponder = b.modo::alResponder)
      igual(envio.alLeer(Lectura(10.0, -67.0, 8.0, false, 999_600L, 1_000_000L, 400)), Envio.Resultado.RECIBIDO, "el envío")
      igual(cola.tamano(), 0, "la cola se soltó")
      repeat(10) { b.modo.mirar() }
      igual(b.notas.size, ModoBurbuja.TOPE_FALLOS, "intentos")
      igual(b.modo.estado, "oculta", "nunca dice visible sin estarlo")
      // La de otro núcleo, puesta, que Android ya había quitado: parar tampoco lanza.
      val c = PruebaBurbuja()
      c.dice("true")
      c.rota = true
      c.modo.parar()
      igual(c.modo.estado, "oculta", "quitada")
      while (c.luego.isNotEmpty()) c.segundo()
      igual(c.notas.size, 1, "queda dicho")
      // En el teléfono corre después, en el hilo principal: si saliera de ahí, cerraría Driver.
      val d = PruebaBurbuja()
      d.rota = true
      d.diferido = true
      d.dice("true")
      d.correrHilo()
      igual(d.notas.size, 1, "tampoco sale del hilo de la pantalla")
    }

    caso("C-BURBUJA-DRIVER · la oferta se ve mientras su aviso está puesto, y luego vuelve a lo normal sola") {
      val b = PruebaBurbuja()
      b.dice("true")
      repeat(10) { b.segundo() }
      igual(b.luego.size, 0, "sin oferta no se queda mirando")
      // El aviso tarda un momento en salir en la bandeja.
      b.modo.alAvisarOferta()
      b.modo.alAvisarOferta()
      igual(b.luego.size, 1, "una sola mirada en marcha")
      b.oferta = true
      repeat(5) { b.segundo() }
      igual(b.hechos.toList(), listOf("poner", "oferta"), "se pinta una vez")
      b.oferta = false
      b.segundo()
      igual(b.hechos.last(), "normal", "venció o la respondió")
      igual(b.luego.size, 0, "deja de mirar")
      // Sale de Driver con la oferta viva: aparece ya pintada; al volver, se quita y no sigue mirando.
      b.oferta = true
      b.alFrente = true
      b.modo.mirar()
      b.alFrente = false
      b.modo.mirar()
      igual(b.hechos.takeLast(2), listOf("poner", "oferta"), "nace con la oferta")
      b.alFrente = true
      b.modo.mirar()
      b.segundo()
      igual(b.hechos.last(), "quitar", "quitada")
      igual(b.luego.size, 0, "sin burbuja no mira")
    }

    caso("C-BURBUJA-DRIVER · una oferta no la hace salir a quien no la tiene, la quitó o es de comparación") {
      for (si in listOf(null, "false")) {
        val b = PruebaBurbuja()
        b.oferta = true
        b.dice(si)
        b.modo.alAvisarOferta()
        igual(b.miradasOferta, 0, "miradas con $si")
      }
      val b = PruebaBurbuja()
      b.dice("true")
      b.modo.esconder()
      val antes = b.miradasOferta
      b.modo.alAvisarOferta()
      repeat(3) { b.segundo() }
      igual(b.miradasOferta, antes, "escondida")
      igual(b.hechos.last(), "quitar", "sigue escondida")
    }

    caso("C-BURBUJA-DRIVER · el registro solo guarda ochenta líneas: salir y volver de Driver no gasta ninguna") {
      val b = PruebaBurbuja()
      b.dice("true")
      repeat(100) {
        b.alFrente = !b.alFrente
        b.modo.mirar()
      }
      igual(b.registro.toList(), emptyList<String>(), "cien idas y vueltas")
      b.permiso = false
      b.modo.mirar()
      b.modo.mirar()
      igual(b.registro.toList(), listOf("permiso_perdido"), "una vez")
      b.permiso = true
      b.modo.mirar()
      b.modo.esconder()
      igual(b.registro.toList(), listOf("permiso_perdido", "escondida"), "la quitó la persona")
      val c = PruebaBurbuja()
      c.dice("true")
      c.modo.parar()
      igual(c.registro.toList(), emptyList<String>(), "desconectarse no se anota aquí")
    }

    caso("C-BURBUJA-DRIVER · soltarla en la zona de abajo la quita; en otro sitio se pega al borde más cercano") {
      igual(ModoBurbuja.sobreLaZona(500f, 2000f, 540f, 2010f, 60f), true, "encima")
      igual(ModoBurbuja.sobreLaZona(500f, 1800f, 540f, 2010f, 60f), false, "lejos")
      igual(ModoBurbuja.masCercaDeLaDerecha(300, 100, 1000), false, "izquierda")
      igual(ModoBurbuja.masCercaDeLaDerecha(600, 100, 1000), true, "derecha")
      // Visto en el emulador: tras una oferta (más ancha) reaparecía separada del borde.
      igual(ModoBurbuja.alBorde(true, 400, 1000), 600, "ancha, a la derecha")
      igual(ModoBurbuja.alBorde(true, 100, 1000), 900, "angosta otra vez, pegada")
      igual(ModoBurbuja.alBorde(false, 400, 1000), 0, "a la izquierda")
      igual(ModoBurbuja.dentro(1900, 100, 1000), 900, "girada, no se sale por abajo")
      igual(ModoBurbuja.dentro(300, 100, 1000), 300, "si cabe, no se mueve")
    }

    caso("C-BURBUJA-DRIVER · cada envío sin respuesta dice su clase, contada dentro del corte") {
      val clases = listOf(
        java.net.UnknownHostException("Unable to resolve host") to "dns",
        java.net.ConnectException("Failed to connect").apply { initCause(IOException("isConnected failed: ECONNREFUSED (Connection refused)")) } to "rechazada",
        java.net.ConnectException("connect failed: ENETUNREACH (Network is unreachable)") to "otra",
        java.net.ConnectException("connect failed: ETIMEDOUT (Connection timed out)") to "tiempo",
        javax.net.ssl.SSLHandshakeException("Trust anchor for certification path not found") to "tls",
        javax.net.ssl.SSLException("Read error: I/O error during system call, Software caused connection abort") to "otra",
        java.net.SocketTimeoutException("timeout") to "tiempo",
        java.io.InterruptedIOException("timeout") to "tiempo",
        IOException("unexpected end of stream") to "otra",
      )
      for ((e, clase) in clases) igual(ClaseRed.de(e), clase, e.toString())
      val m = Mesa(Modo.LIBRE, null)
      m.reloj = 1_800_000_000_000L
      m.telefono = JSONObject().put("bateria", 50).put("burbuja", "visible")
      m.envio.alLeer(m.lectura())
      for ((e, _) in clases) {
        m.red.contesta = { throw e }
        m.reloj += 120_000
        m.envio.alVolverLaRed()
        m.envio.alLeer(m.lectura(), forzada = true)
      }
      // Un acuse que no se entiende sí tuvo respuesta: no es un fallo de red.
      m.red.contesta = { RespuestaHttp(200, null, "raro") }
      m.envio.alVolverLaRed()
      m.red.conRed()
      m.envio.alVolverLaRed()
      val antes = m.sensor.lote().getJSONObject(0).getJSONObject("antes")
      igual(antes.getString("burbuja"), "visible", "cómo iba la burbuja")
      val c = antes.getJSONObject("durante").getJSONObject("clase")
      igual(c.keySet(), setOf("dns", "rechazada", "tls", "tiempo", "otra"), "clases")
      igual(c.keySet().sumOf { c.getInt(it) }, m.sensor.lote().getJSONObject(0).getJSONObject("tramo").let { it.getInt("sinRed") + it.getInt("tiempoAgotado") } - 1, "una por fallo de red")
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
