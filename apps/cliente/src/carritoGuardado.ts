/**
 * C-CARRITO-INVITADO (4 nov 2026, Richard): reglas de dónde se guarda el carrito, sin React Native
 * (las prueba vitest). Sin cuenta no se guarda: vive mientras la app está abierta. Con cuenta, una
 * llave por cuenta.
 */
export const LLAVE_CARRITO_INVITADO = 'tumbite.carrito.anonimo';

/** Dónde se guarda el carrito de esta cuenta; `null` = sin cuenta, no se guarda. */
export function llaveCarrito(usuarioId: string | null | undefined): string | null {
  return usuarioId ? `tumbite.carrito.${usuarioId}` : null;
}

/** Al entrar: lo que eligió sin cuenta pasa a su cuenta; si no eligió nada, queda el guardado. */
export function carritoAlEntrar<T extends { lineas: unknown[] }>(
  delInvitado: T | null,
  guardado: T | null,
  vacio: T,
): T {
  if (delInvitado?.lineas.length) return delInvitado;
  return guardado ?? vacio;
}

/**
 * C-TOQUE-ESTABLE (3 dic 2026): qué carrito queda al terminar de leer el guardado de la cuenta.
 * La tienda se ve mientras la sesión guardada se confirma con el servidor (C-MIRAR-SIN-CUENTA); lo
 * que la persona agregó en ese instante (`antes` sin decidir: `undefined`) o sin cuenta (`null`) es
 * suyo y pasa a su cuenta. Antes solo se pasaba lo del invitado: el plato agregado mientras se
 * confirmaba la sesión desaparecía, y «Ver carrito» se borraba bajo el dedo. Al cambiar de una
 * cuenta a otra (`antes` es la llave de otra cuenta), lo de la otra no pasa.
 */
export function carritoAlCargar<T extends CarritoConLineas>(
  antes: string | null | undefined,
  enPantalla: T,
  guardado: T | null,
  vacio: T,
): T {
  // La MISMA cuenta (sesión confirmándose) con su carrito guardado del mismo restaurante: se juntan
  // las líneas (lo guardado y lo recién agregado), en vez de perder lo guardado.
  if (
    antes === undefined &&
    guardado?.lineas.length &&
    enPantalla.lineas.length &&
    guardado.restauranteId != null &&
    guardado.restauranteId === enPantalla.restauranteId
  )
    return { ...guardado, lineas: juntarLineas(guardado.lineas, enPantalla.lineas) };
  return carritoAlEntrar(antes == null ? enPantalla : null, guardado, vacio);
}

type LineaConCantidad = { clave?: string; platoId: string; cantidad: number };
type CarritoConLineas = { restauranteId: string | null; lineas: LineaConCantidad[] };

/** Junta dos listas de líneas: la misma línea (misma clave, o mismo plato sin opciones) suma su cantidad. */
export function juntarLineas<L extends LineaConCantidad>(guardadas: L[], nuevas: L[]): L[] {
  const llave = (l: L) => l.clave ?? l.platoId;
  const todas = guardadas.map((l) => ({ ...l }));
  for (const n of nuevas) {
    const igual = todas.find((l) => llave(l) === llave(n));
    if (igual) igual.cantidad += n.cantidad;
    else todas.push({ ...n });
  }
  return todas;
}
