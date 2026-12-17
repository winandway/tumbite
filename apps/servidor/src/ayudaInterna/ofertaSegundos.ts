import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-OFERTA-SEGUNDOS-PANEL (16 dic 2026, Richard por Gerencia) — todos los países. «Segundos para
 * aceptar un viaje» en Configuración. Ayuda INTERNA (no va a Docs públicos). Capturas:
 * scripts/recorrido/capturas-oferta-segundos.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `oferta-segundos-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const ofertaSegundosAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'ride-offer-seconds',
    titulo: 'Segundos para aceptar un viaje',
    resumen:
      'Cuánto tiempo tiene el conductor para aceptar un viaje o un envío antes de que pase al siguiente conductor. De fábrica son 35 segundos y se cambia aquí, sin publicar nada.',
    explicacion: [
      'Dónde está: Configuración, tarjeta «Segundos para aceptar un viaje».',
      'El tiempo general vale para todos los viajes y envíos de todos los países: Moto, Carro, Envíos, Carga, Motocarga y Motocarro. Va de 15 a 60 segundos. De fábrica son 35.',
      'Tiempos propios: si un servicio necesita otro tiempo, se agrega uno propio para ese servicio en todos los países, o para ese servicio en un solo país. Manda el del país; si no hay, el del servicio; si no, el general.',
      'Para quitar un tiempo propio, abre los tres puntos de su fila y elige «Quitar este tiempo propio». Después toca «Guardar».',
      'Cuándo vale: en la siguiente oferta, en segundos. Una oferta que ya está en la pantalla de un conductor termina con el tiempo que tenía. Driver muestra la cuenta atrás con los segundos que manda el servidor, así que no hace falta actualizar la app.',
      'La Comida va aparte, con 45 segundos, y no cambia aquí.',
      'Quién lo cambia: quien tiene permiso de configuración. Cada cambio queda en la auditoría con quién lo hizo, cuándo, y el antes y el después; la tarjeta muestra el último.',
      'Cómo saber si sirvió: compara, una semana antes y una semana después del cambio, qué parte de las ofertas se aceptó y cuánto tardaron en aceptarse. Gerencia tiene la consulta.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta «Segundos para aceptar un viaje» de Configuración con el tiempo general en 35 segundos, el rango de 15 a 60 y ningún tiempo propio.',
        'De fábrica: 35 segundos para todos los viajes y envíos.',
      ),
      cap(
        'ajuste',
        'es',
        'La misma tarjeta con un tiempo propio para un servicio en un país, el mensaje verde de guardado y la línea del último cambio con quién lo hizo.',
        'Un tiempo propio guardado: vale en la siguiente oferta.',
      ),
    ],
    preguntas: [
      '¿Cuántos segundos tiene el conductor para aceptar un viaje?',
      '¿Cómo cambio el tiempo para aceptar un viaje?',
      '¿Puedo poner otro tiempo para la moto en un país?',
    ],
    pasos: [
      'Abre Configuración y baja a «Segundos para aceptar un viaje».',
      'Escribe el tiempo general, de 15 a 60 segundos.',
      'Si un servicio necesita otro tiempo, toca «Agregar un tiempo propio» y elige el servicio, el país y los segundos.',
      'Toca «Guardar» y espera el mensaje verde: la siguiente oferta ya dura lo nuevo.',
    ],
    nota: 'Cambia el tiempo de a poco y mide una semana antes de volver a moverlo.',
  },
  en: {
    id: 'ride-offer-seconds',
    titulo: 'Seconds to accept a ride',
    resumen:
      'How long a driver has to accept a ride or a delivery before it moves on to the next driver. The default is 35 seconds, and you change it here, with no release.',
    explicacion: [
      'Where it is: Settings, the “Seconds to accept a ride” card.',
      'The general time applies to every ride and delivery in every country: Moto, Car, Deliveries, Cargo, Cargo trike and Covered trike. It goes from 15 to 60 seconds. The default is 35.',
      'Custom times: if a service needs a different time, add a custom one for that service in every country, or for that service in one country. The country one wins; if there is none, the service one; otherwise, the general one.',
      'To remove a custom time, open the three dots on its row and choose “Remove this custom time.” Then click “Save.”',
      'When it applies: on the next offer, within seconds. An offer already on a driver’s screen ends with the time it had. Driver shows the countdown with the seconds the server sends, so the app does not need an update.',
      'Food has its own 45 seconds and does not change here.',
      'Who can change it: people with settings permission. Every change is kept in the audit log with who made it, when, and the before and after; the card shows the latest one.',
      'How to know if it worked: compare, one week before and one week after the change, what share of offers was accepted and how long acceptance took. Management has the query.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The “Seconds to accept a ride” card in Settings with the general time at 35 seconds, the 15 to 60 range and no custom times.',
        'Default: 35 seconds for every ride and delivery.',
      ),
      cap(
        'ajuste',
        'en',
        'The same card with a custom time for one service in one country, the green saved message and the last-change line with who made it.',
        'A saved custom time: it applies on the next offer.',
      ),
    ],
    preguntas: [
      'How many seconds does a driver have to accept a ride?',
      'How do I change the time to accept a ride?',
      'Can I set a different time for Moto in one country?',
    ],
    pasos: [
      'Open Settings and scroll to “Seconds to accept a ride.”',
      'Type the general time, from 15 to 60 seconds.',
      'If a service needs a different time, click “Add a custom time” and choose the service, the country and the seconds.',
      'Click “Save” and wait for the green message: the next offer already lasts the new time.',
    ],
    nota: 'Change the time a little at a time and measure for a week before moving it again.',
  },
};
