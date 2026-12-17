import { z } from 'zod';
import { SERVICIOS_VIAJE } from './viajes';

/**
 * C-OFERTA-SEGUNDOS-PANEL (16 dic 2026, Richard por Gerencia) — todos los países, viajes y envíos.
 * Cuántos segundos tiene el conductor para aceptar un viaje o un envío. Se cambia desde Configuración
 * del superadmin, sin publicar nada: un valor general y, si hace falta, uno por servicio o por
 * servicio y país. La Comida (45 s) no entra aquí.
 *
 * De fábrica, 35 s (Richard: «probar con 35 segundos… para darle más chance a la persona de
 * decidir»). El dato propio lo respalda: con 30 s, 31 de 190 aceptaciones tardaron más de 20 s.
 */
export const SEGUNDOS_OFERTA_DE_FABRICA = 35;
export const SEGUNDOS_OFERTA_MIN = 15;
export const SEGUNDOS_OFERTA_MAX = 60;

const segundosOferta = z.number().int().min(SEGUNDOS_OFERTA_MIN).max(SEGUNDOS_OFERTA_MAX);

/** Un ajuste propio: un servicio en todos los países (`pais` null) o en un país. */
export const esquemaAjusteSegundosOferta = z.object({
  servicio: z.enum(SERVICIOS_VIAJE),
  pais: z
    .string()
    .regex(/^[A-Za-z]{2}$/)
    .transform((p) => p.toUpperCase())
    .nullable(),
  segundos: segundosOferta,
});

export const esquemaSegundosOferta = z
  .object({
    general: segundosOferta,
    ajustes: z.array(esquemaAjusteSegundosOferta).max(60),
  })
  .refine(
    (a) =>
      new Set(a.ajustes.map((x) => `${x.pais ?? '*'}:${x.servicio}`)).size === a.ajustes.length,
    { message: 'Hay dos ajustes para el mismo servicio y país.', path: ['ajustes'] },
  );

export type AjusteSegundosOferta = z.infer<typeof esquemaAjusteSegundosOferta>;
export type SegundosOferta = z.infer<typeof esquemaSegundosOferta>;

export const SEGUNDOS_OFERTA_FABRICA: SegundosOferta = {
  general: SEGUNDOS_OFERTA_DE_FABRICA,
  ajustes: [],
};

/**
 * Los segundos de la oferta de este servicio en este país. Manda el ajuste del país; si no hay, el
 * del servicio; si no, el general.
 */
export function segundosDeLaOferta(
  ajustes: SegundosOferta,
  servicio: string,
  pais: string | null | undefined,
): number {
  const p = pais ? pais.toUpperCase() : null;
  const delPais = p ? ajustes.ajustes.find((a) => a.servicio === servicio && a.pais === p) : null;
  const delServicio = ajustes.ajustes.find((a) => a.servicio === servicio && a.pais === null);
  return delPais?.segundos ?? delServicio?.segundos ?? ajustes.general;
}
