import AsyncStorage from '@react-native-async-storage/async-storage';
import { TIEMPO_PEDIDO_MS, resultadoDeError, type ResultadoToque } from '@tumbite/compartido';

/**
 * C-TIEMPO-RESPUESTA-OFERTA (28 dic 2026, Gerencia) — todos los países · Driver. A qué hora tocó Aceptar o
 * Rechazar y cuánto tardó en contestar el servidor. Se anota en el teléfono y sale después, por lotes: la
 * demora solo se sabe cuando la respuesta ya llegó. Sin cuenta, sin ubicación.
 */
export const LLAVE_TIEMPOS = 'divoox.tiempos-oferta';
export const TOPE_TIEMPOS = 30;
/** El mismo tope que la ruta del servidor (`TIEMPOS_POR_PETICION`). */
export const TIEMPOS_POR_ENVIO = 20;

export type TiempoRespuesta = {
  de: 'viaje' | 'pedido';
  id: string;
  /** Qué vuelta de la oferta contestó: su vencimiento, o su hora en comida. */
  vuelta: string;
  accion: 'aceptar' | 'rechazar';
  /** La hora del toque, en el reloj del teléfono. */
  tocoEn: number;
  tardoMs: number;
  /** Lo que vio el teléfono. */
  resultado: ResultadoToque;
  /** El servidor ya lo recibió: no se vuelve a mandar. */
  enviado?: true;
};

// Una detrás de otra: dos a la vez leerían la misma lista y se perdería una.
let fila: Promise<unknown> = Promise.resolve();
async function leer(): Promise<TiempoRespuesta[]> {
  const lista: unknown = JSON.parse((await AsyncStorage.getItem(LLAVE_TIEMPOS)) ?? '[]');
  return Array.isArray(lista) ? (lista as TiempoRespuesta[]) : [];
}
function cambiar(como: (lista: TiempoRespuesta[]) => TiempoRespuesta[]) {
  fila = fila
    .then(async () => {
      await AsyncStorage.setItem(LLAVE_TIEMPOS, JSON.stringify(como(await leer())));
    })
    .catch((e: unknown) => console.warn('oferta: no se anotó el tiempo', e));
  return fila;
}
const guardar = (t: TiempoRespuesta) => cambiar((lista) => [...lista, t].slice(-TOPE_TIEMPOS));

let enviando = false;
/**
 * Manda lo pendiente. Sin nada nuevo no hace ninguna petición. Si falla, se queda para la próxima; si llegó
 * y no se pudo marcar, repetirlo no duplica (el servidor guarda cada vuelta una sola vez).
 */
export async function enviarTiempos(
  mandar: (tiempos: Omit<TiempoRespuesta, 'accion' | 'enviado'>[]) => Promise<unknown>,
): Promise<void> {
  if (enviando) return;
  enviando = true;
  try {
    // Cada vuelta toma lo que se anotó mientras salía la anterior.
    for (let i = 0; i < 3; i += 1) {
      await fila;
      const lote = (await leer()).filter((t) => !t.enviado).slice(0, TIEMPOS_POR_ENVIO);
      if (!lote.length) return;
      await mandar(
        lote.map(({ de, id, vuelta, tocoEn, tardoMs, resultado }) => ({
          de,
          id,
          vuelta,
          tocoEn,
          tardoMs,
          resultado,
        })),
      );
      const clave = (t: TiempoRespuesta) => `${t.id}@${t.tocoEn}`;
      const salieron = new Set(lote.map(clave));
      await cambiar((lista) =>
        lista.map((t) => (salieron.has(clave(t)) ? { ...t, enviado: true as const } : t)),
      );
    }
  } catch (e) {
    console.warn('oferta: los tiempos quedan para la próxima', e);
  } finally {
    enviando = false;
  }
}

/** Manda la respuesta y anota su tiempo, sin frenarla ni cambiar lo que devuelve o lanza. */
export async function conTiempo<T>(
  p: Pick<TiempoRespuesta, 'de' | 'id' | 'vuelta' | 'accion'>,
  mandar: () => Promise<T>,
  /** Cuánto se esperaba la respuesta. */
  topeMs = TIEMPO_PEDIDO_MS,
): Promise<T> {
  const tocoEn = Date.now();
  const anotar = (cual: (tardoMs: number) => ResultadoToque) => {
    const tardoMs = Date.now() - tocoEn;
    void guardar({ ...p, tocoEn, tardoMs, resultado: cual(tardoMs) });
  };
  try {
    const r = await mandar();
    anotar(() => (p.accion === 'aceptar' ? 'aceptada' : 'rechazada'));
    return r;
  } catch (e) {
    anotar((tardoMs) => resultadoDeError(e, tardoMs, topeMs));
    throw e;
  }
}
