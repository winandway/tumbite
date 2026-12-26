import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CARRO-EEUU (26 dic 2026, Richard por Gerencia) — Estados Unidos. Ayuda INTERNA del equipo: la
 * compuerta de Carro, cómo se abre una ciudad con los datos de su zona y la tarifa de mercado. Las
 * capturas salen de scripts/recorrido/capturas-carro-eeuu.mjs: en español con Miami (es Estados Unidos
 * y se habla español), en inglés con Novi, Michigan. Nada de esto va a las Docs públicas.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `carro-eeuu-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const carroEeuuAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'us-car-service',
    titulo: 'Carro en Estados Unidos: la compuerta, abrir una ciudad y su tarifa',
    resumen:
      'Carro en Estados Unidos lleva dos llaves: la compuerta del país, que nace cerrada y solo se abre con la orden de Richard, y después cada ciudad, que se abre a mano y una por una.',
    explicacion: [
      'La compuerta es el permiso general de un servicio en un país. Está en «Países y servicios», en «Producción por país», en el renglón «US · Carro». Nace en «Cerrado». Mientras siga así, ninguna ciudad de Estados Unidos puede encender Carro en producción: si lo intentas, sale «Los servicios de pasajeros (Moto y Carro) no se pueden encender todavía» y no cambia nada.',
      'La compuerta solo se abre con la orden de Richard. Al tocar «Abrir en producción», la pantalla pide confirmar que lo legal y el seguro de pasajeros de ese país están listos. Esa confirmación, la del registro ante el estado y la del seguro de pasajeros, es de Richard: nadie del equipo la da por él. Si no tienes su orden, toca «Cancelar».',
      'La compuerta vale para todo Estados Unidos, no para un estado. Abrirla no enciende ninguna ciudad: después se abre cada una en «Abrir un servicio de viajes en una ciudad». Allá solo se puede abrir Carro; Moto, Envíos y Carga siguen bloqueados.',
      '«Usar los datos de esta zona» sirve cuando la ciudad ya existe en Zonas. Escribes su código y el botón trae su nombre, su punto central, su radio, su hora y su moneda. Así no los copias a mano: un radio o un punto distinto le cambiaría la cobertura a la ciudad. Si dejas una casilla vacía, la ciudad se queda con lo que ya tiene. Su moneda no se cambia desde aquí: si escribes otra, sale un aviso y no se guarda nada. El botón solo llena las casillas; nada se guarda hasta que tocas «Abrir Carro en esta ciudad».',
      'Escribe el código tal como sale en la tarjeta de la ciudad, en Zonas. Lo normal son tres partes: país, estado y ciudad, como US-FL-MIAMI. Una ciudad que se abrió sola tiene un código corto, de dos partes, como US-MIAMI, y también sirve. Una ciudad nueva lleva siempre las tres partes: con un código corto que no existe, el formulario lo dice y no crea nada. No crees otra ciudad encima de una que ya está.',
      'La tarifa de mercado sale sola al escribir un código de Estados Unidos con el servicio Carro: 3,00 dólares de banderazo, 0,84 por kilómetro (unos 1,35 por milla), 0,28 por minuto y 9,00 de precio mínimo. Ejemplo: un viaje de 10 kilómetros y 15 minutos da 3,00 + 8,40 + 4,20 = 15,60 dólares. Sale solo si la ciudad no tiene tarifa de Carro y cobra en dólares.',
      'Si la ciudad ya tiene su tarifa de ese servicio, el formulario la enseña en «Tarifa que ya tiene esta ciudad» y se queda igual al abrir: no hay que escribirla. El botón de abrir se enciende cuando termina de mirarla. Para cambiarla a propósito, toca «Escribir otra tarifa». El aviso te dice cuál vas a reemplazar y que lo demás de esa tarifa, como la espera, la cancelación y el recargo de noche, se pierde. Con «Dejar la que tiene» vuelves atrás. Para cambiar solo una parte, y siempre en Carga, usa «Viajes · Emergencias y tarifas».',
      'Esa tarifa trae además lo que no se ve en el formulario: 2 minutos de espera gratis y después 0,35 por minuto; cancelar es gratis los primeros 2 minutos y después cuesta 4,00; si el pasajero no se presenta, 5,00. No tiene recargo de aeropuerto ni precio dinámico. Se cambia por ciudad en «Viajes · Emergencias y tarifas».',
      'Una ciudad puede abrirse sola cuando se registran conductores en un lugar que todavía no tiene zona. En ese caso copia los servicios y las tarifas de la ciudad más cercana. En Estados Unidos no copia Carro, ni su tarifa ni su encendido, aunque la vecina lo tenga abierto. Carro lo abre siempre una persona, ciudad por ciudad.',
      'Para cerrar: en el renglón «US · Carro», los tres puntos, «Cerrar en producción» y «Confirmar el cierre». Carro queda suspendido en todas las ciudades de Estados Unidos. Si después se vuelve a abrir la compuerta, las ciudades no vuelven solas: se abre cada una otra vez.',
    ],
    capturas: [
      cap(
        'compuerta',
        'es',
        'El renglón «US · Carro» de «Producción por país» en Cerrado, con su «?» y el botón «Abrir en producción».',
        'La compuerta de Carro en Estados Unidos nace cerrada.',
      ),
      cap(
        'confirmar',
        'es',
        'El renglón «US · Carro» con la pregunta de confirmación sobre lo legal y el seguro de pasajeros de ese país, y los botones «Sí, abrir» y «Cancelar».',
        'La confirmación es de Richard. Sin su orden, «Cancelar».',
      ),
      cap(
        'formulario',
        'es',
        'El formulario de abrir ciudad con el código de Miami, el botón «Usar los datos de esta zona» y las casillas de nombre, punto, radio, hora y moneda ya llenas.',
        '«Usar los datos de esta zona» trae el nombre, el punto, el radio, la hora y la moneda.',
      ),
      cap(
        'tarifa',
        'es',
        'La tarifa que se va a cobrar en Carro en Estados Unidos: banderazo, por kilómetro, por minuto y precio mínimo, en dólares.',
        'La tarifa de mercado de Carro en Estados Unidos.',
      ),
      cap(
        'tarifa-actual',
        'es',
        'El bloque «Tarifa que ya tiene esta ciudad» con sus cuatro montos y el botón «Escribir otra tarifa».',
        'Si la ciudad ya tiene su tarifa, se queda con ella.',
      ),
    ],
    preguntas: [
      '¿Por qué Carro sale cerrado en Estados Unidos?',
      '¿Quién puede abrir la compuerta de Carro?',
      '¿Cómo abro Carro en una ciudad que ya existe?',
      '¿Cuánto cobra Carro en Estados Unidos?',
      '¿Por qué una ciudad nueva de Estados Unidos no tiene Carro?',
    ],
    pasos: [
      'Confirma que tienes la orden de Richard para abrir Carro en Estados Unidos. Sin ella, no sigas.',
      'Confirma con Gerencia que el arreglo del cobro con tarjeta ya está publicado. Si no lo está, no sigas.',
      'Abre «Países y servicios». En «Producción por país», en «US · Carro», toca «Abrir en producción», lee la pregunta y toca «Sí, abrir».',
      'Arriba, en «Abrir un servicio de viajes en una ciudad», elige el servicio Carro.',
      'Escribe el código de la ciudad, por ejemplo US-FL-MIAMI, y toca «Usar los datos de esta zona».',
      'Revisa las casillas y la tarifa, escribe el motivo y toca «Abrir Carro en esta ciudad».',
      'Lee el aviso verde: dice la ciudad, la moneda y si quedó encendido. Después revisa en «Zonas» sus formas de pago de los viajes.',
    ],
    nota: 'En el sitio de pruebas Carro se prueba sin abrir la compuerta. En producción sigue cerrada hasta la orden de Richard.',
  },
  en: {
    id: 'us-car-service',
    titulo: 'Car in the United States: the gate, opening a city and its pricing',
    resumen:
      'Car in the United States has two keys: the country gate, which starts closed and only opens on Richard’s order, and then each city, which is opened by hand, one at a time.',
    explicacion: [
      'The gate is the overall permission for a service in a country. It is in “Countries and services,” under “Production by country,” on the “US · Car” row. It starts as “Closed.” While it stays that way, no city in the United States can turn on Car in production: if you try, you get “Passenger services (Moto and Car) can’t be turned on yet” and nothing changes.',
      'The gate only opens on Richard’s order. When you tap “Open in production,” the screen asks you to confirm that the legal work and passenger insurance for that country are ready. That confirmation, covering the state registration and the passenger insurance, is Richard’s: nobody on the team gives it for him. If you don’t have his order, tap “Cancel.”',
      'The gate covers the whole United States, not one state. Opening it does not turn on any city: each one is then opened in “Open a ride service in a city.” Only Car can be opened there; Moto, Courier and Cargo stay blocked.',
      '“Use this zone’s details” is for a city that already exists in Zones. Type its code and the button brings in its name, center point, radius, time zone and currency. That way you don’t copy them by hand: a different radius or point would change the city’s coverage. If you leave a box empty, the city keeps what it already has. Its currency can’t be changed here: if you type a different one, you get a message and nothing is saved. The button only fills in the boxes; nothing is saved until you tap “Open Car in this city.”',
      'Type the code exactly as it appears on the city’s card in Zones. It usually has three parts: country, state and city, like US-MI-NOVI. A city that opened on its own has a short, two-part code, like US-NOVI, and it works too. A new city always has all three parts: with a short code that does not exist, the form says so and creates nothing. Don’t create another city on top of one that is already there.',
      'The market pricing appears on its own when you type a United States code with the Car service: $3.00 base fare, $0.84 per kilometer (about $1.35 per mile), $0.28 per minute and a $9.00 minimum fare. Example: a ride of 6.2 miles (10 kilometers) and 15 minutes is $3.00 + $8.40 + $4.20 = $15.60. It only appears if the city has no Car pricing and charges in dollars.',
      'If the city already has pricing for that service, the form shows it under “Pricing this city already has” and it stays the same when you open: you don’t need to enter it. The open button turns on once that check is done. To change it on purpose, tap “Enter new pricing.” The message tells you which pricing you are about to replace and that everything else in it, such as waiting, cancellation and the night surcharge, is lost. “Keep current pricing” takes you back. To change only one part, and always for Cargo, use “Rides · Emergencies and fares.”',
      'That pricing also includes what the form doesn’t show: 2 minutes of free waiting, then $0.35 per minute; canceling is free for the first 2 minutes, then $4.00; if the rider doesn’t show up, $5.00. There is no airport surcharge and no dynamic pricing. You change it by city in “Rides · Emergencies and fares.”',
      'A city can open on its own when drivers sign up in a place that has no zone yet. It then copies the services and pricing of the nearest city. In the United States it does not copy Car, neither its pricing nor its on switch, even if the neighboring city has it open. Car is always opened by a person, city by city.',
      'To close it: on the “US · Car” row, the three dots, “Close in production” and “Confirm closing.” Car is suspended in every city in the United States. If the gate is opened again later, the cities do not come back on their own: open each one again.',
    ],
    capturas: [
      cap(
        'compuerta',
        'en',
        'The “US · Car” row under “Production by country,” marked Closed, with its “?” and the “Open in production” button.',
        'The Car gate in the United States starts closed.',
      ),
      cap(
        'confirmar',
        'en',
        'The “US · Car” row with the confirmation question about the legal work and passenger insurance for that country, and the “Yes, open” and “Cancel” buttons.',
        'The confirmation is Richard’s. Without his order, “Cancel.”',
      ),
      cap(
        'formulario',
        'en',
        'The open-a-city form with the Novi code, the “Use this zone’s details” button and the name, point, radius, time zone and currency boxes already filled in.',
        '“Use this zone’s details” brings in the name, point, radius, time zone and currency.',
      ),
      cap(
        'tarifa',
        'en',
        'The pricing Car will charge in the United States: base fare, per kilometer, per minute and minimum fare, in dollars.',
        'The market pricing for Car in the United States.',
      ),
      cap(
        'tarifa-actual',
        'en',
        'The “Pricing this city already has” block with its four amounts and the “Enter new pricing” button.',
        'If the city already has its pricing, it keeps it.',
      ),
    ],
    preguntas: [
      'Why is Car closed in the United States?',
      'Who can open the Car gate?',
      'How do I open Car in a city that already exists?',
      'How much does Car charge in the United States?',
      'Why doesn’t a new city in the United States have Car?',
    ],
    pasos: [
      'Confirm that you have Richard’s order to open Car in the United States. Without it, stop here.',
      'Confirm with Management that the card payment fix is already live. If it isn’t, stop here.',
      'Open “Countries and services.” Under “Production by country,” on “US · Car,” tap “Open in production,” read the question and tap “Yes, open.”',
      'At the top, in “Open a ride service in a city,” choose the Car service.',
      'Type the city code, for example US-MI-NOVI, and tap “Use this zone’s details.”',
      'Check the boxes and the pricing, type the reason and tap “Open Car in this city.”',
      'Read the green message: it gives the city, the currency and whether it is on. Then check the city’s ride payment methods in “Zones.”',
    ],
    nota: 'On the test site Car is tested without opening the gate. In production it stays closed until Richard’s order.',
  },
};
