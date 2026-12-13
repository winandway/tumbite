import * as Speech from 'expo-speech';

/**
 * C-DIVOOX-ONE-VOZ: Divoox One contesta también en voz alta, con la voz del propio celular (gratis y
 * sin salir del teléfono). Corto y al grano; la persona lo puede silenciar.
 */
export function decir(texto: string, idioma: string) {
  void Speech.stop();
  Speech.speak(texto, { language: idioma === 'en' ? 'en-US' : 'es-419', rate: 1.02 });
}

export function callar() {
  void Speech.stop();
}
