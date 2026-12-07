/**
 * C-IOS-WEB-SIN-PLAY (6 dic 2026, auditoría del reenvío a Apple) — todos los países. ¿Esta página la abrió
 * la app de iPhone por dentro? La app pone «DivooxApp» en su agente (C-META-FUERA-DE-LA-APP); /app-ios.js
 * marca la página con `en-app-ios` antes de pintar. Ahí no se ofrecen otras tiendas ni el chat de IA.
 */
export function enAppIos(): boolean {
  return (
    typeof document !== 'undefined' && document.documentElement.classList.contains('en-app-ios')
  );
}
