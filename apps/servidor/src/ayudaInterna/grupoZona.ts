import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-BIENVENIDA-GRUPO-ZONA (9 dic 2026, orden de Richard para el arranque de Valencia, Maracay y El
 * Vigía) — todos los países. El grupo de WhatsApp de cada zona desde la ficha de la zona: con enlace,
 * el conductor que se registra ahí ve una sola vez la bienvenida con «Entrar al grupo». Ayuda INTERNA (en
 * Docs públicos solo va lo que ven el conductor y el Gerente). C-GRUPO-SOLO-CONDUCTORES (14 dic 2026): los
 * clientes nunca lo ven.
 *
 * Capturas en la carpeta privada (~/Divoox-privado/ayuda-interna/capturas), tomadas con
 * `scripts/docs/capturar-bienvenida-grupo.mjs` contra el servidor local.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `grupo-zona-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const grupoZonaAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'zone-whatsapp-group',
    titulo: 'Grupo de WhatsApp de la zona (bienvenida al registrarse)',
    resumen:
      'Cada zona tiene un grupo de WhatsApp. Es un grupo de conductores y gerentes. Con el enlace cargado, el conductor que se registra en esa zona ve una sola vez en Divoox Driver la bienvenida «Te damos la bienvenida a Divoox en <ciudad>» con «Entrar al grupo». Sin enlace, la bienvenida no sale.',
    explicacion: [
      'Para qué sirve: en el arranque de una ciudad, la bienvenida lleva a los conductores nuevos al grupo de su zona, donde el Gerente de Zona les explica cómo empezar.',
      'Dónde está: Sistema y configuración, «Zonas». En la ficha de cada zona, abajo, «Grupo de WhatsApp de la zona». Dice qué grupo tiene hoy y quién lo cargó: el Gerente de Zona o el equipo de Divoox.',
      'Solo se acepta un enlace de invitación de grupo, que empieza con chat.whatsapp.com. El enlace de un chat (wa.me) no sirve y se dice al momento. Lo que viene después del enlace, como «?mode=…», se quita solo.',
      'El Gerente de Zona carga el mismo enlace en su panel, en «Datos para mi equipo», casilla «Grupo de WhatsApp de la zona». Es un solo enlace por zona: gana el último que se guardó, sea del Gerente o del equipo.',
      'Quién ve la bienvenida: los conductores de esa zona, en Divoox Driver, con la cuenta creada en los últimos treinta días, una sola vez. Los clientes nunca lo ven, ni en la app Divoox ni en la web: el servidor no les da el enlace. Si algún día hay un grupo de clientes, será otro enlace, aparte. Al tocar «Entrar al grupo» o «Ahora no» no vuelve a salir, en ningún teléfono ni en la web. Nunca le sale al propio Gerente ni a las cuentas internas.',
      'Después queda siempre a mano: en Divoox Driver, en Cuenta, «Grupo de tu zona», arriba de todo.',
      '«Quitar grupo» lo saca de la zona: desde ese momento la bienvenida deja de salir ahí, hasta que alguien cargue otro.',
      'Los tres grupos de la ciudad (C-GRUPOS-POR-PUBLICO, 14 dic 2026): en la misma ficha, debajo del de conductores, están «Grupo de clientes» y «Grupo de restaurantes y comercios», cada uno con su enlace aparte. El de clientes solo lo ven los clientes, en la app Divoox y en la web («Mi cuenta», «Grupo de clientes»). El de comercios solo lo ven los restaurantes y comercios, en Divoox Merchant («Más») y en el Inicio de su panel. Lo decide el servidor: un público nunca recibe el grupo de otro, y si falta el suyo no ve nada.',
      'El Gerente de Zona carga, cambia y quita los dos grupos nuevos en «Datos para mi equipo». Mientras falten, su panel le muestra las tareas «Carga el grupo de clientes» y «Carga el grupo de comercios», y a las 72 horas sin cargar le llegan al equipo central.',
    ],
    capturas: [
      cap(
        'superadmin',
        'es',
        'La ficha de la zona en «Zonas» con «Grupo de WhatsApp de la zona»: el grupo de hoy y quién lo cargó, la casilla con el enlace validado y los botones «Guardar grupo» y «Quitar grupo».',
        'En la ficha de la zona: el grupo de hoy, quién lo cargó y la casilla para cambiarlo.',
      ),
    ],
    preguntas: [
      '¿Cómo pongo el grupo de WhatsApp de una ciudad?',
      '¿Por qué no sale la bienvenida en una zona?',
      '¿Quién ve la bienvenida del grupo?',
      '¿Qué pasa si el Gerente cambia el enlace?',
      '¿Cómo quito el grupo de una zona?',
    ],
    pasos: [
      'Abre Sistema y configuración, «Zonas», y busca la ficha de la zona.',
      'Baja hasta «Grupo de WhatsApp de la zona».',
      'Pega el enlace de invitación del grupo (empieza con chat.whatsapp.com).',
      'Toca «Guardar grupo». Desde ese momento, quien se registre en la zona ve la bienvenida.',
    ],
    nota: 'Si el Gerente de Zona ya lo cargó en su panel, aquí sale con «lo cargó el Gerente de Zona». No hace falta repetirlo.',
  },
  en: {
    id: 'zone-whatsapp-group',
    titulo: 'Zone WhatsApp group (welcome on sign-up)',
    resumen:
      'Each zone has a WhatsApp group. It is a group for drivers and managers. With the link added, every driver who signs up in that zone sees, in Divoox Driver, the "Welcome to Divoox in <city>" screen with "Join the group" once. Without a link, the welcome does not show.',
    explicacion: [
      'What it is for: when a city opens, the welcome takes new drivers to their zone group, where the Zone Manager explains how to get started.',
      'Where it is: System and settings, "Zones". On each zone card, at the bottom, "Zone WhatsApp group". It shows the group it has today and who added it: the Zone Manager or the Divoox team.',
      'Only a group invite link is accepted, starting with chat.whatsapp.com. A chat link (wa.me) does not work and you are told right away. Anything after the link, like "?mode=…", is removed on its own.',
      'The Zone Manager adds the same link in their panel, under "Details for my team", field "Zone WhatsApp group". There is one link per zone: the last one saved wins, whether it came from the Manager or the team.',
      'Who sees the welcome: drivers in that zone, in Divoox Driver, whose account was created in the last thirty days, once. Customers never see it, neither in the Divoox app nor on the web: the server does not give them the link. If there is ever a customer group, it will be a separate link. After "Join the group" or "Not now" it never shows again, on any phone or on the web. It never shows to the Manager themselves or to internal accounts.',
      'After that it is always at hand: in Divoox Driver, under Account, "Your zone group", at the top.',
      '"Remove group" takes it off the zone: from then on the welcome stops showing there, until someone adds another one.',
      'The city’s three groups (C-GRUPOS-POR-PUBLICO, Dec 14, 2026): on the same card, below the drivers group, are "Customer group" and "Restaurants and stores group", each with its own link. Only customers see the customer group, in the Divoox app and on the web ("My account", "Customer group"). Only restaurants and stores see the business group, in Divoox Merchant ("More") and on their panel Home. The server decides: an audience never gets another audience’s group, and if its own is missing it sees nothing.',
      'The Zone Manager adds, changes and removes the two new groups under "Details for my team". While they are missing, their panel shows the "Add the customer group" and "Add the business group" tasks, and after 72 hours they go to the central team.',
    ],
    capturas: [
      cap(
        'superadmin',
        'en',
        'The zone card under "Zones" with "Zone WhatsApp group": the current group and who added it, the field with the validated link and the "Save group" and "Remove group" buttons.',
        'On the zone card: the current group, who added it and the field to change it.',
      ),
    ],
    preguntas: [
      'How do I set the WhatsApp group of a city?',
      'Why is the welcome not showing in a zone?',
      'Who sees the group welcome?',
      'What happens if the Manager changes the link?',
      'How do I remove the group from a zone?',
    ],
    pasos: [
      'Open System and settings, "Zones", and find the zone card.',
      'Scroll down to "Zone WhatsApp group".',
      'Paste the group invite link (it starts with chat.whatsapp.com).',
      'Tap "Save group". From then on, whoever signs up in the zone sees the welcome.',
    ],
    nota: 'If the Zone Manager already added it in their panel, it shows here as "added by the Zone Manager". No need to add it again.',
  },
};
