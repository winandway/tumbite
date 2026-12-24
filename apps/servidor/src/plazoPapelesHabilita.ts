import { sqlAptos } from './aprobadosNoElegibles';
import { esServicioAlMomento, estadoDelConductor } from './rutas/servicios';
import { carroceriaSirve } from './vehiculoQueSirve';

/**
 * C-PLAZO-HABILITA-SOLO (24 dic 2026) — todos los países con plazo de papeles.
 *
 * Qué pasaba: mientras corre el plazo, el reparto deja pasar sin habilitación y la ficha dice «Habilitado
 * por su plazo · No le falta nada», así que nadie del equipo toca «Habilitar». Al vencer, la vista exige la
 * habilitación aprobada: quien tenía TODOS sus papeles aprobados salía del reparto en ese minuto.
 *
 * Qué hace: escribe la habilitación aprobada de quien ya cumple la regla ENTERA (como si su plazo ya hubiera
 * vencido). No hay una regla nueva: el candidato sale del MISMO texto de la vista `conductores_elegibles`
 * (identidad, licencia, historial, edad, registro y seguro vigentes, vehículo aprobado en uso, servicio
 * abierto en su zona, sin bloqueo) y se confirma con `estadoDelConductor` sin plazo (`evaluarServicio`).
 * Lo decide una persona: rechazada, suspendida, vencida, o un rechazo que el conductor volvió a pedir
 * (queda `pendiente` con quien lo decidió) no se tocan. Quien no tiene plazo (Estados Unidos) tampoco.
 */
export const MOTIVO_HABILITA_SOLO =
  'Aprobada sola: todos sus papeles aprobados y vigentes (C-PLAZO-HABILITA-SOLO)';

/** Cuántos conductores habilita la vuelta de cada hora. */
export const LOTE_HABILITA_SOLO = 25;
/** Cuántos mira como mucho: la mitad, los más urgentes; la otra mitad, del resto, avanzando cada hora. */
export const MIRADOS_POR_VUELTA = 60;

/**
 * A quiénes mira esta vuelta. Los primeros (vencidos y los que vencen antes) van siempre. Los demás, por
 * tramos según la hora: quien pasa la vista pero no la regla entera sigue en la lista, y si llenara los
 * primeros puestos los demás no llegarían nunca. Sale del reloj: no guarda nada. Pura.
 */
export function ventanaDeLaHora<T>(lista: readonly T[], ahora: number): T[] {
  const mitad = MIRADOS_POR_VUELTA / 2;
  const resto = lista.slice(mitad);
  const tramos = Math.max(1, Math.ceil(resto.length / mitad));
  const desde = (Math.floor(ahora / 3_600_000) % tramos) * mitad;
  return [...lista.slice(0, mitad), ...resto.slice(desde, desde + mitad)];
}

/** Lo que nadie del equipo decidió: sin fila, o una solicitud pendiente que nadie ha tocado. */
const SIN_DECISION = "h.estado = 'pendiente' AND h.aprobado_por IS NULL";

/**
 * Quién cumple todo y solo le falta la habilitación. Es la vista del reparto con dos tablas cambiadas
 * solo para esta lectura: sin plazos (la regla entera) y con la habilitación «puesta» donde nadie decidió.
 */
const sqlPorHabilitar = (soloUno: boolean) => `WITH persona AS MATERIALIZED (
    SELECT p.conductor_id AS id, p.vence_en AS plazo_vence FROM main.plazo_papeles p
      JOIN kyc k ON k.usuario_id = p.conductor_id AND k.estado = 'aprobado'
      JOIN repartidores r ON r.usuario_id = p.conductor_id
      JOIN vehiculos va ON va.id = r.vehiculo_activo_id AND va.estado = 'aprobado'
     ${soloUno ? 'WHERE p.conductor_id = ?' : ''}),
  completos AS (
    WITH plazo_papeles AS (SELECT * FROM main.plazo_papeles WHERE 0),
         habilitaciones AS (
           SELECT persona.id AS conductor_id, sv.id AS servicio_id, 'aprobada' AS estado, NULL AS vence_en
             FROM persona CROSS JOIN servicios sv
            WHERE sv.estado = 'disponible' AND NOT EXISTS (
                    SELECT 1 FROM main.habilitaciones h
                     WHERE h.conductor_id = persona.id AND h.servicio_id = sv.id AND NOT (${SIN_DECISION})))
    ${sqlAptos(undefined, 'persona')})
  SELECT c.conductor_id AS conductorId, c.servicio_id AS servicioId, v.tipo, v.carroceria
    FROM completos c JOIN persona ON persona.id = c.conductor_id JOIN vehiculos v ON v.id = c.vehiculo_id
    JOIN repartidores r ON r.usuario_id = c.conductor_id JOIN zonas z ON z.id = r.zona_id
   -- Lo que pide el TIPO de vehículo (la licencia en Comida y Envíos): la vista solo lo mira dentro del
   -- plazo y evaluarServicio siempre. Aquí, para que quien no la tiene no ocupe el lote.
   WHERE NOT EXISTS (
           SELECT 1 FROM servicio_vehiculo_requisitos svr JOIN requisitos_def rd ON rd.requisito = svr.requisito
            WHERE svr.servicio_id = c.servicio_id AND svr.vehiculo_tipo = v.tipo
              AND NOT EXISTS (SELECT 1 FROM politica_requisitos x
                               WHERE x.pais = z.pais AND x.requisito = svr.requisito AND x.regla = 'exento')
              AND NOT EXISTS (SELECT 1 FROM cumplimientos cu
                               WHERE cu.conductor_id = c.conductor_id AND cu.requisito = svr.requisito
                                 AND cu.vehiculo_id = CASE rd.nivel WHEN 'vehiculo' THEN v.id ELSE '' END
                                 AND cu.estado = 'aprobado'
                                 AND (cu.vence_en IS NULL OR cu.vence_en > datetime('now'))))
   ORDER BY persona.plazo_vence, c.conductor_id`;

async function porHabilitar(db: D1Database, conductorId?: string): Promise<Map<string, string[]>> {
  const s = db.prepare(sqlPorHabilitar(conductorId !== undefined));
  const { results } = await (conductorId === undefined ? s : s.bind(conductorId)).all<{
    conductorId: string;
    servicioId: string;
    tipo: string;
    carroceria: string | null;
  }>();
  const m = new Map<string, string[]>();
  for (const f of results)
    // La vista no mira la carrocería (Motocarga a cualquier moto): se aparta aquí, antes del lote.
    if (esServicioAlMomento(f.servicioId) && carroceriaSirve(f.servicioId, f))
      m.set(f.conductorId, [...(m.get(f.conductorId) ?? []), f.servicioId]);
  return m;
}

/**
 * Escribe la habilitación aprobada sin una persona, con el primer admin como actor y el motivo escrito
 * (queda en `habilitaciones_historial`). Nunca pisa lo que alguien del equipo decidió, ni aunque lo decida
 * a la vez: lo mira la misma escritura. Devuelve los servicios que quedaron aprobados.
 */
export async function aprobarHabilitacionesSolas(
  db: D1Database,
  conductorId: string,
  serviciosIds: readonly string[],
  motivo: string,
): Promise<string[]> {
  const actor = (
    await db
      .prepare("SELECT id FROM usuarios WHERE rol = 'admin' ORDER BY creado_en LIMIT 1")
      .first<{ id: string }>()
  )?.id;
  if (!actor) return [];
  const hechos: string[] = [];
  for (const servicioId of serviciosIds) {
    try {
      const r = await db
        .prepare(
          `INSERT INTO habilitaciones AS h (conductor_id, servicio_id, estado, motivo, aprobado_por, aprobado_en)
           VALUES (?1, ?2, 'aprobada', ?4, ?3, datetime('now'))
           ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET estado = 'aprobada',
             motivo = excluded.motivo, aprobado_por = excluded.aprobado_por, aprobado_en = excluded.aprobado_en,
             actualizado_en = datetime('now')
             WHERE ${SIN_DECISION}`,
        )
        .bind(conductorId, servicioId, actor, motivo)
        .run();
      if (r.meta.changes) hechos.push(servicioId);
    } catch (e) {
      // La base la frena si le falta un papel del conductor que el estado no vio: se queda como estaba.
      console.error('habilitación sola: no se pudo', conductorId, servicioId, e);
    }
  }
  return hechos;
}

async function habilitar(db: D1Database, conductorId: string, candidatos: readonly string[]) {
  const { servicios } = await estadoDelConductor(db, conductorId, false, Number.MAX_SAFE_INTEGER, {
    sinPlazo: true,
  });
  const cumple = servicios.filter(
    (s) =>
      candidatos.includes(s.servicioId) &&
      s.estadoServicio === 'disponible' &&
      s.vehiculoCompatible &&
      s.requisitosFaltantes.length === 0,
  );
  return cumple.length
    ? aprobarHabilitacionesSolas(
        db,
        conductorId,
        cumple.map((s) => s.servicioId),
        MOTIVO_HABILITA_SOLO,
      )
    : [];
}

/**
 * Un conductor: se llama al aprobarse un papel suyo y antes de decidir sobre su plazo. Nunca rompe la
 * decisión que lo llamó. Devuelve los servicios que quedaron habilitados.
 */
export async function habilitarConPapelesCompletos(
  db: D1Database,
  conductorId: string,
): Promise<string[]> {
  try {
    const servicios = (await porHabilitar(db, conductorId)).get(conductorId);
    return servicios ? await habilitar(db, conductorId, servicios) : [];
  } catch (e) {
    console.error('plazo de papeles: habilitar al completar', conductorId, e);
    return [];
  }
}

/** La vuelta de cada hora: los vencidos y los que vencen antes, primero. Devuelve cuántos habilitó. */
export async function habilitarPendientesDelPlazo(
  db: D1Database,
  ahora = Date.now(),
): Promise<number> {
  let habilitados = 0;
  const noPasan: string[] = [];
  for (const [id, servicios] of ventanaDeLaHora([...(await porHabilitar(db))], ahora)) {
    if (habilitados >= LOTE_HABILITA_SOLO) break;
    if ((await habilitar(db, id, servicios)).length) habilitados++;
    else noPasan.push(id.slice(0, 8));
  }
  if (habilitados) console.warn(`plazo: ${habilitados} conductores habilitados solos`);
  if (noPasan.length)
    console.warn('plazo: el reparto los tomaría y la regla entera no los deja', noPasan.join(' '));
  return habilitados;
}
