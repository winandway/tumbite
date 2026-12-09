import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-TABULADOR-SECTORES (8 dic 2026, orden de Richard) — todos los países (hoy cargado en Venezuela:
 * Ciudad Guayana y Upata). «Tarifas por país o ciudad» en Configuración: el tabulador por sectores de
 * una ciudad, el precio exacto, importar el tabulador del equipo y la tarifa por km calibrada.
 * Ayuda INTERNA (nunca va a Docs públicos). Las capturas las saca
 * scripts/recorrido/capturas-tabulador-sectores.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `tabulador-sectores-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const tabuladorSectores: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'city-fare-table',
    titulo: 'Tarifas por país o ciudad: el tabulador por sectores',
    resumen:
      'El tabulador de una ciudad: cuánto cuesta ir desde la salida (en Ciudad Guayana, Alta Vista) hasta cada sector, en moto y en carro. Con el precio exacto encendido, ese viaje cobra lo de la tabla, de ida y de vuelta. Lo que no está en la tabla cobra la tarifa por km calibrada.',
    explicacion: [
      'Dónde está: Configuración, sección «Tarifas por país o ciudad». Arriba eliges la ciudad. Las ciudades que ya tienen tabulador dicen «con tabulador».',
      'La tabla: una fila por sector, con su zona, su distancia desde la salida, el precio en moto y el precio en carro, y lo que cobraría la tarifa por km. El estado dice «Cobrando» cuando el precio fijo ya está en uso.',
      'El precio exacto: con la casilla «Cobrar el precio exacto del tabulador» encendida, un viaje entre la salida y un sector cobra lo que dice la tabla, sea más caro o más barato que la tarifa por km, y también al revés (del sector a la salida). Cada punto del viaje se asigna al sector más cercano que lo contiene. Apagada, el pasajero paga el menor de los dos.',
      'Lo que no está en la tabla: un viaje entre dos sectores (por ejemplo, de Unare II a Core 8) cobra la tarifa por km de la ciudad. No se usa una tabla de zona contra zona porque las zonas son anillos alrededor de la salida: dos sectores de la misma zona pueden estar a 15 km uno del otro.',
      'Cambiar un precio: escribe el precio nuevo en la casilla de moto o de carro y toca «Guardar cambios». Solo se manda lo que cambiaste. Desde ese momento la app ya cobra así; queda anotado quién lo cambió.',
      'Agregar un sector: en «Agregar un sector» escribe el nombre y elige la dirección de la lista, para que tenga su punto real en el mapa. Pon la zona y al menos un precio.',
      'Importar: pega el tabulador del equipo tal como lo mandan («Core 8 · Zona 3 · 8 a 14 km · moto $5,00 · carro $7,50») o columnas de una hoja de cálculo (sector; zona; moto; carro). Toca «Ver qué cambia»: sale cada sector como Nuevo, Cambia o Igual, con el antes y el ahora, y las líneas que no se pudieron leer con su motivo. Nada se guarda hasta que tocas «Guardar».',
      'Punto por revisar: un sector cuyo punto no es seguro (por ejemplo, «Puerto Ordaz centro (Cuchivero)») se guarda pero no cobra fijo hasta que el Gerente de Zona diga dónde es. Mientras tanto cobra la tarifa por km.',
      'La tarifa calibrada: abajo sale la tarifa por km de ahora y la que más se parece a los precios de la tabla, con cuánto se aparta cada una en promedio. «Usar la tarifa calibrada» la pone a cobrar en esa ciudad (pide confirmar).',
      'Desde cualquier punto de la ciudad: un sector marcado así (Upata) cobra su precio desde cualquier punto de la ciudad, no solo desde la salida.',
    ],
    capturas: [
      cap(
        'tabla',
        'es',
        'La sección «Tarifas por país o ciudad» con Puerto Ordaz y San Félix elegida, la casilla del precio exacto encendida y la tabla de sectores con zona, distancia, moto, carro y estado.',
        'Cada sector con su zona y su precio en moto y en carro.',
      ),
      cap(
        'importar',
        'es',
        'Importar: el texto pegado y la tabla de lo que cambia, con Core 8 marcado «Cambia» de 5,00 a 5,20 en moto y Villa Asia «Igual».',
        'Antes de guardar ves qué cambia; nada se guarda hasta tocar «Guardar».',
      ),
      cap(
        'calibrar',
        'es',
        'La tarifa por km de ahora y la calibrada, con su base, precio por km, por minuto, mínimo y cuánto se aparta de la tabla, y el botón «Usar la tarifa calibrada».',
        'La tarifa por km que más se parece a la tabla, para lo que no está en ella.',
      ),
    ],
    preguntas: [
      '¿Cómo cambio el precio de un sector del tabulador?',
      '¿Cómo cargo el tabulador que mandó el equipo de la ciudad?',
      '¿Por qué un viaje entre dos sectores no cobra el precio de la tabla?',
      '¿Por qué un sector dice «Punto por revisar»?',
      '¿Qué es la tarifa calibrada?',
    ],
    pasos: [
      'Abre Configuración y baja a «Tarifas por país o ciudad».',
      'Elige la ciudad.',
      'Para un precio: cámbialo en la fila del sector y toca «Guardar cambios».',
      'Para el tabulador completo: pégalo en «Importar», toca «Ver qué cambia», revisa y toca «Guardar».',
    ],
    nota: 'Un cambio aquí cobra al momento en la app de esa ciudad. Revisa la vista previa antes de guardar.',
  },
  en: {
    id: 'city-fare-table',
    titulo: 'Fares by country or city: the area fare table',
    resumen:
      "A city's fare table: what a ride from the starting point (in Ciudad Guayana, Alta Vista) to each area costs, by moto and by car. With exact prices on, that ride charges the table price, both ways. Anything not in the table charges the calibrated per-km fare.",
    explicacion: [
      'Where it is: Settings, the “Fares by country or city” section. Choose the city at the top. Cities that already have a table say “with fare table.”',
      'The table: one row per area, with its zone, its distance from the starting point, the moto price, the car price, and what the per-km fare would charge. The status says “Charging” when the fixed price is in use.',
      'Exact price: with “Charge the exact table price” on, a ride between the starting point and an area charges the table price, higher or lower than the per-km fare, and also the other way around (from the area to the starting point). Each end of the ride is matched to the nearest area that contains it. Off, the rider pays the lower of the two.',
      'Anything not in the table: a ride between two areas (for example, from Unare II to Core 8) charges the city’s per-km fare. There is no zone-to-zone table because zones are rings around the starting point: two areas in the same zone can be 15 km apart.',
      'Changing a price: type the new price in the moto or car box and tap “Save changes.” Only what you changed is sent. From then on the app charges it; who changed it is recorded.',
      'Adding an area: in “Add an area,” type the name and pick the address from the list, so it has its real location on the map. Enter the zone and at least one price.',
      'Import: paste the team’s table as they send it («Core 8 · Zona 3 · 8 a 14 km · moto $5,00 · carro $7,50») or spreadsheet columns (area; zone; moto; car). Tap “See what changes”: each area shows as New, Changes or Same, with before and now, and lines that couldn’t be read show their reason. Nothing is saved until you tap “Save.”',
      'Location to review: an area whose location isn’t certain (for example, «Puerto Ordaz centro (Cuchivero)») is saved but not charged as fixed until the Zone Manager says where it is. Meanwhile it charges the per-km fare.',
      'Calibrated fare: at the bottom you see the current per-km fare and the one closest to the table prices, with how far each is from the table on average. “Use the calibrated fare” starts charging it in that city (it asks you to confirm).',
      'From anywhere in the city: an area marked this way (Upata) charges its price from anywhere in the city, not only from the starting point.',
    ],
    capturas: [
      cap(
        'tabla',
        'en',
        'The “Fares by country or city” section with Puerto Ordaz y San Félix selected, the exact price box on, and the area table with zone, distance, moto, car and status.',
        'Each area with its zone and its moto and car price.',
      ),
      cap(
        'importar',
        'en',
        'Import: the pasted text and the table of what changes, with Core 8 marked “Changes” from 5.00 to 5.20 for moto and Villa Asia “Same.”',
        'You see what changes before saving; nothing is saved until you tap “Save.”',
      ),
      cap(
        'calibrar',
        'en',
        'The current and calibrated per-km fare, with base, per km, per minute, minimum and how far it is from the table, and the “Use the calibrated fare” button.',
        'The per-km fare closest to the table, for anything not in it.',
      ),
    ],
    preguntas: [
      'How do I change the price of an area in the fare table?',
      'How do I load the fare table the city team sent?',
      'Why doesn’t a ride between two areas charge the table price?',
      'Why does an area say “Location to review”?',
      'What is the calibrated fare?',
    ],
    pasos: [
      'Open Settings and scroll to “Fares by country or city.”',
      'Choose the city.',
      'For one price: change it in the area’s row and tap “Save changes.”',
      'For the whole table: paste it in “Import,” tap “See what changes,” check it and tap “Save.”',
    ],
    nota: 'A change here charges right away in that city’s app. Check the preview before saving.',
  },
};
