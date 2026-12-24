/**
 * C-PASO-GUARDADO-ANTES (T6, 23 dic 2026) — todos los países · las tres apps y el panel. El tope de una
 * petición lo pone la app, no la red. En Android la función de red de Expo puede perder el aviso de una
 * petición que falla al instante (sin señal), y entonces la promesa no termina nunca. Aquí el tiempo
 * manda: al vencer se rechaza ya, y además se le pide a la red que corte.
 */
export function conCorte<T>(
  hacer: (senal: AbortSignal | undefined) => Promise<T>,
  ms: number,
  /** Cancela a propósito (el buscador, al escribir otra letra). */
  cancelar?: AbortSignal,
): Promise<T> {
  const corte = typeof AbortController === 'undefined' ? null : new AbortController();
  return new Promise<T>((ok, mal) => {
    const cortar = (motivo: string) => {
      mal(new Error(motivo));
      corte?.abort();
    };
    const reloj = setTimeout(() => cortar('sin respuesta a tiempo'), ms);
    const cancelada = () => cortar('cancelada');
    const limpiar = () => {
      clearTimeout(reloj);
      cancelar?.removeEventListener('abort', cancelada);
    };
    if (cancelar?.aborted) {
      limpiar();
      mal(new Error('cancelada'));
      return;
    }
    cancelar?.addEventListener('abort', cancelada, { once: true });
    const fin = (x: () => void) => {
      limpiar();
      x();
    };
    // La petición sale en este mismo momento, no un instante después: lo que se guarda al cerrar una
    // pantalla o la página tiene que alcanzar a salir.
    try {
      hacer(corte?.signal).then(
        (r) => fin(() => ok(r)),
        (e: unknown) => fin(() => mal(e)),
      );
    } catch (e) {
      fin(() => mal(e));
    }
  });
}
