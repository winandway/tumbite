import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026, Richard; idea de Yuswaldo Silva) — todos los países, Moto y
 * Carro. «Carreras programadas» en Configuración. Ayuda INTERNA (no va a Docs públicos). Capturas:
 * scripts/recorrido/capturas-programadas-ajustes.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `programadas-ajustes-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const programadasAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'scheduled-rides',
    titulo: 'Carreras programadas',
    resumen:
      'Las carreras que el pasajero reserva con tiempo salen como oferta a los conductores de su ciudad. El primero que acepta se la queda. Aquí se enciende o se apaga y se ajustan sus números, sin publicar nada.',
    explicacion: [
      'Dónde está: Configuración, tarjeta «Carreras programadas».',
      'Cómo funciona: cuando un pasajero reserva una carrera de Moto o Carro para más tarde, la oferta sale a los conductores verificados de su ciudad con el vehículo correcto, en tandas lentas. La oferta dura 60 segundos de fábrica y muestra en grande el día, la hora, de qué sector a qué sector y el precio fijo.',
      'El primero que acepta se la queda: la base solo deja entrar a uno. Los demás ven «Ya la tomó otro conductor». Al tomarla se le aparta la comisión de su saldo prepago, con las reglas de siempre; si la suelta o el pasajero cancela, se le devuelve.',
      'Si nadie la acepta, queda en «Carreras programadas» de Driver para que cualquiera la tome hasta poco antes de la hora. Si al final nadie la toma, se despacha como siempre, 30 minutos antes.',
      'El conductor recibe recordatorios un día, una hora y 30 minutos antes. A los 30 minutos le llega la confirmación «Tu carrera programada ya empieza», solo para él. Si a los 15 minutos no está conectado, la carrera pasa a los demás conductores y cuenta como una falta.',
      'Faltas: soltarla con poco tiempo o no estar conectado cuenta como falta. Con 3 faltas en 30 días pierde el acceso a las carreras programadas; las carreras normales siguen igual. Soltarla con tiempo no castiga, y rechazar la oferta tampoco.',
      'Tope y choques: cada conductor puede tener hasta 3 por día, y nunca dos a menos de 90 minutos, ni encima de un viaje fijo de sus clientes de confianza.',
      'El pasajero ve el nombre, la foto, el vehículo y la placa apenas un conductor la toma, y cancela gratis hasta 1 hora antes, como siempre. Se comunican por el chat y la llamada de Divoox: nunca se muestra el número.',
      'Los números: los segundos de la oferta, los avisos por minuto entre todas (techo, para no saturar), hasta cuántos minutos antes se puede tomar, el tope por día, el tiempo entre dos, las faltas y en cuántos días se cuentan, hasta cuántas horas antes soltarla no es falta, y a cuántos minutos antes tiene que estar conectado.',
      'Apagado: ninguna carrera se ofrece por adelantado y todo funciona como antes (la reserva busca conductor 30 minutos antes). Las carreras ya tomadas se respetan.',
      'Quién lo cambia: quien tiene permiso de configuración. Cada cambio queda en la auditoría con quién, cuándo, el antes y el después. La tarjeta muestra el último y lo de los últimos 7 días: tomadas, cumplidas, faltas y por hacer.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta «Carreras programadas» de Configuración encendida, con los segundos de la oferta en 60, el tope de avisos por minuto, el tope por día y las faltas.',
        'De fábrica: encendida, 60 segundos y tandas lentas.',
      ),
      cap(
        'guardado',
        'es',
        'La misma tarjeta después de guardar, con el mensaje verde y la línea del último cambio con quién lo hizo.',
        'Guardado: la siguiente vuelta ya usa lo nuevo.',
      ),
    ],
    preguntas: [
      '¿Cómo funcionan las carreras programadas?',
      '¿Cómo apago las carreras programadas?',
      '¿Cuántas faltas puede tener un conductor en las programadas?',
      '¿Cuánto dura la oferta de una carrera programada?',
    ],
    pasos: [
      'Abre Configuración y baja a «Carreras programadas».',
      'Deja marcada la casilla para ofrecerlas por adelantado, o quítala para apagarlas.',
      'Ajusta los números que hagan falta, cada uno dentro de su rango.',
      'Toca «Guardar» y espera el mensaje verde: la siguiente vuelta ya usa lo nuevo.',
    ],
    nota: 'Si una ciudad se queja de que las carreras programadas no se toman, mira primero las faltas y el tope por día antes de subir los avisos por minuto.',
  },
  en: {
    id: 'scheduled-rides',
    titulo: 'Scheduled rides',
    resumen:
      'Rides that a rider books ahead of time go out as an offer to the drivers in their city. The first one to accept keeps it. Here you turn it on or off and adjust its numbers, with no release.',
    explicacion: [
      'Where it is: Settings, the “Scheduled rides” card.',
      'How it works: when a rider books a Moto or Car ride for later, the offer goes out to the verified drivers in their city with the right vehicle, in slow batches. The offer lasts 60 seconds by default and shows the day, the time, from which area to which area and the fixed price in large type.',
      'The first one to accept keeps it: the database lets only one in. The others see “Another driver already took it.” When they take it, the commission is set aside from their prepaid balance with the usual rules; if they release it or the rider cancels, it is returned.',
      'If nobody accepts it, it stays in Driver’s “Scheduled rides” so anyone can take it until shortly before the time. If nobody takes it in the end, it is dispatched as usual, 30 minutes before.',
      'The driver gets reminders a day, an hour and 30 minutes before. At 30 minutes they get the “Your scheduled ride is starting” confirmation, just for them. If they are offline 15 minutes before, the ride goes to the other drivers and counts as a miss.',
      'Misses: releasing it with little time left or being offline counts as a miss. With 3 misses in 30 days they lose access to scheduled rides; regular rides are not affected. Releasing it with time to spare is not punished, and neither is declining the offer.',
      'Limit and overlaps: each driver can have up to 3 per day, never two less than 90 minutes apart, and never on top of a regular ride of their trusted riders.',
      'The rider sees the name, photo, vehicle and plate as soon as a driver takes it, and cancels for free until 1 hour before, as always. They talk through Divoox chat and calls: the phone number is never shown.',
      'The numbers: the offer seconds, notifications per minute across all rides (a ceiling, so nothing gets overloaded), how many minutes before it can still be taken, the daily limit, the time between two, the misses and over how many days they count, how many hours before releasing it is not a miss, and how many minutes before the driver must be online.',
      'Turned off: no ride is offered ahead of time and everything works as before (the booking looks for a driver 30 minutes before). Rides already taken are kept.',
      'Who can change it: people with settings permission. Every change is kept in the audit log with who, when, and the before and after. The card shows the latest one and the last 7 days: taken, completed, misses and upcoming.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The “Scheduled rides” card in Settings turned on, with the offer seconds at 60, the notifications-per-minute ceiling, the daily limit and the misses.',
        'Default: on, 60 seconds and slow batches.',
      ),
      cap(
        'guardado',
        'en',
        'The same card after saving, with the green message and the last-change line with who made it.',
        'Saved: the next round already uses the new values.',
      ),
    ],
    preguntas: [
      'How do scheduled rides work?',
      'How do I turn off scheduled rides?',
      'How many misses can a driver have on scheduled rides?',
      'How long does a scheduled ride offer last?',
    ],
    pasos: [
      'Open Settings and scroll to “Scheduled rides.”',
      'Keep the box checked to offer them ahead of time, or uncheck it to turn them off.',
      'Adjust the numbers you need, each within its range.',
      'Click “Save” and wait for the green message: the next round already uses the new values.',
    ],
    nota: 'If a city says scheduled rides are not being taken, check the misses and the daily limit before raising notifications per minute.',
  },
};
