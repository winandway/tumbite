import type { Env } from '../env';
import { DOMINIO_CORREO, dominioCorreo, enviarCorreo } from '../correo';
import { type CargoSoporte, type ContactoSoporte, contactoDe, personaPorId } from './codigos';
import {
  type CasoPublico,
  type EstadoCaso,
  type NotaPublica,
  casoPublico,
  notaPublica,
  numeroDeCaso,
} from './publico';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países. El correo que recibe quien pidió el caso
 * en cada cambio: recibido, avance, qué necesitamos de ti y resuelto. Sale por la plantilla de siempre,
 * en su idioma, y solo lleva la capa pública (este archivo lee el caso por `publico.ts`, nada más).
 */
type Idioma = 'es' | 'en';

export const ESTADO_EN_PALABRAS: Record<Idioma, Record<EstadoCaso, string>> = {
  es: {
    recibido: 'Recibido',
    en_proceso: 'En proceso',
    esperando_gerente: 'Esperando tu respuesta',
    resuelto: 'Resuelto',
  },
  en: {
    recibido: 'Received',
    en_proceso: 'In progress',
    esperando_gerente: 'Waiting for your reply',
    resuelto: 'Resolved',
  },
};

const T = {
  es: {
    asunto: {
      recibido: 'Recibimos tu caso',
      en_proceso: 'Avance de tu caso',
      esperando_gerente: 'Necesitamos algo de ti',
      resuelto: 'Tu caso quedó resuelto',
    } as Record<EstadoCaso, string>,
    hola: (n: string) => (n ? `Hola, ${n}:` : 'Hola:'),
    entrada: {
      recibido: (c: string) =>
        `Recibimos tu caso y ya tiene número: ${c}. Lo llevamos nosotros hasta cerrarlo.`,
      en_proceso: (c: string) => `Te contamos cómo va tu caso ${c}.`,
      esperando_gerente: (c: string) => `Para seguir con tu caso ${c} necesitamos algo de ti.`,
      resuelto: (c: string) => `Tu caso ${c} quedó resuelto.`,
    } as Record<EstadoCaso, (c: string) => string>,
    caso: 'Caso',
    sobre: 'Sobre',
    estado: 'Estado',
    entendimos: 'Lo que entendimos',
    hicimos: 'Lo que hicimos',
    falta: 'Lo que falta',
    teToca: 'Lo que te toca a ti',
    // Su código, arriba y claro, para que lo conozca (Richard, 26 dic 2026).
    tuCodigo: (cargo: string, codigo: string) =>
      `Tu código de ${cargo} es ${codigo}. Con él te ubicamos al instante.`,
    cargo: {
      gerente_zona: 'Gerente',
      gerente_operaciones: 'Gerente',
      fleet_partner: 'Fleet Partner',
    },
    // El pie fijo de cada correo de un caso (Richard, 26 dic 2026): amable, y pide seguir en este
    // mismo correo antes que por otro medio. El cierre a las 72 horas solo se dice al resolverlo.
    pie: (resuelto: boolean) =>
      `En estos días estamos recibiendo muchas consultas. Si tienes otra pregunta sobre este mismo tema, respóndenos aquí mismo, en este correo, antes de escribir por WhatsApp u otro medio. Así mantenemos el hilo, no se pierde nada y te contestamos desde la oficina con todo el historial a la vista. Estamos a la orden. ${
        resuelto
          ? 'Si no hay más preguntas, este caso se cierra solo en 72 horas.'
          : 'Tu caso sigue abierto hasta que lo resolvamos.'
      }`,
    panel: (u: string) => `También lo ves en tu panel, en «Mis casos»: ${u}`,
    firma: 'El equipo de soporte de Divoox',
  },
  en: {
    asunto: {
      recibido: 'We received your case',
      en_proceso: 'Update on your case',
      esperando_gerente: 'We need something from you',
      resuelto: 'Your case is resolved',
    } as Record<EstadoCaso, string>,
    hola: (n: string) => (n ? `Hi ${n},` : 'Hi,'),
    entrada: {
      recibido: (c: string) =>
        `We received your case and it now has a number: ${c}. We will see it through until it is closed.`,
      en_proceso: (c: string) => `Here is an update on your case ${c}.`,
      esperando_gerente: (c: string) =>
        `To keep working on your case ${c} we need something from you.`,
      resuelto: (c: string) => `Your case ${c} is resolved.`,
    } as Record<EstadoCaso, (c: string) => string>,
    caso: 'Case',
    sobre: 'About',
    estado: 'Status',
    entendimos: 'What we understood',
    hicimos: 'What we did',
    falta: 'What is left',
    teToca: 'What you need to do',
    tuCodigo: (cargo: string, codigo: string) =>
      `Your ${cargo} code is ${codigo}. With it we find you right away.`,
    cargo: {
      gerente_zona: 'Manager',
      gerente_operaciones: 'Manager',
      fleet_partner: 'Fleet Partner',
    },
    pie: (resuelto: boolean) =>
      `We are receiving many requests these days. If you have another question about this same topic, reply right here, in this email, before writing on WhatsApp or anywhere else. That way we keep the thread, nothing gets lost, and we answer you from the office with the full history in front of us. We are here for you. ${
        resuelto
          ? 'If there are no more questions, this case closes on its own in 72 hours.'
          : 'Your case stays open until we resolve it.'
      }`,
    panel: (u: string) => `You can also see it in your panel, under “My cases”: ${u}`,
    firma: 'The Divoox support team',
  },
} as const;

const primerNombre = (n: string) => n.trim().split(/\s+/)[0] ?? '';

/** El enlace al panel de la gerencia, en su idioma. */
export function enlacePanel(env: Pick<Env, 'SITIO_URL'>, idioma: Idioma) {
  const sitio = (env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '');
  return `${sitio}${idioma === 'en' ? '/manager' : '/es/gerente'}`;
}

/** «support+s…@divoox.com»: la respuesta a esa dirección cae en su caso. Solo existe en producción. */
export function direccionDeCaso(env: Pick<Env, 'SITIO_URL'>, hilo: string) {
  return dominioCorreo(env) === DOMINIO_CORREO ? `support+s${hilo}@${DOMINIO_CORREO}` : null;
}

export const asuntoDeCaso = (caso: Pick<CasoPublico, 'numero' | 'resumen'>, titulo: string) =>
  `[${numeroDeCaso(caso.numero)}] ${titulo}: ${caso.resumen}`.slice(0, 180);

/** El texto del correo de un paso. Puro: solo recibe lo público. */
export function textoDelPaso(
  caso: CasoPublico,
  nota: Pick<NotaPublica, 'entendimos' | 'hicimos' | 'falta' | 'te_toca' | 'texto'>,
  o: { nombre: string; idioma: Idioma; estado: EstadoCaso; panel: string; cargo: CargoSoporte },
) {
  const t = T[o.idioma];
  const codigo = numeroDeCaso(caso.numero);
  const parte = (titulo: string, cuerpo: string) =>
    cuerpo.trim() ? [`${titulo}: ${cuerpo.trim()}`] : [];
  return [
    t.hola(primerNombre(o.nombre)),
    t.tuCodigo(t.cargo[o.cargo], caso.codigo),
    t.entrada[o.estado](codigo),
    [
      `${t.caso}: ${codigo} · ${caso.resumen}`,
      ...(caso.afectado_nombre ? [`${t.sobre}: ${caso.afectado_nombre}`] : []),
      `${t.estado}: ${ESTADO_EN_PALABRAS[o.idioma][o.estado]}`,
    ].join('\n'),
    ...parte(t.entendimos, nota.entendimos),
    ...parte(t.hicimos, nota.hicimos),
    ...parte(t.falta, nota.falta),
    ...parte(t.teToca, nota.te_toca),
    ...(nota.texto.trim() ? [nota.texto.trim()] : []),
    t.pie(o.estado === 'resuelto'),
    t.panel(o.panel),
    t.firma,
  ].join('\n\n');
}

export type ResultadoAviso = 'enviado' | 'aplazado' | 'fallido' | 'sin_correo';

async function mandar(
  env: Env,
  caso: CasoPublico,
  contacto: ContactoSoporte,
  idioma: Idioma,
  asunto: string,
  texto: string,
  autor: 'sistema' | 'camila',
): Promise<ResultadoAviso> {
  if (!contacto.correo) return 'sin_correo';
  const responderA = direccionDeCaso(env, caso.hilo);
  const r = await enviarCorreo(env, {
    de: 'soporte',
    para: contacto.correo,
    asunto,
    texto,
    idioma,
    ...(responderA ? { responderA } : {}),
    prioridad: 'normal',
    tipo: 'caso_soporte',
    autor,
  }).catch((e: unknown) => {
    console.error('casos de soporte: el correo no salió', String(e));
    return null;
  });
  if (r?.ok) return 'enviado';
  return r && !r.ok && r.porCupo === 'aplazado' ? 'aplazado' : 'fallido';
}

/**
 * Manda el correo de un paso y deja escrito en la nota qué pasó con él. Un caso sin correo de la
 * persona sigue su curso: lo ve en su panel.
 */
export async function avisarPaso(env: Env, db: D1Database, casoId: string, notaId: string) {
  const [caso, nota] = await Promise.all([casoPublico(db, casoId), notaPublica(db, notaId)]);
  if (!caso || !nota) return 'fallido' as const;
  const persona = await personaPorId(db, caso.persona_id);
  if (!persona) return 'fallido' as const;
  const contacto = await contactoDe(db, persona);
  const estado = (nota.estado || caso.estado) as EstadoCaso;
  const idioma = persona.idioma;
  const resultado = await mandar(
    env,
    caso,
    contacto,
    idioma,
    // eslint-disable-next-line security/detect-object-injection -- idioma y estado son uniones cerradas
    asuntoDeCaso(caso, T[idioma].asunto[estado]),
    textoDelPaso(caso, nota, {
      nombre: contacto.nombre,
      idioma,
      estado,
      panel: enlacePanel(env, idioma),
      cargo: persona.cargo,
    }),
    'sistema',
  );
  await db
    .prepare('UPDATE casos_soporte_publico SET correo = ? WHERE id = ?')
    .bind(resultado, notaId)
    .run();
  return resultado;
}

/**
 * La respuesta que sale por correo lleva lo mismo que los avisos: su código después del saludo y el
 * pie antes de la firma. Lo que se anota en el caso y lo que ve en su panel va sin eso.
 */
export function conCodigoYPie(texto: string, tuCodigo: string, pie: string) {
  const partes = texto.split('\n\n');
  if (partes.length < 2) return [tuCodigo, texto, pie].join('\n\n');
  return [partes[0], tuCodigo, ...partes.slice(1, -1), pie, partes.at(-1)].join('\n\n');
}

/** La respuesta de Camila a quien escribió sobre su caso, en el mismo hilo. */
export async function responderEnElCaso(
  env: Env,
  db: D1Database,
  caso: CasoPublico,
  texto: string,
): Promise<ResultadoAviso> {
  const persona = await personaPorId(db, caso.persona_id);
  if (!persona) return 'fallido';
  const contacto = await contactoDe(db, persona);
  const t = T[persona.idioma];
  return mandar(
    env,
    caso,
    contacto,
    persona.idioma,
    `Re: ${asuntoDeCaso(caso, t.asunto[caso.estado])}`.slice(0, 180),
    conCodigoYPie(
      texto,
      t.tuCodigo(t.cargo[persona.cargo], persona.codigo),
      t.pie(caso.estado === 'resuelto'),
    ),
    'camila',
  );
}
