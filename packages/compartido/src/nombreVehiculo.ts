/**
 * El nombre visible de un vehículo (todos los países). Antes vivía en motorraton.ts; el motorratón se
 * retiró el 13 dic 2026 (C-MOTOCARRO): una moto pequeña es simplemente «Moto».
 */
import { etiquetaCarroceria } from './carrocerias';
import { esMotocarga, nombreMotocarga } from './motocarga';
import { esMotocarro, nombreMotocarro } from './motocarro';

type ConTipo = { tipo?: string | null; carroceria?: string | null };

const TIPOS: Readonly<Record<string, { es: string; en: string }>> = {
  moto: { es: 'Moto', en: 'Motorbike' },
  carro: { es: 'Carro', en: 'Car' },
  scooter: { es: 'Scooter', en: 'Scooter' },
  bicicleta: { es: 'Bicicleta', en: 'Bicycle' },
  a_pie: { es: 'A pie', en: 'On foot' },
};

/**
 * «Motocarro» y «Motocarga» para las motos de tres ruedas, la carrocería para un carro que no es auto
 * («Camioneta de pasajeros») y el tipo para lo demás («Moto», «Carro»).
 */
export function nombreTipoVehiculo(v: ConTipo, idioma: 'es' | 'en'): string {
  if (esMotocarro(v)) return nombreMotocarro(idioma);
  if (esMotocarga(v)) return nombreMotocarga(idioma);
  if (v.tipo === 'carro' && v.carroceria && v.carroceria !== 'auto')
    return etiquetaCarroceria(v.carroceria, idioma);
  const t = new Map(Object.entries(TIPOS)).get(v.tipo ?? '');
  return t ? (idioma === 'en' ? t.en : t.es) : (v.tipo ?? '');
}

/** La marca vieja del motorratón (retirado): solo para reconocerla y guardarla como moto normal. */
export const MOTORRATON_RETIRADO = 'motorraton' as const;

/**
 * C-MOTOCARRO: la marca de una moto que se guarda. Solo «motocarga» y «motocarro» existen; cualquier
 * otra (el «motorraton» que todavía manden las apps instaladas) se guarda como moto normal (null).
 */
export function carroceriaDeMoto(c: string | null | undefined): 'motocarga' | 'motocarro' | null {
  return c === 'motocarga' || c === 'motocarro' ? c : null;
}
