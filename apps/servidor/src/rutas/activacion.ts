import { Hono } from 'hono';
import { barraActivacion } from '../activacion';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { z } from 'zod';
import { accesoDe, alcanceObjetoSql } from '../accesoInterno';
import { type ClaveDoc, fichaKyc, lucesDeVarios } from '../kycSimple';
import { notificar } from '../notificaciones';
import { llegaSoloARevision } from './verificacionConductor';

/**
 * C-BARRA-ACTIVACION (23 nov 2026) — todos los países. La barra de activación de un conductor para el
 * panel (Verificaciones y su ficha): los pasos mínimos para recibir carreras, de quién depende cada uno
 * y la frase final, con el veredicto de la MISMA vista del reparto. Mirar no escribe.
 */
export const activacion = new Hono<{ Bindings: Env; Variables: Variables }>();

activacion.get('/admin/conductores/:id/activacion', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const persona = await db
    .prepare("SELECT 1 AS si FROM usuarios WHERE id = ? AND rol = 'repartidor'")
    .bind(id)
    .first<{ si: number }>();
  if (!persona) throw new ErrorDatos('No encontramos a ese conductor.', undefined, 404);
  // C-PERMISOS-FINOS: el alcance (su zona de trabajo) lo aplica el mapa de rutas (ficha del conductor).
  c.header('cache-control', 'private, no-store');
  return c.json(await barraActivacion(db, id, c.env));
});

// ───────────────────────── C-KYC-SIMPLE (28 nov 2026) ─────────────────────────

/** La ficha única del conductor: la luz y la lista de documentos, del mismo cálculo. Mirar no escribe. */
activacion.get('/admin/conductores/:id/kyc', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  await esConductor(db, id);
  c.header('cache-control', 'private, no-store');
  return c.json(await fichaKyc(db, id, c.env));
});

/** La luz de una página de las listas (Verificaciones y Repartidores), de una sola vez. */
activacion.get('/admin/conductores/luces', async (c) => {
  exigir(c, 'admin');
  const d = {
    ids: (c.req.query('ids') ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x.length > 0 && x.length <= 64)
      .slice(0, 50),
  };
  const db = base(c);
  // C-PERMISOS-FINOS: solo los conductores de su alcance (los demás no se calculan ni se dicen).
  const alc = alcanceObjetoSql(accesoDe(c), 'repartidor', 'u.id');
  const { results } = d.ids.length
    ? await db
        .prepare(
          `SELECT u.id FROM json_each(?) j JOIN usuarios u ON u.id = j.value
            WHERE u.rol = 'repartidor'${alc.sql}`,
        )
        .bind(JSON.stringify(d.ids), ...alc.valores)
        .all<{ id: string }>()
    : { results: [] };
  c.header('cache-control', 'private, no-store');
  return c.json({
    luces: await lucesDeVarios(
      db,
      results.map((r) => r.id),
      c.env,
    ),
  });
});

/**
 * La foto ya tomada que todavía no llegó a revisión (C-KYC-SIN-BOTON): el equipo la manda a revisión
 * con el mismo envío solo de siempre; después la aprueba con su fila.
 */
activacion.post('/admin/conductores/:id/kyc/enviar', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  await esConductor(db, id);
  const r = await llegaSoloARevision(db, id);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(admin.id, 'kyc.enviar_por_el_equipo', `conductor:${id}`, '{}', JSON.stringify(r))
    .run();
  return c.json({ ok: true, ...r });
});

const NOMBRE_PEDIDO: Record<ClaveDoc, { es: string; en: string }> = {
  cedula: { es: 'tu documento de identidad', en: 'your ID document' },
  cara: { es: 'tu foto de la cara', en: 'your face photo' },
  licencia: { es: 'tu licencia', en: 'your driver’s license' },
  seguro: { es: 'tu seguro', en: 'your insurance' },
  vehiculo: { es: 'los datos de tu vehículo', en: 'your vehicle details' },
  foto_frente: { es: 'la foto del frente de tu vehículo', en: 'the front photo of your vehicle' },
  foto_placa: { es: 'la foto de la placa', en: 'the license plate photo' },
  foto_interior: { es: 'la foto del interior', en: 'the interior photo' },
  registro: { es: 'el título o registro del vehículo', en: 'your vehicle registration' },
};
const PASOS_DE_PEDIDO: Partial<Record<ClaveDoc, string[]>> = {
  cedula: ['doc_frente', 'doc_reverso'],
  cara: ['cara'],
  licencia: ['licencia_frente', 'licencia_reverso'],
  seguro: ['seguro'],
};

/**
 * «Pedir de nuevo» (C-KYC-PEDIR-LLEGA): después de que el equipo rechaza la fila con su motivo, la
 * foto del asistente queda en «repetir» y al conductor le llega el aviso con qué repetir y por qué.
 */
activacion.post('/admin/conductores/:id/kyc/pedido', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      clave: z.enum([
        'cedula',
        'cara',
        'licencia',
        'seguro',
        'vehiculo',
        'foto_frente',
        'foto_placa',
        'foto_interior',
        'registro',
      ]),
      motivo: z.string().trim().min(3).max(200),
    }),
  );
  const db = base(c);
  const id = c.req.param('id');
  await esConductor(db, id);
  const pasos = PASOS_DE_PEDIDO[d.clave] ?? [];
  if (pasos.length)
    await db
      .prepare(
        `UPDATE verificacion_fotos SET estado = 'repetir', motivo = ? WHERE conductor_id = ?
          AND estado = 'vigente' AND paso IN (${pasos.map(() => '?').join(',')})`,
      )
      .bind(d.motivo, id, ...pasos)
      .run();
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(admin.id, 'kyc.pedir_de_nuevo', `conductor:${id}`, '{}', JSON.stringify(d))
    .run();
  const nombre = NOMBRE_PEDIDO[d.clave];
  await notificar(c.env, db, { id, app: 'repartidor' }, (i) =>
    i === 'en'
      ? {
          titulo: 'We need something again',
          cuerpo: `Please send ${nombre.en} again in Divoox Driver. Reason: ${d.motivo}`,
          datos: { tipo: 'papeles', documento: d.clave },
        }
      : {
          titulo: 'Necesitamos algo otra vez',
          cuerpo: `Envía de nuevo ${nombre.es} en Divoox Driver. Motivo: ${d.motivo}`,
          datos: { tipo: 'papeles', documento: d.clave },
        },
  ).catch((err: unknown) => console.error('kyc: aviso de pedir de nuevo', String(err)));
  return c.json({ ok: true });
});

async function esConductor(db: D1Database, id: string) {
  const persona = await db
    .prepare("SELECT 1 AS si FROM usuarios WHERE id = ? AND rol = 'repartidor'")
    .bind(id)
    .first<{ si: number }>();
  if (!persona) throw new ErrorDatos('No encontramos a ese conductor.', undefined, 404);
}
