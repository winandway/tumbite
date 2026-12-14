import { PERMISOS_DELEGABLES, permisoGerente } from '@tumbite/compartido';
import { ErrorDatos } from './validar';
import type { Operador, QuienOpera } from './gerentesOperaciones';
import { permisosDe, ponerPermisoGerente, tienePermisoGerente } from './permisosGerente';

/**
 * C-DELEGAR-GERENTE (13 dic 2026, Richard por Gerencia: «él con un toggle puede activar o quitar una
 * herramienta que él tenga») — todos los países. UN solo panel con accesos distintos:
 *
 * - El Gerente de Zona enciende o apaga a SUS gerentes de operaciones, una por una, solo las
 *   herramientas de `PERMISOS_DELEGABLES` que él mismo tiene encendidas. Nunca más de las suyas.
 * - Lo de dinero (ganancias, porcentajes, comisiones, liquidaciones) y el contacto de los registros
 *   no son delegables: solo los da Divoox.
 * - Divoox puede bloquear una herramienta para que ese gerente no la pase a su equipo: fila
 *   `bloqueo:<clave>` del gerente en `permisos_gerente` (activo = 1 es bloqueada). Lo que ya había
 *   dado sigue como está; Divoox lo apaga en su pantalla si hace falta.
 * - Crear cuentas de operaciones sigue siendo solo de Divoox.
 * - Cada cambio pasa por `ponerPermisoGerente` / la palanca de KYC: deja su fila en la bitácora con
 *   el usuario del gerente como autor.
 */
export const ERROR_NO_LA_TIENES = 'herramienta_no_la_tienes';
export const ERROR_BLOQUEADA = 'herramienta_bloqueada';

export const claveBloqueo = (clave: string) => `bloqueo:${clave}`;

export const esDelegable = (clave: string) => PERMISOS_DELEGABLES.some((p) => p.clave === clave);

function soloGerente(a: QuienOpera) {
  if (a.operador)
    throw new ErrorDatos(
      'Solo el Gerente de Zona maneja su equipo de operaciones.',
      undefined,
      403,
    );
}

/** Las herramientas que Divoox no deja pasar al equipo de ese gerente. */
export async function bloqueadasDe(db: D1Database, agenteId: string): Promise<Set<string>> {
  const { results } = await db
    .prepare(
      `SELECT permiso FROM permisos_gerente
        WHERE sujeto_tipo = 'gerente' AND sujeto_id = ? AND permiso LIKE 'bloqueo:%' AND activo = 1`,
    )
    .bind(agenteId)
    .all<{ permiso: string }>();
  return new Set(results.map((f) => f.permiso.slice('bloqueo:'.length)));
}

type FilaOperador = { id: string; nombre: string; estado: string; puede_kyc: number };

const comoOperador = (f: FilaOperador) => ({ id: f.id, puede_kyc: f.puede_kyc }) as Operador;

/** Lo que ve el Gerente de Zona: sus herramientas y, por persona de su equipo, cuáles tiene. */
export async function delegacionDe(db: D1Database, a: QuienOpera) {
  soloGerente(a);
  const [mias, bloqueadas, equipo] = await Promise.all([
    permisosDe(db, a),
    bloqueadasDe(db, a.id),
    db
      .prepare(
        `SELECT id, nombre, estado, puede_kyc FROM gerentes_operaciones
          WHERE agente_id = ? AND estado != 'quitado' ORDER BY nombre`,
      )
      .bind(a.id)
      .all<FilaOperador>(),
  ]);
  const herramientas = PERMISOS_DELEGABLES.map((p) => ({
    clave: p.clave,
    nombre: p.nombre,
    descripcion: p.descripcion,
    laTienes: mias[p.clave] === true,
    bloqueada: bloqueadas.has(p.clave),
  }));
  const personas = [];
  for (const o of equipo.results) {
    const suyos = await permisosDe(db, {
      id: a.id,
      puede_kyc: a.puede_kyc,
      operador: comoOperador(o),
    });
    personas.push({
      id: o.id,
      nombre: o.nombre,
      estado: o.estado,
      permisos: Object.fromEntries(
        PERMISOS_DELEGABLES.map((p) => [p.clave, suyos[p.clave] === true]),
      ),
    });
  }
  return { herramientas, equipo: personas };
}

/** El Gerente de Zona enciende o apaga UNA herramienta a UNA persona de su equipo. */
export async function delegarPermiso(
  db: D1Database,
  a: QuienOpera,
  operadorId: string,
  clave: string,
  activo: boolean,
) {
  soloGerente(a);
  const p = permisoGerente(clave);
  if (!p || !esDelegable(clave))
    throw new ErrorDatos('Esa herramienta solo la da Divoox.', 'permiso', 403);
  const op = await db
    .prepare(
      "SELECT id, nombre, estado, puede_kyc FROM gerentes_operaciones WHERE id = ? AND agente_id = ? AND estado != 'quitado'",
    )
    .bind(operadorId, a.id)
    .first<FilaOperador>();
  if (!op) throw new ErrorDatos('Esa persona no es de tu equipo.', undefined, 404);
  if (!a.usuario_id)
    throw new ErrorDatos(
      'Tu cuenta de gerente no está completa para dar herramientas. Escríbele a Divoox.',
      undefined,
      409,
    );
  // Apagar siempre se puede. Encender: solo lo que él tiene y Divoox no le bloqueó.
  if (activo) {
    const mia = await tienePermisoGerente(db, a, clave);
    if (!mia.activo)
      throw new ErrorDatos(
        'Solo puedes dar a tu equipo las herramientas que tú tienes encendidas.',
        'permiso',
        403,
        ERROR_NO_LA_TIENES,
      );
    if ((await bloqueadasDe(db, a.id)).has(clave))
      throw new ErrorDatos(
        'Divoox dejó esta herramienta solo para ti: no se puede pasar a tu equipo.',
        'permiso',
        403,
        ERROR_BLOQUEADA,
      );
  }
  await ponerPermisoGerente(db, a.usuario_id, {
    tipo: 'operaciones',
    id: op.id,
    permiso: clave,
    activo,
  });
  return { ok: true, operador: op.id, permiso: clave, activo };
}

/** Divoox bloquea (o vuelve a permitir) que un gerente pase una herramienta a su equipo. */
export async function ponerBloqueoDelegar(
  db: D1Database,
  actorId: string,
  d: { agenteId: string; permiso: string; bloqueado: boolean },
) {
  if (!esDelegable(d.permiso))
    throw new ErrorDatos('Esa herramienta no se puede pasar al equipo.', 'permiso', 422);
  const ag = await db
    .prepare('SELECT id, nombre FROM agentes WHERE id = ?')
    .bind(d.agenteId)
    .first<{ id: string; nombre: string }>();
  if (!ag) throw new ErrorDatos('Esa persona ya no tiene panel de gerencia.', undefined, 404);
  const antes = (await bloqueadasDe(db, ag.id)).has(d.permiso);
  await db.batch([
    db
      .prepare(
        `INSERT INTO permisos_gerente (sujeto_tipo, sujeto_id, permiso, activo, alcance, cambiado_por)
         VALUES ('gerente', ?1, ?2, ?3, 'zonas', ?4)
         ON CONFLICT(sujeto_tipo, sujeto_id, permiso) DO UPDATE SET
           activo = excluded.activo, cambiado_por = excluded.cambiado_por, cambiado_en = datetime('now')`,
      )
      .bind(ag.id, claveBloqueo(d.permiso), d.bloqueado ? 1 : 0, actorId),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        actorId,
        'gerente.permiso.bloqueo',
        `agente:${ag.id}`,
        JSON.stringify({ permiso: d.permiso, bloqueado: antes }),
        JSON.stringify({ permiso: d.permiso, bloqueado: d.bloqueado, nombre: ag.nombre }),
      ),
  ]);
  return { bloqueado: d.bloqueado };
}
