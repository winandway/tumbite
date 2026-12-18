/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026): los mensajes de error de las carreras programadas. Viven
 * aparte y sin importar nada: la tabla de traducciones (`mensajesEnProgramadas.ts`) los lee sin
 * cargar la pieza entera (con ella, la importación circular dejaba la tarea fuera del reloj).
 */
export const TEXTOS_ERROR_PROGRAMADAS = {
  noDisponible: 'Esta carrera programada ya no está disponible.',
  otro: 'Ya la tomó otro conductor.',
  cerrada:
    'Esta carrera ya está por empezar: se ofrece a los conductores conectados cerca de la hora.',
  apagadas: 'Las carreras programadas no están disponibles en este momento.',
  noElegible:
    'Para tomar carreras programadas tienes que estar conectado, en esta ciudad, con un vehículo aprobado para este servicio.',
  propia: 'No puedes tomar una carrera que pediste tú.',
  choque: 'Ya tienes otra carrera programada muy cerca de esa hora.',
  tope: (n: number) =>
    n === 1
      ? 'Ya tienes 1 carrera programada ese día, el máximo.'
      : `Ya tienes ${n} carreras programadas ese día, el máximo.`,
  sinAcceso: (n: number) =>
    `Por ${n} faltas en carreras programadas perdiste el acceso a ellas por un tiempo.`,
  pagoMovil:
    'Esta carrera se paga por Pago Móvil: agrega tu cuenta para recibirlo antes de tomarla.',
  saldo: 'Tu saldo prepago no alcanza para la comisión de esta carrera. Recarga para tomarla.',
  menor: 'Esta carrera lleva a un menor: tu vehículo tiene que estar marcado para llevar menores.',
  noEsTuya: 'Esa carrera programada ya no es tuya.',
  yaRechazada: 'La rechazaste o la soltaste antes: ahora es para otro conductor.',
};
