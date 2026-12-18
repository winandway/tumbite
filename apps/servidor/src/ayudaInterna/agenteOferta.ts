import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-AGENTE-OFERTA (17 dic 2026, Richard por Gerencia) — todos los países. «Agente de oferta» en
 * Configuración. Ayuda INTERNA (no va a Docs públicos). Captura: scripts/recorrido/capturas-agente-oferta.mjs.
 */
const cap = (idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `agente-oferta-config-${idioma}.webp`,
  alt,
  pie,
});

export const agenteOfertaAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'agente-oferta',
    titulo: 'Avisos de oferta: avisar a los conductores cuando faltan',
    resumen:
      'Cuando hay demanda real (hay viajes que llevan unos 45 segundos buscando y hay más viajes esperando que conductores conectados cerca), el sistema avisa a los conductores desconectados de ese servicio y esa ciudad para que se conecten, con el número real de viajes. Sin demanda real no manda nada. Se enciende por país y por ciudad, sin compilar, y tiene topes para no molestar.',
    explicacion: [
      'Dónde está: Configuración → «Avisos de oferta». Trae un interruptor general, los países, cada ciudad y cuatro topes. Todo se guarda al instante y se aplica en la siguiente vuelta del reloj, que es cada minuto.',
      'Cuándo actúa: viajes de Moto, Carro o Envíos llevan 45 segundos buscando y no hay ningún conductor conectado cerca de la recogida; o ya hubo ofertas, todas vencieron sin respuesta (90 segundos) y no queda ninguna abierta. No toca el reparto: el radio, las rondas, el timbre y el bono siguen exactamente igual.',
      'La regla de la verdad (Richard): solo se avisa cuando hay demanda REAL en esa ciudad y ese servicio. Se cuentan los viajes que están buscando de verdad ahora (no cancelados, no atendidos, de menos de 20 minutos). Hace falta que sean al menos el mínimo de «Viajes esperando para avisar» (de fábrica 1: un pasajero esperando sin ningún conductor conectado cerca ya es demanda real) Y más que los conductores conectados cerca: si los conectados alcanzan, no se molesta a nadie. Si subes el mínimo a 2, un solo viaje suelto no manda ningún aviso, ni a conductores ni al Gerente. Si se cancela o se atiende y la demanda baja del mínimo, no sale la siguiente tanda ni el SMS.',
      'Qué dice: el aviso trae el número real, «Hay 3 viajes de Carro esperando en tu ciudad ahora», en singular si es uno. Nunca «hay muchas carreras». Cada aviso guarda las cifras que lo justificaron (viajes esperando, conductores conectados cerca, el mínimo calculado, cuántos segundos llevaba buscando el viaje y el título que se mandó) para poder revisarlo después.',
      'A quién avisa: solo a conductores aprobados en ESE servicio y en esa ciudad que están desconectados, del más cercano al más lejos según su última ubicación, hasta 12 km. Seis por tanda, una tanda cada 45 segundos, y un máximo por viaje. Quien trabaja habitualmente a esa hora va primero a igual distancia.',
      'Primero la notificación de la app. Si a los 2 minutos nadie se conectó, un SMS o un WhatsApp a pocos (los tres más cercanos), solo a quien dio su consentimiento para recibir SMS y dentro del tope diario de gasto de siempre. Hay además un tope de SMS y WhatsApp por ciudad al día.',
      'Para no molestar: cada conductor recibe como mucho tres avisos al día y no dos seguidos con menos de dos horas de diferencia (se pueden cambiar abajo). Nunca entre las 10 de la noche y las 6 de la mañana, salvo a quien trabaja a esa hora. Quien apagó «Avisos de mucha demanda» en su perfil de Driver no recibe nada. No se avisa a cuentas de prueba ni internas, ni a quien no podría tomar el viaje (su vehículo aprobado o su saldo para la comisión).',
      'Convive con el aviso de Camila «hay un cliente esperando cerca»: quien ya recibió uno de los dos no recibe el otro enseguida.',
      'El Gerente de Zona: en su panel ve «Conductores y viajes en tu ciudad» con los viajes esperando, los avisos de las últimas 24 horas y cuántos conductores se conectaron después. Además recibe una notificación («Hay 2 viajes de Carro esperando en Puerto Ordaz») como mucho una vez cada 15 minutos.',
      'Resumen diario: una vez al día, por ciudad, el sistema deja escrito en qué horas hubo viajes sin conductores. Lo ve el Gerente en esa misma tarjeta.',
      'Cómo se mide: cada aviso queda guardado con a quién se mandó, por qué canal y si esa persona se conectó después. El resumen de 7 días de la tarjeta dice cuántos avisos salieron y cuántos se conectaron. Si un conductor se conecta por un aviso, queda anotado.',
      'Qué NO usa: ninguna inteligencia artificial para redactar (los textos son fijos y cortos) y ningún aviso dice «asistente virtual». Nada de esto toca los viajes, los cobros ni los bonos.',
      'Quién puede cambiarlo: quien tiene permiso de Configuración; cada cambio queda en la auditoría. Para apagarlo todo basta el interruptor «Encendido»; para una sola ciudad, su casilla; para todo un país, la casilla del país.',
    ],
    capturas: [
      cap(
        'es',
        'La tarjeta «Avisos de oferta» en Configuración con el interruptor general, los países, las ciudades, los cuatro topes (el mínimo de viajes esperando y los de no molestar) y el resumen de los últimos siete días.',
        'Los avisos de oferta en Configuración: interruptores por país y por ciudad, topes y resumen.',
      ),
    ],
    preguntas: [
      '¿Cómo enciendo o apago los avisos a conductores desconectados en una ciudad?',
      '¿Por qué un conductor recibió un aviso de viajes cerca?',
      '¿Cuántos avisos puede recibir un conductor al día?',
      '¿Cómo sé si los avisos funcionan?',
    ],
    pasos: [
      'Abre Configuración y busca «Avisos de oferta».',
      'Deja «Encendido» y marca el país o la ciudad donde quieres que avise (Venezuela viene encendida).',
      'Ajusta los topes si hace falta: viajes esperando para avisar (el mínimo), avisos por persona al día, minutos entre avisos y SMS/WhatsApp por ciudad al día.',
      'Revisa el resumen de 7 días: avisos enviados y cuántos conductores se conectaron después. Si sale un aviso que te parece injustificado, mira sus cifras guardadas.',
      'Si algo molesta, apaga la ciudad o el interruptor general: se aplica en un minuto, sin compilar.',
    ],
    nota: 'No cambia el reparto de viajes: solo avisa a los desconectados para que haya más conductores cuando hacen falta.',
  },
  en: {
    id: 'agente-oferta',
    titulo: 'Supply alerts: alerting drivers when there aren’t enough',
    resumen:
      'When demand is real (rides have been searching for about 45 seconds and more rides are waiting than drivers online nearby), the system alerts the offline drivers of that service and city so they go online, with the real number of rides. Without real demand it sends nothing. It turns on per country and per city, without a build, and has limits so it doesn’t bother anyone.',
    explicacion: [
      'Where it is: Settings → “Supply alerts.” It has a main switch, the countries, each city and four limits. Everything saves instantly and applies on the next clock round, which runs every minute.',
      'When it acts: Moto, Car or Deliveries rides have been searching for 45 seconds and no driver is online near the pickup; or offers already went out, all expired unanswered (90 seconds) and none is left open. It does not touch dispatch: the radius, the rounds, the ring and the bonus stay exactly the same.',
      'The truth rule (Richard): alerts go out only when there is REAL demand in that city and service. It counts rides that are really searching right now (not canceled, not served, under 20 minutes old). There must be at least the “Rides waiting before alerting” minimum (1 by default: a rider waiting with no driver online nearby is already real demand) AND more rides than drivers online nearby: if the online drivers are enough, nobody is bothered. If you raise the minimum to 2, a single stray ride sends no alert, neither to drivers nor to the manager. If one is canceled or served and demand falls below the minimum, the next wave and the SMS don’t go out.',
      'What it says: the alert carries the real number, “3 Car rides are waiting in your city right now,” singular if it is one. Never “many rides.” Every alert saves the figures that justified it (rides waiting, drivers online nearby, the calculated minimum, how many seconds that ride had been searching and the title that was sent) so it can be reviewed later.',
      'Who it alerts: only drivers approved for THAT service in that city who are offline, from nearest to farthest by their last location, up to 12 km. Six per wave, one wave every 45 seconds, with a cap per ride. Someone who usually works at that hour goes first at equal distance.',
      'App notification first. If nobody is online after 2 minutes, an SMS or a WhatsApp to a few (the three nearest), only to people who consented to receive SMS and within the usual daily spending cap. There is also an SMS and WhatsApp cap per city per day.',
      'So it doesn’t bother anyone: each driver gets at most three alerts a day and never two less than two hours apart (both can be changed below). Never between 10 pm and 6 am, except to people who work at that hour. Anyone who turned off “High-demand alerts” in their Driver profile gets nothing. Test accounts and internal accounts are skipped, and so is anyone who couldn’t take the ride (their approved vehicle or their balance for the commission).',
      'It coexists with Camila’s “a rider is waiting nearby” alert: someone who just got one of the two doesn’t get the other right away.',
      'The Zone Manager: in their panel they see “Drivers and rides in your city” with the waiting rides, the alerts of the last 24 hours and how many drivers went online afterwards. They also get a notification (“2 Car requests are waiting in Detroit”) at most once every 15 minutes.',
      'Daily summary: once a day, per city, the system writes down which hours had rides without drivers. The manager sees it on that same card.',
      'How it is measured: every alert is saved with who it went to, by which channel and whether that person went online afterwards. The card’s 7-day summary says how many alerts went out and how many went online. If a driver goes online because of an alert, it is recorded.',
      'What it does NOT use: no artificial intelligence to write the messages (the texts are fixed and short) and no alert says “virtual assistant.” None of this touches rides, charges or bonuses.',
      'Who can change it: people with Settings permission; every change is kept in the audit log. To turn it all off, use the “On” switch; for one city, its checkbox; for a whole country, the country’s checkbox.',
    ],
    capturas: [
      cap(
        'en',
        'The “Supply alerts” card in Settings with the main switch, the countries, the cities, the four limits (the minimum of waiting rides and the ones that keep it from bothering anyone) and the last seven days summary.',
        'The supply alerts in Settings: switches per country and per city, limits and summary.',
      ),
    ],
    preguntas: [
      'How do I turn alerts to offline drivers on or off in a city?',
      'Why did a driver get a “rides nearby” alert?',
      'How many alerts can a driver get per day?',
      'How do I know the alerts work?',
    ],
    pasos: [
      'Open Settings and find “Supply alerts.”',
      'Leave “On” checked and check the country or city where you want it to alert (Venezuela comes on).',
      'Adjust the limits if needed: rides waiting before alerting (the minimum), alerts per person per day, minutes between alerts and SMS/WhatsApp per city per day.',
      'Check the 7-day summary: alerts sent and how many drivers went online afterwards. If an alert looks unjustified, check its saved figures.',
      'If anything bothers people, turn off the city or the main switch: it applies within a minute, without a build.',
    ],
    nota: 'It doesn’t change ride dispatch: it only alerts offline drivers so there are more drivers when they are needed.',
  },
};
