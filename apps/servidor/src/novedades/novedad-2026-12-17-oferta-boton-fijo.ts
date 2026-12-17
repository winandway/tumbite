import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-17-oferta-boton-fijo',
  desde: 'Botón Aceptar siempre entero en la oferta, con letra grande (17 dic 2026)',
  tituloEs: '«Aceptar viaje» siempre a la vista',
  cuerpoEs:
    'Si usas la letra grande en tu teléfono, ahora el botón «Aceptar viaje» se ve siempre entero al pie de la oferta, en el mismo lugar de siempre. Si la oferta no cabe en la pantalla, desliza hacia arriba dentro de ella para ver la ruta completa.',
  tituloEn: '“Accept ride” always in view',
  cuerpoEn:
    'If you use large text on your phone, the “Accept ride” button now always shows in full at the bottom of the offer, in the same place as before. If the offer doesn’t fit on the screen, swipe up inside it to see the full route.',
} satisfies NovedadConductores;
