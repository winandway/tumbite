import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Text } from './diseno';

import { crearInfoVersion, textoVersion, type InfoVersion } from '@tumbite/compartido';
import { FranjaPruebas } from './FranjaPruebas';
import { useSesion } from './sesion';

/**
 * Versión de la app INSTALADA (C-VERSION-DEL-ARTEFACTO). El número sale de app.json, grabado en la
 * compilación; el commit, de EXPO_PUBLIC_COMMIT, que Expo pega dentro del paquete al compilar
 * (en la web lo pone scripts/empaquetar.sh; en las tiendas, el gancho eas-build-post-install).
 * Sin actualizaciones por aire: lo que dice es lo que el teléfono tiene instalado.
 */
export const VERSION_APP: InfoVersion = crearInfoVersion(
  Constants.expoConfig?.version,
  process.env.EXPO_PUBLIC_COMMIT,
);

/**
 * C-VERSION-VISIBLE (SIG-7): la compilación de la tienda (buildNumber de iOS, versionCode de
 * Android) la pone EAS al compilar (appVersionSource «remote»), así que solo el binario la sabe:
 * se lee de expo-application. En la web no existe y no se muestra.
 */
export const COMPILACION_APP: string | null = Application.nativeBuildVersion ?? null;

// C-AVISO-ACTUALIZAR (14 dic 2026): la versión instalada de verdad vive en versionInstalada.ts.
export { VERSION_INSTALADA } from './versionInstalada';

/**
 * «Versión 0.1.47 (47) · a74309f», discreta y en gris, para soporte (C-VERSION-VISIBLE, 18 nov 2026:
 * la versión cambia con cada compilación y sale del mismo número nativo, también en la tienda).
 */
export function VersionInstalada() {
  const { idioma } = useSesion();
  return (
    <>
      {/* C-APP-DE-PRUEBAS-VISIBLE: el menú de las tres apps dice si es la app de pruebas. */}
      <FranjaPruebas />
      <Text
        testID="version-app"
        selectable
        style={{ textAlign: 'center', marginTop: 12, fontSize: 11, color: '#9a9a9a' }}
      >
        {textoVersion(VERSION_APP, idioma, COMPILACION_APP)}
      </Text>
    </>
  );
}
