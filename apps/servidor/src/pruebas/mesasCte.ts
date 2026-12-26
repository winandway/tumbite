/**
 * C-MESAS-CTE (26 dic 2026): cuántas mesas (tablas del FROM) lleva abiertas SQLite 3.54.1 cuando resuelve cada
 * nombre de un WITH. Cada uso de un CTE copia su cuerpo entero, así que dos CTE que se usan varias veces entre sí
 * multiplican. Con 100 o más (el mismo tope que `exprDepth`, el de D1) la rechaza con «VIEWs and/or subqueries
 * nested too deep», aunque la consulta tenga cuatro niveles. Fuente: `resolveFromTermToCte` en `src/select.c`,
 * etiqueta version-3.54.1 del repositorio de SQLite. El SQLite de Node 24.15 no lo cuenta; el de 24.24, sí.
 *
 * No es un analizador de SQL completo: lee las formas que usa este servidor (`mesasCte.test.ts`).
 */
type Nodo = string | Nodo[];
const PIEZAS =
  /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"(?:[^"]|"")*"|[A-Za-z_][\w$]*|[(),;.]|\S/g;
const FIN_FROM = new Set(
  'where group having order limit window union intersect except returning set on using'.split(' '),
);

function arbol(sql: string): Nodo[] {
  const raiz: Nodo[] = [];
  const pila = [raiz];
  for (const [p] of sql.matchAll(PIEZAS)) {
    if (p.startsWith('--') || p.startsWith('/*')) continue;
    if (p === '(') {
      const hijo: Nodo[] = [];
      pila.at(-1)!.push(hijo);
      pila.push(hijo);
    } else if (p === ')') pila.pop();
    else pila.at(-1)!.push(p.startsWith("'") ? "''" : p.replace(/"/g, '').toLowerCase());
  }
  return raiz;
}

type Ambito = Map<string, Nodo[]>;
/** De la base: el SELECT de cada vista y cuántos índices tiene cada tabla. */
export type Base = { vistas: Map<string, string>; indices: Map<string, number> };
/** Las mesas que hay abiertas al resolver el último nombre de un WITH (0 si no usa ninguno). */
export function mesasDeSql(sql: string, { vistas, indices }: Base): number {
  let mesas = 0;
  let peor = 0;
  const abriendo: Nodo[][] = [];
  const andar = (nodos: Nodo[], de: Ambito) => {
    let ambito = de;
    let i = 0;
    if (nodos[0] === 'with') {
      ambito = new Map(de);
      i = nodos[1] === 'recursive' ? 2 : 1;
      for (;;) {
        const nombre = String(nodos.at(i));
        while (nodos.at(i) !== 'as') i++;
        while (!Array.isArray(nodos.at(i))) i++;
        ambito.set(nombre, nodos.at(i) as Nodo[]);
        i++;
        if (nodos.at(i) !== ',') break;
        i++;
      }
    }
    // Primero las mesas de este FROM; después se abre cada una, en orden.
    const abrir: Nodo[] = [];
    let enFrom = false;
    let toca = false;
    let escribe = false;
    const otros: Nodo[][] = [];
    const vaciar = () => {
      mesas += abrir.length;
      for (const mesa of abrir.splice(0)) {
        if (Array.isArray(mesa)) {
          andar(mesa, ambito);
          continue;
        }
        const cuerpo = ambito.get(mesa as string);
        // Dentro de su propio cuerpo es la vuelta de un CTE recursivo: no se copia otra vez.
        if (cuerpo && !abriendo.includes(cuerpo)) {
          peor = Math.max(peor, mesas);
          abriendo.push(cuerpo);
          andar(cuerpo, ambito);
          abriendo.pop();
        } else if (!cuerpo && vistas.has(mesa as string))
          andar(arbol(vistas.get(mesa as string)!), new Map());
      }
    };
    for (; i < nodos.length; i++) {
      const n = nodos.at(i)!;
      if (Array.isArray(n)) {
        if (enFrom && toca) abrir.push(n);
        else otros.push(n);
        toca = false;
      } else if (n === 'from' || n === 'join' || n === 'update' || n === 'into') {
        enFrom = toca = true;
        // Un UPDATE o un DELETE abre también una mesa por cada índice de su tabla, antes de mirar el WHERE.
        escribe = n === 'update' || (n === 'from' && nodos.at(i - 1) === 'delete');
      } else if (n === ',') toca = enFrom;
      else if (n === 'on' || n === 'using') toca = false;
      else if (FIN_FROM.has(n)) {
        enFrom = toca = false;
        if (n === 'union' || n === 'intersect' || n === 'except') vaciar();
      } else if (toca) {
        abrir.push(n);
        if (escribe) mesas += indices.get(n) ?? 0;
        toca = escribe = false;
      }
    }
    vaciar();
    for (const o of otros) andar(o, ambito);
  };
  andar(arbol(sql), new Map());
  return peor;
}
