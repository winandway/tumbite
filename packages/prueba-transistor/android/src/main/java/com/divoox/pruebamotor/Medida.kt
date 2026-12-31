package com.divoox.pruebamotor

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import androidx.core.content.FileProvider
import com.divoox.rastreo.Telefono
import java.io.File
import org.json.JSONObject

/**
 * PRUEBA DE TRANSISTOR: el registro de la medida, en el teléfono. Una línea por envío o por hecho, sin
 * coordenadas, sin token y sin nada de la persona. Se comparte a mano desde la app.
 */
object Medida {
  private const val MAX_BYTES = 8_000_000L

  private fun archivo(c: Context) = File(File(c.filesDir, "medida").apply { mkdirs() }, "medida.jsonl")
  private fun prefs(c: Context) = c.getSharedPreferences("divoox.prueba-motor", Context.MODE_PRIVATE)
  private fun motor(c: Context) = if (c.packageName.contains(".propio.")) "propio" else "transistor"
  private fun arranque(c: Context) = Settings.Global.getInt(c.contentResolver, Settings.Global.BOOT_COUNT, 0)

  @Volatile var ultimaAceptadaEn: Long? = null
    private set
  @Volatile var ultimaRespuesta: String? = null
    private set

  @Synchronized
  fun nota(c: Context, q: String, mas: JSONObject.() -> Unit = {}) {
    try {
      val tel = Telefono.estado(c)
      val o = JSONObject()
        .put("q", q).put("t", System.currentTimeMillis()).put("m", SystemClock.elapsedRealtime())
        .put("b", arranque(c)).put("motor", motor(c))
        .put("bat", tel["bateria"]).put("carg", tel["cargando"]).put("pant", tel["pantalla"])
        .put("red", tel["red"]).put("reposo", tel["reposo"]).put("ahorro", tel["ahorro"])
        .put("exenta", tel["exenta"]).put("grupo", tel["grupoUso"])
      o.mas()
      val f = archivo(c)
      if (f.length() > MAX_BYTES) f.renameTo(File(f.parentFile, "medida-anterior.jsonl"))
      f.appendText(o.toString() + "\n")
    } catch (e: Exception) {
      Log.w("PruebaMotor", "medida sin anotar: ${e.javaClass.simpleName}")
    }
  }

  fun envio(c: Context, e: Entrega) {
    if (e.aceptada) ultimaAceptadaEn = System.currentTimeMillis()
    ultimaRespuesta = "${e.estado ?: e.fallo} ${if (e.aceptada) "aceptada" else "no aceptada"}"
    nota(c, "envio") {
      put("ok", e.aceptada).put("n", e.puntos).put("edad", e.edadMs).put("prec", e.precisionM)
      put("http", e.estado).put("vieja", e.vieja).put("fallo", e.fallo).put("ev", e.evento)
    }
  }

  fun conectar(c: Context, causa: String) {
    if (prefs(c).getBoolean("conectado", false)) return nota(c, "reabrir") { put("causa", causa) }
    prefs(c).edit().putBoolean("conectado", true).commit()
    ultimaAceptadaEn = null
    nota(c, "conectar") {
      put("causa", causa).put("marca", Build.BRAND).put("modelo", Build.MODEL).put("android", Build.VERSION.SDK_INT)
    }
  }

  fun desconectar(c: Context, motivo: String) {
    if (!prefs(c).getBoolean("conectado", false)) return
    prefs(c).edit().putBoolean("conectado", false).commit()
    nota(c, "desconectar") { put("motivo", motivo) }
  }

  fun resumen(c: Context): Resumen {
    val lineas = if (archivo(c).exists()) archivo(c).readLines() else emptyList()
    return Resumen.de(lineas, System.currentTimeMillis(), SystemClock.elapsedRealtime(), arranque(c))
  }

  @Synchronized
  fun borrar(c: Context) {
    archivo(c).writeText("")
    // Conectado ahora mismo: la medida nueva empieza aquí.
    if (prefs(c).getBoolean("conectado", false)) {
      prefs(c).edit().putBoolean("conectado", false).commit()
      conectar(c, "medida_nueva")
    }
  }

  fun compartir(c: Context) {
    val u = FileProvider.getUriForFile(c, "${c.packageName}.medida-prueba", archivo(c))
    val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_STREAM, u)
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    i.clipData = ClipData.newRawUri("medida", u)
    c.startActivity(Intent.createChooser(i, "Medida ${motor(c)}").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
}
