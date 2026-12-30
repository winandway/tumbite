/**
 * C-OFERTA-SOBRE-PERDIDA (28 dic 2026) — todos los países · Driver. Cuándo se ve «El pasajero canceló la
 * carrera» y cuánto se guarda. Sin leer no se pierde: ni por una oferta ni por un viaje nuevo.
 */
export function perdidoALaVista(p: {
  /** Todavía no tocó «Entendido». */
  sinLeer: boolean;
  perdidoId: string | null;
  /** El viaje (o su cierre) que está en pantalla. */
  viajeId: string | null;
  /** Un pedido de comida, o una oferta recién aceptada cuyos datos vienen en camino. */
  conOtroTrabajo: boolean;
}): boolean {
  if (!p.sinLeer || !p.perdidoId || p.conOtroTrabajo) return false;
  // Sobre un viaje nuevo, su «No vayas a la recogida» se leería como si fuera de ese.
  return !p.viajeId || p.viajeId === p.perdidoId;
}

/** Con otro viaje en curso el servidor ya no lo repite: si no lo leyó, se guarda para después. */
export function perdidoTrasLectura<P extends { id: string }>(
  antes: P | null,
  v: { operacion: { id: string } | null; perdido?: P | null },
  leido: (id: string) => boolean,
): P | null {
  if (v.perdido) return v.perdido;
  if (!v.operacion || !antes) return antes;
  return v.operacion.id === antes.id || leido(antes.id) ? null : antes;
}
