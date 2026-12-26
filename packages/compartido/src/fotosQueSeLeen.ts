import { CARROCERIAS_CARGA } from './carrocerias';
import { tipoDePapelSeguro } from './seguroUnico';

/**
 * C-LINEA-FOTO-PROVEEDOR (26 dic 2026) — todos los países. Qué fotos de verificación de Driver lee un proveedor
 * externo (al subirlas o en la vuelta del robot). De aquí sale en qué botones va la línea que lo avisa. Si el
 * servidor empieza a leer otra foto, se agrega aquí: `apps/servidor/src/fotosQueSeLeen.test.ts` las compara.
 *
 * No están, porque no salen al proveedor: la foto de control y la del casco, los giros de la cara, los
 * antecedentes, el certificado médico, la inspección, el equipo de frío y el permiso sanitario.
 */
const SE_LEEN: ReadonlySet<string> = new Set([
  // Tus papeles (el asistente y la verificación de antes) y el cambio de foto de perfil.
  'cara',
  'selfie',
  'foto_perfil',
  'doc_frente',
  'doc_reverso',
  'licencia_frente',
  'licencia_reverso',
  // Los papeles que se suben sueltos.
  'licencia_moto',
  'licencia_conducir',
  // Los del vehículo, sea cual sea.
  'seguro',
  'registro',
  'foto_placa',
]);

export type VehiculoDeFoto = { tipo: string; carroceria?: string | null };

/** ¿Esta foto la lee el proveedor? El frente, el lado y el interior dependen del vehículo. */
export function fotoSeLeeSola(foto: string, vehiculo?: VehiculoDeFoto): boolean {
  if (SE_LEEN.has(tipoDePapelSeguro(foto))) return true;
  if (!vehiculo || !['carro', 'moto', 'scooter'].includes(vehiculo.tipo)) return false;
  if (foto === 'foto_frente' || foto === 'foto_lado') return true;
  const cajon: readonly string[] = [...CARROCERIAS_CARGA, 'motocarga'];
  return foto === 'foto_interior' && !cajon.includes(vehiculo.carroceria ?? '');
}
