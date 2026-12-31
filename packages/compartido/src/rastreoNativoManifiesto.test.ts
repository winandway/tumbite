import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESPIERTO_TOPE_MS, RELOJ_ENVIO_MS } from './rastreoNativo';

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

/**
 * El interruptor de compilación: el plugin que pone el motor en el manifiesto de la APP. El manifiesto
 * del módulo está vacío; aquí se arma el de la app con cada combinación.
 */
type Nodo = { $: Record<string, string>; 'intent-filter'?: { action: Nodo[] }[] };
type Manifiesto = {
  manifest: {
    $: Record<string, string>;
    'uses-permission'?: Nodo[];
    application: [
      { $: Record<string, string>; service?: Nodo[]; receiver?: Nodo[]; 'meta-data'?: Nodo[] },
    ];
  };
};
type Opciones = { motor: boolean; cuadro: boolean; valor: string };
const interruptor = createRequire(import.meta.url)(
  join(raiz, 'plugins/rastreo-nativo-android.js'),
) as {
  opcionesMotor(
    entorno: Record<string, string | undefined>,
    archivo: { motor?: boolean; cuadroBateria?: boolean },
  ): Opciones;
  ponerMotor(m: Manifiesto, o: Pick<Opciones, 'cuadro' | 'valor'>): Manifiesto;
  MARCA: string;
  MARCA_CUADRO: string;
  PERMISO_CUADRO: string;
};
/** El manifiesto de la app antes del motor: con lo que ya trae de otros (un permiso, un receptor). */
const appSinMotor = (): Manifiesto => ({
  manifest: {
    $: {},
    'uses-permission': [{ $: { 'android:name': 'android.permission.INTERNET' } }],
    application: [
      {
        $: { 'android:name': '.MainApplication' },
        receiver: [{ $: { 'android:name': '.rastreo.ArranqueRastreoReceiver' } }],
      },
    ],
  },
});
const conMotor = (cuadro: boolean, valor = 'si') =>
  interruptor.ponerMotor(appSinMotor(), { cuadro, valor });
const nombres = (lista?: Nodo[]) => (lista ?? []).map((n) => n.$['android:name']);
const componente = (m: Manifiesto, tipo: 'service' | 'receiver', clase: string) =>
  (m.manifest.application[0][tipo] ?? []).find(
    (n) => n.$['android:name'] === `com.divoox.rastreo.${clase}`,
  );
const ARCHIVO_INTERRUPTOR = JSON.parse(leer('apps/repartidor/motor-nativo.json')) as {
  motor: boolean;
  cuadroBateria: boolean;
};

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

describe('C-RASTREO-NATIVO: el interruptor de compilación y las tres combinaciones del paquete', () => {
  it('SIN MOTOR: el módulo no declara nada, así que el paquete sale sin servicio, receptor, marca ni permiso', () => {
    // El manifiesto del módulo viaja siempre: tiene que estar vacío.
    expect(manifiesto).not.toMatch(
      /<(service|receiver|meta-data|uses-permission|application|provider|activity)\b/,
    );
    expect(manifiesto).not.toMatch(/uses-permission-sdk-\d+/);
    // Con el interruptor en «no», el plugin ni se aplica; y sin motor no hay cuadro, pida lo que pida.
    for (const entorno of [
      { DIVOOX_MOTOR_NATIVO: '0' },
      { DIVOOX_MOTOR_NATIVO: '0', DIVOOX_CUADRO_BATERIA: '1' },
    ]) {
      expect(
        interruptor.opcionesMotor(entorno, { motor: true, cuadroBateria: true }),
      ).toMatchObject({ motor: false, cuadro: false });
    }
    expect(interruptor.opcionesMotor({}, { motor: false, cuadroBateria: true })).toMatchObject({
      motor: false,
      cuadro: false,
    });
    // Y sin la marca, Kotlin contesta que el motor no está: nada arranca ni se guarda.
    const motor = sinComentarios(kotlin.Motor!);
    expect(motor).toMatch(/fun presente\(ctx: Context\): Boolean = marca\(ctx\) == INCLUIDO/);
    expect(motor).toMatch(
      /fun elegir\(ctx: Context, si: Boolean\) \{\s*if \(!presente\(ctx\)\) return/,
    );
  });

  it.each([
    ['MOTOR CON CUADRO de batería', true],
    ['MOTOR SIN CUADRO de batería', false],
  ] as const)('%s: servicio de ubicación, dos receptores y la marca', (_, cuadro) => {
    const m = conMotor(cuadro);
    const servicio = componente(m, 'service', 'ServicioRastreo')!;
    expect(servicio.$).toEqual({
      'android:name': 'com.divoox.rastreo.ServicioRastreo',
      'android:exported': 'false',
      'android:foregroundServiceType': 'location',
      'android:stopWithTask': 'false',
    });
    const arranque = componente(m, 'receiver', 'ArranqueReceiver')!;
    expect(arranque.$['android:enabled']).toBe('true');
    const acciones = nombres(arranque['intent-filter']![0]!.action);
    expect(acciones).toContain('android.intent.action.BOOT_COMPLETED');
    expect(acciones).toContain('android.intent.action.MY_PACKAGE_REPLACED');
    // Las acciones que el receptor atiende en Kotlin son las que el manifiesto le entrega.
    for (const accion of ['ACTION_BOOT_COMPLETED', 'ACTION_MY_PACKAGE_REPLACED']) {
      expect(kotlin.ArranqueReceiver).toContain(`Intent.${accion}`);
    }
    // El de la alarma no se ofrece a otras apps ni oye nada de fuera.
    const revivir = componente(m, 'receiver', 'RevivirReceiver')!;
    expect(revivir.$['android:exported']).toBe('false');
    expect(revivir['intent-filter']).toBeUndefined();
    // No pisa lo que la app ya traía.
    expect(nombres(m.manifest.application[0].receiver)).toContain(
      '.rastreo.ArranqueRastreoReceiver',
    );
    expect(nombres(m.manifest['uses-permission'])).toContain('android.permission.INTERNET');
    // La marca, y el cuadro con su permiso solo si va.
    const marcas = nombres(m.manifest.application[0]['meta-data']);
    expect(marcas).toContain(interruptor.MARCA);
    expect(marcas.includes(interruptor.MARCA_CUADRO)).toBe(cuadro);
    const nuevos = nombres(m.manifest['uses-permission']).filter(
      (p) => !PERMISOS_DE_LA_TIENDA.includes(p!),
    );
    expect(nuevos).toEqual(
      cuadro ? ['android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'] : [],
    );
    // Aplicarlo dos veces no duplica nada.
    const dos = interruptor.ponerMotor(m, { cuadro, valor: 'si' });
    expect(nombres(dos.manifest.application[0].service)).toHaveLength(1);
    expect(nombres(dos.manifest.application[0].receiver)).toHaveLength(3);
    expect(nombres(dos.manifest['uses-permission'])).toHaveLength(cuadro ? 2 : 1);
  });

  it('quitar el cuadro lo quita entero: de la variante con cuadro a la variante sin él no queda el permiso', () => {
    const sinCuadro = interruptor.ponerMotor(conMotor(true), { cuadro: false, valor: 'si' });
    expect(nombres(sinCuadro.manifest['uses-permission'])).not.toContain(
      interruptor.PERMISO_CUADRO,
    );
    expect(nombres(sinCuadro.manifest.application[0]['meta-data'])).not.toContain(
      interruptor.MARCA_CUADRO,
    );
    expect(
      interruptor.opcionesMotor({ DIVOOX_CUADRO_BATERIA: '0' }, ARCHIVO_INTERRUPTOR),
    ).toMatchObject({ cuadro: false });
  });

  it('el archivo del interruptor trae las dos llaves, y las variables mandan sobre él', () => {
    expect(typeof ARCHIVO_INTERRUPTOR.motor).toBe('boolean');
    expect(typeof ARCHIVO_INTERRUPTOR.cuadroBateria).toBe('boolean');
    expect(interruptor.opcionesMotor({ DIVOOX_MOTOR_NATIVO: '1' }, { motor: false })).toMatchObject(
      { motor: true, cuadro: false, valor: 'si' },
    );
    expect(interruptor.opcionesMotor({}, { motor: true, cuadroBateria: true })).toMatchObject({
      motor: true,
      cuadro: true,
      valor: 'si',
    });
  });

  it('el único permiso nuevo posible es el del cuadro de batería; nada de alarmas exactas; el de la burbuja no lo pone el motor', () => {
    const plugin = leer('plugins/rastreo-nativo-android.js');
    const permisos = [...plugin.matchAll(/'(android\.permission\.[A-Z_]+)'/g)].map((x) => x[1]);
    expect(permisos).toEqual(['android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS']);
    const todo = `${manifiesto}\n${codigo}\n${plugin}`;
    for (const prohibido of [
      'SCHEDULE_EXACT_ALARM',
      'USE_EXACT_ALARM',
      'setAlarmClock',
      'SYSTEM_ALERT_WINDOW',
    ]) {
      expect(todo, prohibido).not.toContain(prohibido);
    }
  });

  it('el cuadro directo de batería vive en una pieza, detrás de su marca, y nunca lanza', () => {
    for (const [pieza, texto] of Object.entries(kotlin)) {
      if (pieza !== 'Bateria') {
        expect(sinComentarios(texto), pieza).not.toContain('REQUEST_IGNORE_BATTERY_OPTIMIZATIONS');
      }
    }
    const bateria = sinComentarios(kotlin.Bateria!);
    const pedir = bateria.slice(bateria.indexOf('fun pedirExencion('));
    expect(pedir.indexOf('if (!Motor.conCuadroDeBateria(app)')).toBeGreaterThan(-1);
    expect(pedir.indexOf('if (!Motor.conCuadroDeBateria(app)')).toBeLessThan(
      pedir.indexOf('Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'),
    );
    expect(pedir).toContain(
      'if (energia.isIgnoringBatteryOptimizations(app.packageName)) return "ya"',
    );
    expect(pedir).toContain('catch (e: RuntimeException)');
    expect(sinComentarios(kotlin.Motor!)).toContain(
      'fun conCuadroDeBateria(ctx: Context): Boolean = presente(ctx) && dato(ctx, MARCA_CUADRO) == "si"',
    );
    // En Driver lo llama el botón de batería que ya existía; si no va «pedido», el camino de siempre.
    const boton = leer('apps/repartidor/src/piezas/PedirBateria.tsx');
    const desde = boton.indexOf('async function abrirBateriaDeDriver()');
    const cuerpo = boton.slice(desde, boton.indexOf('\n}\n', desde));
    expect(cuerpo).toContain("if (pedirExencionBateriaNativa() === 'pedido') return;");
    expect(cuerpo).toContain('APPLICATION_DETAILS_SETTINGS');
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
    expect(componente(conMotor(false), 'receiver', 'RevivirReceiver')!.$['android:exported']).toBe(
      'false',
    );
    expect(sinComentarios(kotlin.RevivirReceiver!)).toContain('catch (e: RuntimeException)');
    // La marca de quién lo paró queda en disco y se quita al volver a conectarse.
    const sesion = sinComentarios(kotlin.Sesion!);
    expect(sesion).toContain('.clear().putString(PARADO_POR, motivo).apply()');
    expect(sesion).toMatch(/val editor = [^\n]*\.remove\(PARADO_POR\)[\s\S]*?editor\.apply\(\)/);
    expect(sesion).toContain('editor.remove(MODO).remove(VIAJE)');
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

  it('pedido por Driver: pasa a primer plano al crearse y en cada arranque, antes de cualquier salida', () => {
    // Con el pedido de Driver en camino, onCreate no mira nada más: Android exige el primer plano.
    expect(cuerpo('override fun onCreate()')).toContain(
      'if (pedidoPorDriver || puedeSeguirSolo() == "si") ponerEnPrimerPlano("crear")',
    );
    const arranque = cuerpo('override fun onStartCommand(');
    expect(arranque).toContain('return START_STICKY');
    // Después del camino del sistema, lo primero es el primer plano; luego, la sesión.
    const resto = arranque.slice(arranque.indexOf('ponerEnPrimerPlano(causa)'));
    expect(resto.indexOf('ponerEnPrimerPlano(causa)')).toBe(0);
    expect(resto).toContain('apagar("sin_sesion")');
    expect(cuerpo('private fun ponerEnPrimerPlano(')).toContain('FOREGROUND_SERVICE_TYPE_LOCATION');
    // La marca del pedido se pone justo antes de pedirlo y se quita si Android lo niega.
    const pedir = servicio.slice(servicio.indexOf('fun arrancar('));
    expect(pedir.indexOf('pedidoPorDriver = true')).toBeLessThan(
      pedir.indexOf('startForegroundService('),
    );
    expect(pedir).toMatch(/catch \(e: RuntimeException\) \{\s*pedidoPorDriver = false/);
  });

  it('repuesto por Android (intent nulo): mira sesión y permiso ANTES; si falta algo se apaga con su línea y sin pedir primer plano', () => {
    const arranque = cuerpo('override fun onStartCommand(');
    expect(arranque).toContain('val loPidioDriver = intent != null || pedidoPorDriver');
    const desde = arranque.indexOf('if (!loPidioDriver) {');
    expect(desde).toBeGreaterThan(-1);
    const sistema = arranque.slice(desde, arranque.indexOf('ponerEnPrimerPlano(causa)'));
    expect(sistema).toContain('val puede = puedeSeguirSolo()');
    expect(sistema).toContain('if (puede != "si")');
    expect(sistema).toContain('Bitacora.anotar(Bitacora.ARRANQUE_NEGADO');
    expect(sistema).toContain('apagar(puede)');
    expect(sistema).toContain('return START_NOT_STICKY');
    expect(sistema).not.toContain('ponerEnPrimerPlano(');
    expect(sistema).not.toContain('startForeground(');
    const solo = cuerpo('private fun puedeSeguirSolo()');
    for (const pieza of [
      'Reglas.puedeArrancar(',
      'false,',
      'Sesion.debeRastrear(this)',
      'Fuentes.conPermiso(this)',
      'Telefono.ubicacionTodoElTiempo(this)',
    ]) {
      expect(solo, pieza).toContain(pieza);
    }
  });

  it('el puente no da por hecho que Driver está al frente: se lo pregunta a Android', () => {
    const puente = sinComentarios(kotlin.Puente!);
    expect(puente).toContain(
      'ServicioRastreo.arrancar(ctx, causa, desdeLaApp = Telefono.appAlFrente())',
    );
    expect(puente).not.toContain('desdeLaApp = true');
    const telefono = sinComentarios(kotlin.Telefono!);
    const desde = telefono.indexOf('fun appAlFrente()');
    const alFrente = telefono.slice(desde, telefono.indexOf('\n  }\n', desde));
    expect(alFrente).toContain('ActivityManager.getMyMemoryState(');
    expect(alFrente).toContain('IMPORTANCE_FOREGROUND');
    expect(alFrente).toMatch(/catch \(e: RuntimeException\) \{\s*false/);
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
      'ModoDespierto',
      'ModoBurbuja',
      'BurbujaVentana',
      'ClaseRed',
      'Telefono',
      'RevivirReceiver',
      'Bateria',
      'EstadoRed',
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
    const FUNCIONES = [
      'iniciar',
      'prepararRelevo',
      'solicitarUbicacionAhora',
      'detener',
      'actualizarSesion',
      'ponerViaje',
      'estado',
      'elegirMotor',
      'anotarParadaDeSiempre',
      'pedirExencionBateria',
      'burbuja',
      'pedirPermisoBurbuja',
      'ofertaEnBurbuja',
    ];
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
    expect(tipo).toContain('solicitarUbicacionAhora(): Promise<boolean>');
    expect(kotlin.PuenteModule).toContain('AsyncFunction("solicitarUbicacionAhora")');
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

  it('C-ENVIO-NO-ESPERA · el envío espera diez segundos: con red lenta, seis cortaban envíos que iban a llegar', () => {
    expect(sinComentarios(kotlin.TransporteOkHttp!)).toContain('const val TOPE_S = 10L');
  });

  it('«Arreglar» pide una lectura al servicio que ya tiene la sesión y el permiso', () => {
    const puente = sinComentarios(kotlin.Puente!);
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    expect(puente).toMatch(
      /fun solicitarUbicacionAhora\(ctx: Context\): Boolean =\s*Motor\.encendido\(ctx\) && Sesion\.debeRastrear\(ctx\) && Fuentes\.conPermiso\(ctx\) &&\s*ServicioRastreo\.solicitarUbicacionAhora\(\)/,
    );
    // C-ENVIO-NO-ESPERA: primero sale lo guardado; la fresca puede tardar diez segundos.
    expect(servicio).toMatch(
      /if \(!vivo\(\)\) return false\s*instancia\?\.empujarYa\?\.invoke\(\)\s*return instancia\?\.solicitudFresca\?\.pedir\(manual = true\) == true/,
    );
    expect(servicio).toContain('empujarYa = null');
    expect(servicio).toContain('solicitudFresca = fresca');
    expect(servicio).toContain('solicitudFresca = null');
    expect(servicio).toContain(
      'enFila("fresca_respuesta") { nuevoEnvio.alResponderFresca(lectura, manual) }',
    );
    expect(servicio).toContain('TransporteOkHttp { vigente() != null }');
  });

  it('lleva el aviso de licencia de donde salió la estructura', () => {
    const aviso = leer(`${MODULO}/NOTICE`);
    expect(aviso).toContain('Traccar');
    expect(aviso).toContain('Apache');
  });
});

describe('C-RASTREO-NATIVO: el núcleo (cola, envío, relojes y latido)', () => {
  it('lo que decide (reglas, cola, envío, relojes) no usa nada de Android: se ejecuta en la Mac', () => {
    for (const pieza of ['Reglas', 'Tipos', 'Cola', 'Envio', 'Latido', 'Fuente', 'EstadoRed']) {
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
      envio.indexOf('if (manual) return vaciar(forzado = true)'),
    );
    expect(envio.indexOf('cola.agregar(l, datos.viajeId)')).toBeLessThan(
      envio.indexOf('return vaciar(forzado = false)\n  }'),
    );
    expect(sinComentarios(kotlin.ServicioRastreo!)).toContain('cola = ColaSqlite(this)');
    expect(kotlin.ColaSqlite).toContain('SQLiteOpenHelper');
  });

  it('conserva la hora original en la cola SQLite y en el envío, separada de la edad', () => {
    const cola = sinComentarios(kotlin.ColaSqlite!);
    expect(sinComentarios(kotlin.FuenteUbicacion!)).toContain('leidaEn = l.time');
    expect(cola).toContain('put("leida_en", lectura.leidaEn)');
    expect(cola).toContain('leidaEn = c.getLong(5)');
    expect(cola).toContain('edadAlRecibirMs = c.getLong(7)');
    // Usar el esquema y la consulta del módulo. Dos instantes consecutivos con igual edad.
    const sql = (inicio: string) => {
      const desde = cola.indexOf('"' + inicio);
      expect(desde).toBeGreaterThan(-1);
      const bloque = cola.slice(desde, cola.indexOf('",', desde) + 1);
      return [...bloque.matchAll(/"([^"]*)"/g)].map(([, texto]) => texto).join('');
    };
    const db = new DatabaseSync(':memory:');
    try {
      db.exec(sql('CREATE TABLE IF NOT EXISTS puntos'));
      const guardar = db.prepare(
        'INSERT INTO puntos (lat,lng,simulada,leida_en,recibida_en,edad_al_recibir,dueno) VALUES (0,0,0,?,?,?,?)',
      );
      const t = 1_700_000_000_000;
      for (const ms of [t, t + 1]) guardar.run(ms, t + 400, 399, 'prueba');
      const pendientes = db.prepare(sql('SELECT id, lat, lng, precision')).all('prueba', 2);
      expect(pendientes.map((p) => [p.leida_en, p.recibida_en, p.edad_al_recibir])).toEqual([
        [t, t + 400, 399],
        [t + 1, t + 400, 399],
      ]);
    } finally {
      db.close();
    }
    const envio = sinComentarios(kotlin.Envio!);
    expect(envio).toContain('o.put("instanteGps", l.leidaEn)');
    expect(envio).not.toContain('o.put("leidaEn"');
    expect(envio).toContain('cuerpoDe(p.lectura, null, ahora)');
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
    expect(servicio).toContain('val fresca = SolicitudFresca(');
    expect(servicio).toContain('fuente = nueva');
    expect(servicio).toMatch(/if \(nuevoEnvio\.tocaVida\(\)\) fresca\.pedir\(/);
    expect(sinComentarios(kotlin.Fuente!)).toContain(
      'fuente.unaFresca(Reglas.TOPE_LECTURA_FRESCA_MS, ::resolver)',
    );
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
    // Nunca sin tope: las dos tomas (la de cada ciclo y la del experimento) llevan su vencimiento.
    expect(candado.match(/\.acquire\([^)]*\)/g)).toEqual([
      '.acquire(Reglas.CANDADO_TOPE_MS)',
      '.acquire(Reglas.DESPIERTO_TOPE_MS)',
    ]);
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

  // C-MODO-DESPIERTO: el experimento que retiene el candado, apagado de fábrica.
  it('el candado del experimento solo lo toma ModoDespierto, y se suelta siempre al parar el servicio', () => {
    for (const [pieza, texto] of Object.entries(kotlin)) {
      const veces = sinComentarios(texto).match(/Candado\.(retener|dejarDeRetener)\(/g) ?? [];
      expect(veces.length, pieza).toBe(pieza === 'ServicioRastreo' ? 2 : 0);
    }
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    expect(servicio).toContain('tomar = { Candado.retener(this) }');
    expect(servicio).toContain('soltar = { motivo -> Candado.dejarDeRetener(motivo) }');
    expect(servicio).toContain('puede = { vigente() != null && vivo() }');
    const desde = servicio.indexOf('private fun desarmarNucleo()');
    expect(servicio.slice(desde, servicio.indexOf('\n  }\n', desde))).toContain(
      'modoDespierto?.parar()',
    );
    // Lo renueva el reloj de envío, y cabe más de un toque antes de que venza solo.
    // Y nunca delante de la posición: un fallo del experimento no puede impedir que salga.
    expect(servicio).toMatch(
      /alTocarEnvio = \{\s*enFila\("reloj_envio"\) \{ nuevoEnvio\.tocaEnvio\(\) \}\s*despierto\.renovar\(\)/,
    );
    expect(servicio).toContain(
      'alFallar = { detalle -> Bitacora.anotar(Envio.DESPIERTO_FALLO, detalle) }',
    );
    // Lo guardado se lee y se cierra solo por la pieza que mira de quién es.
    const cortes = sinComentarios(kotlin.CortesAndroid!);
    expect(cortes).toContain('leer = { leerDe(archivo).para(dueno) }');
    expect(cortes).toMatch(/a\.edit\(\)\.clear\(\)\.apply\(\)\s*guardada\.alCerrar\(motivo\)/);
    expect(DESPIERTO_TOPE_MS).toBeGreaterThanOrEqual(2 * RELOJ_ENVIO_MS);
  });

  // C-BURBUJA-DRIVER: la burbuja del experimento, apagada de fábrica.
  it('la burbuja es del servicio de rastreo, vive en una pieza y nunca va delante de la posición', () => {
    for (const [pieza, texto] of Object.entries(kotlin)) {
      const dibuja = /TYPE_APPLICATION_OVERLAY|\.addView\(|canDrawOverlays/.test(
        sinComentarios(texto),
      );
      expect(dibuja, pieza).toBe(pieza === 'BurbujaVentana');
    }
    // Ni otro servicio ni nada que arranque uno.
    expect(codigo.match(/: Service\(\)/g)).toHaveLength(1);
    const ventana = sinComentarios(kotlin.BurbujaVentana!);
    expect(ventana).not.toMatch(/startService|startForegroundService/);
    expect(ventana).toContain('WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or banderas');
    // Quitar borra la referencia antes de hablar con Android: un fallo no deja una segunda encima.
    expect(ventana).toMatch(
      /burbuja = null\s+letrero = null\s+puesta = null\s+ventanas\.removeViewImmediate\(vista\)/,
    );
    // El aviso de la oferta solo se lee: ni se pone, ni se quita, ni otra etiqueta.
    expect(ventana).not.toMatch(/\.notify\(|\.cancel\(|cancelAll/);
    const etiqueta = /AVISO_OFERTA = "([^"]+)"/.exec(ventana)?.[1];
    expect(etiqueta).toBeTruthy();
    expect(
      leer(
        'packages/oferta-bloqueo/android/src/main/java/expo/modules/ofertabloqueo/OfertaBloqueoModule.kt',
      ),
    ).toContain(`const val TAG = "${etiqueta}"`);
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    expect(servicio).toContain('v.crearModo { vigente() != null && vivo() }');
    // Si no se puede crear, el rastreo sigue.
    expect(servicio).toMatch(
      /\} catch \(e: Exception\) \{\s*Bitacora\.anotar\(Bitacora\.BURBUJA_FALLO/,
    );
    // La respuesta del servidor llega a la burbuja, después de lo que manda en el rastreo.
    expect(servicio).toMatch(
      /alResponder = \{ cuerpo ->\s*despierto\.alResponder\(cuerpo\)[\s\S]{0,120}?burbuja\?\.alResponder\(cuerpo\)\s*\}/,
    );
    // El grupo llega a la bitácora de cortes: sin esto no hay forma de comparar.
    expect(servicio).toMatch(/val burbuja: String\? get\(\) = instancia\?\.modoBurbuja\?\.estado/);
    expect(sinComentarios(kotlin.Telefono!)).toContain('pon("burbuja", ServicioRastreo.burbuja)');
    // El registro del teléfono guarda ochenta líneas: poner y quitar solo va al registro de Android.
    expect(ventana.match(/Bitacora\.anotar\(Bitacora\.BURBUJA,/g)).toHaveLength(1);
    // En el reloj, primero la posición y el despierto; después, la burbuja.
    expect(servicio).toMatch(/despierto\.renovar\(\)\s*burbuja\?\.mirar\(\)/);
    const desde = servicio.indexOf('private fun desarmarNucleo()');
    expect(servicio.slice(desde, servicio.indexOf('\n  }\n', desde))).toContain('ventana?.parar()');
    // La que quitó la persona no vuelve hasta desconectarse: `borrar` limpia todo el archivo.
    expect(sinComentarios(kotlin.Sesion!)).toContain('putBoolean(BURBUJA_ESCONDIDA, true)');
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
    // Solo ignorar la red que ya estaba disponible al arrancar. Si inició sin red, la primera sí cuenta.
    expect(servicio).toContain('val inicial = gestor.activeNetwork');
    expect(servicio).toContain('if (primero && network == inicial)');
    expect(servicio).toContain('override fun onLost(network: Network)');
    expect(servicio).toMatch(/transporte\.renovarRed\(\)\s*enFila\("red"\)/);
    expect(servicio).toMatch(
      /if \(primero && network == inicial\) \{\s*primero = false\s*return\s*\}/,
    );
    // Cada fuente quita su suscripción al detenerse y nace con hilo nuevo.
    const fuentes = sinComentarios(kotlin.FuenteUbicacion!);
    expect(fuentes).toContain('c.removeLocationUpdates(cb)');
    expect(fuentes).toContain('gestor.removeUpdates(it)');
    expect(
      fuentes.match(/HandlerThread\("divoox-rastreo-fuente"\)\.apply \{ start\(\) \}/g),
    ).toHaveLength(2);
    expect(fuentes).toContain('alFallar(e.javaClass.simpleName)');
  });

  it('C-MOTOR-UNICO · tras reiniciar el teléfono o actualizar Driver el servicio vuelve solo, y solo actúa un receptor', () => {
    const receptor = sinComentarios(kotlin.ArranqueReceiver!);
    // Por la única puerta del servicio: ella mira el permiso y, si Android no deja, saca el aviso.
    expect(receptor).not.toMatch(/startForegroundService|startService/);
    const desde = receptor.indexOf('override fun onReceive(');
    const cuerpo = receptor.slice(desde, receptor.indexOf('\n  }\n', desde));
    // En orden: en línea con este motor, no manda el motor de siempre, y entonces el servicio.
    const pasos = [
      'if (!Sesion.debeRastrear(context)) return',
      'if (mandaElMotorDeSiempre(context))',
      'ServicioRastreo.arrancar(context, "encendido")',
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

describe('C-RASTREO-NATIVO: el motor va en el paquete y es para todos', () => {
  const MARCA = 'com.divoox.rastreo.MOTOR';
  const motor = sinComentarios(kotlin.Motor!);
  /** La configuración de Driver, evaluada de verdad con un perfil y un interruptor. */
  const conPerfil = (perfil: string, entorno: Record<string, string>) => {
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
        env: { ...process.env, EAS_BUILD_PROFILE: perfil, ...entorno },
      },
    );
    expect(r.status, r.stderr).toBe(0);
    return JSON.parse(r.stdout) as { nombre: string; manifiesto: boolean };
  };

  it('C-MOTOR-UNICO · sin la marca nadie lo usa; con ella, la copia de pruebas y la de la tienda hacen lo mismo', () => {
    expect(interruptor.MARCA).toBe(MARCA);
    expect(motor).toContain(`const val MARCA = "${MARCA}"`);
    expect(motor).toContain('const val INCLUIDO = "si"');
    expect(motor).toMatch(
      /fun encendido\(ctx: Context\): Boolean = presente\(ctx\) && elegido\(ctx\)/,
    );
    // Mientras Driver no se abra después de actualizar sigue el de siempre: nadie queda sin rastreo.
    expect(motor).toContain('archivo(ctx).getBoolean(ELEGIDO, false)');
    expect(motor).not.toMatch(/\btrue\b|System\.getenv|BuildConfig|DEBUG|pruebas|servidor/);
    // La app lo toma sin preguntar: no queda ningún interruptor remoto en Driver.
    for (const f of ['motorNativo.ts', 'ubicacionFondo.ts'])
      expect(leer(`apps/repartidor/src/${f}`)).not.toContain('/motor-rastreo');
    expect(ARCHIVO_INTERRUPTOR.motor).toBe(true);
  });

  it('C-MOTOR-UNICO · el pulso de quince minutos también cuida al nativo, y con él en marcha no toca al otro', () => {
    const vigia = sinComentarios(kotlin.Vigia!);
    expect(vigia).toMatch(
      /fun alPulso\(ctx: Context\): Boolean \{\s*if \(!Sesion\.debeRastrear\(ctx\)\) return false\s*if \(revisar\(ctx\)\) ServicioRastreo\.empujar\(\)\s*return true/,
    );
    const viejo = leer('plugins/rastreo-fondo-android.js');
    // El nombre por el que lo llama existe de verdad.
    expect(viejo).toContain('Class.forName("com.divoox.rastreo.Vigia")');
    expect(viejo).toContain('getMethod("alPulso", Context::class.java)');
    const revivir = viejo.slice(viejo.indexOf('fun revivir('));
    expect(revivir.indexOf('if (revisarNativo(app)) return')).toBeGreaterThan(-1);
    expect(revivir.indexOf('if (revisarNativo(app)) return')).toBeLessThan(
      revivir.indexOf('expo.modules.taskManager.TaskService'),
    );
  });

  it('el cambio de motor nunca ocurre con un viaje en curso, y al apagarlo el servicio se para limpio', () => {
    const puente = sinComentarios(kotlin.Puente!);
    const desde = puente.indexOf('fun elegirMotor(');
    const cuerpo = puente.slice(desde, puente.indexOf('\n  }\n', desde));
    const pasos = [
      'if (!Motor.presente(ctx)) return false',
      'if (sesion != null && (sesion.viajeId != null || sesion.modo == Modo.ACTIVO)) return antes',
      'Motor.elegir(ctx, si)',
      'val ahora = Motor.encendido(ctx)',
      // Solo se para si la elección cambió de verdad: el que ya corre con la misma elección no se toca.
      'if (Reglas.paraAlElegir(antes, ahora)) ServicioRastreo.detener(ctx, "cambio_de_motor")',
    ].map((x) => cuerpo.indexOf(x));
    expect(pasos.every((x) => x > -1)).toBe(true);
    expect([...pasos].sort((x, y) => x - y)).toEqual(pasos);
  });

  it('la marca solo la escriben el interruptor de compilación y Kotlin; no está en la configuración fija', () => {
    expect(leer('apps/repartidor/app.json')).not.toContain('rastreo-nativo');
    const busca = spawnSync(
      'git',
      [
        'grep',
        '--untracked',
        '-lE',
        'divoox\\.rastreo\\.MOTOR|\\.MOTOR`',
        '--',
        ':!docs',
        ':!*.test.ts',
      ],
      { cwd: raiz, encoding: 'utf8' },
    );
    expect([0, 1], busca.stderr).toContain(busca.status);
    expect(busca.stdout.trim().split('\n').sort()).toEqual([
      `${KOTLIN}/Motor.kt`,
      'plugins/rastreo-nativo-android.js',
    ]);
  });

  it('con el interruptor en «no» ningún perfil lleva el motor; en «sí», todos, y la copia de pruebas se reconoce', () => {
    const perfiles = Object.keys(
      (JSON.parse(leer('apps/repartidor/eas.json')) as { build: Record<string, unknown> }).build,
    );
    expect(perfiles).toContain('production');
    expect(perfiles).toContain('pruebas');
    for (const perfil of ['production', 'pruebas', '']) {
      expect(conPerfil(perfil, { DIVOOX_MOTOR_NATIVO: '0' }).manifiesto, perfil).toBe(false);
      const con = conPerfil(perfil, { DIVOOX_MOTOR_NATIVO: '1' });
      expect(con.manifiesto, perfil).toBe(true);
      expect(con.nombre.includes('PRUEBAS'), perfil).toBe(perfil === 'pruebas');
    }
    // Sin variables manda el archivo.
    expect(conPerfil('production', {}).manifiesto).toBe(ARCHIVO_INTERRUPTOR.motor);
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

  it('antes de pedir el servicio se miran la sesión y el permiso: desde atrás hace falta «todo el tiempo»', () => {
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    const desde = servicio.indexOf(
      'fun arrancar(ctx: Context, causa: String, desdeLaApp: Boolean = false)',
    );
    expect(desde).toBeGreaterThan(-1);
    const cuerpo = servicio.slice(desde, servicio.indexOf('\n    }\n', desde));
    const regla = cuerpo.indexOf('Reglas.puedeArrancar(');
    expect(regla).toBeGreaterThan(-1);
    expect(cuerpo).toContain('Telefono.ubicacionTodoElTiempo(app)');
    expect(cuerpo).toContain('Fuentes.conPermiso(app)');
    expect(cuerpo).toContain('Sesion.debeRastrear(app)');
    expect(cuerpo).toContain('if (puede != "si")');
    // La comprobación va ANTES de pedirlo, y el que no puede deja su línea y la marca para la app.
    expect(regla).toBeLessThan(cuerpo.indexOf('startForegroundService('));
    expect(cuerpo.indexOf('Sesion.pedirReanudar(app, true)')).toBeLessThan(
      cuerpo.indexOf('startForegroundService('),
    );
    expect(cuerpo).toContain('Bitacora.ARRANQUE_NEGADO');
    // Nadie más pide el servicio, y solo el puente (la app al frente) dice «desde la app».
    for (const [pieza, texto] of Object.entries(kotlin)) {
      const t = sinComentarios(texto);
      if (pieza !== 'ServicioRastreo')
        expect(t, pieza).not.toMatch(/startForegroundService\(|startService\(/);
      if (!['Puente', 'ServicioRastreo', 'Reglas'].includes(pieza))
        expect(t, pieza).not.toContain('desdeLaApp');
    }
    expect(sinComentarios(kotlin.Telefono!)).toContain('ACCESS_BACKGROUND_LOCATION');
  });

  it('la sesión que el servidor terminó para el motor del todo: sin token, sin cola, sin alarma, sin servicio', () => {
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    const desde = servicio.indexOf('private fun alTerminarSesion()');
    const cuerpo = servicio.slice(desde, servicio.indexOf('\n  }\n', desde));
    for (const paso of [
      'envio?.olvidar()',
      'Sesion.borrar(this, "sesion_terminada")',
      'Vigia.cancelar(this)',
      'apagar("sesion_terminada")',
    ]) {
      expect(cuerpo, paso).toContain(paso);
    }
    const sesion = sinComentarios(kotlin.Sesion!);
    const borrar = sesion.slice(sesion.indexOf('fun borrar('));
    expect(borrar.slice(0, borrar.indexOf('\n  }\n'))).toMatch(
      /\.clear\(\)[\s\S]*Cofre\.olvidarLlave\(\)/,
    );
    // Y el vigilante no revive a quien ya no tiene sesión.
    expect(sinComentarios(kotlin.Vigia!)).toMatch(
      /fun alDispararse[\s\S]*?if \(!Sesion\.debeRastrear\(ctx\)\)/,
    );
  });

  it('el servidor dice «conectado: false»: el motor se apaga del todo y deja UN aviso que abre Driver', () => {
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    const desde = servicio.indexOf('private fun alDesconectarElServidor()');
    expect(desde).toBeGreaterThan(0);
    const cuerpo = servicio.slice(desde, servicio.indexOf('\n  }\n', desde));
    for (const paso of [
      'envio?.olvidar()',
      'Sesion.borrar(this, Bitacora.DESCONECTADO_POR_SERVIDOR)',
      'Vigia.cancelar(this)',
      'Avisos.desconectado(this)',
      'apagar(Bitacora.DESCONECTADO_POR_SERVIDOR)',
    ]) {
      expect(cuerpo, paso).toContain(paso);
    }
    // No deja pedido de reanudar: nada lo levanta hasta que el conductor se conecte.
    expect(cuerpo).not.toContain('pedirReanudar');
    expect(servicio).toMatch(
      /alDesconectar = \{\s*synchronized\(Sesion\) \{\s*val actual = vigente\(\)\s*if \(actual\?\.modo == Modo\.LIBRE && actual\.viajeId == null\) alDesconectarElServidor\(\)/,
    );
    // El envío solo corta por la regla (libre y «conectado» en falso), en el punto, el lote y el latido.
    const envio = sinComentarios(kotlin.Envio!);
    expect(envio).toMatch(
      /inicial\.modo == actual\.modo && actual\.viajeId == null &&\s*Reglas\.desconectoElServidor\(actual\.modo, conectadoDe\(cuerpo\)\)/,
    );
    expect(
      envio.match(/val actual = vigente\(datos\) \?: return Resultado\.SIN_SESION/g),
    ).toHaveLength(2);
    expect(envio.match(/if \(desconexionVigente\(datos, actual, r\.cuerpo\)\)/g)).toHaveLength(2);
    expect(envio.match(/alDesconectar\(\)/g)).toHaveLength(2);
    // Un campo que no es un sí o un no (o que no viene) no apaga nada.
    expect(envio).toContain('JSONObject(cuerpo).opt("conectado") as? Boolean');
    // El aviso: los dos textos, por el mismo número que los demás (uno solo a la vez).
    const avisos = kotlin.Avisos!;
    expect(avisos).toContain('"Quedaste desconectado. Toca para volver a recibir viajes"');
    expect(avisos).toContain('"You\'re offline. Tap to start receiving trips again"');
    expect(sinComentarios(avisos).match(/\.notify\(/g)).toHaveLength(1);
    // La marca es la misma en Kotlin y en Driver, que con ella no levanta nada desde atrás.
    expect(kotlin.Bitacora!).toContain(
      'const val DESCONECTADO_POR_SERVIDOR = "desconectado_por_servidor"',
    );
    expect(readFileSync(join(raiz, 'apps/repartidor/src/motorNativo.ts'), 'utf8')).toContain(
      "export const PARADO_DESCONECTADO_POR_SERVIDOR = 'desconectado_por_servidor';",
    );
    const fondo = readFileSync(join(raiz, 'apps/repartidor/src/ubicacionFondo.ts'), 'utf8');
    const rearmar = fondo.slice(fondo.indexOf('export async function rearmarDesdeFondo()'));
    expect(
      rearmar.indexOf('if (motorNativoDesconectadoPorServidor()) return false;'),
    ).toBeGreaterThan(0);
    expect(rearmar.indexOf('if (motorNativoDesconectadoPorServidor()) return false;')).toBeLessThan(
      rearmar.indexOf('iniciarConMotorNativo('),
    );
  });

  it('el ritmo de alguien quieto sale de lo que el servidor dice que guardó, nunca de darlo por hecho', () => {
    const envio = sinComentarios(kotlin.Envio!);
    // Una sola cuenta: la de la regla, con la hora del envío y la de la respuesta.
    expect(envio.match(/Reglas\.proximoQuieto\(/g)).toHaveLength(1);
    expect(envio).toContain(
      'Reglas.proximoQuieto(modo, guardado, faltaDe(cuerpo), enviadoEn, respondidoEn, primeraRespuestaEn)',
    );
    expect(envio).toContain('JSONObject(cuerpo).opt("guardado") as? Boolean');
    expect(envio).toContain('(JSONObject(cuerpo).opt("faltaS") as? Number)?.toLong()');
    // Sin respuesta no entra un punto por lectura: al encolar, el siguiente queda a 30 s.
    expect(envio).toContain('proximoQuietoEn = t + Reglas.REPETIR_SIN_CONFIRMAR_MS');
    // Lo que el servidor no dice se SUPONE: la palabra «confirmado» no vuelve a escribirse.
    expect(kotlin.Envio!).not.toMatch(/guardado confirmado/);
    expect(envio).toContain('"guardado supuesto (el servidor no lo dice)');
    // Y el servidor contesta con esos mismos nombres, sin consulta de más.
    const ruta = readFileSync(join(raiz, 'apps/servidor/src/rutas/operacion.ts'), 'utf8');
    expect(ruta).toContain('if (guardado) return { ok: true, guardado: true, ...conectado };');
    expect(ruta).toContain(
      'return { ok: true, guardado: false, ...(faltaS ? { faltaS } : {}), ...conectado };',
    );
    expect(ruta).toContain('guardado = (escrita?.meta?.changes ?? 0) > 0;');
    // «conectado» cuenta el trabajo en curso (Flex incluido) y no va cuando la ruta no lo sabe.
    expect(ruta).toContain(
      'if (Number(ficha.conectado) === 1 || ocupado === true) return { conectado: true };',
    );
    expect(ruta).toContain('return ocupado === false ? { conectado: false } : {};');
    expect(ruta).toContain(
      'EXISTS (SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?1) AS ocupado',
    );
  });

  it('el aviso de alerta sale UNA vez: mismo número, «solo avisar una vez», y no se vuelve a publicar si ya está', () => {
    const avisos = sinComentarios(kotlin.Avisos!);
    const desde = avisos.indexOf('private fun alerta(');
    const cuerpo = avisos.slice(desde, avisos.indexOf('\n  }\n', desde));
    expect(cuerpo).toContain('.setOnlyAlertOnce(true)');
    expect(cuerpo).toContain('.notify(ID_ALERTA, aviso)');
    // Antes de publicar se mira lo que ya está a la vista.
    const mira = cuerpo.indexOf('if (!Reglas.publicaAviso(alertaPuesta(ctx), texto)) return true');
    expect(mira).toBeGreaterThan(0);
    expect(mira).toBeLessThan(cuerpo.indexOf('.notify('));
    expect(avisos).toMatch(/activeNotifications\s*\.firstOrNull \{ it\.id == ID_ALERTA \}/);
    // Todos los avisos de alerta pasan por ahí: ninguno publica por su cuenta.
    expect(avisos.match(/\.notify\(/g)).toHaveLength(1);
  });

  it('las coordenadas del conductor nunca se escriben en el registro: solo precisión y edad', () => {
    const servicio = sinComentarios(kotlin.ServicioRastreo!);
    const desde = servicio.indexOf('private fun describir(');
    const cuerpo = servicio.slice(desde, servicio.indexOf('\n  )\n', desde));
    expect(cuerpo).toContain('l.precisionM');
    expect(cuerpo).toContain('l.edadAlRecibirMs');
    expect(cuerpo).not.toMatch(/\blat\b|\blng\b|latitude|longitude/);
    // En ninguna pieza una línea que anota o escribe al registro nombra la latitud o la longitud.
    for (const [pieza, texto] of Object.entries(kotlin)) {
      for (const linea of sinComentarios(texto).split('\n')) {
        if (/\b(anotar|medir|Log\.[a-z]|println)\(/.test(linea)) {
          expect(linea, pieza).not.toMatch(/\blat\b|\blng\b|latitude|longitude|\.lat\b|\.lng\b/);
        }
      }
    }
  });

  it('C-BITACORA-CORTES: de la muerte del proceso el lado nativo no lee ni el texto libre ni el código de salida', () => {
    const telefono = sinComentarios(kotlin.Telefono!);
    expect(telefono).not.toMatch(/\.description|\.status\b|"detalle"|"senal"/);
    const desde = telefono.indexOf('fun ultimaMuerte(');
    const cuerpo = telefono.slice(desde, telefono.indexOf('\n  }\n', desde));
    expect([...cuerpo.matchAll(/"(\w+)" to /g)].map((x) => x[1])).toEqual([
      'razon',
      'importancia',
      'en',
    ]);
    const tipo = leer(`${MODULO}/index.ts`);
    const muerte = tipo.slice(tipo.indexOf('export type MuerteNativa = {'));
    expect(muerte.slice(0, muerte.indexOf('};'))).not.toMatch(/detalle|senal/);
  });
});

describe('C-RESCATE-GPS: cuando Google repite una posición vieja o la red no contesta', () => {
  const servicio = sinComentarios(kotlin.ServicioRastreo!);
  const fuentes = sinComentarios(kotlin.FuenteUbicacion!);

  it('con los servicios de Google, la fuente lleva su rescate; el GPS se pide una vez y siempre se suelta', () => {
    expect(fuentes).toMatch(/return FuenteConRescate\(\s*principal = FuenteFused\(app\)/);
    const gps = fuentes.slice(
      fuentes.indexOf('class GpsUnaVez('),
      fuentes.indexOf('class FuenteSistema('),
    );
    expect(gps).toContain('postDelayed({ responder(null) }, topeMs)');
    expect(gps).toContain('gestor.removeUpdates(it)');
    expect(gps).toContain('ACCESS_FINE_LOCATION');
    expect(gps).toContain('isProviderEnabled(LocationManager.GPS_PROVIDER)');
    // Soltar va ANTES de contestar: nunca queda un oyente vivo detrás de la respuesta.
    expect(gps.indexOf('soltar()')).toBeLessThan(gps.indexOf('alTerminar('));
  });

  it('ningún oyente del sistema es una función suelta: en Android 10 o anterior tumbaría la app al apagar el GPS', () => {
    expect(fuentes).not.toMatch(/(?<!: )LocationListener \{/);
    for (const m of ['onProviderEnabled', 'onProviderDisabled', 'onStatusChanged'])
      expect(fuentes).toContain(`override fun ${m}(`);
  });

  it('la suscripción sana no se quita: ni porque una fresca no llegue ni porque vuelva la red', () => {
    expect(servicio).toContain('if (causa == "red" && !tocaReponerFuente()) return');
    expect(servicio).toMatch(/if \(causa == "callada"\) \{\s*if \(!tocaReponerFuente\(\)\) return/);
    // Una posición vieja repetida no demuestra que la suscripción sirva.
    expect(servicio).toContain('if (esBuena(lectura)) alLlegarLectura()');
  });

  it('la misma red que recupera la salida o deja de estar bloqueada cuenta como que volvió', () => {
    expect(servicio).toMatch(
      /onCapabilitiesChanged[\s\S]*?estadoRed\.alValidar\([\s\S]*?alVolver\(\)/,
    );
    expect(servicio).toMatch(
      /onBlockedStatusChanged[\s\S]*?estadoRed\.alBloquear\([\s\S]*?alVolver\(\)/,
    );
  });

  it('tras cada fallo de red el envío suelta las conexiones viejas, y tras varios le avisa a Android', () => {
    const http = sinComentarios(kotlin.TransporteOkHttp!);
    expect(http).toMatch(/catch \(e: IOException\) \{[\s\S]*?renovarRed\(\)[\s\S]*?throw e/);
    expect(servicio).toContain('reportNetworkConnectivity(red, false)');
    // Sin permisos nuevos: ni pedir otra red ni candados de wifi.
    for (const texto of Object.values(kotlin))
      expect(sinComentarios(texto)).not.toMatch(/requestNetwork\(|WifiLock|bindProcessToNetwork/);
  });

  it('lo del envío se llama desde su único hilo, también el aviso del rescate', () => {
    expect(servicio).toContain('enFila("rescate") { nuevoEnvio.alRescatar(sirvio) }');
  });

  it('el contacto mira la ubicación y el permiso de verdad, y su edad sale del reloj de arranque', () => {
    expect(servicio).toContain('ubicacionLista = { Fuentes.lista(this) }');
    expect(servicio).toContain('monotono = { SystemClock.elapsedRealtime() }');
    const lista = fuentes.slice(fuentes.indexOf('fun lista('), fuentes.indexOf('fun aLectura('));
    expect(lista).toMatch(/conPermiso\(ctx\) &&\s*LocationManagerCompat\.isLocationEnabled\(/);
    expect(fuentes).toContain('recibidaMono = SystemClock.elapsedRealtime()');
    // La espera de la suscripción sabe si hay un viaje en curso.
    expect(servicio).toContain('Sesion.leer(this)?.modo ?: Modo.LIBRE');
  });
});
