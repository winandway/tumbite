/**
 * C-APP-DECLARA-LO-QUE-PINTA (11 dic 2026, Richard por Gerencia; condición del auditor de tiendas).
 * Una app puede declarar qué servicios pinta (`?pinta=moto,carro`) y el servidor le responde solo con
 * eso. La respuesta es la misma para TODO el que declare lo mismo: no se mira el aparato, la tienda,
 * la cuenta ni la zona de quien pregunta. Sin declaración, la respuesta es la de siempre.
 */
const ID = /^[a-z][a-z_]{1,23}$/;

/** Lo declarado, o `null` si la app no declaró nada (o declaró algo que no se entiende). */
export function loQuePinta(valor: string | undefined | null): ReadonlySet<string> | null {
  if (!valor) return null;
  const ids = valor
    .split(',')
    .map((x) => x.trim())
    .filter((x) => ID.test(x))
    .slice(0, 16);
  return ids.length ? new Set(ids) : null;
}
