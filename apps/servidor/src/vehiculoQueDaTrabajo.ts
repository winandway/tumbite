/**
 * C-VEHICULO-QUE-DA-TRABAJO (20 dic 2026, Richard, conductor real de Valencia) — todos los países.
 * Tenía en uso una bicicleta (solo sirve para Comida) en una ciudad sin comercios todavía, y su moto
 * aprobada sin elegir. La ficha decía «le falta: abrir el servicio en su ciudad · el equipo», con
 * Valencia abierta para Moto. Lo que le faltaba era usar su moto.
 *
 * El servicio de pasajeros que da cada vehículo (Moto con la moto, Carro con el carro). Una sola pieza:
 * la leen la activación al aprobar (`activarVehiculoAprobadoSolo`), «qué te falta» y la reparación.
 */
export const SERVICIO_PASAJEROS_DE: ReadonlyMap<string, string> = new Map([
  ['moto', 'moto'],
  ['carro', 'carro'],
]);

/** Los tipos de vehículo que dan un servicio de pasajeros, para SQL (`tipo IN (…)`). */
export const SQL_TIPOS_PASAJEROS = [...SERVICIO_PASAJEROS_DE.keys()]
  .map((t) => `'${t}'`)
  .join(', ');

/**
 * SQL: el vehículo en uso de `rep` (alias de `repartidores`) no le da trabajo en su ciudad —no lleva
 * pasajeros y su zona no tiene comercios aprobados— y el vehículo `nuevoSql` sí: lleva pasajeros y
 * ese servicio está abierto en su zona.
 */
export const sqlElEnUsoNoDaTrabajo = (rep: string, nuevoSql: string) =>
  `(EXISTS (SELECT 1 FROM vehiculos en_uso WHERE en_uso.id = ${rep}.vehiculo_activo_id
              AND en_uso.tipo NOT IN (${SQL_TIPOS_PASAJEROS}))
    AND NOT EXISTS (SELECT 1 FROM restaurantes rs_zona
                     WHERE rs_zona.zona_id = ${rep}.zona_id AND rs_zona.estado = 'aprobado')
    AND EXISTS (SELECT 1 FROM vehiculos nuevo
                  JOIN servicios_zona sz_nuevo ON sz_nuevo.zona_id = ${rep}.zona_id
                   AND sz_nuevo.servicio_id = nuevo.tipo AND sz_nuevo.estado = 'disponible'
                 WHERE nuevo.id = ${nuevoSql} AND nuevo.tipo IN (${SQL_TIPOS_PASAJEROS})))`;
