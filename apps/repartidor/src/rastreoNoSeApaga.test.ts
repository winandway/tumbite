import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  DIVULGACION_CADA_MS,
  TEXTOS_DIVULGACION_FONDO,
  accionPermisoFondo,
  debeRearmarDesdeFondo,
  esAvisoDespertar,
  necesitaDivulgacionFondo,
} from '@tumbite/compartido';
import { pedirDivulgacion } from './divulgacionFondo';

/**
 * C-RASTREO-NO-SE-APAGA (15 dic 2026, orden de Richard: «vamos a cumplir las leyes de Google, lo que
 * pida») — todos los países · Driver Android. Ficha:
 * docs/investigaciones-rea/2026-12-15-desconexiones-conductor.md.
 *
 * Este candado falla si alguien quita:
 *  - el permiso «Permitir todo el tiempo» (o lo vuelve a bloquear), con su divulgación de Google;
 *  - la notificación fija del servicio de ubicación (foregroundService) o pone killServiceOnDestroy;
 *  - el parche de expo-location que levanta el servicio con su notificación desde atrás;
 *  - el arranque al encender el teléfono o al actualizar la app, y el pulso de 15 minutos.
 * Rojo comprobado (15 dic 2026): con app.json, ubicacionFondo.ts y node_modules de antes, fallan.
 */
const raiz = join(__dirname, '../../..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const requerir = createRequire(__filename);
const plugin = requerir(join(raiz, 'plugins/rastreo-fondo-android.js')) as {
  conManifiesto: (m: unknown) => {
    manifest: {
      'uses-permission'?: { $: Record<string, string> }[];
      application: { receiver?: { $: Record<string, string>; 'intent-filter': unknown[] }[] }[];
    };
  };
  conPulsoAlArrancar: (f: string, p: string) => string;
  conWorkManager: (g: string) => string;
  fuentesKotlin: (p: string) => Record<string, string>;
};
const parche = requerir(join(raiz, 'scripts/parches/expoLocationRastreo.cjs')) as {
  MARCA: string;
  RUTA_CONSUMER: string;
  RUTA_SERVICE: string;
  CAMBIOS_CONSUMER: { ancla: string; nuevo: string }[];
  CAMBIOS_SERVICE: { ancla: string; nuevo: string }[];
  aplicarA: (archivo: string, cambios: { ancla: string; nuevo: string }[]) => boolean;
  carpetasExpoLocation: (raiz: string) => string[];
};

describe('C-RASTREO-NO-SE-APAGA: el permiso «Permitir todo el tiempo»', () => {
  const app = JSON.parse(leer('apps/repartidor/app.json')) as {
    expo: {
      android: { permissions: string[]; blockedPermissions: string[] };
      plugins: (string | [string, Record<string, unknown>])[];
    };
  };
  it('Driver declara la ubicación de fondo, el servicio de ubicación y el arranque al encender', () => {
    const { permissions, blockedPermissions } = app.expo.android;
    for (const p of [
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'RECEIVE_BOOT_COMPLETED',
    ])
      expect(permissions).toContain(p);
    expect(blockedPermissions).not.toContain('android.permission.ACCESS_BACKGROUND_LOCATION');
    expect(blockedPermissions).not.toContain('android.permission.RECEIVE_BOOT_COMPLETED');
    const loc = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-location') as [
      string,
      Record<string, unknown>,
    ];
    expect(loc[1].isAndroidBackgroundLocationEnabled).toBe(true);
    expect(loc[1].isAndroidForegroundServiceEnabled).toBe(true);
    expect(app.expo.plugins).toContain('../../plugins/rastreo-fondo-android');
  });

  it('se pide como exige Google: primero la divulgación propia, después el permiso del sistema', () => {
    const src = leer('apps/repartidor/src/ubicacionFondo.ts');
    const div = src.indexOf('await pedirDivulgacion(accion)');
    const pedir = src.indexOf('await Location.requestBackgroundPermissionsAsync()', div);
    expect(div).toBeGreaterThan(-1);
    expect(pedir).toBeGreaterThan(div);
    expect(src).toMatch(/if \(!\(await pedirDivulgacion\(accion\)\)\) return;/);
    expect(src).toMatch(
      /Platform\.OS === 'android' && textos\.explicacion\) await pedirUbicacionTodoElTiempo/,
    );
    expect(leer('apps/repartidor/src/app/_layout.tsx')).toMatch(/<DivulgacionFondo \/>/);
  });

  it('sin la pantalla de divulgación montada, nunca se pide (la respuesta es «no»)', async () => {
    expect(await pedirDivulgacion('pedir')).toBe(false);
  });

  it('la divulgación dice qué, para qué y cuándo, con la frase de la política, en los dos idiomas', () => {
    expect(TEXTOS_DIVULGACION_FONDO.en.frase).toMatch(/collects location data/);
    expect(TEXTOS_DIVULGACION_FONDO.en.frase).toMatch(/even when the app is closed or not in use/);
    expect(TEXTOS_DIVULGACION_FONDO.es.frase).toMatch(/recopila datos de tu ubicación/);
    expect(TEXTOS_DIVULGACION_FONDO.es.frase).toMatch(
      /incluso cuando la app está cerrada o no se está usando/,
    );
    for (const t of [TEXTOS_DIVULGACION_FONDO.es, TEXTOS_DIVULGACION_FONDO.en]) {
      expect(t.puntos).toHaveLength(4);
      expect(t.instruccion).toMatch(/todo el tiempo|all the time/);
    }
  });

  it('se muestra en Android sin el permiso, como mucho una vez por hora, y nunca a quien ya lo dio', () => {
    const base = {
      plataforma: 'android',
      primerPlano: true,
      fondo: { granted: false },
      ultimaVezEn: null,
      ahora: 10 * DIVULGACION_CADA_MS,
    };
    expect(necesitaDivulgacionFondo(base)).toBe(true);
    expect(necesitaDivulgacionFondo({ ...base, fondo: { granted: true } })).toBe(false);
    expect(necesitaDivulgacionFondo({ ...base, plataforma: 'ios' })).toBe(false);
    expect(necesitaDivulgacionFondo({ ...base, primerPlano: false })).toBe(false);
    expect(necesitaDivulgacionFondo({ ...base, ultimaVezEn: base.ahora - 60_000 })).toBe(false);
    expect(
      necesitaDivulgacionFondo({ ...base, ultimaVezEn: base.ahora - DIVULGACION_CADA_MS }),
    ).toBe(true);
    expect(accionPermisoFondo({ canAskAgain: true })).toBe('pedir');
    expect(accionPermisoFondo({ canAskAgain: false })).toBe('ajustes');
  });
});

describe('C-RASTREO-NO-SE-APAGA: el servicio siempre en primer plano, con su notificación fija', () => {
  it('las opciones del servicio llevan foregroundService y nunca killServiceOnDestroy', () => {
    const src = leer('apps/repartidor/src/ubicacionFondo.ts');
    const i = src.indexOf('function opcionesRastreo(');
    const cuerpo = src.slice(i, src.indexOf('\n}\n', i));
    expect(cuerpo).toMatch(/foregroundService: \{\s*notificationTitle: textos\.titulo/);
    expect(cuerpo).toMatch(/pausesUpdatesAutomatically: false/);
    expect(cuerpo).toMatch(/timeInterval: 15_000/);
    expect(src).not.toMatch(/killServiceOnDestroy:\s*true/);
    // Las tres vías (app delante, relevo desde A+B y despertar desde atrás) usan la misma pieza.
    expect(src.match(/startLocationUpdatesAsync\(/g)).toHaveLength(3);
    expect(
      src.match(/startLocationUpdatesAsync\(TAREA_UBICACION, opcionesRastreo\(textos\)\)/g),
    ).toHaveLength(3);
  });

  it('el parche de expo-location está aplicado en la librería instalada', () => {
    const carpetas = parche.carpetasExpoLocation(raiz);
    expect(carpetas.length).toBeGreaterThan(0);
    for (const c of carpetas) {
      const consumer = readFileSync(join(c, parche.RUTA_CONSUMER), 'utf8');
      const servicio = readFileSync(join(c, parche.RUTA_SERVICE), 'utf8');
      for (const x of parche.CAMBIOS_CONSUMER) expect(consumer).toContain(x.nuevo);
      for (const x of parche.CAMBIOS_SERVICE) expect(servicio).toContain(x.nuevo);
    }
  });

  it('el parche, sobre la librería original, levanta el servicio desde atrás y vuelve solo a primer plano', () => {
    const [c] = parche.carpetasExpoLocation(raiz);
    if (!c) throw new Error('sin expo-location');
    const dir = mkdtempSync(join(tmpdir(), 'parche-'));
    for (const [ruta, cambios] of [
      [parche.RUTA_CONSUMER, parche.CAMBIOS_CONSUMER],
      [parche.RUTA_SERVICE, parche.CAMBIOS_SERVICE],
    ] as const) {
      // La librería tal como viene de npm: se deshace el parche y se vuelve a aplicar.
      let original = readFileSync(join(c, ruta), 'utf8');
      for (const x of cambios) original = original.replace(x.nuevo, x.ancla);
      expect(original).not.toContain(parche.MARCA);
      const f = join(dir, ruta.split('/').at(-1) ?? 'f.kt');
      writeFileSync(f, original);
      expect(parche.aplicarA(f, [...cambios])).toBe(true);
      expect(parche.aplicarA(f, [...cambios])).toBe(false);
    }
    const consumer = readFileSync(join(dir, 'LocationTaskConsumer.kt'), 'utf8');
    expect(consumer).toMatch(
      /!AppForegroundedSingleton\.isForegrounded && !divooxPuedeDesdeFondo\(\)/,
    );
    expect(consumer).toMatch(/ACCESS_BACKGROUND_LOCATION/);
    const servicio = readFileSync(join(dir, 'LocationTaskService.kt'), 'utf8');
    expect(servicio).toMatch(/divooxVolverAPrimerPlano\(\)\s*\n\s*divooxRestaurarTareas\(\)/);
    expect(servicio).toMatch(/FOREGROUND_SERVICE_TYPE_LOCATION/);
  });

  it('el parche se aplica al instalar y al compilar Driver', () => {
    const pkg = JSON.parse(leer('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts.postinstall).toMatch(/scripts\/parches\/aplicar\.cjs/);
    expect(leer('plugins/rastreo-fondo-android.js')).toMatch(/aplicarParche\(raiz\)/);
    expect(existsSync(join(raiz, 'scripts/parches/aplicar.cjs'))).toBe(true);
  });
});

describe('C-TAREA-DEFINIDA-AL-ARRANCAR: las tareas existen aunque no haya pantalla', () => {
  it('el diseño raíz importa las tareas de ubicación en su primera línea de código', () => {
    // Con REA (15 dic): revivido sin pantalla, «No task registered» y 90 ubicaciones sin procesar.
    const codigo = leer('apps/repartidor/src/app/_layout.tsx')
      .split('\n')
      .filter((l) => l.trim() && !l.trim().startsWith('//'));
    expect(codigo[0]).toBe("import '../ubicacionFondo';");
    // Sin pantalla, Expo Router no evalúa las rutas (ni el diseño raíz): la entrada propia carga
    // las tareas antes que Expo Router (visto en el emulador tras reiniciar, 15 dic).
    expect(JSON.parse(leer('apps/repartidor/package.json')).main).toBe('./index.ts');
    const entrada = leer('apps/repartidor/index.ts')
      .split('\n')
      .filter((l) => l.trim() && !l.trim().startsWith('//'));
    expect(entrada).toEqual(["import './src/ubicacionFondo';", "import 'expo-router/entry';"]);
    const fondo = leer('apps/repartidor/src/ubicacionFondo.ts');
    // Definidas en el nivel del módulo, nunca dentro de un componente o una función.
    expect(fondo).toMatch(/^TaskManager\.defineTask\(TAREA_UBICACION,/m);
  });

  it('expo-location se compila desde su código (si no, el parche no entra en el APK)', () => {
    // Visto en el emulador (15 dic): Expo trae expo-location YA COMPILADA (local-maven-repo) y Gradle
    // usaba esa copia: el APK salía sin el parche y Android decía «Foreground location task cannot be
    // started while the app is in the background!» al revivir. buildFromSource obliga al código fuente.
    const pkg = JSON.parse(leer('apps/repartidor/package.json'));
    expect(pkg.expo?.autolinking?.android?.buildFromSource).toContain('expo-location');
  });
});

describe('C-RASTREO-NO-SE-APAGA: vuelve solo al encender, al actualizar y con el pulso', () => {
  it('el manifiesto lleva el receptor de encendido y actualización y sus permisos', () => {
    const m = plugin.conManifiesto({
      manifest: { $: {}, application: [{ $: { 'android:name': '.MainApplication' } }] },
    });
    const permisos = (m.manifest['uses-permission'] ?? []).map((p) => p.$['android:name']);
    for (const p of [
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.FOREGROUND_SERVICE_LOCATION',
    ])
      expect(permisos).toContain(p);
    const receptor = m.manifest.application[0]?.receiver?.find(
      (r) => r.$['android:name'] === '.rastreo.ArranqueRastreoReceiver',
    );
    expect(receptor).toBeDefined();
    const acciones = JSON.stringify(receptor?.['intent-filter']);
    expect(acciones).toContain('android.intent.action.BOOT_COMPLETED');
    expect(acciones).toContain('android.intent.action.MY_PACKAGE_REPLACED');
  });

  it('el pulso es de 15 minutos, se programa al arrancar y solo levanta a quien sigue en línea', () => {
    const k = plugin.fuentesKotlin('com.windoce.tumbite.driver');
    const revivir = k['RastreoRevivir.kt'] ?? '';
    expect(revivir).toMatch(
      /PeriodicWorkRequestBuilder<PulsoRastreoWorker>\(15, TimeUnit\.MINUTES\)/,
    );
    expect(revivir).toMatch(/if \(!enLinea\(app\)\) return/);
    expect(revivir).toMatch(/if \(!permisoFondo\(app\)\) return/);
    expect(revivir).toMatch(/startForegroundService\(intent\)/);
    expect(revivir).toContain('"tumbite-ubicacion-fondo"');
    expect(k['PulsoRastreoWorker.kt']).toMatch(
      /RastreoRevivir\.revivir\(applicationContext, "pulso"\)/,
    );
    expect(k['ArranqueRastreoReceiver.kt']).toMatch(/RastreoRevivir\.revivir\(context/);
    const main = plugin.conPulsoAlArrancar(
      'class MainApplication {\n  override fun onCreate() {\n    super.onCreate()\n  }\n}',
      'com.windoce.tumbite.driver',
    );
    expect(main).toMatch(
      /super\.onCreate\(\)\n.*\n\s*com\.windoce\.tumbite\.driver\.rastreo\.RastreoRevivir\.programarPulso\(this\)/,
    );
    expect(plugin.conWorkManager('dependencies {\n}')).toMatch(/androidx\.work:work-runtime/);
  });

  it('desde atrás solo se rearma en Android, en línea, con sesión y con «Permitir todo el tiempo»', () => {
    const base = {
      plataforma: 'android',
      modo: 'libre' as const,
      conSesion: true,
      permisoFondo: true,
    };
    expect(debeRearmarDesdeFondo(base)).toBe(true);
    expect(debeRearmarDesdeFondo({ ...base, modo: 'activo' })).toBe(true);
    expect(debeRearmarDesdeFondo({ ...base, modo: 'apagado' })).toBe(false);
    expect(debeRearmarDesdeFondo({ ...base, conSesion: false })).toBe(false);
    expect(debeRearmarDesdeFondo({ ...base, permisoFondo: false })).toBe(false);
    expect(debeRearmarDesdeFondo({ ...base, plataforma: 'ios' })).toBe(false);
  });

  it('reconoce el aviso silencioso del servidor en las dos formas que entrega Android', () => {
    expect(esAvisoDespertar({ data: { tipo: 'rearmar_ubicacion' } })).toBe(true);
    expect(esAvisoDespertar({ data: { dataString: '{"tipo":"rearmar_ubicacion"}' } })).toBe(true);
    expect(esAvisoDespertar({ data: { body: '{"tipo":"rearmar_ubicacion"}' } })).toBe(true);
    expect(esAvisoDespertar({ data: { tipo: 'oferta_pedido' } })).toBe(false);
    expect(esAvisoDespertar({ data: { dataString: 'no-json' } })).toBe(false);
    expect(esAvisoDespertar(null)).toBe(false);
  });
});
