import { CONCEPTO_TARIFA_SERVICIO } from './finanzas/conductor';
import { formatearMonto } from '@tumbite/compartido';
import type { Env } from './env';
import { ErrorDatos } from './validar';
import { notificar } from './notificaciones';
import { medirViajeReal } from './regalosDivoox';
import { CUENTA_REAL_SQL } from './regaloTodas';
import { CUENTA_TUMBITE } from './internacional/libro';
import { paisDeZona } from './internacional/paises';
import { alertaUnaVez, esLaMismaPersona } from './programaReferidos';
import { miCodigo } from './referidos';

/**
 * C-REFERIDOS-CLIENTES-CONDUCTOR (8 dic 2026, orden de Richard: motivar a los dueños de motos y carros,
 * que tienen la clientela, sin que sea una pirámide) — todos los países, Venezuela primero.
 *
 * - El conductor comparte su enlace o QR desde Driver. El cliente que se registra con su código queda
 *   unido a ese conductor (una sola vez, para siempre; el premio corre los primeros `meses`).
 * - Por cada viaje PAGADO de ese cliente (con cualquier conductor, también con él: son sus clientes),
 *   el conductor gana `porcentaje` de la comisión que Divoox cobró en ese viaje. Nunca se paga más de
 *   lo que entra. Va a su SALDO PREPAGO (no se retira: C-BONOS) cada vez que junta el `minimo`.
 * - Un solo nivel: nadie gana por los clientes de sus clientes (aquí solo existe cliente → conductor).
 * - Topes: `presupuesto` por ciudad o país (freno interno: el conductor no lo ve) y, si el equipo lo
 *   pone, `topeMes` por conductor al mes (de fábrica SIN tope: se paga un porcentaje de la comisión
 *   realmente cobrada, Divoox nunca pierde). Se comprueban en la MISMA sentencia que anota lo ganado.
 *   Al agotarse el presupuesto, se apaga solo (no se anota nada más).
 * - Cero SMS (Richard, 8 dic): la invitación va de boca en boca por WhatsApp o el QR; el antifraude usa
 *   solo la confirmación del celular que el registro YA hace, y los avisos al conductor son de la app.
 * - Antifraude: celular del cliente ya confirmado al registrarse; cuenta real; viaje real medido
 *   (`medirViajeReal`); pagado con dinero real (no con regalo ni Saldo Divoox); el conductor no puede
 *   ser su propio cliente (mismo celular, aparato o cuenta de cobro); un aparato no trae dos clientes
 *   al mismo conductor; alertas al equipo si un conductor junta muchos clientes de golpe o si sus
 *   clientes casi solo viajan con él y a distancias mínimas.
 *
 * Todos los números se editan en el panel (Dinero → Regalos). Sin fila, rige el del país con los
 * valores de abajo, APAGADO.
 */
export const CLIENTES_CONDUCTOR_POR_DEFECTO = {
  activo: false,
  /** El 50 % de la comisión de Divoox (Richard, 8 dic 2026). */
  porcentaje: 50,
  /** Cada cliente cuenta 6 meses: solo se dice en los términos del programa, nunca en la promoción. */
  meses: 6,
  /** Sin tope por conductor al mes (Richard, 8 dic 2026). El panel puede poner uno (centavos). */
  topeMes: null as number | null,
  /** Se acredita cada vez que junta 0,50 USD. */
  minimo: 50,
  /** 100 USD por país, mientras Richard no ponga otro. */
  presupuesto: 10_000,
} as const;

/** Lo más que el panel deja poner: el conductor nunca se lleva más que Divoox ni el Gerente lo ahoga. */
export const TOPES_CLIENTES_CONDUCTOR = {
  porcentaje: 80,
  meses: 24,
  topeMes: 10_000,
  minimo: 1_000,
  presupuesto: 500_000,
  /** Clientes nuevos de un conductor en 24 horas que encienden la alerta. */
  alertaClientesDia: 10,
  /** Viajes «cortos» (menos de estos metros) con el mismo conductor que trajo al cliente… */
  viajeCortoMetros: 1_500,
  /** …que encienden la alerta si en 30 días son al menos estos y casi todo lo que gana (80 %). */
  alertaViajesCortos: 5,
} as const;

export type ProgramaClientes = {
  ambito: string;
  activo: boolean;
  porcentaje: number;
  meses: number;
  /** null = sin tope por conductor al mes. */
  topeMes: number | null;
  minimo: number;
  presupuesto: number;
  porDefecto: boolean;
};

type FilaPrograma = {
  ambito: string;
  activo: number;
  porcentaje: number;
  meses: number;
  tope_mes: number | null;
  minimo: number;
  presupuesto: number;
};

const aPrograma = (f: FilaPrograma): ProgramaClientes => ({
  ambito: f.ambito,
  activo: Number(f.activo) === 1,
  porcentaje: Number(f.porcentaje),
  meses: Number(f.meses),
  topeMes: f.tope_mes == null ? null : Number(f.tope_mes),
  minimo: Number(f.minimo),
  presupuesto: Number(f.presupuesto),
  porDefecto: false,
});

const porDefecto = (ambito: string): ProgramaClientes => ({
  ambito,
  ...CLIENTES_CONDUCTOR_POR_DEFECTO,
  porDefecto: true,
});

/** El programa que rige en una ciudad: el de la ciudad si existe; si no, el de su país. */
export async function programaClientesDe(
  db: D1Database,
  zonaId: string | null,
): Promise<ProgramaClientes | null> {
  if (!zonaId) return null;
  const { pais } = await paisDeZona(db, zonaId);
  const { results } = await db
    .prepare('SELECT * FROM programa_clientes_conductor WHERE ambito IN (?, ?)')
    .bind(zonaId, pais)
    .all<FilaPrograma>();
  const propio = results.find((r) => r.ambito === zonaId);
  if (propio) return aPrograma(propio);
  const delPais = results.find((r) => r.ambito === pais);
  return delPais ? aPrograma(delPais) : porDefecto(pais);
}

/** Lo ganado (anotado) de un programa, en centavos. */
const SQL_GASTADO = `(SELECT COALESCE(SUM(g.parte), 0) / 100 FROM ganancias_clientes_conductor g WHERE g.ambito = p.ambito)`;

/** Para el panel: los programas guardados y los de cada país con ciudades abiertas (por defecto). */
export async function listarProgramasClientes(db: D1Database) {
  const [guardados, paises] = await db.batch([
    db.prepare(
      `SELECT p.*, ${SQL_GASTADO} AS gastado,
              (SELECT COUNT(DISTINCT g.conductor_id) FROM ganancias_clientes_conductor g WHERE g.ambito = p.ambito) AS conductores,
              (SELECT COUNT(DISTINCT g.cliente_id) FROM ganancias_clientes_conductor g WHERE g.ambito = p.ambito) AS clientes_con_viajes,
              (SELECT nombre FROM zonas WHERE id = p.ambito) AS ciudad
         FROM programa_clientes_conductor p ORDER BY p.ambito LIMIT 200`,
    ),
    db.prepare('SELECT DISTINCT pais FROM zonas WHERE activa = 1 ORDER BY pais LIMIT 50'),
  ]);
  const filas = (guardados?.results ?? []) as (FilaPrograma & {
    gastado: number;
    conductores: number;
    clientes_con_viajes: number;
    ciudad: string | null;
  })[];
  const vinculados = await db
    .prepare(
      `SELECT COUNT(*) AS n, SUM(estado = 'rechazado') AS rechazados FROM clientes_de_conductor`,
    )
    .first<{ n: number; rechazados: number | null }>();
  const lista = filas.map((f) => ({
    ...aPrograma(f),
    ciudad: f.ciudad,
    gastado: Number(f.gastado),
    disponible: Math.max(0, Number(f.presupuesto) - Number(f.gastado)),
    conductores: Number(f.conductores),
    clientesConViajes: Number(f.clientes_con_viajes),
  }));
  for (const { pais } of (paises?.results ?? []) as { pais: string }[])
    if (!lista.some((p) => p.ambito === pais))
      lista.push({
        ...porDefecto(pais),
        ciudad: null,
        gastado: 0,
        disponible: CLIENTES_CONDUCTOR_POR_DEFECTO.presupuesto,
        conductores: 0,
        clientesConViajes: 0,
      });
  return {
    programas: lista,
    clientesUnidos: Number(vinculados?.n ?? 0),
    rechazados: Number(vinculados?.rechazados ?? 0),
    topes: TOPES_CLIENTES_CONDUCTOR,
  };
}

export type DatosProgramaClientes = Omit<ProgramaClientes, 'porDefecto'>;

/** Guarda (o crea) el programa de un país o una ciudad. Queda en la auditoría con quien lo cambió. */
export async function guardarProgramaClientes(
  db: D1Database,
  autorId: string,
  d: DatosProgramaClientes,
) {
  const T = TOPES_CLIENTES_CONDUCTOR;
  const entero = (v: number, campo: string, min: number, max: number) => {
    if (!Number.isSafeInteger(v) || v < min || v > max)
      throw new ErrorDatos('Ese número está fuera de lo permitido.', campo, 422);
  };
  entero(d.porcentaje, 'porcentaje', 1, T.porcentaje);
  entero(d.meses, 'meses', 1, T.meses);
  if (d.topeMes !== null) entero(d.topeMes, 'topeMes', 1, T.topeMes);
  entero(d.minimo, 'minimo', 1, T.minimo);
  entero(d.presupuesto, 'presupuesto', 0, T.presupuesto);
  if (d.topeMes !== null && d.minimo > d.topeMes)
    throw new ErrorDatos('El mínimo para acreditar no puede pasar el tope del mes.', 'minimo', 422);
  if (d.activo && d.presupuesto < d.minimo)
    throw new ErrorDatos(
      'Para encenderlo, el presupuesto tiene que alcanzar al menos para un pago.',
      'presupuesto',
      422,
    );
  const esPais = /^[A-Z]{2}$/.test(d.ambito);
  const existe = esPais
    ? await db.prepare('SELECT 1 FROM zonas WHERE pais = ? LIMIT 1').bind(d.ambito).first()
    : await db.prepare('SELECT 1 FROM zonas WHERE id = ?').bind(d.ambito).first();
  if (!existe) throw new ErrorDatos('Ese país o esa ciudad no existe.', 'ambito', 404);
  const antes = await db
    .prepare('SELECT * FROM programa_clientes_conductor WHERE ambito = ?')
    .bind(d.ambito)
    .first<FilaPrograma>();
  await db.batch([
    db
      .prepare(
        `INSERT INTO programa_clientes_conductor (ambito, activo, porcentaje, meses, tope_mes, minimo, presupuesto, actualizado_por)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(ambito) DO UPDATE SET activo = excluded.activo, porcentaje = excluded.porcentaje,
           meses = excluded.meses, tope_mes = excluded.tope_mes, minimo = excluded.minimo,
           presupuesto = excluded.presupuesto, actualizado_por = excluded.actualizado_por,
           actualizado_en = datetime('now')`,
      )
      .bind(
        d.ambito,
        d.activo ? 1 : 0,
        d.porcentaje,
        d.meses,
        d.topeMes,
        d.minimo,
        d.presupuesto,
        autorId,
      ),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'programa_clientes_conductor', ?, ?, ?)`,
      )
      .bind(autorId, `ambito:${d.ambito}`, antes ? JSON.stringify(antes) : null, JSON.stringify(d)),
  ]);
  return (await listarProgramasClientes(db)).programas.find((p) => p.ambito === d.ambito) ?? null;
}

// ───────────────────────── El vínculo ─────────────────────────

/**
 * Un cliente nuevo que se registró con el código personal de un conductor: queda unido a él. Si es la
 * misma persona, o su aparato ya trajo otro cliente a ese conductor, el vínculo nace «rechazado» (no
 * da nada) y queda la alerta. Nunca lanza por el antifraude: el registro del cliente sigue.
 */
export async function vincularClienteDeConductor(
  db: D1Database,
  p: { clienteId: string; conductorId: string; zonaId: string | null },
) {
  if (p.clienteId === p.conductorId)
    throw new ErrorDatos('No puedes usar tu propio código.', 'codigo', 409);
  const yaPidio = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM pedidos WHERE cliente_id = ?1 AND estado <> 'cancelado')
           OR EXISTS (SELECT 1 FROM operaciones WHERE cliente_id = ?1 AND estado_general = 'terminada') AS si`,
    )
    .bind(p.clienteId)
    .first<{ si: number }>();
  if (Number(yaPidio?.si ?? 0) === 1)
    throw new ErrorDatos('El código es solo para tu primer viaje o pedido.', 'codigo', 409);
  const propio = await esLaMismaPersona(db, p.clienteId, p.conductorId);
  const aparatoRepetido = propio
    ? false
    : Boolean(
        await db
          .prepare(
            `SELECT 1 FROM clientes_de_conductor v
               JOIN aparatos_usuario a ON a.usuario_id = v.cliente_id
               JOIN aparatos_usuario b ON b.huella = a.huella AND b.usuario_id = ?1
              WHERE v.conductor_id = ?2 LIMIT 1`,
          )
          .bind(p.clienteId, p.conductorId)
          .first(),
      );
  const motivo = propio ? 'misma_persona' : aparatoRepetido ? 'aparato_repetido' : null;
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO clientes_de_conductor (cliente_id, conductor_id, zona_id, estado, motivo)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(p.clienteId, p.conductorId, p.zonaId, motivo ? 'rechazado' : 'activo', motivo)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Ya usaste un código de invitación.', 'codigo', 409);
  if (motivo)
    await alertaUnaVez(
      db,
      'clientes_conductor_trampa',
      p.clienteId,
      p.conductorId,
      motivo === 'misma_persona'
        ? 'Un conductor intentó registrarse como su propio cliente (mismo celular, aparato o cuenta de cobro). No gana nada por esa cuenta.'
        : 'Dos clientes de un mismo conductor se registraron desde el mismo aparato. El segundo no le da nada.',
    );
  const nuevos = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM clientes_de_conductor WHERE conductor_id = ? AND creado_en > datetime('now', '-1 day')`,
    )
    .bind(p.conductorId)
    .first<{ n: number }>();
  if (Number(nuevos?.n ?? 0) >= TOPES_CLIENTES_CONDUCTOR.alertaClientesDia)
    await alertaUnaVez(
      db,
      'clientes_conductor_muchos',
      null,
      p.conductorId,
      `Un conductor trajo ${Number(nuevos?.n)} clientes nuevos en 24 horas. Revisa que sean personas reales.`,
    );
  return { estado: motivo ? 'rechazado' : 'activo', motivo };
}

// ───────────────────────── Lo ganado por cada viaje ─────────────────────────

export type MotivoSinGanancia =
  | 'sin_vinculo'
  | 'apagado'
  | 'vencido'
  | 'sin_celular'
  | 'con_regalo'
  | 'no_real'
  | 'misma_persona'
  | 'sin_comision'
  | 'tope_o_presupuesto'
  | 'ya_contado';

const mesDe = (ahora: Date) => ahora.toISOString().slice(0, 7);

/**
 * Al cerrar un viaje: si el pasajero es cliente de un conductor, anota lo que ese conductor gana y lo
 * acredita si ya juntó el mínimo. Devuelve lo anotado (centésimas de centavo) o el motivo por el que
 * no. Nunca lanza: el cierre del viaje no se frena por esto.
 */
export async function contarViajeClienteConductor(
  env: Env | undefined,
  db: D1Database,
  operacionId: string,
  ahora = new Date(),
): Promise<{ parte: number } | { motivo: MotivoSinGanancia }> {
  try {
    const op = await db
      .prepare(
        `SELECT o.cliente_id, o.conductor_id, o.zona_id, v.conductor_id AS referente, v.estado, v.zona_id AS zona_vinculo,
                v.creado_en AS desde
           FROM operaciones o JOIN clientes_de_conductor v ON v.cliente_id = o.cliente_id
          WHERE o.id = ?1 AND o.tipo_operacion = 'viaje_pasajero' AND o.estado_general = 'terminada'`,
      )
      .bind(operacionId)
      .first<{
        cliente_id: string;
        conductor_id: string;
        zona_id: string | null;
        referente: string;
        estado: string;
        zona_vinculo: string | null;
        desde: string;
      }>();
    if (!op || op.estado !== 'activo') return { motivo: 'sin_vinculo' };
    const zona = op.zona_id ?? op.zona_vinculo;
    const programa = await programaClientesDe(db, zona);
    if (!programa?.activo) return { motivo: 'apagado' };
    const dentro = await db
      .prepare(`SELECT datetime(?, '+' || ? || ' months') > ? AS si`)
      .bind(op.desde, programa.meses, ahora.toISOString().replace('T', ' ').slice(0, 19))
      .first<{ si: number }>();
    if (Number(dentro?.si ?? 0) !== 1) return { motivo: 'vencido' };
    const cliente = await db
      .prepare(
        `SELECT 1 FROM usuarios u WHERE u.id = ? AND u.activo = 1 AND u.telefono_verificado_en IS NOT NULL AND ${CUENTA_REAL_SQL}`,
      )
      .bind(op.cliente_id)
      .first();
    if (!cliente) return { motivo: 'sin_celular' };
    const regalo = await db
      .prepare(
        `SELECT EXISTS (SELECT 1 FROM usos_saldo_divoox s WHERE s.operacion_id = ?1 AND s.estado <> 'liberado')
             OR EXISTS (SELECT 1 FROM usos_cupon_divoox c WHERE c.operacion_id = ?1 AND c.estado <> 'liberado') AS si`,
      )
      .bind(operacionId)
      .first<{ si: number }>();
    if (Number(regalo?.si ?? 0) === 1) return { motivo: 'con_regalo' };
    const medida = await medirViajeReal(db, {
      operacionId,
      conductorId: op.conductor_id,
      alTerminar: true,
    });
    if (!medida || medida.motivos.length > 0) return { motivo: 'no_real' };
    if (await esLaMismaPersona(db, op.cliente_id, op.referente)) {
      await db
        .prepare(
          "UPDATE clientes_de_conductor SET estado = 'rechazado', motivo = 'misma_persona' WHERE cliente_id = ?",
        )
        .bind(op.cliente_id)
        .run();
      await alertaUnaVez(
        db,
        'clientes_conductor_trampa',
        op.cliente_id,
        op.referente,
        'Un cliente de un conductor resultó ser la misma persona que el conductor (mismo celular, aparato o cuenta de cobro). Se cortó el vínculo.',
      );
      return { motivo: 'misma_persona' };
    }
    // C-CLIENTES-CUENTA-SERVICIO (14 dic 2026): lo que ganó Divoox en el viaje es su comisión MÁS el
    // «Servicio Divoox» que pagó el pasajero (en Ciudad Guayana es todo lo que gana). El premio es el
    // porcentaje de eso.
    const com = await db
      .prepare(
        `SELECT COALESCE(SUM(monto), 0) AS monto, MAX(pais) AS pais, MAX(moneda) AS moneda FROM libro
          WHERE bolsillo = 'comisiones' AND concepto IN ('comision_viaje', '${CONCEPTO_TARIFA_SERVICIO}')
            AND referencia >= 'reserva_viaje:' || ?1 || ':' AND referencia < 'reserva_viaje:' || ?1 || ';'`,
      )
      .bind(operacionId)
      .first<{ monto: number; pais: string | null; moneda: string | null }>();
    const comision = Number(com?.monto ?? 0);
    if (comision <= 0 || !com?.pais || !com.moneda) return { motivo: 'sin_comision' };
    const deseado = comision * programa.porcentaje;
    // Lo anotado nunca pasa el tope del mes del conductor ni el presupuesto del programa, en la misma
    // sentencia que escribe. Un viaje cuenta una sola vez (la operación es la llave).
    const r = await db
      .prepare(
        `INSERT OR IGNORE INTO ganancias_clientes_conductor
           (operacion_id, conductor_id, cliente_id, ambito, pais, moneda, comision, parte, mes)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, x.p, ?8 FROM (
           SELECT MIN(?9,
             CASE WHEN ?10 IS NULL THEN ?9 ELSE
               ?10 * 100 - (SELECT COALESCE(SUM(parte), 0) FROM ganancias_clientes_conductor WHERE conductor_id = ?2 AND mes = ?8) END,
             ?11 * 100 - (SELECT COALESCE(SUM(parte), 0) FROM ganancias_clientes_conductor WHERE ambito = ?4)) AS p) x
          WHERE x.p > 0`,
      )
      .bind(
        operacionId,
        op.referente,
        op.cliente_id,
        programa.ambito,
        com.pais,
        com.moneda,
        comision,
        mesDe(ahora),
        deseado,
        programa.topeMes,
        programa.presupuesto,
      )
      .run();
    if (!r.meta.changes) {
      const ya = await db
        .prepare('SELECT 1 FROM ganancias_clientes_conductor WHERE operacion_id = ?')
        .bind(operacionId)
        .first();
      if (ya) return { motivo: 'ya_contado' };
      const gastado = await db
        .prepare(
          'SELECT COALESCE(SUM(parte), 0) AS s FROM ganancias_clientes_conductor WHERE ambito = ?',
        )
        .bind(programa.ambito)
        .first<{ s: number }>();
      if (Number(gastado?.s ?? 0) >= programa.presupuesto * 100)
        await alertaUnaVez(
          db,
          'clientes_conductor_sin_presupuesto',
          null,
          null,
          `El programa «Clientes de conductores» de ${programa.ambito} se quedó sin presupuesto: ya no suma. Súbelo en Dinero → Regalos para que vuelva a contar.`,
        );
      return { motivo: 'tope_o_presupuesto' };
    }
    const anotado = await db
      .prepare(
        `SELECT parte,
                (SELECT COALESCE(SUM(parte), 0) FROM ganancias_clientes_conductor WHERE conductor_id = ?2 AND mes = ?3) AS mes,
                (SELECT COALESCE(SUM(parte), 0) FROM ganancias_clientes_conductor WHERE ambito = ?4) AS programa
           FROM ganancias_clientes_conductor WHERE operacion_id = ?1`,
      )
      .bind(operacionId, op.referente, mesDe(ahora), programa.ambito)
      .first<{ parte: number; mes: number; programa: number }>();
    // Al llegar al tope del mes o al agotarse el presupuesto ya no entra nada más: lo que quedó por
    // debajo del mínimo se acredita igual, para que no quede trabado.
    const lleno =
      (programa.topeMes !== null && Number(anotado?.mes ?? 0) >= programa.topeMes * 100) ||
      Number(anotado?.programa ?? 0) >= programa.presupuesto * 100;
    await acreditarClientesConductor(env, db, op.referente, lleno ? 1 : programa.minimo);
    await vigilarViajesCortos(db, op.referente);
    return { parte: Number(anotado?.parte ?? 0) };
  } catch (e) {
    console.error('clientes de conductor: no se pudo contar el viaje', operacionId, String(e));
    return { motivo: 'sin_comision' };
  }
}

/**
 * Sin tope por conductor, la trampa pesa más (Richard, 8 dic 2026): si en 30 días lo que gana un
 * conductor sale casi todo (80 % o más) de viajes CORTOS que él mismo hizo a sus propios clientes, el
 * equipo recibe una alerta para revisarlo (no se corta nada solo: puede ser un barrio chico).
 */
async function vigilarViajesCortos(db: D1Database, conductorId: string) {
  const T = TOPES_CLIENTES_CONDUCTOR;
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS todos,
              SUM(o.conductor_id = g.conductor_id AND v.distancia_m_real IS NOT NULL AND v.distancia_m_real < ?2) AS cortos
         FROM ganancias_clientes_conductor g
         JOIN operaciones o ON o.id = g.operacion_id
         LEFT JOIN viajes v ON v.operacion_id = g.operacion_id
        WHERE g.conductor_id = ?1 AND g.creado_en > datetime('now', '-30 days')`,
    )
    .bind(conductorId, T.viajeCortoMetros)
    .first<{ todos: number; cortos: number | null }>();
  const todos = Number(f?.todos ?? 0);
  const cortos = Number(f?.cortos ?? 0);
  if (cortos >= T.alertaViajesCortos && cortos * 5 >= todos * 4)
    await alertaUnaVez(
      db,
      'clientes_conductor_viajes_cortos',
      null,
      conductorId,
      `Un conductor gana casi todo lo de sus clientes con viajes cortos que hace él mismo (${cortos} de ${todos} en 30 días). Revisa si son viajes reales.`,
    );
}

export const CONCEPTO_CLIENTES_CONDUCTOR = 'premio_clientes_conductor';

/** Lo acreditado y lo que espera, por moneda, en centavos. */
async function cuentasDe(db: D1Database, conductorId: string) {
  const { results } = await db
    .prepare(
      `SELECT g.pais, g.moneda, SUM(g.parte) / 100 AS ganado,
              (SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = ?1 AND l.bolsillo = 'prepago'
                 AND l.concepto = '${CONCEPTO_CLIENTES_CONDUCTOR}' AND l.moneda = g.moneda AND l.pais = g.pais) AS acreditado
         FROM ganancias_clientes_conductor g WHERE g.conductor_id = ?1 GROUP BY g.pais, g.moneda`,
    )
    .bind(conductorId)
    .all<{ pais: string; moneda: string; ganado: number; acreditado: number }>();
  return results.map((r) => ({
    pais: r.pais,
    moneda: r.moneda,
    acreditado: Number(r.acreditado),
    pendiente: Math.max(0, Number(r.ganado) - Number(r.acreditado)),
  }));
}

/**
 * Pasa al saldo prepago lo que el conductor juntó, si llega al mínimo. La referencia lleva el total
 * acreditado: dos cierres a la vez escriben la misma y solo entra una (índice único del libro).
 */
export async function acreditarClientesConductor(
  env: Env | undefined,
  db: D1Database,
  conductorId: string,
  minimo: number,
): Promise<number> {
  let total = 0;
  for (const c of await cuentasDe(db, conductorId)) {
    if (c.pendiente < minimo) continue;
    const ref = `clientes-conductor:${conductorId}:${c.moneda}:${c.acreditado + c.pendiente}`;
    const [ins] = await db.batch([
      db
        .prepare(
          `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
           VALUES (?, ?, 'prepago', ?, ?, ?, '${CONCEPTO_CLIENTES_CONDUCTOR}', ?)`,
        )
        .bind(crypto.randomUUID(), conductorId, c.pais, c.moneda, c.pendiente, ref),
      // La contrapartida: es parte de la comisión que Divoox ya cobró, en su libro.
      db
        .prepare(
          `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
           SELECT ?, ?, 'comisiones', ?, ?, ?, '${CONCEPTO_CLIENTES_CONDUCTOR}_pagado', ?
            WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
        )
        .bind(
          crypto.randomUUID(),
          CUENTA_TUMBITE,
          c.pais,
          c.moneda,
          -c.pendiente,
          `${ref}:divoox`,
          ref,
        ),
    ]);
    if (!ins?.meta.changes) continue;
    total += c.pendiente;
    if (env)
      await notificar(env, db, { id: conductorId, app: 'repartidor' }, (i) => ({
        titulo: i === 'en' ? 'Your riders earned you balance' : 'Tus clientes te dieron saldo',
        cuerpo:
          i === 'en'
            ? `${formatearMonto(c.pendiente, c.moneda, i)} from your riders’ trips is now in your balance.`
            : `${formatearMonto(c.pendiente, c.moneda, i)} por los viajes de tus clientes ya están en tu saldo.`,
        datos: { tipo: 'clientes_conductor' },
        canal: 'dinero',
      })).catch((e: unknown) => console.error('clientes de conductor: aviso', String(e)));
  }
  return total;
}

// ───────────────────────── Lo que ve el conductor ─────────────────────────

/** La pantalla «Invita a tus clientes» de Driver. */
export async function misClientesInvitados(
  db: D1Database,
  conductor: { id: string; nombre: string; zonaId: string | null },
  sitio: string,
  ahora = new Date(),
) {
  const codigo = await miCodigo(db, conductor.id, conductor.nombre);
  const programa = await programaClientesDe(db, conductor.zonaId);
  const conteo = await db
    .prepare(
      `SELECT COUNT(*) AS clientes,
              (SELECT COUNT(DISTINCT cliente_id) FROM ganancias_clientes_conductor WHERE conductor_id = ?1) AS con_viajes,
              (SELECT COUNT(*) FROM ganancias_clientes_conductor WHERE conductor_id = ?1) AS viajes,
              (SELECT COALESCE(SUM(parte), 0) / 100 FROM ganancias_clientes_conductor WHERE conductor_id = ?1 AND mes = ?2) AS este_mes
         FROM clientes_de_conductor WHERE conductor_id = ?1 AND estado = 'activo'`,
    )
    .bind(conductor.id, mesDe(ahora))
    .first<{ clientes: number; con_viajes: number; viajes: number; este_mes: number }>();
  const cuentas = await cuentasDe(db, conductor.id);
  const moneda =
    cuentas[0]?.moneda ??
    (conductor.zonaId ? (await paisDeZona(db, conductor.zonaId)).moneda : 'USD');
  return {
    codigo,
    enlace: `${sitio}/join/${codigo}?para=cliente`,
    activo: Boolean(programa?.activo),
    porcentaje: programa?.porcentaje ?? 0,
    // Los meses por cliente y el presupuesto NO van a Driver: los meses solo están en los términos
    // (Docs) y el presupuesto es un freno interno (Richard, 8 dic 2026).
    minimo: programa?.minimo ?? 0,
    moneda,
    clientes: Number(conteo?.clientes ?? 0),
    clientesConViajes: Number(conteo?.con_viajes ?? 0),
    viajes: Number(conteo?.viajes ?? 0),
    ganado: cuentas.reduce((s, c) => s + c.acreditado, 0),
    porAcreditar: cuentas.reduce((s, c) => s + c.pendiente, 0),
    esteMes: Number(conteo?.este_mes ?? 0),
  };
}

/** Para la ficha del cliente en el panel: a qué conductor está unido (o null). */
export async function conductorDelCliente(db: D1Database, clienteId: string) {
  return db
    .prepare(
      `SELECT v.conductor_id AS conductorId, u.nombre, v.estado, v.motivo, v.creado_en AS desde
         FROM clientes_de_conductor v JOIN usuarios u ON u.id = v.conductor_id WHERE v.cliente_id = ?`,
    )
    .bind(clienteId)
    .first<{
      conductorId: string;
      nombre: string;
      estado: string;
      motivo: string | null;
      desde: string;
    }>();
}
