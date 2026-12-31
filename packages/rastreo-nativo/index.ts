import { requireOptionalNativeModule } from 'expo';

/**
 * C-RASTREO-NATIVO (28 dic 2026) — todos los países · Driver Android. El servicio nativo de rastreo: la
 * ubicación se captura, se guarda y se envía dentro de un servicio en primer plano, sin pasar por
 * JavaScript. JavaScript solo conecta, desconecta, entrega la sesión y pinta.
 *
 * Dos llaves: el interruptor de compilación decide si el motor entra al paquete, y con el motor dentro
 * el servidor decide qué conductor lo usa (`elegirMotor`). SALE SIN ELEGIR: el motor de fábrica sigue
 * siendo el de siempre. La copia de pruebas lo usa siempre. Solo `apps/repartidor/src/motorNativo.ts`
 * habla con él. En iPhone, en la web o en una compilación sin el módulo es null.
 */
export type ModoRastreoNativo = 'apagado' | 'libre' | 'activo';

/** Lo que contesta `iniciar`. «apagado» = el motor nativo no está encendido para este conductor. */
export type RespuestaInicio = 'apagado' | 'sin_sesion' | 'sin_permiso' | 'pedido' | 'negado';

/**
 * «sin_cuadro» = esta compilación no lleva el cuadro directo (se usa el camino de siempre, por la lista
 * de ajustes); «ya» = ya está exenta; «pedido» = se abrió el cuadro; «negado» = Android no lo abrió.
 */
export type RespuestaCuadroBateria = 'sin_cuadro' | 'ya' | 'pedido' | 'negado';

export type EstadoRastreoNativo = {
  /** «nativo» si este motor está encendido; «apagado» si manda el de siempre. */
  motor: 'nativo' | 'apagado';
  /** El motor está en este paquete (el interruptor de compilación), lo use o no este conductor. */
  enElPaquete: boolean;
  /** Esta compilación lleva el cuadro directo de exención de batería. */
  cuadroBateria: boolean;
  /** El servicio corre en este proceso y está en primer plano. */
  vivo: boolean;
  /** Hay sesión y el conductor no está desconectado. */
  debeRastrear: boolean;
  /** El teléfono se reinició o Driver se actualizó en línea: hay que rearmar el rastreo al abrir. */
  reanudar: boolean;
  /** Por qué no hay sesión nativa («desconectado», «sesion_terminada»…). null = la hay o nunca hubo. */
  paradoPor: string | null;
  /** Cuánto lleva tomado el candado de energía en esta vida del proceso (ms). Para medirlo. */
  candadoMs: number;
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

export type TelefonoNativo = {
  pantalla?: boolean;
  reposo?: boolean;
  reposoLigero?: boolean;
  cargando?: boolean;
  red?: 'wifi' | 'datos' | 'otra' | 'ninguna';
  bateria?: number;
  ahorro?: boolean;
  exenta?: boolean;
  permisoFondo?: boolean;
  grupoUso?: number;
  restringida?: boolean;
  /** Hay algún servicio de la app corriendo y, si lo hay, si Android lo tiene de verdad en primer plano. */
  servicio?: boolean;
  primerPlano?: boolean;
};
/** C-BURBUJA-DRIVER: «control» = grupo de comparación, sin burbuja. */
export type EstadoBurbuja = 'visible' | 'oculta' | 'sin_permiso' | 'control';
export type MuerteNativa = {
  razon: string;
  importancia: number;
  en: number;
};

type RastreoNativo = {
  /** Al conectarse. `causa` queda anotada: quién lo levantó. */
  iniciar(causa: string): RespuestaInicio;
  /** Una referencia volátil para reconocer la primera muestra que el servidor ya confirmó. */
  prepararRelevo(
    lat: number,
    lng: number,
    precision: number,
    leidaEn: number,
    confirmadaEn: number,
  ): boolean;
  /** «Arreglar» pide una lectura al servicio activo. Solo ultimoEnvioEn confirma el guardado. */
  solicitarUbicacionAhora(): Promise<boolean>;
  /** Al desconectarse o cerrar sesión: borra el token nativo, apaga el servicio y los vigilantes. */
  detener(motivo: string): boolean;
  /** El token y la dirección del servidor, al conectarse y cada vez que cambian. */
  actualizarSesion(token: string, servidor: string): boolean;
  /** El viaje en curso (o null) y el modo. */
  ponerViaje(viajeId: string | null, modo: ModoRastreoNativo): boolean;
  estado(): EstadoRastreoNativo | null;
  /**
   * Lo que dijo el servidor para este conductor: usa o no este motor. Solo al conectarse o al abrir
   * Driver. Con un viaje en curso no cambia nada. Devuelve si el motor queda encendido.
   */
  elegirMotor(si: boolean): boolean;
  /** Deja escrito en el registro del motor que JavaScript detuvo el motor de siempre, y por qué. */
  anotarParadaDeSiempre(motivo: string): boolean;
  /** El cuadro directo de exención de batería de Android, si esta compilación lo lleva. */
  pedirExencionBateria(): RespuestaCuadroBateria;
  /** C-BURBUJA-DRIVER: cómo está la burbuja. null = esta persona no está en el experimento. */
  burbuja(): EstadoBurbuja | null;
  /** Abre la pantalla de Android del permiso. false = no tocaba o Android no la abrió. */
  pedirPermisoBurbuja(): boolean;
  /** Driver acaba de poner el aviso de una oferta: la burbuja a la vista lo muestra. */
  ofertaEnBurbuja(): void;
  /**
   * C-BITACORA-CORTES: cómo está el teléfono ahora, leído de Android. Solo lee; sirve con cualquiera de
   * los dos motores. Lo que no se pudo leer, falta.
   */
  telefono(): TelefonoNativo | null;
  /** Marca y modelo del aparato (no de la persona). */
  aparato(): { marca?: string | null; modelo?: string | null } | null;
  /** La última muerte del proceso según Android 11 o más (null si no hay o no se puede leer). */
  ultimaMuerte(): MuerteNativa | null;
  addListener(evento: 'punto', f: (p: PuntoRastreoNativo) => void): { remove(): void };
  /** El servidor dijo que ese viaje ya no es de este conductor (al vaciar la cola o en un latido). */
  addListener(evento: 'viajePerdido', f: (d: { viajeId: string }) => void): { remove(): void };
};

export const RastreoNativo = requireOptionalNativeModule<RastreoNativo>('RastreoNativo');
