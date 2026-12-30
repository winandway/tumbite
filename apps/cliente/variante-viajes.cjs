/* global module, process */
// C-IPHONE-SOLO-VIAJES (11 dic 2026, Richard por Gerencia; condiciones del auditor de tiendas).
// La variante «viajes» de la app de clientes: solo viajes en Moto y en Carro. Se elige AL COMPILAR con
// EXPO_PUBLIC_DIVOOX_VARIANTE=viajes. Aquí vive todo lo que cambia en la configuración nativa:
//   · las rutas salen de src/app-viajes (comida, tiendas, Plus, tarjetas de regalo, referidos y envíos
//     no entran al paquete);
//   · los textos de los permisos hablan solo de viajes.
// Richard decidió que la compilación de iPhone de la app de clientes es SIEMPRE esta variante; Android
// y la web conservan la completa. `exigirVarianteDeIphone` no deja compilar un iPhone con la completa.

const VARIANTE_VIAJES = 'viajes';
const RAIZ_RUTAS_VIAJES = 'src/app-viajes';

const PERMISOS_VIAJES = {
  ubicacion:
    'Divoox uses your location to set your pickup point and to show you your driver on the map. It is also used to confirm rides paid with ride credit or Divoox balance, and to alert our team if you use the emergency button.',
  fotos:
    'Divoox uses your photos so you can attach a picture when you contact support, or add a photo of your pickup spot so your driver can find you.',
  camara:
    'Divoox uses the camera to take a photo of your pickup spot so your driver can find you, and to attach a picture when you contact support.',
  microfono: 'Divoox uses the microphone only during an in-app call with your driver.',
};

// Complementos nativos que la variante NO lleva: el dictado de Divoox One, el escáner de etiquetas de
// paquetes y el video de los tutoriales. Sin ellos tampoco va su permiso. Sus librerías se sacan del
// iPhone en `package.json` (`expo.autolinking.ios.exclude`): el iPhone solo se arma en esta variante.
const COMPLEMENTOS_FUERA = ['expo-speech-recognition', 'expo-camera', 'expo-video'];
/** Los textos de permisos de un complemento, con las palabras de la variante. */
const PERMISO_DE = {
  photosPermission: PERMISOS_VIAJES.fotos,
  cameraPermission: PERMISOS_VIAJES.camara,
  microphonePermission: PERMISOS_VIAJES.microfono,
  locationWhenInUsePermission: PERMISOS_VIAJES.ubicacion,
};

// Marcas que solo existen en pantallas que la variante «viajes» NO lleva. `revisar-paquete-viajes.mjs`
// las busca dentro del paquete ya armado: si aparece una, esa pantalla viajó y el paquete no sirve.
// `varianteViajes.test.ts` comprueba que cada marca existe de verdad en la variante completa.
const MARCAS_PROHIBIDAS = [
  'lista-restaurantes',
  'te-puede-gustar',
  'restaurante-cabecera',
  'nota-recarga',
  'aviso-recarga',
  'plus-pronto',
  'invitar-pronto',
  'marcar-casa',
  'empresas-panel',
  'carga-y-mudanzas',
  // C-MOTOCARRO: la tarjeta del Motocarro tampoco viaja en la variante del iPhone.
  'opcion-motocarro',
  'ir-divoox-plus',
  'ir-tarjetas-regalo',
  'ir-invitar-amigo',
  'ir-mis-paquetes',
  'chip-comida',
  // C-DIVOOX-ONE: el asistente que manda texto a una IA externa no viaja en el iPhone.
  'one-entrada',
  'one-pantalla',
];
// Marca que solo existe en la portada de la variante «viajes»: tiene que estar en el paquete.
const MARCA_OBLIGATORIA = 'portada-viajes';

const esViajes = (env = process.env) => env.EXPO_PUBLIC_DIVOOX_VARIANTE === VARIANTE_VIAJES;

/** La plataforma que pide una orden de Expo («-p ios», «--platform ios», «--platform=ios»). */
function plataformaPedida(argv) {
  const lista = argv.map(String);
  const pegada = lista.find((a) => a.startsWith('--platform='));
  if (pegada) return pegada.slice('--platform='.length);
  const i = lista.findIndex((a) => a === '-p' || a === '--platform');
  return i < 0 ? null : (lista.at(i + 1) ?? '');
}

/**
 * ¿Esto arma la app para iPhone? Vale para EAS, para «expo prebuild» y «expo run:ios», y para el
 * empaquetado que Xcode corre al compilar a mano («expo export:embed --platform ios»).
 */
function armaParaIphone(env = process.env, argv = process.argv) {
  if (env.EAS_BUILD_PLATFORM === 'ios') return true;
  if (argv.includes('run:ios')) return true;
  const p = plataformaPedida(argv);
  // «prebuild» sin plataforma prepara las dos.
  if (argv.includes('prebuild')) return p !== 'android';
  if (argv.includes('export:embed')) return p === 'ios';
  if (argv.includes('export')) return p === null || p === 'ios' || p === 'all';
  return false;
}

/** Armar el iPhone de la app de clientes sin la variante «viajes» se para aquí, por el camino que sea. */
function exigirVarianteDeIphone(env = process.env, argv = process.argv) {
  if (armaParaIphone(env, argv) && !esViajes(env))
    throw new Error(
      'C-IPHONE-SOLO-VIAJES: la app de clientes para iPhone se arma SIEMPRE en la variante «viajes» ' +
        '(EXPO_PUBLIC_DIVOOX_VARIANTE=viajes). Compílala con scripts/tiendas/compilar.mjs, ' +
        'compilar-ios.mjs o simulador-ios.sh, que ya la ponen. No se arma.',
    );
}

/** La configuración de Expo con lo que cambia en la variante «viajes». No toca la completa. */
function aplicarVarianteViajes(config, env = process.env) {
  if (!esViajes(env)) return config;
  const textos = new Map(Object.entries(PERMISO_DE));
  const nombreDe = (p) => (Array.isArray(p) ? p[0] : p);
  const plugins = (config.plugins ?? [])
    .filter((p) => !COMPLEMENTOS_FUERA.includes(nombreDe(p)))
    .map((p) => {
      if (!Array.isArray(p)) return p;
      // Un permiso apagado (`false`) se queda apagado.
      const opciones = Object.entries(p[1] ?? {}).map(([k, v]) => [
        k,
        typeof v === 'string' ? (textos.get(k) ?? v) : v,
      ]);
      return [p[0], Object.fromEntries(opciones)];
    });
  return {
    ...config,
    plugins,
    ios: {
      ...config.ios,
      infoPlist: {
        ...config.ios?.infoPlist,
        NSLocationWhenInUseUsageDescription: PERMISOS_VIAJES.ubicacion,
      },
    },
    locales: { ...config.locales, es: './idiomas/es-viajes.json' },
    extra: {
      ...config.extra,
      variante: VARIANTE_VIAJES,
      // expo-router: las rutas de esta variante.
      router: { ...config.extra?.router, root: RAIZ_RUTAS_VIAJES },
    },
  };
}

module.exports = {
  VARIANTE_VIAJES,
  RAIZ_RUTAS_VIAJES,
  PERMISOS_VIAJES,
  COMPLEMENTOS_FUERA,
  MARCAS_PROHIBIDAS,
  MARCA_OBLIGATORIA,
  esViajes,
  armaParaIphone,
  exigirVarianteDeIphone,
  aplicarVarianteViajes,
};
