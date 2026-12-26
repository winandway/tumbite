import type { Idioma } from './idiomas';
import { datosPais } from './pais/paises';

/**
 * C-ZONA-POR-PAIS (19 nov 2026 — todos los países). La moneda en que se cobra y la hora de una
 * ciudad nueva salen de su país, nunca de un valor fijo: el formulario «Zonas» dejaba toda ciudad
 * nueva en dólares y con la hora de Nueva York, también una de Perú.
 *
 * Ojo: es la moneda de la ZONA (en la que se cotiza y se cobra ahí). Venezuela cobra en dólares y
 * muestra bolívares como referencia; Perú cobra en soles.
 */
/** La moneda y la hora con que nace una ciudad de ese país (C-DATOS-PAIS: salen de `PAISES`). */
export function zonaDeFabrica(pais: string | null | undefined): {
  moneda: string;
  zonaHoraria: string;
} {
  // Un país que Divoox todavía no conoce: dólares y Nueva York, como siempre (el formulario lo dice).
  const d = datosPais(pais) ?? datosPais('US');
  return { moneda: d?.monedaCobro ?? 'USD', zonaHoraria: d?.zonaHoraria ?? 'America/New_York' };
}

/**
 * C-ZONA-GUARDAR-SIN-PISAR: el radio, en kilómetros, con que nace una ciudad si nadie escribe otro, según por
 * dónde se crea. La única lista: el servidor lo pone y el panel lo enseña.
 */
export const RADIO_CIUDAD_NUEVA_KM = { zonas: 30, viajes: 25, comida: 25 } as const;

/** Países de habla hispana que todavía no tienen su fila en `PAISES` (al sumarla, sale de ahí). */
const HABLA_HISPANA = new Set('AR BO CR CU DO EC ES GQ GT HN NI PA PR SV UY'.split(' '));

/**
 * C-ZONA-IDIOMA (26 dic 2026) — todos los países. El idioma con que NACE una ciudad: el de su país.
 * Estados Unidos, inglés; los países de habla hispana, español. Es la única pieza que lo decide: la
 * usan todas las puertas por las que nace una ciudad. Lo que el equipo escribe a mano manda.
 */
export function idiomaDeFabrica(pais: string | null | undefined): Idioma {
  const iso = String(pais ?? '')
    .trim()
    .toUpperCase();
  return datosPais(iso)?.idioma ?? (HABLA_HISPANA.has(iso) ? 'es' : 'en');
}

/**
 * C-ZONA-IDIOMA: en qué idioma se le escribe a una persona de esa ciudad que NO tiene idioma propio
 * (todavía no tiene cuenta, o el equipo la registró y ella no ha elegido). El idioma de la persona
 * siempre manda: esto se pregunta solo cuando no lo hay.
 *
 * En un país de habla hispana la respuesta es siempre español: hasta el 26 dic 2026 las ciudades que
 * creaba el equipo nacían en inglés, también en Venezuela, y esas filas siguen así. Sin esta regla, a la
 * gente de El Vigía le llegarían mensajes en inglés.
 */
export function idiomaDeCiudad(
  z: { pais?: string | null; idioma?: string | null } | null | undefined,
): Idioma {
  const delPais = idiomaDeFabrica(z?.pais);
  if (delPais === 'es') return 'es';
  return z?.idioma === 'es' || z?.idioma === 'en' ? z.idioma : delPais;
}

/**
 * C-CARRO-EEUU (26 dic 2026) — todos los países. El código de una ciudad. Lo normal son tres partes
 * (país, estado, ciudad: US-MI-NOVI); la que se abre sola nace con dos (US-NOVI), y puede llevar cuatro
 * números al final si el nombre estaba tomado. Las dos formas valen para una ciudad que YA existe.
 */
export const CODIGO_CIUDAD = /^[A-Z]{2}-[A-Z0-9][A-Z0-9-]{1,61}$/;
/** El de una ciudad nueva creada a mano: siempre con su estado. */
export const CODIGO_CIUDAD_NUEVA = /^[A-Z]{2}-[A-Z0-9]{2,3}-[A-Z0-9-]{2,30}$/;
