import { Hono } from 'hono';
import { z } from 'zod';
import {
  ESTADOS_FINALES_PAQUETE,
  type EventoComprador,
  type EtapaComprador,
  etapaDeEvento,
  etiquetaLlamada,
  lineaComprador,
  nombreEtapa,
  nombrePaisLlegada,
  perfilFlex,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { taparOfensivas } from '../filtroPalabras';
import { extraSeguimiento } from '../flex/seguimientoPublico';
import { ESTADOS_CERRADOS } from '../flex/ubicacion';
import { AVISOS, avisarLlamadaPerdida, notificar } from '../notificaciones';
import { primerNombre } from '../operaciones';
import {
  ESTADO_LLAMADA_APP,
  SEGUNDOS_TIMBRE,
  livekitConfigurado,
  paisesLlamadaApp,
  permisoLivekit,
} from '../rutas/llamadaApp';
import { bloqueo, bloqueoEntre, marcarPorFiltro } from '../rutas/moderacion';
import { sinContacto } from '../rutas/viajesHistorial';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import {
  type Contexto,
  RUTAS_CON_CONTACTO,
  delComprador,
  delConductor,
  elOtro,
  rolEn,
  vincularPaquetesDe,
} from './contexto';

/**
 * C-FLEX-COMPRADOR (21 dic 2026, orden de Richard) — todos los países. La experiencia del COMPRADOR
 * de un paquete de Divoox Flex dentro de la app Divoox, al estándar de Amazon, DHL y Mercado Libre
 * [OBS, ficha `docs/investigaciones-rea/2026-12-21-flex-comprador.md`]:
 * - la ficha del paquete: foto del producto, empresa, línea de tiempo de punta a punta, mapa del
 *   conductor cuando ya viene, llegada estimada y la foto de la entrega;
 * - el chat y la llamada por la app con su conductor (LiveKit, C-LLAMADA-APP), sin mandar números
 *   (el conductor sí ve el teléfono de quien recibe, para la entrega: C-FLEX-NUMERO-VERAZ), solo
 *   mientras el paquete va en camino;
 * - del lado del conductor (Driver), lo mismo desde su parada.
 * Se monta en /datos/v1/flex/comprador. Mirar no escribe en la base (salvo vincular, una vez).
 */
export const flexComprador = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Mensajes por persona y por minuto en un paquete (como el chat del viaje). */
export const MENSAJES_POR_MINUTO = 12;
/** El mapa del conductor se muestra cuando faltan estas paradas o menos (como Amazon: «a N paradas»). */
export const PARADAS_PARA_MAPA = 5;
/** Una ubicación del conductor más vieja que esto no se muestra (podría estar en otro lado). */
const MINUTOS_UBICACION = 10;
const ESTADOS_ABIERTOS_LLAMADA = new Set<string>([
  ESTADO_LLAMADA_APP.llamando,
  ESTADO_LLAMADA_APP.enCurso,
]);
const FINALES_LLAMADA: ReadonlySet<string> = new Set([
  ESTADO_LLAMADA_APP.rechazada,
  ESTADO_LLAMADA_APP.colgada,
  ESTADO_LLAMADA_APP.sinRespuesta,
  ESTADO_LLAMADA_APP.terminada,
]);

const minutosDesde = (sql: string | null) =>
  sql ? (Date.now() - Date.parse(`${sql.replace(' ', 'T')}Z`)) / 60_000 : Infinity;
const detalleCorto = (x: unknown) =>
  typeof x === 'string' && x.trim() ? x.trim().slice(0, 80) : null;

// ─────────────────────────────── La ficha del paquete ───────────────────────────────

type FilaPaquete = { id: string; codigo: string; estado: string; descripcion: string };

/** Los eventos del paquete como los entiende la línea de tiempo, con su detalle en el idioma. */
async function eventosDelPaquete(db: D1Database, paqueteId: string, idioma: string) {
  const { results } = await db
    .prepare(
      // Contrato con Somos China: creado_en es la fecha real de la etapa (puede venir antes que otros
      // eventos), así que se ordena por ella y después por id.
      'SELECT tipo, creado_en, metadatos_json FROM paquete_eventos WHERE paquete_id = ? ORDER BY creado_en, id LIMIT 300',
    )
    .bind(paqueteId)
    .all<{ tipo: string; creado_en: string; metadatos_json: string }>();
  const en = idioma === 'en';
  let fotoProducto: string | null = null;
  const eventos: EventoComprador[] = [];
  for (const f of results) {
    let meta: Record<string, unknown>;
    try {
      meta = (JSON.parse(f.metadatos_json || 'null') ?? {}) as Record<string, unknown>;
    } catch {
      meta = {};
    }
    // La foto del producto la sube la empresa (contrato con la sesión de Somos China, 21 dic).
    if (f.tipo === 'foto_producto' && typeof meta.clave === 'string') fotoProducto = meta.clave;
    if (
      !etapaDeEvento(f.tipo) &&
      !['entrega_fallida', 'en_devolucion', 'devuelto', 'cancelado'].includes(f.tipo)
    )
      continue;
    let detalle =
      detalleCorto(meta.ciudad) ?? detalleCorto(meta.nota) ?? detalleCorto(meta.detalle);
    if (f.tipo === 'aduana_liberado') detalle = en ? 'Cleared customs' : 'Liberado de la aduana';
    if (f.tipo === 'traslado_llegada')
      detalle = en ? 'Arrived at the center in your city' : 'Llegó al centro de tu ciudad';
    eventos.push({ tipo: f.tipo, en: f.creado_en, detalle });
  }
  return { eventos, fotoProducto };
}

/** La foto de la entrega (su clave en el almacén), si hay y no se purgó. */
async function claveFotoEntrega(db: D1Database, paqueteId: string) {
  const f = await db
    .prepare(
      `SELECT pr.clave FROM paquete_eventos pe
         JOIN flex_pruebas pr ON pr.id = json_extract(pe.metadatos_json, '$.fotoId')
        WHERE pe.paquete_id = ? AND pe.tipo = 'entregado' AND pr.tipo = 'foto' AND pr.purgada_en IS NULL
        ORDER BY pe.id DESC LIMIT 1`,
    )
    .bind(paqueteId)
    .first<{ clave: string }>();
  return f?.clave ?? null;
}

/** El conductor que viene (nombre de pila y vehículo) y dónde va, si ya está cerca. */
async function conductorQueViene(db: D1Database, ctx: Contexto, paradasAntes: number | null) {
  if (!ctx.abierto || !ctx.conductorId || !ctx.rutaId) return null;
  const v = await db
    .prepare(
      `SELECT u.nombre, ve.marca, ve.modelo, ve.color, ve.placa,
              r.conductor_lat AS lat, r.conductor_lng AS lng, r.conductor_ubicacion_en AS en, r.estado
         FROM rutas_flex r JOIN usuarios u ON u.id = r.conductor_id
         LEFT JOIN repartidores rr ON rr.usuario_id = u.id
         LEFT JOIN vehiculos ve ON ve.id = COALESCE(rr.vehiculo_activo_id,
           (SELECT v2.id FROM vehiculos v2 WHERE v2.conductor_id = u.id
              AND v2.estado NOT IN ('rechazado', 'retirado') ORDER BY v2.creado_en DESC LIMIT 1))
        WHERE r.id = ?`,
    )
    .bind(ctx.rutaId)
    .first<{
      nombre: string;
      marca: string | null;
      modelo: string | null;
      color: string | null;
      placa: string | null;
      lat: number | null;
      lng: number | null;
      en: string | null;
      estado: string;
    }>();
  if (!v) return null;
  const vehiculo = [v.marca, v.modelo, v.color].filter(Boolean).join(' ').trim();
  // El mapa: con la ruta en la calle, la ubicación fresca y tu parada a pocas paradas.
  const mapa =
    v.estado === 'en_curso' &&
    v.lat != null &&
    v.lng != null &&
    paradasAntes != null &&
    paradasAntes <= PARADAS_PARA_MAPA &&
    minutosDesde(v.en) < MINUTOS_UBICACION;
  return {
    nombre: primerNombre(v.nombre),
    vehiculo: vehiculo || null,
    placa: v.placa || null,
    ubicacion: mapa
      ? {
          lat: Math.round(v.lat! * 10_000) / 10_000,
          lng: Math.round(v.lng! * 10_000) / 10_000,
          actualizadoEn: v.en!,
        }
      : null,
  };
}

/** Lo que el comprador sabe del chat y la llamada de su paquete. Solo lee. */
async function contactoDe(env: Env, db: D1Database, ctx: Contexto, yo: string) {
  if (!ctx.abierto || !ctx.rutaId)
    return { abierto: false, noLeidos: 0, ultimo: null, llamada: sinLlamada() };
  const [ultimo, nuevos] = await Promise.all([
    db
      .prepare(
        `SELECT m.texto, m.creado_en AS en, m.de_usuario_id AS de FROM flex_mensajes m
          WHERE m.envio_id = ?1 AND m.ruta_id = ?2 AND m.texto <> ''${VISIBLE_PARA_3}
          ORDER BY m.id DESC LIMIT 1`,
      )
      .bind(ctx.envioId, ctx.rutaId, yo)
      .first<{ texto: string; en: string; de: string }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM flex_mensajes m WHERE m.envio_id = ?1 AND m.ruta_id = ?2 AND m.de_usuario_id != ?3
           AND m.id > COALESCE((SELECT hasta FROM flex_mensajes_vistos WHERE envio_id = ?1 AND usuario_id = ?3), 0)${VISIBLE_PARA_3}`,
      )
      .bind(ctx.envioId, ctx.rutaId, yo)
      .first<{ n: number }>(),
  ]);
  return {
    abierto: true,
    noLeidos: Number(nuevos?.n ?? 0),
    ultimo: ultimo
      ? { texto: ultimo.texto.slice(0, 120), en: ultimo.en, mio: ultimo.de === yo }
      : null,
    llamada: await llamadaDe(env, db, ctx, yo),
  };
}

const sinLlamada = () => ({
  disponible: false,
  entrante: null,
  telefonoOtro: null,
  numerosVisibles: false,
});

/** ¿Hay llamada por la app en este paquete? (cuenta de LiveKit, país encendido y paquete en camino). */
async function llamadaDisponible(env: Env, db: D1Database, ctx: Contexto) {
  if (!ctx.abierto || !livekitConfigurado(env)) return false;
  // C-FLEX-MODERACION: si uno bloqueó al otro, no hay llamada por la app entre ellos.
  if (
    ctx.compradorId &&
    ctx.conductorId &&
    (await bloqueoEntre(db, ctx.compradorId, ctx.conductorId))
  )
    return false;
  if (env.SITIO_DE_PRUEBAS === 'si') return true;
  return (await paisesLlamadaApp(db)).includes(ctx.pais.toUpperCase());
}

/**
 * Como `llamadaAppDelViaje`: si hay llamada y si le está sonando una del otro. Nunca manda un número.
 * C-FLEX-NUMERO-VERAZ (22 dic 2026, todos los países): `numerosVisibles` dice la verdad a cada lado.
 * Con la ruta en curso Driver muestra el teléfono de quien recibe (rutasComun, para la entrega), así
 * que al comprador no se le dice «nadie ve tu número» si el envío lo trae. Al conductor sí: el
 * comprador nunca ve el suyo.
 */
async function llamadaDe(env: Env, db: D1Database, ctx: Contexto, yo: string) {
  const disponible = await llamadaDisponible(env, db, ctx);
  if (!disponible) return sinLlamada();
  const f = await ultimaLlamada(db, ctx);
  const entrante =
    f && f.de_usuario_id !== yo && estadoVisible(f) === ESTADO_LLAMADA_APP.llamando
      ? { id: f.id, de: f.de_rol === 'comprador' ? ('cliente' as const) : ('conductor' as const) }
      : null;
  const numerosVisibles =
    yo === ctx.compradorId &&
    Boolean(
      (
        await db
          .prepare('SELECT destinatario_telefono AS t FROM envios WHERE id = ?')
          .bind(ctx.envioId)
          .first<{ t: string | null }>()
      )?.t?.trim(),
    );
  return { disponible, entrante, telefonoOtro: null, numerosVisibles };
}

/** La ficha completa del paquete para su comprador. */
async function ficha(env: Env, db: D1Database, ctx: Contexto, yo: string, idioma: string) {
  const e = await db
    .prepare(
      `SELECT e.estado, e.direccion, e.referencias, e.lat, e.lng, e.ubicacion_estado, e.entrega_tipo,
              e.creado_en FROM envios e WHERE e.id = ?`,
    )
    .bind(ctx.envioId)
    .first<{
      estado: string;
      direccion: string;
      referencias: string;
      lat: number | null;
      lng: number | null;
      ubicacion_estado: string;
      entrega_tipo: string;
      creado_en: string;
    }>();
  const { results: paquetes } = await db
    .prepare(
      'SELECT id, codigo_seguimiento AS codigo, estado, descripcion FROM paquetes WHERE envio_id = ? ORDER BY creado_en, id',
    )
    .bind(ctx.envioId)
    .all<FilaPaquete>();
  const p = paquetes[0];
  if (!e || !p) throw new ErrorDatos('Ese paquete no existe.', undefined, 404);
  const [{ eventos, fotoProducto }, extra, fotoEntrega] = await Promise.all([
    eventosDelPaquete(db, p.id, idioma),
    extraSeguimiento(db, { id: p.id, estado: p.estado }),
    p.estado === 'entregado' ? claveFotoEntrega(db, p.id) : Promise.resolve(null),
  ]);
  const seRetira = e.entrega_tipo === 'punto';
  const linea = lineaComprador(eventos, { siguiente: extra.paradasAntes === 0, seRetira });
  const paisNombre = nombrePaisLlegada(ctx.pais, idioma);
  const actual = linea.pasos.find((x) => x.estado === 'actual');
  const cerrados = paquetes.filter((x) => ESTADOS_CERRADOS.includes(x.estado)).length;
  return {
    envioId: ctx.envioId,
    empresa: ctx.empresa,
    pais: ctx.pais,
    codigo: p.codigo,
    codigos: paquetes.map((x) => x.codigo),
    descripcion: p.descripcion,
    estadoPaquete: p.estado,
    estado: e.estado,
    creadoEn: e.creado_en,
    final: ESTADOS_FINALES_PAQUETE.includes(p.estado as (typeof ESTADOS_FINALES_PAQUETE)[number]),
    fotoProducto: Boolean(fotoProducto),
    titulo: linea.problema
      ? null
      : actual
        ? nombreEtapa(actual.etapa, idioma, paisNombre)
        : nombreEtapa('entregado', idioma),
    linea: {
      ...linea,
      pasos: linea.pasos.map((x) => ({ ...x, titulo: nombreEtapa(x.etapa, idioma, paisNombre) })),
    },
    llegadaEstimada: extra.llegadaEstimada,
    paradasAntes: extra.paradasAntes,
    conductor: await conductorQueViene(db, ctx, extra.paradasAntes),
    entrega: extra.entrega
      ? {
          lugar: extra.entrega.lugar,
          entregadoEn: extra.entrega.entregadoEn,
          foto: Boolean(fotoEntrega),
        }
      : null,
    destino: {
      direccion: e.direccion,
      referencias: e.referencias,
      punto: e.lat != null && e.lng != null ? { lat: e.lat, lng: e.lng } : null,
      ubicacion: e.ubicacion_estado,
      puedeCambiar: cerrados === 0,
      referenciasObligatorias: perfilFlex(ctx.pais).referenciasObligatorias,
      seRetira,
    },
    contacto: await contactoDe(env, db, ctx, yo),
  };
}

export type FichaComprador = Awaited<ReturnType<typeof ficha>>;

async function idiomaDe(db: D1Database, id: string) {
  const f = await db
    .prepare('SELECT idioma FROM usuarios WHERE id = ?')
    .bind(id)
    .first<{ idioma: string | null }>();
  return f?.idioma === 'en' ? 'en' : 'es';
}

/** La ficha de un paquete suyo. */
flexComprador.get('/envios/:envioId', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const ctx = await delComprador(db, c.req.param('envioId'), u.id);
  return c.json({ paquete: await ficha(c.env, db, ctx, u.id, await idiomaDe(db, u.id)) });
});

/**
 * El enlace del mensaje (/track/<número>) abre la app en el paquete: si es suyo, su envío; si no,
 * la línea de tiempo pública (sin dirección, nombres, fotos ni contacto: C-FLEX-SEGUIMIENTO).
 */
flexComprador.get('/codigo/:codigo', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const codigo = c.req.param('codigo').replace(/[\s-]/g, '').toUpperCase();
  if (!/^DVX[A-Z2-9]{10}$/.test(codigo))
    throw new ErrorDatos('Ese número de seguimiento no tiene la forma correcta.', 'codigo', 404);
  // Si es suyo y todavía no estaba vinculado, queda vinculado (correo o celular confirmado).
  await vincularPaquetesDe(db, u.id);
  const p = await db
    .prepare(
      `SELECT p.id, p.estado, e.id AS envio, e.destinatario_usuario_id AS dueno, e.entrega_tipo,
              m.nombre AS empresa, m.pais
         FROM paquetes p JOIN envios e ON e.id = p.envio_id JOIN empresas m ON m.id = e.empresa_id
        WHERE p.codigo_seguimiento = ?`,
    )
    .bind(codigo)
    .first<{
      id: string;
      estado: string;
      envio: string;
      dueno: string | null;
      entrega_tipo: string;
      empresa: string;
      pais: string;
    }>();
  if (!p) throw new ErrorDatos('No encontramos ese número de seguimiento.', 'codigo', 404);
  if (p.dueno === u.id) return c.json({ envioId: p.envio, publico: null });
  const idioma = await idiomaDe(db, u.id);
  const [{ eventos }, extra] = await Promise.all([
    eventosDelPaquete(db, p.id, idioma),
    extraSeguimiento(db, { id: p.id, estado: p.estado }),
  ]);
  const linea = lineaComprador(eventos, {
    siguiente: extra.paradasAntes === 0,
    seRetira: p.entrega_tipo === 'punto',
  });
  const paisNombre = nombrePaisLlegada(p.pais, idioma);
  return c.json({
    envioId: null,
    publico: {
      codigo,
      empresa: p.empresa,
      estadoPaquete: p.estado,
      linea: {
        ...linea,
        pasos: linea.pasos.map((x) => ({ ...x, titulo: nombreEtapa(x.etapa, idioma, paisNombre) })),
      },
      llegadaEstimada: extra.llegadaEstimada,
      paradasAntes: extra.paradasAntes,
      cerca: extra.cerca,
    },
  });
});

/**
 * Lo que la portada de la app muestra de sus paquetes (como la tarjeta «Llega hoy» de Amazon): los
 * que van en camino, con su etapa. Antes vincula los que esperan dueño (una escritura, si hay).
 */
flexComprador.get('/resumen', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  await vincularPaquetesDe(db, u.id);
  const { results } = await db
    .prepare(
      `SELECT e.id, m.nombre AS empresa, m.pais,
              (SELECT p.estado FROM paquetes p WHERE p.envio_id = e.id ORDER BY p.creado_en, p.id LIMIT 1) AS estado,
              (SELECT pe.tipo FROM paquete_eventos pe JOIN paquetes p ON p.id = pe.paquete_id
                WHERE p.envio_id = e.id ORDER BY pe.id DESC LIMIT 1) AS ultimo
         FROM envios e JOIN empresas m ON m.id = e.empresa_id
        WHERE e.destinatario_usuario_id = ? AND e.creado_en > datetime('now', '-90 days')
          AND e.estado NOT IN ('entregado', 'devuelto', 'cancelado')
        ORDER BY e.creado_en DESC LIMIT 5`,
    )
    .bind(u.id)
    .all<{ id: string; empresa: string; pais: string; estado: string; ultimo: string | null }>();
  const idioma = await idiomaDe(db, u.id);
  return c.json({
    paquetes: results.map((f) => {
      const etapa: EtapaComprador = (f.ultimo && etapaDeEvento(f.ultimo)) || 'registrado';
      return {
        envioId: f.id,
        empresa: f.empresa,
        etapa,
        titulo: nombreEtapa(etapa, idioma, nombrePaisLlegada(f.pais, idioma)),
      };
    }),
  });
});

/** La foto del producto o de la entrega: solo para el comprador, privada y sin caché. */
flexComprador.get('/envios/:envioId/foto/:cual', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const ctx = await delComprador(db, c.req.param('envioId'), u.id);
  const cual = c.req.param('cual');
  const noHay = () => new ErrorDatos('Esa foto no está disponible.', undefined, 404);
  if (cual !== 'producto' && cual !== 'entrega') throw noHay();
  const p = await db
    .prepare('SELECT id FROM paquetes WHERE envio_id = ? ORDER BY creado_en, id LIMIT 1')
    .bind(ctx.envioId)
    .first<{ id: string }>();
  if (!p) throw noHay();
  const clave =
    cual === 'entrega'
      ? await claveFotoEntrega(db, p.id)
      : (await eventosDelPaquete(db, p.id, 'es')).fotoProducto;
  const obj = clave && c.env.BUCKET ? await c.env.BUCKET.get(clave) : null;
  if (!obj) throw noHay();
  return new Response(obj.body, {
    headers: {
      'content-type': obj.httpMetadata?.contentType ?? 'image/webp',
      'cache-control': 'private, no-store',
    },
  });
});

// ─────────────────────────────── Chat comprador ↔ conductor ───────────────────────────────

type Cuenta = { id: string; nombre: string };

/**
 * C-FLEX-MODERACION: el mensaje no es de alguien que bloqueó quien mira (`?3`) ni lo ocultó el
 * equipo desde «Reportes». Va pegado a una consulta sobre `flex_mensajes m`.
 */
const VISIBLE_PARA_3 = `
  AND m.de_usuario_id NOT IN (SELECT bloqueado_id FROM bloqueos_usuario WHERE usuario_id = ?3)
  AND NOT EXISTS (SELECT 1 FROM contenido_oculto o WHERE o.tipo = 'mensaje_flex' AND o.ref = CAST(m.id AS TEXT))`;

async function listarMensajes(
  c: { req: { query: (k: string) => string | undefined } },
  db: D1Database,
  ctx: Contexto,
  u: Cuenta,
) {
  if (!ctx.abierto || !ctx.rutaId) return { abierto: false, bloqueaste: false, mensajes: [] };
  const desde = Number(c.req.query('desde') ?? 0);
  const otro = elOtro(ctx, u.id);
  const [{ results }, bloqueaste] = await Promise.all([
    db
      .prepare(
        `SELECT m.id, m.de_usuario_id AS de, us.nombre, m.texto, m.creado_en AS en FROM flex_mensajes m
           JOIN usuarios us ON us.id = m.de_usuario_id
          WHERE m.envio_id = ?1 AND m.ruta_id = ?2 AND m.id > ?4 AND m.texto <> ''${VISIBLE_PARA_3}
          ORDER BY m.id LIMIT 200`,
      )
      .bind(ctx.envioId, ctx.rutaId, u.id, Number.isSafeInteger(desde) ? desde : 0)
      .all<{ id: number; de: string; nombre: string; texto: string; en: string }>(),
    otro ? bloqueo(db, u.id, otro) : Promise.resolve(false),
  ]);
  return {
    abierto: true,
    // C-FLEX-MODERACION: quien bloqueó lo ve en su chat; el bloqueado nunca se entera.
    bloqueaste,
    mensajes: results.map((m) => ({
      id: m.id,
      nombre: primerNombre(m.nombre),
      texto: m.texto,
      en: m.en,
      mio: m.de === u.id,
    })),
  };
}

async function enviarMensaje(
  env: Env,
  db: D1Database,
  ctx: Contexto,
  u: Cuenta,
  textoCrudo: string,
) {
  if (!ctx.abierto || !ctx.rutaId)
    throw new ErrorDatos(
      'Tu paquete ya no va en camino: el chat con el conductor se cerró.',
      undefined,
      409,
    );
  const recientes = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM flex_mensajes WHERE envio_id = ? AND de_usuario_id = ?
         AND creado_en > datetime('now', '-60 seconds')`,
    )
    .bind(ctx.envioId, u.id)
    .first<{ n: number }>();
  if (Number(recientes?.n ?? 0) >= MENSAJES_POR_MINUTO)
    throw new ErrorDatos(
      'Estás enviando muchos mensajes seguidos. Espera un momento.',
      undefined,
      429,
    );
  // Sin teléfonos, correos ni enlaces (C-CHAT-VIAJE) y con las palabras ofensivas tapadas.
  const sinDatos = sinContacto(textoCrudo);
  if (!sinDatos) throw new ErrorDatos('Escribe un mensaje.', 'texto', 422);
  const { texto, tapado } = taparOfensivas(sinDatos);
  const rol = rolEn(ctx, u.id);
  const nuevo = await db
    .prepare(
      'INSERT INTO flex_mensajes (envio_id, ruta_id, de_usuario_id, de_rol, texto) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(ctx.envioId, ctx.rutaId, u.id, rol, texto)
    .run();
  // C-FLEX-MODERACION: lo que el filtro tapó queda en la bandeja «Reportes», como en el viaje.
  if (tapado)
    await marcarPorFiltro(db, {
      tipo: 'mensaje_flex',
      ref: String(nuevo.meta.last_row_id),
      objeto: 'paquete',
      objetoId: ctx.envioId,
      autorId: u.id,
      texto: sinDatos,
    });
  const para = elOtro(ctx, u.id);
  // Si la otra persona lo bloqueó, no recibe el aviso (y quien escribe no se entera).
  if (!para || (await bloqueo(db, para, u.id))) return;
  const aviso = notificar(
    env,
    db,
    { id: para, app: rol === 'comprador' ? 'repartidor' : 'cliente' },
    (i) => ({
      ...AVISOS.mensaje(i, primerNombre(u.nombre), texto),
      // Tocar el aviso abre el paquete (comprador) o la parada (conductor) con el chat abierto.
      datos: (rol === 'comprador'
        ? { tipo: 'flex', rutaId: ctx.rutaId!, paradaId: ctx.paradaId!, mensaje: '1' }
        : { tipo: 'flex_paquete', envioId: ctx.envioId, mensaje: '1' }) as Record<string, string>,
    }),
  ).catch((e: unknown) => console.error('chat del paquete: aviso', ctx.envioId, e));
  if (env.ESPERAR_DESPUES) env.ESPERAR_DESPUES(aviso);
  else await aviso;
}

/** «Ya lo vi»: una escritura al abrir el chat, y solo si avanza. */
async function marcarVisto(db: D1Database, ctx: Contexto, u: Cuenta, hastaCrudo?: string) {
  if (hastaCrudo !== undefined && !/^[1-9]\d*$/.test(hastaCrudo))
    throw new ErrorDatos('Datos inválidos.', 'hasta', 422);
  const ultimo = await db
    .prepare('SELECT MAX(id) AS id FROM flex_mensajes WHERE envio_id = ? AND id <= ?')
    .bind(ctx.envioId, hastaCrudo ? Number(hastaCrudo) : Number.MAX_SAFE_INTEGER)
    .first<{ id: number | null }>();
  const hasta = Number(ultimo?.id ?? 0);
  if (hasta > 0)
    await db
      .prepare(
        `INSERT INTO flex_mensajes_vistos (envio_id, usuario_id, hasta) VALUES (?1, ?2, ?3)
         ON CONFLICT (envio_id, usuario_id) DO UPDATE SET hasta = ?3 WHERE hasta < ?3`,
      )
      .bind(ctx.envioId, u.id, hasta)
      .run();
}

const esquemaTexto = z.object({ texto: z.string().trim().min(1).max(300) });

/** Las rutas del chat y de la llamada, iguales para los dos lados (cambia cómo se llega al paquete). */
function rutasDeContacto(
  prefijo: string,
  rol: 'cliente' | 'repartidor',
  resolver: (db: D1Database, id: string, yo: string) => Promise<Contexto>,
) {
  flexComprador.get(`${prefijo}/mensajes`, async (c) => {
    const u = exigir(c, rol);
    const db = base(c);
    const ctx = await resolver(db, c.req.param('id')!, u.id);
    return c.json(await listarMensajes(c, db, ctx, u));
  });
  flexComprador.post(`${prefijo}/mensajes`, limiteIntentos(30, 60_000), async (c) => {
    const u = exigir(c, rol);
    const db = base(c);
    const ctx = await resolver(db, c.req.param('id')!, u.id);
    const { texto } = await leerCuerpo(c, esquemaTexto);
    await enviarMensaje(c.env, db, ctx, u, texto);
    return c.json({ ok: true });
  });
  flexComprador.post(`${prefijo}/mensajes/visto`, limiteIntentos(60, 60_000), async (c) => {
    const u = exigir(c, rol);
    const db = base(c);
    const ctx = await resolver(db, c.req.param('id')!, u.id);
    await marcarVisto(db, ctx, u, c.req.query('hasta'));
    return c.json({ ok: true });
  });

  // C-FLEX-MODERACION: bloquear a la otra persona del paquete, desde el chat (como el del viaje). Es
  // el mismo bloqueo de la cuenta: se ve y se deshace en «Personas bloqueadas».
  flexComprador.post(`${prefijo}/bloquear`, limiteIntentos(30, 60_000), async (c) => {
    const u = exigir(c, rol);
    const db = base(c);
    const ctx = await resolver(db, c.req.param('id')!, u.id);
    const otro = elOtro(ctx, u.id);
    if (!otro)
      throw new ErrorDatos('Todavía no hay nadie asignado a quien bloquear.', undefined, 409);
    await db
      .prepare('INSERT OR IGNORE INTO bloqueos_usuario (usuario_id, bloqueado_id) VALUES (?, ?)')
      .bind(u.id, otro)
      .run();
    return c.json({ ok: true }, 201);
  });

  // C-LLAMADA-APP para paquetes: el mismo contrato que la del viaje (la app usa la misma pantalla).
  flexComprador.post(`${prefijo}/llamada-app`, limiteIntentos(20, 60_000), async (c) => {
    const u = exigir(c, rol);
    const db = base(c);
    const ctx = await resolver(db, c.req.param('id')!, u.id);
    if (!(await llamadaDisponible(c.env, db, ctx)) || !ctx.rutaId)
      throw new ErrorDatos(
        'La llamada por la app no está disponible ahora. Escríbele por el chat.',
        undefined,
        409,
      );
    const yoRol = rolEn(ctx, u.id);
    const previa = await ultimaLlamada(db, ctx);
    if (previa) {
      const visible = estadoVisible(previa);
      if (visible === ESTADO_LLAMADA_APP.sinRespuesta && previa.estado !== visible)
        await cambiarEstado(db, previa.id, previa.estado, visible);
      // Si los dos tocan «Llamar» a la vez, el segundo contesta la del primero (una sola sala).
      if (visible === ESTADO_LLAMADA_APP.llamando && previa.de_usuario_id !== u.id) {
        await cambiarEstado(db, previa.id, ESTADO_LLAMADA_APP.llamando, ESTADO_LLAMADA_APP.enCurso);
        return c.json({
          llamada: {
            id: previa.id,
            estado: 'en_curso',
            ...(await entrada(c.env, ctx, previa.id, u)),
          },
        });
      }
      if (
        ESTADOS_ABIERTOS_LLAMADA.has(visible) &&
        (previa.de_usuario_id === u.id || visible === ESTADO_LLAMADA_APP.enCurso)
      )
        return c.json({
          llamada: {
            id: previa.id,
            estado: visible === ESTADO_LLAMADA_APP.llamando ? 'llamando' : 'en_curso',
            ...(await entrada(c.env, ctx, previa.id, u)),
          },
        });
    }
    const id = nuevoId();
    await db
      .prepare(
        'INSERT INTO flex_llamadas (id, envio_id, ruta_id, de_usuario_id, de_rol, estado) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(id, ctx.envioId, ctx.rutaId, u.id, yoRol, ESTADO_LLAMADA_APP.llamando)
      .run();
    const otro = elOtro(ctx, u.id);
    if (otro) {
      const quien = primerNombre(u.nombre);
      const aviso = notificar(
        c.env,
        db,
        { id: otro, app: yoRol === 'comprador' ? 'repartidor' : 'cliente' },
        (i) => ({
          titulo:
            i === 'en'
              ? yoRol === 'comprador'
                ? `${quien}, who receives a package on your route, is calling`
                : `${quien}, the driver bringing your package, is calling`
              : yoRol === 'comprador'
                ? `${quien}, que recibe un paquete de tu ruta, te está llamando`
                : `${quien}, el conductor que trae tu paquete, te está llamando`,
          cuerpo: i === 'en' ? 'Tap to answer in the app.' : 'Toca para contestar en la app.',
          datos: (yoRol === 'comprador'
            ? { tipo: 'flex', rutaId: ctx.rutaId!, paradaId: ctx.paradaId!, llamadaApp: id }
            : { tipo: 'flex_paquete', envioId: ctx.envioId, llamadaApp: id }) as Record<
            string,
            string
          >,
          canal: 'llamada',
          etiqueta: etiquetaLlamada(id),
          vigenciaSegundos: SEGUNDOS_TIMBRE,
        }),
      ).catch((e) => console.error('llamada del paquete: aviso', ctx.envioId, e));
      if (c.env.ESPERAR_DESPUES) c.env.ESPERAR_DESPUES(aviso);
      else await aviso;
    }
    return c.json({ llamada: { id, estado: 'llamando', ...(await entrada(c.env, ctx, id, u)) } });
  });
  flexComprador.get(`${prefijo}/llamada-app/:llamada`, async (c) => {
    const u = exigir(c, rol);
    const db = base(c);
    const ctx = await resolver(db, c.req.param('id')!, u.id);
    const f = await llamadaDelPaquete(db, ctx, c.req.param('llamada'));
    return c.json({ estado: estadoVisible(f).slice('app_'.length) });
  });
  flexComprador.post(`${prefijo}/llamada-app/:llamada/contestar`, async (c) => {
    const u = exigir(c, rol);
    const db = base(c);
    const ctx = await resolver(db, c.req.param('id')!, u.id);
    const f = await llamadaDelPaquete(db, ctx, c.req.param('llamada'));
    if (f.de_usuario_id === u.id) throw new ErrorDatos('Esa llamada no existe.', undefined, 404);
    const visible = estadoVisible(f);
    if (!ESTADOS_ABIERTOS_LLAMADA.has(visible) || !(await llamadaDisponible(c.env, db, ctx)))
      throw new ErrorDatos(
        'Esa llamada ya terminó. Puedes llamar tú desde el paquete.',
        undefined,
        409,
      );
    if (visible === ESTADO_LLAMADA_APP.llamando)
      await cambiarEstado(db, f.id, ESTADO_LLAMADA_APP.llamando, ESTADO_LLAMADA_APP.enCurso);
    return c.json({
      llamada: { id: f.id, estado: 'en_curso', ...(await entrada(c.env, ctx, f.id, u)) },
    });
  });
  flexComprador.post(`${prefijo}/llamada-app/:llamada/terminar`, async (c) => {
    const u = exigir(c, rol);
    const db = base(c);
    const ctx = await resolver(db, c.req.param('id')!, u.id);
    const f = await llamadaDelPaquete(db, ctx, c.req.param('llamada'));
    const visible = estadoVisible(f);
    if (FINALES_LLAMADA.has(visible)) {
      if (visible !== f.estado) await cambiarEstado(db, f.id, f.estado, visible);
      return c.json({ estado: visible.slice('app_'.length) });
    }
    const final =
      visible === ESTADO_LLAMADA_APP.enCurso
        ? ESTADO_LLAMADA_APP.terminada
        : f.de_usuario_id === u.id
          ? ESTADO_LLAMADA_APP.colgada
          : ESTADO_LLAMADA_APP.rechazada;
    const cambio = await cambiarEstado(db, f.id, f.estado, final);
    const otro = elOtro(ctx, u.id);
    // C-LLAMADA-SUENA: colgó quien llamaba; el teléfono del otro deja de timbrar.
    if (final === ESTADO_LLAMADA_APP.colgada && cambio.meta.changes && otro) {
      const alConductor = rolEn(ctx, u.id) === 'comprador';
      await avisarLlamadaPerdida(
        c.env,
        db,
        { id: otro, app: alConductor ? 'repartidor' : 'cliente' },
        {
          id: f.id,
          quien: primerNombre(u.nombre),
          datos: (alConductor
            ? { tipo: 'flex', rutaId: ctx.rutaId ?? '', paradaId: ctx.paradaId ?? '' }
            : { tipo: 'flex_paquete', envioId: ctx.envioId }) as Record<string, string>,
        },
      );
    }
    return c.json({ estado: final.slice('app_'.length) });
  });
}

type FilaLlamada = {
  id: string;
  de_usuario_id: string;
  de_rol: 'comprador' | 'conductor';
  estado: string;
  vencida: number;
};

function ultimaLlamada(db: D1Database, ctx: Contexto) {
  return db
    .prepare(
      `SELECT id, de_usuario_id, de_rol, estado, (creado_en <= datetime('now', ?)) AS vencida
         FROM flex_llamadas WHERE envio_id = ? AND ruta_id = ?
        ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(`-${SEGUNDOS_TIMBRE} seconds`, ctx.envioId, ctx.rutaId ?? '')
    .first<FilaLlamada>();
}

async function llamadaDelPaquete(db: D1Database, ctx: Contexto, id: string) {
  const f = await db
    .prepare(
      `SELECT id, de_usuario_id, de_rol, estado, (creado_en <= datetime('now', ?)) AS vencida
         FROM flex_llamadas WHERE id = ? AND envio_id = ?`,
    )
    .bind(`-${SEGUNDOS_TIMBRE} seconds`, id, ctx.envioId)
    .first<FilaLlamada>();
  if (!f) throw new ErrorDatos('Esa llamada no existe.', undefined, 404);
  return f;
}

function estadoVisible(f: FilaLlamada) {
  return f.estado === ESTADO_LLAMADA_APP.llamando && Number(f.vencida) === 1
    ? ESTADO_LLAMADA_APP.sinRespuesta
    : f.estado;
}

const cambiarEstado = (db: D1Database, id: string, de: string, a: string) =>
  db
    .prepare('UPDATE flex_llamadas SET estado = ? WHERE id = ? AND estado = ?')
    .bind(a, id, de)
    .run();

/** El permiso de LiveKit para entrar a la sala de esta llamada (una sala por llamada). */
async function entrada(env: Env, ctx: Contexto, llamadaId: string, u: Cuenta) {
  const sala = `paquete-${ctx.envioId}-${llamadaId}`;
  const token = await permisoLivekit(env, {
    sala,
    identidad: rolEn(ctx, u.id),
    nombre: primerNombre(u.nombre),
  });
  return { url: String(env.LIVEKIT_URL), sala, token };
}

rutasDeContacto('/envios/:id', 'cliente', delComprador);
rutasDeContacto('/conductor/paradas/:id', 'repartidor', delConductor);

/**
 * Driver: lo que el conductor necesita saber de sus compradores mientras reparte, en UNA lectura
 * (la app lo consulta cada pocos segundos con la ruta activa): qué paradas tienen comprador con la
 * app (para mostrar «Mensaje» y «Llamar por la app»), cuántos mensajes nuevos y si le suena una
 * llamada. Sin números ni nombres que la parada no traiga ya.
 */
flexComprador.get('/conductor/contacto', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const { results: paradas } = await db
    .prepare(
      `SELECT rp.id AS parada, rp.envio_id AS envio, r.id AS ruta, m.pais,
              e.destinatario_usuario_id IS NOT NULL AS con_app, e.destinatario_usuario_id AS comprador
         FROM rutas_flex r JOIN ruta_paradas rp ON rp.ruta_id = r.id
         JOIN envios e ON e.id = rp.envio_id JOIN empresas m ON m.id = r.empresa_id
        WHERE r.conductor_id = ? AND r.estado IN (SELECT value FROM json_each(?))
          AND rp.estado IN ('pendiente', 'llegada')
        LIMIT 300`,
    )
    .bind(u.id, JSON.stringify(RUTAS_CON_CONTACTO))
    .all<{
      parada: string;
      envio: string;
      ruta: string;
      pais: string;
      con_app: number;
      comprador: string | null;
    }>();
  const conApp = paradas.filter((p) => Number(p.con_app) === 1);
  if (!conApp.length) return c.json({ paradas: {} });
  const envios = JSON.stringify(conApp.map((p) => p.envio));
  const rutas = JSON.stringify([...new Set(conApp.map((p) => p.ruta))]);
  const compradores = JSON.stringify([...new Set(conApp.map((p) => p.comprador))]);
  const [nuevos, sonando, bloqueados] = await Promise.all([
    db
      .prepare(
        `SELECT m.envio_id AS envio, COUNT(*) AS n FROM flex_mensajes m
          WHERE m.envio_id IN (SELECT value FROM json_each(?1)) AND m.ruta_id IN (SELECT value FROM json_each(?2))
            AND m.de_rol = 'comprador'
            AND m.id > COALESCE((SELECT v.hasta FROM flex_mensajes_vistos v WHERE v.envio_id = m.envio_id AND v.usuario_id = ?3), 0)
          GROUP BY m.envio_id`,
      )
      .bind(envios, rutas, u.id)
      .all<{ envio: string; n: number }>(),
    db
      .prepare(
        `SELECT id, envio_id AS envio FROM flex_llamadas
          WHERE envio_id IN (SELECT value FROM json_each(?1)) AND ruta_id IN (SELECT value FROM json_each(?2))
            AND de_rol = 'comprador' AND estado = ?3 AND creado_en > datetime('now', ?4)`,
      )
      .bind(envios, rutas, ESTADO_LLAMADA_APP.llamando, `-${SEGUNDOS_TIMBRE} seconds`)
      .all<{ id: string; envio: string }>(),
    // C-FLEX-MODERACION: los compradores de esta ruta con un bloqueo en cualquier sentido.
    db
      .prepare(
        `SELECT bloqueado_id AS otro FROM bloqueos_usuario
          WHERE usuario_id = ?1 AND bloqueado_id IN (SELECT value FROM json_each(?2))
         UNION SELECT usuario_id AS otro FROM bloqueos_usuario
          WHERE bloqueado_id = ?1 AND usuario_id IN (SELECT value FROM json_each(?2))`,
      )
      .bind(u.id, compradores)
      .all<{ otro: string }>(),
  ]);
  const conBloqueo = new Set(bloqueados.results.map((x) => x.otro));
  const porEnvio = new Map(nuevos.results.map((x) => [x.envio, Number(x.n)]));
  const llamando = new Map(sonando.results.map((x) => [x.envio, x.id]));
  const hayLivekit = livekitConfigurado(c.env);
  const paises = hayLivekit ? await paisesLlamadaApp(db) : [];
  const pruebas = c.env.SITIO_DE_PRUEBAS === 'si';
  const salida = conApp.map((p) => {
    const bloqueado = Boolean(p.comprador && conBloqueo.has(p.comprador));
    const disponible =
      !bloqueado && hayLivekit && (pruebas || paises.includes(p.pais.toUpperCase()));
    const sonandoId = llamando.get(p.envio);
    return [
      p.parada,
      {
        noLeidos: bloqueado ? 0 : (porEnvio.get(p.envio) ?? 0),
        llamada: disponible
          ? {
              disponible: true,
              entrante: sonandoId ? { id: sonandoId, de: 'cliente' as const } : null,
              telefonoOtro: null,
              numerosVisibles: false,
            }
          : sinLlamada(),
      },
    ] as const;
  });
  return c.json({ paradas: Object.fromEntries(salida) });
});
