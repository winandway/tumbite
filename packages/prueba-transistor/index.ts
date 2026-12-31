import { requireOptionalNativeModule } from 'expo';

/**
 * PRUEBA DE TRANSISTOR (30 dic 2026; rama fase-prueba-transistor, NUNCA a main ni a las tiendas) ·
 * Driver Android contra el sitio de pruebas. El adaptador local y la medida de la comparación.
 */
export type ResumenMedida = {
  horas: number;
  huecos: number;
  huecosPorHora: number;
  huecoMayorS: number;
  segundosEnHuecos: number;
  aceptadas: number;
  enviosFallidos: number;
  edadMedianaMs: number | null;
  edadP95Ms: number | null;
  edadMayorMs: number | null;
  bateriaGastada: number;
  horasSinCargar: number;
  /** Veces que el proceso estuvo 30 s o más sin correr, y la más larga. */
  mudos: number;
  mudoMayorS: number;
};

export type EstadoPrueba = {
  /** Android tiene un servicio del SDK en primer plano ahora mismo. */
  vivo: boolean;
  conSesion: boolean;
  paradoPor: string | null;
  ultimoEnvioEn: number | null;
  ultimaRespuesta: string | null;
};

type PruebaMotor = {
  puerta(): { puerto: number; cabecera: string; secreto: string };
  /** false si el servidor no es el sitio de pruebas o si el token no se pudo guardar cifrado. */
  guardarSesion(token: string, servidor: string): boolean;
  /** La sesión de la copia con nuestro motor: manda por la puerta local, para medirse igual. */
  guardarSesionPropia(token: string): boolean;
  ponerViaje(viajeId: string | null, modo: string): boolean;
  borrarSesion(motivo: string): void;
  conectar(causa: string): void;
  desconectar(motivo: string): void;
  anotar(que: string): void;
  estado(): EstadoPrueba;
  pedirExencionBateria(): 'ya' | 'pedido' | 'negado';
  resumen(): Promise<ResumenMedida>;
  borrarMedida(): Promise<void>;
  compartir(): void;
  addListener(evento: 'viajePerdido', f: (d: { viajeId: string }) => void): { remove(): void };
};

export const PruebaMotor = requireOptionalNativeModule<PruebaMotor>('PruebaMotor');
