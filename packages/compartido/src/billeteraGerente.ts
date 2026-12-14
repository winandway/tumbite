import type { Idioma } from './idiomas';

/**
 * C-BILLETERA-GANANCIAS (14 dic 2026, Richard por Gerencia) — todos los países. «Mi billetera» del
 * Gerente de Zona: los textos y la forma de los datos, una sola pieza para el panel web y la app Driver.
 * Arriba, grande, el total por cobrar (todo lo ganado y no pagado, sin cortes de semana); debajo, lo
 * cobrado, el detalle por mes (venta de saldo y equipo) y el historial de liquidaciones.
 */

export type EstadoBilleteraGerente = 'en_curso' | 'calculando' | 'por_pagar' | 'pagada';

export type SumaBilletera = { moneda: string; total: number };

export type FilaBilleteraGerente = {
  id: string | null;
  semana: string;
  moneda: string;
  origen: 'equipo' | 'venta';
  total: number;
  estado: EstadoBilleteraGerente;
  pagadaEn: string | null;
  referencia: string | null;
};

export type MesBilletera = {
  mes: string;
  moneda: string;
  venta: number;
  equipo: number;
  total: number;
};

export type DatosBilleteraGerente = {
  porCobrar: SumaBilletera[];
  enCurso: SumaBilletera[];
  porPagar: SumaBilletera[];
  cobrado: SumaBilletera[];
  ganado: SumaBilletera[];
  meses: MesBilletera[];
  historial: FilaBilleteraGerente[];
  pctVenta: number;
  pctEquipo: number;
  /** La tasa BCV del día de su país (solo donde hay bolívares) para decir cada total en bolívares. */
  tasa?: { tasa: number; fecha: string } | null;
  /** La billetera de ventas (C-BILLETERA-GERENTE); el panel web usa también su detalle. */
  ventas: {
    prepago: boolean;
    cobrado: { usd: number; bs: number; usdDeBs: number; ventas: number };
    entregado: { usd: number; bs: number; usdDeBs: number };
    enSuPoder: { usd: number; bs: number };
  } | null;
};

export const TEXTOS_BILLETERA_GERENTE = {
  es: {
    pestana: 'Mi billetera',
    titulo: 'Mi billetera',
    porCobrar: 'Total por cobrar',
    porCobrarAyuda:
      'Todo lo que has ganado y todavía no te han pagado. Se suma al momento, sin esperar al lunes.',
    estaSemana: 'Esta semana',
    porPagar: 'Por pagar',
    cobrado: 'Ya cobrado',
    ganado: 'Ganado en total',
    tasaDel: (fecha: string) => `tasa BCV del ${fecha}`,
    porMes: 'Por mes',
    venta: (pct: number) => `Venta de saldo (${pct} %)`,
    equipo: (pct: number) => `Lo que Divoox gana con tu equipo (${pct} %)`,
    leyendaVenta: 'Venta de saldo',
    leyendaEquipo: 'Tu equipo',
    liquidaciones: 'Liquidaciones',
    semanaDel: (fecha: string) => `Semana del ${fecha}`,
    deEquipo: 'Tu equipo',
    deVenta: 'Venta de saldo',
    sumadaAlSaldo: 'sumada a tu saldo para vender',
    seVaSumando: 'se va sumando',
    estados: {
      en_curso: 'En curso',
      calculando: 'Calculando',
      por_pagar: 'Por pagar',
      pagada: 'Pagado',
    } as Record<EstadoBilleteraGerente, string>,
    calculandoAyuda: 'ya cerró, en unas horas queda «por pagar»',
    sinNada:
      'Todavía no hay ganancias. Aquí verás lo que ganas por vender saldo y por lo que Divoox gana con tu equipo.',
    ventasTitulo: 'Dinero de tus ventas de saldo',
    ventasDolares: 'Cobrado en dólares',
    ventasBolivares: 'Cobrado en bolívares',
    ventasEntregado: 'Entregado a Divoox',
    ventasEnTuPoder: 'En tu poder',
    ventasPrepago: 'Tu saldo para vender es prepago: lo cobrado ya es tuyo.',
    error: 'No pudimos abrir tu billetera. Revisa tu conexión e inténtalo otra vez.',
  },
  en: {
    pestana: 'My wallet',
    titulo: 'My wallet',
    porCobrar: 'Total to collect',
    porCobrarAyuda:
      'Everything you’ve earned and haven’t been paid yet. It adds up right away, without waiting for Monday.',
    estaSemana: 'This week',
    porPagar: 'To be paid',
    cobrado: 'Already collected',
    ganado: 'Earned in total',
    tasaDel: (fecha: string) => `BCV rate of ${fecha}`,
    porMes: 'By month',
    venta: (pct: number) => `Balance sales (${pct}%)`,
    equipo: (pct: number) => `What Divoox earns with your team (${pct}%)`,
    leyendaVenta: 'Balance sales',
    leyendaEquipo: 'Your team',
    liquidaciones: 'Payouts',
    semanaDel: (fecha: string) => `Week of ${fecha}`,
    deEquipo: 'Your team',
    deVenta: 'Balance sales',
    sumadaAlSaldo: 'added to your balance to sell',
    seVaSumando: 'still adding up',
    estados: {
      en_curso: 'In progress',
      calculando: 'Calculating',
      por_pagar: 'To be paid',
      pagada: 'Paid',
    } as Record<EstadoBilleteraGerente, string>,
    calculandoAyuda: 'closed, “to be paid” within hours',
    sinNada:
      'No earnings yet. Here you’ll see what you earn from selling balance and from what Divoox earns with your team.',
    ventasTitulo: 'Money from your balance sales',
    ventasDolares: 'Collected in dollars',
    ventasBolivares: 'Collected in local currency',
    ventasEntregado: 'Handed over to Divoox',
    ventasEnTuPoder: 'With you',
    ventasPrepago: 'Your balance to sell is prepaid: what you collect is already yours.',
    error: 'We couldn’t open your wallet. Check your connection and try again.',
  },
};

const MESES = {
  es: [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};

/** «2026-12» → «Diciembre 2026» / «December 2026». */
export function nombreMesBilletera(mes: string, idioma: Idioma): string {
  const [a, m] = mes.split('-').map(Number);
  const nombre = (idioma === 'en' ? MESES.en : MESES.es).at((m ?? 1) - 1) ?? mes;
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${a}`;
}

/** «2026-12-07» → «7 dic» / «Dec 7». */
export function fechaSemanaBilletera(semana: string, idioma: Idioma): string {
  const [, m, d] = semana.split('-').map(Number);
  const nombre = (idioma === 'en' ? MESES.en : MESES.es).at((m ?? 1) - 1) ?? '';
  return idioma === 'en' ? `${nombre.slice(0, 3)} ${d}` : `${d} ${nombre.slice(0, 3)}`;
}

/** La parte de cada origen en la barra del mes (0 a 100), sin dividir entre cero. */
export function partesDelMes(m: { venta: number; equipo: number }) {
  const total = Math.max(0, m.venta) + Math.max(0, m.equipo);
  if (total <= 0) return { venta: 0, equipo: 0 };
  const venta = Math.round((Math.max(0, m.venta) * 100) / total);
  return { venta, equipo: 100 - venta };
}

/**
 * C-BILLETERA-GANANCIAS (ajuste de Gerencia, 14 dic 2026): debajo de cada total grande, su equivalente
 * en bolívares a la tasa BCV del día, en letra más pequeña. Solo con tasa (Venezuela) y solo para lo que
 * está en dólares; sin tasa, nada (Estados Unidos nunca ve bolívares).
 */
export function enBolivaresBilletera(
  sumas: SumaBilletera[],
  tasa: { tasa: number; fecha: string } | null | undefined,
  idioma: Idioma,
): string | null {
  if (!tasa || !(tasa.tasa > 0)) return null;
  const usd = sumas.filter((x) => x.moneda === 'USD').reduce((a, x) => a + x.total, 0);
  const bs = (Math.round(usd * tasa.tasa) / 100).toLocaleString(
    idioma === 'en' ? 'en-US' : 'es-VE',
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    },
  );
  const fecha = fechaSemanaBilletera(tasa.fecha.slice(0, 10), idioma);
  const t = TEXTOS_BILLETERA_GERENTE[idioma === 'en' ? 'en' : 'es'];
  return `≈ Bs ${bs} · ${t.tasaDel(fecha)}`;
}
