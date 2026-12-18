import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026, Richard; idea de Yuswaldo Silva) — todos los países, Moto y
 * Carro. Las guías públicas «Tu conductor de un viaje programado» (pasajero, sección «Para pedir») y
 * «Carreras programadas» (conductor, sección «Repartidores»), en español e inglés. Sin ciudades ni
 * datos reales, y sin nada del equipo interno.
 *
 * Las capturas son las de la app web real (Divoox y Driver) con carreras de ejemplo neutras: las toma
 * el candado visual en la nube (`e2e/visual/candadoVisual.spec.ts`, celular de 375) y
 * `scripts/docs/capturas-programadas.mjs` las convierte a
 * `apps/panel/public/docs/recorrido-programadas-<nombre>-<es|en>.webp`.
 */
export const PROGRAMADAS_PUBLICADA = true;

export const CAPTURAS_PROGRAMADAS = {
  pasajero: ['conductor'],
  conductor: ['oferta', 'lista'],
} as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-programadas-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIAS_PROGRAMADAS: Record<Idioma, { pasajero: Guia; conductor: Guia }> = {
  es: {
    pasajero: {
      id: 'scheduled-ride-driver',
      titulo: 'Tu conductor de un viaje programado',
      resumen:
        'Cuando programas un viaje de Moto o Carro, lo ofrecemos con tiempo a los conductores de tu ciudad. Apenas uno lo toma, ves quién te va a buscar.',
      explicacion: [
        'Programa tu viaje como siempre: elige la recogida, el destino, el día y la hora, y toca «Programar». El precio queda fijo desde ese momento.',
        'Con tiempo, ofrecemos tu viaje a los conductores verificados de tu ciudad con el vehículo que pediste. El primero que lo acepta se queda con él.',
        'En «Mis viajes programados» aparece quién te busca: su foto, su nombre, el vehículo y la placa. Así lo reconoces al llegar.',
        'Si nadie lo había tomado antes, buscamos conductor 30 minutos antes de la hora, como en cualquier viaje programado.',
        'Si tu conductor no puede llegar, te asignamos otro y te avisamos. Tu viaje y tu precio siguen igual.',
        'Puedes cancelar gratis hasta una hora antes. Para hablar con tu conductor, usa el chat o la llamada de la app: tu número nunca se muestra.',
      ],
      capturas: [
        foto(
          'conductor',
          'es',
          'Mis viajes programados con un viaje en Carro: el día y la hora, de dónde a dónde, y debajo Te busca con el nombre del conductor, el vehículo y la placa.',
          'Apenas un conductor toma tu viaje, ves quién te busca.',
        ),
      ],
      preguntas: [
        '¿Cuándo sé quién me va a buscar en un viaje programado?',
        '¿Qué pasa si mi conductor de un viaje programado no puede llegar?',
        '¿Hasta cuándo puedo cancelar gratis un viaje programado?',
      ],
      pasos: [
        'Programa tu viaje de Moto o Carro con el día y la hora.',
        'Abre «Mis viajes programados» en la pantalla de pedir.',
        'Cuando aparezca «Te busca», revisa el nombre, el vehículo y la placa.',
        'El día del viaje, espera a tu conductor en el punto de recogida.',
      ],
      nota: 'Te avisamos al celular cuando un conductor toma tu viaje.',
    },
    conductor: {
      id: 'drive-scheduled-rides',
      titulo: 'Carreras programadas',
      resumen:
        'Los pasajeros de tu ciudad reservan carreras con tiempo. Te llegan como una oferta grande con el día, la hora, de dónde a dónde y el precio fijo. Si la tomas, es tuya.',
      explicacion: [
        'Cuando un pasajero programa una carrera de Moto o Carro, te puede llegar una oferta grande: el día, la hora, de qué sector a qué sector y el precio fijo. Tienes un minuto para revisar tu agenda y decidir.',
        'El primero que acepta se la queda. Si otro conductor la tomó antes, la app te dice «Ya la tomó otro conductor».',
        'Si no la aceptas en ese minuto, no pasa nada: queda en «Carreras programadas», dentro de Cuenta, y la puedes tomar después mientras siga libre.',
        'En «Carreras programadas» ves tu agenda por día, con tus carreras programadas y tus viajes fijos, y debajo las disponibles en tu ciudad.',
        'Al tomarla se aparta la comisión de tu saldo, como en cualquier carrera. Si la sueltas o el pasajero cancela, se te devuelve.',
        'Te la recordamos un día, una hora y 30 minutos antes. Conéctate 30 minutos antes: si a los 15 minutos de la hora no estás conectado, pasa a otro conductor y cuenta como una falta.',
        'Soltarla con tiempo no castiga. Soltarla con poco tiempo cuenta como una falta. La que sueltas o rechazas pasa a otro conductor y ya no vuelve a tu lista. Con varias faltas en un mes pierdes por un tiempo el acceso a las carreras programadas; las demás carreras siguen igual.',
        'Puedes tener unas pocas por día, y nunca dos tan seguidas que no llegues, ni una encima de tus viajes fijos.',
        'El pasajero ve tu foto, tu nombre, tu vehículo y tu placa. Para hablar, usen el chat o la llamada de la app: ningún número se muestra.',
      ],
      capturas: [
        foto(
          'oferta',
          'es',
          'La oferta de una carrera programada en Divoox Driver: Carrera programada, el día y la hora en grande, de qué sector a qué sector, el precio fijo y lo que ganas, con el botón Aceptar.',
          'La oferta grande: día, hora, de dónde a dónde y precio fijo.',
        ),
        foto(
          'lista',
          'es',
          'La pantalla Carreras programadas: Tu agenda con una carrera ya tomada y el botón Soltar, y Disponibles en tu ciudad con una carrera y el botón Tomar esta carrera.',
          'Tu agenda arriba y las disponibles en tu ciudad debajo.',
        ),
      ],
      preguntas: [
        '¿Cómo tomo una carrera programada?',
        '¿Qué pasa si no estoy conectado a la hora de una carrera programada?',
        '¿Puedo soltar una carrera programada?',
        '¿Dónde veo mis carreras programadas?',
      ],
      pasos: [
        'Cuando llegue la oferta de una carrera programada, revisa el día, la hora y el recorrido.',
        'Si estás libre, toca «Aceptar». Si no, déjala pasar.',
        'Para ver las que siguen libres, abre Cuenta y toca «Carreras programadas».',
        'Toca «Tomar esta carrera» y confirma con «Sí, la tomo».',
        'El día de la carrera, conéctate 30 minutos antes.',
      ],
      nota: 'Si ya no puedes ir, suéltala con tiempo desde tu agenda: así no cuenta como falta.',
    },
  },
  en: {
    pasajero: {
      id: 'scheduled-ride-driver',
      titulo: 'Your driver for a scheduled ride',
      resumen:
        'When you schedule a Moto or Car ride, we offer it ahead of time to drivers in your city. As soon as one takes it, you see who is picking you up.',
      explicacion: [
        'Schedule your ride as usual: choose the pickup, the destination, the day and the time, and tap “Schedule.” The price is set from that moment and won’t change.',
        'Ahead of time, we offer your ride to verified drivers in your city with the vehicle you requested. The first one to accept it keeps it.',
        '“My scheduled rides” shows who is picking you up: their photo, name, vehicle and plate. That way you recognize them when they arrive.',
        'If nobody took it earlier, we look for a driver 30 minutes before the time, as with any scheduled ride.',
        'If your driver can’t make it, we assign another one and let you know. Your ride and your price stay the same.',
        'You can cancel for free up to one hour before. To talk to your driver, use the app’s chat or call: your number is never shown.',
      ],
      capturas: [
        foto(
          'conductor',
          'en',
          'My scheduled rides with a Car ride: the day and time, from where to where, and below Your driver with the driver’s name, vehicle and plate.',
          'As soon as a driver takes your ride, you see who is picking you up.',
        ),
      ],
      preguntas: [
        'When do I know who is picking me up for a scheduled ride?',
        'What happens if my scheduled ride driver can’t make it?',
        'Until when can I cancel a scheduled ride for free?',
      ],
      pasos: [
        'Schedule your Moto or Car ride with the day and time.',
        'Open “My scheduled rides” on the request screen.',
        'When “Your driver” appears, check the name, vehicle and plate.',
        'On the day of the ride, wait for your driver at the pickup spot.',
      ],
      nota: 'We notify you on your phone when a driver takes your ride.',
    },
    conductor: {
      id: 'drive-scheduled-rides',
      titulo: 'Scheduled rides',
      resumen:
        'Riders in your city book rides ahead of time. They reach you as a large offer with the day, the time, from where to where and a price that won’t change. If you take it, it’s yours.',
      explicacion: [
        'When a rider schedules a Moto or Car ride, you may get a large offer: the day, the time, from which area to which area and the price, which won’t change. You have one minute to check your schedule and decide.',
        'The first one to accept keeps it. If another driver took it first, the app tells you “Another driver already took it.”',
        'If you don’t accept it within that minute, that’s fine: it stays in “Scheduled rides,” under Account, and you can take it later while it’s still open.',
        '“Scheduled rides” shows your schedule by day, with your scheduled rides and your regular rides, and below it the rides available in your city.',
        'When you take it, the commission is set aside from your balance, as with any ride. If you release it or the rider cancels, it’s returned.',
        'We remind you a day, an hour and 30 minutes before. Go online 30 minutes before: if you are offline 15 minutes before the time, it goes to another driver and counts as a miss.',
        'Releasing it with time to spare is not a miss. Releasing it with little time left counts as a miss. A ride you release or decline goes to another driver and doesn’t come back to your list. With several misses in a month you lose access to scheduled rides for a while; your other rides are not affected.',
        'You can have a few per day, never two so close together that you can’t make it, and never one on top of your regular rides.',
        'The rider sees your photo, name, vehicle and plate. To talk, use the app’s chat or call: no phone number is shown.',
      ],
      capturas: [
        foto(
          'oferta',
          'en',
          'A scheduled ride offer in Divoox Driver: Scheduled ride, the day and time in large type, from which area to which area, the price (it won’t change) and what you earn, with the Accept button.',
          'The large offer: day, time, from where to where and the price, which won’t change.',
        ),
        foto(
          'lista',
          'en',
          'The Scheduled rides screen: Your schedule with a ride already taken and the Release button, and Available in your city with a ride and the Take this ride button.',
          'Your schedule on top and the rides available in your city below.',
        ),
      ],
      preguntas: [
        'How do I take a scheduled ride?',
        'What happens if I’m offline at the time of a scheduled ride?',
        'Can I release a scheduled ride?',
        'Where do I see my scheduled rides?',
      ],
      pasos: [
        'When a scheduled ride offer arrives, check the day, the time and the route.',
        'If you’re free, tap “Accept.” If not, let it go.',
        'To see the ones still open, open Account and tap “Scheduled rides.”',
        'Tap “Take this ride” and confirm with “Yes, I’ll take it.”',
        'On the day of the ride, go online 30 minutes before.',
      ],
      nota: 'If you can no longer go, release it from your schedule with time to spare: that way it doesn’t count as a miss.',
    },
  },
};
