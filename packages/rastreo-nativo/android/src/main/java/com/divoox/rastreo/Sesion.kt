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
 * El token se guarda SOLO cifrado (`Cofre`, almacén de claves de Android), en un archivo propio del
 * módulo que la copia de seguridad de Android no puede abrir en otro teléfono.
 */
object Sesion {
  private const val ARCHIVO = "divoox.rastreo-nativo"
  private const val TOKEN = "token"
  private const val SERVIDOR = "servidor"
  private const val MODO = "modo"
  private const val VIAJE = "viaje"
  private const val REANUDAR = "reanudar"
  private const val PARADO_POR = "parado_por"
  private const val BURBUJA_ESCONDIDA = "burbuja_escondida"

  @Volatile
  private var enMemoria: DatosSesion? = null

  private fun archivo(ctx: Context) =
    ctx.applicationContext.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)

  /** null = sin sesión (nunca se entregó, se borró, o lo guardado ya no se puede leer). */
  @Synchronized
  fun leer(ctx: Context): DatosSesion? {
    enMemoria?.let { return it }
    val a = archivo(ctx)
    val cifrado = a.getString(TOKEN, null) ?: return null
    val servidor = a.getString(SERVIDOR, null) ?: return null
    val token = try {
      Cofre.descifrar(cifrado)
    } catch (e: Exception) {
      // No es «sin sesión» del conductor: es un guardado que este teléfono no puede leer. Queda dicho.
      Bitacora.anotar(Bitacora.SESION_ILEGIBLE, e.javaClass.simpleName)
      return null
    }
    return DatosSesion(token, servidor, Modo.de(a.getString(MODO, null)), a.getString(VIAJE, null))
      .also { enMemoria = it }
  }

  /** false = no quedó guardada (el almacén de claves falló): sin token en disco no hay servicio. */
  @Synchronized
  fun guardar(ctx: Context, token: String, servidor: String): Boolean {
    val cifrado = try {
      Cofre.cifrar(token)
    } catch (e: Exception) {
      Bitacora.anotar(Bitacora.SESION_ILEGIBLE, "al guardar · ${e.javaClass.simpleName}")
      return false
    }
    val anterior = leer(ctx)
    val previo = anterior?.takeIf { it.token == token && it.servidor == servidor }
    val editor = archivo(ctx).edit().putString(TOKEN, cifrado).putString(SERVIDOR, servidor).remove(PARADO_POR)
    if (anterior != null && previo == null) editor.remove(MODO).remove(VIAJE)
    editor.apply()
    enMemoria = DatosSesion(token, servidor, previo?.modo ?: Modo.LIBRE, previo?.viajeId)
    Bitacora.anotar(Bitacora.SESION_GUARDADA, servidor)
    return true
  }

  @Synchronized
  fun ponerViaje(ctx: Context, viajeId: String?, modo: Modo): Boolean {
    archivo(ctx).edit().putString(MODO, modo.texto).putString(VIAJE, viajeId).apply()
    enMemoria = enMemoria?.copy(modo = modo, viajeId = viajeId)
    return true
  }

  /**
   * «Hay que volver a armar el rastreo al abrir Driver»: la deja el arranque del teléfono, que no levanta
   * el servicio desde atrás. Se quita cuando el servicio queda en primer plano.
   */
  fun pedirReanudar(ctx: Context, pedir: Boolean) {
    if (archivo(ctx).getBoolean(REANUDAR, false) == pedir) return
    archivo(ctx).edit().putBoolean(REANUDAR, pedir).apply()
  }

  fun reanudarPedido(ctx: Context): Boolean = archivo(ctx).getBoolean(REANUDAR, false)

  /**
   * C-BURBUJA-DRIVER: el conductor la quitó. Vale hasta que se desconecte (`borrar` lo limpia), aunque
   * Android mate y reponga el servicio en medio. Sin sesión no se anota: sería de la conexión siguiente.
   */
  @Synchronized
  fun esconderBurbuja(ctx: Context) {
    if (leer(ctx) != null) archivo(ctx).edit().putBoolean(BURBUJA_ESCONDIDA, true).apply()
  }

  fun burbujaEscondida(ctx: Context): Boolean = archivo(ctx).getBoolean(BURBUJA_ESCONDIDA, false)

  /** Desconectarse, cerrar sesión o la sesión terminada por el servidor: no queda nada. */
  @Synchronized
  fun borrar(ctx: Context, motivo: String = "desconectado") {
    CortesAndroid.cerrar(ctx, motivo)
    enMemoria = null
    // La marca «lo paró el conductor (o el servidor)» queda en disco: ningún vigilante revive contra eso.
    archivo(ctx).edit().clear().putString(PARADO_POR, motivo).apply()
    Cofre.olvidarLlave()
  }

  /** Por qué no hay sesión: «desconectado», «sesion_terminada»… null = hay sesión o nunca la hubo. */
  fun paradoPor(ctx: Context): String? = archivo(ctx).getString(PARADO_POR, null)

  /** ¿Hay que estar rastreando? Motor encendido, con sesión y sin estar desconectado. */
  fun debeRastrear(ctx: Context): Boolean {
    if (!Motor.encendido(ctx)) return false
    val datos = leer(ctx) ?: return false
    return datos.modo != Modo.APAGADO
  }
}
