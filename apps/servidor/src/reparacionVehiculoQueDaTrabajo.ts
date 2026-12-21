import { activarVehiculoAprobadoSolo } from './rutas/servicios';
import { SQL_TIPOS_PASAJEROS, sqlElEnUsoNoDaTrabajo } from './vehiculoQueDaTrabajo';

/**
 * C-VEHICULO-QUE-DA-TRABAJO, la reparación (20 dic 2026, Richard: «le soluciona el problema a ese
 * señor»). Los conductores reales que quedaron con un vehículo en uso que no les da trabajo en su
 * ciudad (bicicleta o a pie, sin comercios en la zona) y con una moto o un carro aprobado sin elegir
 * quedan con ese en uso, con la MISMA función de la aprobación (`activarVehiculoAprobadoSolo`): solo
 * desconectados y sin nada en curso.
 *
 * - Una sola vez, dentro de la migración de arranque. La marca se toma ANTES (`INSERT OR IGNORE`).
 * - No toca cuentas de prueba (`es_prueba`), revisores de las tiendas ni cuentas inactivas.
 * - Presupuesto: como mucho TOPE conductores (en producción, el 20 dic, una lectura dio 1 candidato).
 */
export const CLAVE_REPARACION_VEHICULO_QUE_DA_TRABAJO = 'reparacion:vehiculo-que-da-trabajo:1';
export const TOPE_REPARACION_VEHICULO_QUE_DA_TRABAJO = 100;

/** Su vehículo de pasajeros aprobado más reciente cuyo servicio está abierto en su zona. */
const SQL_SU_VEHICULO = `(SELECT v.id FROM vehiculos v
    JOIN servicios_zona sz ON sz.zona_id = r.zona_id AND sz.servicio_id = v.tipo AND sz.estado = 'disponible'
   WHERE v.conductor_id = u.id AND v.estado = 'aprobado' AND v.tipo IN (${SQL_TIPOS_PASAJEROS})
     AND v.carroceria != 'ambulancia'
   ORDER BY v.creado_en DESC LIMIT 1)`;

export const SQL_CANDIDATOS_VEHICULO_QUE_DA_TRABAJO = `SELECT conductor_id, vehiculo_id FROM (
  SELECT u.id AS conductor_id, u.creado_en, ${SQL_SU_VEHICULO} AS vehiculo_id
    FROM usuarios u
    JOIN repartidores r ON r.usuario_id = u.id
   WHERE u.rol = 'repartidor' AND u.activo = 1 AND COALESCE(u.es_prueba, 0) = 0
     AND NOT EXISTS (SELECT 1 FROM revisores rv WHERE rv.correo = u.correo)
     AND r.conectado = 0 AND r.vehiculo_activo_id IS NOT NULL)
 WHERE vehiculo_id IS NOT NULL
   AND EXISTS (SELECT 1 FROM repartidores r WHERE r.usuario_id = conductor_id
                 AND ${sqlElEnUsoNoDaTrabajo('r', 'vehiculo_id')})
 ORDER BY creado_en LIMIT ${TOPE_REPARACION_VEHICULO_QUE_DA_TRABAJO}`;

/** Devuelve a quién dejó con el vehículo que le da trabajo, o null si ya había corrido. */
export async function repararVehiculoQueDaTrabajo(db: D1Database): Promise<string[] | null> {
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(CLAVE_REPARACION_VEHICULO_QUE_DA_TRABAJO)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return null;
  const { results } = await db
    .prepare(SQL_CANDIDATOS_VEHICULO_QUE_DA_TRABAJO)
    .all<{ conductor_id: string; vehiculo_id: string }>();
  const cambiados: string[] = [];
  for (const f of results) {
    try {
      if ((await activarVehiculoAprobadoSolo(db, f.conductor_id, f.vehiculo_id)).activo)
        cambiados.push(f.conductor_id);
    } catch (e) {
      console.error('reparación vehículo que da trabajo: un conductor falló', f.conductor_id, e);
    }
  }
  await db
    .prepare("UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ?")
    .bind(
      JSON.stringify({ hecha: true, revisados: results.length, cambiados }),
      CLAVE_REPARACION_VEHICULO_QUE_DA_TRABAJO,
    )
    .run();
  if (cambiados.length)
    console.warn(
      `reparación: ${cambiados.length} conductores quedaron con el vehículo que les da trabajo (C-VEHICULO-QUE-DA-TRABAJO)`,
    );
  return cambiados;
}
