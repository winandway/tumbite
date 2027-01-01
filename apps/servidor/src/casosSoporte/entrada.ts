import type { Env } from '../env';
import { correoCanonico } from '@tumbite/compartido';
import { baseDeLosCasos } from '../basesDelPais';
import { type AdjuntoQueEntra, guardarCapturas, imagenesDe } from './adjuntos';
import {
  abrirCaso,
  casoVivoDe,
  entradaDeGerente,
  esperarCiudad,
  faltaLaCiudad,
  ponerCiudad,
} from './casos';
import {
  type PersonaSoporte,
  contactoDe,
  personaPorId,
  cargosPorCiudad,
  ciudadNombrada,
  esCorreoSinConfirmar,
  gerenciaVigente,
  gerenciasVigentesPorCorreo,
} from './codigos';
import { type CasoPublico, casoPublico, casoPublicoPorHilo, casoPublicoPorNumero } from './publico';
import { type QuienPregunta, contestarEnCaso } from './respuestas';

/**
 * C-CASOS-SOPORTE-CORREO (25 dic 2026, Richard) — todos los países. Una respuesta por correo cae en su
 * caso sin que la persona escriba el número. Dos vías, de más segura a menos:
 *   1. la dirección de respuesta del caso («support+s…»), que no se puede adivinar;
 *   2. el número en el asunto («[C-214]»), solo si quien escribe es la persona del caso y el correo
 *      llegó autenticado.
 * Lo que no es de un caso sigue su camino a Camila. Camila contesta en el mismo hilo, con la capa
 * pública.
 *
 * C-CASOS-SOPORTE-FRENO (revisiones del dueño del módulo de Camila, 25 dic 2026): esta entrada corre
 * antes de los topes por persona de Camila, así que lleva los suyos, por caso:
 *   - quien NO es la persona del caso (otra dirección, o un correo sin autenticar) solo deja su texto
 *     anotado, con su dirección en una columna aparte (el texto no la puede tapar): no mueve el caso,
 *     no lo reabre, no abre uno nuevo y no recibe respuesta; tres al día. Ese correo se desvía SIEMPRE
 *     al buzón del equipo: puede ser la propia gerencia escribiendo desde otro correo suyo;
 *   - la persona del caso: diez correos por hora y treinta al día por caso; pasado eso el correo se
 *     desvía al buzón del equipo (no se pierde y no se contesta);
 *   - Camila contesta como mucho tres veces en diez minutos en un caso: lo demás se anota en silencio
 *     (un contestador automático no arma un ida y vuelta);
 *   - si una captura o un archivo del correo no quedó guardado, Camila lo dice y el correo se desvía
 *     además al buzón del equipo, que lo recibe completo.
 * Los topes se leen y después se escribe: dos entregas a la vez pueden pasarse por una. Es un freno de
 * gasto, no un candado de dinero.
 */
export const ENTRADAS_POR_CASO_HORA = 10;
export const ENTRADAS_POR_CASO_DIA = 30;
export const AJENAS_POR_CASO_DIA = 3;
export const RESPUESTAS_POR_CASO_10_MIN = 3;
/** Los casos que una gerencia puede abrir por correo en un día; pasado eso lo ve una persona. */
export const CASOS_POR_CORREO_DIA = 5;
/** Lo que cabe del texto del correo: deja sitio para los avisos que se le agregan al final. */
const MAXIMO_TEXTO = 2400;

export const quienPregunta = (persona: PersonaSoporte): QuienPregunta => ({
  persona,
  zonas: [persona.zona_id],
  ...(persona.cargo === 'fleet_partner' ? { socioId: persona.ref_id } : {}),
});

/** El número de caso entre corchetes, esté donde esté en el asunto: «RE: [EXTERNO] [C-214] …». */
export function numeroEnAsunto(asunto: string): number | null {
  for (const m of asunto.slice(0, 400).matchAll(/\[\s*C\s?-?\s?(\d{1,7})\s*\]/gi)) {
    const n = Number(m[1]);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return null;
}

const ES_AUTOMATICO =
  /^\s*(auto(matic)?[\s:-]|respuesta autom|out of office|fuera de (la )?oficina|undeliverable|delivery status)/i;

/**
 * Una gerencia escribe al correo de soporte sin hablar de un caso que ya exista: eso abre su caso
 * (Richard, 25 dic 2026: «el Gerente también abre casos por su cuenta»). Solo si el correo llegó
 * autenticado y sale del correo de la CUENTA de una gerencia vigente (no del que ella guardó para
 * recibir sus casos, que nadie confirmó). El correo «Recibimos tu
 * caso», con su número, es la respuesta. Quien no es gerencia sigue su camino a Camila.
 */
async function abrirPorCorreo(
  env: Env,
  db: D1Database,
  d: Parameters<typeof recibirCorreoDeCaso>[2],
): Promise<CorreoDeCaso> {
  if (!d.autenticado || !d.de.trim() || ES_AUTOMATICO.test(d.asunto)) return 'no';
  const suyas = await gerenciasVigentesPorCorreo(db, d.de);
  if (!suyas[0]) return 'no';
  const { imagenes, otros } = imagenesDe(d.adjuntos);
  const noLlegaron = otros + Math.max(0, Math.trunc(d.adjuntosOmitidos ?? 0));
  // El mismo correo entregado dos veces no abre dos casos, y se responde lo mismo que la primera vez:
  // si un adjunto no quedó guardado, lo ve el equipo.
  const ya = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM casos_soporte_adjuntos a WHERE a.nota_id = n.id) AS guardadas
         FROM casos_soporte_publico n WHERE n.message_id = ?`,
    )
    .bind(d.messageId)
    .first<{ guardadas: number }>();
  if (ya) return noLlegaron > 0 || Number(ya.guardadas) < imagenes.length ? 'desviar' : 'atendido';
  const cuerpo = d.texto.trim().slice(0, MAXIMO_TEXTO);
  // Sin los «Re:» y «Fwd:» del principio, uno por uno.
  let asunto = d.asunto.replace(/\s+/g, ' ').trim();
  for (let k = 0; k < 6 && /^(re|rv|fw|fwd):/i.test(asunto); k++)
    asunto = asunto.replace(/^(re|rv|fw|fwd):\s*/i, '');
  const resumen = (asunto.length >= 8 ? asunto : cuerpo.replace(/\s+/g, ' ')).slice(0, 140);
  // Un correo casi vacío no es un caso: lo ve una persona del equipo. Lo mismo pasado el tope del día.
  if (resumen.length < 8 || cuerpo.length < 12) return 'desviar';
  // C-CASOS-SOPORTE-VARIAS-CIUDADES (30 dic 2026, fase 0 aprobada por Richard): con una sola ciudad, esa;
  // con varias, la que nombre el correo; y si no nombra ninguna, el caso se abre igual y se le pregunta.
  const opciones = await cargosPorCiudad(db, suyas);
  const elegida =
    opciones.length === 1 ? opciones[0] : ciudadNombrada(`${asunto} ${cuerpo}`, opciones);
  const persona = (elegida ?? opciones[0])?.persona ?? suyas[0];
  const ciudades = elegida ? [] : opciones.map((o) => o.ciudad);
  const hoy = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM casos_soporte
        WHERE persona_id IN (SELECT value FROM json_each(?)) AND creado_en > datetime('now', '-1 day')`,
    )
    .bind(JSON.stringify([...suyas, ...opciones.map((o) => o.persona)].map((p) => p.id)))
    .first<{ n: number }>();
  if (Number(hoy?.n ?? 0) >= CASOS_POR_CORREO_DIA) return 'desviar';
  const nuevo = await abrirCaso(env, db, {
    persona,
    resumen,
    quien: 'sistema',
    textoOriginal: cuerpo,
    paso: {
      ...(ciudades.length
        ? {
            teToca:
              persona.idioma === 'en'
                ? `Tell us which city this is about: ${ciudades.join(', ')}. Reply to this email with the name.`
                : `Dinos de qué ciudad es: ${ciudades.join(', ')}. Responde a este correo con el nombre.`,
          }
        : {}),
      falta:
        persona.idioma === 'en'
          ? 'The team will review it and write to you with the next step.'
          : 'El equipo lo revisa y te escribe con el siguiente paso.',
    },
    interna: 'Lo abrió la gerencia escribiendo al correo de soporte.',
  });
  const caso = nuevo.caso;
  // Lo que escribió queda en el caso con sus palabras, y sus capturas debajo.
  const nota = await entradaDeGerente(env, db, caso, { texto: cuerpo, messageId: d.messageId });
  if (ciudades.length) await esperarCiudad(db, caso.id, ciudades);
  const guardadas =
    nota.hecho !== 'repetido' && imagenes.length
      ? await guardarCapturas(env, db, caso.id, nota.notaId, imagenes)
      : 0;
  return guardadas < imagenes.length || noLlegaron > 0 ? 'desviar' : 'atendido';
}

/**
 * C-CASOS-SOPORTE-VARIAS-CIUDADES: si ese caso espera saber su ciudad y lo que escribió la persona nombra
 * una de las suyas, pasa a ella. Igual por correo que desde «Mis casos».
 */
export async function conSuCiudad(
  db: D1Database,
  caso: CasoPublico,
  persona: PersonaSoporte,
  escrito: string,
) {
  if (await faltaLaCiudad(db, caso.id)) {
    const dicha = ciudadNombrada(escrito, await cargosPorCiudad(db, [persona]));
    if (dicha) {
      await ponerCiudad(db, caso.id, dicha.persona);
      return { quien: dicha.persona, suCaso: (await casoPublico(db, caso.id)) ?? caso };
    }
  }
  return { quien: persona, suCaso: caso };
}

/**
 * `no`: no es de un caso (sigue a Camila). `atendido`: cayó en su caso. `desviar`: cayó en su caso (o
 * pasó su tope) y además tiene que verlo una persona: el Worker lo manda al buzón del equipo.
 */
export type CorreoDeCaso = 'no' | 'atendido' | 'desviar';

export async function recibirCorreoDeCaso(
  env: Env,
  dada: D1Database,
  d: {
    de: string;
    para?: string;
    asunto: string;
    texto: string;
    messageId: string;
    autenticado: boolean;
    adjuntos?: AdjuntoQueEntra[];
    /** Los adjuntos que el Worker de correo no reenvió (un PDF, una tercera imagen). */
    adjuntosOmitidos?: number;
  },
): Promise<CorreoDeCaso> {
  // El correo se atiende en la base de quien escribe; sus casos están en la central.
  const db = await baseDeLosCasos(dada);
  const marca = /\+s([0-9a-f]{20})@/i.exec(d.para ?? '');
  const porHilo = marca?.[1] ? await casoPublicoPorHilo(db, marca[1].toLowerCase()) : null;
  const numero = porHilo ? null : numeroEnAsunto(d.asunto);
  const hallado = porHilo ?? (numero ? await casoPublicoPorNumero(db, numero) : null);
  if (!hallado) return abrirPorCorreo(env, db, d);
  const persona = await personaPorId(db, hallado.persona_id);
  if (!persona) return 'no';
  const contacto = await contactoDe(db, persona);
  // Es la persona del caso solo si escribe desde su correo Y el correo llegó autenticado.
  // Y solo mientras su cargo siga vigente: quien dejó de ser gerencia (o el Gerente de Operaciones de
  // un Gerente que ya no está) todavía deja su nota en el caso, pero Camila no le contesta ni le
  // consulta cuentas, no se reabre ni se abre otro caso, y lo ve una persona del equipo.
  const escribeElla =
    d.autenticado &&
    Boolean(contacto.correo) &&
    correoCanonico(contacto.correo ?? '') === correoCanonico(d.de);
  const sinCargo = escribeElla && !(await gerenciaVigente(db, persona));
  // Tampoco con el correo de su cuenta sin confirmar: con eso nunca se abre ni se reabre nada solo.
  const sinConfirmar =
    escribeElla && !sinCargo && (await esCorreoSinConfirmar(db, contacto.usuarioId, d.de));
  const esLaPersona = escribeElla && !sinCargo && !sinConfirmar;
  // Por el asunto solo entra la propia persona: el número se puede leer o copiar.
  if (!porHilo && !esLaPersona) return 'no';
  // Un correo que ya entró (el proveedor reintenta una entrega) no se anota ni se contesta otra vez.
  const { imagenes, otros } = imagenesDe(d.adjuntos);
  const noLlegaron = otros + Math.max(0, Math.trunc(d.adjuntosOmitidos ?? 0));
  // Un correo que ya entró (el proveedor reintenta una entrega) no se anota ni se contesta otra vez,
  // pero se responde lo mismo que la primera vez: si había que desviarlo al equipo, se desvía.
  const ya = await db
    .prepare(
      `SELECT n.desde_otra,
              (SELECT COUNT(*) FROM casos_soporte_adjuntos a WHERE a.nota_id = n.id) AS guardadas
         FROM casos_soporte_publico n WHERE n.message_id = ?`,
    )
    .bind(d.messageId)
    .first<{ desde_otra: string; guardadas: number }>();
  if (ya)
    return ya.desde_otra || noLlegaron > 0 || Number(ya.guardadas) < imagenes.length
      ? 'desviar'
      : 'atendido';
  const caso = await casoVivoDe(db, hallado);
  const cuenta = await db
    .prepare(
      `SELECT COALESCE(SUM(autor = 'gerente' AND message_id IS NOT NULL AND desde_otra = ''), 0) AS dia,
              COALESCE(SUM(autor = 'gerente' AND message_id IS NOT NULL AND desde_otra = '' AND creado_en > datetime('now', '-1 hour')), 0) AS hora,
              COALESCE(SUM(autor = 'gerente' AND desde_otra <> ''), 0) AS ajenas,
              COALESCE(SUM(autor = 'camila' AND creado_en > datetime('now', '-10 minutes')), 0) AS respuestas
         FROM casos_soporte_publico WHERE caso_id = ? AND creado_en > datetime('now', '-1 day')`,
    )
    .bind(caso.id)
    .first<{ dia: number; hora: number; ajenas: number; respuestas: number }>();
  // Cada quien gasta su propio tope: tres notas ajenas no le quitan sitio a la persona del caso.
  if (
    esLaPersona
      ? Number(cuenta?.hora ?? 0) >= ENTRADAS_POR_CASO_HORA ||
        Number(cuenta?.dia ?? 0) >= ENTRADAS_POR_CASO_DIA
      : Number(cuenta?.ajenas ?? 0) >= AJENAS_POR_CASO_DIA
  )
    return 'desviar';
  // El texto se recorta ANTES de sumarle el aviso: un correo largo no se lo puede llevar.
  const cuerpo = d.texto.trim().slice(0, MAXIMO_TEXTO);
  const adjuntos = imagenes.length + noLlegaron;
  const texto = adjuntos
    ? `${cuerpo}\n\n(${adjuntos === 1 ? 'Traía un archivo adjunto.' : `Traía ${adjuntos} archivos adjuntos.`})`
    : cuerpo;
  // La respuesta sale siempre al correo de la persona del caso, nunca a quien escribió desde otro lado.
  const { quien, suCaso } = esLaPersona
    ? await conSuCiudad(db, caso, persona, cuerpo)
    : { quien: persona, suCaso: caso };
  const r = await contestarEnCaso(env, db, quienPregunta(quien), suCaso, {
    texto,
    messageId: d.messageId,
    porCorreo: true,
    ...(esLaPersona
      ? {}
      : {
          desdeOtra: sinCargo
            ? `${d.de.trim().slice(0, 120)} (su cargo ya no está vigente)`
            : sinConfirmar
              ? `${d.de.trim().slice(0, 120)} (el correo de su cuenta está sin confirmar)`
              : d.de.trim().slice(0, 160) || 'sin dirección',
        }),
    ...(Number(cuenta?.respuestas ?? 0) >= RESPUESTAS_POR_CASO_10_MIN ? { responder: false } : {}),
    alAnotar: async (casoId, notaId) => {
      const guardadas = imagenes.length
        ? await guardarCapturas(env, db, casoId, notaId, imagenes)
        : 0;
      return { guardadas, perdidas: imagenes.length - guardadas + noLlegaron };
    },
  });
  // Lo ve una persona del equipo cuando no escribió quien pidió el caso o cuando un adjunto no quedó.
  return !esLaPersona || (r.capturas?.perdidas ?? 0) > 0 ? 'desviar' : 'atendido';
}
