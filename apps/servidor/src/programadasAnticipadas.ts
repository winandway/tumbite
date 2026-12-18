import { horasDeViajesFijos } from './rutas/viajesFijos';
import {
  type AjustesProgramadas,
  CARROCERIAS_PASAJEROS,
  MOTOCARGA,
  MOTOCARRO,
  PLAZAS_XL,
  SERVICIOS_PROGRAMADA_ANTICIPADA,
  distanciaKm,
  esPagoACelular,
  formatearMonto,
  idOfertaProgramada,
  programadaAbierta,
  puedeTomarProgramada,
  recordatorioQueToca,
  soltarEsFalta,
} from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { notificar } from './notificaciones';
import { MINUTOS_CONECTADO_SIN_UBICACION } from './conectadosReales';
import {
  comisionConductor,
  devolverReservaViaje,
  reservarComisionViaje,
} from './finanzas/conductor';
import { SQL_TARIFA_SERVICIO } from './finanzas/quienPaga';
import { conComisionFlota } from './flotaComision';
import { conductoresConPagoMovil, repartirOperaciones, sinSaldoPara } from './operaciones';
import type { TareaReloj } from './reloj';
import { ErrorDatos } from './validar';
import { deSql, leerAjustesProgramadas } from './programadasAjustes';

export { deSql, leerAjustesProgramadas };

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026, Richard; idea de Yuswaldo Silva, Gerente de Guayana) — todos
 * los países, Moto y Carro. La carrera programada se ofrece con TIEMPO, como Uber Reserve y Lyft
 * [DOC] (ficha: docs/investigaciones-rea/2026-12-17-programadas-aceptacion-anticipada.md):
 *
 * 1. El reloj, cada minuto, manda la oferta a los conductores verificados de la ciudad con el
 *    vehículo correcto (la vista `conductores_elegibles`), en TANDAS LENTAS: como mucho
 *    `avisosPorMinuto` avisos por vuelta entre todas las programadas (C-PRUEBA-TIMBRE-TANDAS: la base
 *    se satura con ráfagas). Cada oferta dura `segundosOferta` (60 de fábrica) y no crea viaje.
 * 2. El primero que acepta se la queda: UNA reserva activa por programada (índice único parcial) y la
 *    programada queda con `conductor_preferido_id` = él, en el MISMO lote. La comisión se aparta del
 *    prepago ANTES, con la pieza de siempre (`reservarComisionViaje`, por el id de la operación que
 *    nacerá); si no se la quedó, vuelve.
 * 3. Lo que nadie tomó queda en la pestaña «Programadas» de Driver hasta `minutosCierre` antes.
 * 4. Al nacer el viaje (30 minutos antes, C-CONDUCTOR-CONFIANZA) se le ofrece primero a él; se le
 *    guarda hasta `minutosSinConexion` antes. Si para entonces no está conectado, se reofrece como
 *    normal y él recibe una falta. Si nadie la tomó nunca, se despacha como siempre (C-VIAJE-PROGRAMADO).
 * 5. Recordatorios al conductor: un día, una hora y 30 minutos antes. Tope por día y sin choques de
 *    hora. Con `faltasLimite` faltas en `diasFaltas` días pierde el acceso a las programadas.
 *
 * Nada de esto muestra el teléfono del cliente: el contacto va por el chat y la llamada de Divoox al
 * empezar el viaje. Apagado en Configuración, todo vuelve a como era antes.
 */

/** Cuántos conductores recibe a la vez la oferta de UNA programada (dentro del techo por minuto). */
export const TANDA_POR_PROGRAMADA = 10;
/** Cuántas programadas mira el reloj por vuelta para ofrecer. */
export const PROGRAMADAS_POR_VUELTA = 10;
/** Cuántas reservas activas vigila el reloj por vuelta (recordatorios, faltas, cierres). */
export const RESERVAS_POR_VUELTA = 50;

const SERVICIO_FINANCIERO = (s: string) => (s === 'carro' ? 'car' : 'ride');

/** Lo que hace falta de una programada (una fila, siempre por su llave o el índice parcial). */
export type FilaProgramada = {
  id: string;
  cliente_id: string;
  servicio_id: string;
  zona_id: string;
  programado_para: string;
  estado: string;
  metodo_pago: string;
  conductor_preferido_id: string | null;
  total: number;
  moneda: string;
  categoria: string | null;
  origen_lat: number;
  origen_lng: number;
  destino_lat: number;
  destino_lng: number;
  origen_direccion: string;
  destino_direccion: string;
  distancia_m: number | null;
  duracion_s: number | null;
  tarifa_servicio: number;
  pais: string;
  zona_horaria: string | null;
  menor_nombre: string | null;
};

export const SELECT_PROGRAMADA = `SELECT p.id, p.cliente_id, p.servicio_id, p.zona_id, p.programado_para, p.estado,
    p.metodo_pago, p.conductor_preferido_id, q.total, q.moneda, q.categoria, q.origen_lat, q.origen_lng,
    q.destino_lat, q.destino_lng, q.origen_direccion, q.destino_direccion, q.distancia_m, q.duracion_s,
    ${SQL_TARIFA_SERVICIO} AS tarifa_servicio, z.pais, z.zona_horaria, r.menor_nombre
  FROM viajes_programados p JOIN cotizaciones_viaje q ON q.id = p.cotizacion_id
  JOIN zonas z ON z.id = p.zona_id LEFT JOIN rutinas_viaje r ON r.id = p.rutina_id`;

const SERVICIOS_SQL = SERVICIOS_PROGRAMADA_ANTICIPADA.map((s) => `'${s}'`).join(', ');

/**
 * Las reglas del vehículo correcto para Moto y Carro, las mismas del despacho normal
 * (`candidatosParaOperacion`, C-CAMIONETA, C-CARRO-CATEGORIAS, C-CARRO-XL, C-MOTOCARGA): aquí la
 * categoría sale de la cotización porque el viaje todavía no existe. `?cat` = la categoría pedida.
 */
function sqlVehiculoCorrecto(e: string, cat: string) {
  return `(e_servicio <> 'carro' OR EXISTS (
        SELECT 1 FROM vehiculos h WHERE h.id = ${e}.vehiculo_id
           AND COALESCE(h.carroceria, 'auto') IN (${CARROCERIAS_PASAJEROS.map((x) => `'${x}'`).join(', ')})
           AND (${cat} <> 'xl' OR h.plazas >= ${PLAZAS_XL})
           AND ((CASE h.categoria WHEN 'premium' THEN 2 WHEN 'comfort' THEN 1 ELSE 0 END)
                  = (CASE ${cat} WHEN 'premium' THEN 2 WHEN 'comfort' THEN 1 ELSE 0 END)
             OR ((CASE h.categoria WHEN 'premium' THEN 2 WHEN 'comfort' THEN 1 ELSE 0 END)
                  > (CASE ${cat} WHEN 'premium' THEN 2 WHEN 'comfort' THEN 1 ELSE 0 END)
                 AND h.acepta_menores = 1))))
    AND (e_servicio <> 'moto' OR NOT EXISTS (
        SELECT 1 FROM vehiculos h WHERE h.id = ${e}.vehiculo_id
           AND h.tipo = 'moto' AND h.carroceria IN ('${MOTOCARGA}', '${MOTOCARRO}')))`.replaceAll(
    'e_servicio',
    `${e}.servicio_id`,
  );
}

/** Las faltas que cuentan y si todavía tiene acceso a las programadas. */
export async function accesoProgramadas(
  db: D1Database,
  conductorId: string,
  ajustes: AjustesProgramadas,
) {
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n, MIN(cerrada_en) AS primera FROM reservas_programadas
        WHERE conductor_id = ? AND estado = 'falta' AND cerrada_en > datetime('now', ?)`,
    )
    .bind(conductorId, `-${ajustes.diasFaltas} days`)
    .first<{ n: number; primera: string | null }>();
  const faltas = Number(f?.n ?? 0);
  const ok = faltas < ajustes.faltasLimite;
  // Vuelve a tener acceso cuando la falta más vieja sale de la ventana.
  const vuelve =
    !ok && f?.primera
      ? new Date(deSql(f.primera).getTime() + ajustes.diasFaltas * 86_400_000).toISOString()
      : null;
  return { ok, faltas, limite: ajustes.faltasLimite, vuelveEn: vuelve };
}

/** Las horas de las programadas que el conductor ya tiene (para el tope del día y los choques). */
/**
 * Las horas que el conductor ya tiene comprometidas: sus programadas tomadas y los viajes fijos de su
 * agenda de confianza (la misma pieza que «Clientes fijos», sin duplicarla).
 */
async function horasSuyas(db: D1Database, conductorId: string) {
  const [{ results }, fijos] = await Promise.all([
    db
      .prepare(
        `SELECT p.programado_para FROM reservas_programadas r JOIN viajes_programados p ON p.id = r.programado_id
          WHERE r.conductor_id = ? AND r.estado = 'activa'`,
      )
      .bind(conductorId)
      .all<{ programado_para: string }>(),
    horasDeViajesFijos(db, conductorId).catch(() => [] as Date[]),
  ]);
  return { programadas: results.map((r) => deSql(r.programado_para)), fijos };
}

/** La comisión que pagaría ESE conductor (con su flota) y lo que le queda, como la oferta normal. */
async function comisionPara(db: D1Database, p: FilaProgramada, conductorId: string) {
  const valor = Number(p.total) - Number(p.tarifa_servicio ?? 0);
  const c = await conComisionFlota(
    db,
    conductorId,
    valor,
    await comisionConductor(db, {
      servicio: SERVICIO_FINANCIERO(p.servicio_id),
      pais: p.pais,
      ciudad: p.zona_id,
      moneda: p.moneda,
      valor,
    }).catch(() => null),
  ).catch(() => null);
  const comision = Math.max(0, c?.monto ?? 0);
  return { comision, ganancia: Math.max(0, Number(p.total) - comision), valor };
}

/** «jue 18 dic, 3:30 p. m.» en la hora de la ciudad. */
export function cuandoLocal(sql: string, zona: string | null, idioma: string) {
  try {
    return new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: zona ?? 'UTC',
    }).format(deSql(sql));
  } catch {
    return sql.slice(0, 16);
  }
}

/** El aviso al celular de la oferta de una programada (con el sonido y la vigencia de una oferta). */
export function avisoOfertaProgramada(
  idioma: string,
  p: Pick<FilaProgramada, 'programado_para' | 'zona_horaria' | 'moneda' | 'total'>,
  segundos: number,
  programadoId: string,
) {
  const en = idioma === 'en';
  const cuando = cuandoLocal(p.programado_para, p.zona_horaria, idioma);
  const precio = formatearMonto(Math.round(Number(p.total)), p.moneda, en ? 'en' : 'es');
  return {
    titulo: en ? `Scheduled ride: ${cuando}` : `Carrera programada: ${cuando}`,
    cuerpo: en
      ? `Fixed price ${precio}. Check your calendar: you have ${segundos} seconds to accept it.`
      : `Precio fijo ${precio}. Revisa tu agenda: tienes ${segundos} segundos para aceptarla.`,
    sonido: 'oferta.wav',
    oferta: true,
    vigenciaSegundos: segundos,
    datos: { tipo: 'oferta_operacion', operacionId: idOfertaProgramada(programadoId) },
  };
}

type Candidato = {
  conductor_id: string;
  vehiculo_id: string;
  lat: number | null;
  lng: number | null;
};

/** Los conductores de la ciudad a quienes ofrecer AHORA esta programada, del más cercano al más lejano. */
export async function candidatosProgramada(
  db: D1Database,
  p: FilaProgramada,
  ajustes: AjustesProgramadas,
  cuantos: number,
): Promise<Candidato[]> {
  const { results } = await db
    .prepare(
      `SELECT e.conductor_id, e.vehiculo_id, e.lat, e.lng FROM conductores_elegibles e
         JOIN vehiculos h ON h.id = e.vehiculo_id
        WHERE e.servicio_id = ?2 AND e.zona_id = ?3 AND e.conductor_id <> ?4
          AND (?5 = 0 OR h.lleva_menores = 1)
          AND NOT EXISTS (SELECT 1 FROM ofertas_programadas o WHERE o.programado_id = ?1 AND o.conductor_id = e.conductor_id)
          AND NOT EXISTS (SELECT 1 FROM ofertas_programadas o WHERE o.conductor_id = e.conductor_id
                            AND o.estado = 'ofrecida' AND o.expira_en > datetime('now'))
          -- En un viaje o con una oferta real delante, no se le interrumpe (ve la pestaña después).
          AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = e.conductor_id)
          AND NOT EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = e.conductor_id AND o.estado = 'ofrecida')
          AND NOT EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = e.conductor_id AND f.estado = 'ofrecida')
          AND ${sqlVehiculoCorrecto('e', '?6')}
        LIMIT 200`,
    )
    .bind(
      p.id,
      p.servicio_id,
      p.zona_id,
      p.cliente_id,
      p.menor_nombre ? 1 : 0,
      p.categoria ?? 'estandar',
    )
    .all<Candidato>();
  if (!results.length) return [];
  const origen = { lat: Number(p.origen_lat), lng: Number(p.origen_lng) };
  const lejos = (c: Candidato) =>
    c.lat == null || c.lng == null
      ? Number.POSITIVE_INFINITY
      : distanciaKm({ lat: Number(c.lat), lng: Number(c.lng) }, origen);
  const orden = [...results].sort((a, b) => lejos(a) - lejos(b));
  const hora = deSql(p.programado_para);
  const elegidos: Candidato[] = [];
  const { comision } = await comisionPara(db, p, '');
  const sinSaldo =
    comision > 0
      ? await sinSaldoPara(
          db,
          orden.map((c) => c.conductor_id),
          p.pais,
          p.moneda,
          comision,
        )
      : new Set<string>();
  const conCuenta = esPagoACelular(p.metodo_pago)
    ? await conductoresConPagoMovil(
        db,
        orden.map((c) => c.conductor_id),
        p.pais,
        p.metodo_pago,
      )
    : null;
  for (const c of orden) {
    if (elegidos.length >= cuantos) break;
    if (sinSaldo.has(c.conductor_id)) continue;
    if (conCuenta && !conCuenta.has(c.conductor_id)) continue;
    if (!(await accesoProgramadas(db, c.conductor_id, ajustes)).ok) continue;
    const suyas = await horasSuyas(db, c.conductor_id);
    if (!puedeTomarProgramada(hora, suyas.programadas, ajustes, p.zona_horaria, suyas.fijos).ok)
      continue;
    elegidos.push(c);
  }
  return elegidos;
}

/**
 * Una vuelta de tandas: las programadas abiertas sin conductor, y a cada una la tanda que le toque.
 * Una programada con una tanda todavía abierta espera a que esa tanda venza. Nunca más de
 * `avisosPorMinuto` avisos en toda la vuelta.
 */
export async function ofrecerProgramadas(env: Env, db: D1Database) {
  const ajustes = await leerAjustesProgramadas(db);
  if (!ajustes.encendido) return { ofrecidas: 0 };
  await db
    .prepare(
      "UPDATE ofertas_programadas SET estado = 'vencida' WHERE estado = 'ofrecida' AND expira_en <= datetime('now')",
    )
    .run();
  const { results } = await db
    .prepare(
      `${SELECT_PROGRAMADA}
        WHERE p.estado = 'programado' AND p.servicio_id IN (${SERVICIOS_SQL}) AND p.conductor_preferido_id IS NULL
          AND p.programado_para > datetime('now', ?)
          AND NOT EXISTS (SELECT 1 FROM ofertas_programadas o WHERE o.programado_id = p.id
                            AND o.estado = 'ofrecida' AND o.expira_en > datetime('now'))
        ORDER BY p.programado_para LIMIT ${PROGRAMADAS_POR_VUELTA}`,
    )
    .bind(`+${ajustes.minutosCierre} minutes`)
    .all<FilaProgramada>();
  let quedan = ajustes.avisosPorMinuto;
  let ofrecidas = 0;
  for (const p of results) {
    if (quedan <= 0) break;
    try {
      const candidatos = await candidatosProgramada(
        db,
        p,
        ajustes,
        Math.min(TANDA_POR_PROGRAMADA, quedan),
      );
      for (const c of candidatos) {
        const { ganancia } = await comisionPara(db, p, c.conductor_id);
        const r = await db
          .prepare(
            `INSERT INTO ofertas_programadas (programado_id, conductor_id, vehiculo_id, estado, ganancia_centavos, expira_en)
             SELECT ?1, ?2, ?3, 'ofrecida', ?4, datetime('now', ?5)
              WHERE EXISTS (SELECT 1 FROM viajes_programados WHERE id = ?1 AND estado = 'programado'
                              AND conductor_preferido_id IS NULL)
             ON CONFLICT(programado_id, conductor_id) DO NOTHING`,
          )
          .bind(p.id, c.conductor_id, c.vehiculo_id, ganancia, `+${ajustes.segundosOferta} seconds`)
          .run();
        if (!r.meta.changes) continue;
        quedan--;
        ofrecidas++;
        const envio = await notificar(env, db, { id: c.conductor_id, app: 'repartidor' }, (i) =>
          avisoOfertaProgramada(i, p, ajustes.segundosOferta, p.id),
        ).catch((e: unknown) => {
          console.error('programadas: aviso de oferta', p.id, e);
          return null;
        });
        await db
          .prepare(
            'UPDATE ofertas_programadas SET aviso_estado = ? WHERE programado_id = ? AND conductor_id = ?',
          )
          .bind(
            envio == null ? 'no_enviado' : envio.telefonos ? 'enviado' : 'sin_telefono',
            p.id,
            c.conductor_id,
          )
          .run()
          .catch(() => undefined);
      }
    } catch (e) {
      console.error('programadas: no se pudo ofrecer', p.id, e);
    }
  }
  return { ofrecidas };
}

export type ResultadoTomar = { resultado: 'tomada' | 'ya_es_tuya'; programadoId: string };

const TEXTOS_ERROR = {
  noDisponible: 'Esta carrera programada ya no está disponible.',
  otro: 'Ya la tomó otro conductor.',
  cerrada:
    'Esta carrera ya está por empezar: se ofrece a los conductores conectados cerca de la hora.',
  apagadas: 'Las carreras programadas no están disponibles en este momento.',
  noElegible:
    'Para tomar carreras programadas tienes que estar conectado, en esta ciudad, con un vehículo aprobado para este servicio.',
  propia: 'No puedes tomar una carrera que pediste tú.',
  choque: 'Ya tienes otra carrera programada muy cerca de esa hora.',
  tope: (n: number) =>
    n === 1
      ? 'Ya tienes 1 carrera programada ese día, el máximo.'
      : `Ya tienes ${n} carreras programadas ese día, el máximo.`,
  sinAcceso: (n: number) =>
    `Por ${n} faltas en carreras programadas perdiste el acceso a ellas por un tiempo.`,
  pagoMovil:
    'Esta carrera se paga por Pago Móvil: agrega tu cuenta para recibirlo antes de tomarla.',
  saldo: 'Tu saldo prepago no alcanza para la comisión de esta carrera. Recarga para tomarla.',
  menor: 'Esta carrera lleva a un menor: tu vehículo tiene que estar marcado para llevar menores.',
};

/**
 * Tomar una programada (desde la oferta o la pestaña). Una sola transición disponible → asignada:
 * el INSERT de la reserva entra solo si la programada sigue sin conductor (y el índice único parcial
 * frena al segundo), y la programada pasa a él en el MISMO lote.
 */
export async function tomarProgramada(
  env: Env,
  db: D1Database,
  q: { programadoId: string; conductorId: string; desde: 'oferta' | 'pestana' },
): Promise<ResultadoTomar> {
  const ajustes = await leerAjustesProgramadas(db);
  const p = await db
    .prepare(`${SELECT_PROGRAMADA} WHERE p.id = ?`)
    .bind(q.programadoId)
    .first<FilaProgramada>();
  if (!p || !(SERVICIOS_PROGRAMADA_ANTICIPADA as readonly string[]).includes(p.servicio_id))
    throw new ErrorDatos(TEXTOS_ERROR.noDisponible, undefined, 404);
  const mia = await db
    .prepare(
      "SELECT 1 FROM reservas_programadas WHERE programado_id = ? AND conductor_id = ? AND estado = 'activa'",
    )
    .bind(p.id, q.conductorId)
    .first();
  if (mia) return { resultado: 'ya_es_tuya', programadoId: p.id };
  if (p.estado !== 'programado') throw new ErrorDatos(TEXTOS_ERROR.noDisponible, undefined, 409);
  if (p.conductor_preferido_id) throw new ErrorDatos(TEXTOS_ERROR.otro, undefined, 409);
  if (!ajustes.encendido) throw new ErrorDatos(TEXTOS_ERROR.apagadas, undefined, 409);
  if (!programadaAbierta(deSql(p.programado_para), ajustes))
    throw new ErrorDatos(TEXTOS_ERROR.cerrada, undefined, 409);
  if (p.cliente_id === q.conductorId) throw new ErrorDatos(TEXTOS_ERROR.propia, undefined, 409);
  const elegible = await db
    .prepare(
      `SELECT e.vehiculo_id, h.lleva_menores FROM conductores_elegibles e JOIN vehiculos h ON h.id = e.vehiculo_id
        WHERE e.conductor_id = ?1 AND e.servicio_id = ?2 AND e.zona_id = ?3 AND ${sqlVehiculoCorrecto('e', '?4')}
        LIMIT 1`,
    )
    .bind(q.conductorId, p.servicio_id, p.zona_id, p.categoria ?? 'estandar')
    .first<{ vehiculo_id: string; lleva_menores: number }>();
  if (!elegible) throw new ErrorDatos(TEXTOS_ERROR.noElegible, undefined, 409);
  if (p.menor_nombre && elegible.lleva_menores !== 1)
    throw new ErrorDatos(TEXTOS_ERROR.menor, undefined, 409);
  const acceso = await accesoProgramadas(db, q.conductorId, ajustes);
  if (!acceso.ok) throw new ErrorDatos(TEXTOS_ERROR.sinAcceso(acceso.faltas), undefined, 409);
  const suyas = await horasSuyas(db, q.conductorId);
  const puede = puedeTomarProgramada(
    deSql(p.programado_para),
    suyas.programadas,
    ajustes,
    p.zona_horaria,
    suyas.fijos,
  );
  if (!puede.ok)
    throw new ErrorDatos(
      puede.motivo === 'choque' ? TEXTOS_ERROR.choque : TEXTOS_ERROR.tope(ajustes.topeDia),
      undefined,
      409,
    );
  if (esPagoACelular(p.metodo_pago)) {
    const con = await conductoresConPagoMovil(db, [q.conductorId], p.pais, p.metodo_pago);
    if (!con.has(q.conductorId)) throw new ErrorDatos(TEXTOS_ERROR.pagoMovil, undefined, 409);
  }
  // M7 (C-VIAJE-COMISION): la comisión se aparta ANTES de quedársela, con el id de la operación que
  // nacerá. Al nacer el viaje y aceptarlo, la misma vuelta ya está apartada: no se cobra dos veces.
  const reserva = await reservarComisionViaje(db, {
    servicio: SERVICIO_FINANCIERO(p.servicio_id),
    pais: p.pais,
    ciudad: p.zona_id,
    moneda: p.moneda,
    operacionId: p.id,
    conductorId: q.conductorId,
    valor: Number(p.total) - Number(p.tarifa_servicio ?? 0),
  });
  if (!reserva.ok) throw new ErrorDatos(TEXTOS_ERROR.saldo, undefined, 409);
  const [insertada] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO reservas_programadas (id, programado_id, conductor_id, vehiculo_id, desde)
         SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (
           SELECT 1 FROM viajes_programados WHERE id = ?2 AND estado = 'programado' AND conductor_preferido_id IS NULL)`,
      )
      .bind(nuevoId(), p.id, q.conductorId, elegible.vehiculo_id, q.desde),
    db
      .prepare(
        `UPDATE viajes_programados SET conductor_preferido_id = ?2
          WHERE id = ?1 AND estado = 'programado' AND conductor_preferido_id IS NULL
            AND EXISTS (SELECT 1 FROM reservas_programadas WHERE programado_id = ?1 AND conductor_id = ?2 AND estado = 'activa')`,
      )
      .bind(p.id, q.conductorId),
    db
      .prepare(
        `UPDATE ofertas_programadas SET estado = CASE WHEN conductor_id = ?2 THEN 'aceptada' ELSE 'tomada' END,
                respondida_en = datetime('now')
          WHERE programado_id = ?1 AND estado = 'ofrecida'
            AND EXISTS (SELECT 1 FROM reservas_programadas WHERE programado_id = ?1 AND conductor_id = ?2 AND estado = 'activa')`,
      )
      .bind(p.id, q.conductorId),
  ]);
  if (!insertada?.meta.changes) {
    // Otro la tomó en el mismo instante: lo apartado vuelve a su prepago.
    await devolverReservaViaje(db, p.id, q.conductorId, 'programada_no_tomada');
    throw new ErrorDatos(TEXTOS_ERROR.otro, undefined, 409);
  }
  await avisarClienteConductor(env, db, p, q.conductorId);
  // La confirmación queda en su campana (y en las Driver viejas, que no tienen la pestaña, es lo
  // único que le dice que la tomó).
  await notificar(env, db, { id: q.conductorId, app: 'repartidor' }, (i) => {
    const cuando = cuandoLocal(p.programado_para, p.zona_horaria, i);
    return {
      ...(i === 'en'
        ? {
            titulo: 'Scheduled ride booked',
            cuerpo: `It’s yours: ${cuando}. We’ll remind you a day, an hour and 30 minutes before. Be online 30 minutes before: if you’re offline ${ajustes.minutosSinConexion} minutes before, it goes to another driver.`,
          }
        : {
            titulo: 'Carrera programada tomada',
            cuerpo: `Es tuya: ${cuando}. Te la recordamos un día, una hora y 30 minutos antes. Conéctate 30 minutos antes: si a los ${ajustes.minutosSinConexion} minutos no estás conectado, pasa a otro conductor.`,
          }),
      datos: { tipo: 'programadas', programadoId: p.id },
    };
  }).catch((e: unknown) => console.error('programadas: aviso al conductor', p.id, e));
  return { resultado: 'tomada', programadoId: p.id };
}

/** El cliente sabe quién va: nombre, vehículo y placa (la foto la ve en «Mis viajes programados»). */
async function avisarClienteConductor(
  env: Env,
  db: D1Database,
  p: FilaProgramada,
  conductorId: string,
) {
  const c = await db
    .prepare(
      `SELECT u.nombre, v.marca, v.modelo, v.color, v.placa FROM usuarios u
         LEFT JOIN repartidores d ON d.usuario_id = u.id LEFT JOIN vehiculos v ON v.id = d.vehiculo_activo_id
        WHERE u.id = ?`,
    )
    .bind(conductorId)
    .first<{
      nombre: string | null;
      marca: string | null;
      modelo: string | null;
      color: string | null;
      placa: string | null;
    }>();
  const nombre = (c?.nombre ?? '').trim().split(/\s+/)[0] ?? '';
  const vehiculo = [c?.marca, c?.modelo, c?.color].filter(Boolean).join(' ');
  await notificar(env, db, { id: p.cliente_id, app: 'cliente' }, (i) => {
    const cuando = cuandoLocal(p.programado_para, p.zona_horaria, i);
    return {
      ...(i === 'en'
        ? {
            titulo: 'Your scheduled ride has a driver',
            cuerpo: `${nombre} will pick you up ${cuando}${vehiculo ? ` · ${vehiculo}` : ''}${c?.placa ? ` · plate ${c.placa}` : ''}.`,
          }
        : {
            titulo: 'Tu viaje programado ya tiene conductor',
            cuerpo: `${nombre} te busca el ${cuando}${vehiculo ? ` · ${vehiculo}` : ''}${c?.placa ? ` · placa ${c.placa}` : ''}.`,
          }),
      datos: { tipo: 'viaje_programado', programadoId: p.id },
    };
  }).catch((e: unknown) => console.error('programadas: aviso al cliente', p.id, e));
}

/** Rechazar la oferta: solo la cierra (no castiga, como Uber y Lyft [DOC]). */
export async function rechazarOfertaProgramada(
  db: D1Database,
  programadoId: string,
  conductorId: string,
) {
  await db
    .prepare(
      `UPDATE ofertas_programadas SET estado = 'rechazada', respondida_en = datetime('now')
        WHERE programado_id = ? AND conductor_id = ? AND estado = 'ofrecida'`,
    )
    .bind(programadoId, conductorId)
    .run();
}

/**
 * Cierra la reserva de un conductor (soltada, falta o cancelada), le quita la programada (y el viaje,
 * si ya nació), devuelve lo apartado y, si el viaje ya nació, lo manda a buscar otro conductor.
 * Idempotente: solo actúa sobre la reserva activa.
 */
export async function cerrarReserva(
  env: Env,
  db: D1Database,
  q: {
    programadoId: string;
    conductorId: string;
    estado: 'soltada' | 'falta' | 'cancelada' | 'cumplida';
    motivo: string;
  },
): Promise<boolean> {
  const [cerrada] = await db.batch([
    db
      .prepare(
        `UPDATE reservas_programadas SET estado = ?3, motivo = ?4, cerrada_en = datetime('now')
          WHERE programado_id = ?1 AND conductor_id = ?2 AND estado = 'activa'`,
      )
      .bind(q.programadoId, q.conductorId, q.estado, q.motivo),
  ]);
  if (!cerrada?.meta.changes) return false;
  if (q.estado === 'cumplida') return true;
  await db.batch([
    db
      .prepare(
        'UPDATE viajes_programados SET conductor_preferido_id = NULL WHERE id = ? AND conductor_preferido_id = ?',
      )
      .bind(q.programadoId, q.conductorId),
    db
      .prepare(
        `UPDATE viajes SET conductor_preferido_id = NULL
          WHERE operacion_id = ? AND conductor_preferido_id = ? AND estado IN ('buscando', 'pago_pendiente')`,
      )
      .bind(q.programadoId, q.conductorId),
    db
      .prepare(
        `UPDATE ofertas_operacion SET estado = 'rechazada', respondida_en = datetime('now')
          WHERE operacion_id = ? AND conductor_id = ? AND estado = 'ofrecida'`,
      )
      .bind(q.programadoId, q.conductorId),
    // Nunca se le vuelve a ofrecer la misma: queda «rechazada» para él (las tandas lo saltan).
    db
      .prepare(
        `INSERT INTO ofertas_programadas (programado_id, conductor_id, vehiculo_id, estado, expira_en, respondida_en)
         SELECT ?1, ?2, COALESCE((SELECT vehiculo_id FROM reservas_programadas WHERE programado_id = ?1 AND conductor_id = ?2
                                    ORDER BY creada_en DESC LIMIT 1), ''), 'rechazada', datetime('now'), datetime('now')
         ON CONFLICT(programado_id, conductor_id) DO UPDATE SET estado = 'rechazada', respondida_en = datetime('now')`,
      )
      .bind(q.programadoId, q.conductorId),
  ]);
  await devolverReservaViaje(db, q.programadoId, q.conductorId, `programada_${q.estado}`);
  const nacio = await db
    .prepare("SELECT 1 FROM operaciones WHERE id = ? AND estado_general = 'buscando'")
    .bind(q.programadoId)
    .first();
  if (nacio)
    await repartirOperaciones(env, db, undefined, { primero: [q.programadoId] }).catch(
      (e: unknown) => console.error('programadas: reparto al cerrar', q.programadoId, e),
    );
  return true;
}

/** El conductor suelta su programada. Con poco tiempo, cuenta como falta. */
export async function soltarProgramada(
  env: Env,
  db: D1Database,
  q: { programadoId: string; conductorId: string },
) {
  const ajustes = await leerAjustesProgramadas(db);
  const p = await db
    .prepare(`${SELECT_PROGRAMADA} WHERE p.id = ?`)
    .bind(q.programadoId)
    .first<FilaProgramada>();
  const activa = await db
    .prepare(
      "SELECT 1 FROM reservas_programadas WHERE programado_id = ? AND conductor_id = ? AND estado = 'activa'",
    )
    .bind(q.programadoId, q.conductorId)
    .first();
  if (!p || !activa) throw new ErrorDatos('Esa carrera programada ya no es tuya.', undefined, 404);
  const falta = soltarEsFalta(deSql(p.programado_para), ajustes);
  await cerrarReserva(env, db, {
    programadoId: p.id,
    conductorId: q.conductorId,
    estado: falta ? 'falta' : 'soltada',
    motivo: 'soltada',
  });
  await notificar(env, db, { id: p.cliente_id, app: 'cliente' }, (i) => {
    const cuando = cuandoLocal(p.programado_para, p.zona_horaria, i);
    return {
      ...(i === 'en'
        ? {
            titulo: 'We’re finding you another driver',
            cuerpo: `Your driver can’t make it to your ride ${cuando}. Your price stays the same.`,
          }
        : {
            titulo: 'Te buscamos otro conductor',
            cuerpo: `Tu conductor no puede ir a tu viaje del ${cuando}. El precio sigue igual.`,
          }),
      datos: { tipo: 'viaje_programado', programadoId: p.id },
    };
  }).catch((e: unknown) => console.error('programadas: aviso al soltar', p.id, e));
  return { falta };
}

/** El cliente canceló su programada: la reserva se cierra, la comisión vuelve y el conductor sabe. */
export async function reservaCanceladaPorCliente(env: Env, db: D1Database, programadoId: string) {
  const r = await db
    .prepare(
      `SELECT r.conductor_id, p.programado_para, z.zona_horaria FROM reservas_programadas r
         JOIN viajes_programados p ON p.id = r.programado_id LEFT JOIN zonas z ON z.id = p.zona_id
        WHERE r.programado_id = ? AND r.estado = 'activa'`,
    )
    .bind(programadoId)
    .first<{ conductor_id: string; programado_para: string; zona_horaria: string | null }>();
  if (!r) return;
  const cerrada = await cerrarReserva(env, db, {
    programadoId,
    conductorId: r.conductor_id,
    estado: 'cancelada',
    motivo: 'cliente_cancelo',
  });
  if (cerrada)
    await notificar(env, db, { id: r.conductor_id, app: 'repartidor' }, (i) => {
      const cuando = cuandoLocal(r.programado_para, r.zona_horaria, i);
      return {
        ...(i === 'en'
          ? {
              titulo: 'Scheduled ride canceled',
              cuerpo: `The rider canceled the ride ${cuando}. Your commission went back to your balance.`,
            }
          : {
              titulo: 'Carrera programada cancelada',
              cuerpo: `El cliente canceló la carrera del ${cuando}. Tu comisión volvió a tu saldo.`,
            }),
        datos: { tipo: 'programadas' },
      };
    }).catch((e: unknown) => console.error('programadas: aviso de cancelación', programadoId, e));
}

const TEXTO_RECORDATORIO = {
  1: {
    es: (c: string) => ({ titulo: 'Mañana tienes una carrera programada', cuerpo: c }),
    en: (c: string) => ({ titulo: 'You have a scheduled ride tomorrow', cuerpo: c }),
  },
  2: {
    es: (c: string) => ({ titulo: 'Tu carrera programada es en 1 hora', cuerpo: c }),
    en: (c: string) => ({ titulo: 'Your scheduled ride is in 1 hour', cuerpo: c }),
  },
  3: {
    es: (c: string) => ({
      titulo: 'Tu carrera programada es en 30 minutos',
      cuerpo: `${c} Conéctate: te la ofrecemos primero a ti.`,
    }),
    en: (c: string) => ({
      titulo: 'Your scheduled ride is in 30 minutes',
      cuerpo: `${c} Go online: we offer it to you first.`,
    }),
  },
} as const;

type FilaReserva = {
  programado_id: string;
  conductor_id: string;
  recordatorio: number;
  programado_para: string;
  p_estado: string;
  zona_horaria: string | null;
  origen_direccion: string;
  destino_direccion: string;
  op_estado: string | null;
  op_conductor: string | null;
  conectado: number | null;
  fresca: number | null;
};

/**
 * La vigilancia de las reservas activas (cada vuelta del reloj, solo las de las próximas 24 horas,
 * por el índice parcial de las activas): recordatorios, la falta del que no está conectado 15
 * minutos antes, y el cierre de las que ya se cumplieron, se cancelaron o tomó otro.
 */
export async function vigilarReservas(env: Env, db: D1Database) {
  const ajustes = await leerAjustesProgramadas(db);
  const { results } = await db
    .prepare(
      `SELECT r.programado_id, r.conductor_id, r.recordatorio, p.programado_para, p.estado AS p_estado,
              z.zona_horaria, q.origen_direccion, q.destino_direccion,
              o.estado_general AS op_estado, o.conductor_id AS op_conductor,
              d.conectado, (d.ubicacion_en > datetime('now', ?1)) AS fresca
         FROM reservas_programadas r JOIN viajes_programados p ON p.id = r.programado_id
         JOIN cotizaciones_viaje q ON q.id = p.cotizacion_id
         LEFT JOIN zonas z ON z.id = p.zona_id
         LEFT JOIN operaciones o ON o.id = r.programado_id
         LEFT JOIN repartidores d ON d.usuario_id = r.conductor_id
        WHERE r.estado = 'activa' AND p.programado_para <= datetime('now', '+1441 minutes')
        ORDER BY p.programado_para LIMIT ${RESERVAS_POR_VUELTA}`,
    )
    .bind(`-${MINUTOS_CONECTADO_SIN_UBICACION} minutes`)
    .all<FilaReserva>();
  let cerradas = 0;
  let recordatorios = 0;
  for (const f of results) {
    try {
      const cerrar = (estado: 'falta' | 'cancelada' | 'cumplida', motivo: string) =>
        cerrarReserva(env, db, {
          programadoId: f.programado_id,
          conductorId: f.conductor_id,
          estado,
          motivo,
        }).then((x) => {
          if (x) cerradas++;
          return x;
        });
      if (f.p_estado === 'cancelado' || f.p_estado === 'fallido') {
        await cerrar('cancelada', `programada_${f.p_estado}`);
        continue;
      }
      if (f.op_conductor === f.conductor_id) {
        await cerrar('cumplida', 'tomo_el_viaje');
        continue;
      }
      if (f.op_conductor) {
        await cerrar('falta', 'otro_conductor');
        continue;
      }
      if (f.op_estado === 'cancelada' || f.op_estado === 'sin_conductor') {
        await cerrar('cancelada', `viaje_${f.op_estado}`);
        continue;
      }
      const hora = deSql(f.programado_para);
      const faltan = (hora.getTime() - Date.now()) / 60_000;
      // 15 minutos antes sin conexión: se reofrece como una normal y es una falta.
      if (faltan <= ajustes.minutosSinConexion && !(f.conectado === 1 && f.fresca === 1)) {
        if (await cerrar('falta', 'sin_conexion'))
          await notificar(env, db, { id: f.conductor_id, app: 'repartidor' }, (i) => ({
            ...(i === 'en'
              ? {
                  titulo: 'Your scheduled ride went to another driver',
                  cuerpo: `You weren’t online ${ajustes.minutosSinConexion} minutes before. This counts as a miss.`,
                }
              : {
                  titulo: 'Tu carrera programada pasó a otro conductor',
                  cuerpo: `No estabas conectado ${ajustes.minutosSinConexion} minutos antes. Cuenta como una falta.`,
                }),
            datos: { tipo: 'programadas' },
          })).catch((e: unknown) => console.error('programadas: aviso de falta', e));
        continue;
      }
      const toca = recordatorioQueToca(hora, Number(f.recordatorio));
      if (!toca) continue;
      const marcada = await db
        .prepare(
          `UPDATE reservas_programadas SET recordatorio = ? WHERE programado_id = ? AND conductor_id = ?
              AND estado = 'activa' AND recordatorio < ?`,
        )
        .bind(toca.nivel, f.programado_id, f.conductor_id, toca.nivel)
        .run();
      if (!marcada.meta.changes) continue;
      recordatorios++;
      await notificar(env, db, { id: f.conductor_id, app: 'repartidor' }, (i) => {
        const cuando = cuandoLocal(f.programado_para, f.zona_horaria, i);
        const linea = `${cuando} · ${f.origen_direccion} → ${f.destino_direccion}.`;
        const t = TEXTO_RECORDATORIO[toca.nivel];
        return { ...(i === 'en' ? t.en(linea) : t.es(linea)), datos: { tipo: 'programadas' } };
      }).catch((e: unknown) => console.error('programadas: recordatorio', e));
    } catch (e) {
      console.error('programadas: vigilancia de la reserva', f.programado_id, e);
    }
  }
  return { cerradas, recordatorios };
}

/**
 * La tarea del reloj. Crítica: aparta y devuelve comisiones. Sin programadas abiertas ni reservas
 * en las próximas 24 horas, solo lee dos índices parciales.
 */
export const TAREA_PROGRAMADAS_ANTICIPADAS: TareaReloj = {
  nombre: 'programadas_anticipadas',
  critica: true,
  escriturasEsperadas: 30 * 3 + RESERVAS_POR_VUELTA * 2,
  correr: async (env, db) => {
    const vigilancia = await vigilarReservas(env, db);
    const ofertas = await ofrecerProgramadas(env, db);
    return { ...vigilancia, ...ofertas };
  },
};

// ============================================================ la oferta en la pantalla de Driver

/**
 * La oferta abierta de una programada para este conductor (viaja en el MISMO lote que sus ofertas
 * normales, como la prueba de timbre: cero idas de más a la base). Una oferta REAL siempre manda.
 */
export const sqlOfertaProgramadaAbierta = `SELECT o.programado_id, o.ganancia_centavos, o.expira_en, o.vista_en,
    CAST(ROUND((julianday(o.expira_en) - julianday('now')) * 86400) AS INTEGER) AS segundos_restantes,
    CAST(ROUND((julianday(o.expira_en) - julianday(o.creada_en)) * 86400) AS INTEGER) AS segundos_totales,
    p.servicio_id, p.programado_para, p.metodo_pago, p.zona_id, q.total, q.moneda, q.categoria,
    q.origen_lat, q.origen_lng, q.destino_lat, q.destino_lng, q.origen_direccion, q.destino_direccion,
    q.distancia_m, q.duracion_s, ${SQL_TARIFA_SERVICIO} AS tarifa_servicio, z.zona_horaria,
    d.lat AS yo_lat, d.lng AS yo_lng
   FROM ofertas_programadas o JOIN viajes_programados p ON p.id = o.programado_id
   JOIN cotizaciones_viaje q ON q.id = p.cotizacion_id
   LEFT JOIN zonas z ON z.id = p.zona_id LEFT JOIN repartidores d ON d.usuario_id = o.conductor_id
  WHERE o.conductor_id = ? AND o.estado = 'ofrecida' AND o.expira_en > datetime('now')
    AND p.estado = 'programado' AND p.conductor_preferido_id IS NULL
  ORDER BY o.creada_en DESC LIMIT 1`;

export type OfertaProgramadaAbierta = {
  programado_id: string;
  ganancia_centavos: number;
  expira_en: string;
  vista_en: string | null;
  segundos_restantes: number | null;
  segundos_totales: number | null;
  servicio_id: string;
  programado_para: string;
  metodo_pago: string;
  zona_id: string;
  total: number;
  moneda: string;
  categoria: string | null;
  origen_lat: number;
  origen_lng: number;
  destino_lat: number;
  destino_lng: number;
  origen_direccion: string;
  destino_direccion: string;
  distancia_m: number | null;
  duracion_s: number | null;
  tarifa_servicio: number;
  zona_horaria: string | null;
  yo_lat: number | null;
  yo_lng: number | null;
};

/**
 * La oferta de la programada con la forma de siempre de `GET /conductor/operaciones/ofertas`: las
 * Driver ya instaladas la dibujan como una oferta con «Viaje programado para…» (programadoPara), y
 * la nueva la muestra en grande (`programada`). Aceptar en cualquiera de las dos solo toma la reserva.
 */
export function ofertaProgramadaParaApp(
  f: OfertaProgramadaAbierta,
  sectores: { origenSector: unknown; destinoSector: unknown },
  paraMostrar: (x: unknown) => string,
) {
  const origen = { lat: Number(f.origen_lat), lng: Number(f.origen_lng) };
  const yo =
    f.yo_lat != null && f.yo_lng != null ? { lat: Number(f.yo_lat), lng: Number(f.yo_lng) } : null;
  const programadoPara = deSql(f.programado_para).toISOString();
  return {
    operacionId: idOfertaProgramada(f.programado_id),
    vehiculoId: '',
    servicioId: f.servicio_id,
    gananciaCentavos: Number(f.ganancia_centavos),
    tarifaServicio: Number(f.tarifa_servicio ?? 0),
    comisionDivoox: Math.max(0, Number(f.total) - Number(f.ganancia_centavos)),
    moneda: f.moneda,
    expiraEn: f.expira_en,
    segundosRestantes: Math.max(0, Number(f.segundos_restantes ?? 0)),
    segundosTotales: Math.max(0, Number(f.segundos_totales ?? 0)) || undefined,
    origen: paraMostrar(f.origen_direccion),
    destino: paraMostrar(f.destino_direccion),
    origenPunto: origen,
    destinoPunto: { lat: Number(f.destino_lat), lng: Number(f.destino_lng) },
    ...sectores,
    recogidaM: yo ? Math.round(distanciaKm(yo, origen) * 1000) : null,
    viajeM: f.distancia_m == null ? null : Number(f.distancia_m),
    viajeS: f.duracion_s == null ? null : Number(f.duracion_s),
    metodoPago: f.metodo_pago,
    pasajeros: 1,
    regaloDivoox: 0,
    saldoDivoox: 0,
    enMano: null,
    partes: null,
    categoria: f.categoria ?? 'estandar',
    ayudantes: 0,
    frio: null,
    multiplicadorPb: 10_000,
    precioZona: false,
    idaVuelta: false,
    paradas: [],
    programadoPara,
    deConfianza: false,
    clienteNombre: null,
    directo: false,
    viajeFijo: false,
    menor: null,
    paraOtro: null,
    // C-PROGRAMADA-ANTICIPADA: lo que la Driver nueva muestra en grande.
    programada: {
      id: f.programado_id,
      programadoPara,
      zonaHoraria: f.zona_horaria ?? 'UTC',
      precio: Number(f.total),
    },
  };
}

/** ¿Sigue disponible la oferta de esta programada para él? (El toque del aviso lo pregunta.) */
export async function estadoOfertaProgramada(
  db: D1Database,
  programadoId: string,
  conductorId: string,
): Promise<
  | { disponible: true; tuya: boolean }
  | { disponible: false; motivo: 'vencida' | 'tomada' | 'cancelada' | 'rechazada' }
> {
  const f = await db
    .prepare(
      `SELECT o.estado, (o.expira_en > datetime('now')) AS vigente, p.estado AS p_estado,
              p.conductor_preferido_id
         FROM ofertas_programadas o JOIN viajes_programados p ON p.id = o.programado_id
        WHERE o.programado_id = ? AND o.conductor_id = ?`,
    )
    .bind(programadoId, conductorId)
    .first<{
      estado: string;
      vigente: number;
      p_estado: string;
      conductor_preferido_id: string | null;
    }>();
  if (!f) return { disponible: false, motivo: 'vencida' };
  if (f.conductor_preferido_id === conductorId) return { disponible: true, tuya: true };
  if (f.p_estado !== 'programado') return { disponible: false, motivo: 'cancelada' };
  if (f.conductor_preferido_id || f.estado === 'tomada')
    return { disponible: false, motivo: 'tomada' };
  if (f.estado === 'rechazada') return { disponible: false, motivo: 'rechazada' };
  if (f.estado !== 'ofrecida' || f.vigente !== 1) return { disponible: false, motivo: 'vencida' };
  return { disponible: true, tuya: false };
}

/** La oferta quedó «vista» la primera vez que la app la trae (una escritura por oferta). */
export async function marcarOfertaProgramadaVista(
  db: D1Database,
  programadoId: string,
  conductorId: string,
) {
  await db
    .prepare(
      "UPDATE ofertas_programadas SET vista_en = datetime('now') WHERE programado_id = ? AND conductor_id = ? AND vista_en IS NULL",
    )
    .bind(programadoId, conductorId)
    .run()
    .catch((e: unknown) => console.error('programadas: no se pudo marcar como vista', e));
}
