/**
 * C-MAPA-SIN-SENAL (6 dic 2026, Gerencia) — todos los países. La tarjeta «Descarga el mapa de tu
 * zona para no perderte sin señal»: sale una sola vez al conectarse, se puede cerrar y vive también
 * en Ayuda. Sin nombres de ciudades: la zona la marca el conductor en Google Maps.
 */
export const LLAVE_MAPA_SIN_SENAL = 'divoox:mapa-sin-senal-visto';

/** Sale también en la web de Driver: los pasos son de la app Google Maps del celular. */
export function debeMostrarMapaSinSenal(e: {
  conectado: boolean;
  visto: string | null | undefined;
}): boolean {
  return e.conectado && !e.visto;
}

/**
 * El enlace universal de Google Maps (el mismo que usa «Cómo llegar»): abre la app si está
 * instalada, en iPhone y en Android; si no, la web de mapas, que ofrece instalarla.
 */
export const ENLACE_GOOGLE_MAPS = 'https://www.google.com/maps';

export type TextosMapaSinSenal = {
  titulo: string;
  texto: string;
  pasos: string[];
  abrir: string;
  cerrar: string;
  enAyuda: string;
  enAyudaDetalle: string;
};

const ES: TextosMapaSinSenal = {
  titulo: 'Descarga el mapa de tu zona para no perderte sin señal',
  texto:
    'Si te quedas sin datos en medio de un viaje, Google Maps sigue mostrándote las calles y tu punto azul.',
  pasos: [
    'Abre Google Maps.',
    'Toca tu foto de perfil, arriba a la derecha.',
    'Toca «Mapas sin conexión».',
    'Toca «Seleccionar tu propio mapa».',
    'Mueve el recuadro hasta cubrir la zona donde trabajas.',
    'Toca «Descargar».',
  ],
  abrir: 'Abrir Google Maps',
  cerrar: 'Cerrar',
  enAyuda: 'Mapa sin señal',
  enAyudaDetalle: 'Descarga el mapa de tu zona en Google Maps',
};

const EN: TextosMapaSinSenal = {
  titulo: 'Download your area’s map so you never get lost without signal',
  texto:
    'If you lose data in the middle of a ride, Google Maps keeps showing you the streets and your blue dot.',
  pasos: [
    'Open Google Maps.',
    'Tap your profile picture, top right.',
    'Tap “Offline maps”.',
    'Tap “Select your own map”.',
    'Move the box to cover the area where you drive.',
    'Tap “Download”.',
  ],
  abrir: 'Open Google Maps',
  cerrar: 'Close',
  enAyuda: 'Map without signal',
  enAyudaDetalle: 'Download your area’s map in Google Maps',
};

export const textosMapaSinSenal = (idioma: string): TextosMapaSinSenal =>
  idioma === 'en' ? EN : ES;
