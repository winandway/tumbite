// C-TAREA-DEFINIDA-AL-ARRANCAR (15 dic 2026): PRIMERA línea. Cuando Android revive a Driver sin
// pantalla (tras matarlo o al reiniciar), ningún componente se monta: si las tareas de ubicación no
// se definen al cargar el código, las ubicaciones llegan y nadie las procesa («No task registered»).
import '../ubicacionFondo';
import { type ErrorBoundaryProps, Stack, router } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { cuentaDeRastreo } from '../ubicacionFondo';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import logoArranque from '../../assets/splash-logo.png';
import {
  fijarPantallaCarga,
  PantallaPermisos,
  SesionProvider,
  AvisoVersion,
  RegionNoDisponible,
  SobreLosBotones,
  useSesion,
  PantallaConFallo,
  registrarAtrapaFallos,
  useFuentesDivoox,
  TemaApp,
  HojaFoto,
  fijarMedidorMeta,
  useEnlaceEntrante,
} from '@tumbite/movil';
import { MetaEventos } from '@tumbite/meta-eventos';
import { ActualizarPlay } from '@tumbite/actualizar-play';
import { cargaDeEnlace, situacionSegunSesion } from '@tumbite/compartido';
import { DivulgacionFondo } from '../piezas/DivulgacionFondo';
import { ConTapaBloqueo } from '../TapaBloqueo';
import { BarraMedida } from '../pruebaTransistor/BarraMedida';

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
        'Divoox Driver usa tu ubicación mientras estás conectado y durante cada viaje o entrega, también con la pantalla apagada o la app en segundo plano, para enviarte ofertas cercanas y mostrarles a los pasajeros y clientes dónde estás. Verás un aviso fijo. Al desconectarte y sin un trabajo en curso, deja de usarse.',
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
        'Divoox Driver uses your location while you are online and during each trip or delivery, even with the screen off or the app in the background, to send you nearby offers and show riders and customers where you are. You’ll see an ongoing notification. When you go offline with no job in progress, it stops.',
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

function SesionRastreo() {
  const { usuario, cargando, sinConfirmar } = useSesion();
  const id = usuario?.id ?? null;
  useEffect(() => {
    if (!cargando && (id || !sinConfirmar)) void cuentaDeRastreo(id);
  }, [id, cargando, sinConfirmar]);
  return null;
}

function Permisos() {
  const { permisosPorExplicar, aceptarPermisos, idioma } = useSesion();
  // C-CAMIONES-AVISO-DICE-DONDE: quien llega a la web por el enlace de una carga viene a poner su precio, y
  // para eso no hace falta ningún permiso. Los ve cuando entre a trabajar por divoox.com/driver.
  const porUnaCarga = Boolean(cargaDeEnlace(useEnlaceEntrante())) && Platform.OS === 'web';
  return (
    <PantallaPermisos
      visible={permisosPorExplicar && !porUnaCarga}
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
          <SesionRastreo />
          <StatusBar style="dark" />
          {/* C-SOBRE-LOS-BOTONES: nada queda debajo de los botones del teléfono (Android). */}
          <SobreLosBotones>
            {/* C-OFERTA-SOBRE-BLOQUEO: envuelve TODO, también estas ventanas: encima del bloqueo ninguna
              se abre sobre la tapa; la que lo pida espera y sale cuando la tapa se quita. */}
            <ConTapaBloqueo>
              <Stack screenOptions={{ headerShown: false }} />
              <BarraMedida />
              {/* C-AVISO-ACTUALIZAR: versión nueva en la tienda o instalada sin la tienda. */}
              <AvisoVersionDriver />
              {/* C-GEOBLOQUEO-SANCIONES: «Divoox no está disponible en tu región» tapa la app entera. */}
              <RegionNoDisponible />
              {/* Tramo 1: la hoja propia de «Tomar foto / Subir desde archivos». */}
              <HojaFoto />
              <Permisos />
              {/* C-RASTREO-NO-SE-APAGA: la divulgación de Google antes de «Permitir todo el tiempo». */}
              <DivulgacionFondo />
            </ConTapaBloqueo>
          </SobreLosBotones>
        </SesionProvider>
      </TemaApp>
    </SafeAreaProvider>
  );
}

/**
 * C-ACTUALIZAR-OBLIGATORIO (16 dic 2026): la pantalla que no se cierra espera a que termine el viaje,
 * pedido o ruta en curso, y en Android «Actualizar» abre el flujo inmediato de Google Play (si Play no
 * lo ofrece, la ficha de la tienda). C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): tampoco sale a quien
 * está conectado; él ve la tarjeta del Inicio (TarjetaActualizar), que nunca estorba.
 */
function AvisoVersionDriver() {
  const { api, usuario, cargando } = useSesion();
  // C-VERSION-SOLA (22 dic 2026): mientras la sesión carga no se sabe si lleva un viaje; no bloquea
  // todavía (se vuelve a preguntar al cargar), igual que Divoox y Merchant.
  const situacion = useCallback(
    () =>
      situacionSegunSesion({ cargando, conUsuario: Boolean(usuario) }, () => api.trabajoEnCurso()),
    [api, usuario, cargando],
  );
  return (
    <AvisoVersion
      app="repartidor"
      enCurso={situacion}
      actualizarDentro={actualizarConPlay}
      aMedias={quedoAMedias}
      tarjetaAparte={Boolean(usuario)}
    />
  );
}

/** Si ya la bajó con la tarjeta, se instala de una; si no, la pantalla completa de Google Play. */
async function actualizarConPlay(): Promise<boolean> {
  if (!ActualizarPlay) return false;
  const e = await ActualizarPlay.estado().catch(() => null);
  if (e?.descarga === 'descargada') return ActualizarPlay.completar();
  return ActualizarPlay.inmediato();
}
const quedoAMedias = async () => (ActualizarPlay ? (await ActualizarPlay.estado()).aMedias : false);
