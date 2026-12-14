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
      'Operación → «Cuentas trabadas» lista a los conductores que el sistema da por «Puede trabajar» y que en la práctica no reciben viajes. Cada uno dice el motivo exacto, desde cuándo y lo que lo arregla, con su botón al lado. Desde el 11 de diciembre el aviso al conductor sale solo, por el WhatsApp oficial de Divoox, y cada caso se sigue solo. El número del menú cuenta únicamente los que necesitan a una persona.',
    explicacion: [
      'La lista se revisa sola una vez por hora. Mirarla no cambia nada. Cuando el motivo se arregla, el conductor sale solo de la lista en la siguiente revisión, o al momento si tocas «Volver a revisar».',
      'El aviso sale solo. En cada revisión de la hora, al conductor trabado le llega un mensaje desde el WhatsApp oficial de Divoox (el mismo número de Camila y de los avisos), con el motivo de su caso y el paso exacto para arreglarlo, en su idioma y firmado por el equipo de Divoox. Si nos escribió en las últimas 24 horas va como mensaje normal; si no, con una plantilla aprobada por Meta. A quien no confirmó su celular por WhatsApp le llega como aviso dentro de Divoox Driver. Si responde, lo atiende Camila.',
      'Cada caso dice en qué va. «En espera»: está en fila y su aviso sale en la próxima revisión. «Avisado»: ya se le escribió y se espera a que lo arregle; si a las 24 horas sigue igual sale un segundo y último aviso. «Necesita a una persona»: se le avisó dos veces y sigue igual, o no hay por dónde avisarle solo, o tiene un viaje abierto que solo el equipo puede cerrar. «Destrabado»: lo arregló y el caso se cerró solo; los de la última semana quedan abajo.',
      'Lo único que hay que mirar es el bloque de arriba, «Necesitan a una persona». Es también lo único que cuenta el número del menú. Los demás los sigue el sistema. Nunca salen más de dos avisos por caso ni más de uno por día a la misma persona, y quien pidió no recibir mensajes no recibe WhatsApp.',
      '«Ajustes del automático» (abajo) permite apagar los avisos solos, apagar la desconexión sola y cambiar cuántas ofertas seguidas sin respuesta desconectan a un conductor (de 2 a 10; de fábrica, 3). «Comprobar ahora» dice, con los casos de este momento, a cuántos les llega el aviso solo por WhatsApp, a cuántos por la app y cuántos van directo a una persona. Con los avisos apagados, el menú vuelve a contar a todos.',
      '«Le llegan ofertas y no las ve»: estaba conectado y tres ofertas seguidas vencieron sin respuesta. Casi siempre es la app vieja o las notificaciones apagadas. Desde el 8 de diciembre el sistema lo desconecta solo a la tercera y le avisa «Te desconectamos», para que los pasajeros no esperen por él. Si todavía sale conectado, «Desconectarlo» lo hace a mano. Después, escríbele por WhatsApp para que actualice Divoox Driver, permita las notificaciones y vuelva a conectarse.',
      '«Su celular no está registrado para recibir avisos»: con la app cerrada no le suena ninguna oferta. Se arregla abriendo Divoox Driver y tocando «Permitir» en las notificaciones; si antes dijo que no, en los ajustes del celular.',
      '«Tiene un viaje que no avanza»: lleva más de 15 minutos esperando al pasajero sin empezar (a los 5 minutos al conductor y al pasajero ya les llegó «¿Ya se encontraron?»), o más de tres horas abierto, y el conductor no recibe otros. Llámalo. «Cerrar el viaje trabado» pregunta qué pasó. «El viaje no se hizo» lo cancela sin cargo para nadie y devuelve lo apartado. «El viaje sí se hizo» es para cuando el conductor llevó al pasajero y no pudo iniciarlo en la app: se cierra, el conductor queda libre y el caso pasa a Alertas antifraude para que el equipo confirme el pago; nada se cobra ni se paga solo. El mismo botón está en la ficha del viaje, desde el primer minuto, y en el panel del Gerente de Zona para los viajes de su ciudad. Un viaje que ya está en curso no se cierra desde aquí: se revisa en su ficha.',
      '«Nunca se ha conectado» y «No se conecta desde hace más de tres días»: su cuenta está lista y no trabaja. No es un fallo del sistema: escríbele para saber si sigue y si algo se lo impide.',
      'El botón «WhatsApp» queda como respaldo: abre el chat desde tu propio WhatsApp con el mensaje ya escrito para su motivo, en el idioma de su país. El número completo se pide al tocar y esa vista queda registrada. El número del menú se pone rojo cuando alguno hace esperar a pasajeros ahora (ofertas sin respuesta o un viaje a medias).',
      'Cuando aparece alguien nuevo en la lista, al equipo de verificaciones le llega un correo y al Gerente de Zona de esa ciudad un aviso, una sola vez por conductor y por día. El Gerente ve lo mismo para su ciudad en su panel, con el botón de WhatsApp.',
      'Abajo, «Desconexiones de las últimas 72 horas» (se abre al tocarla) dice quién se desconectó, cuándo, por qué, quién lo hizo (el servidor, el conductor o el equipo) y la versión de su app. Desde el 9 de diciembre, si un conductor conectado pasa 10 minutos sin mandar su ubicación, primero le llega el aviso «Abre Divoox Driver» (desde el 13 de diciembre, como mucho uno por hora; antes se llamaba «¿Sigues conectado?»); sigue conectado (solo deja de recibir viajes hasta que vuelva su ubicación). Desde el 12 de diciembre solo se le desconecta tras 2 horas sin ninguna ubicación. Las dos cosas quedan en esta lista. Si ves muchos «Sin ubicación» de la misma versión de la app, avisa: puede ser la app.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'Cuentas trabadas: arriba, cuántos necesitan a una persona, cuántos están avisados, en espera y destrabados; debajo, cada conductor con su ciudad, en qué va su caso, el motivo en palabras, cómo se arregla y sus botones.',
        'Arriba, lo que necesita a una persona; debajo, lo que el sistema sigue solo.',
      ),
    ],
    preguntas: [
      '¿Por qué un conductor que puede trabajar no recibe viajes?',
      '¿Qué hago si a un conductor no le llegan las ofertas?',
      '¿Cómo cierro un viaje que quedó trabado?',
      '¿Por qué se desconectó un conductor?',
      '¿A quién le escribe el sistema solo y a quién tengo que escribirle yo?',
      '¿Cómo cambio cuántas ofertas sin respuesta desconectan a un conductor?',
    ],
    pasos: [
      'Abre Operación → «Cuentas trabadas».',
      'Mira solo el bloque «Necesitan a una persona»: lee el motivo y por qué llegó ahí.',
      'Toca el botón que corresponde: Cerrar el viaje trabado, Desconectarlo o WhatsApp.',
      'Cuando el conductor lo arregle, toca «Volver a revisar»: el caso se cierra solo.',
    ],
    nota: 'Si una ciudad tiene muchos trabados, avisa a su Gerente de Zona.',
  },
  en: {
    id: 'stuck-accounts',
    titulo: 'Stuck accounts: who can work but isn’t working',
    resumen:
      'Operations → “Stuck accounts” lists the drivers the system marks “Can work” who in practice aren’t getting trips. Each one shows the exact reason, since when and what fixes it, with its button next to it. Since December 11 the notice to the driver goes out automatically from Divoox’s official WhatsApp, and each case is followed automatically. The number in the menu counts only the ones that need a person.',
    explicacion: [
      'The list is checked automatically once an hour. Looking at it changes nothing. When the reason is fixed, the driver leaves the list on the next check, or right away if you tap “Check again.”',
      'The notice goes out by itself. On every hourly check, the stuck driver gets a message from Divoox’s official WhatsApp (the same number Camila and our notices use), with the reason for their case and the exact step to fix it, in their language and signed by the Divoox team. If they wrote to us in the last 24 hours it goes as a regular message; otherwise, with a template approved by Meta. Drivers who didn’t confirm their phone on WhatsApp get it as a notification in Divoox Driver. If they reply, Camila takes it from there.',
      'Each case shows where it stands. “Waiting”: it’s in line and the notice goes out on the next check. “Notified”: we already wrote and we’re waiting for them to fix it; if nothing changes in 24 hours, a second and last notice goes out. “Needs a person”: notified twice with no change, or there’s no way to notify them automatically, or they have an open trip only the team can close. “Unstuck”: they fixed it and the case closed by itself; the ones from the last week are listed below.',
      'The only block to look at is the top one, “Need a person.” It’s also the only thing the menu number counts. The system follows the rest. There are never more than two notices per case or more than one per day to the same person, and anyone who asked not to get messages gets no WhatsApp.',
      '“Automation settings” (below) lets you turn off the automatic notices, turn off the automatic disconnection, and change how many unanswered requests in a row take a driver offline (2 to 10; default 3). “Check now” tells you, with the current cases, how many get the notice automatically on WhatsApp, how many in the app, and how many go straight to a person. With notices turned off, the menu counts everyone again.',
      '“Gets requests but doesn’t see them”: they were online and three requests in a row expired with no answer. It’s almost always an old app or notifications turned off. Since December 8 the system takes them offline on the third one and sends “You’re offline,” so riders don’t wait for them. If they still show online, “Take offline” does it by hand. Then WhatsApp them to update Divoox Driver, allow notifications and go online again.',
      '“No phone registered for notifications”: with the app closed, no request rings. The fix is opening Divoox Driver and tapping “Allow” for notifications; if they said no before, in the phone’s settings.',
      '“Has a trip that isn’t moving”: it has waited for the rider for more than 15 minutes without starting (at 5 minutes the driver and the rider already got “Did you meet?”), or stayed open for more than 3 hours, and the driver gets no others. Call them. “Close the stuck trip” asks what happened. “The trip didn’t happen” cancels it at no charge for anyone and releases what was held. “The trip did happen” is for when the driver took the rider and couldn’t start it in the app: it is closed, the driver is freed and the case goes to Fraud alerts so the team confirms the payment; nothing is charged or paid automatically. The same button is in the trip record, from the first minute, and in the Zone Manager’s panel for trips in their city. A trip already in progress isn’t closed from here: check it in its record.',
      '“Has never gone online” and “Hasn’t gone online in more than 3 days”: the account is ready and they aren’t working. It isn’t a system failure: message them to ask whether they’re still driving and if something stops them.',
      'The “WhatsApp” button stays as a backup: it opens the chat from your own WhatsApp with the message already written for their reason, in their country’s language. The full number is fetched when you tap, and that view is logged. The menu number turns red when someone is making riders wait right now (unanswered requests or a stuck trip).',
      'When someone new shows up on the list, the verifications team gets an email and that city’s Zone Manager gets a notice, once per driver per day. The Zone Manager sees the same for their city in their panel, with the WhatsApp button.',
      'Below, “Disconnections in the last 72 hours” (tap to open) shows who went offline, when, why, who did it (the server, the driver or the team) and their app version. Since December 9, if an online driver goes 10 minutes without sending their location, they first get an “Open Divoox Driver” message (since December 13, at most one per hour; it used to be “Still online?”); they stay online (they just stop getting rides until their location comes back). Since December 12 they’re only taken offline after 2 hours with no location at all. Both show up on this list. If you see many “No location” entries from the same app version, report it: it may be the app.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'Stuck accounts: at the top, how many need a person, how many are notified, waiting and unstuck; below, each driver with their city, where their case stands, the reason in words, how to fix it and their buttons.',
        'At the top, what needs a person; below, what the system follows automatically.',
      ),
    ],
    preguntas: [
      'Why isn’t a driver who can work getting trips?',
      'What do I do if a driver isn’t getting requests?',
      'How do I close a stuck trip?',
      'Why did a driver go offline?',
      'Who does the system message automatically, and who do I have to message?',
      'How do I change how many unanswered requests take a driver offline?',
    ],
    pasos: [
      'Open Operations → “Stuck accounts.”',
      'Look only at the “Need a person” block: read the reason and why it got there.',
      'Tap the matching button: Close the stuck trip, Take offline or WhatsApp.',
      'When the driver fixes it, tap “Check again”: the case closes by itself.',
    ],
    nota: 'If a city has many stuck drivers, tell its Zone Manager.',
  },
};
