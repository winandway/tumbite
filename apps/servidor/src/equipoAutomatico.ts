import type { Env } from './env';
import { idsConductoresEnZonaSql, zonaRealSql } from './cuentaPais';
import { notificar } from './notificaciones';
import { ErrorDatos } from './validar';

/**
 * C-EQUIPO-UNICO-GERENTE (1 dic 2026, decisión de Richard tras la videollamada con el Gerente de Tucaní)
 * — todos los países. El conductor que entra a una ciudad que tiene UN solo Gerente de Zona, sin código
 * de equipo, entra solo al equipo de ese Gerente. Si la ciudad tiene varios Gerentes (El Vigía), queda
 * «sin equipo» para que el equipo de Divoox lo asigne con «Asignar a un equipo»… salvo que la ciudad tenga
 * un Gerente OFICIAL (C-GERENTE-OFICIAL, Richard, 2 dic 2026: Elensi en El Vigía): entonces entra al
 * equipo del oficial. El oficial vive en `config` (`gerente_oficial:<zona>` = la cuenta del Gerente). Corre cuando su ciudad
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
      `SELECT ${zonaRealSql('d', 'u')} AS zona_id,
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
        LIMIT 20`,
    )
    .bind(ficha.zona_id, usuarioId)
    .all<{ id: string; nombre: string; lider_id: string }>();
  let equipo = results.length === 1 ? results[0]! : null;
  let motivo = 'unico_gerente_de_su_ciudad';
  if (!equipo && results.length > 1) {
    const oficial = await gerenteOficialDe(db, ficha.zona_id);
    equipo = results.find((e) => e.lider_id === oficial) ?? null;
    motivo = 'gerente_oficial_de_su_ciudad';
  }
  if (!equipo) return null;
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
          motivo,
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

/** C-GERENTE-OFICIAL: la cuenta del Gerente oficial de una ciudad con varios Gerentes (null si no hay). */
export async function gerenteOficialDe(db: D1Database, zonaId: string): Promise<string | null> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(`gerente_oficial:${zonaId}`)
    .first<{ valor: string }>();
  return f?.valor || null;
}

/**
 * C-GERENTE-OFICIAL: marca a un Gerente activo como el oficial de su ciudad y pasa a su equipo a los
 * conductores de esa ciudad que están sin equipo y sin historia (nunca a quien entró con el código de
 * otro Gerente, lo asignaron o lo sacaron a mano). Devuelve cuántos pasaron.
 */
export async function marcarGerenteOficial(
  env: Env | null,
  db: D1Database,
  gerenteId: string,
  actorId: string,
): Promise<{ zonaId: string; usuarioId: string; movidos: number }> {
  const g = await db
    .prepare('SELECT usuario_id, zona_id FROM gerentes_zona WHERE id = ? AND fin_en IS NULL')
    .bind(gerenteId)
    .first<{ usuario_id: string; zona_id: string }>();
  if (!g) throw new ErrorDatos('Ese Gerente de Zona no está activo.', undefined, 404);
  const antes = await gerenteOficialDe(db, g.zona_id);
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      )
      .bind(`gerente_oficial:${g.zona_id}`, g.usuario_id),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        actorId,
        'gerente_oficial',
        `gerente:${gerenteId}`,
        JSON.stringify({ oficial: antes }),
        JSON.stringify({ oficial: g.usuario_id, zona: g.zona_id }),
      ),
  ]);
  const { results } = await db
    .prepare(
      `SELECT d.usuario_id FROM repartidores d
        WHERE d.usuario_id IN (${idsConductoresEnZonaSql('?1')}) AND NOT EXISTS (SELECT 1 FROM miembros_equipo m WHERE m.usuario_id = d.usuario_id)
        LIMIT 500`,
    )
    .bind(g.zona_id)
    .all<{ usuario_id: string }>();
  let movidos = 0;
  for (const r of results) if (await entrarAlUnicoGerente(env, db, r.usuario_id)) movidos++;
  return { zonaId: g.zona_id, usuarioId: g.usuario_id, movidos };
}
