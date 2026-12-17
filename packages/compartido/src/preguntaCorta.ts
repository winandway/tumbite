import { ErrorApi, esBaseOcupadaRespuesta } from './api';

/**
 * C-PREGUNTA-CORTA (F0-7, 16 dic 2026) — todos los países. Lo que hace una app en cada vuelta de su
 * sondeo cuando el servidor tiene encendida la pregunta corta: pregunta «¿hay algo nuevo para mí?»
 * (`GET /datos/pregunta-corta`, una sola llamada a la base) y solo si el sello cambió carga la
 * pantalla entera. Lo crítico (estado, ofertas, viaje) se vuelve a cargar cada minuto aunque nada
 * cambie, y todo lo demás (servicios, billetera, Flex) cada cinco minutos.
 *
 * Con la pregunta apagada en el servidor (o si el servidor no la conoce, o falla), la vuelta es la
 * de siempre: carga todo, como antes de este cambio, sin actualizar la app. Así el interruptor del
 * servidor es la vuelta atrás.
 */
export type AlcanceCarga = 'todo' | 'vivo' | 'critico';

export type RespuestaPreguntaCorta = {
  activa: boolean;
  sello: string | null;
  /** Cada cuánto quiere el servidor que se pregunte (nunca más seguido que el sondeo). */
  cadaMs: number;
  /** Cada cuánto se carga lo crítico aunque el sello no cambie. */
  completoCadaMs: number;
  /** Solo el cliente: dónde va el repartidor o el conductor, si ya va en camino. */
  ubicacion?: { lat: number; lng: number; haceSegundos: number | null } | null;
};

/** Las dos funciones de la pantalla: la pregunta y su carga. */
export type ConexionPreguntaCorta = {
  /** Hace la pregunta corta; lanza `ErrorApi` si falla. */
  preguntar: () => Promise<RespuestaPreguntaCorta>;
  /** La carga de la pantalla. Falla si lanza o devuelve `false` (como la vuelta de un sondeo). */
  cargar: (alcance: AlcanceCarga) => Promise<unknown> | unknown;
};

/**
 * Las funciones van al crearla o en cada vuelta. En una pantalla de React van en cada vuelta, desde
 * un `useCallback`: así no se leen refs mientras se pinta y la pieza guarda lo suyo entre vueltas.
 */
export type OpcionesPreguntaCorta = Partial<ConexionPreguntaCorta> & {
  /** Cada cuánto se carga todo aunque el sello no cambie (por defecto, cinco minutos). */
  todoCadaMs?: number;
  /**
   * C-DRIVER-POCOS-MEGAS (17 dic 2026): con la pregunta apagada, desconocida o fallando, cada cuánto
   * se carga TODO (incluida la billetera, lo más pesado). Entre una y otra, cada vuelta carga lo «vivo»
   * (estado, ofertas, viaje, servicios y Flex: lo que el conductor ve cambiar y no puede llegar tarde). Sin este valor, la vuelta de siempre
   * carga todo en cada vuelta (restaurante, panel y cliente siguen así).
   */
  comoAntesTodoCadaMs?: number;
  /** Solo las pruebas: un reloj de mentira. */
  ahora?: () => number;
};

/** Servicios, billetera y Flex: cada cinco minutos o cuando cambia el sello. */
export const TODO_CADA_MS = 5 * 60_000;
/** Con la pregunta apagada (o fallando), se vuelve a preguntar si se encendió cada minuto. */
export const REVISAR_INTERRUPTOR_MS = 60_000;
/** Si el servidor no conoce la pregunta o no la acepta, diez minutos con la vuelta de siempre. */
export const SIN_PREGUNTA_MS = 10 * 60_000;
/** Margen para no saltarse una carga por unos milisegundos de diferencia entre vueltas. */
const MARGEN_MS = 500;
/** Qué parte del paso del servidor tiene que haber pasado para volver a preguntar. */
const PASO_MINIMO = 0.75;
/** Lo que se espera del servidor si no dice otra cosa. */
const COMPLETO_POR_DEFECTO_MS = 60_000;

/** Respuestas que dicen que este servidor no tiene (o no acepta) la pregunta para esta app. */
const NO_LA_CONOCE = new Set([400, 403, 404, 405]);

export type PreguntaCorta = {
  /**
   * La vuelta del sondeo (cada 5 s), con las funciones de la pantalla o, sin ellas, con las de
   * `crearPreguntaCorta`. Devuelve `false` si falló, para que el sondeo espere más.
   */
  vuelta: (con?: ConexionPreguntaCorta) => Promise<boolean>;
  /** Una carga hecha por otro lado (una acción, un aviso, volver al frente): cuenta como la última. */
  cargado: (alcance: AlcanceCarga) => void;
  /** Si la vuelta va con la pregunta corta o como antes (pruebas y diagnóstico). */
  modo: () => 'pregunta' | 'como_antes';
};

export function crearPreguntaCorta(op: OpcionesPreguntaCorta = {}): PreguntaCorta {
  const ahora = op.ahora ?? (() => Date.now());
  const todoCadaMs = op.todoCadaMs ?? TODO_CADA_MS;
  const comoAntesTodoCadaMs = op.comoAntesTodoCadaMs ?? 0;
  /** Hasta cuándo va la vuelta de siempre (pregunta apagada, desconocida o fallando). */
  let comoAntesHasta = -Infinity;
  /** El sello de lo último que se cargó entero (null: todavía nada). */
  let sello: string | null = null;
  let ultimoTodo = -Infinity;
  let ultimoCritico = -Infinity;
  let ultimaPregunta = -Infinity;
  let cadaMs = 0;
  let completoCadaMs = COMPLETO_POR_DEFECTO_MS;

  const marcar = (alcance: AlcanceCarga) => {
    const t = ahora();
    ultimoCritico = t;
    if (alcance === 'todo') ultimoTodo = t;
  };
  const vuelta = async (con?: ConexionPreguntaCorta): Promise<boolean> => {
    const preguntar = con?.preguntar ?? op.preguntar;
    const cargarPantalla = con?.cargar ?? op.cargar;
    if (!preguntar || !cargarPantalla)
      throw new Error('pregunta corta: faltan la pregunta y la carga de la pantalla');
    const cargar = async (alcance: AlcanceCarga): Promise<boolean> => {
      if ((await cargarPantalla(alcance)) === false) return false;
      marcar(alcance);
      return true;
    };
    /** La vuelta de siempre: todo (o, con pausa, lo crítico y todo una vez por pausa). */
    const vueltaDeSiempre = () =>
      comoAntesTodoCadaMs > 0 && ahora() - ultimoTodo < comoAntesTodoCadaMs
        ? cargar('vivo')
        : cargar('todo');
    /** Vuelve a la vuelta de siempre por un rato y carga ahora, como antes. */
    const comoAntes = (ms: number) => {
      comoAntesHasta = ahora() + ms;
      sello = null;
      return vueltaDeSiempre();
    };

    const t = ahora();
    if (t < comoAntesHasta) return vueltaDeSiempre();
    // El paso que pide el servidor: si quiere bastante menos preguntas que las vueltas del sondeo,
    // esta vuelta no pregunta (un sondeo de 4 s con el servidor en 5 s sigue preguntando en cada una).
    if (t - ultimaPregunta < cadaMs * PASO_MINIMO) return true;
    ultimaPregunta = t;
    let r: RespuestaPreguntaCorta;
    try {
      r = await preguntar();
    } catch (e) {
      const estado = e instanceof ErrorApi ? e.estado : -1;
      // Sin red, con la sesión cerrada o con el servidor pidiendo calma (base ocupada, demasiadas
      // preguntas): la carga entera fallaría igual o empeoraría las cosas; el sondeo espera más.
      if (
        estado === 0 ||
        estado === 401 ||
        estado === 429 ||
        (e instanceof ErrorApi && esBaseOcupadaRespuesta(estado, e.datos))
      )
        return false;
      // Cualquier otra falla: la vuelta de siempre (nunca peor que antes de este cambio).
      return comoAntes(NO_LA_CONOCE.has(estado) ? SIN_PREGUNTA_MS : REVISAR_INTERRUPTOR_MS);
    }
    if (!r.activa) return comoAntes(REVISAR_INTERRUPTOR_MS);
    cadaMs = Number(r.cadaMs) || 0;
    completoCadaMs = Number(r.completoCadaMs) || COMPLETO_POR_DEFECTO_MS;
    if (r.sello !== sello || t - ultimoTodo >= todoCadaMs) {
      const ok = await cargar('todo');
      // El sello se guarda solo si la carga salió bien (y es el leído ANTES de cargar: si algo
      // cambió mientras tanto, la siguiente pregunta trae otro sello y se carga otra vez).
      if (ok) sello = r.sello;
      return ok;
    }
    if (t - ultimoCritico >= completoCadaMs - MARGEN_MS) return cargar('critico');
    return true;
  };

  return {
    vuelta,
    cargado: marcar,
    modo: () => (ahora() < comoAntesHasta ? 'como_antes' : 'pregunta'),
  };
}
