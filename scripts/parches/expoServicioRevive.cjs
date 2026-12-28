// C-SERVICIO-REVIVE (28 dic 2026) — todos los países · Driver Android.
//
// Driver seguía viva detrás y su tarea registrada, pero el servicio de ubicación había muerto. Nada lo
// levantaba hasta que el conductor abría la app. Este parche agrega:
//
//  1. `LocationTaskService.divooxLevantar(contexto, causa)`: mira el servicio DE VERDAD (lo que dice
//     Android, no la tarea ni una nota) y, solo si no está en primer plano y la tarea sigue registrada,
//     usa el arranque normal de la librería. Uno vivo no se toca. Una llamada a la vez.
//  2. Desconectarse lo apaga siempre, lo haya levantado quien lo haya levantado. El del pulso no estaba
//     conectado a la tarea y se quedaba encendido.
//
// Android 12+ solo deja arrancarlo desde atrás en momentos contados (aviso de prioridad alta, encendido,
// app sin ahorro de batería…) y Android 14 pide además «Permitir todo el tiempo». Si dice que no, aquí
// no se cierra nada: se devuelve «negado» y se intenta en la próxima ocasión.
//
// Va ENCIMA de expoLocationRastreo.cjs y expoServicioNoTumba.cjs y no toca sus trozos.
const fs = require('node:fs');
const path = require('node:path');
const { aplicarA, PREFS } = require('./expoLocationRastreo.cjs');
const { PREFS_ESTADO, RUTA_SERVICIO, RUTA_CONSUMIDOR } = require('./expoServicioNoTumba.cjs');

const MARCA_REVIVE = 'DIVOOX-SERVICIO-REVIVE';

const CAMBIOS_SERVICIO = [
  {
    ancla: `  override fun onStartCommand(intent: Intent, flags: Int, startId: Int): Int {
`,
    nuevo: `  override fun onStartCommand(intent: Intent, flags: Int, startId: Int): Int {
    // ${MARCA_REVIVE}: si el conductor se desconectó mientras el arranque venía en camino, no se queda.
    if (divooxAlArrancar(intent)) return START_NOT_STICKY
`,
  },
  {
    ancla: `  fun setParentContext(context: Context) {
`,
    nuevo: `  /** ${MARCA_REVIVE}: true = ya no hay nada que rastrear y el servicio se apagó. */
  private fun divooxAlArrancar(intent: Intent): Boolean {
    sDivooxInstancia = this
    sDivooxPedidoEn = 0L
    // Android le puede quitar el primer plano sin avisarle: se pide en CADA arranque, sin fiarse de la
    // marca. Repetirlo en uno vivo no lo reinicia.
    mEnPrimerPlano = false
    val prefs = getSharedPreferences("${PREFS}", Context.MODE_PRIVATE)
    if (prefs.getString("notificationTitle", null) != null) return false
    // Android exige pasar por primer plano antes de parar; si no, cierra la app.
    if (!this::mParentContext.isInitialized) mParentContext = applicationContext
    mChannelId = intent.getStringExtra("appId") + ":" + intent.getStringExtra("taskName")
    val opciones = Bundle()
    opciones.putString("notificationTitle", applicationInfo.loadLabel(packageManager).toString())
    startForeground(opciones)
    stop()
    divooxParado()
    return true
  }

  fun setParentContext(context: Context) {
`,
  },
  {
    ancla: `  companion object {
    private var sServiceId = 481756
`,
    nuevo: `  companion object {
    // ${MARCA_REVIVE}: el servicio que corre en este proceso, y desde cuándo hay un arranque en camino.
    @Volatile private var sDivooxInstancia: LocationTaskService? = null
    @Volatile private var sDivooxPedidoEn = 0L
    private const val DIVOOX_PEDIDO_VALE_MS = 10_000L

    /**
     * ¿Está en primer plano DE VERDAD? Lo dice Android, no una nota nuestra (para los servicios propios
     * getRunningServices sigue contestando). null = no se pudo saber.
     */
    @JvmStatic
    @Suppress("DEPRECATION")
    fun divooxEnPrimerPlano(context: Context): Boolean? = try {
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
      am.getRunningServices(Int.MAX_VALUE).any {
        it.foreground && it.pid == android.os.Process.myPid() &&
          it.service.className == LocationTaskService::class.java.name
      }
    } catch (e: RuntimeException) {
      android.util.Log.w("expo-location", "${MARCA_REVIVE}: no se pudo mirar el servicio", e)
      null
    }

    /** El conductor (o el teléfono) puso la batería de Driver en «Restringida». null = no se pudo saber. */
    @JvmStatic
    fun divooxBateriaRestringida(context: Context): Boolean? = try {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
        (context.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).isBackgroundRestricted
    } catch (e: RuntimeException) {
      android.util.Log.w("expo-location", "${MARCA_REVIVE}: no se pudo mirar la batería", e)
      null
    }

    /**
     * Después de pedirlo: null si está en primer plano de verdad (o si ya no hay nada que rastrear). Si
     * no, deja anotada la causa y la devuelve. «desde» = cuándo se pidió: lo anotado antes no cuenta.
     */
    @JvmStatic
    fun divooxComprobar(context: Context, desde: Long): String? {
      if (divooxEnPrimerPlano(context) ?: (sDivooxInstancia?.divooxVivo() == true)) return null
      val enLinea = context.getSharedPreferences("${PREFS}", Context.MODE_PRIVATE)
      if (enLinea.getString("notificationTitle", null) == null) return null
      val nota = context.getSharedPreferences("${PREFS_ESTADO}", Context.MODE_PRIVATE)
      val dicho = if (nota.getLong("en", 0L) >= desde) nota.getString("motivo", null) else null
      val constabaVivo = nota.getBoolean("vivo", false) && nota.getInt("pid", -1) == android.os.Process.myPid()
      val sinTodoElTiempo = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
        context.checkSelfPermission(android.Manifest.permission.ACCESS_BACKGROUND_LOCATION) !=
        android.content.pm.PackageManager.PERMISSION_GRANTED
      val causa = when {
        // Sin este permiso ni siquiera se pidió: es lo primero que hay que arreglar.
        sinTodoElTiempo -> "mientras_se_usa"
        divooxBateriaRestringida(context) == true -> "bateria_restringida"
        dicho != null -> dicho
        constabaVivo -> "quitado"
        else -> "detras"
      }
      val editor = nota.edit().putBoolean("vivo", false).putString("motivo", causa)
        .putInt("pid", android.os.Process.myPid()).putLong("en", System.currentTimeMillis())
      if (dicho == null || causa != dicho) {
        editor.putString("detalle", if (sinTodoElTiempo) "falta «Permitir todo el tiempo»" else "sin primer plano tras pedirlo")
      }
      editor.apply()
      return causa
    }

    /**
     * Levanta el servicio si está muerto. Nunca detiene ni reinicia uno vivo, y nunca lanza. Devuelve
     * «vivo», «en_camino», «pedido», «negado», «sin_permiso» o «sin_tarea».
     */
    @JvmStatic
    fun divooxLevantar(context: Context, causa: String): String =
      expo.modules.location.taskConsumers.LocationTaskConsumer.divooxLevantar(context, causa)

    fun divooxPidiendo(si: Boolean) {
      sDivooxPedidoEn = if (si) System.currentTimeMillis() else 0L
    }

    fun divooxEnCamino(): Boolean =
      sDivooxPedidoEn > 0L &&
        System.currentTimeMillis() - sDivooxPedidoEn in 0L until DIVOOX_PEDIDO_VALE_MS

    /** Quién lo levantó y cuándo: viaja con el informe del corte. */
    fun divooxAnotarCausa(context: Context, causa: String, soloSiFalta: Boolean = false) {
      val prefs = context.getSharedPreferences("${PREFS_ESTADO}", Context.MODE_PRIVATE)
      val ahora = System.currentTimeMillis()
      if (soloSiFalta && ahora - prefs.getLong("levantadoEn", 0L) < DIVOOX_PEDIDO_VALE_MS) return
      prefs.edit().putString("levantadoPor", causa).putLong("levantadoEn", ahora).apply()
    }

    /** El conductor se desconectó: se apaga el servicio que haya, lo haya levantado quien sea. */
    fun divooxApagar(context: Context) {
      context.getSharedPreferences("${PREFS}", Context.MODE_PRIVATE).edit().clear().apply()
      // Con un arranque en camino se apaga él mismo al llegar (divooxAlArrancar): pararlo antes cierra la app.
      if (divooxEnCamino()) return
      sDivooxInstancia?.let {
        it.stop()
        it.divooxParado()
      }
      sDivooxInstancia = null
    }

    private var sServiceId = 481756
`,
  },
];

const CAMBIOS_CONSUMIDOR = [
  {
    ancla: `    mTask = task
    startLocationUpdates()
    maybeStartForegroundService()
  }

  override fun didUnregister() {
`,
    nuevo: `    mTask = task
    startLocationUpdates()
    // ${MARCA_REVIVE}: queda a mano para poder levantar su servicio; una llamada a la vez.
    synchronized(sDivooxTurno) {
      sDivooxActual = this
      divooxArrancar()
    }
  }

  // ${MARCA_REVIVE}: el arranque normal de la librería, anotando que hay uno en camino.
  private fun divooxArrancar() {
    if (mService != null) {
      maybeStartForegroundService()
      return
    }
    LocationTaskService.divooxPidiendo(true)
    maybeStartForegroundService()
    if (mDivooxConexion == null) LocationTaskService.divooxPidiendo(false)
  }

  private fun divooxLevantarEste(ctx: Context, causa: String): String {
    val task = mTask ?: return "sin_tarea"
    if (!shouldUseForegroundService(task.options)) return "sin_tarea"
    if (!AppForegroundedSingleton.isForegrounded && !divooxPuedeDesdeFondo()) return "sin_permiso"
    if (mService == null && mDivooxConexion != null) return "en_camino"
    divooxArrancar()
    if (mDivooxConexion == null) return "negado"
    // Ya estaba conectado: la respuesta es inmediata. Pedirlo no es tenerlo.
    if (mService != null && LocationTaskService.divooxEnPrimerPlano(ctx) == false) return "negado"
    LocationTaskService.divooxAnotarCausa(ctx, causa)
    return "pedido"
  }

  override fun didUnregister() {
    // ${MARCA_REVIVE}: desconectarse apaga también el servicio que no estaba conectado a esta tarea.
    synchronized(sDivooxTurno) {
      if (sDivooxActual === this) sDivooxActual = null
      val sinOtraTarea = sDivooxActual == null && (sDivooxDueno == null || sDivooxDueno === this)
      if (mService == null && sinOtraTarea) context?.let { LocationTaskService.divooxApagar(it) }
    }
`,
  },
  {
    ancla: `    private const val FOREGROUND_SERVICE_KEY = "foregroundService"
`,
    nuevo: `    private const val FOREGROUND_SERVICE_KEY = "foregroundService"
    // ${MARCA_REVIVE}: la tarea registrada ahora (conductor en línea) y el turno para no pedir dos a la vez.
    private val sDivooxTurno = Any()
    private var sDivooxActual: LocationTaskConsumer? = null

    fun divooxLevantar(context: Context, causa: String): String = synchronized(sDivooxTurno) {
      val actual = sDivooxActual
      val vivo = LocationTaskService.divooxEnPrimerPlano(context)
        ?: (actual?.mService?.divooxVivo() == true)
      when {
        vivo -> "vivo"
        LocationTaskService.divooxEnCamino() -> {
          // El proceso nació ahora y la librería ya lo está arrancando: la causa es quien lo despertó.
          LocationTaskService.divooxAnotarCausa(context, causa, soloSiFalta = true)
          "en_camino"
        }
        actual == null -> "sin_tarea"
        else -> actual.divooxLevantarEste(context, causa)
      }
    }

`,
  },
];

const ARCHIVOS_REVIVE = [
  ['expo-location', RUTA_SERVICIO, CAMBIOS_SERVICIO],
  ['expo-location', RUTA_CONSUMIDOR, CAMBIOS_CONSUMIDOR],
];

/** Aplica el parche (después de los otros dos). Devuelve las carpetas tocadas. Lanza si no se puede. */
function aplicarParcheRevive(raiz) {
  const tocadas = new Set();
  for (const [libreria, ruta, cambios] of ARCHIVOS_REVIVE) {
    const carpetas = ['node_modules', 'apps/repartidor/node_modules']
      .map((c) => path.join(raiz, c, libreria))
      .filter((c) => fs.existsSync(path.join(c, ruta)));
    if (!carpetas.length)
      throw new Error(`${MARCA_REVIVE}: no se encontró ${libreria} (${ruta}) en ${raiz}`);
    for (const c of carpetas)
      if (aplicarA(path.join(c, ruta), cambios, MARCA_REVIVE, libreria)) tocadas.add(c);
  }
  return [...tocadas];
}

module.exports = {
  MARCA_REVIVE,
  RUTA_SERVICIO,
  RUTA_CONSUMIDOR,
  ARCHIVOS_REVIVE,
  aplicarParcheRevive,
};
