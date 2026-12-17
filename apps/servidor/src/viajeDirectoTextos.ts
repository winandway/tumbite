import { VIAJE_DIRECTO } from '@tumbite/compartido';

/** C-VIAJE-DIRECTO: Los textos de cada caso (el código estable va aparte para la app). */
export const TEXTO_DIRECTO = {
  codigo: 'Escribe el código del conductor: son los números que te dicta (por ejemplo, 0428).',
  noEncontrado: (c: string) =>
    `No encontramos un conductor conectado con el código ${c} en tu ciudad. Pídele que abra Divoox Driver y se conecte.`,
  lejos:
    'Ese conductor no está cerca de tu punto de recogida. El viaje directo es para cuando ya estás con él.',
  ocupado:
    'Ese conductor está ocupado en otro viaje. Pide el viaje normal y te llega el más cercano.',
  topeCliente: `Ya hiciste ${VIAJE_DIRECTO.porClienteDia} pedidos directos hoy. Pide el viaje normal y te llega el conductor más cercano.`,
  topeConductor:
    'Ese conductor ya recibió muchos pedidos directos en esta hora. Pide el viaje normal y te llega el más cercano.',
  muchasBusquedas: 'Buscaste muchos códigos seguidos. Espera unos minutos y vuelve a intentarlo.',
  programado: 'El viaje directo es para salir ya, no para reservar.',
} as const;
