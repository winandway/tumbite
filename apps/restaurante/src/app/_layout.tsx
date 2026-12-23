import { type ErrorBoundaryProps, Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import logoArranque from '../../assets/splash-logo.png';
import {
  fijarPantallaCarga,
  SesionProvider,
  AvisoVersionQueEspera,
  RegionNoDisponible,
  SobreLosBotones,
  PantallaConFallo,
  registrarAtrapaFallos,
  useFuentesDivoox,
  HojaFoto,
  PermisosAvisosExplicados,
  BienvenidaGrupoZona,
} from '@tumbite/movil';
import { ActualizarPlay } from '@tumbite/actualizar-play';

/**
 * C-VERSION-SOLA (22 dic 2026): con la versión por debajo de la mínima, la pantalla que no se cierra
 * espera lo que está en curso y en Android «Actualizar» abre el flujo inmediato de Google Play (si
 * Play no lo ofrece, la ficha de la tienda), como en Driver.
 */
const actualizarConPlay = async () => (ActualizarPlay ? ActualizarPlay.inmediato() : false);

// C-ARRANQUE-CON-MARCA: la pantalla de carga (después del arranque del sistema) con el color y el
// logo de esta app, iguales a los de expo-splash-screen en app.json.
fijarPantallaCarga({ fondo: '#101010', logo: logoArranque });

// C-NUNCA-EN-BLANCO: todo error de la app llega al registro, con la app y la versión.
registrarAtrapaFallos('restaurante');

/**
 * C-APP-SIN-CIERRES: si una pantalla falla, la app no se cierra; se ve el aviso con «Volver» (vuelve
 * atrás o al inicio) y el fallo llega al registro de errores del servidor.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <PantallaConFallo
      app="restaurante"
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
      <SesionProvider roles={['restaurante']} explicarPermisos="avisos">
        <StatusBar style="dark" />
        {/* C-SOBRE-LOS-BOTONES: nada queda debajo de los botones del teléfono (Android). */}
        <SobreLosBotones>
          <Stack screenOptions={{ headerShown: false }} />
          {/* C-AVISO-ACTUALIZAR: versión nueva en la tienda o instalada sin la tienda. */}
          <AvisoVersionQueEspera app="restaurante" actualizarDentro={actualizarConPlay} />
          {/* C-GEOBLOQUEO-SANCIONES: «Divoox no está disponible en tu región» tapa la app entera. */}
          <RegionNoDisponible />
          {/* Tramo 1: la hoja propia de «Tomar foto / Subir desde archivos». */}
          <HojaFoto />
          {/* C-AVISOS-PARA-TODOS: para qué son los avisos, antes de la ventana del sistema. */}
          <PermisosAvisosExplicados app="restaurante" />
          {/* C-GRUPOS-POR-PUBLICO: una sola vez, el grupo de restaurantes y comercios de su zona. */}
          <BienvenidaGrupoZona rol="restaurante" />
        </SobreLosBotones>
      </SesionProvider>
    </SafeAreaProvider>
  );
}
