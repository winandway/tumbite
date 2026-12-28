import { Platform } from 'react-native';
import { RastreoNativo, type RespuestaInicio } from '@tumbite/rastreo-nativo';
import type { ModoRastreo } from '@tumbite/compartido';

/**
 * C-RASTREO-NATIVO (28 dic 2026) — todos los países · Driver Android. El ÚNICO archivo de Driver que
 * habla con el motor nativo de rastreo (`packages/rastreo-nativo`).
 *
 * El motor nativo solo está encendido en la copia de pruebas (lo dice el propio módulo, por una marca
 * en el manifiesto). En la tienda, en iPhone y en la web `motorNativoEncendido()` es false y nada de
 * aquí hace nada: manda el motor de siempre. Nunca corren los dos a la vez: quien enciende este apaga
 * antes la tarea de expo-location (`ubicacionFondo.ts`).
 */
export function motorNativoEncendido(): boolean {
  if (Platform.OS !== 'android' || !RastreoNativo) return false;
  try {
    return RastreoNativo.estado()?.motor === 'nativo';
  } catch (e) {
    console.warn('motor nativo: no se pudo leer su estado', e);
    return false;
  }
}

/** ¿El servicio nativo está vivo y en primer plano? null = este motor no manda. */
export function motorNativoVivo(): boolean | null {
  if (!motorNativoEncendido()) return null;
  try {
    return RastreoNativo?.estado()?.vivo ?? null;
  } catch (e) {
    console.warn('motor nativo: no se pudo leer su estado', e);
    return null;
  }
}

/**
 * Entrega la sesión al servicio y lo arranca. Sin token no arranca nada: nunca se rastrea a alguien sin
 * sesión. Devuelve lo que contestó el módulo, o null si este motor no manda.
 */
export function iniciarMotorNativo(d: {
  token: string | null;
  servidor: string;
  viajeId: string | null;
  modo: ModoRastreo;
  causa: string;
}): RespuestaInicio | null {
  if (!motorNativoEncendido() || !RastreoNativo) return null;
  if (!d.token) return 'sin_sesion';
  try {
    if (!RastreoNativo.actualizarSesion(d.token, d.servidor)) return 'sin_sesion';
    RastreoNativo.ponerViaje(d.viajeId, d.modo);
    return RastreoNativo.iniciar(d.causa);
  } catch (e) {
    console.warn('motor nativo: no se pudo iniciar', e);
    return 'negado';
  }
}

/** El viaje en curso y el modo, cada vez que cambian. */
export function ponerViajeNativo(viajeId: string | null, modo: ModoRastreo): void {
  if (!motorNativoEncendido()) return;
  try {
    RastreoNativo?.ponerViaje(viajeId, modo);
  } catch (e) {
    console.warn('motor nativo: no se pudo poner el viaje', e);
  }
}

/** Al desconectarse o cerrar sesión: borra el token nativo y apaga el servicio. */
export function detenerMotorNativo(motivo: string): void {
  if (!motorNativoEncendido()) return;
  try {
    RastreoNativo?.detener(motivo);
  } catch (e) {
    console.warn('motor nativo: no se pudo detener', e);
  }
}

/**
 * El servicio supo, al vaciar su cola o en un latido, que el viaje ya no es de este conductor. La
 * pantalla roja la pone quien escucha. Devuelve cómo dejar de escuchar (o null si este motor no manda).
 */
export function alPerderViajeNativo(avisar: (viajeId: string) => void): (() => void) | null {
  if (!motorNativoEncendido() || !RastreoNativo) return null;
  try {
    const oyente = RastreoNativo.addListener('viajePerdido', (d) => avisar(d.viajeId));
    return () => oyente.remove();
  } catch (e) {
    console.warn('motor nativo: no se pudo escuchar el viaje perdido', e);
    return null;
  }
}
