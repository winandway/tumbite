import { aSql, DIA, ESTADOS, type Estado, type Evidencia, VERSION_REGLAS } from './reglas';

/** C-CAMILA-AUDITOR: lo mínimo para ver las pruebas de aceptación en rojo. El arreglo va en los commits siguientes. */
export type Alcance = { sql: string; valores: unknown[] };
export type Semana = { desde: string; hasta: string };
export const semanaHasta = (ahora: number): Semana => ({
  desde: aSql(ahora - 7 * DIA),
  hasta: aSql(ahora),
});

type Marcha = {
  leidoHasta: string | null;
  faltan: number;
  faltanDesde: string | null;
  detenido: boolean;
};
type Resumen = Semana & {
  encendido: boolean;
  reglas: number;
  total: number;
  comprobables: number;
  estados: { estado: Estado; cuantos: number }[];
  marcha: Marcha;
};
export const resumenAuditor: (
  db: D1Database,
  alcance: Alcance,
  ahora?: number,
) => Promise<Resumen> = () =>
  Promise.resolve({
    encendido: false,
    reglas: VERSION_REGLAS,
    ...semanaHasta(Date.now()),
    total: 0,
    comprobables: 0,
    estados: ESTADOS.map((estado) => ({ estado, cuantos: 0 })),
    marcha: { leidoHasta: null, faltan: 0, faltanDesde: null, detenido: false },
  });

type Pagina = {
  asuntos: { id: string; evidencia: Evidencia[] }[];
  siguiente: { inicio: string; id: string } | null;
};
export const asuntosDe: (
  db: D1Database,
  alcance: Alcance,
  d: Semana & { estado: Estado; antes?: { inicio: string; id: string } | null },
) => Promise<Pagina> = () => Promise.resolve({ asuntos: [], siguiente: null });
