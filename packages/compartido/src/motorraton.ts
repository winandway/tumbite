/**
 * C-MOTORRATON (9 dic 2026, orden de Richard por Gerencia) — Venezuela (cada país decide).
 * En Venezuela mucha gente trabaja con motos pequeñas tipo scooter, el «motorratón» (de 100 a 150 cc,
 * muy usado para alquilar). Al registrarse no encontraban su vehículo y se quedaban trabados.
 *
 * El motorratón ES una moto: se guarda con `vehiculos.tipo = 'moto'` y la marca
 * `vehiculos.carroceria = 'motorraton'` (la columna ya existe, TEXT sin CHECK: no hace falta
 * migración ni tocar el CHECK de `tipo`). Así recibe viajes de Moto y envíos chicos, pide los papeles
 * de una moto y el equipo lo verifica y lo aprueba como una moto. Solo cambia su nombre visible.
 *
 * Qué país lo muestra al registrar el vehículo: `PerfilPasajeros.motorraton` (perfilPasajeros.ts).
 */
import { etiquetaCarroceria } from './carrocerias';
import { esMotocarga, nombreMotocarga } from './motocarga';
import { perfilPasajeros } from './perfilPasajeros';

export const MOTORRATON = 'motorraton' as const;

type ConTipo = { tipo?: string | null; carroceria?: string | null };

/** ¿Es un motorratón? Solo una moto puede serlo. */
export const esMotorraton = (v: ConTipo): boolean =>
  v.tipo === 'moto' && v.carroceria === MOTORRATON;

const NOMBRE = { es: 'Motorratón', en: 'Scooter / small motorcycle' } as const;
const AYUDA = {
  es: 'Moto pequeña tipo scooter, de 100 a 150 cc',
  en: 'Small step-through motorcycle or scooter, 100 to 150 cc',
} as const;

export const nombreMotorraton = (idioma: 'es' | 'en'): string =>
  idioma === 'en' ? NOMBRE.en : NOMBRE.es;
export const ayudaMotorraton = (idioma: 'es' | 'en'): string =>
  idioma === 'en' ? AYUDA.en : AYUDA.es;

const TIPOS: Readonly<Record<string, { es: string; en: string }>> = {
  moto: { es: 'Moto', en: 'Motorbike' },
  carro: { es: 'Carro', en: 'Car' },
  scooter: { es: 'Scooter', en: 'Scooter' },
  bicicleta: { es: 'Bicicleta', en: 'Bicycle' },
  a_pie: { es: 'A pie', en: 'On foot' },
};

/**
 * El nombre visible de un vehículo: «Motorratón» para el motorratón, la carrocería para un carro que
 * no es auto («Camioneta de pasajeros») y el tipo para lo demás («Moto», «Carro»).
 */
export function nombreTipoVehiculo(v: ConTipo, idioma: 'es' | 'en'): string {
  if (esMotorraton(v)) return nombreMotorraton(idioma);
  // C-MOTOCARGA: la moto de tres ruedas con cajón se nombra «Motocarga».
  if (esMotocarga(v)) return nombreMotocarga(idioma);
  if (v.tipo === 'carro' && v.carroceria && v.carroceria !== 'auto')
    return etiquetaCarroceria(v.carroceria, idioma);
  const t = new Map(Object.entries(TIPOS)).get(v.tipo ?? '');
  return t ? (idioma === 'en' ? t.en : t.es) : (v.tipo ?? '');
}

/** ¿El país del conductor ofrece «Motorratón» al registrar el vehículo? */
export function muestraMotorraton(pais: string | null | undefined): boolean {
  if (!pais) return false;
  return perfilPasajeros(pais).motorraton === true;
}
