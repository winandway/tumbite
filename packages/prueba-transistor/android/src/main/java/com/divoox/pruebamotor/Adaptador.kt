package com.divoox.pruebamotor

import com.divoox.rastreo.DatosSesion
import com.divoox.rastreo.Envio
import com.divoox.rastreo.Lectura
import com.divoox.rastreo.Modo
import com.divoox.rastreo.Reglas
import com.divoox.rastreo.RespuestaHttp
import com.divoox.rastreo.Transporte
import java.io.IOException
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject

/** Lo que se le contesta al SDK: con 200 borra sus registros; con cualquier otra cosa los reintenta. */
data class RespuestaLocal(val codigo: Int, val cuerpo: String)

/** Un envío al servidor, para medirlo. Sin coordenadas. */
data class Entrega(
  val puntos: Int,
  val edadMs: Long,
  val precisionM: Double?,
  val estado: Int?,
  val aceptada: Boolean,
  val vieja: Boolean,
  val fallo: String?,
  val evento: String?,
)

/**
 * PRUEBA DE TRANSISTOR. El SDK publica con su propio formato y no puede decir cuánto esperó un punto en
 * su cola. Esta pieza vive DENTRO del teléfono: recibe lo que el SDK publica en 127.0.0.1 y lo manda a la
 * ruta de siempre con el formato de siempre y la edad verdadera. El servidor no cambia.
 *
 * El motor sigue siendo el del SDK: él lee, guarda, decide cuándo publica y reintenta. Aquí solo se
 * traduce y se aplica el MISMO ritmo de envío que nuestro motor (`Reglas`), para comparar motores y no
 * ritmos. No guarda nada: lo que no llegó al servidor se le devuelve al SDK como fallo.
 *
 * No usa nada de Android. Todo corre en un solo hilo.
 */
class Adaptador(
  private val transporte: Transporte,
  private val sesion: () -> DatosSesion?,
  private val ahora: () -> Long,
  private val monotono: () -> Long,
  private val medir: (Entrega) -> Unit,
  private val alParar: (motivo: String) -> Unit,
  private val alPerderViaje: (viajeId: String) -> Unit,
) {
  private class Registro(
    val uuid: String,
    val lectura: Lectura,
    val viajeId: String?,
    val manual: Boolean,
    val evento: String?,
  )

  private class Marca(val lat: Double, val lng: Double, val en: Long, val modo: Modo)

  private var ultimo: Marca? = null
  private var proximoQuietoEn = 0L
  private var ultimaVieja: Lectura? = null
  private var ultimoContactoEn: Long? = null
  /** Lo último se le devolvió al SDK como fallo: lo que traiga ahora es lo que faltó. */
  private var quedoPendiente = false

  /** Lo que el servidor ya recibió de una tanda que quedó a medias: el SDK la repite entera. */
  private val recibidos = LinkedHashSet<String>()
  private val rechazados = HashSet<String>()

  fun olvidar() {
    ultimo = null
    proximoQuietoEn = 0
    ultimaVieja = null
    ultimoContactoEn = null
    quedoPendiente = false
    recibidos.clear()
    rechazados.clear()
  }

  fun recibir(cuerpo: String): RespuestaLocal {
    val datos = sesion() ?: return PARAR
    if (datos.modo == Modo.APAGADO) return PARAR
    val registros = leer(cuerpo).filter { it.uuid !in recibidos }
    val nuevo = registros.lastOrNull() ?: return BORRAR
    val edad = edadDe(nuevo.lectura)
    val contacto = esRepetidaVieja(nuevo.lectura, edad)
    if (registros.size == 1 && !quedoPendiente && !toca(nuevo, datos, edad, contacto)) return BORRAR
    for (grupo in enGrupos(registros)) {
      val r = mandar(datos, grupo, contacto && registros.size == 1)
      if (r != null) return r.also { quedoPendiente = it == REINTENTAR }
    }
    quedoPendiente = false
    return BORRAR
  }

  private fun edadDe(l: Lectura) = Reglas.edadVerdadera(l.edadAlRecibirMs, l.recibidaEn, ahora())

  private fun esRepetidaVieja(l: Lectura, edad: Long): Boolean {
    if (edad <= Reglas.LECTURA_VIEJA_MS) return false
    val antes = ultimaVieja
    ultimaVieja = l
    return antes != null && antes.lat == l.lat && antes.lng == l.lng && antes.leidaEn == l.leidaEn
  }

  private fun toca(r: Registro, datos: DatosSesion, edad: Long, contacto: Boolean): Boolean {
    if (r.manual) return true
    val t = monotono()
    if (contacto) return Reglas.tocaContacto(edad, ultimoContactoEn?.let { t - it })
    val u = ultimo ?: return true
    return u.modo != datos.modo || t >= proximoQuietoEn ||
      Reglas.tocaMandar(datos.modo, u.lat, u.lng, u.en, r.lectura.lat, r.lectura.lng, t)
  }

  /** Un envío lleva un solo viaje y como mucho 300 puntos. */
  private fun enGrupos(registros: List<Registro>): List<List<Registro>> {
    val grupos = ArrayList<MutableList<Registro>>()
    for (r in registros) {
      val g = grupos.lastOrNull()
      if (g == null || g[0].viajeId != r.viajeId || g.size >= Reglas.LOTE_MAX_PUNTOS) grupos.add(mutableListOf(r))
      else g.add(r)
    }
    return grupos
  }

  /** null = recibido, se sigue con el grupo siguiente. */
  private fun mandar(datos: DatosSesion, grupo: List<Registro>, contacto: Boolean): RespuestaLocal? {
    val viaje = grupo[0].viajeId?.takeIf { it !in rechazados }
    val t = ahora()
    val nuevo = grupo.last()
    val uno = grupo.size == 1
    val cuerpo = if (uno) Envio.cuerpoDe(nuevo.lectura, viaje, t) else lote(grupo, viaje, t)
    if (contacto) cuerpo.put("latido", true)
    val ruta = if (uno) Envio.RUTA_PUNTO else Envio.RUTA_LOTE
    fun anotar(estado: Int?, aceptada: Boolean = false, vieja: Boolean = false, fallo: String? = null) = medir(
      Entrega(grupo.size, edadDe(nuevo.lectura), nuevo.lectura.precisionM, estado, aceptada, vieja, fallo, nuevo.evento),
    )
    val salioEn = monotono()
    val r = try {
      transporte.post(datos.servidor.trimEnd('/') + ruta, datos.token, cuerpo.toString())
    } catch (e: IOException) {
      anotar(null, fallo = e.javaClass.simpleName)
      return REINTENTAR
    }
    return when (Reglas.respuesta(r.estado, r.marcaSesion, Envio.codigoDe(r.cuerpo))) {
      "recibido" -> recibido(datos, grupo, r, salioEn, contacto, ::anotar)
      "sesion_terminada" -> {
        anotar(r.estado, fallo = "sesion_terminada")
        alParar("sesion_terminada")
        PARAR
      }
      "viaje_no_es_tuyo" -> {
        anotar(r.estado, fallo = "viaje_no_es_tuyo")
        if (viaje == null) return null
        rechazados.add(viaje)
        alPerderViaje(viaje)
        mandar(datos, grupo, contacto)
      }
      "descartar" -> {
        anotar(r.estado, fallo = "descartado")
        null
      }
      else -> {
        anotar(r.estado, fallo = "http")
        REINTENTAR
      }
    }
  }

  private fun recibido(
    datos: DatosSesion,
    grupo: List<Registro>,
    r: RespuestaHttp,
    salioEn: Long,
    contacto: Boolean,
    anotar: (Int?, Boolean, Boolean, String?) -> Unit,
  ): RespuestaLocal? {
    // Un 200 que no es de nuestro servidor (el portal de un wifi) o que confirma menos no borra nada.
    val o = try {
      JSONObject(r.cuerpo)
    } catch (e: Exception) {
      null
    }
    if (o == null || o.opt("ok") != true || (grupo.size > 1 && o.opt("recibidos") != grupo.size)) {
      anotar(r.estado, false, false, "acuse_invalido")
      return REINTENTAR
    }
    val vieja = o.optBoolean("lecturaVieja", false)
    // La misma vara de nuestro motor: aceptada es la que el servidor GUARDÓ como señal de ahora.
    anotar(r.estado, o.opt("guardado") == true && !vieja, vieja, null)
    for (x in grupo) recibidos.add(x.uuid)
    while (recibidos.size > MAX_RECIBIDOS) recibidos.remove(recibidos.first())
    val t = monotono()
    val ultima = grupo.last().lectura
    if (vieja || contacto) {
      // La primera posición buena sale enseguida, aunque esté quieto.
      ultimo = null
      ultimoContactoEn = t
    } else {
      ultimo = Marca(ultima.lat, ultima.lng, salioEn, datos.modo)
      proximoQuietoEn = Reglas.proximoQuieto(datos.modo, Envio.guardadoDe(r.cuerpo), Envio.faltaDe(r.cuerpo), salioEn, t, null)
    }
    if (Reglas.desconectoElServidor(datos.modo, Envio.conectadoDe(r.cuerpo)) && sesion()?.viajeId == null) {
      alParar("desconectado_por_servidor")
      return PARAR
    }
    return null
  }

  private fun lote(grupo: List<Registro>, viaje: String?, t: Long): JSONObject {
    val puntos = JSONArray()
    for (r in grupo) puntos.put(Envio.cuerpoDe(r.lectura, null, t))
    return JSONObject().put("puntos", puntos).also { if (viaje != null) it.put("viajeId", viaje) }
  }

  /** Los registros del SDK, en orden. Uno que no se entiende o que el servidor no admite se suelta. */
  private fun leer(cuerpo: String): List<Registro> {
    val o = try {
      JSONObject(cuerpo).opt("location")
    } catch (e: Exception) {
      null
    }
    val lista = when (o) {
      is JSONArray -> (0 until o.length()).mapNotNull { o.optJSONObject(it) }
      is JSONObject -> listOf(o)
      else -> emptyList()
    }
    return lista.mapNotNull(::registro)
  }

  private fun registro(o: JSONObject): Registro? {
    val c = o.optJSONObject("coords") ?: return null
    val leida = hora(o.opt("timestamp")) ?: return null
    val recibida = hora(o.opt("recorded_at")) ?: leida
    val precision = (c.opt("accuracy") as? Number)?.toDouble()?.takeIf { it >= 0 }
    val lat = c.optDouble("latitude")
    val lng = c.optDouble("longitude")
    if (!Reglas.seAdmite(lat, lng, precision)) return null
    val extras = o.optJSONObject("extras")
    return Registro(
      uuid = o.optString("uuid"),
      lectura = Lectura(lat, lng, precision, o.optBoolean("mock", false), leida, recibida, edadAlRecibir(o)),
      viajeId = extras?.optString("viajeId")?.takeIf { it.length in 8..64 },
      manual = extras?.optBoolean("manual", false) == true,
      evento = o.optString("event").takeIf { it.isNotEmpty() },
    )
  }

  /**
   * Cuánto tenía la lectura al llegar. Primero el reloj de ARRANQUE (el sello del SDK), que no depende de
   * la hora del teléfono; si no viene, la edad que calcula el SDK, en segundos.
   */
  private fun edadAlRecibir(o: JSONObject): Long {
    val sello = o.optJSONObject("timestampMeta")
    val lector = (sello?.opt("systemClockElaspsedRealtime") ?: sello?.opt("systemClockElapsedRealtime")) as? Number
    val fijada = sello?.opt("elapsedRealtime") as? Number
    if (lector != null && fijada != null && lector.toLong() >= fijada.toLong()) return lector.toLong() - fijada.toLong()
    val edad = (o.opt("age") as? Number)?.toDouble() ?: 0.0
    return maxOf(0L, (edad * 1000).toLong())
  }

  private fun hora(v: Any?): Long? = when (v) {
    is Number -> v.toLong()
    is String -> try {
      SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        .apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(v)?.time
    } catch (e: Exception) {
      null
    }
    else -> null
  }

  companion object {
    private const val MAX_RECIBIDOS = 2_000
    private val BORRAR = RespuestaLocal(200, "{}")
    private val REINTENTAR = RespuestaLocal(503, "{}")
    /** Órdenes que el SDK cumple al leer la respuesta, sin JavaScript. */
    val PARAR = RespuestaLocal(200, """{"background_geolocation":[["stop"],["destroyLocations"]]}""")
  }
}
