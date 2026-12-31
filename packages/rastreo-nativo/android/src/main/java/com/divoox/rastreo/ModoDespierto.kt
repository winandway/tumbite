package com.divoox.rastreo

import org.json.JSONObject

/**
 * C-MODO-DESPIERTO (30 dic 2026) — todos los países · Driver Android. EXPERIMENTO, apagado de fábrica:
 * mientras el servidor lo pida y el conductor esté conectado, el procesador no duerme. Sirve para saber si
 * los cortes en bloque son el teléfono dormido (mejoran) o el fabricante congelando a Driver (no mejoran).
 *
 *  - Lo decide el servidor en cada respuesta de la posición. Sin el campo (servidor de antes, experimento
 *    apagado) o con uno que no se entiende: apagado, y se suelta en ese momento.
 *  - Cada toma vence sola (`Reglas.DESPIERTO_TOPE_MS`) y la renueva el reloj de envío. Si el servicio
 *    muere o deja de tocar, nadie la renueva. Con `Reglas.DESPIERTO_VIGENCIA_MS` sin respuesta, se suelta.
 *  - `parar` es definitivo: un envío que termina después de desconectarse no lo vuelve a tomar.
 *
 * Una por vida del núcleo del servicio. Sin nada de Android: se ejecuta en la Mac.
 */
class ModoDespierto(
  private val marca: String,
  /** ¿Conectado y con el servicio en primer plano de verdad? */
  private val puede: () -> Boolean,
  private val tomar: () -> Unit,
  private val soltar: (motivo: String) -> Unit,
  private val monotono: () -> Long,
  /** Un fallo de aquí no sale: los envíos y la parada del servicio siguen. Queda registrado. */
  private val alFallar: (detalle: String) -> Unit,
) {
  /** `si` = despierto; `false` = grupo de comparación, que no cambia nada y queda anotado. */
  data class Orden(val si: Boolean, val marcas: List<String>)

  /** El grupo en que va ahora: «despierto», «control» o null (sin experimento). */
  @Volatile
  var grupo: String? = null
    private set

  private var dichoEn = 0L
  private var tomado = false
  private var parado = false

  /** Contestó el servidor. */
  @Synchronized
  fun alResponder(cuerpo: String) {
    val orden = ordenDe(cuerpo)?.takeIf { o -> o.marcas.isEmpty() || o.marcas.any { it.equals(marca, true) } }
    grupo = when (orden?.si) {
      true -> DESPIERTO
      false -> CONTROL
      null -> null
    }
    dichoEn = monotono()
    renovar()
  }

  /** Toca el reloj de envío: renueva lo que siga pedido, o suelta. */
  @Synchronized
  fun renovar() {
    try {
      decidir()
    } catch (e: Exception) {
      // Lo que estuviera tomado vence solo (`Reglas.DESPIERTO_TOPE_MS`).
      alFallar("renovar · ${e.javaClass.simpleName}")
    }
  }

  private fun decidir() {
    val motivo = when {
      parado -> "servicio_parado"
      grupo != DESPIERTO -> "no_pedido"
      monotono() - dichoEn >= Reglas.DESPIERTO_VIGENCIA_MS -> "sin_respuesta"
      !puede() -> "sin_primer_plano"
      else -> null
    }
    if (motivo == null) {
      tomado = true
      tomar()
    } else if (tomado) {
      tomado = false
      soltar(motivo)
    }
  }

  /** Se desconectó, terminó la sesión o se para el servicio. */
  @Synchronized
  fun parar() {
    parado = true
    renovar()
  }

  companion object {
    const val DESPIERTO = "despierto"
    const val CONTROL = "control"

    fun ordenDe(cuerpo: String): Orden? = try {
      JSONObject(cuerpo).optJSONObject("despierto")?.let { o ->
        val marcas = o.getJSONArray("marcas")
        Orden(o.getBoolean("si"), (0 until marcas.length()).map { marcas.getString(it) })
      }
    } catch (e: Exception) {
      null
    }
  }
}
