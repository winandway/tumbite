/**
 * C-VENTANA-PRECISION-UNA-VEZ (23 dic 2026) — todos los países, Android. Cuando el teléfono tiene
 * apagada la «precisión de ubicación» de Google, expo-location abre la ventana del sistema en CADA
 * lectura. Al decir «No, gracias» la app vuelve al frente, lee otra vez y la ventana vuelve: la persona
 * quedaba atrapada. Ahora se pregunta una vez por apertura de la app, y otra solo si la persona toca un
 * botón que necesita la ubicación. Sin la ventana se lee igual, con el GPS del teléfono.
 */
let preguntada = false;

export function conVentanaPrecision<T extends object>(
  opciones: T,
  aMano = false,
): T & { mayShowUserSettingsDialog: boolean } {
  const puede = aMano || !preguntada;
  preguntada = true;
  return { ...opciones, mayShowUserSettingsDialog: puede };
}

/** Una lectura que nadie pidió con el dedo (la tarea de fondo): nunca abre la ventana ni gasta la pregunta. */
export function sinVentanaPrecision<T extends object>(opciones: T) {
  return { ...opciones, mayShowUserSettingsDialog: false };
}

/** Solo para las pruebas. */
export function olvidarVentanaPrecision() {
  preguntada = false;
}
