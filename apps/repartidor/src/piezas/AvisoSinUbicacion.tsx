import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Idioma } from '@tumbite/compartido';
import { Boton, C, Text } from '@tumbite/movil';
import { estaSinRed } from '../estadoRed';
import { reintentarServicioYa } from '../ubicacionFondo';
import {
  LLAVE_ULTIMO_EXITO,
  abreAjustes,
  arreglarUbicacion,
  sinUbicacion,
  textoSinUbicacion,
  type PasoUbicacion,
} from './sinUbicacionLogica';

const CADA_MS = 10_000;

async function ultimoEnvioAceptado(): Promise<number | null> {
  const n = Number(await AsyncStorage.getItem(LLAVE_ULTIMO_EXITO));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** C-CONECTADO-DE-VERDAD: true si, esperando viajes, el servidor lleva rato sin su ubicación. */
export function useSinUbicacion(esperando: boolean) {
  const [sin, setSin] = useState(false);
  const desde = useRef({ esperando: 0, delante: 0 });
  const mirar = useCallback(async () => {
    try {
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
  }, []);
  useEffect(() => {
    if (!esperando) return;
    desde.current = { esperando: Date.now(), delante: Date.now() };
    const reloj = setInterval(() => {
      if (AppState.currentState === 'active') void mirar();
    }, CADA_MS);
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') desde.current.delante = Date.now();
    });
    return () => {
      clearInterval(reloj);
      sub.remove();
      setSin(false);
    };
  }, [esperando, mirar]);
  return { sin: esperando && sin, llego: useCallback(() => setSin(false), []) };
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
  mandar,
  alLlegar,
}: {
  idioma: Idioma;
  /** Sin internet ya se sabe la causa: se dice de una vez. */
  sinRed: boolean;
  /** Lee la posición y la manda ya (la tiene el inicio). */
  mandar: () => Promise<'mandada' | 'sin_lectura' | 'sin_red'>;
  alLlegar: () => void;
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
  const visto = paso ?? (sinRed ? 'internet' : null);
  const { texto, boton } = textoSinUbicacion(idioma, visto);

  const arreglar = async () => {
    setOcupado(true);
    const en = Date.now();
    const falta = await arreglarUbicacion({
      permiso: permisoConcedido,
      gps: gpsEncendido,
      rearmar: reintentarServicioYa,
      mandar,
      llego: () => llegoDespuesDe(en),
      sinRed: estaSinRed,
    }).catch((e: unknown) => {
      console.warn('ubicación: no se pudo arreglar', e);
      return 'reiniciar' as const;
    });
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
