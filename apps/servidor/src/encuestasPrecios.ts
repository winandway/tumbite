import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { type Variables, base, exigir } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';
import { olvidarLugaresDe } from './lugaresPropios';
import { RADIO_SECTOR_KM, sentenciasAplicar, salidaDe, zonasDelGerente } from './tabuladorZona';
import { SECTORES_GUAYANA } from './tabuladorGuayana';
import { ROBOT_TABULADOR } from './semillaTabuladorGuayana';
import { baseCentral } from './celdas';
import { replicarGlobales } from './replicaGlobal';
import { basesDeLosTopes } from './topesGlobales';

/**
 * C-ENCUESTA-DESDE-EL-ESTADO: el enlace público de votar entra sin sesión (por la central). La encuesta
 * vive en la base del estado de su ciudad: se busca allí. Con los estados apagados, una sola lectura.
 */
export async function baseDeLaEncuesta(
  env: Env | undefined,
  db: D1Database,
  token: string,
): Promise<D1Database> {
  const tiene = (b: D1Database) =>
    b.prepare('SELECT 1 AS si FROM tabulador_encuestas WHERE token = ?').bind(token).first();
  if (await tiene(db)) return db;
  for (const b of await basesDeLosTopes(env, db))
    if (b !== db && (await tiene(b).catch(() => null))) return b;
  return db;
}

/**
 * C-TABULADOR-ENCUESTA (5 dic 2026, Richard: «el Gerente de Zona quiere manejar él mismo los precios: él
 * pone la lista, su equipo vota y él aprueba; cuando él aprueba, sale en los precios nuestros»).
 *
 * Tres piezas, todas en el servidor:
 * 1. El Gerente crea la encuesta con SUS precios (los de su lista), desde su cuenta.
 * 2. El equipo entra con el enlace de la encuesta: SOLO vota (de acuerdo / en desacuerdo y su precio
 *    sugerido). Nadie puede cambiar un precio desde ese enlace; así nadie sabotea la lista.
 * 3. El Gerente ve los votos y aprueba. Lo aprobado se escribe en `rutas_precio_zona` y se cobra en la
 *    app al momento. Si un sector no tiene punto en el mapa, no se puede cobrar fijo y se dice.
 */
export const encuestasPrecios = new Hono<{ Bindings: Env; Variables: Variables }>();

type Zona = {
  id: string;
  nombre: string;
  moneda: string;
  lat: number;
  lng: number;
  radio_km: number;
};

async function zonaDe(db: D1Database, id: string): Promise<Zona> {
  const z0 = await db
    .prepare('SELECT id, nombre, moneda, lat, lng, radio_km FROM zonas WHERE id = ?')
    .bind(id.toUpperCase())
    .first<Zona>();
  if (!z0) throw new ErrorDatos('Esa ciudad no existe.', 'zona', 404);
  return z0;
}

const esquemaFila = z.object({
  lugar: z.string().trim().min(2).max(80),
  grupo: z.string().trim().max(60).optional().nullable(),
  /** En centavos de la moneda de la ciudad. */
  moto: z.number().int().positive().max(10_000_000).optional().nullable(),
  carro: z.number().int().positive().max(10_000_000).optional().nullable(),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
});

const esquemaCrear = z.object({
  zona: z.string().trim().min(1).max(40),
  titulo: z.string().trim().max(120).optional().nullable(),
  filas: z.array(esquemaFila).max(200).default([]),
});

const tokenDe = () => nuevoId().replace(/-/g, '').slice(0, 20);

type Fila = {
  id: string;
  encuesta_id: string;
  lugar: string;
  grupo: string | null;
  precio_moto: number | null;
  precio_carro: number | null;
  lat: number | null;
  lng: number | null;
  radio_km: number | null;
  aplicada: number;
};

/** Los 33 recorridos del equipo de Guayana, para que su Gerente no los teclee otra vez. */
function borradorGuayana() {
  return SECTORES_GUAYANA.map((s) => ({
    lugar: s.lugar,
    grupo: s.grupo,
    moto: s.moto,
    carro: s.carro,
    lat: s.lat,
    lng: s.lng,
  }));
}

type FilaBorrador = {
  lugar: string;
  grupo: string | null;
  moto: number | null;
  carro: number | null;
  lat: number | null;
  lng: number | null;
};

/**
 * La lista con la que el Gerente arma la encuesta: sus precios vigentes Y los que él dejó guardados en el
 * tabulador (aunque todavía esperen revisión). Así una ciudad nueva, donde el Gerente acaba de escribir sus
 * precios, ya los ve en la encuesta. Los precios de Divoox (la cuenta de sistema) NO entran: para Guayana
 * se usa la lista del equipo que viene en `SECTORES_GUAYANA`.
 */
async function borradorDe(db: D1Database, zona: Zona, usuarioId: string) {
  const [rutas, suyas] = await db.batch([
    db
      .prepare(
        `SELECT hasta_nombre, grupo, servicio_id, precio, hasta_lat, hasta_lng FROM rutas_precio_zona
          WHERE zona_id = ? AND activa = 1 AND servicio_id IN ('moto', 'carro')
          ORDER BY grupo, hasta_nombre LIMIT 400`,
      )
      .bind(zona.id),
    db
      .prepare(
        `SELECT lugar, grupo, servicio_id, precio, lat, lng FROM tabulador_propuestas
          WHERE zona_id = ? AND propuesta_por = ? AND estado IN ('aplicada', 'pendiente', 'revisar')
          ORDER BY creada_en ASC LIMIT 400`,
      )
      .bind(zona.id, usuarioId),
  ]);
  const filaVacia = (lugar: string): FilaBorrador => ({
    lugar,
    grupo: null,
    moto: null,
    carro: null,
    lat: null,
    lng: null,
  });
  const mapa = new Map<string, FilaBorrador>();
  for (const r of (rutas?.results ?? []) as {
    hasta_nombre: string;
    grupo: string | null;
    servicio_id: string;
    precio: number;
    hasta_lat: number | null;
    hasta_lng: number | null;
  }[]) {
    const k = r.hasta_nombre.toLowerCase();
    const f = mapa.get(k) ?? filaVacia(r.hasta_nombre);
    f.grupo = f.grupo ?? r.grupo;
    f.lat = f.lat ?? r.hasta_lat;
    f.lng = f.lng ?? r.hasta_lng;
    if (r.servicio_id === 'moto') f.moto = r.precio;
    if (r.servicio_id === 'carro') f.carro = r.precio;
    mapa.set(k, f);
  }
  // Lo último que escribió el Gerente manda (aunque todavía espere revisión); el punto se conserva.
  for (const r of (suyas?.results ?? []) as {
    lugar: string;
    grupo: string | null;
    servicio_id: string;
    precio: number;
    lat: number | null;
    lng: number | null;
  }[]) {
    const k = r.lugar.toLowerCase();
    const f = mapa.get(k) ?? filaVacia(r.lugar);
    f.grupo = f.grupo ?? r.grupo;
    f.lat = f.lat ?? r.lat;
    f.lng = f.lng ?? r.lng;
    if (r.servicio_id === 'moto') f.moto = r.precio;
    if (r.servicio_id === 'carro') f.carro = r.precio;
    mapa.set(k, f);
  }
  if (!mapa.size) return zona.id === 'VE-BOL-GUAYANA' ? borradorGuayana() : [];
  return [...mapa.values()];
}

// ── El Gerente: crea la encuesta, ve los votos y aprueba ──────────────────────────────────────────

/** La lista con la que se arma la encuesta (sus precios vigentes, o los del equipo de Guayana). */
encuestasPrecios.get('/gerente-zona/tabulador/borrador', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const zonaId = (c.req.query('zona') ?? '').toUpperCase();
  const zonas = await zonasDelGerente(db, u.id);
  if (!zonas.includes(zonaId))
    throw new ErrorDatos('Solo puedes manejar los precios de tu propia zona.', 'zona', 403);
  const zona = await zonaDe(db, zonaId);
  return c.json({
    zona: { id: zona.id, nombre: zona.nombre, moneda: zona.moneda },
    salida: await salidaDe(db, zona),
    filas: await borradorDe(db, zona, u.id),
  });
});

encuestasPrecios.post('/gerente-zona/tabulador/encuestas', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const d = await leerCuerpo(c, esquemaCrear);
  const zonas = await zonasDelGerente(db, u.id);
  if (!zonas.includes(d.zona.toUpperCase()))
    throw new ErrorDatos('Solo puedes manejar los precios de tu propia zona.', 'zona', 403);
  const zona = await zonaDe(db, d.zona);
  const filas = d.filas.length ? d.filas : await borradorDe(db, zona, u.id);
  const conPrecio = filas.filter((f) => f.moto || f.carro);
  if (!conPrecio.length)
    throw new ErrorDatos('Tu lista todavía no tiene precios. Escribe al menos uno.', 'filas', 422);
  const id = nuevoId();
  const token = tokenDe();
  const lote = [
    db
      .prepare(
        `INSERT INTO tabulador_encuestas (id, zona_id, token, titulo, creada_por) VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(id, zona.id, token, d.titulo ?? null, u.id),
  ];
  for (const f of conPrecio)
    lote.push(
      db
        .prepare(
          `INSERT INTO tabulador_encuesta_filas (id, encuesta_id, lugar, grupo, precio_moto, precio_carro, lat, lng, radio_km)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          nuevoId(),
          id,
          f.lugar,
          f.grupo ?? null,
          f.moto ?? null,
          f.carro ?? null,
          f.lat ?? null,
          f.lng ?? null,
          RADIO_SECTOR_KM,
        ),
    );
  await db.batch(lote);
  return c.json(
    {
      encuesta: {
        id,
        token,
        enlace: `/precios/encuesta/${token}`,
        filas: conPrecio.length,
      },
    },
    201,
  );
});

encuestasPrecios.get('/gerente-zona/tabulador/encuestas', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const zonas = await zonasDelGerente(db, u.id);
  if (!zonas.length) return c.json({ encuestas: [] });
  const { results } = await db
    .prepare(
      `SELECT e.id, e.zona_id, e.token, e.titulo, e.estado, e.creada_en,
              (SELECT COUNT(*) FROM tabulador_encuesta_filas f WHERE f.encuesta_id = e.id) AS filas,
              (SELECT COUNT(*) FROM tabulador_encuesta_filas f WHERE f.encuesta_id = e.id AND f.aplicada = 1) AS aplicadas,
              (SELECT COUNT(*) FROM tabulador_encuesta_votos v JOIN tabulador_encuesta_filas f ON f.id = v.fila_id
                WHERE f.encuesta_id = e.id) AS votos
         FROM tabulador_encuestas e
        WHERE e.zona_id IN (${zonas.map(() => '?').join(', ')})
        ORDER BY e.creada_en DESC LIMIT 20`,
    )
    .bind(...zonas)
    .all<{
      id: string;
      zona_id: string;
      token: string;
      titulo: string | null;
      estado: string;
      creada_en: string;
      filas: number;
      aplicadas: number;
      votos: number;
    }>();
  return c.json({
    encuestas: results.map((e) => ({ ...e, enlace: `/precios/encuesta/${e.token}` })),
  });
});

encuestasPrecios.get('/gerente-zona/tabulador/encuestas/:id', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const zonas = await zonasDelGerente(db, u.id);
  const e = await db
    .prepare('SELECT * FROM tabulador_encuestas WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{
      id: string;
      zona_id: string;
      token: string;
      titulo: string | null;
      estado: string;
      creada_en: string;
    }>();
  if (!e || !zonas.includes(e.zona_id))
    throw new ErrorDatos('Esa encuesta no es de tu zona.', undefined, 403);
  const [filas, votos] = await db.batch([
    db
      .prepare('SELECT * FROM tabulador_encuesta_filas WHERE encuesta_id = ? ORDER BY grupo, lugar')
      .bind(e.id),
    db
      .prepare(
        `SELECT v.fila_id, v.nombre, v.telefono, v.de_acuerdo, v.sugerido_moto, v.sugerido_carro, v.creado_en
           FROM tabulador_encuesta_votos v JOIN tabulador_encuesta_filas f ON f.id = v.fila_id
          WHERE f.encuesta_id = ? ORDER BY v.creado_en DESC LIMIT 2000`,
      )
      .bind(e.id),
  ]);
  const fs = ((filas?.results ?? []) as Fila[]).map((f) => {
    const vs = (
      (votos?.results ?? []) as {
        fila_id: string;
        nombre: string;
        telefono: string;
        de_acuerdo: number;
        sugerido_moto: number | null;
        sugerido_carro: number | null;
      }[]
    ).filter((v) => v.fila_id === f.id);
    const no = vs.filter((v) => v.de_acuerdo === 0);
    const promedio = (lista: (number | null)[]) => {
      const n = lista.filter((x): x is number => typeof x === 'number');
      return n.length ? Math.round(n.reduce((a, b) => a + b, 0) / n.length) : null;
    };
    return {
      id: f.id,
      lugar: f.lugar,
      grupo: f.grupo,
      moto: f.precio_moto,
      carro: f.precio_carro,
      punto: f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : null,
      aplicada: f.aplicada === 1,
      aFavor: vs.filter((v) => v.de_acuerdo === 1).length,
      enContra: no.length,
      votos: vs.length,
      sugierenMoto: promedio(no.map((v) => v.sugerido_moto)),
      sugierenCarro: promedio(no.map((v) => v.sugerido_carro)),
      votantes: vs.map((v) => ({
        nombre: v.nombre,
        telefono: v.telefono,
        deAcuerdo: v.de_acuerdo === 1,
        sugeridoMoto: v.sugerido_moto,
        sugeridoCarro: v.sugerido_carro,
      })),
    };
  });
  return c.json({
    encuesta: { ...e, enlace: `/precios/encuesta/${e.token}` },
    filas: fs,
  });
});

encuestasPrecios.post('/gerente-zona/tabulador/encuestas/:id/aprobar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({ filas: z.array(z.string()).max(200).optional() }).default({}),
  );
  const zonas = await zonasDelGerente(db, u.id);
  const e = await db
    .prepare('SELECT id, zona_id FROM tabulador_encuestas WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ id: string; zona_id: string }>();
  if (!e || !zonas.includes(e.zona_id))
    throw new ErrorDatos('Esa encuesta no es de tu zona.', undefined, 403);
  const zona = await zonaDe(db, e.zona_id);
  const salida = await salidaDe(db, zona);
  // C-ENCUESTA-DESDE-EL-ESTADO: el tabulador es catálogo del país. Se escribe en la central y la
  // réplica lo trae al estado; escrito solo aquí, la réplica siguiente lo borraría.
  const catalogo = baseCentral(c.env) ?? db;
  const elegidas = new Set(d.filas ?? []);
  const { results } = await db
    .prepare('SELECT * FROM tabulador_encuesta_filas WHERE encuesta_id = ? AND aplicada = 0')
    .bind(e.id)
    .all<Fila>();
  let aplicadas = 0;
  let sinPunto = 0;
  for (const f of results) {
    if (elegidas.size && !elegidas.has(f.id)) continue;
    if (f.lat == null || f.lng == null) {
      sinPunto++;
      continue;
    }
    const lote: D1PreparedStatement[] = [];
    for (const servicio of ['moto', 'carro'] as const) {
      const precio = servicio === 'moto' ? f.precio_moto : f.precio_carro;
      if (!precio) continue;
      const ap = await sentenciasAplicar(
        catalogo,
        {
          id: f.id,
          zona_id: zona.id,
          servicio_id: servicio,
          moneda: zona.moneda,
          lugar: f.lugar,
          grupo: f.grupo,
          precio,
        },
        { lat: f.lat, lng: f.lng },
        f.radio_km ?? RADIO_SECTOR_KM,
        salida,
        u.id,
      );
      if (catalogo === db) lote.push(...ap.sentencias);
      else await catalogo.batch(ap.sentencias);
      lote.push(
        db
          .prepare(
            `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
             VALUES (?, 'tabulador.encuesta.aprobar', ?, NULL, ?)`,
          )
          .bind(
            u.id,
            `tabulador:${f.id}:${servicio}`,
            JSON.stringify({
              lugar: f.lugar,
              servicio,
              precio,
              rutaId: ap.rutaId,
              rutaNueva: ap.nueva,
              anterior: ap.anterior,
            }),
          ),
      );
    }
    lote.push(
      db
        .prepare(
          "UPDATE tabulador_encuesta_filas SET aplicada = 1, aplicada_en = datetime('now') WHERE id = ? AND aplicada = 0",
        )
        .bind(f.id),
    );
    await db.batch(lote);
    aplicadas++;
  }
  if (catalogo !== db && aplicadas) await replicarGlobales(catalogo, db);
  // Las propuestas viejas de Divoox para esa ciudad ya no mandan: el Gerente aprobó las suyas.
  await db
    .prepare(
      `UPDATE tabulador_propuestas SET estado = 'deshecha',
              nota = 'Reemplazada por los precios que aprobó el Gerente en la encuesta del equipo.'
        WHERE zona_id = ? AND estado IN ('revisar', 'pendiente') AND propuesta_por = ?`,
    )
    .bind(zona.id, ROBOT_TABULADOR)
    .run();
  const faltan = await db
    .prepare(
      'SELECT COUNT(*) AS n FROM tabulador_encuesta_filas WHERE encuesta_id = ? AND aplicada = 0',
    )
    .bind(e.id)
    .first<{ n: number }>();
  if (!Number(faltan?.n ?? 0))
    await db
      .prepare(
        "UPDATE tabulador_encuestas SET estado = 'cerrada', cerrada_en = datetime('now') WHERE id = ?",
      )
      .bind(e.id)
      .run();
  olvidarLugaresDe(zona.id);
  return c.json({ aplicadas, sinPunto, faltan: Number(faltan?.n ?? 0) });
});

// ── El equipo: solo vota (público, con el enlace de la encuesta) ──────────────────────────────────

encuestasPrecios.get('/tabulador/encuesta/:token', async (c) => {
  const db = await baseDeLaEncuesta(c.env, base(c), c.req.param('token'));
  const e = await db
    .prepare('SELECT id, zona_id, titulo, estado FROM tabulador_encuestas WHERE token = ?')
    .bind(c.req.param('token'))
    .first<{ id: string; zona_id: string; titulo: string | null; estado: string }>();
  if (!e)
    throw new ErrorDatos('Ese enlace de encuesta no existe o ya no está activo.', undefined, 404);
  const [zona, filas] = await db.batch([
    db.prepare('SELECT nombre, moneda FROM zonas WHERE id = ?').bind(e.zona_id),
    db
      .prepare(
        `SELECT id, lugar, grupo, precio_moto, precio_carro FROM tabulador_encuesta_filas
          WHERE encuesta_id = ? ORDER BY grupo, lugar`,
      )
      .bind(e.id),
  ]);
  const z0 = (zona?.results ?? [])[0] as { nombre: string; moneda: string } | undefined;
  return c.json({
    encuesta: { titulo: e.titulo, estado: e.estado },
    zona: z0 ?? { nombre: '', moneda: 'USD' },
    filas: (filas?.results ?? []) as {
      id: string;
      lugar: string;
      grupo: string | null;
      precio_moto: number | null;
      precio_carro: number | null;
    }[],
  });
});

const esquemaVotos = z.object({
  nombre: z.string().trim().min(2).max(60),
  telefono: z.string().trim().min(7).max(20),
  votos: z
    .array(
      z.object({
        fila: z.string().min(8).max(64),
        deAcuerdo: z.boolean(),
        sugeridoMoto: z.number().int().positive().max(10_000_000).optional().nullable(),
        sugeridoCarro: z.number().int().positive().max(10_000_000).optional().nullable(),
      }),
    )
    .min(1)
    .max(100),
});

encuestasPrecios.post('/tabulador/encuesta/:token/votos', async (c) => {
  const db = await baseDeLaEncuesta(c.env, base(c), c.req.param('token'));
  const d = await leerCuerpo(c, esquemaVotos);
  const e = await db
    .prepare('SELECT id, estado FROM tabulador_encuestas WHERE token = ?')
    .bind(c.req.param('token'))
    .first<{ id: string; estado: string }>();
  if (!e)
    throw new ErrorDatos('Ese enlace de encuesta no existe o ya no está activo.', undefined, 404);
  if (e.estado !== 'abierta')
    throw new ErrorDatos('Esta encuesta ya cerró: el Gerente aprobó los precios.', undefined, 409);
  const telefono = d.telefono.replace(/[^0-9]/g, '').slice(0, 15);
  if (telefono.length < 7)
    throw new ErrorDatos('Escribe bien tu número de celular.', 'telefono', 422);
  const { results } = await db
    .prepare('SELECT id FROM tabulador_encuesta_filas WHERE encuesta_id = ?')
    .bind(e.id)
    .all<{ id: string }>();
  const validas = new Set(results.map((f) => f.id));
  const lote: D1PreparedStatement[] = [];
  for (const v of d.votos) {
    if (!validas.has(v.fila)) continue;
    lote.push(
      db
        .prepare(
          `INSERT INTO tabulador_encuesta_votos (id, fila_id, nombre, telefono, de_acuerdo, sugerido_moto, sugerido_carro)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (fila_id, telefono) DO UPDATE SET
             nombre = excluded.nombre, de_acuerdo = excluded.de_acuerdo,
             sugerido_moto = excluded.sugerido_moto, sugerido_carro = excluded.sugerido_carro,
             creado_en = datetime('now')`,
        )
        .bind(
          nuevoId(),
          v.fila,
          d.nombre,
          telefono,
          v.deAcuerdo ? 1 : 0,
          v.deAcuerdo ? null : (v.sugeridoMoto ?? null),
          v.deAcuerdo ? null : (v.sugeridoCarro ?? null),
        ),
    );
  }
  if (lote.length) await db.batch(lote);
  return c.json({ guardados: lote.length });
});
