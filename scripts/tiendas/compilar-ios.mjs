// Apps de iPhone (30 oct 2026): compila con EAS para la App Store y la envía a App Store Connect
// (TestFlight y revisión), sin escribir la contraseña de Apple: usa la llave de la API de App Store
// Connect guardada UNA vez en ~/.config/tumbite/apple-asc/ (AuthKey.p8, key-id, issuer-id, team-id).
// Ojo: la primera compilación de cada app necesitó responder a mano las preguntas de credenciales
// de EAS (ya quedaron guardadas en Expo); desde ahora corre sin preguntas.
// Uso: node scripts/tiendas/compilar-ios.mjs [--solo-enviar] [--nube] [cliente|repartidor|restaurante ...]
// Desde el 18 nov 2026 compila SIEMPRE en esta Mac (C-COMPILA-EN-ESTA-MAC); la nube de Expo solo con
// --nube, que se cobra y se avisa a Gerencia.
// --solo-enviar: no compila; envía a App Store Connect la última compilación ya terminada.
// --pruebas (11 nov 2026, pedido de Richard para probar con sus iPhone): compila con el perfil
// «pruebas-tienda», que habla con el SITIO DE PRUEBAS (Stripe en modo prueba, tarjeta 4242), y la
// deja en TestFlight. Cada número de compilación de pruebas queda anotado en
// ~/.config/tumbite/ios-compilaciones-de-pruebas y `enviar-revision-ios.mjs` se niega a mandar
// una de esas a la revisión de la tienda (C-IOS-PRUEBAS-NO-A-REVISION).
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { autorizarCompilacion, pidioNube } from './guardia-nube.mjs';
import { entornoDeVariante } from './variante.mjs';
import { conTemporalPropio, direccionDePerfil, exigirDireccion } from './direccionesDelPaquete.mjs';
import { revisarIpaAntesDeEnviar } from './revisar-paquete-viajes.mjs';

const APPS = ['cliente', 'repartidor', 'restaurante'];
const soloEnviar = process.argv.includes('--solo-enviar');
// Por defecto compila en esta Mac (gratis) y envía ese archivo; --nube pide la nube de Expo.
const local = !pidioNube();
const pruebas = process.argv.includes('--pruebas');
const perfil = pruebas ? 'pruebas-tienda' : 'production';
const archivo = (app) =>
  join(process.cwd(), 'apks-pruebas', `${app}${pruebas ? '-pruebas' : ''}.ipa`);
const pedidas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const apps = pedidas.length ? pedidas : APPS;
const dir = join(homedir(), '.config', 'tumbite', 'apple-asc');
const leer = (f) => readFileSync(join(dir, f), 'utf8').trim();
for (const f of ['AuthKey.p8', 'key-id', 'issuer-id', 'team-id'])
  if (!existsSync(join(dir, f))) {
    console.error(
      `Falta ${f} en ${dir}: la llave de la API de App Store Connect no está guardada.`,
    );
    process.exit(2);
  }
const env = {
  ...process.env,
  EXPO_TOKEN: readFileSync(join(homedir(), '.config', 'tumbite', 'expo-token'), 'utf8').trim(),
  EXPO_ASC_API_KEY_PATH: join(dir, 'AuthKey.p8'),
  EXPO_ASC_KEY_ID: leer('key-id'),
  EXPO_ASC_ISSUER_ID: leer('issuer-id'),
  EXPO_APPLE_TEAM_ID: leer('team-id'),
  EXPO_APPLE_TEAM_TYPE: 'COMPANY_OR_ORGANIZATION',
  // Las capacidades (notificaciones, Apple Pay) ya se configuraron en el portal de Apple.
  EXPO_NO_CAPABILITY_SYNC: '1',
  // Compilando aquí, el complemento firma-ios-local fija el certificado de firma por su huella.
  ...(local ? { DIVOOX_FIRMA_IOS_LOCAL: '1' } : {}),
};
for (const app of apps) {
  if (!APPS.includes(app)) {
    console.error(`App desconocida: ${app}`);
    process.exit(2);
  }
  console.log(
    `\n── ${app}: ${soloEnviar ? 'enviando' : 'compilando para iPhone y enviando'} a App Store Connect…`,
  );
  // Apple rechaza (ITMS-90189) un número de compilación repetido: se envía SIEMPRE la compilación
  // que se acaba de hacer, por su id, nunca «la última» (que puede ser una ya enviada).
  let idCompilacion = null;
  let numeroNube = null;
  if (!soloEnviar)
    autorizarCompilacion({ donde: local ? 'local' : 'nube', app, plataforma: 'ios', perfil });
  if (!soloEnviar && !local) {
    const salida = execFileSync(
      'npx',
      [
        'eas-cli',
        'build',
        '--platform',
        'ios',
        '--profile',
        perfil,
        '--non-interactive',
        '--wait',
        '--json',
      ],
      {
        cwd: join(process.cwd(), 'apps', app),
        // C-IPHONE-SOLO-VIAJES: el iPhone de la app de clientes va en la variante «viajes».
        env: { ...env, ...entornoDeVariante(app, 'ios') },
        stdio: ['ignore', 'pipe', 'inherit'],
        encoding: 'utf8',
      },
    );
    const hecha = JSON.parse(salida)[0];
    idCompilacion = hecha?.id ?? null;
    numeroNube = hecha?.appBuildVersion ?? null;
    if (!idCompilacion) {
      console.error(`${app}: EAS no devolvió el id de la compilación; no se envía nada.`);
      process.exit(1);
    }
  } else if (!soloEnviar)
    // C-PAQUETE-A-SU-SERVIDOR: cada compilación con su propia memoria temporal.
    conTemporalPropio({ ...env, ...entornoDeVariante(app, 'ios') }, (envPropio) =>
      execFileSync(
        'npx',
        [
          'eas-cli',
          'build',
          '--platform',
          'ios',
          '--profile',
          perfil,
          '--non-interactive',
          ...(local ? ['--local', '--output', archivo(app)] : ['--wait']),
        ],
        {
          cwd: join(process.cwd(), 'apps', app),
          // C-IPHONE-SOLO-VIAJES: el iPhone de la app de clientes va en la variante «viajes».
          env: envPropio,
          stdio: 'inherit',
        },
      ),
    );
  if (pruebas) {
    // El número de esta compilación queda anotado ANTES de enviarla: nunca irá a revisión.
    // En la nube, el número lo dice Expo; en esta Mac, se lee del archivo compilado.
    const numero =
      numeroNube ??
      execFileSync(
        'sh',
        [
          '-c',
          `unzip -p "${archivo(app)}" 'Payload/*.app/Info.plist' | plutil -extract CFBundleVersion raw -`,
        ],
        { encoding: 'utf8' },
      ).trim();
    if (!/^\d+$/.test(String(numero))) {
      console.error(`${app}: no pude leer el número de la compilación de pruebas; no se envía.`);
      process.exit(1);
    }
    appendFileSync(
      join(homedir(), '.config', 'tumbite', 'ios-compilaciones-de-pruebas'),
      `${app} ${numero}\n`,
      { mode: 0o600 },
    );
    console.log(`${app}: compilación de PRUEBAS número ${numero} (sitio de pruebas).`);
  }
  // C-IPHONE-SOLO-VIAJES (condición del auditor de tiendas): la app de clientes solo sale hacia Apple
  // desde un archivo que se pueda abrir y revisar aquí, también con --solo-enviar. Un cliente.ipa
  // viejo y completo, o una compilación de la nube que no se puede mirar, no se envían.
  if (app === 'cliente') {
    if (!local) {
      console.error(
        'C-IPHONE-SOLO-VIAJES: la app de clientes se envía a Apple solo desde el archivo compilado en esta Mac, que se revisa antes. Con --nube no se envía.',
      );
      process.exit(1);
    }
    try {
      const numero = revisarIpaAntesDeEnviar(archivo(app));
      console.log(`cliente: paquete revisado (solo viajes), compilación ${numero}.`);
    } catch (e) {
      console.error(e instanceof Error ? e.message : String(e));
      process.exit(1);
    }
  }
  // C-PAQUETE-A-SU-SERVIDOR: el archivo de esta Mac se abre antes de enviarlo, también con --solo-enviar.
  if (local) {
    try {
      const perfiles = JSON.parse(
        readFileSync(join(process.cwd(), 'apps', app, 'eas.json'), 'utf8'),
      ).build;
      exigirDireccion(
        archivo(app),
        direccionDePerfil(perfil, new Map(Object.entries(perfiles)).get(perfil)),
      );
    } catch (e) {
      console.error(e instanceof Error ? e.message : String(e));
      process.exit(1);
    }
  }
  // Envío a TestFlight: la llave va en eas.json SOLO durante el envío y el archivo vuelve a quedar
  // exactamente como estaba (los identificadores de la llave nunca entran al repositorio).
  const ruta = join(process.cwd(), 'apps', app, 'eas.json');
  const original = readFileSync(ruta, 'utf8');
  const config = JSON.parse(original);
  Object.assign(config.submit.production.ios, {
    ascApiKeyPath: join(dir, 'AuthKey.p8'),
    ascApiKeyIssuerId: leer('issuer-id'),
    ascApiKeyId: leer('key-id'),
  });
  try {
    writeFileSync(ruta, JSON.stringify(config, null, 2));
    execFileSync(
      'npx',
      [
        'eas-cli',
        'submit',
        '--platform',
        'ios',
        ...(local
          ? ['--path', archivo(app)]
          : idCompilacion
            ? ['--id', idCompilacion]
            : ['--latest']),
        '--profile',
        'production',
        '--non-interactive',
      ],
      {
        cwd: join(process.cwd(), 'apps', app),
        // C-IPHONE-SOLO-VIAJES: el iPhone de la app de clientes va en la variante «viajes».
        env: { ...env, ...entornoDeVariante(app, 'ios') },
        stdio: 'inherit',
      },
    );
  } finally {
    writeFileSync(ruta, original);
  }
}
console.log('\nListo: las compilaciones quedaron en App Store Connect (TestFlight).');
