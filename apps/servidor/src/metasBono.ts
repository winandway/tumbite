import { sqlSonPareja, sqlSusParejas } from './ciudadesVecinas';
import { SIN_COBRO_RETENIDO } from './cobroRetenido';
import { escribirEnLibro } from './internacional/libro';
import { z } from 'zod';
import { formatearMonto } from '@tumbite/compartido';
import { avisarPorWhatsapp, primerNombre } from './avisosWhatsapp';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { paisDeZona } from './internacional/paises';
import { notificar } from './notificaciones';
import { ErrorDatos } from './validar';
import { AVISO } from './whatsappPlantillasAvisos';

/**
 * 0.5b-3 (30 nov 2026, roadmap de Richard) — todos los países. Bonos por meta, como los «Desafíos» de
 * DoorDash y las «Misiones» de Uber: el equipo arma la meta desde el panel (ciudad, servicios, cuántos
 * viajes o entregas, desde y hasta cuándo, el bono, el presupuesto total y el tope de ganadores); el
 * conductor ve su avance en Driver y, al cumplirla, el bono entra SOLO a su saldo prepago, con aviso en
 * la app y por WhatsApp.
 *
 * El candado del dinero (como `darPremio` de los referidos): el premio se crea con UNA sentencia que
 * exige que la meta siga activa y vigente, que el conductor llegue al objetivo, que quepa en el
 * presupuesto (lo ya dado se cuenta de los premios, no de un contador aparte) y que no pase el tope de
 * ganadores; uno por conductor y meta (clave primaria). Su asiento en el libro va en el mismo lote, con
 * referencia única. Nada se paga dos veces aunque se crucen dos vueltas del reloj.
 *
 * C-CIUDADES-VECINAS (27 dic 2026, Richard: «Solo los de su ciudad»). Entre dos ciudades con pareja
 * guardada, cada quien cobra las metas de la ciudad donde está REGISTRADO (la de su cuenta: la de la
 * ficha se mueve con el GPS), sus viajes en la vecina le cuentan para ellas, y un viaje que ya entró en
 * un bono cobrado de una no vuelve a contar en la otra. Sin pareja guardada, todo sigue como antes.
 */

export const TOPES_METAS = {
  /** Bono máximo por conductor y meta (en centavos de la moneda de la ciudad). */
  bonoMaximo: 10_000,
  /** Presupuesto máximo de una meta. */
  presupuestoMaximo: 500_000,
  /** Días que puede durar una meta. */
  diasMaximos: 31,
};

export const SERVICIOS_META = [
  'moto',
  'carro',
  'envios',
  'carga',
  'motocarga',
  'motocarro',
  'comida',
] as const;

export const esquemaMeta = z
  .object({
    nombre: z.string().trim().min(3).max(80),
    zonaId: z.string().min(1).max(64),
    servicios: z.array(z.enum(SERVICIOS_META)).min(1).max(SERVICIOS_META.length),
    objetivo: z.number().int().min(1).max(500),
    bono: z.number().int().min(1).max(TOPES_METAS.bonoMaximo),
    presupuesto: z.number().int().min(1).max(TOPES_METAS.presupuestoMaximo),
    topeGanadores: z.number().int().min(1).max(10_000).nullable(),
    inicio: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/),
    fin: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/),
  })
  .refine((m) => m.fin > m.inicio, { message: 'La meta termina antes de empezar.', path: ['fin'] })
  .refine(
    (m) =>
      Date.parse(`${m.fin.replace(' ', 'T')}Z`) - Date.parse(`${m.inicio.replace(' ', 'T')}Z`) <=
      TOPES_METAS.diasMaximos * 86_400_000,
    { message: 'Una meta dura como mucho 31 días.', path: ['fin'] },
  )
  .refine((m) => m.bono <= m.presupuesto, {
    message: 'El bono no puede ser mayor que el presupuesto.',
    path: ['bono'],
  });
export type NuevaMeta = z.infer<typeof esquemaMeta>;

/** La ciudad donde está registrado el conductor `c` (la de su cuenta; sin ella, la de su ficha). */
const registrado = (c: string) =>
  `(SELECT COALESCE(u.zona_id, r.zona_id) FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ${c})`;

/** El viaje de `c` en `zona` cuenta para la meta `m`: es de esa ciudad o, si `c` está registrado en la de la meta, de su pareja. */
const cuentaPara = (m: string, zona: string, c: string) =>
  `(${zona} = ${m}.zona_id OR (${sqlSonPareja(`${m}.zona_id`, zona)} AND ${registrado(c)} = ${m}.zona_id))`;

/** La meta `m` le toca a `c`: no es la de una ciudad que comparte conductores con la suya. */
const leToca = (m: string, c: string) => `NOT ${sqlSonPareja(`${m}.zona_id`, registrado(c))}`;

/** Los viajes y entregas de `c` hechos en la MISMA ciudad de la meta `m`, hasta `hasta`. */
const enLaCiudadDe = (m: string, c: string, hasta: string) => `((
  SELECT COUNT(*) FROM operaciones eo
   WHERE eo.conductor_id = ${c} AND eo.zona_id = ${m}.zona_id AND eo.estado_general = 'terminada'
     AND eo.actualizado_en >= ${m}.inicio AND eo.actualizado_en < ${m}.fin AND eo.actualizado_en <= ${hasta}
     AND EXISTS (SELECT 1 FROM json_each(${m}.servicios_json) es WHERE es.value = eo.servicio_id)
     AND ${SIN_COBRO_RETENIDO('eo.id')}
) + (
  SELECT COUNT(*) FROM pedidos ep JOIN restaurantes er ON er.id = ep.restaurante_id
   WHERE ep.repartidor_id = ${c} AND er.zona_id = ${m}.zona_id AND ep.estado = 'entregado'
     AND ep.entregado_en >= ${m}.inicio AND ep.entregado_en < ${m}.fin AND ep.entregado_en <= ${hasta}
     AND EXISTS (SELECT 1 FROM json_each(${m}.servicios_json) es WHERE es.value = 'comida')
))`;

/**
 * Ese viaje ya se usó en un bono que `c` cobró en OTRA ciudad: no se cobra dos veces, aunque después
 * cambie de ciudad registrada (por eso no mira la de ahora). Se usó si se hizo en la ciudad de ese bono o
 * si los viajes hechos en ella no le alcanzaban y necesitó los de la pareja. Empieza por las parejas de la
 * ciudad del viaje (CROSS JOIN fija el orden): sin ninguna, no lee metas ni premios. Con ella, entra por el índice de
 * vigentes: las metas que ya habían terminado antes del viaje no se leen.
 */
const yaCobrado = (m: string, c: string, zona: string, servicio: string, en: string) =>
  `EXISTS (SELECT 1 FROM ${sqlSusParejas(zona)} pz CROSS JOIN metas_bono ym CROSS JOIN metas_bono_premios yp
            WHERE ym.activa IN (0, 1) AND ym.fin > ${en} AND ym.zona_id IN (pz.zona, ${zona}) AND ym.zona_id <> ${m}.zona_id
              AND yp.meta_id = ym.id AND yp.conductor_id = ${c}
              AND ${en} >= ym.inicio AND ${en} <= yp.creado_en
              AND EXISTS (SELECT 1 FROM json_each(ym.servicios_json) ys WHERE ys.value = ${servicio})
              AND (ym.zona_id = ${zona} OR ${enLaCiudadDe('ym', c, 'yp.creado_en')} < ym.objetivo))`;

/**
 * Cuántos viajes o entregas TERMINADOS lleva cada conductor dentro de la meta (SQL reutilizable). Un viaje
 * con el cobro en revisión o rechazado no cuenta; aprobado, cuenta con la hora en que terminó.
 */
const SQL_AVANCE = `(
  SELECT COUNT(*) FROM operaciones o
   WHERE o.conductor_id = ?C AND ${cuentaPara('m', 'o.zona_id', '?C')} AND o.estado_general = 'terminada'
     AND o.actualizado_en >= m.inicio AND o.actualizado_en < m.fin
     AND EXISTS (SELECT 1 FROM json_each(m.servicios_json) s WHERE s.value = o.servicio_id)
     AND ${SIN_COBRO_RETENIDO('o.id')}
     AND NOT ${yaCobrado('m', '?C', 'o.zona_id', 'o.servicio_id', 'o.actualizado_en')}
) + (
  SELECT COUNT(*) FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
   WHERE p.repartidor_id = ?C AND ${cuentaPara('m', 'r.zona_id', '?C')} AND p.estado = 'entregado'
     AND p.entregado_en >= m.inicio AND p.entregado_en < m.fin
     AND EXISTS (SELECT 1 FROM json_each(m.servicios_json) s WHERE s.value = 'comida')
     AND NOT ${yaCobrado('m', '?C', 'r.zona_id', "'comida'", 'p.entregado_en')}
)`;
const avance = (col: string) => SQL_AVANCE.replace(/\?C/g, col);

export async function crearMeta(db: D1Database, d: NuevaMeta, autorId: string) {
  const zona = await db.prepare('SELECT id FROM zonas WHERE id = ?').bind(d.zonaId).first();
  if (!zona) throw new ErrorDatos('Esa ciudad no existe.', 'zonaId', 422);
  const { moneda } = await paisDeZona(db, d.zonaId);
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO metas_bono (id, nombre, zona_id, servicios_json, objetivo, bono, moneda, presupuesto, tope_ganadores, inicio, fin, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      d.nombre,
      d.zonaId,
      JSON.stringify([...new Set(d.servicios)]),
      d.objetivo,
      d.bono,
      moneda,
      d.presupuesto,
      d.topeGanadores,
      d.inicio,
      d.fin,
      autorId,
    )
    .run();
  return id;
}

/** Las metas para el panel, con lo ya dado y los ganadores. */
export async function listarMetas(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT m.*, z.nombre AS ciudad,
         (SELECT COALESCE(SUM(p.monto), 0) FROM metas_bono_premios p WHERE p.meta_id = m.id) AS dado,
         (SELECT COUNT(*) FROM metas_bono_premios p WHERE p.meta_id = m.id) AS ganadores
         FROM metas_bono m LEFT JOIN zonas z ON z.id = m.zona_id
        ORDER BY m.activa DESC, m.inicio DESC LIMIT 200`,
    )
    .all<Record<string, unknown>>();
  return results.map((m) => ({
    id: String(m.id),
    nombre: String(m.nombre),
    zonaId: String(m.zona_id),
    ciudad: String(m.ciudad ?? m.zona_id),
    servicios: JSON.parse(String(m.servicios_json)) as string[],
    objetivo: Number(m.objetivo),
    bono: Number(m.bono),
    moneda: String(m.moneda),
    presupuesto: Number(m.presupuesto),
    topeGanadores: m.tope_ganadores == null ? null : Number(m.tope_ganadores),
    inicio: String(m.inicio),
    fin: String(m.fin),
    activa: Number(m.activa) === 1,
    dado: Number(m.dado),
    ganadores: Number(m.ganadores),
  }));
}

/** El equipo pausa o reanuda una meta (lo ya pagado no se toca). */
export async function activarMeta(db: D1Database, id: string, activa: boolean) {
  const r = await db
    .prepare('UPDATE metas_bono SET activa = ? WHERE id = ?')
    .bind(activa ? 1 : 0, id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa meta ya no existe.', undefined, 404);
}

/** Lo que ve el conductor: las metas vigentes de su ciudad, con su avance y si ya cobró. */
export async function misMetas(db: D1Database, conductorId: string) {
  const { results } = await db
    .prepare(
      `SELECT m.id, m.nombre, m.servicios_json, m.objetivo, m.bono, m.moneda, m.fin,
              ${avance('?1')} AS hechos,
              EXISTS (SELECT 1 FROM metas_bono_premios p WHERE p.meta_id = m.id AND p.conductor_id = ?1) AS cobrado,
              (SELECT COALESCE(SUM(p.monto), 0) FROM metas_bono_premios p WHERE p.meta_id = m.id) + m.bono > m.presupuesto
                OR (m.tope_ganadores IS NOT NULL AND (SELECT COUNT(*) FROM metas_bono_premios p WHERE p.meta_id = m.id) >= m.tope_ganadores) AS agotada
         FROM metas_bono m
        WHERE m.activa = 1 AND m.inicio <= datetime('now') AND m.fin > datetime('now')
          AND m.zona_id = (SELECT CASE WHEN ${sqlSonPareja('r.zona_id', 'u.zona_id')} THEN u.zona_id ELSE COALESCE(r.zona_id, u.zona_id) END
                             FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?1)
        ORDER BY m.fin LIMIT 20`,
    )
    .bind(conductorId)
    .all<Record<string, unknown>>();
  return results.map((m) => ({
    id: String(m.id),
    nombre: String(m.nombre),
    servicios: JSON.parse(String(m.servicios_json)) as string[],
    objetivo: Number(m.objetivo),
    hechos: Math.min(Number(m.hechos), Number(m.objetivo)),
    bono: Number(m.bono),
    moneda: String(m.moneda),
    fin: String(m.fin),
    cobrado: Number(m.cobrado) === 1,
    // Sin presupuesto o sin cupo: se dice, nunca se promete un bono que ya no hay.
    agotada: Number(m.cobrado) !== 1 && Number(m.agotada) === 1,
  }));
}

/**
 * Paga los bonos de quien cumplió (tarea del reloj, y también al terminar un viaje). Devuelve cuántos
 * pagó. Solo lee mientras nadie cumpla una meta nueva.
 */
export async function pagarMetas(env: Env | undefined, db: D1Database, soloConductor?: string) {
  const { results } = await db
    .prepare(
      `SELECT id, nombre, zona_id, objetivo, bono, moneda FROM metas_bono
        WHERE activa = 1 AND inicio <= datetime('now') AND fin > datetime('now', '-1 hour') LIMIT 50`,
    )
    .all<MetaPorPagar>();
  return pagarEstasMetas(env, db, results, soloConductor);
}

type MetaPorPagar = {
  id: string;
  nombre: string;
  zona_id: string;
  objetivo: number;
  bono: number;
  moneda: string;
};

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026) — el equipo aprobó tarde el cobro de un viaje: paga las
 * metas donde cae ese viaje (por la fecha del viaje), aunque ya hayan cerrado. Mismo candado del dinero:
 * activa, cumplida, con presupuesto y cupo, un bono por meta y conductor. Si cumplió y ya no hay
 * presupuesto o cupo, queda UNA alerta para el equipo.
 */
export async function pagarMetasDelViaje(
  env: Env | undefined,
  db: D1Database,
  operacionId: string,
): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT m.id, m.nombre, m.zona_id, m.objetivo, m.bono, m.moneda, m.fin, o.conductor_id
         FROM operaciones o JOIN metas_bono m ON ${SQL_META_DEL_VIAJE}
        WHERE o.id = ? AND ${SIN_COBRO_RETENIDO('o.id')} LIMIT 50`,
    )
    .bind(operacionId)
    .all<MetaPorPagar & { fin: string; conductor_id: string }>();
  let pagados = 0;
  for (const m of results) {
    pagados += await pagarEstasMetas(env, db, [m], m.conductor_id);
    await db
      .prepare(
        `INSERT INTO alertas_regalo (id, tipo, operacion_id, conductor_id, detalle)
         SELECT ?1, 'bono_meta_sin_presupuesto', ?2, ?3, ?4 FROM metas_bono m
          WHERE m.id = ?5 AND ${avance('?3')} >= m.objetivo
            AND NOT EXISTS (SELECT 1 FROM metas_bono_premios p WHERE p.meta_id = m.id AND p.conductor_id = ?3)
            AND NOT EXISTS (SELECT 1 FROM alertas_regalo a WHERE a.conductor_id = ?3
                              AND a.tipo = 'bono_meta_sin_presupuesto' AND a.detalle = ?4)`,
      )
      .bind(
        nuevoId(),
        operacionId,
        m.conductor_id,
        `Cumplió la meta «${m.nombre}» (cierre: ${m.fin} UTC) con un viaje cuyo cobro aprobó el equipo, y no se le pagó el bono de ${formatearMonto(m.bono, m.moneda, 'es')}: la meta no tiene presupuesto o cupo.`,
        m.id,
      )
      .run();
  }
  return pagados;
}

/** Las metas `m` en las que cae el viaje `o` y que su conductor todavía no cobró. */
export const SQL_META_DEL_VIAJE = `m.activa = 1 AND ${cuentaPara('m', 'o.zona_id', 'o.conductor_id')} AND o.estado_general = 'terminada'
  AND o.actualizado_en >= m.inicio AND o.actualizado_en < m.fin
  AND EXISTS (SELECT 1 FROM json_each(m.servicios_json) s WHERE s.value = o.servicio_id)
  AND NOT EXISTS (SELECT 1 FROM metas_bono_premios mp WHERE mp.meta_id = m.id AND mp.conductor_id = o.conductor_id)
  AND ${leToca('m', 'o.conductor_id')}`;

async function pagarEstasMetas(
  env: Env | undefined,
  db: D1Database,
  metas: MetaPorPagar[],
  soloConductor?: string,
) {
  let pagados = 0;
  for (const m of metas) {
    const { pais } = await paisDeZona(db, m.zona_id);
    // Quién cumplió y todavía no cobró (una lectura por meta).
    const { results: ganan } = await db
      .prepare(
        `SELECT c.id, u.nombre FROM (
           SELECT DISTINCT o.conductor_id AS id FROM operaciones o
            WHERE o.zona_id IN (SELECT ?2 UNION ALL SELECT zona FROM ${sqlSusParejas('?2')}) AND o.estado_general = 'terminada' AND o.conductor_id IS NOT NULL
              AND o.actualizado_en >= (SELECT inicio FROM metas_bono WHERE id = ?1)
           UNION
           SELECT DISTINCT p.repartidor_id FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
            WHERE r.zona_id IN (SELECT ?2 UNION ALL SELECT zona FROM ${sqlSusParejas('?2')}) AND p.estado = 'entregado' AND p.repartidor_id IS NOT NULL
              AND p.entregado_en >= (SELECT inicio FROM metas_bono WHERE id = ?1)
         ) c JOIN usuarios u ON u.id = c.id JOIN metas_bono m ON m.id = ?1
         WHERE (?3 IS NULL OR c.id = ?3)
           AND NOT EXISTS (SELECT 1 FROM metas_bono_premios p WHERE p.meta_id = ?1 AND p.conductor_id = c.id)
           AND ${leToca('m', 'c.id')}
           AND ${avance('c.id')} >= m.objetivo
         LIMIT 100`,
      )
      .bind(m.id, m.zona_id, soloConductor ?? null)
      .all<{ id: string; nombre: string }>();
    for (const g of ganan) {
      const referencia = `bono-meta:${m.id}:${g.id}`;
      const [premio] = await db.batch([
        // El candado: activa, vigente (o recién terminada), cumplida, dentro del presupuesto y del cupo.
        db
          .prepare(
            `INSERT OR IGNORE INTO metas_bono_premios (meta_id, conductor_id, monto)
             SELECT m.id, ?2, m.bono FROM metas_bono m
              WHERE m.id = ?1 AND m.activa = 1 AND ${leToca('m', '?2')}
                AND ${avance('?2')} >= m.objetivo
                AND (SELECT COALESCE(SUM(p.monto), 0) FROM metas_bono_premios p WHERE p.meta_id = m.id) + m.bono <= m.presupuesto
                AND (m.tope_ganadores IS NULL OR (SELECT COUNT(*) FROM metas_bono_premios p WHERE p.meta_id = m.id) < m.tope_ganadores)`,
          )
          .bind(m.id, g.id),
        escribirEnLibro(
          db,
          `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
             SELECT ?1, ?2, 'prepago', ?3, ?4, p.monto, 'bono_meta', ?5
               FROM metas_bono_premios p WHERE p.meta_id = ?6 AND p.conductor_id = ?2`,
        ).bind(nuevoId(), g.id, pais, m.moneda, referencia, m.id),
      ]);
      if (!premio?.meta.changes) continue;
      pagados++;
      if (!env) continue;
      await notificar(env, db, { id: g.id, app: 'repartidor' }, (i) => ({
        titulo: i === 'en' ? 'You reached your goal' : 'Cumpliste tu meta',
        cuerpo:
          i === 'en'
            ? `«${m.nombre}»: your ${formatearMonto(m.bono, m.moneda, 'en')} bonus was added to your balance.`
            : `«${m.nombre}»: tu bono de ${formatearMonto(m.bono, m.moneda, 'es')} ya está en tu saldo.`,
        datos: { tipo: 'bono_meta' },
        canal: 'dinero',
      })).catch((e: unknown) => console.error('metas: aviso en la app', String(e)));
      await avisarPorWhatsapp(env, db, {
        usuarioId: g.id,
        aviso: AVISO.bonoMeta,
        evento: referencia,
        zonaId: m.zona_id,
        valores: (i) => [
          primerNombre(g.nombre),
          `«${m.nombre}»`,
          formatearMonto(m.bono, m.moneda, i),
        ],
      });
    }
  }
  return pagados;
}
