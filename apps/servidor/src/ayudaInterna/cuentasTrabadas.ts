import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CUENTAS-TRABADAS (8 dic 2026, emergencia de Fabián en Guayana) — todos los países. Cómo leer
 * «Cuentas trabadas»: los conductores que pueden trabajar y no trabajan, el motivo, desde cuándo y el
 * botón que lo arregla. Solo ayuda interna: nunca va a las Docs públicas.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `cuentas-trabadas-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const cuentasTrabadas: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'stuck-accounts',
    titulo: 'Cuentas trabadas: quién puede trabajar y no trabaja',
    resumen:
      'Cuentas trabadas muestra posibles problemas de conductores habilitados. Revisa la causa antes de actuar.',
    explicacion: [
      'La lista se revisa sola una vez por hora. Mirarla no cambia nada. Cuando el motivo se arregla, el conductor sale solo de la lista en la siguiente revisión, o al momento si tocas «Volver a revisar».',
      'Camila usa el WhatsApp oficial con permiso específico para avisos técnicos. BAJA detiene los avisos. Máximo un intento cada 15 minutos, entre las 9 y las 18 de cada zona.',
      'En espera implica evaluación. Tras un aviso se requiere actividad nueva con la misma falla y al menos 24 horas para un segundo y último aviso.',
      'Lo único que hay que mirar es el bloque de arriba, «Necesitan a una persona». Es también lo único que cuenta el número del menú. Los demás los sigue el sistema. Nunca salen más de dos avisos por caso ni más de uno por día a la misma persona, y quien pidió no recibir mensajes no recibe WhatsApp.',
      'Ajustes del automático permite apagar los avisos o la desconexión. Comprobar ahora muestra canales potenciales, sujetos al diagnóstico, al historial y a los límites de envío.',
      'Las ofertas vencidas por sí solas no demuestran una falla. Revisa la versión y las notificaciones.',
      '«Su celular no está registrado para recibir avisos»: con la app cerrada no le suena ninguna oferta. Se arregla abriendo Divoox Driver y tocando «Permitir» en las notificaciones; si antes dijo que no, en los ajustes del celular.',
      '«Mandar carrera de prueba», en cada fila y en la ficha del conductor, le manda una oferta de PRUEBA a esa persona por el mismo camino de una real, para saber si de verdad le llega. No es un viaje: no hay pasajero, no mueve dinero ni comisión y no cuenta en su aceptación. Solo sale si puede trabajar, está conectado, libre y con su celular registrado; si no, al lado del botón dice por qué. Se puede repetir pasado un minuto, tres veces en 24 horas como mucho.',
      'Cómo leer el resultado de la carrera de prueba. «Prueba bien: la aceptó en 6 s»: le llegó y tocó Aceptar. «Venció; su app la recibió pero no tocó Aceptar»: llegó a la app; pregúntale si la vio y si sonó. «Venció; el aviso salió hacia su celular pero su app no pidió la oferta»: casi siempre es la app cerrada o el ahorro de batería. «Venció; no hay señal de que le haya llegado»: notificaciones, batería o internet. «Interrumpida»: le entró una oferta de verdad al mismo tiempo y la prueba no dice nada. Al terminar, el conductor recibe un mensaje que dice que era una prueba y qué revisar. El servidor no puede saber si el teléfono estaba en silencio.',
      'Una prueba bien NO cierra el caso: dice que ese día le llegó una. Decide con el motivo de la fila y con lo que cuente el conductor.',
      'En «Ajustes del automático» está «Mandar sola una carrera de prueba…», que nace apagado. Encendido, dos veces por hora y entre las 9 y las 18 de cada ciudad, se la manda a quien está conectado y dejó vencer ofertas, o acaba de registrar su celular: diez por vuelta, sesenta al día y una por conductor cada 24 horas (tres por semana).',
      '«Tiene un viaje que no avanza»: lleva más de media hora esperando al pasajero sin empezar, o más de tres horas abierto, y el conductor no recibe otros. Llámalo. «Cerrar el viaje trabado» pregunta qué pasó. «El viaje no se hizo» lo cancela sin cargo para nadie y devuelve lo apartado. «El viaje sí se hizo» es para cuando el conductor llevó al pasajero y no pudo iniciarlo en la app: se cierra, el conductor queda libre y el caso pasa a Alertas antifraude para que el equipo confirme el pago; nada se cobra ni se paga solo. El mismo botón está en la ficha del viaje, desde el primer minuto, y en el panel del Gerente de Zona para los viajes de su ciudad. Un viaje que ya está en curso no se cierra desde aquí: se revisa en su ficha.',
      'La inactividad por sí sola queda en observación sin enviar avisos.',
      '«Guardó su vehículo y no subió la foto»: en Divoox Driver el vehículo se guarda al terminar los datos y las fotos van en el paso siguiente. Quien cierra la app ahí queda con el vehículo guardado y sin la foto del frente. Pasado un día entra aquí con ese motivo si todavía no puede trabajar y nunca hizo un viaje, y lo atiende una persona: por este motivo el sistema no manda avisos de trabadas.',
      'La tarjeta «Por completar papeles» dice cuántos conductores tienen solo ese motivo. Van aparte: no suman en «Necesitan a una persona» ni en el número del menú, y están en la lista «Vehículo sin fotos». Si uno de ellos ya puede trabajar y se traba por otra cosa, el sistema lo pasa solo a la fila de avisos, salvo que alguien del equipo o su Gerente de Zona ya lo esté atendiendo.',
      'Más abajo está la lista «Vehículo sin fotos», con todos juntos: su ciudad, su celular, desde cuándo, cómo va su identidad, si tiene Divoox Driver con avisos y cuándo salió el último mensaje sobre su vehículo. «Escribirle por WhatsApp a…» abre tu WhatsApp con el mensaje ya escrito; lo mandas tú, el sistema no envía nada. Con más de una ciudad aparece el filtro por ciudad. La bicicleta y «a pie» no salen: no llevan fotos. El conductor sale de la lista apenas sube la foto. El Gerente de Zona ve esta misma lista en su panel, solo con su ciudad.',
      'El recordatorio automático de esa foto se enciende ciudad por ciudad en Configuración → «Recordatorio de la foto del vehículo». Ahí se ve cuántos conductores hay en cada ciudad, cuántos tienen el WhatsApp confirmado y cuántos tienen la identidad aprobada. Encender una ciudad les escribe a personas reales, de a poco, solo para pedirles esa foto, con un cupo propio que no le quita nada a las demás ciudades y con los topes de siempre por persona (uno al día como mucho, tres en total, solo de día, nunca a quien pidió no recibir más): antes de encender una ciudad nueva hace falta el sí de Gerencia. Una ciudad que ya tiene todos los recordatorios del registro se ve encendida y se cambia en «Recordatorios de registro».',
      'Abrir Camila consulta el chat oficial con permiso de soporte. Abrirlo no envía mensajes.',
      'Cuando aparece alguien nuevo en la lista, al equipo de verificaciones le llega un correo y al Gerente de Zona de esa ciudad un aviso, una sola vez por conductor y por día. El Gerente ve lo mismo para su ciudad en su panel, con el botón de WhatsApp.',
      'Abajo, «Conexiones y desconexiones de las últimas 72 horas» (se abre al tocarla) dice quién se desconectó, cuándo, por qué, quién lo hizo (el servidor, el conductor o el equipo) y la versión de su app. Desde el 9 de diciembre, si un conductor conectado pasa 10 minutos sin mandar su ubicación, primero le llega el aviso «Abre Divoox Driver» (desde el 13 de diciembre, como mucho uno por hora; antes se llamaba «¿Sigues conectado?»); sigue conectado (solo deja de recibir viajes hasta que vuelva su ubicación). Desde el 12 de diciembre solo se le desconecta tras 2 horas sin ninguna ubicación. Las dos cosas quedan en esta lista. Si ves muchos «Sin ubicación» de la misma versión de la app, avisa: puede ser la app.',
      'Desde el 26 de diciembre esa misma lista dice también «Se conectó», cada vez que un conductor logra conectarse, y «No pudo conectarse», con el motivo: le falta un documento, tiene que actualizar la app, su ciudad no está abierta, está haciendo un bloque de Flex y otros. Si lo intentó varias veces seguidas, sale una sola línea con cuántas. Sirve para comprobar si quien escribió «no puedo conectarme» ya lo logró. «Fallo nuestro al conectarlo» no es culpa del conductor: avisa al equipo técnico.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'Cuentas trabadas: arriba, cuántos necesitan a una persona, cuántos están avisados, en espera y destrabados; debajo, cada conductor con su ciudad, en qué va su caso, el motivo en palabras, cómo se arregla y sus botones.',
        'Arriba, lo que necesita a una persona; debajo, lo que el sistema sigue solo.',
      ),
      cap(
        'sin-fotos-lista',
        'es',
        'La lista Vehículo sin fotos: cada conductor en su tarjeta con su ciudad, su vehículo y desde cuándo, su celular, su identidad, si tiene la app y el último mensaje, y dentro de la tarjeta los botones Escribirle por WhatsApp, Llamar y Abrir la ficha con su nombre.',
        'Cada conductor en su tarjeta, con el botón que le escribe por su nombre. Datos de ejemplo.',
      ),
      cap(
        'sin-fotos-recordatorio',
        'es',
        'Configuración, Recordatorio de la foto del vehículo: cada ciudad con su interruptor, cuántos conductores tienen el vehículo sin fotos, cuántos con WhatsApp confirmado y cuántos con la identidad aprobada.',
        'El interruptor por ciudad, con el número de personas a las que les llegaría. Datos de ejemplo.',
      ),
    ],
    preguntas: [
      '¿Por qué un conductor que puede trabajar no recibe viajes?',
      '¿Qué hago si a un conductor no le llegan las ofertas?',
      '¿Cómo le mando una carrera de prueba a un conductor?',
      '¿Cómo cierro un viaje que quedó trabado?',
      '¿Por qué se desconectó un conductor?',
      '¿A quién le escribe el sistema solo y a quién tengo que escribirle yo?',
      '¿Dónde veo a los conductores que guardaron su vehículo sin fotos?',
      '¿Cómo enciendo el recordatorio de la foto del vehículo en una ciudad?',
      '¿Cómo cambio cuántas ofertas sin respuesta desconectan a un conductor?',
    ],
    pasos: [
      'Abre Operación → «Cuentas trabadas».',
      'Mira solo el bloque «Necesitan a una persona»: lee el motivo y por qué llegó ahí.',
      'Revisa el historial en Camila y actúa solo cuando confirmes la causa.',
      'Cuando el conductor lo arregle, toca «Volver a revisar»: el caso se cierra solo.',
    ],
    nota: 'Si una ciudad tiene muchos trabados, avisa a su Gerente de Zona.',
  },
  en: {
    id: 'stuck-accounts',
    titulo: 'Stuck accounts: who can work but isn’t working',
    resumen:
      'Stuck accounts shows potential issues affecting eligible drivers. Check the cause first.',
    explicacion: [
      'The list is checked automatically once an hour. Looking at it changes nothing. When the reason is fixed, the driver leaves the list on the next check, or right away if you tap “Check again.”',
      'Camila uses official WhatsApp with specific permission for technical alerts. STOP cancels alerts. At most one attempt every 15 minutes between 9 am and 6 pm local time.',
      'Waiting means under review. A second and final alert requires new activity with the same issue after at least 24 hours.',
      'The only block to look at is the top one, “Need a person.” It’s also the only thing the menu number counts. The system follows the rest. There are never more than two notices per case or more than one per day to the same person, and anyone who asked not to get messages gets no WhatsApp.',
      'Automation settings let you turn off alerts or disconnection. Check now shows potential channels subject to diagnosis, history and sending limits.',
      'Expired requests alone do not prove a fault. Check the version and notifications.',
      '“No phone registered for notifications”: with the app closed, no request rings. The fix is opening Divoox Driver and tapping “Allow” for notifications; if they said no before, in the phone’s settings.',
      '“Send test ride,” on each row and on the driver’s profile, sends that person a TEST offer through the same path as a real one, to find out if it really reaches them. It is not a ride: there is no rider, it moves no money or commission and it doesn’t count toward their acceptance. It only goes out if they can work, are online, free and have their phone registered; if not, the reason shows next to the button. You can repeat it after a minute, three times in 24 hours at most.',
      'How to read the test ride result. “Test OK: accepted in 6 s”: it reached them and they tapped Accept. “It expired; their app got it but they did not tap Accept”: it reached the app; ask whether they saw it and heard it. “It expired; the notification went out to their phone but their app did not ask for the offer”: it’s almost always the app closed or battery saver. “It expired; there is no sign it reached them”: notifications, battery or internet. “Interrupted”: a real offer came in at the same time and the test says nothing. When it ends, the driver gets a message saying it was a test and what to check. The server can’t know whether the phone was on silent.',
      'A good test does NOT close the case: it says one reached them that day. Decide with the reason on the row and what the driver tells you.',
      'In “Automation settings” there is “Automatically send a test ride…”, off by default. When on, twice an hour and between 9 and 6 in each city, it sends one to drivers who are online and let requests expire, or who just registered their phone: ten per round, sixty a day and one per driver every 24 hours (three a week).',
      '“Has a trip that isn’t moving”: it has waited for the rider for more than 30 minutes without starting, or stayed open for more than 3 hours, and the driver gets no others. Call them. “Close the stuck trip” asks what happened. “The trip didn’t happen” cancels it at no charge for anyone and releases what was held. “The trip did happen” is for when the driver took the rider and couldn’t start it in the app: it is closed, the driver is freed and the case goes to Fraud alerts so the team confirms the payment; nothing is charged or paid automatically. The same button is in the trip record, from the first minute, and in the Zone Manager’s panel for trips in their city. A trip already in progress isn’t closed from here: check it in its record.',
      'Inactivity alone is monitored without sending alerts.',
      '“Saved their vehicle but never uploaded the photo”: in Divoox Driver the vehicle is saved when the details are done and the photos come in the next step. Anyone who closes the app there ends up with a saved vehicle and no front photo. After one day they show up here with that reason if they still can’t work and have never done a trip, and a person handles it: the system sends no stuck-account alerts for this reason.',
      'The “Paperwork to finish” card shows how many drivers have only that reason. They’re kept apart: they don’t count in “Need a person” or in the menu number, and they’re in the “Vehicle with no photos” list. If one of them can already work and gets stuck for another reason, the system moves them to the alert queue on its own, unless someone on the team or their Zone Manager is already handling it.',
      'Further down is the “Vehicle with no photos” list, with all of them together: their city, phone, since when, where their identity stands, whether they have Divoox Driver with notifications and when the last message about their vehicle went out. “Message … on WhatsApp” opens your WhatsApp with the message already written; you send it, the system sends nothing. With more than one city, the city filter appears. Bicycles and “on foot” aren’t listed: they need no photos. The driver leaves the list as soon as they upload the photo. The Zone Manager sees this same list in their panel, for their city only.',
      'The automatic reminder for that photo is turned on city by city in Settings → “Vehicle photo reminder.” It shows how many drivers each city has, how many have WhatsApp confirmed and how many have their identity approved. Turning a city on messages real people, gradually and within the usual limits (at most one a day per person, three in total, daytime only, never to anyone who opted out): turning on a new city needs management’s approval first. A city that already has all sign-up reminders shows as on and is changed in “Sign-up reminders.”',
      'Open Camila displays the official conversation with support permission. Opening it sends nothing.',
      'When someone new shows up on the list, the verifications team gets an email and that city’s Zone Manager gets a notice, once per driver per day. The Zone Manager sees the same for their city in their panel, with the WhatsApp button.',
      'Below, “Connections and disconnections in the last 72 hours” (tap to open) shows who went offline, when, why, who did it (the server, the driver or the team) and their app version. Since December 9, if an online driver goes 10 minutes without sending their location, they first get an “Open Divoox Driver” message (since December 13, at most one per hour; it used to be “Still online?”); they stay online (they just stop getting rides until their location comes back). Since December 12 they’re only taken offline after 2 hours with no location at all. Both show up on this list. If you see many “No location” entries from the same app version, report it: it may be the app.',
      'Since December 26 the same list also says “Went online”, each time a driver manages to go online, and “Couldn’t go online”, with the reason: a document is missing, they need to update the app, their city isn’t open, they’re on a Flex block and others. Several tries in a row show as one line with the count. Use it to check whether someone who wrote “I can’t go online” already did. “An error on our side” is not the driver’s fault: tell the technical team.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'Stuck accounts: at the top, how many need a person, how many are notified, waiting and unstuck; below, each driver with their city, where their case stands, the reason in words, how to fix it and their buttons.',
        'At the top, what needs a person; below, what the system follows automatically.',
      ),
      cap(
        'sin-fotos-lista',
        'en',
        'The Vehicle with no photos list: each driver on their own card with their city, vehicle and since when, their phone, identity, whether they have the app and the last message, and inside the card the Message on WhatsApp, Call and Open profile buttons with their name.',
        'Each driver on their own card, with the button that messages them by name. Sample data.',
      ),
      cap(
        'sin-fotos-recordatorio',
        'en',
        'Settings, Vehicle photo reminder: each city with its switch, how many drivers have no vehicle photos, how many have WhatsApp confirmed and how many have their identity approved.',
        'The switch per city, with the number of people it would reach. Sample data.',
      ),
    ],
    preguntas: [
      'Why isn’t a driver who can work getting trips?',
      'What do I do if a driver isn’t getting requests?',
      'How do I send a driver a test ride?',
      'How do I close a stuck trip?',
      'Why did a driver go offline?',
      'Who does the system message automatically, and who do I have to message?',
      'Where do I see drivers who saved their vehicle with no photos?',
      'How do I turn on the vehicle photo reminder in a city?',
      'How do I change how many unanswered requests take a driver offline?',
    ],
    pasos: [
      'Open Operations → “Stuck accounts.”',
      'Look only at the “Need a person” block: read the reason and why it got there.',
      'Check the history in Camila and act only after confirming the cause.',
      'When the driver fixes it, tap “Check again”: the case closes by itself.',
    ],
    nota: 'If a city has many stuck drivers, tell its Zone Manager.',
  },
};
