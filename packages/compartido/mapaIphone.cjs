/* global module, process */
// C-MAPA-GOOGLE-EN-IPHONE (26 dic 2026, Richard tras su prueba de Carro en Novi) — todos los países.
// En iPhone las apps dibujan el mapa de Apple, y los términos de Google no dejan poner su ruta ahí:
// por eso el iPhone veía una raya recta. Con esta pieza, que llaman los app.config.js de Divoox y de
// Driver, una compilación de iPhone que traiga GOOGLE_MAPS_IOS_KEY (la llave de «Maps SDK for iOS»)
// sale con el mapa de Google en los mapas de viaje y con la marca `extra.mapaGoogleIphone`, que es la
// que las pantallas leen para pintar la ruta por las calles. SIN la variable no cambia NADA: ni un
// paquete nuevo, ni una línea de la configuración. Encender el servicio en Google es de Richard.
// La misma forma de llave que exige llaveMapa.cjs para Android.
const LLAVE_GOOGLE = /^AIza[0-9A-Za-z_-]{20,}$/;

function llaveDeAndroid(config, env) {
  const android = String(
    env.GOOGLE_MAPS_ANDROID_KEY ?? config?.android?.config?.googleMaps?.apiKey ?? '',
  ).trim();
  return LLAVE_GOOGLE.test(android) ? { androidGoogleMapsApiKey: android } : {};
}

function conMapaGoogleEnIphone(config, env = process.env) {
  const llave = String(env.GOOGLE_MAPS_IOS_KEY ?? '').trim();
  if (!llave) return config;
  if (!LLAVE_GOOGLE.test(llave))
    throw new Error(
      `NO SE COMPILA ${config?.name ?? 'la app'}: GOOGLE_MAPS_IOS_KEY no es una llave de Google. ` +
        'Quita la variable (sale con el mapa de Apple) o pon la llave de «Maps SDK for iOS».',
    );
  return {
    ...config,
    ios: { ...config.ios, config: { ...config.ios?.config, googleMapsApiKey: llave } },
    plugins: [
      ...(config.plugins ?? []),
      // OJO: este complemento BORRA la llave de Android del manifiesto si no se la pasan. Por eso
      // recibe también la de Android (la misma que ya lleva la configuración).
      ['react-native-maps', { iosGoogleMapsApiKey: llave, ...llaveDeAndroid(config, env) }],
    ],
    extra: { ...config.extra, mapaGoogleIphone: true },
  };
}

module.exports = { conMapaGoogleEnIphone };
