import { FOTOS_POR_CARGA } from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { guardarFoto } from '../fotoLimpia';
import { ErrorDatos } from '../validar';
import { SQL_FLETE_EN_REVISION, SQL_FLETE_VIVO, abiertoEn, sqlSinBloqueo } from './comun';
import { MARCA_DE_SUBIDA } from './documentos';
import { type leerImagen, servirFoto } from './fotos';
import { sqlMismoLado } from './lados';

/**
 * C-CAMIONES-ASISTENTE (Richard, 27 dic 2026) — Venezuela, visible desde cualquier país. Las fotos de lo que
 * el cliente quiere llevar. Se suben al elegirlas, sin los datos de dónde se tomaron, y quedan sueltas
 * hasta que envía el pedido. Son privadas: las pide una sesión, y solo la del cliente o la de un conductor
 * que puede contestar esa carga (o que ya la contrató). Nunca quedan en una caché ni tienen enlace público.
 */
const SUELTAS_POR_CLIENTE = 10;
const DIAS = { suelta: 14, despues: 30 } as const;

type Fila = { id: string; cliente_id: string; carga_id: string | null; clave: string };

const noEsta = () => new ErrorDatos('Esa foto ya no está disponible.', undefined, 404);
const claveDe = (clienteId: string, id: string) => `camiones/${clienteId}/cargas/${id}`;

/** SQL: los nombres de las fotos de una carga, en JSON y en su orden. `g` es el alias de la carga. */
export const SQL_FOTOS_DE_CARGA = (g: string) =>
  `(SELECT json_group_array(id) FROM (SELECT fc.id FROM camiones_fotos_carga fc
      WHERE fc.carga_id = ${g}.id ORDER BY fc.creado_en, fc.rowid))`;

const foto = (db: D1Database, id: string) =>
  db.prepare('SELECT * FROM camiones_fotos_carga WHERE id = ?').bind(id).first<Fila>();

/** Guarda una foto suelta. Repetir la misma `subida` devuelve la que ya estaba. */
export async function subirFotoDeCarga(
  db: D1Database,
  clienteId: string,
  subida: string | undefined,
  imagen: Awaited<ReturnType<typeof leerImagen>>,
): Promise<{ id: string; nueva: boolean }> {
  if (!subida || !MARCA_DE_SUBIDA.test(subida))
    throw new ErrorDatos('No pudimos recibir esa foto. Vuelve a elegirla.', 'foto', 400);
  const laMisma = () =>
    db
      .prepare('SELECT id FROM camiones_fotos_carga WHERE cliente_id = ? AND subida = ?')
      .bind(clienteId, subida)
      .first<{ id: string }>();
  const antes = await laMisma();
  if (antes) return { id: antes.id, nueva: false };
  const id = nuevoId();
  const clave = claveDe(clienteId, id);
  await guardarFoto(imagen.bucket, clave, imagen.bytes, imagen.tipo);
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO camiones_fotos_carga (id, cliente_id, subida, clave)
       SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM camiones_fotos_carga
         WHERE cliente_id = ?2 AND carga_id IS NULL) < ${SUELTAS_POR_CLIENTE}`,
    )
    .bind(id, clienteId, subida, clave)
    .run();
  if (Number(r.meta.changes) > 0) return { id, nueva: true };
  await imagen.bucket.delete(clave);
  const otra = await laMisma();
  if (otra) return { id: otra.id, nueva: false };
  throw new ErrorDatos('Ya subiste varias fotos. Quita una para agregar otra.', 'foto', 409);
}

/** ¿Puede ese conductor ver esa carga? Las mismas puertas que su lista de cargas, o ya la contrató. */
async function laPuedeVer(db: D1Database, cargaId: string, conductorId: string): Promise<boolean> {
  const g = await db
    .prepare(
      `SELECT g.zona_id AS zona, EXISTS (SELECT 1 FROM camiones_acuerdos a WHERE a.carga_id = g.id
                AND a.conductor_id = ?2 AND a.estado = 'aceptado') AS contratado
         FROM camiones_cargas g WHERE g.id = ?1 AND (
           EXISTS (SELECT 1 FROM camiones_acuerdos a WHERE a.carga_id = g.id AND a.conductor_id = ?2
                     AND a.estado = 'aceptado')
           OR (g.estado = 'abierta' AND g.cliente_id != ?2 AND ${sqlSinBloqueo('g.cliente_id', '?2')}
               AND ${sqlMismoLado('g.zona_id', '?2')}
               AND EXISTS (SELECT 1 FROM kyc k WHERE k.usuario_id = ?2 AND k.estado = 'aprobado')
               AND EXISTS (SELECT 1 FROM vehiculos v WHERE v.conductor_id = ?2 AND v.estado = 'aprobado'
                             AND (g.camion_id IS NULL OR v.id = g.camion_id))
               AND (EXISTS (SELECT 1 FROM repartidores d WHERE d.usuario_id = ?2 AND d.zona_id = g.zona_id)
                 OR EXISTS (SELECT 1 FROM camiones_avisos s WHERE s.carga_id = g.id AND s.conductor_id = ?2)
                 OR EXISTS (SELECT 1 FROM camiones_respuestas r WHERE r.carga_id = g.id
                              AND r.conductor_id = ?2 AND r.estado = 'enviada'))))`,
    )
    .bind(cargaId, conductorId)
    .first<{ zona: string; contratado: number }>();
  return Boolean(g && (g.contratado || (await abiertoEn(db, g.zona, conductorId))));
}

export async function verFotoDeCarga(env: Env, db: D1Database, id: string, usuarioId: string) {
  const f = await foto(db, id);
  if (!f) throw noEsta();
  if (f.cliente_id !== usuarioId && !(f.carga_id && (await laPuedeVer(db, f.carga_id, usuarioId))))
    throw noEsta();
  return servirFoto(env, [f.clave], id, false);
}

/** Quita una foto suelta. La de una carga ya enviada se quita al guardar sus cambios. */
export async function quitarFotoSuelta(env: Env, db: D1Database, id: string, clienteId: string) {
  const f = await foto(db, id);
  if (!f || f.carga_id) return;
  if (f.cliente_id !== clienteId) throw noEsta();
  await borrar(env, db, [f]);
}

/** Primero el archivo: si el almacén falla, la fila queda y se puede borrar otra vez. */
async function borrar(env: Env, db: D1Database, filas: readonly Pick<Fila, 'id' | 'clave'>[]) {
  if (!filas.length || !env.BUCKET) return 0;
  await env.BUCKET.delete(filas.map((f) => f.clave));
  await db.batch(
    filas.map((f) => db.prepare('DELETE FROM camiones_fotos_carga WHERE id = ?').bind(f.id)),
  );
  return filas.length;
}

const fotosPorId = async (db: D1Database, ids: readonly string[]) =>
  (
    await db
      .prepare('SELECT * FROM camiones_fotos_carga WHERE id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(ids))
      .all<Fila>()
  ).results;

/** Antes de guardar la carga: son suyas y siguen ahí. */
export async function exigirSusFotos(
  db: D1Database,
  clienteId: string,
  ids: readonly string[] | null | undefined,
) {
  if (!ids?.length) return;
  const suyas = (await fotosPorId(db, ids)).filter((f) => f.cliente_id === clienteId);
  if (suyas.length !== new Set(ids).size)
    throw new ErrorDatos('Una de tus fotos ya no está. Quítala y vuelve a elegirla.', 'fotos', 409);
}

/**
 * Deja esa carga con esas fotos: las sueltas pasan a ser suyas, las de otra carga del cliente se copian
 * (publicar otra vez, o pedir otro camión con los mismos datos) y las que quitó se borran.
 */
export async function ponerFotos(
  env: Env,
  db: D1Database,
  clienteId: string,
  cargaId: string,
  ids: readonly string[],
) {
  const quiere = new Set(ids.slice(0, FOTOS_POR_CARGA));
  const suyas = (await fotosPorId(db, [...quiere])).filter((f) => f.cliente_id === clienteId);
  const sueltas = suyas.filter((f) => !f.carga_id);
  if (sueltas.length)
    await db.batch(
      sueltas.map((f) =>
        db
          .prepare('UPDATE camiones_fotos_carga SET carga_id = ? WHERE id = ? AND carga_id IS NULL')
          .bind(cargaId, f.id),
      ),
    );
  for (const f of suyas.filter((x) => x.carga_id && x.carga_id !== cargaId)) {
    const archivo = await env.BUCKET?.get(f.clave);
    if (!archivo || !env.BUCKET) continue;
    const id = nuevoId();
    const clave = claveDe(clienteId, id);
    await env.BUCKET.put(clave, await archivo.arrayBuffer(), {
      httpMetadata: { contentType: archivo.httpMetadata?.contentType ?? 'image/jpeg' },
    });
    await db
      .prepare(
        'INSERT INTO camiones_fotos_carga (id, cliente_id, carga_id, subida, clave) VALUES (?1, ?2, ?3, ?1, ?4)',
      )
      .bind(id, clienteId, cargaId, clave)
      .run();
    quiere.add(id);
  }
  const { results } = await db
    .prepare('SELECT * FROM camiones_fotos_carga WHERE carga_id = ?')
    .bind(cargaId)
    .all<Fila>();
  await borrar(
    env,
    db,
    results.filter((f) => !quiere.has(f.id)),
  );
}

/**
 * Se borran solas: las que nunca se enviaron, a los 14 días; las demás, a los 30, y nunca mientras el flete
 * siga vivo, el equipo lo esté revisando o lleve menos de 30 días entregado.
 */
export async function borrarFotosDeCargaViejas(env: Env, db: D1Database, ahora: Date) {
  if (!env.BUCKET) return 0;
  const { results } = await db
    .prepare(
      `SELECT fc.id, fc.clave FROM camiones_fotos_carga fc
        WHERE (fc.carga_id IS NULL AND datetime(fc.creado_en) < datetime(?1, '-${DIAS.suelta} days'))
           OR (fc.carga_id IS NOT NULL AND datetime(fc.creado_en) < datetime(?1, '-${DIAS.despues} days')
               AND NOT EXISTS (SELECT 1 FROM camiones_acuerdos a WHERE a.carga_id = fc.carga_id
                     AND (${SQL_FLETE_VIVO} OR ${SQL_FLETE_EN_REVISION}
                       OR datetime(a.entregado_en) >= datetime(?1, '-${DIAS.despues} days'))))
        LIMIT 100`,
    )
    .bind(ahora.toISOString())
    .all<Pick<Fila, 'id' | 'clave'>>();
  return borrar(env, db, results);
}
