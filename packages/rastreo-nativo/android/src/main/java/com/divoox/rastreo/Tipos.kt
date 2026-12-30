package com.divoox.rastreo

/**
 * C-RASTREO-NATIVO: los tipos que no dependen de Android. Con `Reglas.kt`, `Envio.kt` y lo demás que no
 * importa nada de Android, se compilan y se EJECUTAN en la Mac con dobles.
 */
enum class Modo(val texto: String) {
  APAGADO("apagado"),
  LIBRE("libre"),
  ACTIVO("activo");

  companion object {
    /** Con duda, el más exigente (activo), igual que `modoGuardadoAlArrancar`. */
    fun de(texto: String?): Modo = entries.firstOrNull { it.texto == texto } ?: ACTIVO
  }
}

/** Un corte: cuántos segundos duró y por qué. */
data class Corte(val s: Long, val causa: String)

/**
 * Una lectura del GPS. `leidaEn` es la hora del propio GPS; `recibidaEn`, la del teléfono al recibirla;
 * `edadAlRecibirMs`, cuánto tenía ya la lectura al llegar, medida con el reloj que no se puede cambiar
 * (el de arranque del teléfono). Con eso la edad que viaja al servidor es la VERDADERA.
 */
data class Lectura(
  val lat: Double,
  val lng: Double,
  val precisionM: Double?,
  val simulada: Boolean,
  val leidaEn: Long,
  val recibidaEn: Long,
  val edadAlRecibirMs: Long = 0,
  /** El reloj de arranque del teléfono al recibirla: no se atrasa ni se adelanta. Solo en memoria. */
  val recibidaMono: Long? = null,
)

/** Lo que el servicio necesita para enviar: quién es, a dónde, en qué modo y con qué viaje. */
data class DatosSesion(val token: String, val servidor: String, val modo: Modo, val viajeId: String?) {
  // Solo en memoria de esta sesión. Ni copy() al cambiar de modo o viaje ni el disco la heredan.
  private var confirmada: Lectura? = null

  @Synchronized
  fun prepararRelevo(punto: Lectura) {
    confirmada = punto
  }

  @Synchronized
  fun consumirRelevo(): Lectura? = confirmada.also { confirmada = null }
}
