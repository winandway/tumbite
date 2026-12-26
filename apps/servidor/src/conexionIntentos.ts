import type { MiddlewareHandler } from 'hono';
import type { MotivoRechazoConexion } from '@tumbite/compartido';
import { baseDeSesion } from './celdas';
import { sha256 } from './cripto';
import { ZONA_REAL_SQL } from './cuentaPais';
import type { Env } from './env';
import { horaDeBase } from './historialConexion';
import { type Origen, origenDePeticion } from './rastro';
import { consultaSesion, leerToken, type Variables } from './sesion';

/**
 * C-CONEXION-INTENTOS (26 dic 2026, Richard por Gerencia) — todos los países. Los intentos de conectarse
 * de un conductor, en `conexion_intentos`:
 *  - `conectado`: lo escribe la base sola (disparador `conexion_intentos_conectado`, esquemaRastro.ts)
 *    cuando pasa de desconectado a conectado. Nunca por latido ni por reintento.
 *  - `rechazado`: lo escribe este archivo cuando el servidor le dice que no, con un motivo de la lista
 *    cerrada MOTIVOS_RECHAZO_CONEXION (compartido). Aquí vive la ÚNICA traducción de los errores internos
 *    a esos motivos.
 * Anotar nunca cambia ni tumba la respuesta de conectarse.
 */

export type Rechazo = { motivo: MotivoRechazoConexion; detalle: string };

/** El motivo exacto de un error que con su `campo` no alcanza. Va aparte: la app no lo recibe. */
const exactos = new WeakMap<object, Rechazo>();

/** Le pone a un error el motivo exacto del rechazo, sin cambiar lo que se le responde a la app. */
export function conMotivo<E extends object>(
  e: E,
  motivo: MotivoRechazoConexion,
  detalle: string,
): E {
  exactos.set(e, { motivo, detalle });
  return e;
}

/** `campo` del error (ErrorDatos) de cada puerta de conectarse → motivo. */
const POR_CAMPO = new Map<string, MotivoRechazoConexion>([
  ['ubicacion', 'ubicacion_vieja'],
  ['version', 'version_vieja'],
  ['bloque_flex', 'bloque_flex'],
  ['ciudad', 'zona_sin_servicio'],
  ['cara', 'cara'],
  ['documento', 'documento_pendiente'],
  ['foto_vehiculo', 'foto_vehiculo'],
  ['kyc', 'cuenta_sin_aprobar'],
  ['papeles', 'documento_pendiente'],
  ['terminos', 'terminos_sin_aceptar'],
  ['telefono', 'celular_sin_confirmar'],
  ['selfie', 'foto_de_control'],
  ['sin_restaurantes', 'sin_restaurantes'],
  ['servicioId', 'servicio_sin_aprobar'],
]);

/** Motivo del catálogo de servicios (`evaluarServicio`, `MotivoSinComida`) → motivo. */
const POR_SERVICIO = new Map<string, MotivoRechazoConexion>([
  ['proximamente', 'zona_sin_servicio'],
  ['en_pausa', 'zona_sin_servicio'],
  ['no_disponible_zona', 'zona_sin_servicio'],
  ['actualizar_app', 'version_vieja'],
  ['pendiente_aprobacion', 'servicio_sin_aprobar'],
  ['sin_habilitacion', 'servicio_sin_aprobar'],
  ['requisitos_faltantes', 'documento_pendiente'],
  ['vehiculo_incompatible', 'vehiculo_sin_aprobar'],
  ['bloqueado', 'cuenta_bloqueada'],
]);
export const motivoDeServicio = (motivo: string): MotivoRechazoConexion =>
  POR_SERVICIO.get(motivo) ?? 'otro';

/**
 * El rechazo de un servicio que no se puede activar. Si entre lo que le falta hay un requisito que YA tuvo
 * aprobado y se le venció, el motivo es `documento_vencido` y el detalle dice cuál.
 */
export function rechazoDeServicio(s: {
  motivo: string;
  requisitosVencidos?: string[] | undefined;
}): Rechazo {
  const vencido = s.motivo === 'requisitos_faltantes' ? s.requisitosVencidos?.[0] : undefined;
  return vencido
    ? { motivo: 'documento_vencido', detalle: `vencido_${vencido}` }
    : { motivo: motivoDeServicio(s.motivo), detalle: s.motivo };
}

/** Un código corto del servidor; cualquier otra cosa (un texto, un dato) no pasa. */
const codigoCorto = (x: unknown): string | null =>
  typeof x === 'string' && /^[A-Za-z][A-Za-z0-9_]{1,39}$/.test(x) ? x : null;

/** El motivo del «no», a partir del error que se le responde. Pura. */
export function motivoDelRechazo(e: unknown): Rechazo {
  const exacto = e && typeof e === 'object' ? exactos.get(e) : undefined;
  if (exacto) return exacto;
  const { campo, codigo, estado } = (e ?? {}) as Record<string, unknown>;
  const http = Number(estado);
  if (!(http >= 400 && http < 500))
    return { motivo: 'fallo_servidor', detalle: http >= 500 ? `http_${http}` : 'excepcion' };
  return {
    motivo: (typeof campo === 'string' && POR_CAMPO.get(campo)) || 'otro',
    detalle: codigoCorto(codigo) ?? codigoCorto(campo) ?? `http_${http}`,
  };
}

/** El mismo conductor con el mismo motivo no abre otra fila en este rato: suma `veces` en la suya. */
export const MINUTOS_MISMO_RECHAZO = 10;

const telefonoSql = (columna: 'plataforma' | 'version') =>
  `(SELECT x.${columna} FROM dispositivos x WHERE x.usuario_id = ?1 AND x.app = 'repartidor'
     ORDER BY x.visto_en DESC LIMIT 1)`;

/**
 * Anota un intento rechazado. Presupuesto: la primera vez, una fila (y sus dos índices); un reintento en
 * los diez minutos siguientes, una sola fila cambiada (`veces`, sin índice). Nunca lanza.
 */
export async function anotarIntentoRechazado(
  db: D1Database,
  conductorId: string,
  e: unknown,
  o?: Partial<Origen>,
): Promise<void> {
  try {
    const { motivo, detalle } = motivoDelRechazo(e);
    const suFila = `SELECT id FROM conexion_intentos
        WHERE conductor_id = ?1 AND evento = 'rechazado' AND motivo = ?2
          AND en > datetime('now', '-${MINUTOS_MISMO_RECHAZO} minutes')
        ORDER BY en DESC, id DESC LIMIT 1`;
    const otraVez = await db
      .prepare(
        `UPDATE conexion_intentos SET veces = veces + 1, detalle = ?3 WHERE id = (${suFila})`,
      )
      .bind(conductorId, motivo, detalle)
      .run();
    if (Number(otraVez.meta?.changes ?? 0) > 0) return;
    // La versión que manda la petición es la de ESTE intento; una app vieja que no la dice, la de su teléfono.
    await db
      .prepare(
        `INSERT INTO conexion_intentos (conductor_id, zona_id, evento, motivo, detalle, origen, plataforma, version)
         SELECT ?1,
           (SELECT ${ZONA_REAL_SQL} FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?1),
           'rechazado', ?2, ?3, 'servidor',
           COALESCE(?4, ${telefonoSql('plataforma')}), COALESCE(?5, ${telefonoSql('version')})
          WHERE NOT EXISTS (${suFila})`,
      )
      .bind(
        conductorId,
        motivo,
        detalle,
        o?.version ? (o.plataforma ?? null) : null,
        o?.version ?? null,
      )
      .run();
  } catch (fallo) {
    console.error('conexión: no se pudo anotar el rechazo', conductorId, String(fallo));
  }
}

const RUTA_CONECTAR = /^\/datos\/(repartidor\/conectar|conductor\/servicios\/[^/]+\/conexion)$/;

/**
 * Las compuertas de versión de toda la API (`versionMinimaApp`, `compuertaInstaladorViejo`) responden 426
 * ANTES de llegar a la ruta de conectarse, así que ella no puede anotarlo. Va delante de las dos. Solo
 * mira los 426 que no vienen de un error de la ruta (esos ya los anotó ella) y solo al pedir conectarse.
 */
export const anotarCorteDeVersion: MiddlewareHandler<{
  Bindings: Env;
  Variables: Variables;
}> = async (c, next) => {
  await next();
  if (c.res.status !== 426 || c.error) return;
  if (c.req.method !== 'POST' || !RUTA_CONECTAR.test(c.req.path)) return;
  try {
    const cuerpo = (await c.req.json()) as { conectado?: unknown } | null;
    const token = leerToken(c);
    const db = baseDeSesion(c.env);
    if (cuerpo?.conectado !== true || !token || !db || !c.env.DB) return;
    const u = await consultaSesion(db, await sha256(token)).first<{ id: string }>();
    if (!u) return;
    await anotarIntentoRechazado(
      c.env.DB,
      u.id,
      { estado: 426, campo: 'version', codigo: 'actualizar_app' },
      origenDePeticion(c.req),
    );
  } catch (fallo) {
    console.error('conexión: no se pudo anotar el corte de versión', String(fallo));
  }
};

/**
 * «¿Logró conectarse después de tal fecha?» La primera conexión de ese conductor desde `desde` (ISO o
 * como la guarda la base, siempre UTC), o null si no se ha conectado. Solo lee, por índice. Hay registro
 * desde que se publicó C-CONEXION-INTENTOS: antes de eso, null no quiere decir que no se conectó.
 */
export async function logroConectarseDesde(
  db: D1Database,
  conductorId: string,
  desde: string,
): Promise<{ en: string; plataforma: string | null; version: string | null } | null> {
  const f = await db
    .prepare(
      `SELECT en, plataforma, version FROM conexion_intentos
        WHERE conductor_id = ?1 AND evento = 'conectado' AND en >= ?2 ORDER BY en, id LIMIT 1`,
    )
    .bind(conductorId, horaDeBase(desde))
    .first<{ en: string; plataforma: string | null; version: string | null }>();
  return f ? { ...f, en: `${f.en.replace(' ', 'T')}Z` } : null;
}
