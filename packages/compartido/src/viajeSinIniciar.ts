import { metrosEntre, radioConPrecision, RADIO_LLEGADA_M, type Punto } from './llegada';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, orden de Richard) — todos los países, viajes de
 * pasajeros. Aquí viven, en una sola pieza, los números del recordatorio «No has iniciado el viaje» y
 * la regla que dice cuándo suena. Los usan Driver (pantalla y tarea de fondo) y el servidor.
 *
 * [INF] Ninguna plataforma publica sus umbrales: estos son los de arranque de Divoox (ficha
 * docs/investigaciones-rea/2026-12-26-inicio-de-viaje-sin-codigo.md, 5.4). Se ajustan con datos.
 */
export const RECORDATORIO_INICIO = {
  /** [INF] Alejado esto del punto donde marcó «Llegué», ya va rodando. */
  metrosAviso: 150,
  /** [INF] 3 m/s son unos 11 km/h: más que caminar o trotar. */
  velocidadMinMs: 3,
  /** [INF] Lecturas seguidas que lo confirman (una sola puede ser un salto del GPS). */
  lecturasSeguidas: 2,
  /** [INF] Una lectura con más error que esto no cuenta. */
  precisionMaxM: 50,
  /** [INF] Más rápido que esto (216 km/h) es un salto del GPS, no un vehículo. */
  velocidadMaxMs: 60,
  /** [INF] Entre un aviso y el siguiente. */
  cadaMs: 30_000,
  /** [INF] Tope de avisos por viaje. */
  maximo: 4,
  /** [INF] A esta distancia, sin iniciar, se enteran el equipo y el pasajero (una vez). */
  metrosAlerta: 500,
} as const;

/** Dónde se marcó «Llegué» y dónde es la recogida. */
export type AnclaInicio = {
  llegada: Punto;
  recogida: Punto | null;
  /** «Llegué» fue lejos, pero después sí pasó por la recogida. */
  pasoPorRecogida?: boolean;
};

/**
 * Metros que el conductor se alejó sin iniciar. Se mide desde donde marcó «Llegué» (así, en un campus
 * o con un punto mal puesto, no hay falsos avisos). Si «Llegué» fue lejos y todavía va hacia la
 * recogida, no se está llevando a nadie: cero.
 */
export function metrosSinIniciar(ahora: Punto, a: AnclaInicio): number {
  const desdeLlegada = metrosEntre(ahora, a.llegada);
  if (!a.recogida) return desdeLlegada;
  const llegadaLejos = metrosEntre(a.llegada, a.recogida);
  if (llegadaLejos <= RADIO_LLEGADA_M) return desdeLlegada;
  const desdeRecogida = metrosEntre(ahora, a.recogida);
  if (!a.pasoPorRecogida && desdeRecogida < llegadaLejos) return 0;
  return Math.min(desdeLlegada, desdeRecogida);
}

/** ¿Se pudo medir con esta precisión? Sin el dato, la lectura vale (apps y teléfonos que no lo dan). */
export const lecturaPrecisa = (precisionM: number | null | undefined) =>
  precisionM == null || precisionM <= RECORDATORIO_INICIO.precisionMaxM;

/**
 * ¿«Llegué» se marcó en la recogida? Es la prueba de que el conductor estuvo ahí: si después inicia
 * lejos, fue un inicio tarde y se respeta el precio acordado.
 */
export const llegoALaRecogida = (l: {
  distanciaM: number | null;
  precisionM: number | null;
}): boolean =>
  l.distanciaM != null && l.distanciaM <= radioConPrecision(RADIO_LLEGADA_M, l.precisionM);

export type LecturaInicio = Punto & {
  /** Hora de la lectura (ms). */
  en: number;
  precisionM?: number | null;
  /** m/s que dice el GPS (null o negativo: no lo sabe). */
  velocidad?: number | null;
};

export type VigilanciaInicio = {
  previa: LecturaInicio | null;
  seguidas: number;
  avisos: number;
  ultimoAvisoEn: number | null;
  pasoPorRecogida: boolean;
  /** La franja «No has iniciado el viaje» está a la vista. */
  rodando: boolean;
};

export const VIGILANCIA_NUEVA: VigilanciaInicio = {
  previa: null,
  seguidas: 0,
  avisos: 0,
  ultimoAvisoEn: null,
  pasoPorRecogida: false,
  rodando: false,
};

/** m/s de esta lectura: lo que dice el GPS o, si no lo sabe, lo recorrido desde la anterior. */
function velocidadDe(l: LecturaInicio, previa: LecturaInicio | null): number {
  if (l.velocidad != null && l.velocidad >= 0) return l.velocidad;
  if (!previa || l.en <= previa.en) return 0;
  return metrosEntre(previa, l) / ((l.en - previa.en) / 1000);
}

/**
 * Una lectura del GPS mientras el viaje está en «Llegué» y sin iniciar. Devuelve lo que se recuerda y
 * si toca avisar AHORA. Nunca inicia el viaje: solo avisa. Parado, caminando o con un salto del GPS
 * no suena.
 */
export function vigilarInicio(
  v: VigilanciaInicio,
  l: LecturaInicio,
  ancla: Omit<AnclaInicio, 'pasoPorRecogida'>,
): { vigilancia: VigilanciaInicio; avisar: boolean } {
  const R = RECORDATORIO_INICIO;
  // Una lectura imprecisa no dice nada; una repetida o más vieja que la anterior, tampoco.
  if (!lecturaPrecisa(l.precisionM) || (v.previa && l.en <= v.previa.en))
    return { vigilancia: v, avisar: false };
  const pasoPorRecogida =
    v.pasoPorRecogida ||
    (ancla.recogida != null && metrosEntre(l, ancla.recogida) <= RADIO_LLEGADA_M);
  const lejos = metrosSinIniciar(l, { ...ancla, pasoPorRecogida }) >= R.metrosAviso;
  const velocidad = velocidadDe(l, v.previa);
  const rueda = lejos && velocidad >= R.velocidadMinMs && velocidad <= R.velocidadMaxMs;
  const seguidas = rueda ? v.seguidas + 1 : 0;
  const confirmado = seguidas >= R.lecturasSeguidas;
  const avisar =
    confirmado &&
    v.avisos < R.maximo &&
    (v.ultimoAvisoEn == null || l.en - v.ultimoAvisoEn >= R.cadaMs);
  return {
    avisar,
    vigilancia: {
      previa: l,
      seguidas,
      avisos: v.avisos + (avisar ? 1 : 0),
      ultimoAvisoEn: avisar ? l.en : v.ultimoAvisoEn,
      pasoPorRecogida,
      // La franja se queda en un semáforo y se va si volvió al punto.
      rodando: lejos && (confirmado || v.rodando),
    },
  };
}
