// La forma de compilar cualquier app de Divoox (C-COMPILA-EN-ESTA-MAC, 18 nov 2026): en esta Mac,
// gratis, con las credenciales de firma guardadas en Expo. La nube solo con --nube (se cobra).
// Uso: node scripts/tiendas/compilar.mjs <cliente|repartidor|restaurante> <android|ios> <perfil> [--nube]
//   perfiles: pruebas (APK de Android contra el sitio de pruebas), production, pruebas-tienda, simulador…
// Deja el archivo en apks-pruebas/<app>-<perfil>.<apk|aab|ipa|tar.gz> y dice la ruta al final.
// Subir a las tiendas es aparte: publicar-google-play.mjs / subir-google-play.mjs / compilar-ios.mjs.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import {
  archivoSinCamiones,
  archivoSinSdkMeta,
  archivoSinSonidos,
  autorizarCompilacion,
  entornoLocal,
  faltasDelPaquete,
  pidioNube,
} from './guardia-nube.mjs';
import {
  conTemporalPropio,
  direccionDePerfil,
  exigirDireccionOApartar,
} from './direccionesDelPaquete.mjs';
import { entornoNumeroCompilacion } from './numero-compilacion.mjs';
import { entornoDeVariante } from './variante.mjs';
import { sinCamiones } from '../../packages/compartido/camionesEnPaquete.cjs';

const APPS = ['cliente', 'repartidor', 'restaurante'];
const [app, plataforma, perfil] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!APPS.includes(app) || !['android', 'ios'].includes(plataforma) || !perfil) {
  console.error(
    'Uso: node scripts/tiendas/compilar.mjs <cliente|repartidor|restaurante> <android|ios> <perfil> [--nube]',
  );
  process.exit(2);
}
const raiz = process.cwd();
const config = JSON.parse(readFileSync(join(raiz, 'apps', app, 'eas.json'), 'utf8'));
const datos = new Map(Object.entries(config.build)).get(perfil);
if (!datos) {
  console.error(`El perfil «${perfil}» no existe en apps/${app}/eas.json.`);
  process.exit(2);
}
// C-PAQUETE-A-SU-SERVIDOR: a qué servidor tiene que hablarle; un perfil cruzado ni se compila.
let servidor;
try {
  servidor = direccionDePerfil(perfil, datos);
} catch (e) {
  console.error(e.message);
  process.exit(2);
}
const extension =
  plataforma === 'ios'
    ? datos.ios?.simulator
      ? 'tar.gz'
      : 'ipa'
    : datos.android?.buildType === 'apk'
      ? 'apk'
      : 'aab';
const salida = join(raiz, 'apks-pruebas', `${app}-${perfil}.${extension}`);
mkdirSync(join(raiz, 'apks-pruebas'), { recursive: true });
const nube = pidioNube();
// C-CAMIONES-FUERA-DE-TIENDA: solo Driver de Android, y solo aquí: a la nube de Expo la variable no llega.
const pideSinCamiones = sinCamiones();
if (pideSinCamiones && (app !== 'repartidor' || plataforma !== 'android' || nube)) {
  console.error('DIVOOX_CAMIONES=0 es solo para Driver de Android compilada en esta Mac.');
  process.exit(2);
}
autorizarCompilacion({ donde: nube ? 'nube' : 'local', app, plataforma, perfil });
// iPhone para teléfonos reales, aquí: el complemento firma-ios-local fija el certificado por huella.
const base = {
  ...entornoLocal(),
  // C-IPHONE-SOLO-VIAJES: el iPhone de la app de clientes se compila en la variante «viajes».
  ...entornoDeVariante(app, plataforma),
  ...(plataforma === 'ios' && !nube && extension === 'ipa' ? { DIVOOX_FIRMA_IOS_LOCAL: '1' } : {}),
};
// C-VERSION-VISIBLE: versión 0.1.<compilación> en Android (en la nube de Expo la variable no llega).
const env = {
  ...base,
  ...entornoNumeroCompilacion({
    cwd: join(raiz, 'apps', app),
    plataforma,
    perfil,
    datosPerfil: datos,
    env: base,
  }),
};
// C-PAQUETE-A-SU-SERVIDOR: cada compilación con su propia memoria temporal, nunca la de otra.
conTemporalPropio(env, (envPropio) =>
  execFileSync(
    'npx',
    [
      'eas-cli',
      'build',
      '--platform',
      plataforma,
      '--profile',
      perfil,
      '--non-interactive',
      ...(nube ? ['--wait'] : ['--local', '--output', salida]),
    ],
    { cwd: join(raiz, 'apps', app), env: envPropio, stdio: 'inherit' },
  ),
);
// Comprobación del archivo de Android: si salió con el relleno en vez de la llave del mapa, no sirve.
if (!nube && plataforma === 'android') {
  const manifiesto = execFileSync(
    'unzip',
    [
      '-p',
      salida,
      extension === 'aab' ? 'base/manifest/AndroidManifest.xml' : 'AndroidManifest.xml',
    ],
    { maxBuffer: 20 * 1024 * 1024 },
  );
  // C-COMPILA-CON-LLAVE-REAL: ni relleno ni, en Divoox y Driver, un manifiesto sin llave de Google.
  // C-MERCHANT-SIN-LIVEKIT: Merchant tampoco puede traer la pieza de llamadas.
  const faltasManifiesto = faltasDelPaquete(app, manifiesto);
  if (faltasManifiesto.includes('livekit')) {
    renameSync(salida, `${salida}.CON-LIVEKIT`);
    console.error(
      `\nMerchant salió con la pieza de llamadas (LiveKit), que no usa. Quedó apartada: ${salida}.CON-LIVEKIT`,
    );
    process.exit(1);
  }
  if (faltasManifiesto.length > 0) {
    renameSync(salida, `${salida}.SIN-MAPA`);
    console.error(
      `\nLa compilación salió SIN la llave del mapa. Quedó apartada: ${salida}.SIN-MAPA`,
    );
    process.exit(1);
  }
  console.log('Comprobado: el archivo lleva la llave del mapa, no el relleno.');
  // C-EAS-SIN-IGNORADOS: Divoox y Driver tienen que llevar el SDK de Meta adentro, no solo en el manifiesto.
  if (archivoSinSdkMeta(app, salida)) {
    renameSync(salida, `${salida}.SIN-META`);
    console.error(`\nLa compilación salió SIN el SDK de Meta. Quedó apartada: ${salida}.SIN-META`);
    process.exit(1);
  }
  if (app !== 'restaurante') console.log('Comprobado: el archivo lleva el SDK de Meta.');
  // C-SONIDOS-EN-EL-PAQUETE: todos los sonidos que declara la app van adentro.
  const sinSonido = archivoSinSonidos(app, salida, raiz);
  if (sinSonido.length > 0) {
    renameSync(salida, `${salida}.SIN-SONIDOS`);
    console.error(
      `\nLa compilación salió SIN estos sonidos: ${sinSonido.join(', ')}. Quedó apartada: ${salida}.SIN-SONIDOS`,
    );
    process.exit(1);
  }
  console.log('Comprobado: el archivo lleva todos los sonidos de la app.');
  // C-CAMIONES-FUERA-DE-TIENDA: lo que se pidió es lo que salió.
  if (app === 'repartidor') {
    if (archivoSinCamiones(salida) !== pideSinCamiones) {
      renameSync(salida, `${salida}.CAMIONES-AL-REVES`);
      console.error(
        `\nLa compilación no salió ${pideSinCamiones ? 'SIN' : 'CON'} Camiones, como se pidió. Quedó apartada: ${salida}.CAMIONES-AL-REVES`,
      );
      process.exit(1);
    }
    console.log(`Comprobado: el archivo va ${pideSinCamiones ? 'SIN' : 'CON'} Camiones.`);
  }
}
// C-PAQUETE-A-SU-SERVIDOR: la tienda nunca hacia pruebas, pruebas nunca hacia producción. Las que
// llevan el cliente de desarrollo no traen el código adentro: no hay nada que mirar.
if (!nube && !datos.developmentClient) {
  try {
    exigirDireccionOApartar(salida, servidor);
  } catch (e) {
    console.error(`\n${e.message}`);
    process.exit(1);
  }
  console.log(`Comprobado: el archivo le habla a ${servidor}.`);
}
console.log(nube ? '\nListo en la nube de Expo.' : `\nListo: ${salida}`);
