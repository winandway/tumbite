// C-SERVICIO-NO-TUMBA (28 dic 2026) — todos los países · Driver Android.
//
// Tres cierres de Driver que nacen en las librerías de Expo (licencia MIT), los tres vistos en Play:
//
//  1. SecurityException en LocationTaskService.startForeground (expo/expo#49424). El servicio se ponía en
//     primer plano dos veces: al nacer (con red, parche DIVOOX-RASTREO…) y al conectarse la app (sin red).
//     Si Android dice que no, la segunda cerraba la app; al reabrir se volvía a armar y se cerraba otra vez.
//     Ahora la negativa se anota con su motivo, el servicio se suelta entero (nunca a medio arrancar) y la
//     app sigue. Como los arreglos oficiales expo/expo#51216 y #52051, más soltar la conexión (#55862) y no
//     armar dos a la vez.
//  2. BadParcelableException en TaskManagerUtils (expo/expo#54450; arreglo oficial #54451). Cada lectura
//     era un trabajo guardado: si el teléfono los retiene, la lista ya no cabe en un envío y leerla cerraba
//     la app. Ahora las lecturas retenidas se juntan en pocos trabajos. Con todos llenos (más de tres
//     horas retenidas) se adelgazan las viejas del último: ahí sí se sueltan lecturas.
//  3. NullPointerException en TaskService.executeTask, línea 404 (arreglo propuesto en expo/expo#48684): una
//     lectura llegaba mientras otro hilo borraba la lista de la anterior. De paso, el cargador que falta
//     (expo/expo#54355) y el contexto que muere con la pantalla (expo/expo#49498).
//
// Va ENCIMA de expoLocationRastreo.cjs y no toca sus trozos. Las dos librerías vienen ya compiladas: solo
// entra si Driver las compila desde su código (`buildFromSource` en su package.json).
const fs = require('node:fs');
const path = require('node:path');
const { aplicarA } = require('./expoLocationRastreo.cjs');

const MARCA_SERVICIO = 'DIVOOX-SERVICIO-NO-TUMBA';
/** Donde el servicio deja dicho si vive o por qué no (lo lee el módulo nativo de Driver). */
const PREFS_ESTADO = 'divoox.servicio-ubicacion';
const LOC = 'android/src/main/java/expo/modules/location';
const TM = 'android/src/main/java/expo/modules/taskManager';
const RUTA_SERVICIO = `${LOC}/services/LocationTaskService.kt`;
const RUTA_CONSUMIDOR = `${LOC}/taskConsumers/LocationTaskConsumer.kt`;
const RUTA_TRABAJOS = `${TM}/TaskManagerUtils.java`;
const RUTA_TAREAS = `${TM}/TaskService.java`;

const CAMBIOS_SERVICIO = [
  {
    ancla: `    val extras = intent.extras
    if (extras != null) {`,
    nuevo: `    // ${MARCA_SERVICIO}: cada arranque se juzga de nuevo.
    mDivooxMotivo = null
    val extras = intent.extras
    if (extras != null) {`,
  },
  {
    ancla: `  fun startForeground(serviceOptions: Bundle) {
`,
    nuevo: `  // ${MARCA_SERVICIO}: qué pasó con el último intento de ponerse en primer plano.
  private var mDivooxVivo = false
  private var mDivooxMotivo: String? = null
  // Android lo ignoró (o se lo quitó) y sigue corriendo detrás. No se borra al juzgar el arranque siguiente.
  private var mDivooxIgnorado = false
  // Ya estaba en primer plano y Android se lo quitó por su cuenta.
  private var mDivooxQuitado = false

  fun divooxVivo() = mDivooxVivo
  fun divooxNegado() = mDivooxMotivo != null
  /** Sigue en marcha: en primer plano, o detrás porque Android lo ignoró sin negarlo. */
  fun divooxSigue() = mDivooxVivo || mDivooxIgnorado

  fun divooxParado() {
    if (mDivooxVivo) divooxAnotar(false, null, null)
  }

  override fun onDestroy() {
    divooxParado()
    super.onDestroy()
  }

  /** Pasa a primer plano o anota por qué no. Nunca lanza: la negativa de Android no cierra la app. */
  fun startForeground(serviceOptions: Bundle) {
    if (mDivooxVivo && divooxSinPrimerPlano()) {
      // Constaba vivo y Android dice que no: se lo quitó. Sigue corriendo detrás; se vuelve a pedir.
      mDivooxVivo = false
      mDivooxIgnorado = true
      mDivooxQuitado = true
    }
    try {
      divooxPonerEnPrimerPlano(serviceOptions)
      // Con la batería restringida Android no lanza nada: lo ignora en silencio. Se comprueba.
      if (divooxSinPrimerPlano()) {
        // Como el arreglo oficial: aquí el servicio NO se para. Sigue detrás hasta que Android lo quite.
        mEnPrimerPlano = false
        divooxAnotar(false, divooxMotivoDetras(), "Android ignoró startForeground")
      } else {
        divooxAnotar(true, null, null)
      }
    } catch (e: RuntimeException) {
      android.util.Log.w("expo-location", "${MARCA_SERVICIO}: Android negó el primer plano", e)
      val texto = e.javaClass.simpleName + ": " + e.message
      // Ya estaba en primer plano y Android solo negó repetirlo: el servicio sigue vivo, no se apaga.
      if (mDivooxVivo && !divooxSinPrimerPlano()) {
        divooxAnotar(true, null, texto)
      } else if (mDivooxIgnorado) {
        // Ya corría detrás porque Android lo había ignorado, y ahora negó repetirlo: sigue como estaba.
        // Pararlo dejaba al conductor sin el servicio que todavía tenía.
        mEnPrimerPlano = false
        divooxAnotar(false, divooxMotivoDetras(), texto)
      } else {
        // Lo negó con una excepción: se para, como el arreglo oficial (expo/expo#52051). Nunca queda mudo.
        mEnPrimerPlano = false
        divooxAnotar(false, divooxMotivoDe(e), texto)
        stopSelf()
      }
    }
  }

  // Lo dice Android (C-SERVICIO-REVIVE), nunca una marca nuestra. Si no contesta, el tipo del servicio.
  private fun divooxSinPrimerPlano(): Boolean = divooxEnPrimerPlano(this)?.not()
    ?: (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && foregroundServiceType == 0)

  /** Por qué sigue corriendo sin primer plano. */
  private fun divooxMotivoDetras(): String = when {
    divooxBateriaRestringida(this) == true -> "bateria_restringida"
    mDivooxQuitado -> "quitado"
    else -> "ignorado"
  }

  private fun divooxTiene(permiso: String) =
    checkSelfPermission(permiso) == PackageManager.PERMISSION_GRANTED

  private fun divooxMotivoDe(e: RuntimeException): String = when {
    !divooxTiene(android.Manifest.permission.ACCESS_FINE_LOCATION) &&
      !divooxTiene(android.Manifest.permission.ACCESS_COARSE_LOCATION) -> "sin_permiso"
    // ForegroundServiceStartNotAllowedException es una IllegalStateException: la app ya no estaba delante.
    e is IllegalStateException -> "detras"
    e is SecurityException && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
      !divooxTiene(android.Manifest.permission.ACCESS_BACKGROUND_LOCATION) -> "mientras_se_usa"
    e is SecurityException -> "restringido"
    else -> "otro"
  }

  private fun divooxAnotar(vivo: Boolean, motivo: String?, detalle: String?) {
    mDivooxVivo = vivo
    mDivooxMotivo = motivo
    mDivooxIgnorado = motivo == "ignorado" || motivo == "quitado" || motivo == "bateria_restringida"
    if (!mDivooxIgnorado) mDivooxQuitado = false
    getSharedPreferences("${PREFS_ESTADO}", Context.MODE_PRIVATE).edit()
      .putBoolean("vivo", vivo)
      .putInt("pid", android.os.Process.myPid())
      .putLong("en", System.currentTimeMillis())
      .putString("motivo", motivo)
      .putString("detalle", detalle?.take(300))
      .apply()
  }

  private fun divooxPonerEnPrimerPlano(serviceOptions: Bundle) {
`,
  },
];

const CAMBIOS_CONSUMIDOR = [
  {
    ancla: `  private var mService: LocationTaskService? = null
`,
    nuevo: `  private var mService: LocationTaskService? = null
  // ${MARCA_SERVICIO}: la conexión con el servicio, para soltarla entera y no pedir dos a la vez.
  private var mDivooxConexion: ServiceConnection? = null
  private var mDivooxContexto: Context? = null
`,
  },
  {
    ancla: `    stopLocationUpdates()
    stopForegroundService()
    mTask = null`,
    nuevo: `    stopLocationUpdates()
    // ${MARCA_SERVICIO}: si otra tarea ya tomó el servicio, no se le apaga. Con la conexión todavía en
    // camino, la suelta onServiceConnected (Android exige pasar antes por primer plano).
    if (sDivooxDueno == null || sDivooxDueno === this) stopForegroundService()
    if (mService != null) divooxSoltarServicio()
    mTask = null`,
  },
  {
    ancla: `    // Foreground service is requested but not running.
    if (mService == null) {`,
    nuevo: `    // ${MARCA_SERVICIO}: ya hay un arranque en camino.
    if (mService == null && mDivooxConexion != null) {
      return
    }

    // Foreground service is requested but not running.
    if (mService == null) {`,
  },
  {
    ancla: `      context.bindService(
        serviceIntent,
        object : ServiceConnection {
          override fun onServiceConnected(name: ComponentName, service: IBinder) {
            mService = (service as? ServiceBinder)?.service
            mService?.let {
              it.setParentContext(context)
              it.startForeground(serviceOptions)
            }
          }

          override fun onServiceDisconnected(name: ComponentName) {
            mService?.stop()
            mService = null
          }
        },
        Context.BIND_AUTO_CREATE
      )
    } else {
      // Restart the service with new service options.
      mService?.startForeground(options.getArguments(FOREGROUND_SERVICE_KEY).toBundle())
    }
  }
`,
    nuevo: `      // ${MARCA_SERVICIO}: el servicio ya pasó a primer plano al nacer (onStartCommand). Aquí se
      // repite con los textos de ahora; si Android dijo que no, se suelta entero y la app sigue.
      val divooxContexto: Context = context
      val divooxConexion = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName, service: IBinder) {
          val s = (service as? ServiceBinder)?.service
          mService = s
          s?.setParentContext(divooxContexto)
          if (s != null && !s.divooxNegado()) s.startForeground(serviceOptions)
          if (mTask == null || s == null || !s.divooxSigue()) divooxSoltarServicio()
        }

        override fun onServiceDisconnected(name: ComponentName) {
          divooxSoltarServicio()
        }
      }
      sDivooxDueno = this
      mDivooxConexion = divooxConexion
      mDivooxContexto = divooxContexto
      val enlazado = try {
        divooxContexto.bindService(serviceIntent, divooxConexion, Context.BIND_AUTO_CREATE)
      } catch (e: RuntimeException) {
        Log.w(TAG, "${MARCA_SERVICIO}: Android no dejó enlazar el servicio", e)
        false
      }
      if (!enlazado) divooxSoltarServicio()
    } else {
      // Restart the service with new service options.
      mService?.startForeground(options.getArguments(FOREGROUND_SERVICE_KEY).toBundle())
      if (mService?.divooxSigue() == false) divooxSoltarServicio()
    }
  }

  /** ${MARCA_SERVICIO}: suelta la conexión. Solo para el servicio si sigue siendo de esta tarea. */
  private fun divooxSoltarServicio() {
    val s = mService
    val conexion = mDivooxConexion
    if (sDivooxDueno === this) {
      sDivooxDueno = null
      s?.stop()
      s?.divooxParado()
    }
    mService = null
    mDivooxConexion = null
    if (conexion != null) {
      try {
        mDivooxContexto?.unbindService(conexion)
      } catch (e: IllegalArgumentException) {
        Log.w(TAG, "${MARCA_SERVICIO}: la conexión ya estaba suelta", e)
      }
    }
    mDivooxContexto = null
  }
`,
  },
  {
    ancla: `    private var sLastTimestamp: Long = 0
`,
    nuevo: `    private var sLastTimestamp: Long = 0
    // ${MARCA_SERVICIO}: la tarea que levantó el servicio (al rearmar, la vieja no apaga la nueva).
    private var sDivooxDueno: LocationTaskConsumer? = null
`,
  },
];

const CAMBIOS_TRABAJOS = [
  {
    ancla: `  private static int getJobLimit() {`,
    nuevo: `  // ${MARCA_SERVICIO}: con estos trabajos de ubicación esperando, el teléfono los está reteniendo: las
  // lecturas siguientes se juntan (los mismos 20 y 60 del arreglo oficial, expo/expo#54451).
  private static final int DIVOOX_JUNTAR_DESDE = 20;
  private static final int DIVOOX_LECTURAS_POR_TRABAJO = 60;
  private static final int DIVOOX_TRABAJOS_MAX = 32;
  private static int sDivooxUltimoId = 0;

  /** Un número de trabajo que no depende de leer la lista (la hora en segundos, sin repetir). */
  private static synchronized int divooxIdSinLista() {
    sDivooxUltimoId = Math.max(sDivooxUltimoId + 1, (int) (System.currentTimeMillis() / 1000));
    return sDivooxUltimoId;
  }

  /**
   * Las lecturas que ya esperaban más las nuevas. Si pasan del tope (todos los trabajos llenos, más de
   * tres horas retenidas) SÍ se sueltan: de las viejas queda una de cada dos; las últimas, completas.
   */
  static <T> List<T> divooxJuntar(List<T> esperaban, List<T> nuevas, int tope) {
    List<T> todas = new ArrayList<>(esperaban);
    todas.addAll(nuevas);
    if (todas.size() <= tope) {
      return todas;
    }
    int viejas = todas.size() - tope / 4;
    List<T> ralas = new ArrayList<>();
    for (int i = 0; i < todas.size(); i++) {
      if (i >= viejas || i % 2 == 0) {
        ralas.add(todas.get(i));
      }
    }
    return ralas;
  }

  /** Junta las lecturas en el último trabajo. false = no se pudo y hay que hacer uno nuevo. */
  private boolean divooxJuntarEn(JobScheduler jobScheduler, JobInfo ultimo, List<PersistableBundle> data, boolean lleno) {
    PersistableBundle antes = ultimo.getExtras();
    int cuantas = antes.getInt("dataSize", 0);
    if (!lleno && cuantas + data.size() > DIVOOX_LECTURAS_POR_TRABAJO) {
      return false;
    }
    List<PersistableBundle> esperaban = new ArrayList<>();
    for (int i = 0; i < cuantas; i++) {
      PersistableBundle una = antes.getPersistableBundle(String.valueOf(i));
      if (una != null) {
        esperaban.add(una);
      }
    }
    List<PersistableBundle> juntas = divooxJuntar(esperaban, data, DIVOOX_LECTURAS_POR_TRABAJO);
    PersistableBundle extras = new PersistableBundle(antes);
    for (int i = 0; i < cuantas; i++) {
      extras.remove(String.valueOf(i));
    }
    extras.putInt("dataSize", juntas.size());
    for (int i = 0; i < juntas.size(); i++) {
      extras.putPersistableBundle(String.valueOf(i), juntas.get(i));
    }
    try {
      // Con el mismo número, Android reemplaza el trabajo de una vez. No se cancela antes: si el nuevo no
      // entra, el viejo sigue ahí con sus lecturas.
      return jobScheduler.schedule(createJobInfo(ultimo.getId(), ultimo.getService(), extras)) == JobScheduler.RESULT_SUCCESS;
    } catch (RuntimeException e) {
      Log.w(TAG, "${MARCA_SERVICIO}: no se pudo juntar", e);
      return false;
    }
  }

  private static int getJobLimit() {`,
  },
  {
    ancla: `    List<JobInfo> pendingJobs = jobScheduler.getAllPendingJobs();
    if (pendingJobs == null) {`,
    nuevo: `    List<JobInfo> pendingJobs;
    try {
      pendingJobs = jobScheduler.getAllPendingJobs();
    } catch (RuntimeException e) {
      // ${MARCA_SERVICIO}: la lista no se pudo leer. La lectura se guarda igual, en su propio trabajo.
      Log.w(TAG, "${MARCA_SERVICIO}: no se pudo leer la lista de trabajos", e);
      try {
        jobScheduler.schedule(createJobInfo(context, task, divooxIdSinLista(), data));
      } catch (RuntimeException e2) {
        Log.e(TAG, "${MARCA_SERVICIO}: no se pudo guardar la lectura", e2);
      }
      return;
    }
    if (pendingJobs == null) {`,
  },
  {
    ancla: `    JobInfo newestJob = null;

    for (JobInfo jobInfo : pendingJobs) {`,
    nuevo: `    JobInfo newestJob = null;
    int divooxEsperando = 0;

    for (JobInfo jobInfo : pendingJobs) {`,
  },
  {
    ancla: `      if (isJobInfoRelatedToTask(jobInfo, task)) {
        if (newestJob == null`,
    nuevo: `      if (isJobInfoRelatedToTask(jobInfo, task)) {
        divooxEsperando++;
        if (newestJob == null`,
  },
  {
    ancla: `    // At Android's job limit? Merge into newest job for this task.`,
    nuevo: `    // ${MARCA_SERVICIO}: solo las lecturas de ubicación se juntan; los avisos van uno por uno.
    if (newestJob != null && data != null && divooxEsperando >= DIVOOX_JUNTAR_DESDE
      && task.getConsumer() != null && "location".equals(task.getConsumer().taskType())
      && divooxJuntarEn(jobScheduler, newestJob, data, divooxEsperando >= DIVOOX_TRABAJOS_MAX)) {
      return;
    }

    // At Android's job limit? Merge into newest job for this task.`,
  },
  {
    ancla: `        jobScheduler.schedule(mergedJobInfo);
      } catch (IllegalStateException e) {`,
    nuevo: `        jobScheduler.schedule(mergedJobInfo);
      } catch (RuntimeException e) { // ${MARCA_SERVICIO}`,
  },
  {
    ancla: `      jobScheduler.schedule(jobInfo);
    } catch (IllegalStateException e) {`,
    nuevo: `      jobScheduler.schedule(jobInfo);
    } catch (RuntimeException e) { // ${MARCA_SERVICIO}`,
  },
];

const CAMBIOS_TAREAS = [
  {
    ancla: `    mContextRef = new WeakReference<>(context);`,
    nuevo: `    // ${MARCA_SERVICIO}: el contexto de la app, que no muere con la pantalla (expo/expo#49498).
    Context divooxApp = context.getApplicationContext();
    mContextRef = new WeakReference<>(divooxApp != null ? divooxApp : context);`,
  },
  {
    ancla: `    List<String> appEvents = sEvents.get(appScopeKey);

    Log.i(TAG, "Finished task '" + taskName + "' with eventId '" + eventId + "'.");

    if (appEvents != null) {
      appEvents.remove(eventId);

      if (appEvents.isEmpty()) {
        sEvents.remove(appScopeKey);
        maybeFinishHeadlessTask(appScopeKey);

        // Invalidate app record but after 2 seconds delay so we can still take batched events.
        Handler handler = new Handler();
        handler.postDelayed(() -> {
          if (!sEvents.containsKey(appScopeKey)) {
            invalidateAppRecord(appScopeKey);
          }
        }, 2000);
      }
    }
`,
    nuevo: `    Log.i(TAG, "Finished task '" + taskName + "' with eventId '" + eventId + "'.");

    // ${MARCA_SERVICIO}: esto corre en otro hilo que executeTask (expo/expo#48684).
    boolean divooxVacia = false;
    synchronized (sEvents) {
      List<String> appEvents = sEvents.get(appScopeKey);
      if (appEvents != null) {
        appEvents.remove(eventId);
        if (appEvents.isEmpty()) {
          sEvents.remove(appScopeKey);
          divooxVacia = true;
        }
      }
    }

    if (divooxVacia) {
      maybeFinishHeadlessTask(appScopeKey);

      // Invalidate app record but after 2 seconds delay so we can still take batched events.
      Handler handler = new Handler();
      handler.postDelayed(() -> {
        boolean sigueVacia;
        synchronized (sEvents) {
          sigueVacia = !sEvents.containsKey(appScopeKey);
        }
        if (sigueVacia) {
          invalidateAppRecord(appScopeKey);
        }
      }, 2000);
    }
`,
  },
  {
    ancla: `    boolean isFirstEvent = sEvents.get(appScopeKey) == null;
    final List<String> appEvents;
    if (isFirstEvent) {
      appEvents = new ArrayList<>();
      appEvents.add(eventId);
      sEvents.put(appScopeKey, appEvents);
    } else {
      appEvents = sEvents.get(appScopeKey);
      appEvents.add(eventId);
    }
`,
    nuevo: `    // ${MARCA_SERVICIO}: mirar y anotar de una sola vez; entre las dos, la lista podía desaparecer.
    boolean isFirstEvent;
    synchronized (sEvents) {
      List<String> appEvents = sEvents.get(appScopeKey);
      isFirstEvent = appEvents == null;
      if (isFirstEvent) {
        appEvents = new ArrayList<>();
        sEvents.put(appScopeKey, appEvents);
      }
      appEvents.add(eventId);
    }
`,
  },
  {
    ancla: `    getAppLoader().loadApp(mContextRef.get(),`,
    nuevo: `    // ${MARCA_SERVICIO}: sin cargador, la lectura queda en la fila y corre al abrirse la app (expo/expo#54355).
    HeadlessAppLoader divooxCargador = getAppLoader();
    if (divooxCargador == null) {
      Log.w(TAG, "${MARCA_SERVICIO}: sin cargador; la tarea queda en la fila");
      return;
    }
    divooxCargador.loadApp(mContextRef.get(),`,
  },
  {
    ancla: `        if (!success) {
          sEvents.remove(appScopeKey);`,
    nuevo: `        if (!success) {
          synchronized (sEvents) { // ${MARCA_SERVICIO}
            sEvents.remove(appScopeKey);
          }`,
  },
];

/** Cada archivo con sus cambios. */
const ARCHIVOS_SERVICIO = [
  ['expo-location', RUTA_SERVICIO, CAMBIOS_SERVICIO],
  ['expo-location', RUTA_CONSUMIDOR, CAMBIOS_CONSUMIDOR],
  ['expo-task-manager', RUTA_TRABAJOS, CAMBIOS_TRABAJOS],
  ['expo-task-manager', RUTA_TAREAS, CAMBIOS_TAREAS],
];

/** Aplica el parche (después del de rastreo). Devuelve las carpetas tocadas. Lanza si no se puede. */
function aplicarParcheServicio(raiz) {
  const tocadas = new Set();
  for (const [libreria, ruta, cambios] of ARCHIVOS_SERVICIO) {
    const carpetas = ['node_modules', 'apps/repartidor/node_modules']
      .map((c) => path.join(raiz, c, libreria))
      .filter((c) => fs.existsSync(path.join(c, ruta)));
    if (!carpetas.length)
      throw new Error(`${MARCA_SERVICIO}: no se encontró ${libreria} (${ruta}) en ${raiz}`);
    for (const c of carpetas)
      if (aplicarA(path.join(c, ruta), cambios, MARCA_SERVICIO, libreria)) tocadas.add(c);
  }
  return [...tocadas];
}

/** Lanza si Driver usaría la copia ya compilada de Expo: el parche no entraría en el APK. */
function exigirDesdeElCodigo(paquete) {
  const lista = paquete?.expo?.autolinking?.android?.buildFromSource ?? [];
  for (const l of ['expo-location', 'expo-task-manager'])
    if (!lista.includes(l))
      throw new Error(`${MARCA_SERVICIO}: falta ${l} en expo.autolinking.android.buildFromSource`);
}

module.exports = {
  MARCA_SERVICIO,
  PREFS_ESTADO,
  RUTA_SERVICIO,
  RUTA_CONSUMIDOR,
  RUTA_TRABAJOS,
  RUTA_TAREAS,
  ARCHIVOS_SERVICIO,
  aplicarParcheServicio,
  exigirDesdeElCodigo,
};
