import { PAUSA_SIN_SENAL_MINUTOS } from '@tumbite/compartido';
import { Hono } from 'hono';
import { z } from 'zod';
import { sha256 } from './cripto';
import { baseDeSesion } from './celdas';
import type { Env } from './env';
import { repartirOperaciones } from './operaciones';
import { SQL_HAY_COMIDA_POR_REPARTIR, repartirOfertas } from './rutas/operacion';
import { viajePorMoverSql } from './rutas/viajes';
import {
  type Ctx,
  type FilaSesion,
  SESION_TERMINADA,
  type Variables,
  base,
  consultaSesion,
  exigir,
  leerToken,
  rolDeSesion,
} from './sesion';
import { conSeparador, pegarEnArbol } from './sqlEnArbol';
import { ritmoDeCalma } from './escudoBase';
import { ErrorDatos, leerCuerpo } from './validar';

/**
 * C-PREGUNTA-CORTA (F0-6 de la fase cero, 16 dic 2026) — todos los países · servidor.
 *
 * «¿Hay algo nuevo para mí?»: la sesión y lo que cambió, en UNA llamada a la base con DOS consultas
 * (`consultaSesion` y la de la app, en el mismo lote). Contesta una huella corta (`sello`): si no
 * cambió, la app no pide nada más; si cambió, o cada minuto, pide lo completo de siempre.
 *
 * - Driver: sus pedidos en curso, sus ofertas de comida, su viaje en curso (con su chat) y sus ofertas
 *   de viaje. Mueve el reparto igual que el sondeo de hoy: la comida si está libre y hay algo que
 *   vencer o repartir (SQL_HAY_COMIDA_POR_REPARTIR); el viaje si está libre y hay uno para él
 *   (viajePorMoverSql). Si repartió, vuelve a leer: la oferta nueva sale en esa misma respuesta.
 * - Restaurante (app y panel web): sus pedidos activos, con repartidor, ajuste, cancelación, fotos e
 *   hitos. No escribe la señal del local: la deja el sondeo completo de cada minuto (la pausa espera
 *   cinco minutos sin señal).
 * - Cliente: un pedido (estado, repartidor, ajuste, cancelación, fotos, hitos, pasos y cobro) o un
 *   viaje (versión, estados, conductor y chat). Con repartidor en camino, la ubicación va aparte (no
 *   cambia el sello). El viaje que busca conductor mueve el despacho como `/viajes/actual`.
 *
 * Interruptor por app y por ciudad (Configuración → «Pregunta corta», clave `pregunta_corta`). Nace
 * apagado en todas: nadie la usa hasta que cada app la sepa usar (F0-7 y F0-8). Apagada para esa app o
 * esa ciudad, contesta `activa: false` y la app sigue con el sondeo de siempre. Va en la misma consulta:
 * vale en la siguiente pregunta.
 *
 * Mirar no escribe: sin reparto pendiente, la pregunta no cambia nada en la base.
 */

export const CLAVE_PREGUNTA_CORTA = 'pregunta_corta';
export const APPS_PREGUNTA_CORTA = ['driver', 'restaurante', 'panel', 'cliente'] as const;
export type AppPreguntaCorta = (typeof APPS_PREGUNTA_CORTA)[number];
/** Cada cuánto pregunta la app con la pregunta encendida, y cada cuánto pide lo completo igual. */
export const CADA_MS = 5_000;
export const COMPLETO_CADA_MS = 60_000;

const ROL_DE_APP = new Map<AppPreguntaCorta, string>([
  ['driver', 'repartidor'],
  ['restaurante', 'restaurante'],
  ['panel', 'restaurante'],
  ['cliente', 'cliente'],
]);

const esquemaModo = z.object({
  modo: z.enum(['apagada', 'ciudades', 'todas']),
  ciudades: z.array(z.string().trim().min(1).max(80)).max(500).default([]),
});
export type ModoApp = z.infer<typeof esquemaModo>;
export type InterruptorPreguntaCorta = Record<AppPreguntaCorta, ModoApp>;

const APAGADA: ModoApp = { modo: 'apagada', ciudades: [] };

/** El interruptor guardado; lo que falta o no se entiende, apagado. */
export function leerInterruptor(valor: string | null | undefined): InterruptorPreguntaCorta {
  let crudo: unknown = null;
  try {
    crudo = valor ? JSON.parse(valor) : null;
  } catch {
    console.error('pregunta corta: el interruptor guardado no se entiende; queda apagada');
  }
  const leido = new Map(Object.entries(crudo && typeof crudo === 'object' ? crudo : {}));
  const modoDe = (app: AppPreguntaCorta): ModoApp => {
    const r = esquemaModo.safeParse(leido.get(app));
    return r.success ? r.data : APAGADA;
  };
  return {
    driver: modoDe('driver'),
    restaurante: modoDe('restaurante'),
    panel: modoDe('panel'),
    cliente: modoDe('cliente'),
  };
}

/** ¿Esa app usa la pregunta corta en esa ciudad? */
export function activaPara(i: InterruptorPreguntaCorta, app: AppPreguntaCorta, zona: unknown) {
  const m = new Map(Object.entries(i)).get(app) ?? APAGADA;
  if (m.modo === 'todas') return true;
  if (m.modo === 'ciudades') return typeof zona === 'string' && m.ciudades.includes(zona);
  return false;
}

/**
 * La persona de la sesión (?1). Como la sesión normal: en el panel web, el dueño que actúa como uno de
 * sus restaurantes es ese restaurante (C-CUENTA-UNICA-RESTAURANTE). La sesión la valida la otra
 * consulta del lote; si no sirve, lo que lea esta se descarta.
 */
// C-SONDEO-LIVIANO (18 dic 2026): `yo` se arma UNA vez (MATERIALIZED) y lee la sesión una sola vez.
// Antes SQLite copiaba `yo` dentro de cada subconsulta y cada pregunta corta del Driver buscaba la sesión
// trece veces (era el 59 % del tiempo de la base con 300 conductores). El negocio del que actúa como
// dueño va en la misma lectura, por la sesión (nunca recorriendo los restaurantes). No quitarlo.
const YO = `WITH yo AS MATERIALIZED (
  SELECT COALESCE(d.negocio_id, s.usuario_id) AS u, d.negocio_id AS negocio
    FROM sesiones s LEFT JOIN duenos_negocio d
      ON d.negocio_id = s.actua_como AND d.persona_id = s.usuario_id
     AND EXISTS (SELECT 1 FROM usuarios n WHERE n.id = d.negocio_id AND n.activo = 1 AND n.rol = 'restaurante')
   WHERE s.id = ?1)`;

const INTERRUPTOR = `(SELECT valor FROM config WHERE clave = '${CLAVE_PREGUNTA_CORTA}') AS interruptor`;
/** Segundos desde la última ubicación del repartidor o conductor `d`. */
const HACE = `CAST((julianday('now') - julianday(d.ubicacion_en)) * 86400 AS INTEGER) AS rep_hace`;

/** El pago de la comida de un pedido: estado, devolución y sus fechas, separados por «/». */
const PAGO_COMIDA = pegarEnArbol(
  conSeparador(
    [
      'pc.estado',
      'pc.devolucion_estado',
      "IFNULL(pc.reportado_en, '')",
      "IFNULL(pc.no_llego_en, '')",
      "IFNULL(pc.corregido_en, '')",
      "IFNULL(pc.corregido_restaurante_en, '')",
    ],
    "'/'",
  ),
);

/**
 * Lo que puede cambiar de un pedido en curso y se ve en alguna app: sus columnas que cambian después
 * de creado y lo que cuelga de él (ajuste, cancelación, fotos, hitos, avisos, ubicación autorizada,
 * bono, pago de la comida y recarga). Cualquier cambio de esto cambia el sello en la siguiente
 * pregunta. Lo que no esté aquí lo trae igual la carga completa de cada minuto.
 *
 * C-LIMITE-PROFUNDIDAD: las piezas van pegadas en árbol (`pegarEnArbol`). Pegadas en fila eran
 * cincuenta niveles y, dentro de la subconsulta de cada app, pasaban del límite de cien de D1: en
 * producción la pregunta fallaba siempre. El texto que sale es el mismo, así que el sello también.
 */
export const PARTES_HUELLA_PEDIDO: readonly string[] = conSeparador(
  [
    'p.id',
    'p.estado',
    "IFNULL(p.repartidor_id, '')",
    "IFNULL(p.cobro_estado, '')",
    "IFNULL(p.metodo_pago, '')",
    "IFNULL(p.monto_recibido, '')",
    pegarEnArbol(["IFNULL(p.lat, '')", "','", "IFNULL(p.lng, '')"]),
    "IFNULL(p.direccion, '')",
    "IFNULL(p.apto, '')",
    "IFNULL(p.notas, '')",
    "IFNULL(p.para_nombre, '')",
    "IFNULL(p.tiempo_prep_min, '')",
    "IFNULL(p.propina, '')",
    "IFNULL(p.ganancia, '')",
    "IFNULL(p.programado_para, '')",
    "IFNULL(p.lineas_json, '')",
    "IFNULL((SELECT a.estado || '/' || IFNULL(a.plato_id, '') FROM ajustes_pedido a WHERE a.pedido_id = p.id), '')",
    `IFNULL((SELECT sc.estado FROM solicitudes_cancelacion sc WHERE sc.pedido_id = p.id
              ORDER BY sc.creado_en DESC LIMIT 1), '')`,
    '(SELECT COUNT(*) FROM evidencias e WHERE e.pedido_id = p.id)',
    '(SELECT COUNT(*) FROM hitos_pedido h WHERE h.pedido_id = p.id)',
    '(SELECT COUNT(*) FROM avisos_pedido v WHERE v.pedido_id = p.id)',
    `IFNULL((SELECT CASE WHEN x.autorizado_en IS NULL THEN 'pedida' ELSE 'autorizada' END
              FROM excepciones_ubicacion x WHERE x.pedido_id = p.id), '')`,
    "IFNULL((SELECT b.centavos FROM bonos_pedido b WHERE b.pedido_id = p.id), '')",
    `IFNULL((SELECT ${PAGO_COMIDA} FROM pagos_comida pc WHERE pc.pedido_id = p.id), '')`,
    "IFNULL((SELECT rp.etapa FROM recargas_pedido rp WHERE rp.pedido_id = p.id), '')",
  ],
  "':'",
);
const HUELLA_PEDIDO = pegarEnArbol(PARTES_HUELLA_PEDIDO);

/** Los estados de una ruta de Flex que se ven en el inicio de Driver (como `RUTA_FLEX_ACTIVA`). */
const RUTA_FLEX_EN_INICIO = "('ofrecida', 'asignada', 'aceptada', 'en_carga', 'en_curso')";

const SQL_DRIVER = `${YO}
SELECT ${INTERRUPTOR}, yo.negocio, r.zona_id AS zona, r.conectado, r.lat, r.lng,
  (SELECT group_concat(${HUELLA_PEDIDO}, ',') FROM pedidos p
    WHERE p.repartidor_id = yo.u AND p.estado IN ('aceptado','listo','en_camino')) AS mis_pedidos,
  (SELECT group_concat(o.pedido_id || ':' || o.creada_en, ',') FROM ofertas o JOIN pedidos p ON p.id = o.pedido_id
    WHERE o.repartidor_id = yo.u AND o.estado = 'ofrecida' AND p.repartidor_id IS NULL) AS mis_ofertas,
  (SELECT group_concat(o.id || ':' || o.version || ':' || o.estado_general || ':' || v.estado || ':'
            || IFNULL((SELECT MAX(m.id) FROM mensajes_viaje m WHERE m.operacion_id = o.id), 0) || ':'
            || IFNULL((SELECT l.id || l.estado FROM llamadas_viaje l WHERE l.operacion_id = o.id
                        ORDER BY l.creado_en DESC, l.rowid DESC LIMIT 1), ''), ',')
     FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
    WHERE o.conductor_id = yo.u AND o.estado_general IN ('asignada', 'en_curso')) AS mi_viaje,
  (SELECT group_concat(f.operacion_id || ':' || f.expira_en, ',') FROM ofertas_operacion f JOIN operaciones o ON o.id = f.operacion_id
    WHERE f.conductor_id = yo.u AND f.estado = 'ofrecida' AND f.expira_en > datetime('now')
      AND o.estado_general = 'buscando') AS mis_ofertas_viaje,
  -- C-PRUEBA-TIMBRE: la oferta de prueba abierta también cambia el sello (si no, la app no la pediría).
  (SELECT group_concat(t.id || ':' || t.expira_en, ',') FROM pruebas_timbre t
    WHERE t.conductor_id = yo.u AND t.respuesta IS NULL AND t.expira_en > datetime('now')) AS mis_pruebas,
  (SELECT group_concat(x.id || ':' || x.estado, ',') FROM rutas_flex x
    WHERE x.conductor_id = yo.u AND x.estado IN ${RUTA_FLEX_EN_INICIO}) AS mis_rutas_flex,
  ${SQL_HAY_COMIDA_POR_REPARTIR} AS hay_comida,
  -- C-SONDEO-LIVIANO: solo «¿hay un viaje buscando conductor en su zona?». Qué viaje mover lo pregunta
  -- aparte, y solo si lo hay (VIAJE_POR_MOVER): dentro de esta consulta, preparar la vista de los
  -- conductores elegibles costaba casi 2 de sus 2,6 ms en cada pregunta, aunque no hubiera ningún viaje.
  EXISTS (SELECT 1 FROM operaciones o WHERE o.zona_id = r.zona_id AND o.estado_general = 'buscando'
    AND NOT EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.operacion_id = o.id AND f.estado = 'ofrecida'
                      AND f.expira_en > datetime('now'))) AS hay_viaje_buscando,
  -- C-REPARTO-SIN-ESPERAS: un viaje de su ciudad con la oferta ya vencida y sin pasar al siguiente.
  (SELECT o.id FROM operaciones o WHERE o.zona_id = r.zona_id AND o.estado_general = 'buscando'
    AND EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.operacion_id = o.id AND f.estado = 'ofrecida'
                  AND f.expira_en <= datetime('now')) LIMIT 1) AS viaje_vencido,
  yo.u AS yo
FROM yo LEFT JOIN repartidores r ON r.usuario_id = yo.u`;

/**
 * C-SONDEO-LIVIANO: el viaje que el conductor libre puede recibir (la misma pregunta que antes iba dentro
 * de la de Driver). Solo corre si en su zona hay un viaje buscando: la zona del conductor es la de la
 * vista de elegibles (`d.zona_id`), así que sin viaje buscando ahí esta consulta tampoco hallaría uno.
 */
const VIAJE_POR_MOVER = viajePorMoverSql(
  '?1',
  'o.id AS id, e.zona_id AS zona, e.servicio_id AS servicio, e.lat AS lat, e.lng AS lng',
);

const SQL_RESTAURANTE = `${YO},
mio AS (SELECT r.id, r.zona_id, r.abierto, r.estado FROM restaurantes r, yo
         WHERE r.dueno_id = yo.u OR r.id IN (SELECT restaurante_id FROM miembros_restaurante WHERE usuario_id = yo.u)
         LIMIT 1)
SELECT ${INTERRUPTOR}, yo.negocio, mio.id AS restaurante, mio.zona_id AS zona,
  mio.abierto || ':' || mio.estado AS local,
  (SELECT group_concat(${HUELLA_PEDIDO}, ',') FROM pedidos p
    WHERE p.restaurante_id = mio.id AND p.estado IN ('pagado','aceptado','listo','en_camino')) AS pedidos,
  (SELECT group_concat(t.id || ':' || t.estado, ',') FROM pedidos_prueba t
    WHERE t.restaurante_id = mio.id AND t.estado IN ('pagado','aceptado','listo')) AS pruebas,
  (SELECT valor FROM config WHERE clave = 'pausa_sin_senal_minutos') AS pausa_min
FROM yo LEFT JOIN mio ON 1 = 1`;

const SQL_PEDIDO = `${YO}
SELECT ${INTERRUPTOR}, yo.negocio, (p.cliente_id = yo.u) AS mio, COALESCE(p.zona_id, r.zona_id) AS zona,
  p.estado, ${HUELLA_PEDIDO} AS huella,
  (SELECT COUNT(*) FROM historial_estados x WHERE x.pedido_id = p.id) AS pasos,
  d.lat AS rep_lat, d.lng AS rep_lng, ${HACE}
FROM yo JOIN pedidos p ON p.id = ?2 JOIN restaurantes r ON r.id = p.restaurante_id
LEFT JOIN repartidores d ON d.usuario_id = p.repartidor_id`;

const SQL_VIAJE = `${YO}
SELECT ${INTERRUPTOR}, yo.negocio, (o.cliente_id = yo.u) AS mio, o.zona_id AS zona,
  o.version, o.estado_general, v.estado, o.conductor_id,
  IFNULL((SELECT MAX(m.id) FROM mensajes_viaje m WHERE m.operacion_id = o.id), 0) AS chat,
  IFNULL((SELECT l.id || l.estado FROM llamadas_viaje l WHERE l.operacion_id = o.id
            ORDER BY l.creado_en DESC, l.rowid DESC LIMIT 1), '') AS llamada,
  (v.estado = 'buscando' AND NOT EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.operacion_id = o.id
     AND f.estado = 'ofrecida' AND f.expira_en > datetime('now'))) AS mover,
  d.lat AS rep_lat, d.lng AS rep_lng, ${HACE}
FROM yo JOIN operaciones o ON o.id = ?2 JOIN viajes v ON v.operacion_id = o.id
LEFT JOIN repartidores d ON d.usuario_id = o.conductor_id`;

/** C-LIMITE-PROFUNDIDAD: las cuatro consultas, para comprobar que cada una cabe en el límite de D1. */
export const CONSULTAS_PREGUNTA_CORTA = {
  driver: SQL_DRIVER,
  restaurante: SQL_RESTAURANTE,
  pedido: SQL_PEDIDO,
  viaje: SQL_VIAJE,
} as const;

const esquemaConsulta = z
  .object({
    app: z.enum(APPS_PREGUNTA_CORTA),
    pedido: z.string().trim().min(1).max(64).optional(),
    viaje: z.string().trim().min(1).max(64).optional(),
  })
  .refine((q) =>
    q.app === 'cliente' ? Boolean(q.pedido) !== Boolean(q.viaje) : !q.pedido && !q.viaje,
  );

type Fila = Record<string, unknown>;

/** La consulta de cada app (?1 la sesión, ?2 el pedido o el viaje del cliente). */
function consultaDe(db: D1Database, sesionId: string, app: AppPreguntaCorta, id?: string) {
  if (app === 'driver') return db.prepare(SQL_DRIVER).bind(sesionId);
  if (app === 'restaurante' || app === 'panel') return db.prepare(SQL_RESTAURANTE).bind(sesionId);
  return db.prepare(id?.startsWith('p:') ? SQL_PEDIDO : SQL_VIAJE).bind(sesionId, id?.slice(2));
}

/** Lo que cambia el sello de cada app (la ubicación del repartidor va aparte). */
function partesDe(app: AppPreguntaCorta, esPedido: boolean, f: Fila): unknown[] {
  if (app === 'driver')
    return [
      f.conectado,
      f.zona,
      f.mis_pedidos,
      f.mis_ofertas,
      f.mi_viaje,
      f.mis_ofertas_viaje,
      f.mis_pruebas,
      f.mis_rutas_flex,
    ];
  if (app === 'restaurante' || app === 'panel')
    return [f.restaurante, f.local, f.pedidos, f.pruebas];
  if (esPedido) return [f.huella, f.pasos];
  return [f.version, f.estado_general, f.estado, f.conductor_id, f.chat, f.llamada];
}

/**
 * El local anota su señal con la carga de cada minuto (la pregunta no escribe). Si el equipo bajó
 * los minutos sin señal que lo pausan, esa carga va más seguido: siempre dos veces dentro del plazo.
 */
function completoDe(app: AppPreguntaCorta, f: Fila): number {
  if (app !== 'restaurante' && app !== 'panel') return COMPLETO_CADA_MS;
  const n = f.pausa_min == null ? PAUSA_SIN_SENAL_MINUTOS : Number(f.pausa_min);
  if (!Number.isFinite(n) || n <= 0) return COMPLETO_CADA_MS;
  return Math.max(CADA_MS, Math.min(COMPLETO_CADA_MS, (n * 60_000) / 2));
}

const huella = async (partes: unknown[]) =>
  (await sha256(partes.map((x) => (x == null ? '' : String(x))).join('|'))).slice(0, 16);

const numero = (x: unknown) => (x == null ? null : Number(x));

/** C-PREGUNTA-CORTA: `GET /datos/pregunta-corta?app=…` (antes de cargar la sesión: la lee ella). */
export async function responderPreguntaCorta(c: Ctx) {
  const q = esquemaConsulta.safeParse(c.req.query());
  if (!q.success) throw new ErrorDatos('Esa pregunta no se entiende.', undefined, 400);
  const { app, pedido, viaje } = q.data;
  const token = leerToken(c);
  if (!token) throw new ErrorDatos(SESION_TERMINADA, undefined, 401);
  const db = base(c);
  const sesionId = await sha256(token);
  const recurso = pedido ? `p:${pedido}` : viaje ? `v:${viaje}` : undefined;
  const leerApp = () => consultaDe(db, sesionId, app, recurso);
  // Una sola llamada: la sesión y lo de la app, juntas. C-BASE-POR-PAIS: si la sesión vive en otra
  // base que los datos (la mirada del equipo a un estado), van en dos llamadas, cada una a la suya.
  const dbSesion = baseDeSesion(c.env) ?? db;
  const [rs, ra] =
    dbSesion === db
      ? await db.batch([consultaSesion(db, sesionId), leerApp()])
      : [await consultaSesion(dbSesion, sesionId).all(), await leerApp().all()];
  const sesion = rs?.results[0] as FilaSesion | undefined;
  if (!sesion) {
    // Como la sesión normal (C-SESION-OTRO-TELEFONO): si el servidor la cerró, el 401 dice por qué.
    const cerrada = await dbSesion
      .prepare('SELECT motivo FROM sesiones_cerradas WHERE id = ?')
      .bind(sesionId)
      .first<{ motivo: string }>()
      .catch(() => null);
    if (cerrada) c.set('cierre', cerrada.motivo);
    throw new ErrorDatos(SESION_TERMINADA, undefined, 401);
  }
  const rolPersona = rolDeSesion(sesion);
  if (!rolPersona) throw new ErrorDatos(SESION_TERMINADA, undefined, 401);
  let f = ra?.results[0] as Fila | undefined;
  const rol = rolPersona !== 'admin' && f?.negocio ? 'restaurante' : rolPersona;
  if (rol !== ROL_DE_APP.get(app))
    throw new ErrorDatos('Tu cuenta no tiene permiso para esto.', undefined, 403);
  if (app === 'cliente' && (!f || Number(f.mio) !== 1))
    throw new ErrorDatos(pedido ? 'Ese pedido no existe.' : 'Ese viaje no existe.', undefined, 404);
  const fila = f ?? {};
  // C-ESCUDO-BASE: con la base saturada, menos preguntas y menos cargas completas (todas las versiones).
  // Con la base saturada hace poco, el ritmo de calma (se suelta de a poco, ritmoDeCalma).
  const calma = ritmoDeCalma();
  const respuesta = calma ?? { cadaMs: CADA_MS, completoCadaMs: completoDe(app, f ?? {}) };
  if (!activaPara(leerInterruptor(fila.interruptor as string | null), app, fila.zona))
    return c.json({ activa: false, sello: null, ...respuesta });

  // El reparto se mueve igual que con el sondeo de siempre; si repartió, se vuelve a leer.
  let repartio = false;
  if (app === 'driver') {
    const libre = Number(fila.conectado) === 1 && !fila.mis_pedidos;
    if (libre && Number(fila.hay_comida) === 1) {
      repartio = true;
      // C-TURNO-REPARTO: los pedidos de su ciudad más cercanos a él van primero.
      await repartirOfertas(db, c.env, {
        cerca:
          fila.zona && fila.lat != null && fila.lng != null
            ? { zona: String(fila.zona), lat: Number(fila.lat), lng: Number(fila.lng) }
            : null,
      }).catch((e: unknown) => console.error('pregunta corta: reparto de comida', e));
    }
    const viajeLibre =
      // Las mismas condiciones que VIAJE_POR_MOVER: sin viaje propio ni oferta abierta, y un viaje de su
      // zona que busca sin oferta abierta. Si falta una, esa consulta no hallaría nada: no se pregunta.
      libre &&
      !fila.mi_viaje &&
      !fila.mis_ofertas_viaje &&
      Number(fila.hay_viaje_buscando) === 1 &&
      fila.yo
        ? await db
            .prepare(VIAJE_POR_MOVER)
            .bind(String(fila.yo))
            .first<{
              id: string;
              zona: string;
              servicio: string;
              lat: number | null;
              lng: number | null;
            }>()
            .catch((e: unknown) => {
              console.error('pregunta corta: ¿qué viaje mover?', e);
              return null;
            })
        : null;
    if (viajeLibre) {
      repartio = true;
      await repartirOperaciones(c.env, db, undefined, {
        primero: [viajeLibre.id],
        cerca:
          viajeLibre.lat != null && viajeLibre.lng != null
            ? {
                zona: viajeLibre.zona,
                servicio: viajeLibre.servicio,
                lat: Number(viajeLibre.lat),
                lng: Number(viajeLibre.lng),
              }
            : null,
      }).catch((e: unknown) => console.error('pregunta corta: despacho de viajes', e));
    } else if (fila.viaje_vencido) {
      // C-REPARTO-SIN-ESPERAS: la oferta venció y quien pregunta no la puede recibir (va ocupado, o no
      // es para él): igual mueve la vuelta, para que pase YA al siguiente. La vuelta la deja «vencida»:
      // las preguntas que llegan después ya no la ven (las que coinciden en ese instante también la
      // mueven; la inserción impide que salgan dos ofertas).
      repartio = true;
      await repartirOperaciones(c.env, db, undefined, {
        primero: [String(fila.viaje_vencido)],
      }).catch((e: unknown) => console.error('pregunta corta: oferta vencida', e));
    }
  } else if (app === 'cliente' && viaje && Number(fila.mover) === 1) {
    repartio = true;
    // Como `/viajes/actual`: el viaje que el pasajero está mirando va primero.
    await repartirOperaciones(c.env, db, undefined, { primero: [viaje] }).catch((e: unknown) =>
      console.error('pregunta corta: despacho del viaje del pasajero', e),
    );
  }
  if (repartio) f = (await leerApp().first<Fila>()) ?? fila;
  const leida = f ?? fila;

  // Con repartidor o conductor en camino, dónde va (como el seguimiento; no cambia el sello).
  const enCamino = pedido
    ? leida.estado === 'en_camino'
    : viaje
      ? leida.conductor_id != null &&
        ['asignada', 'en_curso'].includes(String(leida.estado_general))
      : false;
  const ubicacion =
    enCamino && leida.rep_lat != null && leida.rep_lng != null
      ? {
          lat: Number(leida.rep_lat),
          lng: Number(leida.rep_lng),
          haceSegundos: numero(leida.rep_hace),
        }
      : null;
  return c.json({
    activa: true,
    sello: await huella(partesDe(app, Boolean(pedido), leida)),
    ...respuesta,
    ...(app === 'cliente' ? { ubicacion } : {}),
  });
}

// ---------------------------------------------------------------- el interruptor (Configuración)

export const preguntaCortaRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

preguntaCortaRutas.get('/admin/pregunta-corta', async (c) => {
  exigir(c, 'admin');
  const f = await base(c)
    .prepare('SELECT valor, actualizado_en FROM config WHERE clave = ?')
    .bind(CLAVE_PREGUNTA_CORTA)
    .first<{ valor: string; actualizado_en: string | null }>();
  return c.json({ apps: leerInterruptor(f?.valor), actualizadoEn: f?.actualizado_en ?? null });
});

preguntaCortaRutas.put('/admin/pregunta-corta', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const cuerpo = await leerCuerpo(c, esquemaModo.extend({ app: z.enum(APPS_PREGUNTA_CORTA) }));
  const ciudades = cuerpo.modo === 'ciudades' ? [...new Set(cuerpo.ciudades)] : [];
  if (cuerpo.modo === 'ciudades' && !ciudades.length)
    throw new ErrorDatos('Elige al menos una ciudad.', 'ciudades', 400);
  if (ciudades.length) {
    const r = await db
      .prepare('SELECT COUNT(*) AS n FROM zonas WHERE id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(ciudades))
      .first<{ n: number }>();
    if (Number(r?.n) !== ciudades.length)
      throw new ErrorDatos('Una de esas ciudades no existe.', 'ciudades', 400);
  }
  const antes = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_PREGUNTA_CORTA)
    .first<{ valor: string }>();
  const todo = leerInterruptor(antes?.valor);
  const nuevo: ModoApp = { modo: cuerpo.modo, ciudades };
  const despues = Object.fromEntries(
    new Map(Object.entries(todo)).set(cuerpo.app, nuevo),
  ) as InterruptorPreguntaCorta;
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_PREGUNTA_CORTA, JSON.stringify(despues)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        'pregunta_corta.cambiar',
        `config:${CLAVE_PREGUNTA_CORTA}:${cuerpo.app}`,
        JSON.stringify(new Map(Object.entries(todo)).get(cuerpo.app) ?? null),
        JSON.stringify(nuevo),
      ),
  ]);
  return c.json({ apps: despues });
});
