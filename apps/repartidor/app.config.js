// Avisos y mapa de Android (26 oct 2026). EAS entrega como secretos de la organización
// windoce-llc el google-services.json del proyecto divoox-apps (GOOGLE_SERVICES_JSON) y la llave
// del mapa restringida a nuestras apps (GOOGLE_MAPS_ANDROID_KEY). Ninguno va al repositorio.
// Sin las variables, la app compila igual pero sin avisos ni mapa en Android.
// C-APK-PRUEBAS (8 nov 2026): las compilaciones del perfil «pruebas» (apuntan a staging) llevan
// «PRUEBAS» en el nombre visible para no confundirlas con las de la tienda. Producción no cambia.
const esPruebas = process.env.EAS_BUILD_PROFILE === 'pruebas';

// C-ENLACES-ABREN-APP (29 nov 2026): los enlaces de divoox.com que son de esta app la abren en su
// pantalla (Universal Links en iPhone, App Links verificados en Android). Sale de la pieza única
// packages/compartido/src/enlacesApp.ts (archivo generado enlaces-apps.json).
const { enlacesDelPerfil } = require('../../packages/compartido/enlacesPerfil.cjs');
// C-COMPILA-CON-LLAVE-REAL: una compilación de Android sin la llave real del mapa se para aquí.
const { exigirLlaveMapaReal } = require('../../packages/compartido/llaveMapa.cjs');
// C-MAPA-GOOGLE-EN-IPHONE: con GOOGLE_MAPS_IOS_KEY en la compilación, el iPhone sale con el mapa de
// Google en los mapas de manejo. Sin la variable no cambia nada.
const { conMapaGoogleEnIphone } = require('../../packages/compartido/mapaIphone.cjs');
// Producción declara solo divoox.com (C-ENLACES-SIN-PRUEBAS-EN-PRODUCCION).
const enlaces = enlacesDelPerfil(
  require('../../packages/compartido/enlaces-apps.json').repartidor,
  esPruebas || /staging\.tumbite\.com/.test(process.env.EXPO_PUBLIC_API_URL ?? ''),
);

// C-VERSION-VISIBLE (18 nov 2026): la versión visible de la tienda es 0.1.<número de compilación>
// (0.1.47 para la compilación 47), con el MISMO número que versionCode / buildNumber. Ese número lo
// pone EAS al compilar (appVersionSource «remote» + autoIncrement); los guiones de compilar
// (scripts/tiendas/numero-compilacion.mjs) lo consultan antes y lo pasan en DIVOOX_NUMERO_COMPILACION.
// Sin la variable (nube de Expo, compilaciones a mano), la de app.json; lo que se lee en la app
// sigue siendo exacto porque sale del número nativo (packages/movil/src/version.tsx).
const versionDeCompilacion = (version) => {
  const n = process.env.DIVOOX_NUMERO_COMPILACION;
  return /^\d{1,9}$/.test(n ?? '') && /^\d+\.\d+\.\d+$/.test(version ?? '')
    ? version.replace(/\.\d+$/, `.${n}`)
    : version;
};

// C-RASTREO-NATIVO (28 dic 2026): el interruptor de compilación del motor nativo de rastreo. Con
// «motor» en false (motor-nativo.json o DIVOOX_MOTOR_NATIVO=0) el paquete sale sin servicio, sin
// receptores, sin marca y sin permisos nuevos. Con el motor dentro lo usan todos (C-MOTOR-UNICO).
const conMotorNativo = require('../../plugins/rastreo-nativo-android.js');
const motorNativo = conMotorNativo.opcionesMotor(process.env, require('./motor-nativo.json'));
// C-CAMIONES-FUERA-DE-TIENDA: con DIVOOX_CAMIONES=0 el paquete sale sin la sección Camiones.
const {
  conCamionesSegunElInterruptor,
} = require('../../packages/compartido/camionesEnPaquete.cjs');
const segunElInterruptor = (config) =>
  conCamionesSegunElInterruptor(motorNativo.motor ? conMotorNativo(config, motorNativo) : config);

// PRUEBA DE TRANSISTOR: con DIVOOX_MOTOR_PRUEBA sale una copia de comparación, contra el sitio de pruebas.
const { copiaDePrueba, conCopiaDePrueba } = require('../../plugins/prueba-motor-android.js');
const copia = copiaDePrueba(process.env);
const segunLaCopia = (config) => (copia ? conCopiaDePrueba(config, copia) : config);

module.exports = ({ config }) =>
  segunElInterruptor(
    segunLaCopia(
      conMapaGoogleEnIphone(
        exigirLlaveMapaReal({
          ...config,
          version: versionDeCompilacion(config.version),
          name: esPruebas ? `${config.name} PRUEBAS` : config.name,
          ios: {
            ...config.ios,
            associatedDomains: enlaces.associatedDomains,
          },
          android: {
            ...config.android,
            intentFilters: enlaces.intentFilters,
            ...(process.env.GOOGLE_SERVICES_JSON
              ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }
              : {}),
            config: {
              ...config.android?.config,
              ...(process.env.GOOGLE_MAPS_ANDROID_KEY
                ? { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_KEY } }
                : {}),
            },
          },
        }),
      ),
    ),
  );
