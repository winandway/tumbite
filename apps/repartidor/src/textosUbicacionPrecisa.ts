import type { Idioma } from '@tumbite/compartido';

/** C-UBICACION-PRECISA: los textos del aviso (sin expo-location, para poder probarlos). */
export function textosUbicacionPrecisa(idioma: Idioma) {
  return idioma === 'en'
    ? {
        titulo: 'Turn on Precise location',
        texto:
          'Divoox only has your approximate location, so trips are offered as if you were far from where you are. Turn on “Use precise location” for Divoox Driver and you will receive offers again.',
        boton: 'Open settings',
      }
    : {
        titulo: 'Activa la ubicación precisa',
        texto:
          'Divoox solo tiene tu ubicación aproximada, y los viajes se ofrecen como si estuvieras lejos de donde estás. Activa «Usar ubicación precisa» para Divoox Driver y volverás a recibir ofertas.',
        boton: 'Abrir ajustes',
      };
}
