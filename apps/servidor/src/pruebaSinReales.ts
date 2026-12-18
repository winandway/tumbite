/**
 * C-CONDUCTOR-PRUEBA-ZONA-PRUEBA (18 dic 2026, Gerencia por orden de Richard; excepción del congelamiento en
 * docs/autorizaciones/2026-12-18-conductor-prueba-zona-prueba.md) — todos los países, solo servidor.
 *
 * Apple pide un video en iPhone físico de un conductor que trabaja. Ese conductor es una cuenta MARCADA
 * como de prueba (`usuarios.es_prueba = 1`) puesta por el equipo en una zona interna de pruebas
 * («Novi (pruebas)»). Regla de dinero y de clientes: una cuenta de prueba en una zona de prueba NUNCA
 * recibe ni ve viajes o pedidos reales (de clientes que no son de prueba), y por la oferta que no existe
 * tampoco los ve en su lista. Una sola pieza para los dos repartos: la de viajes (Moto, Carro, Envíos…,
 * `candidatosParaOperacion`) y la de comida (`pedidos`).
 */

/** Las zonas internas de pruebas se reconocen por su nombre, igual que en el registro y en el panel. */
export const SQL_ZONA_INTERNA_DE_PRUEBA = (alias: string) =>
  `(${alias}.nombre LIKE '%(pruebas)%' OR ${alias}.nombre LIKE '%(test)%')`;

/**
 * Condición SQL para el reparto de viajes: `e.conductor_id` es el conductor candidato, `e.zona_id` su zona
 * y `?` el id de la operación. Pasa si el conductor NO es de prueba en zona de prueba, o si el cliente del
 * viaje es también de prueba.
 */
export const SQL_PRUEBA_SIN_REALES = `
  (NOT EXISTS (SELECT 1 FROM usuarios d JOIN zonas zp ON zp.id = e.zona_id
                WHERE d.id = e.conductor_id AND d.es_prueba = 1 AND ${SQL_ZONA_INTERNA_DE_PRUEBA('zp')})
   OR EXISTS (SELECT 1 FROM operaciones q JOIN usuarios cq ON cq.id = q.cliente_id
               WHERE q.id = ? AND cq.es_prueba = 1))`;

/**
 * La misma regla cuando el cliente ya es conocido (viaje directo con código, conductor preferido):
 * `param` es el marcador del id del CLIENTE en esa consulta (por ejemplo `?7`). `e.conductor_id` y
 * `e.zona_id` vienen de `conductores_elegibles`.
 */
export const sqlPruebaSinRealesDeCliente = (param: string) => `
  (NOT EXISTS (SELECT 1 FROM usuarios d JOIN zonas zp ON zp.id = e.zona_id
                WHERE d.id = e.conductor_id AND d.es_prueba = 1 AND ${SQL_ZONA_INTERNA_DE_PRUEBA('zp')})
   OR EXISTS (SELECT 1 FROM usuarios cq WHERE cq.id = ${param} AND cq.es_prueba = 1))`;

/**
 * Reparto de comida: de estos repartidores, quita a los de prueba en zona de prueba cuando el cliente del
 * pedido no es de prueba. Una consulta, y solo si hay candidatos.
 */
export async function quitarPruebaConReales<T extends { id: string }>(
  db: D1Database,
  zonaId: string,
  clienteId: string | null | undefined,
  candidatos: T[],
): Promise<T[]> {
  if (!candidatos.length) return candidatos;
  const cliente = clienteId
    ? await db
        .prepare('SELECT es_prueba FROM usuarios WHERE id = ?')
        .bind(clienteId)
        .first<{ es_prueba: number }>()
    : null;
  if (Number(cliente?.es_prueba ?? 0) === 1) return candidatos;
  const marcas = candidatos.map(() => '?').join(', ');
  const { results } = await db
    .prepare(
      `SELECT d.id FROM usuarios d JOIN zonas zp ON zp.id = ?
        WHERE d.id IN (${marcas}) AND d.es_prueba = 1 AND ${SQL_ZONA_INTERNA_DE_PRUEBA('zp')}`,
    )
    .bind(zonaId, ...candidatos.map((c) => c.id))
    .all<{ id: string }>();
  if (!results.length) return candidatos;
  const fuera = new Set(results.map((r) => r.id));
  return candidatos.filter((c) => !fuera.has(c.id));
}
