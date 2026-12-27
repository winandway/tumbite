import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * C-CAMILA-ESCUCHA — los audios de esta carpeta son SINTÉTICOS (la voz de la computadora, pasada a
 * OGG/Opus mono como la nota de voz de WhatsApp, una con ruido de calle agregado y una en silencio).
 * Ninguno es de una persona real. Solo los usan las pruebas.
 */
export type AudioDePrueba =
  | 'es-no-me-cae-la-carrera'
  | 'es-recargue'
  | 'es-recargue-con-ruido'
  | 'en-cannot-go-online'
  | 'silencio';

export const audioDePrueba = (nombre: AudioDePrueba) =>
  new Uint8Array(readFileSync(join(dirname(fileURLToPath(import.meta.url)), `${nombre}.ogg`)));

/** El mismo audio, pero diciendo en su última página que dura `segundos` (para probar el tope de duración). */
export function conDuracion(audio: Uint8Array, segundos: number) {
  const copia = new Uint8Array(audio);
  for (let i = copia.length - 27; i >= 0; i--) {
    if (
      copia[i] === 0x4f &&
      copia[i + 1] === 0x67 &&
      copia[i + 2] === 0x67 &&
      copia[i + 3] === 0x53
    ) {
      new DataView(copia.buffer, i + 6, 8).setBigUint64(0, BigInt(segundos * 48_000), true);
      return copia;
    }
  }
  throw new Error('no es un OGG');
}
