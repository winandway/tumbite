package com.divoox.pruebamotor

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.SystemClock
import android.util.Log
import androidx.core.content.FileProvider
import com.divoox.rastreo.Envio
import com.divoox.rastreo.RespuestaHttp
import com.divoox.rastreo.Sesion
import com.divoox.rastreo.Transporte
import java.io.BufferedInputStream
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

/** El archivo de la medida, para compartirlo. */
class ArchivoMedida : FileProvider()

/** Nace con el proceso, también cuando Android lo revive sin pantalla. */
class ArranquePuerta : ContentProvider() {
  override fun onCreate(): Boolean {
    context?.applicationContext?.let(Puerta::abrir)
    return true
  }

  override fun query(u: Uri, p: Array<String>?, s: String?, a: Array<String>?, o: String?): Cursor? = null
  override fun getType(uri: Uri): String? = null
  override fun insert(uri: Uri, values: ContentValues?): Uri? = null
  override fun delete(uri: Uri, s: String?, a: Array<String>?): Int = 0
  override fun update(uri: Uri, v: ContentValues?, s: String?, a: Array<String>?): Int = 0
}

/**
 * PRUEBA DE TRANSISTOR: la puerta local (solo 127.0.0.1, con un secreto propio de esta instalación). Por
 * `/transistor` entra lo que publica el SDK. Por `/paso/<secreto>/datos/…` pasa tal cual lo que manda
 * NUESTRO motor en la copia de comparación, solo para medirlo igual. Del teléfono sale únicamente hacia el
 * sitio de pruebas: la dirección está fija aquí.
 */
object Puerta {
  const val SERVIDOR = "https://staging.tumbite.com"
  const val CABECERA = "x-prueba-secreto"
  private const val TAG = "PruebaMotor"
  private const val MAX_CUERPO = 4_000_000
  private const val ARCHIVO = "divoox.prueba-motor"

  @Volatile private var ctx: Context? = null
  @Volatile var alPerderViaje: ((String) -> Unit)? = null
  private val salida = SalidaHttp()

  private val adaptador by lazy {
    val c = ctx!!
    Adaptador(
      salida,
      { Sesion.leer(c) },
      { System.currentTimeMillis() },
      { SystemClock.elapsedRealtime() },
      { Medida.envio(c, it) },
      { motivo -> parar(c, motivo) },
      { viaje -> alPerderViaje?.invoke(viaje) },
    )
  }

  private fun prefs(c: Context) = c.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)

  @Synchronized
  fun secreto(c: Context): String = prefs(c).getString("secreto", null)
    ?: UUID.randomUUID().toString().also { prefs(c).edit().putString("secreto", it).commit() }

  /** Las dos copias de prueba pueden convivir en un teléfono: cada una con su puerto. */
  fun puerto(c: Context): Int = if (c.packageName.contains(".propio.")) 47621 else 47620

  @Synchronized
  fun abrir(c: Context) {
    if (ctx != null) return
    ctx = c
    Medida.nota(c, "proceso")
    vigilar(c)
    thread(name = "prueba-puerta", isDaemon = true) {
      try {
        val s = ServerSocket(puerto(c), 50, InetAddress.getByName("127.0.0.1"))
        while (true) {
          val cliente = s.accept()
          // Uno a la vez: el orden de los puntos importa y el SDK publica de a uno.
          try {
            atender(c, cliente)
          } catch (e: Exception) {
            Log.w(TAG, "petición a medias: ${e.javaClass.simpleName}")
          } finally {
            try {
              cliente.close()
            } catch (e: IOException) {
              // ya estaba cerrado
            }
          }
        }
      } catch (e: IOException) {
        Log.e(TAG, "la puerta local no abrió", e)
        Medida.nota(c, "puerta_cerrada")
      }
    }
  }

  /**
   * ¿El proceso corre de verdad? Un hilo que solo duerme, SIN candado de energía ni alarma: no despierta
   * nada ni cambia lo que se mide. Si vuelve tarde, es que el proceso estuvo mudo.
   */
  private fun vigilar(c: Context) = thread(name = "prueba-mudo", isDaemon = true) {
    var arranque = SystemClock.elapsedRealtime()
    var actividad = SystemClock.uptimeMillis()
    while (true) {
      Thread.sleep(Mudo.CADA_MS)
      val a = SystemClock.elapsedRealtime()
      val u = SystemClock.uptimeMillis()
      Mudo.entre(arranque, actividad, a, u)?.let { Medida.nota(c, "mudo") { put("s", it.s).put("dormido", it.dormidoS) } }
      arranque = a
      actividad = u
    }
  }

  private fun parar(c: Context, motivo: String) {
    Medida.desconectar(c, motivo)
    Sesion.borrar(c, motivo)
  }

  /** Al cambiar de sesión no queda nada de la anterior. Corre fuera del hilo de la puerta. */
  fun olvidar() = synchronized(this) { if (ctx != null) adaptador.olvidar() }

  private fun mismo(a: String?, b: String): Boolean =
    a != null && MessageDigest.isEqual(a.toByteArray(), b.toByteArray())

  private fun atender(c: Context, cliente: Socket) {
    cliente.soTimeout = 15_000
    val entrada = BufferedInputStream(cliente.getInputStream())
    val (metodo, ruta) = (linea(entrada) ?: return).split(" ").let { (it.getOrNull(0) ?: "") to (it.getOrNull(1) ?: "") }
    val cabeceras = HashMap<String, String>()
    while (true) {
      val l = linea(entrada) ?: return
      if (l.isEmpty()) break
      val i = l.indexOf(':')
      if (i > 0) cabeceras[l.substring(0, i).trim().lowercase()] = l.substring(i + 1).trim()
    }
    val cuerpo = cuerpo(entrada, cabeceras) ?: return contestar(cliente, 411, "{}", null)
    val paso = "/paso/${secreto(c)}"
    when {
      metodo == "POST" && ruta == "/transistor" -> {
        if (!mismo(cabeceras[CABECERA], secreto(c))) return contestar(cliente, 403, "{}", null)
        val r = synchronized(this) { adaptador.recibir(cuerpo) }
        contestar(cliente, r.codigo, r.cuerpo, null)
      }
      ruta.startsWith("$paso/datos/") -> {
        val token = cabeceras["authorization"]?.removePrefix("Bearer ") ?: ""
        val r = pasar(c, metodo, ruta.removePrefix(paso), token, cuerpo)
          // Sin respuesta del servidor no se inventa una: la conexión se corta, como sin la puerta.
          ?: return
        contestar(cliente, r.estado, r.cuerpo, r.marcaSesion)
      }
      else -> contestar(cliente, 404, "{}", null)
    }
  }

  /** Nuestro motor, tal cual. Solo se mira la edad y lo que contestó el servidor. */
  private fun pasar(c: Context, metodo: String, ruta: String, token: String, cuerpo: String): RespuestaHttp? {
    val esPosicion = metodo == "POST" && (ruta == Envio.RUTA_PUNTO || ruta == Envio.RUTA_LOTE)
    val o = if (esPosicion) JSONObject(cuerpo) else null
    val puntos = o?.optJSONArray("puntos")
    val punto = puntos?.optJSONObject(puntos.length() - 1) ?: o
    fun medir(r: RespuestaHttp?, fallo: String?) {
      if (punto == null) return
      val d = try {
        JSONObject(r?.cuerpo ?: "{}")
      } catch (e: Exception) {
        JSONObject()
      }
      val vieja = d.optBoolean("lecturaVieja", false)
      Medida.envio(
        c,
        Entrega(
          puntos?.length() ?: 1, punto.optLong("edadMs"), punto.optDouble("precision").takeIf { !it.isNaN() },
          r?.estado, d.opt("ok") == true && d.opt("guardado") == true && !vieja, vieja,
          fallo ?: if (r != null && r.estado !in 200..299) "http" else null,
          if (punto.optBoolean("latido")) "latido" else null,
        ),
      )
      // El servidor lo sacó de línea: nuestro motor se apaga solo y la medida se cierra con él.
      if (r?.marcaSesion == "terminada" || (d.opt("conectado") == false && !o!!.has("viajeId")))
        Medida.desconectar(c, "servidor")
    }
    return try {
      val r = if (metodo == "GET") salida.get(SERVIDOR + ruta, token) else salida.post(SERVIDOR + ruta, token, cuerpo)
      medir(r, null)
      r
    } catch (e: IOException) {
      medir(null, e.javaClass.simpleName)
      null
    }
  }

  private fun linea(e: BufferedInputStream): String? {
    val b = StringBuilder()
    while (b.length < 16_000) {
      val x = e.read()
      if (x < 0) return null
      if (x == '\n'.code) return b.toString().trimEnd('\r')
      b.append(x.toChar())
    }
    return null
  }

  private fun cuerpo(e: BufferedInputStream, cabeceras: Map<String, String>): String? {
    val largo = cabeceras["content-length"]?.toIntOrNull()
    if (largo == null) return if (cabeceras.containsKey("transfer-encoding")) null else ""
    if (largo !in 0..MAX_CUERPO) return null
    val b = ByteArray(largo)
    var n = 0
    while (n < largo) {
      val x = e.read(b, n, largo - n)
      if (x < 0) return null
      n += x
    }
    return String(b, Charsets.UTF_8)
  }

  private fun contestar(cliente: Socket, codigo: Int, cuerpo: String, marca: String?) {
    val b = cuerpo.toByteArray(Charsets.UTF_8)
    val sesion = if (marca != null) "x-sesion: $marca\r\n" else ""
    cliente.getOutputStream().apply {
      write("HTTP/1.1 $codigo X\r\ncontent-type: application/json\r\ncontent-length: ${b.size}\r\n${sesion}connection: close\r\n\r\n".toByteArray())
      write(b)
      flush()
    }
  }

  /** Los mismos topes que el transporte de nuestro motor. */
  private class SalidaHttp : Transporte {
    private val cliente = OkHttpClient.Builder()
      .retryOnConnectionFailure(false)
      .followRedirects(false)
      .callTimeout(10, TimeUnit.SECONDS)
      .build()

    private fun ejecutar(p: Request): RespuestaHttp = try {
      cliente.newCall(p).execute().use {
        RespuestaHttp(it.code, it.header("x-sesion"), it.body?.string()?.take(20_000) ?: "")
      }
    } catch (e: IOException) {
      cliente.connectionPool.evictAll()
      throw e
    }

    private fun pedido(url: String, token: String): Request.Builder {
      if (!url.startsWith("$SERVIDOR/")) throw IOException("solo el sitio de pruebas")
      return Request.Builder().url(url).header("authorization", "Bearer $token")
    }

    override fun post(url: String, token: String, cuerpo: String) =
      ejecutar(pedido(url, token).post(cuerpo.toRequestBody("application/json".toMediaType())).build())

    override fun get(url: String, token: String) = ejecutar(pedido(url, token).get().build())
  }
}
