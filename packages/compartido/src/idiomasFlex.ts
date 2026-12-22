import type { Idioma } from './idiomas';

/**
 * C-FLEX-IDIOMA-CHINO (22 dic 2026, Richard por Gerencia): el panel de empresas de Divoox Flex lleva
 * un TERCER idioma, el chino mandarín simplificado, porque el primer cliente es una importadora de
 * China. Solo el panel de empresas lo usa: el tipo global `Idioma` sigue siendo 'es' | 'en' y nada
 * del resto del monorepo cambia.
 *
 * - El servidor y las piezas que solo saben dos idiomas reciben `idiomaBase(idioma)`: el inglés.
 * - El español lleva la bandera de España y el inglés la de Estados Unidos (regla de la casa).
 */
export type IdiomaFlex = Idioma | 'zh';

export const IDIOMAS_FLEX = [
  { codigo: 'en', bandera: '🇺🇸', nombre: 'English', etiqueta: 'English - EN' },
  { codigo: 'es', bandera: '🇪🇸', nombre: 'español', etiqueta: 'español - ES' },
  { codigo: 'zh', bandera: '🇨🇳', nombre: '中文 (简体)', etiqueta: '中文 (简体) - ZH' },
] as const satisfies readonly {
  codigo: IdiomaFlex;
  bandera: string;
  nombre: string;
  etiqueta: string;
}[];

export function esIdiomaFlex(valor: unknown): valor is IdiomaFlex {
  return IDIOMAS_FLEX.some((i) => i.codigo === valor);
}

/** Elige el valor del idioma pedido sin indexar con variables (como `enIdioma`, con el chino). */
export function enIdiomaFlex<T>(valores: Record<IdiomaFlex, T>, idioma: IdiomaFlex): T {
  return idioma === 'zh' ? valores.zh : idioma === 'en' ? valores.en : valores.es;
}

/** El idioma de dos que entienden el servidor y las piezas compartidas: el chino usa el inglés. */
export function idiomaBase(idioma: IdiomaFlex): Idioma {
  return idioma === 'es' ? 'es' : 'en';
}

/** Lo que va en `<html lang>`: el chino simplificado de China continental. */
export function langHtmlFlex(idioma: IdiomaFlex): string {
  return idioma === 'zh' ? 'zh-CN' : idioma;
}

/** La región para fechas y cifras (`toLocaleString`, `Intl`). */
export function localeFlex(idioma: IdiomaFlex): string {
  return idioma === 'zh' ? 'zh-CN' : idioma === 'en' ? 'en-US' : 'es';
}
