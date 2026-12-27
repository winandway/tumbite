/**
 * C-CAMILA-AUDITOR: una base que solo lee, para el guion en seco. Convierte cada consulta con parámetros en
 * un texto suelto con los valores puestos, que es lo que sabe recibir el lector de fuera. No sabe
 * escribir: `run` y `exec` fallan, y una consulta que no empieza leyendo también.
 */
export type Lector = (sql: string) => Promise<Record<string, unknown>[]>;

const EMPIEZA_LEYENDO = /^\s*(select|with|explain)\b/i;
/** El lector rechaza estas palabras en cualquier parte: en la consulta no pueden estar. */
const ESCRIBEN = /\b(insert|update|delete|drop|alter|create|replace|attach|pragma)\b/i;

/** Un valor con una de esas palabras: esa consulta no se puede mandar. */
export class ValorProhibido extends Error {}

/** Un valor escrito como lo entiende la base. */
export function literal(valor: unknown): string {
  if (valor === null || valor === undefined) return 'NULL';
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(valor);
  if (typeof valor === 'boolean') return valor ? '1' : '0';
  if (typeof valor !== 'string') throw new Error('en seco: valor que no se puede escribir');
  // El carácter nulo corta la consulta y nadie lo escribe de verdad.
  return `'${valor.replaceAll('\0', '').replaceAll("'", "''")}'`;
}

/** Pone los valores en su lugar. Un signo de pregunta dentro de un texto de la consulta no cuenta. */
export function conValores(sql: string, valores: readonly unknown[]): string {
  if (!EMPIEZA_LEYENDO.test(sql) || ESCRIBEN.test(sql))
    throw new Error('en seco: solo se puede leer');
  let siguiente = 0;
  // En una sola línea. Los valores entran después, tal como son.
  const enLinea = sql.replace(/\s+/g, ' ').trim();
  // Un valor con una de esas palabras no se disfraza: no se manda. Se dice cuál consulta, nunca el valor.
  if (valores.some((v) => typeof v === 'string' && ESCRIBEN.test(v.replaceAll('\0', ''))))
    throw new ValorProhibido(
      `en seco: un valor trae una palabra que el lector prohíbe. No se mandó esta consulta: ${enLinea}`,
    );
  return enLinea.replace(/'[^']*'|\?(\d*)/g, (hallado, numero: string | undefined) => {
    if (numero === undefined) return hallado;
    const lugar = numero ? Number(numero) - 1 : siguiente;
    siguiente = lugar + 1;
    if (lugar >= valores.length) throw new Error('en seco: falta un valor');
    return literal(valores.at(lugar));
  });
}

type Sentencia = {
  bind: (...valores: unknown[]) => Sentencia;
  all: () => Promise<{ results: Record<string, unknown>[]; success: true; meta: object }>;
  first: (columna?: string) => Promise<unknown>;
  run: () => Promise<never>;
};

export function baseQueSoloLee(leer: Lector): D1Database {
  const nunca = () => Promise.reject<never>(new Error('en seco: solo se puede leer'));
  const sentencia = (sql: string, valores: readonly unknown[]): Sentencia => {
    const filas = async () => leer(conValores(sql, valores));
    return {
      bind: (...nuevos: unknown[]) => sentencia(sql, nuevos),
      all: async () => ({ results: await filas(), success: true, meta: {} }),
      first: async (columna?: string) => {
        const fila = (await filas())[0];
        if (!fila) return null;
        return columna ? (new Map(Object.entries(fila)).get(columna) ?? null) : fila;
      },
      run: nunca,
    };
  };
  return {
    prepare: (sql: string) => sentencia(sql, []),
    batch: async (lista: Sentencia[]) => {
      const salida: Awaited<ReturnType<Sentencia['all']>>[] = [];
      for (const s of lista) salida.push(await s.all());
      return salida;
    },
    exec: nunca,
  } as unknown as D1Database;
}
