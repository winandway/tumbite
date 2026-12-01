import { Hono, type Context } from 'hono';
import { RADIO_LLEGADA_M, metrosEntre, paisDelCodigoZona } from '@tumbite/compartido';
import type { Env } from './env';
import { esPedidoPrueba } from './pedidoPrueba';
import { tipoReal } from './rutas/fotos';
import { aPedido } from './rutas/pedidos';
import { type Variables, base, exigir } from './sesion';
import { z } from 'zod';
import { ErrorDatos, leerCuerpo } from './validar';

/**
 * C-ENTREGA-PRACTICA (3 nov 2026, ordenado por Gerencia para el video de Apple): el pedido de prueba
 * de una cuenta de revisión del restaurante («Send a test order», C-PEDIDO-PRUEBA) le llega como
 * oferta de práctica SOLO a las cuentas de revisión del repartidor, cuando el restaurante lo acepta.
 * El repartidor la acepta, llega, recoge y entrega con las mismas pantallas de una de verdad, porque
 * el servidor la presenta con la forma de un pedido. Vive en su propia tabla (`entregas_practica`):
 * nunca en `pedidos`, `ofertas` ni el libro, así que no hay cobro, pago al repartidor, conciliación
 * ni avisos a nadie. Todos los países.
 */
type Ctx = Context<{ Bindings: Env; Variables: Variables }>;
type EsRevisor = (c: Ctx, correo: string) => Promise<boolean>;

/**
 * C-PRACTICA-SIN-ATAJOS (1 dic 2026, revisión de Apple 5.6): la práctica ya no salta pasos. Se ubica
 * alrededor de donde está el repartidor cuando la ve y la acepta (el «ancla»): el punto de recogida
 * a unos 70 m al norte y el de entrega a unos 70 m al sur, los dos dentro del radio de llegada. Así la
 * comprueban las MISMAS reglas que una entrega de verdad, sin excepción por cuenta: «Llegué» con el
 * GPS a menos de 200 m, el código del pedido para recoger, la foto de la bolsa en el punto de
 * recogida, la foto de la entrega y la llegada a la puerta con dos lecturas (la de la app y la del
 * deslizador). Todos los países.
 */
type Punto = { lat: number; lng: number };
const DESPLAZAMIENTO_GRADOS = 0.00063; // ≈ 70 m de latitud
export const puntoRecogida = (a: Punto): Punto => ({
  lat: a.lat + DESPLAZAMIENTO_GRADOS,
  lng: a.lng,
});
export const puntoEntrega = (a: Punto): Punto => ({
  lat: a.lat - DESPLAZAMIENTO_GRADOS,
  lng: a.lng,
});
const DIRECCION = {
  recogida: 'Practice pickup point near you / Punto de recogida de práctica cerca de ti',
  entrega: 'Practice drop-off point near you / Punto de entrega de práctica cerca de ti',
};
async function ubicacionReciente(db: D1Database, repartidorId: string): Promise<Punto | null> {
  const f = await db
    .prepare(
      "SELECT lat, lng FROM repartidores WHERE usuario_id = ? AND lat IS NOT NULL AND lng IS NOT NULL AND ubicacion_en > datetime('now','-10 minutes')",
    )
    .bind(repartidorId)
    .first<{ lat: number; lng: number }>();
  return f ? { lat: Number(f.lat), lng: Number(f.lng) } : null;
}
async function anclaDe(db: D1Database, id: string, repartidorId: string) {
  return db
    .prepare(
      'SELECT lat, lng, foto_recogida, foto_entrega FROM practica_ancla WHERE pedido_prueba_id = ? AND repartidor_id = ?',
    )
    .bind(id, repartidorId)
    .first<{ lat: number; lng: number; foto_recogida: number; foto_entrega: number }>();
}
const lejosDe = (donde: Punto, punto: Punto) => metrosEntre(donde, punto) > RADIO_LLEGADA_M;
const LEJOS_RECOGIDA = 'Todavía no estás en el punto de recogida. Acércate y vuelve a intentar.';
const LEJOS_ENTREGA =
  'Todavía no llegas a la dirección de entrega. El botón se activa cuando estés en la puerta.';
const punto = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

/** La foto con su ubicación, con las mismas reglas que la de una entrega de verdad (C-FOTO-ENTREGA-IPHONE). */
async function fotoConUbicacion(c: Ctx): Promise<Punto> {
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0)
    throw new ErrorDatos('Falta la foto. Tómala y vuelve a intentar.', 'foto', 400);
  if (!tipoReal(bytes)) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  const lat = Number(c.req.query('lat'));
  const lng = Number(c.req.query('lng'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    throw new ErrorDatos(
      'Necesitamos tu ubicación para confirmar que estás en el lugar. Revisa que el GPS esté encendido.',
      undefined,
      422,
    );
  return { lat, lng };
}
const NOTA = {
  es: 'Entrega de práctica: no se cobra ni se paga nada.',
  en: 'Practice delivery: nothing is charged or paid.',
};

type Fila = Record<string, unknown> & {
  id: string;
  estado: string;
  restaurante_id: string;
  dueno_correo: string | null;
  e_estado: string | null;
  e_repartidor: string | null;
  e_llego: number | null;
  e_verificado: number | null;
};

const CAMPOS = `pp.*, r.nombre AS restaurante_nombre, r.direccion AS restaurante_direccion, r.lat AS rest_lat,
  r.lng AS rest_lng, r.telefono AS restaurante_telefono, r.zona_id, u.correo AS dueno_correo`;

/** El pedido de práctica con la forma que la app del repartidor ya sabe pintar. */
function comoPedido(f: Fila, ancla: Punto) {
  const enCamino = f.e_estado === 'en_camino';
  const estado = enCamino ? 'en_camino' : f.estado === 'aceptado' ? 'aceptado' : 'listo';
  const recogida = puntoRecogida(ancla);
  const destino = { direccion: DIRECCION.entrega, ...puntoEntrega(ancla) };
  const base = aPedido({
    ...f,
    estado,
    envio: 0,
    servicio: 0,
    impuesto: 0,
    cargo_pequeno: 0,
    propina: 0,
    regalo: 0,
    total: f.subtotal,
    direccion: destino.direccion,
    lat: destino.lat,
    lng: destino.lng,
    notas: `${NOTA.en} / ${NOTA.es}`,
    pagado_en: f.creado_en,
    recogido_en: f.e_recogido ?? null,
    repartidor_id: f.e_repartidor,
    metodo_pago: 'tarjeta',
  });
  return {
    ...base,
    practica: true as const,
    restaurante: {
      nombre: String(f.restaurante_nombre ?? ''),
      direccion: DIRECCION.recogida,
      telefono: '',
      lat: recogida.lat,
      lng: recogida.lng,
    },
    pagoRepartidor: 0,
    bono: 0,
    bonoMotivo: null,
    distanciaKm: null,
    pais: paisDelCodigoZona(f.zona_id as string | null),
    verificado: Number(f.e_verificado ?? 0) === 1,
    llegoRestaurante: Number(f.e_llego ?? 0) === 1,
    llegoCliente: enCamino,
    noApareceEn: null,
    excepcionUbicacion: null,
    minutosParaListo: 0,
  };
}

/** ¿El restaurante del pedido de prueba es de una cuenta de revisión? */
async function deRevision(c: Ctx, esRevisor: EsRevisor, f: Fila) {
  return f.dueno_correo != null && (await esRevisor(c, String(f.dueno_correo)));
}

/** Las ofertas de práctica para este repartidor (solo si es una cuenta de revisión). */
export async function ofertasPractica(c: Ctx, esRevisor: EsRevisor, segundos: number) {
  const u = exigir(c, 'repartidor');
  if (!(await esRevisor(c, u.correo))) return [];
  const db = base(c);
  if (await practicaActivaFila(db, u.id)) return [];
  // Sin una ubicación reciente no hay dónde ubicar la práctica (como sin GPS no llegan ofertas).
  const aqui = await ubicacionReciente(db, u.id);
  if (!aqui) return [];
  const { results } = await db
    .prepare(
      `SELECT ${CAMPOS}, NULL AS e_estado, NULL AS e_repartidor, NULL AS e_llego, NULL AS e_verificado
        FROM pedidos_prueba pp JOIN restaurantes r ON r.id = pp.restaurante_id JOIN usuarios u ON u.id = r.dueno_id
        WHERE pp.estado IN ('aceptado','listo') AND pp.creado_en > datetime('now','-2 hours')
          AND NOT EXISTS (SELECT 1 FROM entregas_practica e WHERE e.pedido_prueba_id = pp.id
            AND (e.estado IN ('aceptado','en_camino','entregado') OR e.repartidor_id = ?))
        ORDER BY pp.creado_en DESC LIMIT 3`,
    )
    .bind(u.id)
    .all<Fila>();
  const ofertas = [];
  for (const f of results)
    if (await deRevision(c, esRevisor, f))
      ofertas.push({
        ...comoPedido(f, aqui),
        distanciaAlLocalKm: null,
        distanciaTotalKm: null,
        minutosEstimados: null,
        articulos: aPedido({
          ...f,
          envio: 0,
          servicio: 0,
          cargo_pequeno: 0,
          propina: 0,
          regalo: 0,
          total: 0,
          direccion: '',
        }).lineas.reduce((n, l) => n + Number(l.cantidad ?? 1), 0),
        ofertaEn: new Date().toISOString().replace('T', ' ').slice(0, 19),
        segundos,
        adelantoLocal: 0,
      });
  return ofertas;
}

async function practicaActivaFila(db: D1Database, repartidorId: string) {
  return db
    .prepare(
      `SELECT ${CAMPOS}, e.estado AS e_estado, e.repartidor_id AS e_repartidor, e.llego_restaurante AS e_llego,
          e.verificado AS e_verificado, e.recogido_en AS e_recogido
        FROM entregas_practica e JOIN pedidos_prueba pp ON pp.id = e.pedido_prueba_id
        JOIN restaurantes r ON r.id = pp.restaurante_id JOIN usuarios u ON u.id = r.dueno_id
        WHERE e.repartidor_id = ? AND e.estado IN ('aceptado','en_camino') LIMIT 1`,
    )
    .bind(repartidorId)
    .first<Fila>();
}

/** La entrega de práctica en curso de este repartidor, con la forma de un pedido (o null). */
export async function practicaActiva(db: D1Database, repartidorId: string) {
  const f = await practicaActivaFila(db, repartidorId);
  if (!f) return null;
  const ancla = await anclaDe(db, f.id, repartidorId);
  return ancla ? comoPedido(f, ancla) : null;
}

/**
 * Las rutas de la práctica. Se montan ANTES que las de verdad: atienden solo los números de pedido
 * de prueba («prueba-…») y dejan pasar todo lo demás sin tocarlo.
 */
export function rutasPractica(esRevisor: EsRevisor) {
  const r = new Hono<{ Bindings: Env; Variables: Variables }>();

  async function revisor(c: Ctx) {
    const u = exigir(c, 'repartidor');
    if (!(await esRevisor(c, u.correo)))
      throw new ErrorDatos('Esta entrega no es para tu cuenta.', undefined, 403);
    return u;
  }
  async function mia(c: Ctx, id: string, repartidorId: string) {
    const f = await base(c)
      .prepare(
        "SELECT estado FROM entregas_practica WHERE pedido_prueba_id = ? AND repartidor_id = ? AND estado IN ('aceptado','en_camino')",
      )
      .bind(id, repartidorId)
      .first<{ estado: string }>();
    if (!f) throw new ErrorDatos('Esta entrega no está contigo.', undefined, 409);
    return f.estado;
  }

  r.post('/repartidor/ofertas/:id/:accion', async (c, next) => {
    const id = c.req.param('id');
    if (!esPedidoPrueba(id)) return next();
    const u = await revisor(c);
    const db = base(c);
    if (c.req.param('accion') === 'rechazar') {
      await db
        .prepare(
          "INSERT OR IGNORE INTO entregas_practica (pedido_prueba_id, repartidor_id, estado) VALUES (?, ?, 'rechazada')",
        )
        .bind(id, u.id)
        .run();
      return c.json({ ok: true });
    }
    if (c.req.param('accion') !== 'aceptar') return next();
    const f = await db
      .prepare(
        `SELECT ${CAMPOS} FROM pedidos_prueba pp JOIN restaurantes r ON r.id = pp.restaurante_id JOIN usuarios u ON u.id = r.dueno_id
          WHERE pp.id = ? AND pp.estado IN ('aceptado','listo')`,
      )
      .bind(id)
      .first<Fila>();
    if (!f || !(await deRevision(c, esRevisor, f)))
      throw new ErrorDatos('Esta oferta ya no está disponible.', undefined, 409);
    const otra = await db
      .prepare(
        "SELECT repartidor_id FROM entregas_practica WHERE pedido_prueba_id = ? AND estado IN ('aceptado','en_camino','entregado')",
      )
      .bind(id)
      .first<{ repartidor_id: string }>();
    if (otra?.repartidor_id === u.id) return c.json({ ok: true });
    if (otra) throw new ErrorDatos('Otro repartidor ya tomó este pedido.', undefined, 409);
    const aqui = await ubicacionReciente(db, u.id);
    if (!aqui)
      throw new ErrorDatos(
        'Necesitamos tu ubicación para darte esta entrega. Revisa que el GPS esté encendido.',
        undefined,
        422,
      );
    await db
      .prepare(
        `INSERT INTO practica_ancla (pedido_prueba_id, repartidor_id, lat, lng) VALUES (?, ?, ?, ?)
          ON CONFLICT(pedido_prueba_id, repartidor_id) DO UPDATE SET lat = excluded.lat, lng = excluded.lng,
            foto_recogida = 0, foto_entrega = 0`,
      )
      .bind(id, u.id, aqui.lat, aqui.lng)
      .run();
    await db
      .prepare(
        `INSERT INTO entregas_practica (pedido_prueba_id, repartidor_id, estado) VALUES (?, ?, 'aceptado')
          ON CONFLICT(pedido_prueba_id, repartidor_id) DO UPDATE SET estado = 'aceptado'`,
      )
      .bind(id, u.id)
      .run();
    return c.json({ ok: true });
  });

  r.post('/repartidor/pedidos/:id/:paso', async (c, next) => {
    const id = c.req.param('id');
    if (!esPedidoPrueba(id)) return next();
    const u = await revisor(c);
    const db = base(c);
    const estado = await mia(c, id, u.id);
    const fijar = (sql: string) =>
      db
        .prepare(
          `UPDATE entregas_practica SET ${sql} WHERE pedido_prueba_id = ? AND repartidor_id = ?`,
        )
        .bind(id, u.id)
        .run();
    const ancla = await anclaDe(db, id, u.id);
    if (!ancla) throw new ErrorDatos('Esta entrega no está contigo.', undefined, 409);
    const recogida = puntoRecogida(ancla);
    const entrega = puntoEntrega(ancla);
    switch (c.req.param('paso')) {
      case 'llegue': {
        const d = await leerCuerpo(c, punto);
        const metros = Math.round(metrosEntre(d, recogida));
        if (metros > RADIO_LLEGADA_M)
          return c.json({ llegue: false, metros, radio: RADIO_LLEGADA_M });
        if (estado === 'aceptado') await fijar('llego_restaurante = 1');
        return c.json({ llegue: true, metros, radio: RADIO_LLEGADA_M });
      }
      case 'verificar': {
        // El mismo código que en una de verdad: el del pedido, en la pantalla del negocio.
        const { codigo } = await leerCuerpo(
          c,
          z.object({ codigo: z.string().trim().min(1).max(80) }),
        );
        const limpio = codigo.replace(/^tumbite:pedido:/i, '').trim();
        if (limpio !== id && limpio.toUpperCase() !== id.slice(0, 4).toUpperCase())
          throw new ErrorDatos(
            'Ese código no es de este pedido. Escanea el de la pantalla del restaurante.',
            'codigo',
            409,
          );
        if (estado === 'en_camino') return c.json({ ok: true, correcto: true, salio: true });
        await fijar('verificado = 1');
        const conFoto = Number(ancla.foto_recogida) === 1;
        if (conFoto) await fijar("estado = 'en_camino', recogido_en = datetime('now')");
        return c.json({ ok: true, correcto: true, salio: conFoto });
      }
      case 'foto-recogida': {
        if (estado === 'en_camino') return c.json({ ok: true, salio: true });
        const donde = await fotoConUbicacion(c);
        if (lejosDe(donde, recogida)) throw new ErrorDatos(LEJOS_RECOGIDA, undefined, 409);
        await db
          .prepare(
            'UPDATE practica_ancla SET foto_recogida = 1 WHERE pedido_prueba_id = ? AND repartidor_id = ?',
          )
          .bind(id, u.id)
          .run();
        await fijar('llego_restaurante = 1');
        const verificado = await db
          .prepare(
            'SELECT verificado FROM entregas_practica WHERE pedido_prueba_id = ? AND repartidor_id = ?',
          )
          .bind(id, u.id)
          .first<{ verificado: number }>();
        const sale = Number(verificado?.verificado ?? 0) === 1;
        if (sale) await fijar("estado = 'en_camino', recogido_en = datetime('now')");
        return c.json({ ok: true, salio: sale });
      }
      case 'foto-entrega': {
        if (estado !== 'en_camino')
          throw new ErrorDatos('Primero recoge el pedido en el restaurante.', undefined, 409);
        const donde = await fotoConUbicacion(c);
        if (lejosDe(donde, entrega)) throw new ErrorDatos(LEJOS_ENTREGA, undefined, 409);
        await db
          .prepare(
            'UPDATE practica_ancla SET foto_entrega = 1 WHERE pedido_prueba_id = ? AND repartidor_id = ?',
          )
          .bind(id, u.id)
          .run();
        return c.json({ ok: true });
      }
      case 'entregado': {
        if (estado !== 'en_camino')
          throw new ErrorDatos('Primero recoge el pedido en el restaurante.', undefined, 409);
        const d = await leerCuerpo(c, punto.passthrough());
        if (Number(ancla.foto_entrega) !== 1)
          throw new ErrorDatos('Primero toma la foto de la entrega en la puerta.', 'foto', 409);
        // Dos lecturas en la puerta: la del deslizador y la última que mandó la app.
        const ultima = await ubicacionReciente(db, u.id);
        if (lejosDe(d, entrega) || !ultima || lejosDe(ultima, entrega))
          throw new ErrorDatos(LEJOS_ENTREGA, undefined, 409);
        await fijar("estado = 'entregado', entregado_en = datetime('now')");
        return c.json({ ok: true });
      }
      case 'no-puedo-confirmar':
        // En una de verdad la autoriza soporte; en una práctica no hay a quién pedírsela.
        throw new ErrorDatos(
          'En una entrega de práctica no hay excepción de ubicación: acércate al punto.',
          undefined,
          409,
        );
      case 'soltar':
        await fijar("estado = 'soltada'");
        return c.json({ ok: true });
      default:
        // El resto de botones (no aparece, no está listo, ticket…) no cambian nada en una práctica.
        return c.json({ ok: true });
    }
  });

  // El chat y la llamada no existen en una práctica: lista vacía y aviso claro.
  r.get('/pedidos/:id/mensajes', async (c, next) => {
    if (!esPedidoPrueba(c.req.param('id'))) return next();
    await revisor(c);
    return c.json({ abierto: false, mensajes: [] });
  });
  r.post('/pedidos/:id/llamar', async (c, next) => {
    if (!esPedidoPrueba(c.req.param('id'))) return next();
    await revisor(c);
    throw new ErrorDatos('En una entrega de práctica no hay a quién llamar.', undefined, 409);
  });
  return r;
}
