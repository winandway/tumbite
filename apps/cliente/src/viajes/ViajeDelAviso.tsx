import { ActivityIndicator, View } from 'react-native';
import { ErrorApi } from '@tumbite/compartido';
import { Boton, C, EstadoVacio } from '@tumbite/movil';

/**
 * C-LLAMADA-WEB (27 dic 2026, visto por Richard) — todos los países, Divoox y su variante de viajes. Un
 * aviso abre SU viaje; mientras llega, o si no se puede leer, se dice. Nunca cae en «pedir viaje».
 */
export type FalloDelViaje = 'no_existe' | 'sin_senal' | 'otro';

export function falloAlLeer(e: unknown): FalloDelViaje {
  if (e instanceof ErrorApi && e.sinConexion) return 'sin_senal';
  return e instanceof ErrorApi && e.estado === 404 ? 'no_existe' : 'otro';
}

const TEXTOS = {
  es: {
    titulo: 'Tu viaje',
    cargando: 'Abriendo tu viaje…',
    no_existe: 'No encontramos ese viaje',
    no_existe_detalle: 'Mira tus viajes para encontrar el que buscas.',
    misViajes: 'Mis viajes',
    sin_senal: 'No hay señal',
    sin_senal_detalle: 'Revisa tu internet y vuelve a intentarlo.',
    otro: 'No pudimos abrir tu viaje',
    otro_detalle: 'Vuelve a intentarlo en un momento.',
    reintentar: 'Reintentar',
  },
  en: {
    titulo: 'Your ride',
    cargando: 'Opening your ride…',
    no_existe: 'We couldn’t find that ride',
    no_existe_detalle: 'Check your rides to find the one you need.',
    misViajes: 'My rides',
    sin_senal: 'No connection',
    sin_senal_detalle: 'Check your internet and try again.',
    otro: 'We couldn’t open your ride',
    otro_detalle: 'Try again in a moment.',
    reintentar: 'Try again',
  },
} as const;

export const textosDelAviso = (idioma: string) => (idioma === 'en' ? TEXTOS.en : TEXTOS.es);

export function ViajeDelAviso({
  fallo,
  idioma,
  alReintentar,
  alMisViajes,
}: {
  /** null = todavía cargando. */
  fallo: FalloDelViaje | null;
  idioma: string;
  alReintentar: () => void;
  alMisViajes: () => void;
}) {
  const t = textosDelAviso(idioma);
  const [titulo, detalle] =
    fallo === 'no_existe'
      ? [t.no_existe, t.no_existe_detalle]
      : fallo === 'sin_senal'
        ? [t.sin_senal, t.sin_senal_detalle]
        : [t.otro, t.otro_detalle];
  return (
    <View
      testID={`viaje-del-aviso-${fallo ?? 'cargando'}`}
      style={{ flex: 1, justifyContent: 'center', padding: 24 }}
    >
      {fallo ? (
        <EstadoVacio
          icono={fallo === 'sin_senal' ? 'cloud-offline-outline' : 'car-outline'}
          titulo={titulo}
          texto={detalle}
          accion={
            fallo === 'no_existe' ? (
              <Boton
                texto={t.misViajes}
                testID="viaje-del-aviso-mis-viajes"
                alTocar={alMisViajes}
              />
            ) : (
              <Boton
                texto={t.reintentar}
                testID="viaje-del-aviso-reintentar"
                alTocar={alReintentar}
              />
            )
          }
        />
      ) : (
        <ActivityIndicator size="large" color={C.primario} accessibilityLabel={t.cargando} />
      )}
    </View>
  );
}
