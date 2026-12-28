import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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

  it('sin alarmas exactas y sin el cuadro directo de exención de batería', () => {
    const todo = `${manifiesto}\n${codigo}`;
    for (const prohibido of [
      'SCHEDULE_EXACT_ALARM',
      'USE_EXACT_ALARM',
      'setExact',
      'setAlarmClock',
      'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
      'SYSTEM_ALERT_WINDOW',
    ]) {
      expect(todo, prohibido).not.toContain(prohibido);
    }
  });

  it('el módulo no trae dependencias que metan permisos por su cuenta', () => {
    const gradle = sinComentarios(leer(`${MODULO}/android/build.gradle`));
    const deps = [...gradle.matchAll(/^\s*(?:implementation|api)\s+'([^']+)'/gm)].map((m) => m[1]);
    expect(deps).toEqual(['androidx.core:core-ktx:1.13.1']);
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
    const enKotlin = [...kotlin.PuenteModule!.matchAll(/Function\("(\w+)"\)/g)].map((m) => m[1]);
    expect(enKotlin).toEqual(FUNCIONES);
    const tipo = leer(`${MODULO}/index.ts`);
    const enTs = [...tipo.slice(tipo.indexOf('type RastreoNativo = {')).matchAll(/^ {2}(\w+)\(/gm)]
      .map((m) => m[1])
      .filter((f) => f !== 'addListener');
    expect(enTs).toEqual(FUNCIONES);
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

describe('C-RASTREO-NATIVO: sale apagado', () => {
  it('el interruptor del motor nativo dice que no', () => {
    expect(sinComentarios(kotlin.Motor!)).toMatch(
      /fun encendido\(ctx: Context\): Boolean = false\b/,
    );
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
    expect(cuerpoDe('Sesion', 'fun debeRastrear(')).toMatch(
      /\{\s*if \(!Motor\.encendido\(ctx\)\) return false/,
    );
    expect(cuerpoDe('ArranqueReceiver', 'override fun onReceive(')).toContain(
      'if (!Sesion.debeRastrear(context)) return',
    );
    expect(cuerpoDe('DespertarFcm', 'fun alLlegar(')).toMatch(
      /\{\s*if \(!Sesion\.debeRastrear\(ctx\)\) return "sin_sesion"/,
    );
    // El servicio solo se pide desde un sitio.
    expect(codigo.match(/startForegroundService\(/g)).toHaveLength(1);
  });

  it('el esqueleto no guarda el token: eso llega cifrado en el paso 2', () => {
    const sesion = sinComentarios(kotlin.Sesion!);
    expect(sesion).not.toMatch(/SharedPreferences|getSharedPreferences|File\(|openFileOutput/);
  });

  it('Driver lo lleva instalado y ningún archivo de las apps lo usa todavía', () => {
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
    // Ningún archivo de código de las apps ni del paquete móvil lo importa ni nombra su módulo.
    const busca = spawnSync(
      'git',
      [
        'grep',
        '-lE',
        'rastreo-nativo|RastreoNativo',
        '--',
        'apps/*.ts',
        'apps/*.tsx',
        'apps/*.js',
        'packages/movil',
        'plugins',
      ],
      { cwd: raiz, encoding: 'utf8' },
    );
    // git grep sale con 1 cuando no encuentra nada; cualquier otra salida es un fallo de la búsqueda.
    expect([0, 1], busca.stderr).toContain(busca.status);
    const quienes = busca.stdout;
    expect(quienes.trim()).toBe('');
    expect(existsSync(join(raiz, 'apps/repartidor/src/ubicacionFondo.ts'))).toBe(true);
  });
});
