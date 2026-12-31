package com.divoox.rastreo

import android.content.Context
import android.os.Build
import android.os.SystemClock
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONObject

/** Envío separado de la cola de puntos. Solo el proceso Android que corre el rastreo produce estas filas. */
internal object CortesAndroid {
  private val hilo = Executors.newSingleThreadExecutor { r -> Thread(r, "divoox-bitacora") }
  private val red by lazy { TransporteOkHttp() }
  private const val DATOS = "estado"
  private const val DUENO = "dueno"
  private fun archivo(app: Context) = app.getSharedPreferences("divoox.cortes-nativos", Context.MODE_PRIVATE)
  private fun aviso(que: String) = Bitacora.anotar("bitacora_nativa", que)

  /** Se llama con el bloqueo de Sesion. Una pausa intencional no es un corte. */
  fun cerrar(ctx: Context, motivo: String) {
    try {
      val a = archivo(ctx)
      val guardado = a.getString(DATOS, null)
      val dueno = a.getString(DUENO, null)
      if (!IdentidadCola.conservar(motivo)) a.edit().clear().apply()
      if (guardado == null) return
      val antes = JSONObject(guardado)
      val queda = JSONObject()
      if (IdentidadCola.conservar(motivo)) queda.put("cortes", antes.optJSONArray("cortes"))
      // C-MODO-DESPIERTO: la batería de una conexión SIN cortes también cuenta, o el grupo que menos se
      // corta no dejaría rastro. Solo la suma, y solo para el mismo dueño (`leer` compara la huella).
      queda.put("espera", antes.optJSONObject("espera"))
      if (queda.length() > 0) a.edit().putString(DUENO, dueno).putString(DATOS, queda.toString()).apply()
    } catch (e: Exception) {
      aviso("al cerrar · ${e.javaClass.simpleName}")
    }
  }

  fun crear(ctx: Context, sesion: () -> DatosSesion?): SensorCortes? = try {
    val app = ctx.applicationContext
    val propietario = sesion()
    if (propietario == null) null else {
      val dueno = IdentidadCola.huella(propietario.servidor, propietario.token)
      val archivo = archivo(app)
      val saliendo = AtomicBoolean(false)
      SensorCortes(
        leer = { archivo.getString(DATOS, null)?.takeIf { archivo.getString(DUENO, null) == dueno } },
        guardar = { texto ->
          synchronized(Sesion) {
            if (sesion() != null) archivo.edit().putString(DUENO, dueno).putString(DATOS, texto).apply()
          }
        },
        reloj = { System.currentTimeMillis() },
        monotono = { SystemClock.elapsedRealtime() },
        despierto = { SystemClock.uptimeMillis() },
        retenido = { Candado.retenidoMs() },
        ficha = {
          @Suppress("DEPRECATION")
          val version = app.packageManager.getPackageInfo(app.packageName, 0).versionName.orEmpty()
          JSONObject(Telefono.aparato()).put("android", Build.VERSION.SDK_INT.toString()).put("version", version.take(20))
        },
        telefono = {
          val servicio = Telefono.serviciosPropios(app)[ServicioRastreo::class.java.name]
          JSONObject(Telefono.estado(app)).put("servicio", servicio != null).put("primerPlano", servicio)
            // `put` con null no escribe la clave: lo que no se sabe, falta.
            .put("redValidada", Telefono.redValidada(app)).put("redBloqueada", ServicioRastreo.redBloqueada)
        },
        muerte = {
          Telefono.ultimaMuerte(app)?.let { datos ->
            val razon = datos["razon"] as? String
            JSONObject().put("razon", razon?.takeUnless { it.startsWith("desconocida") } ?: "desconocida")
              .put("importancia", datos["importancia"]).put("en", datos["en"])
          }
        },
        avisar = ::aviso,
        pendiente = { sensor ->
          if (saliendo.compareAndSet(false, true)) hilo.execute {
            try {
              val datos = sesion() ?: return@execute
              val lote = sensor.lote()
              if (lote.length() == 0) return@execute
              val respuesta = red.post(
                datos.servidor.trimEnd('/') + "/datos/repartidor/bitacora-cortes",
                datos.token, JSONObject().put("cortes", lote).toString(),
              )
              if (respuesta.estado in 200..299) {
                val acuse = JSONObject(respuesta.cuerpo)
                if (acuse.optBoolean("ok") && sesion() != null) sensor.confirmar(acuse)
                else aviso("sin acuse")
              } else aviso("HTTP ${respuesta.estado}")
            } catch (e: Exception) {
              aviso("al enviar · ${e.javaClass.simpleName}")
            } finally {
              saliendo.set(false)
            }
          }
        },
      )
    }
  } catch (e: Exception) {
    aviso("al abrir · ${e.javaClass.simpleName}")
    null
  }
}
