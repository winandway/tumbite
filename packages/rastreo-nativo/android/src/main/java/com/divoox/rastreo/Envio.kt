package com.divoox.rastreo

import java.io.IOException
import org.json.JSONArray
import org.json.JSONObject

/** Lo que contestó el servidor: el estado, la cabecera `x-sesion` y el cuerpo. */
data class RespuestaHttp(val estado: Int, val marcaSesion: String?, val cuerpo: String)

/** Por dónde sale la petición. El de verdad es `TransporteOkHttp`; en las pruebas, un doble. */
interface Transporte {
  /** Lanza `IOException` si no hubo respuesta (sin red, tope de tiempo). */
  @Throws(IOException::class)
  fun post(url: String, token: String, cuerpo: String): RespuestaHttp

  /** La pregunta corta («¿el viaje sigue siendo mío?»), con tope más bajo que el envío. */
  @Throws(IOException::class)
  fun get(url: String, token: String): RespuestaHttp
}

/**
 * C-RASTREO-NATIVO: manda la posición al servidor, por HTTP nativo y desde hilo propio, a las MISMAS
 * rutas de hoy y con el mismo cuerpo que manda JavaScript. No usa nada de Android: se ejecuta en la Mac
 * con un transporte y una cola de mentira.
 *
 *  - Cada lectura que toca mandar entra PRIMERO en la cola y sale de ahí. Si el envío falla, el punto no
 *    se pierde: se reintenta con espaciado (`Reglas.esperaReintento`), al tocar el reloj de envío o al
 *    volver la red.
 *  - Un punto pendiente sale por `RUTA_PUNTO`; varios, en lote por `RUTA_LOTE`, en orden y cada uno con
 *    su edad VERDADERA. Antes de un lote del viaje en curso se pregunta si el viaje sigue siendo suyo.
 *  - Lo que decide con la respuesta es `Reglas.respuesta`: SOLO un 401 marcado por el servidor termina
 *    la sesión. Cualquier otro 401 o error no borra nada.
 *  - El latido («sigo vivo») lleva la última posición con su edad verdadera y la marca `latido`. No
 *    entra en la cola: si no sale, el siguiente toque manda otro. Con la posición ya vieja sale igual,
 *    espaciado, con su edad y solo con la ubicación encendida (C-RESCATE-GPS): el servidor anota que el teléfono vive y no la rejuvenece.
 *
 * Todos sus métodos se llaman desde UN solo hilo (el del envío).
 */
class Envio(
  private val transporte: Transporte,
  private val cola: Cola,
  private val sesion: () -> DatosSesion?,
  private val ahora: () -> Long,
  private val anotar: (que: String, detalle: String?) -> Unit,
  private val alTerminarSesion: () -> Unit,
  private val alPerderViaje: (viajeId: String) -> Unit = {},
  private val alDesconectar: () -> Unit = {},
  private val sensor: SensorCortes? = null,
  /** Varios envíos seguidos sin ninguna respuesta: que Android revise si esa red tiene salida. */
  private val alCaerRed: () -> Unit = {},
  /** El reloj de arranque del teléfono (`elapsedRealtime`): la hora de pared se puede mover. */
  private val monotono: () -> Long,
  /** ¿Encendida la ubicación del teléfono y con permiso? Sin eso no se dice «sigo vivo» con lo viejo. */
  private val ubicacionLista: () -> Boolean,
  /** C-MODO-DESPIERTO: cada respuesta buena de la posición dice si se mantiene despierto el procesador. */
  private val alResponder: (cuerpo: String) -> Unit = {},
) {
  // Una avería de telemetría nunca interrumpe un envío de ubicación.
  private inline fun medir(hacer: SensorCortes.() -> Unit) {
    try {
      sensor?.hacer()
    } catch (e: Exception) {
      anotar("bitacora_fallo", e.javaClass.simpleName)
    }
  }

  /** C-MODO-DESPIERTO: un experimento que falla nunca traba la cola ni pierde el acuse. Queda dicho. */
  private fun avisarRespuesta(cuerpo: String) {
    try {
      alResponder(cuerpo)
    } catch (e: Exception) {
      anotar(DESPIERTO_FALLO, "respuesta · ${e.javaClass.simpleName}")
    }
  }

  enum class Resultado {
    SIN_SESION,
    NO_ADMITIDO,
    OMITIDO,
    /** Guardado en la cola; todavía no toca reintentar. */
    EN_COLA,
    /** No había nada que mandar. */
    NADA,
    RECIBIDO,
    LATIDO,
    REINTENTAR,
    DESCARTADO,
    SESION_TERMINADA,
    /** El servidor dijo que ya no está conectado: el motor se apaga del todo. */
    DESCONECTADO,
    VIAJE_NO_ES_TUYO,
  }

  private class Marca(val lat: Double, val lng: Double, val en: Long)

  /** El último punto que entró en la cola: contra él se mide «¿toca mandar?». */
  private var ultimoEncolado: Marca? = null

  /** El modo con que salió la última: al cambiar (aceptó un viaje, lo terminó), la siguiente sale ya. */
  private var modoEncolado: Modo? = null
  private var ultima: Lectura? = null
  /**
   * «200» no es «guardado». Cuándo toca el próximo envío de alguien quieto lo dice la respuesta del
   * servidor (`Reglas.proximoQuieto`): «guardado» es la verdad; si no guardó, se reintenta cuando se
   * cumpla el piso. Al entrar un punto en la cola queda a 30 s, hasta que la respuesta diga otra cosa.
   */
  private var proximoQuietoEn: Long? = null
  /** Solo con un servidor que no dice si guardó: cuándo llegó la primera respuesta (para suponerlo). */
  private var primeraRespuestaEn: Long? = null
  private var supuestoDicho = false
  private var fallos = 0
  private var proximoIntento = 0L
  /** Los viajes que el servidor ya dijo que no son suyos: sus puntos siguen saliendo, sin el viaje. */
  private val rechazados = HashSet<String>()

  @Volatile
  var ultimoRecibidoEn: Long? = null
    private set

  @Volatile
  var ultimoLatidoEn: Long? = null
    private set

  @Volatile
  var ultimaLecturaEn: Long? = null
    private set

  /** El último contacto con posición vieja que contestó el servidor. */
  private var ultimoContactoEn: Long? = null
  /** El último intento de contacto por una lectura repetida, saliera o no: sin red no va uno por lectura. */
  private var contactoIntentadoEn: Long? = null
  /** Peticiones seguidas sin ninguna respuesta (un error del servidor sí es respuesta). */
  private var sinRespuesta = 0
  private var avisoRedEn: Long? = null

  /**
   * Cuándo era verdad la posición más nueva que dio el GPS, en el reloj de ARRANQUE: mover la hora del
   * teléfono no la rejuvenece ni duerme el reloj de vida. Una repetida y vieja no la adelanta.
   */
  private var posicionDe: Long? = null
  /** Lo mismo, de `ultima`. */
  private var ultimaDe = 0L
  /** La última posición que llegó ya vieja: contra ella (y contra `ultima`) se sabe si es una repetida. */
  private var atrasada: Lectura? = null

  @Volatile
  var enCola: Int = 0
    private set

  @Volatile
  var fallosSeguidos: Int = 0
    private set

  /**
   * Una lectura nueva del GPS. `forzada` es la que pidió el reloj de vida: sale aunque el conductor
   * esté quieto.
   */
  fun alLeer(l: Lectura, forzada: Boolean = false, manual: Boolean = false): Resultado {
    val datos = sesion() ?: return Resultado.SIN_SESION
    val confirmada = datos.consumirRelevo()
    if (!Reglas.seAdmite(l.lat, l.lng, l.precisionM)) {
      anotar(ENVIO_OMITIDO, "punto no admitido")
      return Resultado.NO_ADMITIDO
    }
    medir { lectura(l.recibidaEn, datos.viajeId != null, l.edadAlRecibirMs) }
    ultimaLecturaEn = l.recibidaEn
    val previa = posicionDe ?: Long.MIN_VALUE
    val esDe = (l.recibidaMono ?: monotono()) - l.edadAlRecibirMs
    posicionDe = maxOf(previa, esDe)
    // La MISMA posición vieja otra vez: no dice nada nuevo y el servidor no la guarda. Salía una petición
    // por lectura, cada diez segundos. Ahora, un contacto cada tanto (C-RESCATE-GPS). La misma es el mismo
    // lugar Y el mismo momento: los puntos distintos que Android entrega tarde y juntos salen todos.
    if (l.edadAlRecibirMs > Reglas.LECTURA_VIEJA_MS) {
      val repetida = (mismoLugar(l, ultima) || mismoLugar(l, atrasada)) &&
        esDe <= previa + Reglas.RELOJ_TOLERANCIA_MS
      atrasada = l
      if (repetida && !manual) return if (enCola > 0) vaciar(forzado = false) else contacto()
    }
    // Una más vieja que la que ya hay (Google, después de un rescate) no la tapa.
    if (ultima == null || esDe >= previa) {
      ultima = l
      ultimaDe = esDe
    }
    val t = ahora()
    val u = ultimoEncolado
    // C-RELEVO-PUNTO-UNICO. Solo al arrancar libre y con un acuse real de esta sesión.
    // La hora GPS original identifica la lectura. La edad monotónica puede redondear 1 ms.
    // No se fija ultimoEncolado: una muestra distinta, incluso quieto, todavía debe salir.
    if (confirmada != null && u == null && ultimoRecibidoEn == null && !manual && !forzada &&
      datos.modo == Modo.LIBRE && datos.viajeId == null &&
      !l.simulada && l.precisionM != null && l.leidaEn > 0 &&
      confirmada.leidaEn == l.leidaEn && confirmada.lat == l.lat &&
      confirmada.lng == l.lng && confirmada.precisionM == l.precisionM &&
      confirmada.recibidaEn in l.leidaEn..t && t - l.leidaEn <= 10_000L &&
      cola.sinPendientes() && sesion() === datos
    ) {
      ultimoRecibidoEn = confirmada.recibidaEn
      anotar(ENVIO_OMITIDO, "primera lectura confirmada antes del relevo")
      return Resultado.OMITIDO
    }
    val toca = proximoQuietoEn
    val cumplido = u != null && toca != null && datos.modo != Modo.APAGADO && t >= toca
    // Aceptó un viaje (o lo terminó): la lectura siguiente sale ya, sin esperar a moverse ni al ritmo
    // de quien estaba esperando. El pasajero ve dónde está su conductor desde el primer momento.
    val cambioDeModo = u != null && modoEncolado != null && modoEncolado != datos.modo
    if (!forzada && !cumplido && !cambioDeModo &&
      !Reglas.tocaMandar(datos.modo, u?.lat ?: 0.0, u?.lng ?: 0.0, u?.en, l.lat, l.lng, t)
    ) {
      // Cuánto se movió y hace cuánto salió la última: con eso se sabe POR QUÉ no tocó. Nunca coordenadas.
      val movido = u?.let { Reglas.metrosEntre(it.lat, it.lng, l.lat, l.lng) } ?: 0
      val hace = u?.let { (t - it.en) / 1000 } ?: 0
      anotar(ENVIO_OMITIDO, "no toca (modo ${datos.modo.texto}, $movido m, $hace s)")
      // Si quedó algo guardado, esta lectura sirve de ocasión para reintentar (respeta el espaciado).
      return if (enCola > 0) vaciar(forzado = false) else Resultado.OMITIDO
    }
    cola.agregar(l, datos.viajeId)
    ultimoEncolado = Marca(l.lat, l.lng, t)
    modoEncolado = datos.modo
    // Sin respuesta todavía (o sin red): el siguiente de alguien quieto, a los 30 s. Nunca uno por lectura.
    proximoQuietoEn = t + Reglas.REPETIR_SIN_CONFIRMAR_MS
    // El botón adelanta un intento. El reloj de vida siempre respeta la pausa de red.
    if (manual) return vaciar(forzado = true)
    return vaciar(forzado = false)
  }

  /** El reloj de envío: manda lo pendiente sin esperar a que llegue un punto. */
  fun tocaEnvio(): Resultado {
    medir { pulso() }
    return vaciar(forzado = false)
  }

  /** Volvió la red: no se espera al reintento, sale ya. */
  fun alVolverLaRed(): Resultado = vaciar(forzado = true)

  /**
   * El reloj de vida: ¿hay que pedir una lectura fresca? Cuenta desde la EDAD de la posición, no desde
   * que llegó: un GPS que repite la misma posición vieja parecía vivo (C-ENVIO-NO-ESPERA).
   */
  fun tocaVida(): Boolean = sesion() != null && Reglas.tocaPedirFresca(posicionDe, monotono())

  /** Lo que contestó la fuente a «dame una fresca». Si no llegó (o no sirve), sale el latido. */
  fun alResponderFresca(l: Lectura?, manual: Boolean = false): Resultado {
    val r = l?.let { alLeer(it, forzada = true, manual = manual) }
    if (manual && r != null) return r
    if (manual) vaciar(forzado = true).let { if (it != Resultado.NADA) return it }
    return if (r == null || r == Resultado.NO_ADMITIDO) latido() else r
  }

  /** Se desconectó o terminó la sesión: nada guardado sale después. */
  fun olvidar() {
    cola.vaciar()
    enCola = 0
    ultimoEncolado = null
    ultima = null
    atrasada = null
    proximoQuietoEn = null
    primeraRespuestaEn = null
    supuestoDicho = false
    fallos = 0
    fallosSeguidos = 0
    proximoIntento = 0
    rechazados.clear()
    ultimoContactoEn = null
    contactoIntentadoEn = null
    sinRespuesta = 0
    avisoRedEn = null
  }

  /** El GPS del sistema rescató (o no) una posición que Google no dio: queda dicho y contado. */
  fun alRescatar(sirvio: Boolean) {
    anotar(RESCATE, if (sirvio) "el GPS del sistema la dio" else "el GPS del sistema tampoco")
    medir { rescate(sirvio) }
  }

  /** Toda petición pasa por aquí: cuenta las que no tuvieron NINGUNA respuesta. */
  private inline fun pedir(hacer: () -> RespuestaHttp): RespuestaHttp = try {
    hacer().also { sinRespuesta = 0 }
  } catch (e: IOException) {
    medir { fallo(error = e, clase = ClaseRed.de(e)) }
    sinRespuesta += 1
    val t = monotono()
    if (Reglas.tocaAvisarRed(sinRespuesta, avisoRedEn?.let { t - it })) {
      avisoRedEn = t
      medir { avisoRed() }
      alCaerRed()
    }
    throw e
  }

  /**
   * Un 200 que no es «lectura vieja»: cuándo toca el próximo envío si sigue quieto. `enviadoEn` es
   * cuando salió la petición; la respuesta acaba de llegar.
   */
  private fun acomodarAlPiso(modo: Modo, enviadoEn: Long, cuerpo: String) {
    val respondidoEn = ahora()
    val guardado = guardadoDe(cuerpo)
    if (guardado == null) {
      if (primeraRespuestaEn == null) primeraRespuestaEn = respondidoEn
      // El servidor no lo dice: se SUPONE, nunca se da por confirmado.
      if (!supuestoDicho && Reglas.guardadoSupuesto(modo, enviadoEn, primeraRespuestaEn)) {
        supuestoDicho = true
        anotar(RESPUESTA, "guardado supuesto (el servidor no lo dice): los envíos van al piso, contado desde la respuesta")
      }
    } else {
      primeraRespuestaEn = null
      supuestoDicho = false
    }
    val toca = Reglas.proximoQuieto(modo, guardado, faltaDe(cuerpo), enviadoEn, respondidoEn, primeraRespuestaEn)
    proximoQuietoEn = toca
    if (guardado == false) anotar(RESPUESTA, "el servidor no guardó: reintento en ${(toca - respondidoEn) / 1000} s")
  }

  // Las consultas de red pueden durar varios segundos. La cuenta y el modo que las iniciaron
  // pudieron cambiar mientras esperábamos. El servicio comprueba además la instancia del motor.
  private fun vigente(inicial: DatosSesion): DatosSesion? = sesion()?.takeIf {
    it.token == inicial.token && it.servidor == inicial.servidor && it.modo != Modo.APAGADO
  }

  private fun desconexionVigente(inicial: DatosSesion, actual: DatosSesion, cuerpo: String): Boolean =
    inicial.modo == actual.modo && actual.viajeId == null &&
      Reglas.desconectoElServidor(actual.modo, conectadoDe(cuerpo))

  private fun vaciar(forzado: Boolean): Resultado {
    var resultado = Resultado.NADA
    var preguntado = false
    var vuelta = 0
    while (vuelta++ < MAX_VUELTAS) {
      val datos = sesion() ?: return Resultado.SIN_SESION
      val t = ahora()
      val fuera = cola.recortar(t, datos.viajeId)
      if (fuera > 0) anotar(COLA_RECORTADA, "$fuera puntos")
      val lote = cola.lote(Reglas.LOTE_MAX_PUNTOS.toInt())
      enCola = cola.tamano()
      if (lote.isEmpty()) return resultado
      // El espaciado se mira una vez, al entrar: lo que sigue en este mismo toque ya tiene red.
      if (vuelta == 1 && !forzado && t < proximoIntento) return Resultado.EN_COLA
      // Un envío lleva un solo viaje: salen juntos los más viejos que comparten el del primero.
      val viaje = viajeDe(lote.first())
      val grupo = lote.takeWhile { viajeDe(it) == viaje }
      if (grupo.size > 1 && viaje != null && viaje == datos.viajeId && !preguntado) {
        // Al volver la señal, LO PRIMERO: ¿el viaje sigue siendo mío? (C-UN-VIAJE-UN-CONDUCTOR)
        preguntado = true
        val sigue = sigueSiendoSuyo(datos, viaje)
        if (vigente(datos) == null) return Resultado.SIN_SESION
        when (sigue) {
          false -> {
            perder(viaje)
            continue
          }
          // Ni la pregunta salió: no hay red. No se gasta otro intento con el lote.
          null -> return fallar(datos.modo, t)
          true -> Unit
        }
      }
      val uno = grupo.size == 1
      val ruta = if (uno) RUTA_PUNTO else RUTA_LOTE
      val cuerpo = if (uno) cuerpoDe(grupo[0].lectura, viaje, t) else cuerpoDeLote(grupo, viaje, t)
      anotar(ENVIO, "POST $ruta puntos=${grupo.size} modo=${datos.modo.texto} viaje=${viaje ?: "-"} cola=$enCola")
      if (vigente(datos) == null) return Resultado.SIN_SESION
      val r = try {
        pedir { transporte.post(datos.servidor.trimEnd('/') + ruta, datos.token, cuerpo.toString()) }
      } catch (e: IOException) {
        anotar(ENVIO_FALLO, "${e.javaClass.simpleName}: ${e.message}")
        return fallar(datos.modo, t)
      }
      val actual = vigente(datos) ?: return Resultado.SIN_SESION
      val que = Reglas.respuesta(r.estado, r.marcaSesion, codigoDe(r.cuerpo))
      anotar(RESPUESTA, "${r.estado} $que en ${ahora() - t} ms")
      if (r.estado !in 200..299) medir { fallo(codigo = r.estado) }
      val ids = grupo.map { it.id }
      when (que) {
        "recibido" -> {
          if (!acuseValido(r.cuerpo, grupo.size)) {
            medir { fallo(error = IOException("acuse inválido")) }
            anotar(ENVIO_FALLO, "acuse inválido para ${grupo.size} puntos; se conservan en cola")
            return fallar(datos.modo, t)
          }
          if (desconexionVigente(datos, actual, r.cuerpo)) {
            alDesconectar()
            return Resultado.DESCONECTADO
          }
          avisarRespuesta(r.cuerpo)
          cola.soltar(ids)
          enCola = cola.tamano()
          fallos = 0
          fallosSeguidos = 0
          proximoIntento = 0
          // «ok» pero el servidor no la guardó por vieja: no cuenta como envío y la próxima lectura
          // sale enseguida (C-LECTURA-VIEJA-NO-ES-ENVIO).
          if (esLecturaVieja(r.cuerpo)) {
            medir { sinGuardar(vieja = true) }
            ultimoEncolado = null
            proximoQuietoEn = null
            primeraRespuestaEn = null
            supuestoDicho = false
          } else {
            if (confirmaPosicion(r.cuerpo)) {
              // C-AVISO-MOTOR-ACTIVO: el aviso y el sensor comparten el mismo acuse de posición.
              ultimoRecibidoEn = t
              medir { recibido(datos.viajeId != null, grupo.last().lectura.recibidaEn) }
            } else {
              medir { sinGuardar(vieja = false) }
            }
            acomodarAlPiso(datos.modo, t, r.cuerpo)
          }
          resultado = Resultado.RECIBIDO
        }
        "sesion_terminada" -> {
          alTerminarSesion()
          return Resultado.SESION_TERMINADA
        }
        "viaje_no_es_tuyo" -> {
          // Ese viaje ya no es suyo: sus puntos salen en la vuelta siguiente, sin el viaje (sigue
          // contando como conductor conectado). Sin viaje en el envío no puede pasar: se suelta.
          if (viaje != null) perder(viaje) else cola.soltar(ids)
          resultado = Resultado.VIAJE_NO_ES_TUYO
        }
        "descartar" -> {
          // C-COLA-NO-SE-TRANCA: lo que el servidor rechaza por formato no vuelve a servir.
          cola.soltar(ids)
          enCola = cola.tamano()
          resultado = Resultado.DESCARTADO
        }
        else -> return fallar(datos.modo, t)
      }
    }
    return resultado
  }

  /** El teléfono habla y su posición es vieja: que el servidor lo sepa, espaciado y con la edad de verdad. */
  private fun contacto(): Resultado {
    if (ultima == null) return Resultado.OMITIDO
    val t = monotono()
    val edad = maxOf(0, t - ultimaDe)
    if (!Reglas.tocaContacto(edad, ultimoContactoEn?.let { t - it })) return Resultado.OMITIDO
    if (contactoIntentadoEn?.let { t - it in 0 until Reglas.RELOJ_VIDA_MS } == true) return Resultado.OMITIDO
    contactoIntentadoEn = t
    return latido()
  }

  private fun mismoLugar(a: Lectura, b: Lectura?) = b != null && a.lat == b.lat && a.lng == b.lng

  private fun latido(): Resultado {
    val datos = sesion() ?: return Resultado.SIN_SESION
    val u = ultima
    if (u == null) {
      anotar(LATIDO, "sin posición todavía: no se manda")
      return Resultado.NADA
    }
    val t = ahora()
    // Sin GPS la última posición envejece. Mientras sirve, sale como siempre. Ya vieja, el servidor no la
    // guarda pero anota que el teléfono vive: sale espaciada, y nunca con más edad de la que él entiende.
    // La edad se mide con el reloj de arranque: la hora de pared la puede mover el teléfono.
    val mono = monotono()
    val edad = maxOf(0, mono - ultimaDe)
    val vieja = !Reglas.latidoSirve(edad)
    if (vieja && !Reglas.tocaContacto(edad, ultimoContactoEn?.let { mono - it })) {
      anotar(LATIDO, "posición de $edad ms, vieja para el servidor: no toca")
      return Resultado.NADA
    }
    // Apagó la ubicación o quitó el permiso: decir «sigo vivo» le quitaría el aviso y le ofrecería viajes.
    if (vieja && !ubicacionLista()) {
      anotar(LATIDO, "ubicación apagada o sin permiso: no se manda")
      return Resultado.NADA
    }
    val viaje = datos.viajeId?.takeIf { it !in rechazados }
    val cuerpo = cuerpoDe(u, viaje, t).put("edadMs", edad).put("latido", true)
    anotar(LATIDO, "POST $RUTA_PUNTO edad=${cuerpo.getLong("edadMs")} ms viaje=${viaje ?: "-"}")
    if (vigente(datos) == null) return Resultado.SIN_SESION
    val r = try {
      pedir { transporte.post(datos.servidor.trimEnd('/') + RUTA_PUNTO, datos.token, cuerpo.toString()) }
    } catch (e: IOException) {
      anotar(ENVIO_FALLO, "latido · ${e.javaClass.simpleName}: ${e.message}")
      return Resultado.REINTENTAR
    }
    val actual = vigente(datos) ?: return Resultado.SIN_SESION
    val que = Reglas.respuesta(r.estado, r.marcaSesion, codigoDe(r.cuerpo))
    anotar(RESPUESTA, "${r.estado} $que en ${ahora() - t} ms (latido)")
    if (r.estado !in 200..299) medir { fallo(codigo = r.estado) }
    return when (que) {
      "recibido" -> {
        if (!acuseValido(r.cuerpo, 1)) {
          anotar(ENVIO_FALLO, "latido sin acuse válido")
          return Resultado.REINTENTAR
        }
        if (desconexionVigente(datos, actual, r.cuerpo)) {
          alDesconectar()
          Resultado.DESCONECTADO
        } else {
          avisarRespuesta(r.cuerpo)
          ultimoLatidoEn = t
          if (vieja) {
            ultimoContactoEn = mono
            // La primera posición buena sale enseguida, aunque esté quieto.
            ultimoEncolado = null
            medir { contacto() }
          }
          Resultado.LATIDO
        }
      }
      "sesion_terminada" -> {
        alTerminarSesion()
        Resultado.SESION_TERMINADA
      }
      "viaje_no_es_tuyo" -> {
        if (viaje != null) perder(viaje)
        Resultado.VIAJE_NO_ES_TUYO
      }
      "descartar" -> Resultado.DESCARTADO
      else -> Resultado.REINTENTAR
    }
  }

  private fun viajeDe(p: Cola.Punto): String? = p.viajeId?.takeIf { it !in rechazados }

  private fun fallar(modo: Modo, t: Long): Resultado {
    fallos += 1
    fallosSeguidos = fallos
    proximoIntento = t + Reglas.esperaReintento(fallos, modo)
    return Resultado.REINTENTAR
  }

  private fun perder(viaje: String) {
    if (rechazados.size >= MAX_RECHAZADOS) rechazados.clear()
    rechazados.add(viaje)
    anotar(VIAJE_PERDIDO, viaje)
    alPerderViaje(viaje)
  }

  /**
   * true = sigue siendo suyo; false = el servidor dijo claro que no; null = no hubo respuesta (sin red).
   * Solo un «no» claro cuenta: con un error del servidor, el viaje se sigue dando por suyo.
   */
  private fun sigueSiendoSuyo(datos: DatosSesion, viaje: String): Boolean? {
    val r = try {
      pedir { transporte.get(datos.servidor.trimEnd('/') + RUTA_VIAJE_ACTUAL, datos.token) }
    } catch (e: IOException) {
      anotar(ENVIO_FALLO, "pregunta del viaje · ${e.javaClass.simpleName}: ${e.message}")
      return null
    }
    if (r.estado !in 200..299) return true
    return try {
      // Un viaje terminado normalmente ya no aparece entre las operaciones activas. Mantener
      // su id permite que el servidor asigne el recorrido tardío al viaje correcto. Solo indica
      // pérdida un «perdido» de ESTE viaje. El POST también valida la propiedad del lote.
      val respuesta = JSONObject(r.cuerpo)
      val perdido = respuesta.optJSONObject("perdido")
      !(respuesta.has("operacion") && respuesta.isNull("operacion") &&
        perdido?.opt("id") == viaje && (perdido.opt("motivo") as? String)?.isNotBlank() == true)
    } catch (e: Exception) {
      true
    }
  }

  companion object {
    const val RUTA_PUNTO = "/datos/repartidor/ubicacion"
    const val RUTA_LOTE = "/datos/repartidor/ubicaciones"
    /** «¿El viaje sigue siendo mío?»: se pregunta antes de mandar un lote guardado sin señal. */
    const val RUTA_VIAJE_ACTUAL = "/datos/conductor/operaciones/actual"

    /** Envíos seguidos en un mismo toque: 12 lotes de 300 vacían una cola llena de un viaje largo. */
    private const val MAX_VUELTAS = 12
    private const val MAX_RECHAZADOS = 20

    // Las mismas palabras que `Bitacora` (aquí no se puede nombrar: `Bitacora` usa el registro de Android).
    const val ENVIO = "envio"
    const val ENVIO_OMITIDO = "envio_omitido"
    const val ENVIO_FALLO = "envio_fallo"
    const val RESPUESTA = "respuesta"
    const val LATIDO = "latido"
    const val COLA_RECORTADA = "cola_recortada"
    const val VIAJE_PERDIDO = "viaje_perdido"
    const val RESCATE = "gps_rescate"
    const val DESPIERTO_FALLO = "despierto_fallo"

    /**
     * El cuerpo que recibe el servidor, igual al de JavaScript (`paraEnviarUbicacion`): posición,
     * precisión, si el teléfono la marca simulada, la EDAD de la lectura y la hora del envío. La edad es
     * la verdadera (`Reglas.edadVerdadera`): la que traía al llegar más lo que esperó en el teléfono.
     */
    fun cuerpoDe(l: Lectura, viajeId: String?, ahora: Long): JSONObject {
      val o = JSONObject()
      o.put("lat", l.lat)
      o.put("lng", l.lng)
      o.put("precision", l.precisionM ?: JSONObject.NULL)
      o.put("simulada", l.simulada)
      o.put("edadMs", Reglas.edadVerdadera(l.edadAlRecibirMs, l.recibidaEn, ahora))
      o.put("enviadaEn", ahora)
      // La identidad del punto sale del GPS guardado en la cola. La edad monotónica puede
      // diferir 1 ms al redondear. «leidaEn» identifica otro tipo de aviso en el servidor.
      if (l.leidaEn in 1L..9_007_199_254_740_991L) o.put("instanteGps", l.leidaEn)
      if (viajeId != null) o.put("viajeId", viajeId)
      return o
    }

    /** El lote: los puntos en orden (el más nuevo al final) y, una sola vez, el viaje. */
    fun cuerpoDeLote(puntos: List<Cola.Punto>, viajeId: String?, ahora: Long): JSONObject {
      val lista = JSONArray()
      for (p in puntos) lista.put(cuerpoDe(p.lectura, null, ahora))
      val o = JSONObject().put("puntos", lista)
      if (viajeId != null) o.put("viajeId", viajeId)
      return o
    }

    /** El `codigo` del cuerpo de un error del servidor, si lo trae. */
    fun codigoDe(cuerpo: String): String? = try {
      JSONObject(cuerpo).optString("codigo").takeIf { it.isNotEmpty() }
    } catch (e: Exception) {
      null
    }

    /** «conectado» de la respuesta: `null` si no viene (servidor de antes) o no es un sí o un no. */
    fun conectadoDe(cuerpo: String): Boolean? = try {
      JSONObject(cuerpo).opt("conectado") as? Boolean
    } catch (e: Exception) {
      null
    }

    /** «guardado» de la respuesta: `null` si no viene (servidor de antes) o no es un sí o un no. */
    fun guardadoDe(cuerpo: String): Boolean? = try {
      JSONObject(cuerpo).opt("guardado") as? Boolean
    } catch (e: Exception) {
      null
    }

    /** Los segundos que faltan del piso, si el servidor los dice. */
    fun faltaDe(cuerpo: String): Long? = try {
      (JSONObject(cuerpo).opt("faltaS") as? Number)?.toLong()
    } catch (e: Exception) {
      null
    }

    // La ruta de lote siempre devuelve la cantidad total. «guardado» decide si se
    // renovó la posición, no si fueron recibidos los puntos del recorrido.
    private fun acuseValido(cuerpo: String, cantidad: Int): Boolean = try {
      val respuesta = JSONObject(cuerpo)
      respuesta.opt("ok") == true &&
        (cantidad == 1 || respuesta.opt("recibidos") == cantidad)
    } catch (e: Exception) {
      false
    }

    // El servidor anterior puede confirmar recepción sin confirmar el guardado de la posición.
    private fun confirmaPosicion(cuerpo: String): Boolean = try {
      val respuesta = JSONObject(cuerpo)
      respuesta.opt("ok") == true && respuesta.opt("guardado") == true
    } catch (e: Exception) {
      false
    }

    private fun esLecturaVieja(cuerpo: String): Boolean = try {
      JSONObject(cuerpo).optBoolean("lecturaVieja", false)
    } catch (e: Exception) {
      false
    }
  }
}
