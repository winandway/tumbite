import type { Env } from '../env';
import { contarUso, solucionIgual } from './aprendizaje';
import { type AlcanceCasos, buscarCasos } from './buscador';
import { abrirCaso, anotarRespuestaDeCamila, entradaDeGerente } from './casos';
import { type PersonaSoporte, contactoDe } from './codigos';
import {
  type Afectado,
  type Alcance,
  type Idioma,
  afectadoEnAlcance,
  buscarAfectados,
  consultar,
  temasDeLaPregunta,
} from './consultas';
import { ESTADO_EN_PALABRAS, enlacePanel, responderEnElCaso } from './correos';
import { type Cuando, horaDe } from './hora';
import {
  type CasoPublico,
  type NotaPublica,
  notasPublicas,
  numeroDeCaso,
  ultimaDelEquipo,
} from './publico';

/**
 * C-CASOS-SOPORTE-CAMILA (25 dic 2026, Richard) — todos los países. Lo que Camila le contesta a una
 * gerencia sobre sus casos: en qué punto va, qué falta y qué le toca; y, si pregunta por un conductor,
 * un cliente o un comercio de su zona, lo que se ve por dentro de esa cuenta.
 * - Solo usa la capa pública del caso (lee por `publico.ts`).
 * - Solo consulta cuentas de las ciudades de quien pregunta.
 * - Lo que no resuelve lo pasa al equipo con la ficha ya armada: abre el caso con lo que encontró.
 * Las respuestas se arman con los datos, sin modelo: no gastan del tope diario y no pueden inventar.
 * Firma «Camila, del equipo de soporte» y nunca se presenta como asistente (C-CAMILA-SIN-AVISO).
 */
const FIRMA: Record<Idioma, string> = {
  es: 'Camila Campos, del equipo de soporte de Divoox',
  en: 'Camila Campos, Divoox Support Team',
};

const dice = (i: Idioma) => (es: string, en: string) => (i === 'en' ? en : es);

const lineaDeCaso = (c: CasoPublico, i: Idioma) =>
  // eslint-disable-next-line security/detect-object-injection -- idioma y estado son uniones cerradas
  `${numeroDeCaso(c.numero)} · ${ESTADO_EN_PALABRAS[i][c.estado]} · ${c.resumen}${c.afectado_nombre ? ` (${c.afectado_nombre})` : ''}`;

/** El punto en que va un caso, con las partes de la última nota del equipo. */
export function puntoDelCaso(c: CasoPublico, notas: NotaPublica[], i: Idioma, cuando: Cuando) {
  const d = dice(i);
  const n = ultimaDelEquipo(notas);
  const parte = (es: string, en: string, v: string | undefined) =>
    v?.trim() ? [`${d(es, en)}: ${v.trim()}`] : [];
  return [
    d(
      `Tu caso ${numeroDeCaso(c.numero)} está: ${ESTADO_EN_PALABRAS.es[c.estado]} (último movimiento: ${cuando(c.movido_en)}).`,
      `Your case ${numeroDeCaso(c.numero)} is: ${ESTADO_EN_PALABRAS.en[c.estado]} (last update: ${cuando(c.movido_en)}).`,
    ),
    `${d('Caso', 'Case')}: ${c.resumen}${c.afectado_nombre ? ` · ${c.afectado_nombre}` : ''}`,
    ...parte('Lo que entendimos', 'What we understood', n?.entendimos),
    ...parte('Lo que hicimos', 'What we did', n?.hicimos),
    ...parte('Lo que falta', 'What is left', n?.falta),
    ...parte('Lo que te toca a ti', 'What you need to do', n?.te_toca),
  ].join('\n');
}

export type QuienPregunta = {
  persona: PersonaSoporte;
  /** Las ciudades de quien pregunta. */
  zonas: string[];
  /** Solo para el Fleet Partner: su flota. */
  socioId?: string | null;
};

export function alcanceDe(
  q: QuienPregunta,
  pais: string,
): { casos: AlcanceCasos; cuentas: Alcance } {
  const cuentas: Alcance = { zonas: q.zonas, ...(q.socioId ? { socioId: q.socioId } : {}) };
  return {
    cuentas,
    casos: {
      zonas: q.zonas,
      // El Gerente de Zona ve los casos de su ciudad; los demás, los que pidieron ellos.
      ...(q.persona.cargo === 'gerente_zona' ? {} : { soloPersonaId: q.persona.id }),
      pais,
      afectados: cuentas,
    },
  };
}

const fichaEnPanel = (env: Pick<Env, 'SITIO_URL'>, i: Idioma) =>
  dice(i)(
    `Las fotos y los documentos completos se ven en su ficha de tu panel: ${enlacePanel(env, i)}`,
    `Photos and full documents are in their profile in your panel: ${enlacePanel(env, i)}`,
  );

async function hechosDe(db: D1Database, p: Afectado, pregunta: string, i: Idioma) {
  const hechos = await consultar(db, p, temasDeLaPregunta(pregunta), i);
  return hechos.map((h) => `${h.titulo}\n${h.lineas.map((l) => `- ${l}`).join('\n')}`).join('\n\n');
}

export type Respuesta = {
  texto: string;
  /** Qué resolvió: el punto de un caso, una lista, una consulta, una solución aprendida o un caso nuevo. */
  via: 'caso' | 'lista' | 'consulta' | 'solucion' | 'caso_nuevo' | 'nada';
  caso?: CasoPublico;
  /** La nota donde quedó lo que escribió la persona. */
  notaId?: string;
  /** Las capturas del correo: cuántas quedaron guardadas en esa nota y cuántas no. */
  capturas?: { guardadas: number; perdidas: number };
};

const armar = (i: Idioma, nombre: string, partes: string[]) =>
  [
    dice(i)(
      nombre ? `Hola, ${nombre.split(/\s+/)[0]}:` : 'Hola:',
      nombre ? `Hi ${nombre.split(/\s+/)[0]},` : 'Hi,',
    ),
    ...partes.filter(Boolean),
    // eslint-disable-next-line security/detect-object-injection -- idioma es una unión cerrada (es | en)
    FIRMA[i],
  ].join('\n\n');

/** «abre un caso», «open a case»: la gerencia pide que lo vea el equipo. */
const PIDE_CASO = /\b(abr[ea]n? (un |el )?caso|open (a |the )?case)\b/i;
const PREGUNTA =
  /\?|¿|\b(como va|en que (va|punto|quedo)|que paso|estado|status|novedad|update|sabes|pueden|por ?que|cuando|how|what|why|when|any news)\b/;
const esPregunta = (t: string) =>
  PREGUNTA.test(
    t
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, ''),
  );

/**
 * La respuesta de Camila a lo que escribió quien pidió un caso, DENTRO de ese caso (respondió el
 * correo o escribió en «Mis casos»). Anota lo que escribió, contesta el punto real y, si pregunta por
 * el afectado, lo que se ve por dentro.
 */
export async function contestarEnCaso(
  env: Env,
  db: D1Database,
  q: QuienPregunta,
  caso: CasoPublico,
  d: {
    texto: string;
    messageId?: string | null;
    porCorreo: boolean;
    /** Quien escribe no es la persona del caso: solo se anota, sin mover el caso ni contestar. */
    desdeOtra?: string;
    /** Lo escribió desde una página abierta dentro de una app. */
    enLaApp?: boolean;
    /** `false`: se anota pero Camila no contesta (freno de respuestas seguidas). */
    responder?: boolean;
    /**
     * Guarda las capturas del correo en la nota recién anotada, ANTES de armar la respuesta: Camila
     * solo dice «quedó guardada» de lo que de verdad quedó. Devuelve cuántas quedaron y cuántas no.
     */
    alAnotar?: (casoId: string, notaId: string) => Promise<{ guardadas: number; perdidas: number }>;
  },
): Promise<Respuesta> {
  const i = q.persona.idioma;
  const di = dice(i);
  const entrada = await entradaDeGerente(env, db, caso, {
    texto: d.texto,
    messageId: d.messageId ?? null,
    ...(d.desdeOtra ? { desdeOtra: d.desdeOtra } : {}),
    ...(d.enLaApp ? { enLaApp: true } : {}),
  });
  if (entrada.hecho === 'repetido') return { texto: '', via: 'nada', caso };
  const capturas = d.alAnotar
    ? await d.alAnotar(entrada.caso.id, entrada.notaId)
    : { guardadas: 0, perdidas: 0 };
  if (d.desdeOtra || d.responder === false)
    return { texto: '', via: 'nada', caso: entrada.caso, notaId: entrada.notaId, capturas };
  const actual = entrada.caso;
  const contacto = await contactoDe(db, q.persona);
  const notas = await notasPublicas(db, actual.id);
  const partes: string[] = [];
  if (entrada.hecho === 'nuevo')
    partes.push(
      di(
        `El caso ${numeroDeCaso(entrada.origen.numero)} ya estaba cerrado, así que abrimos uno nuevo para esto: ${numeroDeCaso(actual.numero)}. El equipo lo retoma desde ahí.`,
        `Case ${numeroDeCaso(entrada.origen.numero)} was already closed, so we opened a new one for this: ${numeroDeCaso(actual.numero)}. The team picks it up from there.`,
      ),
    );
  else if (entrada.reabierto)
    partes.push(
      di(
        `Reabrimos tu caso ${numeroDeCaso(actual.numero)} con lo que nos escribiste. El equipo lo retoma.`,
        `We reopened your case ${numeroDeCaso(actual.numero)} with what you wrote. The team is picking it up.`,
      ),
    );
  else if (caso.estado === 'esperando_gerente')
    partes.push(
      di(
        `Gracias. Anotamos tu respuesta en el caso ${numeroDeCaso(actual.numero)} y el equipo sigue con él.`,
        `Thank you. We added your reply to case ${numeroDeCaso(actual.numero)} and the team is moving on with it.`,
      ),
    );
  else
    partes.push(
      di(
        `Anotamos lo que nos escribiste en el caso ${numeroDeCaso(actual.numero)}.`,
        `We added what you wrote to case ${numeroDeCaso(actual.numero)}.`,
      ),
    );
  if (capturas.guardadas)
    partes.push(
      capturas.guardadas === 1
        ? di(
            'Recibimos tu captura y quedó guardada en el caso.',
            'We got your screenshot and saved it in the case.',
          )
        : di(
            `Recibimos tus ${capturas.guardadas} capturas y quedaron guardadas en el caso.`,
            `We got your ${capturas.guardadas} screenshots and saved them in the case.`,
          ),
    );
  if (capturas.perdidas)
    partes.push(
      di(
        'Uno de los archivos que mandaste no quedó guardado en el caso. El equipo recibió tu correo completo y lo revisa. Si es una captura, la próxima vez mándala como imagen (JPG o PNG), de a dos por correo.',
        'One of the files you sent was not saved in the case. The team got your full email and will review it. If it is a screenshot, next time send it as an image (JPG or PNG), up to two per email.',
      ),
    );
  partes.push(puntoDelCaso(actual, notas, i, await horaDe(db, actual.zona_id, i)));
  // Si pregunta, y el caso tiene una cuenta afectada de su zona, lo que se ve por dentro hoy.
  if (esPregunta(d.texto) && actual.afectado_id) {
    const cuentas = alcanceDe(q, actual.pais).cuentas;
    const afectado = await afectadoEnAlcance(db, actual.afectado_id, cuentas);
    if (afectado) {
      const hechos = await hechosDe(db, afectado, `${actual.tipo} ${d.texto}`, i);
      if (hechos)
        partes.push(
          `${di(`Lo que vemos hoy en la cuenta de ${afectado.nombre}:`, `What we see today on ${afectado.nombre}'s account:`)}\n\n${hechos}`,
          fichaEnPanel(env, i),
        );
    }
  }
  const texto = armar(i, contacto.nombre, partes);
  await anotarRespuestaDeCamila(db, actual.id, texto);
  if (d.porCorreo) await responderEnElCaso(env, db, actual, texto);
  return { texto, via: 'caso', caso: actual, notaId: entrada.notaId, capturas };
}

/**
 * La respuesta a una pregunta suelta de una gerencia («¿cómo va lo de Carlos?», «VAL-2», «por qué Luis
 * no recibe viajes»). Busca por las cinco puertas; si no hay caso, consulta la cuenta; si encaja con
 * algo ya resuelto, lo contesta con los datos reales; y si no lo resuelve, abre el caso para el equipo
 * con la ficha armada.
 */
export async function contestarPregunta(
  env: Env,
  db: D1Database,
  q: QuienPregunta,
  pregunta: string,
  o: { abrirSiNoResuelve: boolean; enLaApp?: boolean } = { abrirSiNoResuelve: true },
): Promise<Respuesta> {
  const i = q.persona.idioma;
  const di = dice(i);
  const texto = pregunta.replace(/\s+/g, ' ').trim().slice(0, 600);
  const contacto = await contactoDe(db, q.persona);
  const { casos: alcanceCasos, cuentas } = alcanceDe(q, contacto.pais);
  const pideCaso = PIDE_CASO.test(texto);
  const hallazgo = pideCaso
    ? { puerta: 'nada' as const, casos: [], soluciones: [] }
    : await buscarCasos(db, texto, alcanceCasos);
  if (hallazgo.casos.length === 1 && hallazgo.casos[0]) {
    const caso = hallazgo.casos[0];
    const notas = await notasPublicas(db, caso.id);
    const punto = puntoDelCaso(caso, notas, i, await horaDe(db, caso.zona_id, i));
    return { texto: armar(i, contacto.nombre, [punto]), via: 'caso', caso };
  }
  if (hallazgo.casos.length > 1)
    return {
      texto: armar(i, contacto.nombre, [
        di('Estos son los casos que encontré:', 'These are the cases I found:'),
        hallazgo.casos.map((c) => `- ${lineaDeCaso(c, i)}`).join('\n'),
        di(
          'Dime el número del que quieres ver y te cuento en qué punto va.',
          'Tell me the number of the one you want and I will tell you where it stands.',
        ),
      ]),
      via: 'lista',
    };
  // Sin caso: ¿pregunta por una cuenta de su zona?
  const encontrados = await buscarAfectados(db, texto, cuentas);
  const afectado = encontrados.length === 1 ? encontrados[0] : null;
  const igual = pideCaso ? null : await solucionIgual(db, texto, contacto.pais);
  if (afectado && !pideCaso) {
    const hechos = await hechosDe(db, afectado, texto, i);
    if (igual) await contarUso(db, igual.id);
    return {
      texto: armar(i, contacto.nombre, [
        `${di(`Esto es lo que vemos hoy en la cuenta de ${afectado.nombre}:`, `This is what we see today on ${afectado.nombre}'s account:`)}\n\n${hechos}`,
        igual
          ? `${di('Esto ya lo resolvimos antes. Qué hacer:', 'We have solved this before. What to do:')}\n${igual.solucion}`
          : '',
        fichaEnPanel(env, i),
        di(
          'Si con esto no se resuelve, respóndeme «abre un caso» y lo paso al equipo con todo lo anterior.',
          'If this does not solve it, reply “open a case” and I will pass it to the team with all of the above.',
        ),
      ]),
      via: igual ? 'solucion' : 'consulta',
    };
  }
  if (encontrados.length > 1 && !pideCaso)
    return {
      texto: armar(i, contacto.nombre, [
        di(
          'Encontré varias cuentas con ese dato en tu zona:',
          'I found several accounts matching that in your zone:',
        ),
        encontrados.map((c) => `- ${c.nombre} (${c.tipo})`).join('\n'),
        di(
          'Dime el nombre completo, el celular o los últimos números de la cédula y te digo qué pasa con esa cuenta.',
          'Give me the full name, the phone, or the last digits of the ID and I will tell you what is going on with that account.',
        ),
      ]),
      via: 'lista',
    };
  if (igual) {
    await contarUso(db, igual.id);
    return {
      texto: armar(i, contacto.nombre, [
        `${di('Esto ya lo resolvimos antes. Qué hacer:', 'We have solved this before. What to do:')}\n${igual.solucion}`,
        di(
          'Si es por una persona en particular, dime su nombre, su celular o los últimos números de su cédula y reviso su cuenta.',
          'If this is about a specific person, give me their name, phone, or the last digits of their ID and I will check the account.',
        ),
      ]),
      via: 'solucion',
    };
  }
  if (hallazgo.soluciones.length)
    return {
      texto: armar(i, contacto.nombre, [
        di('Lo más parecido que ya resolvimos:', 'The closest things we have already solved:'),
        hallazgo.soluciones.map((s) => `- ${s.problema}\n  ${s.solucion}`).join('\n'),
        di(
          'Si no es ninguno de estos, respóndeme «abre un caso» con lo que pasa y lo paso al equipo.',
          'If it is none of these, reply “open a case” with what is happening and I will pass it to the team.',
        ),
      ]),
      via: 'solucion',
    };
  if ((!o.abrirSiNoResuelve && !pideCaso) || texto.length < 12)
    return {
      texto: armar(i, contacto.nombre, [
        di(
          'No encontré un caso ni una cuenta de tu zona con eso. Dime el número del caso, o el nombre, el celular o los últimos números de la cédula de la persona.',
          'I could not find a case or an account in your zone with that. Give me the case number, or the person’s name, phone, or the last digits of their ID.',
        ),
      ]),
      via: 'nada',
    };
  // No se resolvió: va al equipo con la ficha armada.
  const nuevo = await abrirCaso(env, db, {
    persona: q.persona,
    resumen:
      texto
        .replace(PIDE_CASO, '')
        .replace(/^[\s:,.-]+/, '')
        .slice(0, 140) || texto.slice(0, 140),
    ...(afectado
      ? { afectado: { tipo: afectado.tipo, id: afectado.id, nombre: afectado.nombre } }
      : {}),
    quien: 'camila:casos',
    enLaApp: Boolean(o.enLaApp),
    paso: {
      entendimos: texto,
      falta: di(
        'El equipo lo revisa y te escribe con el siguiente paso.',
        'The team will review it and write to you with the next step.',
      ),
    },
    interna: [
      pideCaso
        ? 'Lo abrió Camila porque la gerencia lo pidió.'
        : 'Lo abrió Camila: la pregunta no encajó con ningún caso, cuenta ni solución aprendida.',
      `Pregunta: ${texto}`,
      `Zonas de quien pregunta: ${q.zonas.join(', ')}`,
      afectado
        ? `Cuenta afectada: ${afectado.id} (${afectado.tipo})\n${await hechosDe(db, afectado, texto, 'es')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n'),
  });
  return {
    texto: armar(i, contacto.nombre, [
      di(
        `Esto lo tiene que ver el equipo. Ya abrí tu caso: ${numeroDeCaso(nuevo.caso.numero)}. Te va a llegar un correo en cada avance, y aquí mismo puedes preguntarme cómo va.`,
        `The team needs to look at this. I opened your case: ${numeroDeCaso(nuevo.caso.numero)}. You will get an email at every step, and you can ask me here how it is going.`,
      ),
    ]),
    via: 'caso_nuevo',
    caso: nuevo.caso,
  };
}
