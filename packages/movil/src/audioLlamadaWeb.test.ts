// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RoomEvent } from 'livekit-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { escucharAlOtro, terminarAudio } from './audioLlamada.web';

/**
 * C-LLAMADA-WEB (27 dic 2026, todos los países): en la web la llamada conectaba y el otro no se oía,
 * porque nadie enganchaba su voz a la página.
 */
function salaDeMentira() {
  const oyen = new Map<string, (x?: unknown) => void>();
  const sala = {
    canPlaybackAudio: true,
    startAudio: vi.fn(async () => undefined),
    on: (e: string, f: (x?: unknown) => void) => void oyen.set(e, f),
  };
  return { sala, avisa: (e: string, x?: unknown) => oyen.get(e)?.(x) };
}
function pistaDeVoz(kind = 'audio') {
  const e = document.createElement('audio');
  e.pause = vi.fn();
  return { kind, e, attach: vi.fn(() => e), detach: vi.fn(() => [e]) };
}
const audios = () => document.querySelectorAll('audio').length;

afterEach(() => terminarAudio());

describe('C-LLAMADA-WEB · el otro se oye en el navegador', () => {
  it('la voz que llega se engancha a la página, y al colgar se suelta', async () => {
    const { sala, avisa } = salaDeMentira();
    escucharAlOtro(sala as never);
    const voz = pistaDeVoz();
    avisa(RoomEvent.TrackSubscribed, voz);
    expect(voz.attach).toHaveBeenCalled();
    expect(audios()).toBe(1);
    await terminarAudio();
    expect(audios()).toBe(0);
  });

  it('si el otro apaga su voz se quita, y lo que no es voz no se engancha', () => {
    const { sala, avisa } = salaDeMentira();
    escucharAlOtro(sala as never);
    const voz = pistaDeVoz();
    avisa(RoomEvent.TrackSubscribed, voz);
    avisa(RoomEvent.TrackUnsubscribed, voz);
    expect(audios()).toBe(0);
    const video = pistaDeVoz('video');
    avisa(RoomEvent.TrackSubscribed, video);
    expect(video.attach).not.toHaveBeenCalled();
  });

  it('si el navegador pide un toque para sonar, suena con el siguiente; después de colgar, no', async () => {
    const { sala, avisa } = salaDeMentira();
    escucharAlOtro(sala as never);
    document.body.click();
    expect(sala.startAudio).not.toHaveBeenCalled();
    sala.canPlaybackAudio = false;
    avisa(RoomEvent.AudioPlaybackStatusChanged);
    document.body.click();
    expect(sala.startAudio).toHaveBeenCalledTimes(1);
    await terminarAudio();
    document.body.click();
    expect(sala.startAudio).toHaveBeenCalledTimes(1);
  });

  it('la pantalla de la llamada lo engancha antes de conectar', () => {
    const pantalla = readFileSync(join(import.meta.dirname, 'LlamadaPorApp.tsx'), 'utf8');
    const engancha = pantalla.indexOf('escucharAlOtro(r)');
    expect(engancha).toBeGreaterThan(0);
    expect(engancha).toBeLessThan(pantalla.indexOf('r.connect('));
  });
});
