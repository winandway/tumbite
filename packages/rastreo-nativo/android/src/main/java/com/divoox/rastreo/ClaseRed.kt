package com.divoox.rastreo

import java.io.IOException
import java.io.InterruptedIOException
import java.net.UnknownHostException
import javax.net.ssl.SSLException

/**
 * C-BURBUJA-DRIVER: de qué clase fue un envío sin respuesta. Hasta hoy todos caían en «sin internet» y no
 * se podía saber si el teléfono no encontró el servidor, no lo dejaron entrar o se acabó el tiempo. Lo que
 * no se reconoce es «otra»: nunca se adivina. Sin nada de Android.
 */
object ClaseRed {
  const val DNS = "dns"
  const val RECHAZADA = "rechazada"
  const val TLS = "tls"
  const val TIEMPO = "tiempo"
  const val OTRA = "otra"

  private val NEGADA = Regex("ECONNREFUSED|connection refused", RegexOption.IGNORE_CASE)
  private val AGOTADA = Regex("ETIMEDOUT|timed out", RegexOption.IGNORE_CASE)
  /** Android envuelve en un error de TLS una conexión que se cayó a mitad: eso no es el certificado. */
  private val CAIDA = Regex("I/O error during system call|connection abort|ECONNABORTED", RegexOption.IGNORE_CASE)

  fun de(e: IOException): String {
    val cadena = generateSequence<Throwable>(e) { it.cause }.take(6).toList()
    val dicho = cadena.joinToString(" ") { it.message.orEmpty() }
    return when {
      e is InterruptedIOException -> TIEMPO
      cadena.any { it is UnknownHostException } -> DNS
      cadena.any { it is SSLException } -> if (CAIDA.containsMatchIn(dicho)) OTRA else TLS
      NEGADA.containsMatchIn(dicho) -> RECHAZADA
      AGOTADA.containsMatchIn(dicho) -> TIEMPO
      else -> OTRA
    }
  }
}
