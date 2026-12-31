package com.divoox.rastreo

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

/**
 * C-RASTREO-NATIVO (28 dic 2026) — todos los países · Driver Android. El servicio en primer plano que es
 * dueño del rastreo: captura, guarda y envía sin pasar por JavaScript.
 *
 *  - Tipo `location` y `stopWithTask="false"` (en el manifiesto del módulo).
 *  - Se pone en primer plano en `onCreate` y en CADA `onStartCommand`, y devuelve `START_STICKY`.
 *  - Nunca se apaga callado: el único camino para parar es `apagar(motivo)`, que lo deja anotado. Si
 *    Android no lo deja ir a primer plano, lo anota y avisa al conductor; no se rinde solo.
 *  - Nunca se rastrea a alguien desconectado: sin sesión, se apaga (después de pasar por primer plano,
 *    porque Android cierra la app si un servicio pedido en primer plano se para antes).
 *
 * NÚCLEO: la fuente entrega cada lectura a un callback dentro del servicio; la que toca mandar entra
 * en la cola del disco y sale por HTTP nativo desde un hilo propio. Dos relojes (`Latido`) mandan lo
 * pendiente cada 30 segundos y, si en un minuto no hubo lectura, piden una fresca o mandan el latido.
 *
 * SUPERVIVENCIA: cada ciclo de lectura y envío va dentro de un candado de energía corto y con tope
 * (`Candado`; el experimento C-MODO-DESPIERTO, apagado de fábrica, lo mantiene entre ciclos); las lecturas se vuelven a pedir, quitando siempre la suscripción anterior, cuando la
 * fuente falla, calla o vuelve la red, con espera creciente (`Reglas.esperaFuente`). La que está sana no
 * se toca (`Reglas.tocaReponerFuente`, C-RESCATE-GPS): quitarla en cada fallo no deja fijar al GPS.
 * Ningún camino lo arranca mientras `Motor.encendido` sea false (solo la copia de pruebas lo enciende).
 */
class ServicioRastreo : Service() {
  private var fuente: FuenteUbicacion? = null
  private var hiloEnvio: ExecutorService? = null
  @Volatile private var conexion: DatosSesion? = null
  @Volatile private var solicitudFresca: SolicitudFresca? = null
  /** Manda lo pendiente ahora mismo, sin esperar la pausa entre reintentos. */
  @Volatile private var empujarYa: (() -> Unit)? = null
  private var envio: Envio? = null
  private var latido: Latido? = null
  private var modoDespierto: ModoDespierto? = null
  private var ventana: BurbujaVentana? = null
  @Volatile private var modoBurbuja: ModoBurbuja? = null
  private var oyenteRed: ConnectivityManager.NetworkCallback? = null
  private val manejador = Handler(Looper.getMainLooper())
  private var alLeer: ((Lectura) -> Unit)? = null
  private var reintento: Runnable? = null
  @Volatile private var tocarRelojes: (() -> Unit)? = null

  @Volatile
  private var intentosFuente = 0

  /** C-RESCATE-GPS: cuándo se pidió la suscripción que está puesta (null = no hay ninguna que sirva). */
  private var suscritaEn: Long? = null

  /** Cuándo entregó ESA suscripción su última posición buena. La fresca y el rescate no cuentan aquí. */
  @Volatile
  private var suscripcionBuenaEn: Long? = null

  /** Lo que Android dice de la red de Driver: con salida o sin ella, abierta o bloqueada para la app. */
  private val estadoRed = EstadoRed()

  /**
   * Hay DOS caminos para llegar aquí, y la regla de Android es distinta en cada uno:
   *
   *  (a) Lo pidió Driver (`arrancar`, con `startForegroundService`): Android EXIGE llamar a
   *      `startForeground` dentro de su plazo o cierra la app. La sesión y el permiso ya se miraron ANTES
   *      de pedirlo; aquí se pasa a primer plano siempre y primero, y después se decide.
   *  (b) Lo repone Android solo (START_STICKY, intent nulo, sin pedido nuestro): no hay ninguna
   *      obligación de primer plano. Se mira PRIMERO la sesión y el permiso; si falta algo, se apaga con
   *      su línea y SIN pedir primer plano (pedirlo sin poder es lo que hace cerrar la app).
   */
  override fun onCreate() {
    super.onCreate()
    instancia = this
    if (pedidoPorDriver || puedeSeguirSolo() == "si") ponerEnPrimerPlano("crear")
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // Android lo recrea con intent null (START_STICKY): la causa es el sistema.
    val causa = intent?.getStringExtra(EXTRA_CAUSA) ?: "sistema"
    val loPidioDriver = intent != null || pedidoPorDriver
    pedidoPorDriver = false
    if (!loPidioDriver) {
      // Camino (b): nada de primer plano hasta saber que se puede.
      val puede = puedeSeguirSolo()
      if (puede != "si") {
        Bitacora.anotar(Bitacora.ARRANQUE_NEGADO, "$causa · repuesto por Android · $puede: no pide primer plano")
        if (puede == "sin_permiso") {
          Sesion.pedirReanudar(this, true)
          Avisos.abreDriver(this)
        }
        apagar(puede)
        return START_NOT_STICKY
      }
    }
    // Camino (a), o el (b) que sí puede: primer plano antes de cualquier otra salida.
    ponerEnPrimerPlano(causa)
    if (!Sesion.debeRastrear(this)) {
      apagar("sin_sesion")
      return START_NOT_STICKY
    }
    armarNucleo()
    return START_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    // stopWithTask="false": el servicio sigue. Solo se deja dicho y se arma el vigilante.
    Vigia.alQuitarDeRecientes(this)
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    if (instancia === this) instancia = null
    desarmarNucleo()
    Bitacora.anotar(Bitacora.SERVICIO_DESTRUIDO)
    // Si lo paró el conductor ya no hay sesión y esto no programa nada.
    Vigia.alDestruirse(this)
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  /** ¿Puede seguir un servicio que nadie pidió desde la app? Sesión, permiso y «todo el tiempo». */
  private fun puedeSeguirSolo(): String = Reglas.puedeArrancar(
    false,
    Sesion.debeRastrear(this),
    Fuentes.conPermiso(this),
    Telefono.ubicacionTodoElTiempo(this),
  )

  /**
   * La fuente, la cola, el envío y los dos relojes, una sola vez por vida del servicio. La lectura llega
   * al hilo de la fuente y pasa al hilo del envío: una petición lenta no frena las lecturas. Todo lo que
   * toca el envío (lecturas, relojes, vuelta de la red) entra por ese mismo hilo, en fila, y cada ciclo
   * va dentro del candado de energía: se toma al entrar en la fila y se suelta al terminar.
   *
   * El núcleo se arma aunque las lecturas no arranquen a la primera: los relojes, la cola y el reintento
   * de la fuente siguen, y el conductor ve el aviso.
   */
  @Synchronized
  private fun armarNucleo() {
    val inicial = Sesion.leer(this) ?: return
    val previa = conexion
    if (fuente != null) {
      if (previa?.token == inicial.token && previa.servidor == inicial.servidor) return
      desarmarNucleo()
    }
    conexion = inicial
    fun vigente(): DatosSesion? = Sesion.leer(this)?.takeIf {
      conexion === inicial && it.token == inicial.token && it.servidor == inicial.servidor &&
        it.modo != Modo.APAGADO && Motor.encendido(this)
    }
    val hilo = Executors.newSingleThreadExecutor { r -> Thread(r, "divoox-rastreo-envio") }
    val enFila = { motivo: String, tarea: () -> Unit ->
      Candado.tomar(this, motivo)
      try {
        hilo.execute {
          try {
            tarea()
          } finally {
            Candado.soltar(motivo)
          }
        }
      } catch (e: RejectedExecutionException) {
        // el servicio se está apagando
        Candado.soltar(motivo)
      }
    }
    grupoPrueba = null
    val despierto = ModoDespierto(
      marca = Build.BRAND,
      puede = { vigente() != null && vivo() },
      tomar = { Candado.retener(this) },
      soltar = { motivo -> Candado.dejarDeRetener(motivo) },
      monotono = { SystemClock.elapsedRealtime() },
      alFallar = { detalle -> Bitacora.anotar(Envio.DESPIERTO_FALLO, detalle) },
    )
    // C-BURBUJA-DRIVER: si no se puede ni crear, el rastreo sigue igual que sin ella.
    val burbuja = try {
      BurbujaVentana(this).let { v ->
        ventana = v
        v.crearModo { vigente() != null && vivo() }
      }
    } catch (e: Exception) {
      Bitacora.anotar(Bitacora.BURBUJA_FALLO, "crear · ${e.javaClass.simpleName}")
      null
    }
    val transporte = TransporteOkHttp { vigente() != null }
    val nuevoEnvio = Envio(
      transporte = transporte,
      cola = ColaSqlite(this),
      sesion = ::vigente,
      sensor = CortesAndroid.crear(this, ::vigente),
      ahora = { System.currentTimeMillis() },
      anotar = { que, detalle -> Bitacora.anotar(que, detalle) },
      alTerminarSesion = { synchronized(Sesion) { if (vigente() != null) alTerminarSesion() } },
      alPerderViaje = { viaje -> if (vigente() != null) Puente.avisarViajePerdido(viaje) },
      alDesconectar = {
        // La comprobación y el borrado son atómicos respecto a Sesion.ponerViaje.
        synchronized(Sesion) {
          val actual = vigente()
          if (actual?.modo == Modo.LIBRE && actual.viajeId == null) alDesconectarElServidor()
        }
      },
      monotono = { SystemClock.elapsedRealtime() },
      ubicacionLista = { Fuentes.lista(this) },
      alCaerRed = { if (vigente() != null) avisarRedSinRespuesta() },
      alResponder = { cuerpo ->
        despierto.alResponder(cuerpo)
        if (vigente() != null) grupoPrueba = despierto.grupo
        burbuja?.alResponder(cuerpo)
      },
    )
    val nueva = Fuentes.para(this) { sirvio -> enFila("rescate") { nuevoEnvio.alRescatar(sirvio) } }
    alLeer = leer@{ lectura ->
      if (vigente() == null) return@leer
      ultimaLecturaEn = lectura.recibidaEn
      if (esBuena(lectura)) alLlegarLectura()
      Bitacora.anotar(Bitacora.LECTURA, describir(lectura))
      Puente.avisarPunto(lectura)
      enFila("lectura") { nuevoEnvio.alLeer(lectura) }
    }
    val fresca = SolicitudFresca(
      fuente = nueva,
      vigente = { vigente() != null },
      iniciar = {
        Bitacora.anotar(Bitacora.FRESCA_PEDIDA, "tope ${nueva.topeTotalMs} ms")
        Candado.tomar(this, "fresca")
      },
      programarTope = { tope, resolver -> manejador.postDelayed({ resolver() }, tope) },
      responder = { lectura, manual ->
        // Si hubo que pedir una, la suscripción calló. Se cambia solo si no está sana, llegara o no esta.
        manejador.post { programarReintento("callada") }
        if (lectura == null) {
          Bitacora.anotar(Bitacora.FRESCA_NO_LLEGO)
        } else {
          ultimaLecturaEn = lectura.recibidaEn
          if (intentosFuente > 0 && esBuena(lectura)) Avisos.quitarAbreDriver(this)
          Bitacora.anotar(Bitacora.LECTURA, describir(lectura) + " FRESCA")
          Puente.avisarPunto(lectura)
        }
        enFila("fresca_respuesta") { nuevoEnvio.alResponderFresca(lectura, manual) }
      },
      terminar = { if (conexion === inicial) Candado.soltar("fresca") },
      fallo = { e -> Bitacora.anotar(Bitacora.FUENTE_NEGADA, "fresca · ${e.javaClass.simpleName}") },
    )
    solicitudFresca = fresca
    empujarYa = { enFila("empuje") { nuevoEnvio.alVolverLaRed() } }
    val relojes = Latido(
      alTocarEnvio = {
        // La posición primero: el experimento nunca va delante de un envío.
        enFila("reloj_envio") { nuevoEnvio.tocaEnvio() }
        despierto.renovar()
        burbuja?.mirar()
      },
      alTocarVida = { enFila("reloj_vida") { if (nuevoEnvio.tocaVida()) fresca.pedir() } },
    )
    tocarRelojes = {
      enFila("pulso") {
        nuevoEnvio.tocaEnvio()
        if (nuevoEnvio.tocaVida()) fresca.pedir()
      }
    }
    fuente = nueva
    hiloEnvio = hilo
    envio = nuevoEnvio
    latido = relojes
    modoDespierto = despierto
    modoBurbuja = burbuja
    relojes.arrancar()
    escucharRed {
      transporte.renovarRed()
      enFila("red") { nuevoEnvio.alVolverLaRed() }
      manejador.post { pedirLecturas("red") }
    }
    pedirLecturas("arranque")
  }

  @Synchronized
  private fun desarmarNucleo() {
    conexion = null
    modoDespierto?.parar()
    modoDespierto = null
    ventana?.parar()
    ventana = null
    modoBurbuja = null
    solicitudFresca = null
    empujarYa = null
    tocarRelojes = null
    cancelarReintento()
    manejador.removeCallbacksAndMessages(null)
    latido?.parar()
    latido = null
    dejarDeEscucharRed()
    fuente?.detener()
    fuente = null
    alLeer = null
    intentosFuente = 0
    suscritaEn = null
    suscripcionBuenaEn = null
    estadoRed.otraRed()
    hiloEnvio?.shutdown()
    hiloEnvio = null
    envio = null
    Candado.soltarTodo("servicio_parado")
  }

  /** ¿Hay que cambiar la suscripción? Con el reloj que no se atrasa ni se adelanta. */
  @Synchronized
  private fun tocaReponerFuente(): Boolean {
    val ahora = SystemClock.elapsedRealtime()
    return Reglas.tocaReponerFuente(
      suscritaEn?.let { ahora - it },
      suscripcionBuenaEn?.let { ahora - it },
      intentosFuente,
      Sesion.leer(this)?.modo ?: Modo.LIBRE,
    )
  }

  /**
   * Pide las lecturas a Android quitando SIEMPRE la suscripción anterior: nunca quedan dos. Se llama al
   * armar el núcleo, al volver la red (si la que hay no está sana) y en cada reintento. Si no arrancan (sin
   * permiso, GPS apagado, servicios de Google rotos), queda dicho, el conductor ve el aviso y se reintenta
   * con espera creciente.
   */
  @Synchronized
  private fun pedirLecturas(causa: String) {
    val f = fuente ?: return
    val entregar = alLeer ?: return
    if (causa == "red" && !tocaReponerFuente()) return
    cancelarReintento()
    f.detener()
    val arranco = f.iniciar(entregar) { motivo -> manejador.post { programarReintento(motivo) } }
    suscritaEn = if (arranco) SystemClock.elapsedRealtime() else null
    suscripcionBuenaEn = null
    Bitacora.anotar(Bitacora.FUENTE_PEDIDA, "$causa · ${if (arranco) "pedidas" else "no arrancaron"}")
    if (!arranco) {
      if (intentosFuente == 0) Avisos.abreDriver(this)
      programarReintento("no_arrancaron")
    }
  }

  /** De cinco segundos a un minuto (`Reglas.esperaFuente`). Uno solo pendiente a la vez. */
  @Synchronized
  private fun programarReintento(causa: String) {
    if (fuente == null || reintento != null) return
    if (causa == "callada") {
      if (!tocaReponerFuente()) return
    } else {
      // Android la rechazó o no arrancó: no hay suscripción que conservar.
      suscritaEn = null
    }
    intentosFuente += 1
    val espera = Reglas.esperaFuente(intentosFuente)
    Bitacora.anotar(Bitacora.FUENTE_REINTENTO, "$causa · intento $intentosFuente en $espera ms")
    val tarea = Runnable {
      synchronized(this) { reintento = null }
      pedirLecturas("reintento")
    }
    reintento = tarea
    manejador.postDelayed(tarea, espera)
  }

  @Synchronized
  private fun cancelarReintento() {
    reintento?.let { manejador.removeCallbacks(it) }
    reintento = null
  }

  /** Una posición que el servidor puede guardar. La vieja que repite Google no demuestra que la fuente sirva. */
  private fun esBuena(l: Lectura) = l.edadAlRecibirMs <= Reglas.LECTURA_VIEJA_MS

  /** La primera lectura buena de la suscripción después de un fallo pone la espera en cero y quita el aviso. */
  private fun alLlegarLectura() {
    suscripcionBuenaEn = SystemClock.elapsedRealtime()
    if (intentosFuente == 0) return
    synchronized(this) {
      intentosFuente = 0
      cancelarReintento()
    }
    Bitacora.anotar(Bitacora.FUENTE_REPUESTA)
    Avisos.quitarAbreDriver(this)
  }

  /**
   * Al volver la red: lo pendiente sale ya, sin esperar al reintento, y se vuelven a pedir las lecturas si
   * la suscripción no está sana. Cuenta también como «volvió» que la misma red recupere la salida a internet
   * o que Android deje de bloquearla para Driver (C-RESCATE-GPS): en esos dos casos no llega «hay red nueva».
   * Solo ignorar la primera red si ya estaba conectada al registrar el oyente.
   */
  private fun escucharRed(alVolver: () -> Unit) {
    try {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return
      val gestor = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
      val inicial = gestor.activeNetwork
      val oyente = object : ConnectivityManager.NetworkCallback() {
        private var primero = true

        override fun onLost(network: Network) {
          primero = false
          estadoRed.otraRed()
        }

        override fun onCapabilitiesChanged(network: Network, capacidades: NetworkCapabilities) {
          if (!estadoRed.alValidar(capacidades.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))) return
          Bitacora.anotar(Bitacora.RED_VOLVIO, "recuperó la salida")
          alVolver()
        }

        override fun onBlockedStatusChanged(network: Network, blocked: Boolean) {
          if (blocked) Bitacora.anotar(Bitacora.RED_BLOQUEADA)
          if (!estadoRed.alBloquear(blocked)) return
          Bitacora.anotar(Bitacora.RED_VOLVIO, "Android dejó de bloquearla")
          alVolver()
        }

        override fun onAvailable(network: Network) {
          estadoRed.otraRed()
          if (primero && network == inicial) {
            primero = false
            return
          }
          primero = false
          Bitacora.anotar(Bitacora.RED_VOLVIO)
          alVolver()
        }
      }
      gestor.registerDefaultNetworkCallback(oyente)
      oyenteRed = oyente
    } catch (e: RuntimeException) {
      // Sin este aviso el reloj de envío igual reintenta cada 30 segundos.
    }
  }

  /**
   * Varios envíos seguidos sin ninguna respuesta: se le dice a Android que esta red no contesta. Él la vuelve
   * a probar y, si de verdad no tiene salida, puede pasar a otra (de un wifi muerto a los datos). Si está
   * bien, no pasa nada. Sin permiso nuevo y como mucho cada cinco minutos (`Reglas.tocaAvisarRed`).
   */
  private fun avisarRedSinRespuesta() {
    try {
      val gestor = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
      val red = gestor.activeNetwork
      Bitacora.anotar(Bitacora.RED_SIN_RESPUESTA, if (red == null) "Android no da ninguna red" else "se le pide revisarla")
      if (red != null) gestor.reportNetworkConnectivity(red, false)
    } catch (e: RuntimeException) {
      Bitacora.anotar(Bitacora.RED_SIN_RESPUESTA, e.javaClass.simpleName)
    }
  }

  private fun dejarDeEscucharRed() {
    val oyente = oyenteRed ?: return
    oyenteRed = null
    try {
      (getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager).unregisterNetworkCallback(oyente)
    } catch (e: RuntimeException) {
      // ya no estaba registrado
    }
  }

  /** Lo que se escribe de una lectura: precisión redondeada y edad. NUNCA la latitud ni la longitud. */
  private fun describir(l: Lectura) = "±%s m edad=%d ms%s".format(
    Locale.US,
    l.precisionM?.toInt()?.toString() ?: "?",
    l.edadAlRecibirMs,
    if (l.simulada) " SIMULADA" else "",
  )

  /** El servidor dijo, con su marca, que la sesión terminó: se borra el token, se avisa y se para. */
  private fun alTerminarSesion() {
    Bitacora.anotar(Bitacora.SESION_TERMINADA)
    // Para del todo: sin token, sin cola, sin alarma y sin servicio. Nada lo revive hasta que vuelva a
    // entrar (la marca «sesion_terminada» queda guardada).
    envio?.olvidar()
    Sesion.borrar(this, "sesion_terminada")
    Vigia.cancelar(this)
    Avisos.sesionTerminada(this)
    manejador.post { if (Sesion.leer(this) == null) apagar("sesion_terminada") }
  }

  /**
   * El servidor contestó «conectado: false» a un conductor que esperaba viajes: ya no le llegan, así
   * que seguir mandando su posición solo gasta batería y datos. Se apaga DEL TODO, igual que al
   * terminar la sesión: sin token de envío, sin cola, sin alarma y sin servicio. Queda la marca
   * «desconectado_por_servidor» (ningún camino lo revive) y UN aviso que abre Driver.
   */
  private fun alDesconectarElServidor() {
    Bitacora.anotar(Bitacora.DESCONECTADO_POR_SERVIDOR)
    envio?.olvidar()
    Sesion.borrar(this, Bitacora.DESCONECTADO_POR_SERVIDOR)
    Vigia.cancelar(this)
    Avisos.desconectado(this)
    manejador.post { if (Sesion.leer(this) == null) apagar(Bitacora.DESCONECTADO_POR_SERVIDOR) }
  }

  /**
   * Pasa a primer plano o deja dicho por qué no. Nunca lanza y nunca apaga el servicio. Se llama SIEMPRE
   * (en onCreate y en cada onStartCommand), esté o no ya en primer plano: Android puede habérselo
   * quitado sin avisar. Si estaba o no, se le pregunta a Android (`Telefono`), nunca a una marca propia.
   */
  private fun ponerEnPrimerPlano(causa: String): Boolean {
    val estaba = Telefono.enPrimerPlano(this, ServicioRastreo::class.java)
    return try {
      val aviso = Avisos.fijo(this)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(Avisos.ID_FIJO, aviso, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
      } else {
        startForeground(Avisos.ID_FIJO, aviso)
      }
      if (!estaba) {
        Bitacora.anotar(Bitacora.PRIMER_PLANO, causa)
        Avisos.quitarAbreDriver(this)
      }
      Sesion.pedirReanudar(this, false)
      true
    } catch (e: RuntimeException) {
      // ForegroundServiceStartNotAllowedException (la app iba detrás) o SecurityException (un permiso).
      Bitacora.anotar(Bitacora.PRIMER_PLANO_NEGADO, "$causa · ${e.javaClass.simpleName}: ${e.message}")
      Avisos.abreDriver(this)
      false
    }
  }

  /** El ÚNICO camino para parar el servicio. Siempre deja dicho por qué. */
  private fun apagar(motivo: String) {
    Bitacora.anotar(Bitacora.SERVICIO_APAGADO, motivo)
    desarmarNucleo()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    stopSelf()
  }

  companion object {
    const val EXTRA_CAUSA = "divoox_causa"

    @Volatile
    private var instancia: ServicioRastreo? = null

    /**
     * Driver pidió el servicio con `startForegroundService` y todavía no pasó por `onStartCommand`: hay
     * que llamar a `startForeground` sí o sí. Vive en memoria: tras morir el proceso vale false, que es
     * justo el caso en que Android lo repone solo.
     */
    @Volatile
    private var pedidoPorDriver = false

    /** La última lectura del GPS y el último envío que el servidor recibió (reloj del teléfono, ms). */
    @Volatile
    var ultimaLecturaEn: Long? = null
      private set

    /** ¿Android tiene la red bloqueada para Driver? null = no lo ha dicho (o es anterior a Android 10). */
    val redBloqueada: Boolean? get() = instancia?.estadoRed?.bloqueada

    /** C-MODO-DESPIERTO: el grupo en que va (o iba, hasta volver a conectarse). null = sin experimento. */
    @Volatile
    var grupoPrueba: String? = null
      private set

    /** C-BURBUJA-DRIVER: cómo está la burbuja ahora. null = sin experimento o sin servicio. */
    val burbuja: String? get() = instancia?.modoBurbuja?.estado

    /** Driver acaba de poner el aviso de una oferta: si la burbuja está a la vista, lo dice. */
    fun avisarOfertaALaBurbuja() {
      instancia?.modoBurbuja?.alAvisarOferta()
    }

    val ultimoEnvioEn: Long? get() = instancia?.envio?.ultimoRecibidoEn
    val ultimoLatidoEn: Long? get() = instancia?.envio?.ultimoLatidoEn
    val enCola: Int get() = instancia?.envio?.enCola ?: 0
    val fallosSeguidos: Int get() = instancia?.envio?.fallosSeguidos ?: 0

    /** ¿El servicio corre en este proceso y Android lo tiene, de verdad, en primer plano? */
    fun vivo(): Boolean = instancia?.let { Telefono.enPrimerPlano(it, ServicioRastreo::class.java) } == true

    /** El pulso de Android: los dos relojes tocan ahora. Las reglas de envío deciden si sale algo. */
    fun empujar() {
      instancia?.tocarRelojes?.invoke()
    }

    /** «Arreglar» nunca abre otra suscripción ni cambia de motor. */
    fun solicitarUbicacionAhora(): Boolean {
      if (!vivo()) return false
      // C-ENVIO-NO-ESPERA: lo guardado sale YA. La fresca puede tardar diez segundos y el permiso de red
      // que Android da al llegar un aviso puede acabarse antes.
      instancia?.empujarYa?.invoke()
      return instancia?.solicitudFresca?.pedir(manual = true) == true
    }

    /**
     * Pide levantar el servicio. Devuelve «apagado» (motor apagado), «sin_sesion», «pedido» o «negado».
     * Nunca lanza: si Android dice que no, queda anotado y el conductor ve «Abre Driver».
     */
    fun arrancar(ctx: Context, causa: String, desdeLaApp: Boolean = false): String {
      val app = ctx.applicationContext
      if (!Motor.encendido(app)) return "apagado"
      // ANTES de pedir el servicio: pedirlo sin poder ponerlo en primer plano hace que Android cierre la
      // app. Desde atrás (la alarma, un aviso, el vigilante) hace falta la ubicación «todo el tiempo».
      val puede = Reglas.puedeArrancar(
        desdeLaApp,
        Sesion.debeRastrear(app),
        Fuentes.conPermiso(app),
        Telefono.ubicacionTodoElTiempo(app),
      )
      if (puede == "sin_sesion") return puede
      if (puede != "si") {
        Bitacora.anotar(
          Bitacora.ARRANQUE_NEGADO,
          "$causa · falta el permiso de ubicación${if (desdeLaApp) "" else " todo el tiempo"}: no se pide el servicio",
        )
        if (!desdeLaApp) {
          // Driver lo dice al abrirse, y el aviso invita a abrirla.
          Sesion.pedirReanudar(app, true)
          Avisos.abreDriver(app)
        }
        return puede
      }
      return try {
        val intent = Intent(app, ServicioRastreo::class.java).putExtra(EXTRA_CAUSA, causa)
        pedidoPorDriver = true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          app.startForegroundService(intent)
        } else {
          app.startService(intent)
        }
        Bitacora.anotar(Bitacora.ARRANQUE_PEDIDO, causa)
        "pedido"
      } catch (e: RuntimeException) {
        pedidoPorDriver = false
        Bitacora.anotar(Bitacora.ARRANQUE_NEGADO, "$causa · ${e.javaClass.simpleName}: ${e.message}")
        Avisos.abreDriver(app)
        "negado"
      }
    }

    /**
     * Desconectarse o cerrar sesión: se borra la sesión, se cancelan los vigilantes y se apaga el
     * servicio. Si un arranque venía en camino, se apaga él mismo al llegar (ya no hay sesión): pararlo
     * desde fuera antes de que pase por primer plano cierra la app.
     */
    fun detener(ctx: Context, motivo: String) {
      val app = ctx.applicationContext
      Sesion.borrar(app, motivo)
      Vigia.cancelar(app)
      Avisos.quitarAbreDriver(app)
      // El relevo de motor conserva los puntos solo para la misma sesión. Un cierre sí los vacía.
      if (!IdentidadCola.conservar(motivo)) try {
        ColaSqlite(app).vaciar()
      } catch (e: RuntimeException) {
        Bitacora.anotar(Bitacora.COLA_FALLO, "al vaciar · ${e.javaClass.simpleName}")
      }
      instancia?.apagar(motivo)
    }
  }
}
