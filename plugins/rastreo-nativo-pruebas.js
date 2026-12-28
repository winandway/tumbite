// C-RASTREO-NATIVO (28 dic 2026) — todos los países · Driver Android, SOLO la copia de pruebas.
//
// Pone en el manifiesto de la app la marca que enciende el motor nativo de rastreo
// (packages/rastreo-nativo, `Motor.encendido`). Sin la marca, el motor nativo no arranca nunca y manda el
// de siempre (expo-location).
//
// NO va en la lista de plugins de app.json: lo aplica apps/repartidor/app.config.js únicamente cuando el
// perfil de compilación es «pruebas». El paquete de la tienda no la lleva, y una prueba lo exige
// (packages/compartido/src/rastreoNativoManifiesto.test.ts).
const { withAndroidManifest } = require('expo/config-plugins');

const MARCA = 'com.divoox.rastreo.MOTOR';
const SOLO_PRUEBAS = 'pruebas';

/** Agrega (o deja como estaba) la marca dentro de <application>. Devuelve el mismo manifiesto. */
function ponerMarca(manifiesto) {
  const app = manifiesto.manifest.application?.[0];
  if (!app) return manifiesto;
  const otras = (app['meta-data'] ?? []).filter((m) => m.$?.['android:name'] !== MARCA);
  app['meta-data'] = [...otras, { $: { 'android:name': MARCA, 'android:value': SOLO_PRUEBAS } }];
  return manifiesto;
}

const conMotorNativoDePruebas = (config) =>
  withAndroidManifest(config, (c) => {
    c.modResults = ponerMarca(c.modResults);
    return c;
  });

module.exports = conMotorNativoDePruebas;
module.exports.ponerMarca = ponerMarca;
module.exports.MARCA = MARCA;
module.exports.SOLO_PRUEBAS = SOLO_PRUEBAS;
