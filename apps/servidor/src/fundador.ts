import { NOMBRE_PROMO_FUNDADOR, TEXTOS_PROMO_FUNDADOR } from '@tumbite/compartido';
import { SIN_COBRO_RECHAZADO } from './cobroRetenido';
import type { Env } from './env';
import { notificar } from './notificaciones';
import type { RegaloAplicado } from './regalosDivoox';
import { huellaTelefono, regaloDeOperacion } from './regalosDivoox';
import { ErrorDatos } from './validar';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia; reglas del tope cambiadas el mismo
 * día) — «El Aguinaldo Divoox» (el nombre vive SOLO en `@tumbite/compartido/aguinaldo`). Venezuela hoy
 * (Ciudad Guayana, `VE-BOL-GUAYANA`); la pieza sirve a cualquier zona.
 *
 * REGLA DE ORO: Divoox NO pone dinero. Nada se acredita a nadie: la primera carrera de cada cliente
 * nuevo la INVITA un Conductor Fundador (hasta `monto_max`, 2 US$). El cliente paga en mano solo lo
 * que pase; lo que sobra desaparece (no es saldo, no hay vuelto). Sin comisión sobre la parte invitada.
 *
 * - PRIMERO SE INVITA A LOS CONDUCTORES (12 dic 2026, Richard: «tiene que salir un banner y decir lo que
 *   hay y si acepta o no… Si todos aceptan, pues lanzamos la promoción»): el equipo abre la invitación
 *   en la zona (`fundador_convocatorias`) y avisa al celular de cada conductor aprobado. En Driver le
 *   sale el aviso con las condiciones, la casilla «Quiero ser Conductor Fundador», «Aceptar» y «Ahora
 *   no». SOLO quien acepta participa (`apuntado_en`). El panel cuenta en vivo quién fue avisado, lo vio,
 *   aceptó o dijo «Ahora no» (`fundador_respuestas`). Los CLIENTES no reciben nada hasta que el dueño
 *   la enciende (`encendida_en`).
 * - Quien acepta no puede salirse por su cuenta: se lo pide a su Gerente de Zona y el equipo lo saca
 *   desde el panel (`fundador_salidas`, con quién y cuándo). Un conductor sacado no recibe invitadas.
 * - `tope_conductores` (100) es el techo de PREMIOS Bronce: los primeros 100 que completan sus 20. No
 *   es un cupo de entrada. Los nombrados Bronce a mano van aparte (no gastan premio).
 * - Los clientes NO tienen tope: todo cliente nuevo de la zona tiene su invitación mientras la
 *   promoción viva (una por cuenta y por celular).
 * - Cada participante recibe como máximo `carreras_max` (20) invitadas en total y `tope_diario` (6) al
 *   día. Al completar las 20 (comprobadas como reales) sube a Bronce: 15 días sin cobro (una sola vez,
 *   su aguinaldo) y deja de recibirlas.
 * - La invitada solo se sirve si hay un Conductor Fundador con cupo libre y cerca; si no, el cliente
 *   ve que su invitación lo espera (no la pierde) y viaja normal o la pide más tarde.
 * - Reparto: entre los participantes cercanos, primero al que le faltan menos para las 20.
 * - Fin automático: cuando se entregan los 100 premios Bronce, o en la fecha tope (`vence_en`, 30 días
 *   desde el encendido, ajustable). Las invitaciones sin usar desaparecen («Promoción terminada»).
 *   Los 15 días ya dados corren completos.
 * - Las ofertas llegan sin marca. Los puntos de aquí (100 por carrera) no son dinero.
 */

export const CODIGO_FUNDADOR = 'DIVOOX-PRIMERA';
export const SERVICIOS_FUNDADOR = new Set(['moto', 'carro']);
/** Grados de latitud por kilómetro (el radio de búsqueda se guarda en km por ciudad). */
const GRADOS_POR_KM = 1 / 111;
/** La ubicación del conductor sirve si es de los últimos minutos. */
const MINUTOS_UBICACION = 15;
/** Una invitación sin usar se cuenta como «dormida» desde estos días (solo medición). */
const DIAS_DORMIDA = 3;

/** SQL: premios Bronce ganados en la zona `zona` completando las carreras (los nombrados a mano no cuentan). */
const SQL_PREMIADOS = (zona: string) => `(SELECT COUNT(*) FROM fundador_conductores cc
  WHERE cc.zona_id = ${zona} AND cc.bronce_en IS NOT NULL AND cc.nombrado_por IS NULL)`;

/**
 * SQL: ¿al conductor `col` se le puede ofrecer el programa en la zona `zona`? De esa zona, con la
 * cuenta activa, aprobado en Moto o Carro y sin haber sido sacado por el equipo.
 */
export const SQL_PUEDE = (col: string, zona: string) => `(
  EXISTS (SELECT 1 FROM repartidores pr JOIN usuarios pu ON pu.id = pr.usuario_id
           WHERE pr.usuario_id = ${col} AND pr.zona_id = ${zona} AND pu.activo = 1)
  AND EXISTS (SELECT 1 FROM habilitaciones ph WHERE ph.conductor_id = ${col}
               AND ph.servicio_id IN ('moto', 'carro') AND ph.estado = 'aprobada')
  AND NOT EXISTS (SELECT 1 FROM fundador_salidas ps WHERE ps.conductor_id = ${col}))`;

/** SQL: ¿participa? Se le puede ofrecer Y aceptó con su chulito. Solo a estos van las invitadas. */
export const SQL_PARTICIPA = (col: string, zona: string) => `(${SQL_PUEDE(col, zona)}
  AND EXISTS (SELECT 1 FROM fundador_conductores pa WHERE pa.conductor_id = ${col}
               AND pa.apuntado_en IS NOT NULL))`;

export type ZonaFundador = {
  zona_id: string;
  activa: number;
  encendida_en: string | null;
  tope_conductores: number;
  carreras_max: number;
  monto_max: number;
  tope_diario: number;
  radio_km: number;
  puntos_carrera: number;
  dias_sin_cobro: number;
  vence_en: string | null;
  terminada_en: string | null;
  zona_horaria: string | null;
};

export type NivelFundador = 'ninguno' | 'inicio' | 'bronce';

const sql = (d: Date) => d.toISOString().replace('T', ' ').slice(0, 19);

/** ¿La promoción está viva en esta zona ahora? */
export const viva = (z: ZonaFundador | null, ahora = new Date()): z is ZonaFundador =>
  !!z &&
  z.activa === 1 &&
  !!z.encendida_en &&
  !z.terminada_en &&
  (!z.vence_en || z.vence_en > sql(ahora));

/** El inicio del día de hoy en la ciudad, en UTC «AAAA-MM-DD HH:MM:SS» (para el tope diario). */
export function inicioDelDiaLocal(zonaHoraria: string | null, ahora = new Date()): string {
  const tz = zonaHoraria ?? 'America/Caracas';
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ahora);
  const v = (t: string) => Number(partes.find((p) => p.type === t)?.value ?? 0);
  const comoUtc = Date.UTC(
    v('year'),
    v('month') - 1,
    v('day'),
    v('hour'),
    v('minute'),
    v('second'),
  );
  const desfase = comoUtc - Math.floor(ahora.getTime() / 1000) * 1000;
  return sql(new Date(Date.UTC(v('year'), v('month') - 1, v('day')) - desfase));
}

/** ¿Está abierta la invitación a los conductores en esta zona? (Una lectura.) */
export async function convocatoriaAbierta(db: D1Database, zonaId: string) {
  const c = await db
    .prepare('SELECT abierta_en FROM fundador_convocatorias WHERE zona_id = ?')
    .bind(zonaId)
    .first<{ abierta_en: string }>();
  return c?.abierta_en ?? null;
}

/**
 * ¿Los conductores de la zona ven el programa y pueden aceptar? Con la invitación abierta (antes de
 * los clientes) o con la promoción viva; nunca cuando ya terminó.
 */
export const abiertaParaConductores = (
  z: ZonaFundador | null,
  convocadaEn: string | null,
  ahora = new Date(),
): boolean => {
  if (z?.terminada_en) return false;
  return viva(z, ahora) || !!convocadaEn;
};

export async function zonaFundador(db: D1Database, zonaId: string): Promise<ZonaFundador | null> {
  return db
    .prepare(
      `SELECT f.*, z.zona_horaria FROM fundador_zonas f LEFT JOIN zonas z ON z.id = f.zona_id
        WHERE f.zona_id = ?`,
    )
    .bind(zonaId)
    .first<ZonaFundador>();
}

/** El regalo como lo ven las apps (la tarjeta del precio ya sabe mostrarlo: tachado y «a pagar»). */
export const regaloFundador = (cubre: number, moneda: string, maximo = cubre): RegaloAplicado => ({
  codigo: CODIGO_FUNDADOR,
  nombreEs: TEXTOS_PROMO_FUNDADOR.es.tarjeta(maximo),
  nombreEn: TEXTOS_PROMO_FUNDADOR.en.tarjeta(maximo),
  tipo: 'monto',
  monto: cubre,
  moneda,
  bienvenida: true,
});

// ------------------------------------------------------------------ conductores

/** SQL: cuántas invitadas tomó el conductor `col` (desde `desde`, o en total sin él). */
const SQL_HECHAS = (col: string, desde?: string) =>
  `(SELECT COUNT(*) FROM fundador_viajes v JOIN operaciones o ON o.id = v.operacion_id
     WHERE o.conductor_id = ${col} AND v.estado <> 'liberado' AND v.tomado_en IS NOT NULL
       ${desde ? `AND v.tomado_en >= ${desde}` : ''})`;

/**
 * De estos conductores, los que pueden recibir una carrera invitada de esta zona ahora: participan,
 * por debajo de su total (20) y de su tope del día (6). Devuelve cuántas lleva cada uno (para que el
 * reparto prefiera al que le faltan menos). Una sola consulta.
 */
export async function conductoresParaInvitada(
  db: D1Database,
  ids: string[],
  zonaId: string,
  ahora = new Date(),
): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const z = await zonaFundador(db, zonaId);
  if (!viva(z, ahora)) return new Map();
  const desde = inicioDelDiaLocal(z.zona_horaria, ahora);
  const marcas = ids.map((_, i) => `?${i + 3}`).join(',');
  const { results } = await db
    .prepare(
      `SELECT r.usuario_id AS conductor_id, ${SQL_HECHAS('r.usuario_id')} AS hechas,
              ${SQL_HECHAS('r.usuario_id', '?1')} AS hoy
         FROM repartidores r
        WHERE r.usuario_id IN (${marcas}) AND ${SQL_PARTICIPA('r.usuario_id', '?2')}`,
    )
    .bind(desde, zonaId, ...ids)
    .all<{ conductor_id: string; hechas: number; hoy: number }>();
  const r = new Map<string, number>();
  for (const f of results)
    if (Number(f.hechas) < z.carreras_max && Number(f.hoy) < z.tope_diario)
      r.set(f.conductor_id, Number(f.hechas));
  return r;
}

/**
 * ¿Hay un Conductor Fundador con cupo, conectado, sin viaje y cerca de la recogida? Sin él la carrera
 * invitada no se sirve (nunca se manda a un conductor que no participa): el cliente la conserva.
 */
export async function hayFundadorCerca(
  db: D1Database,
  zonaId: string,
  origen: { lat: number; lng: number },
  radioKm: number,
  ahora = new Date(),
) {
  const { results } = await db
    .prepare(
      `SELECT r.usuario_id AS conductor_id FROM repartidores r
        WHERE r.zona_id = ?1 AND r.conectado = 1 AND r.pausado = 0
          AND r.lat BETWEEN ?2 - ?4 AND ?2 + ?4 AND r.lng BETWEEN ?3 - ?4 AND ?3 + ?4
          AND r.ubicacion_en > ?5
          AND ${SQL_PARTICIPA('r.usuario_id', '?1')}
          AND NOT EXISTS (SELECT 1 FROM operaciones o WHERE o.conductor_id = r.usuario_id
                            AND o.estado_general IN ('asignada', 'en_curso'))
        LIMIT 30`,
    )
    .bind(
      zonaId,
      origen.lat,
      origen.lng,
      Math.max(1, radioKm) * GRADOS_POR_KM,
      sql(new Date(ahora.getTime() - MINUTOS_UBICACION * 60_000)),
    )
    .all<{ conductor_id: string }>();
  if (!results.length) return false;
  const libres = await conductoresParaInvitada(
    db,
    results.map((r) => r.conductor_id),
    zonaId,
    ahora,
  );
  return libres.size > 0;
}

// ------------------------------------------------------------------ clientes

type Contexto = {
  clienteId: string;
  zonaId: string;
  servicio: string;
  moneda: string;
  /** Lo que pagaría el cliente (centavos). */
  total: number;
  /** La recogida (para saber si hay un Conductor Fundador libre cerca). */
  origen?: { lat: number; lng: number } | null;
};

/**
 * ¿Este cliente tiene su invitación en esta zona? (cliente NUEVO desde el encendido, celular
 * confirmado, sin carreras terminadas y sin haberla usado). No escribe nada.
 */
async function elegible(
  db: D1Database,
  p: Pick<Contexto, 'clienteId' | 'zonaId'>,
  z: ZonaFundador,
): Promise<{ tel: string } | null> {
  const u = await db
    .prepare(
      `SELECT u.telefono, u.creado_en, u.zona_id, u.rol, u.telefono_verificado_en,
              EXISTS (SELECT 1 FROM operaciones o WHERE o.cliente_id = u.id AND o.tipo_operacion = 'viaje_pasajero'
                        AND o.estado_general = 'terminada'
                        -- El viaje que el equipo rechazó no se hizo: no le quita su invitación.
                        AND ${SIN_COBRO_RECHAZADO('o.id')}) AS ya_viajo,
              EXISTS (SELECT 1 FROM fundador_viajes v WHERE v.cliente_id = u.id AND v.estado <> 'liberado') AS ya_invitado
         FROM usuarios u WHERE u.id = ?`,
    )
    .bind(p.clienteId)
    .first<{
      telefono: string | null;
      creado_en: string;
      zona_id: string | null;
      rol: string;
      telefono_verificado_en: string | null;
      ya_viajo: number;
      ya_invitado: number;
    }>();
  if (!u || u.rol !== 'cliente' || !u.telefono_verificado_en) return null;
  if (u.ya_viajo || u.ya_invitado) return null;
  if (!z.encendida_en || u.creado_en < z.encendida_en) return null;
  if (u.zona_id != null && u.zona_id !== p.zonaId) return null;
  const tel = await huellaTelefono(u.telefono);
  if (!tel) return null;
  // El mismo celular en otra cuenta ya la usó (o la tiene apartada): una por celular.
  const otro = await db
    .prepare('SELECT cliente_id FROM fundador_clientes WHERE huella_telefono = ?')
    .bind(tel)
    .first<{ cliente_id: string }>();
  if (otro && otro.cliente_id !== p.clienteId) return null;
  return { tel };
}

/**
 * Lo que vería el cliente al cotizar (sin escribir nada): la invitación aplicada si hay un Conductor
 * Fundador libre cerca, o `espera` si la tiene pero ahora no se puede servir.
 */
export async function revisarFundador(
  db: D1Database,
  p: Contexto,
): Promise<{ regalo: RegaloAplicado | null; espera: boolean }> {
  const nada = { regalo: null, espera: false };
  if (!SERVICIOS_FUNDADOR.has(p.servicio) || p.moneda !== 'USD' || !(p.total > 0)) return nada;
  const z = await zonaFundador(db, p.zonaId);
  if (!viva(z)) return nada;
  if (!(await elegible(db, p, z))) return nada;
  if (!p.origen || !(await hayFundadorCerca(db, p.zonaId, p.origen, Number(z.radio_km ?? 9))))
    return { regalo: null, espera: true };
  return {
    regalo: regaloFundador(Math.min(p.total, z.monto_max), p.moneda, z.monto_max),
    espera: false,
  };
}

export async function fundadorParaCliente(db: D1Database, p: Contexto) {
  return revisarFundador(db, p).catch((x: unknown) => {
    console.error('fundador: no se pudo revisar la carrera invitada', x);
    return { regalo: null, espera: false };
  });
}

/**
 * La tarjeta del inicio del cliente: su invitación (hasta cuánto) o «Promoción terminada» si la tenía
 * y la promoción cerró. Nunca es saldo. No escribe nada.
 */
export async function primeraCarreraDeCliente(db: D1Database, clienteId: string) {
  const u = await db
    .prepare('SELECT zona_id FROM usuarios WHERE id = ?')
    .bind(clienteId)
    .first<{ zona_id: string | null }>();
  if (!u?.zona_id) return null;
  const z = await zonaFundador(db, u.zona_id);
  if (!z || !z.encendida_en) return null;
  const e = await elegible(db, { clienteId, zonaId: u.zona_id }, z);
  if (!e) return null;
  const montoMax = z.monto_max;
  const terminada = z.terminada_en;
  if (viva(z)) return { estado: 'viva' as const, montoMax, moneda: 'USD' };
  return terminada ? { estado: 'terminada' as const, montoMax, moneda: 'USD' } : null;
}

/**
 * Aparta la carrera invitada para este viaje (solo si hay un Conductor Fundador libre cerca): marca el
 * celular del cliente y el viaje, en un solo lote. Devuelve el regalo o null.
 */
export async function apartarFundador(db: D1Database, p: Contexto & { operacionId: string }) {
  const r = await revisarFundador(db, p);
  if (!r.regalo) return null;
  const z = await zonaFundador(db, p.zonaId);
  const e = z ? await elegible(db, p, z) : null;
  if (!z || !e) return null;
  const [, viaje] = await db.batch([
    db
      .prepare(
        'INSERT OR IGNORE INTO fundador_clientes (cliente_id, zona_id, huella_telefono) VALUES (?, ?, ?)',
      )
      .bind(p.clienteId, p.zonaId, e.tel),
    db
      .prepare(
        `INSERT OR IGNORE INTO fundador_viajes (operacion_id, cliente_id, zona_id, cubre, maximo, moneda)
         SELECT ?1, ?2, ?3, ?4, ?6, ?5
          WHERE EXISTS (SELECT 1 FROM fundador_clientes WHERE cliente_id = ?2 AND huella_telefono = ?7)`,
      )
      .bind(p.operacionId, p.clienteId, p.zonaId, r.regalo.monto, p.moneda, z.monto_max, e.tel),
  ]);
  return viaje?.meta.changes ? r.regalo : null;
}

/** Lo que cubre la carrera invitada de esta operación (0 si no lo es). */
export async function fundadorDeOperacion(db: D1Database, operacionId: string) {
  const f = await db
    .prepare("SELECT cubre FROM fundador_viajes WHERE operacion_id = ? AND estado <> 'liberado'")
    .bind(operacionId)
    .first<{ cubre: number }>();
  return f ? Number(f.cubre) : 0;
}

/**
 * Lo que el pasajero NO paga en mano de esta operación: el regalo de Divoox más la carrera invitada.
 * Lo usan los cobros esperados (Pago Móvil y efectivo) para que nunca se le pida de más.
 */
export async function cubiertoSinPagar(db: D1Database, operacionId: string) {
  return (
    ((await regaloDeOperacion(db, operacionId))?.monto ?? 0) +
    (await fundadorDeOperacion(db, operacionId))
  );
}

/** SQL: lo que cubre la carrera invitada de la operación `o` (0 si no lo es). */
export const SQL_CUBRE_FUNDADOR = `COALESCE((SELECT fv.cubre FROM fundador_viajes fv
             WHERE fv.operacion_id = o.id AND fv.estado <> 'liberado'), 0)`;

/** Divoox no cobra comisión sobre la parte invitada: se descuenta de la base (nunca bajo cero). */
export function baseComisionConInvitada(base: number, cubre: number): number {
  if (!(cubre > 0)) return base;
  return Math.max(0, base - cubre);
}

/**
 * Al aceptar: si el viaje es una carrera invitada, solo la toma un Conductor Fundador que participa, por
 * debajo de su total y de su tope del día. La condición va en la MISMA sentencia que la marca.
 */
export async function tomarFundador(
  db: D1Database,
  operacionId: string,
  conductorId: string,
  ahora = new Date(),
): Promise<void> {
  const f = await db
    .prepare(
      `SELECT v.zona_id, z.tope_diario, z.carreras_max, zz.zona_horaria FROM fundador_viajes v
         JOIN fundador_zonas z ON z.zona_id = v.zona_id LEFT JOIN zonas zz ON zz.id = v.zona_id
        WHERE v.operacion_id = ? AND v.estado = 'apartado'`,
    )
    .bind(operacionId)
    .first<{
      zona_id: string;
      tope_diario: number;
      carreras_max: number;
      zona_horaria: string | null;
    }>();
  if (!f) return;
  const desde = inicioDelDiaLocal(f.zona_horaria, ahora);
  const otras = (extra: string) =>
    `(SELECT COUNT(*) FROM fundador_viajes x JOIN operaciones o ON o.id = x.operacion_id
       WHERE o.conductor_id = ?2 AND x.estado <> 'liberado' AND x.operacion_id <> ?1
         AND x.tomado_en IS NOT NULL ${extra})`;
  const r = await db
    .prepare(
      `UPDATE fundador_viajes SET tomado_en = ?3
        WHERE operacion_id = ?1 AND estado = 'apartado'
          AND ${SQL_PARTICIPA('?2', '?7')}
          AND ${otras('AND x.tomado_en >= ?4')} < ?5
          AND ${otras('')} < ?6`,
    )
    .bind(operacionId, conductorId, sql(ahora), desde, f.tope_diario, f.carreras_max, f.zona_id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esta oferta ya no está disponible.', undefined, 409);
}

/**
 * Al terminar: la carrera invitada cubre lo que costó de verdad hasta su tope (nunca más: lo que sobra
 * desaparece), el conductor gana sus puntos (una vez por viaje, solo si el viaje se comprobó como
 * real) y, al completar sus 20, sube a Bronce con sus 15 días sin cobro (una sola vez en la vida) si
 * quedan premios (los primeros 100). Con el último premio entregado, la promoción se apaga sola. Todo idempotente. Devuelve lo que
 * cubrió (el cliente paga en mano solo el resto) o null si no era carrera invitada.
 */
export async function cerrarFundador(
  db: D1Database,
  operacionId: string,
  p: { totalFinal: number; real: boolean },
  ahora = new Date(),
) {
  const ya = await db
    .prepare("SELECT cubre FROM fundador_viajes WHERE operacion_id = ? AND estado = 'terminado'")
    .bind(operacionId)
    .first<{ cubre: number }>();
  if (ya) return { conductorId: null, cubre: Number(ya.cubre) };
  const f = await db
    .prepare(
      `SELECT v.zona_id, v.maximo, o.conductor_id, z.puntos_carrera, z.carreras_max, z.dias_sin_cobro
         FROM fundador_viajes v JOIN operaciones o ON o.id = v.operacion_id
         JOIN fundador_zonas z ON z.zona_id = v.zona_id
        WHERE v.operacion_id = ? AND v.estado = 'apartado'`,
    )
    .bind(operacionId)
    .first<{
      zona_id: string;
      maximo: number;
      conductor_id: string | null;
      puntos_carrera: number;
      carreras_max: number;
      dias_sin_cobro: number;
    }>();
  if (!f || !f.conductor_id) return null;
  const cubre = Math.max(1, Math.min(Math.round(p.totalFinal), Number(f.maximo)));
  await db.batch([
    db
      .prepare(
        `UPDATE fundador_viajes SET estado = 'terminado', cerrado_en = ?2, conductor_id = ?3, cubre = ?4,
                sin_puntos = ?5
          WHERE operacion_id = ?1 AND estado = 'apartado'`,
      )
      .bind(operacionId, sql(ahora), f.conductor_id, cubre, p.real ? 0 : 1),
    ...sentenciasPuntos(db, operacionId, { ...f, conductor_id: f.conductor_id }, p.real, ahora),
  ]);
  return { conductorId: f.conductor_id, cubre };
}

const recontarPuntos = (db: D1Database, conductorId: string) =>
  db
    .prepare(
      `UPDATE fundador_conductores
          SET puntos = (SELECT COALESCE(SUM(p.puntos), 0) FROM fundador_puntos p WHERE p.conductor_id = ?1),
              carreras = (SELECT COUNT(*) FROM fundador_puntos p WHERE p.conductor_id = ?1)
        WHERE conductor_id = ?1`,
    )
    .bind(conductorId);

/** Los puntos de una carrera invitada, el Bronce al completarlas y el fin de la promoción. */
function sentenciasPuntos(
  db: D1Database,
  operacionId: string,
  f: {
    zona_id: string;
    conductor_id: string;
    puntos_carrera: number;
    carreras_max: number;
    dias_sin_cobro: number;
  },
  real: boolean,
  ahora: Date,
) {
  const hasta = sql(new Date(ahora.getTime() + f.dias_sin_cobro * 86_400_000));
  return [
    db
      .prepare(
        `INSERT OR IGNORE INTO fundador_puntos (operacion_id, conductor_id, puntos)
         SELECT ?1, ?2, ?3 WHERE ?4 = 1`,
      )
      .bind(operacionId, f.conductor_id, f.puntos_carrera, real ? 1 : 0),
    recontarPuntos(db, f.conductor_id),
    // Bronce al completar sus carreras: su aguinaldo (los días sin cobro), una sola vez en la vida, y
    // solo mientras queden premios (los primeros `tope_conductores` de la zona que completan).
    db
      .prepare(
        `UPDATE fundador_conductores
            SET bronce_en = COALESCE(bronce_en, ?2),
                sin_cobro_desde = CASE WHEN sin_cobro_hasta IS NULL THEN ?2 ELSE sin_cobro_desde END,
                sin_cobro_hasta = COALESCE(sin_cobro_hasta, ?3)
          WHERE conductor_id = ?1 AND carreras >= ?4 AND bronce_en IS NULL
            AND ${SQL_PREMIADOS('?5')} < (SELECT tope_conductores FROM fundador_zonas WHERE zona_id = ?5)`,
      )
      .bind(f.conductor_id, sql(ahora), hasta, f.carreras_max, f.zona_id),
    // Fin automático: se entregaron todos los premios Bronce.
    db
      .prepare(
        `UPDATE fundador_zonas SET activa = 0, terminada_en = ?2, actualizado_en = ?2
          WHERE zona_id = ?1 AND terminada_en IS NULL
            AND ${SQL_PREMIADOS('?1')} >= fundador_zonas.tope_conductores`,
      )
      .bind(f.zona_id, sql(ahora)),
  ];
}

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR: el equipo rechazó el cobro del viaje. La invitación vuelve al cliente y
 * la carrera deja de contarle al conductor (ni puntos ni cupo). Un Bronce ya entregado no se quita.
 */
export async function devolverInvitada(db: D1Database, operacionId: string, conductorId: string) {
  await db.batch([
    db
      .prepare(
        `UPDATE fundador_viajes SET estado = 'liberado', cerrado_en = datetime('now'), motivo = 'revision_rechazada'
          WHERE operacion_id = ? AND estado IN ('apartado', 'terminado')`,
      )
      .bind(operacionId),
    db.prepare('DELETE FROM fundador_puntos WHERE operacion_id = ?').bind(operacionId),
    recontarPuntos(db, conductorId),
  ]);
}

/** El equipo aprobó el cobro: la invitación queda usada y el conductor recibe los puntos que esperaban. */
export async function confirmarInvitada(
  db: D1Database,
  operacionId: string,
  ahora = new Date(),
): Promise<void> {
  const f = await db
    .prepare(
      `SELECT v.zona_id, v.conductor_id, z.puntos_carrera, z.carreras_max, z.dias_sin_cobro
         FROM fundador_viajes v JOIN fundador_zonas z ON z.zona_id = v.zona_id
        WHERE v.operacion_id = ? AND v.estado = 'terminado' AND v.sin_puntos = 1 AND v.conductor_id IS NOT NULL`,
    )
    .bind(operacionId)
    .first<{
      zona_id: string;
      conductor_id: string;
      puntos_carrera: number;
      carreras_max: number;
      dias_sin_cobro: number;
    }>();
  if (!f) return;
  await db.batch([
    db
      .prepare('UPDATE fundador_viajes SET sin_puntos = 0 WHERE operacion_id = ?')
      .bind(operacionId),
    ...sentenciasPuntos(db, operacionId, f, true, ahora),
  ]);
}

/** ¿Divoox no le cobra nada a este conductor ahora (su aguinaldo de Bronce)? */
export async function sinCobroVigente(
  db: D1Database,
  conductorId: string,
  ahora = new Date(),
): Promise<boolean> {
  const f = await db
    .prepare(
      'SELECT 1 FROM fundador_conductores WHERE conductor_id = ? AND sin_cobro_hasta > ? AND sin_cobro_desde <= ?',
    )
    .bind(conductorId, sql(ahora), sql(ahora))
    .first()
    .catch((e: unknown) => {
      console.error('fundador: no se pudo leer los días sin cobro', e);
      return null;
    });
  return Boolean(f);
}

export const nivelDe = (f: { carreras: number; bronce_en: string | null } | null): NivelFundador =>
  !f ? 'ninguno' : f.bronce_en ? 'bronce' : f.carreras > 0 ? 'inicio' : 'ninguno';

/** El título que ven los clientes en el perfil del conductor (o null). */
export async function tituloFundador(db: D1Database, conductorId: string) {
  const f = await db
    .prepare('SELECT carreras, bronce_en FROM fundador_conductores WHERE conductor_id = ?')
    .bind(conductorId)
    .first<{ carreras: number; bronce_en: string | null }>()
    .catch((e: unknown) => {
      console.error('fundador: no se pudo leer el título del conductor', conductorId, e);
      return null;
    });
  const n = nivelDe(f);
  return n === 'ninguno' ? null : n;
}

/**
 * Lo que ve el conductor en su app. `mostrarAviso`: la invitación con sus condiciones, que Driver
 * abre sola mientras no haya respondido. `invitacion`: la puede aceptar (también después de «Ahora
 * no», desde la tarjeta de Inicio). Aceptado, ve su nivel y sus puntos; nunca un botón de salir.
 */
export async function estadoConductorFundador(
  db: D1Database,
  conductorId: string,
  ahora = new Date(),
) {
  const r = await db
    .prepare(
      `SELECT r.zona_id, ${SQL_PUEDE('r.usuario_id', 'r.zona_id')} AS puede,
              EXISTS (SELECT 1 FROM fundador_salidas s WHERE s.conductor_id = r.usuario_id) AS sacado,
              (SELECT abierta_en FROM fundador_convocatorias fc WHERE fc.zona_id = r.zona_id) AS convocada_en,
              fr.respuesta, fr.visto_en
         FROM repartidores r LEFT JOIN fundador_respuestas fr ON fr.conductor_id = r.usuario_id
        WHERE r.usuario_id = ?`,
    )
    .bind(conductorId)
    .first<{
      zona_id: string;
      puede: number;
      sacado: number;
      convocada_en: string | null;
      respuesta: 'acepta' | 'ahora_no' | null;
      visto_en: string | null;
    }>();
  if (!r) return null;
  const z = await zonaFundador(db, r.zona_id);
  const f = await db
    .prepare(
      `SELECT c.apuntado_en, c.puntos, c.carreras, c.bronce_en, c.sin_cobro_desde, c.sin_cobro_hasta,
              ${SQL_HECHAS('c.conductor_id')} AS hechas
         FROM fundador_conductores c WHERE c.conductor_id = ?`,
    )
    .bind(conductorId)
    .first<{
      apuntado_en: string | null;
      puntos: number;
      carreras: number;
      bronce_en: string | null;
      sin_cobro_desde: string | null;
      sin_cobro_hasta: string | null;
      hechas: number;
    }>();
  const activa = viva(z, ahora);
  const abierta = abiertaParaConductores(z, r.convocada_en, ahora);
  const puede = Number(r.puede) === 1;
  const sacado = Number(r.sacado) === 1;
  // Aceptó (y el equipo no lo sacó): es Conductor Fundador aunque los clientes todavía no lo vean.
  const apuntado = puede && !!f?.apuntado_en;
  const invitacion = abierta && puede && !apuntado;
  const bronce = f?.bronce_en != null;
  const titulo = !!f && (bronce || Number(f.carreras) > 0);
  // Ni invitado, ni aceptado con el programa abierto, ni con un título que mostrar: nada.
  if (!invitacion && !(apuntado && abierta) && !titulo) return null;
  const premiados = Number(
    (
      await db
        .prepare(`SELECT ${SQL_PREMIADOS('?1')} AS n`)
        .bind(r.zona_id)
        .first<{ n: number }>()
    )?.n ?? 0,
  );
  const ahoraSql = sql(ahora);
  return {
    zonaId: r.zona_id,
    // La promoción ya llega a los clientes (las carreras invitadas corren).
    activa,
    // Los conductores ya pueden verla y aceptar (invitación abierta o promoción viva).
    abierta,
    apuntado,
    invitacion,
    // Driver abre el aviso solo mientras no haya respondido; después de «Ahora no» queda la tarjeta.
    mostrarAviso: invitacion && r.respuesta == null,
    respuesta: r.respuesta,
    visto: r.visto_en != null,
    sacado,
    apuntadoEn: f?.apuntado_en ?? null,
    puntos: Number(f?.puntos ?? 0),
    carreras: Number(f?.carreras ?? 0),
    hechas: Number(f?.hechas ?? 0),
    nivel: nivelDe(f ? { carreras: Number(f.carreras), bronce_en: f.bronce_en } : null),
    carrerasMax: Number(z?.carreras_max ?? 20),
    puntosCarrera: Number(z?.puntos_carrera ?? 100),
    montoMax: Number(z?.monto_max ?? 200),
    topeDiario: Number(z?.tope_diario ?? 6),
    diasSinCobro: Number(z?.dias_sin_cobro ?? 15),
    venceEn: activa ? (z?.vence_en ?? null) : null,
    premiosTope: Number(z?.tope_conductores ?? 100),
    premiosLibres: Math.max(0, Number(z?.tope_conductores ?? 100) - premiados),
    sinCobroHasta:
      f?.sin_cobro_hasta && f.sin_cobro_hasta > ahoraSql && (f.sin_cobro_desde ?? '') <= ahoraSql
        ? f.sin_cobro_hasta
        : null,
  };
}

const NO_ABIERTO = 'Este programa no está abierto en tu ciudad.';

/** La invitación que el conductor puede responder ahora, o el error claro de por qué no. */
async function invitacionVigente(db: D1Database, conductorId: string) {
  const e = await estadoConductorFundador(db, conductorId);
  if (e?.sacado)
    throw new ErrorDatos(
      'El equipo te sacó del programa. Si quieres volver, habla con tu Gerente de Zona.',
      undefined,
      409,
    );
  if (!e || !e.abierta) throw new ErrorDatos(NO_ABIERTO, undefined, 409);
  if (!e.apuntado && !e.invitacion)
    throw new ErrorDatos(
      'El programa es para conductores aprobados en Moto o Carro. Termina tu registro para entrar.',
      undefined,
      409,
    );
  return e;
}

const SQL_RESPUESTA = `INSERT INTO fundador_respuestas (conductor_id, zona_id, respuesta, respondido_en)
  VALUES (?1, ?2, ?3, datetime('now'))
  ON CONFLICT(conductor_id) DO UPDATE SET zona_id = excluded.zona_id, respuesta = excluded.respuesta,
    respondido_en = excluded.respondido_en`;

/**
 * Acepta con su chulito «Quiero ser Conductor Fundador»: desde ahora participa (sin cupo de entrada).
 * Aceptar dos veces no cambia nada. No existe el camino de vuelta para el conductor.
 */
export async function apuntarConductor(db: D1Database, conductorId: string) {
  const e = await invitacionVigente(db, conductorId);
  if (e.apuntado) return e;
  await db.batch([
    db
      .prepare(
        `INSERT INTO fundador_conductores (conductor_id, zona_id, apuntado_en) VALUES (?1, ?2, datetime('now'))
         ON CONFLICT(conductor_id) DO UPDATE SET apuntado_en = COALESCE(fundador_conductores.apuntado_en, datetime('now')),
           zona_id = COALESCE(fundador_conductores.zona_id, excluded.zona_id)`,
      )
      .bind(conductorId, e.zonaId),
    db.prepare(SQL_RESPUESTA).bind(conductorId, e.zonaId, 'acepta'),
  ]);
  return estadoConductorFundador(db, conductorId);
}

/** «Ahora no»: el aviso no se vuelve a abrir solo; la tarjeta de Inicio le deja aceptar después. */
export async function ahoraNoConductor(db: D1Database, conductorId: string) {
  const e = await invitacionVigente(db, conductorId);
  if (e.apuntado)
    throw new ErrorDatos(
      'Ya eres Conductor Fundador. Si quieres salirte, habla con tu Gerente de Zona.',
      undefined,
      409,
    );
  await db.prepare(SQL_RESPUESTA).bind(conductorId, e.zonaId, 'ahora_no').run();
  return estadoConductorFundador(db, conductorId);
}

/** Driver mostró el aviso: se anota UNA vez (para el contador del panel). Mirar otra vez no escribe. */
export async function vistoConductor(db: D1Database, conductorId: string) {
  const e = await estadoConductorFundador(db, conductorId);
  if (!e?.invitacion || e.visto) return { ok: true };
  await db
    .prepare(
      `INSERT INTO fundador_respuestas (conductor_id, zona_id, visto_en) VALUES (?1, ?2, datetime('now'))
       ON CONFLICT(conductor_id) DO UPDATE SET visto_en = COALESCE(fundador_respuestas.visto_en, excluded.visto_en)`,
    )
    .bind(conductorId, e.zonaId)
    .run();
  return { ok: true };
}

/** Avisos al celular por vuelta del botón (el panel dice cuántos quedan y se toca otra vez). */
export const AVISOS_FUNDADOR_POR_VUELTA = 150;

export const avisoInvitacionFundador = (i: 'es' | 'en') =>
  i === 'en'
    ? {
        titulo: NOMBRE_PROMO_FUNDADOR.en,
        cuerpo:
          'You can become a Founding Driver in your city. Open Divoox Driver to read the promotion and decide.',
        datos: { tipo: 'fundador_invitacion' },
      }
    : {
        titulo: NOMBRE_PROMO_FUNDADOR.es,
        cuerpo:
          'Puedes ser Conductor Fundador en tu ciudad. Abre Divoox Driver, lee la promoción y decide.',
        datos: { tipo: 'fundador_invitacion' },
      };

/**
 * El equipo abre la invitación en una zona (antes de los clientes) y avisa al celular a cada conductor
 * que puede aceptar y todavía no fue avisado. Cada uno se marca ANTES de mandar: un doble toque no
 * avisa dos veces. Los clientes no ven nada hasta que el dueño enciende la zona.
 */
export async function convocarConductores(
  env: Env,
  db: D1Database,
  p: { zonaId: string; autorId: string; motivo: string },
) {
  const z = await zonaFundador(db, p.zonaId);
  if (z?.terminada_en)
    throw new ErrorDatos(
      'Esta promoción ya terminó en esta ciudad y no se vuelve a encender.',
      undefined,
      409,
    );
  await db.batch([
    // La zona nace con los valores de fábrica, apagada para clientes.
    db
      .prepare('INSERT OR IGNORE INTO fundador_zonas (zona_id, activa) VALUES (?, 0)')
      .bind(p.zonaId),
    db
      .prepare(
        'INSERT OR IGNORE INTO fundador_convocatorias (zona_id, abierta_por, motivo) VALUES (?, ?, ?)',
      )
      .bind(p.zonaId, p.autorId, p.motivo.slice(0, 300)),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'fundador_convocar', ?, NULL, ?)`,
      )
      .bind(p.autorId, `fundador_zonas:${p.zonaId}`, JSON.stringify({ motivo: p.motivo })),
  ]);
  const pendientes = `FROM repartidores r WHERE r.zona_id = ?1 AND ${SQL_PUEDE('r.usuario_id', '?1')}
      AND NOT EXISTS (SELECT 1 FROM fundador_conductores c WHERE c.conductor_id = r.usuario_id AND c.apuntado_en IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM fundador_respuestas fr WHERE fr.conductor_id = r.usuario_id
                        AND (fr.avisado_en IS NOT NULL OR fr.respuesta IS NOT NULL))`;
  const { results } = await db
    .prepare(`SELECT r.usuario_id AS id ${pendientes} LIMIT ?2`)
    .bind(p.zonaId, AVISOS_FUNDADOR_POR_VUELTA)
    .all<{ id: string }>();
  let avisados = 0;
  for (const c of results) {
    const marca = await db
      .prepare(
        `INSERT INTO fundador_respuestas (conductor_id, zona_id, avisado_en) VALUES (?1, ?2, datetime('now'))
         ON CONFLICT(conductor_id) DO UPDATE SET avisado_en = datetime('now')
           WHERE fundador_respuestas.avisado_en IS NULL`,
      )
      .bind(c.id, p.zonaId)
      .run();
    if (!marca.meta.changes) continue;
    avisados++;
    await notificar(env, db, { id: c.id, app: 'repartidor' }, (i) =>
      avisoInvitacionFundador(i),
    ).catch((e: unknown) => console.error('fundador: no salió el aviso de la invitación', c.id, e));
  }
  const quedan = Number(
    (await db.prepare(`SELECT COUNT(*) AS n ${pendientes}`).bind(p.zonaId).first<{ n: number }>())
      ?.n ?? 0,
  );
  return { avisados, quedan };
}

/**
 * La salida existe solo por administración: el conductor que no quiere participar se lo dice a su
 * Gerente de Zona y el equipo lo saca desde el panel, con motivo. Queda quién y cuándo (en su fila y
 * en la auditoría). Sacado, no recibe más carreras invitadas; lo ya hecho (título, puntos, aguinaldo
 * en curso) se queda. `incluir` lo vuelve a meter si fue un error.
 */
export async function sacarConductorFundador(
  db: D1Database,
  p: { conductorId: string; autorId: string; motivo: string },
) {
  const c = await db
    .prepare(
      `SELECT r.zona_id FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id
        WHERE r.usuario_id = ? AND u.rol = 'repartidor'`,
    )
    .bind(p.conductorId)
    .first<{ zona_id: string }>();
  if (!c) throw new ErrorDatos('No encontramos a ese conductor.', 'conductorId', 404);
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO fundador_salidas (conductor_id, zona_id, sacado_por, motivo)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(p.conductorId, c.zona_id, p.autorId, p.motivo.slice(0, 300)),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'fundador_sacar', ?, NULL, ?)`,
      )
      .bind(p.autorId, `usuarios:${p.conductorId}`, JSON.stringify({ motivo: p.motivo })),
  ]);
}

export async function incluirConductorFundador(
  db: D1Database,
  p: { conductorId: string; autorId: string; motivo: string },
) {
  const antes = await db
    .prepare('SELECT * FROM fundador_salidas WHERE conductor_id = ?')
    .bind(p.conductorId)
    .first<Record<string, unknown>>();
  if (!antes) throw new ErrorDatos('Ese conductor ya participa.', 'conductorId', 409);
  await db.batch([
    db.prepare('DELETE FROM fundador_salidas WHERE conductor_id = ?').bind(p.conductorId),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'fundador_incluir', ?, ?, ?)`,
      )
      .bind(
        p.autorId,
        `usuarios:${p.conductorId}`,
        JSON.stringify(antes),
        JSON.stringify({ motivo: p.motivo }),
      ),
  ]);
}

/**
 * La vuelta de cada hora: las invitadas apartadas en un viaje que ya no se hará vuelven al cliente, y
 * la promoción que pasó su fecha tope termina (sus invitaciones sin usar desaparecen).
 */
export async function barrerFundador(db: D1Database) {
  const [r] = await db.batch([
    db.prepare(
      `UPDATE fundador_viajes SET estado = 'liberado', cerrado_en = datetime('now'), motivo = 'barrido'
        WHERE estado = 'apartado' AND operacion_id IN (
          SELECT o.id FROM operaciones o WHERE o.estado_general IN ('cancelada', 'sin_conductor', 'no_show'))`,
    ),
    db.prepare(
      `UPDATE fundador_zonas SET activa = 0, terminada_en = datetime('now'), actualizado_en = datetime('now')
        WHERE terminada_en IS NULL AND vence_en IS NOT NULL AND vence_en <= datetime('now')`,
    ),
  ]);
  return Number(r?.meta.changes ?? 0);
}

// ------------------------------------------------------------------ panel (solo el dueño cambia)

export type CambioZonaFundador = {
  zonaId: string;
  activa: boolean;
  topeConductores: number;
  carrerasMax: number;
  montoMax: number;
  topeDiario: number;
  radioKm: number;
  /** Fecha tope «AAAA-MM-DD HH:MM:SS» (UTC); null = la que tenía, o 30 días desde el encendido. */
  venceEn: string | null;
};

export async function guardarZonaFundador(
  db: D1Database,
  autorId: string,
  p: CambioZonaFundador & { motivo: string },
) {
  const antes = await zonaFundador(db, p.zonaId);
  if (antes?.terminada_en)
    throw new ErrorDatos(
      'Esta promoción ya terminó en esta ciudad y no se vuelve a encender.',
      undefined,
      409,
    );
  await db.batch([
    db
      .prepare(
        `INSERT INTO fundador_zonas (zona_id, activa, encendida_en, tope_conductores, carreras_max, monto_max,
                                     tope_diario, vence_en, actualizado_por, radio_km)
         VALUES (?1, ?2, CASE WHEN ?2 = 1 THEN datetime('now') END, ?3, ?4, ?5, ?6,
                 CASE WHEN ?7 IS NOT NULL THEN ?7 WHEN ?2 = 1 THEN datetime('now', '+30 days') END, ?8, ?9)
         ON CONFLICT(zona_id) DO UPDATE SET activa = excluded.activa,
           encendida_en = COALESCE(fundador_zonas.encendida_en, CASE WHEN excluded.activa = 1 THEN datetime('now') END),
           tope_conductores = excluded.tope_conductores, carreras_max = excluded.carreras_max,
           monto_max = excluded.monto_max, tope_diario = excluded.tope_diario,
           radio_km = excluded.radio_km,
           vence_en = COALESCE(?7, fundador_zonas.vence_en,
                               CASE WHEN excluded.activa = 1 THEN datetime('now', '+30 days') END),
           actualizado_en = datetime('now'), actualizado_por = excluded.actualizado_por`,
      )
      .bind(
        p.zonaId,
        p.activa ? 1 : 0,
        p.topeConductores,
        p.carrerasMax,
        p.montoMax,
        p.topeDiario,
        p.venceEn,
        autorId,
        p.radioKm,
      ),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'promo_fundador', ?, ?, ?)`,
      )
      .bind(
        autorId,
        `fundador_zonas:${p.zonaId}`,
        antes ? JSON.stringify(antes) : null,
        JSON.stringify(p),
      ),
  ]);
  return zonaFundador(db, p.zonaId);
}

/**
 * «Nombrar Conductor Fundador Bronce» (premio del Gerente de Zona; lo ejecuta el dueño): busca al
 * conductor por su celular, lo pasa a Bronce y le da su aguinaldo (los días sin cobro) desde hoy, una
 * sola vez en la vida. No gasta cupo ni lo apunta a invitar carreras.
 */
export async function nombrarBronce(
  db: D1Database,
  p: { telefono: string; autorId: string; motivo: string; zonaId: string },
  ahora = new Date(),
) {
  const digitos = p.telefono.replace(/\D/g, '');
  if (digitos.length < 7)
    throw new ErrorDatos('Escribe el celular completo del conductor.', 'telefono', 422);
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.telefono, r.zona_id FROM usuarios u JOIN repartidores r ON r.usuario_id = u.id
        WHERE u.rol = 'repartidor' AND u.telefono IS NOT NULL
          AND substr(replace(replace(replace(u.telefono, '+', ''), ' ', ''), '-', ''), -10) = ?
        LIMIT 2`,
    )
    .bind(digitos.slice(-10))
    .all<{ id: string; nombre: string; telefono: string; zona_id: string }>();
  const c = results[0];
  if (!c) throw new ErrorDatos('No encontramos un conductor con ese celular.', 'telefono', 404);
  if (results.length > 1)
    throw new ErrorDatos(
      'Hay más de un conductor con ese celular. Escríbelo completo, con el código del país.',
      'telefono',
      409,
    );
  const z = await zonaFundador(db, p.zonaId);
  const dias = z?.dias_sin_cobro ?? 15;
  const ahoraSql = sql(ahora);
  const hasta = sql(new Date(ahora.getTime() + dias * 86_400_000));
  await db.batch([
    db
      .prepare(
        `INSERT INTO fundador_conductores (conductor_id, zona_id, bronce_en, sin_cobro_desde, sin_cobro_hasta, nombrado_por, nombrado_motivo)
         VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6)
         ON CONFLICT(conductor_id) DO UPDATE SET
           bronce_en = COALESCE(fundador_conductores.bronce_en, excluded.bronce_en),
           sin_cobro_desde = CASE WHEN fundador_conductores.sin_cobro_hasta IS NULL THEN excluded.sin_cobro_desde ELSE fundador_conductores.sin_cobro_desde END,
           sin_cobro_hasta = COALESCE(fundador_conductores.sin_cobro_hasta, excluded.sin_cobro_hasta),
           nombrado_por = COALESCE(fundador_conductores.nombrado_por, excluded.nombrado_por),
           nombrado_motivo = COALESCE(fundador_conductores.nombrado_motivo, excluded.nombrado_motivo)`,
      )
      .bind(c.id, c.zona_id ?? p.zonaId, ahoraSql, hasta, p.autorId, p.motivo.slice(0, 300)),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'fundador_bronce', ?, NULL, ?)`,
      )
      .bind(
        p.autorId,
        `usuarios:${c.id}`,
        JSON.stringify({ motivo: p.motivo, telefono: c.telefono }),
      ),
  ]);
  const f = await db
    .prepare(
      'SELECT bronce_en, sin_cobro_desde, sin_cobro_hasta FROM fundador_conductores WHERE conductor_id = ?',
    )
    .bind(c.id)
    .first<{ bronce_en: string; sin_cobro_desde: string | null; sin_cobro_hasta: string | null }>();
  return {
    conductorId: c.id,
    nombre: c.nombre,
    bronceEn: f?.bronce_en ?? ahoraSql,
    sinCobroHasta: f?.sin_cobro_hasta ?? null,
    // Si ya tuvo sus días sin cobro antes, no se le vuelven a dar.
    diasNuevos: f?.sin_cobro_desde === ahoraSql,
  };
}

/**
 * El panel: cada zona con su invitación a los conductores (avisados, lo vieron, aceptaron, «Ahora no»,
 * sin responder), los premios Bronce entregados, los sacados, las invitaciones (vivas, usadas y dormidas: solo medición) y los conductores con sus
 * carreras y si participan.
 */
export async function resumenFundador(db: D1Database) {
  const nuevos = `FROM usuarios u WHERE u.rol = 'cliente' AND u.zona_id = f.zona_id
                    AND f.encendida_en IS NOT NULL AND u.creado_en >= f.encendida_en
                    AND u.telefono_verificado_en IS NOT NULL
                    AND NOT EXISTS (SELECT 1 FROM fundador_viajes v WHERE v.cliente_id = u.id AND v.estado <> 'liberado')
                    AND NOT EXISTS (SELECT 1 FROM operaciones o WHERE o.cliente_id = u.id
                                      AND o.tipo_operacion = 'viaje_pasajero' AND o.estado_general = 'terminada')`;
  const { results: zonas } = await db
    .prepare(
      `SELECT f.*, z.nombre AS zona_nombre,
              (SELECT COUNT(*) FROM repartidores r WHERE r.zona_id = f.zona_id
                 AND ${SQL_PARTICIPA('r.usuario_id', 'f.zona_id')}) AS participantes,
              (SELECT COUNT(*) FROM repartidores r WHERE r.zona_id = f.zona_id
                 AND ${SQL_PUEDE('r.usuario_id', 'f.zona_id')}) AS pueden,
              fc.abierta_en AS convocada_en,
              -- El contador cuenta solo entre los que pueden aceptar hoy (un sacado o un desaprobado
              -- ya no suma a «avisados» ni a «lo vieron»: nunca más avisados que los que pueden).
              (SELECT COUNT(*) FROM fundador_respuestas fr WHERE fr.zona_id = f.zona_id AND fr.avisado_en IS NOT NULL
                 AND ${SQL_PUEDE('fr.conductor_id', 'f.zona_id')}) AS avisados,
              (SELECT COUNT(*) FROM fundador_respuestas fr WHERE fr.zona_id = f.zona_id
                 AND (fr.visto_en IS NOT NULL OR fr.respuesta IS NOT NULL)
                 AND ${SQL_PUEDE('fr.conductor_id', 'f.zona_id')}) AS vieron,
              (SELECT COUNT(*) FROM fundador_respuestas fr
                WHERE fr.zona_id = f.zona_id AND fr.respuesta = 'ahora_no'
                  AND ${SQL_PUEDE('fr.conductor_id', 'f.zona_id')}
                  AND NOT EXISTS (SELECT 1 FROM fundador_conductores c WHERE c.conductor_id = fr.conductor_id
                                    AND c.apuntado_en IS NOT NULL)) AS ahora_no,
              ${SQL_PREMIADOS('f.zona_id')} AS premiados,
              (SELECT COUNT(*) FROM fundador_salidas s WHERE s.zona_id = f.zona_id) AS sacados,
              (SELECT COUNT(*) FROM fundador_conductores c WHERE c.zona_id = f.zona_id AND c.bronce_en IS NOT NULL) AS bronce,
              (SELECT COUNT(*) FROM fundador_viajes v WHERE v.zona_id = f.zona_id AND v.estado = 'terminado') AS usadas,
              (SELECT COUNT(*) FROM fundador_viajes v WHERE v.zona_id = f.zona_id AND v.estado = 'apartado') AS en_curso,
              (SELECT COALESCE(SUM(v.cubre), 0) FROM fundador_viajes v WHERE v.zona_id = f.zona_id AND v.estado = 'terminado') AS invitado,
              CASE WHEN f.terminada_en IS NULL THEN (SELECT COUNT(*) ${nuevos}) ELSE 0 END AS vivas,
              CASE WHEN f.terminada_en IS NULL
                   THEN (SELECT COUNT(*) ${nuevos} AND u.creado_en <= datetime('now', '-${DIAS_DORMIDA} days'))
                   ELSE 0 END AS dormidas
         FROM fundador_zonas f LEFT JOIN zonas z ON z.id = f.zona_id
         LEFT JOIN fundador_convocatorias fc ON fc.zona_id = f.zona_id ORDER BY f.zona_id`,
    )
    .all<Record<string, unknown>>();
  const { results: conductores } = await db
    .prepare(
      `SELECT u.id AS conductor_id, u.nombre, u.telefono, r.zona_id, c.apuntado_en,
              COALESCE(c.puntos, 0) AS puntos, COALESCE(c.carreras, 0) AS carreras, c.bronce_en,
              c.sin_cobro_hasta, c.nombrado_por IS NOT NULL AS nombrado, ${SQL_HECHAS('u.id')} AS hechas,
              ${SQL_PARTICIPA('u.id', 'r.zona_id')} AS participa,
              s.sacado_en, s.motivo AS sacado_motivo, su.nombre AS sacado_por,
              fr.respuesta, fr.respondido_en, fr.visto_en, fr.avisado_en
         FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id
         LEFT JOIN fundador_respuestas fr ON fr.conductor_id = u.id
         LEFT JOIN fundador_conductores c ON c.conductor_id = u.id
         LEFT JOIN fundador_salidas s ON s.conductor_id = u.id
         LEFT JOIN usuarios su ON su.id = s.sacado_por
        WHERE r.zona_id IN (SELECT zona_id FROM fundador_zonas) AND u.rol = 'repartidor'
          AND (c.conductor_id IS NOT NULL OR s.conductor_id IS NOT NULL
               OR EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = u.id
                            AND h.servicio_id IN ('moto', 'carro') AND h.estado = 'aprobada'))
        ORDER BY c.apuntado_en IS NULL, COALESCE(c.carreras, 0) DESC, u.nombre LIMIT 500`,
    )
    .all<Record<string, unknown>>();
  const texto = (x: unknown) => (x == null ? null : String(x as string));
  return {
    zonas: zonas.map((z) => ({
      zonaId: String(z.zona_id),
      zonaNombre: String((z.zona_nombre ?? z.zona_id) as string),
      activa: Number(z.activa) === 1 && z.terminada_en == null,
      encendidaEn: texto(z.encendida_en),
      venceEn: texto(z.vence_en),
      terminadaEn: texto(z.terminada_en),
      topeConductores: Number(z.tope_conductores),
      participantes: Number(z.participantes),
      // La invitación a los conductores (antes de los clientes) y su contador en vivo.
      convocadaEn: texto(z.convocada_en),
      pueden: Number(z.pueden),
      avisados: Number(z.avisados),
      vieron: Number(z.vieron),
      ahoraNo: Number(z.ahora_no),
      sinResponder: Math.max(0, Number(z.pueden) - Number(z.participantes) - Number(z.ahora_no)),
      premiados: Number(z.premiados),
      premiosCompletos: Number(z.premiados) >= Number(z.tope_conductores),
      sacados: Number(z.sacados),
      bronce: Number(z.bronce),
      carrerasMax: Number(z.carreras_max),
      montoMax: Number(z.monto_max),
      topeDiario: Number(z.tope_diario),
      radioKm: Number(z.radio_km),
      usadas: Number(z.usadas),
      enCurso: Number(z.en_curso),
      invitado: Number(z.invitado),
      vivas: Number(z.vivas),
      dormidas: Number(z.dormidas),
    })),
    conductores: conductores.map((c) => ({
      conductorId: String(c.conductor_id),
      nombre: String(c.nombre),
      telefono: texto(c.telefono),
      zonaId: texto(c.zona_id),
      apuntadoEn: texto(c.apuntado_en),
      puntos: Number(c.puntos),
      carreras: Number(c.carreras),
      hechas: Number(c.hechas),
      nivel: nivelDe({ carreras: Number(c.carreras), bronce_en: texto(c.bronce_en) }),
      sinCobroHasta: texto(c.sin_cobro_hasta),
      nombrado: Number(c.nombrado) === 1,
      participa: Number(c.participa) === 1,
      sacadoEn: texto(c.sacado_en),
      sacadoMotivo: texto(c.sacado_motivo),
      sacadoPor: texto(c.sacado_por),
      respuesta: texto(c.respuesta) as 'acepta' | 'ahora_no' | null,
      respondidoEn: texto(c.respondido_en),
      vistoEn: texto(c.visto_en),
      avisadoEn: texto(c.avisado_en),
    })),
  };
}
