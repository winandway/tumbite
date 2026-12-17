/**
 * C-GRUPO-SECTORES (17 dic 2026, orden de Richard por Gerencia) — Venezuela, El Vigía, Moto. Los sectores
 * de La Blanca y Caño Seco, al este del casco de El Vigía, por la Panamericana: todos cobran lo mismo,
 * 3 $ de día y 5 $ desde las 9 de la noche. Es la lista que el equipo carga en el panel (Viajes →
 * «Grupo de sectores»); las pruebas la usan para comprobar cada uno. Ficha y fuentes:
 * docs/investigaciones-rea/2026-12-17-grupo-sectores-la-blanca.md.
 *
 * Los que ya estaban en la hoja de El Vigía llevan su punto de la hoja. Los nuevos, el de OpenStreetMap
 * o el de la dirección real del viaje del 17 dic (Caño Seco II); los «dudosa» van estimados por sus
 * vecinos y se corrigen desde el panel cuando el equipo de la zona los confirme.
 */
export type SectorGrupo = {
  nombre: string;
  lat: number;
  lng: number;
  radioKm: number;
  confianza: 'alta' | 'media' | 'dudosa';
  fuente: string;
};

export const SECTORES_LA_BLANCA_17DIC: readonly SectorGrupo[] = [
  // Ya en la hoja de El Vigía (Vía Panamericana).
  {
    nombre: 'Redoma de la Blanca',
    lat: 8.62113,
    lng: -71.62236,
    radioKm: 0.45,
    confianza: 'alta',
    fuente: 'hoja de El Vigía',
  },
  {
    nombre: 'Prado Hermoso',
    lat: 8.62644,
    lng: -71.6317,
    radioKm: 0.45,
    confianza: 'alta',
    fuente: 'hoja de El Vigía; OSM',
  },
  {
    nombre: 'Aroa I',
    lat: 8.648937,
    lng: -71.633224,
    radioKm: 0.45,
    confianza: 'alta',
    fuente: 'hoja de El Vigía; OSM',
  },
  {
    nombre: 'Aroa II',
    lat: 8.63765,
    lng: -71.63173,
    radioKm: 0.45,
    confianza: 'alta',
    fuente: 'hoja de El Vigía',
  },
  {
    nombre: 'Blanca Universidad',
    lat: 8.6312,
    lng: -71.61772,
    radioKm: 0.45,
    confianza: 'alta',
    fuente: 'hoja de El Vigía',
  },
  {
    nombre: 'Alta Vista',
    lat: 8.63717,
    lng: -71.62055,
    radioKm: 0.31,
    confianza: 'alta',
    fuente: 'hoja de El Vigía (el Altavista de El Vigía, no el de Guayana)',
  },
  {
    nombre: 'Las Delicias',
    lat: 8.6296,
    lng: -71.6107,
    radioKm: 0.45,
    confianza: 'media',
    fuente: 'hoja de El Vigía',
  },
  // Nuevos.
  {
    nombre: 'La Blanca',
    lat: 8.6315,
    lng: -71.621,
    radioKm: 1,
    confianza: 'alta',
    fuente: 'OSM (place); cubre las calles de La Blanca',
  },
  {
    nombre: 'Caño Seco II',
    lat: 8.6350337,
    lng: -71.6186862,
    radioKm: 0.5,
    confianza: 'media',
    fuente: 'dirección del viaje del 17 dic (Caño Seco II, La Blanca 5145)',
  },
  {
    nombre: 'Caño Seco I',
    lat: 8.6345,
    lng: -71.624,
    radioKm: 0.5,
    confianza: 'dudosa',
    fuente: 'estimado por sus vecinos; Notiandes24',
  },
  {
    nombre: 'Caño Seco III',
    lat: 8.6325,
    lng: -71.627,
    radioKm: 0.5,
    confianza: 'dudosa',
    fuente: 'estimado por sus vecinos; Notiandes24',
  },
  {
    nombre: '12 de Octubre',
    lat: 8.6336,
    lng: -71.6225,
    radioKm: 0.5,
    confianza: 'media',
    fuente: 'OSM (Prefectura 12 de Octubre); Notiandes24',
  },
  {
    nombre: 'Los Pernías',
    lat: 8.6284,
    lng: -71.6204,
    radioKm: 0.5,
    confianza: 'media',
    fuente: 'OSM (cancha Los Pernías)',
  },
  {
    nombre: 'Las Rurales',
    lat: 8.63,
    lng: -71.625,
    radioKm: 0.5,
    confianza: 'dudosa',
    fuente: 'Aguas de Mérida (sectorización con La Blanca y 12 de Octubre)',
  },
  {
    nombre: 'Villa Milenio',
    lat: 8.632,
    lng: -71.624,
    radioKm: 0.4,
    confianza: 'dudosa',
    fuente: 'Aguas de Mérida',
  },
  {
    nombre: 'Rondón Nucette',
    lat: 8.635,
    lng: -71.6215,
    radioKm: 0.4,
    confianza: 'dudosa',
    fuente: 'Notiandes24',
  },
  {
    nombre: 'Altamira',
    lat: 8.633,
    lng: -71.6195,
    radioKm: 0.4,
    confianza: 'dudosa',
    fuente: 'Notiandes24 (Altamira 1 y 2)',
  },
  {
    nombre: 'La Ola',
    lat: 8.632,
    lng: -71.619,
    radioKm: 0.4,
    confianza: 'dudosa',
    fuente: 'Notiandes24 (La Ola, Recuperadora)',
  },
  {
    nombre: 'El Guapero',
    lat: 8.6289,
    lng: -71.629,
    radioKm: 0.3,
    confianza: 'dudosa',
    fuente: 'OSM (nombre junto a Prado Hermoso)',
  },
];
