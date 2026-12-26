import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * C-MAPA-GOOGLE-EN-IPHONE (26 dic 2026) — todos los países. ¿El mapa de este teléfono es el de Google?
 * En Android, siempre. En iPhone, solo si la compilación trajo la llave de «Maps SDK for iOS»
 * (`extra.mapaGoogleIphone`, puesta por packages/compartido/mapaIphone.cjs); si no, es el de Apple.
 * La ruta por las calles de Google solo se pide y se pinta sobre el mapa de Google (sus términos).
 */
export function esMapaDeGoogle(
  plataforma: string = Platform.OS,
  extra: Record<string, unknown> | null | undefined = Constants.expoConfig?.extra,
): boolean {
  return plataforma === 'android' || (plataforma === 'ios' && extra?.mapaGoogleIphone === true);
}

/** El `provider` de `<MapView>`: «google» en iPhone con la llave; si no, el de siempre del sistema. */
export function proveedorDelMapa(
  plataforma: string = Platform.OS,
  extra: Record<string, unknown> | null | undefined = Constants.expoConfig?.extra,
): 'google' | undefined {
  return plataforma === 'ios' && esMapaDeGoogle(plataforma, extra) ? 'google' : undefined;
}
