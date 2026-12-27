import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-VERIFICACION-UNICA y C-BARRA-ACTIVACION (23 nov 2026) — todos los países. La guía interna de la
 * Verificación única (todo lo de un conductor en un solo lugar) y de su barra de activación.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `activacion-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const verificacionUnica: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'driver-activation-bar',
    titulo: 'Verificación del conductor: la luz y la lista de documentos',
    resumen:
      'Cada conductor tiene UNA pantalla. Arriba, una cabecera que no se va al bajar: su foto redonda, su nombre, su código y su ciudad, su correo y su teléfono con el botón de copiar, y si puede trabajar. Debajo, la luz con lo que le falta y a quién le toca, y sus documentos en cuadros, cada uno con su foto, lo que vio la comprobación automática, su estado y los botones «Aprobar» y «Pedir de nuevo».',
    explicacion: [
      'Verificaciones tiene un pendiente por conductor, no uno por papel, y cada persona está en UN solo lugar. Son dos bandejas de trabajo, cada una con su número exacto, y nadie sale en las dos. «Cuentas nuevas» va primero y es la del día a día: quien se registró y todavía no ha tenido su primera habilitación completa para trabajar; cualquier pendiente suyo está ahí (su identidad, un papel dudoso que el robot dejó, la inspección), y cuando alguien llama diciendo «verifica a la persona que se acaba de registrar», está ahí, arriba. «Documentos por revisar» es la segunda: solo quien YA trabajaba (su cuenta ya fue activada) y subió un documento suelto después, sea de la persona (licencia) o de su vehículo (foto del frente, foto de la placa, registro, seguro, inspección), también si lo subieron de nuevo tras aprobarlo o rechazarlo. La pestaña es verde cuando está en cero: nada espera al equipo. Cada persona dice lo que le falta por decidir, siempre en el mismo orden: cédula y cara, licencia y papeles, vehículo y sus fotos. Mientras le quede un solo documento sin revisar, la persona sigue en la fila aunque apruebes otro. En «Cuentas nuevas» arriba va quien se registró más recientemente, y cada tarjeta dice cuándo se registró («Se registró hace 3 h · 17 dic»). En «Documentos por revisar» arriba va lo último que subieron, y el filtro «Subió algo» deja ver solo a quien subió un documento en el último día, 3, 10 o 30 días. Las dos llevan la etiqueta «Nuevo» y lo que subió («Subió licencia de conducir · hace 2 min»). El selector «Orden» también deja ver primero a quien lleva más tiempo esperando («Espera hace 14 h») o a quien está más cerca de activarse. Cuando se le activa la cuenta por primera vez, la persona sale de «Cuentas nuevas»; si le queda un documento suelto, pasa a «Documentos por revisar», y si no le queda nada, sale de la cola. El buscador de arriba encuentra a quien acaba de registrarse por nombre, celular, correo o código, esté en la pestaña que esté. El número del menú cuenta solo a las personas con un documento esperando TU decisión (un botón verde por tocar). Si un documento ya se pidió de nuevo (por ejemplo, el seguro que salió ser un certificado médico), no hay nada que aprobar: la tarjeta deja de decir «Nuevo» y «Por decidir», sale de las dos bandejas y pasa a la pestaña gris «Esperando al conductor», donde dice «Esperando al conductor: el seguro del vehículo». Cuando el conductor sube el documento nuevo, la tarjeta vuelve sola a su bandeja con «Nuevo».',
      '«Pueden trabajar» trae solo a quien de verdad recibe viajes hoy. Si trabaja con el plazo de papeles de su país, dice «Faltan papeles · quedan N días» y qué le falta. «No pueden trabajar todavía» trae a quien está frenado, con la lista de lo que le falta (por ejemplo, enviar su vehículo o recargar saldo). «Rechazados» y «Sin enviar» siguen igual. Las dos pestañas y la luz de la ficha salen de la misma regla del servidor: nunca se contradicen.',
      'La luz no se adivina: sale de la misma regla con la que el reparto elige a quién ofrecerle un viaje, con el saldo incluido. Verde quiere decir que, si se conecta ahora, el reparto lo toma. Roja dice qué falta, en palabras («aprobar su vehículo», «recargar saldo»), y quién lo hace: el conductor o el equipo.',
      'Verde no quiere decir «tiene todo»: quiere decir que hoy le llegan viajes. Debajo dice «Hoy recibe:» con sus servicios. Si no tiene saldo, dice además «Sin saldo no recibe:» con los servicios que se pierde hasta recargar. Comida solo cuenta si en su ciudad ya hay algún comercio abierto. Donde el país pide la foto de la cara para empezar (Venezuela y Perú), sin esa foto la luz es roja aunque su vehículo esté aprobado y le queden días de plazo: Driver no lo deja conectarse y el reparto no le ofrece nada. Su cédula, mientras esté dentro del plazo, no lo frena: sale en «Faltan papeles», no en «Le falta».',
      'Las cuentas nuevas de Venezuela son la excepción: desde la fecha de corte que está en Configuración, en el plazo de papeles del país («Las cuentas nuevas suben su documento de identidad para empezar»), tienen que haber subido la foto de su cédula para conectarse. Basta con subirla: no esperan a que se apruebe. A ellas la luz les dice «Le falta: subir su documento de identidad». Las cuentas anteriores a esa fecha siguen igual que antes, con su plazo y sus recordatorios; ninguna se pausa por este cambio. El recordatorio del plazo las invita a subir la cédula.',
      'La foto del frente del vehículo tampoco entra en el plazo: es la que ve el cliente. En Venezuela, dentro del plazo, una moto o un carro sin esa foto no recibe carreras y la luz dice «Le falta: subir la foto de su vehículo». Basta con subirla. A quien ya había terminado alguna carrera antes de la fecha de corte no se le pausa: sigue en verde y Driver le pide la foto cada vez que abre la app. La fecha está en Configuración, en el plazo de papeles del país. La licencia, el seguro y los demás papeles siguen con su plazo. La foto de la placa no cambia: dentro del plazo no frena.',
      'Debajo de la luz va la lista de sus documentos, siempre en el mismo orden: cédula (o documento de identidad), foto de la cara, licencia, seguro, su moto o carro con la placa, la foto del frente, la foto de la placa y el título o registro. El vehículo va dentro de esa misma lista: si todavía no lo envió, la tarjeta dice «Le toca al conductor: enviar su vehículo».',
      'Cada tarjeta dice su estado: «Aprobado», «Por revisar» (le toca al equipo), «Falta» o «Pedido de nuevo» (le toca al conductor). Todo lo que está por revisar trae «Aprobar» y «Pedir de nuevo»: ningún documento se queda sin botón. Lo que todavía no lo frena para trabajar lo dice («No lo frena: tiene plazo hasta el …»).',
      'La comprobación automática se lee aparte del estado: «Lo ve bien», «Tiene dudas: míralo con cuidado», «No cuadra» o «Sin lectura automática: decide mirando la foto». Con la cara dice si es la misma persona del documento. Nunca aprueba ni rechaza sola: decides tú.',
      'Cuando una foto no tuvo lectura, la tarjeta dice por qué: es una foto de antes y se está leyendo sola (las atrasadas se leen de a poco, un conductor por minuto), el conductor eligió en la app que lo revise solo una persona, hoy se alcanzó el tope de lecturas, o la lectura falló en esa foto. La lectura ya no depende de la casilla del aviso de Driver. En todos los casos puedes decidir mirando la foto.',
      'La cédula y la cara se aprueban juntas: son una sola verificación de identidad. Al aprobar la última foto del vehículo, el vehículo queda aprobado en el mismo toque.',
      '«Pedir de nuevo» pide un motivo (hay motivos frecuentes para tocar) y al conductor le llega el aviso con qué repetir y por qué. Una foto del vehículo pedida de nuevo le devuelve el vehículo para que lo envíe otra vez.',
      'Cuando llega una foto que se pidió de nuevo, la persona vuelve a «Documentos por revisar» (o a «Cuentas nuevas») aunque lo de antes siga aprobado. Su tarjeta enseña la foto nueva con «Aprobar» y «Pedir de nuevo». Lo que ya tenía aprobado sigue valiendo mientras la miras. Si su identidad estaba rechazada, se envía sola a revisión en cuanto llega todo lo que se le pidió.',
      'Lo «Pedido de nuevo» nunca te deja sin salida. Si lo que ya estaba aprobado sirve, la tarjeta trae «Aprobar esta foto»: se cierra el pedido y, si el conductor estaba en pausa, vuelve a trabajar al momento. Si todavía tiene que mandarla pero no debe estar parado, toca «Quitar la pausa» y escribe por qué: el pedido sigue abierto y él vuelve a recibir viajes. Las dos cosas quedan anotadas con tu nombre. Lo que pide la revisión automática nunca pausa a nadie: solo pausa lo que pide una persona, al vencer su plazo o con «bloquear hasta que lo mande». En un camión o una pickup, la foto del interior es el cajón de carga o la cabina: la lectura automática no la juzga y la decides tú.',
      'Cuando tu decisión lo deja listo para trabajar, al conductor le llega una sola vez «Tu cuenta fue activada: ya puedes trabajar», por notificación y por WhatsApp (si confirmó su celular por WhatsApp y la plantilla está aprobada). Sin pago móvil, el aviso le dice que por ahora solo recibe en efectivo.',
      'Debajo de los documentos quedan sus servicios (habilitación y edad), el WhatsApp de «te falta», su equipo con «Asignar a un equipo» y «Hacer Gerente de Zona». Lo demás (lo leído frente a lo escrito, el plazo de papeles y los controles de la cara) está en «Más detalles». Si tu acceso no es el del dueño, el correo y el teléfono salen tapados: el ojito los muestra completos y queda en el registro.',
      'Para registros masivos: filtra por zona, ordena por «Más cerca de activarse» y marca las casillas de las identidades «En verde» (todas sus comprobaciones automáticas en verde, la cara igual a la del documento y nada más por decidir). «Aprobar las identidades en verde» las aprueba juntas, con una confirmación. Un vehículo o un papel no tienen comprobación automática: se miran en la ficha de la persona. La IA nunca aprueba ni rechaza: decides tú.',
      'En la lista de Repartidores, la columna «Activación» lleva la misma luz. En «Países y servicios» (dentro de Sistema y configuración) quedan abrir ciudades, la compuerta del país y la tasa: ahí no se aprueba a nadie. La revisión de papeles, motos y carros vive aquí.',
      'Los vehículos ya no tienen una pestaña aparte: sus fotos y papeles entran por «Documentos por revisar» (o por «Cuentas nuevas» si la persona todavía no ha tenido su primera habilitación). Toca «Revisar» en la persona y su ficha abre en el documento que subió: ahí ves cada foto en grande y la apruebas o la pides de nuevo. «Vence el» solo aparece en los papeles que vencen (licencia, seguro, inspección, permiso); nunca en la foto del frente ni en la de la placa. «Sin enviar» lista a quien se registró y no mandó sus fotos: no hay nada que aprobar todavía y Camila se lo recuerda. El número del menú cuenta a cada persona con algo por decidir (aunque no haya empezado su verificación de identidad) y baja en cuanto apruebas.',
      'La barra y el vehículo dicen siempre lo mismo: «Vehículo aprobado» y «Vehículo en uso» salen en verde solo si de verdad lo están. Si lo registró con su placa pero no lo envió, «Vehículo registrado con su placa» sale en verde y «Vehículo aprobado» en gris con «lo registró, falta enviarlo a revisión», y le toca al conductor.',
      'En la tarjeta de papeles, cada foto dice la verdad: si la licencia, el documento o el seguro llegaron por otro camino (la verificación de identidad, «Tus papeles» o los papeles del vehículo), se ve esa foto con de dónde llegó. Si un papel está aprobado y no tiene ninguna foto guardada, lo dice en rojo («Aprobado sin foto guardada») con «Pedir de nuevo».',
      'Si un documento ya aprobado parece vencido, sale arriba en rojo con la fecha que se leyó. Mira la foto: si de verdad venció, toca «Pedir el documento vigente» (el motivo ya viene escrito) y Camila se lo pide al conductor. Cuando la fecha leída ya pasó, el caso llega también a la campana del equipo para que una persona lo decida.',
    ],
    capturas: [
      cap(
        'kyc',
        'es',
        'La ficha de un conductor en Verificaciones: arriba la luz roja «Todavía no puede trabajar» con lo que le falta y quién lo hace, y debajo la lista de documentos con su estado y los botones Aprobar y Pedir de nuevo.',
        'Una luz arriba y una lista de documentos debajo.',
      ),
      cap(
        'kyc-verde',
        'es',
        'La misma ficha con la luz verde «Puede trabajar» y todos sus documentos aprobados.',
        'Cuando todo está listo, la luz se pone verde.',
      ),
      cap(
        'bandeja',
        'es',
        'Las pestañas «Cuentas nuevas» y «Documentos por revisar» de Verificaciones con la etiqueta «Nuevo», lo que subió cada persona, las casillas «En verde» y el orden «Más cerca de activarse».',
        'Un pendiente por conductor, con lo que espera.',
      ),
    ],
    pasos: [
      'Entra a Verificaciones, pestaña «Cuentas nuevas». Si es un registro masivo, elige la zona y el orden «Más cerca de activarse».',
      'Abre a la persona. Mira la luz de arriba: dice si puede trabajar y, si no, qué le falta y a quién le toca.',
      'Baja por la lista. En cada documento «Por revisar», toca la foto para verla en grande y toca «Aprobar», o «Pedir de nuevo» con el motivo.',
      'Cuando apruebes lo último que faltaba, la luz se pone verde y al conductor le llega «Tu cuenta fue activada».',
      'Si la luz sigue roja por algo del conductor (por ejemplo, recargar saldo o enviar su vehículo), no hay nada más que hacer de tu lado: la app ya se lo dice.',
      'Una moto o un carro se revisa en esa misma fila: abre a la persona, mira las fotos y los papeles del vehículo, aprueba cada documento y el vehículo, o recházalo desde los tres puntos con el motivo. Mientras quede un documento sin revisar, la persona sigue en la fila. Todo documento del vehículo que esté por revisar (también la inspección o la foto del lado) trae su tarjeta con Aprobar y Pedir de nuevo; cuando decides el último, la persona sale sola de la lista.',
    ],
    nota: 'La luz y la lista no escriben nada al mirarlas: se calculan cada vez que se abre la ficha, con la misma regla del reparto.',
  },
  en: {
    id: 'driver-activation-bar',
    titulo: 'Driver verification: the light and the document list',
    resumen:
      'Each driver has ONE screen. At the top, a header that stays put as you scroll: their round photo, name, code and city, email and phone with a copy button, and whether they can work. Below, the light with what is missing and whose turn it is, and their documents in boxes, each with its photo, what the automatic check saw, its status and the «Approve» and «Ask again» buttons.',
    explicacion: [
      'Verifications has one pending item per driver, not one per document, and each person is in ONE place only. There are two work inboxes, each with its exact number, and nobody is in both. «New accounts» comes first and is the everyday one: whoever signed up and has not yet had their first full approval to work; any pending item of theirs is there (their ID, a doubtful document the robot left, the inspection), and when someone calls saying “verify the person who just signed up”, they are there, on top. «Documents to review» is the second: only people who were ALREADY working (their account was already activated) and uploaded a loose document afterwards, whether it is the person’s (license) or their vehicle’s (front photo, plate photo, registration, insurance, inspection), also if they re-uploaded it after approval or rejection. The tab turns green when it is at zero: nothing is waiting on the team. Each person shows what is left to decide, always in the same order: ID and face, license and documents, vehicle and its photos. As long as one document is left unreviewed, the person stays in the queue even if you approve another. In both, the newest is on top, with the «New» label and what they uploaded («Uploaded driver’s license · 2 min ago»). The «Order» selector can also show whoever has waited longest first («Waiting 14 h») or whoever is closest to activation. When a new account is activated for the first time, the person leaves «New accounts»; if a loose document is left they move to «Documents to review», and if nothing is left they leave the queue. The search box at the top finds whoever just signed up by name, phone, email or code, whichever tab they are in. The menu number counts only people with a document waiting for YOUR decision (a green button to press). If a document was already asked for again (for example, the insurance that turned out to be a medical certificate), there is nothing to approve: the card stops saying «New» and «To decide», leaves both inboxes and moves to the gray «Waiting on the driver» tab, where it says «Waiting on the driver: the vehicle insurance». When the driver uploads the new document, the card goes back to its inbox on its own with «New».',
      '«Can work» shows only people who really get trips today. If they work under their country’s documents grace period, it says «Documents missing · N days left» and what is missing. «Can’t work yet» shows people who are blocked, with the list of what they still need (for example, sending their vehicle or adding balance). «Rejected» and «Not sent» stay the same. Both tabs and the light in the file come from the same server rule: they never contradict each other.',
      'The light is not a guess: it comes from the same rule dispatch uses to choose who gets a trip offer, balance included. Green means that if they go online now, dispatch picks them. Red says what is missing, in words («approve their vehicle», «add balance»), and who does it: the driver or the team.',
      'Green does not mean «has everything»: it means trips reach them today. Below it says «Gets today:» with their services. With no balance it also says «With no balance they don’t get:» and the services they miss until they add balance. Food only counts if at least one business is open in their city. Where the country asks for the face photo to start (Venezuela and Peru), without that photo the light is red even if their vehicle is approved and they still have grace days: Driver does not let them go online and dispatch offers them nothing. Their ID, while they are inside the grace period, does not block them: it shows under «Documents missing», not under «Still needs».',
      'New accounts in Venezuela are the exception: from the cutoff date set in Settings, in the country’s documents grace period («New accounts upload their ID document to start»), they must have uploaded the photo of their ID to go online. Uploading it is enough: they do not wait for approval. For them the light says «Still needs: upload their ID document». Accounts from before that date stay exactly as they were, with their grace period and reminders; none is paused by this change. The grace period reminder invites them to upload their ID.',
      'The vehicle’s front photo is not part of the grace period either: it is the one the customer sees. In Venezuela, during the grace period, a motorcycle or a car without that photo gets no trips and the light says «Still needs: upload the photo of their vehicle». Uploading it is enough. Anyone who had already completed a trip before the cutoff date is not paused: they stay green and Driver asks for the photo every time they open the app. The date is in Settings, in the country’s documents grace period. The license, insurance and other documents keep their grace period. The license plate photo does not change: during the grace period it does not block.',
      'Under the light is the list of their documents, always in the same order: ID card, face photo, driver’s license, insurance, their motorbike or car with its plate, the front photo, the plate photo and the title or registration. The vehicle is part of that same list: if they have not sent it yet, the card says «The driver’s turn: send their vehicle».',
      'Each card shows its status: «Approved», «To review» (the team’s turn), «Missing» or «Requested again» (the driver’s turn). Everything to review has «Approve» and «Ask again»: no document is left without a button. Anything that does not stop them from working yet says so («Not blocking: they have until …»).',
      'The automatic check is shown apart from the status: «Looks good», «Unsure: look carefully», «Does not match» or «No automatic reading: decide by looking at the photo». For the face it says whether it is the same person as the ID. It never approves or rejects by itself: you decide.',
      'When a photo had no reading, the card says why: it is an older photo that is being read on its own (the backlog is read gradually, one driver per minute), the driver chose in the app to be reviewed by a person only, today’s reading limit was reached, or the reading failed on that photo. Reading no longer depends on the checkbox of the Driver notice. In every case you can decide by looking at the photo.',
      'The ID and the face are approved together: it is one identity check. When you approve the last photo of the vehicle, the vehicle is approved in the same tap.',
      '«Ask again» asks for a reason (common reasons are one tap away) and the driver gets a notice with what to redo and why. A vehicle photo asked again sends the vehicle back so they submit it again.',
      'When a photo we asked for again arrives, the person goes back to «Documents to review» (or «New accounts») even if the earlier one is still approved. The card shows the new photo with «Approve» and «Ask again». What was already approved stays valid while you check it. If their ID was rejected, it goes to review by itself as soon as everything we asked for has arrived.',
      'A «Requested again» document never leaves you stuck. If what was already approved is good, the card shows «Approve this photo»: the request closes and, if the driver was paused, they can work again right away. If they still have to send it but should not be stopped, tap «Lift the pause» and write why: the request stays open and they get trips again. Both are recorded with your name. What the automatic check asks for never pauses anyone: only what a person asks for does, when its deadline passes or with «block until they send it». On a truck or a pickup, the interior photo is the cargo box or the cab: the automatic reading does not judge it and you decide.',
      'When your decision leaves them ready to work, the driver gets «Your account is active: you can start working» once, by notification and by WhatsApp (if they confirmed their phone through WhatsApp and the template is approved). Without mobile payment, the notice tells them that for now they only get cash trips.',
      'Below the documents are their services (service approval and age), the «still needs» WhatsApp, their team with «Assign to a team» and «Make Zone Manager». Everything else (what was read versus what was typed, the documents deadline and the face checks) is under «More details». If your access is not the owner’s, the email and phone are partly hidden: the eye icon shows them in full and the view is logged.',
      'For bulk sign-ups: filter by area, sort by «Closest to activation» and tick the identities marked «In green» (every automatic check in green, the face matching the document and nothing else to decide). «Approve identities in green» approves them together, with one confirmation. A vehicle or a document has no automatic check: you look at it in the person’s file. AI never approves or rejects: you decide.',
      'In the Drivers list, the «Activation» column shows the same light. «Countries and services» (under System and settings) keeps opening cities, the country gate and the rate: nobody is approved there. Reviewing documents, motorbikes and cars lives here.',
      'Vehicles no longer have a tab of their own: their photos and documents come in through «Documents to review» (or «New accounts» if the person has not had their first approval yet). Tap «Review» on the person and their file opens at the document they uploaded: there you see each photo full size and approve it or ask again. «Expires on» only appears on documents that expire (license, insurance, inspection, permit); never on the front or plate photo. «Not sent» lists whoever signed up and did not send their photos: there is nothing to approve yet and Camila reminds them. The menu number counts each person with something to decide (even if they have not started identity verification) and goes down as soon as you approve.',
      'The bar and the vehicle always say the same thing: «Vehicle approved» and «Vehicle in use» are green only if they really are. If they registered it with its plate but did not send it, «Vehicle registered with its plate» is green and «Vehicle approved» is gray with «registered, not sent for review yet», and it is the driver’s turn.',
      'On the documents card, each photo tells the truth: if the license, ID or insurance came another way (identity verification, «Your documents» or the vehicle documents), that photo shows with where it came from. If a document is approved with no saved photo, it says so in red («Approved with no saved photo») with «Ask again».',
      'If an approved document looks expired, it shows at the top in red with the date that was read. Look at the photo: if it really expired, tap «Ask for the current document» (the reason is already written) and Camila asks the driver for it. When the date read has already passed, the case also reaches the team bell so a person decides.',
    ],
    capturas: [
      cap(
        'kyc',
        'en',
        'A driver’s file in Verifications: at the top the red «Cannot work yet» light with what is missing and who does it, and below the document list with its status and the Approve and Ask again buttons.',
        'One light at the top and one document list below.',
      ),
      cap(
        'kyc-verde',
        'en',
        'The same file with the green «Can work» light and all documents approved.',
        'When everything is ready, the light turns green.',
      ),
      cap(
        'bandeja',
        'en',
        'The «New accounts» and «Documents to review» tabs in Verifications with the «New» label, what each person uploaded, the «In green» boxes and the «Closest to activation» order.',
        'One pending item per driver, with what is waiting.',
      ),
    ],
    pasos: [
      'Go to Verifications, «New accounts» tab. For a bulk sign-up, choose the area and the «Closest to activation» order.',
      'Open the person. Look at the light at the top: it says whether they can work and, if not, what is missing and whose turn it is.',
      'Go down the list. On each document «To review», tap the photo to see it full size and tap «Approve», or «Ask again» with the reason.',
      'When you approve the last thing missing, the light turns green and the driver gets «Your account is active».',
      'If the light stays red because of something on the driver’s side (for example, adding balance or sending their vehicle), there is nothing else to do on your side: the app already tells them.',
      'A motorbike or car is reviewed in that same row: open the person, look at the vehicle’s photos and documents, approve each document and the vehicle, or reject it from the three dots with the reason. As long as one document is left unreviewed, the person stays in the queue. Every vehicle document waiting for review (the inspection or the side photo too) has its own card with Approve and Ask again; when you decide the last one, the person leaves the list on their own.',
    ],
    nota: 'The light and the list write nothing when you look at them: they are worked out every time the file opens, with the same rule dispatch uses.',
  },
};

/**
 * C-MENU-POR-USO (25 nov 2026, Richard) — todos los países. La guía interna del menú del panel por uso:
 * lo del día arriba, la configuración al final.
 */
const capMenu = (idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `menu-por-uso-${idioma}.webp`,
  alt,
  pie,
});

export const menuPorUso: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'panel-menu-by-use',
    titulo: 'El menú del panel va por uso',
    resumen:
      'El menú de la izquierda pone arriba lo que se usa todos los días y deja al final, dentro de Sistema y configuración, lo que se toca cada mes o casi nunca. Verificaciones va justo debajo de Resumen.',
    explicacion: [
      'Operación es lo del día, en el orden en que más se usa: Resumen, Verificaciones, Pedidos en curso, Tickets, Camila, Viajes con sus emergencias, Reportes y Recordatorios de registro. Después vienen Personas (repartidores, clientes, restaurantes, líneas y el embudo de registro), Dinero, Servicios y Ventas y marketing.',
      'Al final está Sistema y configuración: Configuración (tu horario, el equipo y el límite de cada moneda del control dual), Países y servicios (abrir un servicio en una ciudad, la compuerta de cada país y la tasa), Ciudades, Zonas, Franquicias, Lista de espera, Equipo interno y Para aprobar.',
      '«Países y servicios» se llamaba «Moto · Abrir y aprobar»: abre y cierra países, nunca aprueba a un conductor ni una moto. Los conductores y sus vehículos se aprueban en Verificaciones.',
      '«Para aprobar» es la segunda firma del dinero movido a mano. Vive abajo porque casi no se usa; su número sale solo cuando hay algo esperando. El límite de cada moneda ya no está ahí: se cambia en Configuración.',
      'Los números del menú son tareas: dicen cuántas cosas esperan una acción y bajan al hacerla (aprobar, responder, asignar), no al mirarlas.',
    ],
    capturas: [
      capMenu(
        'es',
        'El menú del panel con Resumen y Verificaciones arriba, y Sistema y configuración al final con Países y servicios y Para aprobar.',
        'Lo del día arriba; la configuración al final.',
      ),
    ],
    pasos: [
      'Para aprobar conductores, motos o carros, entra a Verificaciones (justo debajo de Resumen).',
      'Para abrir un servicio en una ciudad o la compuerta de un país, baja a Sistema y configuración y entra a Países y servicios.',
      'Para cambiar el límite de una moneda del control dual, entra a Configuración.',
    ],
    nota: 'Una pantalla nueva entra en su grupo por cuánto se usa: lo diario en Operación, lo que es configuración dentro de Sistema y configuración.',
  },
  en: {
    id: 'panel-menu-by-use',
    titulo: 'The panel menu is ordered by use',
    resumen:
      'The left menu puts what is used every day at the top and leaves what is touched monthly or almost never at the end, under System and settings. Verifications sits right below Summary.',
    explicacion: [
      'Operations is the daily work, in order of use: Summary, Verifications, Live orders, Tickets, Camila, Rides with their emergencies, Reports and Sign-up reminders. Then come People (drivers, customers, restaurants, lines and the sign-up funnel), Money, Services and Sales and marketing.',
      'At the end is System and settings: Settings (your time zone, the team and the limit for each currency of two-person approval), Countries and services (opening a service in a city, each country gate and the rate), Cities, Zones, Franchises, Waitlist, Internal team and Approvals.',
      '«Countries and services» used to be «Moto · Launch and approve»: it opens and closes countries and never approves a driver or a motorbike. Drivers and their vehicles are approved in Verifications.',
      '«Approvals» is the second signature for money moved by hand. It lives at the bottom because it is rarely used; its number only shows when something is waiting. The limit for each currency is no longer there: it is changed in Settings.',
      'The menu numbers are tasks: they say how many things are waiting for an action and go down when you do it (approve, reply, assign), not when you look.',
    ],
    capturas: [
      capMenu(
        'en',
        'The panel menu with Summary and Verifications at the top, and System and settings at the end with Countries and services and Approvals.',
        'Daily work at the top; settings at the end.',
      ),
    ],
    pasos: [
      'To approve drivers, motorbikes or cars, go to Verifications (right below Summary).',
      'To open a service in a city or a country gate, scroll to System and settings and open Countries and services.',
      'To change the limit for a currency of two-person approval, open Settings.',
    ],
    nota: 'A new screen goes into its group by how often it is used: daily work in Operations, anything that is a setting under System and settings.',
  },
};
