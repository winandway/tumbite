import { type TipoComercio, nombreTipoComercio } from '@tumbite/compartido';
import type { Ctx } from '../sesion';
import { tiposComercioQueSeRegistran } from '../tiendasEncendidas';
import { di, unir } from './comprobarComun';
import { normalizar } from './conocimiento';
import { esRepregunta, temaFrecuente } from './frecuentes';
import { type Contexto, abrirCaso } from './herramientas';

/**
 * C-CAMILA-COMPRUEBA (23 dic 2026, lecciones 16 y 19 de la bitácora) — todos los países. «Solo me sale
 * Restaurante», «es licorería»: los tipos que se registran hoy salen del MISMO interruptor que usa la app
 * de comercios. Si el suyo no está, se le dice claro, sin mandarlo a registrarse como restaurante.
 */
const TIPOS: readonly (readonly [TipoComercio, RegExp])[] = [
  ['licores', /\b(licor\w*|liquor)\b/],
  ['farmacia', /\b(farmacias?|pharmacy|drugstore)\b/],
  ['mercado', /\b(supermercados?|abastos?|bodegas?|viveres|mercados?|charcuterias?|grocery)\b/],
  ['agua', /\b(agua|botellon(es)?)\b/],
  ['ferreteria', /\b(ferreterias?|hardware store)\b/],
  ['mascotas', /\b(mascotas|pet (store|shop))\b/],
  ['belleza', /\b(peluquerias?|cosmeticos?|belleza|beauty)\b/],
  ['tienda', /\b(tiendas?|ropa|zapateria|boutique|(clothing|shoe|gift) (store|shop))\b/],
];
/** Nombra un restaurante: ese tipo está abierto, así que van los pasos de siempre (venda lo que venda). */
const RESTAURANTE = /\b(restauran\w*|pizzer\w*|comida rapida|areper\w*|cafeter\w*)\b/;
const SOLO_SALE =
  /\b(solo|solamente|nada mas|unicamente)\b.{0,30}\b(sale|aparece|deja|esta)\b.{0,40}\brestaurantes?\b|\bno (me )?(sale|aparece|esta)\b.{0,30}\b(opcion|tipo)\b.{0,30}\b(negocio|comercio|tienda|local)\b|\bonly\b.{0,30}\brestaurants?\b/;
const DE_UN_NEGOCIO = /\b(negocio|comercio|merchant|restaurante|local|business|store)\b/;

const tiposNombrados = (texto: string): TipoComercio[] => {
  const t = normalizar(texto);
  return TIPOS.filter(([, r]) => r.test(t)).map(([tipo]) => tipo);
};

/** «No es un restaurante» no es nombrar uno. */
const NO_ES_RESTAURANTE =
  /\b(no (es|soy|somos|tengo|vendo)( un| una| de)?|not a|isn t a) (restauran\w*|comida\w*)/g;

/** ¿Habla de qué tipo de negocio puede registrar? */
export function preguntaPorSuTipo(texto: string, anterior: string | null): boolean {
  const t = normalizar(texto);
  if (SOLO_SALE.test(t)) return true;
  if (RESTAURANTE.test(t.replace(NO_ES_RESTAURANTE, ' ')) || !tiposNombrados(texto).length)
    return false;
  if (temaFrecuente(texto) === 'comercio') return true;
  const previo = normalizar(anterior ?? '');
  return (
    esRepregunta(texto) && (SOLO_SALE.test(previo) || temaFrecuente(anterior ?? '') === 'comercio')
  );
}

export async function respuestaTipoComercio(
  c: Contexto,
  anterior: string | null,
): Promise<string | null> {
  if (!preguntaPorSuTipo(c.pregunta, anterior)) return null;
  const url = c.env.SITIO_URL ?? 'https://divoox.com';
  const abiertos = await tiposComercioQueSeRegistran(
    { env: c.env, req: { url } } as unknown as Ctx,
    c.db,
  );
  const suyos = tiposNombrados(c.pregunta);
  const tipos =
    suyos.length || !DE_UN_NEGOCIO.test(normalizar(anterior ?? ''))
      ? suyos
      : tiposNombrados(anterior ?? '');
  // Si alguno de los que nombra se registra hoy, van los pasos de siempre.
  if (tipos.some((x) => abiertos.includes(x))) return null;
  const tipo = tipos[0];
  const i = c.idioma;
  const hoy = unir(
    abiertos.map((x) => nombreTipoComercio(x, i)),
    i,
  );
  if (!tipo)
    return di(
      i,
      `Hoy en Divoox Merchant se registra: ${hoy}.\n\n¿Qué vende tu negocio?`,
      `Today you can sign up on Divoox Merchant as: ${hoy}.\n\nWhat does your business sell?`,
    );
  const suyo = nombreTipoComercio(tipo, i);
  await abrirCaso(c, `Comercio para anotar (${nombreTipoComercio(tipo, 'es')}): ${c.pregunta}`);
  return di(
    i,
    `Hoy en Divoox Merchant se registra: ${hoy}. El tipo ${suyo} todavía no está abierto.\n\nNo te registres como restaurante: tu negocio quedaría mal clasificado.\n\nLe pasé tus datos a nuestro equipo para avisarte cuando ese tipo de negocio abra en tu ciudad.`,
    `Today you can sign up on Divoox Merchant as: ${hoy}. The ${suyo} type isn’t open yet.\n\nPlease don’t sign up as a restaurant: your business would be listed wrong.\n\nI passed your details to our team so we can let you know when that type opens in your city.`,
  );
}
