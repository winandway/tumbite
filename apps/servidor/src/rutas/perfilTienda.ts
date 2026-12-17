import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { equivalenteLocal } from '@tumbite/compartido';
import { paisDeZona } from '../internacional/paises';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos } from '../validar';
import { tasaVigente } from './tasasReferencia';
import { patronLike } from '../limitesD1';

/**
 * C-PERFIL-TIENDA (29 nov 2026, Richard; caso Villa Recarga) — todos los países. El perfil de una
 * tienda en Verificaciones → «Divoox Merchant», como el de Uber Eats Manager (Overview con categorías,
 * fotos, precios y agotados) y el Inventory Manager de DoorDash (SKU, precio y Activo/Inactivo).
 * Ficha de estudio: `docs/investigaciones-rea/2026-11-29-perfil-tienda-merchant.md`.
 *
 * - `GET /datos/admin/kyc/negocio/:id/perfil` → cabecera (logo, nombre, tipo, zona, dueño, estado) y
 *   contadores (productos, disponibles, agotados, sin foto, categorías, pedidos y ventas de 30 días).
 * - `GET /datos/admin/kyc/negocio/:id/productos?q&categoria&estado&pagina` → los productos, con su
 *   precio en dólares y en bolívares (tasa vigente del país; nunca una tasa inventada).
 * - `GET /datos/admin/kyc/negocio/:id/pedidos?pagina` → los pedidos recientes (sin datos del cliente).
 *
 * Solo lee. Una tienda (mercado, farmacia, ferretería…) lee `catalogo_productos` + `catalogo_ofertas`;
 * un restaurante, `platos`. Las dos se muestran con la misma forma.
 */
export const perfilTienda = new Hono<{ Bindings: Env; Variables: Variables }>();

const PAGINA = 50;
const ESTADOS = ['todos', 'disponible', 'agotado', 'sin_foto'] as const;

type Negocio = {
  id: string;
  nombre: string;
  rol: string;
  creado_en: string;
  zona_id: string | null;
  zona: string | null;
  restaurante_id: string | null;
  restaurante: string | null;
  imagen: string | null;
  estado_tienda: string | null;
  tipo_comercio: string | null;
  direccion: string | null;
  telefono_tienda: string | null;
  abierto: number | null;
  kyc_estado: string | null;
  dueno: string | null;
  dueno_telefono: string | null;
};

export async function negocioDelPerfil(db: D1Database, id: string) {
  const f = await db
    .prepare(
      `SELECT n.id, n.nombre, n.rol, n.creado_en, z.id AS zona_id, z.nombre AS zona,
              rs.id AS restaurante_id, rs.nombre AS restaurante, rs.imagen, rs.estado AS estado_tienda,
              rs.tipo_comercio, rs.direccion, rs.telefono AS telefono_tienda, rs.abierto,
              k.estado AS kyc_estado, p.nombre AS dueno, p.telefono AS dueno_telefono
         FROM usuarios n
         LEFT JOIN restaurantes rs ON rs.dueno_id = n.id
         LEFT JOIN zonas z ON z.id = COALESCE(rs.zona_id, n.zona_id)
         LEFT JOIN kyc k ON k.usuario_id = n.id
         LEFT JOIN duenos_negocio d ON d.negocio_id = n.id
         LEFT JOIN usuarios p ON p.id = d.persona_id
        WHERE n.id = ?`,
    )
    .bind(id)
    .first<Negocio>();
  if (!f || f.rol !== 'restaurante')
    throw new ErrorDatos('No encontramos ese negocio.', undefined, 404);
  return f;
}

/** El precio en las dos monedas que mira Venezuela (unidad menor de cada una). */
export function enDosMonedas(
  precio: number,
  moneda: string,
  tasa: number | null,
): { usd: number | null; bs: number | null } {
  if (moneda === 'USD') return { usd: precio, bs: tasa ? equivalenteLocal(precio, tasa) : null };
  if (moneda === 'VES') return { usd: tasa ? Math.round(precio / tasa) : null, bs: precio };
  return { usd: null, bs: null };
}

async function monedaYTasa(db: D1Database, zonaId: string | null) {
  const { pais, moneda } = await paisDeZona(db, zonaId ?? '');
  const t = pais === 'VE' ? await tasaVigente(db, pais) : null;
  return { pais, moneda, tasa: t ? { bsPorUsd: t.tasa, fecha: t.fecha } : null };
}

const esTienda = (f: Negocio) => (f.tipo_comercio ?? 'restaurante') !== 'restaurante';

perfilTienda.get('/admin/kyc/negocio/:id/perfil', async (c) => {
  exigir(c, 'admin');
  c.header('cache-control', 'private, no-store');
  const db = base(c);
  const f = await negocioDelPerfil(db, c.req.param('id'));
  const dinero = await monedaYTasa(db, f.zona_id);
  const rid = f.restaurante_id;
  let productos = { total: 0, disponibles: 0, sinFoto: 0, categorias: 0 };
  let pedidos = { hoy: 0, dias30: 0, ventas30: 0, enCurso: 0 };
  if (rid) {
    const p = esTienda(f)
      ? await db
          .prepare(
            `SELECT COUNT(*) AS total,
               SUM(CASE WHEN o.disponible = 1 THEN 1 ELSE 0 END) AS disponibles,
               SUM(CASE WHEN p.imagen = '' THEN 1 ELSE 0 END) AS sin_foto,
               COUNT(DISTINCT p.categoria1) AS categorias
               FROM catalogo_productos p
               LEFT JOIN catalogo_ofertas o ON o.producto_id = p.id AND o.comercio_id = p.comercio_id
              WHERE p.comercio_id = ?`,
          )
          .bind(rid)
          .first<Record<string, number | null>>()
      : await db
          .prepare(
            `SELECT COUNT(*) AS total, SUM(CASE WHEN disponible = 1 THEN 1 ELSE 0 END) AS disponibles,
               SUM(CASE WHEN imagen IS NULL OR imagen = '' THEN 1 ELSE 0 END) AS sin_foto,
               COUNT(DISTINCT categoria) AS categorias
               FROM platos WHERE restaurante_id = ? AND eliminado = 0`,
          )
          .bind(rid)
          .first<Record<string, number | null>>();
    productos = {
      total: Number(p?.total ?? 0),
      disponibles: Number(p?.disponibles ?? 0),
      sinFoto: Number(p?.sin_foto ?? 0),
      categorias: Number(p?.categorias ?? 0),
    };
    const q = await db
      .prepare(
        `SELECT SUM(CASE WHEN creado_en >= date('now') THEN 1 ELSE 0 END) AS hoy,
           COUNT(*) AS dias30,
           SUM(CASE WHEN estado = 'entregado' THEN total ELSE 0 END) AS ventas30,
           SUM(CASE WHEN estado IN ('pagado', 'aceptado', 'listo', 'en_camino') THEN 1 ELSE 0 END) AS en_curso
           FROM pedidos WHERE restaurante_id = ? AND creado_en >= datetime('now', '-30 days')`,
      )
      .bind(rid)
      .first<Record<string, number | null>>();
    pedidos = {
      hoy: Number(q?.hoy ?? 0),
      dias30: Number(q?.dias30 ?? 0),
      ventas30: Number(q?.ventas30 ?? 0),
      enCurso: Number(q?.en_curso ?? 0),
    };
  }
  return c.json({
    cabecera: {
      id: f.id,
      nombre: f.restaurante ?? f.nombre,
      logo: f.imagen ?? '',
      tipo: f.tipo_comercio ?? 'restaurante',
      zona: f.zona_id ? { id: f.zona_id, nombre: f.zona ?? f.zona_id } : null,
      pais: dinero.pais,
      dueno: f.dueno ? { nombre: f.dueno, telefono: f.dueno_telefono ?? '' } : null,
      direccion: f.direccion ?? '',
      telefono: f.telefono_tienda ?? '',
      abierto: f.abierto === 1,
      tienda: rid ? { id: rid, estado: f.estado_tienda ?? 'pendiente' } : null,
      verificacion: f.kyc_estado ?? 'sin_enviar',
      desde: f.creado_en,
    },
    contadores: {
      productos: productos.total,
      disponibles: productos.disponibles,
      agotados: productos.total - productos.disponibles,
      sinFoto: productos.sinFoto,
      categorias: productos.categorias,
      pedidosHoy: pedidos.hoy,
      pedidos30: pedidos.dias30,
      pedidosEnCurso: pedidos.enCurso,
      ventas30: pedidos.ventas30,
    },
    moneda: dinero.moneda,
    tasa: dinero.tasa,
  });
});

const esquemaProductos = z.object({
  q: z.string().trim().max(80).default(''),
  categoria: z.string().trim().max(60).default(''),
  estado: z.enum(ESTADOS).default('todos'),
  pagina: z.coerce.number().int().min(1).max(1000).default(1),
});

type FilaLista = {
  id: string;
  nombre: string;
  categoria: string;
  imagen: string | null;
  precio: number | null;
  precio_oferta: number | null;
  disponible: number | null;
  existencias: number | null;
  sku: string | null;
  codigo_barras: string | null;
  marca: string | null;
  origen: string | null;
};

/** C-LIMITES-D1: el patrón nunca pasa de los 50 bytes de D1 (un texto largo respondía 500). */
const comoPatron = (q: string) => patronLike(q, 'contiene');

perfilTienda.get('/admin/kyc/negocio/:id/productos', async (c) => {
  exigir(c, 'admin');
  c.header('cache-control', 'private, no-store');
  const db = base(c);
  const f = await negocioDelPerfil(db, c.req.param('id'));
  const q = esquemaProductos.parse(c.req.query());
  const dinero = await monedaYTasa(db, f.zona_id);
  const vacio = { productos: [], categorias: [], hayMas: false, pagina: q.pagina, total: 0 };
  if (!f.restaurante_id) return c.json({ ...vacio, moneda: dinero.moneda, tasa: dinero.tasa });
  const rid = f.restaurante_id;
  const tienda = esTienda(f);
  const donde: string[] = [];
  const valores: unknown[] = [rid];
  if (tienda) {
    if (q.q) {
      donde.push(
        "(p.nombre_es LIKE ? ESCAPE '\\' OR p.nombre_en LIKE ? ESCAPE '\\' OR p.marca LIKE ? ESCAPE '\\' OR p.sku = ? OR p.codigo_barras = ?)",
      );
      const pt = comoPatron(q.q);
      valores.push(pt, pt, pt, q.q, q.q);
    }
    if (q.categoria) {
      donde.push('p.categoria1 = ?');
      valores.push(q.categoria);
    }
    if (q.estado === 'disponible') donde.push('o.disponible = 1');
    if (q.estado === 'agotado') donde.push('COALESCE(o.disponible, 0) = 0');
    if (q.estado === 'sin_foto') donde.push("p.imagen = ''");
  } else {
    if (q.q) {
      donde.push("(p.nombre_es LIKE ? ESCAPE '\\' OR p.nombre_en LIKE ? ESCAPE '\\')");
      const pt = comoPatron(q.q);
      valores.push(pt, pt);
    }
    if (q.categoria) {
      donde.push('p.categoria = ?');
      valores.push(q.categoria);
    }
    if (q.estado === 'disponible') donde.push('p.disponible = 1');
    if (q.estado === 'agotado') donde.push('p.disponible = 0');
    if (q.estado === 'sin_foto') donde.push("(p.imagen IS NULL OR p.imagen = '')");
  }
  const extra = donde.length ? ` AND ${donde.join(' AND ')}` : '';
  const sql = tienda
    ? `SELECT p.id, COALESCE(NULLIF(p.nombre_es, ''), p.nombre_en) AS nombre, p.categoria1 AS categoria,
              p.imagen, o.precio, o.precio_oferta, o.disponible, o.existencias, p.sku, p.codigo_barras,
              p.marca, x.origen
         FROM catalogo_productos p
         LEFT JOIN catalogo_ofertas o ON o.producto_id = p.id AND o.comercio_id = p.comercio_id
         LEFT JOIN catalogo_origen x ON x.producto_id = p.id
        WHERE p.comercio_id = ?${extra}
        ORDER BY p.categoria1, nombre LIMIT ? OFFSET ?`
    : `SELECT p.id, COALESCE(NULLIF(p.nombre_es, ''), p.nombre_en) AS nombre, p.categoria, p.imagen,
              p.precio_centavos AS precio, NULL AS precio_oferta, p.disponible, NULL AS existencias,
              NULL AS sku, NULL AS codigo_barras, NULL AS marca, NULL AS origen
         FROM platos p
        WHERE p.restaurante_id = ? AND p.eliminado = 0${extra}
        ORDER BY p.categoria, p.orden, nombre LIMIT ? OFFSET ?`;
  const { results } = await db
    .prepare(sql)
    .bind(...valores, PAGINA + 1, (q.pagina - 1) * PAGINA)
    .all<FilaLista>();
  const { results: categorias } = await db
    .prepare(
      tienda
        ? 'SELECT categoria1 AS nombre, COUNT(*) AS n FROM catalogo_productos WHERE comercio_id = ? GROUP BY categoria1 ORDER BY categoria1'
        : 'SELECT categoria AS nombre, COUNT(*) AS n FROM platos WHERE restaurante_id = ? AND eliminado = 0 GROUP BY categoria ORDER BY categoria',
    )
    .bind(rid)
    .all<{ nombre: string; n: number }>();
  const tasa = dinero.tasa?.bsPorUsd ?? null;
  return c.json({
    productos: results.slice(0, PAGINA).map((r) => {
      const precio = r.precio == null ? null : Number(r.precio_oferta ?? r.precio);
      const dos =
        precio == null ? { usd: null, bs: null } : enDosMonedas(precio, dinero.moneda, tasa);
      return {
        id: r.id,
        nombre: r.nombre,
        categoria: r.categoria,
        imagen: r.imagen ?? '',
        precio,
        precioAntes: r.precio_oferta != null && r.precio != null ? Number(r.precio) : null,
        precioUsd: dos.usd,
        precioBs: dos.bs,
        existencias: r.existencias == null ? null : Number(r.existencias),
        disponible: r.disponible === 1,
        sku: r.sku ?? '',
        codigoBarras: r.codigo_barras ?? '',
        marca: r.marca ?? '',
        origen: r.origen ?? 'divoox',
      };
    }),
    categorias: categorias.map((x) => ({ nombre: x.nombre, n: Number(x.n) })),
    hayMas: results.length > PAGINA,
    pagina: q.pagina,
    total: categorias.reduce((s, x) => s + Number(x.n), 0),
    moneda: dinero.moneda,
    tasa: dinero.tasa,
  });
});

perfilTienda.get('/admin/kyc/negocio/:id/pedidos', async (c) => {
  exigir(c, 'admin');
  c.header('cache-control', 'private, no-store');
  const db = base(c);
  const f = await negocioDelPerfil(db, c.req.param('id'));
  const q = z
    .object({ pagina: z.coerce.number().int().min(1).max(1000).default(1) })
    .parse(c.req.query());
  const dinero = await monedaYTasa(db, f.zona_id);
  if (!f.restaurante_id)
    return c.json({ pedidos: [], hayMas: false, pagina: q.pagina, moneda: dinero.moneda });
  const { results } = await db
    .prepare(
      `SELECT id, estado, total, metodo_pago, creado_en, lineas_json FROM pedidos
        WHERE restaurante_id = ? ORDER BY creado_en DESC LIMIT ? OFFSET ?`,
    )
    .bind(f.restaurante_id, PAGINA + 1, (q.pagina - 1) * PAGINA)
    .all<{
      id: string;
      estado: string;
      total: number;
      metodo_pago: string;
      creado_en: string;
      lineas_json: string;
    }>();
  const articulos = (j: string) => {
    try {
      const l = JSON.parse(j) as { cantidad?: number }[];
      return Array.isArray(l) ? l.reduce((s, x) => s + Number(x.cantidad ?? 1), 0) : 0;
    } catch {
      // Una línea vieja ilegible no tumba la lista: se cuenta como cero artículos.
      return 0;
    }
  };
  return c.json({
    pedidos: results.slice(0, PAGINA).map((r) => ({
      id: r.id,
      codigo: r.id.slice(0, 8).toUpperCase(),
      estado: r.estado,
      total: Number(r.total),
      metodoPago: r.metodo_pago,
      creadoEn: r.creado_en,
      articulos: articulos(r.lineas_json),
    })),
    hayMas: results.length > PAGINA,
    pagina: q.pagina,
    moneda: dinero.moneda,
  });
});
