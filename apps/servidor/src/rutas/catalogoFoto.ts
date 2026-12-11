import { Hono } from 'hono';
import { z } from 'zod';
import { equivalenteLocal } from '@tumbite/compartido';
import type { Env } from '../env';
import { paisDeZona } from '../internacional/paises';
import { type Variables, base } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { MODELO_VERIFICACION, costoMicroVerificacion, llamarModeloIa } from '../verificacionIa';
import { exigirMiRestaurante } from './catalogo';
import { tasaVigente } from './tasasReferencia';

/**
 * C-CATALOGO-FOTO (29 nov 2026, Richard: «que sea fácil para cientos de productos») — todos los
 * países. La tienda le toma una foto al producto (o a su lista de precios) y Divoox lee el nombre,
 * la marca, el tamaño y el precio, como el «scan to add» de los grandes. La persona revisa y guarda:
 * la IA rellena, nunca guarda sola.
 *
 * `POST /datos/mi-restaurante/productos/leer-foto` `{ imagen, modo: 'uno' | 'lista' }`: `imagen` es la
 * foto YA subida a Divoox por esa tienda (`/media/fotos/<tienda>/<archivo>`). Con `lista` devuelve
 * además la planilla lista para «Carga masiva» (la vista previa de siempre, con sus errores por fila).
 *
 * Costos en código: el mismo modelo barato y cerrado de la verificación (DeepSeek Flash, ~0,003 USD la
 * foto), un tope diario global (TOPE_CATALOGO_IA_CENTAVOS, 200 de fábrica, nunca sobre 500) y 300
 * lecturas por tienda al día. Sin llave o con el tope, 503 y se escribe a mano.
 */
export const catalogoFoto = new Hono<{ Bindings: Env; Variables: Variables }>();

export const TOPE_CATALOGO_CENTAVOS = 200;
export const TOPE_CATALOGO_MAXIMO_CENTAVOS = 500;
export const LECTURAS_POR_TIENDA_DIA = 300;
const FOTO = /^\/media\/fotos\/([a-z0-9-]{1,64})\/([a-z0-9-]{1,64}\.(webp|jpg|png))$/;
const MIME = new Map([
  ['webp', 'image/webp'],
  ['jpg', 'image/jpeg'],
  ['png', 'image/png'],
]);

export function topeCatalogoMicro(env: Pick<Env, 'TOPE_CATALOGO_IA_CENTAVOS'>) {
  const n = Number(env.TOPE_CATALOGO_IA_CENTAVOS ?? TOPE_CATALOGO_CENTAVOS);
  const c = Number.isFinite(n) ? Math.floor(n) : TOPE_CATALOGO_CENTAVOS;
  return Math.min(Math.max(0, c), TOPE_CATALOGO_MAXIMO_CENTAVOS) * 10_000;
}

const leido = z.object({
  productos: z
    .array(
      z.object({
        nombre: z.string().max(120).catch(''),
        marca: z.string().max(100).catch(''),
        tamano: z.number().positive().nullable().catch(null),
        unidad: z.string().max(8).catch(''),
        precio: z.number().min(0).nullable().catch(null),
        moneda: z.string().max(4).catch(''),
        codigoBarras: z.string().max(20).catch(''),
        categoria: z.string().max(60).catch(''),
      }),
    )
    .max(200)
    .catch([]),
});
export type ProductoLeido = z.infer<typeof leido>['productos'][number];

const ESQUEMA_JSON = {
  type: 'OBJECT',
  properties: {
    productos: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          nombre: { type: 'STRING' },
          marca: { type: 'STRING' },
          tamano: { type: 'NUMBER', nullable: true },
          unidad: { type: 'STRING' },
          precio: { type: 'NUMBER', nullable: true },
          moneda: { type: 'STRING' },
          codigoBarras: { type: 'STRING' },
          categoria: { type: 'STRING' },
        },
        required: ['nombre', 'precio', 'moneda'],
      },
    },
  },
  required: ['productos'],
};

const SISTEMA = `Lees fotos de productos de tiendas (mercados, farmacias, ferreterías) para cargarlos en su catálogo.
Devuelve SOLO lo que se lee en la foto; nunca inventes un precio ni un código.
- nombre: el nombre del producto como se vende, corto (por ejemplo «Harina de maíz precocida»), sin la marca.
- marca, tamano (número) y unidad (g, kg, mL, L, oz, lb, cm, m o each).
- precio: el número del precio si está escrito (etiqueta, cartel o lista); si no se ve, null.
- moneda: USD si dice $ o USD; VES si dice Bs; COP, PEN o el código que se lea; vacío si no se sabe.
- codigoBarras: los dígitos si se leen completos; si no, vacío.
- categoria: una palabra o dos (Despensa, Bebidas, Limpieza, Farmacia, Ferretería…).`;

/** El precio leído, a la unidad menor de la moneda de la tienda (null si no se puede sin inventar). */
export function precioLeido(
  p: Pick<ProductoLeido, 'precio' | 'moneda'>,
  monedaTienda: string,
  tasa: number | null,
): number | null {
  if (p.precio == null) return null;
  const leida = (p.moneda || monedaTienda).toUpperCase();
  const menor = Math.round(p.precio * 100);
  if (leida === monedaTienda) return menor;
  if (leida === 'VES' && monedaTienda === 'USD' && tasa) return Math.round(menor / tasa);
  if (leida === 'USD' && monedaTienda === 'VES' && tasa) return equivalenteLocal(menor, tasa);
  return null;
}

const hoy = () => new Date().toISOString().slice(0, 10);

async function puedeLeer(env: Env, db: D1Database, rid: string) {
  if (!env.DEEPSEEK_API_KEY) return false;
  const g = await db
    .prepare(
      'SELECT SUM(microdolares) AS micro, SUM(CASE WHEN comercio_id = ? THEN llamadas ELSE 0 END) AS mias FROM catalogo_ia_gasto WHERE dia = ?',
    )
    .bind(rid, hoy())
    .first<{ micro: number | null; mias: number | null }>();
  if (Number(g?.micro ?? 0) >= topeCatalogoMicro(env)) return false;
  return Number(g?.mias ?? 0) < LECTURAS_POR_TIENDA_DIA;
}

/** Una fila CSV de la planilla estándar («Carga masiva»), con comillas cuando hacen falta. */
const celda = (x: string | number | null) => {
  const s = x == null ? '' : String(x);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function planillaDeLeidos(
  productos: (ProductoLeido & { precioMenor: number | null })[],
  prefijo: string,
) {
  const filas = [
    'sku,codigo de barras,nombre,marca,tamaño,unidad,categoria,precio,disponible,existencias,restriccion',
  ];
  productos.forEach((p, i) => {
    filas.push(
      [
        `${prefijo}-${String(i + 1).padStart(3, '0')}`,
        p.codigoBarras.replace(/\D/g, ''),
        p.nombre,
        p.marca,
        p.tamano,
        p.unidad || 'each',
        p.categoria || 'General',
        p.precioMenor == null ? '' : (p.precioMenor / 100).toFixed(2),
        'si',
        '',
        '',
      ]
        .map(celda)
        .join(','),
    );
  });
  return filas.join('\n');
}

catalogoFoto.post('/mi-restaurante/productos/leer-foto', async (c) => {
  const rid = await exigirMiRestaurante(c, 'manager');
  const d = await leerCuerpo(
    c,
    z.object({ imagen: z.string().trim().max(200), modo: z.enum(['uno', 'lista']).default('uno') }),
  );
  const m = FOTO.exec(d.imagen);
  if (!m || m[1] !== rid)
    throw new ErrorDatos('Esa foto no es de tu tienda. Tómala otra vez.', 'imagen', 422);
  const db = base(c);
  if (!(await puedeLeer(c.env, db, rid)))
    throw new ErrorDatos(
      'No pudimos leer la foto ahora. Escribe los datos a mano.',
      undefined,
      503,
    );
  const obj = c.env.BUCKET ? await c.env.BUCKET.get(`fotos/${rid}/${m[2]}`) : null;
  if (!obj) throw new ErrorDatos('No encontramos esa foto. Tómala otra vez.', 'imagen', 404);
  const bytes = new Uint8Array(await obj.arrayBuffer());
  let respuesta: Awaited<ReturnType<typeof llamarModeloIa>>;
  try {
    respuesta = await llamarModeloIa(c.env, {
      sistema: SISTEMA,
      texto:
        d.modo === 'lista'
          ? 'La foto es una lista de precios, un cartel o una factura: devuelve cada producto con su precio.'
          : 'La foto es UN producto (su empaque o su etiqueta): devuelve solo ese producto.',
      imagenes: [{ bytes, mime: MIME.get(m[3]!) ?? 'image/webp' }],
      json: ESQUEMA_JSON,
    });
  } catch (e) {
    console.error('catálogo: la IA no leyó la foto', e);
    throw new ErrorDatos(
      'No pudimos leer la foto ahora. Escribe los datos a mano.',
      undefined,
      503,
    );
  }
  await db
    .prepare(
      `INSERT INTO catalogo_ia_gasto (dia, comercio_id, microdolares, llamadas) VALUES (?, ?, ?, 1)
       ON CONFLICT (dia, comercio_id) DO UPDATE SET microdolares = microdolares + excluded.microdolares,
         llamadas = llamadas + 1`,
    )
    .bind(hoy(), rid, costoMicroVerificacion(respuesta.entrada, respuesta.salida))
    .run();
  let crudo: unknown = {};
  try {
    crudo = JSON.parse(respuesta.texto) as unknown;
  } catch {
    console.error('catálogo: la IA no devolvió JSON');
  }
  const r = await db
    .prepare('SELECT zona_id FROM restaurantes WHERE id = ?')
    .bind(rid)
    .first<{ zona_id: string }>();
  const { pais, moneda } = await paisDeZona(db, r?.zona_id ?? '');
  const tasa = pais === 'VE' ? ((await tasaVigente(db, pais))?.tasa ?? null) : null;
  const productos = leido
    .parse(crudo)
    .productos.filter((p) => p.nombre.trim())
    .slice(0, d.modo === 'uno' ? 1 : 200)
    .map((p) => ({ ...p, precioMenor: precioLeido(p, moneda, tasa) }));
  return c.json({
    modo: d.modo,
    moneda,
    modelo: MODELO_VERIFICACION.id,
    productos: productos.map((p) => ({
      nombre: p.nombre.trim(),
      marca: p.marca.trim(),
      tamano: p.tamano,
      unidad: p.unidad,
      precio: p.precioMenor,
      codigoBarras: p.codigoBarras.replace(/\D/g, ''),
      categoria: p.categoria.trim(),
    })),
    csv:
      d.modo === 'lista'
        ? planillaDeLeidos(productos, `FOTO-${Date.now().toString(36).toUpperCase()}`)
        : null,
  });
});
