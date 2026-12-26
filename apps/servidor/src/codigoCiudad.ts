import { z } from 'zod';
import { CODIGO_CIUDAD, CODIGO_CIUDAD_NUEVA } from '@tumbite/compartido';
import { ErrorDatos } from './validar';

/**
 * C-CARRO-EEUU (26 dic 2026) — todos los países. El código de una ciudad que manda el equipo, igual en
 * las tres puertas que la crean o la ponen al día (Zonas, Moto/Carro/Envíos y Comida). Antes cada una
 * exigía tres partes y la ciudad que se abrió sola (US-NOVI) no se podía tocar desde ninguna.
 */
export const zCodigoCiudad = z.string().trim().regex(CODIGO_CIUDAD, {
  error: 'El código de la ciudad va como US-FL-MIAMI (país, estado, ciudad).',
});

/** Con dos partes solo vale una ciudad que ya existe: una nueva nace con su estado en el código. */
export function exigirCodigoDeNueva(id: string, existia: unknown) {
  if (!existia && !CODIGO_CIUDAD_NUEVA.test(id))
    throw new ErrorDatos(
      'Esa ciudad no existe todavía. El código de una ciudad nueva lleva tres partes: país, estado y ciudad, como US-FL-MIAMI.',
      'zona',
      422,
    );
}
