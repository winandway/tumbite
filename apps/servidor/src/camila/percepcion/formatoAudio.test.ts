import { describe, expect, it } from 'vitest';
import { mirarAudio } from './formatoAudio';
import { audioDePrueba, conDuracion } from './pruebas/audios';

describe('C-CAMILA-ESCUCHA: el formato y la duración salen de los bytes', () => {
  it('la nota de voz (OGG/Opus) dice cuánto dura sin decodificarla', () => {
    const es = mirarAudio(audioDePrueba('es-no-me-cae-la-carrera'));
    expect(es).toMatchObject({ ok: true, formato: 'ogg-opus' });
    // ffprobe midió 6,68 s en este archivo.
    expect(es.ok && es.duracionMs).toBeGreaterThan(6_500);
    expect(es.ok && es.duracionMs).toBeLessThan(6_900);
    const en = mirarAudio(audioDePrueba('en-cannot-go-online'));
    // Lo que dice la última página manda (menos el salto inicial del códec, unos milisegundos).
    const largo = mirarAudio(conDuracion(audioDePrueba('silencio'), 400));
    expect(largo.ok && Math.round((largo.duracionMs ?? 0) / 1000)).toBe(400);
    expect(en.ok && Math.round((en.duracionMs ?? 0) / 100)).toBe(73);
  });

  it('reconoce los otros formatos que WhatsApp admite, sin inventarles duración', () => {
    const con = (inicio: number[], resto = 32) =>
      new Uint8Array([...inicio, ...Array(resto).fill(0)]);
    expect(mirarAudio(con([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]))).toEqual({
      ok: true,
      formato: 'mp4',
      duracionMs: null,
    });
    expect(mirarAudio(con([0x49, 0x44, 0x33]))).toMatchObject({ formato: 'mp3' });
    expect(mirarAudio(con([0xff, 0xfb]))).toMatchObject({ formato: 'mp3' });
    expect(mirarAudio(con([0xff, 0xf1]))).toMatchObject({ formato: 'aac' });
    expect(mirarAudio(con([0x23, 0x21, 0x41, 0x4d, 0x52]))).toMatchObject({ formato: 'amr' });
  });

  it('lo que no es audio, o viene vacío, no pasa', () => {
    expect(mirarAudio(new Uint8Array(0))).toEqual({ ok: false, motivo: 'vacio' });
    expect(
      mirarAudio(new TextEncoder().encode('<html>no soy un audio, soy una página</html>')),
    ).toEqual({ ok: false, motivo: 'formato' });
    // Un PDF con nombre de audio tampoco.
    expect(mirarAudio(new TextEncoder().encode('%PDF-1.7 ................'))).toEqual({
      ok: false,
      motivo: 'formato',
    });
  });
});
