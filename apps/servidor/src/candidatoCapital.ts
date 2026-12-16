import { z } from 'zod';
import {
  CAPITAL_CANDIDATO,
  COMERCIOS_CANDIDATO,
  EQUIPO_CANDIDATO,
  INICIO_CANDIDATO,
  OCUPACION_CANDIDATO,
  ORIGEN_CAPITAL,
  RESIDENCIA_CANDIDATO,
  textoPerfil,
  textosPerfilCandidato,
  type Idioma,
  type PerfilCandidato,
} from '@tumbite/compartido';
import type { Env } from './env';
import { enviarCorreo } from './correo';

/**
 * C-CANDIDATO-CAPITAL (16 dic 2026, orden de Richard por Gerencia) — todos los países · servidor.
 *
 * El perfil de emprendedor del candidato a Gerente de Zona (si vive en su ciudad, a qué se dedica, su
 * equipo, su negocio, los comercios que conoce, su punto de atención, su vehículo, su capital de
 * lanzamiento, de dónde saldría y cuándo empieza) y los correos automáticos que le llegan: al llegar
 * su postulación, al pasar a «Entrevista» y al pasar a «Descartado». Cada correo sale una sola vez
 * por postulación (la llave de `postulaciones_gerente_correos`) y queda anotado en su ficha.
 *
 * REGLA (no se publica): el dinero NUNCA se le paga a Divoox. Divoox no cobra cuota de entrada; el
 * capital es del Gerente y lo invierte en su propia operación. Ningún correo pide un pago.
 */

/** Las casillas del perfil, planas (como las manda el formulario). Todas opcionales aquí. */
export function camposPerfil(idioma: Idioma) {
  const en = idioma === 'en';
  const opcion = <T extends readonly [string, ...string[]]>(valores: T) =>
    z.enum(valores, { error: en ? 'Choose an option.' : 'Elige una opción.' }).optional();
  const siNo = z.enum(['si', 'no'], { error: en ? 'Choose yes or no.' : 'Elige sí o no.' });
  return {
    residencia: opcion(RESIDENCIA_CANDIDATO),
    ocupacion: opcion(OCUPACION_CANDIDATO),
    equipo: opcion(EQUIPO_CANDIDATO),
    negocio: siNo.optional(),
    negocioCual: z.string().trim().max(300).default(''),
    comercios: opcion(COMERCIOS_CANDIDATO),
    punto: siNo.optional(),
    vehiculo: siNo.optional(),
    capital: opcion(CAPITAL_CANDIDATO),
    origenCapital: opcion(ORIGEN_CAPITAL),
    inicio: opcion(INICIO_CANDIDATO),
    aceptaCapital: z.boolean().optional(),
  };
}

const OBLIGATORIAS = [
  'residencia',
  'ocupacion',
  'equipo',
  'negocio',
  'comercios',
  'punto',
  'vehiculo',
  'capital',
  'origenCapital',
  'inicio',
] as const;

type Plano = { [K in keyof ReturnType<typeof camposPerfil>]?: unknown };

/**
 * Con `exigir`, todas las preguntas del perfil son obligatorias y la casilla del capital tiene que ir
 * marcada (la web, que se publica al instante). Sin `exigir`, una app vieja que no las manda sigue
 * pudiendo enviar; si manda una, se exigen todas.
 */
export function revisarPerfil(
  d: Plano,
  ctx: z.RefinementCtx,
  idioma: Idioma,
  exigir: boolean,
): void {
  const v = new Map(Object.entries(d));
  const alguna = OBLIGATORIAS.some((k) => v.get(k) !== undefined) || d.aceptaCapital !== undefined;
  if (!exigir && !alguna) return;
  const en = idioma === 'en';
  for (const k of OBLIGATORIAS)
    if (v.get(k) === undefined)
      ctx.addIssue({
        code: 'custom',
        path: [k],
        message: en ? 'Choose an option.' : 'Elige una opción.',
      });
  if (d.negocio === 'si' && !String(d.negocioCual ?? '').trim())
    ctx.addIssue({
      code: 'custom',
      path: ['negocioCual'],
      message: en ? 'Tell us which business.' : 'Cuéntanos cuál negocio.',
    });
  if (d.aceptaCapital !== true)
    ctx.addIssue({
      code: 'custom',
      path: ['aceptaCapital'],
      message: textosPerfilCandidato(idioma).aceptaCapitalFalta,
    });
}

/** El perfil completo, o null si la postulación no lo trae (app vieja o Camila). */
export function perfilDe(d: Plano): PerfilCandidato | null {
  const v = new Map(Object.entries(d));
  if (OBLIGATORIAS.some((k) => v.get(k) === undefined) || d.aceptaCapital !== true) return null;
  return {
    residencia: d.residencia as PerfilCandidato['residencia'],
    ocupacion: d.ocupacion as PerfilCandidato['ocupacion'],
    equipo: d.equipo as PerfilCandidato['equipo'],
    negocio: d.negocio as 'si' | 'no',
    negocioCual: d.negocio === 'si' ? String(d.negocioCual ?? '').trim() : '',
    comercios: d.comercios as PerfilCandidato['comercios'],
    punto: d.punto as 'si' | 'no',
    vehiculo: d.vehiculo as 'si' | 'no',
    capital: d.capital as PerfilCandidato['capital'],
    origenCapital: d.origenCapital as PerfilCandidato['origenCapital'],
    inicio: d.inicio as PerfilCandidato['inicio'],
    aceptaCapital: true,
  };
}

/** Lo que se guarda del perfil: tres columnas que el panel ordena y lo demás en JSON. */
export function columnasPerfil(p: PerfilCandidato | null) {
  if (!p) return { capital: '', origen: '', inicio: '', json: '' };
  const { capital, origenCapital, inicio, ...resto } = p;
  return { capital, origen: origenCapital, inicio, json: JSON.stringify(resto) };
}

/** Las líneas del perfil para el correo al equipo (en español). */
export function lineasPerfil(p: PerfilCandidato | null): string[] {
  if (!p) return ['Perfil de emprendedor: no lo trae (versión anterior del formulario).'];
  const es = (k: Parameters<typeof textoPerfil>[0], v: string) => textoPerfil(k, v, 'es');
  const si = (v: string) => (v === 'si' ? 'Sí' : 'No');
  return [
    `¿Vive en esa ciudad?: ${es('residencia', p.residencia)}`,
    `A qué se dedica: ${es('ocupacion', p.ocupacion)}`,
    `¿Ha dirigido un equipo?: ${es('equipo', p.equipo)}`,
    `¿Negocio propio?: ${si(p.negocio)}${p.negocioCual ? ` · ${p.negocioCual}` : ''}`,
    `Comercios que se sumarían: ${es('comercios', p.comercios)}`,
    `¿Local, oficina o punto de atención?: ${si(p.punto)}`,
    `¿Vehículo propio?: ${si(p.vehiculo)}`,
    `Capital para el lanzamiento: ${es('capital', p.capital)}`,
    `De dónde saldría: ${es('origenCapital', p.origenCapital)}`,
    `Cuándo podría empezar: ${es('inicio', p.inicio)}`,
    'Marcó: «el capital de lanzamiento es mío y lo invierto en mi propia operación».',
  ];
}

export type TipoCorreoCandidato = 'recibida' | 'entrevista' | 'descartada';

/** Los correos al candidato, cálidos y de empresa grande, en su idioma. Nunca «no calificas». */
export function correoCandidato(
  tipo: TipoCorreoCandidato,
  nombre: string,
  ciudad: string,
  idioma: Idioma,
): { asunto: string; texto: string } {
  const primero = nombre.trim().split(/\s+/)[0] || nombre;
  const c = ciudad.trim();
  if (idioma === 'en') {
    const firma = ['', 'Warm regards,', 'Divoox Management'];
    if (tipo === 'recibida')
      return {
        asunto: 'We received your Zone Manager application',
        texto: [
          `Hi ${primero},`,
          '',
          'We received your application. We review each one carefully and will write to you in the coming days.',
          `Thank you for wanting to bring Divoox to ${c}.`,
          ...firma,
        ].join('\n'),
      };
    if (tipo === 'entrevista')
      return {
        asunto: `Let’s talk about bringing Divoox to ${c}`,
        texto: [
          `Hi ${primero},`,
          '',
          `We reviewed your application to be the Zone Manager for ${c} and we’d like to talk with you.`,
          'Reply to this email with two or three times that work for you this week and the number where we can call you (WhatsApp works too), and we’ll confirm the call.',
          'On the call we’ll walk you through the role, how you earn and how we study your city together before the launch.',
          ...firma,
        ].join('\n'),
      };
    return {
      asunto: `Your application to bring Divoox to ${c}`,
      texto: [
        `Hi ${primero},`,
        '',
        `Thank you for your interest in bringing Divoox to ${c}. We reviewed your application carefully.`,
        'For now we’re looking for a different profile for your city. We’ll keep your details and, if another opportunity opens up, we’ll write to you.',
        ...firma,
      ].join('\n'),
    };
  }
  const firma = ['', 'Un saludo cordial,', 'Gerencia de Divoox'];
  if (tipo === 'recibida')
    return {
      asunto: 'Recibimos tu postulación como Gerente de Zona',
      texto: [
        `Hola, ${primero}:`,
        '',
        'Recibimos tu postulación. Revisamos cada una con atención y te escribimos en los próximos días.',
        `Gracias por querer llevar Divoox a ${c}.`,
        ...firma,
      ].join('\n'),
    };
  if (tipo === 'entrevista')
    return {
      asunto: `Conversemos sobre llevar Divoox a ${c}`,
      texto: [
        `Hola, ${primero}:`,
        '',
        `Revisamos tu postulación para ser el Gerente de Zona de ${c} y queremos conversar contigo.`,
        'Responde este correo con dos o tres horarios que te queden bien esta semana y el número donde te llamamos (también sirve WhatsApp), y te confirmamos la llamada.',
        'En la llamada te contamos cómo funciona el cargo, cómo se gana y cómo hacemos juntos el estudio de tu ciudad antes del lanzamiento.',
        ...firma,
      ].join('\n'),
    };
  return {
    asunto: `Tu postulación para llevar Divoox a ${c}`,
    texto: [
      `Hola, ${primero}:`,
      '',
      `Gracias por tu interés en llevar Divoox a ${c}. Revisamos tu postulación con atención.`,
      'Por ahora buscamos un perfil distinto para tu ciudad. Guardamos tus datos y, si se abre otra oportunidad, te escribimos.',
      ...firma,
    ].join('\n'),
  };
}

/** El correo automático que le toca a un estado del panel (los demás estados no mandan nada). */
export function correoDeEstado(estado: string): TipoCorreoCandidato | null {
  if (estado === 'entrevista') return 'entrevista';
  if (estado === 'rechazada') return 'descartada';
  return null;
}

/**
 * Manda UNA vez el correo de ese tipo a esa postulación y lo anota. Si ya salió, no hace nada. Sin
 * correo (el formulario de la app deja solo el celular), queda anotado como «sin correo» para que el
 * equipo lo llame. Nunca lanza: el cambio de estado ya quedó guardado.
 */
export async function correoUnaVez(
  env: Env,
  db: D1Database,
  postulacionId: string,
  tipo: TipoCorreoCandidato,
): Promise<'enviado' | 'ya' | 'sin_correo' | 'fallo'> {
  const f = await db
    .prepare('SELECT nombre, correo, zona, idioma FROM postulaciones_gerente WHERE id = ?')
    .bind(postulacionId)
    .first<{ nombre: string; correo: string; zona: string; idioma: string }>();
  if (!f) return 'fallo';
  const para = (f.correo ?? '').trim();
  // Primero se aparta el lugar (la llave impide un segundo correo aunque dos personas toquen a la vez).
  const apartado = await db
    .prepare(
      `INSERT INTO postulaciones_gerente_correos (postulacion_id, tipo, para, resultado)
       VALUES (?, ?, ?, ?) ON CONFLICT(postulacion_id, tipo) DO NOTHING`,
    )
    .bind(postulacionId, tipo, para, para ? 'enviado' : 'sin_correo')
    .run();
  if (!apartado.meta.changes) return 'ya';
  if (!para) return 'sin_correo';
  const idioma: Idioma = f.idioma === 'en' ? 'en' : 'es';
  const c = correoCandidato(tipo, f.nombre, f.zona, idioma);
  try {
    const r = await enviarCorreo(env, {
      de: 'hola',
      para,
      idioma,
      asunto: c.asunto,
      texto: c.texto,
    });
    if (!r.ok) throw new Error('el correo no salió');
    return 'enviado';
  } catch (e) {
    console.warn('candidato gerente: correo', tipo, String(e));
    await db
      .prepare(
        "UPDATE postulaciones_gerente_correos SET resultado = 'fallo' WHERE postulacion_id = ? AND tipo = ?",
      )
      .bind(postulacionId, tipo)
      .run();
    return 'fallo';
  }
}

/** Los correos automáticos ya anotados de una postulación (para su ficha). */
export async function correosDe(db: D1Database, postulacionId: string) {
  const { results } = await db
    .prepare(
      `SELECT tipo, para, resultado, enviado_en AS enviadoEn FROM postulaciones_gerente_correos
        WHERE postulacion_id = ? ORDER BY enviado_en, rowid`,
    )
    .bind(postulacionId)
    .all<{ tipo: TipoCorreoCandidato; para: string; resultado: string; enviadoEn: string }>();
  return results;
}
