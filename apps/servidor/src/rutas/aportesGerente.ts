import { Hono } from 'hono';
import { z } from 'zod';
import {
  APORTE_MAXIMO,
  CONCEPTOS_GASTO,
  ESTADOS_QUIEN_PAGA,
  MEDIOS_APORTE,
  PAGA,
  PREFIJO_CAPTURA_APORTE,
  anotarAporte,
  anotarGasto,
  anular,
  aportesDelGerente,
  capturaDeAnotacion,
  cargarPlantilla,
  fichaAportes,
  guardarMeta,
  guardarQuienPaga,
  listaAportes,
  quitarQuienPaga,
} from '../aportesGerente';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { guardarFoto } from '../fotoLimpia';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { exigirAgente } from './agentes';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';

/**
 * C-APORTES-GERENTE (8 dic 2026): las rutas de los aportes de los Gerentes de Zona a la campaña.
 * - `/admin/aportes-gerentes*`: el equipo (Dinero → Aportes de Gerentes) ve, anota con captura, anula
 *   con motivo y lleva «Quién paga qué».
 * - `/agent/contributions`: el Gerente ve solo lo suyo (meta, aportado, lo que falta y en qué se usó).
 */
export const aportesGerente = new Hono<{ Bindings: Env; Variables: Variables }>();

const zDia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Escribe la fecha completa.' });
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const DIA_HORA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
const zFechaHora = z
  .string()
  .refine((f) => DIA.test(f) || DIA_HORA.test(f), { error: 'Escribe la fecha completa.' });
const zMonto = z
  .number({ error: 'Escribe el monto.' })
  .int()
  .min(1, { error: 'Escribe el monto.' })
  .max(APORTE_MAXIMO);
const zId = z.string().trim().min(1).max(64);

aportesGerente.get('/admin/aportes-gerentes', async (c) => {
  exigir(c, 'admin');
  return c.json(await listaAportes(base(c)));
});

aportesGerente.get('/admin/aportes-gerentes/:gerenteId', async (c) => {
  exigir(c, 'admin');
  return c.json(await fichaAportes(base(c), c.req.param('gerenteId')));
});

/** Abre o cambia la meta de una ciudad (una ciudad nueva es una fila más). */
aportesGerente.post('/admin/aportes-gerentes/:gerenteId/metas', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      id: zId.optional(),
      ciudad: z.string().trim().min(2, { error: 'Escribe la ciudad.' }).max(60),
      zonaId: z.string().trim().max(64).nullable().optional(),
      meta: zMonto,
      cuota: z.number().int().min(0).max(APORTE_MAXIMO),
      cadaDias: z.number().int().min(1).max(90),
      desde: zDia,
      nota: z.string().trim().max(300).optional(),
    }),
  );
  const db = base(c);
  await guardarMeta(db, u.id, {
    ...d,
    zonaId: d.zonaId || null,
    gerenteId: c.req.param('gerenteId'),
  });
  return c.json(await fichaAportes(db, c.req.param('gerenteId')));
});

/** La captura del pago (obligatoria): privada, en la carpeta de aportes. Devuelve su clave. */
aportesGerente.post('/admin/aportes-gerentes/captura', limiteIntentos(30, 60_000), async (c) => {
  exigir(c, 'admin');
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
  const clave = `${PREFIJO_CAPTURA_APORTE}${nuevoId()}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo, { cacheControl: 'private, no-store' });
  return c.json({ captura: clave }, 201);
});

aportesGerente.post('/admin/aportes-gerentes/:gerenteId/aportes', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      metaId: zId.nullable().optional(),
      fecha: zFechaHora,
      monto: zMonto,
      medio: z.enum(MEDIOS_APORTE),
      montoOriginal: z.string().trim().max(60).optional(),
      referencia: z.string().trim().max(120).optional(),
      captura: z
        .string({ error: 'Sube la captura del pago.' })
        .trim()
        .min(1, { error: 'Sube la captura del pago.' })
        .max(300),
      nota: z.string().trim().max(300).optional(),
    }),
  );
  const db = base(c);
  await anotarAporte(c.env, db, u.id, { ...d, gerenteId: c.req.param('gerenteId') });
  return c.json(await fichaAportes(db, c.req.param('gerenteId')), 201);
});

aportesGerente.post('/admin/aportes-gerentes/:gerenteId/gastos', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      metaId: zId.nullable().optional(),
      fecha: zDia,
      concepto: z.enum(CONCEPTOS_GASTO),
      descripcion: z.string().trim().min(3, { error: 'Escribe en qué se gastó.' }).max(200),
      monto: zMonto,
      captura: z
        .string({ error: 'Sube la captura del gasto.' })
        .trim()
        .min(1, { error: 'Sube la captura del gasto.' })
        .max(300),
    }),
  );
  const db = base(c);
  await anotarGasto(c.env, db, u.id, { ...d, gerenteId: c.req.param('gerenteId') });
  return c.json(await fichaAportes(db, c.req.param('gerenteId')), 201);
});

const zTipo = z.enum(['aporte', 'gasto']);

aportesGerente.post('/admin/aportes-gerentes/:tipo/:id/anular', async (c) => {
  const u = exigir(c, 'admin');
  const tipo = zTipo.safeParse(c.req.param('tipo'));
  if (!tipo.success) throw new ErrorDatos('No encontramos esa anotación.', undefined, 404);
  const { motivo } = await leerCuerpo(
    c,
    z.object({ motivo: z.string().trim().min(5, { error: 'Escribe el motivo.' }).max(200) }),
  );
  const db = base(c);
  const gerenteId = await anular(db, u.id, tipo.data, c.req.param('id'), motivo);
  return c.json(await fichaAportes(db, gerenteId));
});

aportesGerente.get('/admin/aportes-gerentes/:tipo/:id/captura', async (c) => {
  exigir(c, 'admin');
  const tipo = zTipo.safeParse(c.req.param('tipo'));
  if (!tipo.success) throw new ErrorDatos('No encontramos esa anotación.', undefined, 404);
  const clave = await capturaDeAnotacion(base(c), tipo.data, c.req.param('id'));
  const archivo = clave && c.env.BUCKET ? await c.env.BUCKET.get(clave) : null;
  if (!archivo) throw new ErrorDatos('Esa captura ya no está disponible.', undefined, 404);
  return new Response(archivo.body, {
    headers: {
      'content-type': archivo.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});

const zQuienPaga = z.object({
  id: zId.optional(),
  orden: z.number().int().min(0).max(1000).optional(),
  concepto: z.string().trim().min(2, { error: 'Escribe qué se paga.' }).max(120),
  detalle: z.string().trim().max(600).optional(),
  clausula: z.string().trim().max(30).optional(),
  paga: z.enum(PAGA),
  estado: z.enum(ESTADOS_QUIEN_PAGA),
});

aportesGerente.post('/admin/aportes-gerentes/:gerenteId/quien-paga', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, zQuienPaga);
  const db = base(c);
  await guardarQuienPaga(db, u.id, { ...d, gerenteId: c.req.param('gerenteId') });
  return c.json(await fichaAportes(db, c.req.param('gerenteId')));
});

aportesGerente.post('/admin/aportes-gerentes/:gerenteId/quien-paga/plantilla', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  await cargarPlantilla(db, u.id, c.req.param('gerenteId'));
  return c.json(await fichaAportes(db, c.req.param('gerenteId')));
});

aportesGerente.delete('/admin/aportes-gerentes/:gerenteId/quien-paga/:id', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  await quitarQuienPaga(db, u.id, c.req.param('gerenteId'), c.req.param('id'));
  return c.json(await fichaAportes(db, c.req.param('gerenteId')));
});

// ───────────────────────────── El Gerente de Zona ─────────────────────────────

/** Su aporte a la campaña: solo lo suyo. Null si no tiene meta. */
aportesGerente.get('/agent/contributions', async (c) => {
  const a = await exigirAgente(c);
  if (!a.usuario_id) return c.json({ aportes: null });
  return c.json({ aportes: await aportesDelGerente(base(c), a.usuario_id) });
});
