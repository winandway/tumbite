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

/**
 * Se llama antes de conectar la sala: cada pista de voz que llega suena. Devuelve cómo soltar lo de ESA
 * sala: en una lista hay una llamada por flete, y la que se va no puede callar a la que está hablando.
 */
export function escucharAlOtro(sala: Room): () => void {
  let suelta = false;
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
    if (!suelta && !sala.canPlaybackAudio) document.addEventListener('click', alTocar, true);
  };
  sala.on(RoomEvent.TrackSubscribed, (pista) => {
    if (suelta || pista.kind !== 'audio') return;
    const e = pista.attach();
    e.hidden = true;
    document.body.append(e);
    puestos.add(e);
  });
  sala.on(RoomEvent.TrackUnsubscribed, quitar);
  sala.on(RoomEvent.AudioPlaybackStatusChanged, alCambiar);
  return () => {
    suelta = true;
    document.removeEventListener('click', alTocar, true);
    for (const e of puestos) {
      e.pause();
      e.srcObject = null;
      e.remove();
    }
    puestos.clear();
  };
}

export async function terminarAudio() {}

export async function usarAltavoz(si: boolean) {
  void si;
}
