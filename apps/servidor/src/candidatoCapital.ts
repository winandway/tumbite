import { z } from 'zod';
import {
  CUENTA_MONTO,
  PLAN_MAXIMO,
  PLAN_MINIMO,
  VALORES_PERFIL,
  nivelPrioridad,
  presentacionDivoox,
  prioridadCandidato,
  textoPerfil,
  textosPerfilCandidato,
  type CuentaMonto,
  type Idioma,
  type PerfilCandidato,
  type PreguntaPerfil,
} from '@tumbite/compartido';
import type { Env } from './env';
import { envolverCorreo, enviarCorreo, escaparCorreo } from './correo';
import { claveHiloCandidato, direccionCandidato } from './candidatoMensajes';
import { nuevoId } from './cripto';

/**
 * C-CANDIDATO-CAPITAL v2 (16 dic 2026, aprobado por Richard por Gerencia) — todos los países · servidor.
 *
 * El perfil de emprendedor del candidato a Gerente de Zona, tal como está en la página «antes y
 * después» que Richard aprobó: su negocio o cargo más importante, cuántas personas tuvo a cargo y
 * cuántos años; su estimado de lo que cuesta lanzar una app de reparto en su ciudad; si ha pagado
 * publicidad y cuánto llegó a invertir en un mes; a cuántos conductores y comercios sumaría el primer
 * mes y si dirige o conoce dueños de línea (solo se invitan a su equipo); su empresa, su local y su
 * Instagram (opcional); cuándo podría lanzar y su plan de los tres primeros meses (obligatorio, mínimo
 * 200 caracteres). Con eso el sistema calcula la marca de prioridad que solo ve el equipo.
 *
 * Los correos automáticos que le llegan: al llegar su postulación, al pasar a «Entrevista» y al pasar
 * a «Descartado». Cada uno sale una sola vez por postulación y queda anotado en su ficha.
 *
 * REGLAS (no se publican): el formulario NUNCA pregunta cuánto dinero tiene ni de dónde sale (eso se
 * conversa en la entrevista). El dinero NUNCA se le paga a Divoox; Divoox no cobra cuota de entrada.
 * El capital es del Gerente y lo invierte en su propia operación. Ningún correo pide un pago.
 */

const PREGUNTAS: readonly PreguntaPerfil[] = [
  'cargo',
  'aCargo',
  'anios',
  'estimado',
  'publicidad',
  'publicidadMes',
  'conductores',
  'comercios',
  'lineas',
  'empresa',
  'local',
  'lanzar',
];

/** Las casillas del perfil, planas (como las manda el formulario). Todas opcionales aquí. */
export function camposPerfil(idioma: Idioma) {
  const en = idioma === 'en';
  const valores = new Map(VALORES_PERFIL_MAPA);
  const opcion = (k: PreguntaPerfil, vacio = false) =>
    z
      .string()
      .refine((v) => (vacio && v === '') || (valores.get(k)?.has(v) ?? false), {
        error: en ? 'Choose an option.' : 'Elige una opción.',
      })
      .optional();
  return {
    cargo: opcion('cargo'),
    aCargo: opcion('aCargo'),
    anios: opcion('anios'),
    estimado: opcion('estimado'),
    publicidad: opcion('publicidad'),
    // Vacío cuando nunca pagó publicidad.
    publicidadMes: opcion('publicidadMes', true),
    conductores: opcion('conductores'),
    comercios: opcion('comercios'),
    lineas: opcion('lineas'),
    empresa: opcion('empresa'),
    local: opcion('local'),
    instagram: z.string().trim().max(200).default(''),
    lanzar: opcion('lanzar'),
    plan: z
      .string()
      .trim()
      .max(PLAN_MAXIMO, {
        error: en ? `Up to ${PLAN_MAXIMO} characters.` : `Hasta ${PLAN_MAXIMO} caracteres.`,
      })
      .optional(),
    aceptaCapital: z.boolean().optional(),
  };
}

const VALORES_PERFIL_MAPA: [PreguntaPerfil, Set<string>][] = PREGUNTAS.map((k) => [
  k,
  new Set(new Map(Object.entries(VALORES_PERFIL)).get(k) ?? []),
]);

/** Las que siempre van (publicidadMes solo si pagó publicidad; Instagram es opcional). */
const OBLIGATORIAS = PREGUNTAS.filter((k) => k !== 'publicidadMes');

type Plano = { [K in keyof ReturnType<typeof camposPerfil>]?: unknown };

/** ¿Trae alguna respuesta del perfil? (las versiones viejas de las apps no traen ninguna) */
export function traePerfil(d: Plano): boolean {
  const v = new Map(Object.entries(d));
  return (
    OBLIGATORIAS.some((k) => v.get(k) !== undefined) ||
    d.plan !== undefined ||
    d.aceptaCapital !== undefined
  );
}

/**
 * Con `exigir`, todas las preguntas del perfil son obligatorias, el plan lleva al menos 200 caracteres
 * y la casilla del capital tiene que ir marcada. Sin `exigir`, una app vieja que no las manda sigue
 * pudiendo enviar; si manda una, se exigen todas.
 */
export function revisarPerfil(
  d: Plano,
  ctx: z.RefinementCtx,
  idioma: Idioma,
  exigir: boolean,
): void {
  if (!exigir && !traePerfil(d)) return;
  const en = idioma === 'en';
  const t = textosPerfilCandidato(idioma);
  const v = new Map(Object.entries(d));
  for (const k of OBLIGATORIAS)
    if (v.get(k) === undefined)
      ctx.addIssue({
        code: 'custom',
        path: [k],
        message: en ? 'Choose an option.' : 'Elige una opción.',
      });
  if (d.publicidad !== undefined && d.publicidad !== 'nunca' && !d.publicidadMes)
    ctx.addIssue({
      code: 'custom',
      path: ['publicidadMes'],
      message: en ? 'Choose an option.' : 'Elige una opción.',
    });
  if (String(d.plan ?? '').trim().length < PLAN_MINIMO)
    ctx.addIssue({ code: 'custom', path: ['plan'], message: t.planFalta });
  if (d.aceptaCapital !== true)
    ctx.addIssue({ code: 'custom', path: ['aceptaCapital'], message: t.aceptaCapitalFalta });
}

/** El perfil completo, o null si la postulación no lo trae (app vieja o Camila). */
export function perfilDe(d: Plano): PerfilCandidato | null {
  const v = new Map(Object.entries(d));
  if (OBLIGATORIAS.some((k) => v.get(k) === undefined) || d.aceptaCapital !== true) return null;
  const plan = String(d.plan ?? '').trim();
  if (plan.length < PLAN_MINIMO) return null;
  const s = (k: string) => String(v.get(k) ?? '');
  return {
    cargo: s('cargo') as PerfilCandidato['cargo'],
    aCargo: s('aCargo') as PerfilCandidato['aCargo'],
    anios: s('anios') as PerfilCandidato['anios'],
    estimado: s('estimado') as PerfilCandidato['estimado'],
    publicidad: s('publicidad') as PerfilCandidato['publicidad'],
    publicidadMes:
      d.publicidad === 'nunca' ? '' : (s('publicidadMes') as PerfilCandidato['publicidadMes']),
    conductores: s('conductores') as PerfilCandidato['conductores'],
    comercios: s('comercios') as PerfilCandidato['comercios'],
    lineas: s('lineas') as PerfilCandidato['lineas'],
    empresa: s('empresa') as PerfilCandidato['empresa'],
    local: s('local') as PerfilCandidato['local'],
    instagram: s('instagram').trim(),
    lanzar: s('lanzar') as PerfilCandidato['lanzar'],
    plan,
    aceptaCapital: true,
  };
}

/** Lo que se guarda: el estimado y la prioridad en columnas (el panel ordena por ellas); lo demás en JSON. */
export function columnasPerfil(p: PerfilCandidato | null) {
  if (!p) return { estimado: '', prioridad: 0, json: '' };
  return { estimado: p.estimado, prioridad: prioridadCandidato(p), json: JSON.stringify(p) };
}

/** El perfil guardado en la ficha (null si no hay o está ilegible). */
export function perfilGuardado(texto: string | null | undefined): PerfilCandidato | null {
  if (!texto) return null;
  try {
    const v: unknown = JSON.parse(texto);
    if (!v || typeof v !== 'object') return null;
    return perfilDe(v as Plano);
  } catch {
    // Un perfil ilegible se muestra como «sin perfil»: el resto de la ficha sigue.
    return null;
  }
}

/** La prioridad de nuevo, con lo que el equipo anotó después de la entrevista. */
export function prioridadDeFicha(perfilJson: string | null | undefined, cuentaMonto: string) {
  const p = perfilGuardado(perfilJson);
  const cm: CuentaMonto | '' = CUENTA_MONTO.find((x) => x === cuentaMonto) ?? '';
  const puntos = prioridadCandidato(p, cm);
  return { puntos, nivel: nivelPrioridad(puntos, Boolean(p)) };
}

/** Su experiencia en una línea (va en la columna de siempre, para las listas y la búsqueda). */
export function experienciaDe(p: PerfilCandidato): string {
  const es = (k: PreguntaPerfil, v: string) => textoPerfil(k, v, 'es');
  return `${es('cargo', p.cargo)} · ${es('aCargo', p.aCargo)} a cargo · ${es('anios', p.anios)} años`;
}

/** Las líneas del perfil para el correo al equipo (en español). */
export function lineasPerfil(p: PerfilCandidato | null): string[] {
  if (!p) return ['Perfil de emprendedor: no lo trae (versión anterior del formulario).'];
  const es = (k: PreguntaPerfil, v: string) => textoPerfil(k, v, 'es');
  const t = textosPerfilCandidato('es');
  const puntos = prioridadCandidato(p);
  return [
    `Prioridad (la calcula el sistema, el candidato no la ve): ${puntos} de 100`,
    `${t.cargo} ${es('cargo', p.cargo)}`,
    `${t.aCargo} ${es('aCargo', p.aCargo)}`,
    `${t.anios} ${es('anios', p.anios)}`,
    `${t.estimado} ${es('estimado', p.estimado)}`,
    `${t.publicidad} ${es('publicidad', p.publicidad)}${p.publicidadMes ? ` · en un mes: ${es('publicidadMes', p.publicidadMes)}` : ''}`,
    `${t.conductores} ${es('conductores', p.conductores)}`,
    `${t.comercios} ${es('comercios', p.comercios)}`,
    `${t.lineas} ${es('lineas', p.lineas)}`,
    `${t.empresa} ${es('empresa', p.empresa)}`,
    `${t.local} ${es('local', p.local)}`,
    `Instagram o página: ${p.instagram || '—'}`,
    `${t.lanzar} ${es('lanzar', p.lanzar)}`,
    '',
    `Su plan para los tres primeros meses:\n${p.plan}`,
    '',
    'Marcó: «el capital de lanzamiento es mío y lo invierto en mi propia operación».',
    'En la entrevista: pregúntale si cuenta con ese monto para el lanzamiento.',
  ];
}

export type TipoCorreoCandidato = 'recibida' | 'entrevista' | 'descartada';

/** Las piezas de cada correo al candidato. El texto es el que aprobó Richard (16 dic 2026). */
type PartesCorreo = {
  asunto: string;
  titulo: string;
  hola: string;
  parrafos: string[];
  presentacion: string;
  pasosTitulo: string;
  pasos: string[];
  boton: string;
  despedida: string;
  firma: string;
};

function partesCorreo(
  tipo: TipoCorreoCandidato,
  nombre: string,
  ciudad: string,
  idioma: Idioma,
): PartesCorreo {
  const primero = nombre.trim().split(/\s+/)[0] || nombre;
  const c = ciudad.trim();
  const en = idioma === 'en';
  const base = {
    presentacion: '',
    pasosTitulo: '',
    pasos: [] as string[],
    boton: '',
    despedida: en ? 'Warm regards,' : 'Un saludo cordial,',
    firma: en ? 'Divoox Management' : 'Gerencia de Divoox',
    hola: en ? `Hi ${primero},` : `Hola, ${primero}:`,
  };
  if (en) {
    if (tipo === 'recibida')
      return {
        ...base,
        asunto: 'We received your Zone Manager application',
        titulo: 'We received your application',
        parrafos: [
          'We received your application. We review each one carefully and will write to you in the coming days.',
          `Thank you for wanting to bring Divoox to ${c}.`,
        ],
        presentacion: presentacionDivoox('en'),
      };
    if (tipo === 'entrevista')
      return {
        ...base,
        asunto: `Let’s talk about bringing Divoox to ${c}`,
        titulo: 'We’d like to invite you to an interview',
        parrafos: [
          `We reviewed your application to be the Zone Manager for ${c} and we’d like to talk with you.`,
        ],
        presentacion: presentacionDivoox('en'),
        pasosTitulo: 'Next steps',
        pasos: [
          'Reply to this email with two or three times that work for you this week and the number where we can call you (WhatsApp works too), and we’ll confirm the call.',
          'On the call we’ll walk you through the role, how you earn and how we study your city together before the launch.',
        ],
        boton: 'Reply with my times',
      };
    return {
      ...base,
      asunto: `Your application to bring Divoox to ${c}`,
      titulo: 'About your application',
      parrafos: [
        `Thank you for your interest in bringing Divoox to ${c}. We reviewed your application carefully.`,
        'For now we’re looking for a different profile for your city. We’ll keep your details and, if another opportunity opens up, we’ll write to you.',
      ],
    };
  }
  if (tipo === 'recibida')
    return {
      ...base,
      asunto: 'Recibimos tu postulación como Gerente de Zona',
      titulo: 'Recibimos tu postulación',
      parrafos: [
        'Recibimos tu postulación. Revisamos cada una con atención y te escribimos en los próximos días.',
        `Gracias por querer llevar Divoox a ${c}.`,
      ],
      presentacion: presentacionDivoox('es'),
    };
  if (tipo === 'entrevista')
    return {
      ...base,
      asunto: `Conversemos sobre llevar Divoox a ${c}`,
      titulo: 'Te invitamos a una entrevista',
      parrafos: [
        `Revisamos tu postulación para ser el Gerente de Zona de ${c} y queremos conversar contigo.`,
      ],
      presentacion: presentacionDivoox('es'),
      pasosTitulo: 'Próximos pasos',
      pasos: [
        'Responde este correo con dos o tres horarios que te queden bien esta semana y el número donde te llamamos (también sirve WhatsApp), y te confirmamos la llamada.',
        'En la llamada te contamos cómo funciona el cargo, cómo se gana y cómo hacemos juntos el estudio de tu ciudad antes del lanzamiento.',
      ],
      boton: 'Responder con mis horarios',
    };
  return {
    ...base,
    asunto: `Tu postulación para llevar Divoox a ${c}`,
    titulo: 'Sobre tu postulación',
    parrafos: [
      `Gracias por tu interés en llevar Divoox a ${c}. Revisamos tu postulación con atención.`,
      'Por ahora buscamos un perfil distinto para tu ciudad. Guardamos tus datos y, si se abre otra oportunidad, te escribimos.',
    ],
  };
}

/**
 * Los correos al candidato, cálidos y de empresa grande, en su idioma. Nunca «no calificas».
 * C-CANDIDATO-CAPITAL (16 dic 2026, Richard: «el texto está bien… requiere de organizarlo un poquito
 * más»): título arriba, párrafos cortos, en la entrevista una caja de próximos pasos con el botón rojo,
 * y la firma ordenada, con la misma plantilla de todos los correos de Divoox (borde fino, sin franjas).
 * `responder` es la dirección de la conversación de su ficha: con ella, el botón de la entrevista
 * abre la respuesta y vuelve a la ficha.
 */
export function correoCandidato(
  tipo: TipoCorreoCandidato,
  nombre: string,
  ciudad: string,
  idioma: Idioma,
  responder: string | null = null,
): { asunto: string; texto: string; html: string } {
  const x = partesCorreo(tipo, nombre, ciudad, idioma);
  const texto = [
    x.hola,
    '',
    ...x.parrafos,
    ...(x.presentacion ? [x.presentacion] : []),
    ...x.pasos,
    '',
    x.despedida,
    x.firma,
  ].join('\n');
  const e = escaparCorreo;
  const p = (s: string, estilo = '') =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#101010${estilo}">${e(s)}</p>`;
  const pasos = x.pasos.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:4px 0 20px;border-collapse:separate;background:#FAFAFA;border:1px solid #E6E6E6;border-radius:10px"><tr><td style="padding:16px 18px"><p style="margin:0 0 10px;font-size:14px;font-weight:700;color:#101010;text-transform:uppercase;letter-spacing:.04em">${e(x.pasosTitulo)}</p>${x.pasos
        .map(
          (s, i) =>
            `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 10px"><tr><td valign="top" style="width:28px"><span style="display:inline-block;width:22px;height:22px;border-radius:11px;background:#101010;color:#FFFFFF;font-size:13px;font-weight:700;line-height:22px;text-align:center">${i + 1}</span></td><td style="font-size:15px;line-height:1.55;color:#101010">${e(s)}</td></tr></table>`,
        )
        .join('')}</td></tr></table>`
    : '';
  const boton =
    x.boton && responder
      ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px"><tr><td style="background:#F20D20;border-radius:10px"><a href="mailto:${e(responder)}?subject=${encodeURIComponent(`Re: ${x.asunto}`)}" style="display:inline-block;padding:14px 28px;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:16px;font-family:Arial,Helvetica,sans-serif">${e(x.boton)}</a></td></tr></table>`
      : '';
  const cuerpo = [
    `<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;color:#101010;font-weight:700">${e(x.titulo)}</h1>`,
    p(x.hola),
    ...x.parrafos.map((s) => p(s)),
    x.presentacion ? p(x.presentacion, ';font-size:14px;color:#666B73') : '',
    pasos,
    boton,
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:8px 0 0;border-top:1px solid #ECECEC"><tr><td style="padding:18px 0 0"><p style="margin:0 0 4px;font-size:15px;color:#101010">${e(x.despedida)}</p><p style="margin:0;font-size:15px;font-weight:700;color:#101010">${e(x.firma)}</p><p style="margin:2px 0 0;font-size:13px;color:#666B73">Divoox · divoox.com</p></td></tr></table>`,
  ].join('');
  return { asunto: x.asunto, texto, html: envolverCorreo(cuerpo, idioma === 'en') };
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
  // C-CANDIDATO-ESCRIBIRLE: la entrevista pide responder; su respuesta va a la conversación de la ficha.
  const responder = tipo === 'entrevista' ? await direccionCandidato(env, postulacionId) : null;
  const c = correoCandidato(tipo, f.nombre, f.zona, idioma, responder);
  // La entrevista queda en el hilo de la ficha ANTES de salir: así su respuesta siempre se reconoce,
  // aunque la base falle después del envío. Si el correo no sale, la fila pasa a «fallo».
  const enHilo = responder ? nuevoId() : null;
  try {
    if (enHilo)
      await db
        .prepare(
          `INSERT INTO postulaciones_gerente_mensajes
             (id, postulacion_id, canal, direccion, texto, para, hilo, autor_id, autor_nombre, resultado)
           VALUES (?, ?, 'correo', 'salida', ?, ?, ?, NULL, ?, 'enviado')`,
        )
        .bind(
          enHilo,
          postulacionId,
          c.texto,
          para,
          await claveHiloCandidato(env, postulacionId),
          idioma === 'en' ? 'Divoox Management' : 'Gerencia de Divoox',
        )
        .run();
    const r = await enviarCorreo(env, {
      de: 'hola',
      para,
      idioma,
      ...(responder ? { responderA: responder } : {}),
      asunto: c.asunto,
      texto: c.texto,
      html: c.html,
    });
    if (!r.ok) throw new Error('el correo no salió');
    return 'enviado';
  } catch (e) {
    console.warn('candidato gerente: correo', tipo, String(e));
    await db.batch([
      db
        .prepare(
          "UPDATE postulaciones_gerente_correos SET resultado = 'fallo' WHERE postulacion_id = ? AND tipo = ?",
        )
        .bind(postulacionId, tipo),
      ...(enHilo
        ? [
            db
              .prepare(
                "UPDATE postulaciones_gerente_mensajes SET resultado = 'fallo', motivo = ? WHERE id = ?",
              )
              .bind(String(e).slice(0, 200), enHilo),
          ]
        : []),
    ]);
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
