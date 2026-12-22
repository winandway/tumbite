import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import type { Api } from '@tumbite/compartido';
import { URL_SERVIDOR, almacenTelefono } from '@tumbite/movil';
import esDespedida from '../../assets/voz/es/despedida.mp3';
import esFin1 from '../../assets/voz/es/fin-1.mp3';
import esFin2 from '../../assets/voz/es/fin-2.mp3';
import esFin3 from '../../assets/voz/es/fin-3.mp3';
import esFin4 from '../../assets/voz/es/fin-4.mp3';
import esFin5 from '../../assets/voz/es/fin-5.mp3';
import esInicio1 from '../../assets/voz/es/inicio-1.mp3';
import esInicio2 from '../../assets/voz/es/inicio-2.mp3';
import esInicio3 from '../../assets/voz/es/inicio-3.mp3';
import esInicio4 from '../../assets/voz/es/inicio-4.mp3';
import esInicio5 from '../../assets/voz/es/inicio-5.mp3';
import esSaludo from '../../assets/voz/es/saludo.mp3';
import enDespedida from '../../assets/voz/en/despedida.mp3';
import enFin1 from '../../assets/voz/en/fin-1.mp3';
import enFin2 from '../../assets/voz/en/fin-2.mp3';
import enFin3 from '../../assets/voz/en/fin-3.mp3';
import enFin4 from '../../assets/voz/en/fin-4.mp3';
import enFin5 from '../../assets/voz/en/fin-5.mp3';
import enInicio1 from '../../assets/voz/en/inicio-1.mp3';
import enInicio2 from '../../assets/voz/en/inicio-2.mp3';
import enInicio3 from '../../assets/voz/en/inicio-3.mp3';
import enInicio4 from '../../assets/voz/en/inicio-4.mp3';
import enInicio5 from '../../assets/voz/en/inicio-5.mp3';
import enSaludo from '../../assets/voz/en/saludo.mp3';
import {
  type IdiomaVoz,
  type PiezaVoz,
  idiomaDeVoz,
  momentoDelPaso,
  nombreConVoz,
  piezasDeVoz,
  viajeConPasajero,
} from './vozLogica';

/**
 * C-VOZ-BIENVENIDA (22 dic 2026, Richard; todos los países) — el motor de la voz de Driver.
 * - Qué suena lo decide `vozLogica.ts`; aquí solo se toca, con expo-audio.
 * - Mientras habla, baja la música de las otras apps (foco de audio «duck», como las indicaciones de
 *   Google Maps o Waze) y la devuelve al terminar. Respeta el volumen del teléfono.
 * - Encendida de fábrica. El conductor la apaga en Cuenta («Voz de bienvenida») o con la bocina de la
 *   pantalla del viaje; las dos son la misma preferencia, guardada en su cuenta y en el teléfono.
 * - Nada de esto puede frenar el viaje: si el audio falla, se calla y el paso sigue.
 */

const EMPAQUETADOS: Record<IdiomaVoz, Record<string, number>> = {
  es: {
    saludo: esSaludo,
    despedida: esDespedida,
    'inicio-1': esInicio1,
    'inicio-2': esInicio2,
    'inicio-3': esInicio3,
    'inicio-4': esInicio4,
    'inicio-5': esInicio5,
    'fin-1': esFin1,
    'fin-2': esFin2,
    'fin-3': esFin3,
    'fin-4': esFin4,
    'fin-5': esFin5,
  },
  en: {
    saludo: enSaludo,
    despedida: enDespedida,
    'inicio-1': enInicio1,
    'inicio-2': enInicio2,
    'inicio-3': enInicio3,
    'inicio-4': enInicio4,
    'inicio-5': enInicio5,
    'fin-1': enFin1,
    'fin-2': enFin2,
    'fin-3': enFin3,
    'fin-4': enFin4,
    'fin-5': enFin5,
  },
};

export const LLAVE_VOZ_VIAJE = 'divoox-voz-bienvenida';
export const RUTA_VOZ_VIAJE = '/datos/conductor/voz-viaje';

// ── La preferencia (una para Cuenta y para la bocina) ──────────────────────────────────────────
let activa = true;
let leida = false;
const oyentes = new Set<(a: boolean) => void>();

function anunciar() {
  for (const o of oyentes) o(activa);
}

/** Lee la preferencia: primero el teléfono (sirve sin señal) y después la cuenta. */
export async function cargarVozViaje(api: Api): Promise<void> {
  if (!leida) {
    const local = await Promise.resolve(almacenTelefono.leer(LLAVE_VOZ_VIAJE)).catch(() => null);
    if (local === '0' || local === '1') activa = local === '1';
    leida = true;
    anunciar();
  }
  const r = await api.pedir<{ activa?: boolean }>('GET', RUTA_VOZ_VIAJE).catch(() => null);
  if (typeof r?.activa === 'boolean' && r.activa !== activa) {
    activa = r.activa;
    void Promise.resolve(almacenTelefono.guardar(LLAVE_VOZ_VIAJE, activa ? '1' : '0')).catch(
      () => undefined,
    );
    anunciar();
  }
}

export async function cambiarVozViaje(api: Api, nueva: boolean): Promise<void> {
  activa = nueva;
  anunciar();
  if (!nueva) callar();
  void Promise.resolve(almacenTelefono.guardar(LLAVE_VOZ_VIAJE, nueva ? '1' : '0')).catch(
    () => undefined,
  );
  await api.pedir('PUT', RUTA_VOZ_VIAJE, { activa: nueva });
}

export function useVozViaje(api: Api): { activa: boolean; cambiar: (v: boolean) => Promise<void> } {
  const [valor, setValor] = useState(activa);
  useEffect(() => {
    oyentes.add(setValor);
    void cargarVozViaje(api).catch(() => undefined);
    return () => {
      oyentes.delete(setValor);
    };
  }, [api]);
  return { activa: valor, cambiar: (v) => cambiarVozViaje(api, v) };
}

// ── El reproductor ─────────────────────────────────────────────────────────────────────────────
type Reproductor = {
  play(): void;
  pause(): void;
  seekTo(segundos: number): Promise<void>;
  remove(): void;
  volume: number;
  isLoaded: boolean;
  addListener(
    evento: 'playbackStatusUpdate',
    f: (s: { didJustFinish?: boolean; isLoaded?: boolean }) => void,
  ): { remove(): void };
};
type ModuloAudio = {
  createAudioPlayer(fuente: number | { uri: string }): Reproductor;
  setAudioModeAsync(m: Record<string, unknown>): Promise<void>;
};

let modulo: ModuloAudio | null = null;
let sonando: Reproductor | null = null;
let turno = 0;
/** El nombre del pasajero que viene, ya cargado (se pide mientras el conductor va a buscarlo). */
const nombresListos = new Map<string, Reproductor>();

async function audio(): Promise<ModuloAudio | null> {
  if (Platform.OS === 'web') return null;
  modulo ??= (await import('expo-audio').catch(() => null)) as unknown as ModuloAudio | null;
  return modulo;
}

function fuenteDe(p: PiezaVoz): number | { uri: string } | null {
  if (p.tipo === 'nombre') return { uri: `${URL_SERVIDOR}${p.ruta}` };
  return EMPAQUETADOS[p.idioma][p.archivo] ?? null;
}

function callar() {
  turno++;
  try {
    sonando?.pause();
  } catch {
    /* ya estaba parado */
  }
}

/** Toca un audio y espera a que termine (o a 12 s, por si el teléfono no avisa). */
function tocar(r: Reproductor, miTurno: number): Promise<void> {
  return new Promise((listo) => {
    if (miTurno !== turno) return listo();
    sonando = r;
    const fin = () => {
      clearTimeout(tope);
      sub.remove();
      listo();
    };
    const tope = setTimeout(fin, 12_000);
    const sub = r.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) fin();
    });
    r.volume = 1;
    // Un nombre ya tocado (el paso se repitió) vuelve al principio.
    void Promise.resolve(r.seekTo(0))
      .catch(() => undefined)
      .finally(() => r.play());
  });
}

async function decir(piezas: PiezaVoz[]) {
  const a = await audio();
  if (!a) return;
  const miTurno = ++turno;
  // Baja la música de las otras apps mientras habla (Android: foco «may duck»; iPhone: duckOthers).
  await a
    .setAudioModeAsync({ interruptionMode: 'duckOthers', playsInSilentMode: true })
    .catch(() => undefined);
  try {
    for (const p of piezas) {
      if (miTurno !== turno || !activa) break;
      const listo = p.tipo === 'nombre' ? nombresListos.get(p.ruta) : undefined;
      // Un nombre que no alcanzó a cargar (sin señal) no se espera: se dice la frase sin él.
      if (p.tipo === 'nombre' && !listo?.isLoaded) continue;
      const fuente = fuenteDe(p);
      const r = listo ?? (fuente == null ? null : a.createAudioPlayer(fuente));
      if (!r) continue;
      await tocar(r, miTurno);
      if (!listo) r.remove();
    }
  } catch (e) {
    console.warn('voz de bienvenida: no sonó', e);
  } finally {
    sonando = null;
    // Devuelve el audio como lo usa la alarma de ofertas (sin foco: la música vuelve a su volumen).
    await a
      .setAudioModeAsync({ interruptionMode: 'mixWithOthers', playsInSilentMode: true })
      .catch(() => undefined);
  }
}

type ViajeVoz = {
  id: string;
  servicio_id?: string | null;
  pasajero?: string | null;
  voz_idioma?: string | null;
};

/**
 * La única llamada desde la pantalla del viaje: después de que un paso sale bien.
 * «iniciar» → bienvenida; «terminar» (terminado) → despedida. Cualquier otro paso no habla.
 */
export function avisarVozDelPaso(
  nombrePaso: string,
  final: string | undefined,
  viaje: ViajeVoz,
  idiomaDriver: string,
): void {
  const momento = momentoDelPaso(nombrePaso, final);
  if (!momento || !activa || !viajeConPasajero(viaje.servicio_id)) return;
  const idioma = idiomaDeVoz(viaje.voz_idioma, idiomaDriver);
  const piezas = piezasDeVoz({ momento, idioma, nombre: viaje.pasajero, viajeId: viaje.id });
  void decir(piezas).finally(() => {
    if (momento === 'fin') soltarNombres();
  });
}

/** Mientras va a buscar al pasajero, deja listo el audio de su nombre (si hay). Sin señal, nada. */
export function prepararNombreDelViaje(viaje: ViajeVoz, idiomaDriver: string): void {
  if (!activa || !viajeConPasajero(viaje.servicio_id)) return;
  const idioma = idiomaDeVoz(viaje.voz_idioma, idiomaDriver);
  const clave = nombreConVoz(viaje.pasajero, idioma);
  if (!clave) return;
  void audio().then((a) => {
    if (!a) return;
    for (const momento of ['saludo', 'despedida']) {
      const ruta = `/datos/voz/${idioma}/${clave}-${momento}.mp3`;
      if (nombresListos.has(ruta)) continue;
      try {
        nombresListos.set(ruta, a.createAudioPlayer({ uri: `${URL_SERVIDOR}${ruta}` }));
      } catch {
        /* sin audio en este teléfono */
      }
    }
  });
}

function soltarNombres() {
  for (const r of nombresListos.values()) {
    try {
      r.remove();
    } catch {
      /* ya suelto */
    }
  }
  nombresListos.clear();
}
