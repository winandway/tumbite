import { type CuerpoUbicacion, paraEnviarUbicacion } from './rastreoConductor';

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard) — todos los países. El internet de Venezuela
 * se cae a cada rato y el GPS lee un punto cada pocos segundos: sin señal, Divoox Driver guarda los
 * puntos en el teléfono (sobreviven a que la app se cierre) y, al volver, PRIMERO pregunta al servidor
 * si el viaje sigue siendo suyo y después los manda juntos (`POST /datos/repartidor/ubicaciones`).
 * Nada cambia de dueño por un corte: el servidor nunca quita un viaje aceptado por silencio.
 */

/**
 * Tope de puntos guardados (unos 25 minutos a un punto cada 5 s). C-VIAJE-SIN-SENAL-COMPLETO: al
 * llenarse, los viejos se adelgazan (uno de cada dos) en vez de soltarse: el camino queda entero.
 */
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

/**
 * C-VIAJE-SIN-SENAL-COMPLETO (22 dic 2026): deja la lista dentro del tope sin perder el principio ni el
 * final del camino. Los últimos (un cuarto del tope) quedan tal cual; de los anteriores, uno de cada dos.
 */
export function adelgazarPuntos<T>(lista: T[], max: number): T[] {
  let l = lista;
  while (l.length > max) {
    const recientes = Math.max(1, Math.floor(max / 4));
    const viejos = l.slice(0, l.length - recientes);
    const ralos = viejos.filter((_, i) => i % 2 === 0);
    const siguiente = [...ralos, ...l.slice(l.length - recientes)];
    // Un tope tan chico que ya no adelgaza: se queda con los más nuevos (nunca se queda en un bucle).
    if (siguiente.length >= l.length) return l.slice(l.length - max);
    l = siguiente;
  }
  return l;
}

// El formato anterior, sin viajeId, sigue siendo válido. Un punto sin viaje nunca
// hereda el que esté en pantalla cuando vuelva la red.
// `libre`: se guardó esperando, sin viaje, pedido ni ruta. Nunca viaja al servidor.
type PuntoEnCola = CuerpoUbicacion & { viajeId?: string; libre?: boolean };
const viajeDe = (p?: PuntoEnCola) =>
  typeof p?.viajeId === 'string' && p.viajeId.length > 0 ? p.viajeId : null;

/** Cola de puntos con tope. `cargar`/`serializar` la guardan en el teléfono. */
export function colaPuntos(max = MAX_PUNTOS_GUARDADOS) {
  let puntos: PuntoEnCola[] = [];
  // Se conserva el orden, incluso si después de otro viaje vuelve el primero.
  function grupos(n: number) {
    const resultado: PuntoEnCola[][] = [];
    for (const punto of puntos.slice(0, n)) {
      const ultimo = resultado.at(-1);
      if (ultimo && viajeDe(ultimo[0]) === viajeDe(punto)) ultimo.push(punto);
      else resultado.push([punto]);
    }
    return resultado;
  }
  function preparar(grupo: PuntoEnCola[], ahora: number) {
    const van = new Set(grupo);
    return {
      viajeId: viajeDe(grupo[0]),
      puntos: [...van].map(({ viajeId: _viaje, libre: _libre, ...p }) => {
        void _viaje;
        void _libre;
        return paraEnviarUbicacion(p, ahora);
      }),
      soltar: () => {
        puntos = puntos.filter((p) => !van.has(p));
      },
    };
  }
  return {
    agregar(p: PuntoEnCola) {
      puntos.push(p);
      if (puntos.length > max) puntos = adelgazarPuntos(puntos, max);
    },
    /**
     * C-UBICACION-NO-ENMUDECE: esperando, solo importa dónde está AHORA. Suelta los puntos guardados
     * esperando, menos el último de la cola. Los de un viaje, un pedido o una ruta no se tocan: de ahí
     * sale el recorrido que se cobra.
     */
    soloUltimaLibre() {
      const ultimo = puntos.at(-1);
      puntos = puntos.filter((p) => p === ultimo || !p.libre || viajeDe(p) !== null);
    },
    tamano: () => puntos.length,
    /** Hasta `n` del primer grupo (del más viejo al más nuevo), listos para viajar con su edad. */
    lote(n = PUNTOS_POR_LOTE, ahora = Date.now()) {
      return preparar(grupos(n)[0] ?? [], ahora).puntos;
    },
    /**
     * C-PASO-GUARDADO-ANTES: un lote y cómo soltarlo cuando el servidor lo reciba. Suelta ESOS puntos,
     * no «los primeros n»: con dos envíos cruzados (uno que contesta tarde) no se lleva los que faltan.
     */
    tomarLote(n = PUNTOS_POR_LOTE, ahora = Date.now()) {
      return preparar(grupos(n)[0] ?? [], ahora);
    },
    /** Congela los grupos al comenzar a enviar, pero calcula la edad al salir cada grupo. */
    *tomarLotes(n = PUNTOS_POR_LOTE) {
      for (const grupo of grupos(n)) yield preparar(grupo, Date.now());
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
          (p): p is PuntoEnCola =>
            typeof p === 'object' &&
            p !== null &&
            Number.isFinite((p as CuerpoUbicacion).lat) &&
            Number.isFinite((p as CuerpoUbicacion).lng),
        );
        puntos = adelgazarPuntos([...buenos, ...puntos], max);
      } catch {
        // Lo guardado no se pudo leer: se empieza de cero (nunca se frena el GPS por esto).
      }
    },
  };
}
