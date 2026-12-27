/**
 * C-VENTANA-PRECISION-UNA-VEZ (23 dic 2026) — todos los países, Android. Cuando el teléfono tiene
 * apagada la «precisión de ubicación» de Google, expo-location abre la ventana del sistema en CADA
 * lectura. Al decir «No, gracias» la app vuelve al frente, lee otra vez y la ventana vuelve: la persona
 * quedaba atrapada. Ahora se pregunta una vez por apertura de la app, y otra solo si la persona toca un
 * botón que necesita la ubicación. Sin la ventana se lee igual, con el GPS del teléfono.
 *
 * C-FLEX-UBICACION-FRESCA, para todas las lecturas (26 dic 2026): en la web, expo-location acepta por
 * defecto una lectura guardada de cualquier edad (`maximumAge: Infinity`) y el navegador repetía la
 * PRIMERA de la página: Driver la descartaba por vieja y no conectaba, y el cliente podía salir con
 * una recogida vieja. Aquí se pone la edad máxima, solo en la web. Android y iPhone no cambian.
 */
let preguntada = false;

/**
 * Lo automático en la web acepta una lectura de hasta 3 s: alcanza para que las pantallas que leen a
 * la vez al abrir compartan una, y es menos que la relectura más seguida (5 s en Puntos por medir),
 * que así siempre mide de nuevo. Lo que la persona pide a mano nunca acepta una guardada.
 */
export const EDAD_LECTURA_WEB_MS = 3_000;

const enLaWeb = () => typeof document !== 'undefined';

export function conVentanaPrecision<T extends object>(
  opciones: T,
  aMano = false,
): T & { mayShowUserSettingsDialog: boolean; maximumAge?: number } {
  const puede = aMano || !preguntada;
  preguntada = true;
  return {
    ...opciones,
    mayShowUserSettingsDialog: puede,
    ...(enLaWeb() ? { maximumAge: aMano ? 0 : EDAD_LECTURA_WEB_MS } : {}),
  };
}

/** Solo para las pruebas. */
export function olvidarVentanaPrecision() {
  preguntada = false;
}
