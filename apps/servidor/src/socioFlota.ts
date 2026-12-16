import { telefonoCanonico } from '@tumbite/compartido';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { entrarAlUnicoGerente } from './equipoAutomatico';
import { grupoFlotaSql } from './flotaVerificaciones';
import { ErrorDatos } from './validar';

/**
 * C-SOCIO-FLOTA (16 dic 2026, orden escrita de Richard por Gerencia: «Lo que necesitamos para él urgente
 * es el código QR, para que ya todas las personas que él inscriba vayan apareciéndole a él en su
 * equipo… le vamos a dejar libre que registre todos los que él quiera… moto carga, moto, de todo») —
 * todos los países (arranca en Venezuela, El Vigía).
 *
 * El Socio de Flota tiene su código, su enlace /join/<código> y su QR (la MISMA tubería de los códigos
 * de invitación). Quien se registra con ese código:
 * - queda en SU flota (`flota_socio`), para siempre y sin tope de cantidad, sea cual sea su vehículo;
 * - Y sigue siendo del Gerente de Zona de su ciudad, igual que hoy (`entrarAlUnicoGerente`, por la
 *   ciudad). No se le quita nada al Gerente: es una excepción escrita al «la ciudad es el código», no
 *   una línea con jefe (`LINEAS_CON_JEFE_ACTIVAS` sigue apagada).
 * - No es un referido: no da premio de invitación.
 *
 * El socio solo MIRA su flota: no aprueba verificaciones, no saca a nadie y no ve a nadie que no venga
 * de su código. Su participación (el 3 %) y el crédito semanal son la Fase 2 y no están aquí.
 */

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** El código se escribe como sea: se compara en mayúsculas y sin espacios ni signos. */
export const normalizarCodigo = (escrito: string) =>
  escrito
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

function codigoNuevo(nombre: string) {
  const base = nombre
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 6);
  const azar = Array.from(
    crypto.getRandomValues(new Uint8Array(4)),
    (b) => LETRAS[b % LETRAS.length],
  ).join('');
  return `${base || 'FLOTA'}${azar}`;
}

export type SocioDeCodigo = {
  id: string;
  codigo: string;
  nombre: string;
  zonaId: string;
  ciudad: string | null;
  usuarioId: string | null;
};

/** El socio dueño de un código (activo), o null. */
export async function socioDeCodigo(
  db: D1Database,
  escrito: string,
): Promise<SocioDeCodigo | null> {
  const codigo = normalizarCodigo(escrito);
  if (codigo.length < 4) return null;
  const s = await db
    .prepare(
      `SELECT s.id, s.codigo, s.nombre, s.zona_id, s.usuario_id, z.nombre AS ciudad
         FROM socios_flota s LEFT JOIN zonas z ON z.id = s.zona_id
        WHERE s.codigo = ? AND s.activo = 1`,
    )
    .bind(codigo)
    .first<{
      id: string;
      codigo: string;
      nombre: string;
      zona_id: string;
      usuario_id: string | null;
      ciudad: string | null;
    }>();
  return s
    ? {
        id: s.id,
        codigo: s.codigo,
        nombre: s.nombre,
        zonaId: s.zona_id,
        ciudad: s.ciudad,
        usuarioId: s.usuario_id,
      }
    : null;
}

async function auditar(
  db: D1Database,
  actorId: string,
  accion: string,
  objeto: string,
  despues: unknown,
) {
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, ?, ?, ?)',
    )
    .bind(actorId, accion, objeto, JSON.stringify(despues))
    .run();
}

/** El superadmin crea un Socio de Flota (persona y ciudad): nace con su código único. */
export async function crearSocioFlota(
  db: D1Database,
  p: { nombre: string; zonaId: string; autorId: string },
) {
  const zona = await db.prepare('SELECT id FROM zonas WHERE id = ?').bind(p.zonaId).first();
  if (!zona) throw new ErrorDatos('Esa ciudad no existe.', 'zonaId', 422);
  for (let i = 0; i < 6; i++) {
    const codigo = codigoNuevo(p.nombre);
    // El código no puede chocar con el de un equipo ni con el código personal de alguien.
    const choca = await db
      .prepare(
        `SELECT 1 FROM equipos WHERE codigo = ?1
         UNION ALL SELECT 1 FROM codigos_referido WHERE codigo = ?1 LIMIT 1`,
      )
      .bind(codigo)
      .first();
    if (choca) continue;
    const id = nuevoId();
    const r = await db
      .prepare(
        'INSERT OR IGNORE INTO socios_flota (id, nombre, zona_id, codigo, creado_por) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(id, p.nombre.trim(), p.zonaId, codigo, p.autorId)
      .run();
    if (r.meta.changes) {
      await auditar(db, p.autorId, 'socio_flota.crear', `socio_flota:${id}`, {
        nombre: p.nombre.trim(),
        zonaId: p.zonaId,
        codigo,
      });
      return { id, codigo };
    }
  }
  throw new ErrorDatos('No pudimos crear el código. Intenta de nuevo.', undefined, 503);
}

/** Une la cuenta de Divoox del socio (por su correo o su celular) para que entre a «Mi flota». */
export async function unirCuentaSocio(
  db: D1Database,
  p: { id: string; cuenta: string; autorId: string },
) {
  const socio = await db
    .prepare('SELECT id FROM socios_flota WHERE id = ?')
    .bind(p.id)
    .first<{ id: string }>();
  if (!socio) throw new ErrorDatos('Ese Socio de Flota ya no existe.', undefined, 404);
  const tel = telefonoCanonico(p.cuenta);
  const u = await db
    .prepare(
      `SELECT id, nombre FROM usuarios
        WHERE rol <> 'admin' AND activo = 1
          AND (correo = ?1 COLLATE NOCASE OR (?2 <> '' AND telefono_canonico = ?2))
        LIMIT 1`,
    )
    .bind(p.cuenta.trim(), tel ?? '')
    .first<{ id: string; nombre: string }>();
  if (!u)
    throw new ErrorDatos(
      'No encontramos esa cuenta. Tiene que estar registrada en Divoox con ese correo o celular.',
      'cuenta',
      404,
    );
  await db
    .prepare('UPDATE socios_flota SET usuario_id = ? WHERE id = ?')
    .bind(u.id, socio.id)
    .run();
  await auditar(db, p.autorId, 'socio_flota.cuenta', `socio_flota:${socio.id}`, {
    usuarioId: u.id,
  });
  return { usuarioId: u.id, nombre: u.nombre };
}

/** Los socios con su ciudad, su cuenta y cuántos conductores trajeron. */
export async function listarSocios(db: D1Database, sitio: string) {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.nombre, s.codigo, s.zona_id, s.activo, s.creado_en, s.usuario_id,
         z.nombre AS ciudad, u.nombre AS cuenta,
         (SELECT COUNT(*) FROM flota_socio f WHERE f.socio_id = s.id) AS conductores
         FROM socios_flota s LEFT JOIN zonas z ON z.id = s.zona_id
         LEFT JOIN usuarios u ON u.id = s.usuario_id
        ORDER BY s.creado_en DESC LIMIT 200`,
    )
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    id: String(r.id),
    nombre: String(r.nombre),
    codigo: String(r.codigo),
    zonaId: String(r.zona_id),
    ciudad: String(r.ciudad ?? r.zona_id),
    activo: Number(r.activo) === 1,
    creadoEn: String(r.creado_en),
    cuenta: r.cuenta == null ? null : String(r.cuenta),
    conductores: Number(r.conductores),
    enlace: `${sitio}/join/${String(r.codigo)}`,
  }));
}

/**
 * Un conductor entra con el código de un socio: queda en su flota y, como siempre, con el Gerente de
 * Zona de su ciudad. La ciudad del socio es la suya mientras no tenga una ubicación real ni haya
 * elegido ciudad (como en las invitaciones de equipo).
 */
export async function entrarAFlota(
  env: Env | null,
  db: D1Database,
  usuarioId: string,
  socio: SocioDeCodigo,
) {
  if (socio.usuarioId === usuarioId)
    throw new ErrorDatos('No puedes usar tu propio código.', 'codigo', 409);
  const ya = await db
    .prepare('SELECT socio_id FROM flota_socio WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<{ socio_id: string }>();
  if (ya && ya.socio_id !== socio.id)
    throw new ErrorDatos('Ya estás en la flota de otro socio.', 'codigo', 409);
  await db.batch([
    db
      .prepare('UPDATE usuarios SET zona_id = ? WHERE id = ? AND zona_id IS NULL')
      .bind(socio.zonaId, usuarioId),
    db
      .prepare(
        `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)
         ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id
          WHERE repartidores.ubicacion_en IS NULL AND repartidores.ciudad_elegida_en IS NULL`,
      )
      .bind(usuarioId, socio.zonaId),
    db
      .prepare('INSERT OR IGNORE INTO flota_socio (usuario_id, socio_id) VALUES (?, ?)')
      .bind(usuarioId, socio.id),
  ]);
  // No se le quita nada al Gerente: entra a su equipo por la ciudad, igual que sin código.
  await entrarAlUnicoGerente(env, db, usuarioId).catch((e: unknown) =>
    console.error('socio de flota: equipo del Gerente', String(e)),
  );
  return socio;
}

export type EstadoEnFlota = 'registrado' | 'en_verificacion' | 'aprobado';

/** «Mi flota»: el socio de la sesión y SOLO los conductores que vinieron de su código. */
export async function miFlota(db: D1Database, usuarioId: string, sitio: string) {
  const socio = await db
    .prepare(
      `SELECT s.id, s.nombre, s.codigo, z.nombre AS ciudad FROM socios_flota s
         LEFT JOIN zonas z ON z.id = s.zona_id
        WHERE s.usuario_id = ? AND s.activo = 1 ORDER BY s.creado_en LIMIT 1`,
    )
    .bind(usuarioId)
    .first<{ id: string; nombre: string; codigo: string; ciudad: string | null }>();
  if (!socio) return null;
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, f.creado_en AS desde,
         COALESCE(d.conectado, 0) AS conectado,
         (SELECT ${grupoFlotaSql('v')} FROM vehiculos v WHERE v.conductor_id = u.id AND v.estado <> 'retirado'
            ORDER BY v.actualizado_en DESC LIMIT 1) AS vehiculo,
         EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = u.id AND h.estado = 'aprobada') AS aprobado,
         (EXISTS (SELECT 1 FROM kyc k WHERE k.usuario_id = u.id AND k.estado = 'pendiente')
           OR EXISTS (SELECT 1 FROM vehiculos v WHERE v.conductor_id = u.id AND v.estado = 'en_revision')) AS revisando
         FROM flota_socio f JOIN usuarios u ON u.id = f.usuario_id
         LEFT JOIN repartidores d ON d.usuario_id = u.id
        WHERE f.socio_id = ?
        ORDER BY f.creado_en DESC LIMIT 500`,
    )
    .bind(socio.id)
    .all<Record<string, unknown>>();
  const conductores = results.map((r) => {
    const estado: EstadoEnFlota =
      Number(r.aprobado) === 1
        ? 'aprobado'
        : Number(r.revisando) === 1
          ? 'en_verificacion'
          : 'registrado';
    return {
      id: String(r.id),
      nombre: String(r.nombre),
      desde: String(r.desde),
      vehiculo: r.vehiculo == null ? null : String(r.vehiculo),
      estado,
      conectado: Number(r.conectado) === 1,
    };
  });
  return {
    socio: {
      nombre: socio.nombre,
      codigo: socio.codigo,
      ciudad: socio.ciudad,
      enlace: `${sitio}/join/${socio.codigo}`,
    },
    resumen: {
      total: conductores.length,
      conectados: conductores.filter((c) => c.conectado).length,
      aprobados: conductores.filter((c) => c.estado === 'aprobado').length,
      enVerificacion: conductores.filter((c) => c.estado === 'en_verificacion').length,
    },
    conductores,
  };
}
