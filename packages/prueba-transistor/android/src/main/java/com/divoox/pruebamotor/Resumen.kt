package com.divoox.pruebamotor

import org.json.JSONObject

/**
 * El proceso estuvo sin correr `s` segundos; `dormidoS` de ellos, porque el procesador dormía. El resto es
 * que Android lo tuvo congelado o parado con el teléfono despierto.
 */
data class Mudo(val s: Long, val dormidoS: Long) {
  companion object {
    const val CADA_MS = 10_000L
    const val DESDE_MS = 30_000L

    /** El reloj de arranque cuenta también dormido; el de actividad, no. */
    fun entre(arranque0: Long, actividad0: Long, arranque1: Long, actividad1: Long): Mudo? {
      val paso = arranque1 - arranque0
      if (paso < DESDE_MS) return null
      return Mudo(paso / 1000, maxOf(0L, paso - (actividad1 - actividad0)) / 1000)
    }
  }
}

/**
 * La vara, igual para los dos motores: huecos de más de 150 segundos sin una posición ACEPTADA por hora
 * conectada, la edad de cada posición y la batería gastada sin cargar. Sale solo del registro del teléfono.
 */
data class Resumen(
  val horas: Double,
  val huecos: Int,
  val huecosPorHora: Double,
  val huecoMayorS: Long,
  val segundosEnHuecos: Long,
  val aceptadas: Int,
  val enviosFallidos: Int,
  val edadMedianaMs: Long?,
  val edadP95Ms: Long?,
  val edadMayorMs: Long?,
  val bateriaGastada: Int,
  val horasSinCargar: Double,
  val mudos: Int,
  val mudoMayorS: Long,
) {
  private class Linea(val q: String, val t: Long, val m: Long, val b: Int, val o: JSONObject)

  companion object {
    const val HUECO_S = 150L

    fun de(lineas: List<String>, ahora: Long, mono: Long, arranque: Int): Resumen {
      var conectadoMs = 0L
      var huecos = 0
      var mayor = 0L
      var enHuecos = 0L
      var aceptadas = 0
      var fallidos = 0
      var gastada = 0
      var sinCargarMs = 0L
      var mudos = 0
      var mudoMayor = 0L
      val edades = ArrayList<Long>()
      var ultimaBuena: Linea? = null
      var previa: Linea? = null

      fun cerrarTramo(hasta: Linea) {
        val desde = ultimaBuena ?: return
        val ms = entre(desde, hasta)
        conectadoMs += ms
        val s = ms / 1000
        if (s > HUECO_S) {
          huecos += 1
          enHuecos += s
          mayor = maxOf(mayor, s)
        }
      }

      for (l in lineas.mapNotNull(::leer)) {
        if (l.q == "conectar") {
          if (ultimaBuena == null) {
            ultimaBuena = l
            previa = l
          }
          continue
        }
        if (ultimaBuena == null) continue
        previa?.let { p ->
          if (p.o.has("bat") && l.o.has("bat") && !p.o.optBoolean("carg") && !l.o.optBoolean("carg")) {
            sinCargarMs += entre(p, l)
            gastada += maxOf(0, p.o.optInt("bat") - l.o.optInt("bat"))
          }
        }
        previa = l
        if (l.q == "desconectar") {
          cerrarTramo(l)
          ultimaBuena = null
        } else if (l.q == "mudo") {
          mudos += 1
          mudoMayor = maxOf(mudoMayor, l.o.optLong("s"))
        } else if (l.q == "envio") {
          if (l.o.optBoolean("ok")) {
            cerrarTramo(l)
            ultimaBuena = l
            aceptadas += 1
            edades.add(l.o.optLong("edad"))
          } else if (l.o.has("fallo")) {
            fallidos += 1
          }
        }
      }
      if (ultimaBuena != null) cerrarTramo(Linea("ahora", ahora, mono, arranque, JSONObject()))
      edades.sort()
      val horas = conectadoMs / 3_600_000.0
      return Resumen(
        horas = horas,
        huecos = huecos,
        huecosPorHora = if (horas > 0) huecos / horas else 0.0,
        huecoMayorS = mayor,
        segundosEnHuecos = enHuecos,
        aceptadas = aceptadas,
        enviosFallidos = fallidos,
        edadMedianaMs = edades.getOrNull((edades.size - 1) / 2),
        edadP95Ms = edades.getOrNull(((edades.size - 1) * 95) / 100),
        edadMayorMs = edades.lastOrNull(),
        bateriaGastada = gastada,
        horasSinCargar = sinCargarMs / 3_600_000.0,
        mudos = mudos,
        mudoMayorS = mudoMayor,
      )
    }

    /** Con el mismo arranque del teléfono, su reloj interno; tras un reinicio, la hora de pared. */
    private fun entre(a: Linea, b: Linea): Long = maxOf(0L, if (a.b == b.b) b.m - a.m else b.t - a.t)

    private fun leer(texto: String): Linea? = try {
      val o = JSONObject(texto)
      Linea(o.getString("q"), o.getLong("t"), o.getLong("m"), o.getInt("b"), o)
    } catch (e: Exception) {
      null
    }
  }
}
