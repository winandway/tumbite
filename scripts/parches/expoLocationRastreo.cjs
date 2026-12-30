// C-RASTREO-NO-SE-APAGA (15 dic 2026, orden de Richard: «vamos a cumplir las leyes de Google») —
// todos los países · Driver Android.
//
// Parche propio a expo-location (licencia MIT) para que el servicio de ubicación de Driver sea SIEMPRE
// de primer plano, con su notificación fija, también cuando Android lo levanta con la app detrás:
//
//  1. LocationTaskConsumer.maybeStartForegroundService: la librería solo arrancaba el servicio con la
//     app delante («Foreground location task cannot be started while the app is in the background!»).
//     Con el permiso «Permitir todo el tiempo» (ACCESS_BACKGROUND_LOCATION) Android sí deja crear el
//     servicio de ubicación desde atrás (Android 14: «unless you've been granted the
//     ACCESS_BACKGROUND_LOCATION»): ahora lo intenta, y si Android se niega (Android 12 sin la
//     exención de batería) lo anota y sigue, sin cerrar la app. Guarda además los textos de la
//     notificación para poder volver a ponerla sola.
//  2. LocationTaskService.onStartCommand: cuando Android vuelve a crear el servicio tras matarlo
//     (START_REDELIVER_INTENT), se pone en primer plano EN EL ACTO con la notificación guardada y
//     vuelve a registrar la tarea (expo-task-manager), en vez de quedar mudo sin notificación.
//
// Lo aplican el `postinstall` de la raíz y el plugin `plugins/rastreo-fondo-android.js` al compilar
// (así nunca se compila sin él). Es idempotente; si la librería cambia y un ancla ya no existe, FALLA
// en voz alta: nunca se compila Driver sin el parche (prueba candado rastreoNoSeApaga.test.ts).
const fs = require('node:fs');
const path = require('node:path');

const MARCA = 'DIVOOX-RASTREO-FONDO';
const PREFS = 'divoox.rastreo';

const RUTA_CONSUMER =
  'android/src/main/java/expo/modules/location/taskConsumers/LocationTaskConsumer.kt';
const RUTA_SERVICE = 'android/src/main/java/expo/modules/location/services/LocationTaskService.kt';

/** Cada cambio: el texto original exacto (ancla) y su reemplazo. */
const CAMBIOS_CONSUMER = [
  {
    ancla: `    if (!AppForegroundedSingleton.isForegrounded) {
      Log.w(TAG, "Foreground location task cannot be started while the app is in the background!")
      return
    }`,
    nuevo: `    // ${MARCA}: con «Permitir todo el tiempo» el servicio también se levanta con la app detrás.
    if (!AppForegroundedSingleton.isForegrounded && !divooxPuedeDesdeFondo()) {
      Log.w(TAG, "Foreground location task cannot be started while the app is in the background!")
      return
    }`,
  },
  {
    ancla: `      serviceIntent.putExtras(extras)
      context.startForegroundService(serviceIntent)`,
    nuevo: `      serviceIntent.putExtras(extras)
      // ${MARCA}: los textos de la notificación quedan guardados para que el servicio vuelva solo.
      context.getSharedPreferences("${PREFS}", Context.MODE_PRIVATE).edit()
        .putString("appId", task.appScopeKey)
        .putString("taskName", task.name)
        .putString("notificationTitle", serviceOptions.getString("notificationTitle"))
        .putString("notificationBody", serviceOptions.getString("notificationBody"))
        .putString("notificationColor", serviceOptions.getString("notificationColor"))
        .apply()
      try {
        context.startForegroundService(serviceIntent)
      } catch (e: Exception) {
        // Android 12+ sin una excepción vigente (p. ej. sin la exención de batería): no se cierra la
        // app; el pulso, el encendido o el aviso del servidor lo vuelven a intentar.
        Log.w(TAG, "${MARCA}: Android no dejó levantar el servicio desde atrás", e)
        return
      }`,
  },
  {
    ancla: `  private fun stopForegroundService() {
    mService?.stop()
  }`,
    nuevo: `  private fun stopForegroundService() {
    mService?.stop()
    // ${MARCA}: desconectado = nada que revivir.
    context?.getSharedPreferences("${PREFS}", Context.MODE_PRIVATE)?.edit()?.clear()?.apply()
  }

  // ${MARCA}: Android 10+ exige ACCESS_BACKGROUND_LOCATION para usar la ubicación desde atrás.
  private fun divooxPuedeDesdeFondo(): Boolean {
    val ctx = context ?: return false
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true
    return ctx.checkSelfPermission(android.Manifest.permission.ACCESS_BACKGROUND_LOCATION) ==
      android.content.pm.PackageManager.PERMISSION_GRANTED
  }`,
  },
];

const CAMBIOS_SERVICE = [
  {
    ancla: `      mKillService = extras.getBoolean("killService", false)
    }
    return START_REDELIVER_INTENT
  }`,
    nuevo: `      mKillService = extras.getBoolean("killService", false)
    }
    // ${MARCA}: Android lo volvió a crear (o lo levantó el pulso): primer plano en el acto, con la
    // notificación guardada, y la tarea de ubicación otra vez registrada en este proceso.
    divooxVolverAPrimerPlano()
    divooxRestaurarTareas()
    return START_REDELIVER_INTENT
  }

  private var mEnPrimerPlano = false

  private fun divooxVolverAPrimerPlano() {
    if (mEnPrimerPlano) return
    val prefs = getSharedPreferences("${PREFS}", Context.MODE_PRIVATE)
    val titulo = prefs.getString("notificationTitle", null) ?: return
    if (!this::mParentContext.isInitialized) mParentContext = applicationContext
    if (mChannelId == null) mChannelId = prefs.getString("appId", null) + ":" + prefs.getString("taskName", null)
    val opciones = Bundle()
    opciones.putString("notificationTitle", titulo)
    opciones.putString("notificationBody", prefs.getString("notificationBody", null))
    opciones.putString("notificationColor", prefs.getString("notificationColor", null))
    try {
      startForeground(opciones)
    } catch (e: Exception) {
      // Sin permiso para el primer plano desde atrás: se para limpio (nunca un servicio mudo).
      android.util.Log.w("expo-location", "${MARCA}: Android no dejó volver a primer plano", e)
      stopSelf()
    }
  }

  private fun divooxRestaurarTareas() {
    try {
      Class.forName("expo.modules.taskManager.TaskService")
        .getConstructor(Context::class.java)
        .newInstance(applicationContext)
    } catch (e: Exception) {
      android.util.Log.w("expo-location", "${MARCA}: no se pudieron restaurar las tareas", e)
    }
  }`,
  },
  {
    ancla: `  fun stop() {
    stopForeground(true)
    stopSelf()
  }`,
    nuevo: `  fun stop() {
    mEnPrimerPlano = false
    stopForeground(true)
    stopSelf()
  }`,
  },
  {
    ancla: `    val notification = buildServiceNotification(serviceOptions)
    startForeground(mServiceId, notification)
  }`,
    nuevo: `    val notification = buildServiceNotification(serviceOptions)
    // ${MARCA}: Android 14 exige el tipo «location» al pasar a primer plano.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(mServiceId, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
    } else {
      startForeground(mServiceId, notification)
    }
    mEnPrimerPlano = true
  }`,
  },
];

/** Aplica unos cambios a un archivo de una librería (la usan también los demás parches). */
function aplicarA(archivo, cambios, marca = MARCA, libreria = 'expo-location') {
  const original = fs.readFileSync(archivo, 'utf8');
  if (original.includes(marca)) {
    // Ya parchado: se comprueba que estén TODOS los cambios (un parche a medias no vale).
    const faltan = cambios.filter((c) => !original.includes(c.nuevo));
    if (faltan.length)
      throw new Error(`${path.basename(archivo)}: el parche ${marca} está incompleto`);
    return false;
  }
  let texto = original;
  for (const c of cambios) {
    if (!texto.includes(c.ancla))
      throw new Error(
        `${path.basename(archivo)}: no se encontró el ancla del parche ${marca} (¿cambió ${libreria}?)`,
      );
    texto = texto.replace(c.ancla, () => c.nuevo);
  }
  fs.writeFileSync(archivo, texto);
  return true;
}

/** La carpeta de expo-location que usa Driver (la del monorepo, o la de la app si tuviera otra). */
function carpetasExpoLocation(raiz) {
  const candidatas = [
    path.join(raiz, 'node_modules/expo-location'),
    path.join(raiz, 'apps/repartidor/node_modules/expo-location'),
  ];
  return candidatas.filter((c) => fs.existsSync(path.join(c, RUTA_CONSUMER)));
}

/** Aplica el parche. Devuelve las carpetas tocadas. Lanza si no se puede aplicar. */
function aplicarParche(raiz) {
  const carpetas = carpetasExpoLocation(raiz);
  if (!carpetas.length) throw new Error(`${MARCA}: no se encontró expo-location en ${raiz}`);
  const tocadas = [];
  for (const c of carpetas) {
    const a = aplicarA(path.join(c, RUTA_CONSUMER), CAMBIOS_CONSUMER);
    const b = aplicarA(path.join(c, RUTA_SERVICE), CAMBIOS_SERVICE);
    if (a || b) tocadas.push(c);
  }
  return tocadas;
}

module.exports = {
  MARCA,
  PREFS,
  RUTA_CONSUMER,
  RUTA_SERVICE,
  CAMBIOS_CONSUMER,
  CAMBIOS_SERVICE,
  aplicarParche,
  aplicarA,
  carpetasExpoLocation,
};
