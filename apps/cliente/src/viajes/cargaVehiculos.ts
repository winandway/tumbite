/**
 * C-CARGA-SE-VE (7 dic 2026, orden de Richard) — todos los países. Los vehículos de carga que todavía
 * no se pueden pedir: se muestran para que se sepa que vienen. Sin precio, porque no existe.
 */
import type { Idioma } from '@tumbite/compartido';

export const VEHICULOS_CARGA = [
  'carga_pickup',
  'carga_van',
  'carga_350',
  'carga_cava',
  // C-CARGA-REFRIGERADA (13 dic 2026): la cava fría, para alimentos y medicinas.
  'carga_refrigerado',
  'carga_mudanza',
] as const;
export type VehiculoCarga = (typeof VEHICULOS_CARGA)[number];

/**
 * C-MOTOCARGA (13 dic 2026, orden de Richard): la fila «Carga y mudanzas» empieza por la Motocarga,
 * la más económica. La Motocarga es su propio servicio (no un vehículo de Carga): abre /ride con
 * `servicio=motocarga` y su propio precio.
 */
export const FILA_CARGA = ['carga_motocarga', ...VEHICULOS_CARGA] as const;
export type TarjetaFilaCarga = (typeof FILA_CARGA)[number];

/** C-CARGA: el vehículo de Carga del servidor que corresponde a cada dibujo de la fila. */
export const VEHICULO_DEL_SERVIDOR = new Map<VehiculoCarga, string>([
  ['carga_pickup', 'pickup'],
  ['carga_van', 'van'],
  ['carga_350', 'camion_350'],
  ['carga_cava', 'camion_cerrado'],
  ['carga_refrigerado', 'camion_refrigerado'],
  ['carga_mudanza', 'camion_mudanza'],
]);

type Textos = { titulo: string; vehiculos: Record<TarjetaFilaCarga, [string, string]> };

const ES: Textos = {
  titulo: 'Carga y mudanzas',
  vehiculos: {
    carga_motocarga: ['Motocarga', 'Para lo que no cabe en una moto'],
    carga_pickup: ['Pick-up', 'Carga abierta liviana'],
    carga_van: ['Van', 'Carga cerrada mediana'],
    carga_350: ['Camión 350', 'Estacas, carga pesada'],
    carga_cava: ['Camión cava', 'Carga protegida'],
    carga_refrigerado: ['Refrigerado', 'Alimentos y medicinas en frío'],
    carga_mudanza: ['Mudanza', 'Camión para carga grande'],
  },
};
const EN: Textos = {
  titulo: 'Cargo and moving',
  vehiculos: {
    carga_motocarga: ['Cargo trike', 'For what won’t fit on a motorbike'],
    carga_pickup: ['Pickup', 'Light open cargo'],
    carga_van: ['Cargo van', 'Medium covered cargo'],
    carga_350: ['Stake truck', 'Heavy cargo'],
    carga_cava: ['Box truck', 'Protected cargo'],
    carga_refrigerado: ['Refrigerated', 'Cold food and medicine'],
    carga_mudanza: ['Moving truck', 'Large moves'],
  },
};

export const textosCarga = (idioma: Idioma): Textos => (idioma === 'en' ? EN : ES);
