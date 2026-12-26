import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from 'expo-router';

/**
 * C-BARRA-DE-ARRIBA — todos los países. Hora, señal y batería en blanco para una portada oscura, SOLO
 * mientras esa pantalla está al frente. El inicio sigue montado debajo de las demás: con un `StatusBar`
 * suelto, sus íconos blancos mandaban en todas las pantallas blancas y no se veían.
 */
export function BarraDeArribaClara() {
  return useIsFocused() ? <StatusBar style="light" /> : null;
}
