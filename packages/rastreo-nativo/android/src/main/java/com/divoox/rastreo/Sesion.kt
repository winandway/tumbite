package com.divoox.rastreo

import android.content.Context

/**
 * C-RASTREO-NATIVO: lo que el servicio necesita para enviar sin JavaScript: el token, la dirección del
 * servidor, el viaje en curso y el modo (libre, con trabajo o apagado).
 *
 * Kotlin NO lee el llavero de Expo: JavaScript se lo entrega al conectarse y cada vez que cambia
 * (`Puente.actualizarSesion`). Regla que no se negocia: nunca se rastrea a alguien desconectado. Sin
 * token no hay servicio; al desconectarse o cerrar sesión se borra todo.
 *
 * ESQUELETO: no guarda nada (un token no se escribe en disco sin cifrar). Paso 2 del plano: archivo
 * propio, cifrado con una llave del almacén de claves de Android.
 */
object Sesion {
  data class Datos(val token: String, val servidor: String, val modo: Modo, val viajeId: String?)

  @Suppress("UNUSED_PARAMETER")
  fun leer(ctx: Context): Datos? = null

  /** false = no quedó guardada (en el esqueleto, siempre). */
  @Suppress("UNUSED_PARAMETER")
  fun guardar(ctx: Context, token: String, servidor: String): Boolean = false

  @Suppress("UNUSED_PARAMETER")
  fun ponerViaje(ctx: Context, viajeId: String?, modo: Modo): Boolean = false

  /** Desconectarse, cerrar sesión o un 401 del servidor: no queda nada. */
  @Suppress("UNUSED_PARAMETER")
  fun borrar(ctx: Context) = Unit

  /** ¿Hay que estar rastreando? Motor encendido, con sesión y sin estar desconectado. */
  fun debeRastrear(ctx: Context): Boolean {
    if (!Motor.encendido(ctx)) return false
    val datos = leer(ctx) ?: return false
    return datos.modo != Modo.APAGADO
  }
}
