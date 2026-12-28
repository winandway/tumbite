import { Hono } from 'hono';
import { z } from 'zod';
import { cotizarViaje, distanciaKm, estimarRuta } from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { type Variables, base, exigir } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';
import { filaATarifa, tarifaActiva } from './rutas/viajesPasajero';
import { olvidarLugaresDe } from './lugaresPropios';

/**
 * C-TABULADOR-SERVIDOR (2 dic 2026, Richard: «yo no tengo tiempo para darle aceptar, aceptar… el deber de
 * ustedes es tomar esos precios y agregárselos al sistema») — todos los países, Moto y Carro.
 *
 * El tabulador de cada ciudad vive en el servidor. El Gerente de Zona propone el precio de un sector de SU
 * zona y:
 * - si el sector tiene un punto seguro en el mapa (dentro del radio de su ciudad) y el precio queda entre
 *   la MITAD y el DOBLE de lo que cobra la tarifa de la ciudad desde la salida hasta ese punto, se aplica
 *   solo como precio fijo de la zona (`rutas_precio_zona`) y el superadmin lo ve en la campana con
 *   «Deshacer»;
 * - si queda fuera de ese rango (o la ciudad no tiene tarifa), espera un toque del superadmin;
 * - si no tiene un punto seguro, queda en «revisar» y NO se cobra fijo hasta que alguien lo ponga en el
 *   mapa.
 * Cada paso queda en `auditoria_admin`. Nunca se borra nada: se apaga o se vuelve al precio anterior.
 */
export const tabuladorZona = new Hono<{ Bindings: Env; Variables: Variables }>();

export const SERVICIOS_TABULADOR = ['moto', 'carro'] as const;
export type ServicioTabulador = (typeof SERVICIOS_TABULADOR)[number];
/** El rango que se aplica solo: de la mitad al doble de la tarifa de la ciudad para esa distancia. */
export const RANGO_TABULADOR = { minimo: 0.5, maximo: 2 } as const;
/** Radio del sector cuando nadie dice otro (una ruta fija cubre lo que cae a este radio del punto). */
export const RADIO_SECTOR_KM = 0.8;
/** Sin salida cargada: el centro de la ciudad, con este radio. */
export const RADIO_SALIDA_KM = 3;
/** Tope de propuestas por persona y día (un dedo que se queda pegado no llena la tabla). */
export const TOPE_PROPUESTAS_DIA = 300;

type Punto = { lat: number; lng: number };
type Salida = Punto & { nombre: string; radioKm: number };
type Zona = {
  id: string;
  nombre: string;
  moneda: string;
  lat: number;
  lng: number;
  radio_km: number;
};

export type FilaPropuesta = {
  id: string;
  zona_id: string;
  servicio_id: ServicioTabulador;
  moneda: string;
  lugar: string;
  grupo: string | null;
  precio: number;
  lat: number | null;
  lng: number | null;
  radio_km: number | null;
  calculado: number | null;
  estado: 'aplicada' | 'pendiente' | 'revisar' | 'rechazada' | 'deshecha';
  ruta_id: string | null;
  ruta_nueva: number;
  precio_anterior: number | null;
  nota: string | null;
  propuesta_por: string;
  creada_en: string;
  decidida_por: string | null;
  decidida_en: string | null;
  motivo: string | null;
};

/** ¿Entra en el rango que se aplica solo? Una sola pieza: la usan el servidor y su prueba. */
export function dentroDeRango(precio: number, calculado: number | null): boolean {
  if (calculado == null || calculado <= 0) return false;
  return (
    precio >= calculado * RANGO_TABULADOR.minimo && precio <= calculado * RANGO_TABULADOR.maximo
  );
}

async function zonaDe(db: D1Database, id: string): Promise<Zona> {
  const z0 = await db
    .prepare('SELECT id, nombre, moneda, lat, lng, radio_km FROM zonas WHERE id = ?')
    .bind(id.toUpperCase())
    .first<Zona>();
  if (!z0) throw new ErrorDatos('Esa ciudad no existe.', 'zona', 404);
  return z0;
}

export async function salidaDe(db: D1Database, zona: Zona): Promise<Salida> {
  const s = await db
    .prepare('SELECT nombre, lat, lng, radio_km FROM tabulador_salidas WHERE zona_id = ?')
    .bind(zona.id)
    .first<{ nombre: string; lat: number; lng: number; radio_km: number }>();
  if (s) return { nombre: s.nombre, lat: s.lat, lng: s.lng, radioKm: s.radio_km };
  return { nombre: zona.nombre, lat: zona.lat, lng: zona.lng, radioKm: RADIO_SALIDA_KM };
}

/** El punto es seguro si cae dentro del radio de la ciudad (lo de afuera es casi siempre otro lugar). */
export function puntoSeguro(zona: Zona, p: Partial<Punto>): p is Punto {
  if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return false;
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return false;
  return distanciaKm({ lat: zona.lat, lng: zona.lng }, p as Punto) <= zona.radio_km;
}

/** Lo que cobra la tarifa de la ciudad desde la salida hasta el punto (null sin tarifa en su moneda). */
export async function calculadoPara(
  db: D1Database,
  zona: Zona,
  servicio: ServicioTabulador,
  salida: Punto,
  punto: Punto,
): Promise<number | null> {
  const fila = await tarifaActiva(db, servicio, zona.id);
  if (!fila || fila.moneda !== zona.moneda) return null;
  const t = filaATarifa(fila);
  return cotizarViaje(t, estimarRuta(t, salida, punto)).total;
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

/** Las sentencias que aplican una propuesta: cambia el precio de su ruta o crea la ruta. */
export async function sentenciasAplicar(
  db: D1Database,
  p: Pick<
    FilaPropuesta,
    'id' | 'zona_id' | 'servicio_id' | 'moneda' | 'lugar' | 'grupo' | 'precio'
  >,
  punto: Punto,
  radioKm: number,
  salida: Salida,
  actor: string,
) {
  const existe = await db
    .prepare(
      `SELECT id, precio FROM rutas_precio_zona WHERE zona_id = ? AND servicio_id = ? AND activa = 1
         AND moneda = ? AND lower(hasta_nombre) = lower(?) ORDER BY creada_en LIMIT 1`,
    )
    .bind(p.zona_id, p.servicio_id, p.moneda, p.lugar)
    .first<{ id: string; precio: number }>();
  if (existe)
    return {
      rutaId: existe.id,
      nueva: false,
      anterior: existe.precio,
      sentencias: [
        db
          .prepare(
            `UPDATE rutas_precio_zona SET precio = ?, revisar = 0, actualizada_por = ?, actualizada_en = datetime('now')
              WHERE id = ?`,
          )
          .bind(p.precio, actor, existe.id),
      ],
    };
  const rutaId = nuevoId();
  return {
    rutaId,
    nueva: true,
    anterior: null,
    sentencias: [
      db
        .prepare(
          `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
             desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, creada_por, actualizada_por,
             grupo, revisar)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        )
        .bind(
          rutaId,
          p.zona_id,
          p.servicio_id,
          p.moneda,
          salida.lat,
          salida.lng,
          salida.radioKm,
          salida.nombre,
          punto.lat,
          punto.lng,
          radioKm,
          p.lugar,
          p.precio,
          actor,
          actor,
          p.grupo,
        ),
    ],
  };
}

const esquemaPropuesta = z.object({
  zona: z.string().trim().min(1).max(40),
  servicio: z.enum(SERVICIOS_TABULADOR),
  lugar: z.string().trim().min(2, { error: 'Escribe el nombre del sector.' }).max(80),
  grupo: z.string().trim().max(60).optional().nullable(),
  /** En centavos de la moneda de la ciudad. */
  precio: z
    .number()
    .int()
    .positive({ error: 'Escribe el precio.' })
    .max(10_000_000, { error: 'Ese precio no parece real.' }),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  radioKm: z.number().positive().max(10).optional().nullable(),
  nota: z.string().trim().max(300).optional().nullable(),
});

export const esquemaPrecioOperaciones = esquemaPropuesta
  .pick({
    zona: true,
    servicio: true,
    lugar: true,
    precio: true,
  })
  .strict();

// Operaciones solo propone importes. La ubicación y el grupo provienen de la ruta activa.
async function rutaOperaciones(
  db: D1Database,
  zona: Zona,
  d: z.infer<typeof esquemaPrecioOperaciones>,
) {
  const { results } = await db
    .prepare(
      `SELECT id, hasta_nombre AS lugar, grupo, hasta_lat AS lat, hasta_lng AS lng, hasta_radio_km AS radioKm, revisar
    FROM rutas_precio_zona WHERE zona_id=? AND servicio_id=? AND activa=1 AND moneda=? AND lower(hasta_nombre)=lower(?) LIMIT 2`,
    )
    .bind(zona.id, d.servicio, zona.moneda, d.lugar)
    .all<
      Punto & { id: string; lugar: string; grupo: string | null; radioKm: number; revisar: number }
    >();
  const ruta = results[0];
  if (!ruta || results.length !== 1 || ruta.revisar !== 0 || !puntoSeguro(zona, ruta))
    throw new ErrorDatos('Este sector requiere revisión antes de cambiar su precio.', 'lugar', 409);
  return ruta;
}

/** Recibe una propuesta y la deja aplicada, pendiente o en revisar (una sola pieza para todos). */
export async function proponer(
  db: D1Database,
  actor: string,
  d: z.infer<typeof esquemaPropuesta>,
  /**
   * `revisar`: entra a revisión aunque tenga punto y rango (precios que NO puso el Gerente, como la
   * propuesta de Divoox de Guayana: esperan a que el Gerente guarde los suyos o a un toque del equipo).
   */
  opciones: { revisar?: boolean; delegacion?: { operadorId: string; titularId: string } } = {},
): Promise<FilaPropuesta> {
  const zona = await zonaDe(db, d.zona);
  const ruta = opciones.delegacion ? await rutaOperaciones(db, zona, d) : null;
  if (ruta)
    d = {
      ...d,
      lugar: ruta.lugar,
      grupo: ruta.grupo,
      lat: ruta.lat,
      lng: ruta.lng,
      radioKm: ruta.radioKm,
    };
  const hoy = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM tabulador_propuestas WHERE propuesta_por = ? AND creada_en >= date('now')",
    )
    .bind(actor)
    .first<{ n: number }>();
  if (Number(hoy?.n ?? 0) >= TOPE_PROPUESTAS_DIA)
    throw new ErrorDatos('Llegaste al tope de propuestas de hoy. Sigue mañana.', undefined, 429);
  const salida = await salidaDe(db, zona);
  const punto = { lat: d.lat ?? undefined, lng: d.lng ?? undefined };
  const seguro = puntoSeguro(zona, punto);
  const calculado = seguro ? await calculadoPara(db, zona, d.servicio, salida, punto) : null;
  const id = nuevoId();
  const fila: Omit<FilaPropuesta, 'creada_en' | 'decidida_por' | 'decidida_en' | 'motivo'> = {
    id,
    zona_id: zona.id,
    servicio_id: d.servicio,
    moneda: zona.moneda,
    lugar: d.lugar,
    grupo: d.grupo || null,
    precio: d.precio,
    lat: seguro ? punto.lat : null,
    lng: seguro ? punto.lng : null,
    radio_km: d.radioKm ?? RADIO_SECTOR_KM,
    calculado,
    estado:
      !seguro || opciones.revisar
        ? 'revisar'
        : dentroDeRango(d.precio, calculado)
          ? 'aplicada'
          : 'pendiente',
    ruta_id: null,
    ruta_nueva: 0,
    precio_anterior: null,
    nota: d.nota || null,
    propuesta_por: actor,
  };
  const extra: D1PreparedStatement[] = [];
  if (fila.estado === 'aplicada' && seguro) {
    const ap = await sentenciasAplicar(
      db,
      fila,
      punto,
      fila.radio_km ?? RADIO_SECTOR_KM,
      salida,
      actor,
    );
    // Si la ruta dejó de estar activa, nunca se ejecuta el INSERT de la vía general.
    if (ruta && (ap.nueva || ap.rutaId !== ruta.id))
      throw new ErrorDatos('La ruta cambió. Actualiza la lista.', 'lugar', 409);
    fila.ruta_id = ap.rutaId;
    fila.ruta_nueva = ap.nueva ? 1 : 0;
    fila.precio_anterior = ap.anterior;
    extra.push(...ap.sentencias);
  }
  await db.batch([
    db
      .prepare(
        `INSERT INTO tabulador_propuestas (id, zona_id, servicio_id, moneda, lugar, grupo, precio, lat, lng, radio_km,
           calculado, estado, ruta_id, ruta_nueva, precio_anterior, nota, propuesta_por, decidida_por, decidida_en)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        fila.id,
        fila.zona_id,
        fila.servicio_id,
        fila.moneda,
        fila.lugar,
        fila.grupo,
        fila.precio,
        fila.lat,
        fila.lng,
        fila.radio_km,
        fila.calculado,
        fila.estado,
        fila.ruta_id,
        fila.ruta_nueva,
        fila.precio_anterior,
        fila.nota,
        actor,
        fila.estado === 'aplicada' ? 'regla' : null,
        fila.estado === 'aplicada' ? new Date().toISOString() : null,
      ),
    ...extra,
    // Lo que esperaba del mismo sector y servicio queda reemplazado por lo nuevo (gana lo último).
    db
      .prepare(
        `UPDATE tabulador_propuestas SET estado = 'rechazada', motivo = 'Reemplazada por un precio nuevo',
           decidida_por = ?, decidida_en = datetime('now')
         WHERE zona_id = ? AND servicio_id = ? AND lower(lugar) = lower(?) AND id <> ?
           AND estado IN ('pendiente', 'revisar')`,
      )
      .bind(actor, fila.zona_id, fila.servicio_id, fila.lugar, id),
    // actor_id referencia usuarios. La firma de Operaciones queda individual en la propuesta y la auditoría.
    auditoria(
      db,
      opciones.delegacion?.titularId ?? actor,
      `tabulador.propuesta.${fila.estado}`,
      id,
      null,
      opciones.delegacion
        ? {
            ...fila,
            rol: 'operaciones',
            titular_id: opciones.delegacion.titularId,
            operador_id: opciones.delegacion.operadorId,
          }
        : fila,
    ),
  ]);
  if (fila.estado === 'aplicada') olvidarLugaresDe(zona.id);
  return (await propuesta(db, id)) as FilaPropuesta;
}

async function propuesta(db: D1Database, id: string) {
  return db
    .prepare('SELECT * FROM tabulador_propuestas WHERE id = ?')
    .bind(id)
    .first<FilaPropuesta>();
}

async function propuestaExistente(db: D1Database, id: string) {
  const p = await propuesta(db, id);
  if (!p) throw new ErrorDatos('Esa propuesta no existe.', undefined, 404);
  return p;
}

export function propuestaPublica(p: FilaPropuesta) {
  return {
    id: p.id,
    zona: p.zona_id,
    servicio: p.servicio_id,
    moneda: p.moneda,
    lugar: p.lugar,
    grupo: p.grupo,
    precio: p.precio,
    punto: p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null,
    calculado: p.calculado,
    rango:
      p.calculado != null
        ? {
            minimo: Math.ceil(p.calculado * RANGO_TABULADOR.minimo),
            maximo: Math.floor(p.calculado * RANGO_TABULADOR.maximo),
          }
        : null,
    estado: p.estado,
    precioAnterior: p.precio_anterior,
    rutaNueva: p.ruta_nueva === 1,
    nota: p.nota,
    creadaEn: p.creada_en,
    decididaEn: p.decidida_en,
    motivo: p.motivo,
  };
}

/** Las zonas donde esta persona es Gerente de Zona hoy. */
export async function zonasDelGerente(db: D1Database, usuarioId: string): Promise<string[]> {
  const { results } = await db
    .prepare('SELECT zona_id FROM gerentes_zona WHERE usuario_id = ? AND fin_en IS NULL')
    .bind(usuarioId)
    .all<{ zona_id: string }>();
  return results.map((r) => r.zona_id);
}

/** C-TABULADOR-FLOTA. Un permiso de precios no es un cargo de gerencia.
 * La autorización se liga a los tres identificadores. Cambiar al titular o la zona no la transfiere. */
export async function zonasConTabulador(db: D1Database, usuarioId: string) {
  const gerencia = await zonasDelGerente(db, usuarioId);
  const { results } = await db
    .prepare(
      `SELECT DISTINCT s.zona_id FROM socios_flota s
 JOIN config c ON c.clave='tabulador_flota:' || s.id AND c.valor=s.usuario_id || ':' || s.zona_id
 JOIN zonas z ON z.id=s.zona_id AND z.activa=1
 JOIN usuarios u ON u.id=s.usuario_id AND u.activo=1
 WHERE s.usuario_id=? AND s.activo=1 ORDER BY s.zona_id`,
    )
    .bind(usuarioId)
    .all<{ zona_id: string }>();
  const zonas = new Set([...gerencia, ...results.map((f) => f.zona_id)]);
  return [...zonas].map((id) => ({ id, fleetPartner: !gerencia.includes(id) }));
}

/** El tabulador de una ciudad: sus precios fijos por sector (moto y carro) y las propuestas recientes. */
async function tabuladorDe(db: D1Database, zona: Zona) {
  const salida = await salidaDe(db, zona);
  const [rutas, props] = await db.batch([
    db
      .prepare(
        `SELECT id, servicio_id, hasta_nombre, grupo, precio, revisar FROM rutas_precio_zona
          WHERE zona_id = ? AND activa = 1 AND servicio_id IN ('moto', 'carro') ORDER BY grupo, hasta_nombre LIMIT 400`,
      )
      .bind(zona.id),
    db
      .prepare(
        'SELECT * FROM tabulador_propuestas WHERE zona_id = ? ORDER BY creada_en DESC LIMIT 100',
      )
      .bind(zona.id),
  ]);
  const sectores = new Map<
    string,
    {
      lugar: string;
      grupo: string | null;
      moto: number | null;
      carro: number | null;
      revisar: boolean;
    }
  >();
  for (const r of (rutas?.results ?? []) as {
    servicio_id: string;
    hasta_nombre: string;
    grupo: string | null;
    precio: number;
    revisar: number;
  }[]) {
    const k = r.hasta_nombre.toLowerCase();
    const s = sectores.get(k) ?? {
      lugar: r.hasta_nombre,
      grupo: r.grupo,
      moto: null,
      carro: null,
      revisar: false,
    };
    if (r.servicio_id === 'moto') s.moto = r.precio;
    if (r.servicio_id === 'carro') s.carro = r.precio;
    s.revisar ||= r.revisar === 1;
    sectores.set(k, s);
  }
  return {
    zona: { id: zona.id, nombre: zona.nombre, moneda: zona.moneda },
    salida,
    rango: RANGO_TABULADOR,
    sectores: [...sectores.values()],
    propuestas: ((props?.results ?? []) as FilaPropuesta[]).map(propuestaPublica),
  };
}

export async function tabuladorDeZona(db: D1Database, zonaId: string) {
  return tabuladorDe(db, await zonaDe(db, zonaId));
}

// ── El Gerente de Zona ─────────────────────────────────────────────────────────────────────────────

tabuladorZona.get('/gerente-zona/tabulador', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const zonas = await zonasConTabulador(db, u.id);
  c.header('cache-control', 'private, no-store');
  const out = [];
  for (const { id, fleetPartner } of zonas)
    out.push({
      ...(await tabuladorDeZona(db, id)),
      ...(fleetPartner ? { fleetPartner: true } : {}),
    });
  return c.json({ zonas: out });
});

tabuladorZona.post('/gerente-zona/tabulador/propuestas', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const d = await leerCuerpo(c, esquemaPropuesta);
  const zonas = await zonasConTabulador(db, u.id);
  if (!zonas.some((z) => z.id === d.zona.toUpperCase()))
    throw new ErrorDatos('Solo puedes proponer precios de tu propia zona.', 'zona', 403);
  const p = await proponer(db, u.id, d);
  return c.json({ propuesta: propuestaPublica(p) }, 201);
});

// ── El superadmin ──────────────────────────────────────────────────────────────────────────────────

tabuladorZona.get('/admin/tabulador', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const q = z
    .object({
      zona: z.string().max(40).optional(),
      estado: z.enum(['aplicada', 'pendiente', 'revisar', 'rechazada', 'deshecha']).optional(),
    })
    .parse(c.req.query());
  const { results } = await db
    .prepare(
      `SELECT p.*, z.nombre AS ciudad FROM tabulador_propuestas p LEFT JOIN zonas z ON z.id = p.zona_id
        WHERE (?1 IS NULL OR p.zona_id = ?1) AND (?2 IS NULL OR p.estado = ?2)
        ORDER BY CASE p.estado WHEN 'pendiente' THEN 0 WHEN 'revisar' THEN 1 ELSE 2 END, p.creada_en DESC LIMIT 200`,
    )
    .bind(q.zona?.toUpperCase() ?? null, q.estado ?? null)
    .all<FilaPropuesta & { ciudad: string | null }>();
  // La ciudad va en cada tarjeta del superadmin (C-TARJETA-POR-CASO): el nombre de la zona del precio.
  return c.json({
    propuestas: results.map((p) => ({ ...propuestaPublica(p), ciudad: p.ciudad ?? null })),
    rango: RANGO_TABULADOR,
  });
});

tabuladorZona.post('/admin/tabulador/propuestas', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaPropuesta);
  const p = await proponer(base(c), admin.id, d);
  return c.json({ propuesta: propuestaPublica(p) }, 201);
});

/** Aprobar con un toque. Lo de «revisar» necesita su punto (el equipo lo pone en el mapa). */
tabuladorZona.post('/admin/tabulador/propuestas/:id/aprobar', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const p = await propuestaExistente(db, c.req.param('id'));
  if (p.estado !== 'pendiente' && p.estado !== 'revisar')
    throw new ErrorDatos('Esta propuesta ya se decidió.', undefined, 409);
  const d = await leerCuerpo(
    c,
    z.object({ lat: z.number().optional(), lng: z.number().optional() }).default({}),
  );
  const zona = await zonaDe(db, p.zona_id);
  const punto = { lat: d.lat ?? p.lat ?? undefined, lng: d.lng ?? p.lng ?? undefined };
  if (!puntoSeguro(zona, punto))
    throw new ErrorDatos(
      'Pon el punto del sector en el mapa (dentro de su ciudad) para aprobarlo.',
      'punto',
      422,
    );
  const salida = await salidaDe(db, zona);
  const calculado = await calculadoPara(db, zona, p.servicio_id, salida, punto);
  const ap = await sentenciasAplicar(db, p, punto, p.radio_km ?? RADIO_SECTOR_KM, salida, admin.id);
  await db.batch([
    db
      .prepare(
        `UPDATE tabulador_propuestas SET estado = 'aplicada', lat = ?, lng = ?, calculado = ?, ruta_id = ?,
           ruta_nueva = ?, precio_anterior = ?, decidida_por = ?, decidida_en = datetime('now')
         WHERE id = ? AND estado IN ('pendiente', 'revisar')`,
      )
      .bind(
        punto.lat,
        punto.lng,
        calculado,
        ap.rutaId,
        ap.nueva ? 1 : 0,
        ap.anterior,
        admin.id,
        p.id,
      ),
    ...ap.sentencias,
    auditoria(db, admin.id, 'tabulador.aprobar', p.id, propuestaPublica(p), { punto, calculado }),
  ]);
  olvidarLugaresDe(zona.id);
  return c.json({ propuesta: propuestaPublica(await propuestaExistente(db, p.id)) });
});

/**
 * C-TABULADOR-APROBAR-TODAS (2 dic 2026, Richard por Gerencia: «una sola acción "Aprobar todas las
 * propuestas de esta ciudad", que muestre antes el cambio de cada precio y aplique todo junto»). Sin
 * `confirmar`, solo MUESTRA (no escribe nada): cada propuesta por decidir de la ciudad con lo que el
 * pasajero paga hoy y lo que pagaría (el pasajero paga el menor entre el precio fijo y la tarifa). Con
 * `confirmar`, aplica todas las que tienen su punto, en UN lote, con su auditoría una por una y una
 * de la acción entera. Las que no tienen punto quedan como estaban y se dicen.
 */
tabuladorZona.post('/admin/tabulador/zonas/:zona/aprobar-todas', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({ confirmar: z.boolean().default(false) }).default({ confirmar: false }),
  );
  const zona = await zonaDe(db, c.req.param('zona'));
  const salida = await salidaDe(db, zona);
  const { results } = await db
    .prepare(
      `SELECT * FROM tabulador_propuestas WHERE zona_id = ? AND estado IN ('pendiente', 'revisar')
        ORDER BY grupo, lugar, servicio_id LIMIT 400`,
    )
    .bind(zona.id)
    .all<FilaPropuesta>();
  const cambios = [];
  const sentencias: D1PreparedStatement[] = [];
  for (const p of results) {
    const punto = { lat: p.lat ?? undefined, lng: p.lng ?? undefined };
    if (!puntoSeguro(zona, punto)) {
      cambios.push({ id: p.id, lugar: p.lugar, servicio: p.servicio_id, aplicable: false });
      continue;
    }
    const calculado = await calculadoPara(db, zona, p.servicio_id, salida, punto);
    const ap = await sentenciasAplicar(
      db,
      p,
      punto,
      p.radio_km ?? RADIO_SECTOR_KM,
      salida,
      admin.id,
    );
    const hoy = Math.min(ap.anterior ?? Infinity, calculado ?? Infinity);
    cambios.push({
      id: p.id,
      lugar: p.lugar,
      grupo: p.grupo,
      servicio: p.servicio_id,
      aplicable: true,
      precio: p.precio,
      antes: Number.isFinite(hoy) ? hoy : null,
      despues: calculado == null ? p.precio : Math.min(p.precio, calculado),
    });
    if (!d.confirmar) continue;
    sentencias.push(
      db
        .prepare(
          `UPDATE tabulador_propuestas SET estado = 'aplicada', calculado = ?, ruta_id = ?, ruta_nueva = ?,
             precio_anterior = ?, decidida_por = ?, decidida_en = datetime('now')
           WHERE id = ? AND estado IN ('pendiente', 'revisar')`,
        )
        .bind(calculado, ap.rutaId, ap.nueva ? 1 : 0, ap.anterior, admin.id, p.id),
      ...ap.sentencias,
      auditoria(db, admin.id, 'tabulador.aprobar', p.id, propuestaPublica(p), {
        punto,
        calculado,
        enLote: true,
      }),
    );
  }
  const aplicables = cambios.filter((x) => x.aplicable).length;
  if (d.confirmar && aplicables) {
    sentencias.push(
      auditoria(db, admin.id, 'tabulador.aprobar_todas', zona.id, null, {
        aplicadas: aplicables,
        sinPunto: cambios.length - aplicables,
      }),
    );
    // Lotes de 100: una ciudad entera son unas 200 sentencias.
    for (let i = 0; i < sentencias.length; i += 100) await db.batch(sentencias.slice(i, i + 100));
    olvidarLugaresDe(zona.id);
  }
  return c.json({
    zona: { id: zona.id, nombre: zona.nombre, moneda: zona.moneda },
    aplicado: Boolean(d.confirmar && aplicables),
    aplicables,
    sinPunto: cambios.length - aplicables,
    cambios,
  });
});

tabuladorZona.post('/admin/tabulador/propuestas/:id/rechazar', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const p = await propuestaExistente(db, c.req.param('id'));
  if (p.estado !== 'pendiente' && p.estado !== 'revisar')
    throw new ErrorDatos('Esta propuesta ya se decidió.', undefined, 409);
  const d = await leerCuerpo(
    c,
    z.object({ motivo: z.string().trim().max(300).optional() }).default({}),
  );
  await db.batch([
    db
      .prepare(
        "UPDATE tabulador_propuestas SET estado = 'rechazada', motivo = ?, decidida_por = ?, decidida_en = datetime('now') WHERE id = ?",
      )
      .bind(d.motivo || null, admin.id, p.id),
    auditoria(db, admin.id, 'tabulador.rechazar', p.id, propuestaPublica(p), d),
  ]);
  return c.json({ propuesta: propuestaPublica(await propuestaExistente(db, p.id)) });
});

/** Deshacer lo aplicado: vuelve al precio anterior, o apaga la ruta si la creó esta propuesta. */
tabuladorZona.post('/admin/tabulador/propuestas/:id/deshacer', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const p = await propuestaExistente(db, c.req.param('id'));
  if (p.estado !== 'aplicada' || !p.ruta_id)
    throw new ErrorDatos('Solo se deshace un precio que ya se aplicó.', undefined, 409);
  const ruta = await db
    .prepare('SELECT precio, activa FROM rutas_precio_zona WHERE id = ?')
    .bind(p.ruta_id)
    .first<{ precio: number; activa: number }>();
  if (!ruta || ruta.activa !== 1 || ruta.precio !== p.precio)
    throw new ErrorDatos(
      'Ese precio ya cambió después. Corrígelo en «Precios por zona».',
      undefined,
      409,
    );
  await db.batch([
    p.ruta_nueva === 1 || p.precio_anterior == null
      ? db
          .prepare(
            "UPDATE rutas_precio_zona SET activa = 0, actualizada_por = ?, actualizada_en = datetime('now') WHERE id = ?",
          )
          .bind(admin.id, p.ruta_id)
      : db
          .prepare(
            "UPDATE rutas_precio_zona SET precio = ?, actualizada_por = ?, actualizada_en = datetime('now') WHERE id = ?",
          )
          .bind(p.precio_anterior, admin.id, p.ruta_id),
    db
      .prepare(
        "UPDATE tabulador_propuestas SET estado = 'deshecha', decidida_por = ?, decidida_en = datetime('now') WHERE id = ?",
      )
      .bind(admin.id, p.id),
    auditoria(db, admin.id, 'tabulador.deshacer', p.id, propuestaPublica(p), {
      precio: p.precio_anterior,
      apagada: p.ruta_nueva === 1,
    }),
  ]);
  olvidarLugaresDe(p.zona_id);
  return c.json({ propuesta: propuestaPublica(await propuestaExistente(db, p.id)) });
});

/** La salida de referencia de una ciudad (desde donde se mide y desde donde rige el precio fijo). */
tabuladorZona.put('/admin/tabulador/salidas/:zona', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const zona = await zonaDe(db, c.req.param('zona'));
  const d = await leerCuerpo(
    c,
    z.object({
      nombre: z.string().trim().min(2).max(80),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      radioKm: z.number().positive().max(10),
    }),
  );
  if (!puntoSeguro(zona, d))
    throw new ErrorDatos('La salida tiene que quedar dentro de la ciudad.', 'punto', 422);
  const antes = await salidaDe(db, zona);
  await db.batch([
    db
      .prepare(
        `INSERT INTO tabulador_salidas (zona_id, nombre, lat, lng, radio_km) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(zona_id) DO UPDATE SET nombre = excluded.nombre, lat = excluded.lat, lng = excluded.lng,
           radio_km = excluded.radio_km`,
      )
      .bind(zona.id, d.nombre, d.lat, d.lng, d.radioKm),
    auditoria(db, admin.id, 'tabulador.salida', zona.id, antes, d),
  ]);
  return c.json({ salida: await salidaDe(db, zona) });
});
