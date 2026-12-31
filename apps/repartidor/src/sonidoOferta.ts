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
  remove(): void;
  release(): void;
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
      // Respondió o venció mientras se preparaba: no se queda con nadie que lo apague.
      if (!quiereSonar) {
        soltar(p);
        return null;
      }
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

/**
 * C-OFERTA-NO-SE-QUEDA-MUDA (28 dic 2026): se suelta, no se pausa. En Android, expo-audio pausa lo que suena
 * al pasar la app atrás y lo vuelve a tocar solo al regresar, aunque aquí ya se hubiera pausado: el tono
 * salía sin oferta y no paraba. `remove` lo saca de esa lista y `release` lo apaga del todo.
 */
function soltar(p: Reproductor) {
  for (const paso of [() => p.pause(), () => p.remove(), () => p.release()])
    try {
      paso();
    } catch (e) {
      console.warn('alarma de oferta: falló un paso al apagar el tono', e);
    }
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

/** La oferta que hay en pantalla. Respondida no suena, ni al frente ni detrás, mientras viaja la respuesta. */
type OfertaViva = {
  id: string;
  venceEn: number;
  idioma: Idioma;
  respondida: 'no' | 'en_camino' | 'si';
};
let ofertaViva: OfertaViva | null = null;
/** La oferta que quedó sonando por su aviso al pasar la app atrás. */
let avisoRepuesto: string | null = null;

type ModuloAviso = NonNullable<(typeof import('@tumbite/oferta-bloqueo'))['OfertaBloqueo']>;
/** El aviso de siempre de la oferta, por su canal; Android lo apaga solo al vencer. */
function ponerAviso(
  modulo: ModuloAviso,
  id: string,
  o: Pick<OfertaViva, 'venceEn' | 'idioma'> | null,
): boolean {
  const en = o?.idioma === 'en';
  return modulo.mostrar(
    id,
    en ? 'You have an offer' : 'Tienes una oferta',
    en ? 'Answer before time runs out.' : 'Responde antes de que se acabe el tiempo.',
    Math.ceil(Math.max(0, (o?.venceEn ?? 0) - Date.now()) / 1000),
    CANAL_OFERTAS,
  );
}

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
    return ponerAviso(OfertaBloqueo, id, ofertaViva);
  } catch (e) {
    console.warn('alarma de oferta: no se pudo sonar por el aviso', e);
    return false;
  }
}

/**
 * C-OFERTA-NO-SE-QUEDA-MUDA: bloqueó la pantalla o se fue a otra app con la oferta viva. El tono propio se
 * calla ahí, así que sigue sonando su aviso, que también la abre encima del bloqueo. Al volver, la alarma
 * propia suena y lo quita.
 */
async function reponerAviso(oferta: OfertaViva) {
  if (Platform.OS !== 'android') return;
  try {
    const { OfertaBloqueo } = await import('@tumbite/oferta-bloqueo');
    // Volvió, respondió o venció mientras tanto.
    if (ofertaViva !== oferta || oferta.respondida === 'si' || AppState.currentState === 'active')
      return;
    // Aceptó encima del bloqueo: está poniendo su clave.
    if (oferta.respondida === 'en_camino' && OfertaBloqueo?.sobreBloqueo()) return;
    if (oferta.venceEn <= Date.now()) return;
    if (
      OfertaBloqueo?.avisoPuesto?.(oferta.id) ||
      (OfertaBloqueo && ponerAviso(OfertaBloqueo, oferta.id, oferta))
    ) {
      avisoRepuesto = oferta.id;
      // C-BURBUJA-DRIVER: si la burbuja está a la vista, también lo dice.
      // Aparte: si la burbuja falla, el aviso de la oferta ya quedó puesto.
      void import('./motorNativo')
        .then((x) => x.ofertaEnBurbuja())
        .catch((e: unknown) => console.warn('burbuja: no se pudo mostrar la oferta', e));
    } else
      console.warn('alarma de oferta: sin su aviso, la oferta quedó sin sonido con la app detrás');
  } catch (e) {
    console.warn('alarma de oferta: no se pudo poner el aviso con la app detrás', e);
  }
}

async function quitarAvisosDeOferta() {
  if (Platform.OS === 'web') return;
  // C-OFERTA-SOBRE-BLOQUEO: el aviso a pantalla completa también se quita (si no, suenan dos).
  const { OfertaBloqueo } = await import('@tumbite/oferta-bloqueo');
  try {
    OfertaBloqueo?.quitar(null);
  } catch (e) {
    console.warn('alarma de oferta: no se pudo quitar el aviso de la oferta', e);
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
      if (quiereSonar && reproductor === p) p.play();
    })().catch((e: unknown) => console.warn('alarma de oferta: no pudo sonar', e));
  },
  callar() {
    quiereSonar = false;
    avisoQuitadoDe = null;
    audioWeb?.pause();
    const p = reproductor;
    reproductor = null;
    if (p) soltar(p);
  },
  vibrar() {
    // C-AUDITIVA-REPARTIDOR: el patrón más largo si marcó dificultad auditiva; aquí se repite.
    Vibration.vibrate(vibracionOferta(), true);
  },
  dejarDeVibrar() {
    Vibration.cancel();
  },
  quitarAviso() {
    avisoRepuesto = null;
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

/**
 * C-OFERTA-NO-SE-QUEDA-MUDA: el seguro. Al irse o volver la app sin ninguna oferta sonando, no queda ningún
 * tono encendido. Se registra antes que las hojas: si hay una oferta viva, su hoja la hace sonar después.
 */
AppState.addEventListener('change', () => {
  if (alarmaOferta.sonando()) return;
  callarAvisoCorto();
  motorReal.callar();
});

/** Con la app a la vista y el servidor diciendo que no hay ninguna oferta: su aviso ya no debe sonar. */
export function callarAvisosDeOfertaVieja() {
  if (AppState.currentState !== 'active' || alarmaOferta.sonando()) return;
  motorReal.quitarAviso?.('');
}

/** Para cerrar sesión o cualquier salida que no pase por la pantalla de la oferta. */
export function pararAlarmaOferta(motivo: MotivoParada = 'sesion') {
  alarmaOferta.parar(motivo);
}

/** Su respuesta no llegó y la hoja sigue ahí: suena otra vez, con el tono al frente o con su aviso detrás. */
export function reanudarOferta(id: string) {
  const oferta = ofertaViva;
  if (oferta?.id !== id || oferta.respondida === 'no') return;
  oferta.respondida = 'no';
  if (AppState.currentState === 'active') alarmaOferta.empezar(id, oferta.venceEn);
  else void reponerAviso(oferta);
}

/**
 * Suena mientras la oferta `id` está en pantalla, hasta `venceEn`: al frente, con la alarma propia; detrás,
 * con el aviso del sistema. Se calla al desmontar (aceptar, rechazar, vencer o retirarse la oferta la
 * quitan de la pantalla).
 */
export function useAlarmaOferta(id: string, venceEn: number, idioma: Idioma) {
  useEffect(() => {
    const esta: OfertaViva = { id, venceEn, idioma, respondida: 'no' };
    ofertaViva = esta;
    // C-OFERTA-SUENA-EN-SEGUNDO-PLANO: detrás suena el aviso del sistema; la alarma propia, solo al
    // frente (detrás sus relojes se frenan y no se callaba al vencer).
    if (AppState.currentState === 'active') alarmaOferta.empezar(id, venceEn);
    else void reponerAviso(esta);
    const sub = AppState.addEventListener('change', (e) => {
      if (ofertaViva !== esta || esta.respondida === 'si') return;
      // C-ACEPTAR-NO-SE-CUELGA: el Aceptar va de camino. Detrás los relojes se frenan y nadie podría
      // hacerla sonar después: sale su aviso ya. Al volver se quita y la hoja lleva la cuenta.
      if (esta.respondida === 'en_camino') {
        if (e !== 'active') void reponerAviso(esta);
        else if (avisoRepuesto === id) motorReal.quitarAviso?.(id);
        return;
      }
      if (e === 'active') alarmaOferta.empezar(id, venceEn);
      else {
        alarmaOferta.parar('fondo', id);
        void reponerAviso(esta);
      }
    });
    return () => {
      sub.remove();
      if (ofertaViva === esta) ofertaViva = null;
      // Se cerró con la app detrás: la alarma propia ya estaba parada y su aviso seguía sonando.
      if (!alarmaOferta.parar('salio', id) && avisoRepuesto === id) motorReal.quitarAviso?.(id);
    };
    // venceEn se fija al llegar la oferta; si cambia, es la misma oferta renovada y sigue sonando.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  // Al tocar aceptar o rechazar se calla en el acto, sin esperar la respuesta del servidor.
  // «Aceptada» es que tocó; hasta «confirmada» el servidor no ha dicho que sí.
  return (motivo: 'aceptada' | 'rechazada' | 'confirmada') => {
    if (ofertaViva?.id === id) ofertaViva.respondida = motivo === 'aceptada' ? 'en_camino' : 'si';
    const parada = alarmaOferta.parar(motivo === 'confirmada' ? 'aceptada' : motivo, id);
    if (!parada && avisoRepuesto === id) motorReal.quitarAviso?.(id);
  };
}
