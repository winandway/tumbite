import { type Context, Hono } from 'hono';
import { z } from 'zod';
import {
  CARROCERIAS_CAMION,
  OTROS_PERMISOS_POR_CAMION,
  type PermisoDeCamion,
  type TipoPermisoCamion,
  esDia,
  fechaConAnio,
  motivoDeFoto,
} from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { DIAS_AVISO_VENCE } from '../kycAvisos';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { avisarA } from './avisos';
import { SQL_CIUDAD_CAMION } from './ciudad';
import { camionPropio, relojDe } from './comun';
import { MARCA_DE_SUBIDA, guardarArchivo, leerArchivo, servirArchivo } from './documentos';

/**
 * C-CAMIONES-ROTC (26 dic 2026, orden de Richard por Gerencia) — Venezuela. El ROTC y los otros permisos
 * del camión, SIEMPRE opcionales: sin ellos se registra, publica, cotiza y contrata igual. Los ve su
 * dueño y el equipo; el público solo lee «ROTC verificado» cuando el equipo lo aprobó y no ha vencido.
 *
 * Viven en su propia tabla (`camiones_permisos`) y no en `vehiculo_documentos`: aquella tiene una lista
 * cerrada de tipos (cambiarla obliga a rehacer la tabla en producción) y sus reglas deciden quién trabaja.
 * Entran a la misma cola «Documentos por revisar» (C-POR-REVISAR-UNA-COLA), y con ellos las fotos de su
 * aviso (tipo «foto», C-CAMIONES-GALERIA): se suben y se borran en `fotos.ts`, y se deciden aquí.
 */
export const papelesCamion = new Hono<{ Bindings: Env; Variables: Variables }>();

type Fila = {
  id: string;
  vehiculo_id: string;
  conductor_id: string;
  tipo: TipoPermisoCamion | 'foto';
  archivo: string;
  clave: string;
  vence_en: string | null;
  estado: PermisoDeCamion['estado'];
  motivo: string;
};

const hoyVe = () => relojDe('America/Caracas').hoy;

const FECHA = z.string().refine(esDia, 'Escribe la fecha completa.').nullable();
const leerFecha = (v: string | undefined) => {
  const r = FECHA.safeParse(v || null);
  if (!r.success) throw new ErrorDatos('Escribe la fecha completa.', 'vence', 422);
  return r.data;
};

/** Los permisos de los camiones de un conductor, para «Mi aviso». Lo más nuevo primero. */
export async function permisosDelConductor(db: D1Database, conductorId: string) {
  const { results } = await db
    .prepare(
      `SELECT id, vehiculo_id AS vehiculoId, tipo, estado, motivo, vence_en AS vence, archivo
         FROM camiones_permisos WHERE conductor_id = ? AND tipo != 'foto' ORDER BY creado_en DESC, rowid DESC LIMIT 100`,
    )
    .bind(conductorId)
    .all<PermisoDeCamion & { vehiculoId: string; archivo: string }>();
  const hoy = hoyVe();
  return results.map(({ archivo, ...p }) => ({
    ...p,
    pdf: archivo === 'application/pdf',
    vencido: Boolean(p.vence && p.vence < hoy),
  }));
}

papelesCamion.post('/conductor/camiones/permisos', limiteIntentos(30, 60_000), async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const vehiculoId = await camionPropio(db, String(c.req.query('vehiculo') ?? ''), u.id);
  const tipo = c.req.query('tipo');
  if (tipo !== 'rotc' && tipo !== 'otro')
    throw new ErrorDatos('Elige qué permiso estás subiendo.', 'tipo', 400);
  const id = c.req.query('subida') ?? nuevoId();
  if (!MARCA_DE_SUBIDA.test(id))
    throw new ErrorDatos('No pudimos recibir ese documento. Vuelve a elegirlo.', 'documento', 400);
  const vence = tipo === 'rotc' ? leerFecha(c.req.query('vence')) : null;
  const archivo = await leerArchivo(c);
  const clave = `camiones/${u.id}/permisos/${id}`;
  // La misma foto mandada otra vez (se cayó la red al contestar) no se repite ni se pisa.
  const estaba = await db
    .prepare('SELECT conductor_id FROM camiones_permisos WHERE id = ?')
    .bind(id)
    .first<{ conductor_id: string }>();
  if (estaba?.conductor_id === u.id) return c.json({ ok: true, id });
  if (estaba)
    throw new ErrorDatos('No pudimos recibir ese documento. Vuelve a elegirlo.', 'documento', 400);
  await guardarArchivo(archivo, clave);
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO camiones_permisos (id, vehiculo_id, conductor_id, tipo, archivo, clave, vence_en)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
        WHERE ?4 = 'rotc' OR (SELECT COUNT(*) FROM camiones_permisos WHERE vehiculo_id = ?2 AND tipo = 'otro') < ${OTROS_PERMISOS_POR_CAMION}`,
    )
    .bind(id, vehiculoId, u.id, tipo, archivo.tipo, clave, vence)
    .run();
  if (!Number(r.meta.changes)) {
    const mia = await db.prepare('SELECT 1 FROM camiones_permisos WHERE id = ?').bind(id).first();
    if (mia) return c.json({ ok: true, id });
    await archivo.bucket.delete(clave);
    throw new ErrorDatos('Ya subiste 5 permisos. Quita uno para agregar otro.', 'documento', 409);
  }
  // El ROTC nuevo deja sin efecto el que esperaba o el que se devolvió. El aprobado sigue hasta decidir este.
  if (tipo === 'rotc') await quitarRotc(c.env, db, vehiculoId, id, `'pendiente', 'rechazado'`);
  return c.json({ ok: true, id }, 201);
});

/** Borra los ROTC de ese camión que quedaron atrás, con su archivo. */
async function quitarRotc(env: Env, db: D1Database, vehiculo: string, menos: string, de: string) {
  const { results } = await db
    .prepare(
      `DELETE FROM camiones_permisos WHERE vehiculo_id = ?1 AND tipo = 'rotc' AND id != ?2 AND estado IN (${de})
          AND rowid < (SELECT rowid FROM camiones_permisos WHERE id = ?2) RETURNING clave`,
    )
    .bind(vehiculo, menos)
    .all<{ clave: string }>();
  if (results.length) await env.BUCKET?.delete(results.map((x) => x.clave));
}

const noEsta = () => new ErrorDatos('Ese documento ya no está disponible.', undefined, 404);

/** La fecha que escribe el conductor, mientras el equipo no lo haya decidido. */
papelesCamion.put('/conductor/camiones/permisos/:id', async (c) => {
  const u = exigir(c, 'repartidor');
  const { vence } = await leerCuerpo(c, z.object({ vence: FECHA }).strict());
  const r = await base(c)
    .prepare(
      `UPDATE camiones_permisos SET vence_en = ? WHERE id = ? AND conductor_id = ? AND tipo = 'rotc' AND estado = 'pendiente'`,
    )
    .bind(vence, c.req.param('id'), u.id)
    .run();
  if (!Number(r.meta.changes)) throw noEsta();
  return c.json({ ok: true });
});

papelesCamion.delete('/conductor/camiones/permisos/:id', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const p = await db
    .prepare(
      "SELECT clave FROM camiones_permisos WHERE id = ? AND conductor_id = ? AND tipo != 'foto'",
    )
    .bind(c.req.param('id'), u.id)
    .first<{ clave: string }>();
  if (p) {
    await c.env.BUCKET?.delete(p.clave);
    await db.prepare('DELETE FROM camiones_permisos WHERE id = ?').bind(c.req.param('id')).run();
  }
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- el equipo

/** Un permiso de ese vehículo. El alcance por zona lo pone la ruta (`/admin/vehiculos/:id`). */
async function permisoDe(c: Context<{ Bindings: Env; Variables: Variables }>): Promise<Fila> {
  const p = await base(c)
    .prepare('SELECT * FROM camiones_permisos WHERE id = ? AND vehiculo_id = ?')
    .bind(c.req.param('permiso') ?? '', c.req.param('id') ?? '')
    .first<Fila>();
  if (!p) throw noEsta();
  return p;
}

papelesCamion.get('/admin/vehiculos/:id/permisos-camion/:permiso/archivo', async (c) => {
  exigir(c, 'admin');
  const p = await permisoDe(c);
  return servirArchivo(c.env, { clave: p.clave, tipo: p.archivo, nombre: p.tipo });
});

/** Aprobar o devolver. El ROTC aprobado lleva su vencimiento: sin él no se sabría cuándo quitar la marca. */
papelesCamion.put('/admin/vehiculos/:id/permisos-camion/:permiso', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z
      .object({
        estado: z.enum(['aprobado', 'rechazado']),
        motivo: z.string().trim().max(200).default(''),
        vence: FECHA.default(null),
      })
      .strict(),
  );
  const p = await permisoDe(c);
  const aprueba = d.estado === 'aprobado';
  if (!aprueba && d.motivo.length < 3)
    throw new ErrorDatos('Escribe el motivo para que la persona sepa qué corregir.', 'motivo', 422);
  const vence = p.tipo === 'foto' ? null : (d.vence ?? p.vence_en);
  if (aprueba && p.tipo === 'rotc' && (!vence || vence < hoyVe()))
    throw new ErrorDatos('Escribe hasta cuándo vale, como dice el documento.', 'vence', 422);
  const r = await db.batch([
    db
      .prepare(
        `UPDATE camiones_permisos SET estado = ?1, motivo = ?2, vence_en = ?3, revisado_por = ?4, revisado_en = datetime('now')
          WHERE id = ?5 AND (estado != ?1 OR COALESCE(vence_en, '') != COALESCE(?3, ''))`,
      )
      .bind(d.estado, aprueba ? '' : d.motivo, vence, admin.id, p.id),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'camiones.permiso', ?, ?, ?)`,
      )
      .bind(
        admin.id,
        `vehiculo:${p.vehiculo_id}:${p.id}`,
        JSON.stringify({ tipo: p.tipo, estado: p.estado, vence: p.vence_en }),
        JSON.stringify({ estado: d.estado, motivo: d.motivo, vence }),
      ),
  ]);
  if (aprueba && p.tipo === 'rotc')
    await quitarRotc(c.env, db, p.vehiculo_id, p.id, `'pendiente', 'rechazado', 'aprobado'`);
  if (Number(r[0]?.meta.changes) > 0 && p.estado !== d.estado) await avisarle(c.env, db, p, d);
  return c.json({ ok: true, estado: d.estado });
});

/** Una foto aprobada no avisa: ya sale en su aviso. La que hay que cambiar sí, y el aviso abre esa foto. */
const avisarle = (
  env: Env,
  db: D1Database,
  p: Fila,
  d: { estado: 'aprobado' | 'rechazado'; motivo: string },
) => {
  if (p.tipo !== 'foto') return decirle(env, db, p, d);
  if (d.estado === 'aprobado') return;
  return avisarA(
    env,
    db,
    { id: p.conductor_id, app: 'repartidor' },
    {
      titulo: 'Cambia una foto de tu camión',
      cuerpo: `${motivoDeFoto(d.motivo, 'es')} Cámbiala en «Mi aviso». Tus demás fotos siguen igual.`,
    },
    {
      titulo: 'Change one of your truck photos',
      cuerpo: `${motivoDeFoto(d.motivo, 'en')} Change it in “My listing”. Your other photos stay as they are.`,
    },
    { tipo: 'camiones_aviso', foto: p.id },
  );
};

const decirle = (
  env: Env,
  db: D1Database,
  p: Fila,
  d: { estado: 'aprobado' | 'rechazado'; motivo: string },
) => {
  const que =
    p.tipo === 'rotc'
      ? { es: 'Tu ROTC', en: 'Your ROTC' }
      : { es: 'Tu permiso', en: 'Your permit' };
  return avisarA(
    env,
    db,
    { id: p.conductor_id, app: 'repartidor' },
    d.estado === 'aprobado'
      ? {
          titulo: `${que.es} quedó verificado`,
          cuerpo:
            p.tipo === 'rotc'
              ? 'Tu aviso en Camiones ya dice «ROTC verificado».'
              : 'Ya lo revisamos. Lo ves en «Mi aviso».',
        }
      : {
          titulo: `${que.es} necesita otra foto`,
          cuerpo: `${d.motivo} Puedes subirlo otra vez en «Mi aviso». Mientras tanto trabajas igual.`,
        },
    d.estado === 'aprobado'
      ? {
          titulo: `${que.en} is verified`,
          cuerpo:
            p.tipo === 'rotc'
              ? 'Your Trucks listing now says “ROTC verified”.'
              : 'We reviewed it. You can see it in “My listing”.',
        }
      : {
          titulo: `${que.en} needs another photo`,
          cuerpo: `${d.motivo} You can upload it again in “My listing”. You keep working meanwhile.`,
        },
    { tipo: 'camiones_aviso' },
  );
};

// ---------------------------------------------------------------- antes de vencer

/** Las que no son una pickup: a una pickup se le ofrece, pero no se le recuerda. */
const CON_AVISO = CARROCERIAS_CAMION.filter((x) => !x.startsWith('pickup'))
  .map((x) => `'${x}'`)
  .join(', ');

/**
 * El ROTC aprobado avisa 30 y 7 días antes de vencer, una vez por plazo, con el mismo registro de los
 * demás papeles (`avisos_vencimiento`). De día en su ciudad, y no si ya subió uno nuevo.
 */
export async function avisarRotcPorVencer(env: Env, db: D1Database, ahora: Date): Promise<number> {
  const [lejos, cerca] = DIAS_AVISO_VENCE;
  const { results } = await db
    .prepare(
      `SELECT p.id, p.conductor_id, p.vence_en AS vence, z.zona_horaria AS zona,
              CASE WHEN p.vence_en <= date(?1, '+${cerca} days') THEN ${cerca} ELSE ${lejos} END AS dias
         FROM camiones_permisos p
         JOIN vehiculos v ON v.id = p.vehiculo_id AND v.estado = 'aprobado' AND v.carroceria IN (${CON_AVISO})
         JOIN usuarios u ON u.id = p.conductor_id AND u.activo = 1
         JOIN repartidores d ON d.usuario_id = p.conductor_id
         JOIN zonas z ON z.id = ${SQL_CIUDAD_CAMION}
        WHERE p.tipo = 'rotc' AND p.estado = 'aprobado'
          AND p.vence_en > date(?1) AND p.vence_en <= date(?1, '+${lejos} days')
          AND NOT EXISTS (SELECT 1 FROM camiones_permisos n WHERE n.vehiculo_id = p.vehiculo_id AND n.tipo = 'rotc' AND n.estado = 'pendiente')
          AND NOT EXISTS (SELECT 1 FROM avisos_vencimiento a WHERE a.documento_id = p.id
                AND a.dias = CASE WHEN p.vence_en <= date(?1, '+${cerca} days') THEN ${cerca} ELSE ${lejos} END)
        LIMIT 50`,
    )
    .bind(relojDe('America/Caracas', ahora).hoy)
    .all<{ id: string; conductor_id: string; vence: string; zona: string; dias: number }>();
  let enviados = 0;
  for (const p of results) {
    const { hora } = relojDe(p.zona, ahora);
    if (hora < 8 || hora >= 20) continue;
    const aparto = await db
      .prepare(
        'INSERT OR IGNORE INTO avisos_vencimiento (documento_id, dias, conductor_id) VALUES (?, ?, ?)',
      )
      .bind(p.id, p.dias, p.conductor_id)
      .run();
    if (!Number(aparto.meta.changes)) continue;
    await avisarA(
      env,
      db,
      { id: p.conductor_id, app: 'repartidor' },
      {
        titulo: 'Tu ROTC vence pronto',
        cuerpo: `Vence el ${fechaConAnio(p.vence, 'es')}. Cuando lo renueves, súbelo en «Mi aviso» para que tu ficha siga diciendo «ROTC verificado».`,
      },
      {
        titulo: 'Your ROTC expires soon',
        cuerpo: `It expires on ${fechaConAnio(p.vence, 'en')}. Once you renew it, upload it in “My listing” so your listing keeps saying “ROTC verified”.`,
      },
      { tipo: 'camiones_aviso' },
    );
    enviados += 1;
  }
  return enviados;
}
