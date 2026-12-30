// C-COMPILA-EN-ESTA-MAC (18 nov 2026, Richard vía Gerencia): Expo marcó 317 dólares en compilaciones
// en un período contra 45 incluidos. Desde ese día TODA compilación se hace en esta Mac
// (`eas build --local`, gratis). La nube de Expo solo si lo local falla, con la bandera explícita
// `--nube` y avisando. Esta pieza es la única puerta: niega la nube sin la bandera y cuenta las
// compilaciones de cada día en ~/.config/tumbite/compilaciones/AAAA-MM-DD.txt.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const BANDERA_NUBE = '--nube';

const carpeta = () =>
  process.env.DIVOOX_COMPILACIONES_DIR ?? join(homedir(), '.config', 'tumbite', 'compilaciones');
const hoy = (ahora = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}`;
};

/** ¿Pidieron la nube a propósito? Solo vale la bandera escrita en el comando. */
export const pidioNube = (argumentos = process.argv.slice(2)) => argumentos.includes(BANDERA_NUBE);

/** Las compilaciones de un día: cuántas en esta Mac y cuántas en la nube. */
export function contarDelDia(ahora = new Date()) {
  const archivo = join(carpeta(), `${hoy(ahora)}.txt`);
  const lineas = existsSync(archivo)
    ? readFileSync(archivo, 'utf8').split('\n').filter(Boolean)
    : [];
  const nube = lineas.filter((l) => l.split(' ')[1] === 'nube').length;
  return { local: lineas.length - nube, nube, total: lineas.length };
}

/**
 * Se llama ANTES de lanzar cualquier compilación. `donde` es 'local' o 'nube'. La nube sin la
 * bandera se niega con un error; todo lo que pasa queda anotado y contado.
 */
export function autorizarCompilacion({ donde, app, plataforma, perfil, argumentos, ahora }) {
  if (donde !== 'local' && donde !== 'nube') throw new Error(`Lugar desconocido: ${donde}`);
  if (donde === 'nube' && !pidioNube(argumentos))
    throw new Error(
      `Compilación en la nube de Expo NEGADA (${app}, ${plataforma}, ${perfil}): cuesta dinero. ` +
        `Se compila en esta Mac. Solo si lo local falla, repite el comando con ${BANDERA_NUBE} ` +
        'y avisa a Gerencia (C-COMPILA-EN-ESTA-MAC).',
    );
  mkdirSync(carpeta(), { recursive: true, mode: 0o700 });
  const momento = ahora ?? new Date();
  appendFileSync(
    join(carpeta(), `${hoy(momento)}.txt`),
    `${momento.toISOString()} ${donde} ${app} ${plataforma} ${perfil}\n`,
    { mode: 0o600 },
  );
  const cuenta = contarDelDia(momento);
  console.log(
    `Compilaciones de hoy: ${cuenta.total} (${cuenta.local} en esta Mac, ${cuenta.nube} en la nube de Expo).`,
  );
  if (donde === 'nube')
    console.log('AVISO: esta compilación va a la nube de Expo y se cobra. Avisa a Gerencia.');
  return cuenta;
}

/**
 * Lo que la nube de Expo le pone a cada compilación y esta Mac no tiene sola: el archivo de avisos
 * de Android (google-services.json) y la llave del mapa. Sin ellos la app compila, pero sale SIN
 * mapa (queda el texto de relleno en el manifiesto) y SIN avisos al celular: pasó el 18 nov con las
 * primeras compilaciones locales. Se leen de ~/.config/tumbite y, si falta alguno, NO se compila.
 */
export function llaveMapaIphone(dir) {
  const archivo = join(dir, 'google-maps-ios-key');
  if (!existsSync(archivo)) return {};
  const llave = readFileSync(archivo, 'utf8').trim();
  return llave ? { GOOGLE_MAPS_IOS_KEY: llave } : {};
}

export function entornoLocal(base = process.env) {
  const dir = base.DIVOOX_CONFIG_DIR ?? join(homedir(), '.config', 'tumbite');
  const servicios = join(dir, 'google-services.json');
  const llave = join(dir, 'google-maps-android-key');
  for (const f of [servicios, llave, join(dir, 'expo-token')])
    if (!existsSync(f))
      throw new Error(
        `Falta ${f}: sin ese archivo la app saldría sin mapa o sin avisos. No se compila.`,
      );
  const mapa = readFileSync(llave, 'utf8').trim();
  if (!/^AIza[0-9A-Za-z_-]{20,}$/.test(mapa))
    throw new Error(`La llave del mapa guardada en ${llave} no parece una llave de Google.`);
  return {
    ...base,
    EXPO_TOKEN: readFileSync(join(dir, 'expo-token'), 'utf8').trim(),
    GOOGLE_SERVICES_JSON: servicios,
    GOOGLE_MAPS_ANDROID_KEY: mapa,
    // C-MAPA-GOOGLE-EN-IPHONE: opcional. El día que exista ~/.config/tumbite/google-maps-ios-key (la
    // llave de «Maps SDK for iOS», que crea Richard), las compilaciones de iPhone salen con el mapa
    // de Google. Sin el archivo no cambia nada: el iPhone sigue con el mapa de Apple.
    ...llaveMapaIphone(dir),
    // C-META-MEDICION: el token de cliente del SDK de Meta (Divoox y Driver). Opcional: sin él la app
    // compila igual, pero no mide los anuncios (plugins/meta-sdk-android.js lo avisa).
    ...tokenClienteMeta(base),
    // Sin Java no se frena aquí: esto también prepara las compilaciones de iPhone, que no lo usan.
    ...(base.JAVA_HOME || !buscarJava() ? {} : { JAVA_HOME: buscarJava() }),
    ANDROID_HOME: base.ANDROID_HOME ?? join(homedir(), 'Library', 'Android', 'sdk'),
    EXPO_NO_CAPABILITY_SYNC: '1',
  };
}

/** Dónde queda Java 17 en cada Mac: Homebrew con chip Apple, Homebrew con Intel y el instalador Temurin. */
const LUGARES_JAVA = [
  '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home',
  '/usr/local/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home',
  join(homedir(), 'Library/Java/JavaVirtualMachines/temurin-17.jdk/Contents/Home'),
  '/Library/Java/JavaVirtualMachines/temurin-17.jdk/Contents/Home',
];
const buscarJava = (existe = existsSync, lugares = LUGARES_JAVA) => lugares.find((p) => existe(p));
export function javaDeEstaMac(existe = existsSync, lugares = LUGARES_JAVA) {
  const java = buscarJava(existe, lugares);
  if (!java) throw new Error('No está Java 17 en esta computadora: sin él no se compila Android.');
  return java;
}

/** ~/.config/divoox/meta-client-token (Panel de apps de Meta → Configuración → Avanzada). */
export function tokenClienteMeta(base = process.env) {
  const f = join(base.DIVOOX_META_DIR ?? join(homedir(), '.config', 'divoox'), 'meta-client-token');
  if (!existsSync(f)) return {};
  const t = readFileSync(f, 'utf8').trim();
  return /^[0-9a-f]{32}$/i.test(t) ? { META_CLIENT_TOKEN: t } : {};
}

/** El texto de relleno que queda en el manifiesto cuando la app se compiló sin la llave del mapa. */
export const RELLENO_MAPA = 'PON_AQUI_LA_LLAVE_DE_GOOGLE_MAPS';

/** ¿El archivo compilado de Android lleva el relleno en vez de la llave? (APK o AAB, ya en memoria). */
export function llevaRelleno(bytesDelManifiesto) {
  const b = Buffer.from(bytesDelManifiesto);
  return (
    b.includes(Buffer.from(RELLENO_MAPA, 'utf8')) ||
    b.includes(Buffer.from(RELLENO_MAPA, 'utf16le'))
  );
}

/**
 * C-MAPA-EN-LA-SUBIDA (6 dic 2026, auditor de tiendas): las apps que pintan el mapa nativo de Google
 * (su app.json trae googleMaps) y lo que le falta al manifiesto de un paquete para subir a la tienda:
 * «relleno» (salió sin la llave) o «sin-llave» (ni siquiera trae una llave de Google). Vacío = sube.
 */
export const APPS_CON_MAPA = ['cliente', 'repartidor'];
export function faltasDelPaquete(app, bytesDelManifiesto) {
  const b = Buffer.from(bytesDelManifiesto);
  const tiene = (t) => b.includes(Buffer.from(t, 'utf8')) || b.includes(Buffer.from(t, 'utf16le'));
  const faltas = [];
  if (llevaRelleno(b)) faltas.push('relleno');
  else if (APPS_CON_MAPA.includes(app) && !tiene('AIza')) faltas.push('sin-llave');
  // C-MERCHANT-SIN-LIVEKIT (22 dic 2026): Merchant no llama; si trae el servicio de proyección de
  // LiveKit, se coló la pieza de llamadas con sus permisos y la tienda lo rechaza.
  if (app === 'restaurante' && (tiene('livekit') || tiene('mediaProjection')))
    faltas.push('livekit');
  return faltas;
}

/**
 * C-EAS-SIN-IGNORADOS (2 dic 2026): Divoox 0.1.76 y Driver 0.1.87 se compilaron con los datos de Meta en
 * el manifiesto pero SIN el SDK (la compilación de Expo dejó fuera packages/meta-eventos/android por la
 * regla «android/» de .gitignore). Las apps que miden con Meta y la clase que tiene que estar adentro.
 */
export const APPS_CON_META = ['cliente', 'repartidor'];
export const CLASE_SDK_META = 'Lcom/facebook/appevents/AppEventsLogger;';

/** ¿A esta app de Android le falta el SDK de Meta? Recibe el código compilado (los .dex) ya en memoria. */
export function faltaSdkMeta(app, dexes) {
  if (!APPS_CON_META.includes(app)) return false;
  const clase = Buffer.from(CLASE_SDK_META, 'utf8');
  return !dexes.some((d) => Buffer.from(d).includes(clase));
}

/** Lee los .dex de un AAB o APK y dice si le falta el SDK de Meta (solo Divoox y Driver lo llevan). */
export function archivoSinSdkMeta(app, ruta) {
  const lista = execFileSync('unzip', ['-Z1', ruta], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  })
    .split('\n')
    .filter((n) => /(^|\/)classes\d*\.dex$/.test(n));
  const dexes = lista.map((n) =>
    execFileSync('unzip', ['-p', ruta, n], { maxBuffer: 512 * 1024 * 1024 }),
  );
  return faltaSdkMeta(app, dexes);
}

/**
 * C-SONIDOS-EN-EL-PAQUETE (27 dic 2026): Divoox salió desde el 5 dic sin sus sonidos: el optimizador
 * quita los recursos que solo se piden por su nombre, y la app sonaba con el tono normal del teléfono.
 * Se compara por contenido, no por nombre: en el APK, Android acorta los nombres de los archivos.
 */
const huella = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** C-CAMIONES-FUERA-DE-TIENDA: ¿la configuración que va dentro del paquete dice «sin Camiones»? */
export function configSinCamiones(textoConfig) {
  return JSON.parse(textoConfig).extra?.camiones === false;
}

/** Lo mismo, abriendo un AAB o APK. */
export function archivoSinCamiones(ruta) {
  const dentro = ruta.endsWith('.aab') ? 'base/assets/app.config' : 'assets/app.config';
  return configSinCamiones(
    execFileSync('unzip', ['-p', ruta, dentro], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }),
  );
}

/** Los sonidos que la app declara y que no están entre los del paquete (nombre de cada uno). */
export function sonidosQueFaltan(declarados, sonidosDelPaquete) {
  const dentro = new Set(sonidosDelPaquete.map(huella));
  return declarados.filter((s) => !dentro.has(huella(s.bytes))).map((s) => s.nombre);
}

/** Los sonidos que declara apps/<app>/app.json en expo-notifications, con su contenido. */
export function sonidosDeclarados(app, raiz) {
  const carpetaApp = join(raiz, 'apps', app);
  const { plugins } = JSON.parse(readFileSync(join(carpetaApp, 'app.json'), 'utf8')).expo;
  const avisos = plugins.find((p) => Array.isArray(p) && p[0] === 'expo-notifications');
  return (avisos?.[1]?.sounds ?? []).map((ruta) => ({
    nombre: ruta.split('/').pop(),
    bytes: readFileSync(join(carpetaApp, ruta)),
  }));
}

/** Abre un AAB o APK y dice qué sonidos de la app no lleva dentro. Vacío = están todos. */
export function archivoSinSonidos(app, ruta, raiz) {
  const nombres = execFileSync('unzip', ['-Z1', ruta], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  })
    .split('\n')
    .filter((n) => /(^|\/)res\/.*\.wav$/.test(n));
  return sonidosQueFaltan(
    sonidosDeclarados(app, raiz),
    nombres.map((n) => execFileSync('unzip', ['-p', ruta, n], { maxBuffer: 64 * 1024 * 1024 })),
  );
}
