import {
  ACUERDO_GERENTE_VERSION,
  type CargoGerente,
  type Idioma,
  type LiquidacionGerente,
  PORCENTAJES_GERENTE_FABRICA,
  enIdioma,
  textoAcuerdoGerente,
} from '@tumbite/compartido';

/**
 * C-GERENTE-ZONA (30 nov 2026) — todos los países. Lo que el Gerente de Zona ve de su cargo en «Mi
 * equipo» de Divoox Driver: textos, fechas y reglas puras (sin React Native) para poder probarlas.
 * El cargo llega en `GET /datos/repartidor/mi-equipo` como `gerente`; montos en centavos enteros.
 */
export type LiquidacionSemanaDriver = LiquidacionGerente & {
  id?: string;
  semana: string;
  estado: 'por_pagar' | 'pagada';
  pagadaEn?: string | null;
};

export type GerenteDriver = {
  id: string;
  cargo: CargoGerente;
  zona: { id: string; nombre: string };
  inicioEn: string;
  venceEn: string | null;
  pctSaldo: number;
  /** El % del equipo que le toca (ya con el extra si es Director de Zona). */
  pctEquipo: number;
  acuerdo: { version: string | null; aceptadoEn: string | null };
  ganancias: { semanaEnCurso: LiquidacionGerente[]; liquidaciones: LiquidacionSemanaDriver[] };
};

export const T_GERENTE = {
  es: {
    ganancias: 'Mis ganancias de Gerente de Zona',
    cargos: { gerente: 'Gerente de Zona', director: 'Director de Zona' } as Record<string, string>,
    gana: (s: number, e: number, hasta: string) =>
      `Ganas el ${s} % del saldo que vendes y el ${e} % de lo que Divoox gana con tu equipo, hasta el ${hasta}.`,
    semana: 'Esta semana',
    sinMovimiento: 'Todavía no hay movimiento esta semana.',
    deSaldo: 'Por el saldo que vendiste',
    deEquipo: 'Por lo que Divoox ganó con tu equipo',
    total: 'Total de la semana',
    liquidaciones: 'Últimas liquidaciones',
    sinLiquidaciones: 'Tu primera liquidación sale el lunes.',
    semanaDel: (f: string) => `Semana del ${f}`,
    estados: { pagada: 'Pagada', por_pagar: 'Por pagar' } as Record<string, string>,
    faltaAcuerdo: 'Acepta tu acuerdo para que te podamos pagar.',
    acuerdoTitulo: 'Tu acuerdo de Gerente de Zona',
    acuerdoAyuda: 'Léelo y tócalo para aceptarlo. Sin el acuerdo aceptado no te podemos pagar.',
    acepto: 'Acepto',
    aceptado: 'Listo: aceptaste tu acuerdo.',
  },
  en: {
    ganancias: 'My Zone Manager earnings',
    cargos: { gerente: 'Zone Manager', director: 'Zone Director' } as Record<string, string>,
    gana: (s: number, e: number, hasta: string) =>
      `You earn ${s}% of the balance you sell and ${e}% of what Divoox earns with your team, until ${hasta}.`,
    semana: 'This week',
    sinMovimiento: 'No activity yet this week.',
    deSaldo: 'From the balance you sold',
    deEquipo: 'From what Divoox earned with your team',
    total: 'Week total',
    liquidaciones: 'Latest settlements',
    sinLiquidaciones: 'Your first settlement comes out on Monday.',
    semanaDel: (f: string) => `Week of ${f}`,
    estados: { pagada: 'Paid', por_pagar: 'To be paid' } as Record<string, string>,
    faltaAcuerdo: 'Accept your agreement so we can pay you.',
    acuerdoTitulo: 'Your Zone Manager agreement',
    acuerdoAyuda: 'Read it and tap to accept it. We can’t pay you until you accept it.',
    acepto: 'I accept',
    aceptado: 'Done: you accepted your agreement.',
  },
};

/** Una fecha de la base («2026-11-01 10:00:00», o el día «2026-11-23») como «1 nov 2026». */
export function fechaGerenteDriver(f: string | null | undefined, idioma: Idioma): string {
  if (!f) return '—';
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(f)
    ? `${f}T12:00:00Z`
    : /[zZ]$|[+-]\d{2}:?\d{2}$/.test(f)
      ? f.replace(' ', 'T')
      : `${f.replace(' ', 'T')}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return f.slice(0, 10);
  return d
    .toLocaleDateString(idioma === 'en' ? 'en-US' : 'es', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
    .replace(/\./g, '');
}

/** Falta aceptar el acuerdo vigente (nunca lo aceptó, o aceptó una versión anterior). */
export const necesitaAcuerdo = (g: GerenteDriver) =>
  !g.acuerdo?.aceptadoEn || g.acuerdo.version !== ACUERDO_GERENTE_VERSION;

/** Los meses que dura el cargo (de su nombramiento a su vencimiento); si no se sabe, los de fábrica. */
export function mesesDelCargo(g: GerenteDriver): number {
  const a = new Date(`${g.inicioEn.slice(0, 10)}T00:00:00Z`);
  const b = g.venceEn ? new Date(`${g.venceEn.slice(0, 10)}T00:00:00Z`) : null;
  if (!b || Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()))
    return PORCENTAJES_GERENTE_FABRICA.meses;
  const meses = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
  return meses > 0 ? meses : PORCENTAJES_GERENTE_FABRICA.meses;
}

/** El texto del acuerdo (el compartido con el servidor) con SUS porcentajes y meses. */
export const textoAcuerdo = (g: GerenteDriver, idioma: Idioma) =>
  textoAcuerdoGerente(idioma, { saldo: g.pctSaldo, equipo: g.pctEquipo, meses: mesesDelCargo(g) });

/** «Ganas el 10 % del saldo que vendes y el 15 % … hasta el 1 nov 2027.» */
export const textoGana = (g: GerenteDriver, idioma: Idioma) =>
  enIdioma(T_GERENTE, idioma).gana(g.pctSaldo, g.pctEquipo, fechaGerenteDriver(g.venceEn, idioma));

/** El estado de una liquidación: pagada en verde (éxito), por pagar en espera. */
export function estadoLiquidacion(
  estado: string,
  idioma: Idioma,
): { texto: string; tono: 'exito' | 'espera' } {
  const t = enIdioma(T_GERENTE, idioma);
  return {
    texto: new Map(Object.entries(t.estados)).get(estado) ?? estado,
    tono: estado === 'pagada' ? 'exito' : 'espera',
  };
}
