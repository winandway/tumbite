import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-OPERACION-CIUDAD (6 dic 2026, Richard vía Gerencia, apertura de Guayana) — todos los países.
 * Cómo leer «Operación de ciudad»: la flota de una ciudad ahora, quién NO recibe avisos y cómo se
 * arregla, y cómo llamar o escribir a un conductor. Solo ayuda interna: nunca va a las Docs públicas.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `operacion-ciudad-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const operacionCiudad: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'city-operations',
    titulo: 'Operación de ciudad: la flota de una ciudad ahora',
    resumen:
      'Operación → «Operación de ciudad» muestra una ciudad en este momento: cuántos conductores están conectados de verdad (carros y motos aparte), cuántos libres y en viaje, quién no puede recibir avisos y los pedidos de hoy. Debajo, cada conductor con su estado y los botones Llamar y WhatsApp.',
    explicacion: [
      'Arriba eliges la ciudad. La pantalla recuerda la última que elegiste y se actualiza sola cada 30 segundos mientras la tienes a la vista. Mirarla no cambia nada.',
      '«Conectados ahora» cuenta a quien tiene la app en línea Y mandó su ubicación en los últimos 5 minutos. Debajo dice cuántos son carros y cuántos motos. «Libres» esperan un viaje; «En viaje» llevan a alguien ahora.',
      '«Sin señal» son conductores que la app marca como conectados pero que no mandan ubicación hace más de 5 minutos: cerraron la app sin desconectarse o el celular la apagó. No reciben viajes. A los 10 minutos sin ubicación les llega el aviso «Abre Divoox Driver» (como mucho uno por hora); siguen conectados y vuelven a recibir viajes solos en cuanto llega su ubicación. Solo tras 2 horas sin ninguna ubicación el sistema los pasa a «Desconectados» y les avisa «Te desconectamos». Queda en «Cuentas trabadas» → «Conexiones y desconexiones de las últimas 72 horas». Se arregla pidiéndoles que abran la app; si arriba del teléfono no aparece el aviso fijo de Divoox Driver, que toquen «Desconectarme» y luego «Conectarme» (eso vuelve a encender el envío de la ubicación).',
      '«Pedidos de hoy» cuenta desde la medianoche de esa ciudad: los pedidos, los que tomó un conductor, los completados y los que se quedaron sin conductor (con los cancelados y los que están buscando ahora).',
      'El aviso de arriba dice cuántos conductores NO pueden recibir avisos. A ellos no les llegan las campañas ni los avisos de viajes. Se arregla así: que abran la app Divoox Driver y toquen «Permitir» cuando pida las notificaciones; si antes dijeron que no, que entren a los ajustes del celular, busquen Divoox Driver y enciendan las notificaciones. Con «Ver solo a quién no le llegan» la lista queda solo con ellos, para llamarlos uno por uno.',
      'La línea de la última campaña dice a cuántos les llegó y en cuántos falló. Sale del recibo de entrega del servicio de avisos, que llega unos 15 minutos después de mandar la campaña. En la lista, cada conductor dice «Le llegó», «Falló» (con el motivo), «Esperando recibo» o «No le llegó» (no tenía avisos activos).',
      'El mapa muestra a los conectados (el símbolo de Divoox) y dónde se pidió cada carrera de hoy: verde si se atendió, ámbar si está buscando conductor, rojo oscuro si se quedó sin conductor y gris si se canceló. Donde hay muchos rojos falta gente: ahí conviene llamar a los conductores. Tocar una marca dice cuántos pedidos hay en ese punto. Solo lo ve quien tiene el permiso de ubicación en vivo.',
      'En cada conductor, «Llamar» abre la llamada y «WhatsApp» abre el chat con su número. El número completo se pide al tocar y esa vista queda registrada. Solo aparecen los botones si tu acceso incluye los datos personales.',
    ],
    capturas: [
      cap(
        'resumen',
        'es',
        'Operación de ciudad con la ciudad elegida: conectados ahora con carros y motos, libres, en viaje, sin señal, desconectados y los pedidos de hoy.',
        'Los números grandes de la ciudad, al momento.',
      ),
      cap(
        'avisos',
        'es',
        'El aviso de los conductores que no pueden recibir avisos con cómo se arregla, el de los que están sin señal y la línea de la última campaña.',
        'Quién no recibe avisos y cómo se arregla.',
      ),
      cap(
        'lista',
        'es',
        'La lista de conductores con su vehículo, su estado, si puede trabajar, sus avisos, la última campaña y los botones Llamar y WhatsApp.',
        'Cada conductor, con Llamar y WhatsApp.',
      ),
    ],
    preguntas: [
      '¿Cuántos conductores hay conectados ahora en una ciudad?',
      '¿Por qué a un conductor no le llegan los avisos y cómo se arregla?',
      '¿Cómo sé si la campaña les llegó a los conductores?',
    ],
    pasos: [
      'Abre Operación → «Operación de ciudad».',
      'Elige la ciudad arriba.',
      'Mira los conectados, los que están sin señal y los pedidos de hoy.',
      'Toca «Ver solo a quién no le llegan» y llama o escribe a cada uno para que abra la app y acepte las notificaciones.',
    ],
    nota: 'Si hay pocos conectados, llama al Gerente de Zona de esa ciudad.',
  },
  en: {
    id: 'city-operations',
    titulo: 'City operations: one city’s fleet right now',
    resumen:
      'Operations → “City operations” shows one city right now: how many drivers are really online (cars and motorcycles apart), how many are available or on a ride, who can’t get notifications, and today’s requests. Below, every driver with their status and the Call and WhatsApp buttons.',
    explicacion: [
      'Choose the city at the top. The screen remembers the last one you chose and refreshes every 30 seconds while you are looking at it. Looking at it changes nothing.',
      '“Online now” counts drivers whose app is online AND who sent their location in the last 5 minutes. Below it, how many are cars and how many are motorcycles. “Available” are waiting for a ride; “On a ride” are carrying someone now.',
      '“No signal” are drivers the app marks online who haven’t sent a location for over 5 minutes: they closed the app without going offline, or the phone shut it down. They don’t get rides. After 10 minutes without a location they get an “Open Divoox Driver” message (at most one per hour); they stay online and get rides again on their own as soon as their location arrives. Only after 2 hours with no location at all does the system move them to “Offline” and send “You’re offline.” It shows up in “Stuck accounts” → “Connections and disconnections in the last 72 hours.” The fix is to ask them to open the app; if the Divoox Driver notification isn’t showing at the top of the phone, they should tap “Go offline” and go back online (that turns location sending back on).',
      '“Today’s requests” counts from midnight in that city: requests, those a driver took, those completed and those that found no driver (with canceled ones and those searching right now).',
      'The notice at the top says how many drivers CAN’T get notifications. Campaigns and ride alerts don’t reach them. The fix: they open the Divoox Driver app and tap “Allow” when it asks for notifications; if they said no before, they go to the phone’s settings, find Divoox Driver and turn notifications on. “Show only who isn’t reached” leaves just them in the list, so you can call them one by one.',
      'The latest-campaign line says how many it reached and how many it failed for. It comes from the notification service’s delivery receipt, about 15 minutes after the campaign goes out. In the list, each driver shows “Delivered,” “Failed” (with the reason), “Awaiting receipt” or “Not reached” (notifications were off).',
      'The map shows online drivers (the Divoox symbol) and where each of today’s rides was requested: green if it was served, amber if it’s looking for a driver, dark red if it got no driver, and gray if it was canceled. Many red dots mean drivers are missing there: that’s where to call drivers. Tap a mark to see how many requests it holds. Only people with the live-location permission see it.',
      'For each driver, “Call” starts the call and “WhatsApp” opens the chat with their number. The full number is fetched when you tap, and that view is logged. The buttons only show if your access includes personal data.',
    ],
    capturas: [
      cap(
        'resumen',
        'en',
        'City operations with a city chosen: online now with cars and motorcycles, available, on a ride, no signal, offline and today’s requests.',
        'The city’s big numbers, right now.',
      ),
      cap(
        'avisos',
        'en',
        'The notice of drivers who can’t get notifications with how to fix it, the one for drivers with no signal and the latest-campaign line.',
        'Who isn’t reached and how to fix it.',
      ),
      cap(
        'lista',
        'en',
        'The driver list with vehicle, status, whether they can drive, notifications, latest campaign and the Call and WhatsApp buttons.',
        'Every driver, with Call and WhatsApp.',
      ),
    ],
    preguntas: [
      'How many drivers are online in a city right now?',
      'Why doesn’t a driver get notifications, and how do I fix it?',
      'How do I know if the campaign reached the drivers?',
    ],
    pasos: [
      'Open Operations → “City operations.”',
      'Choose the city at the top.',
      'Check who is online, who has no signal and today’s requests.',
      'Tap “Show only who isn’t reached” and call or message each one so they open the app and allow notifications.',
    ],
    nota: 'If few drivers are online, call that city’s Zone Manager.',
  },
};
