import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * C-TIEMPO-RESPUESTA-OFERTA (28 dic 2026, Gerencia) — todos los países · Driver. A qué hora tocó Aceptar o
 * Rechazar y cuánto tardó en contestar el servidor. Se queda EN EL TELÉFONO: el servidor todavía no tiene
 * dónde guardarlo (ver el candado), así que no se manda. Sin cuenta, sin ubicación.
 */
export const LLAVE_TIEMPOS = 'divoox.tiempos-oferta';
export const TOPE_TIEMPOS = 30;

export type TiempoRespuesta = {
  de: 'viaje' | 'pedido';
  id: string;
  accion: 'aceptar' | 'rechazar';
  /** La hora del toque, en el reloj del teléfono. */
  tocoEn: number;
  tardoMs: number;
  /** 'ok', o el código con que contestó (0 = sin respuesta). */
  resultado: 'ok' | number;
};

// Una detrás de otra: dos a la vez leerían la misma lista y se perdería una.
let fila: Promise<unknown> = Promise.resolve();
function guardar(t: TiempoRespuesta) {
  fila = fila
    .then(async () => {
      const antes: unknown = JSON.parse((await AsyncStorage.getItem(LLAVE_TIEMPOS)) ?? '[]');
      const lista = [...(Array.isArray(antes) ? antes : []), t].slice(-TOPE_TIEMPOS);
      await AsyncStorage.setItem(LLAVE_TIEMPOS, JSON.stringify(lista));
    })
    .catch((e: unknown) => console.warn('oferta: no se anotó el tiempo', e));
  return fila;
}

/** Manda la respuesta y anota su tiempo, sin frenarla ni cambiar lo que devuelve o lanza. */
export async function conTiempo<T>(
  p: Pick<TiempoRespuesta, 'de' | 'id' | 'accion'>,
  mandar: () => Promise<T>,
): Promise<T> {
  const tocoEn = Date.now();
  const anotar = (resultado: TiempoRespuesta['resultado']) =>
    void guardar({ ...p, tocoEn, tardoMs: Date.now() - tocoEn, resultado });
  try {
    const r = await mandar();
    anotar('ok');
    return r;
  } catch (e) {
    const estado = (e as { estado?: unknown } | null)?.estado;
    anotar(typeof estado === 'number' ? estado : 0);
    throw e;
  }
}
