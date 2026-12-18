/**
 * C-SESION-TERMINADA (18 nov 2026) — todos los países. Cuánto espera un sondeo (estado, ofertas,
 * viaje en curso, chat, soporte) antes de volver a preguntar: su intervalo si la última vez salió
 * bien; si falló, el doble por cada fallo seguido, hasta un tope. Así, con el servidor caído o la
 * sesión vencida, el teléfono no pregunta sin pausa (batería, datos y la app colgada).
 */
export const ESPERA_MAXIMA_SONDEO_MS = 2 * 60_000;
/** Lo que no puede llegar tarde (ofertas, estado del conductor, viaje, seguimiento): tope corto. */
export const ESPERA_MAXIMA_CRITICA_MS = 20_000;

export function esperaSondeo(
  cadaMs: number,
  fallosSeguidos: number,
  topeMs = ESPERA_MAXIMA_SONDEO_MS,
): number {
  if (fallosSeguidos <= 0) return cadaMs;
  const tope = Math.max(cadaMs, topeMs);
  return Math.min(tope, cadaMs * 2 ** Math.min(fallosSeguidos, 20));
}

export type OpcionesSondeo = {
  /** La vuelta: falla si lanza o devuelve `false`. */
  fn: () => Promise<unknown> | unknown;
  cadaMs: number;
  /** Tope de la espera con fallos (por defecto 2 min; lo crítico, 20 s). */
  topeMs?: number;
  /** Pregunta al arrancar (por defecto) o espera la primera vuelta. */
  primeraYa?: boolean;
};

export type Sondeo = {
  /** Vuelve a preguntar ya (o en `enMs`), con los fallos en cero (al volver la app o la red, al reintentar). */
  ya: (enMs?: number) => void;
  detener: () => void;
  /** Fallos seguidos (para pruebas y diagnóstico). */
  fallos: () => number;
  /** Si la última vuelta falló mientras no había red. */
  fallaPorRed: () => boolean;
};

const activos = new Set<Sondeo>();
// Lo marca la API (`avisarRed`): sin respuesta del servidor = sin red.
let sinRed = false;

/**
 * Los sondeos vivos que fallaban vuelven a preguntar YA con los fallos en cero. `'todo'`: al volver
 * la app al primer plano o al tocar «Reintentar». `'red'`: al volver la red, solo los que fallaron
 * por falta de red (uno que falla por otra causa, un 500, sigue con su espera).
 */
export function reanudarSondeos(motivo: 'todo' | 'red' = 'todo') {
  for (const s of activos)
    if (s.fallos() > 0 && (motivo === 'todo' || s.fallaPorRed()))
      // C-BASE-OCUPADA: al volver la red, cada sondeo pregunta dentro de unos segundos al azar (no
      // todos los sondeos de todos los teléfonos en el mismo instante).
      s.ya(motivo === 'red' ? Math.floor(azarSondeo() * MS_AZAR_AL_VOLVER_RED) : 0);
}

/** C-BASE-OCUPADA: hasta cuánto se reparte la vuelta de los sondeos al volver la red. */
export const MS_AZAR_AL_VOLVER_RED = 3000;
let azarSondeo = () => Math.random();
/** Solo las pruebas: un azar fijo. */
export function _azarSondeo(f: () => number) {
  azarSondeo = f;
}
/** C-BASE-CARGA: la espera de una vuelta buena, entre el 90 % y el 100 % (nunca más de lo prometido). */
export function conAzarLeve(ms: number, azar = azarSondeo()): number {
  return Math.round(ms * (0.9 + 0.1 * azar));
}
/** La espera tras un fallo, repartida al azar entre la mitad y la entera. */
export function conAzarSondeo(ms: number, azar = azarSondeo()): number {
  return Math.round(ms / 2 + (ms / 2) * azar);
}

/**
 * La API avisa si hubo respuesta del servidor (`true`) o no (`false`, sin red). La primera respuesta
 * después de un rato sin red despierta a los sondeos que fallaron por eso.
 */
export function avisarRed(hubo: boolean) {
  if (!hubo) {
    sinRed = true;
    return;
  }
  if (!sinRed) return;
  sinRed = false;
  reanudarSondeos('red');
}

/** El motor del sondeo, sin React (se prueba con relojes de mentira). Nunca se superponen vueltas. */
export function crearSondeo(op: OpcionesSondeo): Sondeo {
  let vivo = true;
  let fallos = 0;
  let corriendo = false;
  let porRed = false;
  let repetir = false;
  let reloj: ReturnType<typeof setTimeout> | null = null;
  const programar = (ms: number) => {
    if (reloj) clearTimeout(reloj);
    reloj = setTimeout(() => void vuelta(), ms);
  };
  const vuelta = async () => {
    if (!vivo) return;
    if (corriendo) {
      repetir = true;
      return;
    }
    corriendo = true;
    reloj = null;
    let ok: boolean;
    try {
      ok = (await op.fn()) !== false;
    } catch (e) {
      ok = false;
      console.warn('sondeo: falló', e);
    }
    corriendo = false;
    if (!vivo) return;
    fallos = ok ? 0 : fallos + 1;
    porRed = !ok && sinRed;
    if (!ok) console.warn(`sondeo: ${fallos} fallos seguidos${porRed ? ' (sin red)' : ''}`);
    if (repetir) {
      repetir = false;
      programar(0);
    } else {
      const ms = esperaSondeo(op.cadaMs, fallos, op.topeMs);
      // C-BASE-OCUPADA: después de un fallo cada teléfono espera su propio rato (entre la mitad y
      // la espera entera): tras una caída o una publicación, cientos de teléfonos ya no vuelven a
      // preguntar en el mismo segundo y no saturan la base.
      // C-BASE-CARGA: sin fallos, también un poco de azar (entre el 90 % y el 100 % de la espera, nunca
      // más): los teléfonos que abrieron juntos (un aviso masivo, una prueba de timbre) no siguen
      // preguntando todos en el mismo segundo para siempre.
      programar(fallos > 0 ? conAzarSondeo(ms) : conAzarLeve(ms));
    }
  };
  const s: Sondeo = {
    ya: (enMs = 0) => {
      if (!vivo) return;
      fallos = 0;
      programar(enMs);
    },
    detener: () => {
      vivo = false;
      if (reloj) clearTimeout(reloj);
      activos.delete(s);
    },
    fallos: () => fallos,
    fallaPorRed: () => porRed,
  };
  activos.add(s);
  programar(op.primeraYa === false ? op.cadaMs : 0);
  return s;
}

/**
 * C-SESION-TERMINADA: varias peticiones pueden recibir el 401 a la vez (estado, ofertas, panel…);
 * la sesión se cierra UNA sola vez por llave. Devuelve la función que la API llama en cada 401.
 */
export function cierreUnico<R extends unknown[]>(
  cerrar: (tokenUsado: string, ...resto: R) => void,
): (tokenUsado: string, ...resto: R) => void {
  const cerradas = new Set<string>();
  return (tokenUsado, ...resto) => {
    if (cerradas.has(tokenUsado)) return;
    cerradas.add(tokenUsado);
    cerrar(tokenUsado, ...resto);
  };
}
