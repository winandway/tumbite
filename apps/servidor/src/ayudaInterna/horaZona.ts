import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-ZONA-HORA-ESTADO (26 dic 2026, Gerencia) — todos los países. Ayuda INTERNA del equipo: la hora y la
 * cobertura de una ciudad en su tarjeta de Zonas. La tabla está en `horaPorEstado.ts` (compartido).
 * Capturas: scripts/recorrido/capturas-hora-zona.mjs, en español con Miami y en inglés con Novi, Michigan.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `hora-zona-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const horaZonaAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'city-time-zone',
    titulo: 'Zonas: la hora y la cobertura de una ciudad, y cómo corregirlas',
    resumen:
      'Cada ciudad tiene su zona horaria, su radio y su punto central en su tarjeta de Zonas. Si algo está mal, se corrige ahí mismo, sin tocar lo demás.',
    explicacion: [
      'Dónde está: en «Zonas», en la tarjeta de cada ciudad, el renglón «Zona horaria». Debajo salen el radio en kilómetros y el punto central.',
      'Con qué hora nace una ciudad: en Estados Unidos, con la de su estado, la cree el equipo o se abra sola. En los demás países, con la de su país. Si el equipo escribe otra al crearla, manda la escrita.',
      'Hay estados de Estados Unidos con dos horas, como Florida, Texas, Tennessee o Michigan. Ahí elegimos por el punto central de la ciudad, y es una aproximación: cerca de la línea puede fallar. Por eso la tarjeta te pide confirmarla. El aviso se queda siempre en esos estados; si la hora es la correcta, no hagas nada.',
      'Si la tarjeta dice «Por su estado debería ser…», la hora guardada no es la de ese estado. Compruébala y corrígela. Si dice «Por su ubicación podría ser…», no estamos seguros: compruébala antes de tocarla. Le puede pasar a una ciudad creada antes de este cambio: esas no se corrigen solas.',
      'Para corregir: toca «Corregir hora o cobertura» y escribe solo lo que cambia. Las casillas enseñan en gris lo que hay hoy. Lo que dejes vacío se queda como está. El idioma, la moneda, el estado y si está activa no se tocan desde aquí.',
      'La zona horaria se elige de la lista, con su nombre completo, como America/Chicago. Un nombre que no existe no se guarda. La latitud y la longitud van juntas: con una sola, no se guarda nada.',
      'Cuidado con el radio y el punto: cambian hasta dónde llega la ciudad. La hora cambia a qué hora empieza y termina el día de esa ciudad, por ejemplo en sus cortes y sus horarios.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta de Miami en Zonas con su zona horaria, su radio, su centro y el aviso de confirmar la hora.',
        'La hora y la cobertura están en la tarjeta de cada ciudad.',
      ),
      cap(
        'corregir',
        'es',
        'El formulario «Corregir hora o cobertura» con la zona horaria escrita y las demás casillas vacías, con lo de hoy en gris.',
        'Escribe solo lo que cambia; lo vacío se queda como está.',
      ),
    ],
    preguntas: [
      '¿Cómo corrijo la hora de una ciudad?',
      '¿Cómo cambio el radio de una ciudad sin tocar lo demás?',
      '¿Con qué hora nace una ciudad de Estados Unidos?',
      '¿Por qué me pide confirmar la hora?',
    ],
    pasos: [
      'Abre «Zonas» y busca la tarjeta de la ciudad.',
      'Mira el renglón «Zona horaria» y el aviso de debajo, si sale.',
      'Toca «Corregir hora o cobertura».',
      'Elige la zona horaria de la lista, o escribe el radio o el punto nuevos. Deja vacío lo que no cambia.',
      'Toca «Guardar cambios» y comprueba en la tarjeta que quedó.',
    ],
    nota: 'Desde aquí no se cambian la moneda ni el país de una ciudad: el sistema lo rechaza y no guarda nada.',
  },
  en: {
    id: 'city-time-zone',
    titulo: 'Zones: a city’s time zone and coverage, and how to fix them',
    resumen:
      'Every city has its time zone, radius and center point on its card in Zones. If something is wrong, fix it right there without touching the rest.',
    explicacion: [
      'Where it is: in “Zones,” on each city’s card, the “Time zone” line. Below it you see the radius in kilometers and the center point.',
      'Which time zone a city starts with: in the United States, its state’s, whether the team creates it or it opens on its own. In other countries, its country’s. If the team types a different one when creating it, that one is used.',
      'Some states have two time zones, like Michigan, Florida, Texas or Tennessee. There we choose by the city’s center point, and it is an approximation: near the line it can be wrong. That is why the card asks you to confirm it. The message always stays in those states; if the time zone is right, do nothing.',
      'If the card says “Based on its state, it should be…,” the saved time zone is not that state’s. Check it and fix it. If it says “Based on its location, it could be…,” we are not sure: check before you change it. It can happen to a city created before this change: those are not fixed on their own.',
      'To fix it: tap “Fix time zone or coverage” and type only what changes. The boxes show today’s values in gray. Anything left empty stays as it is. The language, currency, state and whether it is active are not touched from here.',
      'Pick the time zone from the list, with its full name, like America/Chicago. A name that does not exist is not saved. Latitude and longitude go together: with only one, nothing is saved.',
      'Be careful with the radius and the point: they change how far the city reaches. The time zone changes when that city’s day starts and ends, for example in its daily totals and schedules.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The Novi card in Zones with its time zone, radius, center and the message to confirm the time zone.',
        'The time zone and coverage are on each city’s card.',
      ),
      cap(
        'corregir',
        'en',
        'The “Fix time zone or coverage” form with the time zone typed and the other boxes empty, showing today’s values in gray.',
        'Type only what changes; anything empty stays as it is.',
      ),
    ],
    preguntas: [
      'How do I fix a city’s time zone?',
      'How do I change a city’s radius without touching the rest?',
      'Which time zone does a city in the United States start with?',
      'Why does it ask me to confirm the time zone?',
    ],
    pasos: [
      'Open “Zones” and find the city’s card.',
      'Look at the “Time zone” line and the message below it, if there is one.',
      'Tap “Fix time zone or coverage.”',
      'Pick the time zone from the list, or type the new radius or point. Leave empty what does not change.',
      'Tap “Save changes” and check on the card that it was saved.',
    ],
    nota: 'A city’s currency and country can’t be changed from here: the system rejects it and saves nothing.',
  },
};
