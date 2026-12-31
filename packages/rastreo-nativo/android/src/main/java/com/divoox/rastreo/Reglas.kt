package com.divoox.rastreo

import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * C-RASTREO-NATIVO (28 dic 2026) — todos los países · Driver Android. Las reglas del rastreo, en Kotlin.
 *
 * NO son la fuente: la fuente es `packages/compartido/src/rastreoNativo.ts` (y lo que ella toma de
 * `rastreoConductor.ts`, `latidoUbicacion.ts` y `servicioUbicacion.ts`). Aquí se repiten tal cual, y la
 * lista `casos/reglas.json` corre contra los dos. Un cambio aquí sin el mismo cambio allá (o al revés)
 * tiene que salir en rojo. Este archivo no usa nada de Android: se puede correr en cualquier máquina.
 */
object Reglas {
  // Los mismos nombres y números que CONSTANTES_RASTREO_NATIVO (la prueba de la nube los compara).
  const val LATIDO_MS = 120_000L
  const val MOVIDO_ACTIVO_M = 25L
  const val MOVIDO_LIBRE_M = 250L
  const val PRECISION_MAX_M = 100_000L
  const val LECTURA_VIEJA_MS = 90_000L
  const val MINIMO_CORTE_S = 180L
  const val MAXIMO_CORTE_S = 86_400L
  const val COLA_MAX_PUNTOS = 500L
  const val COLA_MAX_EDAD_MS = 1_800_000L
  const val COLA_MAX_VIAJE = 2_000L
  const val COLA_ADELGAZA_CADA_MS = 30_000L
  const val COLA_INTACTO_MS = 300_000L
  const val LOTE_MAX_PUNTOS = 300L
  const val RELOJ_TOLERANCIA_MS = 5_000L
  const val EDAD_RELOJ_DUDOSO_MS = 90_001L
  const val REINTENTO_BASE_MS = 5_000L
  const val REINTENTO_TOPE_MS = 30_000L
  const val REINTENTO_TOPE_ACTIVO_MS = 30_000L
  const val RELOJ_ENVIO_MS = 30_000L
  const val RELOJ_VIDA_MS = 60_000L
  const val TOPE_LECTURA_FRESCA_MS = 10_000L
  const val FUENTE_REINTENTO_BASE_MS = 5_000L
  const val FUENTE_REINTENTO_TOPE_MS = 60_000L
  const val CANDADO_TOPE_MS = 30_000L
  const val CANDADO_TOPE_SEGUIDO_MS = 120_000L
  const val DESPIERTO_TOPE_MS = 90_000L
  const val DESPIERTO_VIGENCIA_MS = 900_000L
  const val PISO_GUARDADO_LIBRE_MS = 90_000L
  const val PISO_GUARDADO_ACTIVO_MS = 60_000L
  const val REPETIR_SIN_CONFIRMAR_MS = 30_000L
  const val HOLGURA_RESPUESTA_MS = 3_000L
  const val MARGEN_SUPUESTO_MS = 3_000L
  const val RESCATE_GPS_TOPE_MS = 15_000L
  const val RESCATE_GPS_ESPERA_BASE_MS = 120_000L
  const val RESCATE_GPS_ESPERA_TOPE_MS = 600_000L
  const val FUENTE_SANA_MS = 120_000L
  const val FUENTE_REPONER_BASE_MS = 120_000L
  const val FUENTE_REPONER_TOPE_MS = 900_000L
  const val FUENTE_REPONER_TOPE_ACTIVO_MS = 120_000L
  const val CONTACTO_CADA_MS = 100_000L
  const val CONTACTO_EDAD_MAX_MS = 21_600_000L
  const val RED_AVISO_FALLOS = 3L
  const val RED_AVISO_CADA_MS = 300_000L

  /** Las causas de un corte, de la que más manda a la que menos (CAUSAS_CORTE_NATIVO). */
  val CAUSAS_CORTE = listOf(
    "sesion_terminada",
    "permiso_quitado",
    "gps_apagado",
    "proceso_muerto",
    "servicio_detenido",
    "envio_fallo",
    "sin_lecturas",
  )

  /** Metros entre dos puntos, redondeados: la misma fórmula que `metrosEntre` (haversine, R = 6371 km). */
  fun metrosEntre(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Long {
    val rad = { g: Double -> g * Math.PI / 180 }
    val dLat = rad(lat2 - lat1)
    val dLng = rad(lng2 - lng1)
    val h = sin(dLat / 2).pow(2) + cos(rad(lat1)) * cos(rad(lat2)) * sin(dLng / 2).pow(2)
    return Math.round(2 * 6371 * asin(sqrt(h)) * 1000)
  }

  /**
   * ¿Toca mandar esta lectura? (`tocaMandarSegunModo`). Desconectado, nunca. La primera, siempre. Después,
   * al cumplirse el latido o al moverse 25 m con trabajo en curso, 250 m libre. `ultimoEn` null = todavía
   * no se mandó ninguna.
   */
  fun tocaMandar(
    modo: Modo,
    ultimoLat: Double,
    ultimoLng: Double,
    ultimoEn: Long?,
    lat: Double,
    lng: Double,
    ahora: Long,
  ): Boolean {
    if (modo == Modo.APAGADO) return false
    if (ultimoEn == null) return true
    if (ahora - ultimoEn >= LATIDO_MS) return true
    val umbral = if (modo == Modo.ACTIVO) MOVIDO_ACTIVO_M else MOVIDO_LIBRE_M
    return metrosEntre(ultimoLat, ultimoLng, lat, lng) >= umbral
  }

  /** ¿El servidor admite este punto? (`ubicacionAdmisible`). Uno malo tumba el lote entero. */
  fun seAdmite(lat: Double, lng: Double, precision: Double?): Boolean {
    if (lat.isNaN() || lat.isInfinite() || lng.isNaN() || lng.isInfinite()) return false
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false
    return precision == null || (precision >= 0 && precision <= PRECISION_MAX_M)
  }

  /** ¿Fue un corte, y de qué? (`corteNativo`). La causa es la primera que se cumple, en orden. */
  fun corte(
    ultimoEnvioEn: Long?,
    ahora: Long,
    sesionTerminada: Boolean,
    permiso: Boolean,
    gpsEncendido: Boolean,
    procesoMurio: Boolean,
    servicioDetenido: Boolean,
    lecturas: Long,
  ): Corte? {
    if (ultimoEnvioEn == null || ultimoEnvioEn == 0L) return null
    val s = Math.round((ahora - ultimoEnvioEn) / 1000.0)
    if (s < MINIMO_CORTE_S || s > MAXIMO_CORTE_S) return null
    val causa = when {
      sesionTerminada -> "sesion_terminada"
      !permiso -> "permiso_quitado"
      !gpsEncendido -> "gps_apagado"
      procesoMurio -> "proceso_muerto"
      servicioDetenido -> "servicio_detenido"
      lecturas > 0 -> "envio_fallo"
      else -> "sin_lecturas"
    }
    return Corte(s, causa)
  }

  /** Los topes de la cola (`TopesDeCola`). En las pruebas se pasan otros, pequeños. */
  data class Topes(
    val maxPuntos: Long = COLA_MAX_PUNTOS,
    val maxEdadMs: Long = COLA_MAX_EDAD_MS,
    val maxViaje: Long = COLA_MAX_VIAJE,
    val adelgazaCadaMs: Long = COLA_ADELGAZA_CADA_MS,
    val intactoMs: Long = COLA_INTACTO_MS,
  )

  /**
   * Qué puntos de la cola se quedan (`recorteDeCola`): sus posiciones, con la lista del más viejo al más
   * nuevo. Los que no son del viaje en curso: fuera los viejos y, si no caben, los más viejos. Los del
   * viaje en curso tienen su tope alto: al pasarlo se adelgaza lo más viejo a un punto cada
   * `adelgazaCadaMs`, solo hasta caber; nunca el tramo entero ni los últimos `intactoMs`.
   */
  fun recorteDeCola(
    leidas: List<Long>,
    viajes: List<String?>,
    ahora: Long,
    viajeEnCurso: String?,
    topes: Topes = Topes(),
  ): List<Int> {
    val delViaje = { i: Int -> viajeEnCurso != null && viajes[i] == viajeEnCurso }
    val fuera = HashSet<Int>()
    val libres = leidas.indices.filter { !delViaje(it) }
    val vigentes = libres.filter { ahora - leidas[it] <= topes.maxEdadMs }
    fuera.addAll(libres - vigentes.toSet())
    fuera.addAll(vigentes.take(maxOf(0, vigentes.size - topes.maxPuntos.toInt())))

    val suyos = leidas.indices.filter(delViaje)
    var sobran = suyos.size - topes.maxViaje
    var guardado: Long? = null
    for (i in suyos) {
      if (sobran <= 0 || ahora - leidas[i] <= topes.intactoMs) break
      val g = guardado
      if (g == null || leidas[i] - g >= topes.adelgazaCadaMs) {
        guardado = leidas[i]
      } else {
        fuera.add(i)
        sobran -= 1
      }
    }
    return leidas.indices.filter { it !in fuera }
  }

  /**
   * La edad VERDADERA de un punto al mandarlo (`edadVerdaderaNativa`): la que traía más lo que esperó en
   * el teléfono. Si el reloj retrocedió más que la tolerancia, viaja como vieja, nunca como nueva.
   */
  fun edadVerdadera(edadAlRecibirMs: Long, recibidaEn: Long, ahora: Long): Long {
    val espera = ahora - recibidaEn
    if (espera < -RELOJ_TOLERANCIA_MS) return maxOf(edadAlRecibirMs, EDAD_RELOJ_DUDOSO_MS)
    return edadAlRecibirMs + maxOf(0, espera)
  }

  /** ¿Toca pedir una lectura fresca? (`tocaPedirFresca`, el reloj de vida). */
  fun tocaPedirFresca(ultimaLecturaEn: Long?, ahora: Long): Boolean =
    ultimaLecturaEn == null || ahora - ultimaLecturaEn >= RELOJ_VIDA_MS

  /** Lo que puede decir `respuesta` (RESPUESTAS_ENVIO). */
  val RESPUESTAS = listOf("recibido", "sesion_terminada", "viaje_no_es_tuyo", "descartar", "reintentar")

  /**
   * Qué hace el envío con lo que contestó el servidor (`respuestaDelEnvio`). SOLO un 401 con la marca
   * del servidor es «sesión terminada». Ningún otro 401 ni error borra nada: se reintenta.
   */
  fun respuesta(estado: Int, marcaSesion: String?, codigo: String?): String = when {
    estado in 200..299 -> "recibido"
    estado == 401 && (marcaSesion == "terminada" || codigo == "sesion_terminada") -> "sesion_terminada"
    estado == 409 && codigo == "viaje_no_es_tuyo" -> "viaje_no_es_tuyo"
    estado == 400 || estado == 413 || estado == 422 -> "descartar"
    else -> "reintentar"
  }

  /**
   * Cuánto espera el envío antes de reintentar (`esperaReintento`): cinco segundos y el doble cada vez,
   * hasta medio minuto (C-ENVIO-NO-ESPERA), con o sin trabajo en curso. Sin fallos no se espera.
   */
  fun esperaReintento(fallosSeguidos: Int, modo: Modo): Long {
    if (fallosSeguidos <= 0) return 0L
    val tope = if (modo == Modo.ACTIVO) REINTENTO_TOPE_ACTIVO_MS else REINTENTO_TOPE_MS
    return min(tope, REINTENTO_BASE_MS shl (min(fallosSeguidos, 20) - 1))
  }

  /**
   * «200» no es «guardado». El servidor contesta 200 pero NO reescribe la posición de un conductor quieto
   * antes de su piso (90 s libre, 60 s con trabajo). El servidor de hoy lo dice en la respuesta
   * («guardado» y lo que falta); el de antes, no. El piso es del servidor y no se toca: el motor se
   * acomoda a él.
   */
  fun pisoGuardado(modo: Modo): Long =
    if (modo == Modo.ACTIVO) PISO_GUARDADO_ACTIVO_MS else PISO_GUARDADO_LIBRE_MS

  /**
   * Cada cuánto sale un envío aunque no se haya movido (`cadaCuanto`). Sin saber que el servidor
   * guardó, se repite cada 30 s. Guardado: libre, al piso del servidor (así cada envío se guarda);
   * con trabajo, el latido de siempre.
   */
  fun cadaCuanto(modo: Modo, confirmado: Boolean): Long = when {
    !confirmado -> REPETIR_SIN_CONFIRMAR_MS
    modo == Modo.ACTIVO -> LATIDO_MS
    else -> PISO_GUARDADO_LIBRE_MS
  }

  /**
   * Servidor de antes, que no dice si guardó: ¿ya se puede SUPONER guardado? (`guardadoSupuesto`). Solo
   * cuando este envío sale un piso entero, más el margen, después de la primera RESPUESTA (no del primer
   * envío: la respuesta puede tardar, y el servidor guarda con la hora en que le llega).
   */
  fun guardadoSupuesto(modo: Modo, enviadoEn: Long, primeraRespuestaEn: Long?): Boolean =
    primeraRespuestaEn != null && enviadoEn - primeraRespuestaEn >= pisoGuardado(modo) + MARGEN_SUPUESTO_MS

  /**
   * Cuándo toca el próximo envío de alguien quieto, según lo que contestó el servidor (`proximoQuieto`).
   * - Dijo «guardado»: es la verdad. El piso se cuenta desde la respuesta; si tardó, desde el envío más
   *   una holgura (el servidor guardó con la hora de llegada, que es anterior a la respuesta).
   * - Dijo que NO guardó: se reintenta cuando se cumpla lo que falta del piso, o a los 30 s.
   * - No lo dice (servidor de antes): cada 30 s hasta poder suponerlo; después, piso más margen
   *   contados desde la RESPUESTA.
   */
  fun proximoQuieto(
    modo: Modo,
    guardado: Boolean?,
    faltaS: Long?,
    enviadoEn: Long,
    respondidoEn: Long,
    primeraRespuestaEn: Long?,
  ): Long = when (guardado) {
    true -> min(respondidoEn, enviadoEn + HOLGURA_RESPUESTA_MS) + cadaCuanto(modo, true)
    false -> {
      val falta = if (faltaS != null && faltaS > 0) faltaS * 1000 else REPETIR_SIN_CONFIRMAR_MS
      respondidoEn + min(falta, REPETIR_SIN_CONFIRMAR_MS)
    }
    null ->
      if (guardadoSupuesto(modo, enviadoEn, primeraRespuestaEn)) {
        respondidoEn + cadaCuanto(modo, true) + MARGEN_SUPUESTO_MS
      } else {
        enviadoEn + REPETIR_SIN_CONFIRMAR_MS
      }
  }

  /**
   * ¿Se puede pedir el servicio? (`puedeArrancar`). Pedirlo sin poder ponerlo en primer plano hace que
   * Android CIERRE la app a los pocos segundos. Desde la app al frente basta el permiso de ubicación;
   * desde atrás (la alarma, el reinicio, un aviso) hace falta «todo el tiempo». Y nunca contra quien ya
   * no está en línea. Devuelve «si», «sin_sesion» o «sin_permiso».
   */
  fun puedeArrancar(desdeLaApp: Boolean, enLinea: Boolean, ubicacion: Boolean, todoElTiempo: Boolean): String = when {
    !enLinea -> "sin_sesion"
    !ubicacion -> "sin_permiso"
    !desdeLaApp && !todoElTiempo -> "sin_permiso"
    else -> "si"
  }

  /**
   * ¿Sirve mandar el latido? (`latidoSirve`). El servidor no guarda una posición de más de
   * `LECTURA_VIEJA_MS`: sin GPS, mandarla cada minuto son peticiones que no sirven de nada.
   */
  fun latidoSirve(edadMs: Long): Boolean = edadMs in 0..LECTURA_VIEJA_MS

  /**
   * ¿El servidor dijo que el conductor ya NO está conectado? (`desconectoElServidor`). Solo cuenta
   * esperando viajes: con trabajo en curso el servidor sigue necesitando la posición aunque lo tenga
   * desconectado. Si el campo no viene (servidor de antes), `null`: se sigue como siempre.
   */
  fun desconectoElServidor(modo: Modo, conectado: Boolean?): Boolean =
    modo == Modo.LIBRE && conectado == false

  /**
   * Al elegir motor, ¿hay que parar este? (`paraAlElegir`). Solo si lo usaba y deja de usarlo. Con la
   * misma elección no se toca: un motor que ya corre no se apaga para volver a encenderlo.
   */
  fun paraAlElegir(antes: Boolean, despues: Boolean): Boolean = antes && !despues

  /**
   * ¿Se publica el aviso? (`publicaAviso`). Si el mismo texto ya está a la vista, no: el servicio que
   * vuelve y la alarma que dispara diez segundos después piden el mismo aviso, y sale UNA vez.
   */
  fun publicaAviso(puesto: String?, texto: String): Boolean = puesto != texto

  /**
   * ¿Toca pedirle UNA posición al GPS del sistema? (`tocaRescate`, C-RESCATE-GPS). Google no dio una
   * fresca. Si el rescate anterior sirvió, enseguida; si no, dos minutos y el doble cada vez, hasta diez.
   */
  fun tocaRescate(fallos: Int, desdeUltimoMs: Long?): Boolean =
    fallos <= 0 || desdeUltimoMs == null ||
      desdeUltimoMs >= min(RESCATE_GPS_ESPERA_TOPE_MS, RESCATE_GPS_ESPERA_BASE_MS shl (min(fallos, 20) - 1))

  /**
   * ¿Hay que quitar la suscripción y ponerla de nuevo? (`tocaReponerFuente`, C-RESCATE-GPS). Quitarla en
   * cada fallo no deja que el GPS llegue a fijar. Sin suscripción (`desdePedidaMs` null), sí. Si dio una
   * posición buena hace poco, no. Si calla, a los dos minutos de pedida y el doble cada vez, hasta quince.
   * Con un viaje en curso, nunca más de dos.
   */
  fun tocaReponerFuente(desdePedidaMs: Long?, desdeBuenaMs: Long?, intentos: Int, modo: Modo): Boolean = when {
    desdePedidaMs == null -> true
    desdeBuenaMs != null && desdeBuenaMs < FUENTE_SANA_MS -> false
    else -> {
      val tope = if (modo == Modo.ACTIVO) FUENTE_REPONER_TOPE_ACTIVO_MS else FUENTE_REPONER_TOPE_MS
      desdePedidaMs >= min(tope, FUENTE_REPONER_BASE_MS shl intentos.coerceIn(0, 20))
    }
  }

  /**
   * ¿Toca mandar el contacto? (`tocaContacto`, C-RESCATE-GPS): el teléfono habla, pero su posición ya es
   * vieja para el servidor. Con más de seis horas no sirve para ofrecer, y con más de un día el servidor la tomaría
   * por FRESCA: nunca sale. `desdeUltimoMs` negativo = el reloj del teléfono se atrasó.
   */
  fun tocaContacto(edadMs: Long, desdeUltimoMs: Long?): Boolean =
    edadMs > LECTURA_VIEJA_MS && edadMs <= CONTACTO_EDAD_MAX_MS &&
      (desdeUltimoMs == null || desdeUltimoMs < 0 || desdeUltimoMs >= CONTACTO_CADA_MS)

  /** ¿Se le dice a Android que revise la red? (`tocaAvisarRed`): varios envíos seguidos sin respuesta. */
  fun tocaAvisarRed(seguidos: Int, desdeUltimoMs: Long?): Boolean =
    seguidos >= RED_AVISO_FALLOS &&
      (desdeUltimoMs == null || desdeUltimoMs < 0 || desdeUltimoMs >= RED_AVISO_CADA_MS)

  /** Cuánto se espera antes de volver a pedir las lecturas a Android (`esperaFuente`). */
  fun esperaFuente(intentos: Int): Long {
    if (intentos <= 0) return 0L
    return min(FUENTE_REINTENTO_TOPE_MS, FUENTE_REINTENTO_BASE_MS shl (min(intentos, 20) - 1))
  }
}
