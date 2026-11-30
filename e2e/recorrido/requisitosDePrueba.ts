import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sqlLocal } from './sqlLocal';

/**
 * C-REQUISITOS-RECORRIDO (30 nov 2026): varios recorridos apartan los requisitos de un servicio de
 * pasajeros (Moto, Carro) para probar otra cosa y los devuelven al final. Si una pasada se cortaba
 * antes de devolverlos, la siguiente copiaba la lista YA VACÍA y al terminar «devolvía» nada: la base
 * se quedaba sin el piso de pasajeros y el siguiente encendido de Moto en Novi caía con
 * «servicio_pasajeros_sin_requisitos_minimos» (tanda 4 de la verificación de main, 30 nov).
 *
 * Una sola pieza repone los requisitos DE FÁBRICA, leídos del mismo schema.sql que siembra la base
 * (nunca una lista copiada a mano que se desactualice). Se llama antes de encender el servicio y al
 * limpiar, pase lo que pase con la pasada anterior.
 */
const ESQUEMA = join(__dirname, '..', '..', 'schema.sql');

export function requisitosDeFabrica(
  servicio: string,
  esquema = readFileSync(ESQUEMA, 'utf8'),
): { requisito: string; obligatorio: number }[] {
  const inicio = esquema.indexOf(
    'INSERT OR IGNORE INTO servicio_requisitos (servicio_id, requisito, obligatorio) VALUES',
  );
  if (inicio < 0) throw new Error('schema.sql ya no siembra servicio_requisitos');
  const bloque = esquema.slice(inicio, esquema.indexOf(';', inicio));
  const filas = [...bloque.matchAll(/\('([a-z_]+)',\s*'([a-z0-9_]+)',\s*([01])\)/g)]
    .filter((m) => m[1] === servicio)
    .map((m) => ({ requisito: m[2]!, obligatorio: Number(m[3]) }));
  if (filas.length === 0)
    throw new Error(`schema.sql no trae requisitos de fábrica para ${servicio}`);
  return filas;
}

/** Devuelve a la base los requisitos de fábrica que falten (no pisa los que el equipo cambió). */
export function reponerRequisitos(servicio: string, sql = sqlLocal): void {
  const valores = requisitosDeFabrica(servicio)
    .map((r) => `('${servicio}', '${r.requisito}', ${r.obligatorio})`)
    .join(', ');
  sql(
    `INSERT OR IGNORE INTO servicio_requisitos (servicio_id, requisito, obligatorio) VALUES ${valores}`,
  );
}
