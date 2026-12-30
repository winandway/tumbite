import { Alert, AppState, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  acordarMotorConServidor,
  colaNativaVacia,
  anotarParadaDeSiempre,
  detenerMotorNativo,
  iniciarMotorNativo,
  type LecturaConfirmada,
  motorNativoEncendido,
  motorNativoVivo,
  solicitarUbicacionNativaAhora,
  ultimoEnvioNativoEn,
  motorNativoDesconectadoPorServidor,
  ponerViajeNativo,
  alPerderViajeNativo,
} from './motorNativo';
import {
  URL_SERVIDOR,
  leerTokenConEstado,
  leerTokenGuardado,
  sinVentanaPrecision,
  versionApp,
} from '@tumbite/movil';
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
  type CuerpoUbicacion,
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
  servicioEnPrimerPlano as expoEnPrimerPlano,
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
let cola = colaPuntos();
let leyendoCola: Promise<void> | null = null;
let colaLegible = true;
// Toda tarea o envío que empezó con el motor anterior debe terminar antes de cambiar.
let trabajosExpo = 0;
let generacion = 0;
let cuenta: string | null | undefined;
type Relevo = {
  turno: number;
  cuenta: typeof cuenta;
  desbloquear?: () => void;
  acuse?: { token: string; lectura: LecturaConfirmada };
};
// Solo durante la elección de motor de una conexión explícita en primer plano.
let seleccion: Relevo | null = null;
let relevoPendiente: Relevo | null = null;
let arranqueSinSelector = false;
let conexionPendiente: TextosRastreo | null = null;
function cancelarRelevo() {
  seleccion = null;
  conexionPendiente = null;
  relevoPendiente?.desbloquear?.();
  relevoPendiente = null;
}
function terminarTrabajoExpo() {
  trabajosExpo--;
  if (trabajosExpo === 0) relevoPendiente?.desbloquear?.();
  intentarRelevoPendiente();
}
let escrituras = Promise.resolve();
function leerCola() {
  const destino = cola;
  leyendoCola ??= escrituras.then(async () => {
    try {
      const guardada = await AsyncStorage.getItem(LLAVE_COLA);
      if (destino !== cola) return;
      destino.cargar(guardada);
      colaLegible = true;
    } catch (e) {
      if (destino !== cola) return;
      colaLegible = false;
      leyendoCola = null;
      console.warn('ubicación: cola pendiente de recuperar', e);
    }
  });
  return leyendoCola;
}
function guardarCola() {
  if (!colaLegible) return;
  const datos = cola.serializar();
  escrituras = escrituras
    .then(() => AsyncStorage.setItem(LLAVE_COLA, datos))
    .catch((e: unknown) => {
      console.warn('ubicación: no se pudo guardar la cola', e);
    });
}

/** El cierre confirmado invalida también las peticiones y avisos que todavía no contestaron. */
export async function cuentaDeRastreo(id: string | null) {
  if (cuenta === id) return;
  cancelarRelevo();
  const anterior = cuenta;
  cuenta = id;
  if (id && (anterior === undefined || anterior === null)) return;
  viajeRastreado = null;
  ultimoEnvio = null;
  ultimaUsada = null;
  fallosEnvio = 0;
  proximoIntento = 0;
  olvidarSinGuardar();
  olvidarVistas();
  cola = colaPuntos();
  vaciandoLote = null;
  olvidarReintento();
  leyendoCola = null;
  colaLegible = true;
  escrituras = escrituras
    .then(() => AsyncStorage.removeItem(LLAVE_COLA))
    .catch((e: unknown) => {
      console.warn('ubicación: no se pudo retirar la cola al salir', e);
    });
  fijarModoRastreo('apagado');
  await detenerUbicacionFondo();
  await escrituras;
}

/** El viaje que este conductor lleva ahora (lo fija el inicio); viaja con su ubicación. */
let viajeRastreado: string | null = null;
// Invalida un intento en espera incluso si después se vuelve al mismo viaje.
let etapaRastreo = 0;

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
  if (id != null) cancelarRelevo();
  if (viajeRastreado !== id) {
    etapaRastreo++;
    olvidarSinGuardar();
  }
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
  etapaRastreo++;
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
export const relojIncompatible = () =>
  viejasSeguidas >= VIEJAS_PARA_DESCONFIAR && !(desfaseReloj != null && relojEnHora(desfaseReloj));
/**
 * C-UBICACION-NO-ENMUDECE: cuánto va adelantado el reloj del teléfono, medido con la hora que trae cada
 * respuesta del servidor (null = sin medir). Es una medida, no una sospecha: con ella la lectura sale con
 * su edad de verdad, y con el reloj en hora nunca se da por recién tomada una vieja.
 */
let desfaseReloj: number | null = null;
const RELOJ_EN_HORA_MS = 30_000;
const relojEnHora = (d: number) => Math.abs(d) < RELOJ_EN_HORA_MS;
function medirReloj(r: Response, salioEn: number) {
  const hora = Date.parse(r.headers?.get('date') ?? '');
  // Un segundo menos: la cabecera no trae milisegundos, y es mejor pasarse de vieja que de nueva.
  if (!Number.isFinite(hora)) return;
  const nuevo = salioEn - hora - 1_000;
  // El conductor cambió la hora del teléfono: lo visto con la hora de antes ya no dice nada.
  if (desfaseReloj != null && !relojEnHora(nuevo - desfaseReloj)) olvidarVistas();
  desfaseReloj = nuevo;
}
/**
 * La corrección solo vale si la hora de la lectura la pone el GPS. Si la pone el propio reloj adelantado,
 * la lectura no parece vieja por el reloj, sino porque lo es, y corregirla sería mentir. Se sabe por la
 * lectura que menos vieja pareció: con hora del GPS ninguna baja del adelanto. Con una sola no alcanza.
 */
let menorEdadVista = Infinity;
let primeraVista: number | null = null;
let variasVistas = false;
function olvidarVistas() {
  menorEdadVista = Infinity;
  primeraVista = null;
  variasVistas = false;
}
function anotarVista(leidaEn: number) {
  menorEdadVista = Math.min(menorEdadVista, Date.now() - leidaEn);
  if (primeraVista == null) primeraVista = leidaEn;
  else if (leidaEn !== primeraVista) variasVistas = true;
}
/** La hora de la lectura corregida con el adelanto medido; null = no hay nada que corregir. */
function recibidaCorregida(leidaEn: number): number | null {
  if (desfaseReloj == null || desfaseReloj < RELOJ_EN_HORA_MS) return null;
  if (!variasVistas || menorEdadVista < desfaseReloj - RELOJ_EN_HORA_MS) return null;
  const parece = Date.now() - leidaEn;
  if (parece <= TARDE_MS) return null;
  return Date.now() - Math.max(0, parece - desfaseReloj);
}
function marcarConSuHora<T extends object>(l: T) {
  const t = 'timestamp' in l && typeof l.timestamp === 'number' ? l.timestamp : null;
  if (t != null) anotarVista(t);
  const recibidaEn = t == null ? null : recibidaCorregida(t);
  return recibidaEn == null ? null : { ...l, recibidaEn };
}
/**
 * Recibida y no guardada, seguidas (GPS simulado, un salto, muy pronto): la primera no espera; desde la
 * segunda, cada vez más, con tope de 30 s. Volver a mandar en cada lectura solo gasta datos y batería.
 * Un viaje o un modo nuevo empieza de cero: su primera posición no hereda la espera de antes.
 */
let sinGuardarSeguidas = 0;
let esperaSinGuardarHasta = 0;
function olvidarSinGuardar() {
  sinGuardarSeguidas = 0;
  esperaSinGuardarHasta = 0;
}
/** La lectura con su hora de recepción (la tarea de fondo y la pantalla usan esta misma pieza). */
export const marcarLectura = <T extends object>(l: T) =>
  marcarConSuHora(l) ?? marcarRecibida(l, Date.now(), relojIncompatible());

export function fijarModoRastreo(modo: ModoRastreo) {
  if (modo !== 'libre') cancelarRelevo();
  if (modoActual !== modo) {
    etapaRastreo++;
    olvidarSinGuardar();
  }
  modoActual = modo;
  ponerViajeNativo(viajeRastreado, modo);
  void AsyncStorage.setItem(LLAVE_MODO, modo).catch(() => undefined);
  // C-ESTADO-DEL-TELEFONO: desconectado no hay cortes que medir; la cuenta empieza de cero.
  if (modo === 'apagado') void AsyncStorage.removeItem(LLAVE_ULTIMO_EXITO).catch(() => undefined);
  if (modo === 'apagado') olvidarNegativas();
  // C-BITACORA-CORTES: las horas de conectarse y desconectarse (una sesión por conexión).
  if (modo === 'apagado') {
    // Con A+B no llega el envío de Expo que normalmente vacía las sesiones cerradas.
    void bitacoraDesconectado().then((l) => {
      if (l?.pendientes.sesiones.some((s) => s.motor === 'nuevo')) return mandarBitacora();
    });
  } else void bitacoraConectado();
}

/**
 * C-ESTADO-DEL-TELEFONO: la hora del último envío que el servidor recibió, guardada en el teléfono
 * (sobrevive a que el fabricante cierre la app). Al siguiente envío bueno se mide el hueco: si pasó
 * de tres minutos, fue un corte y se le cuenta al servidor con el estado del teléfono.
 */
const LLAVE_ULTIMO_EXITO = 'divoox.rastreo-ultimo-exito';
// C-AVISO-MOTOR-ACTIVO: la franja y el botón consultan al responsable de los envíos. Tras
// un arranque nativo fallido la elección puede seguir guardada, pero quien responde es Expo.
export function servicioEnPrimerPlano(): boolean | null {
  return mandaElNativo() ? motorNativoVivo() : expoEnPrimerPlano();
}
/** El botón pide la posición al mismo servicio que está enviando y que recibe los acuses. */
export function servicioNativoActivo(): boolean {
  return mandaElNativo() && motorNativoVivo() === true;
}
export async function ultimoEnvioAceptado(): Promise<number | null> {
  if (mandaElNativo()) return ultimoEnvioNativoEn();
  const n = Number(await AsyncStorage.getItem(LLAVE_ULTIMO_EXITO));
  if (mandaElNativo()) return ultimoEnvioNativoEn();
  return Number.isFinite(n) && n > 0 ? n : null;
}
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
// Se fija al recibir la lectura, antes de esperar sesión, red u otro envío.
function puntoDeViaje(p: ReturnType<typeof cuerpoUbicacion>, viajeId: string | null) {
  return viajeId ? { ...p, viajeId } : p;
}
TaskManager.defineTask(TAREA_UBICACION, async ({ data, error }) => {
  if (error || !data || cuenta === null) return;
  const turno = generacion;
  const viajeId = viajeRastreado;
  // Si la última lectura coincide con el encendido, esperar el resultado.
  // Un arranque rechazado deja a Expo como único responsable de mandarla.
  if (mandaElNativo() && iniciando && motorNativoVivo() !== true) await iniciando;
  if (turno !== generacion || mandaElNativo()) return;
  trabajosExpo++;
  try {
    ultimaLecturaTarea = Date.now();
    const modo = await modoAlArrancar();
    if (turno !== generacion) return;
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
      if (turno !== generacion) return;
      const delViaje = (l: Location.LocationObject) =>
        puntoDeViaje(cuerpoUbicacion(marcarLectura(l)), viajeId);
      for (const l of anteriores) cola.agregar(delViaje(l));
      guardarCola();
    }
    // El sistema puede entregar el lote tarde. Conservar la edad del último punto.
    const tarde = modo === 'libre' && viajeId == null && llegoTarde(ultima);
    const envio = anotada.then(async () => {
      const fresca = tarde ? await pedirFresca(ultima) : null;
      if (turno !== generacion || mandaElNativo()) return;
      // Sin una de ahora, la que hay sale con SU hora: nunca como recién tomada.
      const l =
        tarde && !fresca
          ? (marcarConSuHora(ultima) ?? marcarRecibida(ultima, Date.now()))
          : marcarLectura(fresca ?? ultima);
      await enviarUbicacionConCola(cuerpoUbicacion(l), modo, false, viajeId, fresca !== null);
    });
    await esperarTarea(envio, recordatorio);
  } finally {
    terminarTrabajoExpo();
  }
});

/**
 * C-UBICACION-NO-ENMUDECE (30 dic 2026): con la app detrás, Android puede entregar la lectura minutos
 * después. Esperando viajes, con la app o el servicio vivos, se le pide una de ahora con un tope corto
 * (con el envío caben en los 15 segundos del trabajo). Con viaje no: cada punto es del recorrido.
 */
const TARDE_MS = LECTURA_VIEJA_MS - 10_000;
const TOPE_FRESCA_MS = 4_000;
let soltarFresca: () => void = () => undefined;
function llegoTarde(l: Location.LocationObject): boolean {
  // Con el reloj del teléfono descuadrado toda lectura parece vieja: pedir otra no arregla nada.
  if (relojIncompatible() || Date.now() - marcarLectura(l).recibidaEn <= TARDE_MS) return false;
  return AppState.currentState === 'active' || estadoDelServicio()?.vivo === true;
}
async function pedirFresca(vieja: Location.LocationObject) {
  // Con la app detrás el reloj de JavaScript puede no correr: la entrega siguiente suelta a la anterior.
  soltarFresca();
  const corte = new AbortController();
  soltarFresca = () => corte.abort();
  try {
    const l = await conCorte(
      () =>
        Location.getCurrentPositionAsync(sinVentanaPrecision({ accuracy: Location.Accuracy.High })),
      TOPE_FRESCA_MS,
      corte.signal,
    );
    return l.timestamp > vieja.timestamp && ubicacionAdmisible(cuerpoUbicacion(l)) ? l : null;
  } catch (e) {
    console.warn('ubicación: no llegó una lectura de ahora, sale la que hay con su hora', e);
    return null;
  }
}

/**
 * C-UBICACION-NO-ENMUDECE: lo guardado no espera otra lectura del GPS para salir. Sin red, cada 15
 * segundos (el intento muere en el teléfono, no carga al servidor); si el que falla es el servidor, con la
 * misma espera creciente de siempre. Con la app detrás Android puede detener este reloj: ahí lo guardado
 * sale con la lectura siguiente o al volver a la app.
 */
const REINTENTO_SIN_RED_MS = 15_000;
let relojReintento: ReturnType<typeof setTimeout> | null = null;
function olvidarReintento() {
  if (relojReintento) clearTimeout(relojReintento);
  relojReintento = null;
}
function programarReintento(ms: number) {
  olvidarReintento();
  relojReintento = setTimeout(() => {
    relojReintento = null;
    if (!modoActual || modoActual === 'apagado') return;
    enviarUbicacionConCola(null, modoActual).catch((e: unknown) =>
      console.warn('ubicación: lo guardado no salió', e),
    );
  }, ms);
}

/**
 * Manda una lectura (la tarea de fondo y la pantalla abierta usan esta misma pieza). Sin señal, la
 * lectura queda en la cola del teléfono y se reintenta cada vez más espaciado; al volver, primero se
 * pregunta al servidor si el viaje sigue siendo suyo y después viaja todo junto, en orden.
 * C-LATIDO-UBICACION: sin cola pendiente, se manda solo si toca según el modo (activo cada 25 m,
 * libre cada 250 m) o pasaron 2 minutos.
 * Sin `lectura` (null) solo sale lo guardado. `pedida`: es una lectura recién pedida al GPS; solo si
 * hasta esa llega vieja se sospecha del reloj. `corregida`: segunda y última salida, con la hora medida.
 */
export async function enviarUbicacionConCola(
  lectura: ReturnType<typeof cuerpoUbicacion> | null,
  modo: ModoRastreo,
  forzar = false,
  viajeId: string | null = viajeRastreado,
  pedida = false,
  corregida = false,
): Promise<void> {
  if (mandaElNativo() || cuenta === null) return;
  const esperandoViajes = modo === 'libre' && viajeId == null;
  const cuerpo = lectura && {
    ...puntoDeViaje(lectura, viajeId),
    ...(esperandoViajes ? { libre: true } : {}),
  };
  const turno = generacion;
  trabajosExpo++;
  try {
    // C-SERVICIO-NO-TUMBA: ni sola ni en la cola. El servidor la rechazaría, y con ella todo su lote.
    if (cuerpo && !ubicacionAdmisible(cuerpo)) return;
    if (cuerpo?.leidaEn != null) ultimaUsada = Math.max(ultimaUsada ?? 0, cuerpo.leidaEn);
    await leerCola();
    if (turno !== generacion) return;
    const pendientes = cola.tamano() > 0;
    if (!pendientes && !cuerpo) return;
    if (!pendientes && cuerpo && !forzar && !tocaMandarSegunModo(modo, ultimoEnvio, cuerpo)) return;
    if (!pendientes && cuerpo && !forzar && Date.now() < esperaSinGuardarHasta) {
      // Esperando, la próxima lectura dirá dónde está. Con trabajo, el punto es del recorrido: se guarda.
      if (esperandoViajes) return;
      proximoIntento = Math.max(proximoIntento, esperaSinGuardarHasta);
      programarReintento(proximoIntento - Date.now());
      cola.agregar(cuerpo);
      guardarCola();
      return;
    }
    if (pendientes && cuerpo && Date.now() < proximoIntento) {
      cola.agregar(cuerpo);
      guardarCola();
      return;
    }
    const { token, ilegible } = await leerTokenConEstado();
    if (turno !== generacion) return;
    // C-SESION-ILEGIBLE-NO-APAGA: el llavero falló al leer. No es «sin sesión»: la lectura se guarda
    // y se reintenta; el rastreo sigue.
    if (ilegible) {
      if (pendientes && cuerpo) cola.agregar(cuerpo);
      await bitacoraFallo('sesion');
      if (turno !== generacion) return;
      return fallo(cuerpo, pendientes);
    }
    // Sin sesión (cerró sesión o venció): el servicio se apaga solo; no sigue gastando batería ni
    // queda la notificación fija.
    if (!token) return detenerUbicacionFondo();
    const cabeceras = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
    const salioEn = Date.now();
    try {
      let entrega: EntregaGps;
      if (pendientes || !lectura || !cuerpo) {
        if (cuerpo) cola.agregar(cuerpo);
        if (esperandoViajes && viajeRastreado == null) cola.soloUltimaLibre();
        // C-ENVIO-CABE-EN-EL-TRABAJO: guardada ANTES de salir a la red; si Android corta, no se pierde.
        guardarCola();
        // Al volver la señal, LO PRIMERO: ¿el viaje sigue siendo mío? Si no, la pantalla roja.
        if (viajeId && viajeId === viajeRastreado) {
          const d = (await pedirConTope(
            `${URL_SERVIDOR}/datos/conductor/operaciones/actual`,
            { headers: cabeceras },
            (a) => (a.ok ? a.json().catch(() => null) : null),
            TOPE_PREGUNTA_MS,
          )) as {
            operacion?: { id?: string } | null;
            perdido?: Perdido | null;
          } | null;
          if (turno !== generacion) return;
          if (
            viajeRastreado === viajeId &&
            d &&
            (d.operacion === null || (d.operacion?.id && d.operacion.id !== viajeId))
          )
            avisarPerdido(d.perdido?.id === viajeId ? d.perdido : null);
        }
        const lote = await mandarLote(cabeceras);
        if (!lote) return;
        entrega = lote;
      } else {
        entrega = await pedirConTope(
          `${URL_SERVIDOR}/datos/repartidor/ubicacion`,
          {
            method: 'POST',
            headers: cabeceras,
            // C-LATIDO-UBICACION: con la hora de la lectura; una lectura de la cola ya vieja no cuenta.
            body: JSON.stringify({
              ...paraEnviarUbicacion(lectura),
              ...(viajeId ? { viajeId } : {}),
            }),
          },
          (respuesta) => leerEntrega(respuesta, lectura, viajeId),
        );
      }
      // C-VIAJE-SIN-SENAL-COMPLETO: llegó al servidor (con la respuesta que sea): hay red.
      if (turno !== generacion) return;
      marcarRed(true);
      const { r, datos, recibido, punto } = entrega;
      // Un acuse tardío cierra su propio envío sin renovar el reloj de otro viaje.
      const guardado = entrega.guardado && entrega.viajeId === viajeRastreado;
      if (esSesionTerminada(r, datos)) {
        // Sesión vencida (401 o 429 con la marca del servidor): se apaga y queda apagada (si el
        // sistema relanza la tarea, no se rearma).
        fijarModoRastreo('apagado');
        await detenerUbicacionFondo();
      } else if (r.ok) {
        if (!recibido) {
          console.warn('ubicación: acuse inválido, se conserva la lectura');
          fallo(cuerpo, pendientes);
          await bitacoraFallo('acuse');
          return;
        }
        medirReloj(r, salioEn);
        // C-LECTURA-VIEJA-NO-ES-ENVIO: «ok» pero el servidor no la guardó. No cuenta como envío: la
        // próxima lectura sale enseguida, sin esperar los 2 minutos del latido.
        if (esLecturaVieja(datos)) viejasSeguidas += pedida && !pendientes ? 1 : 0;
        else {
          viejasSeguidas = 0;
          if (guardado) {
            ultimoEnvio = { lat: punto.lat, lng: punto.lng, en: Date.now() };
            // C-RELEVO-PUNTO-UNICO. Solo el guardado explícito de esta muestra individual.
            // No se hereda un lote, un reloj incierto ni la mera recepción HTTP.
            const cambio = seleccion ?? relevoPendiente;
            // Lo que sale sin lectura nueva (`null`) nunca confirma un relevo.
            const { lat, lng, precision, leidaEn, recibidaEn, simulada }: CuerpoUbicacion =
              lectura ?? { ...punto, precision: null, simulada: true };
            if (
              cambio &&
              cambio.turno === turno &&
              cambio.cuenta === cuenta &&
              cuenta &&
              modo === 'libre' &&
              modoActual === 'libre' &&
              viajeId == null &&
              AppState.currentState === 'active' &&
              !pendientes &&
              entrega.acuseParaRelevo &&
              colaLegible &&
              !simulada &&
              precision != null &&
              leidaEn != null &&
              Number.isSafeInteger(leidaEn) &&
              leidaEn === recibidaEn &&
              leidaEn > 0 &&
              leidaEn <= ultimoEnvio.en &&
              ultimoEnvio.en - leidaEn <= 10_000
            ) {
              cambio.acuse = {
                token,
                lectura: { lat, lng, precision, leidaEn, confirmadaEn: ultimoEnvio.en },
              };
            }
            void anotarEnvioRecibido();
          }
        }
        fallosEnvio = 0;
        proximoIntento = 0;
        anotarSinGuardar(entrega.guardado, datos);
        // Un viaje largo sin señal sale en varios grupos: lo que no cupo no espera otra lectura.
        if (cola.tamano() > 0) programarReintento(REINTENTO_SIN_RED_MS);
        else olvidarReintento();
        mandarFilaDePasos(token);
        if (esLecturaVieja(datos)) {
          await bitacoraFallo('vieja');
          const real = lectura?.leidaEn == null ? null : recibidaCorregida(lectura.leidaEn);
          // Era el reloj: sale otra vez, ya con su edad. Con la app detrás el motor puede no llegar a la
          // próxima lectura con la medida en memoria. Solo si el trabajo de la tarea todavía da tiempo.
          const daTiempo = Date.now() - salioEn < TOPE_PREGUNTA_MS;
          if (lectura && real && !pendientes && !corregida && daTiempo && turno === generacion) {
            const conHora = { ...lectura, recibidaEn: real };
            return await enviarUbicacionConCola(conHora, modo, true, viajeId, false, true);
          }
        }
        // C-BITACORA-CORTES: la cuenta llega al disco antes de que Android congele la app, y lo pendiente
        // viaja ahora que hay red, si el envío dejó tiempo dentro del trabajo de la tarea.
        await anotando;
        if (Date.now() - salioEn < TOPE_PARA_BITACORA_MS) await mandarBitacora();
      } else if (r.status === 409 && esViajeNoEsTuyo(datos)) {
        // C-UN-VIAJE-UN-CONDUCTOR: ese viaje ya no es suyo. La pantalla roja; la próxima lectura va sin
        // viaje (sigue contando como conductor conectado).
        if (entrega.viajeId && entrega.viajeId === viajeRastreado) avisarPerdido(null);
      } else {
        if (r.status >= 500 || r.status === 429) fallo(cuerpo, pendientes);
        else console.warn(`ubicación: el servidor respondió ${r.status}; la lectura se descarta`);
        // C-BITACORA-CORTES: 5xx, 429 o un 4xx que se descarta; queda en el disco enseguida.
        await bitacoraFallo(claseDeFallo({ estado: r.status }));
      }
    } catch (e) {
      if (turno !== generacion) return;
      marcarRed(false);
      sinRedEn = Date.now();
      // Sin señal: la lectura se guarda en la cola del teléfono y se reintenta más tarde.
      fallo(cuerpo, pendientes, true);
      // C-BITACORA-CORTES: sin red o tiempo agotado a los 9 segundos; queda en el disco enseguida.
      await bitacoraFallo(claseDeFallo({ error: e }));
    }
  } finally {
    terminarTrabajoExpo();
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
/**
 * C-UBICACION-NO-ENMUDECE: el tope cubre la respuesta ENTERA. Con mala señal llegan las cabeceras y el
 * cuerpo nunca; leerlo fuera del tope dejaba la cola esperando para siempre.
 */
const pedirConTope = <T>(
  url: string,
  init: RequestInit,
  leer: (r: Response) => T | Promise<T>,
  tope = TOPE_ENVIO_MS,
  cancelar?: AbortSignal,
) => conCorte(async (signal) => leer(await fetch(url, { ...init, signal })), tope, cancelar);

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR: ¿ese viaje sigue en «Llegué»? Se pregunta antes de cada aviso con la app
 * detrás (como mucho cuatro por viaje). Solo un «no» claro del servidor lo apaga: sin señal, avisa.
 */
async function sigueSinIniciar(viajeId: string): Promise<boolean> {
  const { token } = await leerTokenConEstado();
  if (!token) return true;
  const d = await pedirConTope(
    `${URL_SERVIDOR}/datos/conductor/operaciones/actual`,
    { headers: { authorization: `Bearer ${token}` } },
    async (r) =>
      r.ok ? ((await r.json()) as { operacion?: { id?: string; estado?: string } | null }) : null,
    TOPE_PREGUNTA_MS,
  );
  if (!d) return true;
  return d.operacion?.id === viajeId && d.operacion.estado === 'conductor_llego';
}
fijarPreguntaSigue(sigueSinIniciar);

// Recibir el lote y guardar la última posición son confirmaciones distintas. El servidor
// puede recibir todos los puntos y omitir una posición vieja, simulada o demasiado próxima.
async function leerEntrega(
  r: Response,
  punto: { lat: number; lng: number },
  viajeId: string | null,
  cantidad?: number,
) {
  const datos: unknown = await r.json().catch(() => null);
  const acuse = datos as {
    ok?: unknown;
    recibidos?: unknown;
    guardado?: unknown;
    simulada?: unknown;
    salto?: unknown;
    conectado?: unknown;
    lecturaVieja?: unknown;
  } | null;
  const recibido = r.ok && acuse?.ok === true && (cantidad == null || acuse.recibidos === cantidad);
  return {
    r,
    datos,
    punto,
    viajeId,
    recibido,
    soltado: false,
    guardado: recibido && acuse?.guardado === true,
    acuseParaRelevo:
      recibido &&
      r.status === 200 &&
      cantidad == null &&
      acuse?.guardado === true &&
      acuse.recibidos === undefined &&
      (acuse.conectado === undefined || acuse.conectado === true) &&
      [acuse.salto, acuse.simulada, acuse.lecturaVieja].every(
        (v) => v === undefined || v === false,
      ),
  };
}
type EntregaGps = Awaited<ReturnType<typeof leerEntrega>>;

// La pantalla, la tarea de fondo y los pasos pendientes comparten un solo envío.
// Si se agregaron puntos durante la espera, solo salen los que faltan tras el acuse.
let vaciandoLote: Promise<EntregaGps | null> | null = null;
/**
 * C-UBICACION-NO-ENMUDECE: con la app detrás Android detiene los temporizadores, y con ellos el tope del
 * envío. Por eso también se mira el reloj: pasado el plazo, el envío colgado se corta y sale el siguiente.
 */
let loteDesde = 0;
let cortarLote: AbortController | null = null;
function soltarLoteColgado() {
  if (!vaciandoLote || Date.now() - loteDesde <= TOPE_ENVIO_MS + 1_000) return;
  vaciandoLote = null;
  cortarLote?.abort();
}
async function mandarLote(cabeceras: Record<string, string>): Promise<EntregaGps | null> {
  const turno = generacion;
  soltarLoteColgado();
  while (vaciandoLote) {
    const anterior = await vaciandoLote;
    // Si se retiró el grupo anterior por un rechazo definitivo también puede salir el siguiente.
    if (!anterior?.soltado || turno !== generacion) return null;
  }
  if (cola.tamano() === 0) return null;
  loteDesde = Date.now();
  cortarLote = new AbortController();
  const envio = enviarLote(cabeceras, cortarLote.signal).finally(() => {
    if (vaciandoLote === envio) vaciandoLote = null;
  });
  vaciandoLote = envio;
  return envio;
}

async function enviarLote(
  cabeceras: Record<string, string>,
  cancelar: AbortSignal,
): Promise<EntregaGps | null> {
  const destino = cola;
  const turno = generacion;
  const limite = Date.now() + TOPE_ENVIO_MS;
  let entrega: EntregaGps | null = null;
  // Todos los grupos comparten el mismo plazo de la tarea. Los que no alcancen a
  // salir quedan en el disco con el viaje original, aunque cambie la pantalla.
  for (const lote of destino.tomarLotes()) {
    const queda = Math.min(TOPE_ENVIO_MS, limite - Date.now());
    if (queda <= 0 || turno !== generacion) break;
    // El acuse corresponde a la posición final del grupo que salió.
    entrega = await pedirConTope(
      `${URL_SERVIDOR}/datos/repartidor/ubicaciones`,
      {
        method: 'POST',
        headers: cabeceras,
        body: JSON.stringify({
          puntos: lote.puntos,
          ...(lote.viajeId ? { viajeId: lote.viajeId } : {}),
        }),
      },
      (respuesta) => leerEntrega(respuesta, lote.puntos.at(-1)!, lote.viajeId, lote.puntos.length),
      queda,
      cancelar,
    );
    const { r } = entrega;
    if (destino !== cola) return null;
    // Los rechazos definitivos sueltan únicamente su grupo. Una respuesta inválida,
    // incompleta o transitoria detiene la serie y conserva todo lo que falta.
    if (
      entrega.recibido ||
      r.status === 409 ||
      r.status === 422 ||
      r.status === 400 ||
      r.status === 413
    ) {
      lote.soltar();
      entrega.soltado = true;
      guardarCola();
    } else break;
    if (
      r.status === 409 &&
      lote.viajeId &&
      lote.viajeId === viajeRastreado &&
      esViajeNoEsTuyo(entrega.datos)
    )
      break;
  }
  return entrega;
}

/**
 * C-VIAJE-SIN-SENAL-COMPLETO (22 dic 2026, Novi): los puntos guardados salen ANTES que los pasos
 * guardados. Si el «terminar» llegaba primero, el viaje se cerraba sin el camino recorrido sin internet.
 * La fila de pasos lo llama antes de mandar (con la app delante o detrás). Nunca la frena: sin señal
 * todavía, los puntos siguen guardados y el servidor igual suma los que lleguen después.
 */
export async function vaciarColaGps(): Promise<void> {
  if (mandaElNativo() || cuenta === null) return;
  const turno = generacion;
  trabajosExpo++;
  try {
    await leerCola();
    if (turno !== generacion) return;
    if (cola.tamano() === 0) return;
    const token = await leerTokenGuardado();
    if (!token || turno !== generacion) return;
    // Un segundo vaciado se une al envío actual. Si entretanto llega una lectura,
    // su propio envío le dará el acuse de ese punto.
    soltarLoteColgado();
    if (vaciandoLote) await vaciandoLote;
    else await mandarLote({ 'content-type': 'application/json', authorization: `Bearer ${token}` });
  } finally {
    terminarTrabajoExpo();
  }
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

function anotarSinGuardar(guardado: boolean, datos: unknown) {
  sinGuardarSeguidas = guardado ? 0 : sinGuardarSeguidas + 1;
  if (sinGuardarSeguidas < 2) {
    esperaSinGuardarHasta = 0;
    return;
  }
  const espera = esperaSondeo(15_000, sinGuardarSeguidas - 1, 30_000);
  // El servidor puede decir cuánto falta para que valga la pena.
  const falta = Number((datos as { faltaS?: unknown } | null)?.faltaS) * 1000;
  esperaSinGuardarHasta = Date.now() + (falta > 0 ? Math.min(espera, falta) : espera);
}

function fallo(
  cuerpo: ReturnType<typeof cuerpoUbicacion> | null,
  yaEnCola = false,
  sinRed = false,
) {
  if (!yaEnCola && cuerpo) cola.agregar(cuerpo);
  guardarCola();
  fallosEnvio += 1;
  // Con un pedido, viaje o ruta en curso el cliente no puede dejar de ver al conductor: tope de
  // 30 s. Conectado sin trabajo, hasta 2 min; si lo que falta es la red, también 30 s: al volver, el
  // conductor libre no puede quedar dos minutos fuera del reparto.
  const espera = esperaSondeo(
    15_000,
    fallosEnvio,
    sinRed || modoActual === 'activo' ? 30_000 : undefined,
  );
  proximoIntento = Date.now() + espera;
  programarReintento(sinRed ? REINTENTO_SIN_RED_MS : espera);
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
function terminarArranque() {
  iniciando = null;
  seleccion = null;
  revisarAhora().catch((e: unknown) => console.warn('ubicación: no se pudo revisar', e));
  intentarRelevoPendiente();
}

// C-RELEVO-TRAS-LECTURA: al conectarse, el GPS de pantalla puede ganar la carrera al selector.
// Expo sigue trabajando hasta que se desocupen tanto el arranque como las lecturas. Confirmamos
// el selector una sola vez más para respetar el freno. Sin sondeo ni otro pedido de permisos.
function intentarRelevoPendiente() {
  const relevo = relevoPendiente;
  // Si la lectura terminó detrás, la siguiente vuelta al frente reconfirma el selector.
  if (!relevo || iniciando || trabajosExpo > 0 || AppState.currentState !== 'active') return;
  iniciando = confirmarRelevo(relevo)
    .catch((e: unknown) => {
      console.warn('ubicación: no se pudo confirmar el relevo', e);
      return false;
    })
    .finally(() => {
      if (AppState.currentState === 'active' || mandaElNativo()) relevoPendiente = null;
      terminarArranque();
    });
}

async function confirmarRelevo(relevo: Relevo) {
  const vigente = () =>
    relevoPendiente === relevo &&
    relevo.turno === generacion &&
    relevo.cuenta === cuenta &&
    cuenta !== null &&
    modoActual === 'libre' &&
    viajeRastreado == null &&
    AppState.currentState === 'active' &&
    !mandaElNativo();
  const seguro = () => vigente() && trabajosExpo === 0 && colaLegible && cola.tamano() === 0;
  if (!seguro()) return false;
  const token = await leerTokenGuardado();
  if (!token || !seguro()) return false;
  await acordarMotorConServidor({
    token,
    servidor: URL_SERVIDOR,
    enViaje: false,
    preparar: async (nativo) => {
      if (!nativo || !vigente()) return false;
      // Otra lectura pudo empezar mientras el servidor contestaba. Se espera su fin una vez,
      // sin retener el arranque más que el plazo de un envío. La comprobación final decide.
      if (trabajosExpo > 0) {
        await new Promise<void>((resolve) => {
          const tope = setTimeout(resolve, TOPE_ENVIO_MS);
          relevo.desbloquear = () => {
            clearTimeout(tope);
            resolve();
          };
        });
      }
      return seguro();
    },
    vigente: (nativo) => nativo && seguro(),
  });
  if (relevo.turno !== generacion || relevo.cuenta !== cuenta || !mandaElNativo()) return false;
  return iniciarConMotorNativo('conectar', relevo);
}

type RecuperacionBateria = { vigente: () => boolean; token: string };

// C-BATERIA-EN-VIAJE. Una transición confirmada de Restringida a libre, no un
// cambio de optimización ni la falta de un acuse. El regreso y la comprobación
// en pantalla comparten este observador y el arranque único de siempre.
export function observarRestriccionBateria(
  textos: Pick<TextosRastreo, 'titulo' | 'cuerpo'>,
  conectado: (viaje: string | null) => boolean,
  alCambiar: (restringida: boolean | null) => void,
) {
  let anterior: boolean | null | undefined;
  let pendiente: (() => Promise<void>) | null = null;
  let recuperando = false;
  function preparar() {
    const turno = generacion;
    const viaje = viajeRastreado;
    const etapa = etapaRastreo;
    const titular = cuenta;
    const modo = modoActual;
    const sesion = conectado(viaje) ? leerTokenGuardado().catch(() => null) : null;
    const vigente = () =>
      conectado(viaje) &&
      turno === generacion &&
      etapa === etapaRastreo &&
      titular != null &&
      titular === cuenta &&
      viaje === viajeRastreado &&
      modo === modoActual &&
      modo !== 'apagado' &&
      AppState.currentState === 'active' &&
      bateriaRestringida() === false &&
      !motorNativoDesconectadoPorServidor();
    return async () => {
      const token = await sesion;
      if (!token || !vigente() || token !== (await leerTokenGuardado()) || !vigente()) return;
      olvidarBateriaLibre();
      if (servicioEnPrimerPlano() !== true)
        await iniciarUbicacionFondo(
          { titulo: textos.titulo, cuerpo: textos.cuerpo },
          { vigente, token },
        );
      // Levantar el servicio no significa haber obtenido ni confirmado un punto.
      if (
        vigente() &&
        servicioNativoActivo() &&
        token === (await leerTokenGuardado()) &&
        vigente() &&
        !(await solicitarUbicacionNativaAhora())
      )
        console.warn('ubicación: no se aceptó la lectura tras liberar la batería');
    };
  }
  return () => {
    if (Platform.OS !== 'android' || AppState.currentState !== 'active') return false;
    const ahora = bateriaRestringida();
    if (ahora !== anterior) {
      anterior = ahora;
      alCambiar(ahora);
    }
    if (ahora === true) pendiente ??= preparar();
    if (ahora !== false || !pendiente || recuperando) return recuperando;
    const recuperar = pendiente;
    pendiente = null;
    recuperando = true;
    void recuperar()
      .catch((e: unknown) => console.warn('ubicación: no se pudo recuperar tras la restricción', e))
      .finally(() => {
        recuperando = false;
        // Android pudo mandar Driver detrás al consultar el permiso. Solo la
        // pantalla que conserva este viaje puede volver a probar al regresar.
        if (AppState.currentState !== 'active') pendiente ??= recuperar;
      });
    return true;
  };
}

export function iniciarUbicacionFondo(
  textos: TextosRastreo,
  recuperacion?: RecuperacionBateria,
): Promise<boolean> {
  // Corre cada vez que la app vuelve al frente: el aviso de la batería no sobrevive a su arreglo.
  olvidarBateriaLibre();
  if (iniciando) {
    // Si la vuelta al frente llegó primero, todavía faltan los permisos y la elección al conectar.
    if (arranqueSinSelector && textos.explicacion) conexionPendiente = textos;
    return iniciando;
  }
  arranqueSinSelector = !textos.explicacion;
  iniciando = iniciarInterno(textos, recuperacion)
    .then((ok) => {
      arranqueSinSelector = false;
      const conectar = conexionPendiente;
      conexionPendiente = null;
      if (!conectar || modoActual !== 'libre' || viajeRastreado != null) return ok;
      return iniciarInterno(conectar);
    })
    .finally(terminarArranque);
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
  const turno = generacion;
  const vigente = () => turno === generacion && cuenta !== null && modoActual !== 'apagado';
  if (!vigente()) return;
  olvidarNegativas();
  if (!servicioNativoActivo()) {
    const guardados = await AsyncStorage.getItem(LLAVE_TEXTOS).catch(() => null);
    if (!guardados || !vigente()) return;
    await iniciarUbicacionFondo(JSON.parse(guardados) as TextosRastreo);
  }
  if (vigente() && mandaElNativo() && !(await solicitarUbicacionNativaAhora()))
    console.warn('ubicación: el servicio no aceptó la lectura inmediata');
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

async function iniciarInterno(
  textos: TextosRastreo,
  recuperacion?: RecuperacionBateria,
): Promise<boolean> {
  const turno = generacion;
  const vigente = () =>
    turno === generacion && cuenta !== null && (!recuperacion || recuperacion.vigente());
  const libre = () => vigente() && viajeRastreado == null && modoActual === 'libre';
  if (!vigente()) return false;
  if (textos.explicacion && libre() && Platform.OS === 'android' && !mandaElNativo())
    seleccion = { turno, cuenta };
  try {
    void AsyncStorage.setItem(
      LLAVE_TEXTOS,
      JSON.stringify({ titulo: textos.titulo, cuerpo: textos.cuerpo }),
    ).catch(() => undefined);
    const actual = await Location.getForegroundPermissionsAsync();
    if (recuperacion && (!actual.granted || !vigente())) return false;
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
    // C-RASTREO-NATIVO: una consulta al conectar. Solo se reconfirma si Expo estaba ocupado al
    // recibir el sí. Nunca en viaje. Si no contesta, se conserva el servicio que esté vivo.
    if (!vigente()) return false;
    if (textos.explicacion) {
      // Una conexión explícita reemplaza el relevo que quedó esperando en segundo plano.
      relevoPendiente = null;
      let reemplazoVivo = false;
      nativoNoArranco = false;
      void bitacoraMotorCaido(false);
      await acordarMotorConServidor({
        token: await leerTokenGuardado(),
        servidor: URL_SERVIDOR,
        enViaje: viajeRastreado != null || modoActual === 'activo',
        preparar: async (nativo) => {
          if (!libre()) return false;
          if (nativo) {
            // No basta mirar la cola en memoria cuando el proceso acaba de renacer.
            await leerCola();
            return colaLegible;
          }
          if (!motorNativoEncendido()) return true;
          reemplazoVivo = await prepararRelevoExpo(textos, libre, vigente);
          return reemplazoVivo;
        },
        vigente: (nativo) => {
          if (!libre()) return false;
          if (!nativo)
            return (
              !motorNativoEncendido() ||
              (reemplazoVivo && colaNativaVacia() && estadoDelServicio()?.vivo === true)
            );
          if (trabajosExpo > 0 && !mandaElNativo())
            relevoPendiente = seleccion ?? { turno, cuenta };
          return trabajosExpo === 0 && cola.tamano() === 0;
        },
      });
      if (!vigente()) return false;
      if (reemplazoVivo && !motorNativoEncendido()) {
        dejarDeOirNativo?.();
        dejarDeOirNativo = null;
        armadaEnEsteProceso = reemplazoVivo;
        ultimaLecturaTarea = Date.now();
        void bitacoraMotorCaido(false);
        return true;
      }
    }
    // Manda uno solo: con el nativo elegido y arrancado, el de siempre no se arma. Si el nativo no
    // arranca, se sigue abajo con el de siempre: el conductor nunca queda sin rastreo.
    if (mandaElNativo()) {
      if (await iniciarConMotorNativo('conectar', seleccion, recuperacion)) return true;
      if (recuperacion && mandaElNativo()) return false;
    }
    if (!vigente()) return false;
    const yaRegistrada = await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION);
    if (!vigente()) return false;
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
      if (!vigente()) return false;
      if (!rearmar) {
        // Recién abierta tras un cierre del proceso, la app puede no estar «delante» todavía: se
        // espera a que lo esté y se vuelve a mirar (una sola vez).
        if (
          !recuperacion &&
          Platform.OS === 'android' &&
          !armadaEnEsteProceso &&
          AppState.currentState !== 'active'
        )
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
          if (!vigente()) return false;
          if (!recuperacion) reintentarConPausa(textos);
          return true;
        }
      }
      // Al volver del permiso no delegar a un observador sin sesión ni viaje.
      if (!vigente()) return false;
      if (recuperacion && recuperacion.token !== (await leerTokenGuardado())) return false;
      // C-SERVICIO-SE-REARMA: registrada pero sin servicio en primer plano. Volver a arrancarla no
      // hace nada (la librería solo actualiza opciones): se apaga y se arma de nuevo, con la app delante.
      // C-ARRANQUE-NO-APAGA: entre la primera mirada y este punto hubo esperas; si la app ya pasó
      // atrás, Android no dejaría arrancar de nuevo. No se detiene: se reintenta al volver al frente.
      if (Platform.OS === 'android' && AppState.currentState !== 'active') {
        if (recuperacion) return false;
        reintentarDelante(textos);
        return true;
      }
      if (!vigente()) return false;
      await Location.stopLocationUpdatesAsync(TAREA_UBICACION);
    }
    if (recuperacion && recuperacion.token !== (await leerTokenGuardado())) return false;
    if (!vigente()) return false;
    const intentoEn = Date.now();
    await Location.startLocationUpdatesAsync(TAREA_UBICACION, opcionesRastreo(textos));
    if (!vigente()) {
      if (!recuperacion || turno !== generacion || cuenta === null || modoActual === 'apagado')
        await detenerTareaDeSiempre('desconectado');
      return false;
    }
    ultimaLecturaTarea = Date.now();
    // C-SERVICIO-NO-TUMBA: «armado» solo si Android de verdad lo dejó en primer plano.
    armadaEnEsteProceso = await confirmarServicio(intentoEn, await permisoDeFondo());
    if (!armadaEnEsteProceso) {
      if (!recuperacion) reintentarConPausa(textos);
    } else if (yaRegistrada) rearmadoEn = Date.now();
    return true;
  } catch (e) {
    console.warn('ubicación en segundo plano: no se pudo iniciar', e);
    // No dejar un segundo intento sin el control de la sesión y el viaje originales.
    if (recuperacion) return false;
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

/**
 * Al volver, la tarea puede arrancar antes de que el nativo suelte el turno.
 * Las lecturas de Expo no se envían mientras siga seleccionado el nativo.
 */
async function prepararRelevoExpo(
  textos: TextosRastreo,
  libre: () => boolean,
  vigente: () => boolean,
) {
  if (!colaNativaVacia() || AppState.currentState !== 'active') return false;
  try {
    const registrada = await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION);
    if (!libre() || AppState.currentState !== 'active') return false;
    if (registrada && estadoDelServicio()?.vivo) return true;
    if (registrada) {
      await Location.stopLocationUpdatesAsync(TAREA_UBICACION);
      if (!libre() || AppState.currentState !== 'active') return false;
    }
    const intento = Date.now();
    await Location.startLocationUpdatesAsync(TAREA_UBICACION, opcionesRastreo(textos));
    if (!vigente()) {
      await detenerTareaDeSiempre('desconectado');
      return false;
    }
    return (
      (await confirmarServicio(intento, await permisoDeFondo())) &&
      estadoDelServicio()?.vivo === true
    );
  } catch (e) {
    console.warn('ubicación: se conserva el nativo porque Expo no confirmó el relevo', e);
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
async function iniciarConMotorNativo(
  causa: string,
  cambio: Relevo | null = null,
  recuperacion?: RecuperacionBateria,
): Promise<boolean> {
  const turno = generacion;
  const sesion = await leerTokenConEstado();
  if (turno !== generacion || cuenta === null) return false;
  if (recuperacion) {
    if (!recuperacion.vigente() || sesion.ilegible || sesion.token !== recuperacion.token)
      return false;
    if (motorNativoVivo() === true) return true;
  }
  if (sesion.ilegible && motorNativoVivo() === true) return true;
  const confirmada =
    cambio &&
    (cambio === seleccion || cambio === relevoPendiente) &&
    cambio.cuenta === cuenta &&
    cambio.turno === turno &&
    cambio.acuse &&
    cambio.acuse.token === sesion.token &&
    !sesion.ilegible &&
    AppState.currentState === 'active' &&
    modoActual === 'libre' &&
    viajeRastreado == null &&
    trabajosExpo === 0 &&
    colaLegible &&
    cola.tamano() === 0
      ? cambio.acuse.lectura
      : undefined;
  const respuesta = iniciarMotorNativo({
    confirmada,
    token: sesion.token,
    servidor: URL_SERVIDOR,
    viajeId: viajeRastreado,
    modo: modoActual ?? 'libre',
    causa,
  });
  const vivo = respuesta === 'pedido' && (await esperarNativoVivo());
  if (turno !== generacion || (recuperacion && !recuperacion.vigente())) return false;
  if (!vivo) {
    nativoNoArranco = true;
    // C-BITACORA-CORTES: desde aquí los cortes son del motor de siempre, que es el que corre.
    void bitacoraMotorCaido(true);
    console.warn('motor nativo: no arrancó, sigue el motor de siempre', respuesta);
    detenerMotorNativo('no_arranco');
    return false;
  }
  // La elección del servidor llega después de abrir la conexión. Cambiar el motor de
  // la sesión recién cuando se confirmó el servicio, incluso sin ningún envío JS.
  // La hora del último envío de Expo deja de ser una referencia mientras otro motor cubre el turno.
  void AsyncStorage.removeItem(LLAVE_ULTIMO_EXITO).catch((e: unknown) =>
    console.warn('ubicación: no se pudo cerrar el reloj de Expo', e),
  );
  void bitacoraMotorCaido(false).then(() => mandarBitacora());
  await detenerTareaDeSiempre('cambio_a_nativo');
  if (turno !== generacion) return false;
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
  cancelarRelevo();
  olvidarReintento();
  generacion++;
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
  } catch (e) {
    console.warn('ubicación: no se pudo verificar la parada de Expo', motivo, e);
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
  const turno = generacion;
  if (cuenta === null || Platform.OS !== 'android') return false;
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
  if (iniciando) await iniciando;
  if (turno !== generacion) return false;
  if (motorNativoDesconectadoPorServidor()) return false;
  // C-RASTREO-NATIVO (solo la copia de pruebas): el aviso levanta el servicio nativo; el de siempre no.
  if (mandaElNativo()) {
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
  if (turno !== generacion || mandaElNativo()) return false;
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
  if (turno !== generacion || mandaElNativo()) return false;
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
