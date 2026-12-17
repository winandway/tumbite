import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-TARIFA-MADRUGADA y C-TABULADOR-NUCLEO (17 dic 2026, orden de Richard) — todos los países (hoy en
 * Moto de El Vigía). «Cómo cobra la ciudad» en Viajes y el precio de noche y de madrugada de cada ruta.
 * Ayuda INTERNA (nunca va a Docs públicos). Las capturas las saca
 * scripts/recorrido/capturas-cobro-ciudad.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `cobro-ciudad-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const cobroCiudad: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'how-the-city-charges',
    titulo: 'Cómo cobra la ciudad: la hoja tal cual, la ciudad y la madrugada',
    resumen:
      'En Viajes, «Cómo cobra la ciudad» decide, por ciudad y servicio, si se cobra la hoja de precios tal cual, qué grupo de rutas son las carreras cortas dentro del casco y si la madrugada se cobra aparte. Cada ruta puede tener su precio de noche y de madrugada. Todo cobra al momento, sin publicar nada.',
    explicacion: [
      'Dónde está: Viajes, justo encima de «Precios de la zona». Elige la ciudad y el servicio.',
      '«Cobrar la hoja tal cual»: encendida, un viaje que cae en una ruta de la hoja cobra el precio de esa ruta, aunque el precio por distancia salga más barato. Apagada, el pasajero paga el menor de los dos. En El Vigía, Moto va encendida desde el 17 dic 2026.',
      '«Grupo de rutas que es la ciudad»: el grupo de las carreras cortas dentro del casco (en El Vigía, «Carreras cortas»). Con él elegido, un lugar que tiene su propia ruta (por ejemplo La Blanca) ya no se cobra como carrera corta aunque quede dentro del círculo del casco, y una calle sin lugar propio cuenta como ciudad solo si está más cerca del centro que del lugar del otro lado. Sin grupo elegido, todo cobra como antes.',
      'La noche: la línea gris dice la tarifa nocturna de la ciudad (en El Vigía, 30 % más de 21 a 6). Se cambia en la tarifa de la ciudad, más abajo.',
      '«Cobrar la madrugada aparte»: por defecto de 0 a 5, como las plataformas grandes. De madrugada cada ruta cobra su «Precio de madrugada». Si la ruta no lo tiene, cobra el recargo de madrugada de la ciudad (en %); si tampoco hay recargo, la noche de siempre.',
      'El precio de noche y de madrugada de una ruta: en «Precios de la zona», abre la ruta con «Editar» y escribe «Precio de noche» o «Precio de madrugada». Vacío quiere decir que usa la tarifa de la ciudad. Nunca puede ser menor que el de día.',
      'Cada ruta dice lo que paga el pasajero y lo que le queda al conductor de día, de noche y de madrugada.',
      '«Grupo de sectores con un mismo precio» (debajo): varios sectores que cobran igual, como las zonas de Guayana. Escribe el nombre del grupo, de dónde salen (el casco), el precio de día y el de noche, y pega los sectores, uno por línea: nombre; latitud; longitud; radio en km. Al guardar se crean la ida y la vuelta de cada uno, y todas las rutas del grupo cobran ese precio. Sin sectores, solo cambia el precio del grupo: así se sube o se baja al momento. En El Vigía, «La Blanca y Caño Seco» cobra 3,00 de día y 5,00 desde las 9 de la noche.',
      'Cada cambio queda en la auditoría con tu nombre, lo de antes y lo de después. Las reservas cotizadas en otra franja se vuelven a cotizar solas.',
    ],
    capturas: [
      cap(
        'seccion',
        'es',
        '«Cómo cobra la ciudad» con El Vigía y Moto: la hoja tal cual encendida, «Carreras cortas» como la ciudad, la tarifa nocturna de la ciudad y la madrugada de 0 a 5.',
        'Lo que decide cómo cobra la ciudad, en un solo lugar.',
      ),
      cap(
        'ruta',
        'es',
        'La ruta a Blanca Universidad en «Precios de la zona»: el pasajero paga 3,00 de día, 3,90 de noche y 5,00 de madrugada, con lo que le queda al conductor.',
        'Cada ruta dice lo que se cobra en cada franja.',
      ),
      cap(
        'editar',
        'es',
        'Editar la ruta: el precio de ida, el «Precio de noche» vacío y el «Precio de madrugada» en 5,00.',
        'El precio de noche y de madrugada de una ruta.',
      ),
      cap(
        'grupo',
        'es',
        '«Grupo de sectores con un mismo precio» con El Vigía y Moto: el grupo «La Blanca y Caño Seco», que sale del casco, con 3,00 de día y 5,00 de noche, y la lista de sectores.',
        'Varios sectores con un mismo precio, de una vez.',
      ),
    ],
    preguntas: [
      '¿Cómo cargo varios sectores con el mismo precio?',
      '¿Cómo pongo un precio de madrugada?',
      '¿A qué hora empieza y termina la madrugada?',
      '¿Por qué La Blanca cobraba como carrera corta?',
      '¿Qué es cobrar la hoja tal cual?',
      '¿Cómo vuelvo a como cobraba antes?',
    ],
    pasos: [
      'Abre Viajes y busca «Cómo cobra la ciudad».',
      'Elige la ciudad y el servicio.',
      'Marca lo que haga falta y toca «Guardar cómo cobra».',
      'Para el precio de madrugada de una ruta: en «Precios de la zona», «Editar» la ruta, escribe el «Precio de madrugada» y toca «Guardar cambios».',
    ],
    nota: 'Para volver a como cobraba antes: apaga «Cobrar la hoja tal cual», elige «Ninguno» en el grupo y apaga la madrugada. Cobra así al momento.',
  },
  en: {
    id: 'how-the-city-charges',
    titulo: 'How the city charges: the price list as is, the city and late night',
    resumen:
      'In Rides, “How the city charges” decides, per city and service, whether the price list is charged as is, which route group is the short rides inside downtown, and whether late night is charged separately. Each route can have its own night and late-night price. It all charges right away, with nothing to publish.',
    explicacion: [
      'Where it is: Rides, right above “Local fixed prices.” Choose the city and the service.',
      '“Charge the price list as is”: on, a ride that falls on a route of the list charges that route’s price, even if the distance price is lower. Off, the rider pays the lower of the two. In El Vigía, Moto has it on since Dec 17, 2026.',
      '“Route group that is the city itself”: the group of short rides inside downtown (in El Vigía, “Carreras cortas”). With it chosen, a place that has its own route (for example La Blanca) is no longer charged as a short ride even if it sits inside the downtown circle, and a street with no place of its own counts as the city only if it is closer to the center than to the place on the other end. With no group chosen, everything charges as before.',
      'Night: the gray line shows the city’s night rate (in El Vigía, 30% more from 21 to 6). Change it in the city’s pricing, further down.',
      '“Charge late night separately”: from 0 to 5 by default, like the large platforms. Late at night each route charges its “Late-night price.” If the route has none, it charges the city’s late-night surcharge (in %); if there is none either, the usual night rate.',
      'A route’s night and late-night price: in “Local fixed prices,” open the route with “Edit” and type the “Night price” or “Late-night price.” Empty means it uses the city’s rate. It can never be lower than the day price.',
      'Each route shows what the rider pays and what the driver keeps by day, at night and late at night.',
      '“Group of areas with one price” (below): several areas that charge the same, like the Guayana zones. Type the group name, where rides leave from (downtown), the day and night price, and paste the areas, one per line: name; latitude; longitude; radius in km. When you save, the trip there and back is created for each one, and every route in the group charges that price. With no areas, only the group price changes: that is how you raise or lower it on the spot. In El Vigía, “La Blanca y Caño Seco” charges 3.00 by day and 5.00 from 9 at night.',
      'Every change is recorded in the audit log with your name, the before and the after. Bookings quoted in another time band get re-quoted on their own.',
    ],
    capturas: [
      cap(
        'seccion',
        'en',
        '“How the city charges” with El Vigía and Moto: the price list as is turned on, “Carreras cortas” as the city, the city’s night rate and late night from 0 to 5.',
        'What decides how the city charges, in one place.',
      ),
      cap(
        'ruta',
        'en',
        'The route to Blanca Universidad in “Local fixed prices”: the rider pays 3.00 by day, 3.90 at night and 5.00 late at night, with what the driver keeps.',
        'Each route shows what is charged in each time band.',
      ),
      cap(
        'editar',
        'en',
        'Editing the route: the one-way price, the “Night price” empty and the “Late-night price” at 5.00.',
        'A route’s night and late-night price.',
      ),
      cap(
        'grupo',
        'en',
        '“Group of areas with one price” with El Vigía and Moto: the group “La Blanca y Caño Seco,” leaving from downtown, at 3.00 by day and 5.00 at night, and the list of areas.',
        'Several areas with one price, at once.',
      ),
    ],
    preguntas: [
      'How do I load several areas with the same price?',
      'How do I set a late-night price?',
      'When does late night start and end?',
      'Why was La Blanca charged as a short ride?',
      'What does charging the price list as is mean?',
      'How do I go back to how it charged before?',
    ],
    pasos: [
      'Open Rides and find “How the city charges.”',
      'Choose the city and the service.',
      'Check what you need and tap “Save how it charges.”',
      'For a route’s late-night price: in “Local fixed prices,” “Edit” the route, type the “Late-night price” and tap “Save changes.”',
    ],
    nota: 'To go back to how it charged before: turn off “Charge the price list as is,” choose “None” for the group and turn off late night. It charges that way right away.',
  },
};
