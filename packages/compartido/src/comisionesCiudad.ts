import { type PoliticaFinanciera, type ReglaComision, elegirPolitica } from './finanzas';

/**
 * C-COMISIONES-POR-CIUDAD (11 dic 2026, Richard): la lectura de «qué porcentaje rige hoy en esta
 * ciudad y de dónde sale», sobre las MISMAS reglas que cobran (`politicas_financieras`, elegidas con
 * `elegirPolitica`). Puro: lo usan la pantalla «Comisiones por ciudad» y las pruebas del servidor.
 * No hay otra tabla ni otra vía: la pantalla escribe políticas por las rutas de siempre.
 */

/** Lo que se puede cambiar. Moto y envíos son un mismo servicio; carro y camiones, otro. */
export const GRUPOS_COMISION = [
  { clave: 'moto', servicio: 'ride', tipoCuenta: 'conductor' },
  { clave: 'carro', servicio: 'car', tipoCuenta: 'conductor' },
  { clave: 'comercios', servicio: 'food', tipoCuenta: 'restaurante' },
] as const;
export type ClaveComision = (typeof GRUPOS_COMISION)[number]['clave'];
export const grupoComision = (clave: ClaveComision) =>
  GRUPOS_COMISION.find((g) => g.clave === clave) ?? GRUPOS_COMISION[0];

/**
 * La regla de comercios de TODO un país con esta prioridad es un porcentaje fijo para las ciudades
 * sin regla propia. Con menor prioridad (la de la palanca de comida) la regla del país solo enciende
 * el cobro y el porcentaje lo decide el tiempo del comercio (10 % y 13 %, C-COMISION-10-13).
 */
export const PRIORIDAD_COMISION_GENERAL_FIJA = 90;

export const MAXIMO_COMISION_PB = 5000;

/**
 * C-COMISION-VE-POR-DEFECTO (Richard, 11 dic 2026): la comisión de comercios de un país para TODA
 * ciudad suya sin regla propia (ni regla del país), también las que se abran después. Así ninguna
 * ciudad nace cobrando cero. Una regla escrita en Configuración (de la ciudad o del país) siempre
 * gana a este valor. `excepto` son las ciudades que se dejan como están, a propósito y con su prueba:
 * Ciudad Guayana no tiene regla de comercios y sigue sin ella (Richard: «Guayana se deja quieta»).
 */
export const COMISION_COMERCIO_POR_DEFECTO: Readonly<
  Record<string, { pb: number; excepto: readonly string[] }>
> = {
  VE: { pb: 1500, excepto: ['ve-bol-guayana'] },
};

/** La comisión por defecto de comercios en ese país y ciudad (null = no hay, se cobra cero). */
export function comisionComercioPorDefecto(pais: string, ciudad: string | null): number | null {
  const d = COMISION_COMERCIO_POR_DEFECTO[pais.trim().toUpperCase()];
  if (!d) return null;
  if (ciudad && d.excepto.includes(ciudad.trim().toLowerCase())) return null;
  return d.pb;
}

export type DondeComision = {
  clave: ClaveComision;
  pais: string;
  /** Id de la zona; null = el general del país. */
  ciudad: string | null;
  moneda: string;
  /** Momento (UTC «AAAA-MM-DD HH:MM:SS»). */
  en: string;
};

export type ComisionQueRige<P> = {
  /** propia: regla de la ciudad. general: la del país. automatica: 10 % y 13 %. ninguna: no se cobra. */
  origen: 'propia' | 'general' | 'automatica' | 'ninguna';
  /** Puntos base; null si no es un porcentaje (o si es la automática). */
  pb: number | null;
  regla: ReglaComision | null;
  politica: P | null;
};

export function comisionQueRige<P extends PoliticaFinanciera>(
  politicas: readonly P[],
  d: DondeComision,
): ComisionQueRige<P> {
  const g = grupoComision(d.clave);
  const p = elegirPolitica(politicas, {
    servicio: g.servicio,
    tipoCuenta: g.tipoCuenta,
    pais: d.pais,
    ciudad: d.ciudad,
    moneda: d.moneda,
    en: d.en,
  }) as P | null;
  if (!p && g.clave === 'comercios') {
    // C-COMISION-VE-POR-DEFECTO: sin ninguna regla, la del país por defecto (como un general fijo).
    const pb = comisionComercioPorDefecto(d.pais, d.ciudad);
    if (pb !== null)
      return { origen: 'general', pb, regla: { tipo: 'porcentaje', pb }, politica: null };
  }
  if (!p || p.modalidad !== 'prepago')
    return { origen: 'ninguna', pb: null, regla: null, politica: null };
  const origen = p.ciudad ? 'propia' : 'general';
  const pb = p.regla.tipo === 'porcentaje' ? p.regla.pb : p.regla.tipo === 'exenta' ? 0 : null;
  if (
    g.clave === 'comercios' &&
    !p.ciudad &&
    pb !== null &&
    pb > 0 &&
    p.prioridad < PRIORIDAD_COMISION_GENERAL_FIJA
  )
    return { origen: 'automatica', pb: null, regla: p.regla, politica: p };
  return { origen, pb, regla: p.regla, politica: p };
}

/**
 * Las reglas que se cierran al guardar (o al «volver al general») en un lugar: las abiertas de ESE
 * lugar, servicio y moneda. En el general de comercios solo las fijas: la del cobro encendido queda.
 */
export function politicasQueReemplaza<P extends PoliticaFinanciera>(
  politicas: readonly P[],
  d: DondeComision,
): P[] {
  const g = grupoComision(d.clave);
  const ciudad = d.ciudad?.toLowerCase() ?? null;
  return politicas.filter(
    (p) =>
      p.activa &&
      p.servicio === g.servicio &&
      p.tipoCuenta === g.tipoCuenta &&
      p.pais === d.pais &&
      (p.ciudad?.toLowerCase() ?? null) === ciudad &&
      !p.empresaId &&
      p.moneda.toUpperCase() === d.moneda.toUpperCase() &&
      (p.vigenteHasta === null || p.vigenteHasta > d.en) &&
      (g.clave !== 'comercios' ||
        ciudad !== null ||
        p.prioridad >= PRIORIDAD_COMISION_GENERAL_FIJA),
  );
}

/** La prioridad de la regla nueva: nunca queda por debajo de la que reemplaza. */
export function prioridadNueva(anteriores: readonly PoliticaFinanciera[], d: DondeComision) {
  if (d.clave === 'comercios' && d.ciudad === null) return PRIORIDAD_COMISION_GENERAL_FIJA;
  return Math.min(100, Math.max(0, ...anteriores.map((p) => p.prioridad)));
}

/**
 * La revisión legal ya aprobada del mismo mercado (país y tipo de cuenta), que hereda la regla nueva.
 * Sin ella el país no cobra por saldo prepago (o no se ha revisado) y la pantalla no deja cambiar:
 * desde aquí nunca se enciende un cobro en un mercado nuevo.
 */
export function revisionDelMercado(
  politicas: readonly (PoliticaFinanciera & { revisionLegalNota: string })[],
  d: Pick<DondeComision, 'clave' | 'pais' | 'en'>,
): string | null {
  const { tipoCuenta } = grupoComision(d.clave);
  const p = politicas.find(
    (x) =>
      x.activa &&
      x.pais === d.pais &&
      x.tipoCuenta === tipoCuenta &&
      x.modalidad === 'prepago' &&
      x.revisionLegalAprobada &&
      x.revisionLegalNota.trim().length >= 10 &&
      (x.vigenteHasta === null || x.vigenteHasta > d.en),
  );
  return p?.revisionLegalNota ?? null;
}

/** «15», «12,5» o «12.5» a puntos base; null si no es un porcentaje entre 0,01 y 50. */
export function porcentajeAPb(texto: string): number | null {
  const t = texto.trim().replace('%', '').trim().replace(',', '.');
  const [entero = '', decimales, ...sobra] = t.split('.');
  const cifras = /^\d{1,2}$/;
  if (sobra.length || !cifras.test(entero)) return null;
  if (decimales !== undefined && !cifras.test(decimales)) return null;
  const pb = Math.round(Number(t) * 100);
  return pb > 0 && pb <= MAXIMO_COMISION_PB ? pb : null;
}
