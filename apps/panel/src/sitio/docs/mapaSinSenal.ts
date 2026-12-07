import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-MAPA-SIN-SENAL (6 dic 2026, Gerencia) — todos los países. La guía pública «Descarga el mapa de
 * tu zona para no perderte sin señal» (sección «Repartidores»), en español e inglés, y «Navegar
 * con» (C-NAVEGAR-CON-SU-APP). Sin ciudades: la zona la marca el conductor en Google Maps.
 *
 * Las capturas son las de la app web real de Driver: las toma el candado visual en la nube
 * (`e2e/visual/candadoVisual.spec.ts`, celular de 375) y `scripts/docs/capturas-mapa-sin-senal.mjs`
 * las convierte a `apps/panel/public/docs/recorrido-mapa-sin-senal-<nombre>-<es|en>.webp`.
 * Se publica cuando están las capturas (C-SOLO-LO-TERMINADO).
 */
export const MAPA_SIN_SENAL_PUBLICADA = false;

export const CAPTURAS_MAPA_SIN_SENAL = ['tarjeta', 'ayuda'] as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-mapa-sin-senal-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIA_MAPA_SIN_SENAL: Record<Idioma, Guia> = {
  es: {
    id: 'drive-offline-map',
    titulo: 'Descarga el mapa de tu zona para no perderte sin señal',
    resumen:
      'Con el mapa de tu zona guardado en Google Maps, ves las calles y tu punto azul aunque te quedes sin datos en medio de un viaje. Y «Cómo llegar» abre la app de mapas que tú elijas.',
    explicacion: [
      'La primera vez que te conectas, Divoox Driver te muestra la tarjeta «Descarga el mapa de tu zona para no perderte sin señal» con los pasos. Puedes cerrarla con la X; los mismos pasos quedan siempre en Ayuda, en «Mapa sin señal».',
      'Google Maps guarda en tu celular el pedazo de mapa que tú marques. Sin datos sigue mostrando las calles, tu ubicación y la ruta. Hazlo con wifi: la descarga ocupa espacio y Google Maps la pone al día sola.',
      '«Navegar con», en tu cuenta, decide qué app se abre cuando tocas «Cómo llegar»: Google Maps, Waze, Apple Maps en iPhone, o que te pregunte cada vez. Si eliges «Preguntar cada vez», la app que elijas al tocar «Cómo llegar» queda guardada para la próxima.',
    ],
    capturas: [
      foto(
        'tarjeta',
        'es',
        'La tarjeta Descarga el mapa de tu zona para no perderte sin señal, con la X para cerrarla, los seis pasos numerados de Google Maps y el botón rojo Abrir Google Maps.',
        'Al conectarte por primera vez, la tarjeta con los pasos.',
      ),
      foto(
        'ayuda',
        'es',
        'Ayuda, Mapa sin señal: el mismo título, los seis pasos de Google Maps y el botón Abrir Google Maps.',
        'Los mismos pasos, siempre a mano en Ayuda.',
      ),
    ],
    preguntas: [
      '¿Qué hago si me quedo sin señal en medio de un viaje?',
      '¿Cómo descargo el mapa de mi zona en Google Maps?',
      '¿Cómo hago que «Cómo llegar» abra Waze?',
    ],
    pasos: [
      'Toca «Abrir Google Maps» en la tarjeta, o abre Google Maps tú mismo.',
      'Toca tu foto de perfil, arriba a la derecha.',
      'Toca «Mapas sin conexión».',
      'Toca «Seleccionar tu propio mapa».',
      'Mueve el recuadro hasta cubrir la zona donde trabajas.',
      'Toca «Descargar».',
    ],
    nota: 'Para cambiar la app de «Cómo llegar», abre tu cuenta y elige en «Navegar con».',
  },
  en: {
    id: 'drive-offline-map',
    titulo: 'Download your area’s map so you never get lost without signal',
    resumen:
      'With your area’s map saved in Google Maps, you see the streets and your blue dot even if you lose data in the middle of a ride. And “Directions” opens the maps app you choose.',
    explicacion: [
      'The first time you go online, Divoox Driver shows you the card “Download your area’s map so you never get lost without signal” with the steps. You can close it with the X; the same steps are always in Help, under “Map without signal.”',
      'Google Maps saves the piece of map you mark on your phone. Without data it keeps showing the streets, your location and the route. Do it on Wi-Fi: the download takes space and Google Maps keeps it up to date on its own.',
      '“Navigate with,” in your account, decides which app opens when you tap “Directions”: Google Maps, Waze, Apple Maps on iPhone, or ask every time. If you choose “Ask every time,” the app you pick when you tap “Directions” is saved for next time.',
    ],
    capturas: [
      foto(
        'tarjeta',
        'en',
        'The card Download your area’s map so you never get lost without signal, with the X to close it, the six numbered Google Maps steps and the red Open Google Maps button.',
        'The first time you go online, the card with the steps.',
      ),
      foto(
        'ayuda',
        'en',
        'Help, Map without signal: the same title, the six Google Maps steps and the Open Google Maps button.',
        'The same steps, always at hand in Help.',
      ),
    ],
    preguntas: [
      'What do I do if I lose signal in the middle of a ride?',
      'How do I download my area’s map in Google Maps?',
      'How do I make “Directions” open Waze?',
    ],
    pasos: [
      'Tap “Open Google Maps” on the card, or open Google Maps yourself.',
      'Tap your profile picture, top right.',
      'Tap “Offline maps”.',
      'Tap “Select your own map”.',
      'Move the box to cover the area where you drive.',
      'Tap “Download”.',
    ],
    nota: 'To change the app for “Directions,” open your account and choose under “Navigate with.”',
  },
};
