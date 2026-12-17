import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-PREGUNTA-CORTA (F0-6, 16 dic 2026) — todos los países. «Pregunta corta de las apps» en
 * Configuración: por app y por ciudad, si las apps preguntan solo «¿hay algo nuevo?» cada pocos
 * segundos. Ayuda INTERNA (no va a Docs públicos). Capturas: scripts/recorrido/capturas-pregunta-corta.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `pregunta-corta-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const preguntaCortaAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'apps-quick-check',
    titulo: 'Pregunta corta de las apps: por app y por ciudad',
    resumen:
      'Encendida, cada app pregunta cada cinco segundos solo «¿hay algo nuevo?» y pide todo lo demás cuando algo cambió o cada minuto. Se enciende por app y por ciudad. Apagada, la app pregunta todo cada vez, como antes.',
    explicacion: [
      'Dónde está: Configuración, tarjeta «Pregunta corta de las apps». Tiene un bloque por app: Divoox Driver, la app del restaurante, el panel web del restaurante y la app Divoox para seguir un pedido o un viaje.',
      'Qué hace: con la pregunta corta, el teléfono pregunta cada cinco segundos solo si hay algo nuevo para él. Si no hay nada, la respuesta es mínima. Si llegó una oferta, cambió un pedido o pasó un minuto, pide todo lo demás. Así cada teléfono le cuesta mucho menos a la base.',
      'Las ofertas no tardan más: la pregunta corta reparte igual que antes. Si el conductor está libre y hay un pedido o un viaje para él, se le ofrece en esa misma pregunta.',
      'Cada bloque tiene tres opciones: apagada (como antes), solo en las ciudades que marques, o en todas las ciudades. Después de elegir, toca «Guardar». Apagarla vale en la siguiente pregunta de cada teléfono, en segundos; al encenderla, cada teléfono la retoma en menos de un minuto. No hace falta publicar ni compilar nada.',
      'Solo la usan las versiones de las apps que ya la conocen. Las versiones anteriores siguen preguntando todo, como antes, aunque esté encendida. El panel web del restaurante la conoce apenas se publica.',
      'Vuelta atrás: elegir «Apagada (como antes)» y guardar. La app vuelve a preguntar todo cada vez desde la siguiente pregunta, sin actualizar nada en el teléfono.',
      'Quién la cambia: cualquiera del equipo con permiso de configuración. Cada cambio queda en la auditoría con quién lo hizo, qué app y cuándo. Quien solo puede ver, ve las opciones sin poder tocarlas.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta «Pregunta corta de las apps» de Configuración con su explicación y las cuatro apps apagadas.',
        'Nace apagada en todas las apps.',
      ),
      cap(
        'ciudad',
        'es',
        'El bloque de Divoox Driver con «Solo en estas ciudades» elegido, una ciudad marcada y el mensaje verde de que vale desde la siguiente pregunta.',
        'Encendida para Driver en una ciudad.',
      ),
    ],
    preguntas: [
      '¿Qué es la pregunta corta de las apps?',
      '¿Cómo enciendo la pregunta corta solo en una ciudad?',
      '¿Cómo vuelvo a que las apps pregunten como antes?',
    ],
    pasos: [
      'Abre Configuración y baja a «Pregunta corta de las apps».',
      'En el bloque de la app, elige apagada, solo en estas ciudades o en todas las ciudades.',
      'Si elegiste ciudades, marca al menos una.',
      'Toca «Guardar» y espera el mensaje verde: vale desde la siguiente pregunta.',
    ],
    nota: 'Se enciende primero en una ciudad y se mira cómo va antes de abrirla a más. Si la apagas por un problema, avisa a Gerencia en el momento.',
  },
  en: {
    id: 'apps-quick-check',
    titulo: 'Apps’ quick check: per app and per city',
    resumen:
      'On, each app asks every five seconds only “is there anything new?” and fetches everything else when something changed or every minute. It is turned on per app and per city. Off, the app asks for everything every time, as before.',
    explicacion: [
      'Where it is: Settings, the “Apps’ quick check” card. It has one block per app: Divoox Driver, the restaurant app, the restaurant web panel and the Divoox app for tracking an order or a ride.',
      'What it does: with the quick check, the phone asks every five seconds only whether there is anything new for it. If there is nothing, the answer is tiny. If an offer arrived, an order changed or a minute went by, it fetches everything else. Each phone then costs the database far less.',
      'Offers are not slower: the quick check dispatches just like before. If the driver is free and there is an order or a ride for them, it is offered in that same check.',
      'Each block has three options: off (as before), only in the cities you check, or in every city. After choosing, click “Save.” Turning it off applies on each phone’s next check, within seconds; after turning it on, each phone picks it up in under a minute. No release or build is needed.',
      'Only app versions that already know it use it. Earlier versions keep asking for everything, as before, even if it is on. The restaurant web panel knows it as soon as it is released.',
      'Way back: choose “Off (as before)” and save. The app goes back to asking for everything from the next check, with nothing to update on the phone.',
      'Who can change it: anyone on the team with settings permission. Every change is kept in the audit log with who made it, which app and when. People who can only view see the options but can’t touch them.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The “Apps’ quick check” card in Settings with its explanation and the four apps off.',
        'It starts off in every app.',
      ),
      cap(
        'ciudad',
        'en',
        'The Divoox Driver block with “Only in these cities” chosen, one city checked and the green message saying it applies from the next check.',
        'On for Driver in one city.',
      ),
    ],
    preguntas: [
      'What is the apps’ quick check?',
      'How do I turn on the quick check in only one city?',
      'How do I make the apps ask as before?',
    ],
    pasos: [
      'Open Settings and scroll to “Apps’ quick check.”',
      'In the app’s block, choose off, only in these cities or in every city.',
      'If you chose cities, check at least one.',
      'Click “Save” and wait for the green message: it applies from the next check.',
    ],
    nota: 'Turn it on in one city first and watch how it goes before opening it to more. If you turn it off because of a problem, tell management right away.',
  },
};
