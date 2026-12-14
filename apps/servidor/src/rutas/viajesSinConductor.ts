import { Hono } from 'hono';
import { accesoDe, filtroAlcance } from '../accesoInterno';
import { type Motivo, medirBusqueda, motivoDe } from '../asistenteBusqueda';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';

/**
 * C-ASISTENTE-BUSQUEDA · «Viajes sin conductor ahora» (14 dic 2026, Richard por Gerencia) — todos los
 * países. En «En vivo», el Gerente de Zona (y el equipo) ve cada viaje que lleva buscando conductor
 * con su MOTIVO, el mismo que usa el asistente del pasajero: «no hay carros conectados», «el único
 * carro conectado lo rechazó», «los carros conectados están ocupados». Con cuántos aprobados de ese
 * tipo hay desconectados en la ciudad y a cuántos ya se les avisó. Solo lee; respeta las ciudades de
 * cada persona del equipo (alcance).
 */
export const viajesSinConductor = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Desde cuántos segundos buscando aparece un viaje en la lista. */
export const SEGUNDOS_PARA_LISTAR = 30;
/** Como mucho, los viajes que se miden por consulta (los que más llevan esperando primero). */
const MAXIMO = 25;

export type ViajeSinConductor = {
  id: string;
  zonaId: string;
  zona: string;
  servicio: string;
  segundos: number;
  motivo: Motivo;
  conectados: number;
  libres: number;
  rechazaron: number;
  ignoraron: number;
  kmCercano: number | null;
  /** Aprobados de ese servicio en la ciudad que están desconectados. */
  desconectados: number;
  /** A cuántos desconectados ya se les avisó por este viaje. */
  avisados: number;
  /** El otro servicio cerca (para saber qué se le ofreció al pasajero). */
  otroCerca: string | null;
  /** Lo que le dijo el asistente al pasajero (el último mensaje). */
  mensaje: string | null;
};

viajesSinConductor.get('/admin/viajes-sin-conductor', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const al = filtroAlcance(accesoDe(c), { zona: 'o.zona_id' });
  const { results } = await db
    .prepare(
      `SELECT o.id, o.zona_id, z.nombre AS zona, o.servicio_id,
              CAST((julianday('now') - julianday(COALESCE((SELECT MAX(e.creado_en) FROM eventos_operacion e
                     WHERE e.operacion_id = o.id AND e.estado_nuevo = 'buscando'), o.creado_en))) * 86400 AS INTEGER) AS segundos,
              (SELECT COUNT(*) FROM llamados_cliente_cerca l WHERE l.operacion_id = o.id) AS avisados,
              (SELECT a.mensaje FROM asistente_busqueda a WHERE a.operacion_id = o.id) AS mensaje
         FROM operaciones o JOIN zonas z ON z.id = o.zona_id
        WHERE o.estado_general = 'buscando' AND o.tipo_operacion IN ('viaje_pasajero', 'envio_paquete')${al.sql}
        ORDER BY o.creado_en
        LIMIT ${MAXIMO}`,
    )
    .bind(...al.valores)
    .all<{
      id: string;
      zona_id: string;
      zona: string;
      servicio_id: string;
      segundos: number;
      avisados: number;
      mensaje: string | null;
    }>();
  const largos = results.filter((r) => Number(r.segundos) >= SEGUNDOS_PARA_LISTAR);
  // Aprobados desconectados por ciudad y servicio: UNA consulta agrupada para todos los viajes.
  const pares = [...new Set(largos.map((r) => `${r.zona_id}|${r.servicio_id}`))];
  const desconectados = new Map<string, number>();
  if (pares.length) {
    const zonas = [...new Set(largos.map((r) => r.zona_id))];
    const { results: filas } = await db
      .prepare(
        `SELECT d.zona_id, h.servicio_id, COUNT(DISTINCT d.usuario_id) AS n
           FROM repartidores d
           JOIN habilitaciones h ON h.conductor_id = d.usuario_id AND h.estado = 'aprobada'
          WHERE d.conectado = 0 AND d.zona_id IN (${zonas.map(() => '?').join(', ')})
          GROUP BY d.zona_id, h.servicio_id`,
      )
      .bind(...zonas)
      .all<{ zona_id: string; servicio_id: string; n: number }>();
    for (const f of filas) desconectados.set(`${f.zona_id}|${f.servicio_id}`, Number(f.n));
  }
  const viajes: ViajeSinConductor[] = [];
  for (const r of largos) {
    const m = await medirBusqueda(db, r.id);
    if (!m) continue;
    viajes.push({
      id: r.id,
      zonaId: r.zona_id,
      zona: r.zona,
      servicio: r.servicio_id,
      segundos: m.segundos,
      motivo: motivoDe(m),
      conectados: m.conectados,
      libres: m.libres,
      rechazaron: m.rechazaron,
      ignoraron: m.ignoraron,
      kmCercano: m.kmCercano == null ? null : Math.round(m.kmCercano * 10) / 10,
      desconectados: desconectados.get(`${r.zona_id}|${r.servicio_id}`) ?? 0,
      avisados: Number(r.avisados ?? 0),
      otroCerca: m.otro?.servicio ?? null,
      mensaje: r.mensaje,
    });
  }
  return c.json({ viajes });
});
