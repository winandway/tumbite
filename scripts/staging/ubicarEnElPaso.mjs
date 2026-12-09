// C-VIAJE-DESTINO en los guiones (6 dic 2026): antes de «llegué», «iniciar» y «terminar», el conductor
// de prueba queda en la recogida o en el destino de su viaje (la ruta interna de diagnóstico, solo en
// los sitios de pruebas y con el secreto del reloj). Así el guion recorre el viaje como la app.
export const PASOS_CON_LUGAR = new Set(['llegue', 'iniciar', 'terminar']);

/**
 * `interno(ruta, cuerpo)` = la llamada con el secreto del reloj de cada guion. No lanza: si no se pudo
 * ubicar, el paso mismo lo dirá con su error.
 */
export async function ubicarEnElPaso(interno, operacionId, paso) {
  if (!PASOS_CON_LUGAR.has(paso)) return;
  try {
    await interno('/datos/interno/diagnostico/ubicar', { operacionId, paso });
  } catch {
    /* el paso lo dirá */
  }
}
