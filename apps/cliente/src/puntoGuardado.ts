import { lugarBloqueado } from '@tumbite/compartido';
import { almacenTelefono } from '@tumbite/movil';
import type { Punto } from './ubicacion';

/**
 * Lo que el teléfono recuerda de dónde está la persona: su última ubicación y la dirección que eligió
 * a mano. Vive aparte de la lista de restaurantes para que los mapas de los viajes lo lean sin
 * arrastrar esa lista (C-IPHONE-SOLO-VIAJES).
 */
export const LLAVE_UBICACION = 'tumbite.ubicacion';

export async function guardarUbicacion(p: Punto): Promise<void> {
  try {
    await almacenTelefono.guardar(LLAVE_UBICACION, JSON.stringify({ lat: p.lat, lng: p.lng }));
  } catch (e) {
    console.warn('ubicación: no se pudo guardar', e);
  }
}

export async function ubicacionGuardada(): Promise<Punto | null> {
  try {
    const v = JSON.parse((await almacenTelefono.leer(LLAVE_UBICACION)) ?? 'null') as Punto | null;
    // C-LUGARES-SANCIONADOS: lo que el teléfono guardó de antes tampoco se usa.
    return v && Number.isFinite(v.lat) && Number.isFinite(v.lng) && !lugarBloqueado(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * POR-1 (2 nov 2026): la dirección de entrega que la persona eligió a mano en el inicio («Entregar
 * en ▾»). Mientras exista, manda sobre el GPS (como DoorDash: la dirección elegida no se cambia
 * sola). Se guarda en el teléfono con su texto, para mostrarla arriba al volver.
 */
export const LLAVE_DIRECCION = 'tumbite.direccionEntrega';
export type DireccionEntrega = {
  texto: string;
  punto: Punto;
  /** C-PUNTO-EXACTO: «frente a la panadería» y la casa o apartamento, opcionales. */
  referencia?: string;
  apto?: string;
};

export async function direccionGuardada(): Promise<DireccionEntrega | null> {
  try {
    const v = JSON.parse(
      (await almacenTelefono.leer(LLAVE_DIRECCION)) ?? 'null',
    ) as DireccionEntrega | null;
    return v &&
      v.texto &&
      Number.isFinite(v.punto?.lat) &&
      Number.isFinite(v.punto?.lng) &&
      !lugarBloqueado({ direccion: v.texto, ...v.punto })
      ? v
      : null;
  } catch {
    return null;
  }
}
