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
      'Dónde está: «Países y servicios», tarjeta «Camiones por ciudad». Cada ciudad tiene su botón «Encender en …» o «Apagar en …». Nace apagada en todas. Apagarla la quita de las apps al instante; no borra cargas ni acuerdos.',
      'Qué pasa al encender una ciudad: el cuadro «Camiones» aparece en el inicio de la app Divoox para todas las personas, en cualquier país, en el cuarto puesto; «Licores» pasa a ser el primer cuadro de «Más servicios». Quien está fuera de esa ciudad escoge primero la ciudad donde se recoge la carga. Con todas las ciudades apagadas, el inicio queda como siempre.',
      'Qué camiones salen: los vehículos de carga aprobados en Verificaciones (pick-up, van, 350, cava, refrigerado y mudanza) de conductores con su cuenta aprobada en esa ciudad. Se ven siempre, conectados o no. El conductor puede ocultar el suyo desde Driver, en «Mi aviso».',
      'Cómo se cierra un trato: el cliente publica qué lleva, de dónde a dónde y qué día. Los conductores contestan con su precio. Conversan por el chat de la app. El conductor manda la tarjeta de acuerdo y el cliente la acepta. Desde ahí corre la tarjeta viva: Contratado, Carga recogida, En viaje, Entregado y Pagado. Al final se califican los dos.',
      'El celular: ninguna pantalla muestra el número del otro. Si alguien escribe un celular en el chat antes del acuerdo, sale un aviso amarillo que informa y no bloquea. Los dos interruptores de esta tarjeta cambian ese comportamiento: «Tapar el celular escrito antes del acuerdo» y «Mostrar el celular de cada uno al aceptar el acuerdo». Los dos nacen apagados.',
      'La comisión: es la de la ciudad (la política de comisiones por ciudad). Se comprueba que el conductor tenga saldo cuando arma el acuerdo y se cobra una sola vez, al marcar «Entregado». Si no le alcanza, queda pendiente y no puede armar otro acuerdo hasta recargar. Al cliente nunca se le muestra la comisión.',
      'Mensajes de texto: el interruptor «Mensaje de texto al camión desconectado» nace apagado. Encendido, el camión que no está conectado recibe un mensaje de texto cuando llega una carga, con topes por camión, por cliente y por ciudad, y sin mensajes en las horas de silencio. Con el interruptor apagado solo salen los avisos de la app.',
      'El banner: «Banner “Contrata camiones” en el inicio» pone o quita el banner del carrusel sin compilar las apps. Solo sale donde hay Camiones encendido.',
      'Los acuerdos: abajo, cada acuerdo va en su tarjeta, con la ciudad, quién contrató a quién, la carga, la ruta, el día, el precio del flete y la comisión en verde. Mientras el flete no esté pagado, el botón «Cancelar el flete de … con …» lo cancela con un motivo que les llega a los dos; queda anotado en la auditoría.',
      'El rango de precios: «Mostrar el rango de precios de viajes parecidos» nace apagado. Aun encendido, solo aparece cuando hay suficientes acuerdos reales de conductores distintos en esa ruta; nunca se muestra un precio inventado.',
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
      'Where it is: “Countries and services,” the “Trucks by city” card. Each city has its own “Turn on in …” or “Turn off in …” button. It starts off everywhere. Turning it off removes it from the apps right away; no loads or deals are deleted.',
      'What happens when a city is turned on: the “Trucks” tile shows on the Divoox home screen for everyone, in any country, in the fourth spot; “Liquor” becomes the first tile under “More services.” People outside that city first choose the city where the load is picked up. With every city off, the home screen stays as usual.',
      'Which trucks show: cargo vehicles approved in Verifications (pickup, van, flatbed, box truck, refrigerated and moving truck) from drivers whose account is approved in that city. They always show, online or not. Drivers can hide theirs from Driver, under “My listing.”',
      'How a deal is closed: the customer posts what they are hauling, from where to where and which day. Drivers reply with their price. They talk in the app chat. The driver sends the deal card and the customer accepts it. From there the live card runs: Booked, Load picked up, On the way, Delivered and Paid. At the end both rate each other.',
      'Phone numbers: no screen shows the other person’s number. If someone writes a phone number in the chat before the deal, a yellow notice informs them and blocks nothing. Two switches on this card change that: “Hide a phone number written before the deal” and “Show each other’s phone once the deal is accepted.” Both start off.',
      'The commission: it is the city’s commission (the per-city commission policy). The driver’s balance is checked when they build the deal and it is charged once, when they mark “Delivered.” If the balance is short, it stays pending and they cannot build another deal until they top up. Customers never see the commission.',
      'Text messages: the “Text message to an offline truck” switch starts off. When on, a truck that is not online gets a text message when a load arrives, with limits per truck, per customer and per city, and none during quiet hours. With the switch off, only app notifications go out.',
      'The banner: “‘Hire a truck’ banner on the home screen” adds or removes the carousel banner without rebuilding the apps. It only shows where Trucks is on.',
      'The deals: below, each deal has its own card with the city, who hired whom, the load, the route, the day, the haul price and the commission in green. While the haul is not paid, the “Cancel …’s haul with …” button cancels it with a reason that both of them receive; it is recorded in the audit log.',
      'The price range: “Show the price range of similar hauls” starts off. Even when on, it only shows once there are enough real deals from different drivers on that route; a made-up price is never shown.',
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
