import { Hono, type Context } from 'hono';
import { z } from 'zod';
import {
  MAX_BOTELLONES_VIAJE,
  MODOS_AGUA,
  RADIO_LLEGADA_M,
  TRAMOS_RECARGA,
  aguaDelPais,
  formatearMonto,
  metrosEntre,
  modoPermitido,
  nombreBotellon,
  skuAgua,
  tamanoDeSku,
  type Idioma,
} from '@tumbite/compartido';
import { type FilaRecarga, modoAguaDe, pasarEtapa, recargaDe } from '../agua';
import { despuesDelCargo } from '../cancelacionCredito';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { anotarGpsFoto, guardarFoto } from '../fotoLimpia';
import { abrirIncidencia } from '../internacional/bandeja';
import { sentenciaDescontar } from '../internacional/libro';
import { cuentaRestaurante } from '../internacional/pagoComida';
import { paisDeZona } from '../internacional/paises';
import { anotarEvento, cancelarConReembolso } from '../manager';
import { notificar } from '../notificaciones';
import { operacionDePedido } from '../pagoDividido';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { exigirMiRestaurante } from './catalogo';
import { avisarAlCliente, leerFoto, lejos, minutosEsperaAusente, miFicha } from './operacion';
import { esquemaProducto, sentenciasProducto } from './tiendas';

/**
 * C-AGUA-RECARGA (9 dic 2026, Richard) — las rutas. Todos los países (los modos por país viven en
 * packages/compartido/src/agua.ts). Ficha: docs/investigaciones-rea/2026-12-09-agua-botellon-recarga.md.
 *
 * - Merchant: el modo (recarga o venta) y el precio de cada tamaño de botellón.
 * - Repartidor: las tres paradas de la recarga (recoger vacíos con foto o código, dejarlos en la
 *   recargadora, y —si la recargadora no pudo— devolverlos). Recibir los llenos y entregarlos usa el
 *   camino de siempre (foto de recogida y entrega con foto y deslizador).
 * - Recargadora: «no pude recargar». «Llenos» es su botón «Listo» de siempre.
 * - Cliente: cancelar antes de que recojan los vacíos, ver la foto de sus vacíos.
 */
type Ctx = Context<{ Bindings: Env; Variables: Variables }>;
export const agua = new Hono<{ Bindings: Env; Variables: Variables }>();

const corto = (id: string) => id.slice(0, 4).toUpperCase();
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// ======================= Avisos =======================

type Aviso = { titulo: string; cuerpo: string };
export const AVISOS_AGUA = {
  /** A la recargadora: el repartidor ya lleva los vacíos (lo que pidió Richard). */
  vendedorEnCamino: (i: Idioma, id: string, n: number): Aviso =>
    i === 'en'
      ? {
          titulo: `Order #${id}: empty jugs on the way`,
          cuerpo: `The courier picked up ${plural(n, 'empty jug', 'empty jugs')} and is heading to you to refill.`,
        }
      : {
          titulo: `Pedido #${id}: van los vacíos`,
          cuerpo: `El repartidor recogió ${plural(n, 'botellón vacío', 'botellones vacíos')} y va a tu recargadora.`,
        },
  vendedorRecibio: (i: Idioma, id: string, n: number): Aviso =>
    i === 'en'
      ? {
          titulo: `Order #${id}: refill now`,
          cuerpo: `You received ${plural(n, 'empty jug', 'empty jugs')}. Fill them and mark the order as full.`,
        }
      : {
          titulo: `Pedido #${id}: a recargar`,
          cuerpo: `Recibiste ${plural(n, 'botellón vacío', 'botellones vacíos')}. Llénalos y marca el pedido como lleno.`,
        },
  vendedorCancelado: (i: Idioma, id: string): Aviso =>
    i === 'en'
      ? { titulo: `Order #${id} was canceled`, cuerpo: 'There are no empty jugs to refill.' }
      : { titulo: `El pedido #${id} se canceló`, cuerpo: 'No hay botellones que recargar.' },
  clienteEnPuerta: (i: Idioma, n: number): Aviso =>
    i === 'en'
      ? {
          titulo: 'Your courier is at your door',
          cuerpo: `Hand over ${plural(n, 'empty jug', 'empty jugs')} and tell them the code in your app.`,
        }
      : {
          titulo: 'Tu repartidor está en tu puerta',
          cuerpo: `Entrégale ${plural(n, 'botellón vacío', 'botellones vacíos')} y dile el código de tu app.`,
        },
  clienteRecogidos: (i: Idioma, n: number, comercio: string): Aviso =>
    i === 'en'
      ? {
          titulo: 'Empty jugs picked up',
          cuerpo: `${plural(n, 'jug', 'jugs')} on the way to ${comercio} to be refilled.`,
        }
      : {
          titulo: 'Recogimos tus vacíos',
          cuerpo: `${plural(n, 'botellón va', 'botellones van')} a ${comercio} para recargar.`,
        },
  clienteEnRecargadora: (i: Idioma, comercio: string): Aviso =>
    i === 'en'
      ? { titulo: 'Refilling your water', cuerpo: `Your jugs are at ${comercio}, being refilled.` }
      : {
          titulo: 'Recargando tu agua',
          cuerpo: `Tus botellones están en ${comercio}, recargándose.`,
        },
  sinRecargaCliente: (i: Idioma, comercio: string): Aviso =>
    i === 'en'
      ? {
          titulo: 'We couldn’t refill your jugs',
          cuerpo: `${comercio} couldn’t refill them. Your courier is bringing them back and you won’t be charged.`,
        }
      : {
          titulo: 'No se pudo recargar',
          cuerpo: `${comercio} no pudo llenarlos. Tu repartidor te los devuelve y no se te cobra.`,
        },
  sinRecargaRepartidor: (i: Idioma, id: string): Aviso =>
    i === 'en'
      ? {
          titulo: `Order #${id}: return the empty jugs`,
          cuerpo:
            'The refill station couldn’t refill them. Take them back to the customer; your trip is paid.',
        }
      : {
          titulo: `Pedido #${id}: devuelve los vacíos`,
          cuerpo: 'La recargadora no pudo llenarlos. Devuélveselos al cliente; tu viaje se paga.',
        },
  repartidorCancelado: (i: Idioma, id: string, cargo: string | null): Aviso =>
    i === 'en'
      ? {
          titulo: `Order #${id} was canceled`,
          cuerpo: cargo
            ? `The customer canceled. We credited you ${cargo} for the trip.`
            : 'The customer canceled before you were on the way.',
        }
      : {
          titulo: `El pedido #${id} se canceló`,
          cuerpo: cargo
            ? `El cliente canceló. Te acreditamos ${cargo} por el viaje.`
            : 'El cliente canceló antes de que salieras.',
        },
  clienteNoEntrego: (i: Idioma, cargo: string | null): Aviso =>
    i === 'en'
      ? {
          titulo: 'Refill canceled',
          cuerpo: cargo
            ? `Your courier waited and didn’t receive the empty jugs. A ${cargo} cancellation fee applies.`
            : 'Your courier waited and didn’t receive the empty jugs.',
        }
      : {
          titulo: 'Recarga cancelada',
          cuerpo: cargo
            ? `Tu repartidor esperó y no recibió los botellones vacíos. Se cobra ${cargo} de cancelación.`
            : 'Tu repartidor esperó y no recibió los botellones vacíos.',
        },
  devueltosCliente: (i: Idioma): Aviso =>
    i === 'en'
      ? { titulo: 'Jugs returned', cuerpo: 'Your empty jugs are back. You were not charged.' }
      : {
          titulo: 'Te devolvimos tus vacíos',
          cuerpo: 'Tus botellones vacíos están de vuelta. No se te cobró.',
        },
};

async function filaAviso(db: D1Database, pedidoId: string) {
  return db
    .prepare(
      `SELECT p.cliente_id, p.repartidor_id, r.dueno_id, r.nombre AS comercio,
              (SELECT botellones FROM recargas_pedido rp WHERE rp.pedido_id = p.id) AS botellones
         FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ?`,
    )
    .bind(pedidoId)
    .first<{
      cliente_id: string;
      repartidor_id: string | null;
      dueno_id: string;
      comercio: string;
      botellones: number | null;
    }>();
}

/** Avisos de un paso de la recarga a quien corresponde. Nunca frena la operación. */
export async function avisarRecarga(
  env: Env,
  db: D1Database,
  pedidoId: string,
  paso: 'en_puerta' | 'vacios' | 'en_recargadora' | 'sin_recarga' | 'devueltos',
): Promise<void> {
  try {
    const f = await filaAviso(db, pedidoId);
    if (!f) return;
    const n = Number(f.botellones ?? 1);
    const datos = { pedidoId, tipo: 'pedido', paso: `recarga_${paso}` };
    const a = async (
      para: string | null,
      app: 'cliente' | 'repartidor' | 'restaurante',
      aviso: (i: Idioma) => Aviso,
    ) => {
      if (para) await notificar(env, db, { id: para, app }, (i) => ({ ...aviso(i), datos }));
    };
    const id = corto(pedidoId);
    switch (paso) {
      case 'en_puerta':
        return await a(f.cliente_id, 'cliente', (i) => AVISOS_AGUA.clienteEnPuerta(i, n));
      case 'vacios':
        await a(f.dueno_id, 'restaurante', (i) => AVISOS_AGUA.vendedorEnCamino(i, id, n));
        return await a(f.cliente_id, 'cliente', (i) =>
          AVISOS_AGUA.clienteRecogidos(i, n, f.comercio),
        );
      case 'en_recargadora':
        await a(f.dueno_id, 'restaurante', (i) => AVISOS_AGUA.vendedorRecibio(i, id, n));
        return await a(f.cliente_id, 'cliente', (i) =>
          AVISOS_AGUA.clienteEnRecargadora(i, f.comercio),
        );
      case 'sin_recarga':
        await a(f.repartidor_id, 'repartidor', (i) => AVISOS_AGUA.sinRecargaRepartidor(i, id));
        return await a(f.cliente_id, 'cliente', (i) =>
          AVISOS_AGUA.sinRecargaCliente(i, f.comercio),
        );
      case 'devueltos':
        return await a(f.cliente_id, 'cliente', (i) => AVISOS_AGUA.devueltosCliente(i));
    }
  } catch (e) {
    console.error('agua: aviso de la recarga', paso, pedidoId, e);
  }
}

// ======================= Merchant: modo y precios =======================

async function comercioAgua(c: Ctx, minimo: 'staff' | 'manager') {
  const id = await exigirMiRestaurante(c, minimo);
  const db = base(c);
  const r = await db
    .prepare('SELECT tipo_comercio, zona_id FROM restaurantes WHERE id = ?')
    .bind(id)
    .first<{ tipo_comercio: string; zona_id: string }>();
  const { pais, moneda } = await paisDeZona(db, r?.zona_id ?? '');
  return { id, db, tipo: r?.tipo_comercio ?? 'restaurante', pais, moneda };
}

async function vistaComercio(c: Ctx) {
  const t = await comercioAgua(c, 'staff');
  const conf = aguaDelPais(t.pais);
  const modo = (await modoAguaDe(t.db, t.id, t.tipo)) ?? conf.modos[0]!;
  const { results } = await t.db
    .prepare(
      `SELECT p.sku, p.imagen, o.precio, o.disponible FROM catalogo_productos p
         LEFT JOIN catalogo_ofertas o ON o.producto_id = p.id AND o.comercio_id = p.comercio_id
        WHERE p.comercio_id = ? AND p.sku LIKE 'AGUA-%'`,
    )
    .bind(t.id)
    .all<{
      sku: string;
      imagen: string | null;
      precio: number | null;
      disponible: number | null;
    }>();
  const porTamano = new Map(results.map((r) => [tamanoDeSku(r.sku), r]));
  return {
    esAgua: t.tipo === 'agua',
    modo,
    modos: conf.modos,
    pais: t.pais,
    moneda: t.moneda,
    maxBotellones: MAX_BOTELLONES_VIAJE,
    tramos: TRAMOS_RECARGA,
    tamanos: conf.tamanos.map((x) => {
      const f = porTamano.get(x.id);
      return {
        id: x.id,
        litros: x.litros,
        nombreEs: x.es,
        nombreEn: x.en,
        precio: f?.precio == null ? null : Number(f.precio),
        disponible: Number(f?.disponible ?? 0) === 1,
        imagen: f?.imagen ?? '',
      };
    }),
  };
}

agua.get('/mi-restaurante/agua', async (c) => c.json(await vistaComercio(c)));

const esquemaAgua = z.object({
  modo: z.enum(MODOS_AGUA),
  tamanos: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(20),
        precio: z.number().int().min(0).max(100_000_000),
        disponible: z.boolean(),
        // C-AGUA-FOTO (14 dic 2026): la foto del botellón, como la sube la carga rápida. Vacía = se
        // queda la que ya tenía.
        imagen: z.string().trim().max(500).optional(),
      }),
    )
    .min(1)
    .max(10),
});

/**
 * Guarda el modo y los botellones del comercio. Cada tamaño es un producto de su catálogo con un SKU
 * fijo (AGUA-<tamaño>): así el cliente los compra con la vitrina y el carrito de siempre.
 */
agua.put('/mi-restaurante/agua', async (c) => {
  const t = await comercioAgua(c, 'manager');
  const d = await leerCuerpo(c, esquemaAgua);
  if (t.tipo !== 'agua')
    throw new ErrorDatos(
      'Primero elige «Agua en botellón» como el tipo de tu negocio.',
      'tipo',
      409,
    );
  if (!modoPermitido(t.pais, d.modo))
    throw new ErrorDatos('Ese modo todavía no está disponible en tu país.', 'modo', 409);
  const conf = aguaDelPais(t.pais);
  const tamanos = new Map(conf.tamanos.map((x) => [x.id, x]));
  for (const x of d.tamanos)
    if (!tamanos.has(x.id))
      throw new ErrorDatos('Ese tamaño de botellón no existe.', 'tamanos', 422);
  const activos = d.tamanos.filter((x) => x.disponible);
  if (!activos.length)
    throw new ErrorDatos('Activa al menos un tamaño de botellón con su precio.', 'tamanos', 422);
  if (activos.some((x) => x.precio <= 0))
    throw new ErrorDatos('Escribe el precio de cada botellón que tienes activo.', 'tamanos', 422);
  const sentencias = d.tamanos.flatMap((x) => {
    const tam = tamanos.get(x.id)!;
    const entrada = esquemaProducto.parse({
      sku: skuAgua(x.id),
      nombreEs: nombreBotellon(tam, d.modo, 'es'),
      nombreEn: nombreBotellon(tam, d.modo, 'en'),
      tamano: tam.galones ?? tam.litros,
      unidadTamano: tam.galones ? 'gal' : 'L',
      categoria1: conf.pasillo,
      precio: x.precio,
      disponible: x.disponible,
      imagen: x.imagen ?? '',
      pasillo: conf.pasillo,
      descripcion:
        d.modo === 'recarga'
          ? 'Recargamos tu botellón: lo buscamos vacío en tu casa y te lo traemos lleno.'
          : '',
    });
    return sentenciasProducto(t.db, t.id, entrada, nuevoId());
  });
  await t.db.batch([
    t.db
      .prepare(
        `INSERT INTO agua_comercios (comercio_id, modo) VALUES (?1, ?2)
         ON CONFLICT(comercio_id) DO UPDATE SET modo = ?2, actualizado_en = datetime('now')`,
      )
      .bind(t.id, d.modo),
    ...sentencias,
  ]);
  return c.json(await vistaComercio(c));
});

// ======================= Repartidor: las paradas =======================

type FilaPedidoAgua = {
  id: string;
  estado: string;
  cliente_id: string;
  repartidor_id: string | null;
  restaurante_id: string;
  zona_id: string;
  envio: number;
  pago_repartidor: number;
  moneda: string;
  lat: number | null;
  lng: number | null;
  rest_lat: number | null;
  rest_lng: number | null;
};

async function pedidoAgua(db: D1Database, id: string) {
  const p = await db
    .prepare(
      `SELECT p.id, p.estado, p.cliente_id, p.repartidor_id, p.restaurante_id, p.zona_id, p.envio,
              p.pago_repartidor, p.moneda, p.lat, p.lng, r.lat AS rest_lat, r.lng AS rest_lng
         FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ?`,
    )
    .bind(id)
    .first<FilaPedidoAgua>();
  const r = p ? await recargaDe(db, id) : null;
  if (!p || !r) throw new ErrorDatos('Ese pedido no es una recarga de agua.', undefined, 404);
  return { p, r };
}

async function miRecarga(c: Ctx) {
  const { u, db } = await miFicha(c);
  const { p, r } = await pedidoAgua(db, c.req.param('id') ?? '');
  if (p.repartidor_id !== u.id)
    throw new ErrorDatos('Este pedido no está contigo.', undefined, 409);
  return { u, db, p, r };
}

const punto = z.object({ lat: z.number().finite(), lng: z.number().finite() });
const aPunto = (lat: number | null, lng: number | null) =>
  lat == null || lng == null ? null : { lat: Number(lat), lng: Number(lng) };
const metrosA = (donde: { lat: number; lng: number }, a: { lat: number; lng: number } | null) =>
  a ? Math.round(metrosEntre(donde, a)) : null;

/** Parada 1: «Llegué» a la casa del cliente por los vacíos (GPS dentro del radio de llegada). */
agua.post('/repartidor/pedidos/:id/recarga/llegue', async (c) => {
  const { db, p, r } = await miRecarga(c);
  const d = await leerCuerpo(c, punto);
  if (r.etapa !== 'ir_cliente' || p.estado !== 'aceptado')
    throw new ErrorDatos('Ya recogiste los botellones vacíos de este pedido.', undefined, 409);
  const metros = metrosA(d, aPunto(p.lat, p.lng));
  if (metros == null)
    throw new ErrorDatos('La dirección del cliente no tiene ubicación en el mapa.', undefined, 409);
  if (metros > RADIO_LLEGADA_M) return c.json({ llegue: false, metros, radio: RADIO_LLEGADA_M });
  const u = await db
    .prepare(
      "UPDATE recargas_pedido SET llego_cliente_en = datetime('now') WHERE pedido_id = ? AND llego_cliente_en IS NULL",
    )
    .bind(p.id)
    .run();
  if (u.meta.changes) {
    await anotarEvento(db, p.id, 'recarga_llego_cliente', `${metros} m`);
    await avisarRecarga(c.env, db, p.id, 'en_puerta');
  }
  return c.json({ llegue: true, metros, radio: RADIO_LLEGADA_M });
});

async function vaciosRecogidos(
  c: Ctx,
  db: D1Database,
  p: FilaPedidoAgua,
  extra: { foto: string | null; metros: number | null; como: 'foto' | 'codigo' },
) {
  const ok = await pasarEtapa(
    db,
    p.id,
    'ir_cliente',
    'vacios_recogidos',
    ", vacios_en = datetime('now'), foto_vacios = ?, vacios_metros = ?, llego_cliente_en = COALESCE(llego_cliente_en, datetime('now'))",
    [extra.foto, extra.metros],
  );
  if (!ok) return false;
  await anotarEvento(db, p.id, 'recarga_vacios_recogidos', extra.como);
  await avisarRecarga(c.env, db, p.id, 'vacios');
  return true;
}

/** Parada 1 con foto: la foto de los botellones vacíos en la puerta del cliente (con el GPS de la foto). */
agua.post('/repartidor/pedidos/:id/recarga/vacios', async (c) => {
  const { db, p, r } = await miRecarga(c);
  if (r.etapa !== 'ir_cliente' || p.estado !== 'aceptado')
    return c.json({ ok: true, etapa: r.etapa });
  const foto = await leerFoto(c);
  const metros = metrosA(foto.donde, aPunto(p.lat, p.lng));
  if (lejos(metros))
    throw new ErrorDatos(
      'Todavía no estás en la casa del cliente. Acércate y vuelve a tomar la foto.',
      undefined,
      409,
    );
  const clave = `evidencias/${p.id}/vacios-${nuevoId()}`;
  const { gps } = await guardarFoto(foto.bucket, clave, foto.bytes, foto.tipo, {
    cacheControl: 'private, no-store',
  });
  if (gps) await anotarGpsFoto(db, clave, gps);
  await vaciosRecogidos(c, db, p, { foto: clave, metros, como: 'foto' });
  return c.json({ ok: true, etapa: 'vacios_recogidos' });
});

/** Parada 1 con código: el cliente le dicta los cuatro dígitos de su app al entregar los vacíos. */
agua.post('/repartidor/pedidos/:id/recarga/vacios-codigo', async (c) => {
  const { db, p, r } = await miRecarga(c);
  const d = await leerCuerpo(
    c,
    punto.extend({
      codigo: z
        .string()
        .trim()
        .regex(/^\d{4}$/, 'El código tiene cuatro números.'),
    }),
  );
  if (r.etapa !== 'ir_cliente' || p.estado !== 'aceptado')
    return c.json({ ok: true, etapa: r.etapa });
  const metros = metrosA(d, aPunto(p.lat, p.lng));
  if (lejos(metros))
    throw new ErrorDatos(
      'Todavía no estás en la casa del cliente. Acércate y vuelve a intentar.',
      undefined,
      409,
    );
  if (d.codigo !== r.codigo)
    throw new ErrorDatos(
      'Ese código no es el de este pedido. Pídele al cliente el código que sale en su app.',
      'codigo',
      422,
    );
  await vaciosRecogidos(c, db, p, { foto: null, metros, como: 'codigo' });
  return c.json({ ok: true, etapa: 'vacios_recogidos' });
});

/** Parada 2: dejó los vacíos en la recargadora (GPS en el local). La recargadora recibe el aviso. */
agua.post('/repartidor/pedidos/:id/recarga/entregue', async (c) => {
  const { db, p, r } = await miRecarga(c);
  const d = await leerCuerpo(c, punto);
  if (r.etapa === 'en_recargadora' || r.etapa === 'llenos')
    return c.json({ ok: true, etapa: r.etapa });
  if (r.etapa !== 'vacios_recogidos')
    throw new ErrorDatos(
      'Primero recoge los botellones vacíos en la casa del cliente.',
      undefined,
      409,
    );
  const metros = metrosA(d, aPunto(p.rest_lat, p.rest_lng));
  if (lejos(metros))
    throw new ErrorDatos(
      'Todavía no estás en la recargadora. Acércate y vuelve a intentar.',
      undefined,
      409,
    );
  const ok = await pasarEtapa(
    db,
    p.id,
    'vacios_recogidos',
    'en_recargadora',
    ", recargadora_en = datetime('now')",
  );
  if (ok) {
    await db
      .prepare(
        "INSERT OR IGNORE INTO hitos_pedido (pedido_id, hito, valor) VALUES (?, 'llego_restaurante', ?)",
      )
      .bind(p.id, metros)
      .run();
    await anotarEvento(db, p.id, 'recarga_en_recargadora');
    await avisarRecarga(c.env, db, p.id, 'en_recargadora');
  }
  return c.json({ ok: true, etapa: 'en_recargadora' });
});

/**
 * C-CANCELACION-JUSTA aplicada a la recarga: si el repartidor ya iba en camino, el cliente paga UN
 * tramo del envío. El repartidor lo recibe AL INSTANTE en su saldo para trabajar; el cliente lo paga
 * con su Saldo Divoox si tiene (si no, queda «por cobrar»). Divoox no pone dinero propio.
 */
async function cargoDeCancelacion(
  env: Env,
  db: D1Database,
  p: FilaPedidoAgua,
  motivo: 'cancelacion' | 'no_se_presento',
): Promise<number> {
  const monto = Math.round(Number(p.envio) / TRAMOS_RECARGA);
  if (!p.repartidor_id || monto <= 0) return 0;
  const deudaId = `recarga-${p.id}`;
  await db.batch([
    // La deuda de cancelación vive por operación: el pedido tiene la suya, ya cerrada.
    db
      .prepare(
        `INSERT OR IGNORE INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general)
         VALUES (?, 'agua', 'pedido_comercio', ?, ?, ?, 'cancelada')`,
      )
      .bind(operacionDePedido(p.id), p.cliente_id, p.repartidor_id, p.zona_id),
    db
      .prepare(
        `INSERT OR IGNORE INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda, conductor_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        deudaId,
        p.cliente_id,
        operacionDePedido(p.id),
        motivo,
        monto,
        p.moneda,
        p.repartidor_id,
      ),
    db.prepare('UPDATE recargas_pedido SET cargo = ? WHERE pedido_id = ?').bind(monto, p.id),
  ]);
  await despuesDelCargo(env, db, p.cliente_id, deudaId, false);
  return monto;
}

/**
 * Parada 1 sin vacíos: el repartidor llegó, esperó lo de siempre (como «el cliente no aparece») y el
 * cliente no entregó los botellones. Se cancela con el cargo de un tramo.
 */
agua.post('/repartidor/pedidos/:id/recarga/no-entrego', async (c) => {
  const { db, p, r } = await miRecarga(c);
  if (r.etapa !== 'ir_cliente' || p.estado !== 'aceptado')
    throw new ErrorDatos('Ya recogiste los botellones vacíos de este pedido.', undefined, 409);
  if (!r.llego_cliente_en)
    throw new ErrorDatos('Todavía no estás en la puerta del cliente.', undefined, 409);
  const minutos = minutosEsperaAusente(c.env);
  const espero = await db
    .prepare("SELECT ? <= datetime('now', ?) AS ok")
    .bind(r.llego_cliente_en, `-${minutos} minutes`)
    .first<{ ok: number }>();
  if (Number(espero?.ok) !== 1)
    throw new ErrorDatos(
      `Espera ${minutos} minutos en la puerta y llama al cliente antes de cancelar.`,
      undefined,
      409,
    );
  // C-AVISOS-COMIDA: avisa abajo (al cliente con el cargo y a la recargadora).
  const ok = await cancelarConReembolso(c.env, db, p.id, {
    desde: ['aceptado'],
    actorId: p.repartidor_id,
  });
  if (!ok) throw new ErrorDatos('Este pedido ya no se puede cancelar.', undefined, 409);
  await pasarEtapa(
    db,
    p.id,
    'ir_cliente',
    'cancelada',
    ", cancelada_en = datetime('now'), motivo = 'cliente_no_entrego'",
  );
  const cargo = await cargoDeCancelacion(c.env, db, p, 'no_se_presento');
  await anotarEvento(db, p.id, 'recarga_cliente_no_entrego', `cargo ${cargo}`);
  const texto = cargo ? montoTexto(cargo, p.moneda) : null;
  await avisarAlCliente(c.env, db, p.id, (i) =>
    AVISOS_AGUA.clienteNoEntrego(i as Idioma, texto?.(i as Idioma) ?? null),
  );
  await avisarDueno(c.env, db, p.id, (i) => AVISOS_AGUA.vendedorCancelado(i, corto(p.id)));
  return c.json({ ok: true, cargo });
});

/**
 * Parada 3 sin recarga: la recargadora no pudo llenarlos y el repartidor se los devuelve al cliente
 * (con foto en su puerta). Al cliente no se le cobra nada; el repartidor cobra su viaje completo,
 * que paga la recargadora desde su saldo (si no alcanza, queda el caso para el equipo).
 */
agua.post('/repartidor/pedidos/:id/recarga/devueltos', async (c) => {
  const { db, p, r } = await miRecarga(c);
  if (r.etapa === 'cancelada') return c.json({ ok: true, etapa: r.etapa });
  if (r.etapa !== 'sin_recarga')
    throw new ErrorDatos('Esta recarga no está para devolver.', undefined, 409);
  const foto = await leerFoto(c);
  const metros = metrosA(foto.donde, aPunto(p.lat, p.lng));
  if (lejos(metros))
    throw new ErrorDatos(
      'Todavía no estás en la casa del cliente. Acércate y vuelve a tomar la foto.',
      undefined,
      409,
    );
  const clave = `evidencias/${p.id}/devueltos-${nuevoId()}`;
  const { gps } = await guardarFoto(foto.bucket, clave, foto.bytes, foto.tipo, {
    cacheControl: 'private, no-store',
  });
  if (gps) await anotarGpsFoto(db, clave, gps);
  // C-AVISOS-COMIDA: avisa abajo (avisarRecarga «devueltos» al cliente; la recargadora ya lo sabe).
  const ok = await cancelarConReembolso(c.env, db, p.id, {
    desde: ['aceptado'],
    actorId: p.repartidor_id,
  });
  if (!ok) throw new ErrorDatos('Este pedido ya no se puede cerrar.', undefined, 409);
  await pasarEtapa(
    db,
    p.id,
    'sin_recarga',
    'cancelada',
    ", cancelada_en = datetime('now'), devueltos_en = datetime('now'), foto_devueltos = ?",
    [clave],
  );
  await pagarViajeSinRecarga(c.env, db, p);
  await anotarEvento(db, p.id, 'recarga_vacios_devueltos');
  await avisarRecarga(c.env, db, p.id, 'devueltos');
  return c.json({ ok: true, etapa: 'cancelada' });
});

async function pagarViajeSinRecarga(env: Env, db: D1Database, p: FilaPedidoAgua) {
  const monto = Number(p.pago_repartidor);
  if (!p.repartidor_id || !(monto > 0)) return;
  const { pais } = await paisDeZona(db, p.zona_id);
  const ref = `recarga-sin-recarga:${p.id}`;
  const [descuento] = await db.batch([
    sentenciaDescontar(db, {
      cuentaId: cuentaRestaurante(p.restaurante_id),
      bolsillo: 'prepago',
      pais,
      moneda: p.moneda,
      monto,
      concepto: 'recarga_sin_servicio',
      pedidoId: p.id,
      referencia: `${ref}:comercio`,
    }),
    db
      .prepare(
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia)
         SELECT ?, ?, 'prepago', ?, ?, ?, 'pago_viaje_sin_recarga', ?, ? WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
      )
      .bind(
        crypto.randomUUID(),
        p.repartidor_id,
        pais,
        p.moneda,
        monto,
        p.id,
        `${ref}:conductor`,
        `${ref}:comercio`,
      ),
  ]);
  if (descuento?.meta.changes) return;
  if (await db.prepare('SELECT 1 FROM libro WHERE referencia = ?').bind(`${ref}:comercio`).first())
    return;
  await abrirIncidencia(db, {
    tipo: 'recarga_sin_saldo_comercio',
    referencia: ref,
    pedidoId: p.id,
    cuentaId: cuentaRestaurante(p.restaurante_id),
    pais,
    moneda: p.moneda,
    esperado: monto,
    recibido: 0,
    detalle: `La recargadora no pudo recargar el pedido ${p.id} y no tenía saldo para pagar el viaje del repartidor. El repartidor devolvió los vacíos: falta pagarle su viaje.`,
  }).catch((e: unknown) => console.error('agua: caso sin saldo', e));
}

// ======================= Recargadora =======================

agua.post('/restaurante/pedidos/:id/recarga/sin-recarga', async (c) => {
  const rid = await exigirMiRestaurante(c, 'staff');
  const db = base(c);
  const d = await leerCuerpo(c, z.object({ motivo: z.string().trim().min(3).max(200) }));
  const { p, r } = await pedidoAgua(db, c.req.param('id'));
  if (p.restaurante_id !== rid)
    throw new ErrorDatos('Ese pedido no es de tu comercio.', undefined, 404);
  if (r.etapa === 'sin_recarga') return c.json({ ok: true });
  if (r.etapa !== 'en_recargadora' || p.estado !== 'aceptado')
    throw new ErrorDatos(
      'Solo se marca cuando ya tienes los botellones vacíos y todavía no están llenos.',
      undefined,
      409,
    );
  const ok = await pasarEtapa(
    db,
    p.id,
    'en_recargadora',
    'sin_recarga',
    ", sin_recarga_en = datetime('now'), motivo = ?",
    [d.motivo],
  );
  if (ok) {
    await anotarEvento(db, p.id, 'recarga_sin_recarga', d.motivo);
    await avisarRecarga(c.env, db, p.id, 'sin_recarga');
  }
  return c.json({ ok: true });
});

// ======================= Cliente =======================

/**
 * El cliente cancela su recarga antes de entregar los vacíos. Sin repartidor, gratis; con el
 * repartidor ya en camino, el cargo de un tramo (C-CANCELACION-JUSTA).
 */
agua.post('/pedidos/:id/recarga/cancelar', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const { p, r } = await pedidoAgua(db, c.req.param('id'));
  if (p.cliente_id !== u.id) throw new ErrorDatos('Ese pedido no existe.', undefined, 404);
  if (r.etapa !== 'ir_cliente')
    throw new ErrorDatos(
      'Tus botellones ya van en camino a la recargadora: ya no se puede cancelar. Si hay un problema, repórtalo y te ayudamos.',
      undefined,
      409,
    );
  // C-AVISOS-COMIDA: avisa abajo (al repartidor, si ya iba, y a la recargadora).
  const ok = await cancelarConReembolso(c.env, db, p.id, {
    desde: ['pago_pendiente', 'pagado', 'aceptado'],
    actorId: u.id,
    clienteId: u.id,
  });
  if (!ok) throw new ErrorDatos('Este pedido ya no se puede cancelar.', undefined, 409);
  await pasarEtapa(
    db,
    p.id,
    'ir_cliente',
    'cancelada',
    ", cancelada_en = datetime('now'), motivo = 'cliente_cancelo'",
  );
  const cargo = await cargoDeCancelacion(c.env, db, p, 'cancelacion');
  await anotarEvento(db, p.id, 'cancelado_por_cliente', `recarga, cargo ${cargo}`);
  const texto = cargo ? montoTexto(cargo, p.moneda) : null;
  if (p.repartidor_id)
    await notificar(c.env, db, { id: p.repartidor_id, app: 'repartidor' }, (i) => ({
      ...AVISOS_AGUA.repartidorCancelado(i, corto(p.id), texto?.(i) ?? null),
      datos: { pedidoId: p.id, tipo: 'pedido', paso: 'recarga_cancelada' },
    })).catch((e: unknown) => console.error('agua: aviso al repartidor', e));
  await avisarDueno(c.env, db, p.id, (i) => AVISOS_AGUA.vendedorCancelado(i, corto(p.id)));
  return c.json({ ok: true, cargo });
});

/** La foto de los vacíos (recogidos o devueltos): la ven el cliente, el repartidor, el comercio y el equipo. */
agua.get('/pedidos/:id/recarga/foto/:cual', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const { p, r } = await pedidoAgua(db, c.req.param('id'));
  const cual = c.req.param('cual');
  const clave = cual === 'devueltos' ? r.foto_devueltos : cual === 'vacios' ? r.foto_vacios : null;
  const esComercio =
    u.rol === 'restaurante' &&
    Boolean(
      await db
        .prepare(
          'SELECT 1 FROM restaurantes WHERE id = ?1 AND (dueno_id = ?2 OR id IN (SELECT restaurante_id FROM miembros_restaurante WHERE usuario_id = ?2))',
        )
        .bind(p.restaurante_id, u.id)
        .first(),
    );
  const puede =
    u.rol === 'admin' || u.id === p.cliente_id || u.id === p.repartidor_id || esComercio;
  if (!puede || !clave || !c.env.BUCKET)
    throw new ErrorDatos('Esa foto no existe.', undefined, 404);
  const obj = await c.env.BUCKET.get(clave);
  if (!obj) throw new ErrorDatos('Esa foto no existe.', undefined, 404);
  return new Response(obj.body, {
    headers: {
      'content-type': obj.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});

// ======================= Piezas =======================

function montoTexto(monto: number, moneda: string) {
  return (i: Idioma) => formatearMonto(monto, moneda, i);
}

async function avisarDueno(
  env: Env,
  db: D1Database,
  pedidoId: string,
  aviso: (i: Idioma) => Aviso,
) {
  const f = await db
    .prepare(
      'SELECT r.dueno_id FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ?',
    )
    .bind(pedidoId)
    .first<{ dueno_id: string }>();
  if (f)
    await notificar(env, db, { id: f.dueno_id, app: 'restaurante' }, (i) => ({
      ...aviso(i),
      datos: { pedidoId, tipo: 'pedido', paso: 'recarga_cancelada' },
    })).catch((e: unknown) => console.error('agua: aviso al comercio', e));
}

export type { FilaRecarga };
