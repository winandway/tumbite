import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { versionDeCompilacion } from '@tumbite/compartido';

/**
 * C-AVISO-ACTUALIZAR (14 dic 2026) — todos los países. La versión instalada como la nombra la tienda,
 * «0.1.<compilación>» (0.1.103 para la compilación 103). app.json dice siempre 0.1.0: comparar con eso
 * hacía que el aviso dijera «Hay una versión nueva» para siempre, también a quien ya había actualizado.
 * En la web (sin compilación), la de app.json. Sin React: la usan el aviso y el registro de avisos.
 */
export const VERSION_INSTALADA: string = versionDeCompilacion(
  Constants.expoConfig?.version,
  Application.nativeBuildVersion ?? null,
);
