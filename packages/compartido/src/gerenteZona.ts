/**
 * C-GERENTE-ZONA (30 nov 2026, Richard: un Gerente de Zona por zona, con sus ganancias) — todos los
 * países. Lo que comparten el servidor, el panel y Divoox Driver: la versión vigente del acuerdo que
 * el Gerente acepta en la app, su texto corto y los porcentajes de fábrica. Fuente del modelo:
 * `MODELO-GERENTE-DE-ZONA.md` de Gerencia.
 */

/** La versión vigente del acuerdo. Cambiarla pide que cada Gerente lo vuelva a aceptar. */
export const ACUERDO_GERENTE_VERSION = '2026-11-30';

export type PorcentajesGerente = {
  /** % del saldo que vende su Punto Divoox. */
  saldo: number;
  /** % de lo que Divoox gana con los conductores de su equipo. */
  equipo: number;
  /** Lo que se suma al % del equipo cuando es Director de Zona. */
  extraDirector: number;
  /** Cuántos meses gana desde su nombramiento. */
  meses: number;
};

/** Los porcentajes de fábrica (la clave `gerentes:porcentajes` de `config` los reemplaza). */
export const PORCENTAJES_GERENTE_FABRICA: PorcentajesGerente = {
  saldo: 10,
  equipo: 15,
  extraDirector: 5,
  meses: 12,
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
  total: number;
};

const ACUERDO = {
  es: 'Acuerdo de Gerente de Zona. 1) Ganas el {saldo} % del saldo que vendes y el {equipo} % de lo que Divoox gana con los conductores de tu equipo, durante {meses} meses desde tu nombramiento. 2) Se calcula solo y se liquida cada semana. 3) Si dejas el cargo o se te retira por incumplir, dejas de ganar desde ese día; lo ya ganado se te paga. 4) Los conductores y clientes de la zona son de Divoox; si dejas el cargo, tu equipo pasa a otro Gerente de Zona.',
  en: 'Zone Manager Agreement. 1) You earn {saldo}% of the balance you sell and {equipo}% of what Divoox earns from the drivers on your team, for {meses} months from your appointment. 2) It is calculated automatically and settled every week. 3) If you leave the role or it is withdrawn for non-compliance, you stop earning from that day; what you already earned is paid to you. 4) The drivers and customers of the zone belong to Divoox; if you leave the role, your team moves to another Zone Manager.',
} as const;

/** El texto corto del acuerdo, con sus porcentajes (el del equipo ya con el extra si es Director). */
export function textoAcuerdoGerente(
  idioma: 'es' | 'en',
  p: { saldo: number; equipo: number; meses: number },
): string {
  return (idioma === 'en' ? ACUERDO.en : ACUERDO.es)
    .replace('{saldo}', String(p.saldo))
    .replace('{equipo}', String(p.equipo))
    .replace('{meses}', String(p.meses));
}

/** El % del equipo según el cargo. */
export const pctEquipoDe = (p: PorcentajesGerente, cargo: CargoGerente) =>
  p.equipo + (cargo === 'director' ? p.extraDirector : 0);

/** Lo que le toca de un monto (centavos), redondeado hacia abajo: nunca se paga de más. */
export const parteDe = (monto: number, pct: number) => Math.floor((monto * pct) / 100);
