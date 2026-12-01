// C-META-MEDICION (30 nov 2026): el SDK de Meta en Android (solo App Events, módulo propio
// packages/meta-eventos). Pone en el manifiesto lo que el SDK lee al arrancar, como pide la guía
// oficial «Getting Started with the Facebook SDK for Android»:
//   com.facebook.sdk.ApplicationId  → @string/facebook_app_id
//   com.facebook.sdk.ClientToken    → @string/facebook_client_token
//   com.facebook.sdk.AutoLogAppEventsEnabled = true (instalación y aperturas, solas)
//   com.facebook.sdk.AdvertiserIDCollectionEnabled = true
// El ID de la app («Divoox Avisos», portafolio Windoce LLC) es público; el token de cliente llega en
// META_CLIENT_TOKEN al compilar (guardia-nube.mjs lo lee de ~/.config/divoox/meta-client-token).
// Sin token, la app compila igual pero SIN el SDK encendido (nada se mide y nada falla).
const { withAndroidManifest, withStringsXml, AndroidConfig } = require('expo/config-plugins');

const APP_ID_DIVOOX = '4777570312472846';

function metaDatos(appId, conToken) {
  return [
    ['com.facebook.sdk.ApplicationId', '@string/facebook_app_id'],
    ...(conToken ? [['com.facebook.sdk.ClientToken', '@string/facebook_client_token']] : []),
    ['com.facebook.sdk.AutoLogAppEventsEnabled', 'true'],
    ['com.facebook.sdk.AdvertiserIDCollectionEnabled', 'true'],
    // Sin token el SDK no arranca solo (evita avisos y llamadas sin sentido).
    ['com.facebook.sdk.AutoInitEnabled', conToken ? 'true' : 'false'],
  ].filter(() => Boolean(appId));
}

/** El manifiesto con los datos del SDK (una sola vez cada uno). */
function conMetaEnManifiesto(manifiesto, appId, conToken) {
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifiesto);
  const lista = Array.isArray(app['meta-data']) ? app['meta-data'] : [];
  const datos = metaDatos(appId, conToken);
  const nombres = new Set(datos.map(([n]) => n));
  const resto = lista.filter((m) => !nombres.has(m?.$?.['android:name']));
  app['meta-data'] = [
    ...resto,
    ...datos.map(([n, v]) => ({ $: { 'android:name': n, 'android:value': v } })),
  ];
  return manifiesto;
}

function conCadenas(cadenas, appId, token) {
  const poner = [['facebook_app_id', appId], ...(token ? [['facebook_client_token', token]] : [])];
  let r = cadenas;
  for (const [nombre, valor] of poner)
    r = AndroidConfig.Strings.setStringItem(
      [{ $: { name: nombre, translatable: 'false' }, _: valor }],
      r,
    );
  return r;
}

module.exports = function metaSdkAndroid(config, opciones = {}) {
  const appId = opciones.appId ?? process.env.META_APP_ID ?? APP_ID_DIVOOX;
  const token = (process.env.META_CLIENT_TOKEN ?? '').trim();
  const conToken = /^[0-9a-f]{32}$/i.test(token);
  if (!conToken && process.env.EAS_BUILD_PROFILE === 'production')
    console.warn('meta-sdk-android: sin META_CLIENT_TOKEN, esta compilación NO mide los anuncios.');
  config = withStringsXml(config, (c) => {
    c.modResults = conCadenas(c.modResults, appId, conToken ? token : null);
    return c;
  });
  return withAndroidManifest(config, (c) => {
    c.modResults = conMetaEnManifiesto(c.modResults, appId, conToken);
    return c;
  });
};
module.exports.conMetaEnManifiesto = conMetaEnManifiesto;
module.exports.APP_ID_DIVOOX = APP_ID_DIVOOX;
