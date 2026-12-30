// C-RASTREO-NO-SE-APAGA (15 dic 2026, orden de Richard: «vamos a cumplir las leyes de Google, lo que
// pida») — todos los países · Driver Android. Como Traccar Client (Apache 2.0) y lo que el mercado
// llama imprescindible (startOnBoot, heartbeat): el rastreo del conductor en línea vuelve SOLO.
//
//  - Parche de expo-location (scripts/parches/expoLocationRastreo.cjs): se aplica también aquí, al
//    compilar, para que ninguna compilación salga sin él.
//  - Pulso cada 15 minutos (WorkManager, el mínimo que permite Android): si el conductor sigue en
//    línea (la tarea de ubicación sigue registrada), vuelve a levantar el servicio con su notificación.
//  - Al encender el teléfono y al actualizar la app (BOOT_COMPLETED, MY_PACKAGE_REPLACED y el encendido
//    rápido de algunas marcas): lo mismo, si estaba en línea. Son excepciones de Android 12 para
//    arrancar un servicio en primer plano desde atrás.
//  - Nunca levanta a un conductor desconectado: al desconectarse, la app borra la tarea y el pulso no
//    encuentra nada que levantar.
const path = require('node:path');
const fs = require('node:fs');
const {
  withAndroidManifest,
  withMainApplication,
  withAppBuildGradle,
  withDangerousMod,
  AndroidConfig,
} = require('expo/config-plugins');
const { aplicarParche } = require('../scripts/parches/expoLocationRastreo.cjs');
const {
  aplicarParcheServicio,
  exigirDesdeElCodigo,
} = require('../scripts/parches/expoServicioNoTumba.cjs');
const { aplicarParcheRevive } = require('../scripts/parches/expoServicioRevive.cjs');

const TAREA = 'tumbite-ubicacion-fondo';
const PREFS = 'divoox.rastreo';
const RECEPTOR = '.rastreo.ArranqueRastreoReceiver';
const ACCIONES_ARRANQUE = [
  'android.intent.action.BOOT_COMPLETED',
  'android.intent.action.MY_PACKAGE_REPLACED',
  'android.intent.action.QUICKBOOT_POWERON',
  'com.htc.intent.action.QUICKBOOT_POWERON',
];
const PERMISOS = [
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.ACCESS_BACKGROUND_LOCATION',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_LOCATION',
  'android.permission.WAKE_LOCK',
];
const WORK = 'androidx.work:work-runtime:2.10.0';

/** Los tres archivos Kotlin, en el paquete de la app. */
function fuentesKotlin(paquete) {
  const p = `${paquete}.rastreo`;
  return {
    'RastreoRevivir.kt': `package ${p}

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

/** C-RASTREO-NO-SE-APAGA: vuelve a levantar el rastreo del conductor en línea, sin abrir la app. */
object RastreoRevivir {
  private const val TAG = "DivooxRastreo"
  const val TAREA = "${TAREA}"
  const val PULSO = "divoox-pulso-rastreo"

  /** En línea = la tarea de ubicación sigue registrada (al desconectarse, la app la borra). */
  fun enLinea(ctx: Context): Boolean {
    val prefs = ctx.getSharedPreferences("TaskManagerModule", Context.MODE_PRIVATE)
    return prefs.all.values.any { (it as? String)?.contains("\\"" + TAREA + "\\"") == true }
  }

  fun permisoFondo(ctx: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
      ctx.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED

  /**
   * C-MOTOR-UNICO: con el motor nativo en marcha no hay tarea de ubicación registrada, así que el pulso le
   * pregunta a él. true = manda el nativo (y, si estaba caído, se pidió levantarlo). Nunca lanza.
   */
  private fun revisarNativo(ctx: Context): Boolean = try {
    val vigia = Class.forName("com.divoox.rastreo.Vigia")
    vigia.getMethod("alPulso", Context::class.java).invoke(vigia.getField("INSTANCE").get(null), ctx) == true
  } catch (e: Exception) {
    Log.w(TAG, "no se pudo preguntar al motor nativo", e)
    false
  }

  fun revivir(ctx: Context, motivo: String) {
    val app = ctx.applicationContext
    if (revisarNativo(app)) return
    if (!enLinea(app)) return
    Log.i(TAG, "revivir: " + motivo)
    // 1) La tarea otra vez registrada en este proceso (si murió): pide las lecturas de nuevo.
    try {
      Class.forName("expo.modules.taskManager.TaskService")
        .getConstructor(Context::class.java)
        .newInstance(app)
    } catch (e: Exception) {
      Log.w(TAG, "no se pudo restaurar la tarea", e)
    }
    // 2) El servicio en primer plano con su notificación (solo con «Permitir todo el tiempo»:
    // sin él Android 14 no deja y el servicio quedaría mudo).
    val prefs = app.getSharedPreferences("${PREFS}", Context.MODE_PRIVATE)
    val appId = prefs.getString("appId", null) ?: return
    if (!permisoFondo(app)) return
    // C-SERVICIO-REVIVE: mira si vive de verdad, no toca uno vivo y lo levanta conectado a su tarea.
    val respuesta = levantar(app, motivo)
    Log.i(TAG, "revivir: " + respuesta)
    if (respuesta != null && respuesta != "sin_tarea") return
    // Sin la tarea a mano (no se pudo restaurar): el servicio la vuelve a registrar al nacer.
    try {
      val intent = Intent(app, Class.forName("expo.modules.location.services.LocationTaskService"))
      intent.putExtra("appId", appId)
      intent.putExtra("taskName", prefs.getString("taskName", TAREA))
      intent.putExtra("killService", false)
      app.startForegroundService(intent)
    } catch (e: Exception) {
      // Android 12+ sin una excepción vigente: el siguiente pulso o el aviso del servidor lo intentan.
      Log.w(TAG, "Android no dejó levantar el servicio desde atrás", e)
    }
  }

  /**
   * C-SERVICIO-REVIVE: ¿quedó en primer plano DE VERDAD? Espera hasta cinco segundos (nunca en el hilo de
   * la pantalla). Si no, el servicio deja anotada la causa y esto devuelve false. Nunca lanza.
   */
  fun quedoEnPrimerPlano(ctx: Context, desde: Long): Boolean {
    val app = ctx.applicationContext
    if (!enLinea(app)) return true
    return try {
      val servicio = Class.forName("expo.modules.location.services.LocationTaskService")
      val mirar = servicio.getMethod("divooxEnPrimerPlano", Context::class.java)
      // Sin «Permitir todo el tiempo» no se pidió nada: no hay a quién esperar.
      val pedido = permisoFondo(app)
      var vueltas = 0
      while (pedido && mirar.invoke(null, app) != true && vueltas < 20) {
        Thread.sleep(250)
        vueltas++
      }
      val causa = servicio
        .getMethod("divooxComprobar", Context::class.java, java.lang.Long.TYPE)
        .invoke(null, app, desde) as? String
      if (causa != null) Log.w(TAG, "sin primer plano: " + causa)
      // Le falta un permiso, no es un servicio caído: queda dicho y no cuenta como fallo.
      causa == null || !pedido
    } catch (e: Exception) {
      Log.w(TAG, "no se pudo comprobar el servicio", e)
      false
    }
  }

  /** Lo que contestó el servicio; null si no se pudo preguntar. Nunca lanza. */
  private fun levantar(ctx: Context, causa: String): String? = try {
    Class.forName("expo.modules.location.services.LocationTaskService")
      .getMethod("divooxLevantar", Context::class.java, String::class.java)
      .invoke(null, ctx, causa) as? String
  } catch (e: Exception) {
    Log.w(TAG, "no se pudo preguntar por el servicio", e)
    null
  }

  /** El pulso cada 15 minutos (el mínimo de Android). KEEP: no se reinicia el reloj en cada arranque. */
  fun programarPulso(ctx: Context) {
    try {
      val pedido = PeriodicWorkRequestBuilder<PulsoRastreoWorker>(15, TimeUnit.MINUTES).build()
      WorkManager.getInstance(ctx.applicationContext)
        .enqueueUniquePeriodicWork(PULSO, ExistingPeriodicWorkPolicy.KEEP, pedido)
    } catch (e: Exception) {
      Log.w(TAG, "no se pudo programar el pulso", e)
    }
  }
}
`,
    'PulsoRastreoWorker.kt': `package ${p}

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/** C-RASTREO-NO-SE-APAGA: cada 15 minutos, si el conductor sigue en línea, el rastreo se levanta. */
class PulsoRastreoWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
  override fun doWork(): Result {
    val desde = System.currentTimeMillis()
    RastreoRevivir.revivir(applicationContext, "pulso")
    // C-SERVICIO-REVIVE: «éxito» solo con el servicio en primer plano. Un trabajo periódico que falla
    // sigue corriendo a su hora: el próximo pulso lo vuelve a intentar.
    return if (RastreoRevivir.quedoEnPrimerPlano(applicationContext, desde)) Result.success() else Result.failure()
  }
}
`,
    'ArranqueRastreoReceiver.kt': `package ${p}

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** C-RASTREO-NO-SE-APAGA: al encender el teléfono o actualizar la app, si estaba en línea, vuelve. */
class ArranqueRastreoReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    RastreoRevivir.programarPulso(context)
    val app = context.applicationContext
    val desde = System.currentTimeMillis()
    val pendiente = goAsync()
    RastreoRevivir.revivir(context, "encendido")
    // Se comprueba en otro hilo: el servicio nace en este.
    Thread {
      try {
        RastreoRevivir.quedoEnPrimerPlano(app, desde)
      } finally {
        pendiente.finish()
      }
    }.start()
  }
}
`,
  };
}

/** Manifiesto: permisos y el receptor de arranque (una sola vez). */
function conManifiesto(manifiesto) {
  for (const p of PERMISOS) AndroidConfig.Permissions.ensurePermission(manifiesto, p);
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifiesto);
  const receptores = (app.receiver ?? []).filter((r) => r?.$?.['android:name'] !== RECEPTOR);
  receptores.push({
    $: { 'android:name': RECEPTOR, 'android:exported': 'true', 'android:enabled': 'true' },
    'intent-filter': [
      {
        action: ACCIONES_ARRANQUE.map((a) => ({ $: { 'android:name': a } })),
      },
    ],
  });
  app.receiver = receptores;
  return manifiesto;
}

/** MainApplication: programa el pulso al arrancar el proceso. */
function conPulsoAlArrancar(fuente, paquete) {
  const linea = `${paquete}.rastreo.RastreoRevivir.programarPulso(this)`;
  if (fuente.includes(linea)) return fuente;
  const ancla = /super\.onCreate\(\)\s*\n/;
  if (!ancla.test(fuente))
    throw new Error('rastreo-fondo-android: no se encontró super.onCreate() en MainApplication');
  return fuente.replace(ancla, (m) => `${m}    // C-RASTREO-NO-SE-APAGA\n    ${linea}\n`);
}

function conWorkManager(gradle) {
  if (gradle.includes(WORK)) return gradle;
  return gradle.replace(
    /dependencies\s*\{/,
    (m) =>
      `${m}\n    // C-RASTREO-NO-SE-APAGA: el pulso de 15 minutos\n    implementation("${WORK}")`,
  );
}

module.exports = function rastreoFondoAndroid(config) {
  const paquete = config.android?.package;
  if (!paquete) throw new Error('rastreo-fondo-android: falta android.package');
  config = withAndroidManifest(config, (c) => {
    c.modResults = conManifiesto(c.modResults);
    return c;
  });
  config = withMainApplication(config, (c) => {
    c.modResults.contents = conPulsoAlArrancar(c.modResults.contents, paquete);
    return c;
  });
  config = withAppBuildGradle(config, (c) => {
    c.modResults.contents = conWorkManager(c.modResults.contents);
    return c;
  });
  return withDangerousMod(config, [
    'android',
    (c) => {
      // El parche de la librería, aquí también: ninguna compilación sale sin él.
      const raiz = path.resolve(c.modRequest.projectRoot, '../..');
      aplicarParche(raiz);
      // C-SERVICIO-NO-TUMBA: encima del anterior, y solo vale si las dos librerías se compilan aquí.
      exigirDesdeElCodigo(
        JSON.parse(fs.readFileSync(path.join(c.modRequest.projectRoot, 'package.json'), 'utf8')),
      );
      aplicarParcheServicio(raiz);
      // C-SERVICIO-REVIVE: el tercero, encima de los dos.
      aplicarParcheRevive(raiz);
      const carpeta = path.join(
        c.modRequest.platformProjectRoot,
        'app/src/main/java',
        ...paquete.split('.'),
        'rastreo',
      );
      fs.mkdirSync(carpeta, { recursive: true });
      for (const [nombre, texto] of Object.entries(fuentesKotlin(paquete)))
        fs.writeFileSync(path.join(carpeta, nombre), texto);
      return c;
    },
  ]);
};
module.exports.conManifiesto = conManifiesto;
module.exports.conPulsoAlArrancar = conPulsoAlArrancar;
module.exports.conWorkManager = conWorkManager;
module.exports.fuentesKotlin = fuentesKotlin;
module.exports.ACCIONES_ARRANQUE = ACCIONES_ARRANQUE;
module.exports.PERMISOS = PERMISOS;
