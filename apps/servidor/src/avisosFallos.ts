/**
 * C-AVISOS-CONTADOS (13 dic 2026, Gerencia): cada aviso al celular que falla queda contado en la
 * base, no solo en la memoria de la instancia (que se pierde al reiniciar o al cambiar de instancia).
 * Una fila de `config` por hora («avisos_fallos:2026-12-13T20») con cuántos fallaron, por código del
 * proveedor, y qué personas se quedaron sin ningún aviso (hasta 500 por hora). Escribe solo cuando
 * algo falla; el canario lee las 24 filas de las últimas 24 horas por la llave.
 * «DeviceNotRegistered» (app borrada) no es un fallo: ese teléfono se apaga y no se cuenta.
 */
export const PREFIJO_FALLOS_AVISOS = 'avisos_fallos:';
const MAX_PERSONAS_POR_HORA = 500;
/** Desde cuántos fallos en la última hora la pieza se pone roja (uno suelto no la pone roja). */
export const FALLOS_HORA_ROJO = 3;

const horaDe = (d: Date) => d.toISOString().slice(0, 13);

/** El código del proveedor, limpio para usarlo como llave («http_400», «PUSH_TOO_MANY_…»). */
export function codigoFalloAviso(codigo: string): string {
  const limpio = codigo.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 60);
  return limpio || 'error';
}

export async function contarFalloAviso(
  db: D1Database | undefined,
  f: { codigo: string; cuantos: number; usuarioId?: string | null },
  ahora: Date = new Date(),
): Promise<void> {
  if (!db || f.cuantos <= 0) return;
  const codigo = codigoFalloAviso(f.codigo);
  const persona = f.usuarioId ?? null;
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?1, json_object('fallos', ?2,
         'codigos', json_object(?3, ?2), 'personas', CASE WHEN ?4 IS NULL THEN json_array() ELSE json_array(?4) END))
       ON CONFLICT(clave) DO UPDATE SET
         valor = json_set(
           CASE WHEN ?4 IS NULL
                  OR json_array_length(config.valor, '$.personas') >= ?5
                  OR EXISTS (SELECT 1 FROM json_each(config.valor, '$.personas') WHERE value = ?4)
                THEN config.valor
                ELSE json_insert(config.valor, '$.personas[#]', ?4) END,
           '$.fallos', coalesce(json_extract(config.valor, '$.fallos'), 0) + ?2,
           '$.codigos.' || ?3, coalesce(json_extract(config.valor, '$.codigos.' || ?3), 0) + ?2),
         actualizado_en = datetime('now')`,
    )
    .bind(
      `${PREFIJO_FALLOS_AVISOS}${horaDe(ahora)}`,
      f.cuantos,
      codigo,
      persona,
      MAX_PERSONAS_POR_HORA,
    )
    .run();
}

export type FallosAvisos24h = {
  fallos24h: number;
  personasSinAviso24h: number;
  fallosUltimaHora: number;
  codigos: Record<string, number>;
};

/** Los fallos de las últimas 24 horas (24 filas como mucho, por la llave). */
export async function fallosAvisos24h(
  db: D1Database,
  ahora: Date = new Date(),
): Promise<FallosAvisos24h> {
  const desde = `${PREFIJO_FALLOS_AVISOS}${horaDe(new Date(ahora.getTime() - 23 * 3_600_000))}`;
  const hasta = `${PREFIJO_FALLOS_AVISOS}${horaDe(ahora)}`;
  const { results } = await db
    .prepare('SELECT clave, valor FROM config WHERE clave >= ?1 AND clave <= ?2')
    .bind(desde, hasta)
    .all<{ clave: string; valor: string }>();
  const personas = new Set<string>();
  const codigos = new Map<string, number>();
  let fallos24h = 0;
  let fallosUltimaHora = 0;
  for (const r of results ?? []) {
    let v: { fallos?: number; codigos?: Record<string, number>; personas?: string[] } = {};
    try {
      v = JSON.parse(r.valor) as typeof v;
    } catch (e) {
      console.error('avisos: fila de fallos ilegible', r.clave, e);
      continue;
    }
    const n = Number(v.fallos ?? 0);
    fallos24h += n;
    if (r.clave === hasta) fallosUltimaHora += n;
    for (const p of v.personas ?? []) personas.add(String(p));
    for (const [c, k] of Object.entries(v.codigos ?? {}))
      codigos.set(c, (codigos.get(c) ?? 0) + Number(k));
  }
  return {
    fallos24h,
    personasSinAviso24h: personas.size,
    fallosUltimaHora,
    codigos: Object.fromEntries(codigos),
  };
}
