import { Alert, Linking, Platform } from 'react-native';
import {
  LLAVE_APP_MAPAS,
  appPreferida,
  appsDeMapa,
  leerPreferenciaMapa,
  textosNavegacion,
} from '@tumbite/compartido';
import { almacenTelefono } from '@tumbite/movil';

/**
 * C-ELEGIR-MAPAS (10 nov 2026) y C-NAVEGAR-CON-SU-APP (6 dic 2026) — todos los países. «Cómo llegar»
 * en comida, viajes y Flex: abre DIRECTO la app de mapas que el conductor eligió (Google Maps, Waze
 * o, en el iPhone, Apple Maps) con el destino. Sin elección guardada, muestra la lista una vez y
 * guarda lo que elige (se cambia en el perfil, en «Navegar con»). Pieza única: ninguna pantalla arma
 * el enlace por su cuenta. En la web no hay otra app: abre Google Maps.
 */
export async function comoLlegar(
  destino: { lat: number | null; lng: number | null; direccion?: string },
  /** El idioma, o los textos ya traducidos de la pantalla que llama. */
  textos: 'es' | 'en' | { titulo: string; cancelar: string; recordamos: string },
) {
  const apps = appsDeMapa(Platform.OS, destino);
  if (Platform.OS === 'web') {
    const google = apps.find((a) => a.id === 'google');
    if (google) void Linking.openURL(google.url);
    return;
  }
  const guardada = await Promise.resolve(almacenTelefono.leer(LLAVE_APP_MAPAS)).catch(() => null);
  const directa = appPreferida(apps, leerPreferenciaMapa(guardada));
  if (directa) {
    void Linking.openURL(directa.url).catch(() => undefined);
    return;
  }
  const n = textosNavegacion(typeof textos === 'string' ? textos : 'es');
  const t =
    typeof textos === 'string'
      ? { titulo: n.elegir, cancelar: n.cancelar, recordamos: n.recordamos }
      : textos;
  Alert.alert(t.titulo, t.recordamos, [
    ...apps.map((a) => ({
      text: a.nombre,
      onPress: () => {
        void Promise.resolve(almacenTelefono.guardar(LLAVE_APP_MAPAS, a.id)).catch(() => undefined);
        void Linking.openURL(a.url).catch(() => undefined);
      },
    })),
    { text: t.cancelar, style: 'cancel' as const },
  ]);
}
