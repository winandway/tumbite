import { AppState, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { URL_SERVIDOR, leerTokenConEstado, versionApp } from '@tumbite/movil';
import { accionPermisoFondo, type CausaCorte, type OrigenCorte } from '@tumbite/compartido';
import { pedirDivulgacion } from './divulgacionFondo';

/**
 * C-CONEXION-CON-PERMISOS y C-ESTADO-DEL-TELEFONO (25 dic 2026) — todos los países · Android.
 * Con qué permisos trabaja el teléfono: la ubicación en «Permitir todo el tiempo» y Driver fuera del
 * ahorro de batería. Se exige al conectarse y se le cuenta al servidor (una vez si cambió, y en cada
 * corte de ubicación), para saber por qué un conductor queda conectado sin ubicación.
 */
export type EstadoTelefono = {
  android: string;
  ubicFondo: boolean;
  batOptimizada: boolean;
  ahorroEnergia?: boolean;
};

/** Lee el estado del teléfono. Si Android no contesta, se da por bueno: nunca se encierra por un error. */
export async function leerEstadoTelefono(): Promise<EstadoTelefono | null> {
  if (Platform.OS !== 'android') return null;
  const Battery = await import('expo-battery');
  const [fondo, optimizada, ahorro] = await Promise.all([
    Location.getBackgroundPermissionsAsync().catch(() => null),
    Battery.isBatteryOptimizationEnabledAsync().catch(() => false),
    Battery.isLowPowerModeEnabledAsync().catch(() => undefined),
  ]);
  return {
    android: String(Platform.Version),
    ubicFondo: fondo ? fondo.granted : true,
    batOptimizada: optimizada,
    ...(ahorro === undefined ? {} : { ahorroEnergia: ahorro }),
  };
}

function cuandoActiva(topeMs = 120_000) {
  if (AppState.currentState === 'active') return Promise.resolve();
  return new Promise<void>((listo) => {
    const t = setTimeout(fin, topeMs);
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') fin();
    });
    function fin() {
      clearTimeout(t);
      sub.remove();
      listo();
    }
  });
}

/**
 * «Permitir todo el tiempo», como condición para conectarse. Primero la divulgación propia (Google
 * Play); con «Continuar», el cuadro del sistema o los ajustes de Driver. Devuelve si quedó concedido.
 */
export async function asegurarUbicacionFondo(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const fondo = await Location.getBackgroundPermissionsAsync().catch(() => null);
  if (!fondo || fondo.granted) return true;
  const accion = accionPermisoFondo(fondo);
  if (!(await pedirDivulgacion(accion))) return false;
  if (accion === 'pedir') await Location.requestBackgroundPermissionsAsync().catch(() => null);
  else await Linking.openSettings().catch(() => undefined);
  await cuandoActiva();
  const despues = await Location.getBackgroundPermissionsAsync().catch(() => null);
  return despues ? despues.granted : true;
}

/** El nombre interno de esta app en la cabecera (el servidor guarda de qué app es cada teléfono). */
const ROL_APP = 'repartidor';
let ultimoInformado = '';

/**
 * Le cuenta al servidor el estado del teléfono. Sin corte, solo si cambió desde la última vez que se
 * informó en este proceso (el servidor además no escribe si es igual). Nunca frena ni lanza.
 */
export async function informarEstadoTelefono(corte?: {
  s: number;
  origen: OrigenCorte;
  causa?: CausaCorte;
}) {
  try {
    const estado = await leerEstadoTelefono();
    if (!estado) return;
    const firma = JSON.stringify(estado);
    if (!corte && firma === ultimoInformado) return;
    const { token } = await leerTokenConEstado();
    if (!token) return;
    const r = await fetch(`${URL_SERVIDOR}/datos/cuentas/dispositivo/estado`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        'x-tumbite-app': `${ROL_APP}/${versionApp()} ${Platform.OS}`,
      },
      body: JSON.stringify({ ...estado, ...(corte ? { corte } : {}) }),
    });
    if (r.ok) ultimoInformado = firma;
  } catch (e) {
    console.warn('estado del teléfono: no se pudo informar', e);
  }
}
