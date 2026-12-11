import { carroceriaHaceCarga } from '@tumbite/compartido';

/**
 * C-GERENTE-POR-CIUDAD (11 dic 2026, orden de Richard) — todos los países. El tipo de vehículo de un
 * Gerente de Operaciones: moto, carro o camión. '' = todos (los que había antes de la regla).
 */
export const TIPOS_OPERADOR = ['moto', 'carro', 'camion'] as const;
export type TipoOperador = (typeof TIPOS_OPERADOR)[number];

type Fila = { tipo: string; carroceria: string | null };

/** El tipo de un vehículo registrado (null: bicicleta o a pie, que cualquier operador atiende). */
export function tipoDe(v: Fila): TipoOperador | null {
  if (v.tipo === 'moto' || v.tipo === 'scooter') return 'moto';
  if (v.tipo !== 'carro') return null;
  return carroceriaHaceCarga(v.carroceria) ? 'camion' : 'carro';
}

/**
 * ¿Ese conductor le toca a un operador de `tipo`? Basta con que uno de sus vehículos sea de ese tipo.
 * Quien todavía no registró ningún vehículo motorizado le toca a todos: nadie se queda sin quien le venda.
 */
export async function conductorDelTipo(
  db: D1Database,
  conductorId: string,
  tipo: string,
): Promise<boolean> {
  if (!tipo) return true;
  const { results } = await db
    .prepare(
      `SELECT tipo, carroceria FROM vehiculos
        WHERE conductor_id = ? AND estado NOT IN ('rechazado', 'retirado') LIMIT 20`,
    )
    .bind(conductorId)
    .all<Fila>();
  const tipos = results.map(tipoDe).filter(Boolean);
  return tipos.length === 0 || tipos.includes(tipo as TipoOperador);
}
