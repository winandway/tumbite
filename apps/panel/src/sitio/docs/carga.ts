import type { Idioma } from '@tumbite/compartido';
import type { Guia } from './guias';

/**
 * C-CARGA (8 dic 2026, orden de Richard: «que quede funcional») — todos los países donde Carga esté
 * abierta. Guía del cliente: pedir una pick-up, una van o un camión, con ayudantes, desde la app.
 * Capturas reales del recorrido (e2e/recorrido/carga.spec.ts), sin ciudades ni datos reales.
 */
const foto = (i: Idioma, n: string, alt: string, pie: string) => ({
  src: `/docs/recorrido-pasos-carga-${n}-${i}.webp`,
  alt,
  pie,
});

export const GUIA_CARGA: { es: Guia; en: Guia } = {
  es: {
    id: 'cargo-and-moving',
    titulo: 'Carga y mudanzas: pide una pick-up, una van o un camión',
    resumen:
      'Eliges el vehículo según lo que llevas, sumas ayudantes si hace falta y ves el precio antes de pedir. Un conductor con ese vehículo, o uno más grande, va por tu carga.',
    explicacion: [
      'Abre Carro o Moto y baja hasta la fila «Carga y mudanzas». Toca el vehículo que necesitas: pick-up, van, camión 350, camión cava, camión refrigerado o camión de mudanza.',
      'Primero marcas dónde se recoge y adónde va la carga.',
      'Luego eliges el vehículo. Cada uno muestra cuánto carga y su precio para tu trayecto. Si necesitas manos para subir y bajar las cosas, suma hasta tres ayudantes; cada uno tiene un precio fijo que ves antes de pedir.',
      'Escribe qué llevas, confirma que no es nada prohibido y di quién lo recibe. Al recoger, el conductor toma una foto de la carga; al entregar, quien recibe dicta el código de cuatro números.',
      'Si en tu zona todavía no hay Carga, al tocar el vehículo puedes pedir que te avisemos cuando llegue.',
    ],
    capturas: [
      foto(
        'es',
        '1',
        'Primer paso: dónde se recoge y adónde va la carga.',
        'Marca la recogida y el destino.',
      ),
      foto(
        'es',
        '2',
        'Segundo paso: los vehículos con su precio y los ayudantes.',
        'Elige el vehículo y cuántos ayudantes necesitas.',
      ),
      foto(
        'es',
        '3',
        'Último paso: el precio total y la forma de pago.',
        'Revisa el precio y pide.',
      ),
    ],
    preguntas: [
      '¿Divoox tiene camiones o mudanzas?',
      '¿Cómo pido un flete?',
      '¿Cuánto cuesta un ayudante?',
    ],
    pasos: [
      'Abre Carro o Moto y toca un vehículo de «Carga y mudanzas».',
      'Marca la recogida y el destino.',
      'Elige el vehículo y suma los ayudantes que necesites.',
      'Escribe qué llevas y quién lo recibe.',
      'Revisa el precio y toca pedir.',
    ],
  },
  en: {
    id: 'cargo-and-moving',
    titulo: 'Cargo and moving: request a pickup, a van or a truck',
    resumen:
      'Choose the vehicle that fits what you are moving, add helpers if you need them and see the price before you request. A driver with that vehicle, or a bigger one, picks up your load.',
    explicacion: [
      'Open Car or Moto and scroll to the “Cargo and moving” row. Tap the vehicle you need: pickup, cargo van, stake truck, box truck, refrigerated truck or moving truck.',
      'First, set where the load is picked up and where it goes.',
      'Then choose the vehicle. Each one shows how much it carries and its price for your trip. If you need a hand loading and unloading, add up to three helpers; each has a fixed price you see before you request.',
      'Tell us what you are moving, confirm it is nothing prohibited and say who receives it. At pickup the driver takes a photo of the load; at drop-off the recipient reads out the four-digit code.',
      'If Cargo is not in your area yet, tap the vehicle and ask us to notify you when it arrives.',
    ],
    capturas: [
      foto(
        'en',
        '1',
        'Step one: where the load is picked up and where it goes.',
        'Set pickup and drop-off.',
      ),
      foto(
        'en',
        '2',
        'Step two: the vehicles with their prices, and the helpers.',
        'Choose the vehicle and how many helpers you need.',
      ),
      foto(
        'en',
        '3',
        'Last step: the total price and how you pay.',
        'Check the price and request.',
      ),
    ],
    preguntas: [
      'Does Divoox offer trucks or moving?',
      'How do I request a cargo ride?',
      'How much does a helper cost?',
    ],
    pasos: [
      'Open Car or Moto and tap a vehicle in “Cargo and moving”.',
      'Set pickup and drop-off.',
      'Choose the vehicle and add the helpers you need.',
      'Tell us what you are moving and who receives it.',
      'Check the price and tap request.',
    ],
  },
};
