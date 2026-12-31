package com.divoox.rastreo

import java.io.InterruptedIOException
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

/** C-BITACORA-CORTES. No recibe posiciones ni credenciales. La conexión sigue a cargo de Driver. */
class SensorCortes(
  leer: () -> String?,
  private val guardar: (String) -> Unit,
  private val reloj: () -> Long,
  private val ficha: () -> JSONObject,
  private val telefono: () -> JSONObject? = { null },
  private val muerte: () -> JSONObject? = { null },
  private val monotono: () -> Long = reloj,
  private val avisar: (String) -> Unit = {},
  private val pendiente: (SensorCortes) -> Unit = {},
  /** El reloj que se PARA cuando el procesador duerme (`uptimeMillis`). null = no se mide. */
  private val despierto: () -> Long? = { null },
  /** C-MODO-DESPIERTO: lo que el candado del experimento lleva tomado en este proceso. */
  private val retenido: () -> Long = { 0 },
) {
  private val estado = try {
    leer()?.takeIf { it.isNotBlank() }?.let { JSONObject(it) } ?: JSONObject()
  } catch (e: Exception) {
    avisar("libreta ilegible")
    JSONObject()
  }
  private val cola = estado.optJSONArray("cortes") ?: JSONArray()
  private var arranque = true
  private var tramo = estado.optJSONObject("tramo") ?: cero()
  private var enCurso: Long? = null
  private var vistaEn = 0L
  private var antes: JSONObject? = estado.optJSONObject("antes")

  // C-ENTREGA-EN-BLOQUE: dónde se quedó Driver callado. Solo en memoria: otro proceso empieza de cero.
  private var vivoEn: Long? = null
  private var silencio = 0L
  private var atraso = 0L
  private var sueno: Long? = null
  private var retenidoAntes = retenido()
  /** La batería en la última mirada: cuándo (reloj de arranque), cuánta, y si estaba libre y sin cargar. */
  private var miradaEn = 0L
  private var miradaPct: Int? = null

  private fun cero() = JSONObject().put("lecturas", 0).put("enviosBuenos", 0).put("sinRed", 0)
    .put("tiempoAgotado", 0).put("error5xx", 0).put("error429", 0).put("descartado4xx", 0)
    .put("vieja", 0).put("acuse", 0)

  private fun sumar(clave: String) {
    tramo.put(clave, (tramo.optInt(clave) + 1).coerceAtMost(1_000_000))
  }

  /** Lo que pasó DENTRO del corte y no cabe en las cuentas de siempre. Va dentro de «antes», sin columna. */
  private fun durante(clave: String) {
    val d = estado.optJSONObject("durante") ?: JSONObject().also { estado.put("durante", it) }
    d.put(clave, (d.optInt(clave) + 1).coerceAtMost(1_000_000))
  }

  /** Driver está ejecutando ahora mismo: el hueco más largo entre dos de estas es lo que estuvo callado. */
  private fun latir() {
    val t = monotono()
    vivoEn?.let { silencio = maxOf(silencio, t - it) }
    vivoEn = t
  }

  /** El reloj de envío tocó. Con el proceso congelado o el procesador dormido, no toca. */
  @Synchronized
  fun pulso() = latir()

  /**
   * C-MODO-DESPIERTO: lo que gasta esperando. Suma solo entre dos miradas libres y sin cargar; si la
   * batería subió en medio, se cargó, y ese tramo no cuenta. Por grupo: al cambiar, empieza de cero.
   */
  private fun mirarBateria(ahora: JSONObject?, viaje: Boolean, t: Long) {
    val pct = ahora?.takeIf { it.opt("cargando") == false && !viaje && !estado.optBoolean("viaje") }
      ?.opt("bateria") as? Int
    val grupo = ahora?.optString("prueba").orEmpty()
    val e = estado.optJSONObject("espera")?.takeIf { it.optString("grupo") == grupo }
      ?: JSONObject().put("grupo", grupo).also { estado.put("espera", it) }
    val previa = miradaPct
    if (pct != null && previa != null && pct <= previa) {
      e.put("ms", e.optLong("ms") + (t - miradaEn)).put("pct", e.optInt("pct") + (previa - pct))
    }
    miradaPct = pct
    miradaEn = t
  }

  private fun suenoTotal(): Long? = despierto()?.let { monotono() - it }

  private fun persistir() {
    guardar(estado.put("tramo", tramo).put("cortes", cola).put("antes", antes).toString())
  }

  /** Una lectura cierra el intervalo solo si se acepta su envío. Un reintento sin lectura también puede cerrarlo. */
  @Synchronized
  fun lectura(en: Long, viaje: Boolean, edadMs: Long = 0) {
    latir()
    atraso = maxOf(atraso, edadMs)
    enCurso = en
    estado.put("previa", estado.opt("ultima")).put("ultima", en)
    if (viaje) estado.put("viaje", true)
    sumar("lecturas")
    if (estado.has("inicio") && reloj() - estado.getLong("inicio") >= 150_000) persistir()
  }

  /** C-RESCATE-GPS: el servidor contestó a un teléfono que habla con una posición vieja. No la guardó. */
  @Synchronized
  fun contacto() {
    durante("contactos")
    sinGuardar(vieja = true)
  }

  /** C-RESCATE-GPS: Google no dio posición y se le pidió una al GPS del sistema. */
  @Synchronized
  fun rescate(sirvio: Boolean) {
    durante(if (sirvio) "rescates" else "rescatesFallidos")
    persistir()
  }

  /** Se le dijo a Android que esta red no contesta. */
  @Synchronized
  fun avisoRed() {
    durante("avisosRed")
    persistir()
  }

  @Synchronized
  fun fallo(codigo: Int? = null, error: Exception? = null, clase: String? = null) {
    enCurso = null
    // C-BURBUJA-DRIVER: «sin internet» no decía cuál de las cinco era (`ClaseRed`).
    if (clase != null) {
      val d = estado.optJSONObject("durante") ?: JSONObject().also { estado.put("durante", it) }
      val clases = d.optJSONObject("clase") ?: JSONObject().also { d.put("clase", it) }
      clases.put(clase, (clases.optInt(clase) + 1).coerceAtMost(1_000_000))
    }
    val ahora = if (error != null) telefono() else null
    if (ahora?.opt("redValidada") == false) durante("sinSalida")
    if (ahora?.opt("redBloqueada") == true) durante("bloqueada")
    when {
      error is InterruptedIOException -> sumar("tiempoAgotado")
      error is java.net.NoRouteToHostException -> {
        sumar("sinRed")
        estado.put("sinInternet", true)
      }
      // TLS, DNS o un socket cerrado no demuestran que el teléfono estuviera sin internet.
      error != null -> {
        // Se CUENTA igual (C-ENVIO-NO-ESPERA): sin la cuenta, el corte llegaba sin ninguna pista.
        sumar("sinRed")
        if (ahora?.optString("red") == "ninguna") estado.put("sinInternet", true)
      }
      codigo == 429 -> sumar("error429")
      codigo != null && codigo in 500..599 -> sumar("error5xx")
      codigo != null && codigo in 400..499 -> sumar("descartado4xx")
      else -> return
    }
    persistir()
  }

  /** El servidor contestó 200 y NO guardó la posición: por vieja, o por otro motivo (un salto, el piso). */
  @Synchronized
  fun sinGuardar(vieja: Boolean) {
    enCurso = null
    sumar(if (vieja) "vieja" else "acuse")
    persistir()
  }

  @Synchronized
  fun recibido(viaje: Boolean, lectura: Long?) {
    latir()
    val dormidoHasta = suenoTotal()
    val ahora = reloj()
    val t = monotono()
    val inicio = estado.optLong("inicio")
    val transcurrido = t - estado.optLong("reloj", t)
    // Si se adelantó el reloj del teléfono, no inventar un corte. Tras reinicio manda la hora civil.
    val relojValido = transcurrido < 0 || kotlin.math.abs(transcurrido - (ahora - inicio)) <= 5_000
    val esCorte = relojValido && inicio > 0 && (ahora - inicio) in
      (Reglas.MINIMO_CORTE_S * 1000)..(Reglas.MAXIMO_CORTE_S * 1000)
    val actual = if (esCorte || vistaEn == 0L || t - vistaEn >= 120_000) {
      vistaEn = t
      telefono().also { mirarBateria(it, viaje, t) }
    } else antes
    if (esCorte) {
      val salida = muerte()?.takeIf { it.optLong("en") in inicio..ahora }
      val cierra = lectura != null && lectura == enCurso
      if (cierra) tramo.put("lecturas", (tramo.getInt("lecturas") - 1).coerceAtLeast(0))
      val ultima = estado.opt(if (cierra) "previa" else "ultima")
      val causa = when {
        salida != null -> "proceso_muerto"
        actual?.opt("primerPlano") == false -> "primer_plano_quitado"
        estado.optBoolean("sinInternet") -> "internet"
        tramo.optInt("sinRed") > 0 || tramo.optInt("lecturas") > 0 || tramo.optInt("tiempoAgotado") > 0 ||
          tramo.optInt("error5xx") + tramo.optInt("error429") + tramo.optInt("descartado4xx") > 0 -> "envio_fallo"
        else -> "sin_lecturas"
      }
      // Los tres juntos dicen quién calló: silencio sin sueño = proceso congelado; con sueño = teléfono
      // dormido; sin silencio y con atraso = Google entregó tarde.
      if (dormidoHasta != null) {
        val d = estado.optJSONObject("durante") ?: JSONObject().also { estado.put("durante", it) }
        d.put("silencioS", silencio / 1000).put("atrasoS", atraso / 1000)
        sueno?.let { d.put("dormidoS", maxOf(0, dormidoHasta - it) / 1000) }
      }
      val tomado = retenido() - retenidoAntes
      val espera = estado.optJSONObject("espera")
      if (tomado > 0 || (espera?.optLong("ms") ?: 0) > 0) {
        val d = estado.optJSONObject("durante") ?: JSONObject().also { estado.put("durante", it) }
        if (tomado > 0) d.put("retenidoS", tomado / 1000)
        // Lo gastado desde el corte anterior: las filas se suman sin contar nada dos veces.
        espera?.let { d.put("esperaS", it.optLong("ms") / 1000).put("esperaPct", it.optInt("pct")) }
        estado.remove("espera")
      }
      val previo = estado.optJSONObject("durante")?.let { d ->
        JSONObject(antes?.toString() ?: "{}").put("durante", d)
      } ?: antes
      val fila = ficha().put("motor", "nuevo").put("id", UUID.randomUUID().toString())
        .put("sesionId", JSONObject.NULL).put("inicio", inicio).put("fin", ahora)
        .put("s", (ahora - inicio) / 1000).put("origen", if (arranque) "arranque" else "tarea")
        .put("causa", causa).put("conViaje", viaje || estado.optBoolean("viaje"))
        .put("tramo", tramo).put("ultimaLecturaEn", ultima ?: JSONObject.NULL)
        .put("alVolver", actual ?: JSONObject.NULL).put("antes", previo ?: JSONObject.NULL)
        .put("muerte", salida ?: JSONObject.NULL)
      if (cola.length() >= 150) {
        cola.remove(0)
        avisar("cola de cortes llena")
      }
      cola.put(fila)
    }
    antes = actual
    enCurso = null
    arranque = false
    silencio = 0
    atraso = 0
    sueno = dormidoHasta
    retenidoAntes = retenido()
    tramo = cero()
    estado.remove("sinInternet")
    estado.remove("durante")
    estado.put("inicio", ahora).put("reloj", t).put("viaje", viaje)
    persistir()
    if (cola.length() > 0) pendiente(this)
  }

  @Synchronized
  fun lote(): JSONArray = JSONArray().also { lote ->
    for (i in 0 until minOf(10, cola.length())) lote.put(cola.getJSONObject(i))
  }

  @Synchronized
  fun confirmar(respuesta: JSONObject) {
    val tomados = mutableSetOf<String>()
    for (nombre in listOf("recibidos", "descartados")) {
      val ids = respuesta.optJSONArray(nombre) ?: continue
      if (nombre == "descartados" && ids.length() > 0) avisar("servidor descartó cortes")
      for (i in 0 until ids.length()) tomados.add(ids.getString(i))
    }
    if (respuesta.optInt("sinCupo") > 0) avisar("tope diario de cortes")
    if (tomados.isEmpty()) return
    for (i in cola.length() - 1 downTo 0) if (cola.getJSONObject(i).getString("id") in tomados) cola.remove(i)
    persistir()
  }
}
