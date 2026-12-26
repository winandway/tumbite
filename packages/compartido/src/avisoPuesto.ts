/**
 * C-AVISO-PUESTO (26 dic 2026) — todos los países, Driver para Android. Después de poner el aviso de una
 * oferta con la app detrás, Driver cuenta si lo puso y si el teléfono podía sonar. Solo sirve para medir
 * por qué vencen las ofertas: nada decide con esto. Es un código corto, sin datos de la persona:
 * «camino:sonido».
 */

/** Cómo salió: con el módulo propio, como aviso normal, o no salió. */
export const CAMINOS_AVISO_PUESTO = ['nativo', 'normal', 'no'] as const;
export type CaminoAvisoPuesto = (typeof CAMINOS_AVISO_PUESTO)[number];

/**
 * Lo primero que le impedía sonar: los avisos de la app apagados, el canal de ofertas apagado, el canal
 * sin sonido, «no molestar», el teléfono en silencio (o el volumen de avisos en cero) o en vibración.
 * `ok` = nada se lo impedía. `nd` = no se pudo saber.
 */
export const SONIDOS_AVISO_PUESTO = [
  'ok',
  'avisos',
  'canal',
  'canal_mudo',
  'no_molestar',
  'silencio',
  'vibracion',
  'nd',
] as const;

export const CODIGOS_AVISO_PUESTO: readonly string[] = CAMINOS_AVISO_PUESTO.flatMap((c) =>
  SONIDOS_AVISO_PUESTO.map((s) => `${c}:${s}`),
);

export function codigoAvisoPuesto(camino: CaminoAvisoPuesto, sonido: unknown): string {
  const s = SONIDOS_AVISO_PUESTO.find((x) => x === sonido) ?? 'nd';
  // Con los avisos de la app apagados Android tira también el aviso normal: no se puso ninguno.
  return `${s === 'avisos' ? 'no' : camino}:${s}`;
}
