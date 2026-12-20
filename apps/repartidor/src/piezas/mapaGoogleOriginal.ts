import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useAjusteTemaMapa } from '@tumbite/compartido/src/temaMapa';
import { propsMapaGoogleOriginal, temaMapaDriver } from './mapaGoogleOriginalLogica';

/**
 * C-DRIVER-MAPA-GOOGLE: las propiedades que el mapa principal de Driver pone DESPUÉS de
 * `{...coloresMapa}` para verse como el mapa original de Google. Ver `mapaGoogleOriginalLogica.ts`.
 */
export function useMapaGoogleOriginal() {
  const ajuste = useAjusteTemaMapa();
  const sistemaOscuro = useColorScheme() === 'dark';
  const tema = temaMapaDriver(ajuste, sistemaOscuro);
  return useMemo(() => propsMapaGoogleOriginal(tema), [tema]);
}
