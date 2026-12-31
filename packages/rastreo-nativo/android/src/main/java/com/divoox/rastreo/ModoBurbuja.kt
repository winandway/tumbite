package com.divoox.rastreo

import org.json.JSONObject

/**
 * C-BURBUJA-DRIVER (31 dic 2026) — todos los países · Driver Android. EXPERIMENTO, apagado de fábrica: un
 * círculo con el isotipo, encima de las otras apps, mientras Driver trabaja detrás. Sirve para saber si con
 * una ventana a la vista el fabricante deja de dormir a Driver. SIN MEDIR.
 *
 *  - Lo decide el servidor, persona por persona, en cada respuesta de la posición. Sin el campo (servidor de
 *    antes, experimento apagado) o con uno que no se entiende: no hay burbuja, y si la había se quita.
 *  - Sin internet se queda como estaba: es justo cuando interesa saber si ayuda, y no gasta batería.
 *  - `parar` es definitivo: una respuesta que llega después de desconectarse no la vuelve a poner.
 *  - Nada de aquí lanza ni espera: las lecturas, los envíos y la parada del servicio no se enteran.
 *
 * Una por vida del núcleo del servicio. Sin nada de Android: se ejecuta en la Mac. Todo lo que cambia el
 * estado pasa por `enPantalla` (el hilo principal), en orden: por eso no lleva candados.
 */
class ModoBurbuja(
  /** ¿Conectado y con el servicio en primer plano de verdad? */
  private val puede: () -> Boolean,
  private val permiso: () -> Boolean,
  private val alFrente: () -> Boolean,
  private val poner: () -> Unit,
  private val quitar: () -> Unit,
  /** ¿Está puesto AHORA el aviso de una oferta? Android lo quita al vencer; Driver, al responderla. */
  private val hayOferta: () -> Boolean,
  private val pintarOferta: (si: Boolean) -> Unit,
  /** Corre la tarea en el hilo de la pantalla un segundo después. */
  private val enUnRato: (tarea: () -> Unit) -> Unit,
  /** El conductor ya la quitó en esta conexión (sobrevive a que Android reponga el servicio). */
  @Volatile private var escondida: Boolean,
  private val alEsconder: () -> Unit,
  private val enPantalla: (tarea: () -> Unit) -> Unit,
  /** Lo único normal que gasta una línea del registro: la quitó la persona o se perdió el permiso. */
  private val anotar: (que: String) -> Unit,
  /** Un fallo de aquí no sale. Queda registrado. */
  private val alFallar: (detalle: String) -> Unit,
) {
  @Volatile private var grupo: String? = null
  @Volatile private var visible = false
  @Volatile private var parado = false
  private var fallos = 0
  private var conOferta = false
  private var mirandoOferta = false
  private var miradas = 0

  /** Lo que se anota en la bitácora: «visible», «oculta», «sin_permiso», «control» o null (sin experimento). */
  val estado: String?
    get() = when {
      grupo == null -> null
      grupo == CONTROL -> CONTROL
      visible -> VISIBLE
      !sinCaerse("permiso", false) { permiso() } -> SIN_PERMISO
      else -> OCULTA
    }

  /** Contestó el servidor. */
  fun alResponder(cuerpo: String) {
    val dicho = grupoDe(cuerpo)
    // Lo normal es que diga lo mismo cada vez: no se molesta al hilo de la pantalla.
    if (dicho == grupo) return
    grupo = dicho
    pedir { decidir() }
  }

  /** Toca el reloj de envío, o Driver salió o volvió al frente. */
  fun mirar() {
    if (grupo == BURBUJA || visible) pedir { decidir() }
  }

  /**
   * Driver acaba de poner el aviso de una oferta. Se mira cada segundo SOLO mientras ese aviso siga puesto;
   * al principio se insiste unas veces, porque Android tarda un momento en ponerlo.
   */
  fun alAvisarOferta() {
    if (visible) pedir { buscarOferta() }
  }

  private fun buscarOferta() {
    if (!visible) return
    miradas = MIRADAS_OFERTA
    if (!mirandoOferta) mirarOferta()
  }

  private fun mirarOferta() {
    mirandoOferta = false
    if (!visible) return
    val hay = sinCaerse("oferta", false) { hayOferta() }
    miradas = if (hay) 0 else miradas - 1
    if (hay != conOferta) {
      conOferta = hay
      sinCaerse("pintar", Unit) { pintarOferta(hay) }
    }
    if (hay || miradas > 0) {
      mirandoOferta = true
      enUnRato { sinCaerse("oferta", Unit) { mirarOferta() } }
    }
  }

  /** El conductor la arrastró hasta la zona de quitar: no vuelve hasta la próxima conexión. */
  fun esconder() = pedir {
    if (!parado) {
      escondida = true
      anotar("escondida")
      sinCaerse("esconder", Unit, alEsconder)
      decidir()
    }
  }

  /** Se desconectó, terminó la sesión o se para el servicio. */
  fun parar() {
    parado = true
    pedir { decidir() }
  }

  private fun decidir() {
    val toca = !parado && grupo == BURBUJA && !escondida && fallos < TOPE_FALLOS && puede() && permiso() && !alFrente()
    if (toca == visible) return
    if (toca) {
      try {
        poner()
        visible = true
        conOferta = false
        buscarOferta()
      } catch (e: Exception) {
        fallos += 1
        throw e
      }
    } else {
      // Primero la marca: si Android ya la había quitado, la orden falla y no hay nada que repetir.
      visible = false
      if (!parado && grupo == BURBUJA && !permiso()) anotar("permiso_perdido")
      quitar()
    }
  }

  private fun pedir(tarea: () -> Unit) {
    sinCaerse("pedir", Unit) { enPantalla { sinCaerse("decidir", Unit, tarea) } }
  }

  private fun <T> sinCaerse(donde: String, siFalla: T, hacer: () -> T): T = try {
    hacer()
  } catch (e: Exception) {
    alFallar("$donde · ${e.javaClass.simpleName}")
    siFalla
  }

  companion object {
    const val BURBUJA = "burbuja"
    const val VISIBLE = "visible"
    const val OCULTA = "oculta"
    const val SIN_PERMISO = "sin_permiso"
    const val CONTROL = "control"
    /** Android no la dejó poner tres veces: no se insiste hasta la próxima conexión. */
    const val TOPE_FALLOS = 3
    /** Cuántas veces, una por segundo, se busca el aviso de una oferta recién llegada. */
    const val MIRADAS_OFERTA = 3

    fun grupoDe(cuerpo: String): String? = try {
      when (JSONObject(cuerpo).optJSONObject("burbuja")?.opt("si")) {
        true -> BURBUJA
        false -> CONTROL
        else -> null
      }
    } catch (e: Exception) {
      null
    }

    /** ¿El dedo soltó la burbuja sobre la zona de quitar? Todo en píxeles de la pantalla. */
    fun sobreLaZona(dedoX: Float, dedoY: Float, zonaX: Float, zonaY: Float, radio: Float): Boolean {
      val dx = dedoX - zonaX
      val dy = dedoY - zonaY
      return dx * dx + dy * dy <= radio * radio
    }

    /** Al soltarla se pega al borde más cercano. */
    /** Se guarda el LADO y no la posición: con una oferta la burbuja es más ancha que sin ella. */
    fun alBorde(derecha: Boolean, tamano: Int, ancho: Int): Int = if (derecha) ancho - tamano else 0

    /** Con la pantalla girada la altura guardada puede no caber. */
    fun dentro(y: Int, tamano: Int, alto: Int): Int = y.coerceIn(0, maxOf(0, alto - tamano))

    fun masCercaDeLaDerecha(x: Int, tamano: Int, ancho: Int): Boolean = x + tamano / 2 >= ancho / 2
  }
}
