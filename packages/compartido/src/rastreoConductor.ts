import { LATIDO_UBICACION_MS, MOVIDO_LATIDO_M } from './latidoUbicacion';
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

/** Marca una lectura con la hora (reloj del celular) en que la app la recibió. */
export function marcarRecibida<T extends object>(
  l: T,
  ahora = Date.now(),
): T & { recibidaEn: number } {
  return { ...l, recibidaEn: ahora };
}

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
