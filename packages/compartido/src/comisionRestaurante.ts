/**
 * C-COMISION-10-13 (Richard, 7 dic 2026): la comisión de Divoox a TODO restaurante y comercio, en
 * todos los países, la decide el sistema solo según el tiempo que lleva trabajando con nosotros.
 *
 * - Los tres primeros meses desde que su comercio queda aprobado: 10 % de las ventas. Es el apoyo
 *   de Divoox para que arranque y consiga sus clientes.
 * - Desde el cuarto mes: 13 %. Los 3 puntos de más se invierten en publicidad, para traerle más
 *   clientes, de más calidad, y muchas más ventas.
 *
 * Reemplaza los planes Inicial, Crece y Élite (7,5 / 12,5 / 15 %) y el 5 % de la recogida. La
 * única excepción es el pago directo al restaurante (la comida se le paga a él y no hay comisión
 * por la venta en el pedido). Todo en puntos base (1000 = 10 %).
 */
export const COMISION_RESTAURANTE_ARRANQUE_PB = 1000;
export const COMISION_RESTAURANTE_PB = 1300;
/** Lo que se suma después del arranque y se destina entero a publicidad. */
export const COMISION_RESTAURANTE_PUBLICIDAD_PB =
  COMISION_RESTAURANTE_PB - COMISION_RESTAURANTE_ARRANQUE_PB;
export const MESES_COMISION_ARRANQUE = 3;

/**
 * C-COMISION-ZONA-FIJA (Richard, 9 dic 2026, Venezuela): en algunas zonas la comisión es UNA sola
 * desde el primer día (15 % en El Vigía, Aragua y Carabobo), sin el arranque al 10 % ni el paso al
 * 13 %. La decide la política de comisión de restaurantes de esa zona (Configuración, Finanzas): esa
 * etapa es `fija`. En las demás zonas sigue el 10/13.
 */
export type EtapaComision = 'arranque' | 'publicidad' | 'fija';

/** Lee una fecha de la base («2026-12-07 20:37:00» de SQLite o ISO). Inválida o vacía: null. */
export function leerFechaBase(texto: string | null | undefined): Date | null {
  if (!texto) return null;
  const t = texto.trim();
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(t) ? `${t.replace(' ', 'T')}Z` : t;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * El momento en que termina el arranque: el mismo día y hora, tres meses de calendario después de
 * la aprobación. Si ese mes no tiene el día (31 de noviembre), el último día del mes.
 */
export function finArranqueComision(desde: Date): Date {
  const fin = new Date(desde.getTime());
  const dia = fin.getUTCDate();
  fin.setUTCDate(1);
  fin.setUTCMonth(fin.getUTCMonth() + MESES_COMISION_ARRANQUE);
  const ultimo = new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth() + 1, 0)).getUTCDate();
  fin.setUTCDate(Math.min(dia, ultimo));
  return fin;
}

export type ComisionRestaurante = {
  etapa: EtapaComision;
  /** La comisión que rige ahora, en puntos base. */
  pb: number;
  /** Cuándo pasa al 13 % (ISO). null si ya pasó o si el comercio todavía no está aprobado. */
  cambiaEn: string | null;
};

/**
 * La comisión que rige para un comercio en un momento dado. `aprobadoEn` es la fecha en que su
 * comercio quedó aprobado (o, en los de antes de esta regla, la de su alta). Sin fecha (todavía no
 * aprobado): arranque, sin fecha de cambio, porque los tres meses empiezan al aprobarse.
 */
export function comisionRestaurante(
  aprobadoEn: string | null | undefined,
  ahora: Date = new Date(),
  fijaPb?: number | null,
): ComisionRestaurante {
  // C-COMISION-ZONA-FIJA: la comisión fija de la zona gana siempre (ni arranque ni cambio de etapa).
  if (fijaPb != null && Number.isSafeInteger(fijaPb) && fijaPb > 0)
    return { etapa: 'fija', pb: fijaPb, cambiaEn: null };
  const desde = leerFechaBase(aprobadoEn);
  if (!desde) return { etapa: 'arranque', pb: COMISION_RESTAURANTE_ARRANQUE_PB, cambiaEn: null };
  const fin = finArranqueComision(desde);
  if (ahora.getTime() < fin.getTime())
    return { etapa: 'arranque', pb: COMISION_RESTAURANTE_ARRANQUE_PB, cambiaEn: fin.toISOString() };
  return { etapa: 'publicidad', pb: COMISION_RESTAURANTE_PB, cambiaEn: null };
}

/** Atajo: solo los puntos base que rigen ahora. */
export const comisionRestaurantePb = (
  aprobadoEn: string | null | undefined,
  ahora?: Date,
  fijaPb?: number | null,
) => comisionRestaurante(aprobadoEn, ahora, fijaPb).pb;

/**
 * El día en que empezó a regir esta regla. Los comercios aprobados antes no saltan directo al 13 %:
 * sus tres meses al 10 % cuentan desde este día, igual que para un comercio nuevo.
 */
export const INICIO_REGLA_COMISION_10_13 = '2026-12-07T00:00:00Z';

/**
 * Desde cuándo cuentan los tres meses de un comercio: su aprobación (o su alta, en los de antes de
 * guardar la aprobación), nunca antes del día en que empezó la regla.
 */
export function inicioComisionRestaurante(
  aprobadoEn: string | null | undefined,
  creadoEn: string | null | undefined,
): string | null {
  const desde = leerFechaBase(aprobadoEn) ?? leerFechaBase(creadoEn);
  if (!desde) return null;
  const regla = new Date(INICIO_REGLA_COMISION_10_13);
  return (desde.getTime() < regla.getTime() ? regla : desde).toISOString();
}
