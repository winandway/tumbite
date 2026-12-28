import { AppState } from 'react-native';
import { ErrorApi } from '@tumbite/compartido';

/**
 * C-ACEPTAR-NO-SE-CUELGA (28 dic 2026, medido en el emulador) — todos los países · Driver. Aceptar y Rechazar
 * esperaban hasta treinta segundos por una conexión muerta, casi todo lo que dura la oferta.
 */
export const TOPE_ENVIO_MS = 12_000;
/** Aceptando y sin respuesta a este rato, la oferta vuelve a sonar aunque el envío siga de camino. */
export const VUELVE_A_SONAR_MS = 5_000;

/** Lo que se espera la respuesta: nunca más allá del vencimiento. */
export const topeDelEnvio = (venceEn: number, ahora = Date.now()) =>
  Math.max(0, Math.min(TOPE_ENVIO_MS, venceEn - ahora));

/**
 * Deja de esperar a su tope, pase lo que pase con la red. Con la app detrás Android frena los relojes: al
 * volver al frente se mira la hora. La petición no se aborta: la de último segundo puede estar llegando, y si
 * el servidor dijo que sí, el viaje sale al preguntar.
 */
export function envioConTope<T>(
  topeMs: number,
  idioma: string,
  mandar: () => Promise<T>,
  /** El envío terminó de verdad, aunque ya no se le esperara. */
  alTerminar?: () => void,
): Promise<T> {
  return new Promise<T>((ok, mal) => {
    const limite = Date.now() + topeMs;
    const limpiar = () => {
      clearTimeout(reloj);
      sub.remove();
    };
    const cortar = () => {
      limpiar();
      mal(
        new ErrorApi(
          idioma === 'en'
            ? 'No answer. Check your signal and try again.'
            : 'No hubo respuesta. Revisa tu señal e intenta de nuevo.',
          0,
        ),
      );
    };
    const reloj = setTimeout(cortar, topeMs);
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active' && Date.now() >= limite) cortar();
    });
    mandar().then(
      (r) => {
        limpiar();
        alTerminar?.();
        ok(r);
      },
      (e: unknown) => {
        limpiar();
        alTerminar?.();
        mal(e);
      },
    );
  });
}
