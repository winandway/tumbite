/**
 * C-MEJORAR-REDACCION (2 dic 2026) — todos los países. El botón «Mejorar redacción» de la respuesta
 * de un ticket: corrige la ortografía y deja el texto más profesional y cálido, en el idioma de la
 * persona, sin cambiar lo que quiso decir quien responde. Soporte lo ve en la casilla ANTES de
 * mandarlo: nada sale solo.
 *
 * Costos (regla global): usa el modelo BARATO de Camila (nivel «normal») por `preguntarAlModelo`,
 * que mira el tope diario ANTES de llamar y suma lo gastado en la misma cuenta de Camila. Con la IA
 * apagada, sin llave o con el tope alcanzado, no llama: devuelve null y el texto queda como estaba.
 */
import type { Env } from './env';
import { iaDisponible, preguntarAlModelo } from './camila/modelo';
import { leerAjustes } from './camila/memoria';

export const LARGO_MAXIMO_REDACCION = 4000;

export function instruccionesRedaccion(idioma: 'es' | 'en') {
  const lengua =
    idioma === 'en' ? 'English (United States)' : 'español neutro de Estados Unidos, con «tú»';
  return [
    'Eres el editor de las respuestas del equipo de soporte de Divoox, una plataforma de reparto y viajes.',
    `Reescribe el mensaje del equipo en ${lengua}.`,
    'Corrige ortografía, acentos, mayúsculas y puntuación. Déjalo profesional y cálido, claro y breve.',
    'NO cambies lo que quiso decir: no agregues promesas, montos, fechas, plazos, datos ni pasos que no estén.',
    'No quites ninguna información. Conserva nombres, números, enlaces y códigos exactamente iguales.',
    'No firmes con un nombre ni agregues saludos de despedida largos. No uses emojis.',
    'Devuelve SOLO el mensaje reescrito, sin comillas ni explicaciones.',
  ].join('\n');
}

// Lo que el modelo a veces agrega hablando con quien edita: de ahí al final no es para la persona.
const NOTAS_DE_LA_HERRAMIENTA =
  /\n\s*(Si (quieres|deseas|prefieres), (puedo|te puedo) (adaptar|ajustar)|Dime cómo te gustaría|If you(’d|'d)? ?(like|want|prefer), I can (adapt|adjust)|Let me know how you(’d|'d)? like)[\s\S]*$/i;

/** Lo que devuelve el modelo, limpio: sin comillas de envoltura ni espacios sobrantes. */
export function limpiarRedaccion(texto: string) {
  return texto
    .trim()
    .replace(NOTAS_DE_LA_HERRAMIENTA, '')
    .trim()
    .replace(/^["«“]([\s\S]*)["»”]$/, '$1')
    .trim()
    .slice(0, LARGO_MAXIMO_REDACCION);
}

/** El texto mejorado, o null si la IA no está disponible ahora (el texto original queda igual). */
export async function mejorarRedaccion(
  env: Env,
  db: D1Database,
  texto: string,
  idioma: 'es' | 'en',
): Promise<string | null> {
  const ajustes = await leerAjustes(db);
  const ia = await iaDisponible(env, db, ajustes.topeDiarioCentavos, ajustes.ia);
  if (!ia.ok) return null;
  const r = await preguntarAlModelo(env, db, ajustes.topeDiarioCentavos, {
    nivel: 'normal',
    sistema: instruccionesRedaccion(idioma),
    turnos: [{ role: 'user', parts: [{ text: texto.slice(0, LARGO_MAXIMO_REDACCION) }] }],
    herramientas: [],
  });
  const salida = (r?.partes ?? [])
    .map((p) => ('text' in p ? p.text : ''))
    .join('')
    .trim();
  return salida ? limpiarRedaccion(salida) : null;
}
