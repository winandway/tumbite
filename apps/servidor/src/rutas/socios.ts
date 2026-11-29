import { Hono } from 'hono';
import { z } from 'zod';
import { TIPOS_ALTA, codigoBarrasValido, equivalenteLocal } from '@tumbite/compartido';
import type { Env } from '../env';
import { nuevoId, nuevoToken, sha256 } from '../cripto';
import { paisDeZona } from '../internacional/paises';
import {
  cuentaRestauranteVigente,
  filaPagoComida,
  responderPagoComida,
} from '../internacional/pagoComida';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { restauranteDeLaLlave } from './apiPos';
import { aceptarPedido, marcarListo } from './operacion';
import { negocioDelPerfil } from './perfilTienda';
import { tasaVigente } from './tasasReferencia';

/**
 * C-QRBOTT-SYNC (29 nov 2026, Richard; caso Villa Recarga) — todos los países. La API de socios de
 * Divoox para comercios: un sistema propio de la tienda (hoy QRBott, de Windoce LLC) se conecta con
 * una llave y manda su catálogo, lee los pedidos de Divoox y los acepta, los marca listos y confirma
 * el pago móvil. Es el mismo patrón que QRBott ya usa con Mercatren (el sistema de la tienda llama;
 * Divoox expone), recomendado por la sesión de QRBott (`~/Gerencia/QRBOTT-API-PARA-DIVOOX.md`):
 * QRBott no tiene API para terceros y no se abre su base.
 *
 * Panel del equipo (perfil de la tienda → Conexiones):
 * - `GET  /datos/admin/kyc/negocio/:id/conexiones` → estado de QRBott y del cobro por pago móvil.
 * - `POST /datos/admin/kyc/negocio/:id/conexiones/qrbott` `{ tipo? }` → crea la llave (se muestra UNA
 *   vez; se guarda solo su huella). Si el negocio no llenó su tienda, la crea «por aprobar» con su
 *   nombre, su zona y el tipo elegido. Una llave nueva revoca la anterior.
 * - `POST /datos/admin/kyc/negocio/:id/conexiones/qrbott/desconectar` → revoca la llave.
 *
 * API v1 (cabecera `x-api-key`, 120 llamadas por minuto por llave; documento
 * `docs/API-SOCIOS-QRBOTT-V1.md`):
 * - `GET  /datos/v1/socios/tienda`
 * - `PUT  /datos/v1/socios/productos` (hasta 500 por llamada; actualiza por el id del socio, nunca duplica)
 * - `POST /datos/v1/socios/productos/bajas` (se agotan; nunca se borran)
 * - `GET  /datos/v1/socios/pedidos?desde=`
 * - `POST /datos/v1/socios/pedidos/:id/aceptar` · `/listo` · `/pago`
 */
export const socios = new Hono<{ Bindings: Env; Variables: Variables }>();

export const PREFIJO_LLAVE_SOCIO = 'dvx_socio_';
const MAX_PRODUCTOS = 500;
const TIPOS_TIENDA = TIPOS_ALTA.filter((t) => t !== 'restaurante');

type Conexion = {
  id: string;
  restaurante_id: string;
  estado: string;
  clave_id: string | null;
  prefijo: string | null;
  tienda_externa_id: string | null;
  productos: number;
  ultima_sync_en: string | null;
  ultimo_resumen: string | null;
  ultimo_error: string | null;
  creado_en: string;
};

async function conexionDe(db: D1Database, rid: string) {
  return db
    .prepare(
      `SELECT x.*, k.prefijo FROM conexiones_comercio x LEFT JOIN claves_restaurante k ON k.id = x.clave_id
        WHERE x.restaurante_id = ? AND x.sistema = 'qrbott'`,
    )
    .bind(rid)
    .first<Conexion>();
}

const aConexion = (x: Conexion | null) =>
  x
    ? {
        estado: x.estado,
        prefijo: x.prefijo ?? '',
        tiendaExternaId: x.tienda_externa_id ?? '',
        productos: Number(x.productos ?? 0),
        ultimaSyncEn: x.ultima_sync_en,
        ultimoResumen: x.ultimo_resumen ? (JSON.parse(x.ultimo_resumen) as unknown) : null,
        ultimoError: x.ultimo_error ?? '',
        desde: x.creado_en,
      }
    : null;

// ───────────────────────── Panel del equipo ─────────────────────────

socios.get('/admin/kyc/negocio/:id/conexiones', async (c) => {
  exigir(c, 'admin');
  c.header('cache-control', 'private, no-store');
  const db = base(c);
  const f = await negocioDelPerfil(db, c.req.param('id'));
  const rid = f.restaurante_id;
  const { pais } = await paisDeZona(db, f.zona_id ?? '');
  const cuenta = rid ? await cuentaRestauranteVigente(db, rid, pais) : null;
  return c.json({
    tieneTienda: Boolean(rid),
    tipo: f.tipo_comercio ?? null,
    tiposTienda: TIPOS_TIENDA,
    qrbott: rid ? aConexion(await conexionDe(db, rid)) : null,
    pagoMovil: cuenta
      ? { banco: cuenta.banco, titular: cuenta.titular, verificacion: cuenta.verificacion }
      : null,
    pais,
  });
});

socios.post('/admin/kyc/negocio/:id/conexiones/qrbott', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ tipo: z.enum(TIPOS_TIENDA).optional() }));
  const db = base(c);
  const negocioId = c.req.param('id');
  const f = await negocioDelPerfil(db, negocioId);
  if (!f.zona_id)
    throw new ErrorDatos('Ponle la zona al negocio antes de conectar QRBott.', 'zona', 409);
  let rid = f.restaurante_id;
  if (rid && (f.tipo_comercio ?? 'restaurante') === 'restaurante')
    throw new ErrorDatos(
      'QRBott se conecta con tiendas (mercado, farmacia, ferretería…). Este negocio es un restaurante.',
      'tipo',
      409,
    );
  if (!rid) {
    if (!d.tipo) throw new ErrorDatos('Elige el tipo de negocio.', 'tipo');
    rid = nuevoId();
    await db
      .prepare(
        "INSERT INTO restaurantes (id, dueno_id, nombre, estado, zona_id, tipo_comercio) VALUES (?, ?, ?, 'pendiente', ?, ?)",
      )
      .bind(rid, negocioId, f.nombre, f.zona_id, d.tipo)
      .run();
  }
  const llave = `${PREFIJO_LLAVE_SOCIO}${nuevoToken()}`;
  const claveId = nuevoId();
  const anterior = await conexionDe(db, rid);
  await db.batch([
    ...(anterior?.clave_id
      ? [
          db
            .prepare(
              "UPDATE claves_restaurante SET revocada_en = datetime('now') WHERE id = ? AND revocada_en IS NULL",
            )
            .bind(anterior.clave_id),
        ]
      : []),
    db
      .prepare(
        'INSERT INTO claves_restaurante (id, restaurante_id, nombre, huella, prefijo, creado_por) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(claveId, rid, 'QRBott', await sha256(llave), llave.slice(0, 14), admin.id),
    db
      .prepare(
        `INSERT INTO conexiones_comercio (id, restaurante_id, sistema, estado, clave_id, creado_por)
         VALUES (?, ?, 'qrbott', 'esperando', ?, ?)
         ON CONFLICT (restaurante_id, sistema) DO UPDATE SET estado = 'esperando', clave_id = excluded.clave_id,
           ultimo_error = NULL, creado_por = excluded.creado_por, creado_en = datetime('now')`,
      )
      .bind(nuevoId(), rid, claveId, admin.id),
    db
      .prepare(
        "INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, 'conectar_qrbott', ?, ?)",
      )
      .bind(
        admin.id,
        negocioId,
        JSON.stringify({ restauranteId: rid, prefijo: llave.slice(0, 14) }),
      ),
  ]);
  // La única vez que se muestra completa: nunca se guarda en claro.
  return c.json({ llave, qrbott: aConexion(await conexionDe(db, rid)) }, 201);
});

socios.post('/admin/kyc/negocio/:id/conexiones/qrbott/desconectar', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const negocioId = c.req.param('id');
  const f = await negocioDelPerfil(db, negocioId);
  const x = f.restaurante_id ? await conexionDe(db, f.restaurante_id) : null;
  if (!x || x.estado === 'desconectada')
    throw new ErrorDatos('Esta tienda no tiene QRBott conectado.', undefined, 404);
  await db.batch([
    db
      .prepare(
        "UPDATE claves_restaurante SET revocada_en = datetime('now') WHERE id = ? AND revocada_en IS NULL",
      )
      .bind(x.clave_id),
    db.prepare("UPDATE conexiones_comercio SET estado = 'desconectada' WHERE id = ?").bind(x.id),
    db
      .prepare(
        "INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, 'desconectar_qrbott', ?, '{}')",
      )
      .bind(admin.id, negocioId),
  ]);
  return c.json({ qrbott: aConexion(await conexionDe(db, x.restaurante_id)) });
});

// ───────────────────────── API v1 de socios ─────────────────────────

async function tiendaDeLaLlave(c: Parameters<typeof base>[0]) {
  const rid = await restauranteDeLaLlave(c);
  const db = base(c);
  const r = await db
    .prepare(
      'SELECT id, nombre, tipo_comercio, zona_id, dueno_id, estado FROM restaurantes WHERE id = ?',
    )
    .bind(rid)
    .first<{
      id: string;
      nombre: string;
      tipo_comercio: string;
      zona_id: string;
      dueno_id: string;
      estado: string;
    }>();
  if (!r) throw new ErrorDatos('Invalid API key.', undefined, 401);
  const { pais, moneda } = await paisDeZona(db, r.zona_id);
  const t = pais === 'VE' ? await tasaVigente(db, pais) : null;
  return { db, r, pais, moneda, tasa: t };
}

socios.get('/v1/socios/tienda', async (c) => {
  const s = await tiendaDeLaLlave(c);
  const cuenta = await cuentaRestauranteVigente(s.db, s.r.id, s.pais);
  const x = await conexionDe(s.db, s.r.id);
  const resumen = x?.ultimo_resumen ? (JSON.parse(x.ultimo_resumen) as { cursor?: string }) : {};
  return c.json({
    store: {
      id: s.r.id,
      name: s.r.nombre,
      type: s.r.tipo_comercio,
      status: s.r.estado,
      country: s.pais,
      currency: s.moneda,
    },
    rate: s.tasa ? { bsPerUsd: s.tasa.tasa, date: s.tasa.fecha } : null,
    pagoMovil: cuenta ? { configured: true, bank: cuenta.banco } : { configured: false },
    catalogCursor: resumen.cursor ?? null,
  });
});

const VENTA = ['unidad', 'kilo', 'litro', 'metro'] as const;
const esquemaProductoSocio = z.object({
  id: z.string().trim().min(1).max(64),
  nombre: z.string().trim().min(1).max(100),
  descripcion: z.string().trim().max(1000).nullish(),
  categoria: z.string().trim().max(60).nullish(),
  marca: z.string().trim().max(100).nullish(),
  /** En dólares (unidades, hasta 4 decimales, como QRBott). */
  precioUsd: z.number().min(0).max(1_000_000),
  precioAntesUsd: z.number().min(0).max(1_000_000).nullish(),
  /** null, ausente o -1 = sin control de existencia. */
  existencia: z.number().int().min(-1).max(10_000_000).nullish(),
  codigoBarras: z.string().trim().max(32).nullish(),
  imagen: z.string().trim().max(500).nullish(),
  activo: z.boolean().default(true),
  ventaPor: z.enum(VENTA).default('unidad'),
});
type ProductoSocio = z.infer<typeof esquemaProductoSocio>;

/** El precio de QRBott (USD) a la unidad menor de la moneda de la tienda. */
export function precioDeSocio(usd: number, moneda: string, tasa: number | null): number {
  const centavos = Math.round(usd * 100);
  if (moneda === 'USD') return centavos;
  if (moneda === 'VES' && tasa) return equivalenteLocal(centavos, tasa);
  throw new ErrorDatos(
    `This store sells in ${moneda}; prices in USD can't be converted today.`,
    undefined,
    409,
  );
}

function sentenciasSocio(
  db: D1Database,
  rid: string,
  p: ProductoSocio,
  moneda: string,
  tasa: number | null,
) {
  const barras = p.codigoBarras && codigoBarrasValido(p.codigoBarras) ? p.codigoBarras : '';
  // El SKU de Divoox sale del id de QRBott: único por producto, nunca choca con otro de la tienda.
  const sku = `qrbott-${p.id}`;
  const imagen = p.imagen && /^https:\/\/\S+$/.test(p.imagen) ? p.imagen : '';
  const precio = precioDeSocio(p.precioUsd, moneda, tasa);
  const antes = p.precioAntesUsd ? precioDeSocio(p.precioAntesUsd, moneda, tasa) : null;
  // Con precio tachado mayor, la oferta es el precio de hoy y el tachado, el de antes.
  const [base_, oferta] = antes && antes > precio ? [antes, precio] : [precio, null];
  const peso = p.ventaPor === 'kilo';
  const unidad = p.ventaPor === 'litro' ? 'L' : p.ventaPor === 'metro' ? 'm' : 'each';
  const existencia = p.existencia == null || p.existencia < 0 ? null : p.existencia;
  const id = nuevoId();
  return [
    // El producto se busca primero por su id de QRBott; si no existe, se crea con un id nuevo.
    db
      .prepare(
        `INSERT INTO catalogo_productos (id, comercio_id, sku, codigo_barras, nombre_es, marca, tamano, unidad_tamano,
           categoria1, imagen, descripcion, vendido_por, peso_promedio, unidad_peso)
         VALUES (COALESCE((SELECT producto_id FROM catalogo_origen WHERE comercio_id = ?1 AND origen = 'qrbott' AND externo_id = ?2), ?3),
           ?1, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
         ON CONFLICT (id) DO UPDATE SET sku = excluded.sku, codigo_barras = excluded.codigo_barras,
           nombre_es = excluded.nombre_es, marca = excluded.marca, tamano = excluded.tamano,
           unidad_tamano = excluded.unidad_tamano, categoria1 = excluded.categoria1,
           imagen = CASE WHEN excluded.imagen <> '' THEN excluded.imagen ELSE catalogo_productos.imagen END,
           descripcion = excluded.descripcion, vendido_por = excluded.vendido_por,
           peso_promedio = excluded.peso_promedio, unidad_peso = excluded.unidad_peso,
           actualizado_en = datetime('now')`,
      )
      .bind(
        rid,
        p.id,
        id,
        sku,
        barras,
        p.nombre,
        p.marca ?? '',
        unidad === 'each' ? null : 1,
        unidad,
        p.categoria || 'General',
        imagen,
        p.descripcion ?? '',
        peso ? 'weight' : 'each',
        peso ? 1 : null,
        peso ? 'kg' : '',
      ),
    db
      .prepare(
        `INSERT INTO catalogo_origen (producto_id, comercio_id, origen, externo_id)
         SELECT id, ?1, 'qrbott', ?2 FROM catalogo_productos
          WHERE id = COALESCE((SELECT producto_id FROM catalogo_origen WHERE comercio_id = ?1 AND origen = 'qrbott' AND externo_id = ?2), ?3)
         ON CONFLICT (producto_id) DO UPDATE SET sincronizado_en = datetime('now')`,
      )
      .bind(rid, p.id, id),
    db
      .prepare(
        `INSERT INTO catalogo_ofertas (comercio_id, producto_id, precio, precio_oferta, disponible, existencias)
         SELECT ?1, producto_id, ?3, ?4, ?5, ?6 FROM catalogo_origen WHERE comercio_id = ?1 AND origen = 'qrbott' AND externo_id = ?2
         ON CONFLICT (comercio_id, producto_id) DO UPDATE SET precio = excluded.precio,
           precio_oferta = excluded.precio_oferta, disponible = excluded.disponible,
           existencias = excluded.existencias, agotado_hasta = NULL, actualizado_en = datetime('now')`,
      )
      .bind(rid, p.id, base_, oferta, p.activo && existencia !== 0 ? 1 : 0, existencia),
  ];
}

async function anotarSync(
  db: D1Database,
  rid: string,
  resumen: Record<string, unknown>,
  error: string | null,
  tiendaExterna?: string,
) {
  const n = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM catalogo_origen WHERE comercio_id = ? AND origen = 'qrbott'",
    )
    .bind(rid)
    .first<{ n: number }>();
  await db
    .prepare(
      `UPDATE conexiones_comercio SET estado = 'conectada', ultima_sync_en = datetime('now'), productos = ?,
         ultimo_resumen = ?, ultimo_error = ?, tienda_externa_id = COALESCE(?, tienda_externa_id)
       WHERE restaurante_id = ? AND sistema = 'qrbott' AND estado <> 'desconectada'`,
    )
    .bind(Number(n?.n ?? 0), JSON.stringify(resumen), error, tiendaExterna ?? null, rid)
    .run();
}

socios.put('/v1/socios/productos', async (c) => {
  const s = await tiendaDeLaLlave(c);
  if (s.r.tipo_comercio === 'restaurante')
    throw new ErrorDatos(
      'This store is a restaurant: its menu is managed in Divoox Merchant.',
      undefined,
      409,
    );
  const d = await leerCuerpo(
    c,
    z.object({
      tiendaId: z.string().trim().max(64).optional(),
      /** El `updated_at` más nuevo de este lote en QRBott: de ahí sigue la próxima vez. */
      cursor: z.string().trim().max(40).optional(),
      productos: z.array(z.unknown()).min(1).max(MAX_PRODUCTOS),
    }),
  );
  const errores: { indice: number; id: string; error: string }[] = [];
  const buenos: ProductoSocio[] = [];
  d.productos.forEach((x, i) => {
    const r = esquemaProductoSocio.safeParse(x);
    if (r.success) buenos.push(r.data);
    else
      errores.push({
        indice: i,
        id: String((x as { id?: unknown })?.id ?? ''),
        error: r.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
      });
  });
  const tasa = s.tasa?.tasa ?? null;
  const ids = buenos.map((p) => p.id);
  const existentes = new Set<string>();
  for (let i = 0; i < ids.length; i += 90) {
    const trozo = ids.slice(i, i + 90);
    const { results } = await s.db
      .prepare(
        `SELECT externo_id FROM catalogo_origen WHERE comercio_id = ? AND origen = 'qrbott' AND externo_id IN (${trozo.map(() => '?').join(',')})`,
      )
      .bind(s.r.id, ...trozo)
      .all<{ externo_id: string }>();
    for (const x of results) existentes.add(x.externo_id);
  }
  const sentencias: D1PreparedStatement[] = [];
  for (const p of buenos) sentencias.push(...sentenciasSocio(s.db, s.r.id, p, s.moneda, tasa));
  for (let i = 0; i < sentencias.length; i += 90) await s.db.batch(sentencias.slice(i, i + 90));
  const resumen = {
    creados: buenos.filter((p) => !existentes.has(p.id)).length,
    actualizados: buenos.filter((p) => existentes.has(p.id)).length,
    errores: errores.length,
    ...(d.cursor ? { cursor: d.cursor } : {}),
  };
  await anotarSync(
    s.db,
    s.r.id,
    resumen,
    errores.length ? `${errores.length} productos con error` : null,
    d.tiendaId,
  );
  return c.json({ ...resumen, detalleErrores: errores.slice(0, 100) });
});

socios.post('/v1/socios/productos/bajas', async (c) => {
  const s = await tiendaDeLaLlave(c);
  const d = await leerCuerpo(
    c,
    z.object({ ids: z.array(z.string().trim().min(1).max(64)).min(1).max(MAX_PRODUCTOS) }),
  );
  let agotados = 0;
  for (let i = 0; i < d.ids.length; i += 90) {
    const trozo = d.ids.slice(i, i + 90);
    const r = await s.db
      .prepare(
        `UPDATE catalogo_ofertas SET disponible = 0, agotado_hasta = NULL, actualizado_en = datetime('now')
          WHERE comercio_id = ? AND producto_id IN (SELECT producto_id FROM catalogo_origen
            WHERE comercio_id = ? AND origen = 'qrbott' AND externo_id IN (${trozo.map(() => '?').join(',')}))`,
      )
      .bind(s.r.id, s.r.id, ...trozo)
      .run();
    agotados += r.meta.changes ?? 0;
  }
  const previo = await conexionDe(s.db, s.r.id);
  const antes = previo?.ultimo_resumen ? (JSON.parse(previo.ultimo_resumen) as object) : {};
  await anotarSync(s.db, s.r.id, { ...antes, bajas: agotados }, null);
  return c.json({ agotados });
});

/** Las líneas del pedido; una línea ilegible no frena la lista (el pedido sale sin artículos). */
function lineasDe(json: string): Record<string, unknown>[] {
  try {
    const l = JSON.parse(json) as unknown;
    return Array.isArray(l) ? (l as Record<string, unknown>[]) : [];
  } catch {
    console.error('socios: pedido con líneas ilegibles');
    return [];
  }
}

/** Los estados de Divoox con el nombre que usa QRBott en su caja. */
export const ESTADO_QRBOTT: Record<string, string> = {
  pagado: 'nuevo',
  aceptado: 'en_proceso',
  listo: 'listo',
  en_camino: 'enviado',
  entregado: 'completado',
  cancelado: 'cancelado',
};
const PAGO_QRBOTT: Record<string, string> = {
  esperando_conductor: 'esperando',
  por_pagar: 'esperando',
  reportado: 'por_confirmar',
  confirmado: 'confirmado',
  no_llego: 'no_llego',
};
const nombreDe = (tabla: Record<string, string>, clave: string) =>
  new Map(Object.entries(tabla)).get(clave) ?? clave;

/**
 * C-QRBOTT-FIRMA: lo que QRBott cambia en un pedido va firmado. Firma = HMAC-SHA256 del cuerpo crudo
 * con la huella SHA-256 (hex) de la llave como secreto: QRBott la calcula con su llave; Divoox solo
 * guarda esa huella. Cabecera `x-firma` en hexadecimal.
 */
export async function firmaSocio(cuerpo: string, llave: string) {
  const secreto = await sha256(llave);
  const k = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secreto),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const f = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(cuerpo));
  return [...new Uint8Array(f)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

type FilaPedidoSocio = {
  id: string;
  estado: string;
  lineas_json: string;
  total: number;
  notas: string | null;
  metodo_pago: string;
  creado_en: string;
  aceptado_en: string | null;
  listo_en: string | null;
};

socios.get('/v1/socios/pedidos', async (c) => {
  const s = await tiendaDeLaLlave(c);
  const q = z.object({ desde: z.string().trim().max(32).default('') }).parse(c.req.query());
  const { results } = await s.db
    .prepare(
      `SELECT id, estado, lineas_json, total, notas, metodo_pago, creado_en, aceptado_en, listo_en FROM pedidos
        WHERE restaurante_id = ? AND estado <> 'pago_pendiente'
          AND (creado_en > ? OR estado IN ('pagado', 'aceptado', 'listo', 'en_camino'))
        ORDER BY creado_en LIMIT 100`,
    )
    .bind(s.r.id, q.desde || '0000')
    .all<FilaPedidoSocio>();
  const { results: origen } = await s.db
    .prepare(
      "SELECT producto_id, externo_id FROM catalogo_origen WHERE comercio_id = ? AND origen = 'qrbott'",
    )
    .bind(s.r.id)
    .all<{ producto_id: string; externo_id: string }>();
  const externo = new Map(origen.map((x) => [x.producto_id, x.externo_id]));
  const pedidos = [];
  for (const f of results) {
    const lineas = lineasDe(f.lineas_json);
    const pago = await filaPagoComida(s.db, f.id);
    pedidos.push({
      id: f.id,
      code: f.id.slice(0, 8).toUpperCase(),
      status: f.estado,
      statusQrbott: nombreDe(ESTADO_QRBOTT, f.estado),
      total: Number(f.total),
      currency: s.moneda,
      notes: f.notas ?? '',
      items: lineas.map((l) => {
        const pid = String(l.productoId ?? l.platoId ?? '');
        return {
          productId: externo.get(pid) ?? null,
          divooxProductId: pid,
          name: String(l.nombreEs ?? l.nombre ?? ''),
          quantity: Number(l.cantidad ?? 1),
          unitPrice: l.precio == null ? null : Number(l.precio),
        };
      }),
      payment: pago
        ? {
            method: 'pago_movil',
            status: pago.estado,
            statusQrbott: nombreDe(PAGO_QRBOTT, pago.estado),
            reference: pago.referencia ?? '',
            amount: Number(pago.monto),
            currency: pago.moneda,
          }
        : { method: f.metodo_pago, status: 'no_aplica' },
      createdAt: f.creado_en,
      acceptedAt: f.aceptado_en,
      readyAt: f.listo_en,
    });
  }
  return c.json({
    orders: pedidos,
    next: results.length ? results[results.length - 1]!.creado_en : q.desde || null,
  });
});

socios.post('/v1/socios/pedidos/:id/aceptar', async (c) => {
  const s = await tiendaDeLaLlave(c);
  const { prepMinutes } = await leerCuerpo(
    c,
    z.object({ prepMinutes: z.number().int().min(5).max(120).default(15) }),
  );
  await aceptarPedido(c.env, s.db, c.req.param('id'), s.r.id, prepMinutes);
  return c.json({ ok: true });
});

socios.post('/v1/socios/pedidos/:id/listo', async (c) => {
  const s = await tiendaDeLaLlave(c);
  await marcarListo(c.env, s.db, c.req.param('id'), s.r.id);
  return c.json({ ok: true });
});

/**
 * QRBott devuelve el estado del pedido con su nombre, firmado (C-QRBOTT-FIRMA): `en_proceso` lo acepta,
 * `listo` lo deja listo para el conductor; `enviado` y `completado` los marca el reparto de Divoox
 * (se reciben sin cambiar nada). Cancelar un pedido de Divoox se pide al equipo, nunca desde afuera.
 */
socios.post('/v1/socios/pedidos/:id/estado', async (c) => {
  const s = await tiendaDeLaLlave(c);
  const crudo = await c.req.text();
  const firma = c.req.header('x-firma') ?? '';
  if (!firma || firma !== (await firmaSocio(crudo, c.req.header('x-api-key') ?? '')))
    throw new ErrorDatos('Invalid signature.', undefined, 401);
  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(crudo) as unknown;
  } catch {
    throw new ErrorDatos('Invalid JSON.', undefined, 400);
  }
  const d = z
    .object({
      estado: z.enum(['nuevo', 'en_proceso', 'listo', 'enviado', 'completado', 'cancelado']),
      prepMinutes: z.number().int().min(5).max(120).default(15),
    })
    .safeParse(cuerpo);
  if (!d.success) throw new ErrorDatos('Invalid estado.', 'estado', 400);
  const id = c.req.param('id');
  const { estado, prepMinutes } = d.data;
  if (estado === 'cancelado')
    throw new ErrorDatos(
      'Divoox orders are canceled by the Divoox team: write to support with the order code.',
      'estado',
      409,
    );
  if (estado === 'en_proceso') await aceptarPedido(c.env, s.db, id, s.r.id, prepMinutes);
  else if (estado === 'listo') await marcarListo(c.env, s.db, id, s.r.id);
  else return c.json({ ok: true, cambio: false });
  return c.json({ ok: true, cambio: true });
});

/** El cajero confirma en su sistema si le llegó el pago móvil (la misma regla que «Me llegó»). */
socios.post('/v1/socios/pedidos/:id/pago', async (c) => {
  const s = await tiendaDeLaLlave(c);
  const { llego } = await leerCuerpo(c, z.object({ llego: z.boolean() }));
  await responderPagoComida(c.env, s.db, {
    pedidoId: c.req.param('id'),
    rid: s.r.id,
    actorId: s.r.dueno_id,
    llego,
  });
  return c.json({ ok: true });
});
