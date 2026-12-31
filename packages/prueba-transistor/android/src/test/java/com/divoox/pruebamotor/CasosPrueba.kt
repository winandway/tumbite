package com.divoox.pruebamotor

import com.divoox.rastreo.DatosSesion
import com.divoox.rastreo.Modo
import com.divoox.rastreo.RespuestaHttp
import com.divoox.rastreo.Transporte
import java.io.IOException
import kotlin.system.exitProcess
import org.json.JSONArray
import org.json.JSONObject

/** Los casos del adaptador y de la medida. Se corren con scripts/prueba-transistor/casos.sh. */
object CasosPrueba {
  private var rojos = 0
  private var total = 0
  private fun caso(nombre: String, espera: Any?, hay: Any?) {
    total += 1
    if (espera == hay) return
    rojos += 1
    println("ROJO · $nombre: se esperaba <$espera> y hay <$hay>")
  }

  private const val T0 = 1_800_000_000_000L
  private const val GUARDADO = """{"ok":true,"guardado":true,"conectado":true}"""

  private class Mundo(var datos: DatosSesion? = DatosSesion("TOKEN-SECRETO", "https://staging.tumbite.com", Modo.LIBRE, null)) :
    Transporte {
    var t = T0
    val salio = ArrayList<Pair<String, JSONObject>>()
    val medidas = ArrayList<Entrega>()
    var paro: String? = null
    var perdido: String? = null
    var contesta: (String, JSONObject) -> RespuestaHttp = { _, _ -> RespuestaHttp(200, null, GUARDADO) }
    val puerta = Adaptador(this, { datos }, { t }, { t }, { medidas.add(it) }, { paro = it; datos = null }, { perdido = it })

    override fun post(url: String, token: String, cuerpo: String): RespuestaHttp {
      val c = JSONObject(cuerpo)
      salio.add(url to c)
      return contesta(url, c)
    }

    override fun get(url: String, token: String) = throw IOException("no se usa")
    fun manda(vararg r: JSONObject) = puerta.recibir(JSONObject().put("location", JSONArray(r.toList())).toString())
  }

  /** Un registro como los que publica el SDK, con su sello de reloj de arranque. */
  private fun registro(
    leida: Long,
    recibida: Long = leida,
    lat: Double = 8.6,
    lng: Double = -71.6,
    extras: JSONObject? = null,
    sello: Boolean = true,
    uuid: String = "u$leida-$recibida-$lat",
  ) = JSONObject()
    .put("timestamp", leida).put("recorded_at", recibida).put("age", (recibida - leida) / 1000.0)
    .put("uuid", uuid)
    .put("coords", JSONObject().put("latitude", lat).put("longitude", lng).put("accuracy", 7.5))
    .also {
      if (extras != null) it.put("extras", extras)
      if (sello) it.put("timestampMeta", JSONObject()
        .put("systemClockElaspsedRealtime", 900_000 + recibida - leida).put("elapsedRealtime", 900_000))
    }

  private fun formato() {
    val m = Mundo()
    m.t = T0 + 400
    val r = m.manda(registro(T0, T0 + 100))
    val (url, c) = m.salio.single()
    caso("formato: la ruta de siempre", "https://staging.tumbite.com/datos/repartidor/ubicacion", url)
    caso("formato: latitud", 8.6, c.getDouble("lat"))
    caso("formato: precisión", 7.5, c.getDouble("precision"))
    caso("formato: no simulada", false, c.getBoolean("simulada"))
    caso("formato: edad = la que traía más la espera", 400L, c.getLong("edadMs"))
    caso("formato: hora del envío", T0 + 400, c.getLong("enviadaEn"))
    caso("formato: libre, sin viaje", false, c.has("viajeId"))
    caso("formato: el SDK borra el registro", 200, r.codigo)
    caso("formato: aceptada", true, m.medidas.single().aceptada)
  }

  private fun edad() {
    val m = Mundo()
    m.t = T0 + 600_000
    m.manda(registro(T0, T0 + 50))
    caso("edad: diez minutos guardada sin red sale con diez minutos", 600_000L, m.salio.single().second.getLong("edadMs"))
    val n = Mundo()
    n.t = T0 + 200_000
    // Google repite una posición de hace 180 s: el SDK la recibe «ahora» y no puede salir como nueva.
    n.manda(registro(T0, T0 + 180_000, sello = false))
    caso("edad: sin sello usa la edad del SDK (segundos)", 200_000L, n.salio.single().second.getLong("edadMs"))
    val i = Mundo()
    i.t = T0 + 5_000
    i.manda(registro(T0, sello = false).put("timestamp", "2027-01-15T08:00:00.000Z").put("recorded_at", "2027-01-15T08:00:00.000Z"))
    caso("edad: también entiende la hora escrita", 5_000L, i.salio.single().second.getLong("edadMs"))
    val p = Mundo()
    p.t = T0 + 1_000
    // El reloj del teléfono va dos horas adelantado: la edad sale del reloj de arranque.
    val raro = registro(T0 - 7_200_000, T0).put("timestampMeta",
      JSONObject().put("systemClockElaspsedRealtime", 5_300).put("elapsedRealtime", 5_000))
    p.manda(raro)
    caso("edad: con el reloj mal puesto manda el de arranque", 1_300L, p.salio.single().second.getLong("edadMs"))
  }

  private fun ritmo() {
    val m = Mundo()
    m.manda(registro(T0))
    m.t = T0 + 10_000
    caso("ritmo: quieto a los 10 s no sale", 200, m.manda(registro(m.t)).codigo)
    caso("ritmo: quieto a los 10 s no sale (peticiones)", 1, m.salio.size)
    m.t = T0 + 90_000
    m.manda(registro(m.t))
    caso("ritmo: quieto, al piso de 90 s sale", 2, m.salio.size)
    m.t = T0 + 100_000
    m.manda(registro(m.t, lat = 8.61))
    caso("ritmo: si se movió sale ya", 3, m.salio.size)
    m.t = T0 + 110_000
    m.datos = m.datos!!.copy(modo = Modo.ACTIVO, viajeId = "viaje-123456")
    m.manda(registro(m.t, lat = 8.61, extras = JSONObject().put("viajeId", "viaje-123456")))
    caso("ritmo: al aceptar un viaje sale ya", 4, m.salio.size)
    caso("ritmo: y con su viaje", "viaje-123456", m.salio.last().second.optString("viajeId"))
    m.t = T0 + 112_000
    m.manda(registro(m.t, lat = 8.61, extras = JSONObject().put("manual", true)))
    caso("ritmo: lo pedido con «Arreglar» sale siempre", 5, m.salio.size)
  }

  private fun vieja() {
    val m = Mundo()
    m.contesta = { _, _ -> RespuestaHttp(200, null, """{"ok":true,"lecturaVieja":true,"guardado":false}""") }
    m.t = T0 + 120_000
    m.manda(registro(T0, m.t, uuid = "a"))
    caso("vieja: no cuenta como aceptada", false, m.medidas.single().aceptada)
    for (k in 1..6) {
      m.t += 10_000
      m.manda(registro(T0, m.t, uuid = "a$k"))
    }
    caso("vieja: la misma repetida no sale en cada lectura", 1, m.salio.size)
    m.t += 60_000
    m.manda(registro(T0, m.t, uuid = "b"))
    caso("vieja: cada 100 s sale un contacto", 2, m.salio.size)
    caso("vieja: marcado como latido", true, m.salio.last().second.optBoolean("latido"))
    caso("vieja: con su edad de verdad", 240_000L, m.salio.last().second.getLong("edadMs"))
    m.t += 5_000
    m.manda(registro(m.t))
    caso("vieja: la primera buena sale ya", 3, m.salio.size)
  }

  private fun fallos() {
    val m = Mundo()
    m.contesta = { _, _ -> throw IOException("sin red") }
    caso("sin red: el SDK guarda y reintenta", 503, m.manda(registro(T0, uuid = "a")).codigo)
    caso("sin red: queda medido", "IOException", m.medidas.single().fallo)
    m.contesta = { _, _ -> RespuestaHttp(200, null, """{"ok":true,"guardado":true,"recibidos":2,"conectado":true}""") }
    m.t = T0 + 60_000
    m.manda(registro(T0, uuid = "a"), registro(m.t, uuid = "b"))
    caso("vuelve la red: van juntos por la ruta de lote", true, m.salio.last().first.endsWith("/datos/repartidor/ubicaciones"))
    val puntos = m.salio.last().second.getJSONArray("puntos")
    caso("vuelve la red: en orden y con su edad", listOf(60_000L, 0L), (0..1).map { puntos.getJSONObject(it).getLong("edadMs") })
    m.contesta = { _, _ -> RespuestaHttp(500, null, "") }
    m.t += 200_000
    caso("error del servidor: se reintenta", 503, m.manda(registro(m.t)).codigo)
    m.contesta = { _, _ -> RespuestaHttp(422, null, "") }
    caso("formato rechazado: se suelta, no tranca la cola", 200, m.manda(registro(m.t, uuid = "z")).codigo)
    m.contesta = { _, _ -> RespuestaHttp(200, null, "<html>portal del wifi</html>") }
    m.t += 200_000
    caso("un 200 que no es del servidor no borra nada", 503, m.manda(registro(m.t)).codigo)
    m.contesta = { _, _ -> RespuestaHttp(200, null, """{"ok":true,"guardado":true,"recibidos":1}""") }
    caso("un lote confirmado a medias no se borra", 503,
      m.manda(registro(m.t, uuid = "l1"), registro(m.t + 1, uuid = "l2")).codigo)
  }

  private fun repetidos() {
    val m = Mundo()
    val conViaje = JSONObject().put("viajeId", "viaje-123456")
    m.contesta = { _, c -> if (c.has("viajeId")) RespuestaHttp(200, null, GUARDADO) else throw IOException("corte") }
    val a = registro(T0, uuid = "a", extras = conViaje)
    val b = registro(T0 + 1_000, uuid = "b")
    caso("a medias: el SDK reintenta todo", 503, m.manda(a, b).codigo)
    m.contesta = { _, _ -> RespuestaHttp(200, null, GUARDADO) }
    m.salio.clear()
    caso("a medias: el reintento termina", 200, m.manda(a, b).codigo)
    caso("a medias: lo ya recibido no se manda dos veces", 1, m.salio.size)
  }

  private fun sesion() {
    val m = Mundo()
    m.contesta = { _, _ -> RespuestaHttp(401, null, "") }
    caso("un 401 sin marca no cierra nada", 503, m.manda(registro(T0)).codigo)
    caso("un 401 sin marca no para el motor", null, m.paro)
    m.contesta = { _, _ -> RespuestaHttp(401, "terminada", "") }
    val r = m.manda(registro(T0, uuid = "x"))
    caso("sesión terminada: para", "sesion_terminada", m.paro)
    caso("sesión terminada: el SDK recibe la orden de parar y borrar", true,
      r.codigo == 200 && r.cuerpo.contains("\"stop\"") && r.cuerpo.contains("\"destroyLocations\""))
    val sin = Mundo(null)
    caso("sin sesión no sale nada", 0, sin.also { it.manda(registro(T0)) }.salio.size)
    caso("sin sesión se ordena parar", true, sin.manda(registro(T0)).cuerpo.contains("\"stop\""))
    val d = Mundo()
    d.contesta = { _, _ -> RespuestaHttp(200, null, """{"ok":true,"guardado":true,"conectado":false}""") }
    d.manda(registro(T0))
    caso("el servidor lo desconectó: para", "desconectado_por_servidor", d.paro)
    val v = Mundo(DatosSesion("t", "https://staging.tumbite.com", Modo.ACTIVO, "viaje-123456"))
    v.contesta = { _, c ->
      if (c.has("viajeId")) RespuestaHttp(409, null, """{"codigo":"viaje_no_es_tuyo"}""") else RespuestaHttp(200, null, GUARDADO)
    }
    caso("viaje ajeno: el punto sale sin el viaje", 200,
      v.manda(registro(T0, extras = JSONObject().put("viajeId", "viaje-123456"))).codigo)
    caso("viaje ajeno: se avisa", "viaje-123456", v.perdido)
    caso("viaje ajeno: dos peticiones", listOf(true, false), v.salio.map { it.second.has("viajeId") })
  }

  private fun medida() {
    fun l(q: String, s: Long, extra: String = "") = """{"q":"$q","t":${T0 + s * 1000},"m":${s * 1000},"b":1$extra}"""
    val lineas = listOf(
      l("conectar", 0, ""","motor":"transistor","bat":80,"carg":false"""),
      l("envio", 60, ""","ok":true,"edad":1000,"bat":80,"carg":false"""),
      l("envio", 210, ""","ok":true,"edad":3000,"bat":79,"carg":false"""), // 150 s justos: no es hueco
      l("envio", 300, ""","ok":false,"edad":120000,"bat":79,"carg":false"""),
      l("envio", 510, ""","ok":true,"edad":2000,"bat":78,"carg":false"""), // 300 s: hueco
      l("envio", 1800, ""","ok":true,"edad":9000,"bat":78,"carg":true"""), // 1290 s: hueco
      l("desconectar", 1800),
      l("envio", 9000, ""","ok":true,"edad":1"""), // fuera de la conexión: no cuenta
    )
    val r = Resumen.de(lineas, T0 + 9_000_000, 9_000_000, 1)
    caso("medida: horas conectadas", 0.5, r.horas)
    caso("medida: huecos de más de 150 s", 2, r.huecos)
    caso("medida: por hora", 4.0, r.huecosPorHora)
    caso("medida: el más largo", 1290L, r.huecoMayorS)
    caso("medida: aceptadas", 4, r.aceptadas)
    caso("medida: edad mediana", 2000L, r.edadMedianaMs)
    caso("medida: batería gastada sin cargar", 2, r.bateriaGastada)
    val abierta = Resumen.de(lineas.take(2), T0 + 1_000_000, 1_000_000, 1)
    caso("medida: conectado y callado también es hueco", 1, abierta.huecos)
    caso("medida: y mide hasta ahora", 940L, abierta.huecoMayorS)
    val reinicio = Resumen.de(listOf(lineas[0], lineas[1], """{"q":"envio","t":${T0 + 400_000},"m":5000,"b":2,"ok":true,"edad":0}"""),
      T0 + 400_000, 5_000, 2)
    caso("medida: tras un reinicio mide con la hora de pared", 340L, reinicio.huecoMayorS)
    caso("medida: una línea rota no tumba el resumen", 0, Resumen.de(listOf("{mal"), T0, 0, 1).huecos)
  }

  private fun mudo() {
    caso("mudo: a tiempo no es nada", null, Mudo.entre(0, 0, 12_000, 12_000))
    caso("mudo: procesador dormido", Mudo(300, 290), Mudo.entre(0, 0, 300_000, 10_000))
    caso("mudo: proceso congelado con el teléfono despierto", Mudo(300, 0), Mudo.entre(0, 0, 300_000, 300_000))
    val r = Resumen.de(listOf(
      """{"q":"conectar","t":$T0,"m":0,"b":1}""",
      """{"q":"mudo","t":${T0 + 300_000},"m":300000,"b":1,"s":300,"dormido":290}""",
      """{"q":"desconectar","t":${T0 + 400_000},"m":400000,"b":1}""",
      """{"q":"mudo","t":${T0 + 900_000},"m":900000,"b":1,"s":500,"dormido":0}""",
    ), T0 + 900_000, 900_000, 1)
    caso("mudo: cuenta solo conectado", 1, r.mudos)
    caso("mudo: el más largo", 300L, r.mudoMayorS)
  }

  @JvmStatic
  fun main(a: Array<String>) {
    formato(); edad(); ritmo(); vieja(); fallos(); repetidos(); sesion(); medida(); mudo()
    println("Prueba del motor: $total casos, $rojos en rojo")
    if (rojos > 0) exitProcess(1)
  }
}
