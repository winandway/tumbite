import type { Idioma } from '@tumbite/compartido';
import type { Guia } from './guias';

/**
 * C-CARGA-SE-VE (7 dic 2026, orden de Richard) — todos los países. Guía del pasajero: los vehículos de
 * carga se ven al pedir Moto o Carro; todavía no se piden y se puede pedir el aviso.
 */
// La hoja de aviso no se fotografía: su titular no va en Docs (C-TEXTOS-PUBLICOS).
const foto = (i: Idioma, alt: string, pie: string) => [
  { src: `/docs/recorrido-carga-fila-v1-${i}.webp`, alt, pie },
];

export const GUIA_CARGA: { es: Guia; en: Guia } = {
  es: {
    id: 'cargo-and-moving',
    titulo: 'Carga y mudanzas: pide que te avisemos',
    resumen:
      'Al pedir Moto o Carro ves la pick-up, la van y los camiones. Tocas el que te interesa y te avisamos cuando llegue a tu zona.',
    explicacion: [
      'En la pantalla de Moto y de Carro, debajo del tipo de viaje, está la fila «Carga y mudanzas»: pick-up, van, camión 350, camión cava y camión de mudanza.',
      'Al tocar uno ves el aviso de que todavía no está en tu zona. No se cobra nada y no se pide ningún viaje.',
      'Si tocas «Avísame cuando llegue», guardamos tu interés con la zona donde estás. Necesitas tener tu cuenta abierta.',
    ],
    capturas: foto(
      'es',
      'La pantalla de Carro con la fila «Carga y mudanzas»: pick-up, van y camiones.',
      'Desliza la fila para ver todos los vehículos.',
    ),
    preguntas: ['¿Divoox tiene camiones o mudanzas?', '¿Cómo pido un flete?'],
    pasos: [
      'Abre Carro o Moto.',
      'Baja hasta «Carga y mudanzas» y desliza la fila.',
      'Toca el vehículo que necesitas.',
      'Toca «Avísame cuando llegue».',
    ],
  },
  en: {
    id: 'cargo-and-moving',
    titulo: 'Cargo and moving: ask us to notify you',
    resumen:
      'When you request a Moto or a Car you can see the pickup, the van and the trucks. Tap the one you need and we will let you know when it reaches your area.',
    explicacion: [
      'On the Moto and Car screens, below the ride type, you will find the “Cargo and moving” row: pickup, cargo van, stake truck, box truck and moving truck.',
      'Tapping one tells you it is not available in your area yet. Nothing is charged and no ride is requested.',
      'If you tap “Notify me when it arrives”, we save your interest along with the area you are in. You need to be signed in.',
    ],
    capturas: foto(
      'en',
      'The Car screen with the “Cargo and moving” row: pickup, van and trucks.',
      'Swipe the row to see every vehicle.',
    ),
    preguntas: ['Does Divoox offer trucks or moving?', 'How do I request a cargo ride?'],
    pasos: [
      'Open Car or Moto.',
      'Scroll to “Cargo and moving” and swipe the row.',
      'Tap the vehicle you need.',
      'Tap “Notify me when it arrives”.',
    ],
  },
};
