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
      '«Tiene un viaje que no avanza»: lleva más de media hora esperando al pasajero sin empezar, o más de tres horas abierto, y el conductor no recibe otros. Llámalo. «Cerrar el viaje trabado» pregunta qué pasó. «El viaje no se hizo» lo cancela sin cargo para nadie y devuelve lo apartado. «El viaje sí se hizo» es para cuando el conductor llevó al pasajero y no pudo iniciarlo en la app: se cierra, el conductor queda libre y el caso pasa a Alertas antifraude para que el equipo confirme el pago; nada se cobra ni se paga solo. El mismo botón está en la ficha del viaje, desde el primer minuto, y en el panel del Gerente de Zona para los viajes de su ciudad. Un viaje que ya está en curso no se cierra desde aquí: se revisa en su ficha.',
      'La inactividad por sí sola queda en observación sin enviar avisos.',
      'Abrir Camila consulta el chat oficial con permiso de soporte. Abrirlo no envía mensajes.',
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
      '“Has a trip that isn’t moving”: it has waited for the rider for more than 30 minutes without starting, or stayed open for more than 3 hours, and the driver gets no others. Call them. “Close the stuck trip” asks what happened. “The trip didn’t happen” cancels it at no charge for anyone and releases what was held. “The trip did happen” is for when the driver took the rider and couldn’t start it in the app: it is closed, the driver is freed and the case goes to Fraud alerts so the team confirms the payment; nothing is charged or paid automatically. The same button is in the trip record, from the first minute, and in the Zone Manager’s panel for trips in their city. A trip already in progress isn’t closed from here: check it in its record.',
      'Inactivity alone is monitored without sending alerts.',
      'Open Camila displays the official conversation with support permission. Opening it sends nothing.',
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
      'Check the history in Camila and act only after confirming the cause.',
      'When the driver fixes it, tap “Check again”: the case closes by itself.',
    ],
    nota: 'If a city has many stuck drivers, tell its Zone Manager.',
  },
};
