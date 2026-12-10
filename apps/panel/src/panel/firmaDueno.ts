import { ErrorApi, type Idioma } from '@tumbite/compartido';

/**
 * C-REGALOS-TOPE-ZONA (9 dic 2026): encender o subir un regalo de zona lo firma solo el dueño, con su
 * motivo. El panel manda el cambio tal cual; si el servidor responde que falta el motivo del dueño
 * (`motivo_dueno`), lo pregunta y lo vuelve a mandar con él. A quien no es el dueño, el servidor le
 * explica en palabras que se lo pida (`firma_dueno`): eso se muestra como cualquier error.
 */
const PREGUNTA = {
  es: 'Este cambio enciende o sube un regalo. Escribe el motivo: queda en la auditoría con tu nombre.',
  en: 'This change turns on or raises a gift. Write the reason: it goes into the audit log with your name.',
};

export const pideMotivoDueno = (x: unknown) =>
  x instanceof ErrorApi && x.datos?.codigo === 'motivo_dueno';

export async function conFirmaDueno<T>(
  enviar: (motivo?: string) => Promise<T>,
  idioma: Idioma,
  preguntar: (texto: string) => string | null = (texto) => window.prompt(texto),
): Promise<T> {
  try {
    return await enviar();
  } catch (x) {
    if (!pideMotivoDueno(x)) throw x;
    const motivo = (preguntar(idioma === 'en' ? PREGUNTA.en : PREGUNTA.es) ?? '').trim();
    if (!motivo) throw x;
    return enviar(motivo);
  }
}
