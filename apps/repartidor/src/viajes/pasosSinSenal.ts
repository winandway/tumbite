import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  type LecturaPaso,
  type PasoGuardado,
  type ResultadoFilaSinSenal,
  enviarPasosGuardados,
  pruebaDePaso,
  seReintenta,
  tocaVaciarFilaDesdeFondo,
} from '@tumbite/compartido';
import { almacenTelefono } from '@tumbite/movil';

/**
 * C-VIAJE-SIN-SENAL (12 dic 2026, orden de Richard) — todos los países; Moto, Carro, Envíos y
 * Camiones. La fila de pasos del viaje guardada en el teléfono: sobrevive a cerrar la app, se manda
 * sola cuando vuelve la señal y nunca se desordena. También guarda el último viaje que dio el
 * servidor, para que la pantalla del viaje siga ahí si la app se abre sin conexión.
 */
const LLAVE_FILA = 'divoox.driver.pasosSinSenal.v1';
const LLAVE_VIAJE = 'divoox.driver.viajeGuardado.v1';
/** Un viaje guardado de hace más de un día ya no se vuelve a pintar. */
const VIAJE_GUARDADO_VALE_MS = 24 * 3600 * 1000;

type ApiPasos = {
  pedir: (
    metodo: 'POST',
    ruta: string,
    cuerpo?: unknown,
    extra?: { cabeceras?: Record<string, string> },
  ) => Promise<unknown>;
  subirFoto: (foto: Blob, ruta: string) => Promise<unknown>;
};

/** Una operación a la vez sobre la fila: guardar un paso nunca pisa un envío en curso. */
let turno: Promise<unknown> = Promise.resolve();
function enTurno<T>(hacer: () => Promise<T>): Promise<T> {
  const r = turno.then(hacer, hacer);
  turno = r.catch(() => undefined);
  return r;
}

async function leer(): Promise<PasoGuardado[]> {
  try {
    const crudo = await almacenTelefono.leer(LLAVE_FILA);
    const fila: unknown = crudo ? JSON.parse(crudo) : [];
    return Array.isArray(fila) ? (fila as PasoGuardado[]) : [];
  } catch (x) {
    console.warn('sin señal: la fila guardada no se pudo leer', x);
    return [];
  }
}

const escribir = (fila: readonly PasoGuardado[]) =>
  fila.length
    ? almacenTelefono.guardar(LLAVE_FILA, JSON.stringify(fila))
    : almacenTelefono.borrar(LLAVE_FILA);

export const leerFila = () => enTurno(leer);

/** Guarda un paso (uno por viaje y paso: deslizar dos veces no lo duplica). */
export const guardarPaso = (p: PasoGuardado) =>
  enTurno(async () => {
    const fila = (await leer()).filter(
      (q) => !(q.operacionId === p.operacionId && q.paso === p.paso),
    );
    fila.push(p);
    await escribir(fila);
    return fila;
  });

/**
 * C-VIAJE-SIN-SENAL-COMPLETO (22 dic 2026): lo que tiene que salir ANTES que los pasos (los puntos del
 * GPS guardados sin internet, que fija la tarea de ubicación). Así el viaje recibe su camino antes de
 * que el «terminar» lo cierre. Si falla, los pasos salen igual.
 */
let antesDeLosPasos: (() => Promise<void>) | null = null;
export function fijarAntesDeLosPasos(f: (() => Promise<void>) | null) {
  antesDeLosPasos = f;
}

/** Manda la fila en orden; lo que no sale por falta de señal sigue guardado. */
export const sincronizarFila = (api: ApiPasos): Promise<ResultadoFilaSinSenal> =>
  enTurno(async () => {
    const fila = await leer();
    if (!fila.length) return { fila, enviados: 0, devuelto: null };
    await antesDeLosPasos?.().catch((x: unknown) =>
      console.warn('sin señal: los puntos guardados todavía no salen', x),
    );
    const r = await enviarPasosGuardados(fila, async (p) => {
      if (p.fotoUri) {
        try {
          const foto = await (await fetch(p.fotoUri)).blob();
          await api.subirFoto(foto, `/datos/conductor/operaciones/${p.operacionId}/foto-paquete`);
        } catch (x) {
          // Sin señal todavía: se espera. Si la foto ya no está o el servidor no la quiso, el paso
          // sale igual (el servidor lo deja marcado para el equipo).
          if (seReintenta(x) && (x as { estado?: unknown } | null)?.estado !== undefined) throw x;
          console.warn('sin señal: la foto guardada del paquete no se pudo subir', x);
        }
      }
      await api.pedir(
        'POST',
        `/datos/conductor/operaciones/${p.operacionId}/${p.paso}`,
        { ...p.cuerpo, sinSenal: pruebaDePaso(p, Date.now()) },
        { cabeceras: { 'idempotency-key': p.clave } },
      );
    });
    await escribir(r.fila);
    return r;
  });

/**
 * C-RED-NO-SE-CUELGA (22 dic 2026): la fila sale también con la app detrás, desde la tarea de
 * ubicación de fondo (con la app detrás Android detiene los relojes de JavaScript y el intento de cada
 * 7 s de la pantalla no corre). Un paso con foto se deja para cuando la app esté delante: la subida de
 * la foto necesita la pantalla. Devuelve cuántos pasos salieron.
 */
let ultimoIntentoFondo: number | null = null;
export async function vaciarFilaDesdeFondo(
  api: Pick<ApiPasos, 'pedir'>,
  ahora = Date.now(),
): Promise<number> {
  if (!tocaVaciarFilaDesdeFondo(ultimoIntentoFondo, ahora)) return 0;
  ultimoIntentoFondo = ahora;
  const r = await sincronizarFila({
    pedir: api.pedir,
    // Error de «sin conexión»: el paso con foto y los siguientes esperan a la app delante.
    subirFoto: () =>
      Promise.reject(Object.assign(new Error('foto con la app delante'), { estado: 0 })),
  }).catch((x: unknown) => {
    console.warn('sin señal: la fila no salió desde el fondo', x);
    return null;
  });
  return r?.enviados ?? 0;
}

/** El último viaje que dio el servidor (null lo borra). */
export async function guardarViajeLocal(viaje: { id: string } | null) {
  try {
    if (!viaje) await almacenTelefono.borrar(LLAVE_VIAJE);
    else await almacenTelefono.guardar(LLAVE_VIAJE, JSON.stringify({ en: Date.now(), viaje }));
  } catch (x) {
    console.warn('sin señal: el viaje no se pudo guardar en el teléfono', x);
  }
}

export async function leerViajeLocal<V>(): Promise<V | null> {
  try {
    const crudo = await almacenTelefono.leer(LLAVE_VIAJE);
    if (!crudo) return null;
    const g = JSON.parse(crudo) as { en?: number; viaje?: V };
    if (!g.viaje || typeof g.en !== 'number' || Date.now() - g.en > VIAJE_GUARDADO_VALE_MS)
      return null;
    return g.viaje;
  } catch (x) {
    console.warn('sin señal: el viaje guardado no se pudo leer', x);
    return null;
  }
}

/** La lectura del GPS como la guarda la fila. */
export const lecturaDe = (p: {
  coords: { latitude: number; longitude: number; accuracy: number | null };
  timestamp: number;
  mocked?: boolean;
}): LecturaPaso => ({
  lat: p.coords.latitude,
  lng: p.coords.longitude,
  precisionM: p.coords.accuracy ?? null,
  tomadaEn: p.timestamp,
  ...(p.mocked === true ? { simulada: true } : {}),
});

const CADA_MS = 7000;

/**
 * La fila en la pantalla de inicio: se lee al abrir, se intenta mandar cada pocos segundos mientras
 * tenga algo y, cuando sale, avisa para releer el estado. `devuelto` es lo que dijo el servidor si
 * un paso no correspondía (se muestra una vez, con sus palabras).
 */
export function useFilaSinSenal(api: ApiPasos, alEnviar: () => void) {
  const [fila, setFila] = useState<PasoGuardado[]>([]);
  const [devuelto, setDevuelto] = useState<ResultadoFilaSinSenal['devuelto']>(null);
  const [enviado, setEnviado] = useState(false);
  const avisar = useRef(alEnviar);
  useEffect(() => {
    avisar.current = alEnviar;
  }, [alEnviar]);
  useEffect(() => {
    void leerFila().then(setFila);
  }, []);
  const sincronizar = useCallback(async () => {
    const r = await sincronizarFila(api).catch((x: unknown) => {
      console.warn('sin señal: el envío de la fila falló', x);
      return null;
    });
    if (!r) return;
    setFila(r.fila);
    if (r.devuelto) setDevuelto(r.devuelto);
    if (r.enviados && !r.fila.length && !r.devuelto) setEnviado(true);
    if (r.enviados || r.devuelto) avisar.current();
  }, [api]);
  const pendientes = fila.length;
  useEffect(() => {
    if (!pendientes) return;
    const r = setInterval(() => void sincronizar(), CADA_MS);
    return () => clearInterval(r);
  }, [pendientes, sincronizar]);
  // C-RED-NO-SE-CUELGA: al volver la app al frente se manda en el momento (y se relee lo que la tarea
  // de fondo ya haya mandado), sin esperar al siguiente intento de 7 s.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') void sincronizar();
    });
    return () => sub.remove();
  }, [sincronizar]);
  const alGuardar = useCallback((nueva: PasoGuardado[]) => {
    setFila(nueva);
    setDevuelto(null);
    setEnviado(false);
  }, []);
  return {
    fila,
    devuelto,
    enviado,
    alGuardar,
    sincronizar,
    cerrarAviso: useCallback(() => {
      setDevuelto(null);
      setEnviado(false);
    }, []),
  };
}
