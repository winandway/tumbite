import {
  type CarreraDeConductor,
  type CausaCarrera,
  type EstadoCarrera,
  type FinCarrera,
  type MotivoNoCarrera,
  type OrigenCarrera,
  type ResultadoCarrera,
  textoFinCarrera,
} from '@tumbite/compartido';
import { enHorario } from './camila/pilotoDriver';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { PREFIJO_PRUEBA, avisarUnaPrueba, responderPrueba } from './pruebaTimbre';
import { veredictosTrabajo } from './puedeTrabajar';
import { leerSegundosOferta, segundosOfertaOperacion } from './tiempoOferta';
import { type FilaIntento, diagnosticoDe, servicioDe } from './timbreBienvenida';
import { leerAjustesTrabadas } from './trabadasAjustes';

/**
 * C-CARRERA-DE-PRUEBA (26 dic 2026, Richard) — todos los países, solo servidor y paneles.
 *
 * Richard: «creamos una opción donde le estemos mandando a esa persona una carrera de prueba… Cuando la
 * persona le salga la carrera, la acepte y que les diga que la carrera era de prueba para ver cómo
 * estaba su aplicación… Tienes que estar seguro de que esa persona tiene la cuenta atascada y que su
 * problema es real».
 *
 * Es la prueba de timbre de siempre (`pruebas_timbre`, `avisarUnaPrueba`: el mismo aviso, sonido, canal,
 * vigencia y pantalla de una oferta real), dirigida a UNA persona. No hay operación, viaje, oferta real,
 * dinero, bono, racha ni tasa de aceptación. La manda:
 * - una persona (superadmin o Gerente de Zona con su permiso): `tanda` con prefijo `eq_`;
 * - el reloj, con su interruptor encendido (nace apagado): prefijo `au_`.
 *
 * Al terminar se le dice al conductor que era una prueba y cómo salió, UNA sola vez
 * (`resultado_avisado_en`). El caso de «Cuentas trabadas» NO se cierra por aceptar una prueba.
 */
export const PREFIJO_TANDA_EQUIPO = 'eq_';
export const PREFIJO_TANDA_AUTOMATICA = 'au_';

/** El equipo puede repetirla pasado un minuto, con tope por conductor y día. */
export const SEGUNDOS_ENTRE_PRUEBAS_EQUIPO = 60;
export const PRUEBAS_EQUIPO_POR_DIA = 3;
/** La automática: 10 por vuelta, 60 al día en total, una por conductor cada 24 horas y 3 en 7 días. */
export const AUTOMATICAS_POR_VUELTA = 10;
export const AUTOMATICAS_POR_DIA = 60;
export const HORAS_ENTRE_AUTOMATICAS = 24;
export const AUTOMATICAS_POR_SEMANA = 3;
/**
 * La automática sale en dos turnos por hora de 15 minutos cada uno (25 a 39 y 40 a 54; la lista de
 * trabadas se rehace en el 20). El reloj no garantiza correr en un minuto exacto (una vuelta lenta deja el
 * fondo para la siguiente): sale en la PRIMERA vuelta de cada turno que encuentre a quién probar.
 */
export const INICIOS_TURNO: readonly number[] = [40, 25];
export const MINUTOS_POR_TURNO = 15;
export const CLAVE_TURNO_AUTOMATICA = 'carrera_prueba_turno';

/** El turno de ese momento («AAAA-MM-DDTHH:25» o «:40», UTC), o null si no es su hora. */
export function turnoAutomatica(ahora: Date): string | null {
  const m = ahora.getUTCMinutes();
  const inicio = INICIOS_TURNO.find((i) => m >= i && m < i + MINUTOS_POR_TURNO);
  return inicio === undefined ? null : `${ahora.toISOString().slice(0, 14)}${inicio}`;
}
/** A cuántos se les pide la regla única de «puede trabajar» por vuelta (es la lectura cara). */
const CANDIDATOS_POR_VUELTA = 30;
/** Cuántas vencidas se cierran por vuelta (lo que falte, en la siguiente). */
export const CIERRES_POR_VUELTA = 30;
/**
 * Presupuesto de escrituras de una vuelta del reloj. Por prueba: anotarla, su fila de la campana, el
 * estado del aviso y hasta tres recibos. Por vencida: su marca y su fila de la campana. Más la marca del
 * turno, solo si hay a quién. Sin a quién, cero.
 */
export const ESCRITURAS_POR_PRUEBA = 6;
export const ESCRITURAS_POR_CIERRE = 2;
export const PRESUPUESTO_CARRERA_DE_PRUEBA =
  1 + AUTOMATICAS_POR_VUELTA * ESCRITURAS_POR_PRUEBA + CIERRES_POR_VUELTA * ESCRITURAS_POR_CIERRE;

/** La que mandó una persona o el reloj a UN conductor (no la de la ciudad ni la de bienvenida). */
export const esTandaPersonal = (tanda: string) =>
  tanda.startsWith(PREFIJO_TANDA_EQUIPO) || tanda.startsWith(PREFIJO_TANDA_AUTOMATICA);
const SQL_PERSONAL = `substr(t.tanda, 1, 3) IN ('${PREFIJO_TANDA_EQUIPO}', '${PREFIJO_TANDA_AUTOMATICA}')`;

// ───────────────────────── Quién puede recibirla ─────────────────────────

type Contexto = {
  id: string;
  rol: string;
  activo: number;
  conectado: number | null;
  zona: string | null;
  pais: string | null;
  ocupado: number;
  con_oferta_real: number;
  servicios: string | null;
  vehiculo_tipo: string | null;
  version_app: string | null;
  telefonos: number;
  con_canal: number;
};

async function contextosDe(db: D1Database, ids: readonly string[]): Promise<Map<string, Contexto>> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.rol, u.activo, r.conectado, COALESCE(r.zona_id, r.zona_base_id) AS zona,
              (SELECT z.pais FROM zonas z WHERE z.id = COALESCE(r.zona_id, r.zona_base_id)) AS pais,
              EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = u.id) AS ocupado,
              (EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = u.id
                          AND o.estado = 'ofrecida' AND o.expira_en > datetime('now'))
               OR EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = u.id AND f.estado = 'ofrecida')) AS con_oferta_real,
              (SELECT group_concat(p.servicio_id) FROM preferencias_servicio p
                WHERE p.conductor_id = u.id AND p.activa = 1) AS servicios,
              (SELECT v.tipo FROM vehiculos v WHERE v.id = r.vehiculo_activo_id) AS vehiculo_tipo,
              (SELECT d.version FROM dispositivos d WHERE d.usuario_id = u.id AND d.activo = 1
                  AND (d.app IS NULL OR d.app = 'repartidor') ORDER BY d.visto_en DESC LIMIT 1) AS version_app,
              (SELECT COUNT(*) FROM dispositivos d WHERE d.usuario_id = u.id AND d.activo = 1
                  AND (d.app IS NULL OR d.app = 'repartidor')) AS telefonos,
              (SELECT COUNT(*) FROM dispositivos d WHERE d.usuario_id = u.id AND d.activo = 1
                  AND (d.app IS NULL OR d.app = 'repartidor')
                  AND (',' || COALESCE(d.capacidades, '') || ',') LIKE '%,ofertas-bucle,%') AS con_canal
         FROM json_each(?1) pg CROSS JOIN usuarios u ON u.id = pg.value
         LEFT JOIN repartidores r ON r.usuario_id = u.id`,
    )
    .bind(JSON.stringify(ids))
    .all<Contexto>();
  return new Map(results.map((f) => [f.id, f]));
}

type FilaPrueba = FilaIntento & { conductor_id: string; resultado_avisado_en: string | null };

/** Las pruebas de la última semana de cada uno (de cualquier origen), la más nueva primero. */
async function pruebasDe(
  db: D1Database,
  ids: readonly string[],
): Promise<Map<string, FilaPrueba[]>> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.conductor_id, t.tanda, t.servicio_id, t.creada_en, t.expira_en, t.aviso_estado,
              t.version_app, t.canal_ofertas, t.vista_en, t.respuesta, t.respondida_en, t.segundos,
              t.resultado_avisado_en, (t.expira_en > datetime('now')) AS abierta,
              CAST(ROUND((julianday('now') - julianday(t.creada_en)) * 86400) AS INTEGER) AS edad_s,
              (SELECT ar.estado FROM avisos_recibos ar WHERE ar.aviso_id = 'oferta:' || t.id || ':' || t.conductor_id || ':1'
                  ORDER BY CASE ar.estado WHEN 'entregado' THEN 0 WHEN 'enviado' THEN 1 ELSE 2 END LIMIT 1) AS recibo,
              NULL AS recibo_error
         FROM json_each(?1) pg CROSS JOIN pruebas_timbre t ON t.conductor_id = pg.value AND t.creada_en > datetime('now', '-7 days')
        ORDER BY t.creada_en DESC, t.id DESC`,
    )
    .bind(JSON.stringify(ids))
    .all<FilaPrueba>();
  const por = new Map<string, FilaPrueba[]>();
  for (const f of results) por.set(f.conductor_id, [...(por.get(f.conductor_id) ?? []), f]);
  return por;
}

/** Una prueba que de verdad salió o está por salir (la cuenta regresiva abandonada no cuenta). */
const cuenta = (f: FilaPrueba) => f.aviso_estado !== 'abandonada';
const HORA = 3600;

/**
 * Por qué NO se le puede mandar ahora (null: se puede). `puede`: lo que dijo la regla única de «puede
 * trabajar»; undefined si no se miró (en la lista no se pide para todos: se comprueba al mandar).
 */
function motivoNoDe(
  c: Contexto | undefined,
  filas: readonly FilaPrueba[],
  puede: boolean | undefined,
): MotivoNoCarrera | null {
  if (!c || c.rol !== 'repartidor' || !c.activo) return 'no_conductor';
  if (puede === false) return 'no_puede_trabajar';
  if (!c.telefonos) return 'sin_avisos';
  if (!c.conectado) return 'desconectado';
  if (c.ocupado || c.con_oferta_real) return 'ocupado';
  if (!servicioDe(c)) return 'sin_servicio';
  if (!c.zona) return 'sin_zona';
  const vivas = filas.filter(cuenta);
  if (vivas.some((f) => ['esperando', 'en_curso'].includes(diagnosticoDe(f)))) return 'en_curso';
  if (vivas.some((f) => f.edad_s < SEGUNDOS_ENTRE_PRUEBAS_EQUIPO)) return 'muy_pronto';
  if (
    vivas.filter((f) => f.tanda.startsWith(PREFIJO_TANDA_EQUIPO) && f.edad_s <= 24 * HORA).length >=
    PRUEBAS_EQUIPO_POR_DIA
  )
    return 'muchas_hoy';
  return null;
}

// ───────────────────────── Cómo salió ─────────────────────────

/** Mientras la prueba estuvo abierta, ¿le llegó una oferta de verdad? (la real manda y tapa la prueba). */
const SQL_INTERRUMPIDA = `(EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = t.conductor_id
            AND o.creada_en >= t.creada_en AND o.creada_en <= t.expira_en)
        OR EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = t.conductor_id
            AND f.creada_en >= t.creada_en AND f.creada_en <= t.expira_en))`;

function resultadoDe(f: FilaPrueba, interrumpida: boolean): ResultadoCarrera {
  const d = diagnosticoDe(f);
  let estado: EstadoCarrera = 'fallo';
  if (d === 'ok') estado = 'bien';
  else if (interrumpida || f.aviso_estado === 'interrumpida') estado = 'interrumpida';
  else if (d === 'en_curso' || d === 'esperando') estado = 'en_curso';
  return {
    id: f.id,
    origen: f.tanda.startsWith(PREFIJO_TANDA_AUTOMATICA) ? 'automatica' : 'equipo',
    estado,
    enviadaEn: f.creada_en,
    segundos: f.segundos,
    rechazada: f.respuesta === 'rechazada',
    causa: estado === 'fallo' ? (d as CausaCarrera) : null,
  };
}

/** Lo que muestran los paneles de varios conductores a la vez. Solo lee. */
export async function carrerasDe(
  db: D1Database,
  ids: readonly string[],
  /** La regla única de «puede trabajar», si ya se sabe. Sin ella no se afirma nada de eso. */
  puede?: (id: string) => boolean | undefined,
): Promise<Map<string, CarreraDeConductor>> {
  const salida = new Map<string, CarreraDeConductor>();
  const lista = [...new Set(ids)];
  for (let i = 0; i < lista.length; i += 200) {
    const lote = lista.slice(i, i + 200);
    const [contextos, pruebas] = await Promise.all([contextosDe(db, lote), pruebasDe(db, lote)]);
    const ultimas = new Map<string, FilaPrueba>();
    for (const [id, filas] of pruebas) {
      const u = filas.find((f) => esTandaPersonal(f.tanda));
      if (u) ultimas.set(id, u);
    }
    // Solo las vencidas sin cerrar: a las demás ya se les anotó si una oferta de verdad las tapó.
    const porMirar = [...ultimas.values()].filter(
      (f) => !f.respuesta && !f.abierta && !f.resultado_avisado_en,
    );
    const interrumpidas = porMirar.length
      ? new Set(
          (
            await db
              .prepare(
                `SELECT t.id FROM pruebas_timbre t
                  WHERE t.id IN (SELECT value FROM json_each(?1)) AND ${SQL_INTERRUMPIDA}`,
              )
              .bind(JSON.stringify(porMirar.map((f) => f.id)))
              .all<{ id: string }>()
          ).results.map((f) => f.id),
        )
      : new Set<string>();
    for (const id of lote) {
      const u = ultimas.get(id);
      salida.set(id, {
        motivoNo: motivoNoDe(contextos.get(id), pruebas.get(id) ?? [], puede?.(id)),
        ultima: u ? resultadoDe(u, interrumpidas.has(u.id)) : null,
      });
    }
  }
  return salida;
}

/** El estado completo de UN conductor (con la regla única de «puede trabajar»). Solo lee. */
export async function carreraDe(db: D1Database, id: string): Promise<CarreraDeConductor> {
  const v = await veredictosTrabajo(db, [id]);
  const r = await carrerasDe(db, [id], (x) => Boolean(v.get(x)?.servicios.length));
  return r.get(id) ?? { motivoNo: 'no_conductor', ultima: null };
}

// ───────────────────────── Mandarla ─────────────────────────

export type EnvioCarrera =
  { ok: true; id: string; segundos: number } | { ok: false; motivo: MotivoNoCarrera };

/**
 * Le manda la carrera de prueba a UN conductor. Comprueba todo ANTES (puede trabajar, conectado, libre,
 * con celular) y la anota con una sola sentencia que vuelve a mirar lo que pudo cambiar: dos toques a la
 * vez, o una oferta de verdad que entró en medio, nunca mandan de más.
 */
export async function mandarCarreraDePrueba(
  env: Env,
  db: D1Database,
  a: { conductorId: string; origen: OrigenCarrera; porId: string },
): Promise<EnvioCarrera> {
  const id = a.conductorId;
  const [contextos, pruebas, veredictos] = await Promise.all([
    contextosDe(db, [id]),
    pruebasDe(db, [id]),
    veredictosTrabajo(db, [id]),
  ]);
  const c = contextos.get(id);
  const filas = pruebas.get(id) ?? [];
  const motivo = motivoNoDe(c, filas, Boolean(veredictos.get(id)?.servicios.length));
  if (motivo || !c?.zona) return { ok: false, motivo: motivo ?? 'sin_zona' };
  const servicio = servicioDe(c);
  if (!servicio) return { ok: false, motivo: 'sin_servicio' };
  const automatica = a.origen === 'automatica';
  const segundos = segundosOfertaOperacion(servicio, c.pais, await leerSegundosOferta(db));
  const prueba = `${PREFIJO_PRUEBA}${nuevoId()}`;
  const prefijo = automatica ? PREFIJO_TANDA_AUTOMATICA : PREFIJO_TANDA_EQUIPO;
  const r = await db
    .prepare(
      `INSERT INTO pruebas_timbre (id, tanda, zona_id, servicio_id, conductor_id, expira_en, creada_por,
                                   repeticion, version_app, canal_ofertas, aviso_estado)
       SELECT ?1, ?2, ?3, ?4, ?5, datetime('now', ?6), ?7, ?8, ?9, ?10, 'enviando'
        WHERE NOT EXISTS (SELECT 1 FROM pruebas_timbre t WHERE t.conductor_id = ?5
                             AND t.creada_en > datetime('now', ?11) AND COALESCE(t.aviso_estado, '') <> 'abandonada')
          AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion x WHERE x.conductor_id = ?5)
          AND NOT EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = ?5
                             AND o.estado = 'ofrecida' AND o.expira_en > datetime('now'))
          AND NOT EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = ?5 AND f.estado = 'ofrecida')`,
    )
    .bind(
      prueba,
      `${prefijo}${nuevoId()}`,
      c.zona,
      servicio,
      id,
      `+${segundos} seconds`,
      a.porId,
      filas.length ? 1 : 0,
      c.version_app,
      c.con_canal > 0 ? 1 : 0,
      automatica
        ? `-${HORAS_ENTRE_AUTOMATICAS} hours`
        : `-${SEGUNDOS_ENTRE_PRUEBAS_EQUIPO} seconds`,
    )
    .run();
  // No entró: algo cambió en medio. Se vuelve a mirar para decir la causa de verdad.
  if (!Number(r.meta?.changes ?? 0))
    return { ok: false, motivo: (await carreraDe(db, id)).motivoNo ?? 'muy_pronto' };
  const escrituras = await avisarUnaPrueba(
    env,
    db,
    { id: prueba, conductor_id: id },
    servicio,
    segundos,
  );
  await db.batch(escrituras).catch((x: unknown) => console.error('carrera de prueba: lote', x));
  return { ok: true, id: prueba, segundos };
}

// ───────────────────────── Decirle cómo salió ─────────────────────────

/** El mismo texto queda en su campana, una sola vez por prueba (la marca se toma antes de avisar). */
async function avisarFin(
  env: Env,
  db: D1Database,
  f: { id: string; conductor_id: string },
  fin: FinCarrera,
  segundos: number,
) {
  const r = await db
    .prepare(
      "UPDATE pruebas_timbre SET resultado_avisado_en = datetime('now') WHERE id = ? AND resultado_avisado_en IS NULL",
    )
    .bind(f.id)
    .run();
  if (!Number(r.meta?.changes ?? 0)) return false;
  await notificar(env, db, { id: f.conductor_id, app: 'repartidor' }, (i) => ({
    titulo: i === 'en' ? 'Test of your app' : 'Prueba de tu app',
    cuerpo: textoFinCarrera(fin, segundos, i),
    datos: { tipo: 'prueba_app' },
  })).catch((x: unknown) => console.error('carrera de prueba: aviso del resultado', x));
  return true;
}

/**
 * Lo que se contesta cuando el conductor toca Aceptar o Rechazar en una carrera de prueba. null si no es
 * una de estas (la de la ciudad y la de bienvenida siguen como siempre).
 *
 * Aceptar NO se contesta como éxito: Driver, ante un «aceptar» correcto, mide «conductor activado», y una
 * prueba no lo es. Las apps instaladas pintan en rojo lo que venga en `error`: por eso se dice si salió
 * `bien`, para que la ruta lo mande vacío (el texto ya va en el aviso y en la campana).
 */
export async function responderCarrera(
  env: Env,
  db: D1Database,
  a: { id: string; conductorId: string; respuesta: 'aceptada' | 'rechazada'; idioma: string },
): Promise<{ texto: string; bien: boolean } | null> {
  const f = await db
    .prepare('SELECT tanda FROM pruebas_timbre WHERE id = ? AND conductor_id = ?')
    .bind(a.id, a.conductorId)
    .first<{ tanda: string }>();
  if (!f || !esTandaPersonal(f.tanda)) return null;
  if (!(await responderPrueba(db, a.id, a.conductorId, a.respuesta)))
    return { texto: textoFinCarrera('tarde', 0, a.idioma), bien: false };
  const s = await db
    .prepare('SELECT segundos FROM pruebas_timbre WHERE id = ?')
    .bind(a.id)
    .first<{ segundos: number | null }>();
  const segundos = s?.segundos ?? 0;
  await avisarFin(env, db, { id: a.id, conductor_id: a.conductorId }, a.respuesta, segundos);
  return { texto: textoFinCarrera(a.respuesta, segundos, a.idioma), bien: true };
}

/** Las que vencieron sin respuesta: se le dice qué revisar, una sola vez. Sin vencidas, cero escrituras. */
export async function cerrarCarrerasVencidas(env: Env, db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.conductor_id, t.vista_en, ${SQL_INTERRUMPIDA} AS interrumpida
         FROM pruebas_timbre t
        WHERE t.creada_en > datetime('now', '-1 day') AND ${SQL_PERSONAL}
          AND t.respuesta IS NULL AND t.resultado_avisado_en IS NULL AND t.expira_en <= datetime('now')
        ORDER BY t.creada_en LIMIT ${CIERRES_POR_VUELTA}`,
    )
    .all<{ id: string; conductor_id: string; vista_en: string | null; interrumpida: number }>();
  for (const f of results) {
    if (f.interrumpida)
      // Una oferta de verdad la tapó: no dice nada de su celular y no se le molesta.
      await db
        .prepare(
          "UPDATE pruebas_timbre SET aviso_estado = 'interrumpida', resultado_avisado_en = datetime('now') WHERE id = ? AND resultado_avisado_en IS NULL",
        )
        .bind(f.id)
        .run();
    else await avisarFin(env, db, f, f.vista_en ? 'vencida_vista' : 'vencida_sin_senal', 0);
  }
  return results.length;
}

// ───────────────────────── La automática ─────────────────────────

/**
 * Quien deja vencer ofertas, y quien acaba de salir de «sin avisos», mientras está conectado. Con el
 * interruptor apagado (de fábrica) lee una fila de config y nada más.
 */
export async function pruebasAutomaticas(
  env: Env,
  db: D1Database,
  ahora: Date = new Date(),
): Promise<{ enviadas: number }> {
  const turno = turnoAutomatica(ahora);
  if (!turno) return { enviadas: 0 };
  if (!(await leerAjustesTrabadas(db)).pruebaAutomatica) return { enviadas: 0 };
  // Este turno ya salió: una lectura y nada más.
  const marca = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_TURNO_AUTOMATICA)
    .first<{ valor: string }>();
  if ((marca?.valor ?? '') >= turno) return { enviadas: 0 };
  const hoy = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM pruebas_timbre t
        WHERE t.creada_en > datetime('now', '-1 day') AND substr(t.tanda, 1, 3) = '${PREFIJO_TANDA_AUTOMATICA}'`,
    )
    .first<{ n: number }>();
  const cupo = Math.min(AUTOMATICAS_POR_VUELTA, AUTOMATICAS_POR_DIA - Number(hoy?.n ?? 0));
  if (cupo <= 0) return { enviadas: 0 };
  // Al azar: si unos cuantos no se pueden probar hoy, no le quitan el lugar a los demás cada hora.
  const { results } = await db
    .prepare(
      `SELECT DISTINCT k.conductor_id AS id, z.zona_horaria AS hora
         FROM cuentas_trabadas k
         JOIN usuarios u ON u.id = k.conductor_id AND u.es_prueba = 0 AND u.activo = 1
         JOIN repartidores r ON r.usuario_id = k.conductor_id AND r.conectado = 1
         JOIN zonas z ON z.id = COALESCE(r.zona_id, r.zona_base_id)
        WHERE ((k.motivo = 'ofertas_sin_respuesta' AND k.resuelta_en IS NULL)
               OR (k.motivo = 'sin_avisos' AND k.resuelta_en > datetime('now', '-1 day')))
          AND EXISTS (SELECT 1 FROM dispositivos d WHERE d.usuario_id = k.conductor_id AND d.activo = 1
                         AND (d.app IS NULL OR d.app = 'repartidor'))
          AND NOT EXISTS (SELECT 1 FROM pruebas_timbre t WHERE t.conductor_id = k.conductor_id
                             AND t.creada_en > datetime('now', '-${HORAS_ENTRE_AUTOMATICAS} hours')
                             AND COALESCE(t.aviso_estado, '') <> 'abandonada')
          AND (SELECT COUNT(*) FROM pruebas_timbre t WHERE t.conductor_id = k.conductor_id
                  AND t.creada_en > datetime('now', '-7 days')
                  AND substr(t.tanda, 1, 3) = '${PREFIJO_TANDA_AUTOMATICA}') < ${AUTOMATICAS_POR_SEMANA}
        ORDER BY random() LIMIT 200`,
    )
    .all<{ id: string; hora: string | null }>();
  const enHora = results.filter((f) => enHorario(f.hora, ahora)).slice(0, CANDIDATOS_POR_VUELTA);
  if (!enHora.length) return { enviadas: 0 };
  // El turno se toma con una sola sentencia ANTES de mandar: dos vueltas a la vez nunca lo hacen dos veces.
  const tomado = await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor WHERE config.valor < excluded.valor`,
    )
    .bind(CLAVE_TURNO_AUTOMATICA, turno)
    .run();
  if (!Number(tomado.meta?.changes ?? 0)) return { enviadas: 0 };
  let enviadas = 0;
  for (const f of enHora) {
    if (enviadas >= cupo) break;
    // De una en una, y un fallo con uno no deja sin prueba a los demás.
    const r = await mandarCarreraDePrueba(env, db, {
      conductorId: f.id,
      origen: 'automatica',
      porId: 'sistema',
    }).catch((x: unknown) => {
      console.error('carrera de prueba: automática', x);
      return null;
    });
    if (r?.ok) enviadas++;
  }
  return { enviadas };
}

/** La tarea del reloj: cerrar lo vencido siempre; la automática, una vez por turno. */
export async function relojCarreraDePrueba(env: Env, db: D1Database, ahora: Date = new Date()) {
  const cerradas = await cerrarCarrerasVencidas(env, db);
  return { cerradas, ...(await pruebasAutomaticas(env, db, ahora)) };
}
