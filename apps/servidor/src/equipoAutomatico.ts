import type { Env } from './env';
import { notificar } from './notificaciones';

/**
 * C-EQUIPO-UNICO-GERENTE (1 dic 2026, decisión de Richard tras la videollamada con el Gerente de Tucaní)
 * — todos los países. El conductor que entra a una ciudad que tiene UN solo Gerente de Zona, sin código
 * de equipo, entra solo al equipo de ese Gerente. Si la ciudad tiene varios Gerentes (El Vigía), queda
 * «sin equipo» para que el equipo de Divoox lo asigne con «Asignar a un equipo». Corre cuando su ciudad
 * se vuelve real (`alSaberseLaCiudad`: al registrarse, al fijarse por su ubicación, al elegirla y al
 * conectarse).
 *
 * Nunca toca a una cuenta de prueba o nuestra (Soporte), a quien ya tiene equipo, lidera uno, o tiene una historia de equipo (`pedidos_linea`: entró
 * con código, lo asignaron o lo sacaron a mano: lo que decidió una persona no se pisa).
 */
export async function entrarAlUnicoGerente(
  env: Env | null,
  db: D1Database,
  usuarioId: string,
): Promise<string | null> {
  const ficha = await db
    .prepare(
      `SELECT d.zona_id,
         EXISTS (SELECT 1 FROM miembros_equipo m WHERE m.usuario_id = d.usuario_id) AS tiene,
         EXISTS (SELECT 1 FROM pedidos_linea p WHERE p.usuario_id = d.usuario_id) AS historia,
         EXISTS (SELECT 1 FROM equipos e WHERE e.lider_id = d.usuario_id AND e.activo = 1) AS lidera,
         -- Cuentas de prueba y nuestras (Soporte, @windoce.com), como SQL_CUENTA_INTERNA: nunca solas.
         (u.es_prueba = 1 OR lower(u.correo) LIKE '%@windoce.com' OR lower(u.nombre) LIKE '%soporte%') AS interna
       FROM repartidores d JOIN usuarios u ON u.id = d.usuario_id
       WHERE d.usuario_id = ? AND u.rol = 'repartidor' AND u.activo = 1`,
    )
    .bind(usuarioId)
    .first<{
      zona_id: string | null;
      tiene: number;
      historia: number;
      lidera: number;
      interna: number;
    }>();
  if (!ficha?.zona_id || ficha.tiene || ficha.historia || ficha.lidera || ficha.interna)
    return null;
  // Los equipos de Gerente de Zona de su ciudad (como los ofrece «Asignar a un equipo»).
  const { results } = await db
    .prepare(
      `SELECT e.id, e.nombre, e.lider_id FROM equipos e
        WHERE e.zona_id = ? AND e.activo = 1 AND e.lider_id <> ?
          AND (EXISTS (SELECT 1 FROM lineas x WHERE x.equipo_id = e.id)
            OR EXISTS (SELECT 1 FROM gerentes_zona g WHERE g.equipo_id = e.id AND g.fin_en IS NULL))
        LIMIT 2`,
    )
    .bind(ficha.zona_id, usuarioId)
    .all<{ id: string; nombre: string; lider_id: string }>();
  if (results.length !== 1) return null;
  const equipo = results[0]!;
  const r = await db.batch([
    db
      .prepare('INSERT OR IGNORE INTO miembros_equipo (usuario_id, equipo_id) VALUES (?, ?)')
      .bind(usuarioId, equipo.id),
    db
      .prepare(
        `INSERT OR IGNORE INTO pedidos_linea (usuario_id, equipo_id, estado, resuelto_en)
         VALUES (?, ?, 'aceptada', datetime('now'))`,
      )
      .bind(usuarioId, equipo.id),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        usuarioId,
        'conductor.equipo_automatico',
        `usuario:${usuarioId}`,
        null,
        JSON.stringify({
          id: equipo.id,
          nombre: equipo.nombre,
          motivo: 'unico_gerente_de_su_ciudad',
        }),
      ),
  ]);
  if (!r[0]?.meta.changes) return null;
  if (env) {
    const quien = await db
      .prepare('SELECT nombre FROM usuarios WHERE id = ?')
      .bind(usuarioId)
      .first<{ nombre: string }>();
    await notificar(env, db, { id: equipo.lider_id, app: 'repartidor' }, (i) => ({
      titulo: i === 'es' ? 'Alguien nuevo en tu equipo' : 'Someone new on your team',
      cuerpo:
        i === 'es'
          ? `${quien?.nombre ?? 'Un conductor'} ya es parte de tu equipo, «${equipo.nombre}». Míralo en «Mi equipo».`
          : `${quien?.nombre ?? 'A driver'} is now on your team, “${equipo.nombre}.” See them in “My team.”`,
      datos: { tipo: 'equipo_nuevo' },
    })).catch((e: unknown) => console.error('equipo automático: aviso al Gerente', String(e)));
  }
  return equipo.id;
}
