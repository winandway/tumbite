import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia: «si yo no sé, menos van a saber los gerentes
 * de zona») — todos los países. Guía para novatos: qué hacer cuando alguien toca el botón de pánico,
 * paso a paso, en el superadmin (Viajes) y en la pestaña «Pánico» del Gerente de Zona.
 *
 * Capturas en la carpeta privada, tomadas con `scripts/docs/capturas-panico-caso.mjs` sobre las
 * pantallas reales con datos neutros.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `panico-caso-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const panicoCasoAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'panic-case-step-by-step',
    titulo: 'Un pánico: qué hacer, paso a paso',
    resumen:
      'Cuando alguien toca el botón de pánico en un viaje, Divoox le pregunta al instante «¿Estás bien?». Tú ves su respuesta en una tarjeta con un color, llamas o le escribes por el canal oficial con preguntas listas, y cierras eligiendo qué pasó.',
    explicacion: [
      'Qué pasa solo: la app marca a emergencias primero y, al volver, le muestra a la persona «Recibimos tu alerta. ¿Estás bien?» con dos botones: «Fue sin querer, estoy bien» y «Necesito ayuda». Lo mismo en Driver y en el enlace del viaje compartido.',
      'Los colores: ámbar mientras esperamos su respuesta; verde si dijo que fue sin querer; rojo «LLAMAR YA» si pidió ayuda o si en 2 minutos no contestó. Cuando sube a rojo, el equipo recibe un SMS «Llamar ya» y la alarma del panel vuelve a sonar aunque la hayas silenciado. Si no contestó, también le llega la pregunta por su canal (la app, WhatsApp o SMS).',
      '«Fue sin querer» no cierra el caso: lo deja en verde para que una persona lo cierre con un toque. Así nada se pierde.',
      'Si la misma persona toca el botón varias veces en el mismo viaje en 5 minutos, es UN solo caso que dice «Tocó 2 veces». Si tocan el pasajero y el conductor, son dos casos.',
      'Dónde lo ves: el superadmin, en Viajes, arriba. El Gerente de Zona, en la pestaña «Pánico» de su panel, solo con los viajes de su ciudad, si le encienden «Atender los pánicos de su ciudad» en Permisos de gerentes (y él puede pasárselo a su equipo).',
      'El chat sale por el canal oficial de Divoox: la persona nunca ve tu número personal.',
      'Las alertas al equipo de la ciudad: a cada persona con «Atender los pánicos de su ciudad» que encendió ella misma «Recibir alertas de pánico de mi zona» en su panel le llega cada pánico nuevo por WhatsApp, SMS y correo, con el nombre, si es pasajero o conductor, la hora y el enlace al caso. Nadie las recibe sin activarlas él mismo. Mientras nadie de la ciudad las tenga activas, el Gerente de Zona lo ve al entrar a su panel. El equipo central de Divoox las recibe siempre.',
      'En cada caso, «A quién se avisó» dice a quién le llegó la alerta, por qué canal y si salió, le llegó o la leyó.',
      'Las emergencias de conductores: cuando un conductor o repartidor toca «emergencia» en Driver, aunque no tenga un viaje, sale debajo, en «Emergencias de conductores», con la misma tarjeta. Nace en rojo «LLAMAR YA», porque a él la app no le pregunta antes si está bien. Se llama, se le escribe y se cierra igual. La atiende quien ya atiende las de los pasajeros: el equipo y, si es de su ciudad, el Gerente de Zona.',
      'El aviso al celular se repite tres veces (a los 2, 4 y 6 minutos) y ahí para. El caso NO se pierde: sigue en la pantalla hasta que alguien lo cierra, y la alarma del panel suena durante el primer día.',
      'La sirena: suena en cada computadora que tenga el panel abierto. «Silenciar» la calla solo en la tuya y el caso sigue abierto con su franja roja; vuelve a sonar si llega otro, si la persona toca el botón otra vez o si un caso sube a rojo. Cerrar el caso la calla en todas, en menos de un minuto.',
      'En ámbar, «Quedó sin cerrar: confirma cómo está»: es de hoy pero de antes de que el panel las siguiera, o lleva más de un día abierta. Llama y ciérrala.',
      '«Anteriores sin cerrar»: emergencias de conductores de hace días que nadie cerró. No están pasando ahora; mira su fecha, habla con el conductor si hace falta y ciérralas a mano. No suenan ni avisan a nadie. En «Ver las emergencias de conductores ya cerradas» queda quién cerró cada una, cuándo y qué pasó.',
      'La hora de cada ubicación: debajo del mapa dice de hace cuánto es cada punto. «El conductor ahora» sale solo si la posición tiene menos de 3 minutos; si es más vieja dice «Última ubicación del conductor», y si no se sabe la hora, «hora desconocida». No mandes ayuda a un punto viejo sin preguntar dónde está.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'La pestaña Pánico con la guía de cuatro pasos arriba y los casos de la ciudad debajo.',
        'Arriba, los pasos; debajo, cada pánico como un caso.',
      ),
      cap(
        'rojo',
        'es',
        'Un caso en rojo «LLAMAR YA, no contestó en 2 minutos», tocó 2 veces, con los botones de llamar y el chat abierto.',
        'Rojo: llama ya. El chat ya le preguntó si está bien.',
      ),
      cap(
        'verde',
        'es',
        'Un caso en verde «Dijo que fue sin querer» con el cierre «Fue sin querer» ya elegido.',
        'Verde: confírmalo y ciérralo con un toque.',
      ),
      cap(
        'cierre',
        'es',
        'El cierre con la lista de opciones y «Otro (escribir)» elegido, que pide la nota.',
        'Elige qué pasó. Solo «Otro» pide escribir.',
      ),
    ],
    preguntas: [
      '¿Qué hago cuando alguien toca el botón de pánico?',
      '¿Qué significa el rojo «Llamar ya»?',
      '¿Cómo le escribo a la persona del pánico?',
      '¿Cómo cierro un pánico?',
      '¿Por qué dice «Tocó 2 veces»?',
      '¿Cómo le doy al Gerente de Zona los pánicos de su ciudad?',
      '¿Quién recibe las alertas de pánico de la ciudad?',
      '¿Cómo atiendo la emergencia de un conductor?',
      '¿Qué son las emergencias «Anteriores sin cerrar»?',
      '¿Qué quiere decir «hora desconocida» en la ubicación?',
    ],
    pasos: [
      'Mira el color. Rojo: toca «Llamar al pasajero» o «Llamar al conductor» ya.',
      'Si no contesta, toca «Escribirle» y elige una pregunta lista: «¿Estás bien? ¿Necesitas que llamemos a la policía?», «¿Dónde estás ahora?», «¿El conductor sigue contigo?» o «¿Puedes hablar ahora por teléfono?».',
      'Si hay peligro, avisa a la policía (911 o el número del país) y manda «Ya avisamos a las autoridades, quédate en un lugar seguro».',
      'Cuando termine, en «Cómo se resolvió» elige: «Fue sin querer» (solo si la persona lo dijo), «Se habló con la persona, está bien», «Problema con el conductor o el pasajero», «Se avisó a la policía» u «Otro». Toca «Cerrar el caso».',
      'Si elegiste «Problema con el conductor o el pasajero», abre la ficha del viaje y sigue con el reporte (si cierra un Gerente, a Divoox le llega un SMS).',
    ],
    nota: 'La llamada a emergencias y los avisos al equipo salen siempre primero; la pregunta se suma, nunca los reemplaza.',
  },
  en: {
    id: 'panic-case-step-by-step',
    titulo: 'A panic alert: what to do, step by step',
    resumen:
      'When someone presses the panic button on a ride, Divoox asks them right away “Are you OK?”. You see their answer on a color-coded card, call them or message them through the official channel with ready questions, and close it by choosing what happened.',
    explicacion: [
      'What happens on its own: the app dials emergency services first and, when they come back, shows “We got your alert. Are you OK?” with two buttons: “It was an accident, I’m OK” and “I need help”. The same in Driver and on the shared ride link.',
      'The colors: amber while we wait for their answer; green if they said it was an accident; red “CALL NOW” if they asked for help or did not answer in 2 minutes. When it turns red, the team gets a “Call now” SMS and the dashboard alarm rings again even if you muted it. If they did not answer, the question also reaches them through their channel (the app, WhatsApp or SMS).',
      '“It was an accident” does not close the case: it turns it green so a person closes it with one tap. Nothing gets lost.',
      'If the same person presses the button several times on the same ride within 5 minutes, it is ONE case that says “Pressed 2 times”. If the rider and the driver both press, those are two cases.',
      'Where you see it: the super admin, at the top of Rides. The Zone Manager, in the “Panic” tab of their panel, only with rides in their city, if “Handle panic alerts in their city” is turned on in Manager permissions (and they can pass it to their team).',
      'The chat goes through the official Divoox channel: the person never sees your personal number.',
      'Alerts to the city team: every person with “Handle panic alerts in their city” who turned on “Get panic alerts for my area” in their own panel gets every new panic alert by WhatsApp, text message and email, with the name, whether they are the rider or the driver, the time and the link to the case. Nobody gets them without turning them on themselves. While nobody in the city has them on, the Zone Manager sees it when they open their panel. The central Divoox team always gets them.',
      'On each case, “Who was alerted” shows who got the alert, through which channel and whether it was sent, delivered or read.',
      'Driver emergencies: when a driver or courier presses “emergency” in Driver, even without a ride, it shows below, under “Driver emergencies”, on the same card. It starts in red “CALL NOW”, because the app does not ask them first if they are OK. You call, message and close it the same way. Whoever already handles rider alerts handles these: the team and, if it is in their city, the Zone Manager.',
      'The phone alert repeats three times (at 2, 4 and 6 minutes) and then stops. The case is NOT lost: it stays on the screen until someone closes it, and the dashboard alarm rings during the first day.',
      'The siren: it rings on every computer with the dashboard open. “Mute” silences only yours, and the case stays open with its red bar; it rings again if another one arrives, if the person presses the button again or if a case turns red. Closing the case silences it everywhere, in under a minute.',
      'In amber, “Left open: check that they are OK”: it is from today but from before the dashboard tracked them, or it has been open for more than a day. Call and close it.',
      '“Earlier ones left open”: driver emergencies from days ago that nobody closed. They are not happening now; check the date, talk to the driver if needed and close them by hand. They do not ring or alert anyone. Under “See closed driver emergencies” you can see who closed each one, when and what happened.',
      'The time of each location: below the map you see how old each point is. “The driver now” only shows when the position is less than 3 minutes old; if it is older it says “Driver’s last location”, and if the time is not known, “time unknown”. Don’t send help to an old point without asking where they are.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'The Panic tab with the four-step guide at the top and the city’s cases below.',
        'Steps at the top; below, each panic alert as a case.',
      ),
      cap(
        'rojo',
        'en',
        'A red case “CALL NOW, no answer in 2 minutes”, pressed 2 times, with the call buttons and the chat open.',
        'Red: call now. The chat already asked if they are OK.',
      ),
      cap(
        'verde',
        'en',
        'A green case “Said it was an accident” with the “It was an accident” closing already picked.',
        'Green: confirm it and close it with one tap.',
      ),
      cap(
        'cierre',
        'en',
        'The closing list with “Other (write it)” picked, which asks for a note.',
        'Pick what happened. Only “Other” asks you to write.',
      ),
    ],
    preguntas: [
      'What do I do when someone presses the panic button?',
      'What does the red “Call now” mean?',
      'How do I message the person who pressed panic?',
      'How do I close a panic alert?',
      'Why does it say “Pressed 2 times”?',
      'How do I give a Zone Manager the panic alerts of their city?',
      'Who gets the panic alerts of the city?',
      'How do I handle a driver’s emergency?',
      'What are the “Earlier ones left open”?',
      'What does “time unknown” mean on a location?',
    ],
    pasos: [
      'Look at the color. Red: tap “Call the rider” or “Call the driver” right away.',
      'If they don’t pick up, tap “Message them” and pick a ready question: “Are you OK? Do you need us to call the police?”, “Where are you right now?”, “Is the driver still with you?” or “Can you talk on the phone right now?”.',
      'If there is danger, call the police (911 or the country’s number) and send “We already notified the authorities. Please stay somewhere safe.”',
      'When it’s over, under “How it was resolved” pick: “It was an accident” (only if the person said so), “We talked to the person, they’re OK”, “Problem with the driver or the rider”, “The police were notified” or “Other”. Tap “Close the case”.',
      'If you picked “Problem with the driver or the rider”, open the ride file and continue with the report (if a Manager closes it, Divoox gets an SMS).',
    ],
    nota: 'The emergency call and the team alerts always go first; the question is added on top, it never replaces them.',
  },
};
