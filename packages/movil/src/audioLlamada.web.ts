import { type RemoteTrack, type Room, RoomEvent } from 'livekit-client';

/**
 * C-LLAMADA-APP: en el navegador (la web de clientes y la de Driver) no hay que preparar el audio y el
 * altavoz lo elige el aparato.
 *
 * C-LLAMADA-WEB (27 dic 2026): pero el sonido del otro SÍ hay que engancharlo a un elemento de la página;
 * sin eso la llamada conecta y no se oye nada.
 */
export const hayAltavoz = false;

export async function empezarAudio() {}

let soltar: (() => void) | null = null;

/** Se llama antes de conectar la sala: cada pista de voz que llega suena, y al colgar se suelta. */
export function escucharAlOtro(sala: Room) {
  soltar?.();
  const puestos = new Set<HTMLMediaElement>();
  const quitar = (pista: RemoteTrack) => {
    for (const e of pista.detach()) {
      e.remove();
      puestos.delete(e);
    }
  };
  // Si el navegador no deja sonar sin un toque (Safari), suena con el siguiente toque.
  const alTocar = () => void sala.startAudio().catch(() => undefined);
  const alCambiar = () => {
    document.removeEventListener('click', alTocar, true);
    if (!sala.canPlaybackAudio) document.addEventListener('click', alTocar, true);
  };
  sala.on(RoomEvent.TrackSubscribed, (pista) => {
    if (pista.kind !== 'audio') return;
    const e = pista.attach();
    e.hidden = true;
    document.body.append(e);
    puestos.add(e);
  });
  sala.on(RoomEvent.TrackUnsubscribed, quitar);
  sala.on(RoomEvent.AudioPlaybackStatusChanged, alCambiar);
  soltar = () => {
    document.removeEventListener('click', alTocar, true);
    for (const e of puestos) {
      e.pause();
      e.srcObject = null;
      e.remove();
    }
    puestos.clear();
    soltar = null;
  };
}

export async function terminarAudio() {
  soltar?.();
}

export async function usarAltavoz(si: boolean) {
  void si;
}
