import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Idioma } from '@tumbite/compartido';
import { Boton, C, Text } from '@tumbite/movil';
import { estaSinRed } from '../estadoRed';
import { servicioEnPrimerPlano } from '../servicioUbicacion';
import { reintentarServicioYa } from '../ubicacionFondo';
import {
  LLAVE_ULTIMO_EXITO,
  abreAjustes,
  arreglarUbicacion,
  causaEnElTelefono,
  estadoServicio,
  pasoVigente,
  sinPrimerPlanoDesde,
  sinUbicacion,
  textoSinUbicacion,
  type CausaTelefono,
  type EstadoServicio,
  type PasoUbicacion,
} from './sinUbicacionLogica';

const CADA_MS = 10_000;

async function ultimoEnvioAceptado(): Promise<number | null> {
  const n = Number(await AsyncStorage.getItem(LLAVE_ULTIMO_EXITO));
  return Number.isFinite(n) && n > 0 ? n : null;
}

const esPrecisa = (p: Location.LocationPermissionResponse) =>
  p.android?.accuracy !== 'coarse' && p.ios?.accuracy !== 'reduced';

/** Solo mira, no pide nada. En la web no se mira: ahí el permiso es del navegador. */
async function mirarTelefono(): Promise<CausaTelefono | null> {
  if (Platform.OS === 'web') return null;
  const [gps, permiso] = await Promise.all([
    Location.hasServicesEnabledAsync().catch(() => null),
    Location.getForegroundPermissionsAsync().catch(() => null),
  ]);
  return causaEnElTelefono({
    gps,
    permiso: permiso && permiso.granted,
    precisa: permiso && esPrecisa(permiso),
  });
}

/**
 * C-CONECTADO-DE-VERDAD: `sin` si, esperando viajes, el teléfono no la puede dar (`causa`, se dice
 * enseguida) o el servidor lleva rato sin recibirla.
 */
export function useSinUbicacion(esperando: boolean) {
  const [sin, setSin] = useState(false);
  const [causa, setCausa] = useState<CausaTelefono | null>(null);
  const [servicio, setServicio] = useState<EstadoServicio>('bien');
  const desde = useRef({ esperando: 0, delante: 0 });
  // C-SERVICIO-REVIVE: desde cuándo Android dice que el servicio no está en primer plano.
  const primerPlano = useRef<{ desde: number | null; rearmado: boolean }>({
    desde: null,
    rearmado: false,
  });
  const mirarServicio = useCallback(() => {
    const ahora = Date.now();
    const lectura = servicioEnPrimerPlano();
    const falta = sinPrimerPlanoDesde({
      primerPlano: lectura,
      desde: primerPlano.current.desde,
      ahora,
    });
    if (falta === null) primerPlano.current.rearmado = false;
    primerPlano.current.desde = falta;
    const estado = estadoServicio({ primerPlano: lectura, desde: falta, ahora });
    setServicio(estado);
    // Pasado el margen se vuelve a armar una vez, solo: con la app delante Android sí deja.
    if (estado === 'bien' || primerPlano.current.rearmado) return;
    primerPlano.current.rearmado = true;
    void reintentarServicioYa().catch((e: unknown) =>
      console.warn('ubicación: no se pudo rearmar el servicio', e),
    );
  }, []);
  const mirar = useCallback(async () => {
    mirarServicio();
    try {
      setCausa(await mirarTelefono());
      const ultimoExitoEn = await ultimoEnvioAceptado();
      setSin((yaAvisado) =>
        sinUbicacion({
          yaAvisado,
          ahora: Date.now(),
          ultimoExitoEn,
          esperandoDesde: desde.current.esperando,
          delanteDesde: desde.current.delante,
        }),
      );
    } catch (e) {
      // Sin poder leer el teléfono no se sabe: se queda lo último que se vio.
      console.warn('ubicación: no se pudo leer el último envío', e);
    }
  }, [mirarServicio]);
  useEffect(() => {
    if (!esperando) return;
    desde.current = { esperando: Date.now(), delante: Date.now() };
    primerPlano.current = { desde: null, rearmado: false };
    const siDelante = () => {
      if (AppState.currentState === 'active') void mirar();
    };
    siDelante();
    const reloj = setInterval(siDelante, CADA_MS);
    const sub = AppState.addEventListener('change', (e) => {
      if (e !== 'active') return;
      desde.current.delante = Date.now();
      void mirar();
    });
    // En Android, encender o apagar el GPS desde la cortina de arriba no saca a Driver de delante: avisa el foco.
    const foco = Platform.OS === 'android' ? AppState.addEventListener('focus', siDelante) : null;
    return () => {
      clearInterval(reloj);
      sub.remove();
      foco?.remove();
      setSin(false);
      setCausa(null);
      setServicio('bien');
    };
  }, [esperando, mirar]);
  // Lo del servicio solo se dice cuando no hay nada más grave a la vista.
  const soloServicio = esperando && !sin && causa === null ? servicio : 'bien';
  return {
    sin: esperando && (sin || causa !== null || soloServicio === 'sin'),
    causa,
    /** La franja sale solo porque el servicio no recuperó el primer plano. */
    soloServicio: soloServicio === 'sin',
    /** Se está rearmando: se dice en el estado, sin franja ni botón. */
    reconectando: soloServicio === 'reconectando',
    revisar: mirar,
    llego: useCallback(() => {
      setSin(false);
      setCausa(null);
      // Lo del servicio no se borra aquí: lo vuelve a decir Android en la siguiente mirada.
      mirarServicio();
    }, [mirarServicio]),
  };
}

async function permisoConcedido() {
  const p = await Location.getForegroundPermissionsAsync();
  if (p.granted) return true;
  return p.canAskAgain ? (await Location.requestForegroundPermissionsAsync()).granted : false;
}

async function gpsEncendido() {
  if (await Location.hasServicesEnabledAsync()) return true;
  if (Platform.OS !== 'android') return false;
  // Android la enciende sin salir de Driver.
  await Location.enableNetworkProviderAsync().catch(() => undefined);
  return Location.hasServicesEnabledAsync();
}

async function ubicacionPrecisa() {
  if (esPrecisa(await Location.getForegroundPermissionsAsync())) return true;
  // Android vuelve a preguntar y deja cambiarla a precisa ahí mismo; iPhone solo desde los ajustes.
  return Platform.OS === 'android' && esPrecisa(await Location.requestForegroundPermissionsAsync());
}

/** El envío anota su hora sin que nadie lo espere: se le dan dos segundos. */
async function llegoDespuesDe(en: number) {
  for (let i = 0; i < 10; i += 1) {
    if (((await ultimoEnvioAceptado()) ?? 0) >= en) return true;
    await new Promise((listo) => setTimeout(listo, 200));
  }
  return false;
}

/**
 * La franja: qué pasa y UN botón que lo arregla ahí mismo. Si no pudo, lo dice y enseña un solo paso.
 * Se va sola en cuanto el servidor acepta una ubicación.
 */
export function AvisoSinUbicacion({
  idioma,
  sinRed,
  causa,
  soloServicio = false,
  mandar,
  alLlegar,
  alRevisar,
}: {
  idioma: Idioma;
  /** Sin internet ya se sabe la causa: se dice de una vez. */
  sinRed: boolean;
  /** Lo que se ve en el teléfono mismo (GPS, permiso, ubicación aproximada). */
  causa: CausaTelefono | null;
  /** Lo único que falla es el servicio sin primer plano (C-SERVICIO-REVIVE). */
  soloServicio?: boolean;
  /** Lee la posición y la manda ya (la tiene el inicio). */
  mandar: () => Promise<'mandada' | 'sin_lectura' | 'sin_red'>;
  alLlegar: () => void;
  /** Vuelve a mirar el teléfono después del intento. */
  alRevisar: () => Promise<void>;
}) {
  const [paso, setPaso] = useState<PasoUbicacion | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const vivo = useRef(true);
  const alVolver = useRef<{ remove: () => void } | null>(null);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
      alVolver.current?.remove();
    };
  }, []);
  const visto = pasoVigente(paso, causa) ?? (sinRed && !causa ? 'internet' : null);
  const { texto, boton } = textoSinUbicacion(idioma, visto, causa, soloServicio);

  const arreglar = async () => {
    setOcupado(true);
    const en = Date.now();
    const falta = await arreglarUbicacion({
      permiso: permisoConcedido,
      gps: gpsEncendido,
      precisa: ubicacionPrecisa,
      rearmar: reintentarServicioYa,
      mandar,
      llego: () => llegoDespuesDe(en),
      sinRed: estaSinRed,
      primerPlano: servicioEnPrimerPlano,
    }).catch((e: unknown) => {
      console.warn('ubicación: no se pudo arreglar', e);
      return 'reiniciar' as const;
    });
    // Primero lo que se ve en el teléfono: así el paso que salga coincide con la causa de ahora.
    if (falta) await alRevisar();
    if (!vivo.current) return;
    setOcupado(false);
    setPaso(falta);
    if (!falta) alLlegar();
  };
  const tocar = async () => {
    if (!abreAjustes(visto) || Platform.OS === 'web') return arreglar();
    // Al volver de los ajustes se arregla solo, sin otro toque.
    alVolver.current?.remove();
    alVolver.current = AppState.addEventListener('change', (e) => {
      if (e !== 'active') return;
      alVolver.current?.remove();
      alVolver.current = null;
      void arreglar();
    });
    try {
      if (visto === 'gps' && Platform.OS === 'android')
        await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
      else await Linking.openSettings();
    } catch (e) {
      console.warn('ubicación: no se pudieron abrir los ajustes', e);
      return arreglar();
    }
  };
  return (
    <View
      testID="aviso-sin-ubicacion"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#2A2A2A',
        padding: 12,
        gap: 10,
      }}
    >
      <Text style={{ fontSize: 15, lineHeight: 21, fontWeight: '600', color: C.secundario }}>
        {texto}
      </Text>
      <Boton
        texto={boton}
        alTocar={() => void tocar()}
        cargando={ocupado}
        testID="aviso-sin-ubicacion-boton"
      />
    </View>
  );
}
