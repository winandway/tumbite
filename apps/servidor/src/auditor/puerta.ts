import type { Estado } from './reglas';

/**
 * C-CAMILA-AUDITOR: la única puerta. «Resuelto y confirmado» y «Resuelto por una persona» solo salen de
 * `puedeConfirmar`, y solo con las seis condiciones cumplidas. Lo que falta o no se sabe NO confirma: no
 * hay excepciones que restar. Una prueba recorre todas las combinaciones y otra el código del servidor.
 */
export const CONDICIONES = [
  /** Un reclamo concreto reconocido, de un tema con fuente en la lista. */
  'reclamo',
  /** Consta que ANTES estaba mal, con fila y hora. */
  'antes',
  /** El hecho es posterior a la respuesta de fondo y está dentro del plazo. */
  'despues',
  /** El hecho es lo contrario exacto de lo que constaba, sobre la misma cosa. */
  'contrario',
  /** Al mirar no hay nada vigente en contra. */
  'nadaEnContra',
  /** Todos los temas del asunto cumplen las cinco de arriba. */
  'todosLosTemas',
] as const;
export type Condicion = (typeof CONDICIONES)[number];
export type Tri = 'si' | 'no' | 'no_se_sabe';
export type Prueba = Readonly<Record<Condicion, Tri>>;

/** La primera condición que no se cumple, o nulo si se cumplen todas. */
export function cayoEn(prueba: Partial<Prueba>): Condicion | null {
  const dado = new Map<string, unknown>(Object.entries(prueba));
  return CONDICIONES.find((c) => dado.get(c) !== 'si') ?? null;
}

export function puedeConfirmar(
  prueba: Partial<Prueba>,
  contestoElEquipo: boolean,
): Extract<Estado, `resuelto_${string}`> | null {
  if (cayoEn(prueba) !== null) return null;
  return contestoElEquipo ? 'resuelto_persona' : 'resuelto_confirmado';
}
