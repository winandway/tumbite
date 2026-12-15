import { Platform } from 'react-native';

/**
 * C-ACEPTAR-CENTRO-VERDE (14 dic 2026, Richard por Gerencia) — todos los países. Una vibración corta y
 * ligera al tocar «Aceptar»: en iPhone y Android con la háptica ligera del sistema (expo-haptics); en
 * la web, con `navigator.vibrate` si el navegador lo permite. Si no hay forma, no pasa nada: el toque
 * sigue igual.
 *
 * El módulo se carga recién al tocar (no al abrir la app): las apps que no lo traen (Divoox cliente,
 * Merchant) nunca lo piden.
 */
export function vibrarLigero(): void {
  try {
    if (Platform.OS === 'web') {
      const nav = (globalThis as { navigator?: { vibrate?: (ms: number) => boolean } }).navigator;
      nav?.vibrate?.(12);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const h = require('expo-haptics') as typeof import('expo-haptics');
    void h.impactAsync(h.ImpactFeedbackStyle.Light).catch(() => undefined);
  } catch {
    // Sin módulo de vibración (app vieja o navegador sin permiso): el toque funciona igual.
  }
}
