import type { Context } from 'hono';
import type { z } from 'zod';
import {
  ESTADO_REGION_NO_DISPONIBLE,
  TEXTO_SIN_SERVICIO_EN_LUGAR,
  avisoCasillaEnIdioma,
  lugarBloqueadoEnDatos,
} from '@tumbite/compartido';

export class ErrorDatos extends Error {
  constructor(
    message: string,
    public readonly campo?: string,
    public readonly estado:
      400 | 401 | 403 | 404 | 409 | 410 | 413 | 415 | 422 | 426 | 429 | 451 | 503 = 400,
    /** Código estable para las apps (además del texto), cuando hace falta reconocer el caso. */
    public readonly codigo?: string,
  ) {
    super(message);
  }
}

/**
 * C-ERROR-EN-PALABRAS (24 dic 2026, Richard, prueba en teléfono real) — todos los países. Un dato mal
 * escrito nunca le llega a la persona como el mensaje de fábrica del validador («Too small: expected
 * string to have >=6 characters»). Los avisos escritos por nosotros pasan tal cual, en su idioma; el de
 * fábrica se cambia por uno claro.
 */
const DE_FABRICA =
  /^(Too (small|big)|Invalid |Unrecognized |Required$|Expected |Number must|String must|Array must)/;
export function avisoParaPersonas(mensaje: string | undefined, idioma: 'es' | 'en'): string {
  if (!mensaje || DE_FABRICA.test(mensaje))
    return idioma === 'en'
      ? 'Something is missing or not written correctly. Check it and try again.'
      : 'Falta un dato o está mal escrito. Revísalo e inténtalo de nuevo.';
  return avisoCasillaEnIdioma(mensaje, idioma);
}

/** C-LUGARES-SANCIONADOS: el rechazo de un lugar bloqueado, igual en todas las rutas. */
export const errorLugarBloqueado = (campo?: string) =>
  new ErrorDatos(
    TEXTO_SIN_SERVICIO_EN_LUGAR.es,
    campo,
    ESTADO_REGION_NO_DISPONIBLE,
    'direccion_no_permitida',
  );
/** El botón de emergencia nunca responde un error por el lugar (C-EMERGENCIA-SIN-CUERPO). */
export const esEmergencia = (ruta: string) =>
  /\/(emergencias?|panico|panic|panic-contact|incidentes|ayuda|alerta)(\/|$)/.test(ruta);
/**
 * El punto que el teléfono manda solo cada pocos segundos: dice dónde está la persona, no es un lugar que
 * alguien elija. No pasa por la regla: una lectura mala del GPS no puede trabar un viaje ni un lote.
 */
export const esUbicacionEnVivo = (ruta: string) =>
  /\/(repartidor\/ubicacion(es)?|conductor\/rutas\/[^/]+\/ubicacion|viajes\/[^/]+\/mi-ubicacion)$/.test(
    ruta,
  );

/** Lee el cuerpo JSON y lo valida. Si algo falla, responde con el primer error en palabras claras. */
export async function leerCuerpo<T extends z.ZodType>(c: Context, esquema: T): Promise<z.infer<T>> {
  let cuerpo: unknown;
  try {
    cuerpo = await c.req.json();
  } catch {
    throw new ErrorDatos('No pudimos leer los datos enviados.');
  }
  const r = esquema.safeParse(cuerpo);
  if (!r.success) {
    const primero = r.error.issues[0];
    // C-CASILLA-CON-SU-TIPO: el aviso de la casilla, en el idioma de la app.
    const idioma = c.req.header('x-idioma') === 'en' ? 'en' : 'es';
    throw new ErrorDatos(avisoParaPersonas(primero?.message, idioma), primero?.path.join('.'));
  }
  // C-LUGARES-SANCIONADOS: ninguna ruta recibe ni guarda un lugar bloqueado, tampoco una nueva.
  if (!esEmergencia(c.req.path) && !esUbicacionEnVivo(c.req.path)) {
    const campo = lugarBloqueadoEnDatos(r.data);
    if (campo) throw errorLugarBloqueado(campo);
  }
  return r.data;
}
