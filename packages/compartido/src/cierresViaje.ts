/**
 * C-CIERRES-A-LA-VISTA (7 dic 2026, Richard: «dime qué pasó con todas estas carreras, por qué se
 * cancelaron, quién las canceló… vamos a hacer una pantalla que anote realmente qué pasó en cada
 * carrera y cómo mejorarlo») — todos los países.
 *
 * Una sola pieza dice por qué terminó un viaje: quién lo cerró y en qué momento. La usan la lista de
 * «Pedidos en curso» (una línea por viaje) y el resumen de arriba (cuántos de cada causa y qué hacer).
 * Las causas salen de lo que ya guarda el servidor (estado final, último actor, estado anterior y las
 * ofertas a conductores); no se inventa nada.
 */

export const CAUSAS_CIERRE_VIAJE = [
  'completado',
  'pasajero_buscando',
  'pasajero_asignado',
  'pasajero_llego',
  'no_show',
  'sin_conductor',
  'soporte',
  'sistema',
] as const;
export type CausaCierreViaje = (typeof CAUSAS_CIERRE_VIAJE)[number];

/** La causa de un viaje cerrado (null si sigue vivo). */
export function causaCierreViaje(v: {
  estado: string;
  ultimoActor: string | null;
  desde: string | null;
}): CausaCierreViaje | null {
  if (v.estado === 'terminado') return 'completado';
  if (v.estado === 'no_show') return 'no_show';
  if (v.estado === 'sin_conductor') return 'sin_conductor';
  if (v.estado !== 'cancelado') return null;
  if (v.ultimoActor === 'soporte') return 'soporte';
  if (v.ultimoActor === 'sistema') return 'sistema';
  if (v.desde === 'asignado') return 'pasajero_asignado';
  if (v.desde === 'conductor_llego') return 'pasajero_llego';
  return 'pasajero_buscando';
}

/** Lo que pasó en un viaje cerrado, con sus números (los da el servidor). */
export type CierreViaje = {
  causa: CausaCierreViaje;
  /** Segundos que duró la etapa en que se cerró (buscando, con el conductor en camino, esperando…). */
  segundos: number | null;
  /** A cuántos conductores se les ofreció y cuántos lo rechazaron o lo dejaron vencer. */
  avisados: number;
  rechazaron: number;
  vencieron: number;
  /** Km del conductor al punto cuando aceptó. */
  km: number | null;
};

function duracion(s: number | null): string {
  if (s == null) return '';
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
}

function conductores(n: number, en: boolean): string {
  if (en) return n === 1 ? '1 driver' : `${n} drivers`;
  return n === 1 ? '1 conductor' : `${n} conductores`;
}

/** La línea que explica el cierre de un viaje, en el idioma de la pantalla. */
export function textoCierreViaje(c: CierreViaje, idioma: 'es' | 'en'): string {
  const en = idioma === 'en';
  const t = duracion(c.segundos);
  const km =
    c.km == null ? '' : c.km.toLocaleString(en ? 'en-US' : 'es-US', { maximumFractionDigits: 1 });
  const nadie = c.rechazaron + c.vencieron;
  switch (c.causa) {
    case 'completado':
      return en
        ? `Completed${t ? ` · ${t} ride` : ''}.`
        : `Completado${t ? ` · ${t} de viaje` : ''}.`;
    case 'pasajero_buscando': {
      const avisos =
        c.avisados === 0
          ? en
            ? 'no driver nearby got it'
            : 'no le llegó a ningún conductor cerca'
          : en
            ? `${conductores(c.avisados, true)} got it${nadie ? `, ${nadie} declined or let it expire` : ', none accepted yet'}`
            : `le llegó a ${conductores(c.avisados, false)}${nadie ? `, ${nadie} ${nadie === 1 ? 'lo rechazó o lo dejó vencer' : 'lo rechazaron o lo dejaron vencer'}` : ', ninguno aceptó todavía'}`;
      return en
        ? `The rider canceled after ${t || 'a moment'} while we looked for a driver · ${avisos}.`
        : `Lo canceló el pasajero a los ${t || 'pocos segundos'} buscando conductor · ${avisos}.`;
    }
    case 'pasajero_asignado':
      return en
        ? `The rider canceled ${t || ''} after a driver accepted${km ? ` (${km} km away)` : ''}.`
        : `Lo canceló el pasajero ${t ? `${t} ` : ''}después de que el conductor aceptó${km ? ` (estaba a ${km} km)` : ''}.`;
    case 'pasajero_llego':
      return en
        ? `The rider canceled with the driver already at pickup${t ? ` (after ${t})` : ''}.`
        : `Lo canceló el pasajero con el conductor ya en el punto${t ? ` (a los ${t})` : ''}.`;
    case 'no_show':
      return en
        ? `The driver marked "No-show" after waiting ${t || 'at pickup'}.`
        : `El conductor marcó «No se presentó» tras esperar ${t || 'en el punto'}.`;
    case 'sin_conductor':
      return en
        ? `No driver accepted · ${c.avisados ? `${conductores(c.avisados, true)} got it` : 'no driver nearby'}.`
        : `Ningún conductor aceptó · ${c.avisados ? `le llegó a ${conductores(c.avisados, false)}` : 'no había conductores cerca'}.`;
    case 'soporte':
      return en ? 'Canceled by support.' : 'Lo canceló soporte.';
    case 'sistema':
      return en
        ? 'Closed automatically (payment not completed).'
        : 'Se cerró solo (el pago no se completó).';
  }
}

/**
 * El resumen de arriba: cuántos viajes de cada causa y, de los que el pasajero canceló buscando,
 * cuántos no le llegaron a ningún conductor (falta de conductores, no impaciencia).
 */
export type ResumenCierres = {
  dias: number;
  total: number;
  porCausa: Record<CausaCierreViaje, number>;
  /** De «pasajero_buscando» + «sin_conductor»: sin ninguna oferta enviada. */
  sinConductoresCerca: number;
  /** Mediana de segundos que espera un pasajero antes de cancelar buscando. */
  medianaEsperaCancelarS: number | null;
  /** Pasajeros que pidieron otra vez en menos de 5 minutos tras cancelar (repetidos). */
  repetidos: number;
};

/** Qué hacer con cada causa, como lo atienden los grandes (Uber, DiDi): una línea por causa. */
export const CONSEJOS_CIERRE: Record<CausaCierreViaje, { es: string; en: string }> = {
  completado: {
    es: 'Lo que salió bien. La meta es que esta sea la mayoría.',
    en: 'What went right. The goal is for this to be most rides.',
  },
  pasajero_buscando: {
    es: 'El pasajero se cansa de esperar. Hacen falta más conductores conectados en esas horas y que acepten rápido.',
    en: 'Riders get tired of waiting. We need more drivers online at those hours, accepting quickly.',
  },
  pasajero_asignado: {
    es: 'Cancela con el conductor en camino: suele ser porque estaba lejos o tardaba. Conviene ofrecer primero al más cercano.',
    en: 'They cancel with the driver on the way, usually because the driver was far or slow. Offer the closest driver first.',
  },
  pasajero_llego: {
    es: 'El conductor ya estaba en el punto. Si se repite con el mismo pasajero, conviene llamarlo.',
    en: 'The driver was already at pickup. If it repeats with the same rider, give them a call.',
  },
  no_show: {
    es: 'El pasajero no salió. Solo se puede marcar estando en el punto de recogida: así nadie cobra sin haber esperado.',
    en: 'The rider never came out. It can only be marked at the pickup point, so nobody is charged without a real wait.',
  },
  sin_conductor: {
    es: 'Nadie aceptó a tiempo. Revisar cuántos conductores hay conectados y si les está llegando el aviso.',
    en: 'Nobody accepted in time. Check how many drivers are online and whether they get the alert.',
  },
  soporte: {
    es: 'Los cerró el equipo de soporte.',
    en: 'Closed by the support team.',
  },
  sistema: {
    es: 'El pago no se completó y el viaje se cerró solo.',
    en: 'The payment was not completed and the ride closed itself.',
  },
};
