import { z } from 'zod';

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026, Richard; idea de Yuswaldo Silva) — todos los países, Moto y
 * Carro. La carrera programada se ofrece con TIEMPO a los conductores, como Uber Reserve [DOC]: el
 * primero que acepta se la queda, la ve en su agenda y le llegan recordatorios. Si nadie la acepta en
 * la oferta, queda en la pestaña «Programadas» de Driver; si al final nadie la toma, se despacha como
 * siempre unos minutos antes de la hora (C-VIAJE-PROGRAMADO).
 *
 * Richard: «para las carreras programadas deberíamos dar un minuto… para que la gente vea un anuncio
 * grande de dónde a dónde, qué día, fecha, que revise su agenda, si está libre ese día, que piense».
 * El motivo: los conductores se pasaban las programadas por WhatsApp y las hacían por fuera.
 *
 * Todo lo que se ajusta vive en Configuración del superadmin («Carreras programadas»), aparte de los
 * segundos de la oferta normal (C-OFERTA-SEGUNDOS-PANEL). Aquí, lo de fábrica, los rangos y las
 * reglas puras (sin base), que usan el servidor y las apps.
 */

/** Los servicios con carrera programada anticipada (los de pasajeros). */
export const SERVICIOS_PROGRAMADA_ANTICIPADA = ['moto', 'carro'] as const;

const entero = (min: number, max: number) => z.number().int().min(min).max(max);

/** Los ajustes de Configuración, con sus rangos (el panel no deja salir de ellos). */
export const RANGOS_PROGRAMADAS = {
  /** Segundos que dura la oferta de una programada (la normal dura 35). */
  segundosOferta: { min: 30, max: 180, fabrica: 60 },
  /**
   * C-PRUEBA-TIMBRE-TANDAS y el agente de oferta: los avisos salen en tandas lentas. Techo de avisos
   * por minuto entre TODAS las programadas (la base se satura con ráfagas).
   */
  avisosPorMinuto: { min: 5, max: 60, fabrica: 30 },
  /** Hasta cuántos minutos antes de la hora se puede tomar (después, la toma el despacho normal). */
  minutosCierre: { min: 35, max: 240, fabrica: 45 },
  /** Cuántas programadas puede tener reservadas un conductor el mismo día. */
  topeDia: { min: 1, max: 10, fabrica: 3 },
  /** Lo mínimo que tiene que haber entre dos programadas del mismo conductor (sin choques). */
  minutosEntre: { min: 30, max: 240, fabrica: 90 },
  /** Con tantas faltas en la ventana, el conductor pierde el acceso a las programadas. */
  faltasLimite: { min: 1, max: 10, fabrica: 3 },
  /** La ventana de días en que cuentan las faltas. */
  diasFaltas: { min: 7, max: 90, fabrica: 30 },
  /** Soltar una programada con menos horas que esto antes de la hora cuenta como falta. */
  horasSoltarSinFalta: { min: 1, max: 48, fabrica: 2 },
  /** Si a tantos minutos de la hora no está conectado, se reofrece como normal y cuenta falta. */
  minutosSinConexion: { min: 10, max: 25, fabrica: 15 },
} as const;

export type ClaveAjusteProgramadas = keyof typeof RANGOS_PROGRAMADAS;

export const esquemaAjustesProgramadas = z.object({
  /** Interruptor general: apagado, ninguna programada se ofrece por adelantado (todo como antes). */
  encendido: z.boolean(),
  segundosOferta: entero(
    RANGOS_PROGRAMADAS.segundosOferta.min,
    RANGOS_PROGRAMADAS.segundosOferta.max,
  ),
  avisosPorMinuto: entero(
    RANGOS_PROGRAMADAS.avisosPorMinuto.min,
    RANGOS_PROGRAMADAS.avisosPorMinuto.max,
  ),
  minutosCierre: entero(RANGOS_PROGRAMADAS.minutosCierre.min, RANGOS_PROGRAMADAS.minutosCierre.max),
  topeDia: entero(RANGOS_PROGRAMADAS.topeDia.min, RANGOS_PROGRAMADAS.topeDia.max),
  minutosEntre: entero(RANGOS_PROGRAMADAS.minutosEntre.min, RANGOS_PROGRAMADAS.minutosEntre.max),
  faltasLimite: entero(RANGOS_PROGRAMADAS.faltasLimite.min, RANGOS_PROGRAMADAS.faltasLimite.max),
  diasFaltas: entero(RANGOS_PROGRAMADAS.diasFaltas.min, RANGOS_PROGRAMADAS.diasFaltas.max),
  horasSoltarSinFalta: entero(
    RANGOS_PROGRAMADAS.horasSoltarSinFalta.min,
    RANGOS_PROGRAMADAS.horasSoltarSinFalta.max,
  ),
  minutosSinConexion: entero(
    RANGOS_PROGRAMADAS.minutosSinConexion.min,
    RANGOS_PROGRAMADAS.minutosSinConexion.max,
  ),
});

export type AjustesProgramadas = z.infer<typeof esquemaAjustesProgramadas>;

export const AJUSTES_PROGRAMADAS_FABRICA: AjustesProgramadas = {
  encendido: true,
  segundosOferta: RANGOS_PROGRAMADAS.segundosOferta.fabrica,
  avisosPorMinuto: RANGOS_PROGRAMADAS.avisosPorMinuto.fabrica,
  minutosCierre: RANGOS_PROGRAMADAS.minutosCierre.fabrica,
  topeDia: RANGOS_PROGRAMADAS.topeDia.fabrica,
  minutosEntre: RANGOS_PROGRAMADAS.minutosEntre.fabrica,
  faltasLimite: RANGOS_PROGRAMADAS.faltasLimite.fabrica,
  diasFaltas: RANGOS_PROGRAMADAS.diasFaltas.fabrica,
  horasSoltarSinFalta: RANGOS_PROGRAMADAS.horasSoltarSinFalta.fabrica,
  minutosSinConexion: RANGOS_PROGRAMADAS.minutosSinConexion.fabrica,
};

/** Lo que el conductor recibe antes de su programada: un día, una hora y 30 minutos antes. */
export const RECORDATORIOS_PROGRAMADA = [
  { nivel: 1, minutosAntes: 24 * 60 },
  { nivel: 2, minutosAntes: 60 },
  { nivel: 3, minutosAntes: 30 },
] as const;

/**
 * El recordatorio que toca ahora (el más cercano a la hora que ya venció y no se mandó), o null.
 * Si aceptó con menos de un día, no le llega el de «mañana»: solo el que corresponde.
 */
export function recordatorioQueToca(
  hora: Date,
  enviado: number,
  ahora: Date = new Date(),
): (typeof RECORDATORIOS_PROGRAMADA)[number] | null {
  const faltan = (hora.getTime() - ahora.getTime()) / 60_000;
  if (faltan <= 0) return null;
  let toca: (typeof RECORDATORIOS_PROGRAMADA)[number] | null = null;
  for (const r of RECORDATORIOS_PROGRAMADA) if (faltan <= r.minutosAntes) toca = r;
  return toca && toca.nivel > enviado ? toca : null;
}

/** La fecha local («2026-12-18») de un instante en la zona horaria de la ciudad. */
export function fechaLocalProgramada(instante: Date, zonaHoraria: string | null): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: zonaHoraria ?? 'UTC' }).format(instante);
  } catch {
    return instante.toISOString().slice(0, 10);
  }
}

export type MotivoNoPuedeTomar = 'tope_dia' | 'choque';

/**
 * ¿Puede este conductor tomar una programada a esa hora, con las que ya tiene? Nunca más del tope
 * del día (día local de la ciudad) ni dos que choquen (menos de `minutosEntre` entre una y otra).
 */
export function puedeTomarProgramada(
  nueva: Date,
  suyas: readonly Date[],
  ajustes: Pick<AjustesProgramadas, 'topeDia' | 'minutosEntre'>,
  zonaHoraria: string | null,
  /** Otros compromisos (sus viajes fijos): chocan, pero no cuentan para el tope de programadas. */
  otras: readonly Date[] = [],
): { ok: true } | { ok: false; motivo: MotivoNoPuedeTomar } {
  const entre = ajustes.minutosEntre * 60_000;
  if ([...suyas, ...otras].some((h) => Math.abs(h.getTime() - nueva.getTime()) < entre))
    return { ok: false, motivo: 'choque' };
  const dia = fechaLocalProgramada(nueva, zonaHoraria);
  const delDia = suyas.filter((h) => fechaLocalProgramada(h, zonaHoraria) === dia).length;
  if (delDia >= ajustes.topeDia) return { ok: false, motivo: 'tope_dia' };
  return { ok: true };
}

/** ¿Soltarla ahora cuenta como falta? Sí, si faltan menos de `horasSoltarSinFalta` horas. */
export function soltarEsFalta(
  hora: Date,
  ajustes: Pick<AjustesProgramadas, 'horasSoltarSinFalta'>,
  ahora: Date = new Date(),
): boolean {
  return hora.getTime() - ahora.getTime() < ajustes.horasSoltarSinFalta * 3_600_000;
}

/** ¿Todavía se puede tomar desde la oferta o la pestaña? Hasta `minutosCierre` antes de la hora. */
export function programadaAbierta(
  hora: Date,
  ajustes: Pick<AjustesProgramadas, 'minutosCierre'>,
  ahora: Date = new Date(),
): boolean {
  return hora.getTime() - ahora.getTime() > ajustes.minutosCierre * 60_000;
}

/** El prefijo del id que Driver ve en la oferta de una programada (nunca choca con una operación). */
export const PREFIJO_OFERTA_PROGRAMADA = 'prg_';
export const esIdOfertaProgramada = (id: string) => id.startsWith(PREFIJO_OFERTA_PROGRAMADA);
export const idOfertaProgramada = (programadoId: string) =>
  `${PREFIJO_OFERTA_PROGRAMADA}${programadoId}`;
export const programadoDeOferta = (id: string) => id.slice(PREFIJO_OFERTA_PROGRAMADA.length);
