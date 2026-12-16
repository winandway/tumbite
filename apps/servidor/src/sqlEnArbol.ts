/**
 * C-LIMITE-PROFUNDIDAD (16 dic 2026) — todos los países · servidor.
 *
 * D1 no acepta una expresión de más de cien niveles («Expression tree is too large (maximum depth
 * 100)»), y SQLite suma a cada expresión los niveles de las subconsultas que lleva dentro. Cada «||»
 * es un nivel: N piezas pegadas en fila son N niveles. La huella del pedido de la pregunta corta pegaba
 * cincuenta y una piezas en fila dentro de la subconsulta de cada app y en producción fallaba en cada
 * pregunta (la base de pruebas tenía un límite de mil y no lo veía).
 *
 * `pegarEnArbol` pega las mismas piezas en árbol balanceado: el mismo texto (pegar es asociativo, y si
 * una pieza es NULL el resultado es NULL igual), con muy pocos niveles (51 piezas: seis). La base de
 * las pruebas tiene el mismo límite que D1 (`pruebas/d1.ts`): una consulta que lo pase se pone en
 * rojo antes de llegar a producción.
 */
export function pegarEnArbol(partes: readonly string[]): string {
  const [primera, ...resto] = partes;
  if (primera === undefined) throw new Error('pegarEnArbol: no hay piezas que pegar');
  if (!resto.length) return primera;
  const mitad = Math.ceil(partes.length / 2);
  return `(${pegarEnArbol(partes.slice(0, mitad))} || ${pegarEnArbol(partes.slice(mitad))})`;
}

/** Las piezas con un separador entre cada dos (`a`, `':'`, `b`), listas para `pegarEnArbol`. */
export const conSeparador = (campos: readonly string[], separador: string): string[] =>
  campos.flatMap((c, i) => (i ? [separador, c] : [c]));
