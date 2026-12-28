import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-DESPERTAR-NO-APAGA (28 dic 2026) — todos los países · Driver Android. La tarjeta «Aviso que revive la
 * ubicación de Driver» de Configuración. Ayuda INTERNA (no va a Docs públicos).
 */
const cap = (idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `despertar-rastreo-tarjeta-${idioma}.webp`,
  alt,
  pie,
});

export const despertarRastreoAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'location-restore-alert',
    titulo: 'Aviso que revive la ubicación de Driver',
    resumen:
      'Un aviso silencioso para el teléfono de un conductor en línea que dejó de mandar su ubicación. Se enciende por ciudades y se apaga con un toque.',
    explicacion: [
      'Qué hace: a los cinco minutos sin ubicación, y después cada quince, el teléfono recibe un aviso que no se ve ni suena, para que Driver vuelva a enviarla.',
      'A quién le sirve: solo a teléfonos Android con Driver 0.1.200 o más nueva. A los demás no les llega.',
      'Lo que no puede: si el conductor forzó la detención de Driver en los ajustes del teléfono, el aviso no llega. Android también puede negarse a levantar la ubicación.',
      'Si la tarjeta dice que no pudo leer cómo está, no lo des por apagado: toca «Leer otra vez». «Apagar» funciona también en ese caso.',
    ],
    capturas: [
      cap(
        'es',
        'La tarjeta «Aviso que revive la ubicación de Driver» de Configuración, con el estado de ahora, el botón rojo «Apagar» y las tres opciones.',
        'Arriba, cómo está ahora según el servidor; «Apagar» está siempre a la vista.',
      ),
    ],
    preguntas: [
      '¿Cómo apago el aviso que revive la ubicación?',
      '¿Por qué a un conductor no le llega el aviso que revive la ubicación?',
    ],
    pasos: [
      'Abre Configuración y baja a «Aviso que revive la ubicación de Driver».',
      'Para encenderlo, elige «Solo estas ciudades», marca las ciudades y toca «Guardar».',
      'Para apagarlo, toca «Apagar». Vale en un minuto.',
    ],
    nota: 'No lo enciendas sin el visto de Gerencia: antes hay que probarlo en un teléfono real y empezar por una sola ciudad.',
  },
  en: {
    id: 'location-restore-alert',
    titulo: 'Alert that restores Driver’s location',
    resumen:
      'A silent alert for the phone of an online driver who stopped sending their location. It is turned on by city and turned off with one tap.',
    explicacion: [
      'What it does: after five minutes without a location, and every fifteen after that, the phone gets an alert that is neither seen nor heard, so Driver starts sending it again.',
      'Who it works for: only Android phones with Driver 0.1.200 or newer. Others do not get it.',
      'What it can’t do: if the driver force-stopped Driver in the phone’s settings, the alert does not arrive. Android can also refuse to restart location.',
      'If the card says it could not read the current setting, don’t assume it is off: tap “Read again.” “Turn off” works in that case too.',
    ],
    capturas: [
      cap(
        'en',
        'The “Alert that restores Driver’s location” card in Configuration, with the current setting, the red “Turn off” button and the three options.',
        'At the top, the current setting according to the server; “Turn off” is always in view.',
      ),
    ],
    preguntas: [
      'How do I turn off the alert that restores location?',
      'Why doesn’t a driver get the alert that restores location?',
    ],
    pasos: [
      'Open Configuration and scroll down to “Alert that restores Driver’s location.”',
      'To turn it on, choose “Only these cities,” check the cities and tap “Save.”',
      'To turn it off, tap “Turn off.” It applies within a minute.',
    ],
    nota: 'Don’t turn it on without management’s approval: it must first be tested on a real phone, starting with a single city.',
  },
};
