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
export function carritoAlCargar<T extends { lineas: unknown[] }>(
  antes: string | null | undefined,
  enPantalla: T,
  guardado: T | null,
  vacio: T,
): T {
  return carritoAlEntrar(antes == null ? enPantalla : null, guardado, vacio);
}
