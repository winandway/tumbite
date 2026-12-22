import { Hono } from 'hono';
import { z } from 'zod';
import { type TarifaViaje, distanciaKm } from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { type Variables, base, exigir } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';
import { SALIDA_MAXIMA_LISTA, costoMicroVerificacion, llamarModeloIa } from './verificacionIa';
import { rescatarJson, topeCatalogoMicro } from './rutas/catalogoFoto';
import {
  type FilaTarifa,
  filaATarifa,
  guardarTarifaViaje,
  tarifaActiva,
} from './rutas/viajesPasajero';
import {
  RADIO_SECTOR_KM,
  SERVICIOS_TABULADOR,
  type ServicioTabulador,
  salidaDe,
  zonasConTabulador,
} from './tabuladorZona';
import { contextoReparto, repartoDePrecio } from './precioZona';
import { olvidarLugaresDe } from './lugaresPropios';

/**
 * C-LISTA-PRECIOS (14 dic 2026, Richard por Gerencia: «que usted suba un PDF y que se cargue de forma
 * automática por dentro los precios… en tiempo real sin estar esperando que hay que compilar») — todos
 * los países, Moto y Carro. Superadmin (cualquier ciudad) y Gerente de Zona (solo la suya).
 *
 * 1. `…/tabulador/lista/leer`: la persona sube la hoja (las páginas de un PDF o fotos de la hoja llenada a
 *    mano, ya como imágenes). El modelo barato y cerrado de siempre (el de la verificación y la carta)
 *    lee cada lugar con su precio de día y de noche, y la tarifa general si viene. NO escribe nada: vuelve
 *    la tabla de revisión, con lo que cobra hoy cada lugar y lo dudoso marcado.
 * 2. `…/tabulador/lista/aplicar`: lo revisado queda en vivo al instante (datos en la base, sin compilar):
 *    el precio de día de cada ruta, su precio de noche y, si viene, una versión nueva de la tarifa.
 *    Topes en código: un precio bajo el mínimo de la ciudad no se guarda (422) y un cambio de más del
 *    50 % frente al de hoy pide una segunda confirmación (409 con la lista).
 * 3. Cada carga queda en `tabulador_cargas` (quién, cuándo, el antes y el después de cada ruta) y
 *    `…/lista/:id/volver` la deshace: vuelve cada precio y la tarifa a como estaban.
 *
 * Los precios de la hoja son lo que RECIBE el conductor (lo que escriben los conductores). Si la hoja es
 * la del cliente (con la tarifa de servicio adentro), se convierte con el mismo reparto de la cotización.
 */
export const listaPrecios = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Un cambio de más de esta fracción frente al precio de hoy pide una segunda confirmación. */
export const CAMBIO_GRANDE = 0.5;
/** Hasta dónde puede quedar un lugar de la lista (los pueblos y otras ciudades de la vía). */
export const KM_MAXIMO_LUGAR = 150;
/** Páginas o fotos por lectura y tamaño de cada una. */
export const PAGINAS_MAXIMAS = 6;
export const BYTES_MAXIMOS_PAGINA = 4_000_000;
/** Lecturas por ciudad y día (el tope de dinero es el global del catálogo: el mismo modelo y la misma cuenta). */
export const LECTURAS_POR_CIUDAD_DIA = 60;
/** Parecido mínimo para emparejar un nombre leído con un lugar de la ciudad (por debajo, lugar nuevo). */
export const PARECIDO_MINIMO = 0.72;

// ── Piezas puras (llevan su prueba) ─────────────────────────────────────────────────────────────────

/** El nombre de un lugar sin acentos, signos ni mayúsculas («C.C. Junior Mall» → «cc junior mall»). */
export function normalizarLugar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const pares = (s: string) => {
  const t = s.replace(/ /g, '');
  const out: string[] = [];
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
  return out;
};

/** Qué tanto se parecen dos nombres (0 a 1, coeficiente de Dice sobre pares de letras). */
export function parecido(a: string, b: string): number {
  const x = normalizarLugar(a);
  const y = normalizarLugar(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const px = pares(x);
  const py = pares(y);
  if (!px.length || !py.length) return 0;
  const resto = new Map<string, number>();
  for (const p of py) resto.set(p, (resto.get(p) ?? 0) + 1);
  let comunes = 0;
  for (const p of px) {
    const n = resto.get(p) ?? 0;
    if (n > 0) {
      comunes++;
      resto.set(p, n - 1);
    }
  }
  return (2 * comunes) / (px.length + py.length);
}

export type RutaHoy = { id: string; lugar: string; dia: number; noche: number | null };

/** El lugar de la ciudad que corresponde a un nombre leído (el más parecido), o null si es nuevo. */
export function emparejar(
  leido: string,
  rutas: RutaHoy[],
): { ruta: RutaHoy; parecido: number } | null {
  let mejor: { ruta: RutaHoy; parecido: number } | null = null;
  for (const r of rutas) {
    const p = parecido(leido, r.lugar);
    if (!mejor || p > mejor.parecido) mejor = { ruta: r, parecido: p };
  }
  return mejor && mejor.parecido >= PARECIDO_MINIMO ? mejor : null;
}

/** ¿El cambio pasa del 50 % frente al precio de hoy? (sin precio de hoy, no hay con qué comparar). */
export function esCambioGrande(hoy: number | null | undefined, nuevo: number): boolean {
  if (hoy == null || hoy <= 0) return false;
  return Math.abs(nuevo - hoy) > hoy * CAMBIO_GRANDE;
}

/**
 * Lo que recibe el conductor para que el cliente pague a lo sumo `cliente` (la hoja del cliente trae la
 * tarifa de servicio adentro). El mayor precio cuyo reparto no pasa de lo escrito.
 */
export function deClienteAConductor(cliente: number, aCliente: (precio: number) => number): number {
  let lo = 1;
  let hi = Math.max(1, cliente);
  while (lo < hi) {
    const m = Math.ceil((lo + hi) / 2);
    if (aCliente(m) <= cliente) lo = m;
    else hi = m - 1;
  }
  return lo;
}

// ── Quién puede y de qué ciudad ─────────────────────────────────────────────────────────────────────

type Zona = {
  id: string;
  nombre: string;
  moneda: string;
  lat: number;
  lng: number;
  radio_km: number;
};

async function zonaPermitida(
  c: Parameters<typeof exigir>[0],
  como: 'admin' | 'gerente',
  zonaId: string,
): Promise<{ actor: string; zona: Zona; fleetPartner: boolean }> {
  const u = como === 'admin' ? exigir(c, 'admin') : exigir(c);
  const db = base(c);
  const id = zonaId.trim().toUpperCase();
  const permiso =
    como === 'gerente' ? (await zonasConTabulador(db, u.id)).find((z) => z.id === id) : null;
  if (como === 'gerente' && !permiso)
    throw new ErrorDatos('Solo puedes cambiar los precios de tu propia ciudad.', 'zona', 403);
  const zona = await db
    .prepare('SELECT id, nombre, moneda, lat, lng, radio_km FROM zonas WHERE id = ?')
    .bind(id)
    .first<Zona>();
  if (!zona) throw new ErrorDatos('Esa ciudad no existe.', 'zona', 404);
  return { actor: u.id, zona, fleetPartner: permiso?.fleetPartner === true };
}

/** Las rutas activas de la ciudad y el servicio, con su precio de noche si lo tienen. */
async function rutasHoy(db: D1Database, zona: Zona, servicio: ServicioTabulador) {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.hasta_nombre AS lugar, r.precio AS dia, n.precio AS noche
         FROM rutas_precio_zona r LEFT JOIN rutas_precio_noche n ON n.ruta_id = r.id
        WHERE r.zona_id = ? AND r.servicio_id = ? AND r.moneda = ? AND r.activa = 1
        ORDER BY r.creada_en LIMIT 400`,
    )
    .bind(zona.id, servicio, zona.moneda)
    .all<RutaHoy>();
  // Si un lugar tiene varias rutas (ida y regreso), la primera es la que se muestra y se cambia.
  const vistas = new Set<string>();
  return results.filter((r) => {
    const k = normalizarLugar(r.lugar);
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}

function tarifaResumen(f: FilaTarifa | null) {
  if (!f) return null;
  const t = filaATarifa(f);
  return {
    id: f.id,
    base: t.base,
    porKm: t.porKm,
    porMinuto: t.porMinuto,
    minimo: t.minimo,
    nochePct: Math.round((t.recargoNochePb ?? 0) / 100),
  };
}

const hoyDia = () => new Date().toISOString().slice(0, 10);

// ── 1. Leer la hoja ─────────────────────────────────────────────────────────────────────────────────

const esquemaLeer = z.object({
  zona: z.string().trim().min(2).max(40),
  servicio: z.enum(SERVICIOS_TABULADOR),
  /** Las páginas del PDF o las fotos, como imágenes en base64 (sin el prefijo data:). */
  paginas: z
    .array(
      z.object({
        datos: z
          .string()
          .min(100)
          .max(Math.ceil((BYTES_MAXIMOS_PAGINA * 4) / 3) + 8),
        mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      }),
    )
    .min(1, { error: 'Sube la hoja.' })
    .max(PAGINAS_MAXIMAS, { error: `Sube hasta ${PAGINAS_MAXIMAS} páginas por vez.` }),
  /** De quién son los precios de la hoja: lo que recibe el conductor (lo normal) o lo que paga el cliente. */
  precios: z.enum(['conductor', 'cliente']).default('conductor'),
});

const leidoIa = z.object({
  lugares: z
    .array(
      z.object({
        lugar: z.string().max(120).catch(''),
        dia: z.number().min(0).nullable().catch(null),
        noche: z.number().min(0).nullable().catch(null),
        dudoso: z.boolean().catch(false),
      }),
    )
    .max(300)
    .catch([]),
  tarifa: z
    .object({
      base: z.number().min(0).nullable().catch(null),
      porKm: z.number().min(0).nullable().catch(null),
      porMinuto: z.number().min(0).nullable().catch(null),
      minimo: z.number().min(0).nullable().catch(null),
      nochePct: z.number().min(0).max(200).nullable().catch(null),
    })
    .nullable()
    .catch(null),
});

const ESQUEMA_JSON = {
  type: 'OBJECT',
  properties: {
    lugares: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          lugar: { type: 'STRING' },
          dia: { type: 'NUMBER', nullable: true },
          noche: { type: 'NUMBER', nullable: true },
          dudoso: { type: 'BOOLEAN' },
        },
      },
    },
    tarifa: {
      type: 'OBJECT',
      nullable: true,
      properties: {
        base: { type: 'NUMBER', nullable: true },
        porKm: { type: 'NUMBER', nullable: true },
        porMinuto: { type: 'NUMBER', nullable: true },
        minimo: { type: 'NUMBER', nullable: true },
        nochePct: { type: 'NUMBER', nullable: true },
      },
    },
  },
};

const SISTEMA = `Lees listas de precios de viajes de una ciudad (taxi o mototaxi): una hoja impresa o llenada a mano.
Devuelve SOLO lo que se lee; nunca inventes un lugar ni un precio.
- lugares: cada destino de la lista con su precio. lugar = el nombre tal cual está escrito (sin la vía ni el número de fila).
- dia: el precio de día como número decimal en la moneda de la hoja (2,50 = 2.5). Si la hoja trae dos columnas, una del cliente y otra del conductor, usa la del CONDUCTOR. Si no se lee, null.
- noche: el precio de noche si la hoja lo trae; si no, null.
- dudoso: true si el número o el nombre se lee mal, está tachado, corregido o no estás seguro.
- tarifa: si la hoja trae la tarifa general de la ciudad (base o banderazo, por kilómetro, por minuto, mínimo o carrera mínima, recargo de noche en %), sus números; si no la trae, null.`;

async function puedeLeerLista(env: Env, db: D1Database, clave: string) {
  if (!env.DEEPSEEK_API_KEY) return false;
  const g = await db
    .prepare(
      'SELECT SUM(microdolares) AS micro, SUM(CASE WHEN comercio_id = ? THEN llamadas ELSE 0 END) AS mias FROM catalogo_ia_gasto WHERE dia = ?',
    )
    .bind(clave, hoyDia())
    .first<{ micro: number | null; mias: number | null }>();
  if (Number(g?.micro ?? 0) >= topeCatalogoMicro(env)) return false;
  return Number(g?.mias ?? 0) < LECTURAS_POR_CIUDAD_DIA;
}

const aBytes = (b64: string) => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
/** Un número de la hoja (2.5) a centavos (250). */
const aCentavos = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n) || n <= 0 ? null : Math.round(n * 100);

async function leer(c: Parameters<typeof exigir>[0], como: 'admin' | 'gerente') {
  const d = await leerCuerpo(c, esquemaLeer);
  const { zona, fleetPartner } = await zonaPermitida(c, como, d.zona);
  const db = base(c);
  const env = c.env as Env;
  const clave = `lista:${zona.id}`;
  if (!(await puedeLeerLista(env, db, clave)))
    throw new ErrorDatos(
      'No pudimos leer la hoja ahora. Escribe los precios a mano en la tabla.',
      undefined,
      503,
    );
  const imagenes = d.paginas.map((p) => ({ bytes: aBytes(p.datos), mime: p.mime }));
  if (imagenes.some((i) => i.bytes.length > BYTES_MAXIMOS_PAGINA))
    throw new ErrorDatos('Una página pesa demasiado. Tómale la foto otra vez.', 'paginas', 413);
  let respuesta: Awaited<ReturnType<typeof llamarModeloIa>>;
  try {
    respuesta = await llamarModeloIa(env, {
      sistema: SISTEMA,
      texto: `Es la lista de precios de ${d.servicio === 'carro' ? 'carro (taxi)' : 'moto (mototaxi)'} de ${zona.nombre}. Devuelve cada lugar con su precio.`,
      imagenes,
      json: ESQUEMA_JSON,
      salidaMaxima: SALIDA_MAXIMA_LISTA,
    });
  } catch (e) {
    console.error('lista de precios: la IA no leyó la hoja', e);
    throw new ErrorDatos(
      'No pudimos leer la hoja ahora. Escribe los precios a mano en la tabla.',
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
    .bind(hoyDia(), clave, costoMicroVerificacion(respuesta.entrada, respuesta.salida))
    .run();
  const crudo = rescatarJson(respuesta.texto) ?? {};
  const l = leidoIa.parse(crudo);
  const rutas = await rutasHoy(db, zona, d.servicio);
  const fila = await tarifaActiva(db, d.servicio, zona.id);
  const aConductor =
    d.precios === 'cliente'
      ? await conversorCliente(db, zona.id, d.servicio, fila)
      : (n: number) => n;
  const filas = l.lugares
    .filter((x) => x.lugar.trim())
    .map((x) => {
      const dia = aCentavos(x.dia);
      const noche = aCentavos(x.noche);
      const par = emparejar(x.lugar, rutas);
      return {
        lugar: x.lugar.trim(),
        dia: dia == null ? null : aConductor(dia),
        noche: noche == null ? null : aConductor(noche),
        dudoso: x.dudoso || dia == null || (par != null && par.parecido < 1),
        ruta: par ? { ...par.ruta, parecido: Math.round(par.parecido * 100) } : null,
      };
    });
  const t = l.tarifa;
  const tarifaLeida =
    t && [t.base, t.porKm, t.porMinuto, t.minimo].some((v) => v != null)
      ? {
          base: aCentavos(t.base),
          porKm: aCentavos(t.porKm),
          porMinuto: aCentavos(t.porMinuto),
          minimo: aCentavos(t.minimo),
          nochePct: t.nochePct,
        }
      : null;
  return c.json({
    zona: { id: zona.id, nombre: zona.nombre, moneda: zona.moneda },
    servicio: d.servicio,
    filas,
    tarifa: { hoy: tarifaResumen(fila), leida: fleetPartner ? null : tarifaLeida },
    // Los lugares de la ciudad que la hoja no trae (se quedan como están).
    sinCambio: rutas
      .filter((r) => !filas.some((f) => f.ruta?.id === r.id))
      .map((r) => ({ id: r.id, lugar: r.lugar, dia: r.dia, noche: r.noche })),
  });
}

/** Convierte un precio del cliente a lo que recibe el conductor (mismo reparto que la cotización). */
async function conversorCliente(
  db: D1Database,
  zonaId: string,
  servicio: ServicioTabulador,
  fila: FilaTarifa | null,
) {
  const ctx = await contextoReparto(db, zonaId, servicio);
  const ctxConTarifa = { ...ctx, tarifa: fila ? filaATarifa(fila) : ctx.tarifa };
  return (cliente: number) =>
    deClienteAConductor(cliente, (p) => repartoDePrecio(p, ctxConTarifa).pasajero);
}

listaPrecios.post('/admin/tabulador/lista/leer', (c) => leer(c, 'admin'));
listaPrecios.post('/gerente-zona/tabulador/lista/leer', (c) => leer(c, 'gerente'));

// ── 2. Aplicar ──────────────────────────────────────────────────────────────────────────────────────

const centavos = z
  .number()
  .int()
  .positive()
  .max(10_000_000, { error: 'Ese precio no parece real.' });

const esquemaAplicar = z.object({
  zona: z.string().trim().min(2).max(40),
  servicio: z.enum(SERVICIOS_TABULADOR),
  /** El nombre del archivo subido (para el historial). */
  archivo: z.string().trim().max(160).optional().nullable(),
  filas: z
    .array(
      z.object({
        lugar: z.string().trim().min(2, { error: 'Escribe el nombre del lugar.' }).max(80),
        /** La ruta de hoy que se cambia; sin ella es un lugar nuevo y necesita su punto. */
        rutaId: z.string().max(64).optional().nullable(),
        dia: centavos,
        noche: centavos.optional().nullable(),
        lat: z.number().min(-90).max(90).optional().nullable(),
        lng: z.number().min(-180).max(180).optional().nullable(),
      }),
    )
    .max(300),
  tarifa: z
    .object({
      base: z.number().int().min(0).max(10_000_000),
      porKm: z.number().int().min(0).max(10_000_000),
      porMinuto: z.number().int().min(0).max(10_000_000),
      minimo: centavos,
      nochePct: z.number().int().min(0).max(200),
    })
    .optional()
    .nullable(),
  /** La segunda confirmación de los cambios de más del 50 %. */
  confirmarGrandes: z.boolean().default(false),
});

type CambioRuta = {
  rutaId: string;
  lugar: string;
  nueva: boolean;
  antes: { dia: number; noche: number | null } | null;
  despues: { dia: number; noche: number | null };
};

async function aplicar(c: Parameters<typeof exigir>[0], como: 'admin' | 'gerente') {
  const d = await leerCuerpo(c, esquemaAplicar);
  const { actor, zona, fleetPartner } = await zonaPermitida(c, como, d.zona);
  if (fleetPartner && d.tarifa)
    throw new ErrorDatos('Tu permiso cubre los precios por recorrido.', 'tarifa', 403);
  const db = base(c);
  if (!d.filas.length && !d.tarifa)
    throw new ErrorDatos('La lista no trae ningún precio para aplicar.', 'filas', 422);
  const filaTarifa = await tarifaActiva(db, d.servicio, zona.id);
  if (!filaTarifa || filaTarifa.moneda !== zona.moneda)
    throw new ErrorDatos(
      'Esta ciudad todavía no tiene la tarifa de este servicio. Créala primero.',
      'tarifa',
      409,
    );
  const tarifaHoy = filaATarifa(filaTarifa);
  const minimo = d.tarifa?.minimo ?? tarifaHoy.minimo;
  const rutas = await rutasHoy(db, zona, d.servicio);
  const porId = new Map(rutas.map((r) => [r.id, r]));
  // Tope 1: nada bajo el mínimo de la ciudad.
  const bajo = d.filas.filter((f) => f.dia < minimo || (f.noche != null && f.noche < minimo));
  if (bajo.length)
    throw new ErrorDatos(
      `${bajo.map((f) => f.lugar).join(', ')}: el precio queda bajo el mínimo de la ciudad. Corrígelo.`,
      'filas',
      422,
    );
  // Lugares nuevos: con su punto en el mapa, a una distancia real de la ciudad.
  const salida = await salidaDe(db, zona);
  for (const f of d.filas) {
    if (f.rutaId) {
      if (!porId.has(f.rutaId))
        throw new ErrorDatos(
          `${f.lugar}: ese lugar ya no está en la ciudad. Recarga la tabla.`,
          'filas',
          409,
        );
      continue;
    }
    if (f.lat == null || f.lng == null)
      throw new ErrorDatos(`${f.lugar}: ubícalo en el mapa antes de aplicar.`, 'filas', 422);
    if (distanciaKm({ lat: zona.lat, lng: zona.lng }, { lat: f.lat, lng: f.lng }) > KM_MAXIMO_LUGAR)
      throw new ErrorDatos(
        `${f.lugar}: ese punto queda demasiado lejos de la ciudad.`,
        'filas',
        422,
      );
  }
  // Tope 2: un cambio de más del 50 % pide la segunda confirmación.
  const grandes = d.filas
    .map((f) => {
      const hoy = f.rutaId ? porId.get(f.rutaId) : undefined;
      return { lugar: f.lugar, hoy: hoy?.dia ?? null, nuevo: f.dia };
    })
    .filter((g) => esCambioGrande(g.hoy, g.nuevo));
  const tarifaGrande =
    d.tarifa &&
    (esCambioGrande(tarifaHoy.base, d.tarifa.base) ||
      esCambioGrande(tarifaHoy.porKm, d.tarifa.porKm) ||
      esCambioGrande(tarifaHoy.minimo, d.tarifa.minimo));
  if ((grandes.length || tarifaGrande) && !d.confirmarGrandes)
    return c.json(
      {
        error: 'Hay cambios de más de la mitad del precio de hoy. Confírmalos para aplicar.',
        confirmar: true,
        grandes,
        tarifaGrande: Boolean(tarifaGrande),
      },
      409,
    );

  const cargaId = nuevoId();
  const cambios: CambioRuta[] = [];
  const sentencias: D1PreparedStatement[] = [];
  for (const f of d.filas) {
    const hoy = f.rutaId ? porId.get(f.rutaId) : undefined;
    const noche = f.noche ?? null;
    if (hoy) {
      if (hoy.dia === f.dia && hoy.noche === noche) continue;
      sentencias.push(
        db
          .prepare(
            `UPDATE rutas_precio_zona SET precio = ?, revisar = 0, actualizada_por = ?, actualizada_en = datetime('now')
              WHERE id = ?`,
          )
          .bind(f.dia, actor, hoy.id),
        ...sentenciasNoche(db, hoy.id, noche, actor),
      );
      cambios.push({
        rutaId: hoy.id,
        lugar: hoy.lugar,
        nueva: false,
        antes: { dia: hoy.dia, noche: hoy.noche },
        despues: { dia: f.dia, noche },
      });
      continue;
    }
    const rutaId = nuevoId();
    sentencias.push(
      db
        .prepare(
          `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
             desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, creada_por, actualizada_por,
             grupo, revisar)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0)`,
        )
        .bind(
          rutaId,
          zona.id,
          d.servicio,
          zona.moneda,
          salida.lat,
          salida.lng,
          salida.radioKm,
          salida.nombre,
          f.lat,
          f.lng,
          RADIO_SECTOR_KM,
          f.lugar,
          f.dia,
          actor,
          actor,
        ),
      ...sentenciasNoche(db, rutaId, noche, actor),
    );
    cambios.push({
      rutaId,
      lugar: f.lugar,
      nueva: true,
      antes: null,
      despues: { dia: f.dia, noche },
    });
  }
  const tarifaCambia =
    d.tarifa &&
    (d.tarifa.base !== tarifaHoy.base ||
      d.tarifa.porKm !== tarifaHoy.porKm ||
      d.tarifa.porMinuto !== tarifaHoy.porMinuto ||
      d.tarifa.minimo !== tarifaHoy.minimo ||
      d.tarifa.nochePct * 100 !== (tarifaHoy.recargoNochePb ?? 0));
  if (!cambios.length && !tarifaCambia)
    throw new ErrorDatos('Esos precios ya son los de hoy: no hay nada que cambiar.', 'filas', 422);

  // Primero la tarifa (si falla, no se tocó ningún precio).
  let tarifaNuevaId: string | null = null;
  if (tarifaCambia && d.tarifa) {
    const nueva: TarifaViaje = {
      ...tarifaHoy,
      base: d.tarifa.base,
      porKm: d.tarifa.porKm,
      porMinuto: d.tarifa.porMinuto,
      minimo: d.tarifa.minimo,
      recargoNochePb: d.tarifa.nochePct * 100,
    };
    const guardada = await guardarTarifaViaje(db, actor, {
      servicio: d.servicio,
      zona: zona.id,
      tarifa: nueva,
      dePrueba: filaTarifa.de_prueba === 1,
      motivo: 'Lista de precios subida',
    });
    tarifaNuevaId = guardada?.id ?? null;
  }
  sentencias.push(
    db
      .prepare(
        `INSERT INTO tabulador_cargas (id, zona_id, servicio_id, actor_id, archivo, filas_json, tarifa_antes_id,
           tarifa_nueva_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        cargaId,
        zona.id,
        d.servicio,
        actor,
        d.archivo || null,
        JSON.stringify(cambios),
        tarifaNuevaId ? filaTarifa.id : null,
        tarifaNuevaId,
      ),
    auditoria(db, actor, 'tabulador.lista.aplicar', cargaId, null, {
      zona: zona.id,
      servicio: d.servicio,
      cambios: cambios.length,
      tarifa: tarifaNuevaId,
    }),
  );
  for (let i = 0; i < sentencias.length; i += 100) await db.batch(sentencias.slice(i, i + 100));
  olvidarLugaresDe(zona.id);
  return c.json(
    {
      carga: await cargaPublica(db, cargaId),
      cambiados: cambios.filter((x) => !x.nueva).length,
      nuevos: cambios.filter((x) => x.nueva).length,
      tarifa: Boolean(tarifaNuevaId),
    },
    201,
  );
}

function sentenciasNoche(db: D1Database, rutaId: string, noche: number | null, actor: string) {
  if (noche == null)
    return [db.prepare('DELETE FROM rutas_precio_noche WHERE ruta_id = ?').bind(rutaId)];
  return [
    db
      .prepare(
        `INSERT INTO rutas_precio_noche (ruta_id, precio, actualizado_por) VALUES (?, ?, ?)
         ON CONFLICT (ruta_id) DO UPDATE SET precio = excluded.precio, actualizado_por = excluded.actualizado_por,
           actualizado_en = datetime('now')`,
      )
      .bind(rutaId, noche, actor),
  ];
}

function auditoria(
  db: D1Database,
  actor: string,
  accion: string,
  id: string,
  antes: unknown,
  despues: unknown,
) {
  return db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      actor,
      accion,
      `tabulador:${id}`,
      JSON.stringify(antes ?? null),
      JSON.stringify(despues ?? null),
    );
}

listaPrecios.post('/admin/tabulador/lista/aplicar', (c) => aplicar(c, 'admin'));
listaPrecios.post('/gerente-zona/tabulador/lista/aplicar', (c) => aplicar(c, 'gerente'));

// ── 3. Historial y volver ───────────────────────────────────────────────────────────────────────────

type FilaCarga = {
  id: string;
  zona_id: string;
  servicio_id: ServicioTabulador;
  actor_id: string;
  archivo: string | null;
  filas_json: string;
  tarifa_antes_id: string | null;
  tarifa_nueva_id: string | null;
  estado: 'aplicada' | 'revertida';
  creada_en: string;
  revertida_por: string | null;
  revertida_en: string | null;
  quien?: string | null;
};

const SELECT_CARGA = `SELECT k.*, u.nombre AS quien FROM tabulador_cargas k LEFT JOIN usuarios u ON u.id = k.actor_id`;

async function cargaPublica(db: D1Database, id: string) {
  const k = await db.prepare(`${SELECT_CARGA} WHERE k.id = ?`).bind(id).first<FilaCarga>();
  return k ? publica(k) : null;
}

function publica(k: FilaCarga) {
  const cambios = JSON.parse(k.filas_json) as CambioRuta[];
  return {
    id: k.id,
    zona: k.zona_id,
    servicio: k.servicio_id,
    archivo: k.archivo,
    quien: k.quien ?? 'Equipo Divoox',
    creadaEn: k.creada_en,
    estado: k.estado,
    revertidaEn: k.revertida_en,
    tarifa: Boolean(k.tarifa_nueva_id),
    cambios,
  };
}

async function historial(c: Parameters<typeof exigir>[0], como: 'admin' | 'gerente') {
  const q = z
    .object({
      zona: z.string().trim().min(2).max(40),
      servicio: z.enum(SERVICIOS_TABULADOR).optional(),
    })
    .parse(c.req.query());
  const { zona, actor, fleetPartner } = await zonaPermitida(c, como, q.zona);
  const { results } = await base(c)
    .prepare(
      `${SELECT_CARGA} WHERE k.zona_id = ? AND (? IS NULL OR k.servicio_id = ?) ORDER BY k.creada_en DESC, k.rowid DESC LIMIT 30`,
    )
    .bind(zona.id, q.servicio ?? null, q.servicio ?? null)
    .all<FilaCarga>();
  return c.json({
    cargas: results
      .filter((k) => !fleetPartner || (k.actor_id === actor && !k.tarifa_nueva_id))
      .map(publica),
  });
}

listaPrecios.get('/admin/tabulador/lista/historial', (c) => historial(c, 'admin'));
listaPrecios.get('/gerente-zona/tabulador/lista/historial', (c) => historial(c, 'gerente'));

/** Volver a como estaba antes de una carga: solo la más nueva de su ciudad y servicio, y si nadie la cambió. */
async function volver(c: Parameters<typeof exigir>[0], como: 'admin' | 'gerente') {
  const db = base(c);
  const k = await db
    .prepare('SELECT * FROM tabulador_cargas WHERE id = ?')
    .bind(c.req.param('id') ?? '')
    .first<FilaCarga>();
  if (!k) throw new ErrorDatos('Esa carga no existe.', undefined, 404);
  const { actor, zona, fleetPartner } = await zonaPermitida(c, como, k.zona_id);
  if (fleetPartner && (k.actor_id !== actor || k.tarifa_nueva_id))
    throw new ErrorDatos('Solo puedes deshacer tus propias listas de recorridos.', undefined, 403);
  if (k.estado !== 'aplicada') throw new ErrorDatos('Esa carga ya se deshizo.', undefined, 409);
  const ultima = await db
    .prepare(
      `SELECT id FROM tabulador_cargas WHERE zona_id = ? AND servicio_id = ? AND estado = 'aplicada'
        ORDER BY creada_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(k.zona_id, k.servicio_id)
    .first<{ id: string }>();
  if (ultima?.id !== k.id)
    throw new ErrorDatos('Primero deshaz la lista más nueva de esta ciudad.', undefined, 409);
  const cambios = JSON.parse(k.filas_json) as CambioRuta[];
  const rutas = await rutasHoy(db, zona, k.servicio_id);
  const porId = new Map(rutas.map((r) => [r.id, r]));
  const movidas = cambios.filter((x) => {
    const r = porId.get(x.rutaId);
    return !r || r.dia !== x.despues.dia || r.noche !== x.despues.noche;
  });
  if (movidas.length)
    throw new ErrorDatos(
      `${movidas.map((x) => x.lugar).join(', ')}: ya cambió después de esta lista. Corrígelo a mano.`,
      undefined,
      409,
    );
  const sentencias: D1PreparedStatement[] = [];
  for (const x of cambios) {
    if (x.nueva || !x.antes) {
      sentencias.push(
        db
          .prepare(
            "UPDATE rutas_precio_zona SET activa = 0, actualizada_por = ?, actualizada_en = datetime('now') WHERE id = ?",
          )
          .bind(actor, x.rutaId),
        db.prepare('DELETE FROM rutas_precio_noche WHERE ruta_id = ?').bind(x.rutaId),
      );
      continue;
    }
    sentencias.push(
      db
        .prepare(
          "UPDATE rutas_precio_zona SET precio = ?, actualizada_por = ?, actualizada_en = datetime('now') WHERE id = ?",
        )
        .bind(x.antes.dia, actor, x.rutaId),
      ...sentenciasNoche(db, x.rutaId, x.antes.noche, actor),
    );
  }
  // La tarifa vuelve a la de antes (una versión nueva con sus números), si nadie la cambió después.
  if (k.tarifa_antes_id && k.tarifa_nueva_id) {
    const activa = await tarifaActiva(db, k.servicio_id, zona.id);
    if (activa?.id !== k.tarifa_nueva_id)
      throw new ErrorDatos(
        'La tarifa de la ciudad cambió después de esta lista. Corrígela a mano.',
        undefined,
        409,
      );
    const vieja = await db
      .prepare('SELECT * FROM tarifas_viaje WHERE id = ?')
      .bind(k.tarifa_antes_id)
      .first<FilaTarifa>();
    if (vieja)
      await guardarTarifaViaje(db, actor, {
        servicio: k.servicio_id,
        zona: zona.id,
        tarifa: filaATarifa(vieja),
        dePrueba: vieja.de_prueba === 1,
        motivo: 'Se deshizo una lista de precios',
      });
  }
  sentencias.push(
    db
      .prepare(
        "UPDATE tabulador_cargas SET estado = 'revertida', revertida_por = ?, revertida_en = datetime('now') WHERE id = ?",
      )
      .bind(actor, k.id),
    auditoria(db, actor, 'tabulador.lista.volver', k.id, null, { cambios: cambios.length }),
  );
  for (let i = 0; i < sentencias.length; i += 100) await db.batch(sentencias.slice(i, i + 100));
  olvidarLugaresDe(zona.id);
  return c.json({ carga: await cargaPublica(db, k.id) });
}

listaPrecios.post('/admin/tabulador/lista/:id/volver', (c) => volver(c, 'admin'));
listaPrecios.post('/gerente-zona/tabulador/lista/:id/volver', (c) => volver(c, 'gerente'));
