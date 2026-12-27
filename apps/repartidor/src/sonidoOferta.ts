import { useEffect } from 'react';
import { AppState, Platform, Vibration } from 'react-native';
import { vibracionOferta } from './grandes/accesibilidad';
import { CANAL_OFERTAS, type Idioma } from '@tumbite/compartido';
import {
  crearAlarmaOferta,
  suenaPorElAviso,
  type MotivoParada,
  type MotorAlarma,
} from './alarmaOferta';
import tonoBucle from '../assets/sonidos/oferta_bucle.wav';

/**
 * C-OFERTA-SUENA (8 nov 2026) y C-OFERTA-SUENA-EN-BUCLE (18 nov 2026, Richard; todos los países):
 * la oferta suena fuerte y en bucle, con vibración repetida, todo el tiempo que está en pantalla.
 * En el celular, expo-audio con el tono propio de 2 s en bucle; en la web, el mismo tono con Audio.
 * La lógica de cuándo se calla vive en alarmaOferta.ts (con sus pruebas); aquí solo el motor.
 */

type Reproductor = {
  loop: boolean;
  volume: number;
  play(): void;
  pause(): void;
  seekTo(s: number): Promise<void>;
  addListener(
    e: 'playbackStatusUpdate',
    fn: (s: { playing: boolean; isBuffering?: boolean }) => void,
  ): unknown;
};
let reproductor: Reproductor | null = null;
let preparando: Promise<Reproductor | null> | null = null;
let quiereSonar = false;

function prepararNativo(): Promise<Reproductor | null> {
  if (reproductor) return Promise.resolve(reproductor);
  preparando ??= (async () => {
    try {
      const audio = await import('expo-audio');
      // Suena aunque el teléfono esté en silencio (como la alarma del restaurante). En Android
      // no se llama: cambiaría el modo de audio, que pide un permiso que Driver no lleva.
      if (Platform.OS === 'ios') await audio.setAudioModeAsync({ playsInSilentMode: true });
      const p = audio.createAudioPlayer(tonoBucle) as unknown as Reproductor;
      p.loop = true;
      p.volume = 1;
      // El aviso del sistema se calla solo cuando este tono ya suena de verdad: nunca hay un hueco sin
      // sonido, y si este no llega a sonar, queda el aviso (27 dic 2026, la oferta salía muda).
      p.addListener('playbackStatusUpdate', (s) => {
        // Mientras carga, Android ya dice «playing» sin que se oiga nada.
        if (s.playing && !s.isBuffering) avisoYaSobra();
      });
      reproductor = p;
      return p;
    } catch (e) {
      console.warn('alarma de oferta: sin audio en este teléfono', e);
      return null;
    } finally {
      preparando = null;
    }
  })();
  return preparando;
}

type AudioWeb = { loop: boolean; currentTime: number; play(): Promise<void>; pause(): void };
let audioWeb: AudioWeb | null = null;

function sonarWeb() {
  const Audio = (globalThis as { Audio?: new (src: string) => AudioWeb }).Audio;
  if (!Audio) return;
  try {
    // El mismo tono, servido en la raíz del sitio (apps/panel/public), como la alarma del restaurante.
    audioWeb ??= new Audio('/oferta_bucle.wav');
    audioWeb.loop = true;
    audioWeb.currentTime = 0;
    void audioWeb.play().catch(() => undefined);
  } catch {
    /* sin audio en este navegador: queda la oferta en pantalla y la vibración */
  }
}

/** La alarma propia ya suena con la app a la vista: el aviso del sistema sobra, una vez por oferta. */
let avisoQuitadoDe: string | null = null;
function avisoYaSobra() {
  const id = alarmaOferta.sonando();
  if (!id || id === avisoQuitadoDe || AppState.currentState !== 'active') return;
  avisoQuitadoDe = id;
  motorReal.quitarAviso?.(id);
}

/** Lo que dice el aviso si hay que ponerlo con la app a la vista. */
let avisoDe: { venceEn: number; idioma: Idioma } = { venceEn: 0, idioma: 'es' };

/**
 * C-OFERTA-CON-VOLUMEN-EN-CERO: con el volumen multimedia en cero (o casi), la oferta suena por su aviso:
 * si ya está puesto, se deja; si la app estaba a la vista y no hay ninguno, se pone.
 */
async function sonarPorElAviso(id: string): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const { OfertaBloqueo } = await import('@tumbite/oferta-bloqueo');
    if (!OfertaBloqueo || !suenaPorElAviso(OfertaBloqueo.volumenes?.())) return false;
    // Aceptó o venció mientras tanto: ya no hay nada que hacer sonar.
    if (!quiereSonar || alarmaOferta.sonando() !== id) return true;
    if (OfertaBloqueo.avisoPuesto?.(id)) return true;
    const en = avisoDe.idioma === 'en';
    return OfertaBloqueo.mostrar(
      id,
      en ? 'You have an offer' : 'Tienes una oferta',
      en ? 'Answer before time runs out.' : 'Responde antes de que se acabe el tiempo.',
      Math.ceil(Math.max(0, avisoDe.venceEn - Date.now()) / 1000),
      CANAL_OFERTAS,
    );
  } catch (e) {
    console.warn('alarma de oferta: no se pudo sonar por el aviso', e);
    return false;
  }
}

async function quitarAvisosDeOferta() {
  if (Platform.OS === 'web') return;
  // C-OFERTA-SOBRE-BLOQUEO: el aviso a pantalla completa también se quita (si no, suenan dos).
  const { OfertaBloqueo } = await import('@tumbite/oferta-bloqueo');
  try {
    OfertaBloqueo?.quitar(null);
  } catch {
    /* sin módulo */
  }
  const N = await import('expo-notifications');
  const avisos = await N.getPresentedNotificationsAsync();
  for (const a of avisos) {
    const tipo = (a.request.content.data as { tipo?: unknown } | null)?.tipo;
    if (typeof tipo === 'string' && tipo.startsWith('oferta'))
      await N.dismissNotificationAsync(a.request.identifier);
  }
}

export const motorReal: MotorAlarma = {
  sonar() {
    quiereSonar = true;
    if (Platform.OS === 'web') return sonarWeb();
    // La oferta que suena (sin ella es el aviso corto de «No has iniciado el viaje»).
    const id = alarmaOferta.sonando();
    void (async () => {
      if (id && (await sonarPorElAviso(id))) return;
      const p = await prepararNativo();
      if (!p || !quiereSonar) return;
      await p.seekTo(0);
      if (quiereSonar) p.play();
    })().catch((e: unknown) => console.warn('alarma de oferta: no pudo sonar', e));
  },
  callar() {
    quiereSonar = false;
    avisoQuitadoDe = null;
    audioWeb?.pause();
    reproductor?.pause();
  },
  vibrar() {
    // C-AUDITIVA-REPARTIDOR: el patrón más largo si marcó dificultad auditiva; aquí se repite.
    Vibration.vibrate(vibracionOferta(), true);
  },
  dejarDeVibrar() {
    Vibration.cancel();
  },
  quitarAviso() {
    void quitarAvisosDeOferta().catch((e) =>
      console.warn('alarma de oferta: no se pudo quitar el aviso de la bandeja', e),
    );
  },
};

/** La única alarma de oferta de Driver. */
export const alarmaOferta = crearAlarmaOferta(motorReal);

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR: el mismo tono, unos segundos, para «No has iniciado el viaje». Con una
 * oferta sonando no se mete: ni la pisa ni la calla (hay un solo reproductor).
 */
const AVISO_CORTO_MS = 4_000;
let finAvisoCorto: ReturnType<typeof setTimeout> | null = null;
export function avisoCorto() {
  if (alarmaOferta.sonando()) return;
  if (finAvisoCorto) clearTimeout(finAvisoCorto);
  motorReal.sonar();
  Vibration.vibrate([0, 500, 250, 500, 250, 500]);
  finAvisoCorto = setTimeout(callarAvisoCorto, AVISO_CORTO_MS);
}
export function callarAvisoCorto() {
  if (!finAvisoCorto) return;
  clearTimeout(finAvisoCorto);
  finAvisoCorto = null;
  // Si mientras tanto entró una oferta, el sonido ya es suyo.
  if (alarmaOferta.sonando()) return;
  motorReal.callar();
  motorReal.dejarDeVibrar();
}

/** Con la app a la vista y el servidor diciendo que no hay ninguna oferta: su aviso ya no debe sonar. */
export function callarAvisosDeOfertaVieja() {
  if (AppState.currentState !== 'active' || alarmaOferta.sonando()) return;
  motorReal.quitarAviso?.('');
}

/** Para cerrar sesión o cualquier salida que no pase por la pantalla de la oferta. */
export function pararAlarmaOferta(motivo: MotivoParada = 'sesion') {
  alarmaOferta.parar(motivo);
}

/**
 * Suena mientras la oferta `id` está en pantalla, hasta `venceEn`. Se calla al desmontar (aceptar,
 * rechazar, vencer o retirarse la oferta la quitan de la pantalla) y si la app se va al fondo.
 */
export function useAlarmaOferta(id: string, venceEn: number, idioma: Idioma) {
  useEffect(() => {
    avisoDe = { venceEn, idioma };
    // C-OFERTA-SUENA-EN-SEGUNDO-PLANO: detrás suena el aviso del sistema; la alarma propia, solo al
    // frente (detrás sus relojes se frenan y no se callaba al vencer).
    if (AppState.currentState === 'active') alarmaOferta.empezar(id, venceEn);
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') alarmaOferta.empezar(id, venceEn);
      else alarmaOferta.parar('fondo', id);
    });
    return () => {
      sub.remove();
      alarmaOferta.parar('salio', id);
    };
    // venceEn se fija al llegar la oferta; si cambia, es la misma oferta renovada y sigue sonando.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  // Al tocar aceptar o rechazar se calla en el acto, sin esperar la respuesta del servidor.
  return (motivo: 'aceptada' | 'rechazada') => alarmaOferta.parar(motivo, id);
}
