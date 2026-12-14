import type { NombreIcono } from '@tumbite/movil';

/**
 * C-FOTO-CON-CAMISA: los textos de «Así te verán tus pasajeros» (maqueta aprobada por Richard el 13 dic
 * 2026). En inglés, ejemplos de Estados Unidos (C-CAPTURAS-POR-IDIOMA). Pura: lleva su prueba.
 */
type Regla = { icono: NombreIcono; titulo: string; detalle: string };

export const TEXTOS_FOTO_PASAJEROS = {
  es: {
    titulo: 'Así te verán tus pasajeros',
    subtitulo: 'Esta foto sale en cada viaje. Que dé confianza.',
    fotoAlt: 'Foto de ejemplo: un conductor de frente, con camisa y buena luz',
    nombre: 'Carlos R.',
    resumen: '4,9 · Moto · AB1C23D',
    loQueVe: 'Lo que ve el pasajero',
    llega: 'Tu conductor llega en 4 min',
    espera: 'Espéralo en el punto de encuentro',
    viajes: '4,9 · 312 viajes',
    verificada: 'Identidad verificada',
    vehiculo: 'Moto 150 cc',
    color: 'Negra',
    placa: 'AB1C23D',
    reglas: [
      {
        icono: 'shirt-outline',
        titulo: 'Ponte camisa o franela',
        detalle: 'Sin camisa, la foto no se acepta',
      },
      {
        icono: 'bulb-outline',
        titulo: 'De frente y con buena luz',
        detalle: 'Que se vea bien tu cara',
      },
      {
        icono: 'glasses-outline',
        titulo: 'Sin gorra ni lentes oscuros',
        detalle: 'Ni casco puesto',
      },
      {
        icono: 'person-outline',
        titulo: 'Solo tú en la foto',
        detalle: 'Fondo limpio, sin otras personas',
      },
    ] as Regla[],
    boton: 'Entendido, tomar mi foto',
  },
  en: {
    titulo: 'This is how riders will see you',
    subtitulo: 'This photo shows on every trip. Make it one they can trust.',
    fotoAlt: 'Sample photo: a driver facing the camera, wearing a shirt, in good light',
    nombre: 'Michael J.',
    resumen: '4.9 · Car · 8KTN204',
    loQueVe: 'What the rider sees',
    llega: 'Your driver arrives in 4 min',
    espera: 'Wait at the pickup spot',
    viajes: '4.9 · 312 trips',
    verificada: 'Identity verified',
    vehiculo: 'Toyota Camry',
    color: 'Silver',
    placa: '8KTN204',
    reglas: [
      {
        icono: 'shirt-outline',
        titulo: 'Wear a shirt',
        detalle: 'Without one, the photo isn’t accepted',
      },
      {
        icono: 'bulb-outline',
        titulo: 'Face forward, good light',
        detalle: 'So your face is clear',
      },
      { icono: 'glasses-outline', titulo: 'No cap or sunglasses', detalle: 'No helmet either' },
      {
        icono: 'person-outline',
        titulo: 'Only you in the photo',
        detalle: 'Plain background, no other people',
      },
    ] as Regla[],
    boton: 'Got it, take my photo',
  },
};
