/**
 * C-MOTOCARRO (13 dic 2026, orden de Richard por Gerencia) — Venezuela (cada país decide en su perfil).
 * El motocarro es la moto de tres ruedas CERRADA, con techo y cabina: lleva pasajeros y también carga.
 * Sus palabras: «lo que sí tiene que tener claro es si la moto tiene techo o no: si es una moto de
 * carga normal, o con techo para pasajero y carga a la vez». Reemplaza al «motorratón» (C-MOTORRATON,
 * retirado: una moto pequeña es simplemente «Moto»). La abierta, con cajón, sigue siendo la Motocarga.
 *
 * - El VEHÍCULO se guarda como la motocarga: `vehiculos.tipo = 'moto'` con la marca
 *   `vehiculos.carroceria = 'motocarro'` y sus `plazas` (los puestos para pasajeros que declara el
 *   conductor). Pide los papeles de una moto.
 * - El SERVICIO es propio: `motocarro`, un viaje de pasajeros con su tarifa por ciudad, la misma
 *   intermedia de la Motocarga (punto medio entre Moto y Carro). Además recibe los pedidos de
 *   Motocarga y los envíos, como cualquier moto con cajón.
 */
import { perfilPasajeros } from './perfilPasajeros';

export const MOTOCARRO = 'motocarro' as const;
/** El id del servicio en el catálogo (el mismo nombre que la marca del vehículo). */
export const SERVICIO_MOTOCARRO = 'motocarro' as const;
/** Puestos para pasajeros (sin el conductor): de 1 a 6; nace con 3, el más común. */
export const PLAZAS_MOTOCARRO = { min: 1, max: 6, porDefecto: 3 } as const;

type ConTipo = { tipo?: string | null; carroceria?: string | null };

/** ¿Es un motocarro? Solo una moto puede serlo. */
export const esMotocarro = (v: ConTipo): boolean => v.tipo === 'moto' && v.carroceria === MOTOCARRO;

const NOMBRE = { es: 'Motocarro', en: 'Covered trike' } as const;
const AYUDA = {
  es: 'Moto de tres ruedas cerrada, con techo: lleva pasajeros y carga',
  en: 'Enclosed three-wheel motorcycle with a roof: carries riders and cargo',
} as const;
/** La línea que ve el cliente al pedir. */
const PARA_QUE = {
  es: 'Viaja bajo techo, caben varios',
  en: 'Ride under a roof, room for several',
} as const;

export const nombreMotocarro = (idioma: 'es' | 'en'): string =>
  idioma === 'en' ? NOMBRE.en : NOMBRE.es;
export const ayudaMotocarro = (idioma: 'es' | 'en'): string =>
  idioma === 'en' ? AYUDA.en : AYUDA.es;
export const paraQueMotocarro = (idioma: 'es' | 'en'): string =>
  idioma === 'en' ? PARA_QUE.en : PARA_QUE.es;
/** «3 puestos» / «3 seats». */
export const puestosMotocarro = (plazas: number, idioma: 'es' | 'en'): string =>
  idioma === 'en'
    ? `${plazas} ${plazas === 1 ? 'seat' : 'seats'}`
    : `${plazas} ${plazas === 1 ? 'puesto' : 'puestos'}`;

/** Los puestos válidos que declara el conductor (fuera de rango, los de siempre). */
export function plazasMotocarro(n: unknown): number {
  const x = typeof n === 'number' && Number.isInteger(n) ? n : PLAZAS_MOTOCARRO.porDefecto;
  return Math.min(PLAZAS_MOTOCARRO.max, Math.max(PLAZAS_MOTOCARRO.min, x));
}

/** ¿El país del conductor ofrece «Motocarro» al registrar el vehículo? */
export function muestraMotocarro(pais: string | null | undefined): boolean {
  if (!pais) return false;
  return perfilPasajeros(pais).motocarro === true;
}
