import { Hono } from 'hono';
import { z } from 'zod';
import {
  ANUNCIOS_INTERNOS,
  type AnuncioInterno,
  PERSONA_ANUNCIO_VALIDA,
  anuncioVivo,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { baseCentral } from '../celdas';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { limiteIntentos } from '../seguridad';

/**
 * C-ANUNCIOS-CON-TOPE (16 dic 2026, orden de Richard por Gerencia) — todos los países.
 * Richard: _«si hay un toggle, desconéctalo, que no salga más desde el servidor»_.
 *
 *  - GET /datos/anuncios-internos (público): qué anuncios siguen vivos (encendidos, sin la meta cumplida y
 *    antes de su fecha de fin). La web y las apps lo preguntan antes de pintar; sin respuesta, nada.
 *  - POST /datos/anuncios-internos/:id/alcance (público): la PRIMERA vez que una persona lo ve, su número al
 *    azar (nunca un nombre) queda una vez. Al llegar a la meta, el anuncio se apaga solo. Mirarlo
 *    otra vez no escribe nada: el conteo de cada persona va en su celular o navegador.
 *  - GET/PUT /datos/admin/anuncios-internos: el interruptor de Configuración, que lo apaga al instante.
 *
 * El catálogo (textos, fechas, topes) vive en `anunciosInternos.ts`; aquí solo el estado.
 */
export const anunciosInternosRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

type Estado = { id: string; apagado: number; alcanzados: number };

/**
 * C-ANUNCIOS-TOPE-NACIONAL (24 dic 2026) — Venezuela. El interruptor y la meta de alcance son UNO para
 * todo el país: viven en la central. Con un estado en su propia base, leerlos de la base del estado
 * dejaba el anuncio vivo aunque el equipo lo apagara, y contaba la meta por estado.
 */
const central = (c: { env: Env }): D1Database => baseCentral(c.env) ?? base(c as never);

/** Lo leído de la base por un rato en cada copia del servidor: la portada lo pregunta en cada visita. */
let memoria: { hasta: number; filas: Map<string, Estado> } | null = null;
const MEMORIA_MS = 30_000;

/** Solo para las pruebas: olvida lo leído. */
export function olvidarEstadoAnuncios() {
  memoria = null;
}

async function estados(db: D1Database): Promise<Map<string, Estado>> {
  if (memoria && memoria.hasta > Date.now()) return memoria.filas;
  const { results } = await db
    .prepare('SELECT id, apagado, alcanzados FROM anuncios_estado')
    .all<Estado>();
  const filas = new Map(results.map((r) => [r.id, r]));
  memoria = { hasta: Date.now() + MEMORIA_MS, filas };
  return filas;
}

const hoyUtc = () => new Date().toISOString().slice(0, 10);

const delCatalogo = (id: string): AnuncioInterno | undefined =>
  ANUNCIOS_INTERNOS.find((a) => a.id === id);

/** Los buscadores y robots no cuentan como personas. */
const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit/i;

anunciosInternosRutas.get('/anuncios-internos', async (c) => {
  const e = await estados(central(c));
  const hoy = hoyUtc();
  c.header('cache-control', 'public, max-age=60');
  return c.json({
    vivos: ANUNCIOS_INTERNOS.filter((a) => anuncioVivo(a, e.get(a.id), hoy)).map((a) => a.id),
  });
});

anunciosInternosRutas.post(
  '/anuncios-internos/:id/alcance',
  limiteIntentos(30, 60_000),
  async (c) => {
    const a = delCatalogo(c.req.param('id'));
    if (!a) throw new ErrorDatos('Ese anuncio no existe.', 'id', 404);
    const { persona } = await leerCuerpo(
      c,
      z.object({ persona: z.string().regex(PERSONA_ANUNCIO_VALIDA) }),
    );
    const db = central(c);
    // Nada se escribe si ya no está vivo, ni por un robot.
    const vivo = anuncioVivo(a, (await estados(db)).get(a.id), hoyUtc());
    if (!vivo || ROBOT.test(c.req.header('user-agent') ?? ''))
      return c.json({ ok: true, contado: false });
    const r = await db
      .prepare('INSERT OR IGNORE INTO anuncios_alcance (anuncio_id, persona) VALUES (?, ?)')
      .bind(a.id, persona)
      .run();
    if (!r.meta.changes) return c.json({ ok: true, contado: false });
    await db
      .prepare(
        `INSERT INTO anuncios_estado (id, alcanzados) VALUES (?, 1)
       ON CONFLICT(id) DO UPDATE SET alcanzados = alcanzados + 1`,
      )
      .bind(a.id)
      .run();
    // La copia que contó ve su propio número enseguida (para apagarlo al llegar a la meta).
    const propio = memoria?.filas.get(a.id);
    if (propio) propio.alcanzados += 1;
    else memoria?.filas.set(a.id, { id: a.id, apagado: 0, alcanzados: 1 });
    return c.json({ ok: true, contado: true });
  },
);

anunciosInternosRutas.get('/admin/anuncios-internos', async (c) => {
  exigir(c, 'admin');
  olvidarEstadoAnuncios();
  const e = await estados(central(c));
  const hoy = hoyUtc();
  return c.json({
    anuncios: ANUNCIOS_INTERNOS.map((a) => {
      const f = e.get(a.id);
      return {
        id: a.id,
        titulo: { es: a.textos.es.titulo, en: a.textos.en.titulo },
        superficies: a.superficies,
        publico: a.publico,
        desde: a.desde,
        hasta: a.hasta,
        topePorPersona: a.topePorPersona,
        metaAlcance: a.metaAlcance,
        alcanzados: f?.alcanzados ?? 0,
        apagado: Boolean(f?.apagado),
        vivo: anuncioVivo(a, f, hoy),
        vencido: hoy >= a.hasta,
      };
    }),
  });
});

anunciosInternosRutas.put('/admin/anuncios-internos/:id', async (c) => {
  const admin = exigir(c, 'admin');
  const a = delCatalogo(c.req.param('id'));
  if (!a) throw new ErrorDatos('Ese anuncio no existe.', 'id', 404);
  const { apagado } = await leerCuerpo(c, z.object({ apagado: z.boolean() }));
  await central(c)
    .prepare(
      `INSERT INTO anuncios_estado (id, apagado, actualizado_por) VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET apagado = excluded.apagado,
         actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now')`,
    )
    .bind(a.id, apagado ? 1 : 0, admin.id)
    .run();
  olvidarEstadoAnuncios();
  return c.json({ ok: true });
});
