import { Modal } from './Hoja';
import { useEffect, useState } from 'react';
import { useHayBloqueo } from './bloqueoDeUso';
import { Text } from './diseno';
import { ActivityIndicator, Linking, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useSesionOpcional } from './sesion';
import { C } from './ui';
import { panelEnIdioma } from '@tumbite/compartido';
import { guionSoloLaPagina, puedeSalirAfuera, sigueEnLaPagina } from './paginaPermitida';

/**
 * C-PAGINA-EN-APP (2 nov 2026, reporte de un restaurante por el gerente de correo): los términos, la
 * privacidad y las guías se abren DENTRO de la app, con un botón para volver, como DoorDash y Uber
 * Eats (navegador dentro de la app). Antes la app mandaba a la persona al navegador y la sacaba.
 * Una sola pieza: `abrirPagina(url)` en cualquier pantalla y `<VisorPaginas />` montado una vez en la
 * sesión. En la web (o sin visor montado) abre la dirección como siempre.
 */
type Pedida = {
  /** Una dirección fija, o cómo pedirla justo al abrir (el código del panel vence en 60 segundos). */
  destino: string | (() => Promise<string>);
  /** La página ya abrió, quedó esperando o se descartó: quien la pidió sigue con lo suyo. */
  lista?: () => void;
};
let oyente: ((p: Pedida) => void) | null = null;

export function abrirPagina(url: string): void {
  if (oyente && Platform.OS !== 'web') oyente({ destino: url });
  else void Linking.openURL(url);
}

/**
 * C-PUENTE-PANEL: una pantalla del panel web (por ejemplo «/panel/settings») dentro de la app, con
 * la sesión ya iniciada gracias a un código de un solo uso. Si el código no sale, se abre igual y el
 * panel pide entrar.
 * C-AVISO-ARRANQUE-FRIO: el código se pide al ABRIR, nunca al guardar la página.
 */
export async function abrirPanel(
  api: { pedir: <T>(m: 'POST', ruta: string, cuerpo?: unknown) => Promise<T> },
  servidor: string,
  ruta: string,
  /** C-PANEL-EN-IDIOMA-DE-LA-APP: la página llega en el idioma de la app, no en el del teléfono. */
  idioma: 'es' | 'en',
): Promise<void> {
  const a = panelEnIdioma(ruta, idioma);
  // En la web también va el código: la sesión de la app vive en el navegador, no en la cookie del
  // panel, y sin él el panel pedía entrar otra vez (C-ALTA-COBROS-DENTRO, SIG-5b).
  const destino = () =>
    api
      .pedir<{ url: string }>('POST', '/datos/cuentas/puente', { a })
      .then((r) => r.url)
      .catch(() => `${servidor}${a}`);
  const visor = Platform.OS === 'web' ? null : oyente;
  if (visor) await new Promise<void>((lista) => visor({ destino, lista }));
  else abrirPagina(await destino());
}

const T = {
  es: { listo: 'Listo', navegador: 'Abrir en el navegador' },
  en: { listo: 'Done', navegador: 'Open in browser' },
};

export function VisorPaginas({
  idioma,
  soloLaPagina = false,
}: {
  idioma: 'es' | 'en';
  /** C-IPHONE-SOLO-VIAJES: el visor muestra solo la página abierta; los demás enlaces salen afuera. */
  soloLaPagina?: boolean;
}) {
  const [pedida, setPedida] = useState<Pedida | null>(null);
  const [enlace, setEnlace] = useState<{ de: Pedida; url: string } | null>(null);
  const [cargando, setCargando] = useState(true);
  // C-AVISO-ARRANQUE-FRIO: la versión obligatoria y los permisos van primero; la página espera guardada.
  const hayBloqueo = useHayBloqueo();
  const url =
    typeof pedida?.destino === 'string'
      ? pedida.destino
      : enlace && enlace.de === pedida
        ? enlace.url
        : null;
  // Con lo obligatorio puesto, el código ya pedido no se guarda: al volver se pide otro.
  if (hayBloqueo && enlace) setEnlace(null);
  // La página que espera es de la cuenta que la pidió: si esa cuenta sale, se borra. La que la persona
  // está viendo no se le quita (cambiar la contraseña en el panel cierra la sesión de la app).
  const cuenta = useSesionOpcional()?.usuario?.id ?? null;
  const [cuentaAnterior, setCuentaAnterior] = useState(cuenta);
  const [salioSuCuenta, setSalioSuCuenta] = useState(false);
  if (cuenta !== cuentaAnterior) {
    setCuentaAnterior(cuenta);
    if (cuentaAnterior !== null) setSalioSuCuenta(true);
  }
  if (salioSuCuenta && pedida && (hayBloqueo || url === null)) setPedida(null);
  useEffect(() => {
    if (!pedida || typeof pedida.destino === 'string') return;
    const { destino, lista } = pedida;
    if (hayBloqueo) {
      lista?.();
      return;
    }
    let vigente = true;
    void destino().then((u) => {
      if (vigente) {
        setCargando(true);
        setEnlace({ de: pedida, url: u });
      }
      lista?.();
    });
    return () => {
      vigente = false;
      lista?.();
    };
  }, [pedida, hayBloqueo]);
  useEffect(() => {
    oyente = (p) => {
      setCargando(true);
      setSalioSuCuenta(false);
      setPedida(p);
    };
    return () => {
      oyente = null;
    };
  }, []);
  const t = idioma === 'en' ? T.en : T.es;
  const cerrar = () => setPedida(null);
  return (
    <Modal
      visible={url !== null && !hayBloqueo}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={cerrar}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['top', 'bottom']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderBottomWidth: 1,
            borderBottomColor: '#E5E7EB',
            gap: 8,
          }}
        >
          <Pressable
            style={{ flexShrink: 1 }}
            onPress={() => url && void Linking.openURL(url)}
            accessibilityRole="link"
            hitSlop={8}
          >
            <Text style={{ color: '#666B73', fontSize: 14 }}>{t.navegador}</Text>
          </Pressable>
          <Pressable
            style={{ flexShrink: 1 }}
            onPress={cerrar}
            accessibilityRole="button"
            hitSlop={8}
          >
            <Text style={{ color: C.primario, fontWeight: '700', fontSize: 16 }}>{t.listo}</Text>
          </Pressable>
        </View>
        {url ? (
          <WebView
            source={{ uri: url }}
            // C-META-FUERA-DE-LA-APP: la web reconoce la app y no carga el píxel de Meta.
            applicationNameForUserAgent="DivooxApp"
            style={{ flex: 1 }}
            onLoadEnd={() => setCargando(false)}
            // C-IPHONE-SOLO-VIAJES: desde la página abierta no se pasea por el resto del sitio.
            injectedJavaScriptBeforeContentLoaded={
              soloLaPagina ? guionSoloLaPagina(url) : undefined
            }
            onMessage={(ev) => {
              if (!soloLaPagina) return;
              try {
                const { afuera } = JSON.parse(ev.nativeEvent.data) as { afuera?: unknown };
                if (typeof afuera === 'string' && puedeSalirAfuera(afuera))
                  void Linking.openURL(afuera);
              } catch {
                // Un mensaje que no es nuestro: no se hace nada.
              }
            }}
            onShouldStartLoadWithRequest={(pedido) => {
              // Los saltos del servidor (el puente de sesión) siguen; un toque a otra página, no.
              if (!soloLaPagina || pedido.navigationType !== 'click') return true;
              if (sigueEnLaPagina(url, pedido.url)) return true;
              if (puedeSalirAfuera(pedido.url)) void Linking.openURL(pedido.url);
              return false;
            }}
            startInLoadingState={false}
          />
        ) : null}
        {cargando && url ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 120,
              left: 0,
              right: 0,
              alignItems: 'center',
            }}
          >
            <ActivityIndicator color={C.primario} />
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
