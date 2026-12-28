package com.divoox.rastreo

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.CancellationSignal
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import androidx.core.content.ContextCompat
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority

/** Qué fuente toca en este teléfono: la de Google si están sus servicios; si no, la del sistema. */
internal object Fuentes {
  fun para(ctx: Context): FuenteUbicacion {
    val app = ctx.applicationContext
    val conGoogle = try {
      GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(app) == ConnectionResult.SUCCESS
    } catch (e: RuntimeException) {
      false
    }
    return if (conGoogle) FuenteFused(app) else FuenteSistema(app)
  }

  fun conPermiso(ctx: Context) =
    ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) ==
      PackageManager.PERMISSION_GRANTED ||
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) ==
      PackageManager.PERMISSION_GRANTED

  fun aLectura(l: Location): Lectura {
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

/**
 * La fuente de Google Play Services (la misma que usa hoy Driver por debajo), con callback en un hilo
 * propio.
 */
internal class FuenteFused(private val ctx: Context) : FuenteUbicacion {
  private companion object {
    /** La respuesta de Google no vuelve por el hilo principal. */
    val UNO_A_UNO: java.util.concurrent.Executor = java.util.concurrent.Executors.newSingleThreadExecutor()
  }

  private var hilo: HandlerThread? = null
  private var cliente: FusedLocationProviderClient? = null
  private var callback: LocationCallback? = null

  @Synchronized
  override fun iniciar(alLeer: (Lectura) -> Unit, alFallar: (String) -> Unit): Boolean {
    if (callback != null) return true
    if (!Fuentes.conPermiso(ctx)) {
      Bitacora.anotar(Bitacora.FUENTE_NEGADA, "sin permiso de ubicación")
      return false
    }
    return try {
      val propio = HandlerThread("divoox-rastreo-fuente").apply { start() }
      val nuevo = object : LocationCallback() {
        override fun onLocationResult(resultado: LocationResult) {
          for (l in resultado.locations) alLeer(Fuentes.aLectura(l))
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
          alFallar(e.javaClass.simpleName)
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
    if (!Fuentes.conPermiso(ctx)) return alTerminar(null)
    try {
      val pedido = CurrentLocationRequest.Builder()
        .setPriority(Priority.PRIORITY_HIGH_ACCURACY)
        .setMaxUpdateAgeMillis(0)
        .setDurationMillis(topeMs)
        .build()
      LocationServices.getFusedLocationProviderClient(ctx)
        .getCurrentLocation(pedido, null)
        .addOnCompleteListener(UNO_A_UNO) { t ->
          alTerminar(if (t.isSuccessful) t.result?.let { Fuentes.aLectura(it) } else null)
        }
    } catch (e: RuntimeException) {
      alTerminar(null)
    }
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
}

/**
 * Sin los servicios de Google (algunos teléfonos): la fuente del propio Android, por GPS y por red, con el
 * mismo callback en hilo propio.
 */
internal class FuenteSistema(private val ctx: Context) : FuenteUbicacion {
  private var hilo: HandlerThread? = null
  private var oyente: LocationListener? = null
  private val gestor get() = ctx.getSystemService(Context.LOCATION_SERVICE) as LocationManager

  @Synchronized
  override fun iniciar(alLeer: (Lectura) -> Unit, alFallar: (String) -> Unit): Boolean {
    if (oyente != null) return true
    if (!Fuentes.conPermiso(ctx)) {
      Bitacora.anotar(Bitacora.FUENTE_NEGADA, "sin permiso de ubicación")
      return false
    }
    return try {
      val propio = HandlerThread("divoox-rastreo-fuente").apply { start() }
      val nuevo = LocationListener { l -> alLeer(Fuentes.aLectura(l)) }
      val proveedores = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
        .filter { gestor.allProviders.contains(it) }
      for (p in proveedores) {
        gestor.requestLocationUpdates(p, FuenteUbicacion.CADA_MS, 0f, nuevo, propio.looper)
      }
      if (proveedores.isEmpty()) {
        propio.quitSafely()
        Bitacora.anotar(Bitacora.FUENTE_NEGADA, "el teléfono no tiene GPS ni red para ubicar")
        return false
      }
      hilo = propio
      oyente = nuevo
      Bitacora.anotar(Bitacora.FUENTE_INICIADA, "sistema (${proveedores.joinToString()}) cada ${FuenteUbicacion.CADA_MS} ms")
      true
    } catch (e: RuntimeException) {
      Bitacora.anotar(Bitacora.FUENTE_NEGADA, "${e.javaClass.simpleName}: ${e.message}")
      false
    }
  }

  override fun unaFresca(topeMs: Long, alTerminar: (Lectura?) -> Unit) {
    val h = hilo
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || h == null || !Fuentes.conPermiso(ctx)) {
      return alTerminar(null)
    }
    try {
      val corte = CancellationSignal()
      var contestada = false
      val responder = { l: Lectura? ->
        val primera = synchronized(corte) { !contestada.also { contestada = true } }
        if (primera) alTerminar(l)
      }
      val manejador = Handler(h.looper)
      manejador.postDelayed({ corte.cancel(); responder(null) }, topeMs)
      gestor.getCurrentLocation(LocationManager.GPS_PROVIDER, corte, { manejador.post(it) }) { l ->
        responder(l?.let { Fuentes.aLectura(it) })
      }
    } catch (e: RuntimeException) {
      alTerminar(null)
    }
  }

  @Synchronized
  override fun detener() {
    oyente?.let {
      try {
        gestor.removeUpdates(it)
      } catch (e: RuntimeException) {
        // ya no estaba suscrita
      }
    }
    hilo?.quitSafely()
    hilo = null
    oyente = null
  }
}
