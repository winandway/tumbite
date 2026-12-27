import { AppState, Platform } from 'react-native';
import { SONIDO_CANAL, etiquetaLlamada } from '@tumbite/compartido';
import {
  TIMBRE_PROPIO,
  empezarTimbre,
  estaTimbrando,
  llamadaDelAviso,
  terminarTimbre,
} from './timbreLlamadaRegla';

/**
 * C-LLAMADA-SUENA (27 dic 2026) — todos los países. El timbre de la llamada con la app ABIERTA (antes solo
 * vibraba). Es un aviso que pone la propia app por el canal de las llamadas: respeta el modo silencio, no
 * pide ningún permiso nuevo y callar es quitarlo. Si el del servidor ya está sonando, no se pone otro. Sin
 * permiso de avisos no suena: queda la vibración, como antes. En la web, un tono hecho en el navegador.
 */

/** Un aviso que ya venía en camino puede aparecer justo después de callar: se vuelve a mirar. */
const REPASO_MS = 1000;

/** Empieza a timbrar por esa llamada. Devuelve cómo callarla (al instante, y las veces que sea). */
export function sonarLlamada(id: string, texto: { titulo: string; cuerpo: string }): () => void {
  if (Platform.OS === 'web') return timbreWeb();
  empezarTimbre(id);
  let espera: { remove(): void } | null = null;
  const poner = () =>
    void ponerAviso(id, texto).catch((e: unknown) =>
      console.warn('llamada: no se pudo poner el timbre; queda la vibración', e),
    );
  // Detrás suena el aviso del servidor; el de la app, al volver al frente si la llamada sigue.
  if (AppState.currentState === 'active') poner();
  else
    espera = AppState.addEventListener('change', (e) => {
      if (e !== 'active') return;
      espera?.remove();
      espera = null;
      poner();
    });
  let callada = false;
  return () => {
    if (callada) return;
    callada = true;
    espera?.remove();
    terminarTimbre(id);
    const quitar = () =>
      void quitarAvisos(id).catch((e: unknown) =>
        console.warn('llamada: no se pudo quitar el aviso', e),
      );
    quitar();
    setTimeout(quitar, REPASO_MS);
  };
}

async function avisosDe(id: string) {
  const N = await import('expo-notifications');
  const puestos = await N.getPresentedNotificationsAsync();
  return {
    N,
    suyos: puestos.filter(
      (a) => llamadaDelAviso(a.request.content.data as Record<string, unknown> | null) === id,
    ),
  };
}

async function ponerAviso(id: string, texto: { titulo: string; cuerpo: string }) {
  const { N, suyos } = await avisosDe(id);
  if (suyos.length || !estaTimbrando(id)) return;
  await N.scheduleNotificationAsync({
    identifier: etiquetaLlamada(id),
    content: {
      title: texto.titulo,
      body: texto.cuerpo,
      sound: SONIDO_CANAL.llamada ?? true,
      data: { tipo: 'llamada_timbre', llamadaApp: id, timbre: TIMBRE_PROPIO },
      priority: N.AndroidNotificationPriority.MAX,
    },
    trigger: Platform.OS === 'android' ? { channelId: 'llamada' } : null,
  });
}

async function quitarAvisos(id: string) {
  // La que volvió a timbrar en este segundo no se toca.
  if (estaTimbrando(id)) return;
  const { N, suyos } = await avisosDe(id);
  await Promise.all(suyos.map((a) => N.dismissNotificationAsync(a.request.identifier)));
}

/** El mismo timbre (dos trinos y una pausa cada 3 s) sin archivo: lo hace el navegador. */
function timbreWeb(): () => void {
  const Contexto = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
  if (!Contexto) return () => undefined;
  try {
    const audio = new Contexto();
    const toque = (desde: number) => {
      const tono = audio.createOscillator();
      const volumen = audio.createGain();
      for (let k = 0; k < 20; k++)
        tono.frequency.setValueAtTime(k % 2 ? 659.3 : 880, desde + k * 0.04);
      volumen.gain.setValueAtTime(0.0001, desde);
      volumen.gain.linearRampToValueAtTime(0.4, desde + 0.02);
      volumen.gain.setValueAtTime(0.4, desde + 0.74);
      volumen.gain.linearRampToValueAtTime(0.0001, desde + 0.8);
      tono.connect(volumen).connect(audio.destination);
      tono.start(desde);
      tono.stop(desde + 0.8);
    };
    const ciclo = () => {
      toque(audio.currentTime + 0.05);
      toque(audio.currentTime + 1.05);
    };
    ciclo();
    const reloj = setInterval(ciclo, 3000);
    return () => {
      clearInterval(reloj);
      if (audio.state !== 'closed') void audio.close().catch(() => undefined);
    };
  } catch (e) {
    console.warn('llamada: este navegador no deja sonar el timbre', e);
    return () => undefined;
  }
}
