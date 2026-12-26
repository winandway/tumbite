import { Hono } from 'hono';
import { z } from 'zod';
import { RUTA_RECIBO_SALDO } from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { guardarFoto } from '../fotoLimpia';
import { pdfReciboSaldo } from '../reciboSaldoPdf';
import {
  anularFiado,
  anularPagoFiado,
  claveCapturaFiado,
  deudoresFiado,
  fiadoDeConductor,
  leerRecibo,
  pasarCargaAFiado,
  registrarPagoFiado,
} from '../saldoFiado';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';

/**
 * C-FIADO-RECIBO (26 dic 2026, Richard, caso C-6) — todos los países. Las rutas del fiado del saldo de
 * conductores y de los recibos. Solo el equipo con permiso de dinero (`rutasAdmin.ts`); el Gerente de
 * Zona no registra ni ve nada de esto. Lo único abierto es el recibo por su enlace secreto, con lo
 * mínimo. La lógica vive en `saldoFiado.ts`.
 */
export const saldoFiado = new Hono<{ Bindings: Env; Variables: Variables }>();

const archivoCaptura = z.string().regex(/^[\w-]{8,64}$/);
const clave = z.string().trim().min(8).max(80);
const motivo = z.object({ motivo: z.string().trim().min(5).max(200) });

const sitioDe = (c: { env: Env; req: { url: string } }) =>
  (c.env.SITIO_URL ?? new URL(c.req.url).origin).replace(/\/$/, '');

/** El enlace público de un recibo (el mismo siempre: la llave se guarda con el recibo). */
const enlaces = (c: { env: Env; req: { url: string } }, llave: string) => ({
  url: `${sitioDe(c)}/es${RUTA_RECIBO_SALDO}${llave}`,
  urlEn: `${sitioDe(c)}${RUTA_RECIBO_SALDO}${llave}`,
  pdf: `${sitioDe(c)}/datos/publico/recibo-saldo/${llave}/pdf`,
});

saldoFiado.get('/admin/conductores-ciudad/fiados', async (c) => {
  exigir(c, 'admin');
  return c.json({ deudores: await deudoresFiado(base(c), c.req.query('zona') || null) });
});

saldoFiado.get('/admin/conductores-ciudad/:id/fiado', async (c) => {
  exigir(c, 'admin');
  return c.json(await fiadoDeConductor(base(c), c.req.param('id')));
});

/** La captura del pago: obligatoria y siempre privada (solo el equipo la ve). */
saldoFiado.post(
  '/admin/conductores-ciudad/:id/fiado/captura',
  limiteIntentos(20, 60_000),
  async (c) => {
    exigir(c, 'admin');
    const id = c.req.param('id');
    const u = await base(c)
      .prepare(`SELECT 1 AS si FROM usuarios WHERE id = ? AND rol = 'repartidor'`)
      .bind(id)
      .first();
    if (!u) throw new ErrorDatos('No encontramos a ese conductor.', undefined, 404);
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.byteLength === 0) throw new ErrorDatos('No llegó ninguna foto.', 'foto', 400);
    if (bytes.byteLength > MAX_FOTO_BYTES)
      throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
    const tipo = tipoReal(bytes);
    if (!tipo) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
    if (!c.env.BUCKET)
      throw new ErrorDatos(
        'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
        undefined,
        503,
      );
    const archivo = nuevoId();
    await guardarFoto(c.env.BUCKET, claveCapturaFiado(id, archivo), bytes, tipo, {
      cacheControl: 'private, no-store',
    });
    return c.json({ captura: archivo }, 201);
  },
);

saldoFiado.get('/admin/conductores-ciudad/:id/fiado/captura/:archivo', async (c) => {
  exigir(c, 'admin');
  const archivo = c.req.param('archivo');
  if (!archivoCaptura.safeParse(archivo).success || !c.env.BUCKET)
    throw new ErrorDatos('No encontramos esa captura.', undefined, 404);
  const o = await c.env.BUCKET.get(claveCapturaFiado(c.req.param('id'), archivo));
  if (!o) throw new ErrorDatos('No encontramos esa captura.', undefined, 404);
  return new Response(o.body, {
    headers: {
      'content-type': o.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});

saldoFiado.post('/admin/conductores-ciudad/:id/fiado/pagos', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      monto: z.number().int().min(1),
      captura: archivoCaptura,
      referencia: z.string().trim().max(60).default(''),
      clave,
      confirmarReferencia: z.boolean().default(false),
    }),
  );
  const id = c.req.param('id');
  // La captura tiene que ser una que se subió para ESTA persona.
  if (!c.env.BUCKET || !(await c.env.BUCKET.head(claveCapturaFiado(id, d.captura))))
    throw new ErrorDatos('No encontramos la captura del pago. Vuelve a subirla.', 'captura', 422);
  const hecho = await registrarPagoFiado(c.env, base(c), {
    conductorId: id,
    monto: d.monto,
    captura: d.captura,
    referencia: d.referencia,
    clave: d.clave,
    confirmarReferencia: d.confirmarReferencia,
    autorId: u.id,
  });
  return c.json(hecho, 201);
});

saldoFiado.post('/admin/conductores-ciudad/fiados/:id/anular', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, motivo);
  return c.json(
    await anularFiado(c.env, base(c), {
      fiadoId: c.req.param('id'),
      motivo: d.motivo,
      autorId: u.id,
    }),
  );
});

saldoFiado.post('/admin/conductores-ciudad/pagos-fiado/:id/anular', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, motivo);
  return c.json(
    await anularPagoFiado(c.env, base(c), {
      pagoId: c.req.param('id'),
      motivo: d.motivo,
      autorId: u.id,
    }),
  );
});

saldoFiado.post('/admin/conductores-ciudad/cargas/:id/pasar-a-fiado', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, motivo);
  return c.json(
    await pasarCargaAFiado(c.env, base(c), {
      cargaId: c.req.param('id'),
      motivo: d.motivo,
      autorId: u.id,
    }),
  );
});

/** El recibo completo, para el equipo (se reabre desde el historial). */
saldoFiado.get('/admin/recibos-saldo/:id', async (c) => {
  exigir(c, 'admin');
  const r = await leerRecibo(base(c), { id: c.req.param('id') });
  if (!r) throw new ErrorDatos('Ese recibo no existe.', undefined, 404);
  return c.json({ recibo: { ...r.interno, ...enlaces(c, r.interno.llave) } });
});

// ─────────── El recibo público: solo por su enlace secreto, con lo mínimo, sin indexar ───────────

const LLAVE = /^[A-Za-z0-9_-]{40,60}$/;

async function reciboPublico(
  c: { req: { param: (k: string) => string }; env: Env },
  db: D1Database,
) {
  const llave = c.req.param('llave');
  // No se busca por número: solo la llave larga abre el recibo.
  const r = LLAVE.test(llave) ? await leerRecibo(db, { llave }) : null;
  if (!r) throw new ErrorDatos('Este enlace no existe.', undefined, 404);
  return r.publico;
}

saldoFiado.get('/publico/recibo-saldo/:llave', limiteIntentos(60, 60_000), async (c) => {
  const recibo = await reciboPublico(c, base(c));
  c.header('x-robots-tag', 'noindex, nofollow');
  c.header('cache-control', 'private, no-store');
  return c.json({ recibo });
});

saldoFiado.get('/publico/recibo-saldo/:llave/pdf', limiteIntentos(30, 60_000), async (c) => {
  const recibo = await reciboPublico(c, base(c));
  const idioma = c.req.query('idioma') === 'en' ? 'en' : 'es';
  const pdf = await pdfReciboSaldo(recibo, idioma);
  return new Response(pdf, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `inline; filename="divoox-${recibo.numero}.pdf"`,
      'x-robots-tag': 'noindex, nofollow',
      'cache-control': 'private, no-store',
    },
  });
});
