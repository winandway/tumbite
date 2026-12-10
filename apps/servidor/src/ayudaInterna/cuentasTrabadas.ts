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
      'Operación → «Cuentas trabadas» lista a los conductores que el sistema da por «Puede trabajar» y que en la práctica no reciben viajes. Cada uno dice el motivo exacto, desde cuándo y lo que lo arregla, con su botón al lado. El número rojo o verde del menú dice cuántos hay.',
    explicacion: [
      'La lista se revisa sola una vez por hora. Mirarla no cambia nada. Cuando el motivo se arregla, el conductor sale solo de la lista en la siguiente revisión, o al momento si tocas «Volver a revisar».',
      '«Le llegan ofertas y no las ve»: estaba conectado y tres ofertas seguidas vencieron sin respuesta. Casi siempre es la app vieja o las notificaciones apagadas. Desde el 8 de diciembre el sistema lo desconecta solo a la tercera y le avisa «Te desconectamos», para que los pasajeros no esperen por él. Si todavía sale conectado, «Desconectarlo» lo hace a mano. Después, escríbele por WhatsApp para que actualice Divoox Driver, permita las notificaciones y vuelva a conectarse.',
      '«Su celular no está registrado para recibir avisos»: con la app cerrada no le suena ninguna oferta. Se arregla abriendo Divoox Driver y tocando «Permitir» en las notificaciones; si antes dijo que no, en los ajustes del celular.',
      '«Tiene un viaje a medias desde hace más de tres horas»: el viaje quedó abierto y el conductor no recibe otros. Llámalo. Si el viaje no se hizo, «Cerrar el viaje trabado» lo cancela sin cargo para nadie y devuelve lo apartado. Un viaje que ya está en curso no se cierra desde aquí: se revisa en su ficha.',
      '«Nunca se ha conectado» y «No se conecta desde hace más de tres días»: su cuenta está lista y no trabaja. No es un fallo del sistema: escríbele para saber si sigue y si algo se lo impide.',
      'El botón «WhatsApp» abre el chat con el mensaje ya escrito para su motivo, en el idioma de su país. El número completo se pide al tocar y esa vista queda registrada. El número del menú se pone rojo cuando alguno hace esperar a pasajeros ahora (ofertas sin respuesta o un viaje a medias).',
      'Cuando aparece alguien nuevo en la lista, al equipo de verificaciones le llega un correo y al Gerente de Zona de esa ciudad un aviso, una sola vez por conductor y por día. El Gerente ve lo mismo para su ciudad en su panel, con el botón de WhatsApp.',
      'Abajo, «Desconexiones de las últimas 72 horas» (se abre al tocarla) dice quién se desconectó, cuándo, por qué, quién lo hizo (el servidor, el conductor o el equipo) y la versión de su app. Desde el 9 de diciembre, si un conductor conectado pasa 10 minutos sin mandar su ubicación, primero le llega el aviso «¿Sigues conectado?»; si en 10 minutos más no abre la app, se le desconecta. Las dos cosas quedan en esta lista. Si ves muchos «Sin ubicación» de la misma versión de la app, avisa: puede ser la app.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'Cuentas trabadas: cada conductor con su ciudad, el motivo en palabras, cómo se arregla, desde cuándo y los botones Cerrar el viaje trabado, Desconectarlo, WhatsApp y Volver a revisar.',
        'Cada conductor trabado, con el motivo y el botón que lo arregla.',
      ),
    ],
    preguntas: [
      '¿Por qué un conductor que puede trabajar no recibe viajes?',
      '¿Qué hago si a un conductor no le llegan las ofertas?',
      '¿Cómo cierro un viaje que quedó trabado?',
      '¿Por qué se desconectó un conductor?',
    ],
    pasos: [
      'Abre Operación → «Cuentas trabadas».',
      'Lee el motivo de cada conductor y lo que lo arregla.',
      'Toca el botón que corresponde: Desconectarlo, Cerrar el viaje trabado o WhatsApp.',
      'Cuando el conductor lo arregle, toca «Volver a revisar».',
    ],
    nota: 'Si una ciudad tiene muchos trabados, avisa a su Gerente de Zona.',
  },
  en: {
    id: 'stuck-accounts',
    titulo: 'Stuck accounts: who can work but isn’t working',
    resumen:
      'Operations → “Stuck accounts” lists the drivers the system marks “Can work” who in practice aren’t getting trips. Each one shows the exact reason, since when and what fixes it, with its button next to it. The red or green number in the menu says how many there are.',
    explicacion: [
      'The list is checked automatically once an hour. Looking at it changes nothing. When the reason is fixed, the driver leaves the list on the next check, or right away if you tap “Check again.”',
      '“Gets requests but doesn’t see them”: they were online and three requests in a row expired with no answer. It’s almost always an old app or notifications turned off. Since December 8 the system takes them offline on the third one and sends “You’re offline,” so riders don’t wait for them. If they still show online, “Take offline” does it by hand. Then WhatsApp them to update Divoox Driver, allow notifications and go online again.',
      '“No phone registered for notifications”: with the app closed, no request rings. The fix is opening Divoox Driver and tapping “Allow” for notifications; if they said no before, in the phone’s settings.',
      '“Has a trip stuck for more than 3 hours”: the trip stayed open and the driver gets no others. Call them. If the trip didn’t happen, “Close the stuck trip” cancels it at no charge for anyone and releases what was held. A trip already in progress isn’t closed from here: check it in its record.',
      '“Has never gone online” and “Hasn’t gone online in more than 3 days”: the account is ready and they aren’t working. It isn’t a system failure: message them to ask whether they’re still driving and if something stops them.',
      'The “WhatsApp” button opens the chat with the message already written for their reason, in their country’s language. The full number is fetched when you tap, and that view is logged. The menu number turns red when someone is making riders wait right now (unanswered requests or a stuck trip).',
      'When someone new shows up on the list, the verifications team gets an email and that city’s Zone Manager gets a notice, once per driver per day. The Zone Manager sees the same for their city in their panel, with the WhatsApp button.',
      'Below, “Disconnections in the last 72 hours” (tap to open) shows who went offline, when, why, who did it (the server, the driver or the team) and their app version. Since December 9, if an online driver goes 10 minutes without sending their location, they first get a “Still online?” message; if they don’t open the app within 10 more minutes, they’re taken offline. Both show up on this list. If you see many “No location” entries from the same app version, report it: it may be the app.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'Stuck accounts: each driver with their city, the reason in words, how to fix it, since when, and the Close the stuck trip, Take offline, WhatsApp and Check again buttons.',
        'Each stuck driver, with the reason and the button that fixes it.',
      ),
    ],
    preguntas: [
      'Why isn’t a driver who can work getting trips?',
      'What do I do if a driver isn’t getting requests?',
      'How do I close a stuck trip?',
      'Why did a driver go offline?',
    ],
    pasos: [
      'Open Operations → “Stuck accounts.”',
      'Read each driver’s reason and what fixes it.',
      'Tap the matching button: Take offline, Close the stuck trip or WhatsApp.',
      'When the driver fixes it, tap “Check again.”',
    ],
    nota: 'If a city has many stuck drivers, tell its Zone Manager.',
  },
};
