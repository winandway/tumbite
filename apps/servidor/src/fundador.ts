import type { RegaloAplicado } from './regalosDivoox';
import { huellaTelefono, regaloDeOperacion } from './regalosDivoox';
import { ErrorDatos } from './validar';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia: «Tu primera carrera va por Divoox»)
 * — Venezuela hoy (Ciudad Guayana, `VE-BOL-GUAYANA`); la pieza sirve a cualquier zona.
 *
 * REGLA DE ORO: Divoox NO pone dinero. Nada se acredita a nadie: la primera carrera de un cliente nuevo
 * la INVITA el conductor que se apuntó (hasta `monto_max`, 2 US$). El cliente paga en mano solo lo que
 * pase de ahí; lo que sobra del tope desaparece (no es saldo, no se guarda, no se devuelve, no hay
 * vuelto). Divoox no cobra comisión sobre la parte invitada. A cambio, el conductor gana puntos del
 * programa (100 por carrera invitada), el título «Conductor Fundador · Inicio» desde la primera y, con
 * 2.000 puntos, «Conductor Fundador Bronce» y 15 días sin que Divoox le cobre nada (una sola vez).
 *
 * - La zona nace APAGADA (sin fila no existe). Desde que se enciende por primera vez (`encendida_en`)
 *   cuentan los clientes NUEVOS: los primeros `tope_clientes` (500) toman su puesto; al llenarse, no
 *   entra nadie más (se apaga sola para los nuevos; los que ya tienen puesto conservan su carrera).
 * - Una carrera por cliente y por celular (índices únicos), solo Moto y Carro, solo pago en mano.
 * - Las carreras invitadas se ofrecen SOLO a conductores apuntados, sin marca en la oferta, con tope
 *   de `tope_diario` (6) por conductor y por día de la ciudad. El tope y el «apuntado» se vuelven a
 *   comprobar al aceptar (en la misma sentencia que lo marca).
 * - Apuntado no hay salida (no existe ruta para salir).
 * - Los puntos de aquí son del programa Fundador: no son dinero ni entran en los premios en dólares.
 */

export const CODIGO_FUNDADOR = 'DIVOOX-PRIMERA';
export const SERVICIOS_FUNDADOR = new Set(['moto', 'carro']);
export const NOMBRE_FUNDADOR = {
  es: 'Tu primera carrera va por Divoox · hasta 2 dólares',
  en: 'Your first ride is on Divoox · up to $2',
};

export type ZonaFundador = {
  zona_id: string;
  activa: number;
  encendida_en: string | null;
  tope_clientes: number;
  monto_max: number;
  tope_diario: number;
  puntos_carrera: number;
  puntos_bronce: number;
  dias_sin_cobro: number;
  zona_horaria: string | null;
};

export type NivelFundador = 'ninguno' | 'inicio' | 'bronce';

const sql = (d: Date) => d.toISOString().replace('T', ' ').slice(0, 19);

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
export const regaloFundador = (cubre: number, moneda: string): RegaloAplicado => ({
  codigo: CODIGO_FUNDADOR,
  nombreEs: NOMBRE_FUNDADOR.es,
  nombreEn: NOMBRE_FUNDADOR.en,
  tipo: 'monto',
  monto: cubre,
  moneda,
  bienvenida: true,
});

type Contexto = {
  clienteId: string;
  zonaId: string;
  servicio: string;
  moneda: string;
  /** Lo que pagaría el cliente (centavos). */
  total: number;
};

/**
 * ¿Este cliente tiene (o puede tomar) su primera carrera invitada en esta zona? Devuelve la zona y lo
 * que cubriría, o null. No escribe nada.
 */
async function elegible(
  db: D1Database,
  p: Contexto,
): Promise<{ z: ZonaFundador; cubre: number; tel: string; tienePuesto: boolean } | null> {
  if (!SERVICIOS_FUNDADOR.has(p.servicio) || p.moneda !== 'USD' || !(p.total > 0)) return null;
  const z = await zonaFundador(db, p.zonaId);
  if (!z || z.activa !== 1 || !z.encendida_en) return null;
  const u = await db
    .prepare(
      `SELECT u.telefono, u.creado_en, u.zona_id, u.rol, u.telefono_verificado_en,
              (SELECT 1 FROM fundador_clientes f WHERE f.cliente_id = u.id) AS puesto,
              (SELECT COUNT(*) FROM fundador_clientes f WHERE f.zona_id = ?2) AS llenos,
              EXISTS (SELECT 1 FROM operaciones o WHERE o.cliente_id = u.id AND o.tipo_operacion = 'viaje_pasajero'
                        AND o.estado_general = 'terminada') AS ya_viajo,
              EXISTS (SELECT 1 FROM fundador_viajes v WHERE v.cliente_id = u.id AND v.estado <> 'liberado') AS ya_invitado
         FROM usuarios u WHERE u.id = ?1`,
    )
    .bind(p.clienteId, p.zonaId)
    .first<{
      telefono: string | null;
      creado_en: string;
      zona_id: string | null;
      rol: string;
      telefono_verificado_en: string | null;
      puesto: number | null;
      llenos: number;
      ya_viajo: number;
      ya_invitado: number;
    }>();
  if (!u || u.rol !== 'cliente' || !u.telefono_verificado_en) return null;
  if (u.ya_viajo || u.ya_invitado) return null;
  const tienePuesto = u.puesto === 1;
  if (!tienePuesto) {
    // Cliente NUEVO de la ciudad: creado desde el encendido, de esta zona (o sin zona todavía).
    if (u.creado_en < z.encendida_en) return null;
    if (u.zona_id != null && u.zona_id !== p.zonaId) return null;
    if (Number(u.llenos) >= z.tope_clientes) return null;
  }
  const tel = await huellaTelefono(u.telefono);
  if (!tel) return null;
  return { z, cubre: Math.min(p.total, z.monto_max), tel, tienePuesto };
}

/** Lo que vería el cliente en la cotización (sin escribir nada). */
export async function fundadorParaCliente(db: D1Database, p: Contexto) {
  const e = await elegible(db, p).catch((x: unknown) => {
    console.error('fundador: no se pudo revisar la carrera invitada', x);
    return null;
  });
  return e ? regaloFundador(e.cubre, p.moneda) : null;
}

/**
 * La tarjeta del inicio del cliente: si le toca su primera carrera invitada en su ciudad, hasta cuánto.
 * Nunca es saldo: solo dice «Tu primera carrera va por Divoox · hasta 2 dólares». No escribe nada.
 */
export async function primeraCarreraDeCliente(db: D1Database, clienteId: string) {
  const u = await db
    .prepare('SELECT zona_id FROM usuarios WHERE id = ?')
    .bind(clienteId)
    .first<{ zona_id: string | null }>();
  if (!u?.zona_id) return null;
  const z = await zonaFundador(db, u.zona_id);
  if (!z) return null;
  const e = await elegible(db, {
    clienteId,
    zonaId: u.zona_id,
    servicio: 'moto',
    moneda: 'USD',
    total: z.monto_max,
  });
  return e ? { montoMax: z.monto_max, moneda: 'USD' } : null;
}

/**
 * Aparta la carrera invitada para este viaje: toma el puesto (si no lo tenía) y marca el viaje, en un
 * solo lote. El puesto se toma solo si todavía hay cupo (`tope_clientes`) y el celular no tiene otro;
 * el viaje, solo si el cliente no tiene otra carrera invitada viva. Devuelve el regalo o null.
 */
export async function apartarFundador(db: D1Database, p: Contexto & { operacionId: string }) {
  const e = await elegible(db, p);
  if (!e) return null;
  const [puesto, viaje] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO fundador_clientes (cliente_id, zona_id, huella_telefono)
         SELECT ?1, ?2, ?3
          WHERE (SELECT COUNT(*) FROM fundador_clientes WHERE zona_id = ?2) < ?4`,
      )
      .bind(p.clienteId, p.zonaId, e.tel, e.z.tope_clientes),
    db
      .prepare(
        `INSERT OR IGNORE INTO fundador_viajes (operacion_id, cliente_id, zona_id, cubre, maximo, moneda)
         SELECT ?1, ?2, ?3, ?4, ?6, ?5
          WHERE EXISTS (SELECT 1 FROM fundador_clientes WHERE cliente_id = ?2 AND zona_id = ?3)`,
      )
      .bind(p.operacionId, p.clienteId, p.zonaId, e.cubre, p.moneda, e.z.monto_max),
  ]);
  void puesto;
  return viaje?.meta.changes ? regaloFundador(e.cubre, p.moneda) : null;
}

/** El viaje no se hizo: la carrera invitada vuelve al cliente (la puede usar en otro viaje). */
export async function liberarFundador(db: D1Database, operacionId: string, motivo: string) {
  const r = await db
    .prepare(
      `UPDATE fundador_viajes SET estado = 'liberado', cerrado_en = datetime('now'), motivo = ?
        WHERE operacion_id = ? AND estado = 'apartado'`,
    )
    .bind(motivo.slice(0, 80), operacionId)
    .run();
  return Number(r.meta.changes ?? 0) > 0;
}

/** Lo que cubre la carrera invitada de esta operación (0 si no lo es). */
export async function fundadorDeOperacion(db: D1Database, operacionId: string) {
  const f = await db
    .prepare(
      "SELECT cubre, estado FROM fundador_viajes WHERE operacion_id = ? AND estado <> 'liberado'",
    )
    .bind(operacionId)
    .first<{ cubre: number; estado: string }>();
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

/**
 * C-PROMO-CONDUCTOR-FUNDADOR: la base de la comisión de un viaje con carrera invitada. Divoox no
 * cobra sobre la parte invitada: se descuenta de la base (nunca por debajo de cero).
 */
export function baseComisionConInvitada(base: number, cubre: number): number {
  if (!(cubre > 0)) return base;
  return Math.max(0, base - cubre);
}

/**
 * De estos conductores, los que pueden recibir una carrera invitada de esta zona: apuntados y por
 * debajo de su tope del día. Una sola consulta.
 */
export async function conductoresParaInvitada(
  db: D1Database,
  ids: string[],
  zonaId: string,
  ahora = new Date(),
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const z = await zonaFundador(db, zonaId);
  if (!z) return new Set();
  const desde = inicioDelDiaLocal(z.zona_horaria, ahora);
  const { results } = await db
    .prepare(
      `SELECT c.conductor_id FROM fundador_conductores c
        WHERE c.apuntado_en IS NOT NULL AND c.conductor_id IN (${ids.map(() => '?').join(',')})
          AND (SELECT COUNT(*) FROM fundador_viajes v JOIN operaciones o ON o.id = v.operacion_id
                WHERE o.conductor_id = c.conductor_id AND v.estado <> 'liberado' AND v.tomado_en >= ?) < ?`,
    )
    .bind(...ids, desde, z.tope_diario)
    .all<{ conductor_id: string }>();
  return new Set(results.map((r) => r.conductor_id));
}

/**
 * Al aceptar: si el viaje es una carrera invitada, solo la toma un conductor apuntado y por debajo de
 * su tope del día. La condición va en la MISMA sentencia que marca la carrera como suya.
 */
export async function tomarFundador(
  db: D1Database,
  operacionId: string,
  conductorId: string,
  ahora = new Date(),
): Promise<void> {
  const f = await db
    .prepare(
      `SELECT v.zona_id, z.tope_diario, zz.zona_horaria FROM fundador_viajes v
         JOIN fundador_zonas z ON z.zona_id = v.zona_id LEFT JOIN zonas zz ON zz.id = v.zona_id
        WHERE v.operacion_id = ? AND v.estado = 'apartado'`,
    )
    .bind(operacionId)
    .first<{ zona_id: string; tope_diario: number; zona_horaria: string | null }>();
  if (!f) return;
  const desde = inicioDelDiaLocal(f.zona_horaria, ahora);
  const r = await db
    .prepare(
      `UPDATE fundador_viajes SET tomado_en = ?3
        WHERE operacion_id = ?1 AND estado = 'apartado'
          AND EXISTS (SELECT 1 FROM fundador_conductores c WHERE c.conductor_id = ?2 AND c.apuntado_en IS NOT NULL)
          AND (SELECT COUNT(*) FROM fundador_viajes x JOIN operaciones o ON o.id = x.operacion_id
                WHERE o.conductor_id = ?2 AND x.estado <> 'liberado' AND x.operacion_id <> ?1
                  AND x.tomado_en >= ?4) < ?5`,
    )
    .bind(operacionId, conductorId, sql(ahora), desde, f.tope_diario)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esta oferta ya no está disponible.', undefined, 409);
}

/**
 * Al terminar: la carrera invitada cubre lo que costó de verdad hasta su tope (nunca más: lo que sobra
 * desaparece), el conductor gana sus puntos (una vez por viaje, solo si el viaje se comprobó como real)
 * y, si llega a Bronce, empiezan sus días sin cobro (una sola vez en la vida). Todo idempotente.
 * Devuelve lo que cubrió (el cliente paga en mano solo el resto) o null si no era carrera invitada.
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
      `SELECT v.cubre, v.maximo, o.conductor_id, z.puntos_carrera, z.puntos_bronce, z.dias_sin_cobro
         FROM fundador_viajes v JOIN operaciones o ON o.id = v.operacion_id
         JOIN fundador_zonas z ON z.zona_id = v.zona_id
        WHERE v.operacion_id = ? AND v.estado = 'apartado'`,
    )
    .bind(operacionId)
    .first<{
      cubre: number;
      maximo: number;
      conductor_id: string | null;
      puntos_carrera: number;
      puntos_bronce: number;
      dias_sin_cobro: number;
    }>();
  if (!f || !f.conductor_id) return null;
  const cubre = Math.max(1, Math.min(Math.round(p.totalFinal), Number(f.maximo)));
  const hasta = sql(new Date(ahora.getTime() + f.dias_sin_cobro * 86_400_000));
  await db.batch([
    db
      .prepare(
        `UPDATE fundador_viajes SET estado = 'terminado', cerrado_en = ?2, conductor_id = ?3, cubre = ?4,
                sin_puntos = ?5
          WHERE operacion_id = ?1 AND estado = 'apartado'`,
      )
      .bind(operacionId, sql(ahora), f.conductor_id, cubre, p.real ? 0 : 1),
    db
      .prepare(
        `INSERT OR IGNORE INTO fundador_puntos (operacion_id, conductor_id, puntos)
         SELECT ?1, ?2, ?3 WHERE ?4 = 1`,
      )
      .bind(operacionId, f.conductor_id, f.puntos_carrera, p.real ? 1 : 0),
    db
      .prepare(
        `UPDATE fundador_conductores
            SET puntos = (SELECT COALESCE(SUM(p.puntos), 0) FROM fundador_puntos p WHERE p.conductor_id = ?1),
                carreras = (SELECT COUNT(*) FROM fundador_puntos p WHERE p.conductor_id = ?1)
          WHERE conductor_id = ?1`,
      )
      .bind(f.conductor_id),
    // Bronce por puntos: la primera vez que llega; los días sin cobro, una sola vez en la vida.
    db
      .prepare(
        `UPDATE fundador_conductores
            SET bronce_en = COALESCE(bronce_en, ?2),
                sin_cobro_desde = CASE WHEN sin_cobro_hasta IS NULL THEN ?2 ELSE sin_cobro_desde END,
                sin_cobro_hasta = COALESCE(sin_cobro_hasta, ?3)
          WHERE conductor_id = ?1 AND puntos >= ?4 AND bronce_en IS NULL`,
      )
      .bind(f.conductor_id, sql(ahora), hasta, f.puntos_bronce),
  ]);
  return { conductorId: f.conductor_id, cubre };
}

/** ¿Divoox no le cobra nada a este conductor ahora (sus días de Bronce)? */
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

/** SQL: los conductores (columna `col`) que hoy no pagan comisión (para el filtro de saldo). */
export const SQL_SIN_COBRO = (col: string) =>
  `EXISTS (SELECT 1 FROM fundador_conductores fc WHERE fc.conductor_id = ${col}
             AND fc.sin_cobro_desde <= datetime('now') AND fc.sin_cobro_hasta > datetime('now'))`;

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

/** Lo que ve el conductor en su app: si puede apuntarse, si ya está, sus puntos y su nivel. */
export async function estadoConductorFundador(
  db: D1Database,
  conductorId: string,
  ahora = new Date(),
) {
  const f = await db
    .prepare(
      `SELECT r.zona_id, c.apuntado_en, c.puntos, c.carreras, c.bronce_en, c.sin_cobro_desde, c.sin_cobro_hasta,
              z.activa, z.monto_max, z.tope_diario, z.puntos_carrera, z.puntos_bronce, z.dias_sin_cobro
         FROM repartidores r
         LEFT JOIN fundador_conductores c ON c.conductor_id = r.usuario_id
         LEFT JOIN fundador_zonas z ON z.zona_id = r.zona_id
        WHERE r.usuario_id = ?`,
    )
    .bind(conductorId)
    .first<{
      zona_id: string;
      apuntado_en: string | null;
      puntos: number | null;
      carreras: number | null;
      bronce_en: string | null;
      sin_cobro_desde: string | null;
      sin_cobro_hasta: string | null;
      activa: number | null;
      monto_max: number | null;
      tope_diario: number | null;
      puntos_carrera: number | null;
      puntos_bronce: number | null;
      dias_sin_cobro: number | null;
    }>();
  if (!f) return null;
  const ahoraSql = sql(ahora);
  const nivel = nivelDe(
    f.apuntado_en != null || f.bronce_en != null
      ? { carreras: Number(f.carreras ?? 0), bronce_en: f.bronce_en }
      : null,
  );
  const enPrograma = f.apuntado_en != null || f.bronce_en != null;
  // Sin programa en su ciudad y sin haber entrado: no se muestra nada.
  if (f.activa !== 1 && !enPrograma) return null;
  return {
    zonaId: f.zona_id,
    activa: f.activa === 1,
    apuntado: f.apuntado_en != null,
    apuntadoEn: f.apuntado_en,
    puntos: Number(f.puntos ?? 0),
    carreras: Number(f.carreras ?? 0),
    nivel,
    puntosBronce: Number(f.puntos_bronce ?? 2000),
    puntosCarrera: Number(f.puntos_carrera ?? 100),
    montoMax: Number(f.monto_max ?? 200),
    topeDiario: Number(f.tope_diario ?? 6),
    diasSinCobro: Number(f.dias_sin_cobro ?? 15),
    sinCobroHasta:
      f.sin_cobro_hasta && f.sin_cobro_hasta > ahoraSql && (f.sin_cobro_desde ?? '') <= ahoraSql
        ? f.sin_cobro_hasta
        : null,
  };
}

/**
 * El conductor se apunta por su voluntad (después de leer y aceptar las condiciones). Solo en una
 * ciudad con el programa encendido, solo conductores de Moto o Carro. No hay salida.
 */
export async function apuntarConductor(db: D1Database, conductorId: string) {
  const e = await estadoConductorFundador(db, conductorId);
  if (!e || !e.activa)
    throw new ErrorDatos('Este programa no está abierto en tu ciudad.', undefined, 409);
  if (e.apuntado) return e;
  const habilitado = await db
    .prepare(
      `SELECT 1 FROM habilitaciones h WHERE h.conductor_id = ? AND h.servicio_id IN ('moto', 'carro')
          AND h.estado = 'aprobada' LIMIT 1`,
    )
    .bind(conductorId)
    .first();
  if (!habilitado)
    throw new ErrorDatos(
      'El programa es para conductores aprobados en Moto o Carro. Termina tu registro para entrar.',
      undefined,
      409,
    );
  await db
    .prepare(
      `INSERT INTO fundador_conductores (conductor_id, zona_id, apuntado_en) VALUES (?1, ?2, datetime('now'))
       ON CONFLICT(conductor_id) DO UPDATE SET apuntado_en = COALESCE(apuntado_en, datetime('now'))`,
    )
    .bind(conductorId, e.zonaId)
    .run();
  return estadoConductorFundador(db, conductorId);
}

/** Las carreras invitadas que se quedaron apartadas en un viaje que ya no se hará: vuelven al cliente. */
export async function barrerFundador(db: D1Database) {
  const r = await db
    .prepare(
      `UPDATE fundador_viajes SET estado = 'liberado', cerrado_en = datetime('now'), motivo = 'barrido'
        WHERE estado = 'apartado' AND operacion_id IN (
          SELECT o.id FROM operaciones o WHERE o.estado_general IN ('cancelada', 'sin_conductor', 'no_show'))`,
    )
    .run();
  return Number(r.meta.changes ?? 0);
}

// ------------------------------------------------------------------ panel (solo el dueño cambia)

export type CambioZonaFundador = {
  zonaId: string;
  activa: boolean;
  topeClientes: number;
  montoMax: number;
  topeDiario: number;
};

export async function guardarZonaFundador(
  db: D1Database,
  autorId: string,
  p: CambioZonaFundador & { motivo: string },
) {
  const antes = await zonaFundador(db, p.zonaId);
  await db.batch([
    db
      .prepare(
        `INSERT INTO fundador_zonas (zona_id, activa, encendida_en, tope_clientes, monto_max, tope_diario, actualizado_por)
         VALUES (?1, ?2, CASE WHEN ?2 = 1 THEN datetime('now') END, ?3, ?4, ?5, ?6)
         ON CONFLICT(zona_id) DO UPDATE SET activa = excluded.activa,
           encendida_en = COALESCE(fundador_zonas.encendida_en, CASE WHEN excluded.activa = 1 THEN datetime('now') END),
           tope_clientes = excluded.tope_clientes, monto_max = excluded.monto_max,
           tope_diario = excluded.tope_diario, actualizado_en = datetime('now'),
           actualizado_por = excluded.actualizado_por`,
      )
      .bind(p.zonaId, p.activa ? 1 : 0, p.topeClientes, p.montoMax, p.topeDiario, autorId),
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
 * conductor por su celular, lo pasa a Bronce y le da sus días sin cobro desde hoy (una sola vez en la
 * vida). No lo apunta a invitar carreras: eso solo lo decide él desde su app.
 */
export async function nombrarBronce(
  db: D1Database,
  p: { telefono: string; autorId: string; motivo: string; zonaId: string },
  ahora = new Date(),
) {
  const tel = p.telefono.replace(/[^\d+]/g, '');
  const digitos = tel.replace(/\D/g, '');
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
  if (!results.length)
    throw new ErrorDatos('No encontramos un conductor con ese celular.', 'telefono', 404);
  if (results.length > 1)
    throw new ErrorDatos(
      'Hay más de un conductor con ese celular. Escríbelo completo, con el código del país.',
      'telefono',
      409,
    );
  const c = results[0];
  if (!c) throw new ErrorDatos('No encontramos un conductor con ese celular.', 'telefono', 404);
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

/** El panel: cada zona con su cupo usado, las carreras y los conductores apuntados o nombrados. */
export async function resumenFundador(db: D1Database) {
  const { results: zonas } = await db
    .prepare(
      `SELECT f.*, z.nombre AS zona_nombre,
              (SELECT COUNT(*) FROM fundador_clientes c WHERE c.zona_id = f.zona_id) AS clientes,
              (SELECT COUNT(*) FROM fundador_viajes v WHERE v.zona_id = f.zona_id AND v.estado = 'terminado') AS carreras,
              (SELECT COUNT(*) FROM fundador_viajes v WHERE v.zona_id = f.zona_id AND v.estado = 'apartado') AS en_curso,
              (SELECT COALESCE(SUM(v.cubre), 0) FROM fundador_viajes v WHERE v.zona_id = f.zona_id AND v.estado = 'terminado') AS invitado
         FROM fundador_zonas f LEFT JOIN zonas z ON z.id = f.zona_id ORDER BY f.zona_id`,
    )
    .all<Record<string, unknown>>();
  const { results: conductores } = await db
    .prepare(
      `SELECT c.conductor_id, u.nombre, u.telefono, c.zona_id, c.apuntado_en, c.puntos, c.carreras, c.bronce_en,
              c.sin_cobro_desde, c.sin_cobro_hasta, c.nombrado_por IS NOT NULL AS nombrado
         FROM fundador_conductores c JOIN usuarios u ON u.id = c.conductor_id
        ORDER BY c.puntos DESC, c.apuntado_en LIMIT 500`,
    )
    .all<Record<string, unknown>>();
  return {
    zonas: zonas.map((z) => ({
      zonaId: String(z.zona_id),
      zonaNombre: String(z.zona_nombre ?? z.zona_id),
      activa: Number(z.activa) === 1,
      encendidaEn: z.encendida_en == null ? null : String(z.encendida_en),
      topeClientes: Number(z.tope_clientes),
      clientes: Number(z.clientes),
      lleno: Number(z.clientes) >= Number(z.tope_clientes),
      montoMax: Number(z.monto_max),
      topeDiario: Number(z.tope_diario),
      carreras: Number(z.carreras),
      enCurso: Number(z.en_curso),
      invitado: Number(z.invitado),
    })),
    conductores: conductores.map((c) => ({
      conductorId: String(c.conductor_id),
      nombre: String(c.nombre),
      telefono: c.telefono == null ? null : String(c.telefono),
      zonaId: c.zona_id == null ? null : String(c.zona_id),
      apuntadoEn: c.apuntado_en == null ? null : String(c.apuntado_en),
      puntos: Number(c.puntos),
      carreras: Number(c.carreras),
      nivel: nivelDe({
        carreras: Number(c.carreras),
        bronce_en: c.bronce_en == null ? null : String(c.bronce_en),
      }),
      sinCobroHasta: c.sin_cobro_hasta == null ? null : String(c.sin_cobro_hasta),
      nombrado: Number(c.nombrado) === 1,
    })),
  };
}
