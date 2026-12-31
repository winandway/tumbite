import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Text } from './diseno';

import {
  crearInfoVersion,
  textoVersion,
  textoVersionCorto,
  type InfoVersion,
} from '@tumbite/compartido';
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

/**
 * «Versión 0.1.47 (47) · a74309f», al final de la cuenta, para soporte (C-VERSION-VISIBLE, 18 nov 2026:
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
        style={{ textAlign: 'center', marginTop: 12, fontSize: 14, color: '#666B73' }}
      >
        {textoVersion(VERSION_APP, idioma, COMPILACION_APP)}
      </Text>
    </>
  );
}

/**
 * C-VERSION-A-LA-VISTA (Richard, 30 dic 2026): el número de versión arriba en el perfil, sin tener que
 * bajar hasta el final. Solo «Versión 0.1.248»; la compilación y el commit siguen abajo. En la web no sale:
 * ahí no hay versión instalada y un «0.1.0» se leería como una app vieja.
 */
export function VersionArriba() {
  const { idioma } = useSesion();
  if (!COMPILACION_APP) return null;
  return (
    <Text
      testID="version-arriba"
      selectable
      style={{ fontSize: 14, fontWeight: '700', color: '#101010' }}
    >
      {textoVersionCorto(VERSION_APP, idioma, COMPILACION_APP)}
    </Text>
  );
}
