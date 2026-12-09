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
  p: { saldo: number; equipo: number; meses?: number },
): string {
  return (idioma === 'en' ? ACUERDO.en : ACUERDO.es)
    .replace('{saldo}', String(p.saldo))
    .replace('{equipo}', String(p.equipo));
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
};

/** De fábrica nadie gana por los comercios de su equipo: solo quien lo tiene en su contrato. */
export const PCT_COMERCIOS_FABRICA = 0;

/** Los porcentajes que rigen para UN Gerente, y si son los suyos propios. */
export type PorcentajesDeGerente = {
  equipo: number;
  saldo: number;
  restaurantes: number;
  propios: boolean;
};

export function porcentajesDeGerente(
  general: PorcentajesGerente,
  cargo: CargoGerente,
  propios: PorcentajesPropiosGerente | null | undefined,
): PorcentajesDeGerente {
  return {
    equipo: propios?.equipo ?? pctEquipoDe(general, cargo),
    saldo: propios?.saldo ?? general.saldo,
    restaurantes: propios?.restaurantes ?? PCT_COMERCIOS_FABRICA,
    propios: Boolean(
      propios && (propios.equipo != null || propios.saldo != null || propios.restaurantes != null),
    ),
  };
}

/** Lo que le toca de un monto (centavos), redondeado hacia abajo: nunca se paga de más. */
export const parteDe = (monto: number, pct: number) => Math.floor((monto * pct) / 100);
