/**
 * C-EN-VIVO-ZONA (30 nov 2026, roadmap 0.5b-1, Richard vía Gerencia) — todos los países.
 * El semáforo de una zona en vivo, como el tablero de operación de los grandes (oferta contra
 * demanda): cuántos conductores hay libres para lo que se está pidiendo, cuánto espera la gente y
 * cuántos pedidos se quedaron sin conductor. Una sola regla, la misma en el servidor y en el panel.
 */
export type ColorSemaforo = 'verde' | 'amarillo' | 'rojo';

export type MedidasZona = {
  /** Conductores conectados sin pausa y sin viaje ni pedido en curso. */
  libres: number;
  conectados: number;
  /** Viajes buscando conductor y pedidos de comida esperando repartidor, ahora. */
  esperando: number;
  /** Segundos que lleva esperando el más antiguo de ellos (0 si nadie espera). */
  esperaMasLargaS: number;
  /** Promedio de segundos hasta tener conductor, en la última hora (null si no hubo). */
  esperaPromedioS: number | null;
  /** Pedidos que terminaron sin conductor en la última hora. */
  sinConductorHora: number;
};

/** Los límites del semáforo (minutos y cantidades), escritos una sola vez. */
export const LIMITES_SEMAFORO = {
  esperaAmarilloS: 5 * 60,
  esperaRojoS: 10 * 60,
  sinConductorRojo: 3,
} as const;

export type MotivoSemaforo =
  | 'sin_libres_con_espera'
  | 'espera_muy_larga'
  | 'muchos_sin_conductor'
  | 'espera_larga'
  | 'alguno_sin_conductor'
  | 'pocos_libres'
  | 'nadie_conectado'
  | 'todo_bien';

export function semaforoZona(m: MedidasZona): { color: ColorSemaforo; motivo: MotivoSemaforo } {
  const L = LIMITES_SEMAFORO;
  const espera = Math.max(m.esperaMasLargaS, m.esperaPromedioS ?? 0);
  if (m.esperando > 0 && m.libres === 0) return { color: 'rojo', motivo: 'sin_libres_con_espera' };
  if (espera >= L.esperaRojoS) return { color: 'rojo', motivo: 'espera_muy_larga' };
  if (m.sinConductorHora >= L.sinConductorRojo)
    return { color: 'rojo', motivo: 'muchos_sin_conductor' };
  if (espera >= L.esperaAmarilloS) return { color: 'amarillo', motivo: 'espera_larga' };
  if (m.sinConductorHora > 0) return { color: 'amarillo', motivo: 'alguno_sin_conductor' };
  if (m.conectados === 0) return { color: 'amarillo', motivo: 'nadie_conectado' };
  if (m.libres < m.esperando + 1) return { color: 'amarillo', motivo: 'pocos_libres' };
  return { color: 'verde', motivo: 'todo_bien' };
}

/** Lo que dice cada motivo, para el panel (español e inglés). */
export const TEXTO_SEMAFORO: Record<'es' | 'en', Record<MotivoSemaforo, string>> = {
  es: {
    sin_libres_con_espera: 'Hay gente esperando y ningún conductor libre',
    espera_muy_larga: 'La espera pasa de diez minutos',
    muchos_sin_conductor: 'Varios pedidos se quedaron sin conductor en la última hora',
    espera_larga: 'La espera pasa de cinco minutos',
    alguno_sin_conductor: 'Un pedido se quedó sin conductor en la última hora',
    nadie_conectado: 'No hay conductores conectados',
    pocos_libres: 'Quedan pocos conductores libres',
    todo_bien: 'Hay conductores libres y nadie espera de más',
  },
  en: {
    sin_libres_con_espera: 'People are waiting and no driver is free',
    espera_muy_larga: 'Wait time is over ten minutes',
    muchos_sin_conductor: 'Several requests found no driver in the last hour',
    espera_larga: 'Wait time is over five minutes',
    alguno_sin_conductor: 'A request found no driver in the last hour',
    nadie_conectado: 'No drivers are online',
    pocos_libres: 'Few drivers are free',
    todo_bien: 'Drivers are free and nobody is waiting too long',
  },
};

/** El texto del motivo del semáforo en el idioma pedido. */
export function textoSemaforo(idioma: 'es' | 'en', motivo: MotivoSemaforo): string {
  const t = idioma === 'en' ? TEXTO_SEMAFORO.en : TEXTO_SEMAFORO.es;
  return new Map<string, string>(Object.entries(t)).get(motivo) ?? '';
}
