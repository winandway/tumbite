import { encenderServiciosDelVehiculo, SERVICIOS_SIN_SEGUNDO_REGISTRO } from './rutas/servicios';

/**
 * C-SCOOTER-ES-MOTO, la reparación (30 dic 2026, Richard: «soluciona el problema de él y busca cuántas
 * personas más están así») — Venezuela. Los conductores reales con un «scooter» cuya placa es de moto
 * (dos letras, un número, una letra, dos números y una letra) quedan con ese vehículo como moto, y con
 * Moto encendida si nunca la eligieron ni la apagaron (la MISMA función de la aprobación).
 *
 * - Una sola vez, dentro de la migración de arranque. La marca se toma ANTES (`INSERT OR IGNORE`).
 * - La placa decide: un «scooter» con placa de camioneta no se vuelve moto; lo corrige el equipo.
 * - No toca cuentas de prueba, revisores de las tiendas ni cuentas inactivas; ni el estado del vehículo.
 * - Presupuesto: como mucho TOPE conductores (en producción, el 30 dic, una lectura dio 1 candidato).
 */
export const CLAVE_REPARACION_SCOOTER_ES_MOTO = 'reparacion:scooter-es-moto:1';
export const TOPE_REPARACION_SCOOTER_ES_MOTO = 100;

export const SQL_CANDIDATOS_SCOOTER_ES_MOTO = `SELECT v.id AS vehiculo_id, v.conductor_id,
       r.vehiculo_activo_id = v.id AS en_uso
  FROM vehiculos v
  JOIN usuarios u ON u.id = v.conductor_id AND u.rol = 'repartidor' AND u.activo = 1
   AND COALESCE(u.es_prueba, 0) = 0
  JOIN repartidores r ON r.usuario_id = u.id
  JOIN zonas z ON z.id = r.zona_id AND z.pais = 'VE'
 WHERE v.tipo = 'scooter' AND v.estado NOT IN ('retirado', 'rechazado')
   AND v.placa GLOB '[A-Z][A-Z][0-9][A-Z][0-9][0-9][A-Z]'
   AND NOT EXISTS (SELECT 1 FROM revisores rv WHERE rv.correo = u.correo)
 ORDER BY v.creado_en LIMIT ${TOPE_REPARACION_SCOOTER_ES_MOTO}`;

/** Devuelve los vehículos que quedaron como moto, o null si ya había corrido. */
export async function repararScooterEsMoto(db: D1Database): Promise<string[] | null> {
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(CLAVE_REPARACION_SCOOTER_ES_MOTO)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return null;
  const { results } = await db
    .prepare(SQL_CANDIDATOS_SCOOTER_ES_MOTO)
    .all<{ vehiculo_id: string; conductor_id: string; en_uso: number | null }>();
  const cambiados: string[] = [];
  for (const f of results) {
    try {
      const r = await db
        .prepare(
          "UPDATE vehiculos SET tipo = 'moto', actualizado_en = datetime('now') WHERE id = ? AND tipo = 'scooter'",
        )
        .bind(f.vehiculo_id)
        .run();
      if (!Number(r.meta?.changes ?? 0)) continue;
      cambiados.push(f.vehiculo_id);
      if (f.en_uso)
        await encenderServiciosDelVehiculo(db, f.conductor_id, [
          'moto',
          ...SERVICIOS_SIN_SEGUNDO_REGISTRO,
        ]);
    } catch (e) {
      console.error('reparación scooter es moto: un vehículo falló', f.vehiculo_id, e);
    }
  }
  await db
    .prepare("UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ?")
    .bind(
      JSON.stringify({ hecha: true, revisados: results.length, cambiados }),
      CLAVE_REPARACION_SCOOTER_ES_MOTO,
    )
    .run();
  if (cambiados.length)
    console.warn(`reparación: ${cambiados.length} scooters quedaron como moto (C-SCOOTER-ES-MOTO)`);
  return cambiados;
}
