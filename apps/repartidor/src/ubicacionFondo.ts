import { Alert, AppState, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  acordarMotorConServidor,
  anotarParadaDeSiempre,
  detenerMotorNativo,
  iniciarMotorNativo,
  motorNativoEncendido,
  motorNativoVivo,
  motorNativoDesconectadoPorServidor,
  ponerViajeNativo,
  alPerderViajeNativo,
} from './motorNativo';
import { URL_SERVIDOR, leerTokenConEstado, leerTokenGuardado, versionApp } from '@tumbite/movil';
import {
  accionPermisoFondo,
  anterioresDelLote,
  causaDelCorte,
  colaPuntos,
  crearApi,
  conCorte,
  claseDeFallo,
  corteDeUbicacion,
  debeRearmarDesdeFondo,
  debeRearmarServicio,
  esAvisoDespertar,
  esLecturaVieja,
  VIEJAS_PARA_DESCONFIAR,
  necesitaDivulgacionFondo,
  esViajeNoEsTuyo,
  cuerpoUbicacion,
  esperaSondeo,
  esSesionTerminada,
  LECTURA_VIEJA_MS,
  marcarRecibida,
  revisarUbicacion,
  modoGuardadoAlArrancar,
  paraEnviarUbicacion,
  pausaTrasNegativa,
  necesitaExplicacionPrevia,
  tocaMandarSegunModo,
  tocaVaciarFilaDesdeFondo,
  ubicacionAdmisible,
  type ModoRastreo,
} from '@tumbite/compartido';
import { pedirDivulgacion } from './divulgacionFondo';
import { informarEstadoTelefono } from './permisosDeTrabajo';
import {
  fijarPreguntaSigue,
  fijarViajeSinIniciar,
  lecturaParaRecordatorio,
} from './viajes/recordatorioInicio';
import { crearEsperaDeTarea } from './viajes/recordatorioLogica';
import { fijarAntesDeLosPasos, vaciarFilaDesdeFondo } from './viajes/pasosSinSenal';
import { marcarRed } from './estadoRed';
import {
  bitacoraConectado,
  bitacoraDesconectado,
  bitacoraEnvioBueno,
  bitacoraFallo,
  bitacoraLecturas,
  bitacoraMotorCaido,
  mandarBitacora,
} from './bitacoraCortes';
import {
  anotarArranqueFallido,
  anotarRevision,
  bateriaRestringida,
  confirmarServicio,
  contarLoPendiente,
  estadoDelServicio,
  levantarServicio,
  loQuePaso,
  mirarRespuesta,
  negativasSeguidas,
  olvidarBateriaLibre,
  olvidarNegativas,
  tocaIntentar,
} from './servicioUbicacion';
import { ofertaDesdeFondo } from './ofertaBloqueo';

/**
 * GPS con la pantalla apagada (auditoría final, punto 23; C-GPS-FONDO y C-GPS-PANTALLA-APAGADA,
 * todos los países): mientras el conductor está conectado o tiene un pedido, viaje o ruta en
 * curso, el celular sigue mandando su posición aunque la pantalla esté apagada o la app detrás de
 * Google Maps. Android lo muestra como servicio en primer plano (notificación fija); iOS pide el
 * permiso «Siempre». Sin permiso, sigue funcionando solo con la app abierta, como antes.
 *
 * Android (15 dic 2026, C-RASTREO-NO-SE-APAGA, orden de Richard): la app SÍ pide «Permitir todo el
 * tiempo» (ACCESS_BACKGROUND_LOCATION), con la divulgación de Google antes del cuadro del sistema.
 * Sin él (lo que se decidió el 27 oct), cuando Android o el fabricante matan el proceso el servicio
 * no puede volver con la app detrás (Android 14) y el conductor queda «conectado» sin enviar nada.
 * Con él, el servicio vuelve solo: parche de expo-location, pulso de 15 minutos y arranque al
 * encender (plugins/rastreo-fondo-android.js) y el aviso silencioso del servidor (abajo).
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
/** C-SERVICIO-NO-TUMBA: la hora de la lectura más nueva ya usada (la tarea o la pantalla). */
let ultimaUsada: number | null = null;
/** C-SERVICIO-REVIVE: cuándo falló la red por última vez y cuándo lo rearmó el conductor al volver. */
let sinRedEn: number | null = null;
let rearmadoEn: number | null = null;
export function fijarViajeRastreado(id: string | null) {
  viajeRastreado = id;
  // C-RASTREO-NATIVO: solo en la copia de pruebas; en la tienda no hace nada.
  if (modoActual) ponerViajeNativo(id, modoActual);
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
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: sin viaje, «No has iniciado el viaje» se calla ya.
  void fijarViajeSinIniciar(null);
  for (const f of oyentes) f(p);
}
/**
 * C-SESION-TERMINADA (18 nov 2026): si el servidor falla, la lectura queda en la cola pero el
 * reintento espera cada vez más (15 s, 30 s, 1 min… hasta 2 min), no en cada lectura de 15 s.
 */
let fallosEnvio = 0;
let proximoIntento = 0;
/**
 * C-LECTURA-VIEJA-NO-ES-ENVIO: respuestas «llegó vieja» seguidas. Con tres, el reloj del teléfono y el
 * del GPS no cuadran y la lectura se marca con la hora en que llegó (dura lo que viva el proceso).
 */
let viejasSeguidas = 0;
export const relojIncompatible = () => viejasSeguidas >= VIEJAS_PARA_DESCONFIAR;
/** La lectura con su hora de recepción (la tarea de fondo y la pantalla usan esta misma pieza). */
export const marcarLectura = <T extends object>(l: T) =>
  marcarRecibida(l, Date.now(), relojIncompatible());

export function fijarModoRastreo(modo: ModoRastreo) {
  modoActual = modo;
  ponerViajeNativo(viajeRastreado, modo);
  void AsyncStorage.setItem(LLAVE_MODO, modo).catch(() => undefined);
  // C-ESTADO-DEL-TELEFONO: desconectado no hay cortes que medir; la cuenta empieza de cero.
  if (modo === 'apagado') void AsyncStorage.removeItem(LLAVE_ULTIMO_EXITO).catch(() => undefined);
  if (modo === 'apagado') olvidarNegativas();
  // C-BITACORA-CORTES: las horas de conectarse y desconectarse (una sesión por conexión).
  void (modo === 'apagado' ? bitacoraDesconectado() : bitacoraConectado());
}

/**
 * C-ESTADO-DEL-TELEFONO: la hora del último envío que el servidor recibió, guardada en el teléfono
 * (sobrevive a que el fabricante cierre la app). Al siguiente envío bueno se mide el hueco: si pasó
 * de tres minutos, fue un corte y se le cuenta al servidor con el estado del teléfono.
 */
const LLAVE_ULTIMO_EXITO = 'divoox.rastreo-ultimo-exito';
let enviosDelProceso = 0;
/** C-BITACORA-CORTES: lo último que se está anotando; el envío lo espera para que llegue al disco. */
let anotando: Promise<void> = Promise.resolve();
function anotarEnvioRecibido() {
  anotando = anotarEnvio().catch((e: unknown) => console.warn('corte: no se pudo anotar', e));
  return anotando;
}
async function anotarEnvio() {
  const ahora = Date.now();
  const primero = enviosDelProceso === 0;
  enviosDelProceso += 1;
  const antes = Number(await AsyncStorage.getItem(LLAVE_ULTIMO_EXITO).catch(() => null));
  void AsyncStorage.setItem(LLAVE_ULTIMO_EXITO, String(ahora)).catch(() => undefined);
  const corte = corteDeUbicacion({
    ultimoExitoEn: Number.isFinite(antes) && antes > 0 ? antes : null,
    ahora,
    primerEnvioDelProceso: primero,
    appDelante: AppState.currentState === 'active',
  });
  if (!corte) {
    await bitacoraEnvioBueno({ corte: null, conViaje: viajeRastreado != null });
    return;
  }
  // C-SERVICIO-REVIVE: por qué se cortó o cómo volvió, dentro del informe que ya salía.
  const causa = causaDelCorte({
    desde: antes,
    ...loQuePaso(),
    servicio: estadoDelServicio(),
    appDelante: AppState.currentState === 'active',
    rearmadoEn,
    sinRedEn,
  });
  void informarEstadoTelefono({ ...corte, ...(causa ? { causa } : {}) });
  // C-BITACORA-CORTES: la fila del corte, con lo que pasó en el tramo y cómo está el teléfono.
  await bitacoraEnvioBueno({
    corte: { inicio: antes, s: corte.s, origen: corte.origen, causa },
    conViaje: viajeRastreado != null,
  });
}

async function modoAlArrancar(): Promise<ModoRastreo> {
  if (modoActual) return modoActual;
  const [guardado, sesion] = await Promise.all([
    AsyncStorage.getItem(LLAVE_MODO).catch(() => null),
    leerTokenConEstado(),
  ]);
  // C-SESION-ILEGIBLE-NO-APAGA: si el llavero no se pudo leer, no se decide «apagado» ni se recuerda.
  if (sesion.ilegible) return modoGuardadoAlArrancar(guardado, true);
  modoActual = modoGuardadoAlArrancar(guardado, Boolean(sesion.token));
  return modoActual;
}

const esperarTarea = crearEsperaDeTarea();
TaskManager.defineTask(TAREA_UBICACION, async ({ data, error }) => {
  if (error || !data) return;
  ultimaLecturaTarea = Date.now();
  const modo = await modoAlArrancar();
  // Nunca se rastrea a alguien desconectado: si el inicio dijo «apagado», el servicio se cierra.
  if (modo === 'apagado') return detenerUbicacionFondo();
  const { locations } = data as { locations: Location.LocationObject[] };
  // C-BITACORA-CORTES: llegaron lecturas. Es lo que separa «no llegaban» de «llegaban y no salían».
  const anotada = bitacoraLecturas(locations.length);
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: detrás de Google Maps o con la pantalla apagada también se vigila.
  // La tarea lo ESPERA, con tope: al terminar ella, Android congela la app y el aviso se quedaba a medio salir.
  const recordatorio = Promise.all(locations.map((l) => lecturaParaRecordatorio(l)));
  // C-SERVICIO-NO-TUMBA: una lectura con un dato imposible haría que el servidor rechace el lote entero.
  const buenas = locations.filter((l) => ubicacionAdmisible(cuerpoUbicacion(l)));
  const ultima = buenas.at(-1);
  if (!ultima) {
    await Promise.all([recordatorio, anotada]);
    return;
  }
  // C-SERVICIO-NO-TUMBA: con el teléfono reteniendo lecturas llegan varias juntas. En un viaje son el
  // camino que se cobra: las de antes van a la cola, en orden, y salen con la última.
  const anteriores = modo === 'activo' ? anterioresDelLote(buenas, ultimaUsada) : [];
  if (anteriores.length) {
    await leerCola();
    for (const l of anteriores) cola.agregar(cuerpoUbicacion(marcarLectura(l)));
    guardarCola();
  }
  // El sistema puede entregar el lote tarde. Conservar la edad del último punto.
  const envio = anotada.then(() =>
    enviarUbicacionConCola(cuerpoUbicacion(marcarLectura(ultima)), modo),
  );
  await esperarTarea(envio, recordatorio);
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
  // C-SERVICIO-NO-TUMBA: ni sola ni en la cola. El servidor la rechazaría, y con ella todo su lote.
  if (!ubicacionAdmisible(cuerpo)) return;
  if (cuerpo.leidaEn != null) ultimaUsada = Math.max(ultimaUsada ?? 0, cuerpo.leidaEn);
  await leerCola();
  const pendientes = cola.tamano() > 0;
  if (!pendientes && !forzar && !tocaMandarSegunModo(modo, ultimoEnvio, cuerpo)) return;
  if (pendientes && Date.now() < proximoIntento) {
    cola.agregar(cuerpo);
    guardarCola();
    return;
  }
  const { token, ilegible } = await leerTokenConEstado();
  // C-SESION-ILEGIBLE-NO-APAGA: el llavero falló al leer. No es «sin sesión»: la lectura se guarda
  // y se reintenta; el rastreo sigue.
  if (ilegible) {
    if (pendientes) cola.agregar(cuerpo);
    return fallo(cuerpo, pendientes);
  }
  // Sin sesión (cerró sesión o venció): el servicio se apaga solo; no sigue gastando batería ni
  // queda la notificación fija.
  if (!token) return detenerUbicacionFondo();
  const cabeceras = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
  const salioEn = Date.now();
  try {
    let r: Response;
    if (pendientes) {
      cola.agregar(cuerpo);
      // C-ENVIO-CABE-EN-EL-TRABAJO: guardada ANTES de salir a la red; si Android corta, no se pierde.
      guardarCola();
      // Al volver la señal, LO PRIMERO: ¿el viaje sigue siendo mío? Si no, la pantalla roja.
      if (viajeRastreado) {
        const a = await pedirConTope(
          `${URL_SERVIDOR}/datos/conductor/operaciones/actual`,
          { headers: cabeceras },
          TOPE_PREGUNTA_MS,
        );
        const d = (a.ok ? await a.json().catch(() => null) : null) as {
          operacion?: { id?: string } | null;
          perdido?: Perdido | null;
        } | null;
        if (d && d.operacion?.id !== viajeRastreado) avisarPerdido(d.perdido ?? null);
      }
      r = await mandarLote(cabeceras);
    } else
      r = await pedirConTope(`${URL_SERVIDOR}/datos/repartidor/ubicacion`, {
        method: 'POST',
        headers: cabeceras,
        // C-LATIDO-UBICACION: con la hora de la lectura; una lectura de la cola ya vieja no cuenta.
        body: JSON.stringify({
          ...paraEnviarUbicacion(cuerpo),
          ...(viajeRastreado ? { viajeId: viajeRastreado } : {}),
        }),
      });
    // C-VIAJE-SIN-SENAL-COMPLETO: llegó al servidor (con la respuesta que sea): hay red.
    marcarRed(true);
    const datos: unknown = await r.json().catch(() => null);
    if (esSesionTerminada(r, datos)) {
      // Sesión vencida (401 o 429 con la marca del servidor): se apaga y queda apagada (si el
      // sistema relanza la tarea, no se rearma).
      fijarModoRastreo('apagado');
      await detenerUbicacionFondo();
    } else if (r.ok) {
      // C-LECTURA-VIEJA-NO-ES-ENVIO: «ok» pero el servidor no la guardó. No cuenta como envío: la
      // próxima lectura sale enseguida, sin esperar los 2 minutos del latido.
      if (esLecturaVieja(datos)) viejasSeguidas += 1;
      else {
        viejasSeguidas = 0;
        ultimoEnvio = { lat: cuerpo.lat, lng: cuerpo.lng, en: Date.now() };
        void anotarEnvioRecibido();
      }
      fallosEnvio = 0;
      proximoIntento = 0;
      mandarFilaDePasos(token);
      // C-BITACORA-CORTES: la cuenta llega al disco antes de que Android congele la app, y lo pendiente
      // viaja ahora que hay red, si el envío dejó tiempo dentro del trabajo de la tarea.
      await anotando;
      if (Date.now() - salioEn < TOPE_PARA_BITACORA_MS) await mandarBitacora();
    } else if (r.status === 409 && esViajeNoEsTuyo(datos)) {
      // C-UN-VIAJE-UN-CONDUCTOR: ese viaje ya no es suyo. La pantalla roja; la próxima lectura va sin
      // viaje (sigue contando como conductor conectado).
      avisarPerdido(null);
    } else {
      if (r.status >= 500 || r.status === 429) fallo(cuerpo, pendientes);
      else console.warn(`ubicación: el servidor respondió ${r.status}; la lectura se descarta`);
      // C-BITACORA-CORTES: 5xx, 429 o un 4xx que se descarta; queda en el disco enseguida.
      await bitacoraFallo(claseDeFallo({ estado: r.status }));
    }
  } catch (e) {
    marcarRed(false);
    sinRedEn = Date.now();
    // Sin señal: la lectura se guarda en la cola del teléfono y se reintenta más tarde.
    fallo(cuerpo, pendientes);
    // C-BITACORA-CORTES: sin red o tiempo agotado a los 9 segundos; queda en el disco enseguida.
    await bitacoraFallo(claseDeFallo({ error: e }));
  }
}

/**
 * C-PASO-GUARDADO-ANTES (23 dic 2026, T6): los envíos de la ubicación no tenían tope. Con la señal
 * cortada uno podía quedar colgado para siempre, y detrás de él la fila de pasos del viaje.
 */
/**
 * C-ENVIO-CABE-EN-EL-TRABAJO (25 dic 2026, auditoría de la ubicación, hallazgo 4): con la app detrás
 * Android corta cada trabajo de la tarea a los 15 segundos. Con un tope de 20, un envío lento moría
 * cortado por el sistema, sin pasar por la cola. Ahora el envío se rinde solo a los 9 segundos y la
 * pregunta previa («¿el viaje sigue siendo mío?») a los 4: las dos juntas caben en el trabajo, y la
 * lectura que no salió queda guardada en el teléfono.
 */
const TOPE_ENVIO_MS = 9_000;
/** C-BITACORA-CORTES: si el envío tardó más que esto, la bitácora viaja en el próximo. */
const TOPE_PARA_BITACORA_MS = 6_000;
const TOPE_PREGUNTA_MS = 4_000;
const pedirConTope = (url: string, init: RequestInit, tope = TOPE_ENVIO_MS) =>
  conCorte((signal) => fetch(url, { ...init, signal }), tope);

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR: ¿ese viaje sigue en «Llegué»? Se pregunta antes de cada aviso con la app
 * detrás (como mucho cuatro por viaje). Solo un «no» claro del servidor lo apaga: sin señal, avisa.
 */
async function sigueSinIniciar(viajeId: string): Promise<boolean> {
  const { token } = await leerTokenConEstado();
  if (!token) return true;
  const r = await pedirConTope(
    `${URL_SERVIDOR}/datos/conductor/operaciones/actual`,
    { headers: { authorization: `Bearer ${token}` } },
    TOPE_PREGUNTA_MS,
  );
  if (!r.ok) return true;
  const d = (await r.json()) as { operacion?: { id?: string; estado?: string } | null };
  return d.operacion?.id === viajeId && d.operacion.estado === 'conductor_llego';
}
fijarPreguntaSigue(sigueSinIniciar);

/** Manda la cola de puntos en un lote; lo recibido (o lo de un viaje que ya no es suyo) se suelta. */
async function mandarLote(cabeceras: Record<string, string>): Promise<Response> {
  const lote = cola.tomarLote();
  const r = await pedirConTope(`${URL_SERVIDOR}/datos/repartidor/ubicaciones`, {
    method: 'POST',
    headers: cabeceras,
    body: JSON.stringify({
      puntos: lote.puntos,
      ...(viajeRastreado ? { viajeId: viajeRastreado } : {}),
    }),
  });
  // C-COLA-NO-SE-TRANCA: un lote que el servidor rechaza por formato o tamaño (400, 413) no vuelve a
  // servir; si se quedara, taparía todos los envíos siguientes.
  if (r.ok || r.status === 409 || r.status === 422 || r.status === 400 || r.status === 413) {
    lote.soltar();
    guardarCola();
  }
  return r;
}

/**
 * C-VIAJE-SIN-SENAL-COMPLETO (22 dic 2026, Novi): los puntos guardados salen ANTES que los pasos
 * guardados. Si el «terminar» llegaba primero, el viaje se cerraba sin el camino recorrido sin internet.
 * La fila de pasos lo llama antes de mandar (con la app delante o detrás). Nunca la frena: sin señal
 * todavía, los puntos siguen guardados y el servidor igual suma los que lleguen después.
 */
export async function vaciarColaGps(): Promise<void> {
  await leerCola();
  if (cola.tamano() === 0) return;
  const token = await leerTokenGuardado();
  if (!token) return;
  await mandarLote({ 'content-type': 'application/json', authorization: `Bearer ${token}` });
}
fijarAntesDeLosPasos(vaciarColaGps);

/**
 * C-RED-NO-SE-CUELGA (22 dic 2026): con señal, la fila de pasos guardados («terminar», «llegué»…) sale
 * también desde aquí. Con la app detrás Android detiene los relojes de JavaScript y la fila solo salía
 * al volver a abrir la app; esta tarea sí corre con cada lectura del GPS.
 */
/** El papel de esta app en la cabecera de versión (el mismo que pone la sesión). */
const ROL_APP = 'repartidor';
let ultimaFila: number | null = null;
function mandarFilaDePasos(token: string) {
  if (!tocaVaciarFilaDesdeFondo(ultimaFila, Date.now())) return;
  ultimaFila = Date.now();
  const api = crearApi({
    base: URL_SERVIDOR,
    token: () => token,
    app: () => `${ROL_APP}/${versionApp()} ${Platform.OS}`,
  });
  void vaciarFilaDesdeFondo(api);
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
    Alert.alert(
      t.titulo,
      t.cuerpo,
      [
        { text: t.ahoraNo, style: 'cancel', onPress: () => ok(false) },
        { text: t.seguir, onPress: () => ok(true) },
      ],
      // C-PASO-GUARDADO-ANTES: en Android otro aviso puede cerrar este sin respuesta: es «no».
      { onDismiss: () => ok(false) },
    ),
  );
}

/**
 * C-SERVICIO-SE-REARMA: ¿está viva de verdad la notificación fija del servicio? Android la deja leer
 * entre las notificaciones activas de la app. Sin permiso de notificaciones (Android 13+) no se
 * muestra aunque el servicio viva: ahí no se sabe (null) y manda el resto de la regla.
 */
async function servicioVisible(titulo: string): Promise<boolean | null> {
  if (Platform.OS !== 'android') return null;
  // C-SERVICIO-NO-TUMBA: el servicio dice él mismo si vive; la notificación es para lo ya instalado.
  const propio = estadoDelServicio();
  if (propio) return propio.vivo;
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

/**
 * Las opciones del servicio, una sola pieza para la app delante y el despertar desde atrás.
 * C-RASTREO-NO-SE-APAGA: SIEMPRE con `foregroundService` (la notificación fija) y nunca con
 * `killServiceOnDestroy`: el servicio sigue aunque el conductor quite Driver de las recientes.
 */
function opcionesRastreo(textos: { titulo: string; cuerpo: string }): Location.LocationTaskOptions {
  return {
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
  };
}

/** C-RASTREO-NO-SE-APAGA: la última vez que se mostró la divulgación (en este proceso). */
let ultimaDivulgacion: number | null = null;

/** Espera a que la app vuelva a estar delante (tras los ajustes del sistema), con tope. */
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
 * C-RASTREO-NO-SE-APAGA (Android): «Permitir todo el tiempo», como exige Google Play. Primero la
 * pantalla propia de divulgación; solo con «Continuar», el cuadro del sistema (Android 11+ lleva a
 * la pantalla de permisos de Driver) o, si Android ya no deja pedirlo, los ajustes de la app. Si dice
 * «Ahora no», Driver sigue funcionando como antes (solo con la app abierta o el servicio vivo).
 */
async function pedirUbicacionTodoElTiempo(): Promise<void> {
  const fondo = await Location.getBackgroundPermissionsAsync();
  if (
    !necesitaDivulgacionFondo({
      plataforma: Platform.OS,
      primerPlano: true,
      fondo,
      ultimaVezEn: ultimaDivulgacion,
      ahora: Date.now(),
    })
  )
    return;
  ultimaDivulgacion = Date.now();
  const accion = accionPermisoFondo(fondo);
  if (!(await pedirDivulgacion(accion))) return;
  if (accion === 'pedir') await Location.requestBackgroundPermissionsAsync().catch(() => null);
  else await Linking.openSettings().catch(() => undefined);
  await cuandoActiva();
}

/** Los textos de la notificación fija, guardados para volver a armar el servicio desde atrás. */
const LLAVE_TEXTOS = 'divoox.rastreo-textos';

type TextosRastreo = {
  titulo: string;
  cuerpo: string;
  explicacion?: { titulo: string; cuerpo: string; seguir: string; ahoraNo: string };
};
/**
 * C-ARRANQUE-NO-APAGA (25 dic 2026): un solo arranque a la vez. Dos seguidos (el inicio y la vuelta al
 * frente) podían cruzar un «detener» con un «arrancar».
 */
let iniciando: Promise<boolean> | null = null;
export function iniciarUbicacionFondo(textos: TextosRastreo): Promise<boolean> {
  // Corre cada vez que la app vuelve al frente: el aviso de la batería no sobrevive a su arreglo.
  olvidarBateriaLibre();
  iniciando ??= iniciarInterno(textos).finally(() => {
    iniciando = null;
    revisarAhora().catch((e: unknown) => console.warn('ubicación: no se pudo revisar', e));
  });
  return iniciando;
}
const reintentarDelante = (textos: TextosRastreo) =>
  esperarDelante(
    () => void iniciarUbicacionFondo({ titulo: textos.titulo, cuerpo: textos.cuerpo }),
  );

/**
 * C-SERVICIO-NO-TUMBA: Android negó el servicio. La app sigue con el GPS de la pantalla y se intenta otra
 * vez pasada la pausa, con la app delante. Un solo reintento en espera.
 */
let reintento: ReturnType<typeof setTimeout> | null = null;
function reintentarConPausa(textos: TextosRastreo) {
  if (reintento) return;
  reintento = setTimeout(() => {
    reintento = null;
    if (modoActual === 'apagado' || negativasSeguidas() === 0) return;
    if (AppState.currentState !== 'active') return reintentarDelante(textos);
    void iniciarUbicacionFondo({ titulo: textos.titulo, cuerpo: textos.cuerpo });
  }, pausaTrasNegativa(negativasSeguidas()));
}
const permisoDeFondo = () =>
  Location.getBackgroundPermissionsAsync().then(
    (p) => p.granted,
    () => false,
  );

/** El conductor tocó el botón del aviso y ya volvió: se intenta ahora, sin esperar la pausa. */
export async function reintentarServicioYa(): Promise<void> {
  const guardados = await AsyncStorage.getItem(LLAVE_TEXTOS).catch(() => null);
  if (!guardados || modoActual === 'apagado') return;
  olvidarNegativas();
  await iniciarUbicacionFondo(JSON.parse(guardados) as TextosRastreo);
}

/**
 * C-SERVICIO-REVIVE (28 dic 2026): UNA revisión al abrir y al volver a pantalla (el inicio llama a
 * `iniciarUbicacionFondo` en los dos momentos): GPS encendido, permiso, ubicación precisa, «todo el
 * tiempo» y servicio vivo. Solo mira: no pide nada. La lee `AvisoServicioUbicacion`.
 */
async function revisarAhora(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const [gps, frente, fondo] = await Promise.all([
    Location.hasServicesEnabledAsync().catch(() => null),
    Location.getForegroundPermissionsAsync().catch(() => null),
    Location.getBackgroundPermissionsAsync().catch(() => null),
  ]);
  const servicio = estadoDelServicio();
  if (modoActual !== 'apagado') contarLoPendiente(servicio);
  anotarRevision(
    modoActual === 'apagado'
      ? null
      : revisarUbicacion({
          gps,
          permiso: frente && frente.granted,
          precisa: frente?.android ? frente.android.accuracy !== 'coarse' : null,
          fondo: fondo && fondo.granted,
          bateriaRestringida: bateriaRestringida(),
          // C-RASTREO-NATIVO: con el motor nativo (copia de pruebas), el servicio que cuenta es el suyo.
          servicioVivo: mandaElNativo() ? motorNativoVivo() : (servicio?.vivo ?? null),
        }),
  );
}

async function iniciarInterno(textos: TextosRastreo): Promise<boolean> {
  try {
    void AsyncStorage.setItem(
      LLAVE_TEXTOS,
      JSON.stringify({ titulo: textos.titulo, cuerpo: textos.cuerpo }),
    ).catch(() => undefined);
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
    // C-RASTREO-NO-SE-APAGA: al conectarse (la llamada con explicación), «Permitir todo el tiempo».
    if (Platform.OS === 'android' && textos.explicacion) await pedirUbicacionTodoElTiempo();
    // C-RASTREO-NATIVO: al conectarse (la llamada con explicación) se le pregunta al servidor, una vez,
    // qué motor usa este conductor. Nunca en viaje. Si no contesta, el de siempre.
    if (textos.explicacion) {
      nativoNoArranco = false;
      void bitacoraMotorCaido(false);
      await acordarMotorConServidor({
        token: await leerTokenGuardado(),
        servidor: URL_SERVIDOR,
        enViaje: viajeRastreado != null || modoActual === 'activo',
      });
    }
    // Manda uno solo: con el nativo elegido y arrancado, el de siempre no se arma. Si el nativo no
    // arranca, se sigue abajo con el de siempre: el conductor nunca queda sin rastreo.
    if (mandaElNativo() && (await iniciarConMotorNativo('conectar'))) return true;
    const yaRegistrada = await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION);
    if (yaRegistrada) {
      // C-SERVICIO-REVIVE: lo levantó un aviso o el pulso y vive de verdad: se toma como armado. Apagarlo
      // para armarlo otra vez era reiniciar uno vivo.
      if (!armadaEnEsteProceso && estadoDelServicio()?.vivo) {
        armadaEnEsteProceso = true;
        ultimaLecturaTarea ??= Date.now();
        olvidarNegativas();
      }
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
      // C-SERVICIO-NO-TUMBA: si Android acaba de decir que no, no se insiste hasta que pase la pausa o
      // cambie el permiso. Si contestó tarde y ya vive, no se toca.
      if (negativasSeguidas() > 0) {
        if (estadoDelServicio()?.vivo) {
          armadaEnEsteProceso = true;
          olvidarNegativas();
          return true;
        }
        if (!tocaIntentar(await permisoDeFondo())) {
          reintentarConPausa(textos);
          return true;
        }
      }
      // C-SERVICIO-SE-REARMA: registrada pero sin servicio en primer plano. Volver a arrancarla no
      // hace nada (la librería solo actualiza opciones): se apaga y se arma de nuevo, con la app delante.
      // C-ARRANQUE-NO-APAGA: entre la primera mirada y este punto hubo esperas; si la app ya pasó
      // atrás, Android no dejaría arrancar de nuevo. No se detiene: se reintenta al volver al frente.
      if (Platform.OS === 'android' && AppState.currentState !== 'active') {
        reintentarDelante(textos);
        return true;
      }
      await Location.stopLocationUpdatesAsync(TAREA_UBICACION);
    }
    const intentoEn = Date.now();
    await Location.startLocationUpdatesAsync(TAREA_UBICACION, opcionesRastreo(textos));
    ultimaLecturaTarea = Date.now();
    // C-SERVICIO-NO-TUMBA: «armado» solo si Android de verdad lo dejó en primer plano.
    armadaEnEsteProceso = await confirmarServicio(intentoEn, await permisoDeFondo());
    if (!armadaEnEsteProceso) reintentarConPausa(textos);
    else if (yaRegistrada) rearmadoEn = Date.now();
    return true;
  } catch (e) {
    console.warn('ubicación en segundo plano: no se pudo iniciar', e);
    // C-SERVICIO-REVIVE: un arranque fallido no se traga: queda anotado y, con la app delante, se repite.
    // Sin el texto del error: cualquier fallo gastaría la única constancia del día, que es para lo que
    // dice el servicio.
    const delante = AppState.currentState === 'active';
    anotarArranqueFallido(delante ? 'otro' : 'detras', await permisoDeFondo());
    if (Platform.OS === 'android' && delante) reintentarConPausa(textos);
    // C-ARRANQUE-NO-APAGA: si falló por estar detrás, se vuelve a intentar al volver al frente.
    if (Platform.OS === 'android' && AppState.currentState !== 'active') reintentarDelante(textos);
    return false;
  }
}

/** Lo más que se espera a que el servicio nativo quede en primer plano, y cada cuánto se mira. */
const ESPERA_NATIVO_VIVO_MS = 2_500;
const PASO_NATIVO_VIVO_MS = 250;
/**
 * El nativo no arrancó en esta conexión: hasta la próxima manda el motor de siempre (no se reintenta en
 * cada vuelta al frente, y nunca quedan los dos).
 */
let nativoNoArranco = false;
/** ¿Manda el motor nativo ahora mismo? */
const mandaElNativo = () => !nativoNoArranco && motorNativoEncendido();

async function esperarNativoVivo(): Promise<boolean> {
  const hasta = Date.now() + ESPERA_NATIVO_VIVO_MS;
  for (;;) {
    if (motorNativoVivo() === true) return true;
    if (Date.now() >= hasta) return false;
    await new Promise((r) => setTimeout(r, PASO_NATIVO_VIVO_MS));
  }
}

/**
 * C-RASTREO-NATIVO: arranca el servicio nativo con la sesión de ahora, SIN RED DE MENOS: primero se
 * arranca el nativo, se confirma que Android lo tiene en primer plano y SOLO ENTONCES se detiene la
 * tarea de siempre (los dos conviven ese instante, nada más). Si no arranca, el de siempre no se toca,
 * el nativo queda parado (con su motivo guardado: «no_arranco») y devuelve false para que el que llama
 * siga con el motor de siempre.
 */
async function iniciarConMotorNativo(causa: string): Promise<boolean> {
  const respuesta = iniciarMotorNativo({
    token: await leerTokenGuardado(),
    servidor: URL_SERVIDOR,
    viajeId: viajeRastreado,
    modo: modoActual ?? 'libre',
    causa,
  });
  if (respuesta !== 'pedido' || !(await esperarNativoVivo())) {
    nativoNoArranco = true;
    // C-BITACORA-CORTES: desde aquí los cortes son del motor de siempre, que es el que corre.
    void bitacoraMotorCaido(true);
    console.warn('motor nativo: no arrancó, sigue el motor de siempre', respuesta);
    detenerMotorNativo('no_arranco');
    return false;
  }
  await detenerTareaDeSiempre('cambio_a_nativo');
  // El servicio también se entera de que el viaje ya no es suyo (al vaciar su cola): misma pantalla roja.
  dejarDeOirNativo ??= alPerderViajeNativo((viajeId) => {
    if (viajeRastreado !== viajeId) return;
    avisarPerdido(null);
    ponerViajeNativo(null, modoActual ?? 'libre');
  });
  return true;
}
let dejarDeOirNativo: (() => void) | null = null;

export async function detenerUbicacionFondo(): Promise<void> {
  detenerMotorNativo('desconectado');
  dejarDeOirNativo?.();
  dejarDeOirNativo = null;
  await detenerTareaDeSiempre('desconectado');
}

/** Detiene el motor de siempre, si estaba, y lo deja escrito con su motivo JUSTO después de pararlo. */
async function detenerTareaDeSiempre(motivo: string): Promise<void> {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION)) {
      await Location.stopLocationUpdatesAsync(TAREA_UBICACION);
      anotarParadaDeSiempre(motivo);
    }
  } catch {
    // ya estaba detenida
  }
}

/**
 * C-DESPERTAR-SIN-SENAL (15 dic 2026): el servidor manda un aviso silencioso (sin texto, prioridad
 * alta) a los 5 minutos sin ubicación de un conductor en línea. Android despierta a Driver sin abrir
 * la pantalla (es una de las excepciones de Android 12 para levantar un servicio en primer plano) y
 * aquí se vuelve a armar el servicio con su notificación y se manda la posición en el momento.
 * Solo con «Permitir todo el tiempo»: sin él Android 14 no deja y no se toca nada.
 */
export const TAREA_DESPERTAR = 'divoox-despertar-rastreo';
/** Lo más imprecisa (metros) que puede ser la posición que sale al despertar, sin lectura nueva. */
const PRECISION_DESPERTAR_M = 100;

export async function rearmarDesdeFondo(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const [modo, token, guardados, fondo] = await Promise.all([
    modoAlArrancar(),
    leerTokenGuardado(),
    AsyncStorage.getItem(LLAVE_TEXTOS).catch(() => null),
    Location.getBackgroundPermissionsAsync().catch(() => ({ granted: false })),
  ]);
  if (
    !debeRearmarDesdeFondo({
      plataforma: Platform.OS,
      modo,
      conSesion: Boolean(token),
      permisoFondo: fondo.granted,
    })
  )
    return false;
  // C-RASTREO-NATIVO: el servidor lo desconectó y el motor nativo se apagó del todo. Desde atrás no se
  // levanta ningún motor (ni el de siempre): vuelve cuando el conductor se conecte en Driver.
  if (motorNativoDesconectadoPorServidor()) return false;
  // C-RASTREO-NATIVO (solo la copia de pruebas): el aviso levanta el servicio nativo; el de siempre no.
  if (mandaElNativo()) {
    if (iniciando) await iniciando;
    if (motorNativoVivo() === true || (await iniciarConMotorNativo('aviso'))) return true;
    // No arrancó: sigue abajo el motor de siempre.
  }
  let textos = { titulo: 'Divoox Driver', cuerpo: '' };
  try {
    if (guardados) textos = JSON.parse(guardados) as typeof textos;
  } catch {
    // guardado roto: la notificación sale con el nombre de la app
  }
  // C-SERVICIO-NO-TUMBA: si la pantalla lo está armando ahora mismo, se la espera: nunca dos a la vez.
  if (iniciando) await iniciando;
  let intentoEn: number | null = null;
  let levantadoEn: number | null = null;
  try {
    // C-DESPERTAR-NO-APAGA (24 dic 2026): desde atrás NUNCA se detiene la tarea. La librería no deja
    // arrancarla de nuevo con la app detrás, y detenerla dejaba al conductor sin rastreo hasta abrir
    // la app. Si sigue registrada, el servicio lo levantan el pulso y el arranque nativos.
    if (await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION)) {
      // C-SERVICIO-REVIVE (28 dic 2026): registrada no es viva. Si el servicio murió, este es uno de los
      // pocos momentos en que Android deja levantarlo; uno vivo no se toca. Tras un «no», con pausa.
      if (tocaIntentar(fondo.granted)) {
        const antes = Date.now();
        const respuesta = levantarServicio('aviso');
        if (respuesta === 'pedido' || respuesta === 'en_camino') levantadoEn = antes;
        // El servicio suele dejar dicha la causa; sin ella, es que Android no dejó arrancar desde atrás.
        if (respuesta === 'negado' && mirarRespuesta(antes, fondo.granted) !== 'negado')
          anotarArranqueFallido('detras', fondo.granted);
      }
    } else {
      intentoEn = Date.now();
      await Location.startLocationUpdatesAsync(TAREA_UBICACION, opcionesRastreo(textos));
      ultimaLecturaTarea = Date.now();
    }
  } catch (e) {
    console.warn('despertar: no se pudo rearmar el servicio', e);
    anotarArranqueFallido('detras', fondo.granted);
    intentoEn = null;
  }
  // La posición YA, sin esperar la primera lectura del servicio.
  // C-SERVICIO-REVIVE: si no hay una del último minuto, la última un poco más vieja, siempre con su edad
  // de verdad y con el mismo tope de cien metros. Más vieja que esto no se manda: el servidor no la guarda.
  const p =
    (await Location.getLastKnownPositionAsync({
      maxAge: 60000,
      requiredAccuracy: PRECISION_DESPERTAR_M,
    }).catch(() => null)) ??
    (await Location.getLastKnownPositionAsync({
      maxAge: LECTURA_VIEJA_MS - 10_000,
      requiredAccuracy: PRECISION_DESPERTAR_M,
    }).catch(() => null));
  if (p && !p.mocked) await enviarUbicacionConCola(cuerpoUbicacion(marcarRecibida(p)), modo, true);
  if (levantadoEn !== null) mirarRespuesta(levantadoEn, fondo.granted);
  // Primero la posición; después, si el servicio de verdad quedó armado.
  if (intentoEn !== null) armadaEnEsteProceso = await confirmarServicio(intentoEn, fondo.granted);
  return true;
}

/**
 * C-SERVICIO-REVIVE: una oferta también es un aviso de prioridad alta, y a diferencia del silencioso
 * Google no le baja la prioridad (se ve y suena). La oferta va PRIMERO y entera; esto corre después, y si
 * falla no la toca. Con el servicio vivo no hace nada: ni lecturas ni envíos.
 */
async function revivirTrasOferta(): Promise<void> {
  try {
    if (AppState.currentState === 'active' || estadoDelServicio()?.vivo !== false) return;
    await rearmarDesdeFondo();
  } catch (e) {
    console.warn('oferta: no se pudo revivir la ubicación', e);
  }
}

if (Platform.OS === 'android') {
  TaskManager.defineTask(TAREA_DESPERTAR, async ({ data }) => {
    if (esAvisoDespertar(data)) await rearmarDesdeFondo();
    // C-OFERTA-SOBRE-BLOQUEO: la oferta que llega como aviso de datos se pinta sobre el bloqueo.
    else await ofertaDesdeFondo(data).then((era) => (era ? revivirTrasOferta() : undefined));
  });
  void Notifications.registerTaskAsync(TAREA_DESPERTAR).catch((e: unknown) =>
    console.warn('despertar: no se pudo registrar la tarea', e),
  );
}
