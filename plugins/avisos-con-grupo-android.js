// C-AVISO-CON-GRUPO (27 dic 2026) — todos los países · Android. La app que lleva este plugin no se compila
// sin el parche de expo-notifications (scripts/parches/expoNotificationsGrupo.cjs), y falla en voz alta si
// no compila esa librería desde su código: con la copia ya hecha de Expo, el parche no entraría en el APK.
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');
const { aplicarParcheGrupo } = require('../scripts/parches/expoNotificationsGrupo.cjs');

/** Lanza si la app usaría la copia ya compilada de Expo. */
function exigirDesdeElCodigo(paquete) {
  if (!paquete?.expo?.autolinking?.android?.buildFromSource?.includes('expo-notifications'))
    throw new Error(
      'avisos-con-grupo-android: falta expo-notifications en expo.autolinking.android.buildFromSource',
    );
}

module.exports = function avisosConGrupoAndroid(config) {
  return withDangerousMod(config, [
    'android',
    (c) => {
      const app = c.modRequest.projectRoot;
      exigirDesdeElCodigo(JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8')));
      aplicarParcheGrupo(path.resolve(app, '../..'));
      return c;
    },
  ]);
};
module.exports.exigirDesdeElCodigo = exigirDesdeElCodigo;
