package com.divoox.rastreo

/**
 * C-RASTREO-NATIVO: los puntos que todavía no recibió el servidor. Cada punto con su lectura (y su hora)
 * y el viaje al que pertenece. La de verdad guarda en disco (`ColaSqlite`) y sobrevive a la muerte del
 * proceso; la de memoria sirve de doble en las pruebas y de respaldo si el disco falla.
 *
 * Los topes NO viven aquí: los decide `Reglas.recorteDeCola` (500 puntos o 30 minutos; el viaje en curso,
 * 2.000 puntos y, al pasarlos, se adelgaza lo más viejo). `recortar` solo los aplica.
 */
interface Cola {
  /** Un punto guardado, con el número de su fila para soltar ESE punto y no «los primeros». */
  data class Punto(val id: Long, val lectura: Lectura, val viajeId: String?)

  /** Lo mínimo de cada punto para decidir el recorte, del más viejo al más nuevo. */
  data class Marca(val id: Long, val recibidaEn: Long, val viajeId: String?)

  fun agregar(lectura: Lectura, viajeId: String?): Boolean

  fun tamano(): Int

  /** Una lectura dudosa del disco nunca autoriza omitir el primer punto. */
  fun sinPendientes(): Boolean = tamano() == 0

  /** Los más viejos primero, hasta `max`. */
  fun lote(max: Int): List<Punto>

  fun marcas(): List<Marca>

  /** El servidor los recibió (o ya no sirven): se sueltan esas filas. */
  fun soltar(ids: List<Long>)

  fun vaciar()
}

/** Aplica los topes de la cola. Devuelve cuántos puntos salieron. */
fun Cola.recortar(ahora: Long, viajeEnCurso: String?, topes: Reglas.Topes = Reglas.Topes()): Int {
  val todas = marcas()
  if (todas.isEmpty()) return 0
  val quedan = Reglas.recorteDeCola(
    todas.map { it.recibidaEn },
    todas.map { it.viajeId },
    ahora,
    viajeEnCurso,
    topes,
  ).toSet()
  val fuera = todas.filterIndexed { i, _ -> i !in quedan }.map { it.id }
  if (fuera.isNotEmpty()) soltar(fuera)
  return fuera.size
}

/** La cola en memoria: doble de las pruebas y respaldo de `ColaSqlite` si el disco falla. */
class ColaEnMemoria : Cola {
  private val puntos = ArrayList<Cola.Punto>()
  private var siguiente = 1L

  @Synchronized
  override fun agregar(lectura: Lectura, viajeId: String?): Boolean {
    if (puntos.any { it.lectura.leidaEn == lectura.leidaEn && it.viajeId == viajeId }) return false
    puntos.add(Cola.Punto(siguiente++, lectura, viajeId))
    return true
  }

  @Synchronized
  override fun tamano(): Int = puntos.size

  @Synchronized
  override fun lote(max: Int): List<Cola.Punto> = puntos.take(max)

  @Synchronized
  override fun marcas(): List<Cola.Marca> = puntos.map { Cola.Marca(it.id, it.lectura.recibidaEn, it.viajeId) }

  @Synchronized
  override fun soltar(ids: List<Long>) {
    val fuera = ids.toSet()
    puntos.removeAll { it.id in fuera }
  }

  @Synchronized
  override fun vaciar() = puntos.clear()
}
