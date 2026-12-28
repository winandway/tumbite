import {
  type ConfigCamiones,
  LARGO_MENSAJE,
  type MensajeDeCamion,
  completaCelular,
  taparCelulares,
  traeCelular,
  type Encargados,
  type Mudanza,
  type EstadoGuia,
  type QuienCarga,
  type TipoDeCamion,
  type TipoDeCarga,
} from '@tumbite/compartido';
import { poderParaComision } from '../creditoConductor';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { guardarError } from '../errores';
import { taparOfensivas } from '../filtroPalabras';
import {
  PREFIJO_FLETE,
  cobrarReservaViaje,
  comisionConductor,
  devolverReservaViaje,
  reservaDeViaje,
  reservarComisionViaje,
} from '../finanzas/conductor';
import { conComisionFlota } from '../flotaComision';
import { sinCobroVigente } from '../fundador';
import { marcarPorFiltro } from '../rutas/moderacion';
import { ErrorDatos } from '../validar';
import { SQL_FOTOS_DE_CARGA } from './fotosCarga';
import { sqlMismoLado } from './lados';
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
  /** C-CAMIONES-SOLO-SECTOR: lo que ve el conductor antes del acuerdo. */
  recoger_sector: string | null;
  entregar_sector: string | null;
  ciudad_recoger?: string | null;
  ciudad_entregar?: string | null;
  dia: string;
  estado: 'abierta' | 'contratada' | 'cerrada';
  camion_id: string | null;
  avisados: number;
  avisados_fuera: number;
  peso_kg: number | null;
  quien_carga: QuienCarga | null;
  tipo_carga: TipoDeCarga | null;
  guia: EstadoGuia | null;
  piso_recoger: number | null;
  piso_entregar: number | null;
  ruta_m: number | null;
  hora: string | null;
  ayudantes: number | null;
  ascensor_recoger: number | null;
  ascensor_entregar: number | null;
  tipo_camion: TipoDeCamion | null;
  /** En JSON, solo donde la consulta las pide (SQL_FOTOS_DE_CARGA). */
  fotos?: string;
  /** C-CAMIONES-ENCARGADO: nunca salen al conductor desde la carga, solo desde el acuerdo aceptado. */
  recibe_recoger_nombre: string | null;
  recibe_recoger_tel: string | null;
  recibe_entregar_nombre: string | null;
  recibe_entregar_tel: string | null;
  vencida_avisada_en: string | null;
  reavisada_en: string | null;
  repetida_de: string | null;
  creado_en: string;
};

/** De dónde a dónde va esa carga guardada, para `exigirRutaPermitida`. */
export const rutaDe = (g: FilaCarga) => ({
  recoger: g.recoger,
  recogerLat: g.recoger_lat,
  recogerLng: g.recoger_lng,
  entregar: g.entregar,
  entregarLat: g.entregar_lat,
  entregarLng: g.entregar_lng,
});

const siONo = (x: number | null) => (x === null ? null : x === 1);

/** Las preguntas opcionales de la carga (C-CAMIONES-MUDANZA y C-CAMIONES-PERMISOS). */
export const mudanzaDe = (
  g: Pick<
    FilaCarga,
    | 'quien_carga'
    | 'piso_recoger'
    | 'piso_entregar'
    | 'tipo_carga'
    | 'guia'
    | 'hora'
    | 'ayudantes'
    | 'ascensor_recoger'
    | 'ascensor_entregar'
    | 'tipo_camion'
    | 'fotos'
  >,
): Mudanza => ({
  quienCarga: g.quien_carga,
  pisoRecoger: g.piso_recoger,
  pisoEntregar: g.piso_entregar,
  tipoCarga: g.tipo_carga,
  guia: g.guia,
  hora: g.hora,
  ayudantes: g.ayudantes,
  ascensorRecoger: siONo(g.ascensor_recoger),
  ascensorEntregar: siONo(g.ascensor_entregar),
  tipoCamion: g.tipo_camion,
  ...(g.fotos ? { fotos: JSON.parse(g.fotos) as string[] } : {}),
});

/** Quién recibe al camión en cada punta, para el dueño de la carga. */
export const encargadosDe = (
  g: Pick<
    FilaCarga,
    | 'recibe_recoger_nombre'
    | 'recibe_recoger_tel'
    | 'recibe_entregar_nombre'
    | 'recibe_entregar_tel'
  >,
): Encargados => {
  const uno = (nombre: string | null, telefono: string | null) =>
    nombre || telefono ? { nombre: nombre ?? '', telefono: telefono ?? '' } : null;
  return {
    recoger: uno(g.recibe_recoger_nombre, g.recibe_recoger_tel),
    entregar: uno(g.recibe_entregar_nombre, g.recibe_entregar_tel),
  };
};

export async function cargaPorId(db: D1Database, id: string): Promise<FilaCarga | null> {
  return db
    .prepare(
      `SELECT g.*, (SELECT z.nombre FROM zonas z WHERE z.id = g.zona_id) AS ciudad_recoger,
              (SELECT z.nombre FROM zonas z WHERE z.id = g.zona_entrega_id) AS ciudad_entregar,
              ${SQL_FOTOS_DE_CARGA('g')} AS fotos
         FROM camiones_cargas g WHERE g.id = ?`,
    )
    .bind(id)
    .first<FilaCarga>();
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
              (SELECT 1 FROM camiones_acuerdos a WHERE a.carga_id = ?1 AND a.conductor_id = ?2 LIMIT 1) AS acuerdo,
              (SELECT 1 FROM camiones_acuerdos a WHERE a.carga_id = ?1 AND a.conductor_id = ?2 AND a.estado = 'aceptado') AS contratado,
              (${sqlMismoLado('?4', '?2')} AND ${sqlMismoLado('?4', '?5')}) AS suLado`,
    )
    .bind(carga.id, conductorId, carga.camion_id ?? '', carga.zona_id, carga.cliente_id)
    .first<{
      contesto: number | null;
      suyo: number | null;
      escrito: number | null;
      acuerdo: number | null;
      contratado: number | null;
      suLado: number;
    }>();
  // C-CAMIONES-DOS-LADOS: entre lo de prueba y lo real no se escriben. Un flete ya contratado sí se termina.
  if (!f?.contratado && f?.suLado !== 1) return false;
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
export const SERVICIO_FINANCIERO = 'car' as const;

/**
 * La comisión que Divoox le cobraría HOY a ese conductor por ese precio en esa ciudad: la de la ciudad o,
 * si no tiene, la general del país (varias filas iguales no se suman: rige una). `null` = no hay ninguna
 * política, y entonces no se firma nada; el cero solo sale de sus días sin cobro o de su flota. Las mismas piezas y en el mismo orden que `reservarComisionViaje`:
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
 * ¿Le alcanza al conductor para esa comisión? Su saldo (lo ya apartado de otros fletes y viajes no está
 * ahí), sus ganancias en la app y su crédito. SOLO LECTURA: se pregunta al armar el acuerdo, para no
 * mandarle al cliente uno que no se puede firmar. Quien la aparta de verdad es `apartarComision`.
 */
export async function alcanzaParaComision(
  db: D1Database,
  a: { conductorId: string; pais: string; moneda: string; monto: number },
): Promise<{ alcanza: boolean; falta: number }> {
  if (a.monto <= 0) return { alcanza: true, falta: 0 };
  const poder = (await poderParaComision(db, [a.conductorId], a.pais, a.moneda)).get(a.conductorId);
  const falta = a.monto - (poder ?? 0);
  return { alcanza: falta <= 0, falta: Math.max(0, falta) };
}

/*
 * C-CAMIONES-RESERVA-COMISION (26 dic 2026, orden de Richard) — Venezuela. La comisión se aparta cuando el
 * cliente acepta, se cobra al entregar y vuelve al conductor si el flete no se hace, con la MISMA pieza de
 * los viajes. La fila del acuerdo decide quién gana cuando dos cosas pasan a la vez (cobrar y anular):
 * primero se escribe su estado, con la condición en la misma sentencia, y después se mueve el dinero. Lo
 * que se corte entre las dos lo termina la pasada del reloj (`cuadrarReservas`).
 */
export const operacionDeFlete = (acuerdoId: string) => `${PREFIJO_FLETE}${acuerdoId}`;

/** Aparta la comisión del acuerdo, una sola vez. `ok: false` = no le alcanza, y cuánto le falta. */
export async function apartarComision(
  db: D1Database,
  a: FilaAcuerdo,
): Promise<{ ok: boolean; monto: number; falta: number }> {
  const r = await reservarComisionViaje(db, {
    servicio: SERVICIO_FINANCIERO,
    pais: a.pais,
    ciudad: a.zona_id,
    moneda: a.moneda,
    operacionId: operacionDeFlete(a.id),
    conductorId: a.conductor_id,
    valor: a.precio,
  });
  if (r.ok) {
    const { monto } = await reservaDeViaje(db, operacionDeFlete(a.id), a.conductor_id);
    return { ok: true, monto, falta: 0 };
  }
  const { falta } = await alcanzaParaComision(db, {
    conductorId: a.conductor_id,
    pais: a.pais,
    moneda: a.moneda,
    monto: r.monto,
  });
  return { ok: false, monto: r.monto, falta };
}

/**
 * Con el flete ya contratado, su comisión tiene que seguir apartada: otra petición del mismo acuerdo pudo
 * devolverla mientras se firmaba (como en los viajes). Si ya no alcanza, el flete sigue y el equipo lo ve.
 */
export async function asegurarApartada(db: D1Database, a: FilaAcuerdo): Promise<void> {
  if ((await reservaDeViaje(db, operacionDeFlete(a.id), a.conductor_id)).apartada) return;
  if ((await apartarComision(db, a)).ok) return;
  await guardarError(
    db,
    'POST',
    '/camiones · comision-al-aceptar',
    new Error(`El flete ${a.id} quedó sin su comisión apartada`),
    a.conductor_id,
  );
}

/** Lo apartado de ese flete vuelve al saldo del conductor. Repetir no devuelve dos veces. */
export async function liberarComision(
  db: D1Database,
  a: Pick<FilaAcuerdo, 'id' | 'conductor_id'>,
  motivo: string,
): Promise<number> {
  return devolverReservaViaje(db, operacionDeFlete(a.id), a.conductor_id, motivo);
}

/** Lo mismo, después de un cambio que ya quedó escrito: si la base falla, lo termina la pasada. */
export const liberarSinTumbar = (
  db: D1Database,
  a: Pick<FilaAcuerdo, 'id' | 'conductor_id'>,
  motivo: string,
) =>
  liberarComision(db, a, motivo).catch((e: unknown) =>
    console.error('camiones: devolver la comisión apartada', a.id, String(e)),
  );

/**
 * El equipo resolvió que esa comisión no se cobra (la entrega no ocurrió, por ejemplo): lo apartado vuelve
 * al conductor. Una ya cobrada no se devuelve desde aquí. La auditoría y la marca van juntas y con la
 * misma condición: o quedan las dos o ninguna. Un segundo toque no anota nada.
 */
export async function anularComision(
  db: D1Database,
  a: FilaAcuerdo,
  actorId: string,
  motivo: string,
): Promise<void> {
  const sePuede = `a.id = ?1 AND a.estado = 'aceptado' AND a.comision_estado != 'cobrada'
    AND a.comision_anulada_en IS NULL AND (a.paso IN ('entregado', 'pagado') OR ${SQL_FLETE_EN_REVISION})`;
  const [, r] = await db.batch([
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?2, 'camiones.sin-comision', 'camiones_acuerdo:' || a.id,
                json_object('comisionEstado', CASE WHEN a.comision_prevista > 0 THEN 'apartada' ELSE 'sin_cobro' END,
                            'comisionPrevista', a.comision_prevista), ?3
           FROM camiones_acuerdos a WHERE ${sePuede}`,
      )
      .bind(a.id, actorId, JSON.stringify({ comisionEstado: 'sin_cobro', motivo })),
    db
      .prepare(
        `UPDATE camiones_acuerdos AS a SET comision_anulada_en = datetime('now'), actualizado_en = datetime('now')
          WHERE ${sePuede}`,
      )
      .bind(a.id),
  ]);
  const f = await db
    .prepare(
      'SELECT estado, comision_estado, comision_anulada_en FROM camiones_acuerdos WHERE id = ?',
    )
    .bind(a.id)
    .first<Pick<FilaAcuerdo, 'estado' | 'comision_estado' | 'comision_anulada_en'>>();
  if (Number(r?.meta.changes ?? 0) > 0 || f?.comision_anulada_en) {
    await liberarSinTumbar(db, a, 'camion_sin_comision');
    return;
  }
  if (f?.estado !== 'aceptado')
    throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  throw new ErrorDatos(
    f.comision_estado === 'cobrada'
      ? 'La comisión de ese flete ya se cobró. Desde aquí no se devuelve.'
      : 'Ese flete todavía no se entregó ni está en revisión.',
    undefined,
    409,
  );
}

async function cobradoEnLibro(db: D1Database, a: Pick<FilaAcuerdo, 'id' | 'conductor_id'>) {
  const f = await db
    .prepare(
      `SELECT -COALESCE(SUM(monto), 0) AS monto FROM libro
        WHERE referencia >= ?1 || ':' AND referencia < ?1 || ';'
          AND substr(referencia, -18) = ':cobrada:reservado'`,
    )
    .bind(`reserva_camion:${a.id}:${a.conductor_id}`)
    .first<{ monto: number }>();
  return Number(f?.monto ?? 0);
}

/**
 * Cobra lo apartado, UNA sola vez, si el flete ya se entregó y no está en revisión del equipo (en disputa
 * o con un problema abierto) ni anulado. Primero se queda con la marca y después mueve el dinero;
 * `comision_cobrada` solo se escribe con el dinero ya movido. Repetir no cobra dos veces.
 */
export async function cobrarComision(db: D1Database, acuerdoId: string): Promise<void> {
  await db
    .prepare(
      `UPDATE camiones_acuerdos AS a SET comision_estado = 'cobrada', actualizado_en = datetime('now')
        WHERE a.id = ? AND a.estado = 'aceptado' AND a.paso IN ('entregado', 'pagado')
          AND a.comision_prevista > 0 AND a.comision_estado != 'cobrada' AND a.comision_anulada_en IS NULL
          AND NOT ${SQL_FLETE_EN_REVISION}`,
    )
    .bind(acuerdoId)
    .run();
  const a = await db
    .prepare(
      "SELECT * FROM camiones_acuerdos WHERE id = ? AND comision_estado = 'cobrada' AND comision_cobrada = 0",
    )
    .bind(acuerdoId)
    .first<FilaAcuerdo>();
  if (!a) return;
  const op = operacionDeFlete(a.id);
  const v = await reservaDeViaje(db, op, a.conductor_id);
  // Sin nada apartado (no debería pasar): se aparta ahora. Si ya se cobró, solo faltaba la marca.
  if (!v.apartada && !(await apartarComision(db, a)).ok) {
    await db
      .prepare(
        "UPDATE camiones_acuerdos SET comision_estado = 'sin_cobro' WHERE id = ? AND comision_cobrada = 0",
      )
      .bind(a.id)
      .run();
    throw new Error(
      `El flete ${a.id} se entregó sin su comisión apartada (${a.comision_prevista})`,
    );
  }
  // Lo que dice el libro, nunca lo previsto: ahora, o en un intento anterior que se cortó antes de anotarlo.
  const monto = (await cobrarReservaViaje(db, op, a.conductor_id)) || (await cobradoEnLibro(db, a));
  if (monto <= 0) {
    // No había nada apartado y hoy no le toca comisión: no se cobró nada, y así queda dicho.
    await db
      .prepare(
        "UPDATE camiones_acuerdos SET comision_estado = 'sin_cobro', comision_prevista = 0 WHERE id = ? AND comision_cobrada = 0",
      )
      .bind(a.id)
      .run();
    throw new Error(`El flete ${a.id} se entregó sin comisión apartada ni vigente`);
  }
  await db
    .prepare('UPDATE camiones_acuerdos SET comision_cobrada = ? WHERE id = ?')
    .bind(monto, a.id)
    .run();
}

/** Lo mismo, sin tumbar lo que ya quedó hecho (entregar, resolver): si falla, lo termina la pasada. */
export const cobrarSinTumbar = (db: D1Database, acuerdoId: string) =>
  cobrarComision(db, acuerdoId).catch(async (e: unknown) => {
    console.error('camiones: cobrar la comisión', acuerdoId, String(e));
    await guardarError(db, 'POST', '/camiones · comision-de-flete', e).catch((x: unknown) =>
      console.error('camiones: no se pudo guardar el error', acuerdoId, String(x)),
    );
  });

/** Cómo está la comisión de un acuerdo, para Driver y el panel. «Cobrada» y «apartada», solo si el libro lo dice. */
export function estadoDeComision(
  a: Pick<FilaAcuerdo, 'estado' | 'comision_cobrada' | 'comision_apartada' | 'comision_anulada_en'>,
): 'sin_cobro' | 'apartada' | 'cobrada' {
  if (a.comision_cobrada > 0) return 'cobrada';
  return a.estado === 'aceptado' && a.comision_apartada > 0 && !a.comision_anulada_en
    ? 'apartada'
    : 'sin_cobro';
}

/** Minutos que se le dan a una petición en curso antes de dar por cortado lo que dejó a medias. */
const MINUTOS_A_MEDIAS = 10;
const LOTE_RESERVAS = 50;

/**
 * La pasada: nada queda apartado para siempre. Cobra lo entregado que no se terminó de cobrar y devuelve lo
 * apartado de un acuerdo que no se firmó, se canceló o el equipo dejó sin comisión. Sin nada que hacer,
 * dos lecturas por índice. Lo que no se pueda cuadrar queda en el registro de errores del equipo.
 */
export async function cuadrarReservas(db: D1Database): Promise<number> {
  const espera = `-${MINUTOS_A_MEDIAS} minutes`;
  const [porCobrar, porDevolver] = await Promise.all([
    db
      .prepare(
        `SELECT a.id FROM camiones_acuerdos a
          WHERE a.estado = 'aceptado' AND a.paso IN ('entregado', 'pagado') AND a.comision_prevista > 0
            AND a.comision_cobrada = 0 AND a.comision_anulada_en IS NULL AND NOT ${SQL_FLETE_EN_REVISION}
            AND a.actualizado_en < datetime('now', ?)
            -- Lo que lleva más de un día sin poderse cobrar se intenta una vez al día, no en cada pasada.
            AND (a.entregado_en > datetime('now', '-1 day') OR a.actualizado_en < datetime('now', '-1 day')) ORDER BY a.entregado_en LIMIT ${LOTE_RESERVAS}`,
      )
      .bind(espera)
      .all<{ id: string }>(),
    // Por el índice único de la referencia: solo las reservas de fletes, nunca el libro entero.
    db
      .prepare(
        `SELECT a.id, a.conductor_id FROM (
           SELECT substr(l.referencia, 16, instr(substr(l.referencia, 16), ':') - 1) AS id, l.cuenta_id
             FROM libro l
            WHERE l.referencia >= 'reserva_camion:' AND l.referencia < 'reserva_camion;'
              AND l.bolsillo = 'reservado'
            GROUP BY 1, 2
           HAVING SUM(l.monto) > 0 AND MAX(l.creado_en) < datetime('now', ?)) r
         JOIN camiones_acuerdos a ON a.id = r.id AND a.conductor_id = r.cuenta_id
        WHERE a.estado != 'aceptado' OR a.comision_anulada_en IS NOT NULL LIMIT ${LOTE_RESERVAS}`,
      )
      .bind(espera)
      .all<{ id: string; conductor_id: string }>(),
  ]);
  let n = 0;
  const intentar = async (id: string, hacer: () => Promise<unknown>) => {
    try {
      await hacer();
      n++;
    } catch (e) {
      console.error('camiones: cuadrar la comisión', id, String(e));
      await guardarError(db, 'POST', '/camiones · comision-de-flete', e, null).catch((x: unknown) =>
        console.error('camiones: no se pudo guardar el error', id, String(x)),
      );
    }
  };
  for (const a of porCobrar.results) await intentar(a.id, () => cobrarComision(db, a.id));
  for (const a of porDevolver.results)
    await intentar(a.id, () => liberarComision(db, a, 'camion_reparada'));
  return n;
}
