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

  /** Al conectarse. Devuelve «apagado», «sin_sesion», «sin_permiso», «pedido» o «negado». */
  fun iniciar(ctx: Context, causa: String): String {
    if (!Motor.encendido(ctx)) return APAGADO
    Vigia.programar(ctx)
    // No se da por hecho que Driver está al frente: lo llama también la tarea de los avisos, con la app
    // detrás. Se le pregunta a Android; detrás, el arranque exige la ubicación «todo el tiempo».
    return ServicioRastreo.arrancar(ctx, causa, desdeLaApp = Telefono.appAlFrente())
  }

  /** Solo al relevar a la pantalla. Sin datos en disco, extras del servicio ni registros. */
  fun prepararRelevo(ctx: Context, lat: Double, lng: Double, precision: Double, leidaEn: Double, confirmadaEn: Double): Boolean {
    if (!Motor.encendido(ctx) || ServicioRastreo.vivo()) return false
    val datos = Sesion.leer(ctx) ?: return false
    if (datos.modo != Modo.LIBRE || datos.viajeId != null || !Reglas.seAdmite(lat, lng, precision)) return false
    if (leidaEn.toLong().toDouble() != leidaEn || confirmadaEn.toLong().toDouble() != confirmadaEn) return false
    datos.prepararRelevo(Lectura(lat, lng, precision, false, leidaEn.toLong(), confirmadaEn.toLong()))
    return true
  }

  /** Solo el servicio activo puede pedir la muestra. No arranca una segunda fuente. */
  fun solicitarUbicacionAhora(ctx: Context): Boolean =
    Motor.encendido(ctx) && Sesion.debeRastrear(ctx) && Fuentes.conPermiso(ctx) &&
      ServicioRastreo.solicitarUbicacionAhora()

  /** Al desconectarse o cerrar sesión: borra el token nativo, apaga el servicio y los vigilantes. */
  fun detener(ctx: Context, motivo: String): Boolean {
    ServicioRastreo.detener(ctx, motivo)
    // El permiso del servidor corresponde a esta conexión, nunca a la cuenta siguiente.
    Motor.elegir(ctx, false)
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

  /**
   * Driver toma este motor (o lo suelta). Se llama al conectarse o al abrir Driver. NUNCA cambia con un pedido, viaje o ruta en curso: contesta lo que ya había. Al
   * apagarlo, si este motor estaba rastreando, se para limpio; el de siempre lo arranca JavaScript
   * después: nunca los dos a la vez. Devuelve si el motor queda encendido.
   */
  fun elegirMotor(ctx: Context, si: Boolean): Boolean {
    val antes = Motor.encendido(ctx)
    if (!Motor.presente(ctx)) return false
    val sesion = Sesion.leer(ctx)
    if (sesion != null && (sesion.viajeId != null || sesion.modo == Modo.ACTIVO)) return antes
    // Al renacer el proceso, el contador puede seguir en cero con puntos en SQLite.
    if (antes && !si) {
      if (ServicioRastreo.enCola > 0) return antes
      val libre = try {
        ColaSqlite(ctx).vaciaConfirmada()
      } catch (e: Exception) {
        Bitacora.anotar(Bitacora.COLA_FALLO, "relevo aplazado · ${e.javaClass.simpleName}")
        false
      }
      if (!libre || ServicioRastreo.enCola > 0) return antes
    }
    Motor.elegir(ctx, si)
    val ahora = Motor.encendido(ctx)
    // Solo se para si la elección CAMBIÓ de verdad. Con la misma elección (o en la copia de pruebas,
    // donde manda siempre) un motor que ya corre no se toca: apagarlo y volverlo a encender deja al
    // conductor un rato sin servicio y arriesga el primer plano.
    if (Reglas.paraAlElegir(antes, ahora)) ServicioRastreo.detener(ctx, "cambio_de_motor")
    if (ahora != antes) Bitacora.anotar(Bitacora.MOTOR_ELEGIDO, if (ahora) "nativo" else "el de siempre")
    return ahora
  }

  /**
   * JavaScript detuvo el motor de siempre (la tarea de expo-location): queda escrito en el registro de
   * este motor, con el motivo, para poder probar el orden del cambio en un teléfono.
   */
  fun anotarParadaDeSiempre(motivo: String): Boolean {
    Bitacora.anotar(Bitacora.MOTOR_DE_SIEMPRE_PARADO, motivo.take(40))
    return true
  }

  /** El cuadro directo de exención de batería: «sin_cuadro», «ya», «pedido» o «negado». */
  fun pedirExencionBateria(ctx: Context): String = Bateria.pedirExencion(ctx)

  /** C-BURBUJA-DRIVER: «sin_permiso» = el servidor la pidió para esta persona y falta darle permiso. */
  fun burbuja(): String? = ServicioRastreo.burbuja

  /** Abre la pantalla de Android del permiso, solo a quien el servidor puso en el grupo. */
  fun pedirPermisoBurbuja(ctx: Context): Boolean =
    ServicioRastreo.burbuja == ModoBurbuja.SIN_PERMISO && BurbujaVentana.pedirPermiso(ctx)

  /** Driver acaba de poner el aviso de una oferta. Sin burbuja a la vista no hace nada. */
  fun ofertaEnBurbuja() = ServicioRastreo.avisarOfertaALaBurbuja()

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
      "enElPaquete" to Motor.presente(ctx),
      "cuadroBateria" to Motor.conCuadroDeBateria(ctx),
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
