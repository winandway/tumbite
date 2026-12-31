import BackgroundGeolocation, { type Location } from 'react-native-background-geolocation';
import { PruebaMotor } from '@tumbite/prueba-transistor';
import type { EstadoMotor, MotorNativo as Motor, PuntoMotor } from '../motorNativo';
import { configTransistor, extrasDe } from './configTransistor';

/** Sin una posición aceptada en este tiempo, el pulso del SDK pide una lectura nueva. */
const CALLADO_MS = 80_000;

/** El pulso del SDK (cada minuto): no lee por sí solo. También corre sin pantalla. */
async function pulso(): Promise<void> {
  const e = PruebaMotor?.estado();
  if (!e?.conSesion) return;
  if (e.ultimoEnvioEn !== null && Date.now() - e.ultimoEnvioEn < CALLADO_MS) return;
  await BackgroundGeolocation.getCurrentPosition({ samples: 1, persist: true, timeout: 30 }).catch(
    (x: unknown) => console.warn('transistor: el pulso no obtuvo lectura', x),
  );
}

/** Lo que el SDK llama cuando la app está cerrada: ahí no hay pantalla que escuche. */
function registrarSinPantalla(): void {
  BackgroundGeolocation.registerHeadlessTask(async (evento) => {
    if (evento.name === 'heartbeat') await pulso();
  });
}

/**
 * PRUEBA DE TRANSISTOR: el SDK con la misma cara que nuestro motor, para que Driver no cambie. Lee, guarda
 * y reintenta el SDK; la sesión, el envío a la ruta de siempre y la medida son del adaptador.
 */
export function crearMotorTransistor(nuestro: Motor): Motor | null {
  const adaptador = PruebaMotor;
  if (!adaptador) return null;
  // Aquí se llega al cargar `ubicacionFondo` (lo primero de index.ts), también sin pantalla.
  registrarSinPantalla();
  let enLinea = false;
  let listo = false;
  let viaje: string | null = null;
  // El SDK contesta con promesas y no admite dos órdenes cruzadas: van en fila.
  let fila: Promise<unknown> = Promise.resolve();
  const enFila = (que: string, f: () => Promise<unknown>) => {
    fila = fila.then(f).catch((e: unknown) => {
      console.warn(`transistor: falló ${que}`, e);
      adaptador.anotar(`fallo_${que}`);
    });
  };

  const arrancar = async () => {
    if (!enLinea) return;
    if (!listo) {
      BackgroundGeolocation.onHeartbeat(() => void pulso());
      await BackgroundGeolocation.ready(
        configTransistor({
          ...adaptador.puerta(),
          viajeId: viaje,
          titulo: 'Driver PRUEBAS',
          texto: 'Estás en línea',
        }),
      );
      listo = true;
    } else await BackgroundGeolocation.setConfig({ persistence: { extras: extrasDe(viaje) } });
    if (!enLinea) return;
    if (!(await BackgroundGeolocation.getState()).enabled) await BackgroundGeolocation.start();
    // «En movimiento» siempre: con la detección de paradas apagada, la ubicación no se detiene.
    await BackgroundGeolocation.changePace(true);
  };

  return {
    iniciar(causa) {
      if (!adaptador.estado().conSesion) return 'sin_sesion';
      enLinea = true;
      adaptador.conectar(causa);
      enFila('arranque', arrancar);
      return 'pedido';
    },
    prepararRelevo: () => false,
    async solicitarUbicacionAhora() {
      if (!adaptador.estado().vivo) return false;
      void BackgroundGeolocation.getCurrentPosition({
        samples: 1,
        persist: true,
        maximumAge: 0,
        timeout: 30,
        extras: { ...extrasDe(viaje), manual: true },
      }).catch((e: unknown) => console.warn('transistor: sin lectura inmediata', e));
      return true;
    },
    detener(motivo) {
      enLinea = false;
      viaje = null;
      adaptador.desconectar(motivo);
      adaptador.borrarSesion(motivo);
      enFila('parada', async () => {
        await BackgroundGeolocation.stop();
        await BackgroundGeolocation.destroyLocations();
      });
      return true;
    },
    actualizarSesion: (token, servidor) => adaptador.guardarSesion(token, servidor),
    ponerViaje(viajeId, modo) {
      const cambia = viaje !== viajeId;
      viaje = viajeId;
      if (cambia && listo)
        enFila('viaje', () =>
          BackgroundGeolocation.setConfig({ persistence: { extras: extrasDe(viaje) } }),
        );
      return adaptador.ponerViaje(viajeId, modo);
    },
    estado(): EstadoMotor {
      const e = adaptador.estado();
      return {
        motor: 'nativo',
        enElPaquete: true,
        cuadroBateria: true,
        vivo: e.vivo,
        debeRastrear: e.conSesion,
        reanudar: false,
        paradoPor: e.paradoPor,
        candadoMs: 0,
        enCola: 0,
        fallosSeguidos: 0,
        ultimoLatidoEn: null,
        ultimaLecturaEn: null,
        ultimoEnvioEn: e.ultimoEnvioEn,
        ultimaRespuesta: e.ultimaRespuesta,
        ultimaNota: null,
        ultimaNotaEn: null,
      };
    },
    elegirMotor: () => true,
    anotarParadaDeSiempre: (motivo) => nuestro.anotarParadaDeSiempre(motivo),
    pedirExencionBateria: () => adaptador.pedirExencionBateria(),
    telefono: () => nuestro.telefono(),
    aparato: () => nuestro.aparato(),
    ultimaMuerte: () => nuestro.ultimaMuerte(),
    addListener: ((evento: string, f: (d: never) => void) => {
      if (evento === 'viajePerdido')
        return adaptador.addListener('viajePerdido', f as (d: { viajeId: string }) => void);
      const s = BackgroundGeolocation.onLocation((l: Location) =>
        (f as (p: PuntoMotor) => void)({
          lat: l.coords.latitude,
          lng: l.coords.longitude,
          precision: l.coords.accuracy,
          simulada: l.mock === true,
          leidaEn: new Date(l.timestamp).getTime(),
        }),
      );
      return { remove: () => s.remove() };
    }) as Motor['addListener'],
  };
}
