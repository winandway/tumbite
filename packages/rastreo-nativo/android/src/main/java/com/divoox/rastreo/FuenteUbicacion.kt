package com.divoox.rastreo

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.os.Build
import android.os.HandlerThread
import android.os.SystemClock
import androidx.core.content.ContextCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority

/**
 * C-RASTREO-NATIVO: de dónde salen las lecturas. La lectura llega a un callback DENTRO del servicio, en
 * hilo propio: no pasa por una difusión, ni por la cola de trabajos de Android, ni por JavaScript.
 */
interface FuenteUbicacion {
  /** Empieza a entregar lecturas. false = no se pudo (sin permiso, sin servicios de Google). */
  fun iniciar(alLeer: (Lectura) -> Unit): Boolean

  /** Pide UNA lectura fresca con tope de tiempo (el reloj de vida). null = no llegó a tiempo. */
  fun unaFresca(topeMs: Long, alTerminar: (Lectura?) -> Unit)

  fun detener()

  companion object {
    /** Cada cuánto se le pide una lectura a Android (lo mismo que el motor de siempre). */
    const val CADA_MS = 15_000L
    const val MINIMO_ENTRE_LECTURAS_MS = 5_000L

    fun para(ctx: Context): FuenteUbicacion = FuenteFused(ctx.applicationContext)
  }
}

/**
 * La fuente de Google Play Services (la misma que usa hoy Driver por debajo), con callback en un hilo
 * propio. Paso siguiente del plano: sin Play Services, `LocationManager`.
 */
internal class FuenteFused(private val ctx: Context) : FuenteUbicacion {
  private var hilo: HandlerThread? = null
  private var cliente: FusedLocationProviderClient? = null
  private var callback: LocationCallback? = null

  private fun conPermiso() =
    ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) ==
      PackageManager.PERMISSION_GRANTED ||
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) ==
      PackageManager.PERMISSION_GRANTED

  @Synchronized
  override fun iniciar(alLeer: (Lectura) -> Unit): Boolean {
    if (callback != null) return true
    if (!conPermiso()) {
      Bitacora.anotar(Bitacora.FUENTE_NEGADA, "sin permiso de ubicación")
      return false
    }
    return try {
      val propio = HandlerThread("divoox-rastreo-fuente").apply { start() }
      val nuevo = object : LocationCallback() {
        override fun onLocationResult(resultado: LocationResult) {
          for (l in resultado.locations) alLeer(aLectura(l))
        }
      }
      val pedido = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, FuenteUbicacion.CADA_MS)
        .setMinUpdateIntervalMillis(FuenteUbicacion.MINIMO_ENTRE_LECTURAS_MS)
        .setMinUpdateDistanceMeters(0f)
        .build()
      val c = LocationServices.getFusedLocationProviderClient(ctx)
      c.requestLocationUpdates(pedido, nuevo, propio.looper)
        .addOnFailureListener { e ->
          Bitacora.anotar(Bitacora.FUENTE_NEGADA, "${e.javaClass.simpleName}: ${e.message}")
        }
      hilo = propio
      cliente = c
      callback = nuevo
      Bitacora.anotar(Bitacora.FUENTE_INICIADA, "fused cada ${FuenteUbicacion.CADA_MS} ms")
      true
    } catch (e: RuntimeException) {
      // SecurityException (permiso quitado en este instante) o Play Services ausente o roto.
      Bitacora.anotar(Bitacora.FUENTE_NEGADA, "${e.javaClass.simpleName}: ${e.message}")
      false
    }
  }

  override fun unaFresca(topeMs: Long, alTerminar: (Lectura?) -> Unit) {
    // Llega con el reloj de vida (siguiente corte del paso 2).
    alTerminar(null)
  }

  @Synchronized
  override fun detener() {
    val c = cliente
    val cb = callback
    if (c != null && cb != null) {
      try {
        c.removeLocationUpdates(cb)
      } catch (e: RuntimeException) {
        // ya no estaba suscrita
      }
    }
    hilo?.quitSafely()
    hilo = null
    cliente = null
    callback = null
  }

  private fun aLectura(l: Location): Lectura {
    val edad = (SystemClock.elapsedRealtimeNanos() - l.elapsedRealtimeNanos) / 1_000_000
    @Suppress("DEPRECATION")
    val simulada = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) l.isMock else l.isFromMockProvider
    return Lectura(
      lat = l.latitude,
      lng = l.longitude,
      precisionM = if (l.hasAccuracy()) l.accuracy.toDouble() else null,
      simulada = simulada,
      leidaEn = l.time,
      recibidaEn = System.currentTimeMillis(),
      edadAlRecibirMs = edad.coerceAtLeast(0),
    )
  }
}
