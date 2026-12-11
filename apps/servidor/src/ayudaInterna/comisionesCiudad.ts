import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-COMISIONES-POR-CIUDAD (11 dic 2026, Richard) — todos los países. Cómo ver y cambiar el
 * porcentaje de Divoox por ciudad. Solo ayuda interna: nunca va a las Docs públicas.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `comisiones-ciudad-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const comisionesCiudad: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'city-commissions',
    titulo: 'Comisiones por ciudad: cambiar el porcentaje de Divoox',
    resumen:
      'Configuración → «Comisiones por ciudad». Eliges la ciudad, escribes el porcentaje y tocas «Guardar». Cada renglón dice qué rige hoy y de dónde sale: propio de la ciudad o general del país.',
    explicacion: [
      'Hay tres porcentajes. «Moto y envíos» lo paga el Motodriver, en viajes y en envíos de paquetes. «Carro y camiones» lo paga el Autodriver y el conductor de camión de carga: comparten el mismo número. «Comercios» es lo que paga cada restaurante o tienda sobre lo que vende.',
      '«Propio de» la ciudad quiere decir que esa ciudad tiene su número y no cambia cuando cambia el general. «Volver al general» se lo quita y desde ese momento sigue el del país.',
      'El general del país está abajo, en «General de cada país». Lo heredan las ciudades sin número propio y las que se abran después. En comercios, si no se pone un general, rige la automática: 10 % los primeros tres meses de cada comercio y 13 % después. «Volver a la automática» quita el general que se haya puesto.',
      'Rige desde que guardas, para lo que se pida a partir de ese momento. Cada cambio queda en la auditoría de Dinero con tu nombre y la hora. En un país donde no se cobra comisión del saldo (Estados Unidos hoy) no aparece la casilla. Para cambiar hace falta el permiso de configurar dinero; con el de ver, solo se mira.',
      'Esta pantalla no cambia quién paga la comisión (el conductor o el cliente) ni lo que se cobra en la comida a domicilio: eso está en Dinero.',
    ],
    capturas: [
      cap(
        'ciudad',
        'es',
        'Comisiones por ciudad con una ciudad elegida: los renglones Moto y envíos, Carro y camiones y Comercios, cada uno con lo que rige hoy, de dónde sale, la casilla del porcentaje nuevo, «Guardar» y «Volver al general».',
        'Una ciudad: qué rige hoy, de dónde sale y la casilla para cambiarlo.',
      ),
      cap(
        'general',
        'es',
        'La parte «General de cada país», con el país elegido y los tres porcentajes que heredan las ciudades sin número propio.',
        'El general del país, que heredan las ciudades nuevas.',
      ),
      cap(
        'entrada',
        'es',
        'Configuración del panel con la tarjeta «Comisiones por ciudad» y su botón para abrirla.',
        'Se entra desde Configuración.',
      ),
    ],
    preguntas: [
      '¿Dónde se cambian los porcentajes?',
      '¿Cómo le pongo otra comisión a una sola ciudad?',
      '¿Qué comisión tiene una ciudad que estoy abriendo?',
      '¿Cómo vuelvo una ciudad a la comisión general?',
    ],
    pasos: [
      'Abre Configuración y toca «Abrir Comisiones por ciudad».',
      'Elige la ciudad; las que todavía no están abiertas también salen.',
      'Escribe el porcentaje nuevo en su renglón y toca «Guardar».',
      'Para quitarle su número propio, toca «Volver al general».',
    ],
    nota: 'Antes de abrir una ciudad, revisa aquí qué porcentajes va a tener.',
  },
  en: {
    id: 'city-commissions',
    titulo: 'Commissions by city: changing the Divoox percentage',
    resumen:
      'Configuration → “Commissions by city.” Choose the city, type the percentage and tap “Save.” Each row says what is in force today and where it comes from: set for the city or the country default.',
    explicacion: [
      'There are three percentages. “Moto and deliveries” is paid by the Motodriver, on rides and package deliveries. “Car and trucks” is paid by the Autodriver and the cargo truck driver: they share one number. “Businesses” is what each restaurant or store pays on what it sells.',
      '“Set for” a city means that city has its own number and does not change when the default changes. “Back to default” removes it, and from that moment the city follows the country.',
      'The country default is further down, under “Country default.” Cities without their own number use it, and so do cities opened later. For businesses, if no default is set, the automatic rule applies: 10% for each business’s first three months, then 13%. “Back to automatic” removes a default you set.',
      'It applies from the moment you save, to whatever is requested from then on. Every change is logged in the Money audit with your name and the time. In a country with no balance commission (the United States today) there is no field. Changing it requires the money settings permission; with view access you can only look.',
      'This screen does not change who pays the fee (the driver or the rider) or what is charged on food delivery: that is in Money.',
    ],
    capturas: [
      cap(
        'ciudad',
        'en',
        'Commissions by city with a city chosen: the Moto and deliveries, Car and trucks and Businesses rows, each with what is in force today, where it comes from, the new percentage field, “Save” and “Back to default.”',
        'One city: what applies today, where it comes from and the field to change it.',
      ),
      cap(
        'general',
        'en',
        'The “Country default” block, with the country chosen and the three percentages used by cities without their own.',
        'The country default, used by new cities.',
      ),
      cap(
        'entrada',
        'en',
        'The panel’s Configuration screen with the “Commissions by city” card and its button.',
        'You get there from Configuration.',
      ),
    ],
    preguntas: [
      'Where do I change the percentages?',
      'How do I set a different commission for one city?',
      'What commission does a city I am opening have?',
      'How do I put a city back on the default commission?',
    ],
    pasos: [
      'Open Configuration and tap “Open Commissions by city.”',
      'Choose the city; cities not open yet are listed too.',
      'Type the new percentage on its row and tap “Save.”',
      'To remove the city’s own number, tap “Back to default.”',
    ],
    nota: 'Before opening a city, check here which percentages it will have.',
  },
};
