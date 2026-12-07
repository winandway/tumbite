import { type CuerpoUbicacion, paraEnviarUbicacion } from './rastreoConductor';

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard) — todos los países. El internet de Venezuela
 * se cae a cada rato y el GPS lee un punto cada pocos segundos: sin señal, Divoox Driver guarda los
 * puntos en el teléfono (sobreviven a que la app se cierre) y, al volver, PRIMERO pregunta al servidor
 * si el viaje sigue siendo suyo y después los manda juntos (`POST /datos/repartidor/ubicaciones`).
 * Nada cambia de dueño por un corte: el servidor nunca quita un viaje aceptado por silencio.
 */

/** Tope de puntos guardados (unos 25 minutos a un punto cada 5 s); los más viejos se sueltan. */
export const MAX_PUNTOS_GUARDADOS = 300;
/** Los puntos que viajan en un envío (el servidor acepta hasta 300). */
export const PUNTOS_POR_LOTE = 300;
/** El servidor rechaza la ubicación o el paso de un viaje que ya no es de este conductor. */
export const CODIGO_VIAJE_NO_ES_TUYO = 'viaje_no_es_tuyo';
/** El servidor no crea un viaje repetido: devuelve la carrera activa del pasajero. */
export const CODIGO_CARRERA_ACTIVA = 'carrera_activa';

/** ¿La respuesta (o el error de la API) dice que ese viaje ya no es de este conductor? */
export function esViajeNoEsTuyo(e: unknown): boolean {
  const d = (e as { datos?: { codigo?: unknown }; codigo?: unknown } | null) ?? null;
  return d?.codigo === CODIGO_VIAJE_NO_ES_TUYO || d?.datos?.codigo === CODIGO_VIAJE_NO_ES_TUYO;
}

/** Cola de puntos con tope. `cargar`/`serializar` la guardan en el teléfono. */
export function colaPuntos(max = MAX_PUNTOS_GUARDADOS) {
  let puntos: CuerpoUbicacion[] = [];
  return {
    agregar(p: CuerpoUbicacion) {
      puntos.push(p);
      if (puntos.length > max) puntos = puntos.slice(puntos.length - max);
    },
    tamano: () => puntos.length,
    /** Los primeros `n` (del más viejo al más nuevo), listos para viajar con su edad. */
    lote(n = PUNTOS_POR_LOTE, ahora = Date.now()) {
      return puntos.slice(0, n).map((p) => paraEnviarUbicacion(p, ahora));
    },
    /** El servidor recibió los primeros `n`: se sueltan. */
    confirmar(n: number) {
      puntos = puntos.slice(n);
    },
    serializar: () => JSON.stringify(puntos),
    cargar(texto: string | null | undefined) {
      try {
        const lista: unknown = texto ? JSON.parse(texto) : [];
        if (!Array.isArray(lista)) return;
        const buenos = lista.filter(
          (p): p is CuerpoUbicacion =>
            typeof p === 'object' &&
            p !== null &&
            Number.isFinite((p as CuerpoUbicacion).lat) &&
            Number.isFinite((p as CuerpoUbicacion).lng),
        );
        puntos = [...buenos, ...puntos].slice(-max);
      } catch {
        // Lo guardado no se pudo leer: se empieza de cero (nunca se frena el GPS por esto).
      }
    },
  };
}
