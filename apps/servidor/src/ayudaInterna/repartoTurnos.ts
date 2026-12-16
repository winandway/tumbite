import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-TURNO-REPARTO (F0-2, 16 dic 2026) — todos los países. «Orden del reparto» en Configuración: el
 * interruptor que decide cómo se reparten los viajes y los pedidos de Comida que esperan conductor.
 * Ayuda INTERNA (no va a Docs públicos). Capturas: scripts/recorrido/capturas-reparto-turnos.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `reparto-turnos-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const repartoTurnosAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'dispatch-order',
    titulo: 'Orden del reparto: por turnos o por llegada',
    resumen:
      'El interruptor que decide en qué orden se buscan conductores para los viajes y los pedidos de Comida que esperan. Encendido, cada ciudad tiene su turno; apagado, se sigue el orden de llegada, como antes.',
    explicacion: [
      'Dónde está: Configuración, tarjeta «Orden del reparto». Tiene un solo interruptor y dice cuándo fue el último cambio.',
      'Qué es una vuelta: cada vez que alguien pide un viaje, que un conductor se libera, rechaza o suelta un viaje, y además cada minuto, el sistema busca conductor para lo que está esperando. Cada vuelta mira un número fijo de esperas, para no cargar la base.',
      'Encendido (lo normal y recomendado): si esperan más de las que caben en una vuelta, cada ciudad tiene su turno y la fila avanza sola cada minuto, así ninguna espera se queda sin mirar. Lo que disparó la vuelta, como el viaje que se acaba de pedir, siempre entra. El conductor que se libera ve primero lo que tiene cerca, de su ciudad y de su servicio, hasta quince kilómetros. Entre las elegidas, quien espera desde antes elige conductor primero.',
      'Apagado: se miran las esperas más viejas de todo el sistema, por orden de llegada, como antes. Sirve de vuelta atrás si el orden por turnos diera algún problema.',
      'Cuando caben todas las esperas en una vuelta, las dos formas hacen lo mismo: se miran todas, por orden de llegada.',
      'Cuándo vale: en la siguiente vuelta, en segundos, sin publicar ni compilar nada. No cambia quién puede recibir una oferta, ni las tarifas, ni el dinero de nadie: solo el orden en que se buscan conductores.',
      'Quién lo cambia: cualquiera del equipo con permiso de configuración. Cada cambio queda en la auditoría con quién lo hizo y cuándo. Quien solo puede ver, ve el interruptor sin poder tocarlo.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta «Orden del reparto» de Configuración con su explicación y el interruptor encendido: «Por turnos entre ciudades (recomendado)».',
        'Encendido: cada ciudad tiene su turno.',
      ),
      cap(
        'apagado',
        'es',
        'La misma tarjeta con el interruptor apagado, «Por orden de llegada (como antes)», la fecha del último cambio y el mensaje verde de que la siguiente vuelta ya usa ese orden.',
        'Apagado: vuelve al orden de llegada en la siguiente vuelta.',
      ),
    ],
    preguntas: [
      '¿Qué hace el interruptor «Orden del reparto»?',
      '¿Cómo vuelvo al orden de antes del reparto?',
      '¿Por qué un viaje nuevo recibe conductor antes que otros que esperan lejos?',
    ],
    pasos: [
      'Abre Configuración y baja a «Orden del reparto».',
      'Toca el interruptor: encendido reparte por turnos entre ciudades; apagado, por orden de llegada.',
      'Espera el mensaje verde: la siguiente vuelta ya usa el orden elegido.',
    ],
    nota: 'El orden por turnos es el recomendado. Si lo apagas por un problema, avisa a Gerencia en el momento.',
  },
  en: {
    id: 'dispatch-order',
    titulo: 'Dispatch order: by turns or by arrival',
    resumen:
      'The switch that decides in which order drivers are searched for the rides and Food orders that are waiting. On, every city gets its turn; off, arrival order is followed, as before.',
    explicacion: [
      'Where it is: Settings, the “Dispatch order” card. It has a single switch and shows when it was last changed.',
      'What a round is: every time someone requests a ride, a driver becomes free, declines or releases a ride, and also every minute, the system looks for a driver for whatever is waiting. Each round looks at a fixed number of waits, so the database is not overloaded.',
      'On (the normal, recommended setting): if more are waiting than fit in one round, every city gets its turn and the line moves forward by itself every minute, so no wait is left unseen. Whatever triggered the round, such as the ride just requested, always gets in. A driver who becomes free sees first what is nearby, in their city and service, up to fifteen kilometers. Among the chosen ones, whoever has waited longest picks a driver first.',
      'Off: the oldest waits in the whole system are looked at, by arrival order, as before. It is the way back if the turn-based order ever caused a problem.',
      'When all the waits fit in one round, both settings do the same thing: all of them are looked at, by arrival order.',
      'When it applies: on the next round, within seconds, with no release or build. It does not change who can receive an offer, the fares or anyone’s money: only the order in which drivers are searched.',
      'Who can change it: anyone on the team with settings permission. Every change is kept in the audit log with who made it and when. People who can only view see the switch but can’t touch it.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The “Dispatch order” card in Settings with its explanation and the switch on: “By turns across cities (recommended).”',
        'On: every city gets its turn.',
      ),
      cap(
        'apagado',
        'en',
        'The same card with the switch off, “By arrival order (as before),” the date of the last change and the green message saying the next round already uses that order.',
        'Off: back to arrival order on the next round.',
      ),
    ],
    preguntas: [
      'What does the “Dispatch order” switch do?',
      'How do I go back to the previous dispatch order?',
      'Why does a new ride get a driver before others waiting far away?',
    ],
    pasos: [
      'Open Settings and scroll to “Dispatch order.”',
      'Click the switch: on dispatches by turns across cities; off, by arrival order.',
      'Wait for the green message: the next round already uses the chosen order.',
    ],
    nota: 'The turn-based order is the recommended one. If you turn it off because of a problem, tell management right away.',
  },
};
