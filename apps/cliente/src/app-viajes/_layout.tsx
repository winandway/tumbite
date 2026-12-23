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
  PreguntaLugar,
  BienvenidaGrupoZona,
  fijarDetectorDeLugar,
  fijarMedidorMeta,
} from '@tumbite/movil';
import { ActualizarPlay } from '@tumbite/actualizar-play';
import { MetaEventos } from '@tumbite/meta-eventos';
import { AbrirAvisosViajes } from '../soloViajes/AbrirAvisosViajes';
import { lugarPorMiUbicacion } from '../ubicacion';

/**
 * C-VERSION-SOLA (22 dic 2026): con la versión por debajo de la mínima, la pantalla que no se cierra
 * espera lo que está en curso y en Android «Actualizar» abre el flujo inmediato de Google Play (si
 * Play no lo ofrece, la ficha de la tienda), como en Driver.
 */
const actualizarConPlay = async () => (ActualizarPlay ? ActualizarPlay.inmediato() : false);

// C-ARRANQUE-CON-MARCA: la pantalla de carga (después del arranque del sistema) con el color y el
// logo de esta app, iguales a los de expo-splash-screen en app.json.
fijarPantallaCarga({ fondo: '#F20D20', logo: logoArranque });

// C-NUNCA-EN-BLANCO: todo error de la app llega al registro, con la app y la versión.
registrarAtrapaFallos('cliente');

// C-TELEFONO-AL-REGISTRARSE: «Usar mi ubicación» en el selector de ciudad del registro.
fijarDetectorDeLugar(lugarPorMiUbicacion);

// C-META-MEDICION: los eventos de Meta (SDK de Android). En iPhone y en la web el módulo no existe.
const meta = MetaEventos;
if (meta)
  fijarMedidorMeta({
    evento: (n, p) => meta.evento(n, p),
    compra: (m, mo, p) => meta.compra(m, mo, p),
  });

/**
 * C-APP-SIN-CIERRES: si una pantalla falla, la app no se cierra; se ve el aviso con «Volver» (vuelve
 * atrás o al inicio) y el fallo llega al registro de errores del servidor.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <PantallaConFallo
      app="cliente"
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

/**
 * C-IPHONE-SOLO-VIAJES: el armazón de la variante «viajes». El mismo de `src/app/_layout.tsx` sin el
 * carrito de comida y con los avisos que solo abren viajes. `varianteViajes.test.ts` vigila que no se
 * separen.
 */
export default function Raiz() {
  // C-APPS-DISENO: Poppins, Montserrat y los íconos se cargan antes de pintar (la pantalla de arranque espera).
  const fuentes = useFuentesDivoox();
  if (!fuentes) return null;
  return (
    <SafeAreaProvider>
      <SesionProvider roles={['cliente']} explicarPermisos="avisos" visorSoloLaPagina>
        <StatusBar style="dark" />
        {/* C-MIRAR-SIN-CUENTA: sin cuenta se mira; cada pantalla de la cuenta la pide (ConCuenta). */}
        <AbrirAvisosViajes />
        {/* C-REGISTRO-TODO-EL-PAIS: la cuenta vieja sin ciudad la elige una vez. */}
        <PreguntaLugar rol="cliente" />
        {/* C-GRUPOS-POR-PUBLICO: una sola vez, el grupo de CLIENTES de su zona (espera a la ciudad). El servidor nunca le da a esta app el de conductores ni el de comercios. */}
        <BienvenidaGrupoZona rol="cliente" />
        {/* C-SOBRE-LOS-BOTONES: nada queda debajo de los botones del teléfono (Android). */}
        <SobreLosBotones>
          <Stack screenOptions={{ headerShown: false }} />
          {/* C-AVISO-ACTUALIZAR: versión nueva en la tienda o instalada sin la tienda. */}
          <AvisoVersionQueEspera app="cliente" actualizarDentro={actualizarConPlay} />
          {/* C-GEOBLOQUEO-SANCIONES: pantalla «no disponible en tu región» si el servidor responde 451. */}
          <RegionNoDisponible />
          {/* Sin el anuncio interno: habla de camiones de carga, que esta variante no lleva. */}
          {/* Tramo 1: la hoja propia de «Tomar foto / Subir desde archivos». */}
          <HojaFoto />
          {/* C-AVISOS-PARA-TODOS: para qué son los avisos, antes de la ventana del sistema. */}
          <PermisosAvisosExplicados app="cliente" />
        </SobreLosBotones>
      </SesionProvider>
    </SafeAreaProvider>
  );
}
