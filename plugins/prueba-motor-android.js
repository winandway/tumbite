// PRUEBA DE TRANSISTOR (30 dic 2026; rama fase-prueba-transistor, NUNCA a main ni a las tiendas).
// Las dos copias de comparación de Driver: «transistor» (el SDK) y «propio» (nuestro motor, medido igual).
// Se instalan junto a la publicada, apuntan solo al sitio de pruebas y salen de depuración con el
// JavaScript dentro, para que anden en la calle sin la computadora.
const {
  withAppBuildGradle,
  withAndroidManifest,
  withMainApplication,
} = require('expo/config-plugins');

const STAGING = 'https://staging.tumbite.com';
const COPIAS = {
  transistor: { nombre: 'PRUEBAS Transistor', paquete: 'com.windoce.tumbite.driver.dev' },
  propio: { nombre: 'PRUEBAS Nuestro', paquete: 'com.windoce.tumbite.driver.propio.dev' },
};
const CUADRO = 'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS';

/** null = una compilación normal de Driver: nada cambia. */
function copiaDePrueba(entorno) {
  const motor = entorno.DIVOOX_MOTOR_PRUEBA;
  if (!motor) return null;
  const copia = new Map(Object.entries(COPIAS)).get(motor);
  if (!copia) throw new Error(`DIVOOX_MOTOR_PRUEBA desconocido: ${motor}`);
  if (entorno.EXPO_PUBLIC_API_URL !== STAGING)
    throw new Error(`Las copias de prueba solo van contra ${STAGING}`);
  if (entorno.EXPO_PUBLIC_MOTOR_PRUEBA !== motor)
    throw new Error('EXPO_PUBLIC_MOTOR_PRUEBA y DIVOOX_MOTOR_PRUEBA tienen que decir lo mismo');
  // Se dice siempre: motor-nativo.json trae el nuestro encendido.
  if (entorno.DIVOOX_MOTOR_NATIVO !== (motor === 'propio' ? '1' : '0'))
    throw new Error(
      'Un solo motor por copia: DIVOOX_MOTOR_NATIVO va en 1 con «propio» y en 0 con «transistor»',
    );
  return { motor, ...copia };
}

const cambiar = (texto, busca, pone, que) => {
  const r = texto.replace(busca, pone);
  if (r === texto) throw new Error(`prueba-motor-android: no encontré ${que}`);
  return r;
};

function conCopiaDePrueba(config, copia) {
  const base = {
    ...config,
    name: copia.nombre,
    scheme: `divoox-prueba-${copia.motor}`,
    android: {
      ...config.android,
      package: copia.paquete,
      // Los enlaces de divoox.com son de la app publicada.
      intentFilters: [],
      permissions: [...(config.android?.permissions ?? []), CUADRO],
      blockedPermissions: [
        ...(config.android?.blockedPermissions ?? []),
        // El SDK los declara; sin detección de actividad, horarios ni sus atajos a ajustes no hacen falta.
        'android.permission.ACTIVITY_RECOGNITION',
        'com.google.android.gms.permission.ACTIVITY_RECOGNITION',
        'com.huawei.hms.permission.ACTIVITY_RECOGNITION',
        'android.permission.SCHEDULE_EXACT_ALARM',
        'oppo.permission.OPPO_COMPONENT_SAFE',
        'com.huawei.permission.external_app_settings.USE_COMPONENT',
      ],
    },
    plugins: [
      ...(config.plugins ?? []),
      ...(copia.motor === 'transistor'
        ? [
            'react-native-background-geolocation',
            [
              'expo-gradle-ext-vars',
              { googlePlayServicesLocationVersion: '21.3.0', tslocationmanagerVersion: '4.8.+' },
            ],
          ]
        : []),
    ],
  };
  // Los avisos de Google son de la app publicada: sin su archivo, esta copia no los recibe.
  delete base.android.googleServicesFile;
  let c = withAppBuildGradle(base, (m) => {
    m.modResults.contents = cambiar(
      m.modResults.contents,
      /^react \{/m,
      'react {\n    // Depuración con el JavaScript dentro.\n    debuggableVariants = []',
      'el bloque react',
    );
    return m;
  });
  c = withMainApplication(c, (m) => {
    // Nunca busca la computadora: carga lo que lleva dentro.
    m.modResults.contents = cambiar(
      m.modResults.contents,
      'getDefaultReactHost(\n      context = applicationContext,',
      'getDefaultReactHost(\n      context = applicationContext,\n      useDevSupport = false,',
      'el arranque de React Native',
    );
    return m;
  });
  return withAndroidManifest(c, (m) => {
    // Sin copias de seguridad ni nada nuevo; la puerta local habla en claro solo dentro del teléfono.
    m.modResults.manifest.application[0].$['android:usesCleartextTraffic'] = 'true';
    return m;
  });
}

module.exports = { copiaDePrueba, conCopiaDePrueba, COPIAS };
