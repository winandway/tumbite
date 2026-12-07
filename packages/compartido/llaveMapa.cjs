/* global module, process */
// C-COMPILA-CON-LLAVE-REAL (6 dic 2026, Gerencia): Driver 0.1.90 llegó a la tienda con el relleno
// «PON_AQUI_LA_LLAVE_DE_GOOGLE_MAPS» en vez de la llave del mapa: el mapa nativo de Android no cargaba.
// El relleno vive en app.json y solo se reemplaza si la compilación trae GOOGLE_MAPS_ANDROID_KEY.
// Esta pieza la llaman los app.config.js de las tres apps: dentro de una compilación de Android
// (EAS_BUILD, en esta Mac o en la nube de Expo), si la configuración final lleva mapa y su llave falta
// o no es una llave de Google, la compilación se PARA con un error claro, antes de compilar nada.
const LLAVE_GOOGLE = /^AIza[0-9A-Za-z_-]{20,}$/;

function esCompilacionAndroid(env) {
  const enEas = /^(1|true)$/i.test(String(env.EAS_BUILD ?? ''));
  return enEas && String(env.EAS_BUILD_PLATFORM ?? 'android').toLowerCase() !== 'ios';
}

function exigirLlaveMapaReal(config, env = process.env) {
  if (!esCompilacionAndroid(env)) return config;
  const mapa = config?.android?.config?.googleMaps;
  if (mapa === undefined) return config; // la app no pinta el mapa nativo (Merchant)
  const llave = String(mapa?.apiKey ?? '').trim();
  if (!LLAVE_GOOGLE.test(llave))
    throw new Error(
      `NO SE COMPILA ${config?.name ?? 'la app'}: la llave del mapa de Android ${
        llave ? `es «${llave.slice(0, 12)}…», no una llave de Google` : 'falta'
      }. Sin ella la app sale sin mapa. Compila con node scripts/tiendas/compilar.mjs (lee ` +
        '~/.config/tumbite/google-maps-android-key) o pon GOOGLE_MAPS_ANDROID_KEY en la compilación.',
    );
  return config;
}

module.exports = { exigirLlaveMapaReal, LLAVE_GOOGLE };
