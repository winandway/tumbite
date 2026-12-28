package com.divoox.rastreo

import android.content.Context

/**
 * C-RASTREO-NATIVO: lo que JavaScript puede pedirle al servicio. JavaScript deja de estar en el camino del
 * punto: solo conecta, desconecta, entrega la sesión y pinta. Vive aparte de `PuenteModule` (que es solo
 * la forma en que Expo lo expone) para poder probarlo sin React Native.
 *
 * Con el motor apagado (el paquete de la tienda), todo contesta «apagado» y no arranca ni guarda nada.
 */
object Puente {
  const val APAGADO = "apagado"

  /** Al conectarse. Devuelve «apagado», «sin_sesion», «pedido» o «negado». */
  fun iniciar(ctx: Context, causa: String): String {
    if (!Motor.encendido(ctx)) return APAGADO
    Vigia.programar(ctx)
    return ServicioRastreo.arrancar(ctx, causa)
  }

  /** Al desconectarse o cerrar sesión: borra el token nativo, apaga el servicio y los vigilantes. */
  fun detener(ctx: Context, motivo: String): Boolean {
    ServicioRastreo.detener(ctx, motivo)
    return true
  }

  /** El token y la dirección del servidor, al conectarse y cada vez que cambian. false = no se guardó. */
  fun actualizarSesion(ctx: Context, token: String, servidor: String): Boolean {
    if (!Motor.encendido(ctx)) return false
    if (token.isBlank() || !servidor.startsWith("https://")) return false
    return Sesion.guardar(ctx, token, servidor)
  }

  /** El viaje en curso (o null) y el modo: «libre», «activo» o «apagado». */
  fun ponerViaje(ctx: Context, viajeId: String?, modo: String): Boolean {
    if (!Motor.encendido(ctx)) return false
    // Nunca se rastrea a alguien desconectado: «apagado» no es un modo del servicio, es pararlo.
    if (modo == Modo.APAGADO.texto) return detener(ctx, "desconectado")
    return Sesion.ponerViaje(ctx, viajeId, Modo.de(modo))
  }

  /** Quien quiera una copia de cada lectura para pintar el mapa (lo pone `PuenteModule`). */
  @Volatile
  var alPunto: ((Lectura) -> Unit)? = null

  fun avisarPunto(l: Lectura) {
    try {
      alPunto?.invoke(l)
    } catch (e: Throwable) {
      // La pantalla es una copia: si JavaScript no está o su emisor falla, el servicio sigue igual.
    }
  }

  /** Quien quiera saber que el servidor dijo «ese viaje ya no es tuyo» (lo pone `PuenteModule`). */
  @Volatile
  var alViajePerdido: ((String) -> Unit)? = null

  fun avisarViajePerdido(viajeId: String) {
    try {
      alViajePerdido?.invoke(viajeId)
    } catch (e: Throwable) {
      // Igual que el punto: si JavaScript no está, el servidor ya avisa al conductor por su cuenta.
    }
  }

  /** Cómo está el motor ahora. Lo lee el aviso «Sin ubicación» y su botón «Arreglar». */
  fun estado(ctx: Context): Map<String, Any?> {
    val ultima = Bitacora.ultimas().lastOrNull()
    return mapOf(
      "motor" to if (Motor.encendido(ctx)) "nativo" else APAGADO,
      "vivo" to ServicioRastreo.vivo(),
      "debeRastrear" to Sesion.debeRastrear(ctx),
      "reanudar" to Sesion.reanudarPedido(ctx),
      "paradoPor" to Sesion.paradoPor(ctx),
      "candadoMs" to Candado.totalMs.toDouble(),
      "enCola" to ServicioRastreo.enCola,
      "fallosSeguidos" to ServicioRastreo.fallosSeguidos,
      "ultimoLatidoEn" to ServicioRastreo.ultimoLatidoEn?.toDouble(),
      "ultimaLecturaEn" to ServicioRastreo.ultimaLecturaEn?.toDouble(),
      "ultimoEnvioEn" to ServicioRastreo.ultimoEnvioEn?.toDouble(),
      "ultimaRespuesta" to Bitacora.ultima(Bitacora.RESPUESTA)?.detalle,
      "ultimaNota" to ultima?.que,
      "ultimaNotaEn" to ultima?.en?.toDouble(),
    )
  }
}
