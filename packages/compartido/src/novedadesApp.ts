import type { Idioma } from './idiomas';
import { versionMenor } from './avisoVersion';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard) — todos los países. Qué mejoras de una app se le cuentan a
 * una persona, sin pantalla (se prueba solo). Las escribe el servidor (apps/servidor/src/novedades/, el
 * campo `enApp`); se corrigen sin compilar.
 */
export const MEJORAS_POR_RESUMEN = 3;

/** Una mejora y la versión de la app que la trae. */
export type MejoraDeApp = {
  version: string;
  /** 1 es la más importante. Lo decide quien aprueba el cambio, en el archivo de la novedad. */
  orden: number;
  es: { que: string; donde: string };
  en: { que: string; donde: string };
};

/** Lo que recibe la app para la ventana, ya en su idioma. */
export type RespuestaLoNuevo = { version: string; mejoras: { que: string; donde: string }[] };

/**
 * Las que ganó al pasar de `desde` (sin contarla) a `hasta`: un solo resumen aunque se salte varias
 * versiones, con las más importantes primero y, a igual importancia, la más nueva. Sin `desde` (la primera
 * versión que trae esta ventana), todas hasta `hasta`.
 */
export function mejorasEntre<T extends Pick<MejoraDeApp, 'version' | 'orden'>>(
  lista: readonly T[],
  desde: string | null,
  hasta: string,
  cuantas = MEJORAS_POR_RESUMEN,
): T[] {
  return lista
    .filter((m) => !versionMenor(hasta, m.version) && (!desde || versionMenor(desde, m.version)))
    .sort(
      (a, b) =>
        a.orden - b.orden ||
        (versionMenor(a.version, b.version) ? 1 : versionMenor(b.version, a.version) ? -1 : 0),
    )
    .slice(0, cuantas);
}

export const TEXTOS_LO_NUEVO = {
  es: {
    titulo: 'Lo nuevo en tu app',
    donde: 'Dónde está',
    entendido: 'Entendido',
    contar: 'Contar cómo me va',
    cerrar: 'Cerrar',
    trae: 'Lo que mejora:',
    ahora: 'Actualizar ahora',
    esperar: 'Esperar al wifi',
    esperando:
      'La bajamos cuando tengas wifi y no estés conectado. Google Play te pedirá confirmarla.',
    vaConTuMensaje: 'Va con tu mensaje:',
    aviso: (version: string) => `Lo nuevo en tu app (${version})`,
    grupo: (version: string) => `Lo nuevo en Divoox Driver ${version}`,
  },
  en: {
    titulo: 'What’s new in your app',
    donde: 'Where to find it',
    entendido: 'Got it',
    contar: 'Tell us how it’s going',
    cerrar: 'Close',
    trae: 'What gets better:',
    ahora: 'Update now',
    esperar: 'Wait for Wi-Fi',
    esperando:
      'We’ll download it when you have Wi-Fi and you’re offline in Driver. Google Play will ask you to confirm.',
    vaConTuMensaje: 'Sent with your message:',
    aviso: (version: string) => `What’s new in your app (${version})`,
    grupo: (version: string) => `What’s new in Divoox Driver ${version}`,
  },
} as const;
export const textosLoNuevo = (idioma: Idioma) =>
  idioma === 'en' ? TEXTOS_LO_NUEVO.en : TEXTOS_LO_NUEVO.es;

/** El mismo resumen en texto: el de «Avisos» y el que el Gerente copia a su grupo. */
export function resumenEnTexto(mejoras: RespuestaLoNuevo['mejoras'], idioma: Idioma): string {
  const t = textosLoNuevo(idioma);
  return mejoras.map((m) => `${m.que}\n${t.donde}: ${m.donde}`).join('\n\n');
}
