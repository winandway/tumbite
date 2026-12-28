import { requireOptionalNativeModule } from 'expo';

/**
 * C-RASTREO-NATIVO (28 dic 2026) — todos los países · Driver Android. El servicio nativo de rastreo: la
 * ubicación se captura, se guarda y se envía dentro de un servicio en primer plano, sin pasar por
 * JavaScript. JavaScript solo conecta, desconecta, entrega la sesión y pinta.
 *
 * SALE APAGADO en la tienda: el motor de fábrica de Driver sigue siendo el de siempre. Solo la copia de
 * pruebas lo enciende (una marca en su manifiesto) y solo `apps/repartidor/src/motorNativo.ts` habla con
 * él. En iPhone, en la web o en una compilación sin el módulo es null.
 */
export type ModoRastreoNativo = 'apagado' | 'libre' | 'activo';

/** Lo que contesta `iniciar`. «apagado» = el motor nativo no está encendido para este conductor. */
export type RespuestaInicio = 'apagado' | 'sin_sesion' | 'pedido' | 'negado';

export type EstadoRastreoNativo = {
  /** «nativo» si este motor está encendido; «apagado» si manda el de siempre. */
  motor: 'nativo' | 'apagado';
  /** El servicio corre en este proceso y está en primer plano. */
  vivo: boolean;
  /** Hay sesión y el conductor no está desconectado. */
  debeRastrear: boolean;
  /** Puntos guardados en el teléfono que el servidor todavía no recibió. */
  enCola: number;
  /** Envíos fallidos seguidos (0 = el último salió bien). */
  fallosSeguidos: number;
  /** El último latido «sigo vivo» que el servidor recibió (reloj del teléfono, ms). */
  ultimoLatidoEn: number | null;
  /** La última lectura del GPS y el último envío que el servidor recibió (reloj del teléfono, ms). */
  ultimaLecturaEn: number | null;
  ultimoEnvioEn: number | null;
  /** Lo último que contestó el servidor, tal como sale en el registro («200 recibido en 180 ms»). */
  ultimaRespuesta: string | null;
  /** Lo último que le pasó al servicio, y cuándo (reloj del teléfono, ms). */
  ultimaNota: string | null;
  ultimaNotaEn: number | null;
};

/** La copia de cada lectura que el servicio manda a la pantalla para pintar el mapa. */
export type PuntoRastreoNativo = {
  lat: number;
  lng: number;
  /** Falta cuando el GPS no la informa. */
  precision?: number;
  simulada: boolean;
  leidaEn: number;
};

type RastreoNativo = {
  /** Al conectarse. `causa` queda anotada: quién lo levantó. */
  iniciar(causa: string): RespuestaInicio;
  /** Al desconectarse o cerrar sesión: borra el token nativo, apaga el servicio y los vigilantes. */
  detener(motivo: string): boolean;
  /** El token y la dirección del servidor, al conectarse y cada vez que cambian. */
  actualizarSesion(token: string, servidor: string): boolean;
  /** El viaje en curso (o null) y el modo. */
  ponerViaje(viajeId: string | null, modo: ModoRastreoNativo): boolean;
  estado(): EstadoRastreoNativo | null;
  addListener(evento: 'punto', f: (p: PuntoRastreoNativo) => void): { remove(): void };
  /** El servidor dijo que ese viaje ya no es de este conductor (al vaciar la cola o en un latido). */
  addListener(evento: 'viajePerdido', f: (d: { viajeId: string }) => void): { remove(): void };
};

export const RastreoNativo = requireOptionalNativeModule<RastreoNativo>('RastreoNativo');
