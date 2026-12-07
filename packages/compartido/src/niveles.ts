import type { NivelRep } from './reputacion';

/**
 * C-PUNTOS-POR-COMISION (6 dic 2026, orden de Richard vía Gerencia; docs/PUNTOS-Y-PREMIOS.md).
 * Un punto = 0,10 USD de comisión de Divoox pagada con el saldo del conductor (el valor de cada
 * ciudad se configura en `puntos_valor`). Los puntos suben con cada carrera, entrega o ruta
 * completada; los ocho hitos tienen nombre y su premio se cobra UNA sola vez, con la condición de
 * calidad de la lámina (puntaje de las últimas entregas: Plata 63+, Oro 77+, Diamante 85+).
 * No es un multinivel: cada quien cobra solo por sus propias ventas.
 *
 * Antes (hasta el 6 dic): 10 puntos por entrega de comida y cuatro niveles sin premio; las carreras
 * de Moto, Carro y Envíos no sumaban nada y todos los conductores reales tenían 0 puntos.
 */

/** Centavos de comisión que hacen un punto, en dólares (0,10 USD). */
export const VALOR_PUNTO_USD_CENTAVOS = 10;

export type HitoPuntos = {
  clave: string;
  puntos: number;
  es: string;
  en: string;
  /** Premio del hito, en centavos de dólar (tabla `puntos_premios`; Richard decide los montos). */
  premioCentavos: number;
  /** Nivel de calidad que hace falta para cobrarlo. */
  nivelMinimo: NivelRep;
};

/**
 * Los ocho hitos. Los premios son la PROPUESTA del 6 dic (1 % de lo vendido en los dos primeros y
 * 0,5 % desde el tercero) mientras Richard decide; el servidor los lee de `puntos_premios`.
 */
export const HITOS_PUNTOS: readonly HitoPuntos[] = [
  {
    clave: 'bronce',
    puntos: 2_000,
    es: 'Bronce',
    en: 'Bronze',
    premioCentavos: 2_000,
    nivelMinimo: 'plata',
  },
  {
    clave: 'plata',
    puntos: 5_000,
    es: 'Plata',
    en: 'Silver',
    premioCentavos: 3_000,
    nivelMinimo: 'plata',
  },
  {
    clave: 'oro',
    puntos: 10_000,
    es: 'Oro',
    en: 'Gold',
    premioCentavos: 2_500,
    nivelMinimo: 'oro',
  },
  {
    clave: 'platino',
    puntos: 20_000,
    es: 'Platino',
    en: 'Platinum',
    premioCentavos: 5_000,
    nivelMinimo: 'oro',
  },
  {
    clave: 'diamante',
    puntos: 50_000,
    es: 'Diamante',
    en: 'Diamond',
    premioCentavos: 15_000,
    nivelMinimo: 'diamante',
  },
  {
    clave: 'zafiro',
    puntos: 100_000,
    es: 'Zafiro',
    en: 'Sapphire',
    premioCentavos: 25_000,
    nivelMinimo: 'diamante',
  },
  {
    clave: 'leyenda',
    puntos: 200_000,
    es: 'Leyenda',
    en: 'Legend',
    premioCentavos: 50_000,
    nivelMinimo: 'diamante',
  },
  {
    clave: 'corona',
    puntos: 400_000,
    es: 'Corona',
    en: 'Crown',
    premioCentavos: 100_000,
    nivelMinimo: 'diamante',
  },
];

/** Antes del primer hito. */
export const NIVEL_INICIAL = { clave: 'inicial', es: 'Inicial', en: 'Starter' } as const;

/** Compatibilidad: la lista de niveles por puntos (el inicial y los ocho hitos). */
export const NIVELES = [
  { ...NIVEL_INICIAL, minimo: 0 },
  ...HITOS_PUNTOS.map((h) => ({ clave: h.clave, minimo: h.puntos, es: h.es, en: h.en })),
];

/**
 * Puntos de una comisión, en CENTÉSIMOS de punto (enteros, para no perder las carreras chicas:
 * 0,11 de comisión son 1,1 puntos). Sin valor configurado o sin comisión: cero.
 */
export function centipuntosDeComision(
  comisionCentavos: number,
  valorPuntoCentavos: number,
): number {
  if (!(comisionCentavos > 0) || !(valorPuntoCentavos > 0)) return 0;
  return Math.round((comisionCentavos * 100) / valorPuntoCentavos);
}

export type Nivel = {
  clave: string;
  indice: number;
  es: string;
  en: string;
  puntos: number;
  siguiente: {
    clave: string;
    es: string;
    en: string;
    puntos: number;
    faltan: number;
    premioCentavos: number;
  } | null;
  /** Cuánto lleva del camino al siguiente hito, de 0 a 1 (1 en el último). */
  avance: number;
};

export function nivelDe(puntos: number, hitos: readonly HitoPuntos[] = HITOS_PUNTOS): Nivel {
  const p = Math.max(0, Math.floor(Number(puntos) || 0));
  const orden = [...hitos].sort((a, b) => a.puntos - b.puntos);
  const alcanzados = orden.filter((h) => p >= h.puntos);
  const actual = alcanzados.at(-1) ?? null;
  const sig = orden.at(alcanzados.length) ?? null;
  const desde = actual?.puntos ?? 0;
  return {
    clave: actual?.clave ?? NIVEL_INICIAL.clave,
    indice: alcanzados.length,
    es: actual?.es ?? NIVEL_INICIAL.es,
    en: actual?.en ?? NIVEL_INICIAL.en,
    puntos: p,
    siguiente: sig
      ? {
          clave: sig.clave,
          es: sig.es,
          en: sig.en,
          puntos: sig.puntos,
          faltan: sig.puntos - p,
          premioCentavos: sig.premioCentavos,
        }
      : null,
    avance: sig ? (p - desde) / (sig.puntos - desde) : 1,
  };
}
