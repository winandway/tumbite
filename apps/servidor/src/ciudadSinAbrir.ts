import type { Env } from './env';
import { type Candidato, avisarCiudadAbierta } from './lugarEspera';
import { SQL_CUENTA_INTERNA } from './whatsappFalta';

/**
 * C-CIUDAD-SIN-ABRIR (13 dic 2026, pedido de Richard por Gerencia: un conductor que se registra donde
 * todavía no operamos no puede quedar con un «le falta un paso» mudo) — todos los países.
 *
 * Una ciudad con zona pero sin NINGÚN servicio abierto para conductores (así nace una ciudad: solo
 * Comida, y sin comercios todavía) es, para el conductor, una ciudad que aún no abre. `queTeFalta` lo
 * marca «en espera de su ciudad», igual que a quien vive donde no hay zona (C-REGISTRO-TODO-EL-PAIS):
 * Driver le dice que su cuenta queda lista y que le avisamos apenas abramos, y nadie le inventa un paso
 * del equipo. El día que el equipo abre el primer servicio de viajes o de envíos en esa ciudad, el
 * conductor pasa solo a poder trabajar y Camila le avisa a cada uno (una vez, en ese momento).
 */

/** La zona no tiene abierto ningún servicio que no sea Comida (Comida sola no da trabajo sin comercios). */
export const SQL_SOLO_COMIDA_O_NADA = (zonaSql: string) =>
  `NOT EXISTS (SELECT 1 FROM servicios_zona sz_abierto
                WHERE sz_abierto.zona_id = ${zonaSql} AND sz_abierto.estado = 'disponible'
                  AND sz_abierto.servicio_id != 'comida')`;

/** Tope de avisos por apertura (lo que sobre se entera al abrir Driver: su inicio ya cambia solo). */
export const TOPE_AVISOS_APERTURA = 500;

/**
 * Se llama al cambiar un servicio en una zona. Avisa solo cuando ESTE cambio abre la ciudad para los
 * conductores: antes no había nada abierto fuera de Comida y ahora se abre un servicio que no es Comida.
 */
export async function avisarSiAbreLaCiudad(
  env: Env,
  db: D1Database,
  d: {
    zonaId: string;
    servicioId: string;
    antes: string | null;
    despues: string;
    otrosAbiertos: boolean;
  },
): Promise<{ avisados: number }> {
  // C-AMBULANCIA: abrir Ambulancia no abre la ciudad para repartir.
  if (
    d.servicioId === 'comida' ||
    d.servicioId === 'ambulancia' ||
    // C-CAMIONES-CLASIFICADOS: abrir Camiones tampoco abre la ciudad para los conductores en espera.
    d.servicioId === 'camiones' ||
    d.despues !== 'disponible' ||
    d.antes === 'disponible'
  )
    return { avisados: 0 };
  if (d.otrosAbiertos) return { avisados: 0 };
  const z = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE id = ?')
    .bind(d.zonaId)
    .first<{ id: string; nombre: string; pais: string }>();
  if (!z) return { avisados: 0 };
  const { results } = await db
    .prepare(
      `SELECT u.id, u.rol, u.nombre, u.idioma, u.correo, '' AS lugar_pais, 0 AS lugar_lat, 0 AS lugar_lng
         FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id
        WHERE r.zona_id = ? AND u.activo = 1 AND u.rol = 'repartidor' AND NOT ${SQL_CUENTA_INTERNA('u')}
        ORDER BY u.creado_en LIMIT ${TOPE_AVISOS_APERTURA}`,
    )
    .bind(z.id)
    .all<Candidato>();
  if (results.length) await avisarCiudadAbierta(env, db, z, results);
  return { avisados: results.length };
}
