/**
 * C-LLAMADA-SUENA: qué llamadas están timbrando en la pantalla y cuáles ya se callaron, sin react-native.
 * Lo consulta el manejador de avisos con la app abierta (`comoMostrarEnPrimerPlano`), que decide en el
 * último momento: un aviso que venía en camino cuando se contestó ya no suena.
 */

/** Marca del aviso que pone la propia app (el del servidor no la lleva). */
export const TIMBRE_PROPIO = 'app';

const timbrando = new Set<string>();
const calladas = new Set<string>();
/** Las que la persona ya atendió (tocó su aviso, contestó o rechazó): no vuelven a sonar, tampoco si la
 *  pantalla se abre después o se dibuja de nuevo con el viaje todavía sin leer. */
const atendidas = new Set<string>();

// Solo importan las de hace un momento.
const recordar = (en: Set<string>, id: string) => {
  en.add(id);
  if (en.size > 20) for (const vieja of [...en].slice(0, -20)) en.delete(vieja);
};

export function empezarTimbre(id: string) {
  calladas.delete(id);
  timbrando.add(id);
}
export function terminarTimbre(id: string) {
  timbrando.delete(id);
  recordar(calladas, id);
}
export const estaTimbrando = (id: string) => timbrando.has(id);
export const yaAtendida = (id: string) => atendidas.has(id);
/** Desde aquí esa llamada no suena más en este teléfono. */
export function marcarAtendida(id: string) {
  timbrando.delete(id);
  recordar(atendidas, id);
}

/** La llamada de un aviso, o null si no es de una llamada que entra. */
export function llamadaDelAviso(datos: Record<string, unknown> | null | undefined): string | null {
  const id = datos?.llamadaApp;
  return typeof id === 'string' && id ? id : null;
}

/**
 * `suena`: es el timbre de la app y la llamada sigue entrando. `nada`: sobra (la pantalla ya timbra, o la
 * llamada se cerró). null: se muestra como cualquier aviso, con el sonido de su canal.
 */
export function queHacerConElTimbre(
  datos: Record<string, unknown> | null | undefined,
): 'suena' | 'nada' | null {
  const id = llamadaDelAviso(datos);
  if (!id) return null;
  if (yaAtendida(id)) return 'nada';
  if (datos?.timbre === TIMBRE_PROPIO) return timbrando.has(id) ? 'suena' : 'nada';
  return timbrando.has(id) || calladas.has(id) ? 'nada' : null;
}
