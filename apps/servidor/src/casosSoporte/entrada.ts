import type { Env } from '../env';
import { correoCanonico } from '@tumbite/compartido';
import { type AdjuntoQueEntra, guardarCapturas, imagenesDe } from './adjuntos';
import { casoVivoDe } from './casos';
import { type PersonaSoporte, contactoDe, personaPorId } from './codigos';
import { casoPublicoPorHilo, casoPublicoPorNumero } from './publico';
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
 * C-CASOS-SOPORTE-FRENO (revisión del dueño del módulo de Camila, 25 dic 2026): esta entrada corre
 * antes de los topes por persona de Camila, así que lleva los suyos, por caso:
 *   - quien NO es la persona del caso (otra dirección, o un correo sin autenticar) solo deja su texto
 *     anotado: no mueve el caso, no lo reabre, no abre uno nuevo y no recibe respuesta; tres al día;
 *   - la persona del caso: diez correos por hora y treinta al día por caso; pasado eso el correo se
 *     desvía al buzón del equipo (no se pierde y no se contesta);
 *   - Camila contesta como mucho tres veces en diez minutos en un caso: lo demás se anota en silencio
 *     (un contestador automático no arma un ida y vuelta).
 */
export const ENTRADAS_POR_CASO_HORA = 10;
export const ENTRADAS_POR_CASO_DIA = 30;
export const AJENAS_POR_CASO_DIA = 3;
export const RESPUESTAS_POR_CASO_10_MIN = 3;
const MARCA_AJENA = '(Escribió desde otra dirección:';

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

/** `no`: no es de un caso (sigue a Camila). `frenado`: es de un caso pero pasó su tope (va al equipo). */
export type CorreoDeCaso = 'no' | 'atendido' | 'frenado';

export async function recibirCorreoDeCaso(
  env: Env,
  db: D1Database,
  d: {
    de: string;
    para?: string;
    asunto: string;
    texto: string;
    messageId: string;
    autenticado: boolean;
    adjuntos?: AdjuntoQueEntra[];
  },
): Promise<CorreoDeCaso> {
  const marca = /\+s([0-9a-f]{20})@/i.exec(d.para ?? '');
  const porHilo = marca?.[1] ? await casoPublicoPorHilo(db, marca[1].toLowerCase()) : null;
  const numero = porHilo ? null : numeroEnAsunto(d.asunto);
  const hallado = porHilo ?? (numero ? await casoPublicoPorNumero(db, numero) : null);
  if (!hallado) return 'no';
  const persona = await personaPorId(db, hallado.persona_id);
  if (!persona) return 'no';
  const contacto = await contactoDe(db, persona);
  // Es la persona del caso solo si escribe desde su correo Y el correo llegó autenticado.
  const esLaPersona =
    d.autenticado &&
    Boolean(contacto.correo) &&
    correoCanonico(contacto.correo ?? '') === correoCanonico(d.de);
  // Por el asunto solo entra la propia persona: el número se puede leer o copiar.
  if (!porHilo && !esLaPersona) return 'no';
  // Un correo que ya entró (el proveedor reintenta una entrega) no se anota ni se contesta otra vez.
  const ya = await db
    .prepare('SELECT 1 AS si FROM casos_soporte_publico WHERE message_id = ?')
    .bind(d.messageId)
    .first<{ si: number }>();
  if (ya) return 'atendido';
  const caso = await casoVivoDe(db, hallado);
  const cuenta = await db
    .prepare(
      `SELECT COALESCE(SUM(autor = 'gerente' AND message_id IS NOT NULL), 0) AS dia,
              COALESCE(SUM(autor = 'gerente' AND message_id IS NOT NULL AND creado_en > datetime('now', '-1 hour')), 0) AS hora,
              COALESCE(SUM(autor = 'gerente' AND message_id IS NOT NULL AND instr(texto, ?2) > 0), 0) AS ajenas,
              COALESCE(SUM(autor = 'camila' AND creado_en > datetime('now', '-10 minutes')), 0) AS respuestas
         FROM casos_soporte_publico WHERE caso_id = ?1 AND creado_en > datetime('now', '-1 day')`,
    )
    .bind(caso.id, MARCA_AJENA)
    .first<{ dia: number; hora: number; ajenas: number; respuestas: number }>();
  if (
    Number(cuenta?.hora ?? 0) >= ENTRADAS_POR_CASO_HORA ||
    Number(cuenta?.dia ?? 0) >= ENTRADAS_POR_CASO_DIA ||
    (!esLaPersona && Number(cuenta?.ajenas ?? 0) >= AJENAS_POR_CASO_DIA)
  )
    return 'frenado';
  const { imagenes, otros } = imagenesDe(d.adjuntos);
  const capturas = env.BUCKET ? imagenes : [];
  const sinGuardar = otros + (imagenes.length - capturas.length);
  const aviso = [
    capturas.length
      ? `(Con ${capturas.length === 1 ? 'una captura' : `${capturas.length} capturas`}.)`
      : '',
    esLaPersona ? '' : `${MARCA_AJENA} ${d.de.trim().slice(0, 160)})`,
  ].filter(Boolean);
  const texto = [d.texto, ...aviso].join('\n\n');
  // La respuesta sale siempre al correo de la persona del caso, nunca a quien escribió desde otro lado.
  const r = await contestarEnCaso(env, db, quienPregunta(persona), caso, {
    texto,
    messageId: d.messageId,
    porCorreo: true,
    ...(esLaPersona ? {} : { mover: false }),
    ...(Number(cuenta?.respuestas ?? 0) >= RESPUESTAS_POR_CASO_10_MIN ? { responder: false } : {}),
    capturas: { imagenes: capturas.length, otros: sinGuardar },
  });
  if (r.notaId && r.caso && capturas.length)
    await guardarCapturas(env, db, r.caso.id, r.notaId, capturas);
  return 'atendido';
}
