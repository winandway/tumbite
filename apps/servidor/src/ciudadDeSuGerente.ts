import { entrarAlUnicoGerente, gerenteOficialDe } from './equipoAutomatico';
import { resolverCodigo } from './programaReferidos';

/**
 * C-GERENTE-POR-CIUDAD (11 dic 2026, orden de Richard: «el código ahora va a ser la ciudad») — todos los
 * países. La ciudad de la persona decide su Gerente de Zona: el conductor entra a su equipo, el cliente
 * queda anotado bajo él y el comercio, entre sus comercios. Ya no hay código de Gerente: un enlace o un
 * código viejo no rompe ni pide nada. Una ciudad sin Gerente deja a la gente sin dueño hasta que se
 * nombre uno. Nunca se recalcula dinero ya liquidado ni se mueve a quien ya tiene equipo.
 */

/** El Gerente de la ciudad: el único activo o, si hay varios, el oficial (C-GERENTE-OFICIAL). */
export async function gerenteDeLaZona(
  db: D1Database,
  zonaId: string | null | undefined,
): Promise<{ usuarioId: string; equipoId: string } | null> {
  if (!zonaId) return null;
  const { results } = await db
    .prepare(
      `SELECT g.usuario_id, g.equipo_id FROM gerentes_zona g
         JOIN equipos e ON e.id = g.equipo_id AND e.activo = 1
        WHERE g.zona_id = ? AND g.fin_en IS NULL LIMIT 20`,
    )
    .bind(zonaId)
    .all<{ usuario_id: string; equipo_id: string }>();
  let elegido = results.length === 1 ? results[0] : undefined;
  if (!elegido && results.length > 1) {
    const oficial = await gerenteOficialDe(db, zonaId);
    elegido = results.find((r) => r.usuario_id === oficial);
  }
  return elegido ? { usuarioId: elegido.usuario_id, equipoId: elegido.equipo_id } : null;
}

/** Las cuentas nuestras o de prueba nunca se reparten solas. */
const NO_INTERNA = `u.es_prueba = 0 AND lower(u.correo) NOT LIKE '%@windoce.com'
          AND lower(u.nombre) NOT LIKE '%soporte%'`;

/** El comercio queda con el Gerente de su ciudad, si no está ya en un equipo. */
export async function anotarComercioDeGerente(
  db: D1Database,
  comercioId: string,
  zonaId: string | null | undefined,
): Promise<boolean> {
  const g = await gerenteDeLaZona(db, zonaId);
  if (!g) return false;
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO comercios_equipo (usuario_id, equipo_id, origen)
       SELECT u.id, ?2, 'equipo' FROM usuarios u
        WHERE u.id = ?1 AND u.rol = 'restaurante' AND u.activo = 1 AND u.id <> ?3 AND ${NO_INTERNA}`,
    )
    .bind(comercioId, g.equipoId, g.usuarioId)
    .run();
  return Boolean(r.meta.changes);
}

/**
 * ¿El código escrito es el del equipo de un Gerente de Zona? Esos ya no existen para la persona: se
 * ignoran y decide la ciudad.
 */
export async function esCodigoDeGerente(db: D1Database, escrito: string): Promise<boolean> {
  const c = await resolverCodigo(db, escrito);
  if (!c?.equipoId) return false;
  const g = await db
    .prepare('SELECT 1 AS si FROM gerentes_zona WHERE equipo_id = ? LIMIT 1')
    .bind(c.equipoId)
    .first();
  return Boolean(g);
}

/** Tope de conductores por pasada: la que quede entra al conectarse (`alSaberseLaCiudad`). */
const TOPE_CONDUCTORES = 500;

/** Reparte a los que ya estaban en una ciudad con Gerente. Solo escribe lo que falta. */
export async function repartirCiudad(db: D1Database, zonaId: string): Promise<void> {
  const g = await gerenteDeLaZona(db, zonaId);
  if (!g) return;
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO clientes_de_gerente (cliente_id, gerente_id, zona_id)
         SELECT u.id, ?2, ?1 FROM usuarios u
          WHERE u.zona_id = ?1 AND u.rol = 'cliente' AND u.activo = 1 AND u.id <> ?2 AND ${NO_INTERNA}`,
      )
      .bind(zonaId, g.usuarioId),
    db
      .prepare(
        `INSERT OR IGNORE INTO comercios_equipo (usuario_id, equipo_id, origen)
         SELECT u.id, ?2, 'equipo' FROM usuarios u
          WHERE (u.zona_id = ?1
                 OR EXISTS (SELECT 1 FROM restaurantes r WHERE r.dueno_id = u.id AND r.zona_id = ?1))
            AND u.rol = 'restaurante' AND u.activo = 1 AND u.id <> ?3
            AND ${NO_INTERNA}`,
      )
      .bind(zonaId, g.equipoId, g.usuarioId),
  ]);
  const { results } = await db
    .prepare(
      `SELECT u.id AS usuario_id FROM usuarios u LEFT JOIN repartidores d ON d.usuario_id = u.id
        WHERE u.rol = 'repartidor' AND u.activo = 1 AND COALESCE(d.zona_id, u.zona_id) = ?
          AND NOT EXISTS (SELECT 1 FROM miembros_equipo m WHERE m.usuario_id = u.id)
        LIMIT ${TOPE_CONDUCTORES}`,
    )
    .bind(zonaId)
    .all<{ usuario_id: string }>();
  // Sin avisos (env null): repartir a los de antes no debe llenar la campana del Gerente.
  for (const r of results) await entrarAlUnicoGerente(null, db, r.usuario_id);
}

const MARCA = 'reparto_por_ciudad_hecho';

/** La pasada de una sola vez para las ciudades que ya tenían Gerente cuando llegó la regla. */
export async function repartirPorCiudadUnaVez(db: D1Database): Promise<void> {
  if (await db.prepare('SELECT 1 FROM config WHERE clave = ?').bind(MARCA).first()) return;
  const { results } = await db
    .prepare('SELECT DISTINCT zona_id FROM gerentes_zona WHERE fin_en IS NULL LIMIT 200')
    .all<{ zona_id: string }>();
  for (const z of results) await repartirCiudad(db, z.zona_id);
  await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, datetime('now'))")
    .bind(MARCA)
    .run();
}
