import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-VERIFICACIONES-FLOTA (12 dic 2026, orden de Richard por Gerencia) — todos los países. Cómo leer la
 * franja de flota de Verificaciones: cuántos vehículos aprobados hay de cada grupo, cuántos conductores
 * están conectados ahora, cómo cuenta a quien tiene dos vehículos y cómo filtra la lista. Solo ayuda
 * interna: nunca va a las Docs públicas.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `verificaciones-flota-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const flotaVerificaciones: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'verifications-fleet',
    titulo: 'La flota en Verificaciones: cuántos hay y cuántos están conectados',
    resumen:
      'Arriba de Verificaciones hay una franja con una ficha por tipo de vehículo: motos, motocargas, motocarros, autos, camionetas y camiones. Cada ficha dice cuántos vehículos aprobados hay y cuántos conductores están conectados ahora. Sigue a la ciudad que tengas filtrada, así que sirve para saber a cuánta gente le llega una promoción antes de mandarla.',
    explicacion: [
      'La franja sigue a los filtros de la pantalla: el país, el estado y la ciudad del selector, «Dónde vive» y «Cuentas». Con «Todas las ciudades» cuenta todo lo que te toca ver. Si eliges una ciudad, el título dice «Flota · <ciudad>» y los números son solo de esa ciudad. Por defecto cuenta solo cuentas reales, nunca las de prueba.',
      'El número grande de cada ficha son VEHÍCULOS aprobados de cuentas activas. Quien tiene una moto y un auto aprobados sale en las dos fichas: una vez en «Motos» y una vez en «Autos».',
      '«Conectados» son PERSONAS conectadas en este momento. Cada conductor conectado cuenta una sola vez, en la ficha del vehículo con el que está trabajando ahora. Si tiene moto y auto y hoy salió con el auto, cuenta en «Autos» y no en «Motos». Así la suma de conectados de las fichas nunca cuenta dos veces a nadie.',
      'La primera ficha es el total, y cuenta personas: «19 conductores, 5 conectados». Quien tiene dos vehículos cuenta una sola vez. Por eso la suma de los números grandes puede ser mayor que el total de conductores.',
      'Los grupos: «Motos» junta motos y scooters. «Motocargas» son las motos de tres ruedas con cajón de carga (solo Venezuela): tienen su ficha aparte y no cuentan en «Motos». «Motocarros» son las motos de tres ruedas cerradas, con techo, que llevan pasajeros y carga (solo Venezuela), también con su ficha aparte. «Autos» son los sedanes y hatchback. «Camionetas» junta la camioneta de pasajeros, la van y las dos pick-up. «Camiones» son el camión de estacas, el cerrado y el de mudanza. Si en tu ciudad hay gente en bicicleta o a pie aparece una quinta ficha; si no hay, no se muestra.',
      'Toca una ficha para ver en la lista solo a quienes tienen un vehículo aprobado de ese grupo. La pantalla abre «Pueden trabajar», y los números de las pestañas pasan a contar solo ese grupo. Toca la ficha otra vez, o «Quitar filtro», para volver a ver a todos. La franja no cambia al tocar una ficha: siempre muestra la flota entera del lugar filtrado.',
      'El país y el estado del selector de ciudad ahora también filtran la lista, aunque no elijas ciudad. Antes solo servían para achicar la lista de ciudades.',
      'La franja se actualiza sola: cuando cambias un filtro, cuando llega algo nuevo a Verificaciones y cada minuto mientras tienes la pestaña a la vista. Con la pestaña en segundo plano no pide nada. Mirar no escribe nada en la base.',
      'Arriba a la derecha, la tuerca guarda lo que no se usa a diario: el sonido de los avisos, «Avisarme también fuera del panel» y la entrada a «Configuración de verificaciones». En el celular, el botón «Filtros» abre y cierra la franja de filtros; el buscador queda siempre a la vista.',
      'Si trabajas en una ciudad, ves la franja solo de tu ciudad, igual que la lista.',
    ],
    capturas: [
      cap(
        'franja',
        'es',
        'La pantalla Verificaciones con la ciudad filtrada: arriba, la franja de flota con el total de conductores y las fichas de motos, autos, camionetas y camiones, cada una con cuántos hay y cuántos están conectados.',
        'La flota de la ciudad filtrada, de un vistazo.',
      ),
      cap(
        'motos',
        'es',
        'La misma pantalla después de tocar la ficha Motos: la ficha queda marcada y la lista muestra solo a quienes tienen una moto aprobada.',
        'Tocar una ficha filtra la lista por ese tipo de vehículo.',
      ),
    ],
    preguntas: [
      '¿Cuántas motos tengo en una ciudad?',
      '¿Cuántos conductores están conectados ahora?',
      '¿Cómo cuenta a un conductor que tiene moto y auto?',
      '¿Dónde quedó el botón del sonido y la Configuración de verificaciones?',
      '¿Cómo veo solo los camiones?',
    ],
    pasos: [
      'Abre Verificaciones y elige la ciudad en el selector.',
      'Lee la franja: el número grande es cuántos hay; debajo, cuántos están conectados ahora.',
      'Toca una ficha para ver en la lista solo ese tipo de vehículo.',
      'Toca la ficha otra vez para volver a ver a todos.',
    ],
    nota: 'Un conductor conectado sin vehículo activo aprobado no recibe viajes, así que no cuenta como conectado en ninguna ficha.',
  },
  en: {
    id: 'verifications-fleet',
    titulo: 'The fleet in Verifications: how many there are and how many are online',
    resumen:
      'At the top of Verifications there’s a strip with one card per vehicle type: motorcycles, cargo trikes, covered trikes, cars, SUVs and pickups, and trucks. Each card shows how many approved vehicles there are and how many drivers are online right now. It follows the city you have filtered, so you know how many people a promotion will reach before you send it.',
    explicacion: [
      'The strip follows the screen’s filters: the country, state and city in the selector, “Where they live” and “Accounts.” With “All cities” it counts everything you’re allowed to see. Pick a city and the title reads “Fleet · <city>” and the numbers are for that city only. By default it counts real accounts only, never test ones.',
      'The big number on each card is approved VEHICLES on active accounts. Someone with an approved motorcycle and an approved car shows up on both cards: once under “Motorcycles” and once under “Cars.”',
      '“Online” is PEOPLE online right now. Each online driver counts once, on the card of the vehicle they’re working with now. If they have a motorcycle and a car and went out with the car today, they count under “Cars,” not “Motorcycles.” That way the online numbers never count anyone twice.',
      'The first card is the total, and it counts people: “19 drivers, 5 online.” Someone with two vehicles counts once. That’s why the big numbers can add up to more than the total of drivers.',
      'The groups: “Motorcycles” includes motorcycles and scooters. “Cargo trikes” are three-wheel motorcycles with a cargo box (Venezuela only): they have their own card and don’t count under “Motorcycles.” “Covered trikes” are enclosed three-wheel motorcycles with a roof that carry riders and cargo (Venezuela only), also with their own card. “Cars” are sedans and hatchbacks. “SUVs and pickups” includes SUVs, vans and both kinds of pickup. “Trucks” are stake-bed, box and moving trucks. If your city has people on bikes or on foot, a fifth card appears; if not, it isn’t shown.',
      'Tap a card to see in the list only the people with an approved vehicle in that group. The screen opens “Can work,” and the tab numbers count only that group. Tap the card again, or “Remove filter,” to see everyone. The strip doesn’t change when you tap a card: it always shows the whole fleet for the filtered place.',
      'The country and state in the city selector now filter the list too, even if you don’t pick a city. Before, they only narrowed the list of cities.',
      'The strip refreshes on its own: when you change a filter, when something new arrives in Verifications, and every minute while the tab is visible. With the tab in the background it asks for nothing. Looking never writes anything to the database.',
      'At the top right, the gear holds what isn’t used every day: the alert sound, “Also notify me outside the dashboard” and the way into “Verification settings.” On a phone, the “Filters” button opens and closes the filter strip; the search box always stays visible.',
      'If you work in one city, you see the strip for your city only, same as the list.',
    ],
    capturas: [
      cap(
        'franja',
        'en',
        'The Verifications screen with a city filtered: at the top, the fleet strip with the total of drivers and the cards for motorcycles, cars, SUVs and pickups, and trucks, each with how many there are and how many are online.',
        'The filtered city’s fleet at a glance.',
      ),
      cap(
        'motos',
        'en',
        'The same screen after tapping the Motorcycles card: the card is marked and the list shows only people with an approved motorcycle.',
        'Tapping a card filters the list by that vehicle type.',
      ),
    ],
    preguntas: [
      'How many motorcycles do I have in a city?',
      'How many drivers are online right now?',
      'How does it count a driver with a motorcycle and a car?',
      'Where did the sound button and Verification settings go?',
      'How do I see only the trucks?',
    ],
    pasos: [
      'Open Verifications and pick the city in the selector.',
      'Read the strip: the big number is how many there are; below it, how many are online now.',
      'Tap a card to see only that vehicle type in the list.',
      'Tap the card again to see everyone.',
    ],
    nota: 'An online driver without an approved active vehicle gets no trips, so they don’t count as online on any card.',
  },
};
