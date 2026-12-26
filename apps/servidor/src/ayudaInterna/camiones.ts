import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela. Ayuda INTERNA (no va a Docs
 * públicos): encender Camiones por ciudad, sus interruptores y topes, y leer o cancelar los acuerdos.
 * La guía pública para el cliente y el conductor va en Docs.
 * Capturas: scripts/recorrido/capturas-camiones.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `camiones-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const camionesAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'trucks-classifieds',
    titulo: 'Camiones: encender una ciudad, sus interruptores y los acuerdos',
    resumen:
      'Camiones funciona como avisos clasificados: el cliente publica su carga una vez, los camiones de la ciudad contestan con su precio y el trato se cierra por el chat. El pago del flete es entre ellos; Divoox cobra su comisión del saldo del conductor al entregar.',
    explicacion: [
      'Dónde está: «Países y servicios», tarjeta «Camiones por ciudad». Cada ciudad tiene su botón «Encender en …» o «Apagar en …». Nace apagada en todas. Apagarla la quita de las apps al instante; no borra cargas ni acuerdos, y los fletes ya contratados siguen hasta terminar.',
      'Qué pasa al encender una ciudad: el cuadro «Camiones» aparece en el inicio de la app Divoox para todas las personas, en cualquier país, en el cuarto puesto; «Licores» pasa a ser el primer cuadro de «Más servicios». Quien está fuera de esa ciudad escoge primero la ciudad donde se recoge la carga. Con todas las ciudades apagadas, el inicio queda como siempre.',
      'Qué camiones salen: los vehículos de carga aprobados en Verificaciones (pick-up, van, 350, cava, refrigerado y mudanza) de conductores con su cuenta aprobada en esa ciudad. Se ven siempre, conectados o no. El conductor puede ocultar el suyo desde Driver, en «Mi aviso».',
      'Cómo se cierra un trato: el cliente publica qué lleva, de dónde a dónde y qué día. Los conductores contestan con su precio. Conversan por el chat de la app. El conductor manda la tarjeta de acuerdo y el cliente la acepta. Desde ahí corre la tarjeta viva: Contratado, Carga recogida, En viaje, Entregado y Pagado. Al final se califican los dos.',
      'El celular: ninguna pantalla muestra el número del otro. Si alguien escribe un celular en el chat antes del acuerdo, sale un aviso amarillo que informa y no bloquea. El interruptor «Tapar el celular escrito antes del acuerdo» nace apagado; encendido, además tapa los dígitos. En la nota del camión, la carga publicada y la tarjeta de acuerdo no se puede escribir un celular: la app lo dice en esa misma casilla. El celular de cada uno no se comparte tampoco después del acuerdo: siguen por el chat.',
      'La comisión: es la de la ciudad (la política de comisiones por ciudad). Se comprueba que el conductor tenga saldo cuando arma el acuerdo y se cobra una sola vez, al marcar «Entregado». Si no le alcanza, queda pendiente y no puede armar otro acuerdo hasta recargar. Al cliente nunca se le muestra la comisión.',
      'A quién le avisa una carga publicada: a los camiones de la ciudad que pueden con ella, dentro de Driver con su notificación y con un correo a cada uno. Si el cliente dijo el peso, a las camionetas y camiones que llevan menos kilos no les llega ni les sale en su lista. Cuentan los kilos que el conductor puso en «Mi aviso» o, si no puso, los de su tipo de vehículo.',
      'Mensajes de texto: publicar una carga nunca manda mensajes de texto. Solo sale uno cuando el cliente abre un camión concreto y toca «Avisarle que lo necesito», y ese camión está desconectado. El interruptor «Mensaje de texto cuando un cliente le avisa a un camión desconectado» nace apagado; encendido, tiene topes por camión, por cliente y por ciudad, y no manda nada en las horas de silencio.',
      'El banner: «Banner “Contrata camiones” en el inicio» pone o quita el banner del carrusel sin compilar las apps. Solo sale donde hay Camiones encendido.',
      'Los acuerdos: abajo, cada acuerdo va en su tarjeta, con la ciudad, quién contrató a quién, la carga, la ruta, el día, el precio del flete y la comisión en verde. Mientras la carga no esté entregada, el botón «Cancelar el flete de … con …» lo cancela con un motivo que les llega a los dos; queda anotado en la auditoría. Si la carga no se había recogido, vuelve a quedar publicada; si ya iba en el camión, queda cerrada.',
    ],
    capturas: [
      cap(
        'ciudades',
        'es',
        'La tarjeta «Camiones por ciudad» de Países y servicios con cada ciudad apagada, sus camiones aprobados y sus cargas abiertas.',
        'Así nace: todas las ciudades apagadas.',
      ),
      cap(
        'ajustes',
        'es',
        'Los interruptores y los topes de Camiones, con el botón «Guardar los cambios de Camiones».',
        'Los interruptores y los topes: se guardan con un solo botón.',
      ),
      cap(
        'acuerdos',
        'es',
        'La lista de acuerdos de Camiones: cada uno en su tarjeta, con la ciudad, la comisión en verde y su botón de cancelar.',
        'Cada acuerdo en su tarjeta, con sus botones dentro.',
      ),
    ],
    preguntas: [
      '¿Cómo enciendo Camiones en una ciudad?',
      '¿Por qué aparece Camiones en el inicio de alguien que está en otro país?',
      '¿Cuándo se cobra la comisión de un flete?',
      '¿Cómo cancelo un flete que llegó a soporte?',
      '¿Cómo quito el banner de Camiones del inicio?',
    ],
    pasos: [
      'Abre «Países y servicios» y baja a «Camiones por ciudad».',
      'Comprueba que la ciudad tiene camiones aprobados en su fila.',
      'Pulsa «Encender en …» en esa ciudad.',
      'Revisa los interruptores y los topes y pulsa «Guardar los cambios de Camiones».',
      'Abre la app Divoox y comprueba que el cuadro «Camiones» abre la lista de esa ciudad.',
    ],
    nota: 'Encender Camiones en producción, los mensajes de texto y la comisión de cada ciudad son decisiones de Gerencia: no se cambian sin su orden.',
  },
  en: {
    id: 'trucks-classifieds',
    titulo: 'Trucks: turning on a city, its switches and the deals',
    resumen:
      'Trucks works like classifieds: the customer posts a load once, trucks in that city reply with their price and the deal is closed in the chat. The haul is paid between them; Divoox charges its commission from the driver’s balance on delivery.',
    explicacion: [
      'Where it is: “Countries and services,” the “Trucks by city” card. Each city has its own “Turn on in …” or “Turn off in …” button. It starts off everywhere. Turning it off removes it from the apps right away; no loads or deals are deleted, and hauls already booked run until they finish.',
      'What happens when a city is turned on: the “Trucks” tile shows on the Divoox home screen for everyone, in any country, in the fourth spot; “Liquor” becomes the first tile under “More services.” People outside that city first choose the city where the load is picked up. With every city off, the home screen stays as usual.',
      'Which trucks show: cargo vehicles approved in Verifications (pickup, van, flatbed, box truck, refrigerated and moving truck) from drivers whose account is approved in that city. They always show, online or not. Drivers can hide theirs from Driver, under “My listing.”',
      'How a deal is closed: the customer posts what they are hauling, from where to where and which day. Drivers reply with their price. They talk in the app chat. The driver sends the deal card and the customer accepts it. From there the live card runs: Booked, Load picked up, On the way, Delivered and Paid. At the end both rate each other.',
      'Phone numbers: no screen shows the other person’s number. If someone writes a phone number in the chat before the deal, a yellow notice informs them and blocks nothing. The “Hide a phone number written before the deal” switch starts off; when on, it also hides the digits. The truck’s note, the posted load and the deal card do not accept a phone number: the app says so on that same field. Phone numbers are not shared after the deal either: they keep using the chat.',
      'The commission: it is the city’s commission (the per-city commission policy). The driver’s balance is checked when they build the deal and it is charged once, when they mark “Delivered.” If the balance is short, it stays pending and they cannot build another deal until they top up. Customers never see the commission.',
      'Who hears about a posted load: the trucks in that city that can carry it, inside Driver with a notification and with an email to each one. If the customer gave the weight, trucks that carry less are not notified and do not see it in their list. The weight a driver entered in “My listing” counts or, if there is none, the one for that type of vehicle.',
      'Text messages: posting a load never sends text messages. One goes out only when the customer opens a specific truck and lets it know they need it, and that truck is offline. The “Text message when a customer contacts one offline truck” switch starts off; when on, it has limits per truck, per customer and per city, and sends nothing during quiet hours.',
      'The banner: “‘Hire a truck’ banner on the home screen” adds or removes the carousel banner without rebuilding the apps. It only shows where Trucks is on.',
      'The deals: below, each deal has its own card with the city, who hired whom, the load, the route, the day, the haul price and the commission in green. Until the load is delivered, the “Cancel …’s haul with …” button cancels it with a reason that both of them receive; it is recorded in the audit log. If the load had not been picked up, it goes back to being posted; if it was already on the truck, it stays closed.',
    ],
    capturas: [
      cap(
        'ciudades',
        'en',
        'The “Trucks by city” card in Countries and services with every city off, its approved trucks and its open loads.',
        'How it starts: every city off.',
      ),
      cap(
        'ajustes',
        'en',
        'The Trucks switches and limits, with the “Save the Trucks changes” button.',
        'Switches and limits: saved with a single button.',
      ),
      cap(
        'acuerdos',
        'en',
        'The list of Trucks deals: each one on its own card, with the city, the commission in green and its cancel button.',
        'Each deal on its own card, with its buttons inside.',
      ),
    ],
    preguntas: [
      'How do I turn Trucks on in a city?',
      'Why does Trucks show on the home screen of someone in another country?',
      'When is the commission for a haul charged?',
      'How do I cancel a haul that reached support?',
      'How do I remove the Trucks banner from the home screen?',
    ],
    pasos: [
      'Open “Countries and services” and scroll to “Trucks by city.”',
      'Check that the city has approved trucks in its row.',
      'Click “Turn on in …” for that city.',
      'Review the switches and limits and click “Save the Trucks changes.”',
      'Open the Divoox app and check that the “Trucks” tile opens that city’s list.',
    ],
    nota: 'Turning Trucks on in production, text messages and each city’s commission are management decisions: they are not changed without their order.',
  },
};
