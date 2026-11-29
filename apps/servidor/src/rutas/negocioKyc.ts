import { Hono } from 'hono';
import { z } from 'zod';
import { enviarCorreo } from '../correo';
import type { Env } from '../env';
import {
  PIEZAS_NEGOCIO,
  fichaNegocio,
  fijarZonaNegocio,
  guardarDecisionPieza,
} from '../negocioVerificacion';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { decidirKyc } from './kyc';

/**
 * C-MERCHANT-POR-FOTO (29 nov 2026, Richard) — todos los países. La verificación de un negocio en
 * «Divoox Merchant» (Verificaciones), foto por foto:
 * - `GET /datos/admin/kyc/negocio/:id` → la ficha (zona, cada foto con su estado, los pasos).
 * - `PUT /datos/admin/kyc/negocio/:id/zona` `{ zonaId, motivo }` → la zona del negocio (obligatoria).
 * - `POST /datos/admin/kyc/negocio/:id/pieza` `{ pieza, decision, motivo }` → «Aprobar» o
 *   «Pedir de nuevo» una foto. Con la última foto aprobada y la zona puesta, la verificación queda
 *   aprobada en el mismo toque (la misma decisión de siempre, con sus avisos).
 */
export const negocioKyc = new Hono<{ Bindings: Env; Variables: Variables }>();

negocioKyc.get('/admin/kyc/negocio/:id', async (c) => {
  exigir(c, 'admin');
  c.header('cache-control', 'private, no-store');
  return c.json(await fichaNegocio(base(c), c.req.param('id')));
});

negocioKyc.put('/admin/kyc/negocio/:id/zona', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      zonaId: z.string().trim().min(2).max(40),
      motivo: z.string().trim().max(200).default(''),
    }),
  );
  const db = base(c);
  const id = c.req.param('id');
  await fijarZonaNegocio(db, admin.id, id, d.zonaId, d.motivo);
  return c.json(await cerrarSiListo(c.env, db, admin.id, id));
});

const NOMBRE_PIEZA = {
  doc_frente: { es: 'el frente de tu documento', en: 'the front of your ID' },
  doc_reverso: { es: 'el reverso de tu documento', en: 'the back of your ID' },
  selfie: { es: 'tu foto de la cara', en: 'your face photo' },
  local: { es: 'la foto de tu local', en: 'the photo of your store' },
} as const;

negocioKyc.post('/admin/kyc/negocio/:id/pieza', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      pieza: z.enum(PIEZAS_NEGOCIO),
      decision: z.enum(['aprobado', 'repetir']),
      motivo: z.string().trim().max(300).default(''),
    }),
  );
  if (d.decision === 'repetir' && d.motivo.length < 3)
    throw new ErrorDatos('Escribe el motivo: le llega al negocio para que lo corrija.', 'motivo');
  const db = base(c);
  const id = c.req.param('id');
  await guardarDecisionPieza(db, admin.id, id, d);
  if (d.decision === 'repetir') {
    const u = await db
      .prepare('SELECT nombre, correo, idioma FROM usuarios WHERE id = ?')
      .bind(id)
      .first<{ nombre: string; correo: string; idioma: string }>();
    if (u) {
      const en = u.idioma === 'en';
      const que = NOMBRE_PIEZA[d.pieza][en ? 'en' : 'es'];
      // El correo de un negocio le llega a su dueño (C-CUENTA-UNICA-RESTAURANTE).
      await enviarCorreo(c.env, {
        de: 'soporte',
        para: u.correo,
        asunto: en
          ? 'We need a new photo for your store'
          : 'Necesitamos una foto nueva de tu negocio',
        texto: en
          ? `Hi ${u.nombre},\n\nPlease send ${que} again in Divoox Merchant (Verification). Reason: ${d.motivo}`
          : `Hola, ${u.nombre}.\n\nEnvía de nuevo ${que} en Divoox Merchant (Verificación). Motivo: ${d.motivo}`,
      }).catch((e: unknown) => console.error('negocio: aviso de pedir de nuevo', String(e)));
    }
  }
  return c.json(await cerrarSiListo(c.env, db, admin.id, id));
});

/** Con todas las fotos aprobadas y la zona puesta, la verificación del negocio queda aprobada. */
async function cerrarSiListo(env: Env, db: D1Database, adminId: string, id: string) {
  const ficha = await fichaNegocio(db, id);
  if (!ficha.listo) return { ...ficha, aprobadoAhora: false };
  await decidirKyc(env, db, adminId, id, { estado: 'aprobado', motivo: '' });
  return { ...(await fichaNegocio(db, id)), aprobadoAhora: true };
}
