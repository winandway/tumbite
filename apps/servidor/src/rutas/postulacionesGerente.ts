import { Hono } from 'hono';
import { z } from 'zod';
import {
  ESTADOS_POSTULACION_GERENTE,
  HORAS_POSTULACION_GERENTE,
  errorCelularServidor,
  errorCorreo,
  errorDocumento,
  errorNombre,
  nombreLimpio,
  type Idioma,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { enviarCorreo, esCorreoDePrueba } from '../correo';
import { limiteIntentosPersistente } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { pasaTurnstile } from '../turnstile';
import { rutaSuperadmin } from '../superadmin';
import { ErrorDatos, leerCuerpo } from '../validar';
import { sitioPublico } from './programaReferidos';
import { demandaPorZona, esquemaCandidato, guardarCandidato } from '../candidatoGerente';
import {
  camposPerfil,
  columnasPerfil,
  correoDeEstado,
  correoUnaVez,
  correosDe,
  lineasPerfil,
  perfilDe,
  revisarPerfil,
} from '../candidatoCapital';

/**
 * C-POSTULACION-GERENTE (30 nov 2026, orden de Richard por Gerencia): «Postúlate como Gerente de
 * Zona» en divoox.com/zone-managers. La postulación se guarda, le llega a Richard por correo (el de
 * avisos del equipo, ADMIN_CORREOS) y a la persona un correo de confirmación en su idioma. En el
 * superadmin se revisa con sus estados (nueva, en revisión, aprobada, rechazada). Aprobar NO nombra
 * a nadie: el cargo lo da Richard en «Equipos de zona» (MODELO-GERENTE-DE-ZONA).
 */
export const postulacionesGerente = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Una regla de casillas.ts como esquema de zod, con su mensaje en el idioma de quien escribe. */
const regla = (r: (v: string) => string | null) =>
  z.string().superRefine((v, ctx) => {
    const m = r(v);
    if (m) ctx.addIssue({ code: 'custom', message: m });
  });

const texto = (min: number, max: number, es: string, en: string, idioma: Idioma) =>
  z
    .string()
    .trim()
    .min(min, { error: idioma === 'en' ? en : es })
    .max(max, {
      error: idioma === 'en' ? `Up to ${max} characters.` : `Hasta ${max} caracteres.`,
    });

/**
 * El esquema completo, en el idioma de la página (los avisos salen debajo de cada casilla). Con
 * `exigirPerfil` (la web), el perfil de emprendedor es obligatorio (C-CANDIDATO-CAPITAL); Camila lo
 * llena sin él.
 */
export function esquemaPostulacion(idioma: Idioma, exigirPerfil = false) {
  const en = idioma === 'en';
  const siNo = z.enum(['si', 'no'], { error: en ? 'Choose yes or no.' : 'Elige sí o no.' });
  return z
    .object({
      nombre: regla((v) => errorNombre(v, idioma, true)).transform(nombreLimpio),
      documento: regla((v) => errorDocumento(v, idioma, null)).transform((v) =>
        v.trim().toUpperCase(),
      ),
      celular: regla((v) => {
        const limpio = v.trim();
        if (!limpio) return en ? 'Enter your mobile number.' : 'Escribe tu número de celular.';
        if (!limpio.startsWith('+'))
          return en
            ? 'Start with your country code, for example +58 or +1.'
            : 'Empieza con el código de tu país, por ejemplo +58 o +1.';
        return errorCelularServidor(limpio, null, idioma);
      }).transform((v) => v.replace(/[^\d+]/g, '')),
      correo: regla((v) => errorCorreo(v, idioma)).transform((v) => v.trim().toLowerCase()),
      pais: texto(2, 80, 'Elige tu país.', 'Choose your country.', idioma),
      zona: texto(2, 120, 'Escribe tu ciudad o zona.', 'Enter your city or area.', idioma),
      tieneLocal: siNo,
      localDireccion: z.string().trim().max(240).default(''),
      dedicacion: texto(
        3,
        300,
        'Cuéntanos a qué te dedicas hoy.',
        'Tell us what you do today.',
        idioma,
      ),
      experiencia: texto(
        10,
        1500,
        'Cuéntanos tu experiencia dirigiendo gente o un negocio.',
        'Tell us about your experience leading people or a business.',
        idioma,
      ),
      horas: z.enum(HORAS_POSTULACION_GERENTE, {
        error: en ? 'Choose how many hours a day.' : 'Elige cuántas horas al día.',
      }),
      comoConsigue: texto(
        10,
        1500,
        'Cuéntanos cómo conseguirías conductores, negocios y clientes.',
        'Tell us how you would bring in drivers, businesses and customers.',
        idioma,
      ),
      conoceLineas: siNo,
      lineasDetalle: z.string().trim().max(600).default(''),
      redes: z.string().trim().max(300).default(''),
      porque: texto(
        10,
        1500,
        'Cuéntanos por qué quieres el cargo.',
        'Tell us why you want the role.',
        idioma,
      ),
      acepta: z.literal(true, {
        error: en
          ? 'Accept the terms and being contacted to send your application.'
          : 'Acepta los términos y que te contactemos para enviar tu postulación.',
      }),
      idioma: z.enum(['es', 'en']).default('es'),
      ...camposPerfil(idioma),
    })
    .superRefine((d, ctx) => {
      if (d.tieneLocal === 'si' && d.localDireccion.length < 6)
        ctx.addIssue({
          code: 'custom',
          path: ['localDireccion'],
          message: en
            ? 'Enter the address of your shop or office.'
            : 'Escribe la dirección de tu local u oficina.',
        });
      revisarPerfil(d, ctx, idioma, exigirPerfil);
    });
}

export type PostulacionGerente = z.infer<ReturnType<typeof esquemaPostulacion>>;

type FilaPostulacion = {
  id: string;
  nombre: string;
  documento: string;
  celular: string;
  correo: string;
  pais: string;
  zona: string;
  tiene_local: number;
  local_direccion: string;
  dedicacion: string;
  experiencia: string;
  horas: string;
  como_consigue: string;
  conoce_lineas: number;
  lineas_detalle: string;
  redes: string;
  porque: string;
  idioma: string;
  estado: string;
  es_prueba: number;
  nota: string;
  revisada_por: string | null;
  creado_en: string;
  actualizado_en: string;
  // C-CANDIDATO-GERENTE: columnas que agrega COLUMNAS (pueden faltar en una base vieja).
  origen?: string | null;
  cuenta_id?: string | null;
  areas?: string | null;
  inversion?: string | null;
  horario_llamada?: string | null;
  // C-CANDIDATO-CAPITAL
  capital?: string | null;
  capital_origen?: string | null;
  inicio?: string | null;
  perfil_json?: string | null;
};

function leerPerfil(texto: string | null | undefined): Record<string, unknown> | null {
  if (!texto) return null;
  try {
    const v: unknown = JSON.parse(texto);
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    // Un perfil ilegible se muestra como «sin perfil»: el resto de la ficha sigue.
    return null;
  }
}

const HORAS_TEXTO: Record<string, [string, string]> = {
  '1-2': ['1 a 2 horas al día', '1 to 2 hours a day'],
  '3-4': ['3 a 4 horas al día', '3 to 4 hours a day'],
  '5-6': ['5 a 6 horas al día', '5 to 6 hours a day'],
  completo: ['Tiempo completo', 'Full time'],
};
const horasEn = (h: string, i: 0 | 1) => {
  const par = new Map(Object.entries(HORAS_TEXTO)).get(h);
  return par ? (i === 0 ? par[0] : par[1]) : h;
};

/** La postulación lista para el panel (nombres en español, como el resto de la API). */
function aJson(f: FilaPostulacion) {
  return {
    id: f.id,
    nombre: f.nombre,
    documento: f.documento,
    celular: f.celular,
    correo: f.correo,
    pais: f.pais,
    zona: f.zona,
    tieneLocal: f.tiene_local === 1,
    localDireccion: f.local_direccion,
    dedicacion: f.dedicacion,
    experiencia: f.experiencia,
    horas: f.horas,
    comoConsigue: f.como_consigue,
    conoceLineas: f.conoce_lineas === 1,
    lineasDetalle: f.lineas_detalle,
    redes: f.redes,
    porque: f.porque,
    idioma: f.idioma,
    estado: f.estado,
    esPrueba: f.es_prueba === 1,
    nota: f.nota,
    creadoEn: f.creado_en,
    actualizadoEn: f.actualizado_en,
    origen: f.origen === 'registro' ? 'registro' : 'web',
    cuentaId: f.cuenta_id ?? null,
    areas: (f.areas ?? '').split(',').filter(Boolean),
    inversion: f.inversion ?? '',
    horarioLlamada: f.horario_llamada ?? '',
    capital: f.capital ?? '',
    origenCapital: f.capital_origen ?? '',
    inicio: f.inicio ?? '',
    perfil: leerPerfil(f.perfil_json),
  };
}

/** El correo a Richard: TODO lo que escribió la persona y el enlace a su ficha en el panel. */
export function correoEquipo(d: PostulacionGerente, enlace: string, prueba: boolean): string {
  const si = (b: string) => (b === 'si' ? 'Sí' : 'No');
  return [
    prueba ? '(MARCADA COMO PRUEBA: no es una postulación real.)\n' : '',
    `Nombre y apellido: ${d.nombre}`,
    `Cédula o RIF: ${d.documento}`,
    `Celular: ${d.celular}`,
    `Correo: ${d.correo}`,
    `País: ${d.pais}`,
    `Ciudad o zona: ${d.zona}`,
    `¿Local u oficina propia?: ${si(d.tieneLocal)}${d.tieneLocal === 'si' ? ` · ${d.localDireccion}` : ''}`,
    `A qué se dedica hoy: ${d.dedicacion}`,
    `Horas al día: ${horasEn(d.horas, 0)}`,
    `¿Conoce líneas de taxi o mototaxi?: ${si(d.conoceLineas)}${d.lineasDetalle ? ` · ${d.lineasDetalle}` : ''}`,
    `Redes o página de su negocio: ${d.redes || '—'}`,
    `Idioma de la página: ${d.idioma === 'en' ? 'inglés' : 'español'}`,
    '',
    `Experiencia dirigiendo gente o un negocio:\n${d.experiencia}`,
    '',
    `Cómo conseguiría conductores, negocios y clientes:\n${d.comoConsigue}`,
    '',
    `Por qué quiere el cargo:\n${d.porque}`,
    '',
    ...lineasPerfil(perfilDe(d)),
    '',
    `Revisarla en el panel: ${enlace}`,
    'Aprobar la postulación NO nombra a nadie: el cargo se da en Personas → «Equipos de zona».',
  ]
    .filter((l, i) => i > 0 || l)
    .join('\n');
}

function adminsDe(env: Env): string[] {
  return (env.ADMIN_CORREOS ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * C-POSTULACION-GERENTE / C-CAMILA-FORMULARIO (1 dic 2026): guardar una postulación ya validada, con el
 * aviso al equipo y la confirmación al postulante. La usan el formulario de la web y Camila (WhatsApp y
 * chat): una sola pieza, la misma tabla y el mismo aviso.
 */
export async function guardarPostulacionGerente(
  env: Env,
  db: D1Database,
  d: PostulacionGerente,
  sitio: string,
): Promise<string> {
  const id = nuevoId();
  const prueba = esCorreoDePrueba(d.correo);
  const perfil = columnasPerfil(perfilDe(d));
  await db
    .prepare(
      `INSERT INTO postulaciones_gerente (id, nombre, documento, celular, correo, pais, zona,
           tiene_local, local_direccion, dedicacion, experiencia, horas, como_consigue, conoce_lineas,
           lineas_detalle, redes, porque, idioma, es_prueba, capital, capital_origen, inicio, perfil_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      d.nombre,
      d.documento,
      d.celular,
      d.correo,
      d.pais,
      d.zona,
      d.tieneLocal === 'si' ? 1 : 0,
      d.tieneLocal === 'si' ? d.localDireccion : '',
      d.dedicacion,
      d.experiencia,
      d.horas,
      d.comoConsigue,
      d.conoceLineas === 'si' ? 1 : 0,
      d.conoceLineas === 'si' ? d.lineasDetalle : '',
      d.redes,
      d.porque,
      d.idioma,
      prueba ? 1 : 0,
      perfil.capital,
      perfil.origen,
      perfil.inicio,
      perfil.json,
    )
    .run();
  const ruta = await rutaSuperadmin(env);
  const enlace = `${sitio}/panel${ruta ? `/${ruta}` : ''}/zone-manager-applications/${id}`;
  // Los correos nunca frenan la respuesta: la postulación ya quedó guardada en el panel.
  for (const para of adminsDe(env))
    await enviarCorreo(env, {
      de: 'avisos',
      para,
      idioma: 'es',
      responderA: d.correo,
      asunto: `${prueba ? '[PRUEBA] ' : ''}Postulación de Gerente de Zona · ${d.nombre} · ${d.zona}, ${d.pais}`,
      texto: correoEquipo(d, enlace, prueba),
    }).catch((e: unknown) => console.warn('postulación gerente: correo al equipo', e));
  // C-CANDIDATO-CAPITAL: «Recibimos tu postulación», una sola vez y anotado en su ficha.
  await correoUnaVez(env, db, id, 'recibida');
  return id;
}

// ───────────── Público: el formulario ─────────────

postulacionesGerente.post(
  '/publico/gerentes/postulaciones',
  limiteIntentosPersistente(5, 3_600_000),
  async (c) => {
    // C-LOGIN-TURNSTILE: el escudo se comprueba en el servidor ANTES de leer nada.
    const humano = await pasaTurnstile(
      c.env.TURNSTILE_SECRET_KEY,
      c.req.header('cf-turnstile-response'),
      c.req.header('cf-connecting-ip'),
    );
    if (!humano)
      throw new ErrorDatos(
        'No pudimos confirmar que eres una persona. Recarga la página e intenta de nuevo.',
        undefined,
        403,
      );
    const crudo = (await c.req.raw
      .clone()
      .json()
      .catch(() => ({}))) as { idioma?: unknown };
    const idioma: Idioma = crudo.idioma === 'en' ? 'en' : 'es';
    // C-CANDIDATO-CAPITAL: en la web el perfil de emprendedor es obligatorio.
    const d = await leerCuerpo(c, esquemaPostulacion(idioma, true));
    await guardarPostulacionGerente(c.env, base(c), d, sitioPublico(c));
    return c.json({ ok: true }, 201);
  },
);

// ───────────── Con sesión: el formulario corto después de registrarse ─────────────

/**
 * C-CANDIDATO-GERENTE: quien se registró en una ciudad sin servicio o sin Gerente de Zona y tocó «Puedes
 * ser el Gerente de Zona». Con su sesión (sin escudo de robots: ya es una cuenta), con tope por persona.
 */
postulacionesGerente.post(
  '/cuentas/candidato-gerente',
  limiteIntentosPersistente(5, 3_600_000),
  async (c) => {
    const u = exigir(c);
    const crudo = (await c.req.raw
      .clone()
      .json()
      .catch(() => ({}))) as { idioma?: unknown };
    const idioma: Idioma = crudo.idioma === 'en' ? 'en' : 'es';
    const d = await leerCuerpo(c, esquemaCandidato(idioma));
    const db = base(c);
    const cuenta = await db
      .prepare('SELECT es_prueba FROM usuarios WHERE id = ?')
      .bind(u.id)
      .first<{ es_prueba: number | null }>();
    const perfil = perfilDe(d);
    const id = await guardarCandidato(
      c.env,
      db,
      { ...d, ...(perfil ? { perfil } : {}) },
      u.id,
      sitioPublico(c),
      cuenta?.es_prueba === 1,
    );
    return c.json({ ok: true, id }, 201);
  },
);

// ───────────── Superadmin: revisar ─────────────

postulacionesGerente.get('/admin/postulaciones-gerente', async (c) => {
  exigir(c, 'admin');
  const estado = c.req.query('estado') ?? '';
  const filtro = (ESTADOS_POSTULACION_GERENTE as readonly string[]).includes(estado)
    ? estado
    : null;
  // C-CANDIDATO-GERENTE: filtro por país y por ciudad o zona (lo escrito, sin mayúsculas).
  const pais = (c.req.query('pais') ?? '').trim().slice(0, 80);
  const zona = (c.req.query('zona') ?? '').trim().toLowerCase().slice(0, 120);
  const donde: string[] = [];
  const valores: string[] = [];
  if (filtro) {
    donde.push('estado = ?');
    valores.push(filtro);
  }
  if (pais) {
    donde.push('lower(pais) = lower(?)');
    valores.push(pais);
  }
  if (zona) {
    donde.push('instr(lower(zona), ?) > 0');
    valores.push(zona);
  }
  // C-CANDIDATO-CAPITAL (16 dic 2026, Richard las revisa una por una): por defecto arriba va quien
  // lleva más tiempo esperando una respuesta (Nuevo, Llamado, Entrevista); lo ya resuelto (Aprobado,
  // Descartado) va al final, lo último resuelto primero. «nuevo» pone lo más reciente arriba.
  const orden =
    c.req.query('orden') === 'nuevo'
      ? 'creado_en DESC'
      : `CASE WHEN estado IN ('aprobada', 'rechazada') THEN 1 ELSE 0 END,
         CASE WHEN estado IN ('aprobada', 'rechazada') THEN '' ELSE creado_en END ASC,
         actualizado_en DESC`;
  const { results } = await base(c)
    .prepare(
      `SELECT * FROM postulaciones_gerente ${donde.length ? `WHERE ${donde.join(' AND ')}` : ''}
       ORDER BY ${orden} LIMIT 300`,
    )
    .bind(...valores)
    .all<FilaPostulacion>();
  return c.json({ postulaciones: results.map(aJson) });
});

/** C-CANDIDATO-GERENTE: «Demanda por zona» (antes de la ficha, para que no la tome por un id). */
postulacionesGerente.get('/admin/postulaciones-gerente/demanda', async (c) => {
  exigir(c, 'admin');
  return c.json({ zonas: await demandaPorZona(base(c)) });
});

postulacionesGerente.get('/admin/postulaciones-gerente/:id', async (c) => {
  exigir(c, 'admin');
  const f = await base(c)
    .prepare('SELECT * FROM postulaciones_gerente WHERE id = ?')
    .bind(c.req.param('id'))
    .first<FilaPostulacion>();
  if (!f) throw new ErrorDatos('Esa postulación no existe.', undefined, 404);
  return c.json({ postulacion: { ...aJson(f), correos: await correosDe(base(c), f.id) } });
});

postulacionesGerente.put('/admin/postulaciones-gerente/:id', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      estado: z.enum(ESTADOS_POSTULACION_GERENTE).optional(),
      esPrueba: z.boolean().optional(),
      nota: z.string().trim().max(2000).optional(),
    }),
  );
  const db = base(c);
  const f = await db
    .prepare('SELECT id, estado FROM postulaciones_gerente WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ id: string; estado: string }>();
  if (!f) throw new ErrorDatos('Esa postulación no existe.', undefined, 404);
  await db
    .prepare(
      `UPDATE postulaciones_gerente SET
         estado = COALESCE(?, estado),
         es_prueba = COALESCE(?, es_prueba),
         nota = COALESCE(?, nota),
         revisada_por = ?,
         actualizado_en = datetime('now')
       WHERE id = ?`,
    )
    .bind(
      d.estado ?? null,
      d.esPrueba === undefined ? null : d.esPrueba ? 1 : 0,
      d.nota ?? null,
      u.id,
      f.id,
    )
    .run();
  // C-CANDIDATO-CAPITAL: al pasar a «Entrevista» o a «Descartado» le llega su correo, una sola vez.
  const tipo = d.estado && d.estado !== f.estado ? correoDeEstado(d.estado) : null;
  if (tipo) await correoUnaVez(c.env, db, f.id, tipo);
  const nueva = await db
    .prepare('SELECT * FROM postulaciones_gerente WHERE id = ?')
    .bind(f.id)
    .first<FilaPostulacion>();
  return c.json({
    postulacion: nueva ? { ...aJson(nueva), correos: await correosDe(db, f.id) } : null,
  });
});
