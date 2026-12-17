/**
 * C-OFERTA-TIEMPO-REAL (18 nov 2026): cuándo vence una oferta EN ESTE TELÉFONO. Con los segundos que
 * dio el servidor, desde que llegó y con un segundo de margen (la respuesta tardó en llegar); así un
 * reloj del teléfono corrido no la da por vencida antes de tiempo. Sin ese dato, su hora.
 */
export function venceOferta(
  o: { segundosRestantes?: number; expiraEn: string },
  llegoEn: number,
): number {
  if (o.segundosRestantes != null) return llegoEn + Math.max(0, o.segundosRestantes - 1) * 1000;
  return new Date(`${o.expiraEn.replace(' ', 'T')}Z`).getTime();
}

/**
 * C-OFERTA-VENCIDA-SE-CIERRA (robot, 18 nov 2026; todos los países): una oferta es la MISMA solo si
 * es el mismo viaje y el mismo vencimiento. La reoferta del mismo viaje (C-REOFERTA-VENCIDA) trae
 * otro `expiraEn`: es otra tarjeta, con su cuenta atrás desde el principio y su sonido.
 */
export function claveOferta(o: { operacionId: string; expiraEn: string }): string {
  return `${o.operacionId}@${o.expiraEn}`;
}

/**
 * La primera oferta que todavía se puede mostrar: fuera las que este teléfono ya vio llegar a 0 s
 * (la tarjeta se cierra sola en 0 s; no se queda pegada hasta la próxima vuelta del sondeo).
 */
export function ofertaParaMostrar<T extends { operacionId: string; expiraEn: string }>(
  ofertas: readonly T[],
  vencidasAqui: ReadonlySet<string>,
): T | null {
  return ofertas.find((o) => !vencidasAqui.has(claveOferta(o))) ?? null;
}

/**
 * C-OFERTA-VENCIDA-SE-CIERRA en comida (16 dic 2026, todos los países): la oferta de comida es la
 * MISMA solo si es el mismo pedido y la misma hora de oferta. La reoferta del mismo pedido trae otra
 * `ofertaEn`: es otra tarjeta, con su cuenta atrás y su sonido. Antes la clave era solo el pedido y
 * la reoferta nunca salía en el teléfono.
 */
export function claveOfertaComida(o: { id: string; ofertaEn?: string }): string {
  return `comida@${o.id}@${o.ofertaEn ?? ''}`;
}

/** La primera oferta de comida que todavía se puede mostrar (fuera las vencidas en este teléfono). */
export function ofertaComidaParaMostrar<T extends { id: string; ofertaEn?: string }>(
  ofertas: readonly T[],
  vencidasAqui: ReadonlySet<string>,
): T | null {
  return ofertas.find((o) => !vencidasAqui.has(claveOfertaComida(o))) ?? null;
}

/**
 * C-OFERTA-SEGUNDOS-PANEL (16 dic 2026): lo que dura la oferta entera, para la barra que se vacía.
 * Sale del servidor (Configuración: de 15 a 60 s); un servidor viejo no lo manda y vale lo de antes.
 */
export function totalDeLaOferta(o: { segundosTotales?: number; deConfianza?: boolean }): number {
  if (o.segundosTotales && o.segundosTotales > 0) return o.segundosTotales;
  return o.deConfianza ? 60 : 30;
}
