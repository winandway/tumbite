import { nombrePropio } from '@tumbite/compartido';
import { ErrorDatos } from './validar';

/**
 * C-GERENTE-VE-CON-PERMISO (7 dic 2026, auditor de tiendas, regla de datos del usuario de Google) —
 * todos los países. El líder de un equipo (el Gerente de Zona) ve en su mapa a un miembro SOLO si ese
 * miembro lo aceptó en Driver. El permiso vale para ese equipo: si cambia de equipo, se le pregunta de
 * nuevo. Se decide aquí, en el servidor, así quedan cubiertas también las apps viejas.
 */
export type UbicacionLider = { nombre: string; permitido: boolean | null };

/** El equipo cuyo líder puede verlo (la misma gente que lista «Mi equipo»), con lo que decidió. */
async function equipoQueMeVe(db: D1Database, usuarioId: string) {
  return db
    .prepare(
      `WITH mios AS (
         SELECT equipo_id, 0 AS orden FROM miembros_equipo WHERE usuario_id = ?1
         UNION ALL
         SELECT equipo_id, 1 FROM pedidos_linea WHERE usuario_id = ?1 AND estado = 'pendiente')
       SELECT e.id AS equipo_id, u.nombre,
              (SELECT p.permitido FROM permisos_ubicacion_equipo p
                WHERE p.conductor_id = ?1 AND p.equipo_id = e.id) AS permitido
         FROM mios JOIN equipos e ON e.id = mios.equipo_id AND e.activo = 1
         JOIN usuarios u ON u.id = e.lider_id
        WHERE e.lider_id <> ?1
        ORDER BY mios.orden LIMIT 1`,
    )
    .bind(usuarioId)
    .first<{ equipo_id: string; nombre: string; permitido: number | null }>();
}

export async function ubicacionLiderDe(
  db: D1Database,
  usuarioId: string,
): Promise<UbicacionLider | null> {
  const e = await equipoQueMeVe(db, usuarioId);
  if (!e) return null;
  return {
    nombre: nombrePropio(e.nombre),
    permitido: e.permitido === null ? null : Number(e.permitido) === 1,
  };
}

export async function decidirUbicacionLider(
  db: D1Database,
  usuarioId: string,
  permitir: boolean,
): Promise<UbicacionLider> {
  const e = await equipoQueMeVe(db, usuarioId);
  if (!e) throw new ErrorDatos('Todavía no estás en un equipo.', undefined, 404);
  await db
    .prepare(
      `INSERT INTO permisos_ubicacion_equipo (conductor_id, equipo_id, permitido) VALUES (?, ?, ?)
       ON CONFLICT (conductor_id) DO UPDATE SET equipo_id = excluded.equipo_id,
         permitido = excluded.permitido, decidido_en = datetime('now')`,
    )
    .bind(usuarioId, e.equipo_id, permitir ? 1 : 0)
    .run();
  return { nombre: nombrePropio(e.nombre), permitido: permitir };
}
