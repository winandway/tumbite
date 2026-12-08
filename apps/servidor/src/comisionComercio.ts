import {
  type ComisionRestaurante,
  comisionRestaurante,
  inicioComisionRestaurante,
} from '@tumbite/compartido';

/**
 * C-COMISION-10-13: la comisión que rige para un comercio (10 % sus tres primeros meses, 13 %
 * después). Un comercio que no existe se trata como recién llegado (10 %), nunca como gratis.
 */
export async function comisionDelComercio(
  db: D1Database,
  restauranteId: string,
  momento: Date = new Date(),
): Promise<ComisionRestaurante & { desde: string | null }> {
  const r = await db
    .prepare('SELECT aprobado_en, creado_en FROM restaurantes WHERE id = ?')
    .bind(restauranteId)
    .first<{ aprobado_en: string | null; creado_en: string | null }>();
  const desde = inicioComisionRestaurante(r?.aprobado_en, r?.creado_en);
  return { ...comisionRestaurante(desde, momento), desde };
}

/** Lee la fecha de un pedido para recalcular con la comisión que regía cuando se pidió. */
export function momentoDelPedido(creadoEn: unknown): Date {
  const t = typeof creadoEn === 'string' ? creadoEn.trim() : '';
  const d = new Date(/^\d{4}-\d{2}-\d{2} /.test(t) ? `${t.replace(' ', 'T')}Z` : t);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}
