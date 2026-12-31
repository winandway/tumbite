import type { Config } from 'react-native-background-geolocation';

/**
 * PRUEBA DE TRANSISTOR: la configuración del SDK, en una pieza pura. Publica SOLO en la puerta de este
 * mismo teléfono (127.0.0.1); de ahí la traduce el adaptador. El token de la sesión nunca pasa por aquí:
 * el SDK guarda y registra su configuración.
 *
 * Igualado a nuestro motor: alta precisión cada 10 s sin apagarse nunca por estar quieto.
 */
export const LECTURA_CADA_MS = 10_000;

export const extrasDe = (viajeId: string | null): Record<string, string> =>
  viajeId ? { viajeId } : {};

export function configTransistor(d: {
  puerto: number;
  cabecera: string;
  secreto: string;
  viajeId: string | null;
  titulo: string;
  texto: string;
}): Config {
  return {
    logger: { debug: false, logLevel: 1 },
    geolocation: {
      desiredAccuracy: -1,
      distanceFilter: 0,
      locationUpdateInterval: LECTURA_CADA_MS,
      fastestLocationUpdateInterval: 5_000,
      // Quieto también se publica: es el latido que el servidor espera de un conductor libre.
      allowIdenticalLocations: true,
      enableTimestampMeta: true,
      // Sin filtro ni suavizado: se compara la lectura cruda, como la de nuestro motor.
      filter: { policy: 0, useKalman: false },
      locationAuthorizationRequest: 'Always',
      disableLocationAuthorizationAlert: true,
    },
    // La ubicación nunca se apaga por quietud y no hace falta el permiso de actividad física.
    activity: { disableStopDetection: true, disableMotionActivityUpdates: true },
    http: {
      url: `http://127.0.0.1:${d.puerto}/transistor`,
      headers: { [d.cabecera]: d.secreto },
      autoSync: true,
      batchSync: true,
      maxBatchSize: 200,
      timeout: 60_000,
    },
    persistence: {
      timestampFormat: 'epoch',
      extras: extrasDe(d.viajeId),
      // Seis horas de lecturas: más viejas no le sirven a nadie.
      maxRecordsToPersist: 2_200,
      maxDaysToPersist: 1,
      locationsOrderDirection: 'ASC',
      disableProviderChangeRecord: true,
    },
    app: {
      stopOnTerminate: false,
      startOnBoot: true,
      enableHeadless: true,
      heartbeatInterval: 60,
      notification: { title: d.titulo, text: d.texto, sticky: true, channelName: d.titulo },
    },
  };
}
