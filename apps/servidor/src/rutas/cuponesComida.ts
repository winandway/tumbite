import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { paisDeZona } from '../internacional/paises';
import { sqlTieneQueVender } from '../servicioSinOferta';
import { usaPagoRestaurante } from '../internacional/pagoComida';
import { PERMISO_CUPONES_COMIDA, formatearMonto } from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import { TOPES_CUPON_COMIDA, crearLoteCuponesComida, listarCuponesComida } from '../cuponesComida';
import {
  TOPES_CUPON_GERENTE,
  anularCuponesConRastro,
  anularLoteGerente,
  comerciosDelGerente,
  crearLoteGerente,
  cuponesDeLoteGerente,
  finDelDiaLocal,
  lotesCuponComida,
  prefijoCapturaCombo,
  usoCuponesGerente,
} from '../cuponesComidaGerente';
import { guardarFoto } from '../fotoLimpia';
import { notificar } from '../notificaciones';
import { exigirPermisoGerente } from '../permisosGerente';
import { limiteIntentos } from '../seguridad';
import { exigirAgente } from './agentes';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';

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
  /** C-CUPON-COMIDA-GERENTE: qué combo lleva (sale en el tique). Vacío: el tique dice solo el monto. */
  combo: z.string().trim().max(80).default(''),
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
    // Los lotes con sus cuentas y su Gerente (por páginas: ninguno viejo se pierde de vista).
    ...(await lotesCuponComida(db, { antesDe: c.req.query('before') || null, limite: 50 })),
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
  const z = await db
    .prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
    .bind(String(r.zona_id))
    .first<{ zona_horaria: string }>();
  // El último día sirve hasta el final de ESE día en la ciudad del comercio, no en la hora del servidor.
  const venceEn = d.vence ? finDelDiaLocal(d.vence, z?.zona_horaria ?? 'America/New_York') : null;
  if (!(await usaPagoRestaurante(db, pais)))
    throw new ErrorDatos(
      'En este país la comida no se le paga directo al restaurante: el cupón de comida no aplica.',
      'restauranteId',
      409,
    );
  // El lote del equipo también queda anotado, con su combo (el mismo tique que el del Gerente).
  // Primero el lote y después sus cupones; si los cupones fallan, no queda ni lo uno ni lo otro.
  const loteId = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO lotes_cupon_comida
         (lote, restaurante_id, zona_id, combo, valor, moneda, cantidad, vence_en, vence_dia, origen, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'equipo', ?)`,
    )
    .bind(
      loteId,
      r.id,
      String(r.zona_id),
      d.combo,
      d.valor,
      moneda,
      d.cantidad,
      venceEn,
      d.vence,
      u.id,
    )
    .run();
  const lote = await crearLoteCuponesComida(db, {
    restauranteId: r.id,
    valor: d.valor,
    moneda,
    cantidad: d.cantidad,
    nota: d.nota,
    venceEn,
    creadoPor: u.id,
    lote: loteId,
  }).catch(async (e: unknown) => {
    await db.batch([
      db.prepare('DELETE FROM cupones_comida WHERE lote = ?').bind(loteId),
      db.prepare('DELETE FROM lotes_cupon_comida WHERE lote = ?').bind(loteId),
    ]);
    throw e;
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
  // Igual que cuando anula el Gerente: queda el rastro en el lote y el comercio se entera.
  const r = await anularCuponesConRastro(db, { ...d, por: u.id });
  const anulados = r?.anulados ?? 0;
  if (r) await avisarAnulacion(c, db, r);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, ?, ?, ?)',
    )
    .bind(u.id, 'cupon_comida.anular', d.lote ?? d.codigo ?? '', JSON.stringify({ anulados }))
    .run();
  return c.json({ anulados });
});

/** Le avisa al comercio que unos cupones suyos ya no se van a usar (los anule el Gerente o el equipo). */
async function avisarAnulacion(
  c: Parameters<typeof base>[0],
  db: D1Database,
  r: { restaurante_id: string; combo: string; cantidad: number; anulados: number },
) {
  if (r.anulados <= 0) return;
  const dueno = await db
    .prepare('SELECT dueno_id FROM restaurantes WHERE id = ?')
    .bind(r.restaurante_id)
    .first<{ dueno_id: string }>();
  if (!dueno?.dueno_id) return;
  const uno = r.anulados === 1;
  const de = r.combo ? `«${r.combo}»: ` : '';
  const deEn = r.combo ? `“${r.combo}”: ` : '';
  await enSegundoPlano(
    c,
    notificar(c.env, db, { id: dueno.dueno_id, app: 'restaurante' }, (i) =>
      i === 'en'
        ? {
            titulo: uno ? '1 food coupon was voided' : `${r.anulados} food coupons were voided`,
            cuerpo:
              r.cantidad <= 1
                ? `${deEn}that coupon will no longer be used.`
                : `${deEn}${r.anulados} of the ${r.cantidad} coupons will no longer be used. Orders with the other coupons still arrive as usual.`,
          }
        : {
            titulo: uno
              ? 'Se anuló 1 cupón de comida'
              : `Se anularon ${r.anulados} cupones de comida`,
            cuerpo:
              r.cantidad <= 1
                ? `${de}ese cupón ya no se va a usar.`
                : `${de}${r.anulados} de los ${r.cantidad} cupones ya no ${uno ? 'se va' : 'se van'} a usar. Los pedidos con los demás cupones siguen llegando como siempre.`,
          },
    ).catch((e: unknown) =>
      console.error('cupón de comida: no salió el aviso de anulación al comercio', e),
    ),
  );
}

// ───────────────────────────── El Gerente de Zona ─────────────────────────────

/**
 * C-CUPON-COMIDA-GERENTE: el Gerente genera, desde SU panel, los cupones de los combos que le compró
 * a un comercio de su ciudad. Todas con la puerta única del permiso (nace cerrado; se enciende por
 * Gerente). Las ciudades salen del Gerente en la base, nunca de la petición. Solo el Gerente: una
 * persona de su equipo de operaciones no entra.
 */
/** El aviso sale sin frenar la respuesta (y se espera donde no hay contexto de ejecución). */
async function enSegundoPlano(c: Parameters<typeof exigirAgente>[0], tarea: Promise<unknown>) {
  const ctx = (() => {
    try {
      return c.executionCtx;
    } catch {
      return null;
    }
  })();
  if (ctx) ctx.waitUntil(tarea);
  else await tarea;
}

async function gerenteConCupones(c: Parameters<typeof exigirAgente>[0]) {
  const a = await exigirAgente(c);
  const db = base(c);
  const { alcance } = await exigirPermisoGerente(db, a, PERMISO_CUPONES_COMIDA);
  if (a.operador)
    throw new ErrorDatos(
      'Los cupones de comida los genera el Gerente de Zona con su propia cuenta.',
      undefined,
      403,
    );
  return { a, db, alcance };
}

cuponesComida.get('/agent/food-coupons', limiteIntentos(60, 60_000), async (c) => {
  const { a, db, alcance } = await gerenteConCupones(c);
  const suyos = await comerciosDelGerente(db, a, alcance);
  return c.json({
    topes: { ...TOPES_CUPON_GERENTE, valorMaximo: TOPES_CUPON_COMIDA.valorMaximo },
    uso: await usoCuponesGerente(db, a.id),
    // Cada comercio trae el primer y el último día que se puede elegir, en la fecha de SU ciudad.
    comercios: suyos.listos.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      ciudad: r.ciudad,
      moneda: r.moneda,
      hoy: r.hoy,
      maximo: r.maximo,
    })),
    // Tienen carta, pero les falta la cuenta para recibir pagos: todavía no se les compra.
    sinCuenta: suyos.sinCuenta.map((r) => ({ nombre: r.nombre, ciudad: r.ciudad })),
    ...(await lotesCuponComida(db, { agenteId: a.id, antesDe: c.req.query('before') || null })),
  });
});

/** Los tiques de UN lote suyo. */
cuponesComida.get('/agent/food-coupons/:lote', limiteIntentos(120, 60_000), async (c) => {
  const { a, db } = await gerenteConCupones(c);
  const cupones = await cuponesDeLoteGerente(db, a.id, c.req.param('lote'));
  if (!cupones.length) throw new ErrorDatos('No encontramos ese lote.', undefined, 404);
  return c.json({ cupones });
});

/** La captura del pago al comercio (obligatoria, siempre privada). */
cuponesComida.post('/agent/food-coupons/proof', limiteIntentos(20, 60_000), async (c) => {
  const { a } = await gerenteConCupones(c);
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
  await guardarFoto(c.env.BUCKET, `${prefijoCapturaCombo(a.id)}${archivo}`, bytes, tipo, {
    cacheControl: 'private, no-store',
  });
  return c.json({ captura: archivo }, 201);
});

cuponesComida.post('/agent/food-coupons', limiteIntentos(20, 60_000), async (c) => {
  const { a, db, alcance } = await gerenteConCupones(c);
  const d = await leerCuerpo(
    c,
    z.object({
      restauranteId: z.string().min(1).max(64),
      combo: z.string().trim().min(1).max(200),
      valor: z.number().int().positive(),
      cantidad: z.number().int().positive(),
      vence: z.string().max(10),
      captura: z.string().max(64),
    }),
  );
  const lote = await crearLoteGerente(db, c.env.BUCKET, a, alcance, d);
  // El comercio se entera de cada lote: si no recibió ese pago, lo dice y el equipo lo anula.
  const dueno = await db
    .prepare('SELECT dueno_id FROM restaurantes WHERE id = ?')
    .bind(lote.comercio.id)
    .first<{ dueno_id: string }>();
  if (dueno?.dueno_id) {
    const aviso = notificar(c.env, db, { id: dueno.dueno_id, app: 'restaurante' }, (i) => {
      const total = formatearMonto(lote.valor * lote.cantidad, lote.moneda, i);
      return i === 'en'
        ? {
            titulo: `Divoox bought ${lote.cantidad} combos from you`,
            cuerpo: `“${lote.combo}”, ${total} in total. Each customer will order in the app with a coupon: prepare it like any order. If you did not receive that payment, tell Divoox support.`,
          }
        : {
            titulo: `Divoox te compró ${lote.cantidad} combos`,
            cuerpo: `«${lote.combo}», ${total} en total. Cada cliente lo va a pedir por la app con un cupón: prepáralo como cualquier pedido. Si no recibiste ese pago, avísale a soporte de Divoox.`,
          };
    }).catch((e: unknown) => console.error('cupón de comida: no salió el aviso al comercio', e));
    await enSegundoPlano(c, aviso);
  }
  return c.json(
    {
      lote: lote.lote,
      restaurante: lote.comercio.nombre,
      combo: lote.combo,
      valor: lote.valor,
      moneda: lote.moneda,
      vence: lote.vence,
      codigos: lote.codigos,
    },
    201,
  );
});

/**
 * Anula los cupones de un lote SUYO que nadie usó (se equivocó de combo, o no los va a entregar).
 * Queda el rastro en el lote y el comercio se entera: ya no van a llegar esos pedidos.
 */
cuponesComida.post('/agent/food-coupons/:lote/void', limiteIntentos(20, 60_000), async (c) => {
  const { a, db } = await gerenteConCupones(c);
  const r = await anularLoteGerente(db, a.id, c.req.param('lote'));
  if (!r) throw new ErrorDatos('No encontramos ese lote.', undefined, 404);
  await avisarAnulacion(c, db, r);
  return c.json({ anulados: r.anulados });
});

/** El equipo mira la captura del pago de un lote. */
cuponesComida.get('/admin/cupones-comida/lotes/:lote/captura', async (c) => {
  exigir(c, 'admin');
  const f = await base(c)
    .prepare('SELECT captura FROM lotes_cupon_comida WHERE lote = ?')
    .bind(c.req.param('lote'))
    .first<{ captura: string | null }>();
  const archivo = f?.captura && c.env.BUCKET ? await c.env.BUCKET.get(f.captura) : null;
  if (!archivo) throw new ErrorDatos('Eso ya no está disponible.', undefined, 404);
  return new Response(archivo.body, {
    headers: {
      'content-type': archivo.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});
