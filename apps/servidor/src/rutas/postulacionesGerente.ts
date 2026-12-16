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

/** El esquema completo, en el idioma de la página (los avisos salen debajo de cada casilla). */
export function esquemaPostulacion(idioma: Idioma) {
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
};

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
    `Revisarla en el panel: ${enlace}`,
    'Aprobar la postulación NO nombra a nadie: el cargo se da en Personas → «Equipos de zona».',
  ]
    .filter((l, i) => i > 0 || l)
    .join('\n');
}

/** El correo de confirmación a la persona, cálido y profesional, en su idioma. */
export function correoPostulante(nombre: string, idioma: Idioma) {
  const primero = nombre.split(' ')[0] ?? nombre;
  return idioma === 'en'
    ? {
        asunto: 'We received your Zone Manager application',
        texto: [
          `Hi ${primero},`,
          '',
          'Thank you for applying to be a Divoox Zone Manager. We received your application and our management team will review it carefully.',
          'If your profile is a fit for your area, we will contact you by phone or email to set up a conversation and walk you through how the role works and how you earn.',
          'There is nothing else you need to do for now. If you would like to add something, just reply to this email.',
          '',
          'Welcome to the conversation,',
          'Divoox Management',
        ].join('\n'),
      }
    : {
        asunto: 'Recibimos tu postulación como Gerente de Zona',
        texto: [
          `Hola, ${primero}:`,
          '',
          'Gracias por postularte como Gerente de Zona de Divoox. Recibimos tu postulación y nuestra Gerencia la va a revisar con atención.',
          'Si tu perfil encaja con tu zona, te contactamos por teléfono o por correo para conversar y contarte cómo funciona el cargo y cómo se gana.',
          'Por ahora no tienes que hacer nada más. Si quieres agregar algo, responde este correo.',
          '',
          'Un saludo,',
          'Gerencia de Divoox',
        ].join('\n'),
      };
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
  await db
    .prepare(
      `INSERT INTO postulaciones_gerente (id, nombre, documento, celular, correo, pais, zona,
           tiene_local, local_direccion, dedicacion, experiencia, horas, como_consigue, conoce_lineas,
           lineas_detalle, redes, porque, idioma, es_prueba)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
  const confirmacion = correoPostulante(d.nombre, d.idioma);
  await enviarCorreo(env, {
    de: 'hola',
    para: d.correo,
    idioma: d.idioma,
    asunto: confirmacion.asunto,
    texto: confirmacion.texto,
  }).catch((e: unknown) => console.warn('postulación gerente: confirmación', e));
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
    const d = await leerCuerpo(c, esquemaPostulacion(idioma));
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
    const id = await guardarCandidato(c.env, db, d, u.id, sitioPublico(c), cuenta?.es_prueba === 1);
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
  const { results } = await base(c)
    .prepare(
      `SELECT * FROM postulaciones_gerente ${donde.length ? `WHERE ${donde.join(' AND ')}` : ''}
       ORDER BY creado_en DESC LIMIT 300`,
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
  return c.json({ postulacion: aJson(f) });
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
    .prepare('SELECT id FROM postulaciones_gerente WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ id: string }>();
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
  const nueva = await db
    .prepare('SELECT * FROM postulaciones_gerente WHERE id = ?')
    .bind(f.id)
    .first<FilaPostulacion>();
  return c.json({ postulacion: nueva ? aJson(nueva) : null });
});
