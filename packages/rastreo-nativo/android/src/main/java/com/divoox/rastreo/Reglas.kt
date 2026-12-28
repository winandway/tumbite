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
  const val REINTENTO_BASE_MS = 5_000L
  const val REINTENTO_TOPE_MS = 120_000L
  const val REINTENTO_TOPE_ACTIVO_MS = 30_000L
  const val RELOJ_ENVIO_MS = 30_000L
  const val RELOJ_VIDA_MS = 60_000L
  const val TOPE_LECTURA_FRESCA_MS = 10_000L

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

  /**
   * Qué puntos de la cola se quedan (`recorteDeCola`): sus posiciones, con la lista del más viejo al más
   * nuevo. Los del viaje en curso no se sueltan nunca. De los demás: fuera los de más de `maxEdadMs`, y
   * si aun así hay más de `maxPuntos`, fuera los más viejos hasta caber.
   */
  fun recorteDeCola(
    leidas: List<Long>,
    viajes: List<String?>,
    ahora: Long,
    viajeEnCurso: String?,
    maxPuntos: Long = COLA_MAX_PUNTOS,
    maxEdadMs: Long = COLA_MAX_EDAD_MS,
  ): List<Int> {
    val delViaje = { i: Int -> viajeEnCurso != null && viajes[i] == viajeEnCurso }
    val quedan = leidas.indices.filter { delViaje(it) || ahora - leidas[it] <= maxEdadMs }
    var sobran = quedan.size - maxPuntos
    return quedan.filter { i ->
      if (sobran <= 0 || delViaje(i)) {
        true
      } else {
        sobran -= 1
        false
      }
    }
  }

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
   * hasta dos minutos; con trabajo en curso, hasta medio minuto. Sin fallos no se espera.
   */
  fun esperaReintento(fallosSeguidos: Int, modo: Modo): Long {
    if (fallosSeguidos <= 0) return 0L
    val tope = if (modo == Modo.ACTIVO) REINTENTO_TOPE_ACTIVO_MS else REINTENTO_TOPE_MS
    return min(tope, REINTENTO_BASE_MS shl (min(fallosSeguidos, 20) - 1))
  }
}
