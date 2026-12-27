import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { etiquetaLlamada } from '@tumbite/compartido';
import { avisarLlamadaPerdida, notificar } from '../notificaciones';
import { primerNombre } from '../operaciones';
import { type Variables, base, exigir } from '../sesion';
import { telefonoE164 } from '../sms';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-LLAMADA-APP (16 dic 2026, sí de Richard por Gerencia): la llamada por internet de app a app entre
 * el pasajero y el conductor de un viaje, como la «Llamada gratuita» de Uber [REA, ayuda pública de
 * Uber]: se toca «Llamar», suena en la app del otro y hablan por datos, sin que nadie vea el número de
 * nadie. Va por LiveKit Cloud: el servidor firma el permiso de cada llamada (una sala por llamada, solo
 * para el conductor y el pasajero de ese viaje y solo mientras el viaje está activo), y LiveKit lleva
 * el audio. Nadie más puede entrar: la sala no se adivina y el permiso dura minutos.
 *
 * Por país, desde Configuración («Llamada por la app»): encendida en Venezuela y en el sitio de
 * pruebas. Estados Unidos sigue con la llamada de número oculto (C-LLAMADA-SOLO-DONDE-HAY-VOZ).
 * Cada llamada queda en `llamadas_viaje` (estado `app_…`) y sale en la ficha del viaje.
 */
export const llamadaApp = new Hono<{ Bindings: Env; Variables: Variables }>();

/** La clave de Configuración con los países donde está encendida (lista separada por comas). */
export const CLAVE_LLAMADA_APP = 'llamada_app_paises';
/** Encendida al nacer: Venezuela (no tiene llamada de número oculto). */
export const PAISES_LLAMADA_APP_INICIAL: readonly string[] = ['VE'];
/**
 * C-LLAMADA-NUMERO (21 dic 2026, orden de Richard): los países donde, además de la llamada por la app,
 * el pasajero y el conductor ven el celular del otro y lo llaman con su línea (sirve sin internet).
 */
export const CLAVE_LLAMADA_NUMERO = 'llamada_numero_paises';
/** Encendida al nacer: Venezuela (internet móvil malo; los usuarios ya se pasaban el número por el chat). */
export const PAISES_LLAMADA_NUMERO_INICIAL: readonly string[] = ['VE'];
/** Lo que suena una llamada sin contestar antes de darse por perdida (como el timbre de Uber). */
export const SEGUNDOS_TIMBRE = 45;
/** Lo que dura el permiso para entrar a la sala (la llamada sigue después de entrar). */
const SEGUNDOS_PERMISO = 10 * 60;
const ESTADOS_LLAMADA = new Set(['asignado', 'conductor_llego', 'en_curso']);

/** Los estados de una llamada por la app, tal como quedan en `llamadas_viaje`. */
export const ESTADO_LLAMADA_APP = {
  llamando: 'app_llamando',
  enCurso: 'app_en_curso',
  rechazada: 'app_rechazada',
  colgada: 'app_colgada',
  sinRespuesta: 'app_sin_respuesta',
  terminada: 'app_terminada',
} as const;
/** C-LLAMADA-NUMERO: se abrió el marcador del teléfono con el número del otro. */
export const ESTADO_LLAMADA_NUMERO = 'numero_marcado';
/** C-LLAMAR-OPCIONES: se abrió el chat de WhatsApp con el número del otro. */
export const ESTADO_LLAMADA_WHATSAPP = 'whatsapp_abierto';
const FINALES: ReadonlySet<string> = new Set([
  ESTADO_LLAMADA_APP.rechazada,
  ESTADO_LLAMADA_APP.colgada,
  ESTADO_LLAMADA_APP.sinRespuesta,
  ESTADO_LLAMADA_APP.terminada,
]);

/** ¿Tiene el sitio la cuenta de LiveKit? (los tres secretos del panel). */
export function livekitConfigurado(env: Env) {
  return Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
}

/** Los países de una lista de Configuración (sin fila, los de nacimiento). */
async function paisesDeConfig(db: D1Database, clave: string, inicial: readonly string[]) {
  try {
    const f = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(clave)
      .first<{ valor: string }>();
    if (!f) return [...inicial];
    return f.valor
      .split(',')
      .map((p) => p.trim().toUpperCase())
      .filter((p) => /^[A-Z]{2}$/.test(p));
  } catch (e) {
    // Sin poder leer la configuración, no se ofrece la llamada (el chat del viaje sigue).
    console.error(`llamada: no se pudo leer la configuración ${clave}`, e);
    return [];
  }
}

/** Los países con la llamada por la app encendida (sin fila en Configuración, los de nacimiento). */
export function paisesLlamadaApp(db: D1Database): Promise<string[]> {
  return paisesDeConfig(db, CLAVE_LLAMADA_APP, PAISES_LLAMADA_APP_INICIAL);
}

/** C-LLAMADA-NUMERO: los países donde se ve el celular del otro (sin fila, Venezuela). */
export function paisesLlamadaNumero(db: D1Database): Promise<string[]> {
  return paisesDeConfig(db, CLAVE_LLAMADA_NUMERO, PAISES_LLAMADA_NUMERO_INICIAL);
}

/** C-LLAMADA-NUMERO: ¿en este viaje se ven los celulares? (viaje activo y país encendido). */
export async function numerosVisiblesEnViaje(
  env: Env,
  db: D1Database,
  pais: string | null,
  estado: string,
) {
  if (!ESTADOS_LLAMADA.has(estado)) return false;
  if (env.SITIO_DE_PRUEBAS === 'si') return true;
  return (await paisesLlamadaNumero(db)).includes(String(pais ?? '').toUpperCase());
}

/**
 * C-LLAMADA-NUMERO: el celular del otro del viaje (el pasajero que pidió, o el conductor), solo con
 * el viaje activo y el país encendido. Nunca a nadie más que a los dos del viaje.
 */
export async function telefonoDelOtro(
  env: Env,
  db: D1Database,
  v: { operacionId: string; pais: string | null; estado: string; yo: string },
): Promise<string | null> {
  if (!(await numerosVisiblesEnViaje(env, db, v.pais, v.estado))) return null;
  const f = await db
    .prepare(
      `SELECT o.cliente_id, o.conductor_id, uc.telefono AS tel_cliente, ur.telefono AS tel_conductor
         FROM operaciones o
         JOIN usuarios uc ON uc.id = o.cliente_id
         LEFT JOIN usuarios ur ON ur.id = o.conductor_id
        WHERE o.id = ?`,
    )
    .bind(v.operacionId)
    .first<{
      cliente_id: string;
      conductor_id: string | null;
      tel_cliente: string | null;
      tel_conductor: string | null;
    }>();
  if (!f || !f.conductor_id) return null;
  if (v.yo === f.cliente_id) return telefonoE164(f.tel_conductor, v.pais);
  if (v.yo === f.conductor_id) return telefonoE164(f.tel_cliente, v.pais);
  return null;
}

/** ¿Se ofrece «Llamar por la app» en este viaje? (país encendido o sitio de pruebas, viaje activo). */
export async function llamadaAppDisponible(
  env: Env,
  db: D1Database,
  pais: string | null,
  estado: string,
) {
  if (!livekitConfigurado(env) || !ESTADOS_LLAMADA.has(estado)) return false;
  if (env.SITIO_DE_PRUEBAS === 'si') return true;
  return (await paisesLlamadaApp(db)).includes(String(pais ?? '').toUpperCase());
}

type FilaLlamada = {
  id: string;
  de_usuario: string;
  de_rol: 'cliente' | 'conductor';
  estado: string;
  vencida: number;
};

/** La última llamada por la app de un viaje, con si ya pasó su timbre. */
async function ultimaLlamada(db: D1Database, operacionId: string) {
  return db
    .prepare(
      `SELECT id, de_usuario, de_rol, estado,
              (creado_en <= datetime('now', ?)) AS vencida
         FROM llamadas_viaje
        WHERE operacion_id = ? AND estado LIKE 'app\\_%' ESCAPE '\\'
        ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(`-${SEGUNDOS_TIMBRE} seconds`, operacionId)
    .first<FilaLlamada>();
}

/** El estado que se ve de una llamada: la que sonó sin contestar pasado el timbre, sin respuesta. */
function estadoVisible(f: FilaLlamada) {
  if (f.estado === ESTADO_LLAMADA_APP.llamando && Number(f.vencida) === 1)
    return ESTADO_LLAMADA_APP.sinRespuesta;
  return f.estado;
}

/**
 * Lo que la app necesita saber del viaje: si hay «Llamar por la app» y si le está sonando una
 * llamada del otro (la pantalla de llamada entrante). Solo lee.
 */
export async function llamadaAppDelViaje(
  env: Env,
  db: D1Database,
  v: { operacionId: string; pais: string | null; estado: string; yo: string },
): Promise<{
  disponible: boolean;
  entrante: { id: string; de: 'cliente' | 'conductor' } | null;
  /** C-LLAMADA-NUMERO: el celular del otro, para llamarlo con la línea del teléfono. */
  telefonoOtro: string | null;
  /** C-LLAMADA-NUMERO: en este viaje los dos ven el celular del otro (aunque el otro no tenga). */
  numerosVisibles: boolean;
}> {
  const telefonoOtro = await telefonoDelOtro(env, db, v).catch((e: unknown) => {
    console.error('llamada al número: no se pudo leer el celular', e);
    return null;
  });
  const numerosVisibles = await numerosVisiblesEnViaje(env, db, v.pais, v.estado);
  if (!(await llamadaAppDisponible(env, db, v.pais, v.estado)))
    return { disponible: false, entrante: null, telefonoOtro, numerosVisibles };
  const f = await ultimaLlamada(db, v.operacionId);
  const entrante =
    f && f.de_usuario !== v.yo && estadoVisible(f) === ESTADO_LLAMADA_APP.llamando
      ? { id: f.id, de: f.de_rol }
      : null;
  return { disponible: true, entrante, telefonoOtro, numerosVisibles };
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const textoBase64url = (s: string) => base64url(new TextEncoder().encode(s));

/**
 * El permiso de LiveKit para entrar a una sala: un JWT HS256 firmado con el secreto del proyecto
 * [DOC, «Tokens and grants» de LiveKit]. Solo micrófono: ni cámara, ni pantalla, ni datos.
 */
export async function permisoLivekit(
  env: Env,
  p: { sala: string; identidad: string; nombre: string; ahora?: number },
) {
  if (!env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) throw new Error('LiveKit sin configurar');
  const ahora = Math.floor((p.ahora ?? Date.now()) / 1000);
  const cabecera = textoBase64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const cuerpo = textoBase64url(
    JSON.stringify({
      iss: env.LIVEKIT_API_KEY,
      sub: p.identidad,
      name: p.nombre,
      nbf: ahora - 10,
      exp: ahora + SEGUNDOS_PERMISO,
      video: {
        room: p.sala,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
        canPublishSources: ['microphone'],
        canUpdateOwnMetadata: false,
      },
    }),
  );
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.LIVEKIT_API_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const firma = await crypto.subtle.sign(
    'HMAC',
    llave,
    new TextEncoder().encode(`${cabecera}.${cuerpo}`),
  );
  return `${cabecera}.${cuerpo}.${base64url(new Uint8Array(firma))}`;
}

type Viaje = {
  cliente_id: string;
  conductor_id: string | null;
  estado: string;
  pais: string | null;
  nombre_cliente: string | null;
  nombre_conductor: string | null;
};

/** El viaje, solo para su pasajero o su conductor (a los demás, «no existe»). */
async function viajeDeLaLlamada(c: { env: Env }, db: D1Database, id: string, yo: string) {
  const v = await db
    .prepare(
      `SELECT o.cliente_id, o.conductor_id, v.estado, z.pais,
              uc.nombre AS nombre_cliente, ur.nombre AS nombre_conductor
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         JOIN zonas z ON z.id = o.zona_id
         JOIN usuarios uc ON uc.id = o.cliente_id
         LEFT JOIN usuarios ur ON ur.id = o.conductor_id
        WHERE o.id = ?`,
    )
    .bind(id)
    .first<Viaje>();
  if (!v || (yo !== v.cliente_id && yo !== v.conductor_id))
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  if (!v.conductor_id || !(await llamadaAppDisponible(c.env, db, v.pais, v.estado)))
    throw new ErrorDatos(
      'La llamada por la app no está disponible en este viaje. Escríbele por el chat del viaje.',
      undefined,
      409,
    );
  return v as Viaje & { conductor_id: string };
}

/** Lo que recibe la app para entrar a la sala de una llamada. */
async function entrada(env: Env, llamadaId: string, operacionId: string, v: Viaje, yo: string) {
  const soyCliente = yo === v.cliente_id;
  const sala = `viaje-${operacionId}-${llamadaId}`;
  const token = await permisoLivekit(env, {
    sala,
    identidad: soyCliente ? 'pasajero' : 'conductor',
    nombre: primerNombre(soyCliente ? v.nombre_cliente : v.nombre_conductor),
  });
  return { url: String(env.LIVEKIT_URL), sala, token };
}

const cambiarEstado = (db: D1Database, id: string, de: string, a: string) =>
  db
    .prepare('UPDATE llamadas_viaje SET estado = ? WHERE id = ? AND estado = ?')
    .bind(a, id, de)
    .run();

/** «Llamar por la app»: abre la llamada y la hace sonar en la app del otro. */
llamadaApp.post('/viajes/:id/llamada-app', async (c) => {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const id = c.req.param('id');
  const v = await viajeDeLaLlamada(c, db, id, u.id);
  const soyCliente = u.id === v.cliente_id;
  const otro = soyCliente ? v.conductor_id : v.cliente_id;
  const previa = await ultimaLlamada(db, id);
  if (previa) {
    const visible = estadoVisible(previa);
    // La que sonó sin respuesta queda cerrada antes de abrir otra.
    if (visible === ESTADO_LLAMADA_APP.sinRespuesta && previa.estado !== visible)
      await cambiarEstado(db, previa.id, previa.estado, visible);
    // Si los dos tocan «Llamar» a la vez, el segundo contesta la del primero (una sola sala).
    if (visible === ESTADO_LLAMADA_APP.llamando && previa.de_usuario !== u.id) {
      await cambiarEstado(db, previa.id, ESTADO_LLAMADA_APP.llamando, ESTADO_LLAMADA_APP.enCurso);
      return c.json({
        llamada: {
          id: previa.id,
          estado: 'en_curso',
          ...(await entrada(c.env, previa.id, id, v, u.id)),
        },
      });
    }
    // La suya todavía sonando o ya en curso: vuelve a entrar a la misma.
    if (
      previa.de_usuario === u.id &&
      (visible === ESTADO_LLAMADA_APP.llamando || visible === ESTADO_LLAMADA_APP.enCurso)
    )
      return c.json({
        llamada: {
          id: previa.id,
          estado: visible === ESTADO_LLAMADA_APP.llamando ? 'llamando' : 'en_curso',
          ...(await entrada(c.env, previa.id, id, v, u.id)),
        },
      });
    if (visible === ESTADO_LLAMADA_APP.enCurso)
      return c.json({
        llamada: {
          id: previa.id,
          estado: 'en_curso',
          ...(await entrada(c.env, previa.id, id, v, u.id)),
        },
      });
  }
  const llamadaId = nuevoId();
  await db
    .prepare(
      'INSERT INTO llamadas_viaje (id, operacion_id, de_usuario, de_rol, estado, estado_viaje) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(
      llamadaId,
      id,
      u.id,
      soyCliente ? 'cliente' : 'conductor',
      ESTADO_LLAMADA_APP.llamando,
      v.estado,
    )
    .run();
  const quien = primerNombre(soyCliente ? v.nombre_cliente : v.nombre_conductor);
  const aviso = notificar(
    c.env,
    db,
    { id: otro, app: soyCliente ? 'repartidor' : 'cliente' },
    (i) => ({
      titulo:
        i === 'en'
          ? soyCliente
            ? `${quien}, your rider, is calling`
            : `${quien}, your driver, is calling`
          : soyCliente
            ? `${quien}, tu pasajero, te está llamando`
            : `${quien}, tu conductor, te está llamando`,
      cuerpo: i === 'en' ? 'Tap to answer in the app.' : 'Toca para contestar en la app.',
      datos: { tipo: 'viaje', viajeId: id, llamadaApp: llamadaId },
      canal: 'llamada',
      etiqueta: etiquetaLlamada(llamadaId),
      vigenciaSegundos: SEGUNDOS_TIMBRE,
    }),
  ).catch((e) => console.error('llamada por la app: aviso', id, e));
  if (c.env.ESPERAR_DESPUES) c.env.ESPERAR_DESPUES(aviso);
  else await aviso;
  return c.json({
    llamada: {
      id: llamadaId,
      estado: 'llamando',
      ...(await entrada(c.env, llamadaId, id, v, u.id)),
    },
  });
});

async function llamadaDelViaje(db: D1Database, operacionId: string, llamadaId: string) {
  const f = await db
    .prepare(
      `SELECT id, de_usuario, de_rol, estado, (creado_en <= datetime('now', ?)) AS vencida
         FROM llamadas_viaje WHERE id = ? AND operacion_id = ? AND estado LIKE 'app\\_%' ESCAPE '\\'`,
    )
    .bind(`-${SEGUNDOS_TIMBRE} seconds`, llamadaId, operacionId)
    .first<FilaLlamada>();
  if (!f) throw new ErrorDatos('Esa llamada no existe.', undefined, 404);
  return f;
}

/** El estado de la llamada, para la pantalla de quien llama (sin escribir nada). */
llamadaApp.get('/viajes/:id/llamada-app/:llamada', async (c) => {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const id = c.req.param('id');
  const v = await db
    .prepare('SELECT cliente_id, conductor_id FROM operaciones WHERE id = ?')
    .bind(id)
    .first<{ cliente_id: string; conductor_id: string | null }>();
  if (!v || (u.id !== v.cliente_id && u.id !== v.conductor_id))
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const f = await llamadaDelViaje(db, id, c.req.param('llamada'));
  return c.json({ estado: estadoVisible(f).slice('app_'.length) });
});

/** Contestar: solo quien recibe la llamada, mientras suena y con el viaje activo. */
llamadaApp.post('/viajes/:id/llamada-app/:llamada/contestar', async (c) => {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const id = c.req.param('id');
  const v = await viajeDeLaLlamada(c, db, id, u.id);
  const f = await llamadaDelViaje(db, id, c.req.param('llamada'));
  if (f.de_usuario === u.id) throw new ErrorDatos('Esa llamada no existe.', undefined, 404);
  const visible = estadoVisible(f);
  if (visible !== ESTADO_LLAMADA_APP.llamando && visible !== ESTADO_LLAMADA_APP.enCurso)
    throw new ErrorDatos(
      'Esa llamada ya terminó. Puedes llamar tú desde el viaje.',
      undefined,
      409,
    );
  if (visible === ESTADO_LLAMADA_APP.llamando)
    await cambiarEstado(db, f.id, ESTADO_LLAMADA_APP.llamando, ESTADO_LLAMADA_APP.enCurso);
  return c.json({
    llamada: { id: f.id, estado: 'en_curso', ...(await entrada(c.env, f.id, id, v, u.id)) },
  });
});

/** Colgar, rechazar o cancelar. Siempre se puede (también con el viaje ya terminado). */
llamadaApp.post('/viajes/:id/llamada-app/:llamada/terminar', async (c) => {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const id = c.req.param('id');
  const v = await db
    .prepare('SELECT cliente_id, conductor_id FROM operaciones WHERE id = ?')
    .bind(id)
    .first<{ cliente_id: string; conductor_id: string | null }>();
  if (!v || (u.id !== v.cliente_id && u.id !== v.conductor_id))
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const f = await llamadaDelViaje(db, id, c.req.param('llamada'));
  const visible = estadoVisible(f);
  if (FINALES.has(visible)) {
    if (visible !== f.estado) await cambiarEstado(db, f.id, f.estado, visible);
    return c.json({ estado: visible.slice('app_'.length) });
  }
  const final =
    visible === ESTADO_LLAMADA_APP.enCurso
      ? ESTADO_LLAMADA_APP.terminada
      : f.de_usuario === u.id
        ? ESTADO_LLAMADA_APP.colgada
        : ESTADO_LLAMADA_APP.rechazada;
  const cambio = await cambiarEstado(db, f.id, f.estado, final);
  const otro = u.id === v.cliente_id ? v.conductor_id : v.cliente_id;
  // C-LLAMADA-SUENA: colgó quien llamaba; el teléfono del otro deja de timbrar.
  if (final === ESTADO_LLAMADA_APP.colgada && cambio.meta.changes && otro)
    await avisarLlamadaPerdida(
      c.env,
      db,
      { id: otro, app: u.id === v.cliente_id ? 'repartidor' : 'cliente' },
      { id: f.id, quien: primerNombre(u.nombre), datos: { tipo: 'viaje', viajeId: id } },
    );
  return c.json({ estado: final.slice('app_'.length) });
});

/**
 * C-LLAMADA-NUMERO: el pasajero o el conductor tocó «Llamar a su número». La app abre el marcador del
 * teléfono primero (sirve sin internet) y avisa aquí después, si puede: queda en `llamadas_viaje`
 * como `numero_marcado` para saber cuántas veces se usa. Si la llamada contestó no lo sabe nadie: la
 * hace la línea del teléfono, no Divoox.
 */
llamadaApp.post('/viajes/:id/llamada-numero', async (c) => {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const id = c.req.param('id');
  const v = await db
    .prepare(
      `SELECT o.cliente_id, o.conductor_id, v.estado
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.id = ?`,
    )
    .bind(id)
    .first<{ cliente_id: string; conductor_id: string | null; estado: string }>();
  if (!v || (u.id !== v.cliente_id && u.id !== v.conductor_id))
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  // C-LLAMAR-OPCIONES: por la línea del teléfono (sin «via», las apps de antes) o por WhatsApp.
  const { via } = await leerCuerpo(c, z.object({ via: z.enum(['linea', 'whatsapp']).optional() }));
  // Un toque que llega tarde (viaje ya terminado) no se cuenta: el conteo es de viajes activos.
  if (!ESTADOS_LLAMADA.has(v.estado)) return c.json({ ok: false });
  await db
    .prepare(
      'INSERT INTO llamadas_viaje (id, operacion_id, de_usuario, de_rol, estado, estado_viaje) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(
      nuevoId(),
      id,
      u.id,
      u.id === v.cliente_id ? 'cliente' : 'conductor',
      via === 'whatsapp' ? ESTADO_LLAMADA_WHATSAPP : ESTADO_LLAMADA_NUMERO,
      v.estado,
    )
    .run();
  return c.json({ ok: true });
});

/** Configuración → «Llamada por la app»: en qué países está encendida y si la cuenta está puesta. */
llamadaApp.get('/admin/llamada-app', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [paises, paisesNumero, conCiudades, dia] = await Promise.all([
    paisesLlamadaApp(db),
    paisesLlamadaNumero(db),
    db
      .prepare('SELECT DISTINCT pais FROM zonas WHERE pais IS NOT NULL ORDER BY pais')
      .all<{ pais: string }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS llamadas,
                COALESCE(SUM(estado IN ('app_en_curso', 'app_terminada')), 0) AS contestadas,
                (SELECT COUNT(*) FROM llamadas_viaje
                  WHERE estado = '${ESTADO_LLAMADA_NUMERO}' AND creado_en > datetime('now', '-1 day')) AS alNumero,
                (SELECT COUNT(*) FROM llamadas_viaje
                  WHERE estado = '${ESTADO_LLAMADA_WHATSAPP}' AND creado_en > datetime('now', '-1 day')) AS alWhatsapp
           FROM llamadas_viaje
          WHERE estado LIKE 'app\\_%' ESCAPE '\\' AND creado_en > datetime('now', '-1 day')`,
      )
      .first<{ llamadas: number; contestadas: number; alNumero: number; alWhatsapp: number }>(),
  ]);
  return c.json({
    paises,
    // Los países donde Divoox tiene ciudades: las casillas de Configuración.
    paisesConCiudades: conCiudades.results.map((f) => f.pais),
    configurada: livekitConfigurado(c.env),
    llamadas24h: Number(dia?.llamadas ?? 0),
    contestadas24h: Number(dia?.contestadas ?? 0),
    // C-LLAMADA-NUMERO: dónde se ve el celular del otro y cuántas veces se tocó «Llamar a su número».
    paisesNumero,
    alNumero24h: Number(dia?.alNumero ?? 0),
    alWhatsapp24h: Number(dia?.alWhatsapp ?? 0),
  });
});

const listaPaises = z
  .array(
    z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/),
  )
  .max(60);

/** Guarda una lista de países de Configuración y deja la huella en la auditoría. */
async function guardarPaises(
  db: D1Database,
  adminId: string,
  clave: string,
  accion: string,
  antes: string[],
  nuevos: string[],
) {
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(clave, nuevos.join(',')),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        adminId,
        accion,
        `config:${clave}`,
        JSON.stringify({ paises: antes }),
        JSON.stringify({ paises: nuevos }),
      ),
  ]);
}

llamadaApp.put('/admin/llamada-app', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const cuerpo = await leerCuerpo(
    c,
    z
      .object({ paises: listaPaises.optional(), paisesNumero: listaPaises.optional() })
      .refine((b) => b.paises || b.paisesNumero, 'Falta la lista de países.'),
  );
  const respuesta: { paises: string[]; paisesNumero: string[] } = {
    paises: await paisesLlamadaApp(db),
    paisesNumero: await paisesLlamadaNumero(db),
  };
  if (cuerpo.paises) {
    const nuevos = [...new Set(cuerpo.paises)].sort();
    await guardarPaises(
      db,
      admin.id,
      CLAVE_LLAMADA_APP,
      'llamada_app.paises',
      respuesta.paises,
      nuevos,
    );
    respuesta.paises = nuevos;
  }
  if (cuerpo.paisesNumero) {
    // C-LLAMADA-NUMERO: dónde se ve el celular del otro durante el viaje.
    const nuevos = [...new Set(cuerpo.paisesNumero)].sort();
    await guardarPaises(
      db,
      admin.id,
      CLAVE_LLAMADA_NUMERO,
      'llamada_numero.paises',
      respuesta.paisesNumero,
      nuevos,
    );
    respuesta.paisesNumero = nuevos;
  }
  return c.json(respuesta);
});
