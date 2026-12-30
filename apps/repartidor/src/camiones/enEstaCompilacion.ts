import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { CAPACIDAD_CAMIONES } from '@tumbite/compartido';

/**
 * C-CAMIONES-FUERA-DE-TIENDA (28 dic 2026) — todos los países, Driver de Android. ¿Este paquete lleva la
 * sección Camiones (cargas y fletes)? Siempre, salvo el de Android compilado con DIVOOX_CAMIONES=0, que
 * trae `extra.camiones` en falso (packages/compartido/camionesEnPaquete.cjs). La web y el iPhone, siempre.
 * Registrar un camión como vehículo es otra cosa y no depende de esto.
 */
export function camionesEnEstaCompilacion(
  plataforma: string = Platform.OS,
  extra: Record<string, unknown> | null | undefined = Constants.expoConfig?.extra,
): boolean {
  return plataforma !== 'android' || extra?.camiones !== false;
}

/** Lo que este teléfono le declara al servidor: sin ello, un aviso de Camiones manda a la web. */
export function capacidadesDeCamiones(): string[] {
  return camionesEnEstaCompilacion() ? [CAPACIDAD_CAMIONES] : [];
}
