import { type ErrorBoundaryProps, Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import logoArranque from '../../assets/splash-logo.png';
import {
  fijarPantallaCarga,
  PantallaPermisos,
  SesionProvider,
  AvisoVersion,
  SobreLosBotones,
  useSesion,
  PantallaConFallo,
  registrarAtrapaFallos,
  useFuentesDivoox,
  TemaApp,
  HojaFoto,
  fijarMedidorMeta,
} from '@tumbite/movil';
import { MetaEventos } from '@tumbite/meta-eventos';

// C-ARRANQUE-CON-MARCA: la pantalla de carga (después del arranque del sistema) con el color y el
// logo de esta app, iguales a los de expo-splash-screen en app.json.
fijarPantallaCarga({ fondo: '#1F4D69', logo: logoArranque });

// C-NUNCA-EN-BLANCO: todo error de la app llega al registro, con la app y la versión.
registrarAtrapaFallos('repartidor');

// C-META-MEDICION: los eventos de Meta (SDK de Android). En iPhone y en la web el módulo no existe.
const meta = MetaEventos;
if (meta)
  fijarMedidorMeta({
    evento: (n, p) => meta.evento(n, p),
    compra: (m, mo, p) => meta.compra(m, mo, p),
  });

/**
 * C-PERMISOS-EXPLICADOS (31 oct 2026, como DoorDash): la primera vez que entra, el repartidor ve para
 * qué pedimos cada permiso; al tocar «Estoy listo» el teléfono pide la ubicación y después los avisos.
 */
const PERMISOS = {
  es: [
    {
      titulo: 'Ubicación',
      porque:
        'Para ofrecerte pedidos y viajes cerca de ti, guiarte y que el cliente vea que vas en camino. Mientras estás conectado o tienes un trabajo en curso, Divoox usa tu ubicación también con la pantalla apagada o la app en segundo plano, y verás un aviso fijo. Al desconectarte y sin un trabajo en curso, deja de usarse.',
    },
    {
      titulo: 'Avisos',
      porque: 'Para que te suenen las ofertas nuevas, los mensajes y los cambios de cada entrega.',
    },
    {
      titulo: 'Cámara (cuando haga falta)',
      porque: 'Para las fotos de recogida y entrega y para confirmar que eres tú.',
    },
  ],
  en: [
    {
      titulo: 'Location',
      porque:
        'To offer you nearby orders and rides, guide you, and let the customer see you’re on the way. While you’re online or have a job in progress, Divoox uses your location even with the screen off or the app in the background, and you’ll see an ongoing notification. When you go offline with no job in progress, it stops.',
    },
    {
      titulo: 'Notifications',
      porque: 'So new offers, messages, and delivery updates ring on your phone.',
    },
    {
      titulo: 'Camera (when needed)',
      porque: 'For pickup and delivery photos and to confirm it’s you.',
    },
  ],
};

function Permisos() {
  const { permisosPorExplicar, aceptarPermisos, idioma } = useSesion();
  return (
    <PantallaPermisos
      visible={permisosPorExplicar}
      idioma={idioma}
      permisos={PERMISOS[idioma === 'en' ? 'en' : 'es']}
      alAceptar={() => {
        // Primero la ubicación; al marcar la pantalla como vista, la sesión pide los avisos.
        void Location.requestForegroundPermissionsAsync()
          .catch(() => undefined)
          .finally(aceptarPermisos);
      }}
    />
  );
}

/**
 * C-APP-SIN-CIERRES: si una pantalla falla, la app no se cierra; se ve el aviso con «Volver» (vuelve
 * atrás o al inicio) y el fallo llega al registro de errores del servidor.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <PantallaConFallo
      app="repartidor"
      error={error}
      volver={() => {
        try {
          if (router.canGoBack()) router.back();
          else router.replace('/');
        } catch {
          // Sin navegación disponible: se vuelve a pintar la pantalla de inicio.
        }
        void retry();
      }}
    />
  );
}

export default function Raiz() {
  // C-APPS-DISENO: Poppins, Montserrat y los íconos se cargan antes de pintar (la pantalla de arranque espera).
  const fuentes = useFuentesDivoox();
  if (!fuentes) return null;
  return (
    <SafeAreaProvider>
      <TemaApp acento="marca">
        <SesionProvider roles={['repartidor']} explicarPermisos>
          <StatusBar style="dark" />
          {/* C-SOBRE-LOS-BOTONES: nada queda debajo de los botones del teléfono (Android). */}
          <SobreLosBotones>
            <Stack screenOptions={{ headerShown: false }} />
            {/* C-AVISO-ACTUALIZAR: versión nueva en la tienda o instalada sin la tienda. */}
            <AvisoVersion app="repartidor" />
            {/* Tramo 1: la hoja propia de «Tomar foto / Subir desde archivos». */}
            <HojaFoto />
            <Permisos />
          </SobreLosBotones>
        </SesionProvider>
      </TemaApp>
    </SafeAreaProvider>
  );
}
