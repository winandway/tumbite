/**
 * C-LO-NUEVO-EN-TU-APP: la mínima de rutina de Driver empieza a obligar de madrugada. Las pruebas de la
 * puerta que no miran la hora dan esa madrugada por pasada, para no depender de a qué hora corren.
 */
export const pasaLaMadrugada = (db: D1Database) =>
  db.prepare('UPDATE versiones_app SET minima_historial = NULL').run();

/** Una zona horaria en la que AHORA son las `hora` en punto y pico (entre 0 y 23). */
export function zonaConHora(hora: number, ahora = new Date()): string {
  let d = (hora - ahora.getUTCHours() + 24) % 24;
  if (d > 12) d -= 24;
  // En los nombres «Etc/GMT», el signo va al revés: «Etc/GMT+4» son cuatro horas MENOS que UTC.
  return d === 0 ? 'Etc/GMT' : `Etc/GMT${d > 0 ? '-' : '+'}${Math.abs(d)}`;
}
