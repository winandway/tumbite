import { sesionPuente } from './puenteSesion';
import type { Context, MiddlewareHandler } from 'hono';
import type { Rol, Usuario } from '@tumbite/compartido';
import type { Env } from './env';
import { sha256 } from './cripto';
import { ErrorDatos } from './validar';
import { type AccesoEnSesion, accesoGuardado, esDueno, leerAccesoInterno } from './accesoInterno';
import { baseDeSesion, esMirada } from './celdas';

export const COOKIE_SESION = 'tumbite_sesion';
export const DIAS_SESION = 30;
/**
 * C-SESION-SE-RENUEVA (18 nov 2026): la sesión de clientes, conductores y restaurantes no vence
 * mientras se usa (como Uber o DiDi): cada uso la deja en `DIAS_SESION` días desde ese momento,
 * pero se escribe como mucho una vez al día por sesión (solo si le quedan menos de
 * `DIAS_RENUEVA_SI_QUEDAN` días). Tope de seguridad: `DIAS_TOPE_SESION` desde que se abrió (ver
 * abajo). Una sesión vencida hace menos de `DIAS_RESCATE_SESION` días se
 * acepta y se renueva: ningún camino cierra una sesión dejándola vencida (salir, cambio de clave,
 * suspensión, borrar la cuenta y la sesión única del conductor la BORRAN, y la cuenta inactiva no
 * entra), así que una fila vencida solo puede ser una sesión que nadie cerró. El equipo interno
 * (rol admin: superadmin, soporte, managers) NO se renueva: conserva sus 30 días fijos.
 */
export const DIAS_RENUEVA_SI_QUEDAN = 29;
/**
 * C-SESION-SOBREVIVE-ACTUALIZACION (21 dic 2026, Richard: «yo no puedo permanecer logueado»): como en
 * Uber y DoorDash, la sesión que se usa no tiene fecha de cierre (antes, 180 días desde que se abrió:
 * a los seis meses sacaba a todos). Queda un tope de seguridad de diez años. Quien no abre la app en
 * tres meses (30 días de vida + `DIAS_RESCATE_SESION`) vuelve a entrar. Lo demás no cambia: salir,
 * cambiar la clave, la suspensión y entrar en otro teléfono la cierran al instante.
 */
export const DIAS_TOPE_SESION = 3650;
export const DIAS_RESCATE_SESION = 60;

/**
 * C-PERMISOS-FINOS: una cuenta del equipo lleva sus permisos efectivos (calculados una vez por
 * sesión) y cuándo confirmó el segundo factor. El resto de las cuentas no lleva nada de esto.
 */
export type UsuarioSesion = Usuario & {
  interno?: AccesoEnSesion;
  segundoFactorEn?: string | null;
  /** La huella de la sesión (el token nunca se guarda): la usa el segundo factor. */
  sesionId?: string;
  /**
   * C-CUENTA-UNICA-RESTAURANTE: la persona dueña cuando la sesión actúa como uno de sus restaurantes
   * (cuenta de negocio) en el panel web. Sin valor, la sesión es de la persona misma.
   */
  persona?: { id: string; nombre: string; correo: string };
};
/**
 * `cierre`: C-SESION-OTRO-TELEFONO, por qué se cerró la sesión de la llave que llegó, si ya no existe
 * y el servidor la cerró sin que la persona saliera (p. ej. 'otro_telefono').
 */
export type Variables = { usuario: UsuarioSesion | null; cierre?: string };

/**
 * C-PERMISOS-FINOS: lo que una respuesta devuelve de la persona de la sesión, y nada más: los cinco
 * campos del esquema público (`esquemaUsuario`, lo que usan las apps y el panel). Nunca los permisos
 * calculados, el segundo factor ni la huella de la sesión de una cuenta del equipo (sus permisos van
 * por `GET /datos/admin/equipo/yo`).
 */
export function usuarioPublico(u: UsuarioSesion): Usuario {
  return { id: u.id, nombre: u.nombre, correo: u.correo, rol: u.rol, idioma: u.idioma };
}
export type Ctx = Context<{ Bindings: Env; Variables: Variables }>;

function leerToken(c: Context): string | null {
  const auth = c.req.header('authorization');
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim() || null;
  const cookie = c.req.header('cookie') ?? '';
  const m = cookie.match(new RegExp(`(?:^|; )${COOKIE_SESION}=([^;]+)`));
  return m?.[1] ?? null;
}

export function base(c: Ctx): D1Database {
  if (!c.env.DB)
    throw new ErrorDatos('La base de datos no está disponible en este momento.', undefined, 422);
  return c.env.DB;
}

/** La fila de una sesión que sirve: la persona, su papel y si toca renovarla. */
export type FilaSesion = Usuario & {
  permisos_json: string | null;
  segundo_factor_en: string | null;
  renovar: number | null;
  papel: string | null;
  actua_como: string | null;
  estado_papel: string | null;
};

/**
 * La lectura de la sesión (una consulta). C-PREGUNTA-CORTA: la pregunta corta la manda en el mismo lote
 * que su propia consulta, así toda la pregunta es una sola llamada a la base; las dos leen igual.
 */
export function consultaSesion(db: D1Database, sesionId: string): D1PreparedStatement {
  return db
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.rol, u.idioma, s.permisos_json, s.segundo_factor_en,
              s.papel, s.actua_como,
              (SELECT p.estado FROM usuario_papeles p
                WHERE p.usuario_id = u.id AND p.papel = COALESCE(s.papel, u.rol)) AS estado_papel,
              (s.expira_en < datetime('now', ?2)
                AND s.expira_en < datetime(s.creada_en, ?3)) AS renovar
         FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.id = ?1 AND u.activo = 1
         AND (s.expira_en > datetime('now')
              OR (u.rol != 'admin' AND s.expira_en > datetime('now', ?4)
                  AND datetime(s.creada_en, ?3) > datetime('now')))`,
    )
    .bind(
      sesionId,
      `+${DIAS_RENUEVA_SI_QUEDAN} days`,
      `+${DIAS_TOPE_SESION} days`,
      `-${DIAS_RESCATE_SESION} days`,
    );
}

/**
 * El papel con que actúa una sesión, o null si ya no sirve. C-CUENTA-UNICA-SUSPENSION: la sesión de un
 * papel suspendido (el conductor con papeles vencidos) ya no sirve; las de sus otros papeles siguen.
 * C-CUENTA-UNICA: la sesión abierta en la app de clientes ve a la persona como cliente aunque su papel
 * principal sea el de conductor (y al revés). Solo con el papel activo; si no, el de siempre.
 */
export function rolDeSesion(
  fila: Pick<FilaSesion, 'rol' | 'papel' | 'estado_papel'>,
): Usuario['rol'] | null {
  if (fila.estado_papel === 'suspendido') return null;
  if (
    fila.papel &&
    fila.papel !== fila.rol &&
    fila.rol !== 'admin' &&
    fila.estado_papel === 'activo'
  )
    return fila.papel as Usuario['rol'];
  return fila.rol;
}

/**
 * C-ESCUDO-BASE (plan V4, etapa 0): en una LECTURA, la persona de una sesión que no es del equipo interno
 * sale de esta memoria (15 s, por copia del servidor) en vez de leerse en la base en cada petición. Toda
 * escritura la vuelve a leer en la base (los permisos y el saldo se verifican al autorizar cada
 * operación) y borra la copia. Apagada en las pruebas, salvo en las del escudo.
 */
export const MS_SESION_EN_MEMORIA = 15_000;
const sesionesEnMemoria = new Map<string, { hasta: number; usuario: UsuarioSesion }>();
let sesionMemoriaForzada: boolean | null = null;
export function _forzarSesionEnMemoria(v: boolean | null) {
  sesionMemoriaForzada = v;
  sesionesEnMemoria.clear();
}
const sesionMemoriaEncendida = () =>
  sesionMemoriaForzada ??
  !(
    typeof process !== 'undefined' &&
    Boolean((process as { env?: Record<string, string> }).env?.VITEST)
  );

/** Carga la persona de la sesión (si hay). No bloquea: eso lo hace exigir(). */
export const cargarSesion: MiddlewareHandler<{ Bindings: Env; Variables: Variables }> = async (
  c,
  next,
) => {
  c.set('usuario', null);
  // C-KYC-ZONA: la petición que armó el puente del panel de la ciudad ya trae su sesión.
  const puente = sesionPuente(c.req.raw);
  if (puente) {
    c.set('usuario', puente);
    return next();
  }
  const token = leerToken(c);
  // C-BASE-POR-PAIS (fase 2): la sesión se lee en la base de SU celda (la de su token), aunque los
  // datos de la petición vengan de otra (la mirada del equipo).
  const db = baseDeSesion(c.env);
  // C-BASE-POR-PAIS (fase 2): la mirada a otra celda es solo del equipo interno y de los Gerentes de
  // una zona de esa celda. Cualquier otra petición que la pida (o sin sesión válida): 403, sin leer
  // ni escribir nada en la base que pidió. Vale IGUAL para la sesión que sale de la memoria
  // (C-ESCUDO-BASE): por eso las dos salidas pasan por aquí.
  // C-COMIDA-DEL-VISITANTE: leer el catálogo de otro estado no es una mirada (solo rutas de lectura).
  const seguir = async () => {
    if (esMirada(c.env) && !c.env.LECTURA_DEL_LUGAR) {
      const u = c.get('usuario');
      if (!u || !(await puedeMirar(c.env, u)))
        return c.json({ error: 'No tienes acceso a esa región.' }, 403);
      await reflejarEnCelda(c.env.DB, u);
    }
    await next();
  };
  if (token && db) {
    const sesionId = await sha256(token);
    const lectura = c.req.method === 'GET' || c.req.method === 'HEAD';
    if (sesionMemoriaEncendida()) {
      const guardada = sesionesEnMemoria.get(sesionId);
      if (lectura && guardada && guardada.hasta > Date.now()) {
        c.set('usuario', { ...guardada.usuario });
        return seguir();
      }
      if (!lectura) sesionesEnMemoria.delete(sesionId);
    }
    const fila = await consultaSesion(db, sesionId).first<FilaSesion>();
    // C-SESION-OTRO-TELEFONO: la llave ya no abre ninguna sesión. Si el servidor la cerró (el conductor
    // entró en otro teléfono), se dice el motivo en el 401 para que la app lo explique. Solo se lee
    // aquí, con una llave que ya no sirve: no cuesta nada a las peticiones normales.
    if (!fila) {
      // C-BASE-POR-PAIS: la sesión cerrada vive donde vivía la sesión (la base de su token).
      const cerrada = await db
        .prepare('SELECT motivo FROM sesiones_cerradas WHERE id = ?')
        .bind(sesionId)
        .first<{ motivo: string }>()
        .catch(() => null);
      if (cerrada) c.set('cierre', cerrada.motivo);
    }
    if (fila) {
      const {
        permisos_json,
        segundo_factor_en,
        renovar,
        papel,
        actua_como,
        estado_papel,
        ...usuario
      } = fila;
      // C-CUENTA-UNICA-SUSPENSION y C-CUENTA-UNICA: el papel con que actúa (rolDeSesion).
      const rol = rolDeSesion({ rol: usuario.rol, papel, estado_papel });
      if (!rol) return seguir();
      usuario.rol = rol;
      // C-SESION-SE-RENUEVA: una escritura al día como mucho (la condición se repite en el UPDATE
      // para que dos peticiones a la vez no escriban dos veces). El equipo interno no se renueva.
      if (renovar && usuario.rol !== 'admin') {
        const r = await db
          .prepare(
            `UPDATE sesiones SET expira_en = MIN(datetime('now', ?2), datetime(creada_en, ?3))
            WHERE id = ?1 AND expira_en < datetime('now', ?4) AND expira_en < datetime(creada_en, ?3)`,
          )
          .bind(
            sesionId,
            `+${DIAS_SESION} days`,
            `+${DIAS_TOPE_SESION} days`,
            `+${DIAS_RENUEVA_SI_QUEDAN} days`,
          )
          .run();
        // En la web la cookie también se alarga (en las apps el token va en la cabecera).
        if (r.meta.changes && !c.req.header('authorization'))
          c.header(
            'Set-Cookie',
            `${COOKIE_SESION}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DIAS_SESION * 86400}`,
          );
      }
      if (usuario.rol !== 'admin') {
        // C-CUENTA-UNICA-RESTAURANTE: en el panel web, el dueño actúa como uno de sus restaurantes
        // (cuenta de negocio aparte, con su ficha, su dinero y su equipo). Si el negocio ya no está
        // activo o ya no es suyo, la sesión sigue siendo de la persona.
        const negocio = actua_como
          ? await db
              .prepare(
                `SELECT n.id, n.nombre, n.correo, n.rol, n.idioma FROM duenos_negocio d
                 JOIN usuarios n ON n.id = d.negocio_id
                WHERE d.negocio_id = ? AND d.persona_id = ? AND n.activo = 1 AND n.rol = 'restaurante'`,
              )
              .bind(actua_como, usuario.id)
              .first<Usuario>()
          : null;
        const quien: UsuarioSesion = negocio
          ? {
              ...negocio,
              persona: { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo },
            }
          : usuario;
        c.set('usuario', quien);
        if (lectura && sesionMemoriaEncendida()) {
          if (sesionesEnMemoria.size >= 5_000) sesionesEnMemoria.clear();
          sesionesEnMemoria.set(sesionId, {
            hasta: Date.now() + MS_SESION_EN_MEMORIA,
            usuario: quien,
          });
        }
      } else {
        // C-PERMISOS-FINOS: el cálculo vive en la sesión; solo se rehace si falta o cambió algo.
        let interno = accesoGuardado(permisos_json);
        // Si cambió la lista de dueños del sitio (ADMIN_CORREOS), se recalcula (sin leer la base).
        if (interno && interno.dueno !== esDueno(c.env, usuario.correo)) interno = null;
        if (!interno) {
          interno = await leerAccesoInterno(db, c.env, usuario);
          if (interno.estado === 'activo')
            await db.batch([
              db
                .prepare('UPDATE sesiones SET permisos_json = ? WHERE id = ?')
                .bind(JSON.stringify(interno), sesionId),
              // La última entrada al panel, una vez por sesión (no por petición).
              db
                .prepare(
                  `INSERT INTO equipo_cuentas (usuario_id, ultima_entrada_en) VALUES (?, datetime('now'))
                 ON CONFLICT(usuario_id) DO UPDATE SET ultima_entrada_en = excluded.ultima_entrada_en`,
                )
                .bind(usuario.id),
            ]);
        }
        // Suspendida, retirada o vencida: la sesión no sirve (y se cierra).
        if (interno.estado !== 'activo')
          await db.prepare('DELETE FROM sesiones WHERE id = ?').bind(sesionId).run();
        else
          c.set('usuario', { ...usuario, interno, segundoFactorEn: segundo_factor_en, sesionId });
      }
    }
  }
  return seguir();
};

/** ¿Puede esta sesión mirar la celda de la petición? El equipo, siempre; un Gerente, la de sus zonas. */
async function puedeMirar(env: Env, u: UsuarioSesion): Promise<boolean> {
  if (u.rol === 'admin') return u.interno?.estado === 'activo';
  if (!env.DB) return false;
  const fila = await env.DB.prepare(
    `SELECT 1 AS si FROM gerentes_zona WHERE usuario_id = ? AND fin_en IS NULL LIMIT 1`,
  )
    .bind(u.persona?.id ?? u.id)
    .first<{ si: number }>()
    .catch(() => null);
  return Boolean(fila);
}

/**
 * La fila de la persona que mira, en la base que mira (una sola vez por proceso): lo que haga allí
 * (aprobar unos papeles, firmar un ticket) lleva su id con su llave foránea. Es un REFLEJO: sin clave
 * con la que entrar (`!reflejo`), y el directorio no lo anota (la cuenta sigue viviendo en su celda).
 */
const REFLEJADOS = new WeakMap<D1Database, Set<string>>();
export const CLAVE_REFLEJO = '!reflejo';
async function reflejarEnCelda(db: D1Database | undefined, u: UsuarioSesion): Promise<void> {
  if (!db) return;
  const ya = REFLEJADOS.get(db) ?? new Set<string>();
  REFLEJADOS.set(db, ya);
  const quien = u.persona ? { ...u.persona, rol: u.rol, idioma: u.idioma } : u;
  if (ya.has(quien.id)) return;
  await db
    .prepare(
      `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, idioma, clave_hash, activo)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
    )
    .bind(quien.id, quien.correo, quien.nombre, quien.rol, quien.idioma ?? 'es', CLAVE_REFLEJO)
    .run();
  ya.add(quien.id);
}

/** C-SESION-TERMINADA: el mensaje (y la marca) de una sesión que ya no sirve. */
export const SESION_TERMINADA = 'Tu sesión terminó. Vuelve a entrar.';

/**
 * C-REPARTIDOR-UN-TELEFONO + C-SESION-OTRO-TELEFONO (16 dic 2026): un conductor trabaja en UN solo
 * teléfono; al entrar en otro se cierran sus sesiones de conductor anteriores (la de cliente sigue).
 * Antes se borraban sin dejar rastro y el teléfono viejo quedaba en «Entrar» sin saber por qué; ahora
 * cada sesión cerrada deja su motivo 30 días, para avisarle y para medir cuántas veces pasa.
 */
export async function cerrarSesionesDeConductor(db: D1Database, usuarioId: string) {
  const deConductor = "usuario_id = ?1 AND (papel IS NULL OR papel = 'repartidor')";
  await db.batch([
    db
      .prepare(
        `INSERT OR REPLACE INTO sesiones_cerradas (id, motivo) SELECT id, 'otro_telefono' FROM sesiones WHERE ${deConductor}`,
      )
      .bind(usuarioId),
    db.prepare(`DELETE FROM sesiones WHERE ${deConductor}`).bind(usuarioId),
  ]);
}

export function exigir(c: Ctx, ...roles: Rol[]): UsuarioSesion {
  const u = c.get('usuario');
  if (!u) throw new ErrorDatos(SESION_TERMINADA, undefined, 401);
  if (roles.length && !roles.includes(u.rol))
    throw new ErrorDatos('Tu cuenta no tiene permiso para esto.', undefined, 403);
  return u;
}

export { leerToken };
