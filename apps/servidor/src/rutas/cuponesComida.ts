import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { paisDeZona } from '../internacional/paises';
import { sqlTieneQueVender } from '../servicioSinOferta';
import { usaPagoRestaurante } from '../internacional/pagoComida';
import {
  TOPES_CUPON_COMIDA,
  anularCuponesComida,
  crearLoteCuponesComida,
  listarCuponesComida,
} from '../cuponesComida';

/**
 * C-CUPON-COMIDA: el generador de cupones de comida del superadmin (crear un lote para un
 * restaurante, ver cada código con su estado y anular los que nadie usó). La lógica vive en
 * `cuponesComida.ts`.
 */
export const cuponesComida = new Hono<{ Bindings: Env; Variables: Variables }>();

const esquemaLote = z.object({
  restauranteId: z.string().min(1).max(64),
  valor: z.number().int().positive(),
  cantidad: z.number().int().positive(),
  nota: z.string().trim().max(120).default(''),
  /** Último día que sirve (AAAA-MM-DD); sin fecha no vence. */
  vence: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
});

cuponesComida.get('/admin/cupones-comida', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  // Para elegir: los comercios aprobados que ya tienen algo que vender, con su ciudad.
  const { results } = await db
    .prepare(
      `SELECT r.id, r.nombre, z.nombre AS ciudad, z.moneda, z.pais
       FROM restaurantes r JOIN zonas z ON z.id = r.zona_id
       WHERE r.estado = 'aprobado' AND ${sqlTieneQueVender('r')}
       ORDER BY z.nombre, r.nombre LIMIT 500`,
    )
    .all<{ id: string; nombre: string; ciudad: string; moneda: string; pais: string }>();
  const directo = new Map<string, boolean>();
  for (const r of results)
    if (!directo.has(r.pais)) directo.set(r.pais, await usaPagoRestaurante(db, r.pais));
  return c.json({
    topes: TOPES_CUPON_COMIDA,
    restaurantes: results
      .filter((r) => directo.get(r.pais))
      .map((r) => ({ id: r.id, nombre: r.nombre, ciudad: r.ciudad, moneda: r.moneda })),
    cupones: await listarCuponesComida(db),
  });
});

cuponesComida.post('/admin/cupones-comida', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaLote);
  const r = await db
    .prepare(
      `SELECT r.id, r.nombre, r.zona_id, r.estado, ${sqlTieneQueVender('r')} AS con_carta
       FROM restaurantes r WHERE r.id = ?`,
    )
    .bind(d.restauranteId)
    .first<{ id: string; nombre: string; zona_id: string; estado: string; con_carta: number }>();
  if (!r) throw new ErrorDatos('Ese restaurante no existe.', 'restauranteId', 404);
  if (r.estado !== 'aprobado')
    throw new ErrorDatos('Ese restaurante todavía no está aprobado.', 'restauranteId', 409);
  // Un cupón para un restaurante sin nada que vender no le sirve a nadie.
  if (!r.con_carta)
    throw new ErrorDatos(
      'Ese restaurante todavía no tiene platos en su carta. Primero sube su carta.',
      'restauranteId',
      409,
    );
  const { pais, moneda } = await paisDeZona(db, String(r.zona_id));
  if (!(await usaPagoRestaurante(db, pais)))
    throw new ErrorDatos(
      'En este país la comida no se le paga directo al restaurante: el cupón de comida no aplica.',
      'restauranteId',
      409,
    );
  const lote = await crearLoteCuponesComida(db, {
    restauranteId: r.id,
    valor: d.valor,
    moneda,
    cantidad: d.cantidad,
    nota: d.nota,
    venceEn: d.vence ? `${d.vence} 23:59:59` : null,
    creadoPor: u.id,
  });
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, ?, ?, ?)',
    )
    .bind(
      u.id,
      'cupon_comida.lote.crear',
      lote.lote,
      JSON.stringify({ restauranteId: r.id, valor: d.valor, moneda, cantidad: d.cantidad }),
    )
    .run();
  return c.json(
    { lote: lote.lote, restaurante: r.nombre, valor: d.valor, moneda, codigos: lote.codigos },
    201,
  );
});

cuponesComida.post('/admin/cupones-comida/anular', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z
      .object({ lote: z.string().max(64).optional(), codigo: z.string().max(30).optional() })
      .refine((v) => Boolean(v.lote) !== Boolean(v.codigo), 'Indica un lote o un código.'),
  );
  const anulados = await anularCuponesComida(db, d);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, ?, ?, ?)',
    )
    .bind(u.id, 'cupon_comida.anular', d.lote ?? d.codigo ?? '', JSON.stringify({ anulados }))
    .run();
  return c.json({ anulados });
});
