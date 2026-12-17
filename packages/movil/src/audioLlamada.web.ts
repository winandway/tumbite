/**
 * C-LLAMADA-APP: en el navegador (la app web de clientes) el audio lo maneja el propio navegador: no
 * hace falta preparar nada y el altavoz lo elige el aparato.
 */
export const hayAltavoz = false;

export async function empezarAudio() {}

export async function terminarAudio() {}

export async function usarAltavoz(si: boolean) {
  void si;
}
