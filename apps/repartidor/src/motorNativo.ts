import { Platform } from 'react-native';
import {
  RastreoNativo,
  type RespuestaCuadroBateria,
  type RespuestaInicio,
} from '@tumbite/rastreo-nativo';
import {
  muerteLimpia,
  telefonoLimpio,
  type EstadoTelefonoCorte,
  type ModoRastreo,
  type MuerteDelProceso,
} from '@tumbite/compartido';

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

/** La marca que deja el servicio cuando el servidor contestó que el conductor ya no está conectado. */
export const PARADO_DESCONECTADO_POR_SERVIDOR = 'desconectado_por_servidor';

/**
 * ¿El motor nativo paró porque el servidor desconectó al conductor? Mientras sea así, nada lo vuelve a
 * levantar desde atrás: solo el conductor, conectándose en Driver (entregar la sesión borra la marca).
 */
export function motorNativoDesconectadoPorServidor(): boolean {
  if (!motorNativoEncendido()) return false;
  try {
    return RastreoNativo?.estado()?.paradoPor === PARADO_DESCONECTADO_POR_SERVIDOR;
  } catch (e) {
    console.warn('motor nativo: no se pudo leer por qué paró', e);
    return false;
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
 * Lo que dijo el servidor para este conductor: usa o no el motor nativo. Se llama SOLO al conectarse o
 * al abrir Driver, nunca en medio de un viaje (el módulo, además, no cambia nada con un viaje en curso).
 * Devuelve si el motor nativo queda encendido. Sin el motor en el paquete, siempre false.
 */
export function elegirMotorNativo(si: boolean): boolean {
  if (Platform.OS !== 'android' || !RastreoNativo) return false;
  try {
    return RastreoNativo.elegirMotor(si);
  } catch (e) {
    console.warn('motor nativo: no se pudo elegir el motor', e);
    return false;
  }
}

/** Lo más que se espera al servidor antes de quedarse con el motor de siempre. */
export const ESPERA_MOTOR_MS = 3_000;

/**
 * Driver le pregunta al servidor, UNA vez al conectarse, si este conductor usa el motor nativo, y elige.
 * Si la ruta no existe, falla, contesta otra cosa o tarda, la respuesta es «no»: sigue el motor de
 * siempre, sin ningún aviso (salvo que el nativo ya esté corriendo: entonces no se toca). En viaje no pregunta ni cambia nada. Sin el motor en el paquete no gasta
 * la petición. Nunca lanza.
 */
export async function acordarMotorConServidor(d: {
  token: string | null;
  servidor: string;
  enViaje: boolean;
}): Promise<void> {
  if (Platform.OS !== 'android' || !RastreoNativo || d.enViaje) return;
  try {
    if (RastreoNativo.estado()?.enElPaquete !== true) return;
  } catch (e) {
    console.warn('motor nativo: no se pudo leer su estado', e);
    return;
  }
  // `null` = el servidor no dijo nada claro (sin red, tardó, error, respuesta ilegible).
  let dicho: boolean | null = null;
  if (d.token) {
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), ESPERA_MOTOR_MS);
    try {
      const r = await fetch(`${d.servidor.replace(/\/+$/, '')}/datos/repartidor/motor-rastreo`, {
        headers: { Authorization: `Bearer ${d.token}` },
        signal: corte.signal,
      });
      if (r.ok) {
        const nativo = ((await r.json()) as { nativo?: unknown }).nativo;
        if (typeof nativo === 'boolean') dicho = nativo;
      }
    } catch {
      // Sin red, cortado por tardar o respuesta ilegible: «no».
    } finally {
      clearTimeout(reloj);
    }
  }
  // Driver se reabre con el nativo YA corriendo: solo un «no» claro del servidor lo cambia. Una
  // respuesta que no dice nada no apaga un motor que anda (se vuelve a preguntar al conectarse).
  if (dicho === null && motorNativoVivo() === true) return;
  elegirMotorNativo(dicho === true);
}

/** Deja escrito en el registro del motor nativo que se detuvo el motor de siempre, con su motivo. */
export function anotarParadaDeSiempre(motivo: string): void {
  if (Platform.OS !== 'android') return;
  try {
    RastreoNativo?.anotarParadaDeSiempre?.(motivo);
  } catch (e) {
    console.warn('motor nativo: no se pudo anotar la parada del motor de siempre', e);
  }
}

/**
 * El cuadro directo de exención de batería de Android. No mira quién usa el motor: si la compilación lo
 * lleva, es para todos. Cualquier respuesta que no sea «pedido» o «ya» manda al camino de siempre.
 */
export function pedirExencionBateriaNativa(): RespuestaCuadroBateria {
  if (Platform.OS !== 'android' || !RastreoNativo) return 'sin_cuadro';
  try {
    return RastreoNativo.pedirExencionBateria();
  } catch (e) {
    console.warn('batería: no se pudo abrir el cuadro directo', e);
    return 'negado';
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

/**
 * C-BITACORA-CORTES: cómo está el teléfono ahora, leído de Android por el módulo. Solo lee, así que NO
 * mira el interruptor: sirve también con el motor de siempre. null = no se pudo leer (iPhone, web, una
 * compilación sin el módulo).
 */
export function leerTelefonoNativo(): EstadoTelefonoCorte | null {
  if (Platform.OS !== 'android' || !RastreoNativo) return null;
  try {
    return telefonoLimpio(RastreoNativo.telefono());
  } catch (e) {
    console.warn('teléfono: no se pudo leer su estado', e);
    return null;
  }
}

/** C-BITACORA-CORTES: por qué murió el proceso la última vez, según Android. Solo lee. */
export function ultimaMuerteNativa(): MuerteDelProceso | null {
  if (Platform.OS !== 'android' || !RastreoNativo) return null;
  try {
    // Solo razón de lista cerrada, importancia y hora: el texto libre de Android (puede nombrar otra
    // app) y el código de salida se descartan aquí, aunque el módulo los entregue.
    return muerteLimpia(RastreoNativo.ultimaMuerte());
  } catch (e) {
    console.warn('teléfono: no se pudo leer la última muerte del proceso', e);
    return null;
  }
}

/** C-BITACORA-CORTES: marca y modelo del aparato (no de la persona). Vacíos si no se pueden leer. */
export function aparatoNativo(): { marca: string; modelo: string } {
  try {
    const a = Platform.OS === 'android' ? RastreoNativo?.aparato() : null;
    return { marca: String(a?.marca ?? ''), modelo: String(a?.modelo ?? '') };
  } catch (e) {
    console.warn('teléfono: no se pudo leer la marca y el modelo', e);
    return { marca: '', modelo: '' };
  }
}
