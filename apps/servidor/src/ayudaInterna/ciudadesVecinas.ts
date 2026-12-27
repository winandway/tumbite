import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CIUDADES-VECINAS (27 dic 2026) — todos los países. «Ciudades que comparten conductores» en
 * Configuración. Ayuda INTERNA (no va a Docs públicos). Capturas:
 * scripts/recorrido/capturas-ciudades-vecinas.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `ciudades-vecinas-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const ciudadesVecinasAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'cities-sharing-drivers',
    titulo: 'Ciudades que comparten conductores',
    resumen:
      'Un interruptor por pareja de ciudades. Encendido, los viajes de Moto y Carro de una ciudad también le llegan al conductor cercano de la otra.',
    explicacion: [
      'Dónde está: Configuración, tarjeta «Ciudades que comparten conductores».',
      'Para qué sirve: dos ciudades pegadas, con conductores que van y vienen. Sin la pareja, un viaje solo se ofrece a los conductores que están en esa ciudad, aunque haya otro más cerca del lado de allá.',
      'Encendida: vale en los dos sentidos. Gana el conductor más cercano, sea de la ciudad que sea.',
      'Lo que no cambia: la distancia máxima a la recogida ni cómo se calculan el precio y la comisión, que son los de la ciudad donde se pide el viaje. La pareja no le cambia la ciudad a nadie: esa la sigue decidiendo su ubicación, como siempre.',
      'El Gerente cobra por los conductores de su equipo, hagan el viaje en la ciudad que lo hagan. Si uno de ellos hace un viaje en la ciudad de al lado, la parte es de su Gerente.',
      'Bonos por meta: cada conductor cobra solo los de la ciudad donde está registrado, y sus viajes en la ciudad de al lado también le cuentan para esa meta. Esto sigue así aunque después apagues la pareja.',
      'Consejo: no pongas metas con fechas que se crucen en dos ciudades unidas. Si un conductor cambia de ciudad varias veces en esos días, un viaje podría contarle en las dos.',
      'Los días sin cobro del Conductor Fundador van con el conductor: valen también en los viajes de la otra ciudad.',
      'Solo Moto y Carro. Envíos, Carga, Comida, Camiones y Ambulancia siguen cada uno en su ciudad.',
      'Las dos ciudades tienen que tener el servicio abierto: si una lo cierra, dejan de compartirlo hasta que lo abra otra vez.',
      'Cuándo vale: en segundos, sin publicar nada. Cada cambio queda en la auditoría con quién lo hizo.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta «Ciudades que comparten conductores» sin parejas, con las dos listas para elegir ciudad.',
        'De fábrica, ninguna ciudad comparte conductores.',
      ),
      cap(
        'encendida',
        'es',
        'La misma tarjeta con una pareja de ciudades encendida y el mensaje verde de que ya comparten conductores.',
        'Con la pareja encendida, el viaje va al conductor más cercano de las dos.',
      ),
    ],
    preguntas: [
      '¿Cómo hago que dos ciudades vecinas compartan conductores?',
      '¿Cambia el precio cuando el conductor es de la ciudad vecina?',
      '¿Por qué un viaje no le llega al conductor de la ciudad de al lado?',
    ],
    pasos: [
      'Abre Configuración y baja a «Ciudades que comparten conductores».',
      'Elige la primera y la segunda ciudad y toca «Compartir conductores».',
      'Para dejar de compartir, apaga el interruptor de esa pareja.',
    ],
    nota: 'La distancia máxima no crece: si las dos ciudades están lejos una de otra, encender la pareja cambia poco.',
  },
  en: {
    id: 'cities-sharing-drivers',
    titulo: 'Cities that share drivers',
    resumen:
      'One switch per pair of cities. On, Moto and Car rides from one city also reach the nearby driver from the other.',
    explicacion: [
      'Where it is: Settings, the “Cities that share drivers” card.',
      'What it is for: two cities side by side, with drivers who come and go. Without the pair, a ride is only offered to drivers who are in that city, even if another one is closer on the other side.',
      'On: it works both ways. The closest driver wins, whichever city they are from.',
      'What does not change: the maximum distance to the pickup, or how the fare and the commission are calculated; they are those of the city where the ride is requested. The pair does not change anyone’s city: their location still decides it, as always.',
      'A Manager earns from the drivers on their team, whichever city the ride is in. If one of them takes a ride in the city next door, the share goes to their own Manager.',
      'Bonus goals: each driver earns only the ones from the city where they are registered, and their rides in the city next door count toward that goal too. This stays that way even if you turn the pair off later.',
      'Tip: do not run goals with overlapping dates in two paired cities. If a driver changes city several times in those days, one ride could count in both.',
      'A Founding Driver’s commission-free days go with the driver: they also apply to rides in the other city.',
      'Moto and Car only. Packages, Cargo, Food, Trucks and Ambulance stay within each city.',
      'Both cities must have the service open: if one closes it, they stop sharing it until it opens again.',
      'When it applies: within seconds, with no release. Every change is kept in the audit log with who made it.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The “Cities that share drivers” card with no pairs and the two lists to choose a city.',
        'By default, no city shares drivers.',
      ),
      cap(
        'encendida',
        'en',
        'The same card with one pair of cities on and the green message saying they now share drivers.',
        'With the pair on, the ride goes to the closest driver of the two.',
      ),
    ],
    preguntas: [
      'How do I make two neighboring cities share drivers?',
      'Does the fare change when the driver is from the neighboring city?',
      'Why doesn’t a ride reach the driver from the city next door?',
    ],
    pasos: [
      'Open Settings and scroll to “Cities that share drivers.”',
      'Choose the first and the second city and click “Share drivers.”',
      'To stop sharing, turn that pair’s switch off.',
    ],
    nota: 'The maximum distance does not grow: if the two cities are far apart, turning the pair on changes little.',
  },
};
