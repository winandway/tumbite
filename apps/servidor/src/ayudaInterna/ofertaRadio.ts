import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-RADIO-OFERTA-PRECIO (17 dic 2026, Richard por Gerencia) — todos los países. «Distancia máxima
 * hasta la recogida» en Configuración. Ayuda INTERNA (no va a Docs públicos). Capturas:
 * scripts/recorrido/capturas-oferta-radio.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `oferta-radio-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const ofertaRadioAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'ride-offer-radius',
    titulo: 'Distancia máxima hasta la recogida',
    resumen:
      'Hasta qué distancia de la recogida se le ofrece un viaje a un conductor. Un viaje corto y barato solo va a conductores cercanos; uno largo puede ir más lejos. Se cambia aquí, sin publicar nada.',
    explicacion: [
      'Dónde está: Configuración, tarjeta «Distancia máxima hasta la recogida», justo debajo de los segundos para aceptar un viaje.',
      'Por qué existe: antes un viaje se ofrecía hasta a 15 km, fuera corto o largo. El 17 de diciembre un viaje de Moto de Valencia que le dejaba 1,58 al conductor se ofreció a doce conductores, los últimos a más de 11 km; nadie lo tomó. En Guayana, un viaje corto de Unare al centro de Puerto Ordaz les llegaba a conductores en San Félix. Subir tan lejos por tan poco no le conviene a nadie.',
      'Cómo funciona: cada servicio tiene cuatro números. «Empieza en» es la distancia de la primera búsqueda. «Por minuto» es cuánto crece la búsqueda cada minuto que el viaje sigue sin conductor. «Por km de viaje» pone el tope del viaje según su largo, que es de donde sale su precio: cuántos kilómetros de recogida se aceptan por cada kilómetro de viaje. «Nunca más de» es el tope más alto, por largo que sea el viaje.',
      'Un ejemplo con lo de fábrica de Moto: un viaje de 2 km nunca se ofrece a más de 3 km. Un viaje de 12 km empieza en 3 km, a los 30 segundos busca hasta 6 km y antes del minuto llega a 7 km, que es el techo de Moto.',
      'Si nadie dentro del tope lo toma, el viaje no se le ofrece a nadie más lejos. Al minuto el pasajero ve que todavía no hay conductores cerca. A los diez minutos el viaje se cierra, le llega un aviso de que no había conductores cerca y no se le cobra nada. Camila tampoco llama a conductores desconectados que estén más lejos que el tope.',
      'Distancias propias: si una ciudad o un país necesita otros números, se agrega una fila para un servicio en todos los países, o para un servicio en un solo país. Manda la del país; si no hay, la del servicio; si no, lo de fábrica.',
      'Para quitar una fila, abre los tres puntos de esa fila y elige «Quitar estas distancias propias». Después toca «Guardar».',
      'Cuándo vale: en la siguiente oferta. No hace falta actualizar ninguna app.',
      'Quién lo cambia: quien tiene permiso de configuración. Cada cambio queda en la auditoría con quién lo hizo, cuándo, y el antes y el después; la tarjeta muestra el último.',
      'Cómo saber si sirvió: mira, una semana antes y una semana después, cuántos viajes se quedaron sin conductor y cuántos kilómetros recorrió el conductor hasta la recogida. Si en un pueblo con pocos conductores suben los viajes sin conductor, sube «Empieza en» solo para ese país.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta «Distancia máxima hasta la recogida» de Configuración con lo de fábrica de cada servicio y ninguna distancia propia.',
        'Lo de fábrica: cada servicio con su inicio, su crecimiento por minuto y su tope.',
      ),
      cap(
        'ajuste',
        'es',
        'La misma tarjeta con una fila propia para Moto en un país, el mensaje verde de guardado y la línea del último cambio con quién lo hizo.',
        'Una distancia propia guardada: vale en la siguiente oferta.',
      ),
    ],
    preguntas: [
      '¿Hasta qué distancia se le ofrece un viaje a un conductor?',
      '¿Por qué un viaje corto no le llega a un conductor lejos?',
      '¿Cómo cambio la distancia de búsqueda de la moto en un país?',
    ],
    pasos: [
      'Abre Configuración y baja a «Distancia máxima hasta la recogida».',
      'Mira lo de fábrica de cada servicio.',
      'Si un servicio o un país necesita otros números, toca «Agregar distancias propias» y elige el servicio, el país y los cuatro números.',
      'Toca «Guardar» y espera el mensaje verde: la siguiente oferta ya usa lo nuevo.',
    ],
    nota: 'Cambia los números de a poco y mide una semana antes de volver a moverlos.',
  },
  en: {
    id: 'ride-offer-radius',
    titulo: 'Maximum distance to pickup',
    resumen:
      'How far from the pickup a ride is offered to a driver. A short, low-fare ride only goes to nearby drivers; a long one can go farther. You change it here, with no release.',
    explicacion: [
      'Where it is: Settings, the “Maximum distance to pickup” card, right below the seconds to accept a ride.',
      'Why it exists: before, a ride was offered up to 15 km away, short or long. On December 17 a short Moto ride that paid the driver 1.58 was offered to twelve drivers, the last ones more than 11 km away; nobody took it. Driving that far for so little makes sense for no one.',
      'How it works: each service has four numbers. “Starts at” is the distance of the first search. “Per minute” is how much the search grows every minute the ride is still without a driver. “Per ride km” sets the ride’s limit by its length, which is what its fare comes from: how many pickup kilometers are allowed for each kilometer of ride. “Never over” is the highest limit, however long the ride is.',
      'An example with the Moto defaults: a 2 km ride is never offered farther than 3 km. A 12 km ride starts at 3 km, after 30 seconds it searches up to 6 km and before the minute is up it reaches 7 km, the Moto ceiling.',
      'If no one within the limit takes it, the ride is not offered to anyone farther away. After one minute the rider sees that there are no drivers nearby yet. After ten minutes the ride closes, the rider gets a notice that there were no drivers nearby, and nothing is charged. Camila does not call offline drivers farther than the limit either.',
      'Custom distances: if a city or a country needs other numbers, add a row for one service in every country, or for one service in one country. The country one wins; if there is none, the service one; otherwise, the defaults.',
      'To remove a row, open the three dots on that row and choose “Remove these custom distances.” Then click “Save.”',
      'When it applies: on the next offer. No app needs an update.',
      'Who can change it: people with settings permission. Every change is kept in the audit log with who made it, when, and the before and after; the card shows the latest one.',
      'How to know if it worked: compare, one week before and one week after, how many rides ended without a driver and how many kilometers drivers traveled to the pickup. If rides without a driver go up in a town with few drivers, raise “Starts at” for that country only.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The “Maximum distance to pickup” card in Settings with the defaults for each service and no custom distances.',
        'Defaults: each service with its start, its growth per minute and its limit.',
      ),
      cap(
        'ajuste',
        'en',
        'The same card with a custom row for Moto in one country, the green saved message and the last-change line with who made it.',
        'A saved custom distance: it applies on the next offer.',
      ),
    ],
    preguntas: [
      'How far is a ride offered to a driver?',
      'Why doesn’t a short ride reach a driver who is far away?',
      'How do I change the Moto search distance in one country?',
    ],
    pasos: [
      'Open Settings and scroll to “Maximum distance to pickup.”',
      'Check the defaults for each service.',
      'If a service or a country needs other numbers, click “Add custom distances” and choose the service, the country and the four numbers.',
      'Click “Save” and wait for the green message: the next offer already uses the new numbers.',
    ],
    nota: 'Change the numbers a little at a time and measure for a week before moving them again.',
  },
};
