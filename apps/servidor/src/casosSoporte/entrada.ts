import type { Env } from '../env';
import { correoCanonico } from '@tumbite/compartido';
import { type PersonaSoporte, contactoDe, personaPorId } from './codigos';
import { casoPublicoPorHilo, casoPublicoPorNumero, leerNumeroDeCaso } from './publico';
import { type QuienPregunta, contestarEnCaso } from './respuestas';

/**
 * C-CASOS-SOPORTE-CORREO (25 dic 2026, Richard) — todos los países. Una respuesta por correo cae en su
 * caso sin que la persona escriba el número. Dos vías, de más segura a menos:
 *   1. la dirección de respuesta del caso («support+s…»), que no se puede adivinar;
 *   2. el número en el asunto («[C-214]»), solo si quien escribe es la persona del caso y el correo
 *      llegó autenticado.
 * Lo que no es de un caso sigue su camino a Camila. Camila contesta en el mismo hilo, con la capa
 * pública.
 */
export const quienPregunta = (persona: PersonaSoporte): QuienPregunta => ({
  persona,
  zonas: [persona.zona_id],
  ...(persona.cargo === 'fleet_partner' ? { socioId: persona.ref_id } : {}),
});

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
  },
): Promise<boolean> {
  const marca = /\+s([0-9a-f]{20})@/i.exec(d.para ?? '');
  const porHilo = marca?.[1] ? await casoPublicoPorHilo(db, marca[1].toLowerCase()) : null;
  const numero = porHilo ? null : leerNumeroDeCaso(d.asunto.match(/\[[^\]]*\]/)?.[0] ?? '');
  const caso = porHilo ?? (numero ? await casoPublicoPorNumero(db, numero) : null);
  if (!caso) return false;
  const persona = await personaPorId(db, caso.persona_id);
  if (!persona) return false;
  const contacto = await contactoDe(db, persona);
  const esLaPersona =
    Boolean(contacto.correo) && correoCanonico(contacto.correo ?? '') === correoCanonico(d.de);
  // Por el asunto solo entra la propia persona, y con el correo autenticado: el número se puede leer.
  if (!porHilo && !(esLaPersona && d.autenticado)) return false;
  const texto = esLaPersona
    ? d.texto
    : `${d.texto}\n\n(Escribió desde otra dirección: ${d.de.trim().slice(0, 160)})`;
  // La respuesta sale siempre al correo de la persona del caso, nunca a quien escribió desde otro lado.
  await contestarEnCaso(env, db, quienPregunta(persona), caso, {
    texto,
    messageId: d.messageId,
    porCorreo: true,
  });
  return true;
}
