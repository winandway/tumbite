import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-RASTREO-NATIVO (28 dic 2026; todos los países · Driver Android). Prueba 2 del plano: el manifiesto
 * del módulo nativo de rastreo y lo que el esqueleto promete. Se lee el texto: la nube no compila Android.
 *
 * Falla si el servicio pierde el tipo `location` o `stopWithTask="false"`, si falta el receptor de
 * arranque, si aparece un permiso que el paquete de la tienda no tiene, si entra una alarma exacta o el
 * cuadro directo de exención de batería, o si algún camino de Driver enciende el motor nuevo.
 */
const raiz = join(__dirname, '../../..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const MODULO = 'packages/rastreo-nativo';
const KOTLIN = `${MODULO}/android/src/main/java/com/divoox/rastreo`;
const manifiesto = leer(`${MODULO}/android/src/main/AndroidManifest.xml`).replace(
  /<!--[\s\S]*?-->/g,
  '',
);
const kotlin = Object.fromEntries(
  readdirSync(join(raiz, KOTLIN))
    .filter((f) => f.endsWith('.kt'))
    .map((f) => [f.replace('.kt', ''), leer(`${KOTLIN}/${f}`)]),
);
/** El código sin comentarios: una palabra prohibida puede nombrarse al explicar por qué no va. */
const sinComentarios = (t: string) =>
  t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const codigo = Object.values(kotlin).map(sinComentarios).join('\n');

/** La etiqueta entera de un componente del manifiesto, con sus hijos. */
function etiqueta(tipo: 'service' | 'receiver', clase: string): string {
  const patron =
    tipo === 'service'
      ? /<service\b[^>]*(?:\/>|>[\s\S]*?<\/service>)/g
      : /<receiver\b[^>]*(?:\/>|>[\s\S]*?<\/receiver>)/g;
  const todas = manifiesto.match(patron) ?? [];
  return todas.find((t) => t.includes(`android:name="com.divoox.rastreo.${clase}"`)) ?? '';
}

/**
 * Los permisos que YA trae el paquete de Driver en la tienda (leído del binario publicado, dic 2026).
 * El módulo no declara ninguno; si un día declara uno, tiene que ser de estos. Agregar una línea aquí
 * es cambiar la declaración ante Google Play: no va sin el APTO del auditor de tiendas.
 */
const PERMISOS_DE_LA_TIENDA = [
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_BACKGROUND_LOCATION',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_LOCATION',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK',
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
];

/**
 * Lista CERRADA de lo que el módulo puede traer. Los manifiestos de la librería de ubicación de Google
 * (y de las tres que arrastra: base, basement y tasks) se leyeron en la caché de Gradle el 28 dic 2026:
 * ninguno declara permisos. OkHttp es un .jar: no tiene manifiesto. Una línea nueva aquí exige leer el
 * manifiesto de esa librería antes.
 */
const DEPENDENCIAS_PERMITIDAS = [
  'androidx.core:core-ktx:1.13.1',
  'com.google.android.gms:play-services-location:21.0.1',
  'com.squareup.okhttp3:okhttp:4.9.2',
];

describe('C-RASTREO-NATIVO: el manifiesto del módulo', () => {
  const servicio = etiqueta('service', 'ServicioRastreo');
  const receptor = etiqueta('receiver', 'ArranqueReceiver');

  it('el servicio es de tipo ubicación', () => {
    expect(servicio).toContain('android:foregroundServiceType="location"');
  });

  it('quitar Driver de las recientes no detiene el servicio', () => {
    expect(servicio).toContain('android:stopWithTask="false"');
  });

  it('el servicio no se ofrece a otras apps', () => {
    expect(servicio).toContain('android:exported="false"');
  });

  it('el receptor de arranque está, y oye el encendido y la actualización de la app', () => {
    expect(receptor).not.toBe('');
    expect(receptor).toContain('android:enabled="true"');
    expect(receptor).toContain('android.intent.action.BOOT_COMPLETED');
    expect(receptor).toContain('android.intent.action.MY_PACKAGE_REPLACED');
    // Las acciones que el receptor atiende en Kotlin son las que el manifiesto le entrega.
    for (const accion of ['ACTION_BOOT_COMPLETED', 'ACTION_MY_PACKAGE_REPLACED']) {
      expect(kotlin.ArranqueReceiver).toContain(`Intent.${accion}`);
    }
  });

  it('no aparece ningún permiso nuevo', () => {
    const declarados = [...manifiesto.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map(
      (m) => m[1],
    );
    expect(declarados.filter((p) => !PERMISOS_DE_LA_TIENDA.includes(p!))).toEqual([]);
    // Hoy, además, no declara ninguno: los pone la app.
    expect(declarados).toEqual([]);
    expect(manifiesto).not.toMatch(/uses-permission-sdk-\d+/);
  });

  it('sin permiso de alarmas exactas y sin el cuadro directo de exención de batería', () => {
    const todo = `${manifiesto}\n${codigo}`;
    for (const prohibido of [
      'SCHEDULE_EXACT_ALARM',
      'USE_EXACT_ALARM',
      'setAlarmClock',
      'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
      'SYSTEM_ALERT_WINDOW',
    ]) {
      expect(todo, prohibido).not.toContain(prohibido);
    }
  });

  it('la alarma del vigilante es inexacta, va atrapada, se mide y nunca revive a quien se desconectó', () => {
    const vigia = sinComentarios(kotlin.Vigia!);
    // Solo el vigilante programa alarmas.
    for (const [pieza, texto] of Object.entries(kotlin)) {
      if (pieza !== 'Vigia')
        expect(sinComentarios(texto), pieza).not.toMatch(/AlarmManager|setExact/);
    }
    // El camino exacto existe, apagado, y solo si Android ya lo permite sin permiso nuevo.
    expect(vigia).toContain('const val ALARMA_EXACTA = false');
    expect(vigia.match(/setExact\w*\(/g)).toHaveLength(1);
    expect(vigia).toMatch(
      /val exacta = ALARMA_EXACTA && Build\.VERSION\.SDK_INT >= Build\.VERSION_CODES\.S && alarmas\.canScheduleExactAlarms\(\)/,
    );
    expect(vigia).toContain('alarmas.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP');
    expect(vigia).toContain('const val ESPERA_MS = 10_000L');
    const desde = vigia.indexOf('private fun programarAlarma(');
    const programar = vigia.slice(desde, vigia.indexOf('\n  }\n', desde));
    // Primero: ¿sigue en línea? Si lo paró el conductor, nada.
    expect(programar).toMatch(/\{\s*if \(!Sesion\.debeRastrear\(ctx\)\) return\s*try \{/);
    expect(programar).toContain('catch (e: RuntimeException)');
    expect(programar).toContain('Bitacora.ALARMA_PROGRAMADA');
    expect(programar).toContain('Bitacora.anotar(Bitacora.ALARMA_NEGADA');
    // Al dispararse deja su línea en los tres casos y solo levanta si sigue en línea y el servicio cayó.
    const d2 = vigia.indexOf('fun alDispararse(');
    const disparo = vigia.slice(d2, vigia.indexOf('\n  }\n', d2));
    expect(disparo.match(/Bitacora\.anotar\(Bitacora\.ALARMA_DISPARADA/g)).toHaveLength(3);
    expect(disparo.indexOf('if (!Sesion.debeRastrear(ctx))')).toBeLessThan(
      disparo.indexOf('ServicioRastreo.arrancar(ctx, "alarma")'),
    );
    // Un solo pedido pendiente: programar otra reemplaza la anterior; desconectarse la cancela.
    expect(vigia).toContain('PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE');
    expect(vigia).toMatch(/fun cancelar\(ctx: Context\) \{\s*try \{\s*alarmas\(ctx\)\.cancel\(/);
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    const detener = servicio.slice(servicio.indexOf('fun detener(ctx: Context, motivo: String)'));
    expect(detener.indexOf('Sesion.borrar(app, motivo)')).toBeLessThan(
      detener.indexOf('Vigia.cancelar(app)'),
    );
    // Se programa al quitar de recientes y al destruirse el servicio.
    const fin = servicio.slice(servicio.indexOf('override fun onDestroy()'));
    expect(fin.slice(0, fin.indexOf('\n  }\n'))).toContain('Vigia.alDestruirse(this)');
    // Su receptor no se ofrece a otras apps y nunca lanza.
    const receptor = etiqueta('receiver', 'RevivirReceiver');
    expect(receptor).toContain('android:exported="false"');
    expect(receptor).not.toContain('intent-filter');
    expect(sinComentarios(kotlin.RevivirReceiver!)).toContain('catch (e: RuntimeException)');
    // La marca de quién lo paró queda en disco y se quita al volver a conectarse.
    const sesion = sinComentarios(kotlin.Sesion!);
    expect(sesion).toContain('.clear().putString(PARADO_POR, motivo).apply()');
    expect(sesion).toContain('.remove(PARADO_POR).apply()');
  });

  it('las dependencias del módulo son una lista cerrada, y ya vienen en el paquete de Driver', () => {
    const gradle = sinComentarios(leer(`${MODULO}/android/build.gradle`));
    const deps = [...gradle.matchAll(/^\s*(?:implementation|api)\s+'([^']+)'/gm)].map((m) => m[1]);
    expect(deps).toEqual(DEPENDENCIAS_PERMITIDAS);
    // Las dos librerías que no son de AndroidX ya van en el paquete de Driver, en esas mismas versiones:
    // la de ubicación la trae expo-location y la de red, React Native. No entra ninguna librería nueva.
    expect(leer('node_modules/expo-location/android/build.gradle')).toContain(
      "'com.google.android.gms:play-services-location:21.0.1'",
    );
    expect(leer('node_modules/react-native/gradle/libs.versions.toml')).toContain(
      'okhttp = "4.9.2"',
    );
  });
});

describe('C-RASTREO-NATIVO: el servicio, por lectura', () => {
  const servicio = sinComentarios(kotlin.ServicioRastreo!);
  const cuerpo = (firma: string) => {
    const desde = servicio.indexOf(firma);
    expect(desde, firma).toBeGreaterThan(-1);
    const hasta = servicio.indexOf('\n  }\n', desde);
    return servicio.slice(desde, hasta);
  };

  it('pasa a primer plano al crearse y en cada arranque, y Android lo recrea si lo mata', () => {
    expect(cuerpo('override fun onCreate()')).toContain('ponerEnPrimerPlano(');
    const arranque = cuerpo('override fun onStartCommand(');
    expect(arranque).toContain('ponerEnPrimerPlano(');
    expect(arranque).toContain('return START_STICKY');
    // Primero el primer plano, después cualquier salida.
    expect(arranque.indexOf('ponerEnPrimerPlano(')).toBeLessThan(arranque.indexOf('return '));
    expect(cuerpo('private fun ponerEnPrimerPlano(')).toContain('FOREGROUND_SERVICE_TYPE_LOCATION');
  });

  it('nunca se apaga callado: un solo lugar lo para, y deja dicho por qué', () => {
    expect(servicio.match(/stopSelf\(/g)).toHaveLength(1);
    const apagar = cuerpo('private fun apagar(');
    expect(apagar).toContain('stopSelf()');
    expect(apagar).toContain('Bitacora.anotar(Bitacora.SERVICIO_APAGADO, motivo)');
    expect(apagar.indexOf('Bitacora.anotar(')).toBeLessThan(apagar.indexOf('stopSelf()'));
    // Nadie lo para desde fuera: eso no deja nota.
    expect(codigo).not.toContain('stopService(');
  });

  it('si Android no lo deja ir a primer plano, lo anota y avisa: no se rinde', () => {
    const primerPlano = cuerpo('private fun ponerEnPrimerPlano(');
    expect(primerPlano).toContain('Bitacora.anotar(Bitacora.PRIMER_PLANO_NEGADO');
    expect(primerPlano).toContain('Avisos.abreDriver(this)');
    expect(primerPlano).not.toContain('apagar(');
    expect(primerPlano).not.toContain('stopSelf');
  });

  it('quitada de las recientes: el servicio sigue', () => {
    const quitada = cuerpo('override fun onTaskRemoved(');
    expect(quitada).not.toContain('apagar(');
    expect(quitada).toContain('Vigia.alQuitarDeRecientes(');
  });
});

describe('C-RASTREO-NATIVO: están todas las piezas del plano y el puente dice lo mismo en los dos lados', () => {
  it('cada pieza tiene su archivo', () => {
    for (const pieza of [
      'ServicioRastreo',
      'FuenteUbicacion',
      'Cola',
      'Envio',
      'Latido',
      'Vigia',
      'ArranqueReceiver',
      'DespertarFcm',
      'Sesion',
      'Bitacora',
      'Puente',
      'PuenteModule',
      'Reglas',
      'Motor',
      'Cofre',
      'Tipos',
      'TransporteOkHttp',
      'ColaSqlite',
      'Fuente',
      'Avisos',
      'Candado',
      'Telefono',
      'RevivirReceiver',
    ]) {
      expect(kotlin[pieza], pieza).toContain('package com.divoox.rastreo');
    }
  });

  it('Expo carga el módulo que existe, con el nombre que pide JavaScript', () => {
    const config = JSON.parse(leer(`${MODULO}/expo-module.config.json`)) as {
      platforms: string[];
      android: { modules: string[] };
    };
    expect(config.platforms).toEqual(['android']);
    expect(config.android.modules).toEqual(['com.divoox.rastreo.PuenteModule']);
    expect(kotlin.PuenteModule).toContain('class PuenteModule : Module()');
    expect(kotlin.PuenteModule).toContain('Name("RastreoNativo")');
    expect(leer(`${MODULO}/index.ts`)).toContain(
      "requireOptionalNativeModule<RastreoNativo>('RastreoNativo')",
    );
  });

  it('las funciones del puente son las mismas en Kotlin y en el tipo de JavaScript', () => {
    const FUNCIONES = ['iniciar', 'detener', 'actualizarSesion', 'ponerViaje', 'estado'];
    // C-BITACORA-CORTES: tres lecturas del teléfono, que no pasan por `Puente` ni arrancan nada.
    const LECTURAS = ['telefono', 'aparato', 'ultimaMuerte'];
    const enKotlin = [...kotlin.PuenteModule!.matchAll(/Function\("(\w+)"\)/g)].map((m) => m[1]);
    expect(enKotlin).toEqual([...FUNCIONES, ...LECTURAS]);
    for (const f of LECTURAS) {
      const desde = kotlin.PuenteModule!.indexOf(`Function("${f}")`);
      const cuerpo = kotlin.PuenteModule!.slice(desde, kotlin.PuenteModule!.indexOf('}', desde));
      expect(cuerpo, f).toContain('Telefono.');
    }
    const tipo = leer(`${MODULO}/index.ts`);
    const enTs = [...tipo.slice(tipo.indexOf('type RastreoNativo = {')).matchAll(/^ {2}(\w+)\(/gm)]
      .map((m) => m[1])
      .filter((f) => f !== 'addListener');
    expect(enTs).toEqual([...FUNCIONES, ...LECTURAS]);
    for (const f of FUNCIONES) expect(kotlin.Puente, f).toContain(`fun ${f}(`);
  });

  it('el envío apunta a las mismas rutas que el servidor ya tiene', () => {
    const rutas = leer('apps/servidor/src/rutas/operacion.ts');
    for (const [nombre, ruta] of [
      ['RUTA_PUNTO', '/repartidor/ubicacion'],
      ['RUTA_LOTE', '/repartidor/ubicaciones'],
    ] as const) {
      expect(kotlin.Envio).toContain(`const val ${nombre} = "/datos${ruta}"`);
      expect(rutas).toContain(`'${ruta}'`);
    }
  });

  it('lleva el aviso de licencia de donde salió la estructura', () => {
    const aviso = leer(`${MODULO}/NOTICE`);
    expect(aviso).toContain('Traccar');
    expect(aviso).toContain('Apache');
  });
});

describe('C-RASTREO-NATIVO: el núcleo (cola, envío, relojes y latido)', () => {
  it('lo que decide (reglas, cola, envío, relojes) no usa nada de Android: se ejecuta en la Mac', () => {
    for (const pieza of ['Reglas', 'Tipos', 'Cola', 'Envio', 'Latido', 'Fuente']) {
      expect(kotlin[pieza], pieza).not.toMatch(
        /^import (android|androidx|com\.google|okhttp3|expo)\./m,
      );
    }
    // Y el guion las ejecuta: reglas y envío, con dobles.
    const guion = leer('scripts/rastreo-nativo/casos-kotlin.sh');
    expect(guion).toContain('com.divoox.rastreo.CasosReglas');
    expect(guion).toContain('com.divoox.rastreo.EnvioCasos');
  });

  it('cada lectura entra primero en la cola del disco; el servicio usa la de SQLite', () => {
    const envio = sinComentarios(kotlin.Envio!);
    expect(envio.indexOf('cola.agregar(l, datos.viajeId)')).toBeGreaterThan(-1);
    expect(envio.indexOf('cola.agregar(l, datos.viajeId)')).toBeLessThan(
      envio.indexOf('return vaciar(forzado = false)\n  }'),
    );
    expect(sinComentarios(kotlin.ServicioRastreo!)).toContain('cola = ColaSqlite(this)');
    expect(kotlin.ColaSqlite).toContain('SQLiteOpenHelper');
  });

  it('los topes de la cola salen de las reglas compartidas, no de la cola', () => {
    expect(sinComentarios(kotlin.Cola!)).toContain('Reglas.recorteDeCola(');
    expect(sinComentarios(kotlin.ColaSqlite!)).not.toMatch(/\b(500|2_?000|1_?800_?000)\b/);
  });

  it('nunca se rastrea a alguien desconectado: al parar se vacía la cola, esté o no el servicio', () => {
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    const detener = servicio.slice(servicio.indexOf('fun detener(ctx: Context, motivo: String)'));
    expect(detener).toContain('Sesion.borrar(app, motivo)');
    expect(detener).toContain('ColaSqlite(app).vaciar()');
    const terminar = servicio.slice(servicio.indexOf('private fun alTerminarSesion()'));
    expect(terminar.slice(0, terminar.indexOf('\n  }\n'))).toContain('envio?.olvidar()');
  });

  it('los dos relojes van a los tiempos de las reglas y el latido lleva su marca', () => {
    const latido = sinComentarios(kotlin.Latido!);
    expect(latido).toContain('cadaEnvioMs: Long = Reglas.RELOJ_ENVIO_MS');
    expect(latido).toContain('cadaVidaMs: Long = Reglas.RELOJ_VIDA_MS');
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    expect(servicio).toContain('nueva.unaFresca(Reglas.TOPE_LECTURA_FRESCA_MS)');
    expect(servicio).toContain('relojes.arrancar()');
    expect(sinComentarios(kotlin.Envio!)).toContain('.put("latido", true)');
    // El latido manda la edad que da la regla: nunca una hora puesta a mano.
    expect(sinComentarios(kotlin.Envio!)).toContain(
      'o.put("edadMs", Reglas.edadVerdadera(l.edadAlRecibirMs, l.recibidaEn, ahora))',
    );
  });

  it('el candado de energía vive en una sola pieza, siempre con tope, y se mide', () => {
    for (const [pieza, texto] of Object.entries(kotlin)) {
      const limpio = sinComentarios(texto);
      expect(limpio, pieza).not.toMatch(/AlarmManager\.RTC_WAKEUP|setRepeating\(/);
      if (pieza !== 'Candado') expect(limpio, pieza).not.toMatch(/WakeLock|\.acquire\(/);
    }
    const candado = sinComentarios(kotlin.Candado!);
    // Solo el parcial (procesador despierto, pantalla no) y sin el contador de Android.
    expect(candado).toContain('PowerManager.PARTIAL_WAKE_LOCK');
    expect(candado).not.toMatch(
      /FULL_WAKE_LOCK|SCREEN_(DIM|BRIGHT)_WAKE_LOCK|ACQUIRE_CAUSES_WAKEUP/,
    );
    expect(candado).toContain('setReferenceCounted(false)');
    // Nunca sin tope: la única toma lleva su vencimiento.
    expect(candado.match(/\.acquire\(/g)).toHaveLength(1);
    expect(candado).toContain('c.acquire(Reglas.CANDADO_TOPE_MS)');
    // Si las tomas se encadenan, se suelta a la fuerza.
    expect(candado).toContain('ahora - tomadoEn >= Reglas.CANDADO_TOPE_SEGUIDO_MS');
    // Se mide: una línea al tomar y otra al soltar, con lo que duró.
    expect(candado).toContain('Bitacora.medir(Bitacora.CANDADO_TOMADO');
    expect(candado).toContain('Bitacora.medir(Bitacora.CANDADO_SOLTADO');
    // Nunca lanza: tomar y soltar van atrapados.
    expect(candado.match(/catch \(e: RuntimeException\)/g)!.length).toBeGreaterThanOrEqual(2);
    // El servicio lo suelta todo al pararse, y cada ciclo de la fila lo toma y lo suelta.
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    const desarmar = servicio.slice(servicio.indexOf('private fun desarmarNucleo()'));
    expect(desarmar.slice(0, desarmar.indexOf('\n  }\n'))).toContain('Candado.soltarTodo(');
    const tomas = servicio.match(/Candado\.tomar\(/g)!.length;
    const sueltas = servicio.match(/Candado\.soltar\(/g)!.length;
    expect(tomas).toBe(2);
    expect(sueltas).toBeGreaterThanOrEqual(tomas);
    expect(servicio).toMatch(/\} finally \{\s*Candado\.soltar\(motivo\)/);
  });

  it('las lecturas se vuelven a pedir quitando siempre la suscripción anterior, con espera creciente', () => {
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    const desde = servicio.indexOf('private fun pedirLecturas(');
    const pedir = servicio.slice(desde, servicio.indexOf('\n  }\n', desde));
    expect(pedir.indexOf('f.detener()')).toBeGreaterThan(-1);
    expect(pedir.indexOf('f.detener()')).toBeLessThan(pedir.indexOf('f.iniciar('));
    expect(pedir).toContain('programarReintento(');
    // Nadie más se suscribe a la fuente: un solo lugar pide las lecturas.
    expect(servicio.match(/\.iniciar\(/g)).toHaveLength(1);
    const d2 = servicio.indexOf('private fun programarReintento(');
    const reintento = servicio.slice(d2, servicio.indexOf('\n  }\n', d2));
    expect(reintento).toContain('Reglas.esperaFuente(intentosFuente)');
    expect(reintento).toContain('reintento != null) return');
    // Vuelve la red, la fuente calla o Android rechaza el pedido: los tres llegan aquí.
    expect(servicio).toContain('manejador.post { pedirLecturas("red") }');
    expect(servicio).toContain('manejador.post { programarReintento("callada") }');
    expect(servicio).toContain('manejador.post { programarReintento(motivo) }');
    // El primer aviso de red llega al registrarse: no cuenta como vuelta.
    expect(servicio).toMatch(/if \(primero\) \{\s*primero = false\s*return\s*\}/);
    // Cada fuente quita su suscripción al detenerse y nace con hilo nuevo.
    const fuentes = sinComentarios(kotlin.FuenteUbicacion!);
    expect(fuentes).toContain('c.removeLocationUpdates(cb)');
    expect(fuentes).toContain('gestor.removeUpdates(it)');
    expect(
      fuentes.match(/HandlerThread\("divoox-rastreo-fuente"\)\.apply \{ start\(\) \}/g),
    ).toHaveLength(2);
    expect(fuentes).toContain('alFallar(e.javaClass.simpleName)');
  });

  it('tras reiniciar el teléfono o actualizar Driver no se levanta el servicio: sale UN aviso, y solo actúa un receptor', () => {
    const receptor = sinComentarios(kotlin.ArranqueReceiver!);
    expect(receptor).not.toMatch(/ServicioRastreo|startForegroundService|startService|Vigia/);
    const desde = receptor.indexOf('override fun onReceive(');
    const cuerpo = receptor.slice(desde, receptor.indexOf('\n  }\n', desde));
    // En orden: en línea con este motor, no manda el motor de siempre, y entonces el aviso.
    const pasos = [
      'if (!Sesion.debeRastrear(context)) return',
      'if (mandaElMotorDeSiempre(context))',
      'Sesion.pedirReanudar(context, true)',
      'Avisos.abreDriver(context)',
    ].map((p) => cuerpo.indexOf(p));
    expect(pasos.every((p) => p > -1)).toBe(true);
    expect([...pasos].sort((a, b) => a - b)).toEqual(pasos);
    expect(cuerpo).toContain('catch (e: RuntimeException)');
    // El otro receptor del paquete (motor de siempre) actúa solo con SU tarea registrada: aquí se mira
    // esa misma tarea, en el mismo sitio, para no actuar los dos.
    const viejo = leer('plugins/rastreo-fondo-android.js');
    expect(viejo).toContain("const TAREA = 'tumbite-ubicacion-fondo';");
    expect(viejo).toContain('getSharedPreferences("TaskManagerModule", Context.MODE_PRIVATE)');
    expect(receptor).toContain('const val TAREAS_DE_EXPO = "TaskManagerModule"');
    expect(receptor).toContain('const val TAREA_DE_SIEMPRE = "tumbite-ubicacion-fondo"');
    // El aviso: un solo número (nunca dos a la vez), en los dos idiomas, y abre Driver con su marca.
    const avisos = sinComentarios(kotlin.Avisos!);
    expect(avisos).toContain('"Toca para seguir recibiendo viajes"');
    expect(avisos).toContain('"Tap to keep receiving trips"');
    expect(avisos.match(/\.notify\(/g)).toHaveLength(1);
    expect(avisos).toContain('notify(ID_ALERTA, aviso)');
    expect(avisos).toContain('abrir.putExtra(EXTRA_REANUDAR, true)');
    expect(avisos).toContain('.setOnlyAlertOnce(true)');
    // Sin botón de parar en el aviso fijo: parar es desconectarse en Driver.
    expect(avisos).not.toMatch(/addAction\(/);
    // La marca de reanudar se quita cuando el servicio queda en primer plano.
    expect(sinComentarios(kotlin.ServicioRastreo!)).toContain('Sesion.pedirReanudar(this, false)');
  });
});

describe('C-RASTREO-NATIVO: en la tienda sale apagado; solo la copia de pruebas lo enciende', () => {
  const MARCA = 'com.divoox.rastreo.MOTOR';
  const motor = sinComentarios(kotlin.Motor!);
  /** La configuración de Driver, evaluada de verdad con un perfil de compilación. */
  const conPerfil = (perfil: string) => {
    const r = spawnSync(
      process.execPath,
      [
        '-e',
        `const base = require('./app.json').expo;
         const c = require('./app.config.js')({ config: base });
         console.log(JSON.stringify({ nombre: c.name, manifiesto: Boolean(c.mods?.android?.manifest) }));`,
      ],
      {
        cwd: join(raiz, 'apps/repartidor'),
        encoding: 'utf8',
        env: { ...process.env, EAS_BUILD_PROFILE: perfil },
      },
    );
    expect(r.status, r.stderr).toBe(0);
    return JSON.parse(r.stdout) as { nombre: string; manifiesto: boolean };
  };

  it('el interruptor solo dice que sí con la marca de pruebas en el manifiesto de la app', () => {
    expect(motor).toContain(`const val MARCA = "${MARCA}"`);
    expect(motor).toContain('const val SOLO_PRUEBAS = "pruebas"');
    expect(motor).toContain('return (marca == SOLO_PRUEBAS)');
    // Un solo camino: no hay otro «true» ni otra fuente que lo encienda.
    expect(motor).not.toMatch(/\btrue\b/);
    expect(motor).not.toMatch(/SharedPreferences|System\.getenv|BuildConfig|DEBUG/);
  });

  it('la marca no está en el manifiesto del módulo ni en la configuración fija de Driver', () => {
    expect(manifiesto).not.toContain(MARCA);
    expect(manifiesto).not.toContain('<meta-data');
    expect(leer('apps/repartidor/app.json')).not.toContain('rastreo-nativo');
    // Ningún otro lugar del repositorio la escribe: solo el plugin de pruebas y el interruptor.
    const busca = spawnSync(
      'git',
      ['grep', '--untracked', '-l', MARCA, '--', ':!docs', ':!*.test.ts'],
      {
        cwd: raiz,
        encoding: 'utf8',
      },
    );
    expect([0, 1], busca.stderr).toContain(busca.status);
    expect(busca.stdout.trim().split('\n').sort()).toEqual([
      `${KOTLIN}/Motor.kt`,
      'plugins/rastreo-nativo-pruebas.js',
    ]);
  });

  it('el perfil de la tienda y todos los demás compilan SIN la marca; solo «pruebas» la lleva', () => {
    const perfiles = Object.keys(
      (JSON.parse(leer('apps/repartidor/eas.json')) as { build: Record<string, unknown> }).build,
    );
    expect(perfiles).toContain('production');
    expect(perfiles).toContain('pruebas');
    for (const perfil of [...perfiles, '']) {
      const c = conPerfil(perfil);
      expect(c.manifiesto, `perfil «${perfil}»`).toBe(perfil === 'pruebas');
      // La copia que lo lleva se reconoce a la vista: dice PRUEBAS en el nombre.
      expect(c.nombre.includes('PRUEBAS'), `perfil «${perfil}»`).toBe(perfil === 'pruebas');
    }
  });

  it('el plugin de pruebas pone esa marca y ningún permiso', () => {
    const plugin = leer('plugins/rastreo-nativo-pruebas.js');
    expect(plugin).toContain(`const MARCA = '${MARCA}'`);
    expect(plugin).toContain("const SOLO_PRUEBAS = 'pruebas'");
    expect(plugin).not.toMatch(/uses-permission|permission\./);
  });

  it('con el motor apagado nada arranca: ni el puente, ni el servicio, ni el receptor, ni el aviso', () => {
    const cuerpoDe = (archivo: string, firma: string) => {
      const t = sinComentarios(kotlin[archivo]!);
      const desde = t.indexOf(firma);
      expect(desde, `${archivo}: ${firma}`).toBeGreaterThan(-1);
      return t.slice(desde, t.indexOf('\n  }\n', desde));
    };
    // Lo primero que hace cada entrada es mirar el interruptor (directo o por la sesión).
    expect(cuerpoDe('ServicioRastreo', 'fun arrancar(')).toMatch(
      /if \(!Motor\.encendido\(app\)\) return "apagado"/,
    );
    expect(cuerpoDe('Puente', 'fun iniciar(')).toMatch(
      /^fun iniciar\([^)]*\): String \{\s*if \(!Motor\.encendido\(ctx\)\) return APAGADO/,
    );
    expect(cuerpoDe('Puente', 'fun actualizarSesion(')).toMatch(
      /\{\s*if \(!Motor\.encendido\(ctx\)\) return false/,
    );
    expect(cuerpoDe('Sesion', 'fun debeRastrear(')).toMatch(
      /\{\s*if \(!Motor\.encendido\(ctx\)\) return false/,
    );
    expect(cuerpoDe('ArranqueReceiver', 'override fun onReceive(')).toContain(
      'if (!Sesion.debeRastrear(context)) return',
    );
    expect(cuerpoDe('DespertarFcm', 'fun alLlegar(')).toMatch(
      /\{\s*if \(!Sesion\.debeRastrear\(ctx\)\) return "sin_sesion"/,
    );
    // El servicio solo se pide desde un sitio, y solo arma su núcleo si debe rastrear.
    expect(codigo.match(/startForegroundService\(/g)).toHaveLength(1);
    const arranque = cuerpoDe('ServicioRastreo', 'override fun onStartCommand(');
    expect(arranque.indexOf('if (!Sesion.debeRastrear(this))')).toBeGreaterThan(-1);
    expect(arranque.indexOf('if (!Sesion.debeRastrear(this))')).toBeLessThan(
      arranque.indexOf('armarNucleo()'),
    );
  });

  it('desconectado no es un modo del servicio: lo para y borra la sesión', () => {
    const puente = sinComentarios(kotlin.Puente!);
    const desde = puente.indexOf('fun ponerViaje(');
    const cuerpo = puente.slice(desde, puente.indexOf('\n  }\n', desde));
    expect(cuerpo).toContain('if (modo == Modo.APAGADO.texto) return detener(ctx, "desconectado")');
    const detener = sinComentarios(kotlin.ServicioRastreo!);
    const d = detener.slice(detener.indexOf('fun detener('));
    expect(d.indexOf('Sesion.borrar(app, motivo)')).toBeGreaterThan(-1);
    expect(d.indexOf('Sesion.borrar(app, motivo)')).toBeLessThan(
      d.indexOf('instancia?.apagar(motivo)'),
    );
  });

  it('el token solo se guarda cifrado con el almacén de claves, y nunca se escribe en el registro', () => {
    const sesion = sinComentarios(kotlin.Sesion!);
    expect(sesion).toContain('putString(TOKEN, cifrado)');
    expect(sesion).toContain('Cofre.cifrar(token)');
    expect(sesion).not.toMatch(/putString\(TOKEN, token\)/);
    expect(sinComentarios(kotlin.Cofre!)).toContain('"AndroidKeyStore"');
    expect(sinComentarios(kotlin.Cofre!)).toContain('"AES/GCM/NoPadding"');
    // Kotlin no lee el llavero de Expo.
    expect(codigo).not.toMatch(/SecureStore|expo\.modules\.securestore/);
    // Ninguna nota lleva el token.
    for (const [nombre, texto] of Object.entries(kotlin)) {
      expect(sinComentarios(texto), nombre).not.toMatch(/anotar\([^\n]*token/i);
    }
  });

  it('Driver lo lleva instalado, y solo UN archivo de las apps habla con él, siempre detrás del interruptor', () => {
    const paquete = JSON.parse(leer('apps/repartidor/package.json')) as {
      dependencies: Record<string, string>;
    };
    expect(paquete.dependencies['@tumbite/rastreo-nativo']).toBe('0.1.0');
    const candado = leer('package-lock.json');
    expect(candado).toContain('"node_modules/@tumbite/rastreo-nativo"');
    expect(candado).toContain('"packages/rastreo-nativo"');
    // Las otras dos apps no lo llevan: es solo de Driver.
    for (const app of ['cliente', 'restaurante']) {
      expect(leer(`apps/${app}/package.json`)).not.toContain('rastreo-nativo');
    }
    const busca = spawnSync(
      'git',
      [
        'grep',
        '--untracked',
        '-lE',
        'rastreo-nativo|RastreoNativo',
        '--',
        'apps/*.ts',
        'apps/*.tsx',
        'packages/movil',
      ],
      { cwd: raiz, encoding: 'utf8' },
    );
    expect([0, 1], busca.stderr).toContain(busca.status);
    const quienes = busca.stdout
      .trim()
      .split('\n')
      .filter((f) => f && !f.endsWith('.test.ts'));
    expect(quienes).toEqual(['apps/repartidor/src/motorNativo.ts']);
    // En ese archivo, cada orden al módulo mira antes el interruptor.
    const puente = leer('apps/repartidor/src/motorNativo.ts');
    for (const f of ['iniciarMotorNativo', 'ponerViajeNativo', 'detenerMotorNativo']) {
      const desde = puente.indexOf(`export function ${f}(`);
      expect(desde, f).toBeGreaterThan(-1);
      const cuerpo = puente.slice(desde, puente.indexOf('\n}\n', desde));
      const mira = cuerpo.indexOf('if (!motorNativoEncendido()');
      expect(mira, f).toBeGreaterThan(-1);
      expect(mira, f).toBeLessThan(cuerpo.indexOf('RastreoNativo', mira + 30));
    }
    expect(puente).toContain("RastreoNativo.estado()?.motor === 'nativo'");
  });

  it('C-BITACORA-CORTES: ninguna marca propia de «estoy en primer plano»; se le pregunta a Android', () => {
    // Medido en el motor de siempre: Android le quita el primer plano al servicio (batería de la app
    // «Restringida»), la marca propia sigue diciendo que sí y el servicio nunca se repone.
    const servicio = leer(`${KOTLIN}/ServicioRastreo.kt`);
    for (const archivo of readdirSync(join(raiz, KOTLIN)).filter((a) => a.endsWith('.kt'))) {
      const codigo = leer(`${KOTLIN}/${archivo}`)
        .split('\n')
        .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
        .join('\n');
      const marcas = codigo
        .split('\n')
        .filter(
          (l) =>
            /\bva[lr] /.test(l) && /primerPlano|foreground/i.test(l) && /= (true|false)\b/.test(l),
        );
      expect(marcas, archivo).toEqual([]);
    }
    // En onCreate y en CADA onStartCommand, sin preguntar antes si «ya estaba».
    const arranque = servicio.slice(servicio.indexOf('override fun onStartCommand'));
    expect(arranque.slice(0, arranque.indexOf('\n  }\n'))).toMatch(
      /^\s*ponerEnPrimerPlano\(causa\)$/m,
    );
    const poner = servicio.slice(servicio.indexOf('private fun ponerEnPrimerPlano'));
    const cuerpo = poner.slice(0, poner.indexOf('\n  }\n'));
    expect(cuerpo).toContain('startForeground(');
    expect(cuerpo.slice(0, cuerpo.indexOf('startForeground('))).not.toMatch(/\breturn\b(?! try)/);
    // Lo que se informa («vivo») sale del estado real que da Android.
    expect(servicio).toMatch(
      /fun vivo\(\): Boolean =\s*instancia\?\.let \{ Telefono\.enPrimerPlano\(it, ServicioRastreo::class\.java\) \} == true/,
    );
    expect(leer(`${KOTLIN}/Telefono.kt`)).toContain('getRunningServices(');
  });
});
