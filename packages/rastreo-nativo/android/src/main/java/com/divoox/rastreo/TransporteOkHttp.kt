package com.divoox.rastreo

import java.util.concurrent.TimeUnit
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/**
 * C-RASTREO-NATIVO: el transporte de verdad, con OkHttp (ya viene en el paquete de Driver). Las mismas
 * dos cabeceras que manda hoy el envío de fondo de JavaScript. Topes cortos: el envío no se queda colgado.
 */
internal class TransporteOkHttp : Transporte {
  private val cliente = OkHttpClient.Builder()
    .connectTimeout(TOPE_S, TimeUnit.SECONDS)
    .readTimeout(TOPE_S, TimeUnit.SECONDS)
    .writeTimeout(TOPE_S, TimeUnit.SECONDS)
    .callTimeout(TOPE_S * 2, TimeUnit.SECONDS)
    .build()

  override fun post(url: String, token: String, cuerpo: String): RespuestaHttp {
    val pedido = Request.Builder()
      .url(url)
      .header("authorization", "Bearer $token")
      .post(cuerpo.toRequestBody(JSON))
      .build()
    cliente.newCall(pedido).execute().use { r ->
      return RespuestaHttp(r.code, r.header("x-sesion"), r.body?.string()?.take(2_000) ?: "")
    }
  }

  private companion object {
    const val TOPE_S = 10L
    val JSON = "application/json".toMediaType()
  }
}
