import { Hono, type Context } from 'hono';
import { z } from 'zod';
import {
  COMPONENTES_ESTADO,
  ESTADOS_INCIDENTE,
  ESTADOS_MANTENIMIENTO,
  GRAVEDADES_INCIDENTE,
  LARGO_ESTADO,
  esEstadoCerrado,
  type EstadoIncidente,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { limiteIntentos } from '../seguridad';
import {
  registrarPublicacion,
  leerPublicaciones,
  actualizarIncidente,
  aIso,
  aSql,
  calcularEstadoPublico,
  crearIncidente,
  leerMediciones,
  estadoPublicoConCache,
  leerIncidentes,
  olvidarCacheEstado,
  palabraProhibida,
} from '../estadoPublico';
import { verificarOidcGithub } from '../oidcGithub';

/**
 * C-PAGINA-ESTADO (15 dic 2026) — todos los países.
 * - `GET /datos/estado-publico`: lo que lee la página pública (sin sesión, con caché; nunca escribe).
 * - `GET /datos/estado-publico/resumen`: el punto del pie (C-ESTADO-PIE-EN-VIVO), de la misma caché.
 * - `POST /datos/estado-publico/publicacion`: la publicación de la plataforma queda en el registro
 *   INTERNO (firmada con el token OIDC de GitHub, sin secretos). C-ESTADO-SIN-DESPLIEGUES: ya no abre
 *   ninguna entrada pública.
 * - `/datos/admin/estado-publico…`: la pantalla «Estado público» del superadmin (crear, actualizar,
 *   corregir y borrar incidentes y mantenimientos).
 */
export const estadoPublicoRutas = new Hono<{ Bindings: Env; Variables: Variables }>();
type C = Context<{ Bindings: Env; Variables: Variables }>;

// C-ESTADO-HTML-FRESCO: el borde convertía los 45 s en cuatro horas al servir una copia.
// Solo el navegador guarda 30 s. Las dos rutas siguen compartiendo 45 s en memoria.
const CABECERAS_ESTADO = {
  'Cache-Control': 'private, max-age=30',
  'X-Robots-Tag': 'noindex',
};

export async function responderEstadoPublico(c: C) {
  const datos = await estadoPublicoConCache(base(c));
  return c.json(datos, 200, CABECERAS_ESTADO);
}

/**
 * C-ESTADO-PIE-EN-VIVO (16 dic 2026, Gerencia): el punto del pie de todas las páginas públicas, como
 * Stripe o Atlassian. Solo el color general y la última comprobación (unos pocos bytes), de la MISMA
 * caché de 45 s que la página: mirar no escribe ni vuelve a leer la base.
 */
export async function responderResumenEstado(c: C) {
  const { general, comprobado } = await estadoPublicoConCache(base(c));
  return c.json({ general, comprobado }, 200, CABECERAS_ESTADO);
}

estadoPublicoRutas.post('/estado-publico/publicacion', limiteIntentos(10, 60_000), async (c) => {
  const token = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const datos = token ? await verificarOidcGithub(token).catch(() => null) : null;
  if (!datos) throw new ErrorDatos('No encontrado.', undefined, 404);
  const { version } = await leerCuerpo(
    c,
    z.object({ version: z.string().regex(/^[0-9a-f]{7,40}$/) }),
  );
  const nuevo = await registrarPublicacion(base(c), version);
  return c.json({ ok: true, nuevo });
});

// ─────────────────────────────── Superadmin

const texto = (max: number) => z.string().trim().min(3).max(max);
const estados = [...ESTADOS_INCIDENTE, ...ESTADOS_MANTENIMIENTO] as const;
const componentes = z.array(z.enum(COMPONENTES_ESTADO)).min(1).max(COMPONENTES_ESTADO.length);
const fecha = z
  .string()
  .max(40)
  .refine((s) => !Number.isNaN(Date.parse(s)), 'Fecha no válida.');

const esquemaNuevo = z.object({
  tipo: z.enum(['incidente', 'mantenimiento']),
  tituloEs: texto(LARGO_ESTADO.titulo),
  tituloEn: texto(LARGO_ESTADO.titulo),
  componentes,
  gravedad: z.enum(GRAVEDADES_INCIDENTE),
  estado: z.enum(estados),
  inicio: fecha.optional(),
  finPrevisto: fecha.optional(),
  textoEs: texto(LARGO_ESTADO.texto),
  textoEn: texto(LARGO_ESTADO.texto),
  /** C-ESTADO-HORA-ACTUALIZACION: hora de la primera actualización (si no, ahora). */
  en: fecha.optional(),
});

const esquemaActualizacion = z.object({
  estado: z.enum(estados),
  textoEs: texto(LARGO_ESTADO.texto),
  textoEn: texto(LARGO_ESTADO.texto),
  /** C-ESTADO-HORA-ACTUALIZACION: la hora en que pasó (si no, ahora). */
  en: fecha.optional(),
});

/** Un minuto de gracia por relojes un poco adelantados; nunca una hora futura ni antes del inicio. */
function exigirHora(en: string | undefined, inicio: string) {
  if (!en) return;
  const t = Date.parse(en);
  if (t > Date.now() + 60_000)
    throw new ErrorDatos('La hora de la actualización no puede ser futura.', 'en');
  if (t < Date.parse(inicio) - 60_000)
    throw new ErrorDatos('La hora de la actualización no puede ser antes del inicio.', 'en');
}

const esquemaCorregir = z.object({
  tituloEs: texto(LARGO_ESTADO.titulo),
  tituloEn: texto(LARGO_ESTADO.titulo),
  componentes,
  gravedad: z.enum(GRAVEDADES_INCIDENTE),
  inicio: fecha,
  fin: fecha.nullable(),
  finPrevisto: fecha.nullable(),
});

/** Ningún texto público lleva piezas internas, proveedores ni lenguaje de empresa pequeña. */
function exigirTextoPublico(...textos: string[]) {
  const p = palabraProhibida(...textos);
  if (p)
    throw new ErrorDatos(
      `El texto es público: quita «${p}» (nada interno, de proveedores ni de empresa pequeña).`,
      'texto',
    );
}

const estadoValidoPara = (tipo: 'incidente' | 'mantenimiento', estado: string) =>
  tipo === 'incidente'
    ? (ESTADOS_INCIDENTE as readonly string[]).includes(estado)
    : (ESTADOS_MANTENIMIENTO as readonly string[]).includes(estado);

estadoPublicoRutas.get('/admin/estado-publico', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  // El equipo ve el estado recién calculado (sin caché) y la detección con sus números.
  // C-ESTADO-MEDIDO: lo que se midió en la última vuelta, con sus números (solo para el equipo).
  const [publico, mediciones, guardado, publicaciones] = await Promise.all([
    calcularEstadoPublico(db),
    leerMediciones(db).catch(() => ({ ultima: null })),
    leerIncidentes(db),
    leerPublicaciones(db),
  ]);
  const ultima = mediciones.ultima;
  return c.json({
    publico,
    medicion: ultima ? { en: ultima.en, niveles: ultima.niveles, detalle: ultima.detalle } : null,
    publicaciones,
    incidentes: guardado.incidentes.map((i) => ({
      id: i.id,
      tipo: i.tipo,
      origen: i.origen,
      tituloEs: i.titulo_es,
      tituloEn: i.titulo_en,
      componentes: JSON.parse(i.componentes) as string[],
      gravedad: i.gravedad,
      estado: i.estado,
      inicio: aIso(i.inicio),
      fin: i.fin ? aIso(i.fin) : null,
      finPrevisto: i.fin_previsto ? aIso(i.fin_previsto) : null,
      actualizaciones: guardado.actualizaciones
        .filter((a) => a.incidente_id === i.id)
        .map((a) => ({
          estado: a.estado,
          textoEs: a.texto_es,
          textoEn: a.texto_en,
          en: aIso(a.creado_en),
          delEquipo: a.creado_por !== '',
        })),
    })),
  });
});

estadoPublicoRutas.post('/admin/estado-publico', limiteIntentos(30, 60_000), async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaNuevo);
  if (!estadoValidoPara(d.tipo, d.estado))
    throw new ErrorDatos('Ese paso no corresponde a este tipo.', 'estado');
  exigirTextoPublico(d.tituloEs, d.tituloEn, d.textoEs, d.textoEn);
  if (d.tipo === 'mantenimiento' && !d.finPrevisto)
    throw new ErrorDatos('Un mantenimiento lleva la hora en que termina.', 'finPrevisto');
  const inicio = d.inicio ? new Date(d.inicio).toISOString() : new Date().toISOString();
  exigirHora(d.en, inicio);
  const id = await crearIncidente(base(c), {
    tipo: d.tipo,
    origen: 'equipo',
    tituloEs: d.tituloEs,
    tituloEn: d.tituloEn,
    componentes: d.componentes,
    gravedad: d.gravedad,
    estado: d.estado,
    inicio,
    finPrevisto: d.finPrevisto ? new Date(d.finPrevisto).toISOString() : null,
    en: d.en ? new Date(d.en).toISOString() : null,
    textoEs: d.textoEs,
    textoEn: d.textoEn,
    creadoPor: yo.id,
  });
  return c.json({ ok: true, id });
});

async function leerTipo(db: D1Database, id: string) {
  const f = await db
    .prepare('SELECT tipo, estado, inicio FROM estado_incidentes WHERE id = ?')
    .bind(id)
    .first<{ tipo: 'incidente' | 'mantenimiento'; estado: string; inicio: string }>();
  if (!f) throw new ErrorDatos('Ese incidente no existe.', undefined, 404);
  return f;
}

estadoPublicoRutas.post(
  '/admin/estado-publico/:id/actualizacion',
  limiteIntentos(30, 60_000),
  async (c) => {
    const yo = exigir(c, 'admin');
    const db = base(c);
    const f = await leerTipo(db, c.req.param('id'));
    const d = await leerCuerpo(c, esquemaActualizacion);
    if (!estadoValidoPara(f.tipo, d.estado))
      throw new ErrorDatos('Ese paso no corresponde a este tipo.', 'estado');
    exigirTextoPublico(d.textoEs, d.textoEn);
    exigirHora(d.en, aIso(f.inicio));
    await actualizarIncidente(db, c.req.param('id'), {
      estado: d.estado,
      textoEs: d.textoEs,
      textoEn: d.textoEn,
      creadoPor: yo.id,
      ...(d.en ? { en: new Date(d.en).toISOString() } : {}),
    });
    const ahora = await leerTipo(db, c.req.param('id'));
    return c.json({ ok: true, cerrado: esEstadoCerrado(ahora.estado as EstadoIncidente) });
  },
);

/** Corregir título, componentes, gravedad y horas (por ejemplo, la hora real de inicio). */
estadoPublicoRutas.put('/admin/estado-publico/:id', limiteIntentos(30, 60_000), async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  await leerTipo(db, c.req.param('id'));
  const d = await leerCuerpo(c, esquemaCorregir);
  exigirTextoPublico(d.tituloEs, d.tituloEn);
  if (d.fin && Date.parse(d.fin) < Date.parse(d.inicio))
    throw new ErrorDatos('El fin no puede ser antes del inicio.', 'fin');
  await db
    .prepare(
      `UPDATE estado_incidentes SET titulo_es = ?, titulo_en = ?, componentes = ?, gravedad = ?, inicio = ?,
         fin = CASE WHEN estado IN ('resuelto', 'completado') THEN COALESCE(?, fin) ELSE NULL END,
         fin_previsto = ?, actualizado_en = datetime('now') WHERE id = ?`,
    )
    .bind(
      d.tituloEs,
      d.tituloEn,
      JSON.stringify(d.componentes),
      d.gravedad,
      aSql(d.inicio),
      d.fin ? aSql(d.fin) : null,
      d.finPrevisto ? aSql(d.finPrevisto) : null,
      c.req.param('id'),
    )
    .run();
  olvidarCacheEstado(db);
  return c.json({ ok: true });
});

/** Borrar un incidente publicado por error (con sus actualizaciones). */
estadoPublicoRutas.delete('/admin/estado-publico/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  await leerTipo(db, c.req.param('id'));
  await db.batch([
    db.prepare('DELETE FROM estado_actualizaciones WHERE incidente_id = ?').bind(c.req.param('id')),
    db.prepare('DELETE FROM estado_incidentes WHERE id = ?').bind(c.req.param('id')),
  ]);
  olvidarCacheEstado(db);
  return c.json({ ok: true });
});
