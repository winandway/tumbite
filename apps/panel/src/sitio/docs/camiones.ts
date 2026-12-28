import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela, visible desde cualquier país.
 * Las guías públicas, en español e inglés:
 * - «Contratar un camión» (sección «Pedir»): ver los camiones de la ciudad, publicar la carga una sola
 *   vez, recibir los precios, cerrar el trato en el chat y seguir el flete en su tarjeta;
 * - «Ofrecer tu camión» (sección «Repartidores»): las cargas publicadas, contestar con tu precio, la
 *   tarjeta de acuerdo, los pasos del flete y tu aviso.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-camiones.mjs` contra el servidor local del
 * recorrido. En español, una persona en Venezuela. En inglés, una persona en Estados Unidos que
 * contrata un camión en Venezuela: es el caso real que dictó Richard (decisión de Gerencia, 26 dic),
 * no camiones dentro de Estados Unidos. Ninguna guía sin capturas: entran en Docs SOLO cuando
 * `CAMIONES_PUBLICADA` es true; `camiones.test.ts` se pone en rojo si las capturas existen y las guías
 * siguen sin publicar, o al revés.
 */
export const CAMIONES_PUBLICADA = true;

/** Los nombres de las capturas, en su orden. */
export const CAPTURAS_CAMIONES = [
  'cliente-inicio',
  'cliente-portada',
  'cliente-ficha',
  'cliente-publicar',
  'cliente-precios',
  'cliente-chat',
  'cliente-acuerdo',
  'cliente-tarjeta-viva',
  'cliente-documentos',
  'cliente-guia',
  'cliente-mover-dia',
  'driver-cargas',
  'driver-chat',
  'driver-acuerdo',
  'driver-fletes',
  'driver-aviso',
  'driver-permisos',
] as const;

const foto = (
  nombre: (typeof CAPTURAS_CAMIONES)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({ src: `/docs/camiones-${nombre}-${idioma}.webp`, alt, pie });

type Par = { cliente: Guia; conductor: Guia };

const ES: Par = {
  cliente: {
    id: 'hire-a-truck',
    titulo: 'Contratar un camión',
    resumen:
      'Publicas tu carga una sola vez y los camiones de la ciudad te contestan con su precio. Escoges el que te convenga, cierras el trato en el chat de Divoox y sigues el flete paso a paso.',
    explicacion: [
      'En el inicio de la app Divoox toca «Camiones». Ves los camiones de la ciudad con su foto, su capacidad y si están conectados ahora. Al abrir uno pasas todas sus fotos con el dedo, y con un toque las ves en grande. Cada uno lleva la marca «Perfil verificado por Divoox»: conductor, documentos y vehículo verificados.',
      'Puedes contratar un camión en Venezuela desde cualquier país. Si estás fuera, primero escoges la ciudad donde está la carga.',
      'Toca «Publicar mi carga». Son cuatro preguntas, una por pantalla: qué vas a llevar, dónde se recoge, dónde se entrega, y qué día y a qué hora. Si la hora te da igual, tocas «Cualquier hora».',
      'Después ves tu pedido completo y el botón te dice a cuántos camiones les llega. Ahí mismo, si quieres, agregas fotos de la carga (hasta cinco), el tipo de camión, los ayudantes, el piso y si hay ascensor, un punto de referencia, quién recibe al camión, y el peso y el tipo de carga. Nada de eso es obligatorio: sirve para que te pongan un precio más justo. Si pones el peso, solo se les avisa a los camiones que pueden con esa carga.',
      'Al escribir un lugar salen primero los barrios de la ciudad. Si el tuyo no está, escríbelo igual y toca «Usar» para marcarlo en el mapa: se queda con el nombre que pusiste. Los barrios vienen de OpenStreetMap, © sus colaboradores.',
      'Si otra persona va a estar en la recogida o en la entrega, pones su nombre y su teléfono en «Quién recibe al camión». Es opcional, y solo lo ve el conductor que contrates. Las fotos de la carga las ven solo los camiones que la pueden llevar.',
      'Ningún conductor ve todavía tu dirección exacta: para ponerte su precio, ven solo el sector de cada lugar y la distancia. Si eliges tus direcciones de la lista de sugerencias, el sector y la distancia salen más exactos.',
      'Los que quieran te contestan con su precio. Ves todas las respuestas juntas, con la foto del camión y la reputación del conductor, y abres el chat con el que te interese.',
      'También puedes abrir un camión de la lista. Si está conectado, tocas «Pedir este camión»; si está desconectado, «Avisarle que lo necesito», y el aviso le llega igual.',
      'Mientras tu carga está abierta la encuentras arriba, en Camiones. Si vuelves a tocar «Publicar mi carga», la app te enseña el pedido que ya tienes: lo sigues, lo cambias, lo cancelas o pides otro camión. Si cambias el día, la hora, la ruta o lo que llevas, les avisamos a los camiones que ya te contestaron; si ya tenías un acuerdo, te lo mandan otra vez. Las fotos y la persona que recibe las cambias cuando quieras, sin que nadie tenga que contestarte de nuevo. Los datos de tu última carga salen puestos, para que no los escribas de nuevo.',
      'Todo se conversa en el chat de Divoox. Cierra tu trato ahí: así cuentas con nuestro respaldo. Cuando se ponen de acuerdo, el conductor te manda una tarjeta con la carga, la ruta, el día, el precio y cuándo se paga: al cargar, mitad y mitad o al entregar. Tú la aceptas o le pides un cambio. Cuando la aceptas, ese conductor ve la dirección exacta.',
      'Al aceptar, el camión queda contratado y aparece una tarjeta en tu inicio con los pasos del flete: contratado, carga recogida, en viaje, entregado y pagado.',
      'Si alguien te escribe algo ofensivo, repórtalo desde ese mensaje o bloquea a la persona desde los tres puntos del chat.',
      'Desde que contratas pueden llamarse por la app, sin que nadie vea el número del otro.',
      'Con el camión contratado puedes adjuntar los documentos del viaje: hasta cinco, en PDF o foto. Son opcionales y solo los ve tu conductor contratado. Se borran solos 30 días después de la entrega, o 7 días después si el flete se cancela. Si hay un problema abierto con el flete, se guardan hasta resolverlo.',
      'Si la oficina de la guía te pide los datos del camión, los copias en «Datos para la guía»: el nombre del conductor, el modelo y la placa. Salen solo con el camión contratado.',
      'Si hay que cambiar la fecha, cualquiera de los dos toca «Mover el día» y el otro acepta. El precio, los documentos y el chat quedan igual. Se puede hasta que se recoja la carga.',
      'El flete se lo pagas tú al conductor, por pago móvil, cuando diga el acuerdo. Los datos para pagar te salen en ese momento. Si estás fuera, puede pagarlo un familiar allá. Divoox no cobra ese dinero ni te pide una tarjeta. Al final, los dos se califican.',
    ],
    capturas: [
      foto(
        'cliente-inicio',
        'es',
        'El inicio de la app Divoox con el cuadro «Camiones» entre los servicios y el banner «Contrata camiones».',
        '«Camiones» está en el inicio, junto a los demás servicios.',
      ),
      foto(
        'cliente-portada',
        'es',
        'La pantalla «Camiones» con el botón para publicar la carga y la lista de camiones de la ciudad, cada uno con su foto, su capacidad y su estado.',
        'Ves los camiones de la ciudad, conectados o no.',
      ),
      foto(
        'cliente-ficha',
        'es',
        'La ficha de un camión con sus fotos, su capacidad, la marca «Perfil verificado por Divoox» y el botón para avisarle.',
        'Abres un camión y le avisas que lo necesitas.',
      ),
      foto(
        'cliente-publicar',
        'es',
        'El pedido completo antes de enviarlo: qué llevas, dónde se recoge, dónde se entrega, qué día y a qué hora, y lo que puedes agregar.',
        'Revisas tu pedido y lo envías una sola vez.',
      ),
      foto(
        'cliente-precios',
        'es',
        'Tu carga publicada con los precios que contestaron varios camiones, cada uno con su foto y su reputación.',
        'Los camiones te contestan con su precio y tú escoges.',
      ),
      foto(
        'cliente-chat',
        'es',
        'El chat con el conductor, con la línea «Cierra tu trato aquí, en el chat de Divoox» arriba y los mensajes de los dos.',
        'Conversas con el conductor en el chat de Divoox.',
      ),
      foto(
        'cliente-acuerdo',
        'es',
        'La tarjeta de acuerdo dentro del chat, con la carga, la ruta, el día, el precio y el botón para aceptar.',
        'El conductor te manda la tarjeta de acuerdo y tú la aceptas.',
      ),
      foto(
        'cliente-tarjeta-viva',
        'es',
        'La tarjeta del flete con la franja verde de cinco pasos: contratado, carga recogida, en viaje, entregado y pagado.',
        'Sigues tu flete paso a paso.',
      ),
      foto(
        'cliente-documentos',
        'es',
        'La pantalla «Permisos y guías del viaje» con dos archivos adjuntos y el botón para adjuntar un PDF o una foto.',
        'Adjuntas los documentos del viaje, si hacen falta.',
      ),
      foto(
        'cliente-guia',
        'es',
        '«Datos para la guía» con el nombre del conductor, el modelo y la placa del camión, y el botón para copiarlos.',
        'Copias los datos del camión para la oficina de la guía.',
      ),
      foto(
        'cliente-mover-dia',
        'es',
        'La casilla para escoger otro día del flete y el botón para proponérselo al conductor.',
        'Propones otro día sin perder el acuerdo.',
      ),
    ],
    preguntas: [
      '¿Cómo contrato un camión con Divoox?',
      '¿Puedo contratar un camión en Venezuela estando en otro país?',
      '¿Quién pone el precio del flete?',
      '¿Cómo le pago al conductor?',
      '¿Por qué no veo el número de teléfono del conductor?',
      '¿Cómo sé que el camión es de confianza?',
      '¿Quién ve los documentos que adjunto?',
    ],
    pasos: [
      'Abre la app Divoox y toca «Camiones».',
      'Si estás fuera de Venezuela, escoge la ciudad donde está la carga.',
      'Toca «Publicar mi carga» y contesta las cuatro preguntas: qué llevas, dónde se recoge, dónde se entrega y cuándo.',
      'Revisa tu pedido, agrega fotos si quieres y envíalo.',
      'Espera los precios y abre el chat con el camión que te interese.',
      'Acepta la tarjeta de acuerdo que te manda el conductor.',
      'Sigue el flete en su tarjeta y págale al conductor cuando diga el acuerdo.',
      'Califica al conductor.',
    ],
    nota: 'El precio lo acuerdan tú y el conductor. Cierra siempre tu trato en el chat de Divoox: lo que se acuerda ahí queda guardado y cuenta con nuestro respaldo.',
  },
  conductor: {
    id: 'offer-your-truck',
    titulo: 'Ofrecer tu camión',
    resumen:
      'Si tienes un camión aprobado en Divoox Driver, ves las cargas que publican los clientes de tu ciudad, contestas con tu precio y cierras el trato en el chat. Tu camión se ve siempre, estés conectado o no.',
    explicacion: [
      'Entra a divoox.com/cargas desde tu celular, con la misma cuenta de Divoox Driver. Es la página de Driver para tu camión: ahí ves las cargas cuando tienes un camión de carga aprobado y el servicio está abierto en tu ciudad. No hay que registrarlo de nuevo ni descargar nada.',
      'Tu cuenta funciona en un solo sitio a la vez. Al entrar por divoox.com/cargas se cierra en la app, y los avisos te siguen llegando al celular. Para volver a recibir viajes, entra otra vez en la app: tu precio, tu chat y tu acuerdo quedan guardados.',
      'Tu camión sale en la lista de los clientes con su foto, su capacidad y si estás conectado. En «Mi aviso» pones cuántos kilos y cuántos metros cúbicos lleva, escribes una nota y lo escondes cuando no quieras recibir cargas.',
      'Tu camión puede llevar hasta diez fotos: de frente, de lado, completo, por dentro y cargado. Las subes todas de una vez, las ordenas y escoges la portada, que es la que sale en la lista. Que no se vean placas ni números de teléfono. Revisamos cada foto antes de que la vea el cliente; si hay que cambiar alguna, te avisamos cuál y las demás siguen publicadas.',
      'Cuando alguien publica una carga que tu camión puede llevar, te avisamos en Divoox Driver y por correo. En la pestaña «Cargas» ves lo que la gente necesita mover: qué lleva, de qué sector a qué sector, la distancia en línea recta, qué día y, si el cliente la puso, a qué hora. La dirección exacta te sale cuando el cliente acepta tu acuerdo. Si es una mudanza, también si tienes que llevar ayudantes y en qué piso es. Si te interesa, contestas con tu precio. Lo puedes cambiar o retirar mientras no haya acuerdo.',
      'Después de contestar, se abre el chat con el cliente. Cierra tu trato ahí: así cuentas con nuestro respaldo.',
      'Cuando se pongan de acuerdo, tú llenas la tarjeta de acuerdo con la carga, el día, el precio y cuándo te pagan (al cargar, mitad y mitad o al entregar), y se la mandas. La ruta ya viene puesta con lo que publicó el cliente; si cambia, la corrige él en su carga. Cuando el cliente la acepta, el flete queda contratado y ya se pueden llamar por la app, sin mostrar números.',
      'En «Mis fletes» marcas cada paso: carga recogida, en viaje y entregado. El cliente los ve en su app. Si el cliente puso quién te recibe en cada lugar, ahí sale su nombre y su teléfono para llamarle. Si el cliente adjuntó los documentos del viaje, los abres desde ahí mismo. Si hay que cambiar la fecha, «Mover el día» se la propone al otro sin perder el acuerdo.',
      'En «Mi aviso» también puedes subir el ROTC y otros permisos de tu camión, en PDF o foto. Son opcionales: trabajas igual sin ellos. Solo los ve el equipo de Divoox. Cuando aprobamos tu ROTC, tu ficha dice «ROTC verificado» hasta el día en que vence, y te avisamos antes.',
      'El cliente te paga el flete directo a ti, por pago móvil, cuando diga el acuerdo. La comisión de Divoox se aparta de tu saldo de Driver cuando el cliente acepta y se cobra una sola vez, al tocar «Entregué la carga». Si el flete se cancela antes de recoger, vuelve a tu saldo. Antes de mandar la tarjeta ves cuánto es y cuánto te queda a ti.',
      'Al final, tú calificas al cliente y el cliente te califica a ti.',
    ],
    capturas: [
      foto(
        'driver-cargas',
        'es',
        'La pestaña «Cargas» de Divoox Driver con una carga: la ruta, el día, el precio que escribe el conductor y su ganancia en verde con la comisión aparte.',
        'Ves las cargas que publican los clientes de tu ciudad.',
      ),
      foto(
        'driver-chat',
        'es',
        'El chat de Divoox Driver con el cliente, con la línea del respaldo arriba y el botón para armar la tarjeta de acuerdo.',
        'Conversas con el cliente en el chat.',
      ),
      foto(
        'driver-acuerdo',
        'es',
        'La tarjeta de acuerdo en Divoox Driver con el día, el precio y cuándo se paga, y tu ganancia en verde con la comisión aparte.',
        'Llenas la tarjeta de acuerdo y ves tu ganancia.',
      ),
      foto(
        'driver-fletes',
        'es',
        'La pantalla «Mis fletes» de Divoox Driver con un flete en curso, su franja de pasos y el botón para marcar el siguiente.',
        'Marcas cada paso del flete.',
      ),
      foto(
        'driver-aviso',
        'es',
        'La pantalla «Mi aviso» de Divoox Driver con las fotos del camión, la portada marcada, los kilos y los metros cúbicos.',
        'Subes las fotos de tu camión y escoges la portada.',
      ),
      foto(
        'driver-permisos',
        'es',
        'La parte de permisos de «Mi aviso»: el ROTC verificado con su vencimiento y el botón para agregar otros permisos.',
        'Subes el ROTC y otros permisos, si los tienes.',
      ),
    ],
    preguntas: [
      '¿Cómo ofrezco mi camión en Divoox?',
      '¿Tengo que estar conectado para que vean mi camión?',
      '¿Cuánto cobra Divoox por un flete?',
      '¿Cómo me paga el cliente?',
      '¿Puedo cambiar mi precio después de contestar?',
      '¿Cuántas fotos puedo poner de mi camión?',
      '¿Necesito el ROTC para ofrecer mi camión?',
    ],
    pasos: [
      'Entra a divoox.com/cargas con tu cuenta de Divoox Driver.',
      'Abre la pestaña «Cargas» y escoge una carga.',
      'Contesta con tu precio.',
      'Conversa con el cliente en el chat.',
      'Llena la tarjeta de acuerdo y mándasela.',
      'Cuando la acepte, marca cada paso en «Mis fletes».',
      'Recibe tu pago y califica al cliente.',
    ],
    nota: 'Para armar un acuerdo tienes que poder cubrir la comisión de ese flete: cuentan tu saldo, tus ganancias en la app y tu crédito, si tienes. Si no te alcanza, la app te lo dice antes de mandar la tarjeta.',
  },
};

const EN: Par = {
  cliente: {
    id: 'hire-a-truck',
    titulo: 'Hire a truck',
    resumen:
      'You post your load once and the trucks in that city reply with their price. You pick the one that suits you, close the deal in the Divoox chat and follow the haul step by step.',
    explicacion: [
      'On the Divoox home screen, tap “Trucks.” You see the trucks in the city with their photo, their capacity and whether they are online now. Open one to swipe through all its photos, and tap a photo to see it full screen. Each one carries the “Profile verified by Divoox” mark: driver, documents and vehicle verified.',
      'Trucks are available in Venezuela, and you can hire one from any country. If you are in the United States and need to move something for your family there, you first choose the city in Venezuela where the load is.',
      'Tap “Post my load.” There are four questions, one per screen: what you are hauling, where the pickup is, where the delivery is, and what day and time. If any time works, tap “Any time.”',
      'Then you see your whole request, and the button tells you how many trucks it goes to. Right there, if you want, you add photos of the load (up to five), the type of truck, helpers, the floor and whether there is an elevator, a landmark, who meets the truck, and the weight and type of load. None of that is required: it helps you get a fairer price. If you add the weight, only trucks that can carry it are notified.',
      'As you type a place, the city’s neighborhoods come up first. If yours isn’t there, type it anyway and tap “Use” to mark it on the map: it keeps the name you gave it. Neighborhoods come from OpenStreetMap, © its contributors.',
      'If someone else will be at the pickup or the delivery, add their name and phone under “Who meets the truck.” It’s optional, and only the driver you hire sees it. Only the trucks that can take your load see its photos.',
      'No driver sees your exact address yet: to give you a price, they only see the area of each place and the distance. If you pick your addresses from the suggestions, the area and the distance are more accurate.',
      'The ones who want the job reply with their price. You see all the replies together, with the truck’s photo and the driver’s rating, and open the chat with the one you like.',
      'You can also open a truck from the list. If it is online, tap “Request this truck”; if it is offline, tap “Let them know I need it” and the driver still gets the notice.',
      'While your load is open, you’ll find it at the top of Trucks. If you tap “Post my load” again, the app shows you the request you already have: view it, change it, cancel it, or request another truck. If you change the day, the time, the route or what you’re hauling, we notify the trucks that already replied; if you already had an agreement, they send it again. You can change the photos and the person receiving the truck anytime, and nobody has to reply again. The details of your last load are already filled in, so you don’t type them again.',
      'Everything is discussed in the Divoox chat. Close your deal there: that is how you count on our support. Once you agree, the driver sends you a card with the load, the route, the day, the price and when it is paid: at loading, half and half or on delivery. You accept it or ask for a change. Once you accept, that driver sees the exact address.',
      'When you accept, the truck is hired and a card shows on your home screen with the steps of the haul: hired, load picked up, on the way, delivered and paid.',
      'If someone writes something offensive, report it from that message or block the person from the three dots in the chat.',
      'Once you book, you can call each other in the app, and nobody sees the other person’s number.',
      'Once the truck is hired you can attach the trip documents: up to five, as PDFs or photos. They are optional and only your hired driver sees them. They are deleted on their own 30 days after delivery, or 7 days after a cancellation. If there is an open problem with the haul, they are kept until it is solved.',
      'If the permit office asks for the truck’s details, copy them from “Details for the permit”: the driver’s name, the model and the plate. They only show once the truck is hired.',
      'If the date has to change, either of you taps “Move the day” and the other one accepts. The price, the documents and the chat stay the same. You can do it until the load is picked up.',
      'The haul is paid in Venezuela, directly to the driver, when the agreement says so. The payment details show at that moment. A family member there can make the payment. Divoox does not collect that money or ask you for a card. At the end, you rate each other.',
    ],
    capturas: [
      foto(
        'cliente-inicio',
        'en',
        'The Divoox home screen with the “Trucks” tile among the services.',
        '“Trucks” is on the home screen, next to the other services.',
      ),
      foto(
        'cliente-portada',
        'en',
        'The “Trucks” screen with the city in Venezuela chosen, the button to post a load and the list of trucks, each with its photo, capacity and status.',
        'You choose the city and see its trucks, online or not.',
      ),
      foto(
        'cliente-ficha',
        'en',
        'A truck’s page with its photos, its capacity, the “Profile verified by Divoox” mark and the button to notify the driver.',
        'You open a truck and let the driver know you need it.',
      ),
      foto(
        'cliente-publicar',
        'en',
        'The whole request before sending it: what you are hauling, the pickup, the delivery, the day and time, and what you can add.',
        'You review your request and send it once.',
      ),
      foto(
        'cliente-precios',
        'en',
        'Your posted load with the prices several trucks replied with, each with its photo and rating.',
        'Trucks reply with their price and you choose.',
      ),
      foto(
        'cliente-chat',
        'en',
        'The chat with the driver, with the line “Close your deal here, in the Divoox chat” on top and both people’s messages.',
        'You talk with the driver in the Divoox chat.',
      ),
      foto(
        'cliente-acuerdo',
        'en',
        'The agreement card inside the chat, with the load, the route, the day, the price and the button to accept.',
        'The driver sends you the agreement card and you accept it.',
      ),
      foto(
        'cliente-tarjeta-viva',
        'en',
        'The haul card with the green five-step bar: hired, load picked up, on the way, delivered and paid.',
        'You follow the haul step by step.',
      ),
      foto(
        'cliente-documentos',
        'en',
        'The “Haul permits and waybills” screen with two files attached and the button to attach a PDF or a photo.',
        'You attach the trip documents, if they are needed.',
      ),
      foto(
        'cliente-guia',
        'en',
        '“Details for the permit” with the driver’s name, the truck’s model and plate, and the button to copy them.',
        'You copy the truck’s details for the permit office.',
      ),
      foto(
        'cliente-mover-dia',
        'en',
        'The field to pick another day for the haul and the button to suggest it to the driver.',
        'You suggest another day without losing the deal.',
      ),
    ],
    preguntas: [
      'How do I hire a truck with Divoox?',
      'Can I hire a truck in Venezuela from the United States?',
      'Who sets the price of the haul?',
      'How is the driver paid?',
      'Why can’t I see the driver’s phone number?',
      'How do I know the truck can be trusted?',
      'Who sees the documents I attach?',
    ],
    pasos: [
      'Open the Divoox app and tap “Trucks.”',
      'Choose the city in Venezuela where the load is.',
      'Tap “Post my load” and answer the four questions: what you are hauling, the pickup, the delivery, and when.',
      'Review your request, add photos if you want, and send it.',
      'Wait for the prices and open the chat with the truck you like.',
      'Accept the agreement card the driver sends you.',
      'Follow the haul on its card; the driver is paid when the agreement says so.',
      'Rate the driver.',
    ],
    nota: 'You and the driver agree on the price. Always close your deal in the Divoox chat: what is agreed there is kept on record and has our support.',
  },
  conductor: {
    id: 'offer-your-truck',
    titulo: 'Offer your truck',
    resumen:
      'If you have an approved truck in Divoox Driver, you see the loads customers post in your city, reply with your price and close the deal in the chat. Your truck is always listed, online or not.',
    explicacion: [
      'Go to divoox.com/cargas on your phone and sign in with your Divoox Driver account. It is the Driver page for your truck: you see the loads there when you have an approved cargo truck and the service is open in your city. You do not register the truck again or download anything.',
      'Your account works in one place at a time. Signing in at divoox.com/cargas signs you out of the app, and notices keep reaching your phone. To get rides again, sign back in on the app: your price, your chat and your agreement are saved.',
      'Your truck appears on the customers’ list with its photo, its capacity and whether you are online. In “My listing” you enter how many pounds and cubic meters it carries, write a note and hide it when you do not want loads.',
      'Your truck can have up to ten photos: the front, the side, the whole truck, the inside and loaded. You upload them all at once, put them in order and choose the cover, which is the one on the list. Make sure no plates or phone numbers show. We review each photo before customers see it; if one needs changing, we tell you which one and the rest stay up.',
      'When someone posts a load your truck can carry, we let you know in Divoox Driver and by email. In the “Loads” tab you see what people need moved: what it is, from which area to which area, the straight-line distance, on what day and, if the customer set it, at what time. You get the exact address when the customer accepts your deal. For a move, you also see whether you need to bring helpers and which floor it is on. If you want the job, you reply with your price. You can change or withdraw it while there is no agreement.',
      'After you reply, the chat with the customer opens. Close your deal there: that is how you count on our support.',
      'Once you agree, you fill in the agreement card with the load, the day, the price and when you get paid (at loading, half and half or on delivery), and send it. The route is already set from what the customer posted; if it changes, they update it in their load. When the customer accepts it, the haul is hired and you can call each other in the app, with no numbers shown.',
      'In “My hauls” you mark each step: load picked up, on the way and delivered. The customer sees them in their app. If the customer added who meets you at each place, you get their name and phone number there so you can call them. If the customer attached the trip documents, you open them right there. If the date has to change, “Move the day” suggests a new one without losing the deal.',
      'In “My listing” you can also upload the ROTC, Venezuela’s registry of cargo transport operators, and other permits for your truck, as PDFs or photos. They are optional: you work the same without them. Only the Divoox team sees them. Once we approve your ROTC, your page says “ROTC verified” until the day it expires, and we let you know beforehand.',
      'The customer pays the haul directly to you, when the agreement says so. The Divoox commission is held from your Driver balance when the customer accepts and charged once, when you tap “I delivered the load.” If the haul is canceled before pickup, it goes back to your balance. Before you send the card you see how much it is and how much you keep.',
      'At the end, you rate the customer and the customer rates you.',
    ],
    capturas: [
      foto(
        'driver-cargas',
        'en',
        'The “Loads” tab in Divoox Driver with one load: the route, the day, the price the driver types and the earnings in green with the commission shown separately.',
        'You see the loads customers post in your city.',
      ),
      foto(
        'driver-chat',
        'en',
        'The Divoox Driver chat with the customer, with the support line on top and the button to build the agreement card.',
        'You talk with the customer in the chat.',
      ),
      foto(
        'driver-acuerdo',
        'en',
        'The agreement card in Divoox Driver with the day, the price and when it is paid, and your earnings in green with the commission shown separately.',
        'You fill in the agreement card and see your earnings.',
      ),
      foto(
        'driver-fletes',
        'en',
        'The “My hauls” screen in Divoox Driver with a haul in progress, its step bar and the button to mark the next one.',
        'You mark each step of the haul.',
      ),
      foto(
        'driver-aviso',
        'en',
        'The “My listing” screen in Divoox Driver with the truck’s photos, the cover marked, the pounds and the cubic meters.',
        'You upload your truck’s photos and choose the cover.',
      ),
      foto(
        'driver-permisos',
        'en',
        'The permits section of “My listing”: the verified ROTC with its expiration date and the button to add other permits.',
        'You upload the ROTC and other permits, if you have them.',
      ),
    ],
    preguntas: [
      'How do I offer my truck on Divoox?',
      'Do I have to be online for my truck to be seen?',
      'How much does Divoox charge for a haul?',
      'How does the customer pay me?',
      'Can I change my price after replying?',
      'How many photos can I add of my truck?',
      'Do I need the ROTC to offer my truck?',
    ],
    pasos: [
      'Go to divoox.com/cargas and sign in with your Divoox Driver account.',
      'Open the “Loads” tab and pick a load.',
      'Reply with your price.',
      'Talk with the customer in the chat.',
      'Fill in the agreement card and send it.',
      'Once it is accepted, mark each step in “My hauls.”',
      'Get paid and rate the customer.',
    ],
    nota: 'To build an agreement you have to be able to cover the commission for that haul: your balance, your in-app earnings and your credit, if you have it, all count. If it is not enough, the app tells you before you send the card.',
  },
};

export const GUIAS_CAMIONES: { es: Par; en: Par } = { es: ES, en: EN };
