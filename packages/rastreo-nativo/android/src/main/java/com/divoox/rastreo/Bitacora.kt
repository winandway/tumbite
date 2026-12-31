package com.divoox.rastreo

import android.util.Log

/**
 * C-RASTREO-NATIVO: lo que le pasa al servicio queda dicho, nunca callado. Todo sale por el registro de
 * Android con UNA etiqueta (`adb logcat -s DivooxRastreoNativo`), una línea por hecho:
 *
 *   lectura · lat,lng ±precisión edad=…ms          cada lectura que entrega el GPS
 *   envio_omitido · motivo                         no tocaba mandar, o el punto no se admite
 *   envio · POST ruta modo=… viaje=…               sale una petición
 *   respuesta · estado resultado en …ms            lo que contestó el servidor
 *   envio_fallo · clase: mensaje                   no hubo respuesta (sin red, tope de tiempo)
 *   primer_plano, servicio_apagado, sesion_…       el ciclo de vida
 *   fuente_pedida, fuente_reintento                se piden (o se vuelven a pedir) las lecturas
 *   candado_tomado, candado_soltado · … ms         el candado de energía, con lo que duró y el total
 *   alarma_programada, alarma_disparada · …        el vigilante al quitar de recientes o destruirse
 *   telefono_encendido                             el teléfono se reinició o Driver se actualizó
 *
 * Nunca escribe el token. Guarda las últimas notas en memoria. Paso 3 del plano: cada corte de tres
 * minutos o más con su causa (`Reglas.corte`), guardado en disco y enviado al servidor.
 */
object Bitacora {
  const val TAG = "DivooxRastreoNativo"
  private const val TOPE = 80

  const val PRIMER_PLANO = "primer_plano"
  const val PRIMER_PLANO_NEGADO = "primer_plano_negado"
  const val ARRANQUE_PEDIDO = "arranque_pedido"
  const val ARRANQUE_NEGADO = "arranque_negado"
  const val SERVICIO_APAGADO = "servicio_apagado"
  const val SERVICIO_DESTRUIDO = "servicio_destruido"
  const val QUITADA_DE_RECIENTES = "quitada_de_recientes"
  const val AVISO_DEGRADADO = "aviso_degradado"
  const val FUENTE_INICIADA = "fuente_iniciada"
  const val FUENTE_NEGADA = "fuente_negada"
  const val LECTURA = "lectura"
  const val ENVIO = Envio.ENVIO
  const val ENVIO_OMITIDO = Envio.ENVIO_OMITIDO
  const val ENVIO_FALLO = Envio.ENVIO_FALLO
  const val RESPUESTA = Envio.RESPUESTA
  const val LATIDO = Envio.LATIDO
  const val COLA_RECORTADA = Envio.COLA_RECORTADA
  const val VIAJE_PERDIDO = Envio.VIAJE_PERDIDO
  const val COLA_FALLO = "cola_fallo"
  const val FRESCA_PEDIDA = "fresca_pedida"
  const val FRESCA_NO_LLEGO = "fresca_no_llego"
  const val RED_VOLVIO = "red_volvio"
  const val RED_BLOQUEADA = "red_bloqueada"
  const val RED_SIN_RESPUESTA = "red_sin_respuesta"
  const val GPS_RESCATE = Envio.RESCATE
  const val FUENTE_PEDIDA = "fuente_pedida"
  const val FUENTE_REINTENTO = "fuente_reintento"
  const val FUENTE_REPUESTA = "fuente_repuesta"
  const val TELEFONO_ENCENDIDO = "telefono_encendido"
  const val ENCENDIDO_OMITIDO = "encendido_omitido"
  const val ALARMA_PROGRAMADA = "alarma_programada"
  const val ALARMA_DISPARADA = "alarma_disparada"
  const val ALARMA_NEGADA = "alarma_negada"
  const val CUADRO_BATERIA = "cuadro_bateria"
  const val MOTOR_ELEGIDO = "motor_elegido"
  const val MOTOR_DE_SIEMPRE_PARADO = "motor_de_siempre_parado"
  const val CANDADO_TOMADO = "candado_tomado"
  const val CANDADO_SOLTADO = "candado_soltado"
  const val CANDADO_NEGADO = "candado_negado"
  const val SESION_GUARDADA = "sesion_guardada"
  const val SESION_ILEGIBLE = "sesion_ilegible"
  const val SESION_TERMINADA = "sesion_terminada"
  const val DESCONECTADO_POR_SERVIDOR = "desconectado_por_servidor"
  const val BURBUJA = "burbuja"
  const val BURBUJA_FALLO = "burbuja_fallo"

  data class Nota(val en: Long, val que: String, val detalle: String?)

  private val notas = ArrayDeque<Nota>()

  @Synchronized
  fun anotar(que: String, detalle: String? = null) {
    Log.i(TAG, if (detalle == null) que else "$que · $detalle")
    notas.addLast(Nota(System.currentTimeMillis(), que, detalle?.take(300)))
    while (notas.size > TOPE) notas.removeFirst()
  }

  /** Solo al registro de Android, sin guardarla: medidas que salen muchas veces (el candado). */
  fun medir(que: String, detalle: String? = null) {
    Log.i(TAG, if (detalle == null) que else "$que · $detalle")
  }

  @Synchronized
  fun ultimas(): List<Nota> = notas.toList()

  @Synchronized
  fun ultima(que: String): Nota? = notas.lastOrNull { it.que == que }
}
