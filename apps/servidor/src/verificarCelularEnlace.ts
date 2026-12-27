import { contarEnTodas } from './topesGlobales';
import { esOmitido, exigirAutorizado } from './destinosDePruebas';
import { z } from 'zod';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { telefonoE164 } from './sms';
import { ErrorDatos } from './validar';
import { ZONA_REVISION_TIENDAS } from './panicoZona';
import {
  AVISO,
  envioAvisoEnMeta,
  plantillaParaMandar,
  textoAviso,
} from './whatsappPlantillasAvisos';

/**
 * C-CODIGO-LLEGA (6 dic 2026, urgente de Richard) — todos los países. El equipo le manda a quien no
 * confirmó su celular la plantilla de UTILIDAD «divoox_verificar_celular» («Hola {{1}}, para usar
 * Divoox confirma tu celular con un toque 👇») con un botón que abre la app (o la web) en la pantalla
 * de confirmar: divoox.com/app para clientes, divoox.com/driver para conductores.
 *
 * - A una persona: desde su ficha o su ticket («Mandarle el enlace para verificar»).
 * - A todos los sin verificar de Clientes o de Conductores: en TANDA LENTA, que corre el reloj de cada
 *   minuto, con tope por minuto y por día (de fábrica conservadores, para el nivel de mensajería más
 *   bajo de Meta). Se para sola si sube la tasa de fallos (los estados que llegan por el aviso de Meta)
 *   o si Meta baja la calidad del número (`phone_number_quality_update`). Barra, registro y «Parar».
 * - El envío a todos NO sale sin el interruptor `encendido` (APAGADO de fábrica; solo se enciende con
 *   la orden de Richard) y sin la confirmación explícita del botón.
 * Cada envío deja UNA fila en `rezagados_mensajes` (canal `whatsapp_verificar`, su wamid en
 * `referencia`) y su línea de tiempo (enviado → entregado → leído, o fallido). Nunca a cuentas
 * internas, de prueba o de la zona de revisión de las tiendas, ni a quien pidió la baja, ni dos veces
 * a la misma persona en 24 horas. Sin la plantilla APROBADA en Meta como UTILIDAD, no sale nada.
 */
export const CANAL_VERIFICAR = 'whatsapp_verificar';
export const CLAVE_AJUSTES_VERIFICAR = 'verificar_celular_masivo';
export const CLAVE_CALIDAD_WHATSAPP = 'whatsapp_calidad';
export const HORAS_ENTRE_ENLACES = 24;
const TIEMPO_MS = 10_000;

export const esquemaAjustesVerificar = z.object({
  /** El interruptor del envío a todos. APAGADO de fábrica: solo con la orden de Richard. */
  encendido: z.boolean(),
  /** Mensajes por minuto de la tanda. */
  porMinuto: z.number().int().min(1).max(60),
  /** Mensajes al día entre todas las tandas (el nivel de mensajería de Meta del número). */
  topeDia: z.number().int().min(1).max(100_000),
  /** La tanda se para si los fallidos pasan este porcentaje… */
  maxFallidosPct: z.number().int().min(1).max(100),
  /** …contando desde esta cantidad de mensajes con estado. */
  minMuestra: z.number().int().min(5).max(1000),
});
export type AjustesVerificar = z.infer<typeof esquemaAjustesVerificar>;

/** Conservadores: 5 por minuto y 250 al día (el nivel más bajo de Meta para un número nuevo). */
export const AJUSTES_VERIFICAR_DE_FABRICA: AjustesVerificar = {
  encendido: false,
  porMinuto: 5,
  topeDia: 250,
  maxFallidosPct: 15,
  minMuestra: 20,
};

export async function leerAjustesVerificar(db: D1Database): Promise<AjustesVerificar> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_AJUSTES_VERIFICAR)
    .first<{ valor: string }>();
  if (!f) return AJUSTES_VERIFICAR_DE_FABRICA;
  try {
    const r = esquemaAjustesVerificar.safeParse(JSON.parse(f.valor));
    if (r.success) return r.data;
  } catch {
    // Ilegible: van los de fábrica (con el interruptor apagado).
  }
  console.error('verificar celular: ajustes ilegibles, van los de fábrica');
  return AJUSTES_VERIFICAR_DE_FABRICA;
}

export async function guardarAjustesVerificar(db: D1Database, a: AjustesVerificar) {
  await db
    .prepare(
      'INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
    )
    .bind(CLAVE_AJUSTES_VERIFICAR, JSON.stringify(esquemaAjustesVerificar.parse(a)))
    .run();
}

export type RolVerificar = 'cliente' | 'repartidor';
/** C-COMERCIO-CONTACTOS: el comercio confirma en su panel (divoox.com/panel), en la web o la app. */
export const finalEnlaceDe = (rol: string) =>
  rol === 'repartidor' ? 'driver' : rol === 'restaurante' ? 'panel' : 'app';
/** A quién se le manda el enlace de uno en uno (la tanda a todos sigue siendo de clientes y conductores). */
const ROLES_ENLACE = new Set(['cliente', 'repartidor', 'restaurante']);

/**
 * Quién puede recibirlo: cuenta activa de cliente o conductor, con celular y sin confirmarlo, que no
 * sea interna, de prueba ni de la zona de revisión, y sin baja. En SQL, alias `u`.
 */
/** La misma condición para el contador, la lista filtrada del panel y el envío a todos. */
export const SQL_SIN_VERIFICAR = `u.activo = 1 AND u.telefono IS NOT NULL AND u.telefono != ''
  AND u.telefono_verificado_en IS NULL
  AND NOT (u.es_prueba = 1 OR lower(u.correo) LIKE '%@windoce.com' OR lower(u.nombre) LIKE '%soporte%')
  AND COALESCE(u.zona_id, '') != '${ZONA_REVISION_TIENDAS}'
  AND NOT EXISTS (SELECT 1 FROM rezagados_bajas b WHERE b.usuario_id = u.id)`;

export type ResultadoEnlace =
  | 'enviado'
  | 'sin_meta'
  | 'plantilla_no_aprobada'
  | 'ya_verificado'
  | 'sin_celular'
  | 'no_aplica'
  | 'repetido'
  | 'omitido'
  | 'fallido';

/** Manda la plantilla a UNA persona. Nunca lanza: dice qué pasó. */
export async function mandarEnlaceVerificar(
  env: Env | undefined,
  db: D1Database,
  usuarioId: string,
  o: { origen: string; actorId?: string | null },
): Promise<ResultadoEnlace> {
  try {
    if (
      !env?.META_WHATSAPP_TOKEN ||
      !env.META_WHATSAPP_PHONE_ID ||
      env.WHATSAPP_PROVEEDOR === 'twilio'
    )
      return 'sin_meta';
    const u = await db
      .prepare(
        `SELECT u.id, u.rol, u.nombre, u.idioma, u.telefono, u.telefono_verificado_en AS verificado,
                (${SQL_SIN_VERIFICAR}) AS apta,
                EXISTS (SELECT 1 FROM rezagados_mensajes m WHERE m.usuario_id = u.id AND m.canal = '${CANAL_VERIFICAR}'
                          AND m.creado_en > datetime('now', '-${HORAS_ENTRE_ENLACES} hours')
                          AND m.estado <> 'fallido') AS reciente
           FROM usuarios u WHERE u.id = ?`,
      )
      .bind(usuarioId)
      .first<{
        id: string;
        rol: string;
        nombre: string;
        idioma: string | null;
        telefono: string | null;
        verificado: string | null;
        apta: number;
        reciente: number;
      }>();
    if (!u) return 'no_aplica';
    if (u.verificado) return 'ya_verificado';
    const para = telefonoE164(u.telefono);
    if (!para) return 'sin_celular';
    if (!Number(u.apta) || !ROLES_ENLACE.has(u.rol)) return 'no_aplica';
    if (Number(u.reciente)) return 'repetido';
    const idioma: 'es' | 'en' = u.idioma === 'en' ? 'en' : 'es';
    const wf = await import('./whatsappFalta');
    const def = await plantillaParaMandar(
      AVISO.verificarCelular,
      idioma,
      (d) => wf.estadoDePlantilla(db, d),
      wf.plantillaUsable,
    );
    if (!def) return 'plantilla_no_aprobada';
    const { primerNombre } = await import('./avisosWhatsapp');
    const valores = [primerNombre(u.nombre) || (idioma === 'en' ? 'there' : '')];
    const id = nuevoId();
    await db
      .prepare(
        `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, estado, texto, actor_id)
         VALUES (?, ?, ?, ?, ?, 'enviando', ?, ?)`,
      )
      .bind(
        id,
        u.id,
        AVISO.verificarCelular,
        CANAL_VERIFICAR,
        o.origen.slice(0, 120),
        textoAviso(def, valores).slice(0, 1000),
        o.actorId ?? null,
      )
      .run();
    let wamid: string | null = null;
    let motivo = '';
    let omitido = false;
    try {
      await exigirAutorizado(env, 'numero', para);
      const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
        ? env.META_WHATSAPP_VERSION!
        : 'v25.0';
      const res = await fetch(
        `${wf.baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID)}/messages`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${env.META_WHATSAPP_TOKEN}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify(envioAvisoEnMeta(def, para, valores, null, finalEnlaceDe(u.rol))),
          signal: AbortSignal.timeout(TIEMPO_MS),
        },
      );
      const j = (await res.json().catch(() => null)) as {
        messages?: { id?: string }[];
        error?: { message?: string; code?: number };
      } | null;
      wamid = j?.messages?.[0]?.id ?? null;
      if (!wamid) motivo = `${j?.error?.code ?? res.status} ${j?.error?.message ?? 'sin id'}`;
    } catch (e) {
      omitido = esOmitido(e);
      motivo = String(e instanceof Error ? e.message : e);
    }
    await db
      .prepare('UPDATE rezagados_mensajes SET estado = ?, referencia = ?, detalle = ? WHERE id = ?')
      .bind(
        wamid ? 'enviado' : omitido ? 'omitido' : 'fallido',
        wamid,
        motivo ? JSON.stringify({ motivo: motivo.slice(0, 200) }) : '',
        id,
      )
      .run();
    return wamid ? 'enviado' : omitido ? 'omitido' : 'fallido';
  } catch (e) {
    console.error('verificar celular: el enlace no salió', String(e));
    return 'fallido';
  }
}

/** Estados de Meta para estos mensajes. Nunca hacia atrás (un «failed» tardío no pisa lo entregado). */
export async function anotarEstadosVerificar(
  db: D1Database,
  aviso: {
    entry?: {
      changes?: {
        field?: string;
        value?: {
          statuses?: { id?: string; status?: string }[];
          event?: string;
          current_limit?: string;
        };
      }[];
    }[];
  },
) {
  for (const entrada of aviso.entry ?? [])
    for (const cambio of entrada.changes ?? []) {
      const v = cambio.value;
      if (!v) continue;
      // La calidad del número (FLAGGED, DOWNGRADE, UPGRADE…): la tanda se para con FLAGGED o DOWNGRADE.
      if (cambio.field === 'phone_number_quality_update' && v.event)
        await db
          .prepare(
            `INSERT INTO config (clave, valor) VALUES (?, ?)
               ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
          )
          .bind(
            CLAVE_CALIDAD_WHATSAPP,
            JSON.stringify({
              evento: String(v.event).slice(0, 40),
              limite: v.current_limit ? String(v.current_limit).slice(0, 40) : null,
              en: new Date().toISOString(),
            }),
          )
          .run();
      for (const s of v.statuses ?? []) {
        const estado =
          s.status === 'delivered'
            ? 'entregado'
            : s.status === 'read'
              ? 'leido'
              : s.status === 'failed'
                ? 'fallido'
                : null;
        if (!s.id || !estado) continue;
        await db
          .prepare(
            `UPDATE rezagados_mensajes SET estado = ?1 WHERE canal = '${CANAL_VERIFICAR}' AND referencia = ?2
               AND estado NOT IN (?1, 'fallido') AND NOT (estado = 'leido' AND ?1 = 'entregado')
               AND NOT (?1 = 'fallido' AND estado IN ('entregado', 'leido'))`,
          )
          .bind(estado, s.id)
          .run();
      }
    }
}

/** ¿Meta bajó la calidad del número en las últimas 24 horas? */
async function calidadBaja(db: D1Database): Promise<boolean> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CALIDAD_WHATSAPP)
    .first<{ valor: string }>();
  if (!f) return false;
  try {
    const c = JSON.parse(f.valor) as { evento?: string; en?: string };
    const reciente = c.en ? Date.now() - Date.parse(c.en) < 24 * 3600_000 : false;
    return reciente && (c.evento === 'FLAGGED' || c.evento === 'DOWNGRADE');
  } catch {
    return false;
  }
}

// ─────────────────────────────── La tanda ───────────────────────────────

export type Tanda = {
  id: string;
  rol: RolVerificar;
  estado: 'corriendo' | 'parada' | 'frenada' | 'terminada';
  motivo: string | null;
  total: number;
  enviados: number;
  fallidos: number;
  omitidos: number;
  creado_en: string;
  actualizado_en: string;
};

/** Cuántas personas sin verificar hay de cada rol (lo que cuenta el filtro y el botón). */
export async function contarSinVerificar(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT u.rol, COUNT(*) AS n FROM usuarios u
        WHERE u.rol IN ('cliente', 'repartidor') AND ${SQL_SIN_VERIFICAR} GROUP BY u.rol`,
    )
    .all<{ rol: string; n: number }>();
  const n = (rol: string) => Number(results.find((r) => r.rol === rol)?.n ?? 0);
  return { cliente: n('cliente'), repartidor: n('repartidor') };
}

export async function tandaActual(db: D1Database, rol?: RolVerificar): Promise<Tanda | null> {
  return (
    (await db
      .prepare(
        `SELECT id, rol, estado, motivo, total, enviados, fallidos, omitidos, creado_en, actualizado_en
           FROM tandas_verificar_celular WHERE (?1 IS NULL OR rol = ?1)
          ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
      )
      .bind(rol ?? null)
      .first<Tanda>()) ?? null
  );
}

/** Las últimas filas de una tanda (el registro de la pantalla). Sin el número: solo el nombre. */
export async function registroTanda(db: D1Database, tandaId: string) {
  const { results } = await db
    .prepare(
      `SELECT m.usuario_id AS id, u.nombre, m.estado, m.creado_en FROM rezagados_mensajes m
         JOIN usuarios u ON u.id = m.usuario_id
        WHERE m.canal = '${CANAL_VERIFICAR}' AND m.origen = ? ORDER BY m.creado_en DESC, m.rowid DESC LIMIT 30`,
    )
    .bind(tandaId)
    .all<{ id: string; nombre: string; estado: string; creado_en: string }>();
  return results;
}

/** Empieza el envío a todos los sin verificar de un rol. Solo con el interruptor y la confirmación. */
export async function empezarTanda(
  db: D1Database,
  rol: RolVerificar,
  actorId: string,
  confirmado: boolean,
): Promise<Tanda> {
  const a = await leerAjustesVerificar(db);
  if (!a.encendido)
    throw new ErrorDatos(
      'El envío a todos está apagado. Solo se enciende con la orden de Richard en Configuración.',
      undefined,
      409,
    );
  if (!confirmado)
    throw new ErrorDatos(
      'Confirma que quieres mandar el mensaje a todas estas personas.',
      undefined,
      422,
    );
  const ya = await db
    .prepare("SELECT id FROM tandas_verificar_celular WHERE estado = 'corriendo' LIMIT 1")
    .first<{ id: string }>();
  if (ya)
    throw new ErrorDatos(
      'Ya hay un envío en curso. Páralo o espera a que termine.',
      undefined,
      409,
    );
  const cuenta = await contarSinVerificar(db);
  const total = rol === 'repartidor' ? cuenta.repartidor : cuenta.cliente;
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO tandas_verificar_celular (id, rol, estado, total, creado_por)
       VALUES (?, ?, 'corriendo', ?, ?)`,
    )
    .bind(id, rol, total, actorId)
    .run();
  return (await tandaActual(db, rol))!;
}

export async function pararTanda(db: D1Database, id: string) {
  await db
    .prepare(
      `UPDATE tandas_verificar_celular SET estado = 'parada', motivo = 'parada_a_mano',
         actualizado_en = datetime('now') WHERE id = ? AND estado = 'corriendo'`,
    )
    .bind(id)
    .run();
}

async function frenar(db: D1Database, id: string, motivo: string) {
  console.error('verificar celular: la tanda se frenó sola', motivo);
  await db
    .prepare(
      `UPDATE tandas_verificar_celular SET estado = 'frenada', motivo = ?, actualizado_en = datetime('now')
        WHERE id = ? AND estado = 'corriendo'`,
    )
    .bind(motivo, id)
    .run();
}

/**
 * La vuelta de cada minuto (reloj). Sin tanda corriendo, una lectura y nada más. Con tanda: mira el
 * interruptor, la calidad del número y los fallidos; si algo está mal, la frena. Si no, manda como
 * mucho `porMinuto` (y nunca más del tope del día).
 */
/**
 * C-TANDA-LLEGA-AL-ESTADO: en la base de un estado, la tanda es la que el equipo lanzó en la central.
 * Si allí corre una y aquí no existe, nace aquí con su mismo id (el cursor y las cuentas son de esta
 * base). Si el equipo la paró o se frenó allí, aquí se para. Que la central TERMINE la suya no para a nadie.
 */
async function seguirTandaDeLaCentral(central: D1Database, db: D1Database) {
  const t = await central
    .prepare(
      'SELECT id, rol, estado, creado_por FROM tandas_verificar_celular ORDER BY creado_en DESC, id DESC LIMIT 1',
    )
    .first<{ id: string; rol: RolVerificar; estado: string; creado_por: string | null }>();
  if (!t) return;
  if (t.estado === 'corriendo') {
    const cuenta = await contarSinVerificar(db);
    await db
      .prepare(
        `INSERT INTO tandas_verificar_celular (id, rol, estado, total, creado_por)
         SELECT ?1, ?2, 'corriendo', ?3, ?4
          WHERE NOT EXISTS (SELECT 1 FROM tandas_verificar_celular WHERE id = ?1)`,
      )
      .bind(t.id, t.rol, t.rol === 'repartidor' ? cuenta.repartidor : cuenta.cliente, t.creado_por)
      .run();
  } else if (t.estado === 'parada' || t.estado === 'frenada')
    await db
      .prepare(
        `UPDATE tandas_verificar_celular SET estado = 'parada', motivo = 'parada_en_la_central',
           actualizado_en = datetime('now') WHERE id = ? AND estado = 'corriendo'`,
      )
      .bind(t.id)
      .run();
}

export async function vueltaTandaVerificar(env: Env, db: D1Database): Promise<number> {
  if (env.DB_CENTRAL && env.DB_CENTRAL !== db) await seguirTandaDeLaCentral(env.DB_CENTRAL, db);
  const t = await db
    .prepare(
      "SELECT id, rol, ultimo_id FROM tandas_verificar_celular WHERE estado = 'corriendo' LIMIT 1",
    )
    .first<{ id: string; rol: RolVerificar; ultimo_id: string | null }>();
  if (!t) return 0;
  const a = await leerAjustesVerificar(db);
  if (!a.encendido) {
    await frenar(db, t.id, 'interruptor_apagado');
    return 0;
  }
  if (await calidadBaja(db)) {
    await frenar(db, t.id, 'calidad_baja');
    return 0;
  }
  const est = await db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(estado = 'fallido') AS fallidos FROM rezagados_mensajes
        WHERE canal = '${CANAL_VERIFICAR}' AND origen = ? AND estado <> 'enviando'`,
    )
    .bind(t.id)
    .first<{ total: number; fallidos: number | null }>();
  const total = Number(est?.total ?? 0);
  const fallidos = Number(est?.fallidos ?? 0);
  if (total >= a.minMuestra && (fallidos * 100) / total > a.maxFallidosPct) {
    await frenar(db, t.id, 'muchos_fallidos');
    return 0;
  }
  // C-TOPES-DE-ENVIO-GLOBALES: el tope del día cuenta los envíos de todos los estados.
  const hoy = await contarEnTodas(
    env,
    db,
    `SELECT COUNT(*) AS n FROM rezagados_mensajes WHERE canal = '${CANAL_VERIFICAR}'
       AND creado_en >= datetime('now', '-1 day')`,
  );
  const cupo = Math.min(a.porMinuto, a.topeDia - hoy);
  if (cupo <= 0) return 0; // El tope del día: sigue mañana, sin frenarse.
  const { results } = await db
    .prepare(
      `SELECT u.id FROM usuarios u WHERE u.rol = ? AND u.id > ? AND ${SQL_SIN_VERIFICAR}
        ORDER BY u.id LIMIT ?`,
    )
    .bind(t.rol, t.ultimo_id ?? '', cupo * 3)
    .all<{ id: string }>();
  let enviados = 0;
  let fallos = 0;
  let omitidos = 0;
  let ultimo = t.ultimo_id;
  for (const r of results) {
    if (enviados >= cupo) break;
    ultimo = r.id;
    const res = await mandarEnlaceVerificar(env, db, r.id, { origen: t.id });
    if (res === 'enviado') enviados++;
    else if (res === 'fallido') fallos++;
    else omitidos++;
    // Sin Meta o sin la plantilla aprobada no tiene sentido seguir: se frena con el motivo.
    if (res === 'sin_meta' || res === 'plantilla_no_aprobada') {
      await frenar(db, t.id, res);
      break;
    }
  }
  // Sin más personas detrás del cursor: terminó.
  const terminada =
    results.length === 0 || (results.length < cupo * 3 && ultimo === results.at(-1)?.id);
  await db
    .prepare(
      `UPDATE tandas_verificar_celular SET enviados = enviados + ?1, fallidos = fallidos + ?2,
         omitidos = omitidos + ?3, ultimo_id = ?4, actualizado_en = datetime('now'),
         estado = CASE WHEN ?5 = 1 AND estado = 'corriendo' THEN 'terminada' ELSE estado END
       WHERE id = ?6`,
    )
    .bind(enviados, fallos, omitidos, ultimo, terminada ? 1 : 0, t.id)
    .run();
  return enviados;
}
