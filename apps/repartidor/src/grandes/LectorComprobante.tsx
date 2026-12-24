import { esRutaLector, esMensajeLector, imagenLector, solicitudLector } from './rutaLector';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { URL_SERVIDOR, avisarFalloApp } from '@tumbite/movil';
import { extraerComprobante, type Lectura } from '@tumbite/compartido/src/comprobante';
import { leerComprobanteWeb } from '@tumbite/compartido/src/lecturaWeb';

function registrar(motivo: string) {
  // Solo códigos fijos, nunca recibos, URLs, texto leído ni mensajes del proveedor.
  console.warn('[lector-pago]', motivo);
  avisarFalloApp('repartidor', new Error('lector-pago: ' + motivo), 'billetera:comprobante');
}
type LecturaActiva = {
  id: number;
  fin: (d: Lectura) => void;
  reloj: ReturnType<typeof setTimeout>;
  inyectado: boolean;
};
export function useLectorComprobante() {
  const [imagen, setImagen] = useState<{ id: number; url: string } | null>(null);
  const vista = useRef<WebView>(null);
  const activo = useRef<LecturaActiva | null>(null);
  const secuencia = useRef(0);
  const uri = URL_SERVIDOR + '/lector/movil.html';
  function terminar(id: number, motivo: string, texto = '') {
    const actual = activo.current;
    if (!actual || actual.id !== id) return;
    clearTimeout(actual.reloj);
    activo.current = null;
    setImagen(null);
    const d = extraerComprobante(texto);
    if (motivo) registrar(motivo);
    else if (!d.referencia && !d.banco && d.centavos === undefined)
      console.warn('[lector-pago] sin-campos');
    actual.fin(d);
  }
  useEffect(
    () => () => {
      const a = activo.current;
      if (a) {
        clearTimeout(a.reloj);
        activo.current = null;
        a.fin({});
        console.warn('[lector-pago] desmontado');
      }
    },
    [],
  );
  function leer(blob: Blob): Promise<Lectura> {
    if (Platform.OS === 'web') return leerComprobanteWeb(blob);
    if (activo.current) terminar(activo.current.id, 'reemplazado');
    return new Promise((fin) => {
      const id = ++secuencia.current;
      const reloj = setTimeout(
        () => terminar(id, activo.current?.inyectado ? 'tiempo-motor' : 'tiempo-carga'),
        24000,
      );
      activo.current = { id, fin, reloj, inyectado: false };
      try {
        const archivo = new FileReader();
        archivo.onerror = () => terminar(id, 'error-archivo');
        archivo.onabort = () => terminar(id, 'archivo-cancelado');
        archivo.onload = () => {
          if (activo.current?.id !== id) return;
          const url = imagenLector(archivo.result);
          if (!url) {
            terminar(id, 'formato-archivo');
            return;
          }
          if (typeof archivo.result === 'string' && !archivo.result.startsWith('data:image/'))
            console.warn('[lector-pago] tipo-recuperado');
          setImagen({ id, url });
        };
        archivo.readAsDataURL(blob);
      } catch {
        terminar(id, 'abrir-archivo');
      }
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
        key={imagen.id}
        ref={vista}
        source={{ uri }}
        onShouldStartLoadWithRequest={(r) => {
          const ok = esRutaLector(URL_SERVIDOR, r.url);
          if (!ok) console.warn('[lector-pago] navegacion-bloqueada');
          return ok;
        }}
        onLoad={({ nativeEvent }) => {
          const a = activo.current;
          if (!a || a.id !== imagen.id || a.inyectado) return;
          if (!esRutaLector(URL_SERVIDOR, nativeEvent.url)) return terminar(imagen.id, 'url-carga');
          if (!vista.current) return terminar(imagen.id, 'vista-ausente');
          a.inyectado = true;
          try {
            vista.current.injectJavaScript(solicitudLector(URL_SERVIDOR, imagen.url));
          } catch {
            terminar(imagen.id, 'inyeccion');
          }
        }}
        onMessage={({ nativeEvent: e }) => {
          const a = activo.current;
          if (!a || a.id !== imagen.id) return;
          if (!esMensajeLector(URL_SERVIDOR, e.url, a.inyectado))
            return terminar(imagen.id, 'origen-mensaje');
          if (
            e.url === URL_SERVIDOR + '/' ||
            e.url === URL_SERVIDOR + ':443' ||
            e.url === URL_SERVIDOR + ':443/'
          )
            console.warn('[lector-pago] origen-normalizado');
          try {
            const respuesta = JSON.parse(e.data);
            if (typeof respuesta?.texto === 'string') {
              terminar(
                imagen.id,
                respuesta.texto.trim() ? '' : 'sin-texto',
                respuesta.texto.slice(0, 8000),
              );
            } else {
              const codigo = respuesta?.fallo;
              terminar(
                imagen.id,
                [
                  'documento',
                  'motor-ausente',
                  'motor-error',
                  'tiempo-lectura',
                  'carga-motor',
                ].includes(codigo)
                  ? codigo
                  : 'respuesta-invalida',
              );
            }
          } catch {
            terminar(imagen.id, 'mensaje-invalido');
          }
        }}
        onError={() => terminar(imagen.id, 'error-webview')}
        onHttpError={({ nativeEvent: e }) => terminar(imagen.id, 'http-' + Number(e.statusCode))}
        onRenderProcessGone={() => terminar(imagen.id, 'proceso-android')}
        onContentProcessDidTerminate={() => terminar(imagen.id, 'proceso-ios')}
      />
    </View>
  ) : null;
  return { leer, lector };
}
