import { Alert, AppState, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { URL_SERVIDOR, leerTokenGuardado } from '@tumbite/movil';
import {
  colaPuntos,
  debeRearmarServicio,
  esViajeNoEsTuyo,
  cuerpoUbicacion,
  esperaSondeo,
  esSesionTerminada,
  marcarRecibida,
  modoGuardadoAlArrancar,
  paraEnviarUbicacion,
  necesitaExplicacionPrevia,
  tocaMandarSegunModo,
  type ModoRastreo,
} from '@tumbite/compartido';

/**
 * GPS con la pantalla apagada (auditoría final, punto 23; C-GPS-FONDO y C-GPS-PANTALLA-APAGADA,
 * todos los países): mientras el conductor está conectado o tiene un pedido, viaje o ruta en
 * curso, el celular sigue mandando su posición aunque la pantalla esté apagada o la app detrás de
 * Google Maps. Android lo muestra como servicio en primer plano (notificación fija); iOS pide el
 * permiso «Siempre». Sin permiso, sigue funcionando solo con la app abierta, como antes.
 *
 * Android (27 oct 2026): la app NO pide el permiso «todo el tiempo» (ACCESS_BACKGROUND_LOCATION),
 * que Google Play solo aprueba con un video. No hace falta: un servicio en primer plano de tipo
 * ubicación, iniciado con la app abierta y el permiso «mientras se usa la app», sigue recibiendo
 * la posición con la pantalla apagada (Android 10+; así lo documenta expo-location).
 */
export const TAREA_UBICACION = 'tumbite-ubicacion-fondo';

/** C-LATIDO-UBICACION: el último envío desde la tarea (para mandar cada 2 minutos o al moverse). */
let ultimoEnvio: { lat: number; lng: number; en: number } | null = null;
/**
 * C-GPS-PANTALLA-APAGADA: lo fija el inicio con modoRastreo (libre, activo o apagado) y queda
 * guardado. Arranca sin saberse (null): si el sistema relanza la tarea sin abrir la pantalla, se lee
 * el guardado (antes arrancaba en «libre» y con un pedido en curso mandaba cada 250 m).
 */
let modoActual: ModoRastreo | null = null;
const LLAVE_MODO = 'divoox.modo-rastreo';
/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026): sin señal, TODOS los puntos se guardan en el teléfono (antes
 * solo el último, y por 2 minutos) y viajan juntos al volver. Se comparte con la pantalla abierta.
 */
const LLAVE_COLA = 'divoox.cola-gps';
const cola = colaPuntos();
let colaLeida = false;
async function leerCola() {
  if (colaLeida) return;
  colaLeida = true;
  cola.cargar(await AsyncStorage.getItem(LLAVE_COLA).catch(() => null));
}
const guardarCola = () =>
  void AsyncStorage.setItem(LLAVE_COLA, cola.serializar()).catch(() => undefined);

/** El viaje que este conductor lleva ahora (lo fija el inicio); viaja con su ubicación. */
let viajeRastreado: string | null = null;

/**
 * C-SERVICIO-SE-REARMA: si ESTE proceso armó el servicio (con la app delante) y cuándo dio la tarea
 * su última lectura. Tras un cierre del proceso los dos arrancan vacíos y el servicio se rearma.
 */
let armadaEnEsteProceso = false;
let ultimaLecturaTarea: number | null = null;
export function fijarViajeRastreado(id: string | null) {
  viajeRastreado = id;
}

/**
 * C-UN-VIAJE-UN-CONDUCTOR: quien quiera enterarse en seguida de que un viaje ya no es suyo (el inicio
 * pone la pantalla roja). `perdido` es lo que dijo el servidor, si lo dijo.
 */
type Perdido = {
  id: string;
  envio: boolean;
  motivo: 'cliente_cancelo' | 'cliente_pidio_otro' | 'soporte';
};
const oyentes = new Set<(p: Perdido | null) => void>();
export function alPerderViaje(f: (p: Perdido | null) => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}
function avisarPerdido(p: Perdido | null) {
  viajeRastreado = null;
  for (const f of oyentes) f(p);
}
/**
 * C-SESION-TERMINADA (18 nov 2026): si el servidor falla, la lectura queda en la cola pero el
 * reintento espera cada vez más (15 s, 30 s, 1 min… hasta 2 min), no en cada lectura de 15 s.
 */
let fallosEnvio = 0;
let proximoIntento = 0;

export function fijarModoRastreo(modo: ModoRastreo) {
  modoActual = modo;
  void AsyncStorage.setItem(LLAVE_MODO, modo).catch(() => undefined);
}

async function modoAlArrancar(): Promise<ModoRastreo> {
  if (modoActual) return modoActual;
  const [guardado, token] = await Promise.all([
    AsyncStorage.getItem(LLAVE_MODO).catch(() => null),
    leerTokenGuardado(),
  ]);
  modoActual = modoGuardadoAlArrancar(guardado, Boolean(token));
  return modoActual;
}

TaskManager.defineTask(TAREA_UBICACION, async ({ data, error }) => {
  if (error || !data) return;
  ultimaLecturaTarea = Date.now();
  const modo = await modoAlArrancar();
  // Nunca se rastrea a alguien desconectado: si el inicio dijo «apagado», el servicio se cierra.
  if (modo === 'apagado') return detenerUbicacionFondo();
  const { locations } = data as { locations: Location.LocationObject[] };
  const ultima = locations.at(-1);
  if (!ultima) return;
  // Revisión 2: la edad se mide con el reloj del celular desde que llega aquí, no con la hora del GPS.
  await enviarUbicacionConCola(cuerpoUbicacion(marcarRecibida(ultima)), modo);
});

/**
 * Manda una lectura (la tarea de fondo y la pantalla abierta usan esta misma pieza). Sin señal, la
 * lectura queda en la cola del teléfono y se reintenta cada vez más espaciado; al volver, primero se
 * pregunta al servidor si el viaje sigue siendo suyo y después viaja todo junto, en orden.
 * C-LATIDO-UBICACION: sin cola pendiente, se manda solo si toca según el modo (activo cada 25 m,
 * libre cada 250 m) o pasaron 2 minutos.
 */
export async function enviarUbicacionConCola(
  cuerpo: ReturnType<typeof cuerpoUbicacion>,
  modo: ModoRastreo,
  forzar = false,
): Promise<void> {
  await leerCola();
  const pendientes = cola.tamano() > 0;
  if (!pendientes && !forzar && !tocaMandarSegunModo(modo, ultimoEnvio, cuerpo)) return;
  if (pendientes && Date.now() < proximoIntento) {
    cola.agregar(cuerpo);
    guardarCola();
    return;
  }
  const token = await leerTokenGuardado();
  // Sin sesión (cerró sesión o venció): el servicio se apaga solo; no sigue gastando batería ni
  // queda la notificación fija.
  if (!token) return detenerUbicacionFondo();
  const cabeceras = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
  try {
    let r: Response;
    if (pendientes) {
      cola.agregar(cuerpo);
      // Al volver la señal, LO PRIMERO: ¿el viaje sigue siendo mío? Si no, la pantalla roja.
      if (viajeRastreado) {
        const a = await fetch(`${URL_SERVIDOR}/datos/conductor/operaciones/actual`, {
          headers: cabeceras,
        });
        const d = (a.ok ? await a.json().catch(() => null) : null) as {
          operacion?: { id?: string } | null;
          perdido?: Perdido | null;
        } | null;
        if (d && d.operacion?.id !== viajeRastreado) avisarPerdido(d.perdido ?? null);
      }
      const lote = cola.lote();
      r = await fetch(`${URL_SERVIDOR}/datos/repartidor/ubicaciones`, {
        method: 'POST',
        headers: cabeceras,
        body: JSON.stringify({
          puntos: lote,
          ...(viajeRastreado ? { viajeId: viajeRastreado } : {}),
        }),
      });
      // Lo recibido (o lo de un viaje que ya no es suyo) se suelta de la cola.
      if (r.ok || r.status === 409 || r.status === 422) {
        cola.confirmar(lote.length);
        guardarCola();
      }
    } else
      r = await fetch(`${URL_SERVIDOR}/datos/repartidor/ubicacion`, {
        method: 'POST',
        headers: cabeceras,
        // C-LATIDO-UBICACION: con la hora de la lectura; una lectura de la cola ya vieja no cuenta.
        body: JSON.stringify({
          ...paraEnviarUbicacion(cuerpo),
          ...(viajeRastreado ? { viajeId: viajeRastreado } : {}),
        }),
      });
    const datos: unknown = r.ok ? null : await r.json().catch(() => null);
    if (esSesionTerminada(r, datos)) {
      // Sesión vencida (401 o 429 con la marca del servidor): se apaga y queda apagada (si el
      // sistema relanza la tarea, no se rearma).
      fijarModoRastreo('apagado');
      await detenerUbicacionFondo();
    } else if (r.ok) {
      ultimoEnvio = { lat: cuerpo.lat, lng: cuerpo.lng, en: Date.now() };
      fallosEnvio = 0;
      proximoIntento = 0;
    } else if (r.status === 409 && esViajeNoEsTuyo(datos)) {
      // C-UN-VIAJE-UN-CONDUCTOR: ese viaje ya no es suyo. La pantalla roja; la próxima lectura va sin
      // viaje (sigue contando como conductor conectado).
      avisarPerdido(null);
    } else if (r.status >= 500 || r.status === 429) fallo(cuerpo, pendientes);
    else console.warn(`ubicación: el servidor respondió ${r.status}; la lectura se descarta`);
  } catch {
    // Sin señal: la lectura se guarda en la cola del teléfono y se reintenta más tarde.
    fallo(cuerpo, pendientes);
  }
}

function fallo(cuerpo: ReturnType<typeof cuerpoUbicacion>, yaEnCola = false) {
  if (!yaEnCola) cola.agregar(cuerpo);
  guardarCola();
  fallosEnvio += 1;
  // Con un pedido, viaje o ruta en curso el cliente no puede dejar de ver al conductor: tope de
  // 30 s. Conectado sin trabajo, hasta 2 min.
  proximoIntento =
    Date.now() + esperaSondeo(15_000, fallosEnvio, modoActual === 'activo' ? 30_000 : undefined);
}

/** Como Dasher: antes del cuadro del sistema, una explicación de para qué se usa la ubicación. */
function explicar(t: { titulo: string; cuerpo: string; seguir: string; ahoraNo: string }) {
  return new Promise<boolean>((ok) =>
    Alert.alert(t.titulo, t.cuerpo, [
      { text: t.ahoraNo, style: 'cancel', onPress: () => ok(false) },
      { text: t.seguir, onPress: () => ok(true) },
    ]),
  );
}

/**
 * C-SERVICIO-SE-REARMA: ¿está viva de verdad la notificación fija del servicio? Android la deja leer
 * entre las notificaciones activas de la app. Sin permiso de notificaciones (Android 13+) no se
 * muestra aunque el servicio viva: ahí no se sabe (null) y manda el resto de la regla.
 */
async function servicioVisible(titulo: string): Promise<boolean | null> {
  if (Platform.OS !== 'android') return null;
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return null;
    const activas = await Notifications.getPresentedNotificationsAsync();
    return activas.some((n) => n.request.content.title === titulo);
  } catch {
    return null;
  }
}

let esperandoDelante = false;
function esperarDelante(f: () => void) {
  if (esperandoDelante) return;
  esperandoDelante = true;
  const sub = AppState.addEventListener('change', (e) => {
    if (e !== 'active') return;
    sub.remove();
    esperandoDelante = false;
    f();
  });
}

export async function iniciarUbicacionFondo(textos: {
  titulo: string;
  cuerpo: string;
  explicacion?: { titulo: string; cuerpo: string; seguir: string; ahoraNo: string };
}): Promise<boolean> {
  try {
    const actual = await Location.getForegroundPermissionsAsync();
    if (textos.explicacion && necesitaExplicacionPrevia(actual)) {
      if (!(await explicar(textos.explicacion))) return false;
    }
    const primer = actual.granted ? actual : await Location.requestForegroundPermissionsAsync();
    if (primer.status !== 'granted') return false;
    if (Platform.OS === 'ios') {
      const fondo = await Location.requestBackgroundPermissionsAsync();
      if (fondo.status !== 'granted') return false;
    }
    if (await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION)) {
      const rearmar = debeRearmarServicio({
        plataforma: Platform.OS,
        appDelante: AppState.currentState === 'active',
        tareaRegistrada: true,
        armadaEnEsteProceso,
        ultimaLecturaTarea,
        ahora: Date.now(),
        servicioVisible: await servicioVisible(textos.titulo),
      });
      if (!rearmar) {
        // Recién abierta tras un cierre del proceso, la app puede no estar «delante» todavía: se
        // espera a que lo esté y se vuelve a mirar (una sola vez).
        if (Platform.OS === 'android' && !armadaEnEsteProceso && AppState.currentState !== 'active')
          esperarDelante(
            () => void iniciarUbicacionFondo({ titulo: textos.titulo, cuerpo: textos.cuerpo }),
          );
        return true;
      }
      // C-SERVICIO-SE-REARMA: registrada pero sin servicio en primer plano. Volver a arrancarla no
      // hace nada (la librería solo actualiza opciones): se apaga y se arma de nuevo, con la app delante.
      await Location.stopLocationUpdatesAsync(TAREA_UBICACION);
    }
    await Location.startLocationUpdatesAsync(TAREA_UBICACION, {
      accuracy: Location.Accuracy.High,
      // C-LATIDO-UBICACION: en Android la lectura llega por tiempo aunque no se mueva (con 30 m
      // exigía moverse); iOS no usa el tiempo, sigue con 30 m y el latido lo da la app abierta.
      distanceInterval: Platform.OS === 'android' ? 0 : 30,
      timeInterval: 15_000,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: textos.titulo,
        notificationBody: textos.cuerpo,
        notificationColor: '#F20D20',
      },
    });
    armadaEnEsteProceso = true;
    ultimaLecturaTarea = Date.now();
    return true;
  } catch (e) {
    console.warn('ubicación en segundo plano: no se pudo iniciar', e);
    return false;
  }
}

export async function detenerUbicacionFondo(): Promise<void> {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION))
      await Location.stopLocationUpdatesAsync(TAREA_UBICACION);
  } catch {
    // ya estaba detenida
  }
}
