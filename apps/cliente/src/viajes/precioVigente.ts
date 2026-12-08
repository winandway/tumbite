/**
 * C-CARGA-PRECIO-VIGENTE (8 dic 2026) — todos los países. El precio se pide de nuevo cada vez que la
 * persona cambia algo (ruta, paradas, categoría, vehículo de Carga, ayudantes). Si cambia algo mientras
 * un precio va en camino, ese precio viejo llega después y no puede quedarse en pantalla: la persona
 * pediría con 2 ayudantes y se cotizaría con 1 (lo encontró el recorrido de Carga en la nube).
 */
export type DatosDePrecio = {
  ruta: string;
  paradas: string;
  categoria: string;
  carga: { vehiculo: string; ayudantes: number } | null;
};

/** Una sola clave con todo lo que cambia el precio. */
export function claveDePrecio(d: DatosDePrecio): string {
  const carga = d.carga ? `|${d.carga.vehiculo}|${d.carga.ayudantes}` : '';
  return `${d.ruta}|${d.paradas}|${d.categoria}${carga}`;
}

/** El precio que llegó vale solo si se pidió con lo que la persona tiene elegido ahora. */
export function precioVigente(pedidoCon: string, elegidoAhora: string): boolean {
  return pedidoCon === elegidoAhora;
}
