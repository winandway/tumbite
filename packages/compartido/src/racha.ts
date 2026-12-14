/**
 * C-RACHA-DIVOOX (14 dic 2026, Richard por Gerencia) — «Racha Divoox» (EN «Divoox Streak»).
 *
 * Premia ESTAR CONECTADO, como la racha de Duolingo. No usa la palabra «puntos» (esos son los del
 * rango, C-PUNTOS-POR-COMISION, y no se mezclan): se gana en CENTAVOS DE DESCUENTO en la comisión de
 * Divoox de los próximos viajes. Nunca es efectivo ni se retira.
 *
 * Una sola pieza con las reglas: el servidor las aplica, Driver las muestra y el panel las configura.
 * Todas las cifras salen de `ConfigRacha` (por ciudad, desde el superadmin); aquí solo vive la de
 * fábrica, la del encargo de Richard.
 */

/** Un escalón del multiplicador: desde ese día de racha, la hora vale `milesimas` / 1000. */
export type EscalonRacha = { desde: number; milesimas: number };
/** Un bono que se da una sola vez al llegar a esos días de racha. */
export type BonoRacha = { dias: number; centavos: number };

export type ConfigRacha = {
  activa: boolean;
  /** Centavos de descuento por hora conectada válida (antes del multiplicador). */
  centavosHora: number;
  /** Una hora no cuenta si rechazó o dejó vencer MÁS de este porcentaje de sus ofertas. */
  rechazoMaxPct: number;
  /** Minutos desconectado por su cuenta antes de perder lo de hoy. */
  minutosGracia: number;
  /** Minutos desconectado por su cuenta hasta el aviso al celular. */
  minutosAviso: number;
  /** Horas válidas que hacen falta para que el día cuente en la racha (y quede guardado). */
  horasDia: number;
  multiplicadores: EscalonRacha[];
  bonos: BonoRacha[];
  /** Descuento máximo sobre la comisión de cada viaje, en porcentaje. */
  canjePct: number;
  /** Días hasta que vence lo ganado. */
  venceDias: number;
  /** Tope de descuento del mes en la ciudad: porcentaje del servicio del mes anterior. */
  topeMesPct: number;
};

/** La de fábrica (el encargo del 14 dic). La ciudad la cambia desde el superadmin. */
export const RACHA_FABRICA: ConfigRacha = {
  activa: true,
  centavosHora: 1,
  rechazoMaxPct: 50,
  minutosGracia: 25,
  minutosAviso: 15,
  horasDia: 4,
  multiplicadores: [
    { desde: 1, milesimas: 1000 },
    { desde: 3, milesimas: 1200 },
    { desde: 5, milesimas: 1500 },
    { desde: 7, milesimas: 2000 },
  ],
  bonos: [
    { dias: 3, centavos: 2 },
    { dias: 7, centavos: 5 },
    { dias: 30, centavos: 30 },
  ],
  canjePct: 50,
  venceDias: 60,
  topeMesPct: 50,
};

/** Los límites de cada número en el panel (el servidor los vuelve a exigir). */
export const LIMITES_RACHA = {
  centavosHora: { min: 0, max: 100 },
  rechazoMaxPct: { min: 0, max: 100 },
  minutosGracia: { min: 5, max: 240 },
  minutosAviso: { min: 1, max: 239 },
  horasDia: { min: 1, max: 16 },
  milesimas: { min: 1000, max: 5000 },
  bonoCentavos: { min: 0, max: 10_000 },
  canjePct: { min: 0, max: 50 },
  venceDias: { min: 1, max: 365 },
  topeMesPct: { min: 0, max: 100 },
} as const;

/** El multiplicador del día N de racha, en milésimas (1000 = ×1). */
export function multiplicadorDelDia(diaDeRacha: number, cfg: ConfigRacha = RACHA_FABRICA): number {
  const n = Math.max(1, Math.floor(Number(diaDeRacha) || 1));
  const escalon = [...cfg.multiplicadores]
    .sort((a, b) => a.desde - b.desde)
    .filter((m) => n >= m.desde)
    .at(-1);
  return escalon?.milesimas ?? 1000;
}

/** «×1,2» / «×1.2» para la pantalla. */
export function textoMultiplicadorRacha(milesimas: number, idioma: 'es' | 'en' = 'es'): string {
  const v = (milesimas / 1000).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', {
    maximumFractionDigits: 2,
  });
  return `×${v}`;
}

/**
 * ¿Esa hora cuenta? No cuenta si rechazó o dejó vencer MÁS del tope de sus ofertas. Sin ofertas, sí
 * cuenta (estar disponible es lo que se premia).
 */
export function horaCuenta(ofertas: number, malas: number, cfg: ConfigRacha = RACHA_FABRICA) {
  if (!(ofertas > 0)) return true;
  return malas * 100 <= ofertas * cfg.rechazoMaxPct;
}

/** Una hora del reloj de la ciudad, con lo que pasó en ella. */
export type HoraRacha = {
  hora: number;
  /** Minutos conectado de verdad, en su ciudad. */
  minutos: number;
  /** De esos, los que ya perdió al desconectarse por su cuenta (no dan centavos; sí cuentan horas). */
  perdidos: number;
  /** Ofertas que recibió (aceptadas, rechazadas o vencidas). */
  ofertas: number;
  /** Rechazadas o vencidas. */
  malas: number;
};

export type ResumenDiaRacha = {
  minutosValidos: number;
  /** Milésimas de centavo ganadas hoy (lo perdido ya restado). */
  milicentavos: number;
  /** Ya llegó a las horas del día: cuenta para la racha y lo de hoy queda guardado. */
  cumplido: boolean;
  multiplicador: number;
};

/**
 * Lo de un día: minutos válidos (de las horas que cuentan), lo ganado con el multiplicador de ese día
 * de racha y si ya llegó a la meta de horas.
 */
export function resumenDia(
  horas: readonly HoraRacha[],
  diaDeRacha: number,
  cfg: ConfigRacha = RACHA_FABRICA,
): ResumenDiaRacha {
  const mult = multiplicadorDelDia(diaDeRacha, cfg);
  let minutosValidos = 0;
  let ganados = 0;
  for (const h of horas) {
    if (!horaCuenta(h.ofertas, h.malas, cfg)) continue;
    const min = Math.max(0, Math.min(60, h.minutos));
    minutosValidos += min;
    ganados += Math.max(0, min - Math.max(0, h.perdidos));
  }
  return {
    minutosValidos,
    // minutos × centavos por hora / 60 × multiplicador, en milésimas de centavo.
    milicentavos: Math.floor((ganados * cfg.centavosHora * mult) / 60),
    cumplido: minutosValidos >= cfg.horasDia * 60,
    multiplicador: mult,
  };
}

/** Centavos enteros de unas milésimas (lo que se acredita al cerrar el día). */
export const centavosDe = (milicentavos: number) => Math.round(Math.max(0, milicentavos) / 1000);

export type EstadoRacha = { dias: number; mejor: number; protectores: number };
export type CierreDia = EstadoRacha & {
  resultado: 'cumplido' | 'protegido' | 'roto';
  bonoCentavos: number;
  protectorGanado: boolean;
};

/**
 * Cierra un día de la racha. Cumplido: suma un día, da el bono si llega justo a 3, 7 o 30, y al
 * completar cada 7 días gana el «día de descanso protegido» (uno guardado como mucho: uno por semana).
 * Sin cumplir: si tiene protector lo gasta y la racha sigue igual; si no, vuelve a 0.
 */
export function cerrarDia(
  antes: EstadoRacha,
  cumplido: boolean,
  cfg: ConfigRacha = RACHA_FABRICA,
): CierreDia {
  if (cumplido) {
    const dias = antes.dias + 1;
    const protectorGanado = dias % 7 === 0 && antes.protectores < 1;
    return {
      dias,
      mejor: Math.max(antes.mejor, dias),
      protectores: protectorGanado ? 1 : antes.protectores,
      resultado: 'cumplido',
      bonoCentavos: cfg.bonos.find((b) => b.dias === dias)?.centavos ?? 0,
      protectorGanado,
    };
  }
  if (antes.protectores > 0 && antes.dias > 0)
    return {
      ...antes,
      protectores: antes.protectores - 1,
      resultado: 'protegido',
      bonoCentavos: 0,
      protectorGanado: false,
    };
  return {
    dias: 0,
    mejor: antes.mejor,
    protectores: antes.protectores,
    resultado: 'roto',
    bonoCentavos: 0,
    protectorGanado: false,
  };
}

/**
 * Cuánto descuento de la racha paga la comisión de UN viaje: nunca más del porcentaje de canje de esa
 * comisión (50 % de fábrica), ni más de lo que tiene, ni más de lo que le queda al tope del mes de la
 * ciudad. Siempre centavos enteros, nunca negativo.
 */
export function canjeDeViaje(p: {
  comisionCentavos: number;
  saldoCentavos: number;
  topeRestanteCentavos: number;
  cfg?: ConfigRacha;
}): number {
  const cfg = p.cfg ?? RACHA_FABRICA;
  const pct = Math.min(50, Math.max(0, cfg.canjePct));
  const maximo = Math.floor((Math.max(0, Math.floor(p.comisionCentavos)) * pct) / 100);
  return Math.max(
    0,
    Math.min(
      maximo,
      Math.floor(Math.max(0, p.saldoCentavos)),
      Math.floor(Math.max(0, p.topeRestanteCentavos)),
    ),
  );
}

/** El tope del mes de una ciudad: el porcentaje del servicio del mes anterior. */
export const topeDelMes = (servicioMesAnteriorCentavos: number, cfg: ConfigRacha = RACHA_FABRICA) =>
  Math.floor((Math.max(0, servicioMesAnteriorCentavos) * cfg.topeMesPct) / 100);

/**
 * ¿Pierde lo de hoy? Solo si se desconectó ÉL (el botón) y lleva más de los minutos de gracia sin
 * volver, y el día todavía no estaba guardado. Una caída de señal o el cierre de la app sin
 * desconectarse NO cuentan: el servidor no las distingue con certeza y, ante la duda, gana el conductor.
 */
export function pierdeElDia(p: {
  motivo: string;
  minutosDesconectado: number;
  sigueDesconectado: boolean;
  asegurado: boolean;
  cfg?: ConfigRacha;
}): boolean {
  const cfg = p.cfg ?? RACHA_FABRICA;
  return (
    p.motivo === 'conductor' &&
    p.sigueDesconectado &&
    !p.asegurado &&
    p.minutosDesconectado > cfg.minutosGracia
  );
}

/** «23:59» de la cuenta regresiva (minutos y segundos que faltan). */
export function relojRegresivo(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Un día de la semana en Driver (los 7 círculos). */
export type DiaSemanaRacha = {
  dia: string;
  estado: 'cumplido' | 'protegido' | 'roto' | 'hoy' | 'vacio';
};

/** La semana que se ve: los 7 días que terminan hoy (fecha AAAA-MM-DD de la ciudad). */
export function semanaHasta(hoy: string): string[] {
  const base = Date.parse(`${hoy}T12:00:00Z`);
  return Array.from({ length: 7 }, (_, i) =>
    new Date(base - (6 - i) * 86_400_000).toISOString().slice(0, 10),
  );
}

/** El día siguiente de una fecha AAAA-MM-DD. */
export const diaSiguiente = (dia: string) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Fecha AAAA-MM-DD y hora (0-23) de la ciudad en ese momento. */
export function fechaYHoraEn(zonaHoraria: string | null | undefined, ahora: Date) {
  try {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: zonaHoraria || 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(ahora);
    const v = (t: string) => partes.find((p) => p.type === t)?.value ?? '';
    return { dia: `${v('year')}-${v('month')}-${v('day')}`, hora: Number(v('hour')) % 24 };
  } catch {
    return { dia: ahora.toISOString().slice(0, 10), hora: ahora.getUTCHours() };
  }
}

/** El logro que Driver celebra (una vez cada uno). */
export type LogroRacha = 'multiplicador' | 'bono' | 'protector';
