import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard) — Venezuela. «Ciudades y municipios»: el
 * catálogo de ciudades con sus habitantes estimados, prioridad y zona, la penetración por municipio, la
 * carga de un estado nuevo con un archivo JSON y el filtro «Dónde vive» de Verificaciones. Ayuda
 * INTERNA (nunca va a Docs públicos).
 *
 * Capturas en la carpeta privada, sacadas por scripts/recorrido/capturas-ciudades-municipios.mjs: en
 * español con ciudades de Aragua y en inglés con ciudades cerca de Novi, Michigan
 * (C-CAPTURAS-POR-IDIOMA); los números son de ejemplo.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `ciudades-municipios-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const ciudadesMunicipios: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'cities-catalog',
    titulo: 'Ciudades y municipios',
    resumen:
      'Cada ciudad con su municipio, sus habitantes estimados, su prioridad y su zona; cuántos clientes, conductores y comercios viven ahí, qué porcentaje de la gente ya está en Divoox y cuántos esperan verificación.',
    explicacion: [
      'Dónde está: en el menú, Personas, justo debajo de «Embudo de registro». Arriba eliges el estado; abajo sale una fila por ciudad y la fila «Total».',
      'Qué dice cada columna: habitantes estimados (un cálculo, no un censo: por eso dice «estimado»), clientes, conductores y comercios que viven en ese municipio, la penetración (todas esas cuentas sobre los habitantes) y, de los conductores y comercios, cuántos están verificados y cuántos pendientes.',
      'Cómo se sabe dónde vive cada quien: al registrarse, el cliente, el conductor y el comercio eligen estado y ciudad, y la ciudad trae su municipio. Se cuenta por municipio, así que «José Rafael Revenga» y «Revenga» son el mismo. Las cuentas viejas que no lo dijeron no suman en ninguna ciudad hasta que respondan la pregunta de su ciudad en la app.',
      'La prioridad: 1 es donde se trabaja primero, 2 después y 3 más adelante. Sirve para ordenar el trabajo del Gerente de Zona y de captación.',
      'El eje de campaña agrupa ciudades para segmentar campañas. En Aragua: «Gran Maracay» (prioridad 1), «Eje Este / Corredor Industrial» (2) y «Costa, Montaña y Sur» (3). En Carabobo: «Gran Valencia», «Eje Oriental e Industrial» y «Eje Costero y Occidental». Arriba de la tabla, «Por eje» suma los habitantes estimados de cada eje; toca uno para ver solo sus ciudades.',
      'Segmentar: toca el título «Habitantes», «Prioridad» o «Penetración» para ordenar la tabla (otro toque invierte el orden). Los filtros de prioridad y de eje dejan solo esas ciudades. «Descargar CSV» baja exactamente lo que estás viendo, con estado, ciudad, municipio, eje, prioridad, habitantes, clientes, conductores, comercios, registrados y penetración, para abrirlo en Excel o en Google Sheets.',
      'Ver a la gente de una ciudad: toca el nombre de la ciudad y se abre Verificaciones filtrado por esa ciudad. En Verificaciones también está el filtro «Dónde vive», con el estado y la ciudad con su municipio.',
      'Cargar un estado nuevo sin programar: «Importar lista», eliges el archivo JSON (una lista con estado, ciudad, municipio, habitantes_estimados y prioridad del 1 al 3; zona_id y eje son opcionales) y escribes la zona de Divoox a la que pertenecen. Una fila sin eje toma el de su prioridad en ese estado y, si la ciudad ya tenía uno, no se lo borra. Antes de cargar te dice cuántas ciudades leyó y qué fila está mal y por qué. Si una ciudad ya estaba, se actualiza; no se duplica.',
      'Una sola ciudad: «Agregar ciudad», con su eje (si lo dejas vacío, toma el de su prioridad). Para cambiar o quitar una, sus tres puntos, «Editar» o «Quitar del catálogo». Quitarla del catálogo no toca ninguna cuenta: solo deja de salir en la tabla.',
      'El Gerente de Zona ve la misma tabla en su panel, en «Mi equipo», bajo «Tus ciudades», solo con las ciudades de sus zonas. Él solo mira; cargar y editar es del equipo de Divoox con permiso de configuración.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'La pantalla «Ciudades y municipios» con el estado Aragua: las tarjetas «Por eje» y Maracay, Turmero y otras ciudades con su municipio, eje, zona, prioridad, habitantes estimados, clientes, conductores, comercios, penetración, verificados y pendientes.',
        'Una fila por ciudad, con su penetración y la fila Total.',
      ),
      cap(
        'segmentar',
        'es',
        'La tarjeta «Por eje» con Gran Maracay elegido y sus habitantes sumados, los filtros de prioridad y de eje, el botón «Descargar CSV» y la tabla ordenada de mayor a menor por habitantes.',
        'Un eje elegido, la tabla por habitantes y «Descargar CSV».',
      ),
      cap(
        'importar',
        'es',
        'El formulario «Importar lista» con el archivo de Carabobo leído: dice cuántas ciudades están listas y que la fila 4 está mal porque la prioridad va del 1 al 3.',
        'Antes de cargar dice cuántas leyó y qué fila está mal.',
      ),
    ],
    preguntas: [
      '¿Cuánta gente de Maracay ya está en Divoox?',
      '¿Cómo cargo las ciudades de otro estado?',
      '¿Cómo veo los conductores pendientes de una ciudad?',
      '¿Por qué una cuenta no suma en ninguna ciudad?',
      '¿Qué ve el Gerente de Zona?',
      '¿Cuántos habitantes tiene el Gran Maracay?',
      '¿Cómo bajo la tabla a Excel?',
    ],
    pasos: [
      'Abre Personas, «Ciudades y municipios», y elige el estado.',
      'Para una campaña: toca el eje en «Por eje» o filtra por prioridad, ordena por «Habitantes» y toca «Descargar CSV».',
      'Lee la penetración y los pendientes de cada ciudad; toca una ciudad para abrir sus Verificaciones.',
      'Para un estado nuevo: «Importar lista», elige el archivo JSON, escribe la zona y revisa el resumen.',
      'Corrige en el archivo las filas que salgan mal, o cárgalo así: solo entran las buenas. Toca «Cargar N ciudades».',
      'Para una ciudad suelta: «Agregar ciudad». Para cambiarla: sus tres puntos, «Editar».',
    ],
    nota: 'Los habitantes son estimados. La penetración cuenta solo las cuentas que dijeron dónde viven.',
  },
  en: {
    id: 'cities-catalog',
    titulo: 'Cities and municipalities',
    resumen:
      'Each city with its municipality (or county), estimated population, priority and zone; how many customers, drivers and businesses live there, what share of the people are already on Divoox and how many are waiting for verification.',
    explicacion: [
      'Where it is: in the menu, People, right under “Sign-up funnel”. Choose the state at the top; below there is one row per city and a “Total” row.',
      'What each column says: estimated population (an estimate, not a census, so it says “estimated”), the customers, drivers and businesses living in that municipality, the penetration (all those accounts over the population) and, for drivers and businesses, how many are verified and how many are pending.',
      'How we know where each person lives: when they sign up, customers, drivers and businesses choose their state and city, and the city carries its municipality. Counting is by municipality. Older accounts that never said where they live don’t count in any city until they answer the city question in the app.',
      'Priority: 1 is where we work first, 2 next and 3 later. It orders the work of the Zone Manager and of recruiting.',
      'The campaign axis groups cities to segment campaigns, for example “Greater Novi” for priority 1, a corridor for priority 2 and the outer ring for priority 3. Above the table, “By axis” adds up the estimated population of each axis; tap one to see only its cities.',
      'Segmenting: tap the “Population”, “Priority” or “Penetration” heading to sort the table (another tap reverses it). The priority and axis filters keep only those cities. “Download CSV” downloads exactly what you see, with state, city, municipality, axis, priority, population, customers, drivers, businesses, registered and penetration, to open in Excel or Google Sheets.',
      'Seeing the people of a city: tap the city name and Verifications opens filtered to that city. Verifications also has the “Where they live” filter, with the state and the city with its municipality.',
      'Loading a new state without programming: “Import list”, choose the JSON file (a list with state, city, municipality, estimated population and priority from 1 to 3; the zone and the axis are optional) and type the Divoox zone they belong to. A row without an axis takes the one for its priority in that state and never erases one the city already had. Before loading it tells you how many cities it read and which row is wrong and why. A city that already existed is updated, never duplicated.',
      'A single city: “Add city”, with its axis (left empty, it takes the one for its priority). To change or remove one, its three dots, “Edit” or “Remove from catalog”. Removing a city from the catalog doesn’t touch any account: it just stops showing in the table.',
      'The Zone Manager sees the same table in their panel, under “My team”, in “Your cities”, only with the cities of their zones. They only look; loading and editing belong to the Divoox team with settings permission.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'The “Cities and municipalities” screen for Michigan: the “By axis” cards and Novi, Farmington Hills and other cities with their county, axis, zone, priority, estimated population, customers, drivers, businesses, penetration, verified and pending.',
        'One row per city, with its penetration and the Total row.',
      ),
      cap(
        'segmentar',
        'en',
        'The “By axis” cards with Greater Novi chosen and its population added up, the priority and axis filters, the “Download CSV” button and the table sorted by population, largest first.',
        'One axis chosen, the table by population and “Download CSV”.',
      ),
      cap(
        'importar',
        'en',
        'The “Import list” form open, with the file picker and the Divoox zone field.',
        'Choose the file and the zone; it reads the list before loading.',
      ),
    ],
    preguntas: [
      'How many people in a city are already on Divoox?',
      'How do I load the cities of another state?',
      'How do I see the pending drivers of a city?',
      'Why doesn’t an account count in any city?',
      'What does the Zone Manager see?',
      'What is the population of an axis?',
      'How do I download the table to Excel?',
    ],
    pasos: [
      'Open People, “Cities and municipalities”, and choose the state.',
      'For a campaign: tap the axis under “By axis” or filter by priority, sort by “Population” and tap “Download CSV”.',
      'Read each city’s penetration and pending count; tap a city to open its Verifications.',
      'For a new state: “Import list”, choose the JSON file, type the zone and check the summary.',
      'Fix the wrong rows in the file, or load it as it is: only the good rows go in. Tap “Load N cities”.',
      'For a single city: “Add city”. To change it: its three dots, “Edit”.',
    ],
    nota: 'Population figures are estimates. Penetration only counts accounts that said where they live.',
  },
};
