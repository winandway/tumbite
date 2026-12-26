import { Hono } from 'hono';
import { z } from 'zod';
import { mismoNombre, nombreDentroDe, zNombreCompleto } from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { limiteIntentos } from '../seguridad';
import { sinDirecciones } from '../correo';
import { notificar } from '../notificaciones';
import { correrRobotIdentidad } from '../robotIdentidad';

/**
 * C-CORREGIR-NOMBRE (26 dic 2026, Richard por Gerencia: «corríjalo en el código rapidito») — todos los
 * países y todo tipo de cuenta (cliente, conductor, comercio). Un conductor de El Vigía se registró con
 * una letra cambiada en el apellido; su documento decía otra cosa y el equipo no tenía cómo corregirlo
 * antes de aprobarlo (las apps de conductor y de cliente no tienen pantalla para cambiar el nombre).
 *
 * - `GET  /datos/admin/kyc/:id/nombre`: el nombre de ahora, lo que la comprobación automática leyó
 *   en su documento (y si cuadra) y los cambios anteriores. Mirar no escribe.
 * - `POST /datos/admin/kyc/:id/nombre`: lo corrige, con motivo obligatorio. Valida con la pieza
 *   única de nombres (`zNombreCompleto`), deja en `auditoria_admin` quién, el nombre de antes, el nuevo y
 *   el motivo, avisa a la persona sin palabras técnicas y vuelve a comprobar el cruce con el documento
 *   (en un conductor, además, el robot de identidad lo mira otra vez con el nombre nuevo).
 * - Permiso: el del equipo de verificaciones (`kyc.decidir`), con su alcance por ciudad. El Gerente de
 *   Zona entra por su puente (C-KYC-ZONA): solo conductores de su ciudad y solo con el permiso propio
 *   `kyc.corregir_nombre`, que nace cerrado (C-PALANCAS-GERENTE).
 * - Con la identidad ya aprobada, el nombre nuevo tiene que ser el que se leyó en su documento, sin
 *   palabras que el documento no traiga: así nadie le pone a un conductor aprobado el nombre de otra
 *   persona. Si está aprobado y no hay lectura del documento (lo aprobó una persona mirando la foto),
 *   solo lo corrige el equipo de Divoox, que tiene la foto delante; por el puente del Gerente, no.
 */
export const corregirNombreRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

export const ACCION_NOMBRE_CORREGIDO = 'nombre_corregido';
/** Cambios de nombre por cuenta y día desde el panel: una corrección no se hace diez veces. */
export const TOPE_CORRECCIONES_NOMBRE_DIA = 5;

const ROLES = "('cliente','repartidor','restaurante')";

type Persona = {
  id: string;
  nombre: string;
  correo: string;
  rol: string;
  idioma: string | null;
  leido: string | null;
  kyc: string | null;
};

async function personaDe(db: D1Database, id: string): Promise<Persona> {
  const u = await db
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.rol, u.idioma, d.nombre AS leido, k.estado AS kyc
         FROM usuarios u
         LEFT JOIN datos_documento d ON d.usuario_id = u.id
         LEFT JOIN kyc k ON k.usuario_id = u.id
        WHERE u.id = ? AND u.activo = 1 AND u.rol IN ${ROLES}`,
    )
    .bind(id)
    .first<Persona>();
  if (!u) throw new ErrorDatos('Esa cuenta no existe o está suspendida.', undefined, 404);
  return u;
}

/** Lo que leyó la comprobación automática en su documento y si el nombre de la cuenta cuadra con eso. */
const documentoDe = (u: Pick<Persona, 'leido'>, nombre: string) => {
  const leido = (u.leido ?? '').trim();
  return leido ? { leido, cuadra: mismoNombre(leido, nombre) } : null;
};

type FilaHistorial = {
  antes_json: string | null;
  despues_json: string | null;
  creado_en: string;
  quien: string | null;
};

/** El nombre y el motivo guardados en una fila de la bitácora (texto, o vacío si no se deja leer). */
const leerFila = (json: string | null): { nombre: string; motivo: string } => {
  try {
    const v = JSON.parse(json ?? '{}') as { nombre?: unknown; motivo?: unknown };
    return {
      nombre: typeof v.nombre === 'string' ? v.nombre : '',
      motivo: typeof v.motivo === 'string' ? v.motivo : '',
    };
  } catch {
    return { nombre: '', motivo: '' };
  }
};

async function historialDe(db: D1Database, id: string) {
  const { results } = await db
    .prepare(
      `SELECT a.antes_json, a.despues_json, a.creado_en, u.nombre AS quien
         FROM auditoria_admin a LEFT JOIN usuarios u ON u.id = a.actor_id
        WHERE a.objeto = ? AND a.accion = ? ORDER BY a.id DESC LIMIT 20`,
    )
    .bind(`usuario:${id}`, ACCION_NOMBRE_CORREGIDO)
    .all<FilaHistorial>();
  return results.map((f) => {
    const despues = leerFila(f.despues_json);
    return {
      antes: leerFila(f.antes_json).nombre,
      despues: despues.nombre,
      motivo: despues.motivo,
      quien: f.quien ?? '',
      cuando: f.creado_en,
    };
  });
}

corregirNombreRutas.get('/admin/kyc/:id/nombre', limiteIntentos(120, 60_000), async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const u = await personaDe(db, c.req.param('id'));
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    nombre: u.nombre,
    documento: documentoDe(u, u.nombre),
    historial: await historialDe(db, u.id),
  });
});

corregirNombreRutas.post('/admin/kyc/:id/nombre', limiteIntentos(20, 60_000), async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z
      .object({
        nombre: zNombreCompleto(admin.idioma === 'en' ? 'en' : 'es'),
        motivo: z.string().trim().min(3).max(200),
      })
      .strict(),
  );
  const db = base(c);
  const u = await personaDe(db, c.req.param('id'));
  if (u.nombre === d.nombre) throw new ErrorDatos('Esa cuenta ya tiene ese nombre.', 'nombre', 409);
  // La misma regla del perfil propio: las cuentas de nuestro equipo llevan «Soporte» en el nombre.
  if (u.correo.endsWith('@windoce.com') && !/soporte/i.test(d.nombre))
    throw new ErrorDatos(
      'Las cuentas de nuestro equipo deben llevar «Soporte» en el nombre.',
      'nombre',
    );
  // Un conductor ya aprobado solo puede quedar con el nombre de su documento.
  const leido = (u.leido ?? '').trim();
  if (u.kyc === 'aprobado' && leido && !nombreDentroDe(d.nombre, leido))
    throw new ErrorDatos(
      `Su identidad ya está aprobada: el nombre nuevo tiene que ser el de su documento (${leido}).`,
      'nombre',
      409,
    );
  // Aprobado sin lectura del documento: no hay contra qué comparar. Solo el equipo de Divoox.
  if (u.kyc === 'aprobado' && !leido && admin.interno?.origen?.startsWith('gerencia:'))
    throw new ErrorDatos(
      'Su identidad ya está aprobada: ese nombre lo corrige el equipo de Divoox.',
      'nombre',
      409,
    );
  const hoy = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE objeto = ? AND accion = ? AND creado_en >= datetime('now', '-1 day')",
    )
    .bind(`usuario:${u.id}`, ACCION_NOMBRE_CORREGIDO)
    .first<{ n: number }>();
  if (Number(hoy?.n ?? 0) >= TOPE_CORRECCIONES_NOMBRE_DIA)
    throw new ErrorDatos(
      'A esta cuenta ya se le corrigió el nombre varias veces hoy. Inténtalo mañana.',
      undefined,
      429,
    );
  // El cambio y su registro van juntos; la condición se repite por si otro lo cambió mientras tanto.
  const [cambio] = await db.batch([
    db
      .prepare('UPDATE usuarios SET nombre = ?1 WHERE id = ?2 AND nombre = ?3')
      .bind(d.nombre, u.id, u.nombre),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?1, ?2, ?3, ?4, ?5 WHERE changes() > 0`,
      )
      .bind(
        admin.id,
        ACCION_NOMBRE_CORREGIDO,
        `usuario:${u.id}`,
        JSON.stringify({ nombre: u.nombre }),
        // El motivo lo escribe una persona: nunca guarda una dirección de correo completa.
        JSON.stringify({ nombre: d.nombre, motivo: sinDirecciones(d.motivo) }),
      ),
  ]);
  if (!cambio?.meta.changes)
    throw new ErrorDatos(
      'Alguien cambió ese nombre hace un momento. Vuelve a abrir la ficha.',
      undefined,
      409,
    );
  // El aviso a la persona, en su idioma y sin palabras técnicas. Si no sale, el cambio ya quedó.
  let avisado = true;
  await notificar(c.env, db, u.id, (i) =>
    i === 'en'
      ? {
          titulo: 'We fixed your name',
          cuerpo: `Your name in Divoox is now ${d.nombre}. We fixed it because it had a mistake. If it is not right, write to us from Help.`,
          datos: { tipo: 'nombre_corregido' },
        }
      : {
          titulo: 'Corregimos tu nombre',
          cuerpo: `Tu nombre en Divoox ahora es ${d.nombre}. Lo corregimos porque tenía un error. Si no está bien, escríbenos desde Ayuda.`,
          datos: { tipo: 'nombre_corregido' },
        },
  ).catch((e: unknown) => {
    avisado = false;
    console.error('corregir nombre: el aviso a la persona no salió', e);
  });
  // «Volver a comprobar»: el cruce del nombre con el documento se calcula otra vez con el nombre nuevo
  // y, si es un conductor que espera su verificación, el robot de identidad lo mira de nuevo ahora.
  let robotAprobo = false;
  let comprobacionFallo = false;
  if (u.rol === 'repartidor' && u.kyc === 'pendiente')
    robotAprobo = await correrRobotIdentidad(c.env, db, { soloId: u.id, sinSegunda: true })
      .then((r) => r.aprobadas.includes(u.id))
      .catch((e: unknown) => {
        comprobacionFallo = true;
        console.error('corregir nombre: la comprobación automática no corrió', e);
        return false;
      });
  return c.json({
    ok: true,
    nombre: d.nombre,
    documento: documentoDe(u, d.nombre),
    avisado,
    robotAprobo,
    comprobacionFallo,
  });
});
