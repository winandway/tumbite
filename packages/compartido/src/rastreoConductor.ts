import { EDAD_ABSURDA_MS, LATIDO_UBICACION_MS, MOVIDO_LATIDO_M } from './latidoUbicacion';
import { metrosEntre, type Punto } from './llegada';

/**
 * C-GPS-PANTALLA-APAGADA (13 nov 2026, todos los países): la ubicación del conductor con la
 * pantalla apagada. Como Dasher y Uber Driver: se rastrea mientras está conectado o tiene un
 * pedido, viaje o ruta en curso, y se para en cuanto se desconecta sin trabajo pendiente. Nunca
 * se rastrea a alguien desconectado.
 *
 * Presupuesto de escrituras: cada envío guarda una muestra en el servidor. Con trabajo en curso se
 * manda cada 25 m (los hitos de «llegó al restaurante / a la puerta» lo necesitan); libre, solo al
 * moverse 250 m o con el latido de 2 minutos (el despacho necesita una posición de los últimos
 * 10 minutos, no una por cuadra).
 */
export type ModoRastreo = 'apagado' | 'libre' | 'activo';

export const MOVIDO_LIBRE_M = 250;

export function modoRastreo(e: {
  conectado: boolean;
  pedidoActivo?: boolean;
  viajeActivo?: boolean;
  rutaFlexActiva?: boolean;
  conSesion?: boolean;
}): ModoRastreo {
  if (e.conSesion === false) return 'apagado';
  if (e.pedidoActivo || e.viajeActivo || e.rutaFlexActiva) return 'activo';
  return e.conectado ? 'libre' : 'apagado';
}

/**
 * C-APP-NO-APAGA-EL-RASTREO (12 dic 2026, emergencia de Venezuela: «abrió WhatsApp, mandó un mensaje
 * y cuando regresó estaba cerrado»). Mientras Driver NO sabe todavía qué dice el servidor (la app
 * acaba de abrirse, o Android la sacó de memoria y vuelve a armar la pantalla, o no hay señal), el
 * rastreo no se toca: `null`. Antes ese rato contaba como «desconectado»: la pantalla apagaba el
 * servicio de ubicación y guardaba «apagado», el servidor dejaba de recibir su posición y el
 * conductor quedaba sin viajes. El rastreo solo se apaga cuando el servidor DICE que está
 * desconectado y sin trabajo, o cuando ya no hay sesión.
 */
export function modoRastreoSiSeSabe(
  estadoCargado: boolean,
  e: Parameters<typeof modoRastreo>[0],
): ModoRastreo | null {
  if (e.conSesion === false) return 'apagado';
  return estadoCargado ? modoRastreo(e) : null;
}

/**
 * C-APP-NO-APAGA-EL-RASTREO: al desmontarse la pantalla de inicio el rastreo se apaga SOLO si ya no
 * hay sesión (cerró sesión o venció). Si Android destruyó la pantalla con la app detrás de otra, el
 * servicio de ubicación sigue: el conductor sigue conectado.
 */
export function apagarRastreoAlSalir(haySesion: boolean): boolean {
  return !haySesion;
}

/** C-SERVICIO-SE-REARMA: más de esto sin una lectura de la tarea de fondo = el servicio está callado. */
export const SERVICIO_CALLADO_MS = 2 * 60_000;

/**
 * C-SERVICIO-SE-REARMA (13 dic 2026, emergencia de Venezuela: «solo me dice tienes 10 minutos
 * desconectado y estoy conectado»). Cuando Android cierra el proceso de Driver (ahorro de batería,
 * poca memoria, reinicio, actualización), la librería de ubicación restaura la tarea al volver a
 * abrirse, pero SIN el servicio en primer plano: solo lo arranca si la app está delante en ese
 * instante, y al restaurar no lo está. Y como la tarea sigue registrada, «¿ya está arrancado?» dice
 * que sí y volver a arrancarla no hace nada. Desde ahí la ubicación solo llega con la app abierta.
 *
 * Regla: con Android, la app delante y la tarea registrada, se apaga y se vuelve a armar (eso sí
 * levanta el servicio con su notificación fija) cuando este proceso todavía no la armó él mismo,
 * cuando la tarea lleva más de SERVICIO_CALLADO_MS sin dar una lectura, o cuando la notificación
 * fija del servicio NO está entre las notificaciones activas de la app (`servicioVisible` false: el
 * servicio está muerto aunque la tarea siga registrada). `servicioVisible` null = no se puede saber
 * (sin permiso de notificaciones, Android no la muestra aunque el servicio esté vivo). Nunca con la app detrás:
 * Android no deja arrancar el servicio desde atrás y quedaría apagado.
 */
export function debeRearmarServicio(p: {
  plataforma: string;
  appDelante: boolean;
  tareaRegistrada: boolean;
  armadaEnEsteProceso: boolean;
  ultimaLecturaTarea: number | null;
  ahora: number;
  servicioVisible?: boolean | null;
}): boolean {
  if (p.plataforma !== 'android' || !p.appDelante || !p.tareaRegistrada) return false;
  if (!p.armadaEnEsteProceso || p.servicioVisible === false) return true;
  return p.ultimaLecturaTarea === null || p.ahora - p.ultimaLecturaTarea > SERVICIO_CALLADO_MS;
}

/**
 * Revisión del 13 nov 2026: el sistema puede relanzar la tarea de fondo sin abrir la pantalla (y sin
 * que nadie llame a fijarModoRastreo). Se usa el modo que se guardó la última vez; con duda, el más
 * frecuente (activo: con un pedido en curso nunca se manda menos de lo necesario), y apagado si no
 * hay sesión.
 */
export function modoGuardadoAlArrancar(guardado: string | null, conSesion: boolean): ModoRastreo {
  if (!conSesion) return 'apagado';
  return guardado === 'apagado' || guardado === 'libre' || guardado === 'activo'
    ? guardado
    : 'activo';
}

export function tocaMandarSegunModo(
  modo: ModoRastreo,
  ultimo: (Punto & { en: number }) | null,
  lectura: Punto,
  ahora = Date.now(),
): boolean {
  if (modo === 'apagado') return false;
  if (!ultimo) return true;
  if (ahora - ultimo.en >= LATIDO_UBICACION_MS) return true;
  const umbral = modo === 'activo' ? MOVIDO_LATIDO_M : MOVIDO_LIBRE_M;
  return metrosEntre(ultimo, lectura) >= umbral;
}

export type CuerpoUbicacion = {
  lat: number;
  lng: number;
  precision: number | null;
  simulada: boolean;
  /**
   * C-LATIDO-UBICACION: hora (reloj del celular, ms) en que el GPS hizo esta lectura. Viaja con
   * `enviadaEn` (mismo reloj) para que el servidor sepa su edad aunque el reloj del celular esté mal.
   */
  leidaEn?: number;
  /**
   * Revisión 2 del 13 nov 2026: Date.now() del celular en el momento en que la app RECIBIÓ la
   * lectura (`marcarRecibida`). La hora del GPS puede venir de otro reloj (en Android, la del
   * satélite) y con el reloj del sistema mal puesto toda lectura parecería vieja. No viaja: al
   * enviar se convierte en `edadMs`, medida con el mismo reloj.
   */
  recibidaEn?: number;
};

/** Conserva la captura de una lectura diferida. Ante relojes incompatibles usa la recepción. */
export function marcarRecibida<T extends object>(
  l: T,
  ahora = Date.now(),
  relojIncompatible = false,
): T & { recibidaEn: number } {
  const t = 'timestamp' in l ? l.timestamp : null;
  const recibidaEn =
    !relojIncompatible &&
    typeof t === 'number' &&
    t > 0 &&
    t <= ahora &&
    ahora - t <= EDAD_ABSURDA_MS
      ? t
      : ahora;
  return { ...l, recibidaEn };
}

/**
 * C-LECTURA-VIEJA-NO-ES-ENVIO (25 dic 2026): el servidor contesta «ok» pero no guardó nada porque la
 * lectura le llegó vieja. Con el reloj del teléfono adelantado pasa con TODAS: la app creía que enviaba.
 */
export function esLecturaVieja(datos: unknown): boolean {
  return (
    typeof datos === 'object' &&
    datos !== null &&
    (datos as { lecturaVieja?: unknown }).lecturaVieja === true
  );
}
/**
 * C-ESTADO-DEL-TELEFONO (25 dic 2026): un «corte» es un hueco de más de tres minutos entre dos envíos
 * que el servidor recibió, con el conductor conectado todo ese rato. Se anota cuánto duró y quién lo
 * revivió: la tarea de fondo sola («tarea»), el conductor al volver a la pantalla («pantalla») o un
 * proceso recién nacido, porque el teléfono había cerrado la app («arranque»). Más de un día no es un
 * corte: es otra jornada.
 */
export const MINIMO_CORTE_S = 180;
export const MAXIMO_CORTE_S = 86_400;
export type OrigenCorte = 'tarea' | 'pantalla' | 'arranque';
export function corteDeUbicacion(o: {
  ultimoExitoEn: number | null;
  ahora: number;
  primerEnvioDelProceso: boolean;
  appDelante: boolean;
}): { s: number; origen: OrigenCorte } | null {
  if (!o.ultimoExitoEn) return null;
  const s = Math.round((o.ahora - o.ultimoExitoEn) / 1000);
  if (s < MINIMO_CORTE_S || s > MAXIMO_CORTE_S) return null;
  return { s, origen: o.primerEnvioDelProceso ? 'arranque' : o.appDelante ? 'pantalla' : 'tarea' };
}

/** Tras tantas seguidas, la hora del GPS y la del teléfono no cuadran: se usa la hora de recepción. */
export const VIEJAS_PARA_DESCONFIAR = 3;

/**
 * Lo que de verdad viaja. Con la lectura marcada al recibirla: su edad (`edadMs`, un solo reloj).
 * Sin marca (por ejemplo, la última conocida del sistema): la hora del GPS y la del envío, como antes.
 */
export function paraEnviarUbicacion(
  cuerpo: CuerpoUbicacion,
  ahora = Date.now(),
): Omit<CuerpoUbicacion, 'recibidaEn'> & { enviadaEn: number; edadMs?: number } {
  const { recibidaEn, ...resto } = cuerpo;
  if (recibidaEn == null) return { ...resto, enviadaEn: ahora };
  const { leidaEn: _hora, ...sinHora } = resto;
  void _hora;
  return { ...sinHora, edadMs: Math.round(ahora - recibidaEn), enviadaEn: ahora };
}

/** Lo único que viaja al servidor: posición, precisión y si el propio celular la marca simulada. */
export function cuerpoUbicacion(l: {
  coords: { latitude: number; longitude: number; accuracy?: number | null };
  mocked?: boolean;
  timestamp?: number;
  recibidaEn?: number;
}): CuerpoUbicacion {
  return {
    lat: l.coords.latitude,
    lng: l.coords.longitude,
    precision: l.coords.accuracy ?? null,
    simulada: l.mocked === true,
    ...(typeof l.timestamp === 'number' && Number.isFinite(l.timestamp)
      ? { leidaEn: Math.round(l.timestamp) }
      : {}),
    ...(typeof l.recibidaEn === 'number' ? { recibidaEn: l.recibidaEn } : {}),
  };
}

/**
 * Cola corta sin señal: el servidor no recibe la hora de la lectura, así que mandar un punto viejo
 * lo pondría donde ya no está. Se guarda solo el último y se entrega mientras tenga menos de
 * 2 minutos; más viejo se descarta.
 */
export const PENDIENTE_VIGENTE_MS = 120_000;

export function colaUbicacion() {
  let pendiente: { cuerpo: CuerpoUbicacion; en: number } | null = null;
  return {
    guardar(cuerpo: CuerpoUbicacion, ahora = Date.now()) {
      pendiente = { cuerpo, en: ahora };
    },
    tomar(ahora = Date.now()): CuerpoUbicacion | null {
      const p = pendiente;
      pendiente = null;
      if (!p || ahora - p.en >= PENDIENTE_VIGENTE_MS) return null;
      return p.cuerpo;
    },
  };
}

/**
 * Como Dasher («Otorga permisos para disfrutar de la mejor experiencia»): antes del cuadro del
 * sistema se explica para qué se usa la ubicación. Solo si todavía no lo dio y se le puede pedir.
 */
export function necesitaExplicacionPrevia(p: { granted: boolean; canAskAgain: boolean }): boolean {
  return !p.granted && p.canAskAgain;
}

/**
 * C-RASTREO-NO-SE-APAGA (15 dic 2026, orden de Richard: «vamos a cumplir las leyes de Google, lo que
 * pida») — todos los países · Driver Android. Desde Android 14, sin «Permitir todo el tiempo»
 * (ACCESS_BACKGROUND_LOCATION) ningún arreglo puede volver a levantar el servicio de ubicación con la
 * app detrás (ficha docs/investigaciones-rea/2026-12-15-desconexiones-conductor.md). Se pide como
 * exige Google Play: primero una pantalla propia («divulgación destacada») que dice qué se recoge,
 * para qué y cuándo, y solo si el conductor toca «Continuar», el permiso del sistema.
 *
 * Se muestra en Android, con la ubicación «mientras se usa» ya dada y sin la de fondo, al conectarse,
 * y como mucho una vez cada DIVULGACION_CADA_MS (si dice «Ahora no», vuelve en la próxima conexión
 * pasada esa hora; nunca en bucle).
 */
export const DIVULGACION_CADA_MS = 60 * 60_000;

export function necesitaDivulgacionFondo(p: {
  plataforma: string;
  primerPlano: boolean;
  fondo: { granted: boolean };
  ultimaVezEn: number | null;
  ahora: number;
}): boolean {
  if (p.plataforma !== 'android' || !p.primerPlano || p.fondo.granted) return false;
  return p.ultimaVezEn === null || p.ahora - p.ultimaVezEn >= DIVULGACION_CADA_MS;
}

/**
 * Tras «Continuar»: el cuadro del sistema si Android todavía deja pedirlo; si ya lo negó dos veces
 * (Android no vuelve a mostrarlo), la pantalla de permisos de Driver en los ajustes.
 */
export function accionPermisoFondo(fondo: { canAskAgain: boolean }): 'pedir' | 'ajustes' {
  return fondo.canAskAgain ? 'pedir' : 'ajustes';
}

/**
 * C-RASTREO-NO-SE-APAGA: con la app detrás (aviso del servidor sin señal) se vuelve a armar el
 * servicio SOLO en Android, con el conductor en línea, con sesión y con «Permitir todo el tiempo»:
 * sin ese permiso Android 14 no deja crear el servicio desde atrás y quedaría mudo
 * (C-SERVICIO-SE-REARMA sigue igual para la app delante).
 */
export function debeRearmarDesdeFondo(p: {
  plataforma: string;
  modo: ModoRastreo;
  conSesion: boolean;
  permisoFondo: boolean;
}): boolean {
  return p.plataforma === 'android' && p.modo !== 'apagado' && p.conSesion && p.permisoFondo;
}

/** El aviso silencioso del servidor que despierta a Driver (C-DESPERTAR-SIN-SENAL). */
export const TIPO_DESPERTAR_UBICACION = 'rearmar_ubicacion';

/**
 * ¿El aviso que llegó a la tarea de fondo es el de «despertar»? Android entrega los datos de Expo en
 * `data.dataString` (texto JSON) o sueltos según la versión; se aceptan las dos formas.
 */
export function esAvisoDespertar(payload: unknown): boolean {
  const datos = (payload as { data?: Record<string, unknown> } | null)?.data;
  if (!datos || typeof datos !== 'object') return false;
  if (datos.tipo === TIPO_DESPERTAR_UBICACION) return true;
  for (const texto of [datos.dataString, datos.body]) {
    if (typeof texto !== 'string') continue;
    try {
      const j = JSON.parse(texto) as { tipo?: unknown };
      if (j?.tipo === TIPO_DESPERTAR_UBICACION) return true;
    } catch {
      // no era JSON
    }
  }
  return false;
}

/**
 * La divulgación destacada que pide Google Play para ACCESS_BACKGROUND_LOCATION: dice qué se recoge
 * (la ubicación), para qué (ofertas cercanas, ruta, que te vean en el mapa) y cuándo (en línea o con
 * un trabajo en curso, también con la app cerrada o sin usarse), con la frase que exige la política.
 */
export const TEXTOS_DIVULGACION_FONDO = {
  es: {
    titulo: 'Divoox Driver usa tu ubicación con la app cerrada',
    frase:
      'Divoox Driver recopila datos de tu ubicación para enviarte ofertas de viajes y entregas cercanas, mostrar tu ruta y que el pasajero o el cliente vea por dónde vas, incluso cuando la app está cerrada o no se está usando.',
    puntos: [
      { titulo: 'Qué', texto: 'Tu ubicación precisa (GPS).' },
      {
        titulo: 'Cuándo',
        texto:
          'Solo mientras estás conectado o tienes un viaje, pedido o ruta en curso. Al desconectarte, deja de recogerse.',
      },
      {
        titulo: 'Para qué',
        texto:
          'Para que te lleguen ofertas cerca de ti, para seguir tu viaje en el mapa del pasajero o del cliente y para la seguridad de cada viaje.',
      },
      {
        titulo: 'Cómo lo sabes',
        texto: 'Mientras se usa verás siempre el aviso fijo «Divoox Driver» en tu barra de avisos.',
      },
    ],
    instruccion: 'En la pantalla que sigue, elige «Permitir todo el tiempo».',
    instruccionAjustes:
      'En la pantalla que sigue, toca «Permisos», luego «Ubicación» y elige «Permitir todo el tiempo».',
    seguir: 'Continuar',
    ahoraNo: 'Ahora no',
  },
  en: {
    titulo: 'Divoox Driver uses your location when the app is closed',
    frase:
      'Divoox Driver collects location data to send you nearby trip and delivery offers, show your route, and let riders and customers see where you are, even when the app is closed or not in use.',
    puntos: [
      { titulo: 'What', texto: 'Your precise (GPS) location.' },
      {
        titulo: 'When',
        texto:
          'Only while you are online or have a trip, order, or route in progress. When you go offline, it stops.',
      },
      {
        titulo: 'Why',
        texto:
          'So you get offers near you, so riders and customers can follow your trip on their map, and for the safety of every trip.',
      },
      {
        titulo: 'How you know',
        texto: 'While it is in use you will always see the ongoing “Divoox Driver” notification.',
      },
    ],
    instruccion: 'On the next screen, choose “Allow all the time.”',
    instruccionAjustes:
      'On the next screen, tap “Permissions,” then “Location,” and choose “Allow all the time.”',
    seguir: 'Continue',
    ahoraNo: 'Not now',
  },
} as const;
