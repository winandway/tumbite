import { TOPE_AVISOS_GENERALES_DIA, UMBRAL_CONFIRMAR_AVISO } from '@tumbite/compartido';
import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-AVISOS-GENERALES (13 dic 2026) — todos los países. «Avisos a conductores» del panel: escribir un
 * aviso en los dos idiomas, elegir a quién, mandarlo ahora o programarlo, y leer sus cifras. Ayuda
 * INTERNA (no va a Docs públicos). Capturas: scripts/docs/capturas-avisos-conductores.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `avisos-conductores-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const avisosConductores: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'driver-notices',
    titulo: 'Avisos a conductores',
    resumen:
      'Desde aquí se manda una novedad a los conductores: les llega al celular y queda guardada en «Avisos» de Divoox Driver. Se puede mandar a todos, a un país, a una ciudad o a los que tienen cierta versión de la app.',
    explicacion: [
      'Dónde está: en el menú, en Personas, «Avisos a conductores». Lo ve quien tiene permiso de marketing: ver para mirar, editar para escribir borradores y enviar para mandarlos.',
      'Cómo se escribe: título y mensaje en español y en inglés. Cada conductor lo recibe en el idioma de su cuenta. El título tiene hasta 60 letras y el mensaje hasta 500; en el celular se ve el comienzo y en «Avisos» el texto entero. Se puede agregar una imagen y un botón que abre una pantalla de Driver (recargar saldo, cambiar la foto, papeles, vehículo, equipo, ayuda o actualizar la app). Nunca se nombran proveedores ni se escriben datos privados: la pantalla lo frena.',
      'A quién le llega: todos los conductores, un país, una ciudad, y además los que tienen una versión de Driver más vieja que un número, o esa versión o más nueva (sirve para avisar «actualiza la app»). Mientras escribes, abajo se ve cuántos conductores son y cuántos tienen los avisos activos en el celular.',
      '«Así le llega»: a la derecha se ve el aviso como sale en el celular y como queda en «Avisos». Con «Español» y «English» se cambia de idioma.',
      'Borrador primero: todo aviso se guarda como borrador. Nada sale hasta tocar «Enviar…» y confirmar. Al enviar se elige «Ahora» o «Programar» con fecha y hora de la ciudad (si va a todas las ciudades, se elige en qué hora). Se puede programar hasta 30 días adelante, y lo programado se puede cancelar mientras no haya salido.',
      `Confirmación: si le llega a ${UMBRAL_CONFIRMAR_AVISO} conductores o más, hay que escribir el número exacto para mandarlo. Si el número cambió desde que se abrió la ventana, la pantalla pide confirmar otra vez.`,
      `Para no molestar: cada conductor recibe como mucho ${TOPE_AVISOS_GENERALES_DIA} avisos al celular en 24 horas. Los que pasan de ahí no suenan, pero igual quedan en «Avisos». La casilla «Urgente» se salta ese tope: úsala solo para algo que no puede esperar.`,
      'Un aviso sale de a 40 conductores por minuto: 200 conductores lo reciben en unos cinco minutos. Es a propósito, para que no se abran cientos de Driver al mismo tiempo y el servicio siga rápido para todos. Mientras sale, el aviso dice «Saliendo por tandas…».',
      'Las cifras de cada aviso enviado: Conductores (a cuántos iba), Salieron al celular, Llegaron (se confirma unos 15 minutos después), Lo abrieron (lo abrieron en «Avisos» o tocando el aviso), Fallidos (después de tres intentos) y Solo en «Avisos» (los que no tienen avisos activos o pasaron el tope).',
      'Novedades del tren: cada vez que llega a producción algo que cambia para los conductores, aparece solo un borrador con la marca «Novedad del tren». Nunca sale solo: se revisa, se corrige si hace falta y se manda o se descarta.',
      'El Gerente de Zona: si Gerencia le enciende el permiso «Mandar avisos a los conductores de su ciudad» en «Permisos de gerentes», ve la pestaña «Avisos» en su panel y puede mandar avisos solo a los conductores de su ciudad, sin urgentes.',
    ],
    capturas: [
      cap(
        'formulario',
        'es',
        'La pantalla «Avisos a conductores» con el título y el mensaje en español y en inglés, a quién le llega y el número de conductores.',
        'Se escribe en los dos idiomas y abajo se ve a cuántos conductores les llega.',
      ),
      cap(
        'vista-previa',
        'es',
        'La vista previa «Así le llega»: el aviso en el celular y la tarjeta en «Avisos» de Divoox Driver con su botón.',
        'Así le llega al conductor, en el celular y en «Avisos».',
      ),
      cap(
        'enviar',
        'es',
        'La ventana «Enviar el aviso» con «Ahora» o «Programar» y la casilla para escribir el número de conductores.',
        'Para mandarlo a muchos, se escribe el número exacto.',
      ),
      cap(
        'historial',
        'es',
        'La lista de avisos: un borrador con la marca «Novedad del tren», uno programado y uno enviado con sus cifras.',
        'Borradores, programados y enviados, con lo que pasó con cada uno.',
      ),
      cap(
        'celular',
        'es',
        'La pantalla «Avisos a conductores» abierta en un celular.',
        'También se usa desde el celular.',
      ),
    ],
    preguntas: [
      '¿Cómo mando un aviso a todos los conductores?',
      '¿Cómo aviso a los conductores de una sola ciudad?',
      '¿Cómo programo un aviso para mañana?',
      '¿Cómo aviso a los que tienen la app vieja?',
      '¿Cuántos conductores abrieron el aviso?',
      '¿Qué es un borrador «Novedad del tren»?',
    ],
    pasos: [
      'Abre «Avisos a conductores» en el menú, en Personas.',
      'Escribe el título y el mensaje en español y en inglés.',
      'Elige a quién le llega: país, ciudad y, si hace falta, la versión de la app.',
      'Si quieres, agrega una imagen y un botón. Mira «Así le llega».',
      'Toca «Guardar y enviar…».',
      'Elige «Ahora» o «Programar» con la fecha y la hora de la ciudad.',
      'Confirma (si son muchos, escribe el número de conductores) y toca «Sí, enviarlo».',
    ],
    nota: 'Lo que sale al celular no se puede borrar. Revisa los dos idiomas antes de enviar.',
  },
  en: {
    id: 'driver-notices',
    titulo: 'Driver notices',
    resumen:
      'This is where you send an update to drivers: it reaches their phone and stays in “Inbox” in Divoox Driver. You can send it to everyone, to a country, to a city or to drivers on a certain app version.',
    explicacion: [
      'Where it is: in the menu, under People, “Driver notices.” Anyone with marketing permission sees it: view to look, edit to write drafts and send to send them.',
      'How to write it: title and message in Spanish and in English. Each driver gets it in their account’s language. The title has up to 60 characters and the message up to 500; the phone shows the beginning and “Inbox” shows the full text. You can add an image and a button that opens a Driver screen (add balance, change photo, documents, vehicle, team, help or update the app). Never name providers or write private data: the screen blocks it.',
      'Who gets it: all drivers, a country, a city, and also those on a Driver version older than a number, or that version or newer (useful for “update the app”). While you write, you see below how many drivers that is and how many have notifications on.',
      '“How it looks”: on the right you see the notice as it shows on the phone and as it stays in “Inbox.” Use “Español” and “English” to switch language.',
      'Draft first: every notice is saved as a draft. Nothing goes out until you click “Send…” and confirm. When sending you choose “Now” or “Schedule” with the city’s date and time (if it goes to every city, you choose which time zone). You can schedule up to 30 days ahead, and a scheduled notice can be canceled while it hasn’t gone out.',
      `Confirmation: if it goes to ${UMBRAL_CONFIRMAR_AVISO} drivers or more, you have to type the exact number to send it. If the number changed since the window opened, the screen asks you to confirm again.`,
      `To avoid bothering them: each driver gets at most ${TOPE_AVISOS_GENERALES_DIA} notices on the phone in 24 hours. Anything past that doesn’t ring, but still stays in “Inbox.” The “Urgent” box skips that limit: use it only for something that cannot wait.`,
      'A notice goes out to 40 drivers per minute: 200 drivers get it in about five minutes. This is on purpose, so hundreds of Driver apps don’t open at the same time and the service stays fast for everyone. While it goes out, the notice says “Going out in batches…”.',
      'Each sent notice’s numbers: Drivers (how many it was for), Sent to phone, Delivered (confirmed about 15 minutes after sending), Opened (opened in “Inbox” or by tapping the notification), Failed (after three tries) and Only in “Inbox” (drivers without notifications on or past the limit).',
      'Release updates: every time something that changes for drivers reaches production, a draft marked “Release update” shows up on its own. It never goes out by itself: review it, fix it if needed, and send or discard it.',
      'The Zone Manager: if Management turns on the “Send notices to drivers in their city” permission in “Manager permissions,” they see the “Notices” tab in their panel and can send notices only to drivers in their city, never urgent ones.',
    ],
    capturas: [
      cap(
        'formulario',
        'en',
        'The “Driver notices” screen with the title and message in Spanish and English, who gets it and the number of drivers.',
        'Write it in both languages and see below how many drivers get it.',
      ),
      cap(
        'vista-previa',
        'en',
        'The “How it looks” preview: the notice on the phone and the card in “Inbox” in Divoox Driver with its button.',
        'This is how the driver gets it, on the phone and in “Inbox.”',
      ),
      cap(
        'enviar',
        'en',
        'The “Send the notice” window with “Now” or “Schedule” and the box to type the number of drivers.',
        'To send it to many drivers, type the exact number.',
      ),
      cap(
        'historial',
        'en',
        'The list of notices: a draft marked “Release update,” a scheduled one and a sent one with its numbers.',
        'Drafts, scheduled and sent notices, with what happened to each one.',
      ),
      cap(
        'celular',
        'en',
        'The “Driver notices” screen open on a phone.',
        'It also works from a phone.',
      ),
    ],
    preguntas: [
      'How do I send a notice to all drivers?',
      'How do I notify drivers in just one city?',
      'How do I schedule a notice for tomorrow?',
      'How do I notify drivers on an old app version?',
      'How many drivers opened the notice?',
      'What is a “Release update” draft?',
    ],
    pasos: [
      'Open “Driver notices” in the menu, under People.',
      'Write the title and the message in Spanish and in English.',
      'Choose who gets it: country, city and, if needed, the app version.',
      'If you want, add an image and a button. Check “How it looks.”',
      'Click “Save and send…”.',
      'Choose “Now” or “Schedule” with the city’s date and time.',
      'Confirm (for many drivers, type the number of drivers) and click “Yes, send it.”',
    ],
    nota: 'What goes to the phone cannot be deleted. Check both languages before sending.',
  },
};
