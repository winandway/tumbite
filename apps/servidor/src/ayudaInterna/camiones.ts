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
      'Camiones funciona como avisos clasificados: el cliente publica su carga una vez, los camiones de la ciudad contestan con su precio y el trato se cierra por el chat. El pago del flete es entre ellos; la comisión de Divoox se aparta del saldo del conductor cuando el cliente acepta y se cobra al entregar.',
    explicacion: [
      'Dónde está: «Países y servicios», tarjeta «Camiones por ciudad». Cada ciudad tiene su botón «Encender en …» o «Apagar en …». Nace apagada en todas. Apagarla la quita de las apps al instante; no borra cargas ni acuerdos, y los fletes ya contratados siguen hasta terminar.',
      'Qué pasa al encender una ciudad: el cuadro «Camiones» aparece en el inicio de la app Divoox para todas las personas, en cualquier país, en el cuarto puesto; «Licores» pasa a ser el primer cuadro de «Más servicios». Quien está fuera de esa ciudad escoge primero la ciudad donde se recoge la carga. Con todas las ciudades apagadas, el inicio queda como siempre.',
      'Qué camiones salen: los vehículos de carga aprobados en Verificaciones (pick-up, van, 350, cava, refrigerado y mudanza) de conductores con su cuenta aprobada en esa ciudad. Se ven siempre, conectados o no. El conductor puede ocultar el suyo desde Driver, en «Mi aviso». Si en la fila de una ciudad el cliente ve menos camiones que los aprobados, ahí mismo dice cuántos no se ven y por qué: cuenta apagada, falta aprobar la identidad o el conductor escondió su aviso.',
      'Las fotos del camión: cada uno lleva hasta diez, y la primera es la portada. Las sube el conductor en «Mi aviso», o el equipo desde la ficha de su vehículo. Las que sube el conductor esperan en «Documentos por revisar»: el cliente no las ve hasta que tocas «Publicar». Si se ve la placa o un teléfono, toca «Pedir otra foto» y escoge el motivo: a él se le abre esa misma foto para cambiarla, y las demás siguen publicadas. Las que subes tú salen enseguida.',
      'El ROTC y otros permisos del camión: el conductor los sube en «Mi aviso», si los tiene. Son opcionales y nunca frenan su cuenta ni sus fletes. Entran en «Documentos por revisar», y en la ficha del conductor cada uno sale en su tarjeta. Para aprobar un ROTC escribe la fecha de vencimiento que dice el documento: con eso la ficha pública dice «ROTC verificado» hasta ese día. Si no se lee, devuélvelo con su motivo. Al conductor se le avisa 30 y 7 días antes de que venza. El Gerente de Zona ve cómo van, pero no los abre ni los decide.',
      'Los documentos del viaje: el cliente puede adjuntar hasta cinco después de contratar. Solo los ven él y su conductor contratado; el panel no los muestra. Se borran solos 30 días después de entregar o 7 después de cancelar. Con un problema abierto o en disputa, se guardan hasta que lo cierres.',
      'Cómo se cierra un trato: el cliente publica qué lleva, de dónde a dónde y qué día. Los conductores contestan con su precio. Conversan por el chat de la app. El conductor manda la tarjeta de acuerdo y el cliente la acepta. Desde ahí corre la tarjeta viva: Contratado, Carga recogida, En viaje, Entregado y Pagado. Al final se califican los dos.',
      'El celular: ninguna pantalla muestra el número del otro. Si alguien escribe un celular en el chat antes del acuerdo, sale un aviso amarillo que informa y no bloquea. El interruptor «Tapar el celular escrito antes del acuerdo» nace apagado; encendido, además tapa los dígitos. En la nota del camión, la carga publicada y la tarjeta de acuerdo no se puede escribir un celular: la app lo dice en esa misma casilla. El celular de cada uno no se comparte tampoco después del acuerdo: siguen por el chat y se pueden llamar por la app, sin números, hasta que el flete quede pagado.',
      'La comisión: es la de la ciudad (la política de comisiones por ciudad). Si la ciudad no tiene la suya, vale la general del país. Si no hay ninguna, el acuerdo no se firma y al equipo le llega un correo, uno al día por ciudad. Al armar el acuerdo se comprueba que el saldo del conductor alcance. Cuando el cliente acepta, la comisión se aparta de ese saldo; si no alcanza, el acuerdo no se firma y al conductor le llega cuánto le falta. Se cobra una sola vez, al marcar «Entregado». Si el flete se cancela antes de recoger, vuelve entera a su saldo. Si nadie marca la recogida siete días después del día acordado, el flete se cierra solo y la comisión vuelve al conductor. El día antes se les avisa a los dos, y otra vez al cerrarse. En la lista sale con «Se cerró solo» y cuántos lleva así ese conductor: pregúntenle al cliente si el flete se hizo, para que nadie se ahorre la comisión. Si sí se hizo, ese flete ya no se puede cobrar desde el panel: recuérdenle al conductor que en sus próximos fletes marque la recogida y la entrega, y si lo repite, suspendan su camión en la ficha del vehículo. Si la carga se recogió y nunca se marcó la entrega, la comisión sigue apartada hasta que ustedes decidan: esos fletes salen arriba en la lista, después de los que tienen un problema. Al cliente nunca se le muestra la comisión.',
      'A quién le avisa una carga publicada: a los camiones de la ciudad donde se recoge, a los que están cerca (los conectados por su ubicación; los demás, por su ciudad base) y a los de la ciudad de destino. Un camión conectado en otra ciudad cuenta y se ve en esa, y le siguen llegando las cargas de su ciudad base; al desconectarse, vuelve a contar en su base. Los kilómetros a la redonda y el aviso a la ciudad de destino se cambian en los ajustes. El aviso llega dentro de Driver con su notificación, y por correo solo a quien confirmó su correo. Si no hay ninguno, el cliente ve las ciudades más cercanas que sí tienen camiones. Si el cliente dijo el peso, a las camionetas y camiones que llevan menos kilos no les llega ni les sale en su lista. Cuentan los kilos que el conductor puso en «Mi aviso» o, si no puso, los de su tipo de vehículo.',
      'Mensajes de texto: publicar una carga nunca manda mensajes de texto. Solo sale uno cuando el cliente abre un camión concreto y toca «Avisarle que lo necesito», y ese camión está desconectado. El interruptor «Mensaje de texto cuando un cliente le avisa a un camión desconectado» nace apagado; encendido, tiene topes por camión, por cliente y por ciudad, y no manda nada en las horas de silencio.',
      'El banner: «Banner “Contrata camiones” en el inicio» pone o quita el banner del carrusel sin compilar las apps. Solo sale donde hay Camiones encendido.',
      'Los acuerdos: abajo, cada acuerdo va en su tarjeta, con la ciudad, quién contrató a quién, la carga, la ruta, el día, el precio del flete y la comisión en verde. Mientras la carga no esté entregada, el botón «Cancelar el flete de … con …» lo cancela con un motivo que les llega a los dos; queda anotado en la auditoría. Si la carga no se había recogido, vuelve a quedar publicada y se avisa otra vez a los camiones, una sola vez; si ya iba en el camión, queda cerrada.',
      'Problemas y disputas: el cliente y el conductor pueden contar un problema con su flete. Entra como ticket de soporte con prioridad alta y la tarjeta del acuerdo sube al principio con lo que contaron. Contesta desde el ticket y, cuando esté arreglado, pulsa «Dar por resuelto el problema de … con …». Si los dos dan versiones distintas, pulsa «Poner en disputa…»: mientras tanto ninguno de los dos puede cancelar ni recibe avisos automáticos. El equipo sí puede cancelar. Todo pide un motivo y queda en la auditoría.',
      'No cobrar la comisión: con un problema abierto o en disputa, la comisión espera aunque el conductor marque «Entregado». Si concluyes que la entrega no ocurrió, pulsa «No cobrar la comisión del flete de … con …» y escribe el motivo. Hazlo antes de dar el problema por resuelto: si la carga ya está marcada como entregada, la comisión se cobra en el momento en que lo das por resuelto. Anulada, lo apartado vuelve al saldo del conductor, ya no se cobra nunca y no se puede deshacer. El botón no sale si la comisión ya se cobró: desde aquí no se devuelve.',
      'Avisos solos: si pasó el día del flete y nadie marcó la recogida, los dos reciben un aviso, una sola vez. Si una carga vence sin camión, al cliente le llega uno para publicarla otra vez con un día nuevo.',
      'El precio de referencia: el interruptor «Precio de referencia por kilómetro» nace apagado. Encendido, el cliente ve en su carga publicada entre cuánto y cuánto pagaría en total por esa ruta en camión, y el conductor ve ese total y lo que le queda a él donde pone su precio. En los topes se cambia de cuánto a cuánto recibe el conductor por kilómetro; la comisión de la ciudad se calcula sola. Es una guía: no frena ningún precio. No sale con una pickup ni con una van, si la comisión no es un porcentaje parejo, sin los dos puntos en el mapa ni cuando no se pudo medir la ruta. Las cargas publicadas antes de encenderlo tampoco lo llevan.',
      'Topes contra el abuso: cuántas cargas puede tener abiertas un cliente a la vez y cuántas veces cambia su precio un conductor en una misma carga. Se ajustan junto a los demás topes.',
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
      'Trucks works like classifieds: the customer posts a load once, trucks in that city reply with their price and the deal is closed in the chat. The haul is paid between them; the Divoox commission is held from the driver’s balance when the customer accepts and charged on delivery.',
    explicacion: [
      'Where it is: “Countries and services,” the “Trucks by city” card. Each city has its own “Turn on in …” or “Turn off in …” button. It starts off everywhere. Turning it off removes it from the apps right away; no loads or deals are deleted, and hauls already booked run until they finish.',
      'What happens when a city is turned on: the “Trucks” tile shows on the Divoox home screen for everyone, in any country, in the fourth spot; “Liquor” becomes the first tile under “More services.” People outside that city first choose the city where the load is picked up. With every city off, the home screen stays as usual.',
      'Which trucks show: cargo vehicles approved in Verifications (pickup, van, flatbed, box truck, refrigerated and moving truck) from drivers whose account is approved in that city. They always show, online or not. Drivers can hide theirs from Driver, under “My listing.” If customers see fewer trucks than the approved ones in a city’s row, that row says how many are not shown and why: account turned off, identity not approved yet, or the driver hid the listing.',
      'Truck photos: each truck has up to ten, and the first one is the cover. Drivers upload them in “My listing,” or the team does it from the vehicle’s file. The ones the driver uploads wait in “Documents to review”: customers do not see them until you tap “Publish.” If a plate or phone number shows, tap “Ask for another photo” and choose the reason: that same photo opens for the driver to change it, and the rest stay up. The ones you upload go live right away.',
      'The ROTC and other truck permits: the driver uploads them in “My listing,” if they have them. They are optional and never hold back their account or their hauls. They go into “Documents to review,” and each one has its own card in the driver’s file. To approve a ROTC, enter the expiration date shown on the document: the public page then says “ROTC verified” until that day. If it cannot be read, send it back with the reason. The driver is notified 30 and 7 days before it expires. The Zone Manager sees their status but does not open or decide them.',
      'Trip documents: the customer can attach up to five after booking. Only the customer and the hired driver see them; the panel does not show them. They are deleted on their own 30 days after delivery or 7 after a cancellation. With an open problem or a dispute, they are kept until you close it.',
      'How a deal is closed: the customer posts what they are hauling, from where to where and which day. Drivers reply with their price. They talk in the app chat. The driver sends the deal card and the customer accepts it. From there the live card runs: Booked, Load picked up, On the way, Delivered and Paid. At the end both rate each other.',
      'Phone numbers: no screen shows the other person’s number. If someone writes a phone number in the chat before the deal, a yellow notice informs them and blocks nothing. The “Hide a phone number written before the deal” switch starts off; when on, it also hides the digits. The truck’s note, the posted load and the deal card do not accept a phone number: the app says so on that same field. Phone numbers are not shared after the deal either: they keep using the chat and can call each other in the app, with no numbers, until the haul is paid.',
      'The commission: it is the city’s commission (the per-city commission policy). If the city has none, the country’s general one applies. If there is none at all, the deal cannot be signed and the team gets an email, one a day per city. When the deal is built, the driver’s balance is checked. When the customer accepts, the commission is held from that balance; if it is short, the deal is not signed and the driver is told how much is missing. It is charged once, when they mark “Delivered.” If the haul is canceled before pickup, it all goes back to their balance. If no one marks the pickup seven days after the agreed day, the haul closes by itself and the commission goes back to the driver. Both are notified the day before, and again when it closes. The list shows it as “Closed by itself” with how many that driver has: ask the customer whether the haul happened, so no one skips the commission. If it did happen, that haul can no longer be charged from the panel: remind the driver to mark pickup and delivery on their next hauls, and if it happens again, suspend their truck on the vehicle page. If the load was picked up and delivery was never marked, the commission stays held until you decide: those hauls show at the top of the list, after the ones with a problem. Customers never see the commission.',
      'Who hears about a posted load: the trucks in the pickup city, the ones nearby (online drivers by their location, the rest by their home city) and the ones in the destination city. A truck online in another city counts and shows there, and still gets the loads from its home city; once offline, it counts in its home city again. The distance in kilometers and the destination-city notice are changed in the settings. The notice arrives inside Driver with a notification, and by email only to drivers who confirmed their email. If there are none, the customer sees the closest cities that do have trucks. If the customer gave the weight, trucks that carry less are not notified and do not see it in their list. The weight a driver entered in “My listing” counts or, if there is none, the one for that type of vehicle.',
      'Text messages: posting a load never sends text messages. One goes out only when the customer opens a specific truck and lets it know they need it, and that truck is offline. The “Text message when a customer contacts one offline truck” switch starts off; when on, it has limits per truck, per customer and per city, and sends nothing during quiet hours.',
      'The banner: “‘Hire a truck’ banner on the home screen” adds or removes the carousel banner without rebuilding the apps. It only shows where Trucks is on.',
      'The deals: below, each deal has its own card with the city, who hired whom, the load, the route, the day, the haul price and the commission in green. Until the load is delivered, the “Cancel …’s haul with …” button cancels it with a reason that both of them receive; it is recorded in the audit log. If the load had not been picked up, it goes back to being posted and trucks are notified again, only once; if it was already on the truck, it stays closed.',
      'Problems and disputes: the customer and the driver can report a problem with their haul. It comes in as a high-priority support ticket, and the deal card moves to the top with what they said. Reply from the ticket and, once it is settled, click “Mark …’s problem with … as resolved.” If their stories differ, click “Mark … as in dispute”: meanwhile neither of them can cancel or gets automatic notices. The team still can cancel. Everything asks for a reason and stays in the audit log.',
      'Not charging the commission: with an open problem or a dispute, the commission waits even if the driver marks “Delivered.” If you conclude the delivery never happened, click “Don’t charge the commission on …’s haul with …” and enter the reason. Do it before marking the problem as resolved: if the load is already marked as delivered, the commission is charged the moment you mark it as resolved. Once waived, the held amount goes back to the driver’s balance, it is never charged and cannot be undone. The button does not show if the commission was already charged: it cannot be returned from here.',
      'Automatic notices: if the haul’s day passed and nobody marked the pickup, both get one notice, only once. If a load expires without a truck, the customer gets one to post it again with a new day.',
      'The reference price: the “Reference price per kilometer” switch starts off. When on, the customer sees on their posted load a range for what they would pay in total for that route by truck, and the driver sees that total and what they keep where they enter their price. In the limits you change the lowest and highest amount the driver receives per kilometer; the city’s commission is worked out for you. It is a guide: it never blocks a price. It does not show for a pickup or a van, if the commission is not a flat percentage, without both points on the map, or when the route could not be measured. Loads posted before it was turned on do not have it either.',
      'Limits against abuse: how many loads a customer can have open at the same time and how many times a driver can change their price on one load. They are set next to the other limits.',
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
