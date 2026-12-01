import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { Platform } from 'react-native';

/**
 * C-META-MEDICION (30 nov 2026, campaña de Meta del 12 dic en Ciudad Guayana) — todos los países.
 * Los eventos de las apps para medir los anuncios de Meta, en UNA pieza:
 *
 * - En Android, el SDK de Meta (App Events). Cada app que lo trae (Divoox y Driver) le da aquí su
 *   «medidor» al arrancar (`fijarMedidorMeta`, en su archivo medicionMeta.native.ts). Restaurants no
 *   lo trae: sin medidor, nada sale.
 * - En la web (Driver y Divoox en el navegador), el píxel de la página (`window.divooxMeta`, el guion
 *   /medicion.js), con el mismo id que mandó el servidor.
 * - En iPhone, nada por ahora (sin rastreo entre apps; el encargo es de Android).
 *
 * Nunca lanza ni frena una pantalla: medir es secundario.
 */
export type ParametrosMeta = Record<string, string | number>;
export type MedidorMeta = {
  /** Evento con nombre estándar de Meta (fb_mobile_…) o propio (SubmitApplication…). */
  evento: (nombre: string, params?: ParametrosMeta) => void;
  compra: (monto: number, moneda: string, params?: ParametrosMeta) => void;
};

let medidor: MedidorMeta | null = null;
export function fijarMedidorMeta(m: MedidorMeta | null) {
  medidor = m;
}

type PixelWeb = { track: (e: string, p?: ParametrosMeta, id?: string) => unknown };
const pixelWeb = (): PixelWeb | null =>
  Platform.OS === 'web' ? ((globalThis as { divooxMeta?: PixelWeb }).divooxMeta ?? null) : null;

function seguro(f: () => void) {
  try {
    f();
  } catch (e) {
    console.warn('meta: no se pudo medir', String(e).slice(0, 120));
  }
}

/** Nombres estándar de Meta (los mismos que AppEventsLogger.AppEvents del SDK). */
export const EVENTOS_META = {
  registro: 'fb_mobile_complete_registration',
  alCarrito: 'fb_mobile_add_to_cart',
  logro: 'fb_mobile_achievement_unlocked',
} as const;

/** Cuenta creada y confirmada por el servidor. En la web, con el id del evento del servidor. */
export function medirRegistro(
  papel: 'cliente' | 'repartidor',
  opciones: { metaEventId?: string; equipo?: string | null } = {},
) {
  seguro(() => {
    const web = pixelWeb();
    if (web) {
      web.track(
        'CompleteRegistration',
        {
          content_name: papel === 'repartidor' ? 'driver' : 'customer',
          ...(opciones.equipo ? { content_category: opciones.equipo } : {}),
        },
        opciones.metaEventId,
      );
      return;
    }
    medidor?.evento(EVENTOS_META.registro, {
      fb_registration_method: 'email',
      app: papel === 'repartidor' ? 'driver' : 'customer',
      ...(opciones.equipo ? { team_code: opciones.equipo } : {}),
    });
  });
}

/** El cliente pidió un viaje o un envío (cada vez). */
export function medirViajePedido(tipo: string) {
  seguro(() => {
    if (pixelWeb()) return; // la web no lo pide al píxel (el encargo lo mide en la app)
    medidor?.evento(EVENTOS_META.alCarrito, {
      fb_content_type: tipo === 'envios' ? 'envio' : tipo,
      tipo: tipo === 'envios' ? 'envio' : tipo,
    });
  });
}

const llavePrimerViaje = (usuarioId: string) => `divoox-meta-primer-viaje:${usuarioId}`;

/**
 * El primer viaje o envío TERMINADO de esta cuenta (una sola vez): compra con su monto real.
 * `monto` en centavos (como todo el dinero de Divoox).
 */
export async function medirPrimerViaje(
  usuarioId: string,
  viaje: { id: string; total: number | null; moneda: string | null; servicio?: string },
) {
  if (!medidor || !viaje.total || !viaje.moneda) return;
  try {
    const llave = llavePrimerViaje(usuarioId);
    if (await AsyncStorage.getItem(llave)) return;
    await AsyncStorage.setItem(llave, viaje.id);
    medidor.compra(viaje.total / 100, viaje.moneda.toUpperCase(), {
      tipo: viaje.servicio === 'envios' ? 'envio' : (viaje.servicio ?? 'moto'),
    });
  } catch (e) {
    console.warn('meta: primer viaje', String(e).slice(0, 120));
  }
}

/** El conductor envió sus documentos. */
export function medirPapelesEnviados(equipo?: string | null) {
  seguro(() => medidor?.evento('SubmitApplication', equipo ? { team_code: equipo } : {}));
}

const llaveActivo = (usuarioId: string) => `divoox-meta-conductor-activo:${usuarioId}`;
/** El conductor quedó aprobado (una sola vez por cuenta en este teléfono). */
export async function medirConductorActivo(usuarioId: string, equipo?: string | null) {
  if (!medidor) return;
  try {
    if (await AsyncStorage.getItem(llaveActivo(usuarioId))) return;
    await AsyncStorage.setItem(llaveActivo(usuarioId), '1');
    medidor.evento('DriverActivated', equipo ? { team_code: equipo } : {});
    medidor.evento(EVENTOS_META.logro, {
      fb_description: 'driver_activated',
      ...(equipo ? { team_code: equipo } : {}),
    });
  } catch (e) {
    console.warn('meta: conductor activo', String(e).slice(0, 120));
  }
}

/**
 * El Play Install Referrer (Android): de qué anuncio o enlace vino la instalación
 * («utm_source=meta&utm_campaign=…&team=…»). Se manda al crear la cuenta. Fuera de Android, null.
 */
export async function referrerDeInstalacion(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const r = await Promise.race([
      Application.getInstallReferrerAsync(),
      new Promise<null>((ok) => setTimeout(() => ok(null), 3000)),
    ]);
    return r && r.length <= 1000 ? r : null;
  } catch {
    return null;
  }
}
