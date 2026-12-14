import {
  ACUERDO_GERENTE_VERSION,
  type CargoGerente,
  type DatosBilleteraGerente,
  type Idioma,
  type LiquidacionGerente,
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
  /** C-REPARTO-ZONA: su parte en palabras, solo si es en puntos de cada viaje o de toda la zona. */
  parteEquipo?: { es: string; en: string } | null;
  /** C-ACUERDO-FUNDADOR: el texto vigente lo manda el servidor (la app de antes no lo traía). */
  acuerdo: {
    version: string | null;
    aceptadoEn: string | null;
    texto?: { es: string; en: string };
  };
  ganancias: {
    semanaEnCurso: LiquidacionGerente[];
    liquidaciones: LiquidacionSemanaDriver[];
    /** C-BILLETERA-GANANCIAS: todo lo ganado y no pagado, sin cortes de semana. */
    billetera?: DatosBilleteraGerente;
  };
};

export const T_GERENTE = {
  es: {
    ganancias: 'Mis ganancias de Gerente de Zona',
    cargos: { gerente: 'Gerente de Zona', director: 'Director de Zona' } as Record<string, string>,
    gana: (s: number, e: number, hasta: string | null) =>
      hasta
        ? `Ganas el ${s} % del saldo que vendes y el ${e} % de lo que Divoox gana con tu equipo, hasta el ${hasta}.`
        : `Ganas el ${s} % del saldo que vendes y el ${e} % de lo que Divoox gana con tu equipo, sin fecha de vencimiento.`,
    ganaParte: (s: number, parte: string, hasta: string | null) =>
      `Ganas el ${s} % del saldo que vendes y ${parte}, ${hasta ? `hasta el ${hasta}` : 'sin fecha de vencimiento'}.`,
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
    gana: (s: number, e: number, hasta: string | null) =>
      hasta
        ? `You earn ${s}% of the balance you sell and ${e}% of what Divoox earns with your team, until ${hasta}.`
        : `You earn ${s}% of the balance you sell and ${e}% of what Divoox earns with your team, with no end date.`,
    ganaParte: (s: number, parte: string, hasta: string | null) =>
      `You earn ${s}% of the balance you sell and ${parte}, ${hasta ? `until ${hasta}` : 'with no end date'}.`,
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

/** El texto del acuerdo: el que manda el servidor; si no llegó, el compartido con SUS porcentajes. */
export const textoAcuerdo = (g: GerenteDriver, idioma: Idioma) =>
  g.acuerdo.texto?.[idioma === 'en' ? 'en' : 'es'] ??
  textoAcuerdoGerente(idioma, { saldo: g.pctSaldo, equipo: g.pctEquipo });

/** «Ganas el 10 % del saldo que vendes y el 15 % … hasta el 1 nov 2027.» */
export const textoGana = (g: GerenteDriver, idioma: Idioma) => {
  const hasta = g.venceEn ? fechaGerenteDriver(g.venceEn, idioma) : null;
  const t = enIdioma(T_GERENTE, idioma);
  // C-REPARTO-ZONA: con puntos de cada viaje o toda la zona, la parte la dice el servidor en palabras.
  const parte = g.parteEquipo?.[idioma === 'en' ? 'en' : 'es'];
  return parte ? t.ganaParte(g.pctSaldo, parte, hasta) : t.gana(g.pctSaldo, g.pctEquipo, hasta);
};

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
