import { CARROCERIAS, CARROCERIAS_CARGA, type Carroceria, esCarroceria } from './carrocerias';

/**
 * C-VERIFICACIONES-FLOTA (12 dic 2026, orden de Richard por Gerencia: «quiero saber cuántos autos
 * tengo, cuántas motos, cuántos camiones, cuántas camionetas… y cuántas están conectadas») — todos los
 * países. Los cuatro grupos de la franja de flota de Verificaciones. La pieza ÚNICA que dice en qué
 * grupo cae un vehículo: la usan el servidor (la cuenta y el filtro de la lista) y el panel (los nombres).
 *
 * - Motos: `tipo` moto o scooter.
 * - Motocargas (C-MOTOCARGA, 13 dic 2026): moto con la marca `carroceria = 'motocarga'`.
 * - Motocarros (C-MOTOCARRO, 13 dic 2026): moto con la marca `carroceria = 'motocarro'`.
 * - Autos: carro con carrocería «auto» (o sin carrocería, los de antes).
 * - Camionetas: camioneta de pasajeros, van y las dos pick-up (en la calle, todas son «camioneta»).
 * - Camiones: las carrocerías de camión.
 * - Otros: bicicleta y a pie. Solo se muestra si hay alguno.
 */
export const TIPOS_FLOTA = [
  'moto',
  'motocarga',
  'motocarro',
  'auto',
  'camioneta',
  'camion',
] as const;
export type TipoFlota = (typeof TIPOS_FLOTA)[number];
export const TIPOS_FLOTA_TODOS = [...TIPOS_FLOTA, 'otro'] as const;
export type GrupoFlota = (typeof TIPOS_FLOTA_TODOS)[number];

export const esGrupoFlota = (x: unknown): x is GrupoFlota =>
  typeof x === 'string' && (TIPOS_FLOTA_TODOS as readonly string[]).includes(x);

/** Los grupos de cuatro ruedas (los que salen de la carrocería de un carro). */
export type GrupoCuatroRuedas = 'auto' | 'camioneta' | 'camion';

/** El grupo de un carro según su carrocería. Una carrocería nueva de camión cae sola en «camiones». */
export function grupoDeCarroceria(c: string | null | undefined): GrupoCuatroRuedas {
  const carroceria: Carroceria = esCarroceria(c) ? c : 'auto';
  if (carroceria === 'auto') return 'auto';
  if (carroceria.startsWith('camion_')) return 'camion';
  return 'camioneta';
}

/** El grupo de un vehículo por su tipo y su carrocería. */
export function grupoFlota(tipo: string, carroceria?: string | null): GrupoFlota {
  if (tipo === 'moto' && carroceria === 'motocarga') return 'motocarga';
  if (tipo === 'moto' && carroceria === 'motocarro') return 'motocarro';
  if (tipo === 'moto' || tipo === 'scooter') return 'moto';
  if (tipo === 'carro') return grupoDeCarroceria(carroceria);
  return 'otro';
}

/** Las carrocerías de cada grupo de cuatro ruedas (para armar la consulta del servidor). */
export function carroceriasDeGrupo(grupo: GrupoCuatroRuedas): Carroceria[] {
  return CARROCERIAS.filter((c) => grupoDeCarroceria(c) === grupo);
}

/** Los camiones siempre son de carga: si una carrocería de camión llevara pasajeros, algo cambió. */
export const camionesSonDeCarga = () =>
  carroceriasDeGrupo('camion').every((c) => CARROCERIAS_CARGA.includes(c));

const NOMBRES: Record<GrupoFlota, { es: string; en: string }> = {
  moto: { es: 'Motos', en: 'Motorcycles' },
  motocarga: { es: 'Motocargas', en: 'Cargo trikes' },
  motocarro: { es: 'Motocarros', en: 'Covered trikes' },
  auto: { es: 'Autos', en: 'Cars' },
  camioneta: { es: 'Camionetas', en: 'SUVs and pickups' },
  camion: { es: 'Camiones', en: 'Trucks' },
  otro: { es: 'Bicicleta y a pie', en: 'Bike and on foot' },
};

export function nombreGrupoFlota(grupo: GrupoFlota, idioma: 'es' | 'en'): string {
  const n = NOMBRES[grupo]; // eslint-disable-line security/detect-object-injection -- clave de la lista cerrada
  return idioma === 'en' ? n.en : n.es;
}

/** Lo que devuelve `GET /admin/kyc/flota`. */
export type FlotaGrupo = { grupo: GrupoFlota; vehiculos: number; conectados: number };
export type FlotaVerificaciones = {
  grupos: FlotaGrupo[];
  /** Personas, no vehículos: quien tiene moto y auto cuenta una sola vez. */
  total: { conductores: number; conectados: number; vehiculos: number };
};
