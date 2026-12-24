import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { CATALOGO_LUGARES, conVentanaPrecision } from '@tumbite/movil';
import {
  conLimite,
  direccionDelSitio,
  lugarDeCoordenadas,
  type LugarCuenta,
} from '@tumbite/compartido';
import { MAX_EDAD_ULTIMA_MS, PRECISION_ULTIMA_M } from './viajes/recogidaGps';
import {
  type EstadoReintento,
  SIN_FALLOS,
  debePedirPermiso,
  despuesDeIntentar,
  puedeIntentar,
} from './ubicacionReintento';

export type Punto = { lat: number; lng: number };

/** Lo que se espera a la ubicación: si el teléfono no contesta, la app sigue sin ella. */
export const ESPERA_UBICACION_MS = 8000;

/**
 * C-UBICACION-SIN-BUCLE (18 nov 2026): una sola espera para toda la app. Sin GPS, los intentos
 * automáticos esperan cada vez más (5 s, 10 s… hasta 5 min) en vez de repetirse sin pausa; un
 * toque de la persona (`aMano`) intenta enseguida.
 */
let reintento: EstadoReintento = SIN_FALLOS;

/** Una lectura con su precisión en metros (cuando el teléfono la da). */
export type Lectura = Punto & { precision: number | null };

async function leerLectura(aMano = false): Promise<Lectura | null> {
  try {
    const p = await Location.getCurrentPositionAsync(
      conVentanaPrecision({ accuracy: Location.Accuracy.High }, aMano),
    );
    reintento = despuesDeIntentar(reintento, true, Date.now());
    return {
      lat: p.coords.latitude,
      lng: p.coords.longitude,
      precision: p.coords.accuracy ?? null,
    };
  } catch (e) {
    reintento = despuesDeIntentar(reintento, false, Date.now());
    console.warn(
      `ubicación: no disponible (intento ${reintento.fallos}; el próximo automático en ${Math.round(
        (reintento.proximo - Date.now()) / 1000,
      )} s)`,
      e,
    );
    return null;
  }
}

async function leerPosicion(aMano = false): Promise<Punto | null> {
  const l = await leerLectura(aMano);
  return l ? { lat: l.lat, lng: l.lng } : null;
}

/**
 * C-REGALO-VIAJE-REAL: la lectura con su precisión, SOLO si la persona ya dio permiso (nunca abre la
 * pregunta). El servidor descarta las lecturas imprecisas: sin la precisión, una lectura mala del
 * teléfono contaría como «lejos del conductor».
 */
export function lecturaSiHayPermiso(): Promise<Lectura | null> {
  if (!puedeIntentar(reintento, Date.now())) return Promise.resolve(null);
  return conLimite(
    (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') return null;
      return leerLectura();
    })().catch((e: unknown) => {
      console.warn('ubicación: no se pudo mirar el permiso', e);
      return null;
    }),
    ESPERA_UBICACION_MS,
    null,
  );
}

/**
 * La ubicación SOLO si la persona ya dio permiso antes: no dispara la pregunta del permiso (abrir un
 * mapa no debe hacerlo). Con el mismo límite de espera que `miUbicacion`.
 */
export function ubicacionSiHayPermiso(opciones: { aMano?: boolean } = {}): Promise<Punto | null> {
  if (!puedeIntentar(reintento, Date.now(), opciones.aMano)) return Promise.resolve(null);
  return conLimite(
    (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') return null;
      return leerPosicion(opciones.aMano);
    })().catch((e: unknown) => {
      console.warn('ubicación: no se pudo mirar el permiso', e);
      return null;
    }),
    ESPERA_UBICACION_MS,
    null,
  );
}

/**
 * Pide la ubicación solo mientras se usa la app. Si la persona dice que no, deja el permiso sin
 * responder o el teléfono no la encuentra, se sigue sin ella (candado C-UBICACION-NO-FRENA).
 *
 * C-UBICACION-SIN-BUCLE: primero se MIRA el permiso; la pantalla del permiso se abre solo si falta,
 * se puede preguntar y la app está a la vista (Android bloquea y apila las que se abren desde
 * segundo plano). Pasa `{ aMano: true }` cuando la persona tocó «Usar mi ubicación».
 */
export function miUbicacion(opciones: { aMano?: boolean } = {}): Promise<Punto | null> {
  if (!puedeIntentar(reintento, Date.now(), opciones.aMano)) return Promise.resolve(null);
  return conLimite(
    (async () => {
      const ahora = await Location.getForegroundPermissionsAsync();
      let concedido = ahora.status === 'granted';
      if (
        debePedirPermiso({
          concedido,
          sePuedePreguntar: ahora.canAskAgain !== false,
          appActiva: AppState.currentState === 'active',
        })
      )
        concedido = (await Location.requestForegroundPermissionsAsync()).status === 'granted';
      if (!concedido) return null;
      return leerPosicion(opciones.aMano);
    })().catch((e: unknown) => {
      console.warn('ubicación: no se pudo pedir el permiso', e);
      return null;
    }),
    ESPERA_UBICACION_MS,
    null,
  );
}

/**
 * C-CALLE-CON-LIMITE (18 nov 2026, revisor): la calle legible de un punto (calle, sector, ciudad),
 * con el geocodificador del teléfono y un TOPE de tiempo. En Android sin red el geocodificador puede
 * no contestar nunca: sin tope, «leyendo la calle» quedaba para siempre y el pedido no cotizaba.
 * Si tarda, falla o no hay calle, devuelve '' y cada pantalla usa su texto de siempre. Es la ÚNICA
 * forma de leer una calle en la app (ninguna pantalla llama a reverseGeocodeAsync directo).
 */
/**
 * C-TELEFONO-AL-REGISTRARSE (4 dic 2026, Richard): la ciudad del catálogo más cercana al teléfono,
 * para llenar «Dónde vives» sin que la cuenta quede sin ciudad. Pide el permiso solo cuando la
 * persona toca «Usar mi ubicación» (`aMano`). Si no hay permiso, señal o un pueblo a menos de
 * 30 km, devuelve null y el selector sigue a mano.
 */
export async function lugarPorMiUbicacion(): Promise<LugarCuenta | null> {
  const p = await miUbicacion({ aMano: true });
  if (!p) return null;
  // La lista del catálogo puede tardar o quedarse sin red: se corta a los 8 s y se elige a mano.
  const l = await conLimite(lugarDeCoordenadas(CATALOGO_LUGARES, p.lat, p.lng), 8000, null);
  return l
    ? {
        pais: l.pais,
        estado: l.estado,
        municipio: l.municipio ?? null,
        ciudad: l.ciudad,
        lugarId: l.lugarId,
        lat: l.lat,
        lng: l.lng,
      }
    : null;
}

export const ESPERA_CALLE_MS = 4000;
export async function calleDelPunto(p: Punto): Promise<string> {
  const leida = await conLimite<string | null>(
    Location.reverseGeocodeAsync({ latitude: p.lat, longitude: p.lng }).then(
      ([sitio]) => direccionDelSitio(sitio),
      (e: unknown) => {
        console.warn('ubicación: no se pudo leer la calle del punto', e);
        return '';
      },
    ),
    ESPERA_CALLE_MS,
    null,
  );
  if (leida === null) console.warn(`ubicación: la calle no llegó en ${ESPERA_CALLE_MS} ms`);
  return leida ?? '';
}

/**
 * C-ABRIR-AJUSTES (18 nov 2026, revisor): en qué quedó el permiso de ubicación. «bloqueado» es
 * cuando la persona lo negó y el teléfono ya no deja volver a preguntar (Android, dos «No»): la
 * pantalla ofrece «Abrir ajustes» en vez de solo decirlo.
 */
export async function permisoUbicacion(): Promise<'concedido' | 'preguntar' | 'bloqueado'> {
  try {
    const p = await Location.getForegroundPermissionsAsync();
    if (p.status === 'granted') return 'concedido';
    return p.canAskAgain === false ? 'bloqueado' : 'preguntar';
  } catch (e) {
    console.warn('ubicación: no se pudo mirar el permiso', e);
    return 'preguntar';
  }
}

/**
 * C-PEDIR-OTRA-VEZ (18 nov 2026): la última ubicación que el teléfono ya conoce, AL INSTANTE (sin
 * esperar una lectura nueva del GPS, que tarda unos segundos). Solo con el permiso ya dado; si no
 * hay o es de hace más de 10 minutos, null. Después se afina con `miUbicacion`.
 */
export async function ultimaUbicacionConocida(): Promise<Punto | null> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const p = await Location.getLastKnownPositionAsync({
      maxAge: MAX_EDAD_ULTIMA_MS,
      requiredAccuracy: PRECISION_ULTIMA_M,
    });
    return p ? { lat: p.coords.latitude, lng: p.coords.longitude } : null;
  } catch (e) {
    console.warn('ubicación: no hay una última conocida', e);
    return null;
  }
}
