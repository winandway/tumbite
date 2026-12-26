/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026, caso real: 103 conductores con el vehículo guardado y ninguna foto)
 * — todos los países. «Agrega tu vehículo» guarda el vehículo antes de las fotos, a propósito, para no
 * perder lo escrito. Quien cierra la app ahí vuelve directo a las fotos de ESE vehículo. Sin React para
 * probarlo en node.
 */
import type { Idioma } from '@tumbite/compartido';
import { type FaltaServidor, nombreVehiculo } from '../piezas/queTeFaltaLogica';
import { esMotorizado, fotosQueFaltan } from './tiposVehiculo';

export type VehiculoConDocs = {
  id: string;
  tipo: string;
  estado: string;
  documentos: readonly { tipo: string; estado: string }[];
};

/** El vehículo cuyas fotos se abren: con eso le basta a `AgregarVehiculo`. */
export type VehiculoDeFotos = { id: string; tipo: string };

/** La del frente es la que ve el cliente y sin ella no se conecta (pendiente o aprobada, vale). */
export const faltaFotoFrente = (documentos: VehiculoConDocs['documentos']): boolean =>
  fotosQueFaltan(documentos).includes('foto_frente');

/**
 * El vehículo al que hay que llevarlo: registrado, con motor (bicicleta y a pie no llevan fotos) y sin
 * la foto del frente. Si ya tiene otro en revisión o aprobado, no se le interrumpe. Con varios, el
 * último que registró (el servidor los da en orden de creación).
 */
export function vehiculoParaFotos(vehiculos: readonly VehiculoConDocs[]): VehiculoDeFotos | null {
  if (vehiculos.some((v) => v.estado === 'en_revision' || v.estado === 'aprobado')) return null;
  const v = vehiculos
    .filter(
      (x) => x.estado === 'registrado' && esMotorizado(x.tipo) && faltaFotoFrente(x.documentos),
    )
    .at(-1);
  return v ? { id: v.id, tipo: v.tipo } : null;
}

/** ¿Dice el servidor que le queda algo por hacer con un vehículo suyo? (cualquier país). */
export const tieneVehiculoPorCompletar = (faltas: readonly FaltaServidor[]): boolean =>
  faltas.some((f) => f.quien === 'conductor' && Boolean(f.vehiculoId));

/**
 * Qué hacer al abrir la app: `descartar` (en esta apertura ya no), `esperar` a que cargue o `mirar` los
 * documentos de sus vehículos. La lista solo se pide a quien tiene un vehículo por completar.
 */
export function pasoFotosSolas(p: {
  /** Otra pantalla, un enlace, un viaje, un pedido o una oferta: eso manda. */
  interrumpido: boolean;
  cargado: boolean;
  faltas: readonly FaltaServidor[] | null;
}): 'descartar' | 'esperar' | 'mirar' {
  if (p.interrumpido) return 'descartar';
  if (!p.cargado || !p.faltas) return 'esperar';
  return tieneVehiculoPorCompletar(p.faltas) ? 'mirar' : 'descartar';
}

/** La línea de arriba del paso de fotos, mientras falte la del frente. */
export function lineaFaltaFoto(tipo: string, idioma: Idioma): string {
  const { inicial, femenino } = nombreVehiculo(tipo, idioma);
  return idioma === 'en'
    ? `${inicial} is saved. Only its photo is missing.`
    : `${inicial} quedó guardad${femenino ? 'a' : 'o'}. Solo falta su foto.`;
}
