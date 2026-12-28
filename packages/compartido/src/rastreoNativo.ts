import { CODIGO_VIAJE_NO_ES_TUYO } from './colaPuntosGps';
import { LATIDO_UBICACION_MS, LECTURA_VIEJA_MS, MOVIDO_LATIDO_M } from './latidoUbicacion';
import {
  MAXIMO_CORTE_S,
  MINIMO_CORTE_S,
  MOVIDO_LIBRE_M,
  tocaMandarSegunModo,
  type ModoRastreo,
} from './rastreoConductor';
import { PRECISION_MAX_M, ubicacionAdmisible } from './servicioUbicacion';

/**
 * C-RASTREO-NATIVO (28 dic 2026) — todos los países · Driver Android. Las reglas del servicio nativo de
 * rastreo (`packages/rastreo-nativo`). Esta es la FUENTE: Kotlin las repite en `Reglas.kt` y la lista de
 * casos `packages/rastreo-nativo/casos/reglas.json` corre contra los dos. Si uno cambia y el otro no, rojo.
 *
 * Lo que ya existía no se copia: «¿toca mandar?» es `tocaMandarSegunModo` y «¿se admite el punto?» es
 * `ubicacionAdmisible`. Aquí viven solo las reglas que el motor viejo no tenía.
 */
export const tocaMandarNativo = tocaMandarSegunModo;
export const puntoAdmisibleNativo = ubicacionAdmisible;

/** La cola del teléfono: tantos puntos o tanto tiempo, lo que llegue primero (plano, sección 5). */
export const COLA_MAX_PUNTOS = 500;
export const COLA_MAX_EDAD_MS = 30 * 60_000;
/** El reintento del envío: de cinco segundos a dos minutos; con un viaje en curso, medio minuto. */
export const REINTENTO_BASE_MS = 5_000;
export const REINTENTO_TOPE_MS = 120_000;
export const REINTENTO_TOPE_ACTIVO_MS = 30_000;
/** Los dos relojes del servicio (plano, sección 4). */
export const RELOJ_ENVIO_MS = 30_000;
export const RELOJ_VIDA_MS = 60_000;
export const TOPE_LECTURA_FRESCA_MS = 10_000;

/** Los números que Kotlin tiene que repetir igual, con el mismo nombre que en `Reglas.kt`. */
export const CONSTANTES_RASTREO_NATIVO = {
  LATIDO_MS: LATIDO_UBICACION_MS,
  MOVIDO_ACTIVO_M: MOVIDO_LATIDO_M,
  MOVIDO_LIBRE_M,
  PRECISION_MAX_M,
  LECTURA_VIEJA_MS,
  MINIMO_CORTE_S,
  MAXIMO_CORTE_S,
  COLA_MAX_PUNTOS,
  COLA_MAX_EDAD_MS,
  REINTENTO_BASE_MS,
  REINTENTO_TOPE_MS,
  REINTENTO_TOPE_ACTIVO_MS,
  RELOJ_ENVIO_MS,
  RELOJ_VIDA_MS,
  TOPE_LECTURA_FRESCA_MS,
} as const;

/** Por qué se cortó, de lo que más manda a lo que menos (plano, sección 6). */
export const CAUSAS_CORTE_NATIVO = [
  'sesion_terminada',
  'permiso_quitado',
  'gps_apagado',
  'proceso_muerto',
  'servicio_detenido',
  'envio_fallo',
  'sin_lecturas',
] as const;
export type CausaCorteNativo = (typeof CAUSAS_CORTE_NATIVO)[number];

/** Lo que el servicio sabe del rato entre el último envío que el servidor recibió y ahora. */
export type HechosDelHueco = {
  ultimoEnvioEn: number | null;
  ahora: number;
  sesionTerminada: boolean;
  /** El permiso de ubicación sigue dado. */
  permiso: boolean;
  gpsEncendido: boolean;
  /** El proceso de Driver nació dentro del hueco (Android o la marca lo habían cerrado). */
  procesoMurio: boolean;
  /** El proceso siguió vivo pero el servicio se detuvo. */
  servicioDetenido: boolean;
  /** Lecturas del GPS que llegaron dentro del hueco. */
  lecturas: number;
};

/**
 * ¿Fue un corte, y de qué? Corte = más de tres minutos y menos de un día sin que el servidor recibiera
 * nada (lo mismo que `corteDeUbicacion`). La causa es la primera que se cumple, en el orden de
 * `CAUSAS_CORTE_NATIVO`: si llegaron lecturas y nada salió, falló el envío; si no llegó ninguna, el GPS.
 */
export function corteNativo(h: HechosDelHueco): { s: number; causa: CausaCorteNativo } | null {
  if (!h.ultimoEnvioEn) return null;
  const s = Math.round((h.ahora - h.ultimoEnvioEn) / 1000);
  if (s < MINIMO_CORTE_S || s > MAXIMO_CORTE_S) return null;
  const causa: CausaCorteNativo = h.sesionTerminada
    ? 'sesion_terminada'
    : !h.permiso
      ? 'permiso_quitado'
      : !h.gpsEncendido
        ? 'gps_apagado'
        : h.procesoMurio
          ? 'proceso_muerto'
          : h.servicioDetenido
            ? 'servicio_detenido'
            : h.lecturas > 0
              ? 'envio_fallo'
              : 'sin_lecturas';
  return { s, causa };
}

/**
 * Qué puntos de la cola se quedan (sus posiciones en la lista, que va del más viejo al más nuevo). Los
 * del viaje en curso no se sueltan nunca. De los demás: fuera los de más de `maxEdadMs`, y si aun así
 * hay más de `maxPuntos`, fuera los más viejos hasta caber.
 */
export function recorteDeCola(
  puntos: readonly { leidaEn: number; viajeId: string | null }[],
  ahora: number,
  viajeEnCurso: string | null,
  maxPuntos = COLA_MAX_PUNTOS,
  maxEdadMs = COLA_MAX_EDAD_MS,
): number[] {
  const delViaje = (v: string | null) => viajeEnCurso !== null && v === viajeEnCurso;
  const quedan = puntos
    .map((p, i) => ({ i, protegido: delViaje(p.viajeId), edad: ahora - p.leidaEn }))
    .filter((p) => p.protegido || p.edad <= maxEdadMs);
  let sobran = quedan.length - maxPuntos;
  return quedan
    .filter((p) => {
      if (sobran <= 0 || p.protegido) return true;
      sobran -= 1;
      return false;
    })
    .map((p) => p.i);
}

/**
 * Cuánto espera el envío antes de reintentar, según los fallos seguidos: cinco segundos y el doble cada
 * vez, hasta dos minutos. Con un pedido, viaje o ruta en curso, hasta medio minuto: el cliente no puede
 * dejar de ver al conductor (la regla de hoy en `ubicacionFondo.ts`). Sin fallos no se espera.
 */
export function esperaReintento(fallosSeguidos: number, modo: ModoRastreo): number {
  if (fallosSeguidos <= 0) return 0;
  const tope = modo === 'activo' ? REINTENTO_TOPE_ACTIVO_MS : REINTENTO_TOPE_MS;
  return Math.min(tope, REINTENTO_BASE_MS * 2 ** (Math.min(fallosSeguidos, 20) - 1));
}

/** Qué hace el envío con lo que contestó el servidor. */
export const RESPUESTAS_ENVIO = [
  'recibido',
  'sesion_terminada',
  'viaje_no_es_tuyo',
  'descartar',
  'reintentar',
] as const;
export type RespuestaEnvio = (typeof RESPUESTAS_ENVIO)[number];

/**
 * Qué hace el envío nativo con la respuesta del servidor (Gerencia, 28 dic 2026).
 *  - SOLO un 401 con la marca del servidor (cabecera `x-sesion: terminada` o código `sesion_terminada`)
 *    es «sesión terminada»: borra el token, para y avisa. Ningún otro 401 ni error borra nada.
 *  - 409 con `viaje_no_es_tuyo`: el viaje ya no es suyo; la posición sigue saliendo sin ese viaje.
 *  - 400, 413 y 422: el servidor no quiere ESE envío y repetirlo no cambia nada; se suelta ese punto.
 *  - Todo lo demás (401 sin marca, 403, 429, 5xx, sin respuesta): se reintenta con su espaciado.
 */
export function respuestaDelEnvio(
  estado: number,
  marcaSesion: string | null,
  codigo: string | null,
): RespuestaEnvio {
  if (estado >= 200 && estado <= 299) return 'recibido';
  if (estado === 401 && (marcaSesion === 'terminada' || codigo === 'sesion_terminada'))
    return 'sesion_terminada';
  if (estado === 409 && codigo === CODIGO_VIAJE_NO_ES_TUYO) return 'viaje_no_es_tuyo';
  if (estado === 400 || estado === 413 || estado === 422) return 'descartar';
  return 'reintentar';
}
