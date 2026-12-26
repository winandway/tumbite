import {
  type ConfigCamiones,
  LARGO_MENSAJE,
  type MensajeDeCamion,
  completaCelular,
  taparCelulares,
  traeCelular,
} from '@tumbite/compartido';
import { poderParaComision, prepararComision } from '../creditoConductor';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { taparOfensivas } from '../filtroPalabras';
import { cobrarComisionConductor, comisionConductor } from '../finanzas/conductor';
import { conComisionFlota } from '../flotaComision';
import { sinCobroVigente } from '../fundador';
import { marcarPorFiltro } from '../rutas/moderacion';
import { ErrorDatos } from '../validar';
import { avisarSinComision } from './avisos';
import { type FilaAcuerdo, SQL_FLETE_EN_REVISION, sqlMensajeALaVista } from './comun';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. El hilo de un trato (una carga y un conductor): el chat con su
 * aviso amarillo y la comisión de Divoox, que sale del saldo prepago del conductor. El dinero del
 * flete es entre ellos: aquí solo se llama a la pieza de comisiones, nunca se escribe en el libro.
 */
export type FilaCarga = {
  id: string;
  cliente_id: string;
  zona_id: string;
  que_lleva: string;
  recoger: string;
  recoger_lat: number | null;
  recoger_lng: number | null;
  entregar: string;
  entregar_lat: number | null;
  entregar_lng: number | null;
  zona_entrega_id: string | null;
  dia: string;
  estado: 'abierta' | 'contratada' | 'cerrada';
  camion_id: string | null;
  avisados: number;
  avisados_fuera: number;
  peso_kg: number | null;
  vencida_avisada_en: string | null;
  reavisada_en: string | null;
  repetida_de: string | null;
  creado_en: string;
};

export async function cargaPorId(db: D1Database, id: string): Promise<FilaCarga | null> {
  return db.prepare('SELECT * FROM camiones_cargas WHERE id = ?').bind(id).first<FilaCarga>();
}

/**
 * ¿Ese conductor tiene hilo con esa carga? Solo si contestó con su precio, si el cliente le avisó a
 * su camión, si ya hay un acuerdo entre los dos, o si el cliente ya le escribió (le avisó a él y después
 * abrió la carga a todos: la conversación no se pierde). Un conductor no le escribe a un cliente en frío.
 */
export async function hayHilo(db: D1Database, carga: FilaCarga, conductorId: string) {
  const f = await db
    .prepare(
      `SELECT (SELECT 1 FROM camiones_respuestas r WHERE r.carga_id = ?1 AND r.conductor_id = ?2 AND r.estado = 'enviada') AS contesto,
              (SELECT 1 FROM vehiculos v WHERE v.id = ?3 AND v.conductor_id = ?2) AS suyo,
              (SELECT 1 FROM camiones_mensajes m WHERE m.carga_id = ?1 AND m.conductor_id = ?2 AND m.de = 'cliente' LIMIT 1) AS escrito,
              (SELECT 1 FROM camiones_acuerdos a WHERE a.carga_id = ?1 AND a.conductor_id = ?2 LIMIT 1) AS acuerdo`,
    )
    .bind(carga.id, conductorId, carga.camion_id ?? '')
    .first<{
      contesto: number | null;
      suyo: number | null;
      escrito: number | null;
      acuerdo: number | null;
    }>();
  return Boolean(f?.contesto || f?.suyo || f?.escrito || f?.acuerdo);
}

/** Bloquea a la otra persona del hilo. La app nunca manda su id: sale de la carga y del conductor. */
export async function bloquearEnHilo(db: D1Database, yo: string, otro: string) {
  await db
    .prepare('INSERT OR IGNORE INTO bloqueos_usuario (usuario_id, bloqueado_id) VALUES (?, ?)')
    .bind(yo, otro)
    .run();
}

/** ¿Ya acordaron un precio? Desde ahí el aviso amarillo no sale más entre estos dos. */
async function yaAcordaron(db: D1Database, cargaId: string, conductorId: string) {
  return Boolean(
    await db
      .prepare(
        "SELECT 1 FROM camiones_acuerdos WHERE carga_id = ? AND conductor_id = ? AND estado = 'aceptado' LIMIT 1",
      )
      .bind(cargaId, conductorId)
      .first(),
  );
}

type FilaMensaje = {
  id: string;
  de: 'cliente' | 'conductor';
  texto: string;
  aviso_celular: number;
  creado_en: string;
  leido_en: string | null;
};

/**
 * Los mensajes del hilo. Mirar no escribe, salvo la primera vez que hay algo sin leer del otro lado:
 * ahí se marcan leídos, una sola sentencia. No salen los que ocultó el equipo ni, si quien mira
 * bloqueó al otro, los del otro (que quedan sin leer: si lo desbloquea, los encuentra como nuevos).
 */
export async function leerHilo(
  db: D1Database,
  carga: FilaCarga,
  conductorId: string,
  quien: 'cliente' | 'conductor',
): Promise<MensajeDeCamion[]> {
  const [yo, otro] =
    quien === 'cliente' ? [carga.cliente_id, conductorId] : [conductorId, carga.cliente_id];
  const { results } = await db
    .prepare(
      `SELECT m.id, m.de, m.texto, m.aviso_celular, m.creado_en, m.leido_en FROM camiones_mensajes m
        WHERE m.carga_id = ?1 AND m.conductor_id = ?2 AND ${sqlMensajeALaVista('m')}
          AND (m.de = ?3 OR NOT EXISTS (SELECT 1 FROM bloqueos_usuario WHERE usuario_id = ?4 AND bloqueado_id = ?5))
        ORDER BY m.creado_en, m.rowid LIMIT 300`,
    )
    .bind(carga.id, conductorId, quien, yo, otro)
    .all<FilaMensaje>();
  if (results.some((m) => m.de !== quien && !m.leido_en))
    await db
      .prepare(
        `UPDATE camiones_mensajes SET leido_en = datetime('now')
          WHERE carga_id = ? AND conductor_id = ? AND de != ? AND leido_en IS NULL`,
      )
      .bind(carga.id, conductorId, quien)
      .run();
  return results.map((m) => ({
    id: m.id,
    de: m.de,
    texto: m.texto,
    avisoCelular: m.aviso_celular === 1,
    creadoEn: m.creado_en,
  }));
}

/**
 * Los textos que se ven ANTES del acuerdo (la nota del aviso, la carga, la tarjeta y el cambio pedido)
 * no llevan un celular: se le dice a la persona, en su casilla. El chat es otra cosa: ahí solo sale el
 * aviso amarillo y nada se bloquea.
 */
export function exigirSinCelular(textos: Record<string, string>) {
  for (const [campo, texto] of Object.entries(textos))
    if (traeCelular(texto))
      throw new ErrorDatos(
        'Aquí no va un número de teléfono. Cuando se pongan de acuerdo, hablan por el chat de Divoox.',
        campo,
        422,
      );
}

const TOPE_MENSAJES_10_MIN = 40;

/**
 * Guarda un mensaje. Si trae un celular (entero, en letras, con espacios, o completado con el mensaje
 * anterior de la misma persona) y todavía no hay acuerdo, lleva el aviso amarillo debajo. No se
 * bloquea: solo se tapa si el equipo encendió ese interruptor.
 */
export async function escribirEnHilo(
  db: D1Database,
  cfg: ConfigCamiones,
  carga: FilaCarga,
  conductorId: string,
  quien: 'cliente' | 'conductor',
  textoCrudo: string,
): Promise<MensajeDeCamion> {
  const limpio = textoCrudo.trim().slice(0, LARGO_MENSAJE);
  if (!limpio) throw new ErrorDatos('Escribe tu mensaje.', 'texto', 422);
  const previos = await db
    .prepare(
      `SELECT texto, (SELECT COUNT(*) FROM camiones_mensajes n WHERE n.carga_id = ?1 AND n.conductor_id = ?2
                        AND n.de = ?3 AND n.creado_en > datetime('now', '-10 minutes')) AS recientes
         FROM camiones_mensajes WHERE carga_id = ?1 AND conductor_id = ?2 AND de = ?3
        ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(carga.id, conductorId, quien)
    .first<{ texto: string; recientes: number }>();
  if (Number(previos?.recientes ?? 0) >= TOPE_MENSAJES_10_MIN)
    throw new ErrorDatos('Vas muy rápido. Espera un momento y sigue escribiendo.', undefined, 429);
  const acordado = await yaAcordaron(db, carga.id, conductorId);
  const conCelular =
    !acordado && (traeCelular(limpio) || completaCelular(previos?.texto ?? '', limpio));
  const { texto: sinOfensas, tapado } = taparOfensivas(limpio);
  let texto = sinOfensas;
  if (conCelular && cfg.taparCelular) texto = taparCelulares(texto);
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO camiones_mensajes (id, carga_id, conductor_id, cliente_id, de, texto, aviso_celular)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, carga.id, conductorId, carga.cliente_id, quien, texto, conCelular ? 1 : 0)
    .run();
  // Lo que tapó el filtro de palabras queda en la bandeja «Reportes», como en el viaje y en Flex.
  if (tapado)
    await marcarPorFiltro(db, {
      tipo: 'mensaje_camion',
      ref: id,
      objeto: 'carga',
      objetoId: carga.id,
      autorId: quien === 'cliente' ? carga.cliente_id : conductorId,
      texto: limpio,
    });
  return { id, de: quien, texto, avisoCelular: conCelular, creadoEn: new Date().toISOString() };
}

/** Carga, como servicio financiero, cobra como Carro (vehículo de cuatro ruedas): C-CARGA. */
const SERVICIO_FINANCIERO = 'car' as const;

/**
 * La comisión que Divoox le cobraría HOY a ese conductor por ese precio en esa ciudad: la de la ciudad o,
 * si no tiene, la general del país (varias filas iguales no se suman: rige una). `null` = no hay ninguna
 * política, y entonces no se firma nada; el cero solo sale de sus días sin cobro o de su flota. Las mismas piezas y en el mismo orden que `cobrarComisionConductor`:
 * sus días sin cobro, la comisión de la ciudad y la de su flota. Lo que se muestra es lo que se cobra.
 */
export async function comisionDe(
  db: D1Database,
  a: { conductorId: string; pais: string; zonaId: string; moneda: string; precio: number },
): Promise<number | null> {
  if (await sinCobroVigente(db, a.conductorId)) return 0;
  const c = await conComisionFlota(
    db,
    a.conductorId,
    a.precio,
    await comisionConductor(db, {
      servicio: SERVICIO_FINANCIERO,
      pais: a.pais,
      ciudad: a.zonaId,
      moneda: a.moneda,
      valor: a.precio,
    }),
  );
  return c ? Math.max(0, c.monto) : null;
}

/** Sin política de comisión no se prepara ni se firma un acuerdo: se le avisa al equipo y se dice. */
export async function exigirComision(
  env: Env,
  db: D1Database,
  a: { conductorId: string; pais: string; zonaId: string; moneda: string; precio: number },
): Promise<number> {
  const comision = await comisionDe(db, a);
  if (comision !== null) return comision;
  await avisarSinComision(env, db, a.zonaId).catch((e: unknown) =>
    console.error('camiones: avisar al equipo que falta la comisión', String(e)),
  );
  throw new ErrorDatos('No pudimos preparar este acuerdo. Ya avisamos al equipo.', undefined, 409);
}

/**
 * Las comisiones de sus fletes contratados que todavía no se cobran (se cobran al entregar): ese saldo
 * ya está comprometido, aunque siga en su cuenta.
 */
export async function comisionComprometida(
  db: D1Database,
  a: { conductorId: string; pais: string; moneda: string },
): Promise<number> {
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(comision_prevista), 0) AS n FROM camiones_acuerdos
        WHERE conductor_id = ? AND pais = ? AND moneda = ? AND estado = 'aceptado'
          AND paso IN ('contratado', 'recogida', 'en_viaje') AND comision_estado != 'cobrada'
          AND comision_anulada_en IS NULL`,
    )
    .bind(a.conductorId, a.pais, a.moneda)
    .first<{ n: number }>();
  return Number(f?.n ?? 0);
}

/**
 * ¿Puede el conductor pagar esa comisión? Cuenta su saldo prepago más lo que la pieza de crédito le
 * deja usar (sus ganancias en la app y su crédito). Se pregunta ANTES de proponer el acuerdo: así el
 * cliente nunca acepta un trato que después no se puede cobrar.
 * Riesgo conocido: dos acuerdos aceptados en el mismo instante pueden pasar los dos esta comprobación;
 * solo lo cierra una reserva real de la comisión, que toca la billetera (pendiente de orden de Richard).
 */
export async function alcanzaParaComision(
  db: D1Database,
  a: { conductorId: string; pais: string; moneda: string; monto: number },
): Promise<{ alcanza: boolean; falta: number }> {
  if (a.monto <= 0) return { alcanza: true, falta: 0 };
  // SOLO LECTURA (orden de Gerencia, 26 dic 2026): comprobar no mueve dinero. Las ganancias se suman
  // al leer, sin pasarlas al saldo; eso solo ocurre al cobrar la comisión, cuando marca «Entregado».
  const poder = (await poderParaComision(db, [a.conductorId], a.pais, a.moneda)).get(a.conductorId);
  const falta = a.monto - (poder ?? 0);
  return { alcanza: falta <= 0, falta: Math.max(0, falta) };
}

async function comisionAnulada(db: D1Database, acuerdoId: string): Promise<boolean> {
  const f = await db
    .prepare(
      'SELECT 1 AS si FROM camiones_acuerdos WHERE id = ? AND comision_anulada_en IS NOT NULL',
    )
    .bind(acuerdoId)
    .first<{ si: number }>();
  return Boolean(f);
}

const refComision = (acuerdoId: string) => `camiones:${acuerdoId}`;

/**
 * El equipo resolvió que esa comisión no se cobra (la entrega no ocurrió, por ejemplo). Solo si no se ha
 * cobrado: devolver una ya cobrada es cosa de la billetera, no de aquí. Se mira también el libro, porque
 * el cobro pudo salir y la marca del acuerdo quedarse atrás. La auditoría y la marca van juntas y con la
 * misma condición: o quedan las dos o ninguna. Un segundo toque no anota nada.
 */
export async function anularComision(
  db: D1Database,
  a: FilaAcuerdo,
  actorId: string,
  motivo: string,
): Promise<void> {
  const sePuede = `a.id = ?1 AND a.estado = 'aceptado' AND a.comision_estado != 'cobrada'
    AND a.comision_anulada_en IS NULL AND (a.paso IN ('entregado', 'pagado') OR ${SQL_FLETE_EN_REVISION})
    AND NOT EXISTS (SELECT 1 FROM libro l WHERE l.referencia = ?2)`;
  const ref = `comision_conductor:${SERVICIO_FINANCIERO}:${refComision(a.id)}:prepago`;
  const [, r] = await db.batch([
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?3, 'camiones.sin-comision', 'camiones_acuerdo:' || a.id,
                json_object('comisionEstado', a.comision_estado, 'comisionPrevista', a.comision_prevista), ?4
           FROM camiones_acuerdos a WHERE ${sePuede}`,
      )
      .bind(a.id, ref, actorId, JSON.stringify({ comisionEstado: 'sin_cobro', motivo })),
    db
      .prepare(
        `UPDATE camiones_acuerdos AS a SET comision_estado = 'sin_cobro', comision_cobrada = 0,
                comision_anulada_en = datetime('now'), actualizado_en = datetime('now')
          WHERE ${sePuede}`,
      )
      .bind(a.id, ref),
  ]);
  if (Number(r?.meta.changes ?? 0) > 0 || (await comisionAnulada(db, a.id))) return;
  if (a.estado !== 'aceptado') throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  const cobrada = await db
    .prepare(
      `SELECT 1 FROM camiones_acuerdos WHERE id = ?1 AND comision_estado = 'cobrada'
       UNION ALL SELECT 1 FROM libro WHERE referencia = ?2 LIMIT 1`,
    )
    .bind(a.id, ref)
    .first();
  throw new ErrorDatos(
    cobrada
      ? 'La comisión de ese flete ya se cobró. Desde aquí no se devuelve.'
      : 'Ese flete todavía no se entregó ni está en revisión.',
    undefined,
    409,
  );
}

/**
 * Cobra la comisión del acuerdo, UNA sola vez (la pieza de comisiones la reconoce por su referencia).
 * Si el saldo no alcanza queda «pendiente»: el flete sigue su curso y el cliente no se entera. Si la
 * política desapareció con el flete en curso también queda pendiente, y se entera el equipo: nunca cero
 * en silencio.
 */
export async function cobrarComision(env: Env, db: D1Database, a: FilaAcuerdo) {
  if (a.comision_estado === 'cobrada')
    return { estado: 'cobrada' as const, monto: a.comision_cobrada };
  // Se mira en la base, no en `a`: el equipo pudo resolver no cobrarla después de que se leyó.
  if (await comisionAnulada(db, a.id)) return { estado: 'sin_cobro' as const, monto: 0 };
  // La de hoy, que es la que se cobra: sus días sin cobro pudieron terminar desde que propuso.
  const monto = await comisionDe(db, {
    conductorId: a.conductor_id,
    pais: a.pais,
    zonaId: a.zona_id,
    moneda: a.moneda,
    precio: a.precio,
  });
  if (monto === null) {
    await dejarComisionPendiente(db, a.id);
    await avisarSinComision(env, db, a.zona_id);
    return { estado: 'sin_politica' as const, monto: 0 };
  }
  await prepararComision(db, {
    conductorId: a.conductor_id,
    pais: a.pais,
    moneda: a.moneda,
    monto,
  }).catch((e: unknown) => console.error('camiones: preparar comisión', String(e)));
  const r = await cobrarComisionConductor(db, {
    servicio: SERVICIO_FINANCIERO,
    pais: a.pais,
    ciudad: a.zona_id,
    moneda: a.moneda,
    conductorId: a.conductor_id,
    operacionRef: refComision(a.id),
    valor: a.precio,
  });
  const estado = r.cobrado
    ? 'cobrada'
    : r.motivo === 'saldo_insuficiente'
      ? 'pendiente'
      : 'sin_cobro';
  await db
    .prepare(
      // Lo cobrado, cobrado queda dicho aunque el equipo la haya anulado en ese mismo instante; lo no
      // cobrado nunca le quita la marca de anulada.
      `UPDATE camiones_acuerdos SET comision_estado = ?1, comision_cobrada = ?2, comision_anulada_en = NULL,
              actualizado_en = datetime('now')
        WHERE id = ?3 AND (?1 = 'cobrada' OR comision_anulada_en IS NULL)`,
    )
    .bind(estado, r.cobrado ? r.monto : 0, a.id)
    .run();
  return { estado, monto: r.cobrado ? r.monto : 0 };
}

/**
 * El cobro falló al entregar (la base ocupada, por ejemplo): queda «pendiente», así se cobra antes de
 * su próximo acuerdo y no se pierde.
 */
export async function dejarComisionPendiente(db: D1Database, acuerdoId: string) {
  await db
    .prepare(
      `UPDATE camiones_acuerdos SET comision_estado = 'pendiente', actualizado_en = datetime('now')
        WHERE id = ? AND comision_estado != 'cobrada' AND comision_anulada_en IS NULL`,
    )
    .bind(acuerdoId)
    .run();
}

/**
 * ¿El flete está en revisión del equipo (en disputa o con un problema abierto)? Mientras lo esté, su
 * comisión no se cobra: espera a que el equipo resuelva (decisión de Gerencia, 26 dic 2026).
 */
export async function enRevision(db: D1Database, acuerdoId: string): Promise<boolean> {
  const f = await db
    .prepare(`SELECT 1 AS si FROM camiones_acuerdos a WHERE a.id = ? AND ${SQL_FLETE_EN_REVISION}`)
    .bind(acuerdoId)
    .first<{ si: number }>();
  return Boolean(f);
}

/**
 * Los acuerdos del conductor con la comisión sin cobrar (no le alcanzó el saldo o el cobro falló). Los
 * que están en revisión del equipo no entran: esperan.
 */
export async function comisionesPendientes(db: D1Database, conductorId: string) {
  const { results } = await db
    .prepare(
      `SELECT a.*, '' AS cliente, '' AS conductor FROM camiones_acuerdos a
        WHERE a.conductor_id = ? AND a.comision_estado = 'pendiente' AND a.comision_anulada_en IS NULL
          AND NOT ${SQL_FLETE_EN_REVISION}
        ORDER BY a.entregado_en LIMIT 10`,
    )
    .bind(conductorId)
    .all<FilaAcuerdo>();
  return results;
}
