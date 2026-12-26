import { Hono } from 'hono';
import { z } from 'zod';
import {
  ONE_HISTORIAL_MAX,
  ONE_SERVICIOS,
  ONE_TEXTO_MAX,
  ONE_TOPE_CENTAVOS_DIA,
  type OneRespuesta,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type Ctx, type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { zonaParaCuenta } from '../rutas/zonas';
import { hoy } from '../camila/modelo';
import { ONE_TOPE_MICRO, gastoOneHoy, oneConIa } from './gasto';
import type { Subpedido, Ubicacion } from './lugares';
import { type Contexto, type Idioma, atender, seguirConEleccion } from './recepcionista';

/**
 * C-DIVOOX-ONE (13 dic 2026, roadmap aprobado por Richard) — todos los países; se enciende por ciudad
 * en el panel (apagado en todas al publicar; piloto en Ciudad Guayana).
 *
 * Divoox One no tiene un camino propio para cotizar ni para pedir: usa las MISMAS rutas de la app
 * (lugares, /viajes/cotizar y /viajes), llamadas por dentro con la sesión de la persona. Así cada
 * regla de esas rutas (ciudad abierta, precio fijo o calculado, mínima, métodos de pago del país,
 * saldo, suspensión, celular confirmado) vale igual, sin copiarla ni cambiarla.
 */
export const oneRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

type Ejecucion = Ctx['executionCtx'];
type Raiz = {
  fetch: (r: Request, env: Env, ctx?: Ejecucion) => Response | Promise<Response>;
};
let raiz: Raiz | null = null;
/** app.ts le pasa la app entera (las rutas de siempre se llaman por dentro). */
export function usarRaizOne(app: Raiz) {
  raiz = app;
}

/** Llama una ruta de la app por dentro, con las mismas cabeceras de la persona (su sesión). */
function subpedidoDe(c: Ctx): Subpedido {
  return async (metodo, ruta, cuerpo, cabeceras) => {
    if (!raiz) throw new Error('divoox-one: falta la app raíz');
    const h = new Headers(c.req.raw.headers);
    for (const n of ['content-length', 'content-type', 'idempotency-key']) h.delete(n);
    for (const [k, v] of Object.entries(cabeceras ?? {})) h.set(k, v);
    if (cuerpo !== undefined) h.set('content-type', 'application/json');
    let ejecucion: Ejecucion | undefined;
    try {
      ejecucion = c.executionCtx;
    } catch {
      ejecucion = undefined;
    }
    const res = await raiz.fetch(
      new Request(new URL(ruta, c.req.url), {
        method: metodo,
        headers: h,
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      }),
      c.env,
      ejecucion,
    );
    const datos = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { estado: res.status, datos };
  };
}

const idiomaDe = (c: Ctx): Idioma =>
  (c.req.header('x-idioma') ?? 'es').startsWith('en') ? 'en' : 'es';

// ───────────────────────────── Interruptor por ciudad ─────────────────────────────

const CLAVE_CONFIG = 'divoox_one';
export type ConfigOne = { zonas: Record<string, boolean> };

export async function leerConfigOne(db: D1Database): Promise<ConfigOne> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CONFIG)
    .first<{ valor: string }>();
  try {
    const v = JSON.parse(f?.valor ?? '{}') as Partial<ConfigOne>;
    const zonas = Object.fromEntries(
      Object.entries(v.zonas ?? {}).filter(([, x]) => typeof x === 'boolean'),
    ) as Record<string, boolean>;
    return { zonas };
  } catch {
    return { zonas: {} };
  }
}

/** ¿Divoox One está encendido en esta ciudad? Apagado si nadie lo encendió. */
export const encendidaEn = (cfg: ConfigOne, zonaId: string | null) =>
  zonaId != null && new Map(Object.entries(cfg.zonas)).get(zonaId) === true;

async function zonaDeLaPersona(db: D1Database, usuarioId: string, u: Ubicacion) {
  if (u) {
    const z = await zonaParaCuenta(db, usuarioId, u.lat, u.lng);
    if (z) return z.id;
  }
  const f = await db
    .prepare('SELECT zona_id FROM usuarios WHERE id = ?')
    .bind(usuarioId)
    .first<{ zona_id: string | null }>();
  return f?.zona_id ?? null;
}

async function disponibilidad(env: Env, db: D1Database, usuarioId: string, u: Ubicacion) {
  const zonaId = await zonaDeLaPersona(db, usuarioId, u);
  if (!encendidaEn(await leerConfigOne(db), zonaId)) return { zonaId, motivo: 'ciudad' as const };
  const ia = await oneConIa(env, db);
  return { zonaId, motivo: ia.ok ? null : ia.motivo };
}

const ubicacionEsq = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const APAGADO = {
  es: {
    ciudad: 'Divoox One todavía no está en tu ciudad. Pide tu viaje a mano.',
    tope: 'Divoox One vuelve mañana. Pide tu viaje a mano: es igual de rápido.',
    sin_ia: 'Divoox One no está disponible ahora. Pide tu viaje a mano.',
    muchos: 'Por hoy ya me pediste mucho. Pide tu viaje a mano.',
  },
  en: {
    ciudad: 'Divoox One is not in your city yet. Request your ride by hand.',
    tope: 'Divoox One is back tomorrow. Request your ride by hand: it is just as fast.',
    sin_ia: 'Divoox One is not available right now. Request your ride by hand.',
    muchos: "You've asked a lot today. Request your ride by hand.",
  },
} as const;

/** Frases de una misma persona al día, como mucho (nadie se gasta el tope de todos). */
export const ONE_FRASES_POR_PERSONA_DIA = 60;

// ───────────────────────────── La persona ─────────────────────────────

oneRutas.get('/one/estado', async (c) => {
  const u = exigir(c, 'cliente');
  c.header('cache-control', 'private, no-store');
  const q = z
    .object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) })
    .partial()
    .parse(c.req.query());
  const ubicacion = q.lat != null && q.lng != null ? { lat: q.lat, lng: q.lng } : null;
  const d = await disponibilidad(c.env, base(c), u.id, ubicacion);
  return c.json({ disponible: d.motivo == null, ...(d.motivo ? { motivo: d.motivo } : {}) });
});

oneRutas.post('/one/mensaje', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({
      texto: z.string().trim().min(1).max(ONE_TEXTO_MAX).optional(),
      canal: z.enum(['voz', 'texto']).default('texto'),
      historial: z
        .array(
          z.object({
            rol: z.enum(['yo', 'one']),
            texto: z.string().trim().min(1).max(ONE_TEXTO_MAX),
          }),
        )
        .max(ONE_HISTORIAL_MAX)
        .default([]),
      ubicacion: ubicacionEsq.optional(),
      eleccion: z
        .object({
          campo: z.enum(['origen', 'destino']),
          id: z.string().min(1).max(300),
          texto: z.string().trim().max(160).default(''),
          pendiente: z.object({
            servicio: z.enum(ONE_SERVICIOS),
            origen: z.string().trim().max(120),
            destino: z.string().trim().max(120),
          }),
        })
        .optional(),
    }),
  );
  if (!d.texto && !d.eleccion) throw new ErrorDatos('Escribe o di a dónde vas.', 'texto', 422);
  const idioma = idiomaDe(c);
  const ubicacion = d.ubicacion ?? null;
  const disp = await disponibilidad(c.env, db, u.id, ubicacion);
  const canal = d.eleccion ? 'boton' : d.canal;
  const anotar = (resultado: string, propuestaId?: string) =>
    db
      .prepare(
        'INSERT INTO one_frases (id, usuario_id, zona_id, canal, resultado, propuesta_id) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(crypto.randomUUID(), u.id, disp.zonaId, canal, resultado, propuestaId ?? null)
      .run();
  if (disp.motivo) {
    if (disp.motivo === 'tope') await anotar('tope');
    const textos = idioma === 'en' ? APAGADO.en : APAGADO.es;
    const texto =
      disp.motivo === 'tope'
        ? textos.tope
        : disp.motivo === 'ciudad'
          ? textos.ciudad
          : textos.sin_ia;
    const r: OneRespuesta = { texto, apagado: disp.motivo };
    return c.json(r);
  }
  const hechas = await db
    .prepare(`SELECT COUNT(*) AS n FROM one_frases WHERE usuario_id = ? AND creado_en >= ?`)
    .bind(u.id, `${hoy()} 00:00:00`)
    .first<{ n: number }>();
  if (Number(hechas?.n ?? 0) >= ONE_FRASES_POR_PERSONA_DIA)
    return c.json({
      texto: (idioma === 'en' ? APAGADO.en : APAGADO.es).muchos,
      apagado: 'tope',
    } satisfies OneRespuesta);
  const nombre = await db
    .prepare('SELECT nombre FROM usuarios WHERE id = ?')
    .bind(u.id)
    .first<{ nombre: string }>();
  const ctx: Contexto = {
    env: c.env,
    db,
    sub: subpedidoDe(c),
    usuarioId: u.id,
    nombre: nombre?.nombre ?? '',
    zonaId: disp.zonaId,
    ubicacion,
    idioma,
  };
  const r = d.eleccion
    ? await seguirConEleccion(
        ctx,
        d.eleccion.campo,
        d.eleccion.id,
        d.eleccion.texto,
        d.eleccion.pendiente,
      )
    : await atender(ctx, d.texto ?? '', d.historial);
  await anotar(r.resultado, r.propuestaId);
  const respuesta: OneRespuesta = {
    texto: r.texto,
    ...(r.tarjeta ? { tarjeta: r.tarjeta } : {}),
    ...(r.botones ? { botones: r.botones } : {}),
    ...(r.falta ? { falta: r.falta } : {}),
    ...(r.viajeEnCurso ? { viajeEnCurso: r.viajeEnCurso } : {}),
    ...(r.apagado ? { apagado: r.apagado } : {}),
  };
  return c.json(respuesta);
});

/**
 * C-DIVOOX-ONE-TOQUE: el ÚNICO camino por el que un viaje nace de Divoox One. Lo llama la app cuando
 * la persona toca «Confirmar viaje» en la tarjeta. Exige una tarjeta suya y la cotización vigente (lo
 * comprueba la ruta de siempre), y pide el viaje por esa misma ruta con el método que eligió.
 */
oneRutas.post('/one/confirmar', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({
      propuestaId: z.string().uuid(),
      metodoPago: z.string().min(2).max(20).default('efectivo'),
      usarSaldo: z.boolean().default(false),
      pagoMovilParte: z.number().int().positive().max(100_000_000).optional(),
      // C-CUPON-DIVOOX: el regalo que vio en la tarjeta (el servidor lo vuelve a comprobar).
      regalo: z.string().trim().min(2).max(40).optional(),
    }),
  );
  const p = await db
    .prepare(
      'SELECT id, cotizacion_id, viaje_id FROM one_propuestas WHERE id = ? AND usuario_id = ?',
    )
    .bind(d.propuestaId, u.id)
    .first<{ id: string; cotizacion_id: string; viaje_id: string | null }>();
  if (!p) throw new ErrorDatos('Esa tarjeta ya no existe. Vuelve a pedirlo.', 'propuestaId', 404);
  if (p.viaje_id) return c.json({ viaje: { id: p.viaje_id } });
  await db
    .prepare(
      `UPDATE one_propuestas SET confirmada_en = COALESCE(confirmada_en, datetime('now')) WHERE id = ?`,
    )
    .bind(p.id)
    .run();
  const clave = c.req.header('idempotency-key');
  const r = await subpedidoDe(c)(
    'POST',
    '/datos/viajes',
    {
      cotizacionId: p.cotizacion_id,
      metodoPago: d.metodoPago,
      usarSaldo: d.usarSaldo,
      ...(d.pagoMovilParte ? { pagoMovilParte: d.pagoMovilParte } : {}),
      ...(d.regalo ? { regalo: d.regalo } : {}),
    },
    clave ? { 'idempotency-key': clave } : undefined,
  );
  const viaje = r.datos.viaje as { id?: string } | undefined;
  if (r.estado < 300 && typeof viaje?.id === 'string')
    await db
      .prepare('UPDATE one_propuestas SET viaje_id = ? WHERE id = ? AND viaje_id IS NULL')
      .bind(viaje.id, p.id)
      .run();
  return c.json(r.datos, r.estado as 200);
});

/** La persona tocó «Cambiar algo» en la tarjeta (cuenta para la medición del piloto). */
oneRutas.post('/one/propuestas/:id/cambiar', async (c) => {
  const u = exigir(c, 'cliente');
  await base(c)
    .prepare(
      `UPDATE one_propuestas SET cambiada_en = datetime('now')
        WHERE id = ? AND usuario_id = ? AND cambiada_en IS NULL AND viaje_id IS NULL`,
    )
    .bind(c.req.param('id'), u.id)
    .run();
  return c.json({ ok: true });
});

// ───────────────────────────── Panel ─────────────────────────────

type Medida = {
  frases: number;
  tarjetas: number;
  cambiadas: number;
  confirmadas: number;
  viajes: number;
  canceladosOne: number;
  manuales: number;
  canceladosManual: number;
};

/** La medición del piloto (30 días): cada número sale de una consulta corta, solo lectura. */
export async function medicionOne(db: D1Database, encendidas: string[]) {
  const desde = "datetime('now', '-30 days')";
  const [frases, propuestas, viajesOne, sinToque] = await Promise.all([
    db
      .prepare(
        `SELECT zona_id, COUNT(*) AS n, SUM(resultado = 'tarjeta') AS tarjetas
           FROM one_frases WHERE creado_en > ${desde} GROUP BY zona_id`,
      )
      .all<{ zona_id: string | null; n: number; tarjetas: number }>(),
    db
      .prepare(
        `SELECT zona_id, SUM(cambiada_en IS NOT NULL) AS cambiadas, SUM(confirmada_en IS NOT NULL) AS confirmadas
           FROM one_propuestas WHERE creado_en > ${desde} GROUP BY zona_id`,
      )
      .all<{ zona_id: string | null; cambiadas: number; confirmadas: number }>(),
    db
      .prepare(
        `SELECT p.zona_id, COUNT(*) AS n,
                SUM(v.estado = 'cancelado' AND v.motivo_transicion = 'cancelado_por_pasajero') AS cancelados
           FROM one_propuestas p JOIN viajes v ON v.operacion_id = p.viaje_id
          WHERE p.creado_en > ${desde} GROUP BY p.zona_id`,
      )
      .all<{ zona_id: string | null; n: number; cancelados: number }>(),
    // C-DIVOOX-ONE-TOQUE: viajes con la cotización de una tarjeta que nadie confirmó. Debe ser cero.
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM one_propuestas p JOIN viajes v ON v.cotizacion_id = p.cotizacion_id
          WHERE p.confirmada_en IS NULL`,
      )
      .first<{ n: number }>(),
  ]);
  const manuales = encendidas.length
    ? await db
        .prepare(
          `SELECT o.zona_id, COUNT(*) AS n,
                  SUM(v.estado = 'cancelado' AND v.motivo_transicion = 'cancelado_por_pasajero') AS cancelados
             FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
            WHERE o.tipo_operacion = 'viaje_pasajero' AND o.servicio_id IN ('moto', 'carro')
              AND o.creado_en > ${desde} AND o.zona_id IN (${encendidas.map(() => '?').join(',')})
              AND NOT EXISTS (SELECT 1 FROM one_propuestas p WHERE p.viaje_id = o.id)
            GROUP BY o.zona_id`,
        )
        .bind(...encendidas)
        .all<{ zona_id: string; n: number; cancelados: number }>()
    : { results: [] as { zona_id: string; n: number; cancelados: number }[] };
  const porZona = new Map<string, Medida>();
  const de = (z: string | null) => {
    const k = z ?? '';
    let m = porZona.get(k);
    if (!m) {
      m = {
        frases: 0,
        tarjetas: 0,
        cambiadas: 0,
        confirmadas: 0,
        viajes: 0,
        canceladosOne: 0,
        manuales: 0,
        canceladosManual: 0,
      };
      porZona.set(k, m);
    }
    return m;
  };
  for (const f of frases.results)
    Object.assign(de(f.zona_id), { frases: Number(f.n), tarjetas: Number(f.tarjetas ?? 0) });
  for (const f of propuestas.results)
    Object.assign(de(f.zona_id), {
      cambiadas: Number(f.cambiadas ?? 0),
      confirmadas: Number(f.confirmadas ?? 0),
    });
  for (const f of viajesOne.results)
    Object.assign(de(f.zona_id), { viajes: Number(f.n), canceladosOne: Number(f.cancelados ?? 0) });
  for (const f of manuales.results)
    Object.assign(de(f.zona_id), {
      manuales: Number(f.n),
      canceladosManual: Number(f.cancelados ?? 0),
    });
  return {
    zonas: Object.fromEntries(porZona),
    viajesSinToque: Number(sinToque?.n ?? 0),
  };
}

oneRutas.get('/admin/one', async (c) => {
  exigir(c, 'admin');
  c.header('cache-control', 'private, no-store');
  const db = base(c);
  const cfg = await leerConfigOne(db);
  const encendidas = Object.entries(cfg.zonas)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const [zonas, gasto, intentos, medicion] = await Promise.all([
    db
      .prepare(
        'SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais, nombre LIMIT 500',
      )
      .all<{ id: string; nombre: string; pais: string }>(),
    gastoOneHoy(db),
    db
      .prepare('SELECT intentos_sin_toque AS n FROM one_gasto WHERE dia = ?')
      .bind(hoy())
      .first<{ n: number }>(),
    medicionOne(db, encendidas),
  ]);
  return c.json({
    zonas: zonas.results.map((z) => ({ ...z, encendida: encendidaEn(cfg, z.id) })),
    gasto: {
      centavos: Math.round(gasto.microdolares / 10_000),
      microdolares: gasto.microdolares,
      topeCentavos: ONE_TOPE_CENTAVOS_DIA,
      llamadas: gasto.llamadas,
      llegoAlTope: gasto.microdolares >= ONE_TOPE_MICRO,
      intentosSinToque: Number(intentos?.n ?? 0),
    },
    medicion,
  });
});

oneRutas.put('/admin/one', async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ zonas: z.record(z.string().min(1).max(60), z.boolean()) }),
  );
  const db = base(c);
  const antes = await leerConfigOne(db);
  const despues: ConfigOne = { zonas: { ...antes.zonas, ...d.zonas } };
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_CONFIG, JSON.stringify(despues)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        yo.id,
        'divoox_one_ciudades',
        CLAVE_CONFIG,
        JSON.stringify(antes),
        JSON.stringify(despues),
      ),
  ]);
  return c.json({ config: despues });
});
