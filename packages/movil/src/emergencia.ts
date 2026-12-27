import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

/**
 * C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026, Gerencia) — todos los países · Divoox y Driver. En una
 * emergencia el marcador se abre en el MISMO toque: no espera al servidor, ni a la ubicación, ni a la
 * red. El aviso al equipo sale a la vez, por su cuenta, y se repite si no llega.
 *
 * Antes la app esperaba la respuesta del servidor para saber a qué número marcar: hasta 30 segundos en
 * Driver y 38 en Divoox, con la persona en peligro mirando una pantalla quieta.
 */

/** Lo que se espera a cada intento antes de lanzar otro (el anterior sigue vivo y también vale). */
export const TOPE_AVISO_MS = 10_000;
/** Cuando un intento falla enseguida (sin señal), lo que se espera para el siguiente. */
export const PAUSA_AVISO_MS = 2_000;
export const INTENTOS_AVISO = 3;

/**
 * Abre el marcador del teléfono con el número. Va SIEMPRE antes que cualquier otra cosa y sin `await`:
 * es lo primero que hace el toque.
 */
export function abrirMarcador(numero: string): void {
  Linking.openURL(`tel:${numero}`).catch((x: unknown) =>
    console.warn('emergencia: no se abrió el marcador', x),
  );
}

/**
 * Avisa al equipo sin rendirse a la primera. Un servidor que no contesta nunca cuenta como fallo: a los
 * `TOPE_AVISO_MS` sale otro intento sin cortar el anterior (cortarlo podría tumbar un aviso que ya iba
 * en camino). La primera respuesta buena, venga de cuál venga, confirma; aunque llegue después de haber
 * dicho que no se pudo.
 *
 * Devuelve cómo dejar de repetir (un toque nuevo empieza su propia cuenta).
 */
export function avisarConReintento<R>(
  enviar: () => Promise<R>,
  al: { llegar: (r: R) => void; fallar: () => void },
): () => void {
  let llego = false;
  let parado = false;
  let lanzados = 0;
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const seguir = () => {
    if (llego || parado) return;
    if (lanzados < INTENTOS_AVISO) return lanzar();
    parado = true;
    al.fallar();
  };
  const lanzar = () => {
    const este = ++lanzados;
    reloj = setTimeout(seguir, TOPE_AVISO_MS);
    // Sale en este mismo instante: al abrirse el marcador la app pasa atrás y sus relojes se duermen.
    enviar().then(
      (r) => {
        if (llego) return;
        llego = true;
        clearTimeout(reloj);
        al.llegar(r);
      },
      (x: unknown) => {
        console.warn(`emergencia: el aviso al equipo falló (intento ${este})`, x);
        // Solo manda el último intento: uno viejo que falla tarde no adelanta nada.
        if (llego || parado || este !== lanzados) return;
        clearTimeout(reloj);
        if (este === INTENTOS_AVISO) seguir();
        else reloj = setTimeout(seguir, PAUSA_AVISO_MS);
      },
    );
  };
  lanzar();
  return () => {
    parado = true;
    clearTimeout(reloj);
  };
}

/** Lo que acompaña a cada envío del MISMO toque: el servidor puede reconocer que es la misma emergencia. */
export type ExtraToque = { cabeceras: { 'idempotency-key': string } };
const claveDelToque = () =>
  `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * El aviso al equipo en una pantalla: `sinAviso` se enciende solo cuando de verdad no se pudo. La promesa
 * dice si llegó (`true`) o si se agotaron los intentos (`false`). Los tres intentos de un toque llevan la
 * misma clave; un toque nuevo, otra.
 */
export function useAvisoEmergencia() {
  const [sinAviso, setSinAviso] = useState(false);
  const parar = useRef<(() => void) | null>(null);
  const avisar = useCallback(
    <R>(enviar: (extra: ExtraToque) => Promise<R>, alLlegar: (r: R) => void): Promise<boolean> =>
      new Promise((fin) => {
        parar.current?.();
        setSinAviso(false);
        const extra: ExtraToque = { cabeceras: { 'idempotency-key': claveDelToque() } };
        parar.current = avisarConReintento(() => enviar(extra), {
          llegar: (r) => {
            setSinAviso(false);
            alLlegar(r);
            fin(true);
          },
          fallar: () => {
            setSinAviso(true);
            fin(false);
          },
        });
      }),
    [],
  );
  /** No lanza más intentos (la persona ya dijo que está bien). Lo que iba en camino no se corta. */
  const dejarDeAvisar = useCallback(() => parar.current?.(), []);
  return { sinAviso, avisar, dejarDeAvisar };
}

/** Lo que el teléfono sabe de su última posición (la forma de expo-location). */
export type LecturaTelefono = {
  coords: { latitude: number; longitude: number };
  timestamp: number;
} | null;
/** Lo que viaja con el aviso. `edadS`: segundos que tiene la lectura; el servidor decide si sirve. */
export type LugarEmergencia = { lat?: number; lng?: number; edadS?: number };

/** La posición con su edad en segundos, contada por el teléfono. */
export function conEdad(p: LecturaTelefono, ahora = Date.now()): LugarEmergencia {
  if (!p) return {};
  return {
    lat: p.coords.latitude,
    lng: p.coords.longitude,
    ...(Number.isFinite(p.timestamp)
      ? { edadS: Math.max(0, Math.round((ahora - p.timestamp) / 1000)) }
      : {}),
  };
}

/** Cada cuánto se refresca la última posición conocida mientras la pantalla está abierta. */
const REFRESCO_MS = 15_000;

/**
 * La última posición conocida, ya leída ANTES del toque: en la emergencia se toma de la memoria y no se
 * espera a nadie (un GPS colgado no frena el aviso). No enciende el GPS ni pide permisos: `leer` es
 * `getLastKnownPositionAsync`.
 */
export function useLugarEmergencia(leer: () => Promise<LecturaTelefono>): () => LugarEmergencia {
  const ultima = useRef<LecturaTelefono>(null);
  const leerActual = useRef(leer);
  useEffect(() => {
    leerActual.current = leer;
  }, [leer]);
  useEffect(() => {
    const refrescar = async () => {
      try {
        ultima.current = (await leerActual.current()) ?? ultima.current;
      } catch (x) {
        // Sin permiso o sin lectura: el aviso sale igual, sin ubicación.
        console.warn('emergencia: no hay una última posición', x);
      }
    };
    void refrescar();
    const reloj = setInterval(() => void refrescar(), REFRESCO_MS);
    return () => clearInterval(reloj);
  }, []);
  return useCallback(() => conEdad(ultima.current), []);
}
