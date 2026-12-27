import { Hono } from 'hono';
import { z } from 'zod';
import {
  CODIGO_FALTA_PERMISO_IA,
  VERSION_PERMISO_IA_COMERCIO,
  equivalenteLocal,
  exigePermisoIaComercio,
  plataformaDeCabeceraApp,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { paisDeZona } from '../internacional/paises';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { SALIDA_MAXIMA_LISTA, costoMicroVerificacion, llamarModeloIa } from '../verificacionIa';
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
 * Costos en código: el mismo modelo barato y cerrado de la verificación (~0,003 USD la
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
        /** C-CARTA-POR-FOTO: la descripción del plato, si la carta la trae. */
        descripcion: z.string().max(300).catch(''),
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
          descripcion: { type: 'STRING' },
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

/** C-CARTA-POR-FOTO: la carta (el menú) de un restaurante. */
const SISTEMA_CARTA = `Lees la foto de la carta (el menú) de un restaurante para cargar sus platos en Divoox.
Devuelve SOLO lo que se lee en la foto; nunca inventes un plato, un precio ni una descripción.
- nombre: el nombre del plato o la bebida como está en la carta, corto.
- descripcion: los ingredientes o la explicación que trae la carta debajo del nombre; vacío si no trae.
- precio: el número del precio si está escrito; si no se ve, null. Si hay varios tamaños, usa el primero.
- moneda: USD si dice $ o USD; VES si dice Bs; COP, PEN o el código que se lea; vacío si no se sabe.
- categoria: la sección de la carta donde está (Entradas, Pizzas, Bebidas, Postres…); vacío si no hay.
- marca, tamano, unidad y codigoBarras: vacíos o null.`;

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

/**
 * C-CARTA-POR-FOTO: el JSON de la lectura. Si el proveedor lo cortó a mitad (una carta muy larga), se
 * rescatan los productos que llegaron COMPLETOS; el que quedó a medias no cuenta. Null si no hay nada.
 */
export function rescatarJson(texto: string): unknown {
  const limpio = texto
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '');
  try {
    return JSON.parse(limpio) as unknown;
  } catch {
    // Se prueba a cerrar la lista justo después de cada producto completo, del último al primero.
    for (let i = limpio.lastIndexOf('}'); i > 0; i = limpio.lastIndexOf('}', i - 1)) {
      try {
        return JSON.parse(`${limpio.slice(0, i + 1)}]}`) as unknown;
      } catch {
        // ese cierre no era el de un producto; se prueba el anterior
      }
    }
    return null;
  }
}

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

/**
 * C-PERMISO-IA-COMERCIO (22 dic 2026, Apple 5.1.2(i), mismo estándar que C-PERMISO-IA de Driver): la
 * foto solo va al proveedor de inteligencia artificial con el «sí» guardado de ESE comercio. La app y
 * el panel muestran el aviso (`TEXTO_PERMISO_IA_COMERCIO` de compartido) y guardan la respuesta aquí.
 * `permisoIa`: `null` = todavía no contestó.
 */
catalogoFoto.get('/mi-restaurante/permiso-ia', async (c) => {
  const rid = await exigirMiRestaurante(c);
  const f = await base(c)
    .prepare('SELECT acepto FROM comercio_permiso_ia WHERE restaurante_id = ?')
    .bind(rid)
    .first<{ acepto: number }>();
  return c.json({ permisoIa: f ? f.acepto === 1 : null });
});

catalogoFoto.post('/mi-restaurante/permiso-ia', async (c) => {
  const rid = await exigirMiRestaurante(c, 'manager');
  const u = exigir(c, 'restaurante');
  const d = await leerCuerpo(c, z.object({ acepto: z.boolean() }));
  await base(c)
    .prepare(
      `INSERT INTO comercio_permiso_ia (restaurante_id, acepto, usuario_id, texto_version) VALUES (?, ?, ?, ?)
       ON CONFLICT (restaurante_id) DO UPDATE SET acepto = excluded.acepto, usuario_id = excluded.usuario_id,
         texto_version = excluded.texto_version, decidido_en = datetime('now')`,
    )
    .bind(rid, d.acepto ? 1 : 0, u.id, VERSION_PERMISO_IA_COMERCIO)
    .run();
  return c.json({ permisoIa: d.acepto });
});

catalogoFoto.post('/mi-restaurante/productos/leer-foto', async (c) => {
  const rid = await exigirMiRestaurante(c, 'manager');
  const d = await leerCuerpo(
    c,
    z.object({
      imagen: z.string().trim().max(200),
      modo: z.enum(['uno', 'lista', 'carta']).default('uno'),
    }),
  );
  const m = FOTO.exec(d.imagen);
  if (!m || m[1] !== rid)
    throw new ErrorDatos('Esa foto no es de tu tienda. Tómala otra vez.', 'imagen', 422);
  const db = base(c);
  // C-COMERCIO-FOTO-SIN-PERMISO (26 dic 2026, Richard): el «sí» guardado se exige SOLO al iPhone
  // (Apple 5.1.2(i)). En Android y en la web no hay ventana de permiso: lo dice una línea junto al botón.
  if (exigePermisoIaComercio(plataformaDeCabeceraApp(c.req.header('x-tumbite-app')))) {
    const permiso = await db
      .prepare('SELECT acepto FROM comercio_permiso_ia WHERE restaurante_id = ?')
      .bind(rid)
      .first<{ acepto: number }>();
    if (permiso?.acepto !== 1)
      throw new ErrorDatos(
        'Para leer la foto necesitamos tu permiso: dalo cuando la app te lo pregunte; si no te lo pregunta, actualiza Divoox Merchant. Si no, escribe los datos a mano.',
        'permisoIa',
        403,
        CODIGO_FALTA_PERMISO_IA,
      );
  }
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
      sistema: d.modo === 'carta' ? SISTEMA_CARTA : SISTEMA,
      texto:
        d.modo === 'carta'
          ? 'La foto es la carta de un restaurante: devuelve cada plato y bebida con su precio.'
          : d.modo === 'lista'
            ? 'La foto es una lista de precios, un cartel o una factura: devuelve cada producto con su precio.'
            : 'La foto es UN producto (su empaque o su etiqueta): devuelve solo ese producto.',
      imagenes: [{ bytes, mime: MIME.get(m[3]!) ?? 'image/webp' }],
      json: ESQUEMA_JSON,
      ...(d.modo === 'uno' ? {} : { salidaMaxima: SALIDA_MAXIMA_LISTA }),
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
  const crudo = rescatarJson(respuesta.texto) ?? {};
  if (!respuesta.texto.trim().startsWith('{'))
    console.error('catálogo: la IA no devolvió JSON', respuesta.texto.slice(0, 300));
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
    productos: productos.map((p) => ({
      nombre: p.nombre.trim(),
      marca: p.marca.trim(),
      tamano: p.tamano,
      unidad: p.unidad,
      precio: p.precioMenor,
      codigoBarras: p.codigoBarras.replace(/\D/g, ''),
      categoria: p.categoria.trim(),
      descripcion: p.descripcion.trim(),
    })),
    csv:
      d.modo === 'lista'
        ? planillaDeLeidos(productos, `FOTO-${Date.now().toString(36).toUpperCase()}`)
        : null,
  });
});
