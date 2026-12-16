import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-ANUNCIOS-CON-TOPE (16 dic 2026, Richard) — todos los países. «Anuncios emergentes» en
 * Configuración: el interruptor de cada anuncio, su alcance, su tope por persona y su fecha de fin.
 * Ayuda INTERNA (no va a Docs públicos).
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `anuncios-internos-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const anunciosInternosAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'popup-announcements-limits',
    titulo: 'Anuncios emergentes: interruptor, topes y alcance',
    resumen:
      'La ventana que sale encima al abrir la web o una app. Cada anuncio tiene un interruptor para apagarlo al instante, un tope por persona, una meta de personas y una fecha de fin.',
    explicacion: [
      'Dónde está: Configuración, tarjeta «Anuncios emergentes». Hay una ficha por anuncio con su título, si está saliendo ahora, su interruptor, cuántas personas lo vieron, su tope por persona, sus fechas y dónde sale (web pública, Divoox Driver o la app Divoox).',
      'El interruptor: apagarlo lo saca de la web y de las apps en menos de un minuto, sin compilar nada. Encenderlo lo vuelve a mostrar con sus mismos topes; a quien ya lo vio dos veces o lo cerró, no le vuelve a salir.',
      'El tope por persona: cada anuncio sale como mucho dos veces a la misma persona y nunca dos días seguidos. Si la persona lo cierra o toca su botón, no le vuelve a salir. Esto se cuenta en su celular o en su navegador, sin escribir en la base.',
      'El alcance: la primera vez que una persona lo ve, se cuenta una sola vez, con un número al azar de su aparato (nunca su nombre ni su cuenta). Al llegar a la meta, el anuncio se apaga solo y la ficha dice «Meta cumplida». Los buscadores y robots no cuentan.',
      'La fecha de fin: todo anuncio la tiene. Ese día ya no sale y la ficha dice «Terminó su fecha». Un anuncio vencido no se puede encender.',
      'Qué anuncios hay: el texto, las fechas, los topes y dónde sale se deciden con Gerencia y se cargan en el sistema; aquí se ven y se apagan. Por regla de Richard, ningún anuncio emergente existe sin tope, meta, interruptor y fecha de fin.',
      'Quién lo cambia: cualquiera del equipo con permiso de configuración. Quien solo puede ver, ve el interruptor apagado.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta «Anuncios emergentes» de Configuración con la ficha del anuncio para restaurantes: «Saliendo ahora», el interruptor encendido, cuántas personas lo vieron, el tope por persona, las fechas y dónde sale.',
        'Una ficha por anuncio, con su interruptor y sus topes.',
      ),
      cap(
        'apagado',
        'es',
        'La misma ficha con el interruptor apagado, el estado «Apagado por el equipo» y el mensaje verde «Apagado. Deja de salir en menos de un minuto».',
        'Al apagarlo, deja de salir en menos de un minuto.',
      ),
    ],
    preguntas: [
      '¿Cómo apago un anuncio que sale en la web?',
      '¿Cuántas veces ve una persona el mismo anuncio?',
      '¿Cuántas personas vieron el anuncio?',
      '¿Por qué un anuncio ya no sale?',
    ],
    pasos: [
      'Abre Configuración y baja a «Anuncios emergentes».',
      'Busca la ficha del anuncio.',
      'Toca el interruptor para apagarlo (o encenderlo).',
      'Espera el mensaje verde: en menos de un minuto deja de salir (o vuelve a salir) en la web y en las apps.',
    ],
    nota: 'Si un anuncio molesta o no tiene sentido, se apaga primero y se pregunta después.',
  },
  en: {
    id: 'popup-announcements-limits',
    titulo: 'Pop-up announcements: switch, limits and reach',
    resumen:
      'The window shown on top when opening the website or an app. Each announcement has a switch to turn it off at once, a per-person limit, an audience goal and an end date.',
    explicacion: [
      'Where it is: Settings, the “Pop-up announcements” card. There is one entry per announcement with its title, whether it is showing now, its switch, how many people saw it, its per-person limit, its dates and where it shows (public website, Divoox Driver or the Divoox app).',
      'The switch: turning it off removes it from the website and the apps in under a minute, with no new build. Turning it on shows it again with the same limits; people who already saw it twice or closed it won’t see it again.',
      'The per-person limit: each announcement shows at most twice to the same person and never two days in a row. If the person closes it or taps its button, it never shows to them again. This is counted on their phone or browser, without writing to the database.',
      'The reach: the first time a person sees it, it is counted once, with a random number from their device (never their name or account). When it reaches the goal, the announcement turns off by itself and the entry says “Goal reached.” Search engines and bots don’t count.',
      'The end date: every announcement has one. On that day it no longer shows and the entry says “End date passed.” An expired announcement can’t be turned on.',
      'Which announcements exist: the text, dates, limits and where it shows are decided with management and loaded into the system; here you see them and turn them off. By Richard’s rule, no pop-up announcement exists without a limit, a goal, a switch and an end date.',
      'Who can change it: anyone on the team with settings permission. People who can only view see the switch disabled.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The “Pop-up announcements” card in Settings with the restaurant announcement: “Showing now,” the switch on, how many people saw it, the per-person limit, the dates and where it shows.',
        'One entry per announcement, with its switch and limits.',
      ),
      cap(
        'apagado',
        'en',
        'The same entry with the switch off, the status “Turned off by the team” and the green message “Off. It stops showing in under a minute.”',
        'Once off, it stops showing in under a minute.',
      ),
    ],
    preguntas: [
      'How do I turn off an announcement on the website?',
      'How many times does a person see the same announcement?',
      'How many people saw the announcement?',
      'Why is an announcement no longer showing?',
    ],
    pasos: [
      'Open Settings and scroll to “Pop-up announcements.”',
      'Find the announcement’s entry.',
      'Click the switch to turn it off (or on).',
      'Wait for the green message: within a minute it stops (or starts) showing on the website and in the apps.',
    ],
    nota: 'If an announcement is annoying or makes no sense, turn it off first and ask afterwards.',
  },
};
