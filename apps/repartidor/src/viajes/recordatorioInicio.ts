import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import {
  CANAL_AVISOS,
  CANAL_SIN_INICIAR,
  VIBRACION_SIN_INICIAR,
  canalSinIniciar,
  type LecturaInicio,
} from '@tumbite/compartido';
import { avisoCorto, callarAvisoCorto } from '../sonidoOferta';
import { crearRecordatorio } from './recordatorioLogica';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR: el recordatorio de verdad. Con la app a la vista, sonido y vibración
 * (la franja la pinta `ViajeSinIniciar`); detrás (Google Maps, pantalla apagada), una notificación por
 * su propio canal, que suena y vibra. Reutiliza el tono de las ofertas: ningún archivo de sonido nuevo.
 */
const LLAVE = 'divoox.viaje-sin-iniciar';
const ID_AVISO = 'divoox-viaje-sin-iniciar';

/** La pregunta al servidor la pone `ubicacionFondo` (tiene la sesión y los topes de espera). */
let preguntaSigue: (viajeId: string) => Promise<boolean> = async () => true;
export function fijarPreguntaSigue(f: typeof preguntaSigue) {
  preguntaSigue = f;
}

/**
 * El canal se crea aquí, justo antes de usarlo (repetirlo no hace nada): si Android relanzó solo la tarea
 * de fondo, la pantalla que crea los demás canales no llegó a abrirse. Si no se pudo, sale por el de siempre.
 */
async function canalListo(nombre: string): Promise<string> {
  if (Platform.OS !== 'android') return CANAL_AVISOS;
  try {
    await Notifications.setNotificationChannelAsync(
      CANAL_SIN_INICIAR,
      canalSinIniciar(nombre, Notifications.AndroidImportance.MAX),
    );
    return CANAL_SIN_INICIAR;
  } catch (e) {
    console.warn('viaje sin iniciar: no se pudo crear su canal', e);
    return CANAL_AVISOS;
  }
}

/** Cambia cada vez que se calla: un aviso que todavía estaba saliendo ya no sale. */
let turno = 0;

const recordatorio = crearRecordatorio({
  delante: () => AppState.currentState === 'active',
  avisarDelante: avisoCorto,
  ahora: () => Date.now(),
  async avisarDetras(v) {
    if (Platform.OS === 'web') return;
    // Con el mismo identificador: el aviso nuevo reemplaza al anterior, no se amontonan.
    const mio = turno;
    try {
      const channelId = await canalListo(v.textos.titulo);
      if (mio !== turno) return;
      await Notifications.scheduleNotificationAsync({
        identifier: ID_AVISO,
        content: {
          title: v.textos.titulo,
          body: v.textos.cuerpo,
          sound: true,
          vibrate: VIBRACION_SIN_INICIAR,
          data: { tipo: 'viaje', viajeId: v.viajeId },
          priority: Notifications.AndroidNotificationPriority.MAX,
        },
        trigger: { channelId },
      });
    } catch (e) {
      console.warn('viaje sin iniciar: el aviso no salió', e);
    }
  },
  sigue: (viajeId) => preguntaSigue(viajeId),
  callar() {
    turno += 1;
    callarAvisoCorto();
    if (Platform.OS === 'web') return;
    void Notifications.dismissNotificationAsync(ID_AVISO).catch(() => undefined);
  },
  guardar(texto) {
    const p = texto ? AsyncStorage.setItem(LLAVE, texto) : AsyncStorage.removeItem(LLAVE);
    void p.catch((e: unknown) => console.warn('viaje sin iniciar: no se pudo guardar', e));
  },
  leer: () => AsyncStorage.getItem(LLAVE),
});

export const fijarViajeSinIniciar = recordatorio.fijar;

/**
 * Una lectura del GPS como la da expo-location (la pantalla y la tarea de fondo). Nunca falla; termina
 * cuando el aviso, si tocaba, ya salió.
 */
export function lecturaParaRecordatorio(p: {
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    speed: number | null;
  };
  timestamp: number;
}): Promise<void> {
  const l: LecturaInicio = {
    lat: p.coords.latitude,
    lng: p.coords.longitude,
    en: p.timestamp,
    precisionM: p.coords.accuracy,
    velocidad: p.coords.speed,
  };
  return recordatorio
    .lectura(l)
    .catch((e: unknown) => console.warn('viaje sin iniciar: la lectura no se revisó', e));
}

/** ¿Va rodando sin haber iniciado? (la franja de la pantalla). */
export const useRodandoSinIniciar = () =>
  useSyncExternalStore(recordatorio.alCambiar, recordatorio.rodando, recordatorio.rodando);
