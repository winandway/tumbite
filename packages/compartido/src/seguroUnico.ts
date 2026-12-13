/**
 * C-SEGURO-UNICO (12 dic 2026, decisión de negocio de Richard) — todos los países.
 *
 * Sus palabras: «le estamos pidiendo seguro del pasajero… eso está confundiendo a las personas…
 * tenemos que ponerle allí seguro, subir el seguro. ¿Qué cubre el seguro? ¿Qué no cubre? Eso no es
 * problema de nosotros… no tenemos que poner y exigir nada».
 *
 * Al conductor se le pide UN solo papel: «Seguro» (la foto de su seguro vigente, con su fecha de
 * vencimiento). No existe «seguro del pasajero» como papel aparte, ni se explica ni se exige qué
 * cubre, qué tipo de póliza es ni con qué condiciones.
 *
 * Por dentro el catálogo conserva los dos requisitos de siempre (`seguro_vehiculo` y
 * `seguro_pasajeros`, que el piso de pasajeros de la base sigue contando): el mismo papel aprobado
 * cumple los dos. El tipo de documento `seguro_pasajeros` queda solo como historia: ya no se pide,
 * no se sube y lo que estaba subido pasó a ser el seguro (`seguroUnico.ts` del servidor).
 *
 * Qué NO tocar: no volver a poner `seguro_pasajeros` en lo que se le pide al conductor, ni un texto
 * que hable de coberturas. El plazo para subir el seguro y los textos legales no cambian con esto.
 */

/** El único papel de seguro que se pide y se revisa. */
export const PAPEL_SEGURO = 'seguro';

/** El tipo viejo: ya no se pide. Una app vieja que lo mande sube, en realidad, el seguro. */
export const PAPEL_SEGURO_VIEJO = 'seguro_pasajeros';

/** Los requisitos del catálogo que cumple el seguro aprobado. */
export const REQUISITOS_DEL_SEGURO: readonly string[] = ['seguro_vehiculo', 'seguro_pasajeros'];

/** El nombre del papel, igual en todas partes. */
export const NOMBRE_SEGURO = { es: 'Seguro', en: 'Insurance' } as const;

/** El tipo de papel que de verdad se guarda (lo viejo cae en el seguro). */
export const tipoDePapelSeguro = <T extends string>(tipo: T): T | typeof PAPEL_SEGURO =>
  tipo === PAPEL_SEGURO_VIEJO ? PAPEL_SEGURO : tipo;
