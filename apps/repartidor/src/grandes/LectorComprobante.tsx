import { esRutaLector, esMensajeLector } from './rutaLector';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { URL_SERVIDOR } from '@tumbite/movil';
import { extraerComprobante, type Lectura } from '@tumbite/compartido/src/comprobante';
import { leerComprobanteWeb } from '@tumbite/compartido/src/lecturaWeb';

// El WebView carga solo el lector estático propio. La captura viaja por el puente en memoria.
export function useLectorComprobante() {
  const [imagen, setImagen] = useState('');
  const inyectado = useRef(false);
  const vista = useRef<WebView>(null);
  const activo = useRef<{ fin: (d: Lectura) => void; reloj: ReturnType<typeof setTimeout> } | null>(
    null,
  );
  const uri = URL_SERVIDOR + '/lector/movil.html';
  function terminar(texto = '') {
    const actual = activo.current;
    if (!actual) return;
    clearTimeout(actual.reloj);
    activo.current = null;
    inyectado.current = false;
    setImagen('');
    actual.fin(extraerComprobante(texto));
  }
  useEffect(
    () => () => {
      if (activo.current) {
        clearTimeout(activo.current.reloj);
        activo.current.fin({});
        activo.current = null;
      }
    },
    [],
  );
  function leer(blob: Blob): Promise<Lectura> {
    if (Platform.OS === 'web') return leerComprobanteWeb(blob);
    return new Promise((fin) => {
      const reloj = setTimeout(() => terminar(), 24000);
      activo.current = { fin, reloj };
      const archivo = new FileReader();
      archivo.onerror = () => terminar();
      archivo.onload = () => {
        if (activo.current?.reloj !== reloj) return;
        if (typeof archivo.result === 'string' && archivo.result.startsWith('data:image/'))
          setImagen(archivo.result);
        else terminar();
      };
      archivo.readAsDataURL(blob);
    });
  }
  const lector = imagen ? (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: 1, height: 1, position: 'absolute', opacity: 0 }}
    >
      <WebView
        ref={vista}
        source={{ uri }}
        onShouldStartLoadWithRequest={(r) => esRutaLector(URL_SERVIDOR, r.url)}
        onLoad={({ nativeEvent }) => {
          if (!esRutaLector(URL_SERVIDOR, nativeEvent.url)) {
            terminar();
            return;
          }
          inyectado.current = true;
          vista.current?.injectJavaScript(
            'window.recibirPago && window.recibirPago(' + JSON.stringify(imagen) + ');true;',
          );
        }}
        onMessage={(e) =>
          terminar(
            esMensajeLector(URL_SERVIDOR, e.nativeEvent.url, inyectado.current)
              ? e.nativeEvent.data
              : '',
          )
        }
        onError={() => terminar()}
        onHttpError={() => terminar()}
      />
    </View>
  ) : null;
  return { leer, lector };
}
