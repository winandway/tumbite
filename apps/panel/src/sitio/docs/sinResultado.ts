import type { Idioma } from '@tumbite/compartido';
import { terminoParaRegistrar } from './buscar';

/**
 * C-BUSCADOR-SIN-RESULTADO (12 dic 2026, orden de Richard): lo que la gente busca en Docs y no
 * encuentra se anota para ir sumando sinónimos y guías que faltan.
 *
 * Presupuesto de escrituras: NO se manda en cada tecla. Se manda una sola vez por búsqueda, cuando
 * la persona dejó de escribir (ESPERA_MS), nunca dos veces la misma en la visita y con un tope por
 * visita. El servidor suma un contador por palabra (una fila por palabra, no una por búsqueda). No
 * viaja nada de la persona: solo la palabra, sin acentos ni mayúsculas, y el idioma.
 */
export const ESPERA_MS = 2500;
export const TOPE_POR_VISITA = 5;
const CLAVE = 'divoox-docs-sin-resultado';

const yaEnviadas = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE) ?? '[]') as string[];
  } catch {
    return [];
  }
};

/** Anota una búsqueda sin resultado. Devuelve si se mandó. */
export function registrarSinResultado(texto: string, idioma: Idioma): boolean {
  const termino = terminoParaRegistrar(texto);
  if (!termino) return false;
  const enviadas = yaEnviadas();
  if (enviadas.includes(termino) || enviadas.length >= TOPE_POR_VISITA) return false;
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify([...enviadas, termino]));
  } catch {
    // Sin almacenamiento no se puede saber qué se mandó ya: mejor no mandar que repetir.
    return false;
  }
  fetch('/datos/docs/busqueda-sin-resultado', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ termino, idioma }),
    keepalive: true,
  }).catch((e: unknown) => {
    console.warn('[docs] no se pudo anotar la búsqueda sin resultado:', e);
  });
  return true;
}
