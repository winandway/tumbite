import type { BotonAvisoGeneral } from '@tumbite/compartido';

/**
 * C-AVISOS-GENERALES · Novedades automáticas (13 dic 2026, Richard por Gerencia) — todos los países.
 * C-NOVEDADES-UN-ARCHIVO (16 dic 2026): cada novedad es UN archivo en esta carpeta, con el nombre de su
 * clave (`node scripts/devex/novedades.mjs nueva novedad-AAAA-MM-DD-algo`). El índice
 * `../novedadesConductores.ts` se genera solo: dos ramas con novedades distintas ya no chocan.
 *
 * Toda rama que cambie algo que el conductor ve o hace agrega su novedad, en palabras del
 * conductor, en español y en inglés. Cuando el tren llega a producción, el reloj la deja como
 * BORRADOR en «Avisos a conductores» del panel (una sola vez por clave, aunque el reloj corra cada
 * minuto). Nunca sale sola: Gerencia la revisa, la ajusta si quiere y la manda o la programa. Si
 * Gerencia la descarta, no vuelve a aparecer.
 *
 * Reglas del texto (las revisa la prueba `avisosGenerales.test.ts` con la misma revisión del panel):
 * - Sin emojis, sin mayúsculas sostenidas, sin palabras técnicas y sin nombres de proveedores.
 * - Dice qué cambió y qué tiene que hacer el conductor, con los nombres de los botones tal como salen.
 * - La clave no cambia nunca (es lo que evita el borrador repetido) y es el nombre del archivo.
 */
export type NovedadConductores = {
  clave: string;
  /** Qué publicación la trajo, para que Gerencia sepa de dónde salió. */
  desde: string;
  tituloEs: string;
  cuerpoEs: string;
  tituloEn: string;
  cuerpoEn: string;
  boton?: BotonAvisoGeneral;
  /** Solo un país (VE, US, PE…); sin él, todos. */
  pais?: string;
};
