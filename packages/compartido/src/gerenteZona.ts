/**
 * C-GERENTE-ZONA (30 nov 2026, Richard: un Gerente de Zona por zona, con sus ganancias) — todos los
 * países. Lo que comparten el servidor, el panel y Divoox Driver: la versión vigente del acuerdo que
 * el Gerente acepta en la app, su texto corto y los porcentajes de fábrica. Fuente del modelo:
 * `MODELO-GERENTE-DE-ZONA.md` de Gerencia.
 */

/** La versión vigente del acuerdo. Cambiarla pide que cada Gerente lo vuelva a aceptar. */
export const ACUERDO_GERENTE_VERSION = '2026-12-01';
/**
 * C-ACUERDO-FUNDADOR (1 dic 2026, Richard): la versión de antes (12 meses, «se te retira», «tu equipo
 * pasa a otro»). Las apps instaladas que todavía la traen dentro no reciben su tarjeta (el servidor les
 * dice que no hace falta): así nadie vuelve a leer ese texto mientras actualiza la app. Quien YA la
 * aceptó pasa a la nueva sin volver a aceptar (Gerencia: «la nueva solo les da más»).
 */
export const ACUERDO_GERENTE_ANTERIOR = '2026-11-30';

export type PorcentajesGerente = {
  /** % del saldo que vende su Punto Divoox. */
  saldo: number;
  /** % de lo que Divoox gana con los conductores de su equipo. */
  equipo: number;
  /** Lo que se suma al % del equipo cuando es Director de Zona. */
  extraDirector: number;
  /**
   * Cuántos meses gana desde su nombramiento. 0 = SIN vencimiento: el acuerdo de fundador
   * (C-ACUERDO-FUNDADOR, Richard, 1 dic 2026), el único que existe hoy.
   */
  meses: number;
};

/** Los porcentajes de fábrica (la clave `gerentes:porcentajes` de `config` los reemplaza). */
export const PORCENTAJES_GERENTE_FABRICA: PorcentajesGerente = {
  saldo: 10,
  equipo: 15,
  extraDirector: 5,
  meses: 0,
};

export type CargoGerente = 'gerente' | 'director';

/** Lo que gana en una semana y una moneda (centavos enteros). */
export type LiquidacionGerente = {
  moneda: string;
  saldoVendido: number;
  comisionEquipo: number;
  pctSaldo: number;
  pctEquipo: number;
  montoSaldo: number;
  montoEquipo: number;
  /** C-PORCENTAJE-POR-GERENTE: lo que Divoox cobró a los comercios de su equipo, su % y su parte. */
  comisionComercios: number;
  pctComercios: number;
  montoComercios: number;
  total: number;
  /** C-REPARTO-ZONA: con qué se calculó la parte del equipo (puntos de cada viaje) y su alcance. */
  puntosViaje?: number | null;
  tasaViaje?: number | null;
  alcance?: AlcanceGerente;
};

/**
 * C-ACUERDO-FUNDADOR (1 dic 2026, Richard: «no podemos ser crueles… ellos van a buscar las personas,
 * los carros, las motos, armar toda nuestra estructura»). El acuerdo del Gerente de Zona fundador: sin
 * fecha de vencimiento, sin «se te retira» y sin «tu equipo pasa a otro». Si un día deja el cargo, el
 * traspaso de su equipo se acuerda con él. Lo ya ganado siempre se paga. Para el equipo de Divoox es el
 * acuerdo «de fundador»; al Gerente solo se le dice «Gerente de Zona».
 */
const ACUERDO = {
  es: 'Acuerdo de Gerente de Zona. 1) Ganas el {saldo} % del saldo que vendes y el {equipo} % de lo que Divoox gana con los conductores de tu equipo, mientras seas Gerente de Zona, sin fecha de vencimiento. 2) Se calcula solo y se liquida cada semana. 3) Lo que ganas es tuyo y siempre se te paga. 4) Si algún día quieres dejar el cargo, acordamos juntos un traspaso ordenado de tu equipo, con un arreglo justo entre las partes.',
  en: 'Zone Manager Agreement. 1) You earn {saldo}% of the balance you sell and {equipo}% of what Divoox earns from the drivers on your team, for as long as you are a Zone Manager, with no end date. 2) It is calculated automatically and settled every week. 3) What you earn is yours and is always paid to you. 4) If you ever want to step down, we agree together on an orderly handover of your team, with a fair arrangement for both sides.',
} as const;

/** El texto corto del acuerdo, con sus porcentajes (el del equipo ya con el extra si es Director). */
export function textoAcuerdoGerente(
  idioma: 'es' | 'en',
  p: { saldo: number; equipo: number; meses?: number; parte?: string },
): string {
  const base = idioma === 'en' ? ACUERDO.en : ACUERDO.es;
  // C-REPARTO-ZONA: con puntos de cada viaje o toda la zona, la cláusula dice su parte en palabras.
  const conParte = p.parte
    ? base.replace(
        idioma === 'en'
          ? '{equipo}% of what Divoox earns from the drivers on your team'
          : 'el {equipo} % de lo que Divoox gana con los conductores de tu equipo',
        p.parte,
      )
    : base;
  return conParte.replace('{saldo}', String(p.saldo)).replace('{equipo}', String(p.equipo));
}

/** El % del equipo según el cargo. */
export const pctEquipoDe = (p: PorcentajesGerente, cargo: CargoGerente) =>
  p.equipo + (cargo === 'director' ? p.extraDirector : 0);

/**
 * C-PORCENTAJE-POR-GERENTE (9 dic 2026, Richard por Gerencia: «lo firmado manda») — todos los países.
 * Los porcentajes propios de un Gerente, los de su contrato. `null` = rige el general (la clave
 * `gerentes:porcentajes` o los de fábrica), así a los demás no les cambia nada.
 */
export type PorcentajesPropiosGerente = {
  /** % de lo que Divoox gana con los conductores de su equipo (ya es el total: no suma el extra de Director). */
  equipo: number | null;
  /** % del saldo que vende en su caja (0 = no gana aparte por vender saldo). */
  saldo: number | null;
  /** % de lo que Divoox cobra a los comercios de su equipo. */
  restaurantes: number | null;
  /**
   * C-REPARTO-ZONA: su parte como PUNTOS de cada viaje (centésimas: 500 = 5 puntos), sobre una comisión
   * de `tasaViaje` (centésimas: 1500 = 15 %). Si está, manda sobre `equipo`: de una comisión de 1,50 sobre
   * 10,00, 5 puntos son 0,50 (un tercio exacto, sin redondear el porcentaje).
   */
  puntosViaje?: number | null;
  tasaViaje?: number | null;
  /** «equipo» (los conductores de SU equipo) o «zona» (todas las operaciones de su zona). */
  alcance?: AlcanceGerente | null;
};

export type AlcanceGerente = 'equipo' | 'zona';

/** De fábrica nadie gana por los comercios de su equipo: solo quien lo tiene en su contrato. */
export const PCT_COMERCIOS_FABRICA = 0;

/** Los porcentajes que rigen para UN Gerente, y si son los suyos propios. */
export type PorcentajesDeGerente = {
  /** % de la comisión, redondeado (para mostrar); el cálculo usa la fracción exacta. */
  equipo: number;
  saldo: number;
  restaurantes: number;
  propios: boolean;
  alcance: AlcanceGerente;
  /** La fracción exacta de la comisión: numerador / denominador. */
  fraccion: { num: number; den: number };
  /** Si su parte es en puntos de cada viaje: los puntos y la comisión sobre la que se cuentan (centésimas). */
  puntosViaje: number | null;
  tasaViaje: number | null;
};

export function porcentajesDeGerente(
  general: PorcentajesGerente,
  cargo: CargoGerente,
  propios: PorcentajesPropiosGerente | null | undefined,
): PorcentajesDeGerente {
  const puntos = propios?.puntosViaje ?? null;
  const tasa = propios?.tasaViaje ?? null;
  const enPuntos = puntos != null && tasa != null && tasa > 0;
  const pct = propios?.equipo ?? pctEquipoDe(general, cargo);
  const fraccion = enPuntos ? { num: puntos, den: tasa } : { num: pct, den: 100 };
  return {
    equipo: enPuntos ? Math.round((puntos * 100) / tasa) : pct,
    saldo: propios?.saldo ?? general.saldo,
    restaurantes: propios?.restaurantes ?? PCT_COMERCIOS_FABRICA,
    propios: Boolean(
      propios &&
      (propios.equipo != null ||
        propios.saldo != null ||
        propios.restaurantes != null ||
        enPuntos ||
        propios.alcance != null),
    ),
    alcance: propios?.alcance ?? 'equipo',
    fraccion,
    puntosViaje: enPuntos ? puntos : null,
    tasaViaje: enPuntos ? tasa : null,
  };
}

/** Lo que le toca de un monto (centavos) por una fracción exacta, hacia abajo: nunca se paga de más. */
export const parteFraccion = (monto: number, f: { num: number; den: number }) =>
  f.den > 0 ? Math.floor((monto * f.num) / f.den) : 0;

/** «5 puntos», «2,25 puntos»: centésimas de punto en palabras cortas. */
export function textoPuntos(centesimas: number, idioma: 'es' | 'en') {
  const n = centesimas / 100;
  const t = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '');
  return idioma === 'en' ? t : t.replace('.', ',');
}

/**
 * C-REPARTO-ZONA: la parte de un Gerente en palabras, para su panel, su app y su acuerdo:
 * «5 puntos de cada viaje de toda la zona (la comisión es del 15 %)» o «el 15 % de la comisión de su equipo».
 */
export function textoParteGerente(
  pg: Pick<PorcentajesDeGerente, 'equipo' | 'alcance' | 'puntosViaje' | 'tasaViaje'>,
  idioma: 'es' | 'en',
): string {
  const zona = pg.alcance === 'zona';
  if (pg.puntosViaje != null && pg.tasaViaje != null) {
    const p = textoPuntos(pg.puntosViaje, idioma);
    const t = textoPuntos(pg.tasaViaje, idioma);
    return idioma === 'en'
      ? `${p} points of every trip ${zona ? 'in the whole zone' : 'of your team'} (the commission is ${t}%)`
      : `${p} puntos de cada viaje ${zona ? 'de toda la zona' : 'de tu equipo'} (la comisión es del ${t} %)`;
  }
  return idioma === 'en'
    ? `${pg.equipo}% of the commission ${zona ? 'of every trip in the whole zone' : 'of your team'}`
    : `el ${pg.equipo} % de la comisión ${zona ? 'de cada viaje de toda la zona' : 'de tu equipo'}`;
}

/** La fracción de la comisión que se lleva un Gerente, entre 0 y 1. */
export const fraccionDe = (pg: Pick<PorcentajesDeGerente, 'fraccion'>) =>
  pg.fraccion.den > 0 ? pg.fraccion.num / pg.fraccion.den : 0;

/** Lo que le toca de un monto (centavos), redondeado hacia abajo: nunca se paga de más. */
export const parteDe = (monto: number, pct: number) => Math.floor((monto * pct) / 100);
