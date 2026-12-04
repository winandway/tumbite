/**
 * C-FOTO-RAPIDA (4 dic 2026, Richard: «la foto se demora mucho en abrir; que sea más rápida sin perder
 * calidad»). Las fotos de la verificación se sirven con «private, no-store» porque son documentos de
 * identidad y no deben quedar guardadas en la caché del navegador. Eso hacía que la tarjeta y la lupa
 * bajaran el mismo archivo DOS veces (hasta 3 MB cada una). Aquí se baja una vez por pestaña y se reusa
 * en memoria con un «blob:»: al abrir la lupa la foto ya está lista y no vuelve a viajar. Nada de esto
 * se escribe en disco.
 */
const guardadas = new Map<string, Promise<string>>();

/** La foto en memoria (una sola descarga por dirección y por pestaña). */
export function fotoEnMemoria(url: string): Promise<string> {
  const ya = guardadas.get(url);
  if (ya) return ya;
  const nueva = fetch(url, { credentials: 'same-origin' })
    .then((r) => {
      if (!r.ok) throw new Error(`No se pudo abrir la foto (${r.status}).`);
      return r.blob();
    })
    .then((b) => URL.createObjectURL(b));
  guardadas.set(url, nueva);
  // Si falla, se olvida para poder reintentar al volver a abrir.
  nueva.catch(() => guardadas.delete(url));
  return nueva;
}

/** Suelta todo lo guardado (al cerrar la ficha) para no dejar memorias colgadas. */
export function olvidarFotos(): void {
  for (const p of guardadas.values()) p.then((u) => URL.revokeObjectURL(u)).catch(() => {});
  guardadas.clear();
}
