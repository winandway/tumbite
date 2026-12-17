import * as Location from 'expo-location';
import { permisoAproximado } from '@tumbite/compartido';

/**
 * C-UBICACION-PRECISA (17 dic 2026, Gerencia) — todos los países. Como Uber y DiDi: con la ubicación
 * aproximada el teléfono da una cuadrícula de kilómetros y el conductor aparece lejos de donde está,
 * así que no se puede conectar (ni seguir recibiendo) hasta encender «Ubicación precisa».
 */
export async function ubicacionAproximada(): Promise<boolean> {
  const permiso = await Location.getForegroundPermissionsAsync().catch(() => null);
  return permisoAproximado(permiso);
}
