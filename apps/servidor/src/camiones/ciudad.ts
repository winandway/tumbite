import { SQL_CONECTADO_REAL } from '../conectadosReales';

/**
 * C-CAMION-CIUDAD-BASE (1 ene 2027) — Venezuela. En qué ciudad cuenta un camión. `repartidores.zona_id`
 * NO es su ciudad: la mueve el GPS al conectarse y se queda donde estuvo la última vez. Un camionero que
 * se desconectaba de viaje dejaba de contar en su ciudad y salía en la otra.
 *
 * - Desconectado (o sin señal): su ciudad base.
 * - Conectado: donde está ahora. Y las cargas de su ciudad base le siguen llegando.
 *
 * Todas las condiciones van sobre `repartidores d`.
 */

/** Su ciudad base. Sin ella, la de su cuenta (como al conectarse, C-REGRESO-PASAJERO) y, si no, la de la ficha. */
export const SQL_CIUDAD_BASE = `COALESCE(d.zona_base_id,
  (SELECT cu.zona_id FROM usuarios cu WHERE cu.id = d.usuario_id), d.zona_id)`;

/** La ciudad donde cuenta y se ve su camión: una sola. */
export const SQL_CIUDAD_CAMION = `(CASE WHEN ${SQL_CONECTADO_REAL} THEN d.zona_id ELSE ${SQL_CIUDAD_BASE} END)`;

/** Condición SQL: le tocan las cargas de `zona` (columna o parámetro numerado), por su base o por estar ahí. */
export const sqlEsSuCiudad = (zona: string) =>
  `(${SQL_CIUDAD_BASE} = ${zona} OR (${SQL_CONECTADO_REAL} AND d.zona_id = ${zona}))`;
