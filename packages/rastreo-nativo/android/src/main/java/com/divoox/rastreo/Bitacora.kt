package com.divoox.rastreo

import android.util.Log

/**
 * C-RASTREO-NATIVO: lo que le pasa al servicio queda dicho, nunca callado.
 *
 * ESQUELETO: guarda las últimas notas en memoria y las escribe en el registro de Android. Paso 3 del
 * plano: cada corte de tres minutos o más con su causa (`Reglas.corte`), por qué murió el proceso, quién
 * lo levantó y el estado del teléfono, guardado en disco y enviado al servidor.
 */
object Bitacora {
  private const val TAG = "DivooxRastreoNativo"
  private const val TOPE = 50

  const val PRIMER_PLANO = "primer_plano"
  const val PRIMER_PLANO_NEGADO = "primer_plano_negado"
  const val ARRANQUE_PEDIDO = "arranque_pedido"
  const val ARRANQUE_NEGADO = "arranque_negado"
  const val SERVICIO_APAGADO = "servicio_apagado"
  const val SERVICIO_DESTRUIDO = "servicio_destruido"
  const val QUITADA_DE_RECIENTES = "quitada_de_recientes"
  const val AVISO_DEGRADADO = "aviso_degradado"

  data class Nota(val en: Long, val que: String, val detalle: String?)

  private val notas = ArrayDeque<Nota>()

  @Synchronized
  fun anotar(que: String, detalle: String? = null) {
    Log.i(TAG, if (detalle == null) que else "$que · $detalle")
    notas.addLast(Nota(System.currentTimeMillis(), que, detalle?.take(300)))
    while (notas.size > TOPE) notas.removeFirst()
  }

  @Synchronized
  fun ultimas(): List<Nota> = notas.toList()
}
