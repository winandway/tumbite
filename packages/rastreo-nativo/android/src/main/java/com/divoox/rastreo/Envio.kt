package com.divoox.rastreo

import java.io.IOException
import org.json.JSONObject

/** Lo que contestó el servidor: el estado, la cabecera `x-sesion` y el cuerpo. */
data class RespuestaHttp(val estado: Int, val marcaSesion: String?, val cuerpo: String)

/** Por dónde sale la petición. El de verdad es `TransporteOkHttp`; en las pruebas, un doble. */
interface Transporte {
  /** Lanza `IOException` si no hubo respuesta (sin red, tope de tiempo). */
  @Throws(IOException::class)
  fun post(url: String, token: String, cuerpo: String): RespuestaHttp
}

/**
 * C-RASTREO-NATIVO: manda la posición al servidor, por HTTP nativo y desde hilo propio, a las MISMAS
 * rutas de hoy y con el mismo cuerpo que manda JavaScript. No usa nada de Android: se ejecuta en la Mac
 * con un transporte de mentira.
 *
 * PRIMER CORTE: un punto por envío (`RUTA_PUNTO`), sin cola. Si el envío falla, ese punto se pierde y el
 * siguiente sale a su hora. La cola en disco, el lote y el reintento espaciado llegan en el corte
 * siguiente.
 *
 * Lo que decide con la respuesta es `Reglas.respuesta`: SOLO un 401 marcado por el servidor termina la
 * sesión. Cualquier otro 401 o error no borra nada.
 */
class Envio(
  private val transporte: Transporte,
  private val sesion: () -> DatosSesion?,
  private val ahora: () -> Long,
  private val anotar: (que: String, detalle: String?) -> Unit,
  private val alTerminarSesion: () -> Unit,
) {
  enum class Resultado {
    SIN_SESION,
    NO_ADMITIDO,
    OMITIDO,
    RECIBIDO,
    REINTENTAR,
    DESCARTADO,
    SESION_TERMINADA,
    VIAJE_NO_ES_TUYO,
  }

  private var ultimoLat = 0.0
  private var ultimoLng = 0.0
  private var ultimoEn: Long? = null
  /** El viaje que el servidor ya dijo que no es suyo: la posición sigue saliendo sin él. */
  private var viajeRechazado: String? = null

  @Volatile
  var ultimoRecibidoEn: Long? = null
    private set

  /** Una lectura nueva del GPS. Se llama siempre desde el mismo hilo (el del envío). */
  fun alLeer(l: Lectura): Resultado {
    val datos = sesion() ?: return Resultado.SIN_SESION
    if (!Reglas.seAdmite(l.lat, l.lng, l.precisionM)) {
      anotar(ENVIO_OMITIDO, "punto no admitido")
      return Resultado.NO_ADMITIDO
    }
    val t = ahora()
    if (!Reglas.tocaMandar(datos.modo, ultimoLat, ultimoLng, ultimoEn, l.lat, l.lng, t)) {
      anotar(ENVIO_OMITIDO, "no toca (modo ${datos.modo.texto})")
      return Resultado.OMITIDO
    }
    val viaje = datos.viajeId?.takeIf { it != viajeRechazado }
    if (datos.viajeId != viajeRechazado) viajeRechazado = null
    anotar(ENVIO, "POST $RUTA_PUNTO modo=${datos.modo.texto} viaje=${viaje ?: "-"}")
    val respuesta = try {
      transporte.post(datos.servidor.trimEnd('/') + RUTA_PUNTO, datos.token, cuerpoDe(l, viaje, t))
    } catch (e: IOException) {
      anotar(ENVIO_FALLO, "${e.javaClass.simpleName}: ${e.message}")
      return Resultado.REINTENTAR
    }
    val que = Reglas.respuesta(respuesta.estado, respuesta.marcaSesion, codigoDe(respuesta.cuerpo))
    anotar(RESPUESTA, "${respuesta.estado} $que en ${ahora() - t} ms")
    return when (que) {
      "recibido" -> {
        ultimoLat = l.lat
        ultimoLng = l.lng
        ultimoEn = t
        ultimoRecibidoEn = t
        Resultado.RECIBIDO
      }
      "sesion_terminada" -> {
        alTerminarSesion()
        Resultado.SESION_TERMINADA
      }
      "viaje_no_es_tuyo" -> {
        viajeRechazado = viaje
        Resultado.VIAJE_NO_ES_TUYO
      }
      "descartar" -> Resultado.DESCARTADO
      else -> Resultado.REINTENTAR
    }
  }

  companion object {
    const val RUTA_PUNTO = "/datos/repartidor/ubicacion"
    const val RUTA_LOTE = "/datos/repartidor/ubicaciones"
    /** «¿El viaje sigue siendo mío?»: se pregunta antes de mandar un lote guardado sin señal. */
    const val RUTA_VIAJE_ACTUAL = "/datos/conductor/operaciones/actual"

    // Las mismas palabras que `Bitacora` (aquí no se puede nombrar: `Bitacora` usa el registro de Android).
    const val ENVIO = "envio"
    const val ENVIO_OMITIDO = "envio_omitido"
    const val ENVIO_FALLO = "envio_fallo"
    const val RESPUESTA = "respuesta"

    /**
     * El cuerpo que recibe el servidor, igual al de JavaScript (`paraEnviarUbicacion`): posición,
     * precisión, si el teléfono la marca simulada, la EDAD de la lectura medida con un solo reloj y la
     * hora del envío. La edad es la que traía al llegar más lo que esperó en el teléfono.
     */
    fun cuerpoDe(l: Lectura, viajeId: String?, ahora: Long): String {
      val edad = l.edadAlRecibirMs + (ahora - l.recibidaEn).coerceAtLeast(0)
      val o = JSONObject()
      o.put("lat", l.lat)
      o.put("lng", l.lng)
      o.put("precision", l.precisionM ?: JSONObject.NULL)
      o.put("simulada", l.simulada)
      o.put("edadMs", edad)
      o.put("enviadaEn", ahora)
      if (viajeId != null) o.put("viajeId", viajeId)
      return o.toString()
    }

    /** El `codigo` del cuerpo de un error del servidor, si lo trae. */
    fun codigoDe(cuerpo: String): String? = try {
      JSONObject(cuerpo).optString("codigo").takeIf { it.isNotEmpty() }
    } catch (e: Exception) {
      null
    }
  }
}
