package com.divoox.rastreo

import java.io.IOException
import java.util.concurrent.TimeUnit
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/**
 * C-RASTREO-NATIVO: el transporte de verdad, con OkHttp (ya viene en el paquete de Driver). Las mismas
 * dos cabeceras que manda hoy el envío de fondo de JavaScript. Topes cortos: el envío no se queda colgado.
 */
internal class TransporteOkHttp(private val vigente: () -> Boolean = { true }) : Transporte {
  private fun crear() = OkHttpClient.Builder()
    // Solo Envio vuelve a intentar desde su cola. No repetir un POST dentro del transporte.
    .retryOnConnectionFailure(false)
    .followRedirects(false)
    // La conexión de red puede tardar en abrirse. Comprobar la sesión justo antes de
    // transmitir, incluso si Driver se desconectó mientras se resolvía el servidor.
    .addNetworkInterceptor { cadena ->
      if (!vigente()) throw IOException("sesión de ubicación cerrada")
      cadena.proceed(cadena.request())
    }
    .connectTimeout(TOPE_S, TimeUnit.SECONDS)
    .readTimeout(TOPE_S, TimeUnit.SECONDS)
    .writeTimeout(TOPE_S, TimeUnit.SECONDS)
    .callTimeout(TOPE_S, TimeUnit.SECONDS)
    .build()

  @Volatile private var cliente = crear()

  /** Al cambiar la red, otra reserva de conexiones. No repetir ni cancelar un POST ya despachado. */
  @Synchronized fun renovarRed() {
    val anterior = cliente
    cliente = crear()
    anterior.connectionPool.evictAll()
  }

  private fun ejecutar(pedido: Request, pregunta: Boolean): RespuestaHttp {
    val actual = cliente
    val llamada = actual.newCall(pedido)
    if (pregunta) llamada.timeout().timeout(TOPE_PREGUNTA_S, TimeUnit.SECONDS)
    try {
      llamada.execute().use { r ->
        val limite = if (pregunta) 20_000 else 2_000
        return RespuestaHttp(r.code, r.header("x-sesion"), r.body?.string()?.take(limite) ?: "")
      }
    } catch (e: IOException) {
      // Un timeout en HTTP/2 puede dejar la conexión sin señal disponible para el siguiente envío.
      if (actual === cliente) renovarRed()
      throw e
    }
  }

  override fun post(url: String, token: String, cuerpo: String): RespuestaHttp {
    val pedido = Request.Builder()
      .url(url)
      .header("authorization", "Bearer $token")
      .post(cuerpo.toRequestBody(JSON))
      .build()
    return ejecutar(pedido, pregunta = false)
  }

  override fun get(url: String, token: String): RespuestaHttp {
    val pedido = Request.Builder().url(url).header("authorization", "Bearer $token").get().build()
    return ejecutar(pedido, pregunta = true)
  }

  private companion object {
    // Eran 6 (el motor de siempre daba 9). Medido el 30 dic 2026: con el servidor o la red lentos, seis
    // cortaban un envío que iba a llegar y el siguiente intento esperaba la pausa entera.
    const val TOPE_S = 10L
    const val TOPE_PREGUNTA_S = 4L
    val JSON = "application/json".toMediaType()
  }
}
