import { VERSION_AVISO_IA } from './avisoIaVersion';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { ACCION_CORRIGE_ROBOT, ROBOT_ID, consultaPagina, filaDeBandeja } from './rutas/kycBandeja';
import { crucesDePagina, decidirKyc } from './rutas/kyc';
import { enviarUno } from './whatsappFalta';
import { personaDe } from './rutas/whatsappFalta';

/**
 * C-ROBOT-IDENTIDAD (30 nov 2026, roadmap 0.5, orden de Richard por Gerencia) — todos los países.
 *
 * Un robot aprueba la identidad de un conductor SOLO cuando todo está en verde: la misma regla que el
 * botón «Aprobar en verde» de Verificaciones (C-VERIFICACION-UNICA): solo la identidad por decidir,
 * TODAS sus comprobaciones automáticas en verde y la cara igual a la del documento. Además, nada de lo
 * leído en su documento contradice lo que escribió (C-CRUCES-DOCUMENTO) y la persona no está marcada ni
 * bloqueada. Usa lo que ya está guardado: nunca llama a la IA.
 *
 * - Corre al instante (tras el envío de la identidad, cuando ya se guardó la comparación de la cara) y
 *   cada hora en el reloj.
 * - Interruptor y tope por hora en el panel (Verificaciones → Configuración). Nace APAGADO.
 * - Aprueba con su propia cuenta de sistema (rol del equipo, que nunca entra): la base exige que la
 *   identidad la apruebe alguien del equipo, y así queda su nombre en cada decisión y en la auditoría.
 * - Al aprobar: el mismo camino que una persona (`decidirKyc`: correo, edad, requisito y la activación
 *   con su regalo de arranque), más un aviso al celular y el WhatsApp de lo que le falta (si no quedó
 *   activo; si quedó activo, el de «Tu cuenta fue activada» ya sale de `decidirKyc`).
 * - Una muestra diaria de lo que aprobó, para que una persona la mire.
 */
export { ROBOT_ID };
export const ROBOT_NOMBRE = 'Robot de verificación';
const CLAVE_CONFIG = 'robot_identidad';

export type ConfigRobot = { activo: boolean; topeHora: number; muestraDia: number };
export const CONFIG_ROBOT_DEFECTO: ConfigRobot = { activo: false, topeHora: 20, muestraDia: 5 };
export const TOPE_HORA_MAXIMO = 200;

export async function leerConfigRobot(db: D1Database): Promise<ConfigRobot> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CONFIG)
    .first<{ valor: string }>();
  try {
    const o = JSON.parse(f?.valor ?? '{}') as Partial<ConfigRobot>;
    return {
      activo: o.activo === true,
      topeHora: Math.min(
        TOPE_HORA_MAXIMO,
        Math.max(1, Math.floor(Number(o.topeHora ?? CONFIG_ROBOT_DEFECTO.topeHora)) || 1),
      ),
      muestraDia: Math.min(
        50,
        Math.max(1, Math.floor(Number(o.muestraDia ?? CONFIG_ROBOT_DEFECTO.muestraDia)) || 1),
      ),
    };
  } catch {
    return { ...CONFIG_ROBOT_DEFECTO };
  }
}

export async function guardarConfigRobot(
  db: D1Database,
  autorId: string,
  c: ConfigRobot,
): Promise<ConfigRobot> {
  const antes = await leerConfigRobot(db);
  const despues: ConfigRobot = {
    activo: c.activo,
    topeHora: Math.min(TOPE_HORA_MAXIMO, Math.max(1, Math.floor(c.topeHora))),
    muestraDia: Math.min(50, Math.max(1, Math.floor(c.muestraDia))),
  };
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_CONFIG, JSON.stringify(despues)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        autorId,
        'robot_identidad.config',
        CLAVE_CONFIG,
        JSON.stringify(antes),
        JSON.stringify(despues),
      ),
  ]);
  return despues;
}

/** La cuenta de sistema del robot: del equipo, inactiva (nunca entra) y sin clave usable. */
export async function asegurarCuentaRobot(db: D1Database): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, activo, es_prueba)
       VALUES (?, 'robot.verificacion@divoox.invalid', ?, 'admin', '-', 0, 0)`,
    )
    .bind(ROBOT_ID, ROBOT_NOMBRE)
    .run();
}

/** Lo aprobado por el robot en la última hora (cuenta contra el tope). */
async function aprobadasUltimaHora(db: D1Database): Promise<number> {
  const f = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM kyc WHERE revisado_por = ? AND estado = 'aprobado' AND revisado_en > datetime('now', '-1 hour')",
    )
    .bind(ROBOT_ID)
    .first<{ n: number }>();
  return Number(f?.n ?? 0);
}

/**
 * «Marcado o bloqueado»: la cuenta desactivada, su correo o su celular en la lista de bloqueos del
 * equipo, un regalo suyo (como conductor o cliente) en revisión por sospecha, o sin el permiso de la
 * IA dado con el aviso de hoy (C-AVISO-IA-ROBOT). Nunca se aprueba solo.
 */
async function marcados(db: D1Database, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const marcas = ids.map(() => '?').join(',');
  const { results } = await db
    .prepare(
      `SELECT u.id FROM usuarios u
        WHERE u.id IN (${marcas})
          AND (u.activo != 1
               OR EXISTS (SELECT 1 FROM bloqueos_identidad b
                           WHERE (b.tipo = 'correo' AND b.valor = u.correo)
                              OR (b.tipo = 'telefono' AND b.valor = u.telefono)
                              OR b.usuario_origen = u.id)
               OR EXISTS (SELECT 1 FROM regalos_en_revision r WHERE r.conductor_id = u.id OR r.cliente_id = u.id)
               -- C-CORREGIR-AL-ROBOT: a quien el equipo le quitó una aprobación, lo mira una persona.
               OR EXISTS (SELECT 1 FROM auditoria_admin aa
                           WHERE aa.objeto = 'usuario:' || u.id AND aa.accion = '${ACCION_CORRIGE_ROBOT}')
               -- C-AVISO-IA-ROBOT: solo con el permiso dado con el aviso de HOY, que dice que una
               -- revisión automática puede aprobar sin una persona.
               OR NOT EXISTS (SELECT 1 FROM verificacion_permiso_ia p
                               WHERE p.conductor_id = u.id AND p.acepto = 1 AND p.texto_version LIKE ?))`,
    )
    .bind(...ids, `${VERSION_AVISO_IA}/%`)
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

export type ResultadoRobot = { aprobadas: string[]; revisadas: number; tope: boolean };

/**
 * Una vuelta del robot (al instante para una persona, o cada hora para todas las pendientes). Nunca
 * lanza: lo que falla con una persona se anota y sigue con la siguiente.
 */
export async function correrRobotIdentidad(
  env: Env,
  db: D1Database,
  o: { soloId?: string } = {},
): Promise<ResultadoRobot> {
  const cfg = await leerConfigRobot(db);
  if (!cfg.activo) return { aprobadas: [], revisadas: 0, tope: false };
  let quedan = cfg.topeHora - (await aprobadasUltimaHora(db));
  if (quedan <= 0) return { aprobadas: [], revisadas: 0, tope: true };
  const q = consultaPagina(
    {
      estado: 'por_revisar',
      tipo: 'conductores',
      zona: '',
      // Reales y de prueba: la cuenta de prueba pasa por el mismo camino (no gasta nada real).
      cuentas: 'todas',
      q: '',
      alcance: { sql: '', valores: [] },
      ...(o.soloId ? { soloId: o.soloId } : {}),
    },
    '',
  );
  const { results } = await db
    .prepare(q.sql)
    .bind(...q.valores)
    .all<Parameters<typeof filaDeBandeja>[0]>();
  const verdes = results
    .map((r) => filaDeBandeja(r, Number.POSITIVE_INFINITY))
    .filter((f) => f.enVerde);
  const ids = verdes.map((f) => f.id);
  const [cruces, conMarca] = await Promise.all([crucesDePagina(db, ids), marcados(db, ids)]);
  const aprobadas: string[] = [];
  let tope = false;
  if (verdes.length) await asegurarCuentaRobot(db);
  for (const f of verdes) {
    if ((cruces.get(f.id) ?? []).length || conMarca.has(f.id)) continue;
    if (quedan <= 0) {
      tope = true;
      break;
    }
    try {
      await decidirKyc(env, db, ROBOT_ID, f.id, { estado: 'aprobado', motivo: '' });
    } catch (e) {
      console.error('robot de identidad: no se pudo aprobar', f.id, String(e));
      continue;
    }
    quedan -= 1;
    aprobadas.push(f.id);
    await avisarAprobada(env, db, f.id).catch((e: unknown) =>
      console.error('robot de identidad: aviso', f.id, String(e)),
    );
  }
  return { aprobadas, revisadas: results.length, tope };
}

async function avisarAprobada(env: Env, db: D1Database, id: string) {
  await notificar(env, db, { id, app: 'repartidor' }, (i) => ({
    titulo: i === 'en' ? 'Your identity is verified' : 'Tu identidad quedó verificada',
    cuerpo:
      i === 'en'
        ? 'Open Divoox Driver to see what’s left to start getting trips.'
        : 'Abre Divoox Driver para ver qué te falta para empezar a recibir carreras.',
  }));
  // Si quedó activo, «Tu cuenta fue activada» ya salió por WhatsApp (decidirKyc). Si no, el de lo que
  // le falta, con todos los candados de siempre (consentimiento, plantilla aprobada, topes).
  const activo = await db
    .prepare('SELECT activacion_avisada_en AS en FROM repartidores WHERE usuario_id = ?')
    .bind(id)
    .first<{ en: string | null }>();
  if (!activo?.en) await enviarUno(env, db, await personaDe(db, id), { actorId: ROBOT_ID });
}

/**
 * La muestra del día para una persona del equipo: hasta `muestraDia` identidades que el robot aprobó en
 * las últimas 24 horas, elegidas por el día (la misma muestra todo el día). Solo lee.
 */
export async function muestraDelRobot(db: D1Database) {
  const cfg = await leerConfigRobot(db);
  const dia = new Date().toISOString().slice(0, 10);
  const [{ results }, total] = await Promise.all([
    db
      .prepare(
        `SELECT k.usuario_id AS id, u.nombre, k.revisado_en AS aprobada, z.nombre AS ciudad
           FROM kyc k JOIN usuarios u ON u.id = k.usuario_id
           LEFT JOIN repartidores d ON d.usuario_id = k.usuario_id
           LEFT JOIN zonas z ON z.id = d.zona_id
          WHERE k.revisado_por = ? AND k.estado = 'aprobado' AND k.revisado_en > datetime('now', '-1 day')
          ORDER BY substr(hex(k.usuario_id || ?), 1, 16) LIMIT ?`,
      )
      .bind(ROBOT_ID, dia, cfg.muestraDia)
      .all<{ id: string; nombre: string; aprobada: string; ciudad: string | null }>(),
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM kyc WHERE revisado_por = ? AND estado = 'aprobado' AND revisado_en > datetime('now', '-1 day')",
      )
      .bind(ROBOT_ID)
      .first<{ n: number }>(),
  ]);
  return {
    config: cfg,
    aprobadas24h: Number(total?.n ?? 0),
    aprobadasUltimaHora: await aprobadasUltimaHora(db),
    muestra: results,
  };
}
