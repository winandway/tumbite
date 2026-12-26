import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { CANAL_AVISOS, type LecturaInicio } from '@tumbite/compartido';
import { avisoCorto, callarAvisoCorto } from '../sonidoOferta';
import { crearRecordatorio } from './recordatorioLogica';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR: el recordatorio de verdad. Con la app a la vista, sonido y vibración
 * (la franja la pinta `ViajeSinIniciar`); detrás (Google Maps, pantalla apagada), una notificación por
 * el canal de siempre. Reutiliza el tono de las ofertas: ningún archivo de sonido nuevo.
 */
const LLAVE = 'divoox.viaje-sin-iniciar';
const ID_AVISO = 'divoox-viaje-sin-iniciar';

/** La pregunta al servidor la pone `ubicacionFondo` (tiene la sesión y los topes de espera). */
let preguntaSigue: (viajeId: string) => Promise<boolean> = async () => true;
export function fijarPreguntaSigue(f: typeof preguntaSigue) {
  preguntaSigue = f;
}

const recordatorio = crearRecordatorio({
  delante: () => AppState.currentState === 'active',
  avisarDelante: avisoCorto,
  avisarDetras(v) {
    if (Platform.OS === 'web') return;
    // Con el mismo identificador: el aviso nuevo reemplaza al anterior, no se amontonan.
    void Notifications.scheduleNotificationAsync({
      identifier: ID_AVISO,
      content: {
        title: v.textos.titulo,
        body: v.textos.cuerpo,
        sound: true,
        data: { tipo: 'viaje', viajeId: v.viajeId },
        priority: Notifications.AndroidNotificationPriority.MAX,
      },
      trigger: { channelId: CANAL_AVISOS },
    }).catch((e: unknown) => console.warn('viaje sin iniciar: el aviso no salió', e));
  },
  sigue: (viajeId) => preguntaSigue(viajeId),
  callar() {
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

/** Una lectura del GPS como la da expo-location (la pantalla y la tarea de fondo). */
export function lecturaParaRecordatorio(p: {
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    speed: number | null;
  };
  timestamp: number;
}): void {
  const l: LecturaInicio = {
    lat: p.coords.latitude,
    lng: p.coords.longitude,
    en: p.timestamp,
    precisionM: p.coords.accuracy,
    velocidad: p.coords.speed,
  };
  void recordatorio
    .lectura(l)
    .catch((e: unknown) => console.warn('viaje sin iniciar: la lectura no se revisó', e));
}

/** ¿Va rodando sin haber iniciado? (la franja de la pantalla). */
export const useRodandoSinIniciar = () =>
  useSyncExternalStore(recordatorio.alCambiar, recordatorio.rodando, recordatorio.rodando);
