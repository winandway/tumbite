import { Platform } from 'react-native';
import { AndroidAudioTypePresets, AudioSession, registerGlobals } from '@livekit/react-native';

/**
 * C-LLAMADA-APP: el audio de la llamada por la app en el celular (iPhone y Android). LiveKit necesita
 * su WebRTC nativo puesto antes de abrir una sala; se pone una sola vez, al cargar la pantalla del
 * viaje. La llamada sale por el auricular (como una llamada normal) y el botón «Altavoz» la cambia.
 */
registerGlobals();

export const hayAltavoz = true;

export async function empezarAudio() {
  await AudioSession.configureAudio({
    android: {
      preferredOutputList: ['bluetooth', 'headset', 'earpiece', 'speaker'],
      audioTypeOptions: AndroidAudioTypePresets.communication,
    },
    ios: { defaultOutput: 'earpiece' },
  });
  await AudioSession.startAudioSession();
}

/** En el celular, el audio del otro lo saca solo el WebRTC nativo: aquí no hay nada que enganchar. */
export function escucharAlOtro(sala: unknown): () => void {
  void sala;
  return () => undefined;
}

export async function terminarAudio() {
  await AudioSession.stopAudioSession();
}

export async function usarAltavoz(si: boolean) {
  await AudioSession.selectAudioOutput(
    Platform.OS === 'ios' ? (si ? 'force_speaker' : 'default') : si ? 'speaker' : 'earpiece',
  );
}
