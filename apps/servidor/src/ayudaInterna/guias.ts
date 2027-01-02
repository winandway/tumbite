/**
 * C-AYUDA-INTERNA (16 nov 2026, Richard) — todos los países. La ayuda del equipo de operaciones: cómo
 * funciona NUESTRO panel (el superadmin), para entrenar a quien entra nuevo. Antes eran guías
 * públicas de Docs (C-DOCS-OPERACIONES); Richard decidió que lo interno no se publica: solo se lee
 * dentro del superadmin, con la sesión del equipo, desde el botón «?» de la cabecera.
 *
 * Vive en el SERVIDOR, no en el paquete del panel: el texto no viaja en el JavaScript público y solo
 * sale por `GET /datos/admin/ayuda` (sesión del equipo, sin caché compartida, noindex). Las capturas
 * tampoco están en /public: viven en el almacén del sitio (`ayuda-interna/<archivo>.webp`), las sube
 * `scripts/docs/subir-ayuda-interna.mjs` y se sirven por `GET /datos/admin/ayuda/captura/:archivo`.
 * Las originales se guardan fuera del repositorio (~/Divoox-privado/ayuda-interna).
 *
 * En inglés van las capturas de Novi, Michigan, y en español las de El Vigía (C-CAPTURAS-POR-IDIOMA);
 * la guía de la autorización vencida lleva en español las de Miami (El Vigía no cobra con tarjeta).
 */
import { papelesDelPais, plazoPapeles } from './papeles';
import { menuPorUso, verificacionUnica } from './activacion';
import { fichaConductor } from './fichaConductor';
import { registrarConductor } from './registrarConductor';
import { whatsappFalta } from './whatsappFalta';
import { versionesApps } from './versionesApps';
import { flexEmpresas } from './flexEmpresas';
import { anunciosInternosAyuda } from './anunciosInternos';
import { copiaBaseAyuda } from './copiaBase';
import { avisosConductores } from './avisosConductores';
import { estadoPublico } from './estadoPublico';
import { verificarCelularEquipo } from './verificarCelular';
import { esperaCiudad } from './esperaCiudad';
import { soporteTickets } from './soporteTickets';
import { casosSoporteAyuda } from './casosSoporte';
import { camilaAuditorAyuda } from './camilaAuditor';
import { lugaresCiudad } from './lugaresCiudad';
import { ciudadesMunicipios } from './ciudadesMunicipios';
import { tabuladorSectores } from './tabuladorSectores';
import { cobroCiudad } from './cobroCiudad';
import { cuponComida } from './cuponComida';
import { topeRegalos } from './topeRegalos';
import { creditoApagado } from './creditoApagado';
import { esperaPuntosAyuda, promoEsperaPuntosAyuda } from './esperaPuntos';
import { medirLugares } from './medirLugares';
import { postulacionesGerente } from './postulacionesGerente';
import { enVivo } from './enVivo';
import { operacionCiudad } from './operacionCiudad';
import { cuentasTrabadas } from './cuentasTrabadas';
import { flotaVerificaciones } from './flotaVerificaciones';
import { contratosZona } from './contratosZona';
import { permisosGerentes } from './permisosGerentes';
import { corregirNombreAyuda } from './corregirNombre';
import { panicoCasoAyuda } from './panicoCaso';
import { grupoZonaAyuda } from './grupoZona';
import { metodosPagoZonaAyuda } from './metodosPagoZona';
import { comisionesCiudad } from './comisionesCiudad';
import { divooxOneAyuda } from './divooxOne';
import { medidorBasesAyuda } from './medidorBases';
import { embudoTiempos, regaloArranqueLote, robotIdentidad } from './robotRegalos';
import { preguntaCortaAyuda } from './preguntaCorta';
import { repartoTurnosAyuda } from './repartoTurnos';
import { ofertaSegundosAyuda } from './ofertaSegundos';
import { ofertaRadioAyuda } from './ofertaRadio';
import { ambulanciaAyuda } from './ambulancia';
import { camionesAyuda } from './camiones';
import { agenteOfertaAyuda } from './agenteOferta';
import { pruebaTimbreAyuda } from './pruebaTimbre';
import { carroEeuuAyuda } from './carroEeuu';
import { horaZonaAyuda } from './horaZona';
import { idiomaZonaAyuda } from './idiomaZona';

export type IdiomaAyuda = 'es' | 'en';
export type CapturaAyuda = { archivo: string; alt: string; pie: string };
export type GuiaAyuda = {
  id: string;
  titulo: string;
  resumen: string;
  explicacion?: string[];
  capturas?: CapturaAyuda[];
  preguntas?: string[];
  pasos: string[];
  nota?: string;
};
export type SeccionAyuda = { id: string; titulo: string; guias: GuiaAyuda[] };

type Guia = GuiaAyuda;

/** Captura del monitoreo: `monitoreo-<nombre>-<idioma>.webp` en el almacén. */
const foto = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `monitoreo-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

/** Captura de la bandeja de reportes (C-MODERACION). */
const fotoModeracion = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({ archivo: `recorrido-moderacion-${nombre}-${idioma}.webp`, alt, pie });

// ───────────────────────── Empieza aquí y el semáforo (nuevas, 16 nov 2026) ─────────────────────────

const inicio: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'how-divoox-works',
    titulo: 'Así funciona Divoox: empieza aquí',
    resumen:
      'Para quien entra nuevo al equipo: qué es Divoox, quién usa cada parte, cómo avanza un pedido o un viaje y qué hace el equipo de operaciones desde este panel.',
    explicacion: [
      'Divoox es una plataforma de reparto y de viajes. Tiene tres apps: la del cliente (pide comida, compras de tienda, viajes en auto o en moto y envíos de un punto a otro), Divoox Driver (la usan los repartidores y los conductores) y Divoox Merchant (la usan los restaurantes y las tiendas). Los restaurantes tienen además su panel web, y las empresas de paquetería trabajan con Divoox Flex.',
      'Este panel es el de operaciones: el nuestro. Desde aquí el equipo ve en vivo lo que pasa en cada ciudad, encuentra cualquier pedido, viaje o persona, atiende los tickets de soporte, revisa los reportes de mensajes y reseñas, aprueba verificaciones de identidad y gestiona el equipo. Nadie fuera de Divoox ve esta pantalla.',
      'Un pedido de comida avanza así: el cliente paga, el restaurante acepta, la cocina prepara, un repartidor acepta la oferta, llega al restaurante, recoge y entrega. Un viaje: el pasajero pide, se busca conductor, el conductor llega, espera al pasajero, hace el recorrido y termina. Cada paso queda anotado con su hora, y el panel lo compara con lo previsto para decirte si va bien.',
      'El Manager es el vigilante automático de Divoox: mira cada pedido, avisa cuando algo se atrasa y hace algunas cosas solo, por ejemplo cancelar un pedido que el restaurante no aceptó a tiempo. En la ficha, lo que hizo el Manager se ve más tenue que lo que hicieron las personas.',
      'Lo que ves depende de tu acceso. Cada persona del equipo tiene plantillas de permisos y una zona de trabajo (países, ciudades y servicios). Si una sección o un botón no te aparece, es porque tu acceso no lo incluye: pídeselo a quien gestiona el equipo.',
      'El menú de la izquierda te dice dónde hay trabajo: al lado de cada sección sale un número con un punto que palpita. Verde quiere decir que hay cosas por atender (tickets abiertos, casos de Camila, reportes, aprobaciones de dinero, verificaciones, restaurantes y solicitudes de línea por aprobar, conductores sin ciudad). Rojo quiere decir urgente: una emergencia de viaje sin atender, o una verificación que lleva más de un día esperando. Se actualiza solo cada medio minuto y al cambiar de sección; cuando lo atiendes, el número baja y el punto se apaga. Solo cuenta cuentas reales (nunca las de prueba) y solo lo de tu zona de trabajo.',
      'Los colores quieren decir siempre lo mismo en todo el panel, en cada fila y en cada ficha: verde, hecho o aprobado; ámbar, pendiente o esperando a alguien; rojo, un problema que pide actuar (rechazado, vencido, falló, o algo que espera más de un día); gris, apagado o sin datos. En cada pantalla hay un solo botón rojo, el de la acción principal; los demás son de borde, y lo que borra está en los tres puntos.',
      'Tres reglas que no se rompen. La dirección de este panel es secreta y no se comparte con nadie. Los teléfonos, los correos y las fotos de las personas se miran solo cuando hacen falta, y cada vez que alguien los mira queda anotado. Y esta ayuda es interna: no se copia en páginas públicas ni se manda a clientes, restaurantes o repartidores.',
    ],
    capturas: [
      foto(
        'pestanas',
        'es',
        'La pantalla Pedidos en curso con las pestañas por servicio, los filtros de ciudad, estado y orden, y una línea con su semáforo.',
        '«Pedidos en curso»: lo que pasa ahora en cada ciudad, con lo urgente primero.',
      ),
      foto(
        'buscador-letra',
        'es',
        'El buscador de arriba del panel con una sola letra escrita y la lista de pedidos que empiezan así.',
        'El buscador de arriba encuentra cualquier pedido, viaje o persona desde la primera letra.',
      ),
    ],
    preguntas: [
      'Soy nuevo en el equipo: ¿por dónde empiezo?',
      '¿Qué es el Manager?',
      '¿Por qué no veo una sección del menú?',
    ],
    pasos: [
      'Lee esta guía y después «Encontrar cualquier pedido, viaje o persona» y «Vigilar pedidos y viajes en curso».',
      'Abre «Pedidos en curso» y mira unos minutos la lista de tu ciudad: el semáforo te dice qué necesita atención.',
      'Abre la ficha de un pedido ya entregado y léela de arriba abajo, con la guía «Leer la ficha de un pedido o un viaje» al lado.',
      'Vuelve a esta ayuda cuando quieras con el botón «?» de arriba, junto a la campana.',
    ],
    nota: 'Mirar nunca cambia nada. Los botones que sí hacen algo (cancelar, devolver, suspender) piden confirmación.',
  },
  en: {
    id: 'how-divoox-works',
    titulo: 'How Divoox works: start here',
    resumen:
      'For anyone new on the team: what Divoox is, who uses each part, how an order or a ride moves forward, and what the operations team does from this panel.',
    explicacion: [
      'Divoox is a delivery and rides platform. It has three apps: the customer app (food, store orders, car and moto rides, and point-to-point deliveries), Divoox Driver (used by couriers and drivers) and Divoox Merchant (used by restaurants and stores). Restaurants also have their web dashboard, and package companies work with Divoox Flex.',
      'This is the operations panel: ours. From here the team watches what is happening in every city, finds any order, ride or person, answers support tickets, reviews reported messages and reviews, approves identity verifications and manages the team. Nobody outside Divoox sees this screen.',
      'A food order moves like this: the customer pays, the restaurant accepts, the kitchen prepares, a driver accepts the offer, arrives at the restaurant, picks up and delivers. A ride: the rider requests, we look for a driver, the driver arrives, waits for the rider, makes the trip and ends it. Every step is logged with its time, and the panel compares it with what was expected to tell you whether it is going well.',
      'The Manager is Divoox’s automatic watcher: it looks at every order, warns when something is running late and does a few things by itself, for example canceling an order the restaurant did not accept in time. In a file, what the Manager did is shown fainter than what people did.',
      'What you see depends on your access. Every team member has permission templates and a work scope (countries, cities and services). If a section or a button does not show up for you, your access does not include it: ask whoever manages the team.',
      'The menu on the left tells you where there is work: next to each section there is a number with a pulsing dot. Green means there are things to handle (open tickets, Camila cases, reports, money approvals, verifications, restaurants and line requests to approve, drivers without a city). Red means urgent: an unattended ride emergency, or a verification that has been waiting more than a day. It refreshes on its own every half minute and when you change sections; once you handle it, the number drops and the dot goes out. It only counts real accounts (never test ones) and only what is in your work area.',
      'Colors always mean the same thing across the whole panel, on every row and every page: green, done or approved; amber, pending or waiting on someone; red, a problem that needs action (rejected, expired, failed, or something waiting more than a day); gray, off or no data. Each screen has a single red button, the main action; the others are outlined, and anything that deletes is in the three-dot menu.',
      'Three rules that never bend. The address of this panel is secret and is never shared. People’s phone numbers, emails and photos are viewed only when needed, and every view is logged. And this help is internal: it is never copied into public pages or sent to customers, restaurants or drivers.',
    ],
    capturas: [
      foto(
        'pestanas',
        'en',
        'The Live orders screen with the service tabs, the city, status and order filters, and live lines with their traffic lights.',
        '“Live orders”: what is happening now in every city, with the urgent first.',
      ),
      foto(
        'buscador-letra',
        'en',
        'The search bar at the top of the panel with one letter typed and the orders that start with it.',
        'The search bar at the top finds any order, ride or person from the first letter.',
      ),
    ],
    preguntas: [
      'I’m new on the team: where do I start?',
      'What is the Manager?',
      'Why can’t I see a section of the menu?',
    ],
    pasos: [
      'Read this guide, then “Finding any order, ride or person” and “Monitoring live orders and rides.”',
      'Open “Live orders” and watch your city’s list for a few minutes: the traffic light tells you what needs attention.',
      'Open the file of an order that was already delivered and read it from top to bottom, with “Reading an order or ride file” beside it.',
      'Come back to this help anytime with the “?” button at the top, next to the bell.',
    ],
    nota: 'Looking never changes anything. The buttons that do something (cancel, refund, suspend) ask for confirmation.',
  },
};

const semaforo: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'traffic-light-stuck',
    titulo: 'El semáforo y «Atascado»: qué atender primero',
    resumen:
      'Verde, amarillo y rojo en cada pedido y viaje, y cuándo un paso pasa a «Atascado». Así sabes de un vistazo qué atender primero.',
    explicacion: [
      'Cada línea de «Pedidos en curso» lleva un punto de color calculado con los tiempos reales contra los previstos. Verde: a tiempo. Amarillo: atrasándose. Rojo: atascado, con el motivo en palabras normales al lado.',
      'Los motivos de un pedido de comida son cuatro: «sin aceptar» (el restaurante no lo ha aceptado; se cancela solo a los 6 minutos), «la cocina pasó el tiempo prometido», «lista y sin repartidor» y «la entrega está tardando». En los viajes, buscar conductor pasa a amarillo a los 5 minutos y a rojo a los 8, y una emergencia abierta siempre es roja.',
      'En la ficha, la tarjeta Tiempos dice lo mismo paso por paso. Un paso que sigue abierto dice «En curso» y cuánto lleva. Si pasa lo previsto por más de 5 minutos, se marca «Atascado» en rojo, con lo que lleva y lo que se esperaba, y el pedido sube al principio de «Pedidos en curso».',
      'Los tiempos se dicen en palabras, nunca en horas sueltas: «1 hora y 5 minutos», «hace 3 días», «1 mes y 1 día». Un paso abierto sin movimiento por más de 12 horas ya no se mide: dice «Sin cerrar», en gris, y explica qué revisar.',
      'Qué hacer con un rojo: abre la ficha, mira qué paso está atascado y en manos de quién está (el restaurante, el repartidor o el conductor), y actúa según tu acceso: escribir por el chat del pedido, soltar al repartidor para que otro lo tome o cancelar. Una emergencia abierta en un viaje va siempre primero.',
    ],
    capturas: [
      foto(
        'pestanas',
        'es',
        'Pedidos en curso con el orden «Lo que necesita atención primero» y el semáforo en cada línea.',
        'Lo que está en rojo sube arriba, con su motivo al lado.',
      ),
      foto(
        'pedido-tiempos',
        'es',
        'La tarjeta Tiempos de un pedido: cada paso con lo que tomó, lo previsto y si se pasó o fue a tiempo.',
        'En la ficha, cada paso dice si fue a tiempo o se pasó, y por cuánto.',
      ),
    ],
    preguntas: [
      '¿Qué significa «Atascado»?',
      '¿Qué hago con un pedido en rojo?',
      '¿Cuándo se pone rojo un viaje sin conductor?',
    ],
    pasos: [
      'Abre «Pedidos en curso» con el orden «Lo que necesita atención primero».',
      'Empieza por las líneas en rojo y lee el motivo al lado del punto.',
      'Abre la ficha y busca en Tiempos el paso que dice «Atascado».',
      'Actúa con lo que tu acceso permite y vuelve a la lista: se actualiza sola cada 15 segundos.',
    ],
  },
  en: {
    id: 'traffic-light-stuck',
    titulo: 'The traffic light and “Stuck”: what to handle first',
    resumen:
      'Green, yellow and red on every order and ride, and when a step turns “Stuck.” So you know at a glance what to handle first.',
    explicacion: [
      'Every line in “Live orders” has a colored dot calculated from the real times against the expected ones. Green: on time. Yellow: running late. Red: stuck, with the reason in plain words beside it.',
      'A food order has four reasons: “not accepted” (the restaurant has not accepted it; it cancels by itself at 6 minutes), “kitchen is past the promised time,” “ready with no driver” and “delivery is taking long.” For rides, searching for a driver turns yellow at 5 minutes and red at 8, and an open emergency is always red.',
      'In the file, the Times card says the same, step by step. A step still open says “In progress” and how long it has been going. If it goes more than 5 minutes past what was expected, it is marked “Stuck” in red, with how long it has taken and what was expected, and the order moves to the top of “Live orders.”',
      'Times are said in words, never in loose hours: “1 hour and 5 minutes,” “3 days ago,” “1 month and 1 day.” A step left open with no activity for more than 12 hours is no longer measured: it says “Not closed,” in gray, and explains what to check.',
      'What to do with a red one: open the file, see which step is stuck and who has it (the restaurant, the driver), and act within your access: write in the order chat, release the driver so someone else takes it, or cancel. An open emergency on a ride always comes first.',
    ],
    capturas: [
      foto(
        'pestanas',
        'en',
        'Live orders sorted by “Needs attention first,” with the traffic light on each line.',
        'What is red goes to the top, with its reason beside it.',
      ),
      foto(
        'pedido-tiempos',
        'en',
        'The Times card of an order: each step with how long it took, what was expected and whether it was late or on time.',
        'In the file, each step says whether it was on time or late, and by how much.',
      ),
    ],
    preguntas: [
      'What does “Stuck” mean?',
      'What do I do with an order in red?',
      'When does a ride with no driver turn red?',
    ],
    pasos: [
      'Open “Live orders” sorted by “Needs attention first.”',
      'Start with the red lines and read the reason beside the dot.',
      'Open the file and look in Times for the step that says “Stuck.”',
      'Act within your access and go back to the list: it refreshes by itself every 15 seconds.',
    ],
  },
};

/** C-DOBLE-FIRMA: antes era la guía pública «two-person-approval»; muestra la bandeja del equipo. */
const dobleFirma: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'two-person-approval',
    titulo: 'Para aprobar: la doble firma del dinero que se mueve a mano',
    resumen:
      'Una devolución, un reembolso o un ajuste grande hecho a mano nunca lo decide una sola persona: lo pide una persona del equipo y lo aprueba otra, en la bandeja «Para aprobar».',
    explicacion: [
      'Casi todo el dinero en Divoox se mueve solo: el cobro del pedido, el pago al restaurante, la ganancia del repartidor. A veces hay que moverlo a mano: devolverle a un cliente un pedido que salió mal, reembolsar una recarga, corregir el saldo de una empresa de Flex o fondear un punto de venta.',
      'Cuando ese movimiento pasa del límite, no se hace al momento: queda esperando en «Para aprobar», con el monto, el motivo y el nombre de quien lo pidió. Mientras espera no se mueve nada; el saldo y las cuentas de la persona siguen igual.',
      'Otra persona del equipo, con permiso de finanzas, lo revisa y lo aprueba con su contraseña, o lo rechaza con un motivo. Nadie puede aprobar lo que pidió. Cada paso queda registrado: quién lo pidió, quién lo aprobó y cuándo.',
      'Lo mismo vale para el control diario del dinero: cada día se compara lo cobrado con lo pagado a restaurantes y repartidores. Si un día no cuadra y la diferencia tiene explicación (por ejemplo, una compra de prueba), darlo por explicado también lo pide una persona y lo aprueba otra. Mientras tanto, la alarma del dinero sigue encendida.',
      'Al cliente, al restaurante o al repartidor solo se le dice que su devolución está en revisión y que le avisamos al resolverse. El límite y el nombre de quien aprueba no se comparten.',
    ],
    capturas: [
      {
        archivo: 'doble-firma-es.webp',
        alt: 'La bandeja «Para aprobar» con un ajuste de billetera y una devolución esperando la segunda firma, cada uno con su monto, su motivo y quién lo pidió.',
        pie: 'Cada movimiento grande espera la firma de una segunda persona del equipo.',
      },
    ],
    preguntas: [
      '¿Quién aprueba una devolución grande?',
      '¿Por qué una devolución quedó en revisión?',
      '¿Puedo aprobar algo que pedí yo?',
    ],
    pasos: [
      'Pide la devolución o el ajuste desde la ficha, con el monto y un motivo claro.',
      'Si pasa del límite, queda en «Para aprobar»: avísale a quien tiene permiso de finanzas.',
      'Quien aprueba abre «Para aprobar», lee el monto y el motivo, y aprueba con su contraseña o rechaza explicando por qué.',
      'Al aprobarse, el dinero se mueve y se le avisa a la persona; si se rechaza, se le explica.',
    ],
    nota: 'Nadie aprueba su propia solicitud: el panel no lo deja.',
  },
  en: {
    id: 'two-person-approval',
    titulo: 'Approvals: two signatures for money moved by hand',
    resumen:
      'A large refund, reimbursement or balance adjustment made by hand is never decided by one person: one team member requests it and another one approves it, in the “Approvals” inbox.',
    explicacion: [
      'Almost all money on Divoox moves on its own: the order charge, the restaurant payout, the driver’s earnings. Sometimes it has to be moved by hand: refunding a customer for an order that went wrong, refunding a top-up, correcting a Flex business balance or funding a sales point.',
      'When that movement is above the limit, it doesn’t happen right away: it waits in “Approvals,” with the amount, the reason and the name of whoever requested it. While it waits, nothing moves; the person’s balance and accounts stay the same.',
      'Another team member with finance permissions reviews it and approves it with their password, or rejects it with a reason. Nobody can approve their own request. Every step is recorded: who requested it, who approved it and when.',
      'The same goes for the daily money check: every day we compare what was charged with what was paid to restaurants and drivers. If a day doesn’t balance and the difference has an explanation (for example, a test purchase), marking it as explained is also requested by one person and approved by another. Until then, the money alarm stays on.',
      'Customers, restaurants and drivers are only told that their refund is under review and that we will let them know. The limit and the approver’s name are never shared.',
    ],
    capturas: [
      {
        archivo: 'doble-firma-en.webp',
        alt: 'The “Approvals” inbox with a wallet adjustment and an order refund waiting for the second signature, each with its amount, reason and requester.',
        pie: 'Every large movement waits for a second team member’s signature.',
      },
    ],
    preguntas: [
      'Who approves a large refund?',
      'Why is a refund under review?',
      'Can I approve something I requested?',
    ],
    pasos: [
      'Request the refund or adjustment from the file, with the amount and a clear reason.',
      'If it is above the limit, it goes to “Approvals”: let someone with finance permissions know.',
      'The approver opens “Approvals,” reads the amount and the reason, and approves with their password or rejects it explaining why.',
      'Once approved, the money moves and the person is notified; if it is rejected, they are told why.',
    ],
    nota: 'Nobody approves their own request: the panel doesn’t allow it.',
  },
};

// ───────────────────────── Las guías que antes estaban en Docs ─────────────────────────

const en: Guia[] = [
  {
    id: 'search-orders-rides-people',
    titulo: 'Finding any order, ride or person',
    resumen:
      'The search bar at the top of the operations panel finds an order, a ride, a customer, a driver, a restaurant, a vehicle, a ticket or any part of the panel from the first letter you type.',
    explicacion: [
      'The search bar is at the top of every screen of Divoox’s operations panel. Press “/” (or Ctrl+K, or ⌘K on a Mac) from anywhere and start typing. There is no button to press: results appear while you type, grouped by what they are: Orders, Rides, Customers, Drivers, Restaurants and stores, Vehicles and Tickets. The sections of the panel show up too, under “Go to”.',
      'You can type almost anything people remember. The short order code, with or without the “#”. The full ID. A first or last name, without worrying about capitals or accents: “jose” finds “José”, and a last name or middle name alone is enough to find the person, even if they just created their account and haven’t confirmed their email. A phone number: the last four digits, or the beginning. An email. A license plate. A driver code such as US-NOV-000014. Or an amount, with a dollar sign or decimals; amounts are searched only in the last 30 days, and the screen says so.',
      'The short code is the one customers read to you: the first four characters of the order. The panel shows six and writes those four in bold. You don’t need the whole code: from the very first character, the search already suggests every order and ride whose code starts that way. Type “7” and you see the ones that start with 7; type “73” and the list narrows at once. Capitals don’t matter, and the “#” is optional.',
      'When many share the first characters, the ones still in progress come first, with the ones in trouble at the top, then the closed ones, newest first. The group title says how many there are in total (for example “Orders · 312”), and “See all” at the bottom of the group opens Live orders with the same search, where you can keep loading every match.',
      'If nothing matches, the panel says exactly what you searched for and helps you: when a code has a letter that looks like a number (an “O” instead of a zero, an “l” instead of a one), it asks “Did you mean #B4290C?” and one click searches it.',
      'Search looks everywhere, not only at what is on screen: it finds closed orders, orders still awaiting payment, and orders from any city. Each result shows what matched, highlighted. Phone numbers and emails are partly hidden for everyone on the team (for example “+1 ••• ••• 4821”), so you can recognize a person without exposing their data.',
      'The search bar also takes you to any part of the panel. Type what you are looking for in your own words, in English or Spanish, with or without accents: “kyc”, “documents”, “ID”, “license” or “cédula” take you to Verifications and Approvals; “balance” or “top-ups” to Driver balances; “fares” to Rides; “coupons” to Divoox gifts; “rate” to the bolívar rate; “team” to the Internal team. These suggestions appear first, under “Go to…”, from the first letter, and next to each one you see the word that found it. You only see the parts of the panel your account can open.',
      'It also finds what people want to do: “add balance”, “change fares”, “create coupon” or “add employee” take you straight to the screen where that is done. And “help” opens this team help.',
      'People are found in every state, also right after signing up: a driver who just registered in the Driver app appears by the first letters of their email (no “@” needed), their name or their phone. Each account says its state in words: “Not verified” (sent nothing yet), “Documents pending” (waiting for review), “Approved”, “Declined”, “Suspended”, or “Email not confirmed” for a customer. Under a driver, “See their documents” opens their verification directly. A store owner who signed up but has not finished loading the store appears as “Sign-up not finished”, and a Flex business appears with its state (active or paused).',
      'If nothing matches, the panel never leaves you stuck: under “Maybe you were looking for:” it suggests the parts of the panel with a similar word (a typo such as “verifcation” still finds Verifications), or the everyday sections if nothing is close.',
    ],
    capturas: [
      foto(
        'buscador-letra',
        'en',
        'The operations panel search bar with only the letter “b” typed: the Orders group says how many orders start with B, shows the one being prepared first and then the delivered ones from Novi, and ends with “See all in Live orders”.',
        'One character is enough: the orders that start with “b”, the live one first, with the total and “See all”.',
      ),
      foto(
        'pedidos-por-codigo',
        'en',
        'Live orders opened from “See all”: a line says how many orders and rides start with “B”, and each code has its first letter underlined.',
        '“See all” opens Live orders with the same search and every match, page after page.',
      ),
      foto(
        'buscador',
        'en',
        'The operations panel search bar with “a7c3e1” typed: the dropdown shows two orders from Novi that share the same code, one delivered and one canceled, each with its status, city, amount and date.',
        'Two orders share the code A7C3E1, so the search shows both, with their status and date.',
      ),
      foto(
        'buscador-sugerencia',
        'en',
        'The search bar with “B51DO7” typed, with the letter O instead of a zero: the panel says it couldn’t find it and asks “Did you mean #B51D07?”.',
        'A letter that looks like a number? The panel suggests the right code.',
      ),
    ],
    preguntas: [
      'How do I find an order with only the code the customer gave me?',
      'Can I search with just the first character of the code?',
      'How do I search for a customer by the last digits of their phone?',
      'Why does a short code show more than one order?',
      'Can I find a closed order or an order from another city?',
      'How do I find a driver who just signed up, to see their documents?',
      'How do I get to Verifications by typing “kyc”?',
    ],
    pasos: [
      'Click the search bar, or press “/” or Ctrl+K (⌘K on a Mac) from any screen.',
      'Type what you have: a code (even one character), a name, the last four digits of a phone, a plate, an email or an amount.',
      'Read the groups. Each line shows the status, the city, the amount and the date; the part that matched is highlighted.',
      'Use the arrow keys and press Enter, or click a line, to open its file. Press Escape to close the list.',
      'If several orders share the code, compare their date and amount, or type more letters to narrow it down. To see every match, choose “See all” at the bottom of the group.',
      'If the panel says it couldn’t find anything, read the suggestion under “Did you mean…?” and click it, or open Live orders from the same box to search the closed ones too.',
      'To force what you are searching for, start with a hint: “tel:” for a phone, “plate:” for a plate, “amount:” for an amount, “email:” for an email or “id:” for an ID. In the panel these hints are typed exactly as written here.',
      'If you see “Amounts are searched in the last 30 days only,” the amount you typed is older: search by code or by name instead.',
      'To go to a part of the panel, type its name or any word for it (“kyc”, “balance”, “fares”) and choose it under “Go to…”.',
      'To see a new driver’s documents, type the first letters of their email, name or phone, and choose “See their documents” under their name.',
    ],
    nota: 'Search never changes anything: looking is always safe.',
  },
  {
    id: 'monitor-live-orders-rides',
    titulo: 'Monitoring live orders and rides',
    resumen:
      'Live orders puts food, store orders, car rides, moto rides and deliveries in one list, with a traffic light that shows what is in trouble first.',
    explicacion: [
      'A red strip may appear above Drivers: “N approved drivers can’t get rides”, with each driver’s ID and the reason (no vehicle in use, they turned their service off in Driver, their service isn’t open in their zone, missing documents…). It uses the same rule as dispatch: anyone listed there won’t get a ride even with Driver open. Tap their ID, fix what it says and the strip goes away on its own. The site health also shows it in red and sends an email.',
      'Open “Live orders” in the left menu. The tabs at the top split the list by service: All, Food, Stores, Car rides, Moto rides and Deliveries (the Deliveries tab appears only when there is one). Next to each tab you see how many are live and, in a red badge, how many are in trouble.',
      'Under the tabs you choose the city, the status and the order. Live shows what is happening now, including orders awaiting payment. Completed shows what went right, Canceled shows what did not, and All shows everything. Each closed ride says why it ended: who canceled, at what moment, and how many drivers got it. Above the list, “What happened to rides” counts each cause for today, 7 days or 30 days, with what to do about it; click a card to filter the list. The default order, “Needs attention first,” puts the ones in trouble at the top. The list refreshes by itself every 15 seconds.',
      'Each line has the service icon, the code, who it is for, the city, the driver, the time and a traffic light. Green means on time. Yellow means running late. Red means in trouble, and the line says why in plain words: “kitchen is past the promised time,” “open emergency.” For rides, searching for a driver turns yellow at 5 minutes and red at 8, and an open emergency is always red.',
      'An accepted ride, delivery or order never changes driver because of lost signal (Richard’s rule of Dec 6, 2026). It only changes if the driver releases it, if the rider cancels or taps “Find another driver,” or if support passes it on. With the driver’s location missing, the rider sees “weak signal” from 2 minutes and the driver gets “Are you still on your way?” at 3 (for food, at 10, with an email to the team). The ride file shows the line “We asked the driver if they’re still on the way.” If you see a driver without signal for a long time, call them before changing anything.',
      'Click a line to open its file (see “Reading an order or ride file”). When there is more to show, click “Load more” at the bottom: nothing is skipped or repeated.',
      'The panel remembers your filters. The city, the status, the order and the tab you left are there the next time you come back, on any computer, because they belong to your account. A thin line says “Showing your saved filters,” with a “Reset” link to clear them. The text you type in a search box is never saved.',
    ],
    capturas: [
      foto(
        'pestanas',
        'en',
        'The Live orders screen with the tabs All, Food, Stores, Car rides, Moto rides and Deliveries, the city, status and order filters, and three live lines with their traffic lights.',
        'Tabs by service, filters, and the traffic light on each line.',
      ),
      foto(
        'pestanas-moto',
        'en',
        'The Moto rides tab selected: one live ride, marked in trouble with a red light because of an open emergency, with the city, status and order filters above it.',
        'One tab selected: the moto ride is in red because of an open emergency.',
      ),
    ],
    preguntas: [
      'How do I see only the live moto rides?',
      'How do I see which orders are in trouble?',
      'Where do I see orders that are already closed?',
      'How do I clear the filters the panel remembered?',
    ],
    pasos: [
      'Open “Live orders” in the left menu.',
      'Click a service tab: All, Food, Stores, Car rides, Moto rides or Deliveries. The red number is what is in trouble.',
      'Choose the city, and click Live, Completed, Canceled or All.',
      'Leave the order on “Needs attention first,” or change it.',
      'Read the traffic light on each line: green on time, yellow running late, red in trouble, with the reason beside it.',
      'Click a line to open its file. At the bottom of the list, click “Load more” to keep going.',
      'To start from scratch, click “Reset” in the line that says “Showing your saved filters.”',
    ],
  },
  {
    id: 'read-order-ride-file',
    titulo: 'Reading an order or ride file',
    resumen:
      'Every order and ride has a file with the real time of each step against what was expected, a timeline, where it was picked up and delivered, and the closing.',
    explicacion: [
      'The Times card calculates, for you, how long each step really took and compares it with what was expected. Green means on time (half a minute over still counts as on time). Red means late, with the minutes. A step still running says “In progress” with how long it has been going, and it is not marked late until it closes. A step left open with no activity for more than 12 hours says “Not closed,” in gray, with what to check. Gray means the data is missing, and it says which one: older orders and assignments made by support do not have every time.',
      'While an order or ride is underway, the Live card at the top shows where the driver is on a map that moves by itself, the route, and the stage in plain words: heading to the restaurant, waiting at the restaurant, delivering the order (or heading to the pickup, waiting for the rider, on the way to the destination). It also shows the arrival time calculated with live traffic, for example “Arrives at 3:28 PM · 9 min left · 2 mi”, in the city’s time. If the driver has not moved for more than 3 minutes away from the restaurant, the pickup and the destination, or the phone stopped sending its location, it says so in red, and the same mark appears on the order in Live orders. Only team members allowed to see live locations get this card, and it disappears when the order or ride ends.',
      'For a food or store order the steps are: preparation, driver to the restaurant, wait at the restaurant, delivery trip, and the total from payment to delivery. For a ride they are: wait for a driver, driver arrival, rider wait (the free wait included in the fare), the trip, and the total.',
      'Below, the Timeline lists every event with its time, who did it and how long after the previous one. The Manager’s automatic actions are shown faded and can be hidden with “Hide what the Manager did.” Claims show up in the same line, so you can see what came after the delivery.',
      '“Where it was picked up” and “Where it was delivered” sit side by side with the address, the photo, when it was taken, who confirmed it, how far it was from the exact spot, how it was handed over and the driver’s note. Photos stay blurred until you click “View photo”. Photos are kept while a claim is open and are deleted automatically after 30 days, and the card says so. A handoff in person has no photo: that is normal, and the card shows how it was delivered. The photo a customer takes of their own front door is never shown here.',
      'The file ends with the closing (who delivered, when, and the payment), the people involved with links to their own files, the order details, support actions and the claims linked to this order. The ride file is similar: it also shows the vehicle and plate, and whether the ride started with the right pickup PIN and how many wrong attempts there were; the number itself is never shown. People rides do not have photos of the rider. Deliveries carry the photo of the package at pickup, and an emergency appears in the timeline, in its own card with its status, and as an urgent claim.',
    ],
    capturas: [
      foto(
        'pedido-tiempos',
        'en',
        'The order file header and Times card: preparation, driver to the restaurant, wait, delivery trip and total, each with what it took, what was expected, and a green or red result.',
        'The Times card: real time against expected, in green and red.',
      ),
      foto(
        'pedido-linea',
        'en',
        'The order timeline: each event with its time, who did it and how long after the previous one, from the order being created to the claim that was opened.',
        'The timeline, one line per event.',
      ),
      foto(
        'pedido-fotos',
        'en',
        'Where it was picked up and where it was delivered: the pickup photo is open, the delivery photo is blurred with a View photo button, and the distances in meters are below.',
        'Pickup photo open, delivery photo blurred until you click “View photo”.',
      ),
      foto(
        'pedido-cierre',
        'en',
        'The order closing, the payment, the people involved, the order details, support actions and the claims linked to the order.',
        'The closing, the people and the claims linked to the order.',
      ),
      foto(
        'viaje-tiempos',
        'en',
        'The ride file header and Times card for a completed car ride: wait for a driver, driver arrival, rider wait, trip and total.',
        'A ride file: the same Times card, with the steps of a ride.',
      ),
      foto(
        'viaje-detalle',
        'en',
        'Ride details: pickup and destination, the people, the vehicle and plate, the pickup PIN result, the amount, emergencies and claims.',
        'Ride details: no photos of the rider, and the PIN result without the number.',
      ),
      foto(
        'emergencia-linea',
        'en',
        'The timeline of a moto ride in progress with an emergency: the emergency event and the claim that was opened right after it.',
        'An emergency appears in the timeline.',
      ),
      foto(
        'emergencia-detalle',
        'en',
        'The Emergencies card of a ride, showing “Emergency from the rider” with the time and the status Not handled, and the urgent claim below it.',
        'The Emergencies card and its claim.',
      ),
      foto(
        'envio-paquete',
        'en',
        'The package card of a delivery, with the package, the recipient and its size, next to the photo of the package taken at pickup.',
        'A delivery shows the photo of the package at pickup.',
      ),
    ],
    preguntas: [
      'How do I know whether an order took longer than expected?',
      'Where do I see the photo of the delivery?',
      'Why is a photo blurred?',
      'Why does a delivery handed in person have no photo?',
      'How long are the photos kept?',
    ],
    pasos: [
      'Open the file from Live orders or from the search bar.',
      'Start with the Times card: green is on time, red is late, gray is missing data (it says which one).',
      'Read the Timeline from top to bottom. Click “Hide what the Manager did” if you only want the people’s actions.',
      'Compare “Where it was picked up” with “Where it was delivered”: address, time, who confirmed it and how far from the exact spot.',
      'Click “View photo” only when you need it. If it says the photo was deleted, it was past 30 days with no open claim.',
      'Check the closing for who delivered and how it was paid, and the claims at the bottom for anything reported.',
      'On a ride, check the Emergencies card first, then the vehicle, the plate and the pickup PIN result.',
    ],
    nota: 'Looking at a file never changes it. The support actions at the bottom are the only buttons that do something.',
  },
  {
    id: 'link-support-ticket',
    titulo: 'Linking a support ticket to an order or ride',
    resumen:
      'Open a claim from a ride file or from the Tickets inbox, linked to the order or ride by its code, and filter the inbox by service.',
    explicacion: [
      'A claim linked to an order or a ride keeps everything together: the ticket shows which order it is about, and the order or ride file lists its claims at the bottom. Anyone on the team who opens the file sees what was reported and how it was answered.',
      'You can open a claim from two places. From a ride file, “Open a claim” already has the code filled in. From the Tickets inbox, “Open a claim” asks for the code of the order or ride: the letters of the code (for example 407F2F) or the full ID.',
      'The claim uses the customer of that order or ride as the contact. Opening it does not send any email, and it stays assigned to you in the inbox. What you write in “What happened” becomes the first message of the ticket, and the customer sees it if you reply.',
      'If the letters you typed match more than one order or ride, the panel asks you to type more letters. If nothing matches, it says so. What you type is saved while you write, so closing the window does not lose it.',
      'In the Tickets inbox every line shows the service icon (food, stores, car, moto, deliveries) and you can filter by service with the Service list. The filter is remembered for your account. The tabs Open, Answered, Closed, All, Mine and Unassigned work as always.',
    ],
    capturas: [
      foto(
        'tickets',
        'en',
        'The Tickets inbox with the tabs Open, Answered, Closed, All, Mine and Unassigned, the Service filter, the Open a claim button, and tickets with their service icons.',
        'The Tickets inbox with the Service filter and “Open a claim.”',
      ),
      foto(
        'viaje-detalle',
        'en',
        'The bottom of a ride file with the Claims and tickets card and its Open a claim button.',
        'From a ride file, “Open a claim” already carries the code.',
      ),
    ],
    preguntas: [
      'How do I open a claim for a specific order or ride?',
      'How do I see all the claims about moto rides?',
      'What happens if the code matches more than one order?',
    ],
    pasos: [
      'In a ride file, click “Open a claim” in the Claims and tickets card. In the Tickets inbox, click “Open a claim” and type the order or ride code.',
      'Write the subject and, in “What happened,” the first message of the ticket.',
      'Choose the priority: Urgent, High, Normal or Low.',
      'Click “Open the claim.” It stays assigned to you.',
      'If it asks for more letters, type more of the code. If it says it was not found, check the code in the search bar.',
      'To review claims by service, open Tickets and choose the service in the Service list.',
      'Open the ticket to jump to its order or ride; the file lists the claim at the bottom.',
    ],
  },
  {
    id: 'time-zone-clock',
    titulo: 'Time zone and 12/24-hour clock',
    resumen:
      'In Configuration, choose how you read times: 12 or 24 hours, and the time zone of each city or one fixed zone for everything.',
    explicacion: [
      'Divoox works in many cities with different time zones, so every time in the panel can be shown the way you prefer. Open “Configuration” in the left menu, under System, and use the Time card.',
      'Time format: Automatic uses the 12-hour clock with AM and PM in the United States; you can also pick 12-hour or 24-hour. Time zone: Automatic shows each time in the zone of the order’s or ride’s city, so a late-night order in one city reads like the people there lived it. Fixed shows everything in the one zone you choose.',
      'When a time is not in your own zone, it says which one right next to it (for example “GMT-4”), so you never have to guess. The line under the choices shows how times look right now, and the Active cities card lists the time it is at this moment in every city where Divoox is on.',
      'The setting is yours: it is saved to your account and follows you to any computer, and it does not change what your teammates see.',
    ],
    capturas: [
      foto(
        'horario-formato',
        'en',
        'The Time card in Configuration with the time format options Automatic, 12-hour and 24-hour, the time zone options Automatic and Fixed, and the preview line.',
        'Time format and time zone options, with a live preview.',
      ),
      foto(
        'horario-ciudades',
        'en',
        'The Active cities card, with the current local time and the time zone of each city.',
        'The time it is right now in each active city.',
      ),
    ],
    preguntas: [
      'How do I change to a 24-hour clock?',
      'How do I see times in one fixed time zone?',
      'What time is it right now in each city?',
    ],
    pasos: [
      'Open “Configuration” in the left menu, under System.',
      'In Time format, choose Automatic, 12-hour or 24-hour.',
      'In Time zone, choose Automatic (the city of each order or ride) or Fixed, and pick the zone.',
      'Check the line that says how times look right now.',
      'Look at Active cities to see the current time in every city.',
      'Open any order or ride: the times follow your choice, and show the zone when it differs from yours.',
    ],
  },
  {
    id: 'add-team-members-permissions',
    titulo: 'Adding team members and permissions',
    resumen:
      'Invite a new person to the operations panel with a role template, a scope by city and service, and an optional expiry date, and see everything they did and viewed.',
    explicacion: [
      'Everyone who signs in to Divoox’s operations panel has exactly the access their job needs, no more. Open “Internal team” in the left menu. It has four tabs: People, Role templates, Log and My alerts. People lists everyone who can sign in, with their status (Active, Suspended or Invited), their templates, their scope, their last sign-in and when their access expires. Pending invitations are listed on top.',
      'Access is built from three things. First, role templates, which are ready-made sets of permissions: Monitor (watches live orders and rides, and cannot see photos or personal data), Support level 1 (tickets, order chat and delivery photos), Support level 2 (level 1, plus cancel, release a driver, approve a location and refund up to its limit, and it can reveal full phone numbers and emails), Identity verifier, Ride emergencies, Finance, Supervisor, Auditor (sees everything without changing anything) and Full access. You can give a person several templates and they add up. Second, the scope: the countries, cities and services where they work; leave it empty and they work everywhere. Third, an optional expiry date, after which their access ends by itself.',
      'To add someone, click “Add employee,” type their work email and full name, choose their templates, their scope and, if you want, the date their access expires. Write the reason, choose the language of the invitation and click “Send invitation.” They get a one-time invitation that expires in 7 days. They open it, confirm their name, create their own password and sign in. You never see or choose their password, and the link stops working the moment it is used.',
      'Nobody can give more than they have. You can only hand out permissions, cities, services and limits that your own access already includes. You cannot change your own access, and you cannot edit or suspend someone who has permissions you do not have. The owner of the account always keeps full access and cannot be suspended.',
      'Sensitive things are protected. Photos stay blurred until you click “View photo,” and phone numbers and emails stay partly hidden until you click “Show,” and only if your templates allow it. If they do not, the screen says “Your access doesn’t include delivery photos.” Every time someone views a photo or a personal detail, the Log records who, what, which order or person, and when. It never stores the photo or the detail itself, and it is kept for 90 days. You can filter the Log by what was viewed, by person and by dates, and export it as a CSV file.',
      'Click a person’s name to open their file. It shows their access, their effective permissions (each one says which template it comes from), what they did, what they viewed, and the changes made to their access. From the three-dot menu you can Suspend, Reactivate or Remove access; each asks for confirmation and a reason, which stays in the log with your name. Suspending or removing someone signs them out of every device immediately.',
    ],
    capturas: [
      foto(
        'equipo-lista',
        'en',
        'The Internal team screen with the tabs People, Role templates, Log and My alerts, the search box, the Add employee button, and two pending invitations with their template, scope and expiry.',
        'Internal team: the tabs, “Add employee” and the pending invitations.',
      ),
      foto(
        'equipo-agregar-plantillas',
        'en',
        'The Add employee form with the work email, the full name and the role templates Monitor, Support level 1, Support level 2, Identity verifier, Ride emergencies and Finance, with Support level 1 checked.',
        'Add employee: pick one or more role templates.',
      ),
      foto(
        'equipo-agregar-vence',
        'en',
        'The end of the Add employee form with the optional expiry date, the reason, the language of the invitation, and the Cancel and Send invitation buttons.',
        'Optional expiry date, reason, and “Send invitation.”',
      ),
      foto(
        'equipo-plantillas',
        'en',
        'The Role templates tab with the nine built-in templates: Monitor, Support level 1, Support level 2, Identity verifier, Ride emergencies, Finance, Supervisor, Auditor and Full access, each with its description and permissions.',
        'The nine role templates and what each one can do.',
      ),
      foto(
        'equipo-aceptar',
        'en',
        'The Join the Divoox team page: who invited you and when the invitation expires, your role, your email and name, and the two password boxes with the eye button.',
        'What the new person sees when they open their one-time invitation.',
      ),
      foto(
        'equipo-ficha-acceso',
        'en',
        'A team member’s file with their templates, scope, expiry and last sign-in, and the list of effective permissions, each one saying which template it comes from.',
        'A person’s file: their access and their effective permissions.',
      ),
      foto(
        'equipo-ficha-vio',
        'en',
        'The What they viewed and Changes to their access cards of a team member’s file, showing a delivery photo that was viewed and the invitation that added them.',
        'What they viewed, and the changes to their access.',
      ),
      foto(
        'equipo-foto',
        'en',
        'A case page where the delivery photo is replaced by a gray box that says Your access doesn’t include delivery photos, with the note that every view is logged and the photo is kept for 30 days.',
        'Without the permission, the photo does not open.',
      ),
      foto(
        'equipo-registro',
        'en',
        'The Log tab with the filters What to look at, Person, From and To, the Export CSV button, and two rows showing a full phone number and a delivery photo that were viewed.',
        'The Log: who viewed what, and when.',
      ),
    ],
    preguntas: [
      'How do I add a new person to the team?',
      'Which role template should I give to a new person?',
      'Can I limit someone to one city or one service?',
      'How do I give someone access for only a few days?',
      'How do I see who viewed a photo or a phone number?',
      'How do I suspend someone or remove their access?',
    ],
    pasos: [
      'Open “Internal team” in the left menu and click “Add employee.”',
      'Type the work email and the full name.',
      'Choose one or more role templates. Check the Role templates tab if you are not sure what each one does.',
      'Choose the scope: countries, cities and services. Leave everything unchecked to work everywhere.',
      'Optionally set an expiry date, write the reason and choose the language of the invitation.',
      'Click “Send invitation.” It is a one-time link and expires in 7 days; a pending invitation shows in the list.',
      'The new person opens the link, creates their password and signs in with the access you gave them.',
      'To review someone, click their name: their access, what they did, what they viewed and the changes to their access are in their file.',
      'To pause someone, use the three-dot menu: Suspend (you can Reactivate later) or Remove access. Write the reason and confirm.',
      'To audit who viewed photos or personal data, open the Log tab, choose “What was viewed,” filter by person or dates, and export the CSV if needed.',
    ],
    nota: 'If you cannot find the button to add or edit someone, your templates do not include managing the team. Ask a Supervisor or the account owner.',
  },
  {
    id: 'resolve-expired-card-authorization',
    titulo: 'Resolving an expired card authorization',
    resumen:
      'When a card authorization expires before delivery, the charge goes under review. From the order file you check the real payment status and close it without charging, with a note.',
    explicacion: [
      'Divoox places a hold on the customer’s card when they order and charges it when the order is delivered, as the big delivery apps do. Banks keep that hold for a limited time: usually 7 days for a payment the customer made, and 4 days and 18 hours for some Visa payments started by Divoox. If an order is delivered after that, the hold is gone and the charge can no longer be completed. The delivery then shows “under review,” and the money health check turns red until someone resolves it.',
      'Divoox warns before it happens. When an open order has had its card on hold for 96 hours, the team that receives money alerts gets one email, and the order’s timeline shows “Alert: the card authorization is about to expire.” Deliver it or cancel it before the hold runs out. If the email can’t be sent, Divoox tries again on the next hourly check.',
      'If it already expired, open the order file. A card titled “This delivery’s charge is under review” appears above the support actions. Click “Resolve expired authorization”: the panel checks the real status of the payment at that moment and shows the delivery amount, the amount that was authorized, when the hold had to be used, when it was released, the saved card (brand and last four digits only) and whether the customer gave permission for future charges when they paid.',
      'Today the way out is “Close without charging.” It ends the review without charging the customer: Divoox covers the amount, and the restaurant and the driver keep their share. It always asks for a note explaining why. Under “Charge again,” the card says it is turned off: charging the saved card is not available yet. If the customer should pay, talk to them before closing it.',
      'The decision stays in the order’s timeline with the name of whoever made it and the note. Above the dual-control limit, it waits in “Approvals” until someone else on the team signs it. Only people whose role includes “Resolve expired card authorizations” (Finance, Supervisor or Full access) see the button, and only for orders in their work area. What Divoox covered this way appears in Money, under “Charges under review,” by month and currency.',
    ],
    capturas: [
      foto(
        'autorizacion-estado',
        'en',
        'The card “This delivery’s charge is under review” in an order file from Novi: delivery amount $34.60, payment expired, the saved Visa card ending in 4242, Charge again marked as turned off, and Close without charging with its note box.',
        'The real status of the payment and the way out available today.',
      ),
      foto(
        'autorizacion-sin-cobro',
        'en',
        'Close without charging with its required note filled in, ready to confirm.',
        'Close it without charging and explain why in the note.',
      ),
      foto(
        'autorizacion-linea',
        'en',
        'The order timeline from Novi: order created, paid, the alert that the card authorization was about to expire, delivered, and “Support closed it without charging” with the name of the person who did it.',
        'The timeline keeps the alert and who resolved it.',
      ),
    ],
    preguntas: [
      'What do I do with a delivery under review because the card authorization expired?',
      'How long does a card authorization last?',
      'Can I charge the customer again without asking them?',
      'Why is Charge again turned off?',
      'Who covers the money if we close an order without charging?',
    ],
    pasos: [
      'Open the order from the alert email, from Live orders or from the search bar.',
      'Find the card “This delivery’s charge is under review” and click “Resolve expired authorization.”',
      'Read the status: if it says the authorization is still valid or already charged, it is not expired; follow what the card says instead.',
      'If the customer should pay, talk to them first. Charge again is turned off for now.',
      'Write a note that explains why and click “Close without charging.”',
      'If the panel says the decision is waiting for approval, another person with the second signature approves it in “Approvals.”',
      'Check the timeline: the decision appears with your name and the note, and the delivery is no longer under review.',
    ],
    nota: 'Prevention is better: when the alert arrives, deliver or cancel the order before the card hold runs out.',
  },
  {
    id: 'flagged-content',
    titulo: 'Reviewing reported messages and reviews',
    resumen:
      'The “Flagged content” inbox gathers what someone reported and what the word filter flagged. The support team reviews it within 24 hours and decides what to do.',
    explicacion: [
      'Each card shows the reported text, who wrote it, who reported it (or whether the filter flagged it), the reason, the note and how many times it was reported.',
      'The actions: “Hide” (no longer shown; nothing is deleted), “Publish again,” “Warn the author” (they get a reminder of the guidelines, without saying who reported) and “Dismiss.” Suspending the account lives inside the three dots and asks for confirmation; only people allowed to suspend accounts see it.',
      'Each team member sees the reports for their city and services. Reports from the chat of a Flex package (between the person receiving it and their driver) say “Package chat (Flex)” and only people with nationwide access see them.',
      'Reports from Trucks say “Trucks chat” (a message between the person who posted a load and a driver who replied) or “Truck listing” (the note and photo the driver posted). Only people with nationwide access see them too. Hiding a message removes it from that chat; hiding a listing keeps the truck visible without its note or photo, even if the driver changes them, until you click “Publish again.”',
    ],
    capturas: [
      fotoModeracion(
        'computadora-bandeja',
        'en',
        'The Flagged content inbox with a review reported as spam and a chat message reported as harassment, each with Hide, Warn the author and Dismiss.',
        'The “Flagged content” inbox, with the text, the reason and the actions.',
      ),
    ],
    preguntas: ['What do I do with a reported message or review?'],
    pasos: [
      'Open “Flagged content” in the Operations menu and read the text, the reason and the note.',
      'Pick an action. All reports about that same content are closed together.',
    ],
  },
];

const es: Guia[] = [
  {
    id: 'search-orders-rides-people',
    titulo: 'Encontrar cualquier pedido, viaje o persona',
    resumen:
      'El buscador de arriba del panel de operaciones encuentra un pedido, un viaje, un cliente, un repartidor, un restaurante, un vehículo, un ticket o cualquier parte del panel desde la primera letra.',
    explicacion: [
      'El buscador está arriba en todas las pantallas del panel de operaciones de Divoox. Presiona «/» (o Ctrl+K, o ⌘K en Mac) desde cualquier lugar y escribe. No hay botón que apretar: los resultados salen mientras escribes, agrupados por tipo: Pedidos, Viajes, Clientes, Repartidores y conductores, Restaurantes y tiendas, Vehículos y Tickets. Las secciones del panel también aparecen, en «Ir a».',
      'Puedes escribir casi cualquier dato que la gente recuerda. El código corto del pedido, con o sin «#». El id completo. Un nombre o un apellido, sin preocuparte por mayúsculas ni acentos: «jose» encuentra «José», y basta el apellido o el segundo nombre para encontrar a la persona, aunque acabe de crear su cuenta y no haya confirmado su correo. Un teléfono: los últimos cuatro dígitos o el comienzo. Un correo. Una placa. Un código de repartidor como VE-ELV-000003. O un monto, con signo de dólar o decimales; los montos se buscan solo en los últimos 30 días y la pantalla lo dice.',
      'El código corto es el que te lee el cliente: los primeros cuatro caracteres del pedido. El panel muestra seis y escribe esos cuatro en negrita. No hace falta el código completo: desde el primer carácter el buscador ya sugiere todos los pedidos y viajes cuyo código empieza así. Escribe «7» y ves los que empiezan por 7; escribe «73» y la lista se afina al instante. Da igual mayúsculas o minúsculas, y el «#» es opcional.',
      'Cuando muchos comparten los primeros caracteres, salen primero los que siguen en curso, con los que están en problemas arriba, y después los cerrados, del más reciente al más viejo. El título del grupo dice cuántos hay en total (por ejemplo «Pedidos · 312»), y «Ver todos», al pie del grupo, abre Pedidos en curso con la misma búsqueda, donde puedes seguir cargando todas las coincidencias.',
      'Si no hay nada, el panel dice exactamente qué buscaste y te ayuda: cuando un código trae una letra que parece un número (una «O» en vez de un cero, una «l» en vez de un uno), pregunta «¿Quisiste decir #B4290C?» y con un clic lo busca.',
      'La búsqueda mira en todas partes, no solo lo que hay en pantalla: encuentra pedidos cerrados, pedidos que siguen esperando pago y pedidos de cualquier ciudad. Cada resultado muestra lo que coincidió, resaltado. Los teléfonos y los correos salen parcialmente tapados para todo el equipo (por ejemplo «+1 ••• ••• 4821»): reconoces a la persona sin exponer sus datos.',
      'El buscador también te lleva a cualquier parte del panel. Escribe lo que buscas con tus palabras, en español o en inglés, con o sin acentos: «kyc», «verificación», «papeles», «identidad», «cédula» o «licencia» llevan a Verificaciones y a Para aprobar; «saldo» o «recargas», a Saldo de conductores; «tarifas», a Viajes; «cupones», a Regalos Divoox; «tasa», a la tasa del bolívar; «equipo», a Equipo interno. Estas sugerencias salen primero, en «Ir a…», desde la primera letra, y al lado de cada una ves la palabra que la encontró. Solo ves las partes del panel que tu cuenta puede abrir.',
      'También encuentra lo que quieres hacer: «cargar saldo», «cambiar tarifas», «crear cupón» o «agregar empleado» te llevan directo a la pantalla donde se hace. Y «ayuda» abre esta ayuda del equipo.',
      'Las personas salen en cualquier estado, también recién registradas: un conductor que acaba de registrarse en la app Driver aparece por las primeras letras de su correo (sin escribir la «@»), por su nombre o por su teléfono. Cada cuenta dice su estado en palabras: «Sin verificar» (todavía no envió nada), «Papeles pendientes» (esperan revisión), «Aprobado», «No aprobado», «Suspendido», o «Correo sin confirmar» en un cliente. Debajo de un conductor, «Ver sus papeles» abre su verificación directo. El dueño de un comercio que se registró y todavía no terminó de cargarlo sale con «Registro sin terminar», y una empresa de Flex sale con su estado (activa o pausada).',
      'Si no hay resultados, el panel nunca te deja sin salida: en «Quizás buscabas:» te sugiere las partes del panel con una palabra parecida (un error como «verifcacion» igual encuentra Verificaciones) o, si no hay ninguna cerca, las secciones de cada día.',
    ],
    capturas: [
      foto(
        'buscador-letra',
        'es',
        'El buscador del panel de operaciones con solo la letra «f» escrita: el grupo Pedidos dice cuántos empiezan por F, muestra primero el que está en curso y después los entregados de El Vigía, y termina con «Ver los … en Pedidos en curso».',
        'Basta un carácter: los pedidos que empiezan por «f», el que está en curso primero, con el total y «Ver todos».',
      ),
      foto(
        'pedidos-por-codigo',
        'es',
        'Pedidos en curso abierto desde «Ver todos»: una línea dice cuántos pedidos y viajes empiezan por «F», y cada código lleva subrayada su primera letra.',
        '«Ver todos» abre Pedidos en curso con la misma búsqueda y todas las coincidencias, página tras página.',
      ),
      foto(
        'buscador',
        'es',
        'El buscador del panel de operaciones con «a7c» escrito: la lista muestra dos pedidos y dos viajes cuyos códigos empiezan así, cada uno con su estado, ciudad, monto y fecha.',
        'Al escribir «a7c» salen todos los pedidos y viajes que empiezan así, agrupados por tipo.',
      ),
      foto(
        'buscador-sugerencia',
        'es',
        'El buscador con «F17B2OC» escrito, con la letra O en lugar de un cero: el panel dice que no lo encontró y pregunta «¿Quisiste decir #F17B20C?».',
        '¿Una letra que parece un número? El panel sugiere el código bien escrito.',
      ),
    ],
    preguntas: [
      '¿Cómo encuentro un pedido solo con el código que me dio el cliente?',
      '¿Puedo buscar con solo el primer carácter del código?',
      '¿Cómo busco a un cliente por los últimos dígitos de su teléfono?',
      '¿Por qué un código corto muestra más de un pedido?',
      '¿Puedo encontrar un pedido cerrado o de otra ciudad?',
      '¿Cómo encuentro a un conductor recién registrado para ver sus papeles?',
      '¿Cómo llego a Verificaciones escribiendo «kyc»?',
    ],
    pasos: [
      'Haz clic en el buscador, o presiona «/» o Ctrl+K (⌘K en Mac) desde cualquier pantalla.',
      'Escribe lo que tengas: un código (aunque sea un carácter), un nombre, los últimos cuatro dígitos de un teléfono, una placa, un correo o un monto.',
      'Lee los grupos. Cada línea muestra el estado, la ciudad, el monto y la fecha; lo que coincidió va resaltado.',
      'Usa las flechas y Enter, o haz clic en una línea, para abrir su ficha. Escape cierra la lista.',
      'Si varios pedidos comparten el código, compara su fecha y su monto, o escribe más letras para acotar. Para ver todas las coincidencias, elige «Ver todos» al pie del grupo.',
      'Si el panel dice que no encontró nada, lee la sugerencia de «¿Quisiste decir…?» y haz clic en ella, o abre Pedidos en curso desde el mismo recuadro para buscar también en los cerrados.',
      'Para decirle qué buscas, empieza con una pista: «tel:» para un teléfono, «placa:» para una placa, «monto:» para un monto, «correo:» para un correo o «id:» para un id. En el panel estas pistas se escriben exactamente así.',
      'Si ves «Los montos se buscan solo en los últimos 30 días», el monto que escribiste es más viejo: busca por código o por nombre.',
      'Para ir a una parte del panel, escribe su nombre o cualquier palabra que la nombre («kyc», «saldo», «tarifas») y elígela en «Ir a…».',
      'Para ver los papeles de un conductor nuevo, escribe las primeras letras de su correo, su nombre o su teléfono, y elige «Ver sus papeles» debajo de su nombre.',
    ],
    nota: 'Buscar nunca cambia nada: mirar siempre es seguro.',
  },
  {
    id: 'monitor-live-orders-rides',
    titulo: 'Vigilar pedidos y viajes en curso',
    resumen:
      'Pedidos en curso junta comida, tiendas, viajes en auto, viajes en moto y envíos en una sola lista, con un semáforo que muestra primero lo que está en problemas.',
    explicacion: [
      'Arriba de Conductores puede salir una franja roja: «N conductores aprobados no pueden recibir viajes», con el código de cada uno y el motivo (no tiene vehículo en uso, tiene apagado su servicio en Driver, su servicio no está abierto en su zona, le faltan papeles…). Usa la misma regla que el reparto: si alguien sale ahí, no le llegará ningún viaje aunque abra Driver. Toca su código, arregla lo que dice y la franja se va sola. La salud del sitio también la marca en rojo y avisa por correo.',
      'Abre «Pedidos en curso» en el menú de la izquierda. Las pestañas de arriba separan la lista por servicio: Todos, Comida, Tiendas, Viajes en auto, Viajes en moto y Envíos (la pestaña de Envíos aparece solo cuando hay alguno). Junto a cada pestaña ves cuántos están vivos y, en una insignia roja, cuántos están en problemas.',
      'Debajo de las pestañas eliges la ciudad, el estado y el orden. Vivos muestra lo que está pasando ahora, incluidos los pedidos que esperan pago. Completados muestra lo que salió bien, Cancelados lo que no, y Todos muestra todo. Cada viaje cerrado dice por qué terminó: quién lo canceló, en qué momento y a cuántos conductores les llegó. Arriba de la lista, «Qué pasó con los viajes» cuenta cada causa de hoy, 7 días o 30 días, con qué hacer en cada caso; al tocar una tarjeta se filtra la lista. El orden por defecto, «Lo que necesita atención primero», pone arriba lo que está en problemas. La lista se actualiza sola cada 15 segundos.',
      'Cada línea trae el ícono del servicio, el código, para quién es, la ciudad, el repartidor, la hora y un semáforo. Verde es a tiempo. Amarillo es atrasándose. Rojo es en problemas, y la línea dice por qué en palabras normales: «la cocina pasó el tiempo prometido», «emergencia abierta». En los viajes, buscar conductor pasa a amarillo a los 5 minutos y a rojo a los 8; una emergencia abierta siempre es roja.',
      'Un viaje, un envío o un pedido aceptado nunca cambia de conductor por falta de señal (regla de Richard del 6 dic 2026). Solo cambia si el conductor lo suelta, si el pasajero cancela o toca «Buscar otro conductor», o si soporte lo pasa. Con el conductor sin ubicación, el pasajero ve «señal débil» desde los 2 minutos y al conductor le llega «¿Sigues en camino?» a los 3 (en comida, a los 10, con un correo al equipo). En la ficha del viaje queda la línea «Preguntamos al conductor si sigue en camino». Si ves un conductor sin señal por mucho rato, llámalo antes de tocar nada.',
      'Haz clic en una línea para abrir su ficha (mira «Leer la ficha de un pedido o un viaje»). Cuando hay más para mostrar, haz clic en «Cargar más» al final: nada se salta ni se repite.',
      'El panel recuerda tus filtros. La ciudad, el estado, el orden y la pestaña que dejaste están ahí cuando vuelves, en cualquier computadora, porque pertenecen a tu cuenta. Una línea discreta dice «Mostrando tus filtros guardados», con «Restablecer» para borrarlos. El texto que escribes en una casilla de búsqueda nunca se guarda.',
    ],
    capturas: [
      foto(
        'pestanas',
        'es',
        'La pantalla Pedidos en curso con las pestañas Todos, Comida, Tiendas, Viajes en auto, Viajes en moto y Envíos, los filtros de ciudad, estado y orden, y una línea con su semáforo.',
        'Pestañas por servicio, filtros y el semáforo en cada línea.',
      ),
      foto(
        'pestanas-moto',
        'es',
        'Una pestaña de servicio sin nada vivo: el contador marca cero y la lista dice que no hay nada con estos filtros.',
        'Cuando una pestaña no tiene nada vivo, la pantalla lo dice en vez de quedar en blanco.',
      ),
    ],
    preguntas: [
      '¿Cómo veo solo los viajes en moto que están vivos?',
      '¿Cómo veo qué pedidos están en problemas?',
      '¿Dónde veo los pedidos que ya están cerrados?',
      '¿Cómo borro los filtros que el panel recordó?',
    ],
    pasos: [
      'Abre «Pedidos en curso» en el menú de la izquierda.',
      'Haz clic en una pestaña de servicio: Todos, Comida, Tiendas, Viajes en auto, Viajes en moto o Envíos. El número rojo es lo que está en problemas.',
      'Elige la ciudad y haz clic en Vivos, Completados, Cancelados o Todos.',
      'Deja el orden en «Lo que necesita atención primero», o cámbialo.',
      'Lee el semáforo de cada línea: verde a tiempo, amarillo atrasándose, rojo en problemas, con el motivo al lado.',
      'Haz clic en una línea para abrir su ficha. Al final de la lista, haz clic en «Cargar más» para seguir.',
      'Para empezar de cero, haz clic en «Restablecer» en la línea que dice «Mostrando tus filtros guardados».',
    ],
  },
  {
    id: 'read-order-ride-file',
    titulo: 'Leer la ficha de un pedido o un viaje',
    resumen:
      'Cada pedido y cada viaje tiene una ficha con el tiempo real de cada paso contra lo previsto, una línea de tiempo, dónde se compró y dónde se entregó, y el cierre.',
    explicacion: [
      'La tarjeta Tiempos calcula por ti cuánto tomó de verdad cada paso y lo compara con lo previsto. Verde es a tiempo (medio minuto de más sigue siendo a tiempo). Rojo es que se pasó, con los minutos. Un paso que sigue corriendo dice «En curso» con lo que lleva, y no se marca como tarde hasta que se cierra. Un paso que quedó abierto sin ningún movimiento por más de 12 horas dice «Sin cerrar», en gris, con lo que hay que revisar. Gris significa que falta el dato, y dice cuál: los pedidos viejos y las asignaciones hechas por soporte no tienen todos los tiempos.',
      'Mientras el pedido o el viaje está en marcha, la tarjeta En vivo de arriba muestra dónde va el repartidor en un mapa que se mueve solo, la ruta y en qué va, en palabras: en camino al restaurante, esperando en el restaurante, llevando el pedido (o en camino a la recogida, esperando al pasajero, en viaje al destino). También da la hora de llegada calculada con el tráfico del momento, por ejemplo «Llega a las 3:28 p. m. · faltan 9 min · 3,2 km», en la hora de la ciudad. Si el repartidor lleva más de 3 minutos sin moverse lejos del restaurante, de la recogida y del destino, o el celular dejó de mandar su ubicación, lo dice en rojo, y la misma marca sale en el pedido dentro de Pedidos en curso. Esta tarjeta solo la ve quien tiene permiso para ver ubicaciones en vivo, y desaparece cuando el pedido o el viaje termina.',
      'En un pedido de comida o de tienda los pasos son: preparación, ida del repartidor al restaurante, espera en el restaurante, recorrido de la entrega y el total desde el pago hasta la entrega. En un viaje son: espera de conductor, llegada del conductor, espera del pasajero (la espera gratis que incluye la tarifa), el recorrido y el total.',
      'Más abajo, la Línea de tiempo lista cada hecho con su hora, quién lo hizo y cuánto después del anterior. Las acciones automáticas del Manager salen tenues y se pueden ocultar con «Ocultar lo que hizo el Manager». Los reclamos aparecen en la misma línea, para ver qué pasó después de la entrega.',
      '«Dónde compró» y «Dónde entregó» van lado a lado, con la dirección, la foto, cuándo se tomó, quién la confirmó, a cuántos metros del punto exacto, cómo se entregó y la nota del repartidor. Las fotos salen borrosas hasta que haces clic en «Ver foto». Se guardan mientras haya un reclamo abierto y se borran solas a los 30 días; la tarjeta lo dice. Una entrega en mano no tiene foto: es normal, y la tarjeta muestra cómo se entregó. La foto que un cliente toma de la puerta de su casa nunca se muestra aquí.',
      'La ficha termina con el cierre (quién entregó, cuándo y el pago), las personas con enlaces a sus fichas, el detalle del pedido, las acciones de soporte y los reclamos enlazados. La ficha del viaje es parecida: además muestra el vehículo y la placa, y si el viaje empezó con el PIN de recogida correcto y cuántos intentos fallidos hubo; el número nunca se muestra. Los viajes de personas no llevan fotos del pasajero. Los envíos traen la foto del paquete al recogerlo, y una emergencia aparece en la línea de tiempo, en su propia tarjeta con su estado y como un reclamo urgente.',
    ],
    capturas: [
      foto(
        'pedido-tiempos',
        'es',
        'El encabezado de la ficha del pedido y la tarjeta Tiempos: preparación, ida del repartidor, espera, recorrido de la entrega y total, cada uno con lo que tomó, lo previsto y un resultado en verde o rojo.',
        'La tarjeta Tiempos: lo real contra lo previsto, en verde y rojo.',
      ),
      foto(
        'pedido-linea',
        'es',
        'La línea de tiempo del pedido: cada hecho con su hora, quién lo hizo y cuánto después del anterior, desde que se creó hasta el reclamo que se abrió.',
        'La línea de tiempo, una línea por hecho.',
      ),
      foto(
        'pedido-fotos',
        'es',
        'Dónde compró y dónde entregó: la foto de recogida está abierta, la foto de entrega está borrosa con el botón Ver foto, y abajo están las distancias en metros.',
        'Foto de recogida abierta y foto de entrega borrosa hasta hacer clic en «Ver foto».',
      ),
      foto(
        'pedido-cierre',
        'es',
        'El cierre del pedido, el cobro, las personas, el detalle del pedido, las acciones de soporte y los reclamos enlazados al pedido.',
        'El cierre, las personas y los reclamos enlazados.',
      ),
      foto(
        'viaje-tiempos',
        'es',
        'El encabezado de la ficha de un viaje terminado y la tarjeta Tiempos: espera de conductor, llegada, espera del pasajero, recorrido y total.',
        'La ficha de un viaje: la misma tarjeta Tiempos, con los pasos de un viaje.',
      ),
      foto(
        'viaje-detalle',
        'es',
        'Detalle del viaje: recogida y destino, las personas, el vehículo y la placa, el resultado del PIN de recogida, el importe, las emergencias y los reclamos.',
        'Detalle del viaje: sin fotos del pasajero, y el resultado del PIN sin el número.',
      ),
    ],
    preguntas: [
      '¿Cómo sé si un pedido tardó más de lo previsto?',
      '¿Dónde veo la foto de la entrega?',
      '¿Por qué una foto sale borrosa?',
      '¿Por qué una entrega en mano no tiene foto?',
      '¿Cuánto tiempo se guardan las fotos?',
    ],
    pasos: [
      'Abre la ficha desde Pedidos en curso o desde el buscador.',
      'Empieza por la tarjeta Tiempos: verde a tiempo, rojo se pasó, gris falta el dato (dice cuál).',
      'Lee la Línea de tiempo de arriba abajo. Haz clic en «Ocultar lo que hizo el Manager» si solo quieres lo que hizo la gente.',
      'Compara «Dónde compró» con «Dónde entregó»: dirección, hora, quién confirmó y a cuántos metros del punto exacto.',
      'Haz clic en «Ver foto» solo cuando la necesites. Si dice que la foto se borró, pasaron 30 días sin reclamo abierto.',
      'Mira el cierre para saber quién entregó y cómo se pagó, y los reclamos del final para lo que se reportó.',
      'En un viaje, mira primero la tarjeta Emergencias, y luego el vehículo, la placa y el resultado del PIN de recogida.',
    ],
    nota: 'Mirar una ficha nunca la cambia. Las acciones de soporte del final son los únicos botones que hacen algo.',
  },
  {
    id: 'link-support-ticket',
    titulo: 'Enlazar un ticket de soporte a un pedido o un viaje',
    resumen:
      'Abre un reclamo desde la ficha de un viaje o desde la bandeja de Tickets, enlazado al pedido o al viaje por su código, y filtra la bandeja por servicio.',
    explicacion: [
      'Un reclamo enlazado a un pedido o a un viaje deja todo junto: el ticket dice de qué pedido trata, y la ficha del pedido o del viaje lista sus reclamos al final. Cualquiera del equipo que abra la ficha ve lo que se reportó y cómo se respondió.',
      'Puedes abrir un reclamo desde dos lugares. En la ficha de un viaje, «Abrir un reclamo» ya trae el código puesto. En la bandeja de Tickets, «Abrir un reclamo» pide el código del pedido o del viaje: las letras del código (por ejemplo 407F2F) o el id entero.',
      'El reclamo usa como contacto al cliente de ese pedido o viaje. Abrirlo no envía ningún correo, y queda a tu cargo en la bandeja. Lo que escribes en «Qué pasó» queda como primer mensaje del ticket, y el cliente lo ve si le respondes.',
      'Si las letras que escribiste coinciden con más de un pedido o viaje, el panel te pide escribir más letras. Si no coincide ninguno, lo dice. Lo que escribes se guarda mientras lo haces, así que cerrar la ventana no lo pierde.',
      'En la bandeja de Tickets cada línea muestra el ícono del servicio (comida, tiendas, auto, moto, envíos) y puedes filtrar por servicio con la lista Servicio. El filtro se recuerda para tu cuenta. Las pestañas Abiertos, Respondidos, Cerrados, Todos, Míos y Sin asignar funcionan como siempre.',
    ],
    capturas: [
      foto(
        'tickets',
        'es',
        'La bandeja de Tickets con las pestañas, el filtro Servicio, el botón Abrir un reclamo, y tickets con el ícono de su servicio.',
        'La bandeja de Tickets con el filtro Servicio y «Abrir un reclamo».',
      ),
      foto(
        'viaje-detalle',
        'es',
        'La parte de abajo de la ficha de un viaje con la tarjeta Reclamos y tickets y su botón Abrir un reclamo.',
        'Desde la ficha de un viaje, «Abrir un reclamo» ya trae el código.',
      ),
    ],
    preguntas: [
      '¿Cómo abro un reclamo para un pedido o viaje en particular?',
      '¿Cómo veo todos los reclamos de los viajes en moto?',
      '¿Qué pasa si el código coincide con más de un pedido?',
    ],
    pasos: [
      'En la ficha de un viaje, haz clic en «Abrir un reclamo» en la tarjeta Reclamos y tickets. En la bandeja de Tickets, haz clic en «Abrir un reclamo» y escribe el código del pedido o del viaje.',
      'Escribe el asunto y, en «Qué pasó», el primer mensaje del ticket.',
      'Elige la prioridad: Urgente, Alta, Normal o Baja.',
      'Haz clic en «Abrir el reclamo». Queda a tu cargo.',
      'Si te pide más letras, escribe más del código. Si dice que no lo encontró, revisa el código en el buscador.',
      'Para revisar reclamos por servicio, abre Tickets y elige el servicio en la lista Servicio.',
      'Abre el ticket para saltar a su pedido o viaje; la ficha lista el reclamo al final.',
    ],
  },
  {
    id: 'time-zone-clock',
    titulo: 'Zona horaria y reloj de 12 o 24 horas',
    resumen:
      'En Configuración, elige cómo lees las horas: 12 o 24 horas, y la zona horaria de cada ciudad o una sola zona fija para todo.',
    explicacion: [
      'Divoox trabaja en muchas ciudades con zonas horarias distintas, así que cada hora del panel se puede mostrar como prefieras. Abre «Configuración» en el menú de la izquierda, en Sistema, y usa la tarjeta Horario.',
      'Formato de hora: Automático usa el reloj de 12 horas con a. m. y p. m. en Estados Unidos; también puedes elegir 12 horas o 24 horas. Zona horaria: Automática muestra cada hora en la zona de la ciudad del pedido o del viaje, para que un pedido de madrugada se lea como lo vivió la gente de allá. Fija muestra todo en la única zona que elijas.',
      'Cuando una hora no está en tu propia zona, dice cuál justo al lado (por ejemplo «GMT-4»), para que nunca tengas que adivinar. La línea debajo de las opciones muestra cómo se ven las horas ahora mismo, y la tarjeta Ciudades activas lista la hora que es en este momento en cada ciudad donde Divoox está encendido.',
      'El ajuste es tuyo: se guarda en tu cuenta y te sigue a cualquier computadora, y no cambia lo que ven tus compañeros.',
    ],
    capturas: [
      foto(
        'horario-formato',
        'es',
        'La tarjeta Horario en Configuración con las opciones de formato de hora Automático, 12 horas y 24 horas, las opciones de zona Automática y Fija, y la línea de vista previa.',
        'Opciones de formato y de zona horaria, con vista previa en vivo.',
      ),
      foto(
        'horario-ciudades',
        'es',
        'La tarjeta Ciudades activas, con la hora local de ahora y la zona horaria de cada ciudad.',
        'La hora que es ahora mismo en cada ciudad activa.',
      ),
    ],
    preguntas: [
      '¿Cómo cambio a un reloj de 24 horas?',
      '¿Cómo veo las horas en una sola zona horaria fija?',
      '¿Qué hora es ahora mismo en cada ciudad?',
    ],
    pasos: [
      'Abre «Configuración» en el menú de la izquierda, en Sistema.',
      'En Formato de hora, elige Automático, 12 horas o 24 horas.',
      'En Zona horaria, elige Automática (la ciudad de cada pedido o viaje) o Fija, y escoge la zona.',
      'Revisa la línea que dice cómo se ven las horas ahora mismo.',
      'Mira Ciudades activas para ver la hora actual en cada ciudad.',
      'Abre cualquier pedido o viaje: las horas siguen tu elección, y muestran la zona cuando difiere de la tuya.',
    ],
  },
  {
    id: 'add-team-members-permissions',
    titulo: 'Agregar personas al equipo y sus permisos',
    resumen:
      'Invita a una persona nueva al panel de operaciones con una plantilla de puesto, un alcance por ciudad y servicio y una fecha de vencimiento opcional, y mira todo lo que hizo y lo que vio.',
    explicacion: [
      'Cada persona que entra al panel de operaciones de Divoox tiene exactamente el acceso que necesita su trabajo, ni más ni menos. Abre «Equipo interno» en el menú de la izquierda. Tiene cuatro pestañas: Personas, Plantillas de puesto, Registro y Mis avisos. Personas lista a todos los que pueden entrar, con su estado (Activo, Suspendido o Invitado), sus plantillas, su alcance, su última entrada y cuándo vence su acceso. Las invitaciones pendientes salen arriba.',
      'El acceso se arma con tres cosas. Primero, las plantillas de puesto, que son conjuntos de permisos ya listos: Monitor (vigila los pedidos y viajes en curso, y no ve fotos ni datos personales), Soporte nivel 1 (tickets, chat de los pedidos y fotos de entrega), Soporte nivel 2 (lo de nivel 1, más cancelar, soltar repartidor, autorizar una ubicación y devolver hasta su tope, y puede ver teléfonos y correos completos), Verificador de identidad, Emergencias de viaje, Finanzas, Supervisor, Auditor (mira todo sin cambiar nada) y Total. A una persona le puedes dar varias plantillas y se suman. Segundo, el alcance: los países, las ciudades y los servicios donde trabaja; si lo dejas vacío, trabaja en todos. Tercero, una fecha de vencimiento opcional, después de la cual su acceso termina solo.',
      'Para agregar a alguien, haz clic en «Agregar empleado», escribe su correo de trabajo y su nombre completo, elige sus plantillas, su alcance y, si quieres, la fecha en que vence su acceso. Escribe el motivo, elige el idioma de la invitación y haz clic en «Mandar invitación». La persona recibe una invitación de un solo uso que vence en 7 días. La abre, confirma su nombre, crea su propia contraseña y entra. Tú nunca ves ni eliges su contraseña, y el enlace deja de servir en el momento en que se usa.',
      'Nadie da más de lo que tiene. Solo puedes repartir permisos, ciudades, servicios y topes que tu propio acceso ya incluye. No puedes cambiar tu propio acceso, ni editar o suspender a alguien con permisos que tú no tienes. El dueño de la cuenta siempre conserva el acceso total y no se puede suspender.',
      'Lo delicado está protegido. Las fotos salen borrosas hasta que haces clic en «Ver foto», y los teléfonos y correos salen parcialmente tapados hasta que haces clic en «Ver dato», y solo si tus plantillas lo permiten. Si no lo permiten, la pantalla dice «Tu acceso no incluye ver fotos de entrega». Cada vez que alguien ve una foto o un dato personal, el Registro anota quién, qué, de qué pedido o persona y cuándo. Nunca guarda la foto ni el dato, y se conserva 90 días. Puedes filtrar el Registro por lo que se vio, por persona y por fechas, y exportarlo como archivo CSV.',
      'Haz clic en el nombre de una persona para abrir su ficha. Muestra su acceso, sus permisos efectivos (cada uno dice de qué plantilla viene), lo que hizo, lo que vio y los cambios de su acceso. En el menú de tres puntos puedes Suspender, Reactivar o Quitar acceso; cada uno pide confirmación y un motivo, que queda en el registro con tu nombre. Suspender o quitar el acceso a alguien lo saca de todos sus aparatos al instante.',
    ],
    capturas: [
      foto(
        'equipo-lista',
        'es',
        'La pantalla Equipo interno con las pestañas Personas, Plantillas de puesto, Registro y Mis avisos, el botón Agregar empleado, las invitaciones pendientes y la lista de personas con su estado, plantilla, alcance y vencimiento.',
        'Equipo interno: las pestañas, «Agregar empleado» y la lista de personas.',
      ),
      foto(
        'equipo-agregar-plantillas',
        'es',
        'El formulario Agregar empleado con el correo de trabajo, el nombre completo y las plantillas de puesto Monitor, Soporte nivel 1, Soporte nivel 2, Verificador de identidad, Emergencias de viaje y Finanzas, con Soporte nivel 1 marcada.',
        'Agregar empleado: elige una o más plantillas de puesto.',
      ),
      foto(
        'equipo-agregar-alcance',
        'es',
        'La parte de abajo del formulario Agregar empleado con el alcance por países, ciudades y servicios, la fecha de vencimiento opcional, el motivo, el idioma de la invitación y el botón Mandar invitación.',
        'Alcance por ciudad y servicio, vencimiento opcional y «Mandar invitación».',
      ),
      foto(
        'equipo-plantillas',
        'es',
        'La pestaña Plantillas de puesto con las nueve plantillas de fábrica: Monitor, Soporte nivel 1, Soporte nivel 2, Verificador de identidad, Emergencias de viaje, Finanzas, Supervisor, Auditor y Total, cada una con su descripción y sus permisos.',
        'Las nueve plantillas de puesto y lo que puede hacer cada una.',
      ),
      foto(
        'equipo-aceptar',
        'es',
        'La página Únete al equipo de Divoox: quién te invitó y cuándo vence la invitación, tu puesto, tu correo y tu nombre, y las dos casillas de contraseña con el botón del ojito.',
        'Lo que ve la persona nueva cuando abre su invitación de un solo uso.',
      ),
      foto(
        'equipo-ficha-acceso',
        'es',
        'La ficha de una persona del equipo con sus plantillas, alcance, vencimiento y última entrada, y la lista de permisos efectivos, cada uno con la plantilla de la que viene.',
        'La ficha de una persona: su acceso y sus permisos efectivos.',
      ),
      foto(
        'equipo-ficha-vio',
        'es',
        'Las tarjetas Lo que vio y Cambios de su acceso de la ficha de una persona: todavía nada visto, y la invitación con la que entró al equipo.',
        'Lo que vio y los cambios de su acceso.',
      ),
      foto(
        'equipo-foto',
        'es',
        'Una página de caso donde la foto de entrega se reemplaza por un recuadro gris que dice Tu acceso no incluye ver fotos de entrega, con la nota de que cada vista queda registrada y la foto se guarda 30 días.',
        'Sin el permiso, la foto no se abre.',
      ),
      foto(
        'equipo-registro',
        'es',
        'La pestaña Registro con los filtros Qué mirar, Persona, Desde y Hasta, el botón Exportar CSV, y dos filas con un teléfono completo y una foto de entrega que se vieron.',
        'El Registro: quién vio qué, y cuándo.',
      ),
    ],
    preguntas: [
      '¿Cómo agrego a una persona nueva al equipo?',
      '¿Qué plantilla de puesto le doy a una persona nueva?',
      '¿Puedo limitar a alguien a una ciudad o a un servicio?',
      '¿Cómo le doy acceso a alguien por unos pocos días?',
      '¿Cómo veo quién vio una foto o un teléfono?',
      '¿Cómo suspendo a alguien o le quito el acceso?',
    ],
    pasos: [
      'Abre «Equipo interno» en el menú de la izquierda y haz clic en «Agregar empleado».',
      'Escribe el correo de trabajo y el nombre completo.',
      'Elige una o más plantillas de puesto. Mira la pestaña Plantillas de puesto si no estás seguro de lo que hace cada una.',
      'Elige el alcance: países, ciudades y servicios. Deja todo sin marcar para que trabaje en todos.',
      'Si quieres, pon una fecha de vencimiento, escribe el motivo y elige el idioma de la invitación.',
      'Haz clic en «Mandar invitación». Es un enlace de un solo uso que vence en 7 días; la invitación pendiente sale en la lista.',
      'La persona nueva abre el enlace, crea su contraseña y entra con el acceso que le diste.',
      'Para revisar a alguien, haz clic en su nombre: su acceso, lo que hizo, lo que vio y los cambios de su acceso están en su ficha.',
      'Para pausar a alguien, usa el menú de tres puntos: Suspender (después puedes Reactivar) o Quitar acceso. Escribe el motivo y confirma.',
      'Para auditar quién vio fotos o datos personales, abre la pestaña Registro, elige «Lo que se vio», filtra por persona o fechas y exporta el CSV si hace falta.',
    ],
    nota: 'Si no encuentras el botón para agregar o editar a alguien, tus plantillas no incluyen manejar el equipo. Pídeselo a un Supervisor o al dueño de la cuenta.',
  },
  {
    id: 'resolve-expired-card-authorization',
    titulo: 'Resolver una autorización de tarjeta vencida',
    resumen:
      'Cuando la autorización de la tarjeta vence antes de la entrega, el cobro queda en revisión. Desde la ficha del pedido ves el estado real del pago y lo cierras sin cobro, con una nota.',
    explicacion: [
      'Divoox retiene el monto en la tarjeta del cliente cuando pide y lo cobra cuando el pedido se entrega, como las grandes apps de reparto. Los bancos guardan esa retención por un tiempo limitado: normalmente 7 días en un pago que hizo el cliente, y 4 días y 18 horas en algunos pagos con Visa que inicia Divoox. Si un pedido se entrega después, la retención ya no está y el cobro no se puede completar. La entrega queda «en revisión» y el control de salud del dinero se pone en rojo hasta que alguien la resuelve.',
      'Divoox avisa antes de que pase. Cuando un pedido abierto lleva 96 horas con la tarjeta retenida, el equipo que recibe los avisos de dinero recibe un solo correo, y la línea de tiempo del pedido muestra «Aviso: la autorización de la tarjeta está por vencer». Entrégalo o cancélalo antes de que se acabe la retención. Si el correo no sale, Divoox lo vuelve a intentar en la revisión de la hora siguiente.',
      'Si ya venció, abre la ficha del pedido. Arriba de las acciones de soporte aparece una tarjeta titulada «El cobro de esta entrega quedó en revisión». Haz clic en «Resolver autorización vencida»: el panel consulta en ese momento el estado real del pago y muestra el monto de la entrega, lo que se autorizó, hasta cuándo había que cobrarlo, cuándo se soltó, la tarjeta guardada (solo la marca y los últimos cuatro números) y si el cliente dio permiso para cobros futuros cuando pagó.',
      'Hoy la salida es «Cerrar sin cobro». Termina la revisión sin cobrarle al cliente: Divoox asume el monto, y el restaurante y el repartidor conservan lo suyo. Siempre pide una nota que explique el motivo. En «Volver a cobrar», la tarjeta dice que está apagado: cobrar la tarjeta guardada todavía no está disponible. Si el cliente debe pagar, habla con él antes de cerrarlo.',
      'La decisión queda en la línea de tiempo del pedido con el nombre de quien la tomó y la nota. Por encima del límite del control dual, espera en «Para aprobar» hasta que otra persona del equipo la firme. Solo ven el botón las personas cuyo puesto incluye «Resolver autorizaciones de tarjeta vencidas» (Finanzas, Supervisor o Total), y solo en los pedidos de su zona de trabajo. Lo que Divoox asumió así aparece en Dinero, dentro de «Cobros en revisión», por mes y moneda.',
    ],
    capturas: [
      foto(
        'autorizacion-estado',
        'es',
        'La tarjeta «El cobro de esta entrega quedó en revisión» en la ficha de un pedido de Miami: monto de la entrega $34.60, pago vencido, la Visa guardada terminada en 4242, Volver a cobrar marcado como apagado, y Cerrar sin cobro con su casilla de nota.',
        'El estado real del pago y la salida que hay hoy.',
      ),
      foto(
        'autorizacion-sin-cobro',
        'es',
        'Cerrar sin cobro con su nota obligatoria escrita, listo para confirmar.',
        'Ciérralo sin cobro y explica el motivo en la nota.',
      ),
      foto(
        'autorizacion-linea',
        'es',
        'La línea de tiempo de un pedido de Miami: pedido creado, pagado, el aviso de que la autorización estaba por vencer, entregado y «Soporte lo cerró sin cobro» con el nombre de quien lo hizo.',
        'La línea de tiempo guarda el aviso y quién lo resolvió.',
      ),
    ],
    preguntas: [
      '¿Qué hago con una entrega en revisión porque venció la autorización de la tarjeta?',
      '¿Cuánto dura la autorización de una tarjeta?',
      '¿Puedo volver a cobrarle al cliente sin preguntarle?',
      '¿Por qué está apagado Volver a cobrar?',
      '¿Quién pone el dinero si cerramos un pedido sin cobro?',
    ],
    pasos: [
      'Abre el pedido desde el correo de aviso, desde Pedidos en curso o desde el buscador.',
      'Busca la tarjeta «El cobro de esta entrega quedó en revisión» y haz clic en «Resolver autorización vencida».',
      'Lee el estado: si dice que la autorización sigue vigente o que ya está cobrado, no venció; sigue lo que indica la tarjeta.',
      'Si el cliente debe pagar, habla primero con él. Volver a cobrar está apagado por ahora.',
      'Escribe una nota con el motivo y haz clic en «Cerrar sin cobro».',
      'Si el panel dice que la decisión espera aprobación, otra persona con segunda firma la aprueba en «Para aprobar».',
      'Revisa la línea de tiempo: la decisión aparece con tu nombre y la nota, y la entrega ya no está en revisión.',
    ],
    nota: 'Mejor prevenir: cuando llegue el aviso, entrega o cancela el pedido antes de que se acabe la retención de la tarjeta.',
  },
  {
    id: 'flagged-content',
    titulo: 'Revisar los reportes de mensajes y reseñas',
    resumen:
      'La bandeja «Reportes» junta lo que alguien reportó y lo que marcó el filtro de palabras. El equipo de soporte lo revisa en menos de 24 horas y decide qué hacer.',
    explicacion: [
      'Cada tarjeta muestra el texto reportado, quién lo escribió, quién lo reportó (o si lo marcó el filtro), el motivo, la nota y cuántas veces se reportó.',
      'Las acciones: «Ocultar» (deja de verse; no se borra), «Volver a publicar», «Avisar a quien lo escribió» (le llega un recordatorio de las normas, sin decir quién reportó) y «Descartar». Suspender la cuenta vive dentro de los tres puntos y pide confirmación; solo lo ve quien tiene el permiso de suspender cuentas.',
      'Cada persona del equipo ve los reportes de su ciudad y de sus servicios. Los del chat de un paquete de Flex (entre quien recibe el paquete y su conductor) dicen «Chat del paquete (Flex)» y los ve solo quien tiene el alcance de todo el país.',
      'Los de Camiones dicen «Chat de Camiones» (un mensaje entre quien publicó una carga y un conductor que le contestó) o «Aviso de un camión» (la nota y la foto que publicó el conductor). También los ve solo quien tiene el alcance de todo el país. Al ocultar un mensaje, deja de verse en ese chat; al ocultar un aviso, el camión sigue saliendo, sin su nota ni su foto, aunque el conductor las cambie, hasta que toques «Volver a publicar».',
    ],
    capturas: [
      fotoModeracion(
        'computadora-bandeja',
        'es',
        'La bandeja Reportes con una reseña reportada como spam y un mensaje del chat reportado como acoso, cada uno con Ocultar, Avisar a quien lo escribió y Descartar.',
        'La bandeja «Reportes», con su texto, el motivo y las acciones.',
      ),
    ],
    preguntas: ['¿Qué hago con un mensaje o una reseña reportada?'],
    pasos: [
      'Abre «Reportes» en el menú de Operación y lee el texto, el motivo y la nota.',
      'Elige la acción. Todos los reportes sobre ese mismo contenido se cierran juntos.',
    ],
  },
];

// ───────────────────────── Perfil de la tienda y Conectar QRBott (C-PERFIL-TIENDA, C-QRBOTT-SYNC, 29 nov 2026) ─────────────────────────

const capPerfil = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({ archivo: `perfil-${nombre}-${idioma}.webp`, alt, pie });

const perfilTienda: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'store-profile-qrbott',
    titulo: 'Perfil de la tienda y Conectar QRBott',
    resumen:
      'En Verificaciones → Divoox Merchant, cada negocio abre su perfil de tienda: cabecera, seis contadores y las pestañas Resumen, Productos, Pedidos, Documentos y Conexiones. En Conexiones se conecta su QRBott con una llave que se muestra una sola vez.',
    explicacion: [
      'Arriba ves el logo o las iniciales, el nombre, el tipo de negocio, la ciudad y las insignias: si la tienda está aprobada, cómo va su verificación y si está abierta. Debajo, seis números: productos, disponibles, agotados, sin foto, pedidos de hoy y pedidos de los últimos treinta días.',
      'Productos muestra el catálogo con buscador, categorías y filtro por estado. Cada fila trae la foto, el precio en dólares (y en bolívares en Venezuela, con la tasa del día), la existencia y si está disponible. Los productos que llegaron de QRBott dicen «De QRBott». Si una foto no carga, se ven las iniciales del producto.',
      'Conexiones sirve para las tiendas que ya usan QRBott en su caja. «Conectar QRBott» crea la llave: se muestra completa UNA sola vez, se copia y se le pasa al dueño para que la pegue en su QRBott. Divoox solo guarda su huella. Si la tienda todavía no existía, se crea «por aprobar» con el tipo que elijas.',
      'Con la conexión activa, los productos, precios y existencias de QRBott llegan solos a Divoox, y los pedidos de Divoox le entran a su QRBott. La tarjeta dice la última sincronización y cuántos productos llegaron. «Crear una llave nueva» anula la anterior al momento; «Desconectar» corta la conexión.',
    ],
    capturas: [
      capPerfil(
        'resumen',
        'es',
        'El perfil de la tienda de prueba Mercado Demo: cabecera con insignias, seis contadores y la pestaña Resumen con los datos del negocio.',
        'La cabecera y los contadores se ven en todas las pestañas.',
      ),
      capPerfil(
        'productos',
        'es',
        'La pestaña Productos: buscador, filtro de estado, categorías y la tabla con foto, producto, categoría, precio, existencia y estado; dos productos dicen De QRBott.',
        'Busca, filtra por categoría o por estado y revisa cada producto.',
      ),
      capPerfil(
        'pedidos',
        'es',
        'La pestaña Pedidos de la tienda de prueba.',
        'Los pedidos de la tienda, con su estado.',
      ),
      capPerfil(
        'documentos',
        'es',
        'La pestaña Documentos con los papeles del negocio y su estado.',
        'Los papeles del negocio y su revisión.',
      ),
      capPerfil(
        'conexiones',
        'es',
        'La pestaña Conexiones: la tarjeta QRBott Conectada, con la última sincronización, el comienzo de la llave y los botones Crear una llave nueva y Desconectar.',
        'La conexión con QRBott y su última sincronización.',
      ),
    ],
    preguntas: [
      '¿Dónde veo los productos de una tienda?',
      '¿Cómo conecto el QRBott de una tienda?',
      '¿Qué hago si el dueño perdió la llave de QRBott?',
    ],
    pasos: [
      'Abre Verificaciones y elige la pestaña «Divoox Merchant».',
      'Toca el negocio: se abre su perfil de tienda.',
      'Para ver el catálogo, entra en «Productos».',
      'Para conectar su QRBott, entra en «Conexiones» y toca «Conectar QRBott» (si no tiene tienda, elige su tipo).',
      'Copia la llave en ese momento y pásasela al dueño por un canal privado.',
      'Cuando el dueño la pegue en su QRBott, la tarjeta pasa a «Conectada» y muestra la primera sincronización.',
    ],
    nota: 'La llave no se puede volver a ver. Si se pierde, «Crear una llave nueva» la reemplaza y la vieja deja de servir al momento.',
  },
  en: {
    id: 'store-profile-qrbott',
    titulo: 'Store profile and Connect QRBott',
    resumen:
      'In Verifications → Divoox Merchant, each business opens its store profile: header, six counters and the Overview, Products, Orders, Documents and Connections tabs. Connections links its QRBott with a key that is shown only once.',
    explicacion: [
      'At the top you see the logo or initials, the name, the business type, the city and the badges: whether the store is approved, how its verification is going and whether it is open. Below, six numbers: products, available, out of stock, without a photo, orders today and orders in the last thirty days.',
      'Products shows the catalog with search, categories and a status filter. Each row has the photo, the price in dollars (and in bolivars in Venezuela, at the day’s rate), the stock and whether it is available. Products that came from QRBott say “From QRBott”. If a photo doesn’t load, the product’s initials show instead.',
      'Connections is for stores that already use QRBott at their register. “Connect QRBott” creates the key: it is shown in full ONLY once; copy it and give it to the owner to paste into their QRBott. Divoox only keeps its fingerprint. If the store didn’t exist yet, it is created “pending approval” with the type you choose.',
      'Once connected, QRBott’s products, prices and stock reach Divoox on their own, and Divoox orders go into their QRBott. The card shows the last sync and how many products arrived. “Create a new key” cancels the previous one right away; “Disconnect” ends the connection.',
    ],
    capturas: [
      capPerfil(
        'resumen',
        'en',
        'The profile of the test store Mercado Demo: header with badges, six counters and the Overview tab with the business details.',
        'The header and counters show on every tab.',
      ),
      capPerfil(
        'productos',
        'en',
        'The Products tab: search, status filter, categories and the table with photo, product, category, price, stock and status; two products say From QRBott.',
        'Search, filter by category or status and check each product.',
      ),
      capPerfil(
        'pedidos',
        'en',
        'The Orders tab of the test store.',
        'The store’s orders, with their status.',
      ),
      capPerfil(
        'documentos',
        'en',
        'The Documents tab with the business documents and their status.',
        'The business documents and their review.',
      ),
      capPerfil(
        'conexiones',
        'en',
        'The Connections tab: the QRBott card marked Connected, with the last sync, the start of the key and the Create a new key and Disconnect buttons.',
        'The QRBott connection and its last sync.',
      ),
    ],
    preguntas: [
      'Where do I see a store’s products?',
      'How do I connect a store’s QRBott?',
      'What do I do if the owner lost the QRBott key?',
    ],
    pasos: [
      'Open Verifications and choose the “Divoox Merchant” tab.',
      'Tap the business: its store profile opens.',
      'To see the catalog, go to “Products”.',
      'To connect their QRBott, go to “Connections” and tap “Connect QRBott” (if it has no store yet, choose its type).',
      'Copy the key right then and give it to the owner through a private channel.',
      'When the owner pastes it into their QRBott, the card changes to “Connected” and shows the first sync.',
    ],
    nota: 'The key can’t be shown again. If it’s lost, “Create a new key” replaces it and the old one stops working right away.',
  },
};

// ───────────────────────── Cambiar la ciudad de un conductor (C-CAMBIAR-CIUDAD-ADMIN, 18 nov 2026) ─────────────────────────

const capCiudad = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({ archivo: `ciudad-${nombre}-${idioma}.webp`, alt, pie });

const cambiarCiudad: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'change-driver-city',
    titulo: 'Cambiar la ciudad de un conductor',
    resumen:
      'Desde la ficha del conductor, en sus tres puntos, «Cambiar ciudad» lo pasa a otra ciudad activa con un motivo. Si cambia de país, se confirma aparte. Todo queda en el registro.',
    explicacion: [
      'Úsalo cuando un conductor quedó en la ciudad equivocada (por ejemplo, se registró sin ubicación y quedó en Miami) o se mudó. Divoox lo cambia en todos los lugares a la vez y de una sola vez (si algo falla, no cambia nada): su cuenta, su ficha de conductor y su código, que pasa al de la ciudad nueva (por ejemplo, de US-MIA-000015 a VE-ELV-000003). El código viejo queda en el registro y se sigue encontrando en el buscador; en la ficha aparece como «Antes: …».',
      'Desde el 21 nov 2026 un conductor ya no queda en Miami por registrarse sin ubicación: sin ciudad real no recibe código, y lo recibe (con su plazo de papeles, si su país lo tiene) en cuanto se sabe su ciudad, por su invitación, por la que elige o por su ubicación al abrir Driver o conectarse. Un código que quedó con el país equivocado se corrige solo. En la ficha, «En línea» solo sale si de verdad puede recibir viajes; conectado sin nada aprobado ni plazo abierto dice «Conectado, todavía no recibe viajes». Su celular se muestra siempre con el código de su país.',
      'No se puede con el conductor conectado ni con un viaje o una entrega en curso: el panel lo dice y no cambia nada. Pídele que se desconecte o espera a que termine.',
      'Si la ciudad nueva es de otro país, el panel lo dice y pide marcar «Confirmo el cambio de país»: su moneda, su forma de cobro y los papeles que se le piden pasan a ser los del país nuevo. No se permite mientras le quede dinero del país viejo (saldo, cuenta de cobro, regalos por cobrar, recargas o retiros pendientes) ni si tiene papeles, vehículo o servicios del país viejo, que no valen en el nuevo: el equipo los revisa primero. Es lo más seguro para el conductor y para Divoox.',
      'Después del cambio, la app ya no le mueve la ciudad por su ubicación: la eligió el equipo. Solo ven la opción las personas con permiso sobre conductores, y solo hacia ciudades de su zona de trabajo.',
    ],
    capturas: [
      capCiudad(
        'formulario',
        'es',
        'La ficha de un conductor con el formulario Cambiar ciudad abierto: Ciudad nueva El Vigía (VE), el motivo escrito y los botones Cambiar ciudad y Cancelar.',
        'Elige la ciudad, escribe el motivo y confirma.',
      ),
      capCiudad(
        'confirmar',
        'es',
        'El paso de confirmación de Cambiar ciudad: «Vas a pasar a este conductor a El Vigía», el aviso del cambio de país de US a VE y la casilla Confirmo el cambio de país marcada.',
        'Revisa el cambio y, si es de país, márcalo.',
      ),
      capCiudad(
        'listo',
        'es',
        'La ficha del conductor después del cambio: su código nuevo VE-ELV, el aviso «Listo. Su código nuevo es…» y la línea Desconectado · El Vigía.',
        'El cambio se ve al momento, con su código nuevo.',
      ),
    ],
    preguntas: [
      '¿Cómo paso a un conductor a otra ciudad?',
      '¿Por qué un conductor de El Vigía aparece en Miami?',
      '¿Qué pasa con su código y su saldo si cambia de país?',
    ],
    pasos: [
      'Busca al conductor en el buscador o en Repartidores y abre su ficha.',
      'Comprueba que esté desconectado y sin trabajo en curso.',
      'Abre los tres puntos junto a su nombre y elige «Cambiar ciudad».',
      'Elige la ciudad nueva, escribe el motivo (quién lo autorizó) y toca «Revisar el cambio».',
      'Lee la confirmación. Si es otro país, marca «Confirmo el cambio de país». Toca «Sí, cambiar la ciudad» (o «Volver» si no quieres cambiar nada).',
      'Revisa la ficha: la ciudad y el código nuevos ya se ven.',
    ],
    nota: 'Un cambio de país es una decisión de la empresa: escribe en el motivo quién lo autorizó.',
  },
  en: {
    id: 'change-driver-city',
    titulo: 'Change a driver’s city',
    resumen:
      'From the driver’s page, in the three-dot menu, “Change city” moves them to another active city with a reason. A country change needs a second confirmation. Everything is logged.',
    explicacion: [
      'Use it when a driver ended up in the wrong city (for example, they signed up without a location and landed in Miami) or moved. Divoox changes it everywhere in a single step (if anything fails, nothing changes): their account, their driver record and their code, which becomes the new city’s (for example, from US-MIA-000015 to VE-ELV-000003). The old code stays in the log and can still be found in search; the driver’s page shows it as “Formerly: …”.',
      'Since Nov 21, 2026 a driver no longer lands in Miami for signing up without a location: with no real city they get no code, and they get it (with their document deadline, if their country has one) as soon as their city is known, from their invitation, the city they pick or their location when they open Driver or go online. A code left with the wrong country is fixed automatically. On the driver’s page, “Online” only shows when they can actually get trips; connected with nothing approved and no open deadline it says “Connected, can’t get trips yet”. Their phone always shows with their country code.',
      'It can’t be done while the driver is online or has a ride or delivery in progress: the dashboard says so and nothing changes. Ask them to go offline or wait until they finish.',
      'If the new city is in another country, the dashboard says so and asks you to check “I confirm the country change”: their currency, payout method and required documents become the new country’s. It isn’t allowed while they still have money from the old country (balance, payout account, gifts to collect, pending top-ups or withdrawals) or documents, a vehicle or services from the old country, which aren’t valid in the new one: the team reviews them first. That’s the safest for the driver and for Divoox.',
      'After the change, the app no longer moves their city by location: the team chose it. Only people with permission over drivers see the option, and only for cities in their work area.',
    ],
    capturas: [
      capCiudad(
        'formulario',
        'en',
        'A driver’s page with the Change city form open: New city El Vigía (VE), the reason filled in, and the Change city and Cancel buttons.',
        'Choose the city, write the reason and confirm.',
      ),
      capCiudad(
        'confirmar',
        'en',
        'The Change city confirmation step: “You’re about to move this driver to El Vigía,” the US to VE country change notice and the I confirm the country change box checked.',
        'Review the change and, if it’s a country change, check it.',
      ),
      capCiudad(
        'listo',
        'en',
        'The driver’s page after the change: their new VE-ELV code, the “Done. Their new code is…” notice and the Offline · El Vigía line.',
        'The change shows right away, with their new code.',
      ),
    ],
    preguntas: [
      'How do I move a driver to another city?',
      'Why does a driver from El Vigía show up in Miami?',
      'What happens to their code and balance if they change country?',
    ],
    pasos: [
      'Find the driver with the search bar or in Drivers and open their page.',
      'Check they’re offline with no job in progress.',
      'Open the three dots next to their name and choose “Change city.”',
      'Choose the new city, write the reason (who approved it) and tap “Review the change.”',
      'Read the confirmation. If it’s another country, check “I confirm the country change.” Tap “Yes, change the city” (or “Back” to change nothing).',
      'Check the page: the new city and code show right away.',
    ],
    nota: 'A country change is a company decision: write in the reason who approved it.',
  },
};

// ───────────────────────── Regalos Divoox (C-CUPON-DIVOOX, 17 nov 2026) ─────────────────────────

// ───────────────────────── Fotos de perfil nuevas (C-CAMBIAR-FOTO-PERFIL, 10 dic 2026) ─────────

const fotoPerfil: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'driver-profile-photo',
    titulo: 'Revisar la foto de perfil nueva de un conductor',
    resumen:
      'Un conductor aprobado puede pedir cambiar su foto. En Verificaciones ves la de hoy y la nueva lado a lado y la apruebas o la rechazas con un motivo.',
    explicacion: [
      'La foto nueva se toma con la cámara desde Driver y queda esperando. Mientras tanto no cambia nada: se sigue viendo la de hoy, su verificación sigue aprobada y trabaja igual. Solo puede haber una esperando por conductor.',
      'Aprueba solo si es claramente la misma persona de la foto de hoy y la nueva se ve bien: de frente, con luz, con camisa, sin gorra ni lentes oscuros. Si dudas de que sea la misma persona, recházala y, si hace falta, abre su ficha y compárala con su documento.',
      'Al aprobar, la nueva pasa a ser su foto de perfil (la que ven clientes y pasajeros). Al rechazar se queda la de hoy y el conductor recibe tu motivo: escríbelo claro y con respeto. La foto anterior nunca se borra al aprobar: queda como evidencia, y cada decisión queda en el registro con tu nombre.',
    ],
    capturas: [
      {
        archivo: 'foto-perfil-revisar-es.webp',
        alt: 'Verificaciones con el bloque Fotos de perfil nuevas: la foto de hoy y la foto nueva del conductor lado a lado, con los botones Aprobar y Rechazar.',
        pie: 'Compara las dos y decide.',
      },
    ],
    preguntas: [
      '¿Cómo apruebo la foto de perfil nueva de un conductor?',
      '¿Qué pasa con su foto anterior?',
    ],
    pasos: [
      'Abre Verificaciones. Si hay fotos nuevas, salen arriba de la lista (la campana también avisa).',
      'Toca cada foto para verla en grande y comprueba que sea la misma persona.',
      'Toca «Aprobar», o «Rechazar», elige o escribe el motivo y toca «Confirmar rechazo».',
    ],
  },
  en: {
    id: 'driver-profile-photo',
    titulo: 'Review a driver’s new profile photo',
    resumen:
      'An approved driver can ask to change their photo. In Verifications you see the current and the new one side by side and approve it or reject it with a reason.',
    explicacion: [
      'The new photo is taken with the camera in Driver and waits for review. Meanwhile nothing changes: the current one is still shown, their verification stays approved and they keep working. Only one can be waiting per driver.',
      'Approve only if it’s clearly the same person as in the current photo and the new one looks right: facing the camera, good light, wearing a shirt, no cap or sunglasses. If you doubt it’s the same person, reject it and, if needed, open their page and compare with their ID.',
      'When you approve, the new one becomes their profile photo (the one customers and riders see). When you reject, the current one stays and the driver receives your reason: write it clearly and respectfully. The previous photo isn’t deleted on approval: it’s kept as evidence, and every decision is logged with your name.',
    ],
    capturas: [
      {
        archivo: 'foto-perfil-revisar-en.webp',
        alt: 'Verifications with the New profile photos block: the driver’s current photo and new photo side by side, with the Approve and Reject buttons.',
        pie: 'Compare both and decide.',
      },
    ],
    preguntas: [
      'How do I approve a driver’s new profile photo?',
      'What happens to their previous photo?',
    ],
    pasos: [
      'Open Verifications. If there are new photos, they show above the list (the bell also tells you).',
      'Tap each photo to see it large and check it’s the same person.',
      'Tap “Approve,” or “Reject,” pick or write the reason and tap “Confirm rejection.”',
    ],
  },
};

const capRegalo = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({
  archivo: `regalos-divoox-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const regalosDivoox: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'create-divoox-gift-code',
    titulo: 'Crear un regalo de Divoox (cupón con presupuesto)',
    resumen:
      'Cómo crear un cupón que paga Divoox, encenderlo, ver en vivo cuánto se gastó y cuánto queda, y pagarle al conductor lo acreditado.',
    explicacion: [
      'Un regalo de Divoox lo paga Divoox, no el conductor. El cliente paga en mano solo la diferencia y lo que cubre el regalo se le acredita al conductor en sus ganancias al terminar.',
      'Cada cupón tiene un presupuesto total en dólares. Lo apartado en viajes en curso más lo ya cobrado nunca lo pasa: lo comprueba el servidor en el mismo paso que aparta cada uso. Al agotarse, el cupón se apaga solo; si un viaje se cancela, el dinero vuelve al presupuesto y el cupón se enciende otra vez.',
      'Los topes fijos de Divoox están en el código y el panel no los puede pasar: hasta 20 dólares por uso, 500 por cupón y 1 000 sumando todos los cupones vigentes, y como máximo 20 viajes con regalo por conductor al día.',
      'Antifraude: un uso por cuenta, por número de celular y por teléfono. El conductor no puede tomar un viaje con regalo pedido desde su propia cuenta o teléfono. Las alertas (intentos frenados, tope diario, el mismo cliente con el mismo conductor una y otra vez) salen al final de la pantalla.',
      'Un cupón de bienvenida no lleva código: se aplica solo en la primera operación de cada persona en esas ciudades. Uno con código lo agrega el cliente en la app («¿Tienes un código de regalo?») o en la casilla de cupón del carrito.',
      'Regalos en revisión: el regalo de un viaje solo se acredita si el viaje fue real. El servidor mide el recorrido con las ubicaciones del conductor mientras el viaje está en curso y, al terminar, compara. Pasa a revisión si recorrió menos de la mitad de la distancia cotizada, si duró menos del 40 % del tiempo cotizado (o menos de 2 minutos), si casi no se movió (menos de 200 metros), si terminó a más de 300 metros del destino, si no tenía una ubicación de los últimos 2 minutos, o si el teléfono del pasajero estuvo a más de 300 metros del conductor en la mayoría de las lecturas. Estos números están en el código y el panel no los cambia. No se le dicen al conductor.',
      'Un regalo en revisión no se pierde ni se paga: el viaje se terminó, el pasajero pagó solo su parte, el dinero sigue apartado en el presupuesto del cupón y el conductor ve «Divoox está revisando este regalo» en sus Ganancias (no lo puede cobrar con el Gerente de Zona ni pasar a su saldo). Arriba de la pantalla, en «Regalos en revisión», sale cada uno con el motivo y lo medido. «Aprobar y acreditar» lo manda a sus ganancias; «Rechazar» pide una nota y devuelve el dinero al presupuesto; si además marcas «Si rechazo, esta cuenta no vuelve a usar este cupón», esa cuenta, ese número y ese teléfono quedan fuera de ese cupón (no la marques si el pasajero no tuvo culpa). Revísalos pronto: uno que lleve más de 7 días sin revisar pone la salud del sistema en rojo. El conductor recibe un aviso con el resultado y todo queda en la auditoría con tu nombre.',
      'Antes de rechazar, mira la ficha del viaje y, si hace falta, llama al pasajero: un GPS malo puede mandar a revisión un viaje honesto.',
      'Cobros de viajes en revisión: son viajes en los que el pasajero avisó que no iba en el vehículo, o que empezaron lejos de la recogida y casi no tuvieron recorrido o tiempo. Si el pasajero solo no contestó y el viaje fue normal, se cobra solo y no sale aquí. Tu decisión mueve todo el dinero del viaje a la vez, y cada tarjeta dice cómo se pagó y qué pasa si apruebas o si rechazas. Aprobar: se cobra la tarjeta, el conductor recibe el Saldo Divoox y el regalo, y se cobra la comisión. Rechazar: la tarjeta no se cobra (o se devuelve), el Saldo Divoox vuelve al pasajero, el regalo vuelve al presupuesto, lo que el conductor ya había recibido sale de sus ganancias y la comisión vuelve a su saldo. Lo pagado en efectivo o directo al conductor no lo mueve Divoox. Mientras espera, ese viaje no sale en las revisiones de saldo ni de regalos. La campana te avisa y el menú muestra cuántos hay. Los que más esperan salen primero, y con tarjeta ves cuántos días le quedan a la autorización del banco (unos siete en total). Si ya venció, aprobar te lo dice: recházalo para cerrar el viaje y, si el viaje sí se hizo, abre un caso.',
      'Alertas nuevas al final de la pantalla: viaje con regalo terminado sin moverse, demasiado corto, lejos del destino o sin ubicación, pasajero lejos del conductor, y tres o más regalos del mismo conductor en una semana con pasajeros que crearon su cuenta el mismo día (esta última es solo aviso: el día que abre una ciudad es normal).',
      'Todo cupón nace APAGADO. Revísalo y enciéndelo cuando el equipo de la ciudad esté listo.',
      'Arriba de la pantalla, en «Dinero de regalos», ves cuánto tienen los conductores sin pasar a su saldo, cuánto ya pasaron, lo pagado por pago móvil, lo que está en revisión y el regalo que los clientes todavía no usan. Lo acreditado a cada conductor sale en la tabla de justo debajo, primero los que tienen dinero sin pasar. Pásaselo por pago móvil y regístralo con la referencia del banco (sale de sus ganancias, una vez por referencia y nunca más de lo acreditado), o el conductor lo pasa a su saldo con un toque desde su app.',
    ],
    capturas: [
      capRegalo(
        'super-crear',
        'es',
        'Formulario «Crear un cupón» con código, nombres, qué regala, monto, servicios, ciudades, vencimiento, presupuesto y tope diario.',
        'El formulario para crear un cupón. Nace apagado.',
      ),
      capRegalo(
        'super-cupon',
        'es',
        'Tarjeta del cupón VIGIA encendido con presupuesto, gastado, en viajes en curso y lo que queda, y su barra verde.',
        'El presupuesto en vivo: gastado, apartado y lo que queda.',
      ),
      capRegalo(
        'super-conductores',
        'es',
        'Tabla de lo acreditado a cada conductor, lo pagado por pago móvil y lo que se le puede pagar.',
        'Lo acreditado a cada conductor y el registro del pago móvil.',
      ),
      capRegalo(
        'super-revision',
        'es',
        'Tarjeta de un regalo en revisión con el motivo «Viaje con regalo terminado sin moverse», lo medido, la casilla de la nota y los botones «Aprobar y acreditar» y «Rechazar».',
        'Un regalo en revisión: el motivo, lo medido y los dos botones.',
      ),
    ],
    preguntas: [
      '¿Cómo creo el cupón de 100 dólares para El Vigía y Tucaní?',
      '¿Qué pasa cuando se acaba el presupuesto?',
      '¿Cómo le pago al conductor lo que cubrió el regalo?',
      '¿Qué hago con un regalo en revisión?',
      '¿Por qué un regalo no entró a las ganancias del conductor?',
    ],
    pasos: [
      'Abre «Regalos Divoox» en el menú de Dinero.',
      'En «Crear un cupón» escribe el código (por ejemplo VIGIA), los nombres en español y en inglés, «Un monto por uso» y el monto (por ejemplo 1).',
      'Marca los servicios (Moto, Envíos, Comida) y las ciudades (El Vigía y Tucaní).',
      'Escribe el presupuesto total (por ejemplo 100) y el tope diario por conductor. Toca «Crear apagado».',
      'Revisa la tarjeta del cupón y toca «Encender» cuando todo esté listo.',
      'Mira el gasto en vivo en la tarjeta y las alertas al final de la pantalla.',
      'Si hay «Regalos en revisión», lee el motivo, comprueba el viaje y toca «Aprobar y acreditar», o escribe la nota y toca «Rechazar».',
    ],
  },
  en: {
    id: 'create-divoox-gift-code',
    titulo: 'Create a Divoox gift (promo code with a budget)',
    resumen:
      'How to create a code paid by Divoox, turn it on, see live how much was spent and how much is left, and pay drivers what was credited.',
    explicacion: [
      'A Divoox gift is paid by Divoox, not by the driver. The customer pays in person only the difference, and what the gift covers is credited to the driver’s earnings when the trip ends.',
      'Each code has a total budget in dollars. What is set aside in trips in progress plus what was already paid never goes over it: the server checks it in the same step that sets aside each use. When it runs out, the code turns off on its own; if a trip is canceled, the money goes back to the budget and the code turns on again.',
      'Divoox’s fixed limits live in the code and the panel can’t go over them: up to 20 dollars per use, 500 per code and 1,000 across all active codes, and at most 20 gift trips per driver per day.',
      'Anti-fraud: one use per account, per cell number and per phone. A driver can’t take a gift trip requested from their own account or phone. Alerts (blocked attempts, daily limit, the same customer with the same driver again and again) show at the bottom of the screen.',
      'A welcome code needs no code entry: it applies on its own on each person’s first trip or order in those cities. A code with a name is added by the customer in the app (“Have a gift code?”) or in the cart’s coupon field.',
      'Gifts under review: a trip’s gift is only credited if the trip was real. The server measures the route with the driver’s locations while the trip is in progress and compares when it ends. It goes to review if the driver covered less than half the quoted distance, if it lasted less than 40% of the quoted time (or under 2 minutes), if they barely moved (under 200 meters), if they finished more than 300 meters from the drop-off, if they had no location from the last 2 minutes, or if the rider’s phone was more than 300 meters from the driver in most readings. These numbers live in the code and the panel can’t change them. Drivers are not told them.',
      'A gift under review is neither lost nor paid: the trip ended, the rider paid only their part, the money stays set aside in the code’s budget and the driver sees “Divoox is reviewing this gift” in Earnings (they can’t cash it out with the Zone Manager or move it to their balance). At the top of the screen, “Gifts under review” lists each one with the reason and what was measured. “Approve and credit” sends it to their earnings; “Reject” asks for a note and returns the money to the budget; if you also check “If I reject, this account can’t use this code again,” that account, number and phone are kept out of that code (don’t check it if the rider wasn’t at fault). Review them soon: one that sits more than 7 days without review turns the system health red. The driver gets a notification with the result and everything is in the audit log under your name.',
      'Before rejecting, check the trip record and, if needed, call the rider: bad GPS can send an honest trip to review.',
      'Trip payments under review: trips where the rider reported they weren’t in the vehicle, or that started away from the pickup and had almost no route or time. If the rider just didn’t answer and the trip was normal, it’s charged on its own and doesn’t show here. Your decision moves all of the trip’s money at once, and each card says how it was paid and what happens if you approve or reject. Approve: the card is charged, the driver gets the Divoox Balance and the gift, and the commission is collected. Reject: the card isn’t charged (or is refunded), the Divoox Balance goes back to the rider, the gift goes back to the budget, whatever the driver already received comes out of their earnings, and the commission goes back to their balance. Divoox doesn’t move what was paid in cash or directly to the driver. While it waits, that trip doesn’t show in the balance or gift reviews. The bell alerts you and the menu shows how many there are. The ones waiting longest come first, and for cards you see how many days are left on the bank hold (about seven in total). If it has expired, approving tells you: reject it to close the trip and, if the trip did happen, open a case.',
      'New alerts at the bottom of the screen: gift trip ended without moving, too short, far from the drop-off or with no location, rider far from the driver, and three or more gifts for the same driver in a week with riders who created their account the same day (this last one is only a heads-up: on a city’s opening day it’s normal).',
      'Every code is created OFF. Review it and turn it on when the city team is ready.',
      'At the top of the screen, “Gift money” shows how much drivers hold without moving it to their balance, how much they already moved, what was paid by mobile payment, what is under review, and the gift customers haven’t used yet. What each driver was credited is in the table right below, drivers with money not moved first. Send it by mobile payment and record it with the bank reference, or the driver moves it to their balance with one tap in their app.',
    ],
    capturas: [
      capRegalo(
        'super-crear',
        'en',
        'The “Create a code” form with code, names, what it gives, amount, services, cities, expiration, budget and daily limit.',
        'The form to create a code. It is created off.',
      ),
      capRegalo(
        'super-cupon',
        'en',
        'The NOVIRIDE code card turned on, with budget, spent, in trips in progress and what is left, and its green bar.',
        'The live budget: spent, set aside and what is left.',
      ),
      capRegalo(
        'super-conductores',
        'en',
        'Table with what was credited to each driver, what was paid by mobile payment and what can be paid.',
        'What each driver was credited and the payment record.',
      ),
      capRegalo(
        'super-revision',
        'en',
        'Card of a gift under review with the reason “Gift trip ended without moving,” what was measured, the note field and the “Approve and credit” and “Reject” buttons.',
        'A gift under review: the reason, what was measured and the two buttons.',
      ),
    ],
    preguntas: [
      'How do I create a 100-dollar code for a city?',
      'What happens when the budget runs out?',
      'How do I pay a driver what the gift covered?',
      'What do I do with a gift under review?',
      'Why didn’t a gift reach the driver’s earnings?',
    ],
    pasos: [
      'Open “Divoox gifts” in the Money menu.',
      'In “Create a code,” enter the code, the names in Spanish and English, “An amount per use” and the amount (for example 1).',
      'Check the services (Moto, Deliveries, Food) and the cities.',
      'Enter the total budget (for example 100) and the daily limit per driver. Tap “Create (off).”',
      'Review the code card and tap “Turn on” when everything is ready.',
      'Watch spending live on the card and the alerts at the bottom of the screen.',
      'If there are “Gifts under review,” read the reason, check the trip and tap “Approve and credit,” or write the note and tap “Reject.”',
    ],
  },
};

// ───────────────────── Saldo de clientes (C-SALDO-CLIENTE, 25 nov 2026) ─────────────────────

const capSaldoCliente = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({ archivo: `saldo-clientes-${nombre}-${idioma}.webp`, alt, pie });

const saldoClientes: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'customer-balance-top-up',
    titulo: 'Saldo de clientes: buscar, cargar Saldo Divoox y revisar viajes',
    resumen:
      'Cómo encontrar a un cliente, ver su Saldo Divoox y sus movimientos, cargarle saldo (carrera de regalo, recarga de regalo o su prepago) y resolver los viajes pagados con saldo que quedaron en revisión.',
    explicacion: [
      'El Saldo Divoox es crédito en dólares del cliente para pagar sus viajes. Hoy se usa en Venezuela. El cliente lo ve en la pantalla «Método de pago» al pedir un viaje: si alcanza, paga todo con saldo; si no, usa lo que tiene y el resto lo paga en efectivo o por Pago Móvil.',
      'Solo entra saldo desde esta pantalla. No hay recarga del cliente con tarjeta: si el cliente nos prepagó (por Pago Móvil o en efectivo), el equipo lo registra aquí con la referencia del pago.',
      'Motivos: «Carrera de regalo» y «Recarga de regalo» son regalos de Divoox; «Prepago del cliente» es dinero que el cliente ya pagó y exige la referencia.',
      'Topes: cada carga tiene un tope, y hay un tope por persona del equipo al día y por cliente al día. Los cambia una persona con permiso de configurar dinero en «Topes de las cargas», sin pasar el máximo de Divoox. Todo cambio queda en la auditoría.',
      'Cada carga queda en el libro del saldo con tu nombre y en la auditoría, y al cliente le llega el aviso «Tienes X de Saldo Divoox». El libro no se borra ni se cambia: una corrección es otro movimiento.',
      'Al pedir, el saldo se aparta; si el viaje se cancela o no hay conductor, vuelve entero. Al terminar, Divoox le paga al conductor lo que cubrió el saldo (va a sus ganancias, como un regalo).',
      'Viajes en revisión: si no se pudo comprobar que el viaje fue real, el pago al conductor espera. Apruébalo para pagarle, o recházalo y el saldo vuelve al cliente.',
      'Vencimiento: al cargar un regalo puedes poner en cuántos días vence (vacío = no vence). El prepago nunca vence. La ficha del cliente muestra de qué está hecho su saldo (cada regalo y su prepago, cuánto queda y cuándo vence) y los movimientos «Venció el regalo».',
      'Para dar saldo a muchos clientes a la vez usa «Carga masiva de Saldo Divoox» (abajo en esta misma pantalla); para darlo solo a cada cliente nuevo, «Regalos automáticos» en Configuración.',
    ],
    capturas: [
      capSaldoCliente(
        'buscar',
        'es',
        'Pantalla «Saldo de clientes» con los totales, el buscador y un cliente encontrado con su saldo.',
        'Busca al cliente por su nombre, celular, correo o código.',
      ),
      capSaldoCliente(
        'carga',
        'es',
        'Ficha del cliente con su Saldo Divoox, el formulario de carga y sus movimientos.',
        'Carga saldo con su motivo y revisa el resumen antes de confirmar.',
      ),
    ],
    preguntas: [
      '¿Cómo le doy una carrera de regalo a un cliente?',
      '¿Cómo registro el prepago de un cliente?',
      '¿Por qué un viaje pagado con saldo quedó en revisión?',
    ],
    pasos: [
      'Abre «Saldo de clientes» en el menú de Dinero.',
      'Escribe el nombre, el celular, el correo o el código del cliente y tócalo en la lista.',
      'Escribe el monto, elige el motivo y, si es un prepago, la referencia; toca «Revisar la carga».',
      'Lee el resumen y toca «Confirmar la carga».',
      'Para un viaje en revisión, escribe una nota y aprueba o rechaza.',
    ],
  },
  en: {
    id: 'customer-balance-top-up',
    titulo: 'Customer balances: find, add Divoox Balance and review rides',
    resumen:
      'How to find a customer, see their Divoox Balance and activity, add balance (gift ride, gift top-up or their prepayment) and resolve rides paid with balance that are under review.',
    explicacion: [
      'Divoox Balance is a customer’s credit in US dollars to pay for their rides. Today it’s used in Venezuela. Customers see it on the “Payment method” screen when they request a ride: if it covers the trip, they pay it all with balance; if not, they use what they have and pay the rest in cash or by Pago Móvil.',
      'Balance only comes in from this screen. Customers can’t top up with a card: if a customer prepaid us (by Pago Móvil or in cash), the team records it here with the payment reference.',
      'Reasons: “Gift ride” and “Gift top-up” are Divoox gifts; “Customer prepayment” is money the customer already paid and requires the reference.',
      'Limits: each top-up has a limit, and there’s a daily limit per team member and per customer. Someone allowed to configure money changes them in “Top-up limits,” never above the Divoox maximum. Every change is recorded in the audit log.',
      'Every top-up goes into the balance ledger under your name and into the audit log, and the customer gets the notice “You have X of Divoox Balance.” The ledger is never deleted or edited: a correction is another entry.',
      'When they request, the balance is set aside; if the ride is canceled or no driver is found, it all goes back. When the ride ends, Divoox pays the driver what the balance covered (it goes to their earnings, like a gift).',
      'Rides under review: if we couldn’t confirm the ride was real, the driver’s payment waits. Approve it to pay them, or decline it and the balance goes back to the customer.',
      'Expiration: when you add a gift you can set how many days until it expires (blank = it doesn’t expire). A prepayment never expires. The customer’s file shows what their balance is made of (each gift and their prepayment, what’s left and when it expires) and the “Gift expired” entries.',
      'To give balance to many customers at once use “Bulk Divoox Balance gift” (further down on this same screen); to give it only to each new customer, “Automatic gifts” in Configuration.',
    ],
    capturas: [
      capSaldoCliente(
        'buscar',
        'en',
        'The “Customer balances” screen with the totals, the search box and a customer found with their balance.',
        'Find the customer by name, mobile, email or code.',
      ),
      capSaldoCliente(
        'carga',
        'en',
        'The customer’s file with their Divoox Balance, the top-up form and their activity.',
        'Add balance with its reason and review the summary before confirming.',
      ),
    ],
    preguntas: [
      'How do I give a customer a gift ride?',
      'How do I record a customer’s prepayment?',
      'Why is a ride paid with balance under review?',
    ],
    pasos: [
      'Open “Customer balances” in the Money menu.',
      'Type the customer’s name, mobile, email or code and tap them in the list.',
      'Enter the amount, choose the reason and, for a prepayment, the reference; tap “Review the top-up.”',
      'Read the summary and tap “Confirm the top-up.”',
      'For a ride under review, write a note and approve or decline.',
    ],
  },
};

// ───────────── Regalos automáticos y carga masiva del Saldo Divoox (C-SALDO-BIENVENIDA, 26 nov 2026) ─────────────

const saldoRegalosAuto: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'customer-balance-auto-gifts',
    titulo: 'Regalos automáticos de Saldo Divoox: bienvenida y por viajes',
    resumen:
      'Cómo dar Saldo Divoox solo, por ciudad, sin cargarlo a mano: el regalo de bienvenida a cada cliente nuevo y el regalo cada cierto número de viajes, con su presupuesto y sus topes.',
    explicacion: [
      'Está en Configuración, en «Regalos automáticos de Saldo Divoox». Cada regla es de una ciudad y nace APAGADA: nadie recibe nada hasta que la enciendas.',
      'Bienvenida: «<Ciudad>: X de Saldo Divoox a cada cliente nuevo». Se acredita una sola vez, cuando el cliente confirma su celular con el código por SMS. Una por persona, por número y por aparato: si el mismo celular o el mismo teléfono ya la recibió con otra cuenta, no se repite y queda una alerta para el equipo.',
      'Si la cuenta no tiene ciudad al confirmar el celular (lo normal en un cliente), la bienvenida se decide en su primera cotización, con la ciudad de ese viaje.',
      'Por viajes: «cada N viajes, M de Saldo Divoox». Solo cuentan los viajes que se comprobaron como reales. Tiene presupuesto del mes y un tope de regalos por persona al mes.',
      'Presupuesto: cada regla muestra lo gastado y lo disponible. En la de por viajes, lo gastado es lo entregado menos lo que venció sin usarse. En la bienvenida el presupuesto es un cupo de personas: cuenta todo lo entregado, aunque venza, y cuando no alcanza para una persona más la regla se apaga sola y avisa en la campana. Nunca se pasa, aunque muchos confirmen a la vez.',
      'Corte de la bienvenida: debajo de las reglas está la fecha de corte. Las cuentas creadas desde esa fecha no reciben la bienvenida; vacía, la reciben todas las nuevas dentro del cupo de su ciudad. También está la fecha en que vence el saldo de bienvenida. Todo el equipo las ve; solo el dueño las cambia, con un motivo que queda en la auditoría.',
      'Vencimiento: el regalo vence a los días que pongas (30 por defecto). El cliente recibe un aviso 3 días antes y el día que vence. El prepago del cliente nunca vence.',
      'Al pagar un viaje con saldo, primero se usa el regalo que vence antes, después el regalo sin fecha y al final lo que el cliente prepagó. Al conductor se le paga como siempre (solo viaje real).',
      'Cada cambio de una regla queda en la auditoría con tu nombre.',
    ],
    capturas: [
      capSaldoCliente(
        'regalos-auto',
        'es',
        'Bloque «Regalos automáticos de Saldo Divoox» en Configuración con una regla de bienvenida encendida, lo gastado y lo disponible.',
        'Cada ciudad con su regla, su presupuesto y su estado.',
      ),
    ],
    preguntas: [
      '¿Cómo le doy saldo de bienvenida a cada cliente nuevo de una ciudad?',
      '¿Por qué un cliente nuevo no recibió la bienvenida?',
      '¿Cómo regalo saldo cada cierto número de viajes?',
    ],
    pasos: [
      'Abre Configuración y baja a «Regalos automáticos de Saldo Divoox».',
      'En «Crear o cambiar una regla», elige el tipo y la ciudad.',
      'Escribe el regalo por cliente, los días hasta que vence, el presupuesto y el tope.',
      'Marca «Encendida» solo cuando quieras que empiece, y toca «Guardar la regla».',
    ],
  },
  en: {
    id: 'customer-balance-auto-gifts',
    titulo: 'Automatic Divoox Balance gifts: welcome and for rides',
    resumen:
      'How to give Divoox Balance automatically, by city, without adding it by hand: the welcome gift for every new customer and the gift every so many rides, with their budget and limits.',
    explicacion: [
      'It’s in Configuration, under “Automatic Divoox Balance gifts.” Each rule belongs to a city and starts OFF: nobody gets anything until you turn it on.',
      'Welcome: “<City>: X of Divoox Balance to every new customer.” It’s given once, when the customer confirms their mobile number with the SMS code. One per person, per number and per device: if the same number or the same phone already got it with another account, it isn’t repeated and the team gets an alert.',
      'If the account has no city when they confirm their number (usual for a customer), the welcome gift is decided at their first quote, with that ride’s city.',
      'For rides: “every N rides, M of Divoox Balance.” Only rides confirmed as real count. It has a monthly budget and a limit of gifts per person each month.',
      'Budget: each rule shows what’s spent and what’s available. For ride gifts, spent is what was given minus what expired unused. For the welcome gift the budget is a quota of people: everything given counts, even if it expires, and when it can’t cover one more person the rule turns itself off and alerts the bell. It’s never exceeded, even if many confirm at once.',
      'Welcome cutoff: below the rules is the cutoff date. Accounts created from that date on don’t get the welcome gift; when it’s empty, every new account gets it within its city’s quota. The date the welcome credit expires is there too. The whole team can see them; only the owner can change them, with a reason that goes into the audit log.',
      'Expiration: the gift expires after the days you set (30 by default). The customer gets a notice 3 days before and on the day it expires. A customer’s prepayment never expires.',
      'When a ride is paid with balance, the gift that expires first is used first, then gifts with no date, and the customer’s prepayment last. The driver is paid as always (real rides only).',
      'Every rule change is recorded in the audit log under your name.',
    ],
    capturas: [
      capSaldoCliente(
        'regalos-auto',
        'en',
        'The “Automatic Divoox Balance gifts” block in Configuration with a welcome rule on, its spent and available budget.',
        'Each city with its rule, its budget and its status.',
      ),
    ],
    preguntas: [
      'How do I give a welcome balance to every new customer in a city?',
      'Why didn’t a new customer get the welcome gift?',
      'How do I give balance every so many rides?',
    ],
    pasos: [
      'Open Configuration and scroll to “Automatic Divoox Balance gifts.”',
      'In “Create or change a rule,” choose the type and the city.',
      'Enter the gift per customer, the days until it expires, the budget and the limit.',
      'Check “On” only when you want it to start, and tap “Save the rule.”',
    ],
  },
};

const saldoCargaMasiva: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'customer-balance-bulk-gift',
    titulo: 'Carga masiva de Saldo Divoox: regalar a muchos clientes de una vez',
    resumen:
      'Cómo elegir clientes con filtros, ver la vista previa, confirmar con el total escrito y seguir el avance de una carga masiva de Saldo Divoox.',
    explicacion: [
      'Está en «Saldo de clientes» (menú de Dinero), en «Carga masiva de Saldo Divoox». Sirve para regalar saldo a muchos clientes sin cargarlos uno por uno, por ejemplo al abrir una ciudad.',
      'Filtros: ciudad, registrados entre dos fechas, con al menos o como mucho cierto número de viajes (0 en «como mucho» = sin viajes) y solo con el celular confirmado.',
      'La vista previa dice cuántos clientes son, el total y la lista por páginas. Si cambias un filtro o el monto, vuelve a verla.',
      'Para confirmar hay que ESCRIBIR el total. Si la lista cambió entre la vista previa y la confirmación, el sistema no deja seguir y pide verla otra vez.',
      'La carga corre por tandas y muestra su avance. Si cierras la ventana, el sistema la sigue solo. Repetirla no le acredita dos veces a nadie, y nunca pasa del total confirmado. Los clientes que se registran después de confirmar no entran.',
      'Cada cliente recibe un aviso. El regalo vence en los días que pongas y se gasta antes que el prepago del cliente.',
      'Topes: por cliente, por carga y de 24 horas (lo que reparte cada persona del equipo y todo el equipo). Se cambian en «Topes de la carga masiva» sin pasar el máximo de Divoox. Si una carga llega al tope de 24 horas, se frena sin saltarse a nadie y sigue sola cuando vuelve a haber cupo. La carga queda en la auditoría y en el libro con tu nombre, el motivo y los filtros.',
    ],
    capturas: [
      capSaldoCliente(
        'masiva',
        'es',
        'Carga masiva con los filtros, la vista previa (clientes y total) y la casilla para escribir el total.',
        'Revisa la vista previa y escribe el total para confirmar.',
      ),
    ],
    preguntas: [
      '¿Cómo le regalo saldo a todos los clientes de una ciudad?',
      '¿Qué pasa si se corta la carga masiva?',
      '¿Puedo regalar solo a los clientes sin viajes?',
    ],
    pasos: [
      'Abre «Saldo de clientes» en el menú de Dinero y baja a «Carga masiva de Saldo Divoox».',
      'Elige los filtros, el monto por cliente, los días hasta que vence y el motivo.',
      'Toca «Ver la vista previa» y revisa cuántos clientes son y el total.',
      'Escribe el total y toca «Cargar … a … clientes». Espera a que el avance termine.',
    ],
  },
  en: {
    id: 'customer-balance-bulk-gift',
    titulo: 'Bulk Divoox Balance gift: give balance to many customers at once',
    resumen:
      'How to choose customers with filters, see the preview, confirm by typing the total and follow the progress of a bulk Divoox Balance gift.',
    explicacion: [
      'It’s in “Customer balances” (Money menu), under “Bulk Divoox Balance gift.” Use it to give balance to many customers without adding it one by one, for example when a city opens.',
      'Filters: city, signed up between two dates, with at least or at most a number of rides (0 in “at most” = no rides) and only with a confirmed mobile number.',
      'The preview shows how many customers, the total and the list page by page. If you change a filter or the amount, see it again.',
      'To confirm you have to TYPE the total. If the list changed between the preview and the confirmation, the system won’t continue and asks you to see it again.',
      'The batch runs in rounds and shows its progress. If you close the window, the system keeps going on its own. Repeating it never gives anyone a gift twice, and it never goes over the confirmed total. Customers who sign up after you confirm aren’t included.',
      'Each customer gets a notice. The gift expires after the days you set and is used before the customer’s prepayment.',
      'Limits: per customer, per batch and over 24 hours (what each team member and the whole team give out). Change them in “Bulk gift limits” without going over the Divoox maximum. If a batch reaches the 24-hour limit, it pauses without skipping anyone and continues on its own when there’s room again. The batch is recorded in the audit log and the ledger under your name, with the reason and the filters.',
    ],
    capturas: [
      capSaldoCliente(
        'masiva',
        'en',
        'Bulk gift with the filters, the preview (customers and total) and the box to type the total.',
        'Check the preview and type the total to confirm.',
      ),
    ],
    preguntas: [
      'How do I give balance to every customer in a city?',
      'What happens if a bulk gift gets cut off?',
      'Can I give balance only to customers with no rides?',
    ],
    pasos: [
      'Open “Customer balances” in the Money menu and scroll to “Bulk Divoox Balance gift.”',
      'Choose the filters, the amount per customer, the days until it expires and the reason.',
      'Tap “See the preview” and check how many customers and the total.',
      'Type the total and tap “Give … to … customers.” Wait for the progress to finish.',
    ],
  },
};

// ───────────────────── Saldo de conductores (C-SALDO-CONDUCTOR, 17 nov 2026) ─────────────────────

const capSaldo = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `saldo-conductores-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const capAgente = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({
  archivo: `agentes-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const capTasa = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `tasa-bolivar-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

/** C-TASA-CORDURA (19 nov 2026, Venezuela): la tasa del bolívar. Interno: nunca en Docs públicos. */
const tasaBolivar: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'bolivar-reference-rate',
    titulo: 'La tasa del bolívar: oficial, flotante o fija',
    resumen:
      'De dónde sale la tasa que ven clientes, conductores y Gerentes de Zona en Venezuela, cómo elegir entre la oficial, la flotante y la fija, y qué pasa si alguien escribe un número que no es creíble.',
    explicacion: [
      'En Venezuela todo se cobra en dólares y al lado se muestra el equivalente en bolívares. Ese equivalente sale de una sola tasa, la de esta pantalla. Todas las apps, la web y el panel del Gerente de Zona la leen de aquí: nadie más guarda una tasa.',
      'Oficial (recomendada): Divoox lee sola, una vez al día, la tasa del Banco Central de Venezuela con su fecha valor. Si un día el Banco Central no responde, lo intenta otra vez a la hora siguiente y usa su respaldo. No hay que escribir nada. Al abrir esta pantalla también se pone al día.',
      'Flotante: la oficial más un ajuste en porcentaje, entre menos 30 y más 30. Sirve para acercarse a la tasa de la calle sin escribirla cada día: sube y baja sola con la oficial. La pantalla muestra cuánto quedaría antes de guardar.',
      'Fija: un número que pones tú y no cambia hasta que lo cambies. Úsala solo por poco tiempo: si el bolívar se mueve, la fija se queda vieja.',
      'Cordura: un número escrito a mano tiene que parecerse a la oficial. La tasa del día del equipo se acepta hasta 20 % por encima o por debajo de la oficial; la fija, hasta 30 %. Si te equivocas (un cero de más, un valor de prueba), el panel no lo guarda y te dice cuál es la oficial. Y si un número malo llegara por otro camino, las apps no lo muestran: muestran la oficial y la salud del sistema se pone en rojo.',
      'La tasa de cada viaje y de cada cobro en efectivo queda fijada cuando se cotiza o se pide el código: cambiar la tasa aquí no cambia lo que ya estaba en curso.',
      'Solo se muestra como referencia. Los precios, las comisiones y los saldos siguen en dólares.',
    ],
    capturas: [
      capTasa(
        'super-pantalla',
        'es',
        'Pantalla «Tasa de referencia en bolívares» con la tasa en uso, su fuente y su fecha, y las tres opciones: oficial automática, flotante y fija.',
        'La tasa en uso y las tres formas de elegirla.',
      ),
    ],
    preguntas: [
      '¿De dónde sale la tasa del bolívar que ven los conductores?',
      '¿Cómo pongo la tasa de la calle?',
      '¿Por qué el panel no me dejó guardar la tasa?',
    ],
    pasos: [
      'Abre «Moto» en el menú del superadmin y baja hasta «Tasa de referencia en bolívares».',
      'Arriba ves la tasa que se usa hoy, de dónde sale y su fecha.',
      'Elige «Oficial», «Flotante» (escribe el ajuste en porcentaje) o «Fija» (escribe la tasa).',
      'Toca «Guardar». El cambio vale desde ese momento para lo nuevo.',
    ],
  },
  en: {
    id: 'bolivar-reference-rate',
    titulo: 'The bolívar rate: official, floating or fixed',
    resumen:
      'Where the rate that customers, drivers and Zone Managers see in Venezuela comes from, how to choose between official, floating and fixed, and what happens if someone enters a number that isn’t credible.',
    explicacion: [
      'In Venezuela everything is charged in dollars and the bolívar equivalent is shown next to it. That equivalent comes from a single rate, the one on this screen. Every app, the website and the Zone Manager panel read it from here: nothing else stores a rate.',
      'Official (recommended): once a day Divoox reads the Central Bank of Venezuela’s rate with its value date on its own. If the Central Bank doesn’t respond one day, it tries again the next hour and uses its backup. Nothing needs to be typed. Opening this screen also brings it up to date.',
      'Floating: the official rate plus a percentage adjustment, between minus 30 and plus 30. It’s for getting close to the street rate without typing it every day: it moves with the official rate. The screen shows what it would be before you save.',
      'Fixed: a number you set that doesn’t change until you change it. Use it only briefly: if the bolívar moves, the fixed rate goes stale.',
      'Sanity check: a number typed by hand has to look like the official rate. The team’s rate of the day is accepted up to 20% above or below the official rate; the fixed rate, up to 30%. If you make a mistake (an extra zero, a test value), the panel doesn’t save it and tells you the official rate. And if a bad number arrived some other way, the apps don’t show it: they show the official rate and the system health turns red.',
      'The rate of each trip and each cash payout is locked when it’s quoted or when the code is requested: changing the rate here doesn’t change what was already in progress.',
      'It’s shown only as a reference. Prices, commissions and balances stay in dollars.',
    ],
    capturas: [
      capTasa(
        'super-pantalla',
        'en',
        'The “Bolívar reference rate” screen with the rate in use, its source and date, and the three options: automatic official, floating and fixed.',
        'The rate in use and the three ways to set it.',
      ),
    ],
    preguntas: [
      'Where does the bolívar rate drivers see come from?',
      'How do I set the street rate?',
      'Why didn’t the panel let me save the rate?',
    ],
    pasos: [
      'Open “Moto” in the superadmin menu and scroll down to “Bolívar reference rate.”',
      'At the top you see the rate used today, where it comes from and its date.',
      'Choose “Official,” “Floating” (enter the percentage adjustment) or “Fixed” (enter the rate).',
      'Tap “Save.” The change applies from that moment to anything new.',
    ],
  },
};

/**
 * C-AGENTE-DIVOOX (18 nov 2026) y C-UN-SOLO-NOMBRE (30 nov 2026): Dinero → «Saldo de Gerentes de Zona»
 * (nombre del 8 dic 2026, C-CARGAR-SALDO-GERENTE: «Cargar saldo» a un toque).
 * Quien vende saldo es el Gerente de Zona, (puede haber varios por zona, C-VARIOS-GERENTES). Interno: nunca en Docs públicos.
 */
const agentesDivoox: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'divoox-agents',
    titulo:
      'Saldo de Gerentes de Zona. Cargarle saldo, encender una ciudad, nombrar al Gerente y conciliar',
    resumen:
      'El Gerente de Zona paga en efectivo las ganancias de los conductores y les vende saldo. Aquí se enciende el servicio por ciudad, se nombra al Gerente de Zona para vender saldo, se anota su fondo y se concilia.',
    explicacion: [
      'Vende saldo SOLO el Gerente de Zona de esa zona, desde su propia cuenta. Primero se le nombra Gerente de Zona (en «Gerentes de Zona») y después, aquí, en «Nombrar al Gerente de Zona para vender saldo». Una zona puede tener más de un Gerente de Zona cuando Richard los nombra; cada uno vende saldo desde su propia cuenta y gana el 10 % de lo que ÉL vende y el 15 % de su equipo directo.',
      'Cargar saldo es a un toque: el botón rojo «Cargar saldo» está en cada fila de la lista, arriba de la pantalla (eliges al Gerente), arriba de todo en su ficha (ahí se llama «Cargar fondo»), en el Resumen («Cargar saldo a un Gerente») y en el buscador (escribe «cargar saldo gerente»). Todos abren el mismo formulario con «Le transferí fondo» ya elegido.',
      'En Venezuela el Gerente tiene DOS cajas, cada una en su moneda. «Fondo para pagar (Bs.)»: los bolívares que le transferiste para pagarles las ganancias a los conductores; se cargan tal cual, sin convertir. «Saldo para vender (USD)»: los dólares que le cargas para vender saldo; se venden a la tasa del día, así el dólar no se devalúa.',
      'En el formulario eliges la «Caja». «Para pagar conductores» es dinero real que le transferiste: eliges la «Moneda en que se lo transferiste» («Bolívares» o «Dólares»), escribes la referencia del pago móvil y subes la captura del pago, que es obligatoria (sin captura no se anota). Si la moneda no es la de la caja, debajo ves la conversión con la tasa del día; al confirmar, Divoox usa la tasa vigente de ese momento.',
      '«Para vender saldo» es una RECARGA DIRECTA: el saldo es digital y lo emite Divoox, no hay transferencia que demostrar. Solo escribes el monto en dólares y, si quieres, una nota; tocas «Revisar» y «Confirmar». No pide comprobante ni captura. Le llega al instante a su panel y a su app, y queda en su historial y en la auditoría con quién la cargó, cuándo, cuánto y la nota. En la caja sale como «Recarga directa (saldo digital)». Fuera de Venezuela (sin tasa del día) el fondo es solo el saldo para vender, así que la carga también es directa.',
      '¿Quién pone el dinero? (C-FONDO-PROPIO-GERENTE): en Valencia, por contrato, los bolívares para pagar a los conductores los pone el propio Gerente desde su cuenta. Solo en esa ciudad, con la caja «Para pagar conductores», el formulario pregunta «¿Quién pone el dinero?». «Lo transfirió Divoox» viene elegido y pide comprobante y captura, como siempre. «Lo pone el Gerente de su propia cuenta» pide solo el monto en bolívares y una nota obligatoria: no hay captura porque Divoox no hizo ningún pago. Cada carga tiene un máximo, que sale al lado de la opción: el monto de la doble firma de la ciudad a la tasa de hoy. Si llega justo a ese monto, espera la firma de otra persona.',
      'El fondo propio nunca se cuenta como dinero que envió Divoox. En la caja del Gerente sale como «Fondo propio del Gerente, sin captura», con quién lo anotó, el monto y la nota, y arriba se separa lo que puso Divoox de lo que puso él. Los pagos gastan primero el dinero de Divoox. Una devolución a Divoox no puede salir del fondo propio. El pago a cada conductor sigue igual, con su captura y su referencia: ahí queda la prueba del dinero. En las demás ciudades la opción no sale.',
      'Cada pago del Gerente a un conductor resta del fondo en bolívares la ganancia del conductor (en dólares) por la tasa BCV del DÍA DEL PAGO. Ejemplo: tenía 47.500 Bs, paga 7.000 Bs y le quedan 40.500 Bs. El historial muestra cada pago con su tasa. Cuando el fondo en bolívares baja del aviso del Gerente (pasado a bolívares con la tasa de hoy), sale «Fondo bajo» en su ficha, en su panel y en «Para revisar».',
      'Caja del Gerente (en su ficha): dos tarjetas, «Fondo para pagar (Bs.)» y «Saldo para vender (USD)», y el historial de cada una. Solo vale lo que está en el sistema: un pago resta del fondo solo si lo marcó pagado desde su panel con una captura cuyo monto cuadra con lo que había que transferir (o si lo confirmó el conductor con su código). Los que no cuadran quedan en revisión: abre la captura y toca «Sí coincide» o «No coincide». Cada línea abre su captura y «Descargar (CSV)» baja todo. Un envío viejo sin captura sale en rojo con «Subir captura».',
      'Si un Gerente tiene dinero de Divoox en la mano y hay retiros de su zona esperando más de 24 horas, sale una alerta roja arriba de «Saldo de Gerentes de Zona» y en el Resumen. Llámalo: tiene con qué pagar.',
      'En «Retiros por pago móvil» ves si un retiro fue corregido o devuelto (C-RETIRO-CORREGIR-DATOS): quién lo hizo (el Gerente, su Gerente de Operaciones o el conductor), cuándo, y qué banco, cédula o celular decía antes. Solo se mira. El motivo que escribe el Gerente al devolver lo lee el conductor; el que escribes tú al anular es una nota del equipo y el conductor no lo ve.',
      'El Gerente paga con un fondo prepago: tú le transfieres por fuera y lo anotas en su ficha con el comprobante. Cada pago a un conductor baja ese fondo. Sin fondo su panel no deja pagar. Cuando el fondo baja del aviso que le pusiste, llega un correo al equipo de dinero (uno cada 12 horas como mucho).',
      'Donde se paga en bolívares, el saldo para vender es PREPAGO: se le carga antes y cada venta lo baja (vende 10 dólares y le salen 10 de su saldo); si no le alcanza, su panel no deja vender. No queda deuda por saldo vendido. Su comisión se cobra como diga «Comisión del saldo que vende», en «Ciudades», «Editar»: «Se suma a su saldo para vender cada lunes» (de fábrica), «Se la pagamos aparte» (su liquidación de la semana queda pendiente hasta que toques «Marcar pagada») o «Descuento al cargarle saldo» (paga 90 y recibe 100 en la misma carga; la semana no genera comisión). Se cambia sin tocar nada más.',
      'Donde se paga en dólares, lo que vende de saldo queda como dinero que le debe a Divoox. Se cierra de dos maneras: «Me entregó el efectivo del saldo vendido» (te lo dio) o «Lo que debe por saldo vendido pasa a su fondo» (no viaja dinero: lo que cobró se queda con él como fondo para pagar).',
      'El Gerente de Zona gana el 10 % de todo el saldo que vende, UNA sola vez: lo cobra en su caja, quedándose con esa parte del efectivo al liquidar (decisión de Richard, 30 nov 2026). Además gana el 15 % de lo que Divoox gana con su equipo directo, en su liquidación de Gerente. Nunca se paga dos veces el 10 % sobre la misma venta. El 10 % viene de fábrica en toda ciudad; se cambia por ciudad en «Ciudades», «Editar», «Comisión del Gerente de Zona», y para un Gerente en su ficha (vacío = la de su ciudad).',
      'Entra SOLO con su celular: en divoox.com/es/gerente escribe su número, le llega un código por WhatsApp y escribe su PIN de 4 números (la primera vez lo crea). No usa correo ni contraseña. Al nombrarlo le llega por WhatsApp su bienvenida con el enlace del panel; si todavía no sale sola, el panel te muestra el mensaje con «Copiar mensaje para WhatsApp» y «Abrir WhatsApp con su número» para mandárselo tú. Puede agregar su panel a la pantalla de inicio del celular y abre como aplicación. Su sesión dura 12 horas como mucho y se cierra a los 30 minutos sin uso.',
      'El PIN también se escribe al pagar, al vender, al anular una venta y al cerrar el día. Con cinco PIN equivocados seguidos su panel se bloquea y queda una alerta; se reactiva en su ficha, en los tres puntos, «Reactivar sus pagos».',
      'Puede anular una venta suya en sus primeros 10 minutos, solo si el conductor no usó ese saldo. Pasado ese tiempo, la corrección la hace el equipo.',
      'Un pago móvil cuyo comprobante nunca llegó (C-RECARGA-SIN-COMPROBANTE, 30 dic 2026): el Gerente puede acreditarlo desde su celular, en «Recargas», con el botón «Un conductor me pagó y no aparece aquí». Escribe los bolívares y la referencia que ve en su banco, sube la captura y confirma con su PIN. Está APAGADO hasta que lo enciendas en Dinero, en los ajustes del país, con dos topes: por recarga y por Gerente en 24 horas. No deja repetir una referencia en todo el país, ni un pago móvil que ya vendió a ese conductor por el mismo monto en las últimas 72 horas. Las ventas directas no guardan referencia: por eso se comparan por conductor y monto. Para empezar, los topes sugeridos son 5 dólares por recarga y 20 por Gerente en 24 horas. El interruptor vale para todo el país. En «Últimas atendidas» estas recargas dicen «La registró el Gerente, sin el comprobante del conductor»: revisa su captura. Para pararlo, apaga el interruptor: corta al instante.',
      'En su ficha, «Caja del Gerente de Zona» muestra lo vendido hoy, esta semana y este mes, en efectivo y por pago móvil, su comisión ganada y sus cierres del día. Cada lunes nace la liquidación de la semana anterior: cuando te entregue lo vendido (menos su 10 %), toca «Marcar pagada» y escribe la referencia del pago. Eso baja lo que debe.',
      '«Para revisar», arriba de la lista: ventas fuera de lo normal (tres veces su promedio o más), el mismo conductor tres veces o más en 24 horas, fondo bajo y paneles bloqueados por PIN. Revisa cada una y toca «Revisada».',
      'Un fondo desde 500 dólares (se cambia por ciudad en «Doble firma desde») necesita dos personas: quien lo anota y OTRA que lo firma en «Fondos que esperan la segunda firma». Revisa el comprobante en el banco antes de firmar.',
      'El servicio está apagado en cada ciudad hasta que lo enciendas en «Ciudades». Ahí eliges en qué se paga (dólares enteros, o bolívares a la tasa del día en Venezuela), el mínimo del cobro y el tope diario por conductor. Un conductor ve «Cobrar en efectivo» y «Gerentes de Zona cerca de ti» solo si su ciudad está encendida y tiene a su Gerente vendiendo saldo.',
      'Topes del Gerente: por pago, pagos por día, por venta, ventas del día y saldo vendido sin entregar. Cada uno tiene un máximo fijo en el código que el panel te dice al lado de la casilla.',
      'Si escribe cinco códigos de cobro equivocados seguidos, sus pagos quedan bloqueados. Se reactivan en su ficha, en los tres puntos, «Reactivar sus pagos». Antes mira «Lo que hizo en su panel» para entender qué pasó.',
      'Suspender la venta de saldo (en los tres puntos de su ficha) cierra su sesión al instante. Su fondo y su libro se conservan. La conciliación de la ficha dice cuánto dinero de Divoox tiene en la mano: su fondo sin usar más lo que cobró por saldo vendido.',
      'Todo queda escrito: cada anotación tuya en la auditoría del equipo y cada acción del Gerente en su panel (entradas, códigos vistos, pagos, ventas, fallos) en su ficha, con la hora y la dirección de red.',
      'Sin fondo no se paga (C-CAJA-SIN-NEGATIVO): el Gerente solo puede marcar pagado un retiro o un código en bolívares si su «Fondo para pagar (Bs.)» lo cubre. Si no alcanza, el retiro sigue esperando, no se resta nada y le llega «Falta fondo para pagar» a su celular; a ti te llega a la campana con su nombre y cuánto le falta. Nadie paga de su bolsillo: recárgale el fondo y él lo paga. En su ficha, «Lo que Divoox debe en su zona» dice cuántos conductores tienen algo por cobrar (lo que tienen en su billetera más los retiros que esperan), el total en dólares y en bolívares a la tasa de hoy, y la lista por conductor; al lado, «Fondo que le queda». Si el fondo no alcanza para lo que se debe, sale en rojo: es la señal para recargarle antes de que los conductores esperen.',
      'Verificaciones de su ciudad en el panel del Gerente (C-KYC-ZONA, 15 dic 2026): el permiso «Revisar las verificaciones de su ciudad» (kyc.revisar) nace cerrado y se enciende por persona en «Permisos de los Gerentes», con su registro en la auditoría. Con él aparece la pestaña «Verificaciones»: revisa y decide la identidad, la licencia, el seguro y la cara de los conductores de SU ciudad; solo le llega lo que el robot no pudo aprobar, y la decisión queda firmada con su nombre y «Gerente de Zona» o «Gerente de Operaciones». El Gerente de Zona puede pasarle el permiso a su equipo de operaciones.',
      '«Avisarme cuando el fondo baje de (Bs.)», en la caja de su ficha: escribe el monto en bolívares y toca «Guardar». Cuando su fondo para pagar baja de ese monto, llega a la campana (una vez al día). Vacío: se usa el aviso en dólares de sus topes, pasado a bolívares con la tasa de hoy.',
      'En «Ciudades», «Editar», hay dos líneas aparte. «El efectivo se entrega en»: en qué se le entrega el efectivo al conductor que cobra con su código (Dólares, o Bolívares a la tasa del día). «Saldo para vender»: en qué vende saldo el Gerente, como siempre (en bolívares, su saldo para vender es prepago). Se pueden elegir distintas: por ejemplo, efectivo en bolívares y saldo en dólares. Si el Gerente tiene su fondo en una moneda y la ciudad entrega el efectivo en la otra, su panel se lo dice en rojo, no le deja pagar ese código y a ti te llega a la campana: corrige la ciudad o cárgale el fondo en la moneda que toca.',
    ],
    capturas: [
      capAgente(
        'super-cargar-saldo',
        'es',
        'Formulario «Cargar saldo» con la caja «Para vender saldo»: recarga directa con el monto en dólares y la nota, sin comprobante ni captura.',
        'Cargar saldo para vender: recarga directa, monto y nota.',
      ),
      capAgente(
        'super-caja-gerente',
        'es',
        '«Caja del Gerente» en su ficha: las tarjetas «Fondo para pagar (Bs.)» y «Saldo para vender (USD)», el historial en bolívares con cada pago y su tasa, la lista de cargas (bolívares, tasa, referencia y «Ver captura») y el botón «Descargar (CSV)».',
        'La caja del Gerente: solo vale lo que está en el sistema.',
      ),
      capAgente(
        'super-ciudad',
        'es',
        'Formulario de una ciudad con «Encendido», en qué se paga, el mínimo del cobro, el tope diario por conductor y la comisión del Gerente de Zona.',
        'El servicio se enciende por ciudad.',
      ),
      capAgente(
        'super-nombrar',
        'es',
        '«Nombrar al Gerente de Zona para vender saldo»: se busca su cuenta, se elige su ciudad y su dirección.',
        'Se nombra desde la cuenta del Gerente de Zona.',
      ),
      capAgente(
        'super-bienvenida',
        'es',
        'La bienvenida del Gerente con el enlace de su panel y los botones «Copiar mensaje para WhatsApp» y «Abrir WhatsApp con su número».',
        'Su bienvenida por WhatsApp, o para mandarla tú.',
      ),
      capAgente(
        'agente-entrar',
        'es',
        'Entrada del panel del Gerente de Zona en un celular: solo su número de celular y el botón «Recibir mi código».',
        'Entra solo con su celular.',
      ),
      capAgente(
        'super-fondo',
        'es',
        'Paso de confirmación de una anotación de fondo con el resumen y el botón «Confirmar».',
        'Anotar el fondo que le transferiste.',
      ),
      capAgente(
        'super-conciliacion',
        'es',
        'Conciliación del Gerente de Zona: fondo, lo que debe, lo que tiene en la mano, fondo recibido, pagado y vendido.',
        'La conciliación.',
      ),
      capAgente(
        'super-caja',
        'es',
        'Caja del Gerente de Zona para el equipo: lo vendido hoy, en la semana y en el mes, la comisión ganada (10 %), lo que falta liquidar, las liquidaciones y los cierres del día.',
        'Su caja y su liquidación semanal.',
      ),
      capAgente(
        'agente-caja',
        'es',
        '«Mi caja» en el panel del Gerente de Zona: lo vendido, el efectivo y el pago móvil, su fondo, la comisión ganada al 10 % y el botón «Cerrar el día».',
        'Lo que ve el Gerente en «Mi caja».',
      ),
    ],
    preguntas: [
      '¿Cómo enciendo el cobro en efectivo en una ciudad?',
      '¿Cómo le cargo saldo a un Gerente de Zona?',
      '¿Cómo cargo saldo si le pagué en bolívares?',
      '¿Qué diferencia hay entre el fondo para pagar y el saldo para vender?',
      '¿Cómo cargo el fondo cuando los bolívares los pone el propio Gerente?',
      '¿Cuánto dinero de Divoox debe tener un Gerente en la mano?',
      '¿Qué hago si sus pagos quedaron bloqueados?',
    ],
    pasos: [
      'Abre «Saldo de Gerentes de Zona», el primero del menú de Dinero (o toca «Cargar saldo a un Gerente» en el Resumen).',
      'Para cargarle saldo para vender, toca el botón rojo «Cargar saldo» en su fila, elige la caja «Para vender saldo», escribe el monto en dólares y una nota si quieres, toca «Revisar» y «Confirmar». Es una recarga directa: sin comprobante ni captura.',
      'Para cargarle el fondo para pagar conductores, elige la caja «Para pagar conductores» y la moneda, escribe el monto y la referencia, sube la captura del pago (obligatoria), toca «Revisar» y «Confirmar».',
      'Para ver cuánto dinero de Divoox tiene en la mano, abre su ficha y mira «Caja del Gerente». Revisa los pagos en revisión con «Sí coincide» o «No coincide».',
      'En «Ciudades», toca «Editar» en la ciudad, marca «Encendido», elige en qué se paga y guarda.',
      'En «Nombrar al Gerente de Zona para vender saldo», busca la cuenta del Gerente de esa zona, elige su ciudad y toca «Nombrar». Mándale la bienvenida si no salió sola.',
      'Para conciliar, mira en su ficha el fondo, lo que debe, su caja y sus movimientos.',
    ],
  },
  en: {
    id: 'divoox-agents',
    titulo:
      'Zone Manager balance. Load their balance, turn on a city, name the Zone Manager and reconcile',
    resumen:
      'The Zone Manager pays drivers’ earnings in cash and sells them balance. Here you turn the service on by city, name the Zone Manager to sell balance, record their float and reconcile.',
    explicacion: [
      'City verifications in the Manager panel (C-KYC-ZONA, Dec 15, 2026): the “Review verifications in their city” permission (kyc.revisar) starts off and is turned on per person under “Manager permissions,” logged in the audit trail. With it the “Verifications” tab appears: review and decide the ID, license, insurance and face of drivers in THEIR city; they only get what the robot could not approve, and the decision is signed with their name and “Zone Manager” or “Operations Manager.” The Zone Manager can pass the permission to their operations team.',
      'ONLY that zone’s Zone Manager sells balance, from their own account. First you name them Zone Manager (under “Zone Managers”), then here, under “Name the Zone Manager to sell balance.” A zone can have more than one Zone Manager when Richard names them; each one sells balance from their own account and earns 10% of what THEY sell and 15% of their direct team.',
      'Loading balance takes one tap: the red “Load balance” button is on every row of the list, at the top of the screen (you pick the Zone Manager), at the very top of their file (there it is called “Load float”), on the Summary (“Load balance for a Zone Manager”) and in search (type “load manager balance”). They all open the same form with “I transferred float to them” already selected.',
      '“To sell balance” is a DIRECT TOP-UP: the balance is digital and Divoox issues it, so there is no transfer to prove. Enter only the amount in dollars and, if you like, a note; tap “Review” and “Confirm.” No receipt or screenshot is asked for. It reaches their panel and app instantly and stays in their history and in the audit log with who loaded it, when, how much and the note. In their cash it shows as “Direct top-up (digital balance).”',
      '“To pay drivers” is real money you sent them: pick the currency you sent it in, enter the transfer reference and upload the payment screenshot. It’s required, nothing is recorded without it, and it stays in their cash with “View screenshot.” Where the day’s exchange rate applies, the form shows the conversion before you confirm.',
      'Who is providing the money? (C-FONDO-PROPIO-GERENTE): in Valencia, by contract, the Manager provides the bolívares to pay drivers from their own account. Only in that city, with the “To pay drivers” account, the form asks “Who is providing the money?” “Divoox sent it” is already selected and asks for the reference and the screenshot, as always. “The Manager, from their own account” asks only for the amount in bolívares and a required note: there is no screenshot because Divoox made no payment. Each load has a limit, shown next to the option: the city’s second-signature amount at today’s rate. If it lands exactly on that amount, it waits for another person’s signature.',
      'The Manager’s own fund is never counted as money Divoox sent. In the Manager’s cash it shows as “Manager’s own fund, no screenshot,” with who recorded it, the amount and the note, and the card at the top separates what Divoox put in from what the Manager put in. Payments use Divoox’s money first. A return to Divoox can’t come out of the Manager’s own fund. Paying each driver stays the same, with its screenshot and reference: that is the proof of the money. In other cities the option doesn’t show.',
      'Where drivers are paid in local currency, a Zone Manager has TWO accounts, each in its own currency: “Fund to pay drivers,” the local currency you sent them, loaded as is; and “Balance to sell (USD),” the dollars they sell to drivers at today’s rate. In the form you pick the account and the currency you sent it in. Each payment to a driver takes the driver’s earnings off the local-currency fund at that day’s rate, and the history shows each payment with its rate.',
      'Manager cash (in their file): one card per account, each with its history. Only what is in the system counts: a payment comes off the fund only if they marked it paid from their panel with a screenshot whose amount matches what had to be sent (or the driver confirmed it with their code). Payments that don’t match stay under review: open the screenshot and tap “It matches” or “Doesn’t match.” Each line opens its screenshot and “Download (CSV)” exports everything. An older transfer with no screenshot shows in red with “Upload screenshot.”',
      'If a Zone Manager holds Divoox money and payouts in their zone have waited over 24 hours, a red alert shows above “Zone Manager balance” and on the Summary. Call them: they have the money to pay.',
      'In “Mobile payment payouts” you see whether a payout was corrected or returned (C-RETIRO-CORREGIR-DATOS): who did it (the Zone Manager, their Operations Manager, or the driver), when, and which bank, ID number, or phone number it had before. View only. The driver reads the reason a Zone Manager writes when returning it; the reason you write when you cancel is a team note the driver doesn’t see.',
      'The Zone Manager pays out of a prepaid float: you transfer it outside the system and record it in their file with the receipt. Each driver payout lowers that float. Without float their panel won’t pay. When the float drops below the alert you set, the money team gets an email (one every 12 hours at most).',
      'Where drivers are paid in local currency, the balance to sell is PREPAID: it is loaded first and each sale takes it down (they sell 10 dollars and 10 come off their balance); if it isn’t enough, their panel won’t sell. Nothing is owed for balance sold. Their commission is paid as “Commission on the balance they sell” says, in “Cities,” “Edit”: “Added to their balance to sell every Monday” (the default), “We pay it separately” (the week’s settlement stays pending until you tap “Mark paid”) or “Discount when loading balance” (pays 90, gets 100 in the same load; the week earns no commission). Change it with nothing else to touch.',
      'Where drivers are paid in dollars, what they sell in balance becomes money they owe Divoox. It closes in two ways: “They handed me the cash from balance sold” (they gave it to you) or “What they owe for balance sold becomes their float” (no money moves: what they collected stays with them as float to pay out).',
      'The Zone Manager earns 10% of all the balance they sell, ONCE: they collect it in their register, keeping that share of the cash when they settle (Richard’s decision, Nov 30, 2026). They also earn 15% of what Divoox earns from their direct team, in their Zone Manager settlement. The 10% is never paid twice on the same sale. The 10% is the default in every city; change it per city under “Cities,” “Edit,” “Zone Manager commission,” and for one Zone Manager in their file (empty = their city’s).',
      'They sign in ONLY with their phone: at divoox.com/manager they enter their number, get a code on WhatsApp and type their 4-digit PIN (they create it the first time). No email or password. When named, they get a WhatsApp welcome with the panel link; if it isn’t sent automatically yet, the panel shows you the message with “Copy message for WhatsApp” and “Open WhatsApp with their number” so you can send it. They can add their panel to their phone’s home screen and it opens like an app. Their session lasts 12 hours at most and closes after 30 minutes without use.',
      'They also type the PIN to pay out, to sell, to reverse a sale and to close the day. After five wrong PINs in a row their panel locks and an alert is raised; reactivate it in their file, in the three dots, “Reactivate their payouts.”',
      'They can reverse one of their sales within its first 10 minutes, only if the driver hasn’t used that balance. After that, the team makes the correction.',
      'A mobile payment whose receipt never arrived (C-RECARGA-SIN-COMPROBANTE, Dec 30, 2026): the Manager can credit it from their phone, under “Top-ups,” with the “A driver paid me and it is not here” button. They enter the bolívares and the reference they see in their bank, upload the screenshot and confirm with their PIN. It is OFF until you turn it on under Money, in the country settings, with two limits: per top-up and per Manager in 24 hours. It won’t accept a reference already used anywhere in the country, nor a mobile payment they already sold to that driver for the same amount in the last 72 hours. Direct sales keep no reference, so they are compared by driver and amount. To start, the suggested limits are 5 dollars per top-up and 20 per Manager in 24 hours. The switch covers the whole country. Under “Recently handled” these top-ups say “Registered by the Manager, without the driver’s receipt”: check the screenshot. To stop it, turn the switch off: it cuts off at once.',
      'In their file, “Zone Manager register” shows sales today, this week and this month, in cash and by mobile payment, their commission earned and their day closings. Every Monday the previous week’s settlement is created: when they hand you what they sold (minus their 10%), tap “Mark paid” and enter the payment reference. That lowers what they owe.',
      '“To review,” above the list: unusual sales (three times their average or more), the same driver three times or more in 24 hours, low float and panels locked by PIN. Review each one and tap “Reviewed.”',
      'A float from $500 (change it per city under “Second signature from”) needs two people: the one who records it and ANOTHER who signs it under “Floats waiting for a second signature.” Check the receipt in the bank before signing.',
      'The service is off in each city until you turn it on under “Cities.” There you choose the payout currency (whole dollars, or bolivars at the day’s rate in Venezuela), the minimum cash-out and the daily limit per driver. A driver sees “Cash out” and “Zone Managers near you” only if their city is on and has its Zone Manager selling balance.',
      'Zone Manager limits: per payout, payouts per day, per sale, sales per day and balance sold not handed over. Each has a fixed maximum in the code that the panel shows next to the field.',
      'If they enter five wrong cash-out codes in a row, their payouts are locked. Reactivate them in their file, in the three dots, “Reactivate their payouts.” First check “What they did in their panel” to understand what happened.',
      'Suspending balance sales (in the three dots of their file) ends their session at once. Their float and ledger are kept. The file’s reconciliation says how much Divoox money they hold: their unused float plus what they collected for balance sold.',
      'Everything is recorded: each entry of yours in the team audit log, and each action in their panel (sign-ins, codes viewed, payouts, sales, failures) in their file, with the time and network address.',
      'No float, no payment (C-CAJA-SIN-NEGATIVO): the Zone Manager can only mark a withdrawal or a bolívar code as paid if their «Fund to pay drivers (Bs.)» covers it. If it doesn’t, the withdrawal keeps waiting, nothing is subtracted and they get «Not enough float to pay» on their phone; you get it in the bell with their name and how much is missing. Nobody pays out of their own pocket: top up their fund and they pay it. On their profile, «What Divoox owes in their zone» shows how many drivers have something to collect (what they have in their wallet plus the withdrawals waiting), the total in dollars and in bolívares at today’s rate, and the list by driver; next to it, «Fund left». If the fund doesn’t cover what is owed, it shows in red: that is the signal to top them up before drivers have to wait.',
      '«Alert me when the fund drops below (Bs.)», in the cash box on their profile: type the amount in bolívares and tap «Save». When their fund to pay drivers drops below it, it reaches the bell (once a day). Empty: the dollar alert from their limits is used, converted to bolívares at today’s rate.',
      'In «Cities», «Edit», there are two separate lines. «Cash is paid in»: the currency the driver receives when cashing out with their code (Dollars, or Bolívares at today’s rate). «Balance to sell»: the currency the Zone Manager sells balance in, as always (in bolívares, their balance to sell is prepaid). They can differ: for example, cash in bolívares and balance in dollars. If the Zone Manager holds their fund in one currency and the city pays cash in the other, their panel says so in red, won’t let them pay that code and you get it in the bell: fix the city or load their fund in the right currency.',
    ],
    capturas: [
      capAgente(
        'super-cargar-saldo',
        'en',
        'The “Load balance” form for balance to sell: a direct top-up with the amount in dollars and the note, no receipt or screenshot.',
        'Load balance to sell: a direct top-up, amount and note.',
      ),
      capAgente(
        'super-caja-gerente',
        'en',
        '“Manager cash” in their file: the account cards, each with its history, the list of transfers (reference and “View screenshot”) and the “Download (CSV)” button.',
        'Manager cash: only what is in the system counts.',
      ),
      capAgente(
        'super-ciudad',
        'en',
        'A city form with “On,” the payout currency, the minimum cash-out, the daily limit per driver and the Zone Manager commission.',
        'The service is turned on by city.',
      ),
      capAgente(
        'super-nombrar',
        'en',
        '“Name the Zone Manager to sell balance”: find their account, choose their city and address.',
        'Named from the Zone Manager’s account.',
      ),
      capAgente(
        'super-bienvenida',
        'en',
        'The Zone Manager’s welcome with their panel link and the “Copy message for WhatsApp” and “Open WhatsApp with their number” buttons.',
        'Their WhatsApp welcome, or for you to send.',
      ),
      capAgente(
        'agente-entrar',
        'en',
        'The Zone Manager panel sign-in on a phone: just their mobile number and the “Get my code” button.',
        'They sign in with their phone only.',
      ),
      capAgente(
        'super-fondo',
        'en',
        'The confirmation step of a float entry with the summary and the “Confirm” button.',
        'Record the float you transferred.',
      ),
      capAgente(
        'super-conciliacion',
        'en',
        'The Zone Manager’s reconciliation: float, what they owe, what they hold, float received, paid out and sold.',
        'The reconciliation.',
      ),
      capAgente(
        'super-caja',
        'en',
        'The Zone Manager register for the team: sales today, this week and this month, commission earned (10%), what is left to settle, the settlements and the day closings.',
        'Their register and weekly settlement.',
      ),
      capAgente(
        'agente-caja',
        'en',
        '“My register” in the Zone Manager panel: sales, cash and mobile payment, their float, the commission earned at 10% and the “Close the day” button.',
        'What the Zone Manager sees in “My register.”',
      ),
    ],
    preguntas: [
      'How much Divoox money should a Zone Manager have on hand?',
      'How do I turn on cash-out in a city?',
      'How do I load balance for a Zone Manager?',
      'How do I load the fund when the Manager provides the bolívares?',
      'What do I do if their payouts are locked?',
    ],
    pasos: [
      'Open “Zone Manager balance,” the first item in the Money menu (or tap “Load balance for a Zone Manager” on the Summary).',
      'To load balance to sell, tap the red “Load balance” button on their row, pick the “To sell balance” account, enter the amount in dollars and a note if you like, tap “Review” and “Confirm.” It’s a direct top-up: no receipt or screenshot.',
      'To load the fund to pay drivers, pick the “To pay drivers” account and the currency, enter the amount and the reference, upload the payment screenshot (required), tap “Review” and “Confirm.”',
      'To see how much Divoox money they hold, open their file and look at “Manager cash.” Review the payments under review with “It matches” or “Doesn’t match.”',
      'Under “Cities,” tap “Edit” on the city, check “On,” choose the payout currency and save.',
      'Under “Name the Zone Manager to sell balance,” find that zone’s Zone Manager account, choose their city and tap “Name.” Send them the welcome if it didn’t go out automatically.',
      'To reconcile, check the float, what they owe, their register and their activity in their file.',
    ],
  },
};

// ───────────────────────── C-RASTRO: el rastro de actividad (22 nov 2026) ─────────────────────────
const capRastro = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({
  archivo: `rastro-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const rastroActividad: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'activity-trail',
    titulo:
      'Rastro de actividad: qué hizo cada cuenta, cómo fue cada viaje y dónde se quedan los registros',
    resumen:
      'Cómo ver de dónde vino el alta de una cuenta y en qué paso quedó, leer la línea de tiempo de un viaje con minutos y kilómetros, y usar el embudo de registro.',
    explicacion: [
      'En la ficha de un conductor o de un cliente, la sección «Actividad» dice cuándo se creó la cuenta, desde qué app y versión, si fue en Android, iPhone o navegador, y el país y la ciudad aproximados según la red. No se guarda la dirección de internet de la persona.',
      'Debajo, «Registro» muestra cada paso en el orden en que lo hace la persona, con uno de tres estados: «Hecho» en verde, «Pendiente» en ámbar y «No le toca» en gris (por ejemplo, el teléfono donde no se pide). Cada paso se lee de su fuente real: las fotos, los papeles, el vehículo, lo que aprobó el equipo y la primera conexión. Así se sabe a quién llamar y qué pedirle.',
      'El correo y el teléfono salen tapados. El ojito los muestra completos y deja anotado quién los vio.',
      'En Verificaciones, la pestaña «Sin enviar» junta a los conductores y dueños de comercio que crearon su cuenta y todavía no mandan sus fotos, del más nuevo al más viejo, con hace cuánto se registraron. Ahí no hay nada que aprobar: sirve para saber quién se quedó a medias. El contador dice el número exacto.',
      'La «Línea de tiempo» junta lo demás: fotos que subió y qué dijo la comprobación automática, decisiones del equipo con el nombre de quien las tomó, vehículos, habilitaciones, viajes, pedidos y conversaciones con soporte. Los viajes y pedidos llevan su enlace a la ficha.',
      'En la ficha de un viaje o de un pedido, la línea de tiempo dice cuánto pasó entre un paso y el siguiente y cuántos metros se movió el conductor entre ellos. Si el viaje se canceló o el conductor lo soltó, sale el motivo. En el mapa, los puntos grises numerados dicen dónde estaba el conductor en cada paso.',
      'El «Embudo de registro» (menú, grupo Personas) cuenta cuántas personas llegan a cada paso y marca en ámbar el paso donde se queda la mayoría. Se puede ver por app, por fechas, por país y por zona. Solo cuenta cuentas reales.',
      'Los tres primeros pasos del embudo pasan antes de que exista la cuenta: son contadores, sin saber quién es la persona. Las cuentas creadas antes del 22 de noviembre de 2026 no tienen guardado de dónde vino el alta.',
      'Desde el 23 de noviembre de 2026 el correo no frena el registro: la cuenta queda hecha con el celular confirmado por código, y la app le pide confirmar el correo con una franja que no estorba. Por eso la confirmación del correo va al final de los pasos, nunca sale como «Le falta» y, si falta, la ficha dice aparte «Correo por confirmar (no frena)». Si el correo rebotó, dice «El correo rebotó (no frena)»: pídele a la persona que lo corrija en su app, o corrígelo tú desde los tres puntos del correo. En el embudo, el correo no cuenta para «Se quedaron aquí». Donde el código del celular no tiene por dónde salir, la app del cliente sigue pidiendo el correo confirmado para pedir, como antes.',
    ],
    capturas: [
      capRastro(
        'actividad',
        'es',
        'Sección «Actividad» de la ficha de un conductor con el alta, la app, la red aproximada, los pasos del registro y la línea de tiempo.',
        'La actividad de una cuenta: de dónde vino, qué pasos dio y cuál le falta.',
      ),
      capRastro(
        'viaje',
        'es',
        'Ficha de un viaje con la tarjeta de tiempos y la línea de tiempo con los minutos y los kilómetros entre cada paso.',
        'Cada paso del viaje con su hora, el tiempo y la distancia desde el paso anterior.',
      ),
      capRastro(
        'embudo',
        'es',
        'Pantalla «Embudo de registro» con los filtros, la tabla de pasos y la marca en el paso donde se queda la mayoría.',
        'El embudo: cuántas personas llegan a cada paso y dónde se quedan.',
      ),
    ],
    preguntas: [
      '¿Cómo sé desde qué app se registró alguien?',
      '¿En qué paso del registro se quedó un conductor?',
      '¿Cuánto tardó el conductor en llegar?',
      '¿Dónde abandonan el registro?',
      '¿Quién se registró y no ha enviado sus fotos?',
    ],
    pasos: [
      'Abre la ficha del conductor o del cliente y baja a «Actividad».',
      'Lee «Le falta» para saber cuál es su siguiente paso.',
      'Para un viaje, abre su ficha y mira la línea de tiempo y el mapa.',
      'Para el embudo, entra a «Embudo de registro», elige la app y las fechas.',
    ],
  },
  en: {
    id: 'activity-trail',
    titulo: 'Activity trail: what each account did, how each ride went and where sign-ups stop',
    resumen:
      'How to see where an account signed up from and which step it stopped at, read a ride timeline with minutes and distance, and use the sign-up funnel.',
    explicacion: [
      'On a driver or customer file, the “Activity” section shows when the account was created, from which app and version, whether it was Android, iPhone or a browser, and the approximate country and city based on the network. The person’s internet address is not stored.',
      'Below it, “Sign-up” lists every step in the order the person takes it, with one of three statuses: “Done” in green, “Pending” in amber and “Not required” in gray (for example, the phone number where it isn’t requested). Each step is read from its real source: photos, documents, the vehicle, what the team approved and the first time online. That tells you who to call and what to ask for.',
      'Email and phone are partly hidden. The eye icon shows them in full and records who viewed them.',
      'In Verifications, the “Not submitted” tab lists drivers and store owners who created their account and haven’t sent their photos yet, newest first, with how long ago they signed up. There is nothing to approve there: it shows who stopped halfway. The counter shows the exact number.',
      'The “Timeline” gathers everything else: photos uploaded and what the automatic check said, team decisions with the name of who made them, vehicles, service access, rides, orders and support conversations. Rides and orders link to their file.',
      'On a ride or order file, the timeline shows how long passed between one step and the next and how far the driver moved between them. If the ride was canceled or released, the reason is shown. On the map, the numbered gray dots show where the driver was at each step.',
      'The “Sign-up funnel” (menu, People group) counts how many people reach each step and flags in amber the step where most people stop. You can view it by app, dates, country and zone. Only real accounts are counted.',
      'The first three funnel steps happen before the account exists: they are counters, with no way to know who the person is. Accounts created before November 22, 2026 have no stored sign-up origin.',
      'Since November 23, 2026, email no longer blocks sign-up: the account is complete once the cell phone is confirmed with a code, and the app asks for the email confirmation with a banner that doesn’t get in the way. That’s why email confirmation is the last step, never shows as “Still missing,” and, if pending, the file shows “Email to confirm (doesn’t block)” on its own. If the email bounced, it says “The email bounced (doesn’t block)”: ask the person to fix it in their app, or fix it yourself from the three dots next to the email. In the funnel, email doesn’t count toward “Stopped here.” Where the phone code has no way to go out, the customer app still asks for a confirmed email to order, as before.',
    ],
    capturas: [
      capRastro(
        'actividad',
        'en',
        'The “Activity” section of a driver file with sign-up, app, approximate network, sign-up steps and timeline.',
        'An account’s activity: where it came from, which steps it took and which one is missing.',
      ),
      capRastro(
        'viaje',
        'en',
        'A ride file with the times card and the timeline showing minutes and distance between each step.',
        'Each ride step with its time, and the time and distance from the previous step.',
      ),
      capRastro(
        'embudo',
        'en',
        'The “Sign-up funnel” screen with filters, the steps table and the flag on the step where most people stop.',
        'The funnel: how many people reach each step and where they stop.',
      ),
    ],
    preguntas: [
      'How do I know which app someone signed up from?',
      'Which sign-up step did a driver stop at?',
      'How long did the driver take to arrive?',
      'Where do people drop out of sign-up?',
      'Who signed up and hasn’t sent their photos?',
    ],
    pasos: [
      'Open the driver or customer file and scroll to “Activity.”',
      'Read “Still missing” to know their next step.',
      'For a ride, open its file and check the timeline and the map.',
      'For the funnel, go to “Sign-up funnel,” then choose the app and dates.',
    ],
  },
};

// ───────── C-GASTOS-ENVIOS: la sección «Gastos» (2 dic 2026) ─────────
const gastosEnvios: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'sending-costs',
    titulo: 'Gastos: cuánto cuestan los envíos y cómo cuadran con la factura',
    resumen:
      'Cómo leer lo que se gasta hoy, en la semana, en el mes y en el periodo de factura en WhatsApp, SMS, correo, avisos al celular, inteligencia artificial y gastos fijos, qué sale gratis y cómo se cuadra contra la factura real.',
    explicacion: [
      '«Gastos» está en el menú, en el grupo de Sistema y configuración. Solo calcula: cuenta lo que ya se envió y lo multiplica por la tarifa de cada proveedor. Nunca frena un mensaje ni le pone tope.',
      'Arriba van cuatro tarjetas: hoy, esta semana, este mes y el periodo de factura. Cada una suma los envíos y la parte que le toca de los gastos fijos. Al tocar una tarjeta, el detalle de abajo cambia a ese periodo.',
      'El detalle dice cada canal, el tipo de mensaje, el mercado o país, cuántos salieron, la tarifa y el costo. WhatsApp se cobra por mensaje entregado, según su categoría (código de verificación, aviso de utilidad, promoción o respuesta de soporte) y el país de quien lo recibe. Lo que todavía no tiene confirmación de entrega se ve aparte y no se cobra hasta entregarse.',
      'Lo que sale gratis: lo que la persona nos escribe por WhatsApp nunca se cobra. Las respuestas de texto dentro de las 24 horas son gratis hasta 1.000 por mes en cada número, y desde la 1.001 se cobran. Las plantillas de utilidad mandadas con la ventana abierta se cobran desde el 1 de octubre de 2026. El correo va incluido en el plan del sitio y los avisos al celular no cobran por envío.',
      'El cuadre pone cada factura real al lado de lo que calcula el sistema para esos mismos días. Si no cuadra, dice la diferencia. Las razones más comunes: mensajes entregados cuya confirmación no llegó, mensajes enviados desde la app de WhatsApp Business o el administrador de Meta, impuestos del país de la tarjeta, y que Meta corta el día con la zona horaria de su cuenta.',
      'En «Tarifas, fijos y facturas» se cambia la tabla de Meta cuando publique otra, las tarifas de SMS por proveedor y país, los gastos fijos (por mes, por año o una sola vez), las facturas reales y el inicio del periodo de factura. Lo que se escribe queda guardado como borrador hasta tocar «Guardar». «Volver a las tarifas oficiales» pone otra vez las de Meta y Twilio con que nació la sección.',
      'Debajo del detalle va «WhatsApp según Meta (oficial)»: lo que Meta dice que cobró, por categoría, precio y país, leído directo de su cuenta. Es el número de la factura. Si no coincide con lo que anotó Divoox, sale un aviso en rojo; lo más común es el sitio de pruebas, que usa el mismo número de WhatsApp, o mensajes mandados desde el administrador de Meta. Meta se consulta cada diez minutos como mucho.',
      'Los días se cortan a la medianoche de la zona de la cuenta de Meta (Nueva York), igual que la factura. Si Meta cambia la zona de la cuenta, se cambia en «Tarifas, fijos y facturas».',
      'Mirar esta sección no escribe nada en la base.',
    ],
    capturas: [
      {
        archivo: 'gastos-resumen-es.webp',
        alt: 'Sección «Gastos» con las tarjetas de hoy, la semana, el mes y el periodo de factura, y el detalle del mes por canal, tipo y mercado.',
        pie: 'Lo gastado por periodo y el detalle de cada envío.',
      },
      {
        archivo: 'gastos-cuadre-es.webp',
        alt: 'Las tarjetas «Lo que sale gratis» y «Cuadre contra la factura» con una factura de ejemplo de WhatsApp.',
        pie: 'Lo que no se cobra y el cuadre contra la factura real.',
      },
      {
        archivo: 'gastos-tarifas-es.webp',
        alt: 'El editor de tarifas con el inicio del periodo de factura, los gastos fijos, las facturas, los SMS por país y la tabla de WhatsApp por mercado.',
        pie: 'Las tarifas, los gastos fijos y las facturas se cambian aquí.',
      },
    ],
    preguntas: [
      '¿Cuánto estamos gastando en WhatsApp?',
      '¿Se cobran las conversaciones por WhatsApp?',
      '¿Por qué la factura de Meta no cuadra?',
      '¿Dónde anoto un gasto fijo nuevo?',
    ],
    pasos: [
      'En el menú, entra a «Gastos».',
      'Toca el periodo que quieres ver: hoy, semana, mes o factura.',
      'Baja a «Cuadre contra la factura» para compararlo con lo cobrado.',
      'Para anotar una factura o cambiar una tarifa, abre «Tarifas, fijos y facturas» y toca «Guardar».',
    ],
  },
  en: {
    id: 'sending-costs',
    titulo: 'Costs: what sending costs and how it matches the invoice',
    resumen:
      'How to read what is spent today, this week, this month and in the billing period on WhatsApp, SMS, email, phone notifications, artificial intelligence and fixed costs, what is free, and how it is checked against the actual invoice.',
    explicacion: [
      '“Costs” is in the menu, in the System and configuration group. It only calculates: it counts what was already sent and multiplies it by each provider’s rate. It never holds back or caps a message.',
      'At the top there are four cards: today, this week, this month and the billing period. Each adds up the messages sent and its share of fixed costs. Tap a card to switch the breakdown below to that period.',
      'The breakdown shows each channel, the message type, the market or country, how many went out, the rate and the cost. WhatsApp charges per delivered message, by category (verification code, utility notice, promotion or support reply) and the recipient’s country. Messages still without delivery confirmation are shown separately and are not charged until delivered.',
      'What is free: messages people write to us on WhatsApp are never charged. Free-form replies within 24 hours are free up to 1,000 per month per number, and charged from the 1,001st. Utility templates sent while the window is open are charged since October 1, 2026. Email is included in the site plan, and phone notifications have no per-message charge.',
      'The check puts each actual invoice next to what the system calculates for those same days. If it doesn’t match, it shows the difference. The most common reasons: delivered messages whose confirmation never arrived, messages sent from the WhatsApp Business app or Meta’s manager, taxes in the card’s country, and Meta cutting days by its account’s time zone.',
      'In “Rates, fixed costs and invoices” you can update Meta’s table when it publishes a new one, SMS rates by provider and country, fixed costs (monthly, yearly or one time), actual invoices and the billing period start. What you type is kept as a draft until you tap “Save.” “Back to the official rates” restores the Meta and Twilio rates the section started with.',
      'Below the breakdown is “WhatsApp according to Meta (official)”: what Meta says it charged, by category, pricing and country, read straight from its account. That is the invoice figure. If it doesn’t match what Divoox recorded, a red notice appears; the usual causes are the test site, which uses the same WhatsApp number, or messages sent from Meta’s manager. Meta is queried at most every ten minutes.',
      'Days are cut at midnight in the Meta account’s time zone (New York), just like the invoice. If Meta changes the account’s time zone, update it in “Rates, fixed costs and invoices.”',
      'Viewing this section writes nothing to the database.',
    ],
    capturas: [
      {
        archivo: 'gastos-resumen-en.webp',
        alt: 'The “Costs” section with today, this week, this month and billing period cards, and the month’s breakdown by channel, type and market.',
        pie: 'Spending by period and the breakdown of every message.',
      },
      {
        archivo: 'gastos-cuadre-en.webp',
        alt: 'The “What’s free” and “Check against the invoice” cards with a sample WhatsApp invoice.',
        pie: 'What isn’t charged and the check against the actual invoice.',
      },
      {
        archivo: 'gastos-tarifas-en.webp',
        alt: 'The rates editor with the billing period start, fixed costs, invoices, SMS by country and the WhatsApp table by market.',
        pie: 'Rates, fixed costs and invoices are changed here.',
      },
    ],
    preguntas: [
      'How much are we spending on WhatsApp?',
      'Are WhatsApp conversations charged?',
      'Why doesn’t Meta’s invoice match?',
      'Where do I record a new fixed cost?',
    ],
    pasos: [
      'In the menu, go to “Costs.”',
      'Tap the period you want: today, week, month or billing.',
      'Scroll to “Check against the invoice” to compare it with what was charged.',
      'To record an invoice or change a rate, open “Rates, fixed costs and invoices” and tap “Save.”',
    ],
  },
};

// ───────── C-GASTOS-CONECTADOS: lo que se debe a cada proveedor (1 ene 2027) ─────────
const gastosProveedores: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'provider-costs',
    titulo: 'Gastos: cuánto se debe a cada proveedor y qué se cobra pronto',
    resumen:
      'Cómo leer el total del mes, qué necesita atención, de dónde sale el dato de cada proveedor, y cómo anotar la tarjeta, el tope y la fecha de cobro para que el sistema avise a tiempo.',
    explicacion: [
      'Al abrir «Gastos», lo primero es el total del mes: la suma de todos los proveedores y de los gastos fijos. Un gasto por año cuenta un doceavo cada mes, y un pago de una sola vez va aparte. Si de un proveedor todavía no hay dato, su nombre sale debajo del total: ese monto no está sumado.',
      '«Necesita atención» junta lo urgente: un pago que no pasó, un servicio que llegó al 50, 80 o 100 % de su tope, un saldo bajo, un día al doble de lo normal, los cobros de los próximos tres días y el servicio de más gasto que todavía no tiene tope.',
      '«Por proveedor» dice cuánto va cada uno y de dónde sale el dato. «Conexión directa» lo dice el mismo proveedor. «Contador propio» y «Estimado» salen de lo que Divoox cuenta, por la tarifa. «Falta un permiso de lectura» quiere decir que el sistema está listo, pero falta una llave con permiso de lectura. «Encendido, esperando el primer dato» quiere decir que el permiso ya está y el proveedor todavía no publica: no hay que hacer nada. «No contestó» muestra el último dato que se leyó, con su hora. «Anotado a mano» es un gasto fijo.',
      'Cada proveedor se consulta como mucho cada diez minutos; Cloudflare y Google Cloud, cada hora, porque ellos mismos publican su gasto con atraso. En un servicio prepago, lo gastado se mide por lo que baja el saldo; una recarga no cuenta como gasto.',
      'Google Cloud publica su gasto con horas o un día de atraso. Por eso su cifra dice «Parcial», con los días que ya trae. Mientras llega el primer dato se ve la estimación de mapas, y Google sigue en «Falta sumar», porque una estimación no es su factura. Si un día no contesta, se queda la última cifra leída del mes, con su hora.',
      '«Mapas de Google, estimado» no es la factura: son nuestras consultas por la tarifa oficial, y el cobro real puede ser mayor.',
      'El tope se cambia en la misma tabla: tócalo, escribe el monto y guarda. Vacío lo quita. La tarjeta, la próxima fecha de cobro y el último pago se anotan en «Tarifas, fijos y facturas». De la tarjeta se escriben solo los últimos cuatro números, o «PayPal»: el sistema rechaza un número más largo. Con una sola fecha de cobro, las siguientes se cuentan solas.',
      'Los avisos llegan por correo a quien del equipo recibe los de dinero, una sola vez por cada cosa. Un pago rechazado, un saldo bajo y el 100 % del tope van también por mensaje de texto: tres avisos al día como mucho, y cada uno le llega a todo el equipo que recibe los de dinero. Si además encendiste «Avisarme también fuera del panel», te llegan a ese celular o computadora. Cuando recargas o pagas, el aviso queda listo para la próxima vez.',
      '«Límites que nos pusimos» es la lista de frenos puestos por nosotros para que un error o un abuso no dispare la cuenta: mapas, inteligencia artificial y mensajes. Cada tarjeta dice cuánto es el límite, qué se ve en la app si se alcanza, qué evita, desde cuándo está y dónde se cambia. Aquí no se cambia ninguno.',
      'Los límites nuestros se leen del sistema, así que siempre son los que valen. Los de Google dicen «Anotado a mano», con la fecha en que alguien los comprobó: si se cambian en Google, hay que pedir que se pongan al día aquí. Lo usado hoy solo sale cuando tenemos contador propio. El aviso de gasto de Google avisa por correo, pero no corta nada.',
      'Esta pantalla solo mira: no paga, no recarga y no frena ningún servicio.',
    ],
    capturas: [
      {
        archivo: 'gastos-proveedores-es.webp',
        alt: 'El total del mes en rojo, la lista «Necesita atención» y la tabla «Por proveedor» con datos de ejemplo.',
        pie: 'Cuánto va el mes, qué necesita atención y cada proveedor.',
      },
      {
        archivo: 'gastos-cobros-es.webp',
        alt: 'Las tarjetas «Próximos cobros», «Cómo avisa» y «Mapas de Google, estimado» con datos de ejemplo.',
        pie: 'Lo próximo que se cobra, cómo avisa y la estimación de mapas.',
      },
      {
        archivo: 'gastos-limites-es.webp',
        alt: 'Las tarjetas de «Límites que nos pusimos» en el grupo de mapas, con lo usado hoy de ejemplo.',
        pie: 'Cada límite: cuánto es, qué pasa si se llega y dónde se cambia.',
      },
    ],
    preguntas: [
      '¿Cuánto debemos este mes?',
      '¿Cuándo se cobra cada servicio y a qué tarjeta?',
      '¿Por qué un proveedor dice «Falta un permiso de lectura»?',
      '¿Cómo pongo un tope para que me avise?',
      '¿Qué límites nos pusimos y qué pasa si se llega a uno?',
    ],
    pasos: [
      'En el menú, entra a «Gastos».',
      'Mira «Necesita atención».',
      'En «Por proveedor», toca «Falta permiso» para ver lo que falta.',
      'Toca el tope de un servicio para cambiarlo.',
      'En «Límites que nos pusimos», toca «Mapas», «Inteligencia artificial» o «Mensajes».',
      'Para anotar tarjeta o fecha de cobro, abre «Tarifas, fijos y facturas» y toca «Guardar».',
    ],
  },
  en: {
    id: 'provider-costs',
    titulo: 'Costs: what is owed to each provider and what is due soon',
    resumen:
      'How to read the month’s total, what needs attention, where each provider’s figure comes from, and how to enter the card, limit and billing date so the system alerts you in time.',
    explicacion: [
      'When you open “Costs,” the first thing you see is the month’s total: the sum of every provider and fixed cost. A yearly cost counts one twelfth each month, and a one-time payment is shown separately. If a provider has no figure yet, its name appears below the total: that amount is not included.',
      '“Needs attention” brings together what is urgent: a payment that failed, a service that reached 50, 80 or 100% of its limit, a low balance, a day at twice the normal spend, charges due in the next three days, and the highest-spending service that has no limit yet.',
      '“By provider” shows how much each one has reached and where the figure comes from. “Direct connection” comes from the provider itself. “Our own count” and “Estimated” come from what Divoox counts, at the published rate. “Needs read permission” means the system is ready but a key with read permission is missing. “On, waiting for the first figure” means the permission is in place and the provider has not published yet: nothing to do. “No answer” shows the last figure that was read, with its time. “Entered by hand” is a fixed cost.',
      'Each provider is checked at most every ten minutes; Cloudflare and Google Cloud every hour, because they publish their own spending with a delay. For a prepaid service, spending is measured by how much the balance drops; a top-up does not count as spending.',
      'Google Cloud publishes its spending hours or a day late. That is why its figure says “Partial,” with the days it covers so far. Until the first figure arrives you see the maps estimate, and Google stays under “Not included yet,” because an estimate is not its bill. If it does not answer one day, the latest figure of the month stays, with its time.',
      '“Google Maps, estimated” is not the invoice: it is our own requests at the official rate, and the actual charge may be higher.',
      'Change a limit right in the table: tap it, type the amount and save. Leave it empty to remove it. The card, next charge date and last payment are entered in “Rates, fixed costs and invoices.” For the card, type only the last four digits, or “PayPal”: the system rejects anything longer. Enter one charge date and the following ones are worked out automatically.',
      'Alerts go by email to the team members who receive money notices, once per event. A declined payment, a low balance and 100% of a limit also go by text message: three alerts a day at most, and each one reaches everyone on the team who gets money notices. If you also turned on “Also notify me outside the dashboard,” you get them on that phone or computer. Once you top up or pay, the alert is ready for next time.',
      '“Limits we set for ourselves” lists the stops we put in place so a bug or abuse doesn’t run up the bill: maps, artificial intelligence and messages. Each card shows the limit, what people see in the app if it is reached, what it prevents, since when it has been there and where to change it. None can be changed here.',
      'Our own limits are read from the system, so they are always the ones in force. Google’s say “Entered by hand,” with the date someone checked them: if they change in Google, ask for them to be updated here. Today’s usage appears only when we have our own counter. Google’s spending alert sends an email, but it stops nothing.',
      'This screen is read-only: it doesn’t pay, top up or stop any service.',
    ],
    capturas: [
      {
        archivo: 'gastos-proveedores-en.webp',
        alt: 'The month’s total in red, the “Needs attention” list and the “By provider” table with sample data.',
        pie: 'The month so far, what needs attention and each provider.',
      },
      {
        archivo: 'gastos-cobros-en.webp',
        alt: 'The “Upcoming charges,” “How it alerts you” and “Google Maps, estimated” cards with sample data.',
        pie: 'What is due next, how it alerts you and the maps estimate.',
      },
      {
        archivo: 'gastos-limites-en.webp',
        alt: 'The “Limits we set for ourselves” cards in the maps group, with sample usage for today.',
        pie: 'Each limit: how much it is, what happens if it is reached and where to change it.',
      },
    ],
    preguntas: [
      'How much do we owe this month?',
      'When is each service charged, and to which card?',
      'Why does a provider say “Needs read permission”?',
      'How do I set a limit so it alerts me?',
      'Which limits did we set for ourselves, and what happens if one is reached?',
    ],
    pasos: [
      'In the menu, go to “Costs.”',
      'Check “Needs attention.”',
      'Under “By provider,” tap “Needs permission” to see what is missing.',
      'Tap a service’s limit to change it.',
      'Under “Limits we set for ourselves,” tap “Maps,” “Artificial intelligence” or “Messages.”',
      'To enter a card or billing date, open “Rates, fixed costs and invoices” and tap “Save.”',
    ],
  },
};

// ───────── C-HISTORIAL-COMUNICACIONES: la pestaña «Mensajes» de la ficha (2 dic 2026) ─────────
const mensajesCuenta: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'user-messages-history',
    titulo: 'Mensajes: todo lo que se le envió a una persona y lo que se conversó con ella',
    resumen:
      'Cómo ver, en la ficha de un cliente, un conductor, un comercio o un Gerente de Zona, cada correo, SMS, WhatsApp, aviso al celular, conversación de soporte, ticket y chat del pedido, en una sola lista.',
    explicacion: [
      'En la ficha de cada persona hay una pestaña «Mensajes». Se abre tocando su título. Junta en una sola lista, del más nuevo al más viejo, todo lo que Divoox le mandó y todo lo que se habló con ella: correos, SMS, WhatsApp, avisos al celular, el chat de soporte con Camila o con el equipo, los tickets y el chat de sus pedidos y viajes.',
      'Cada mensaje dice el canal, si se le envió o si lo escribió ella, quién lo mandó (Divoox, Camila, Soporte, la persona o la otra parte del pedido), la fecha y la hora, y cómo quedó: enviado, entregado, leído, no salió o rebotó. Los tickets y el chat del pedido llevan su referencia.',
      'Los botones de arriba filtran por canal. Por ejemplo, «Correo» deja solo los correos. Un texto largo se ve cortado; «Ver el texto completo» lo abre entero.',
      'Por seguridad, los códigos para entrar o confirmar el celular y los enlaces que llevan una llave se ven tapados con puntos. Nadie del equipo puede entrar a una cuenta con lo que ve aquí.',
      'Los correos y el texto de los SMS se guardan desde el 2 de diciembre de 2026. Un SMS de antes dice «texto no guardado». Los avisos al celular se ven por 30 días. Si la persona borra su cuenta, sus mensajes se borran con ella.',
      'Mirar esta pestaña no cambia nada ni le avisa a la persona.',
    ],
    capturas: [
      {
        archivo: 'mensajes-cuenta-todo-es.webp',
        alt: 'Pestaña «Mensajes» de la ficha de una clienta de El Vigía con avisos al celular, chat del pedido, WhatsApp, correo, chat de soporte, tickets y un SMS con el código tapado.',
        pie: 'Todo lo que se le envió y lo que se conversó con la persona, del más nuevo al más viejo.',
      },
      {
        archivo: 'mensajes-cuenta-filtro-es.webp',
        alt: 'Pestaña «Mensajes» con el filtro «Correo» elegido y el recibo de un pedido abierto completo.',
        pie: 'El filtro por canal y el texto completo de un correo.',
      },
    ],
    preguntas: [
      '¿Qué correos se le mandaron a un cliente?',
      '¿Le llegó el código por SMS a un conductor?',
      '¿Qué le dijo Camila a esta persona?',
      '¿Qué se habló en el chat de un pedido?',
    ],
    pasos: [
      'Abre la ficha de la persona: cliente, conductor o comercio.',
      'Toca «Mensajes».',
      'Elige un canal arriba si buscas algo en particular.',
      'Toca «Ver el texto completo» para leer un mensaje largo.',
    ],
  },
  en: {
    id: 'user-messages-history',
    titulo: 'Messages: everything sent to a person and every conversation with them',
    resumen:
      'How to see, on a customer, driver, store or Zone Manager file, every email, SMS, WhatsApp, phone notification, support conversation, ticket and order chat in one list.',
    explicacion: [
      'Every person’s file has a “Messages” tab. Tap its title to open it. It gathers in one list, newest first, everything Divoox sent them and every conversation with them: emails, SMS, WhatsApp, phone notifications, support chat with Camila or the team, tickets, and the chat of their orders and rides.',
      'Each message shows the channel, whether it was sent to them or written by them, who sent it (Divoox, Camila, Support, the person or the other party of the order), the date and time, and how it ended up: sent, delivered, read, not sent or bounced. Tickets and order chats show their reference.',
      'The buttons at the top filter by channel. For example, “Email” shows only emails. Long text is cut short; “Show full text” opens it in full.',
      'For security, sign-in and phone confirmation codes, and links that carry a key, are hidden with dots. No one on the team can get into an account with what they see here.',
      'Emails and SMS text are saved starting December 2, 2026. An earlier SMS says “text not saved.” Phone notifications are kept for 30 days. If the person deletes their account, their messages are deleted with it.',
      'Viewing this tab changes nothing and doesn’t notify the person.',
    ],
    capturas: [
      {
        archivo: 'mensajes-cuenta-todo-en.webp',
        alt: 'The “Messages” tab on a Novi, Michigan customer file with phone notifications, order chat, WhatsApp, email, support chat, tickets and an SMS with the code hidden.',
        pie: 'Everything sent to the person and every conversation with them, newest first.',
      },
      {
        archivo: 'mensajes-cuenta-filtro-en.webp',
        alt: 'The “Messages” tab with the “Email” filter selected and an order receipt opened in full.',
        pie: 'The channel filter and the full text of an email.',
      },
    ],
    preguntas: [
      'Which emails were sent to a customer?',
      'Did a driver get the SMS code?',
      'What did Camila tell this person?',
      'What was said in an order chat?',
    ],
    pasos: [
      'Open the person’s file: customer, driver or store.',
      'Tap “Messages.”',
      'Pick a channel at the top if you’re looking for something specific.',
      'Tap “Show full text” to read a long message.',
    ],
  },
};

// ───────────────────── Saldo de restaurantes (C-SALDO-RESTAURANTE, 22 nov 2026) — Venezuela ─────────

const capSaldoRest = (idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `saldo-restaurantes-super-${idioma}.webp`,
  alt,
  pie,
});

// C-QUIEN-PAGA-VIAJES (23 nov 2026): la palanca de quién paga la comisión de Divoox en los viajes.
const capQuienPaga = (idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `quien-paga-viajes-super-${idioma}.webp`,
  alt,
  pie,
});

const quienPagaViajes: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'who-pays-ride-fee',
    titulo: '¿Quién paga la comisión de Divoox en los viajes?',
    resumen:
      'La palanca que decide quién carga la comisión de Divoox en Moto y Carro: el conductor (como siempre), el cliente (tarifa de servicio aparte y a la vista) o mitad y mitad. Por país y, si hace falta, por ciudad. Venezuela está en «cliente».',
    explicacion: [
      'El porcentaje de Divoox no se toca aquí: sale de la política de comisión del país (hoy 10 % en Venezuela). Esta palanca solo dice quién lo paga. Con «conductor», el pasajero paga el precio del viaje y la comisión sale de la ganancia del conductor. Con «cliente», al precio se le suma una línea aparte, «Tarifa de servicio de Divoox», y el conductor se queda con el viaje completo. Con «mitad», el pasajero paga la mitad como tarifa y la otra mitad sale de la ganancia del conductor.',
      'Como en Venezuela el pasajero paga en la mano o por pago móvil, la tarifa la cobra el conductor junto con el viaje y su saldo prepago entrega a Divoox la comisión entera al terminar. Su app se lo dice antes de aceptar: «Cobras 2,20 · 2,00 son tuyos · 0,20 son de Divoox». En el libro, la parte del pasajero queda como «tarifa de servicio del cliente» y la del conductor como «comisión»: no se mezclan.',
      'Cada viaje guarda el valor con que se cotizó. Cambiar la palanca vale para los viajes que se piden desde ese momento; los que ya están en curso siguen como empezaron. Cada cambio queda en la auditoría de Dinero con tu nombre, el valor de antes y el de después.',
      'Solo ven la tarifa los pasajeros con la app que la muestra en su línea (la de hoy y la web). Quien todavía tiene una app vieja sigue viajando como siempre, con el conductor pagando la comisión: nunca se cobra una tarifa que la persona no puede ver. Los envíos de paquetes no llevan tarifa. Donde no hay comisión del saldo (Estados Unidos hoy) la palanca no cambia nada.',
      'Una ciudad puede tener su propia regla: elige la ciudad y el valor. «Como el resto del país» le quita la regla propia y vuelve a seguir la del país.',
      'Una regla también puede ser de un solo servicio (Moto o Carro): elige el servicio. El Vigía tiene una desde el 25 nov 2026, «conductor» SOLO en Moto (Carro sigue como el resto de Venezuela). Allí el pasajero de Moto paga el precio del tabulador de la calle (los precios de la zona, en Viajes) y Divoox saca su 10 % de ese precio, del saldo del conductor; en Viajes, cada ruta dice cuánto le queda al conductor, de día y de noche (C-TABULADOR-VIGIA).',
    ],
    capturas: [
      capQuienPaga(
        'es',
        'La pantalla Dinero del panel de operaciones en el bloque «¿Quién paga la comisión de Divoox en los viajes?»: la regla vigente (VE, todo el país, cliente), el país, la ciudad, las tres opciones, el ejemplo con un viaje de 2,00 y el botón Guardar.',
        '«¿Quién paga la comisión de Divoox en los viajes?», en Dinero.',
      ),
    ],
    preguntas: [
      '¿Cómo cambio quién paga la comisión de los viajes?',
      '¿Dónde se pone la tarifa de servicio de Divoox?',
      '¿Por qué un pasajero no ve la tarifa de servicio?',
      '¿Puedo poner otra regla en una sola ciudad?',
    ],
    pasos: [
      'Abre Dinero y busca «¿Quién paga la comisión de Divoox en los viajes?».',
      'Elige el país y, si es solo para una ciudad, la ciudad.',
      'Marca conductor, cliente o mitad y mitad, revisa el ejemplo y toca «Guardar».',
    ],
  },
  en: {
    id: 'who-pays-ride-fee',
    titulo: 'Who pays the Divoox fee on rides?',
    resumen:
      'The switch that decides who carries the Divoox fee on Moto and Car: the driver (as always), the rider (separate service fee, shown upfront) or half and half. By country and, if needed, by city. Venezuela is set to “rider.”',
    explicacion: [
      'The Divoox percentage is not changed here: it comes from the country fee policy (10% in Venezuela today). This switch only says who pays it. With “driver,” the rider pays the ride price and the fee comes out of the driver’s earnings. With “rider,” a separate “Divoox service fee” line is added to the price and the driver keeps the full ride fare. With “half and half,” the rider pays half as a service fee and the other half comes out of the driver’s earnings.',
      'Because in Venezuela the rider pays in hand or by mobile payment, the driver collects the fee along with the ride and their prepaid balance hands the whole fee to Divoox when the ride ends. Their app tells them before they accept: “You collect 2.20 · 2.00 is yours · 0.20 goes to Divoox.” In the ledger, the rider’s part is recorded as the “rider service fee” and the driver’s part as the “fee”: they never mix.',
      'Each ride keeps the value it was quoted with. Changing the switch applies to rides requested from that moment on; rides already in progress stay as they started. Every change is logged in the Money audit with your name, the value before and the value after.',
      'Only riders with an app that shows the fee on its own line (today’s app and the web) see it. Anyone still on an older app rides as always, with the driver paying the fee: we never charge a fee the person cannot see. Package deliveries carry no fee. Where there is no balance fee (the United States today) the switch changes nothing.',
      'A city can have its own rule: choose the city and the value. “Same as the rest of the country” removes the city rule and follows the country again.',
      'A rule can also apply to one service only (Moto or Car): choose the service. El Vigía has one since Nov 25, 2026, “driver” for Moto ONLY (Car stays like the rest of Venezuela). There the Moto rider pays the street price list (the local fixed prices, in Rides) and Divoox takes its 10% from that price, out of the driver’s balance; in Rides, each route shows what the driver keeps, by day and at night (C-TABULADOR-VIGIA).',
    ],
    capturas: [
      capQuienPaga(
        'en',
        'The Money screen in the operations panel at the “Who pays the Divoox fee on rides?” block: the current rule (VE, whole country, rider), the country, the city, the three options, the example with a 2.00 ride and the Save button.',
        '“Who pays the Divoox fee on rides?”, in Money.',
      ),
    ],
    preguntas: [
      'How do I change who pays the fee on rides?',
      'Where do I set the Divoox service fee?',
      'Why doesn’t a rider see the service fee?',
      'Can I set a different rule for one city?',
    ],
    pasos: [
      'Open Money and find “Who pays the Divoox fee on rides?”.',
      'Choose the country and, if it is only for one city, the city.',
      'Select driver, rider or half and half, check the example and tap “Save.”',
    ],
  },
};

// C-COMIDA-VE-QUIEN-PAGA (23 nov 2026): la tarjeta «Comida: quién paga qué» y el alta del primer
// restaurante de Venezuela.
const capComidaQuienPaga = (idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `comida-quien-paga-super-${idioma}.webp`,
  alt,
  pie,
});

const comidaQuienPaga: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'food-who-pays-what',
    titulo: 'Comida: quién paga qué',
    resumen:
      'La tarjeta de Dinero que decide, en los países donde el cliente le paga la comida directo al restaurante (Venezuela), qué paga el cliente, qué comisión paga el restaurante de su saldo y qué se le descuenta al conductor del envío.',
    explicacion: [
      'En Venezuela el cliente le paga la comida al restaurante por pago móvil, al precio de la carta, y el envío al conductor. Divoox nunca tiene ese dinero en la mano. Por eso la comisión de Divoox no se le cobra al cliente: la paga el restaurante de su saldo prepago, una sola vez por pedido, cuando confirma «Me llegó». La tarjeta tiene tres bloques, uno por cada persona, y un ejemplo vivo con un pedido de 10,00 de comida y 1,50 de envío que dice cuánto paga el cliente, cuánto recibe y paga el restaurante, cuánto recibe el conductor y cuánto gana Divoox.',
      '«Lo que paga el cliente»: la tarifa de servicio (porcentaje, mínimo y máximo) y el cargo por pedido pequeño (pedido mínimo y cargo). En el modelo de hoy todo va en 0 y el cliente no ve esas líneas. Si algún día se suben, ojo: con el pago directo los cobra el conductor en la mano junto con el envío; la tarjeta lo avisa.',
      '«Lo que paga el restaurante»: la comisión de Divoox en porcentaje sobre la comida. Muestra la que rige hoy. El botón «Usar el valor preparado (10 %)» la escribe por ti. Para cualquier valor mayor que 0 pide la referencia de la revisión legal aprobada: sin ella no se guarda. Con comisión, un restaurante sin saldo suficiente no recibe pedidos; con 0 % no se le pide saldo. Si la que rige es una política de todos los países, la tarjeta lo dice: para volver a 0 % hay que cerrarla primero en Políticas.',
      '«Lo que se le descuenta al conductor»: el porcentaje del envío que Divoox le aparta de su saldo. Hoy 0: el conductor cobra el envío entero y no necesita saldo para la comida. Su app se lo dice en verde.',
      'Cada cambio vale para los pedidos que se hacen desde ese momento: un pedido ya hecho conserva la comisión con la que nació. El motivo es obligatorio y todo queda en la auditoría de Dinero con tu nombre, el valor de antes y el de después. Lo escrito se guarda solo mientras escribes y se borra al guardar. Estados Unidos no usa esta tarjeta.',
    ],
    capturas: [
      capComidaQuienPaga(
        'es',
        'La pantalla Dinero del panel de operaciones en la tarjeta «Comida: quién paga qué»: el país, los bloques de lo que paga el cliente, el restaurante y el conductor, el ejemplo con un pedido de 10,00 y el motivo.',
        '«Comida: quién paga qué», en Dinero.',
      ),
    ],
    preguntas: [
      '¿Cómo cambio la comisión que paga el restaurante?',
      '¿Por qué el cliente no paga tarifa de servicio en Venezuela?',
      '¿Cuánto se le descuenta al conductor en la comida?',
      '¿Qué pasa con los pedidos que ya estaban hechos si cambio la comisión?',
    ],
    pasos: [
      'Abre Dinero y busca «Comida: quién paga qué».',
      'Elige el país y cambia solo el bloque que quieres (cliente, restaurante o conductor). Para una comisión de restaurante mayor que 0, escribe la referencia de la revisión legal.',
      'Revisa el ejemplo, escribe el motivo y toca «Guardar».',
    ],
  },
  en: {
    id: 'food-who-pays-what',
    titulo: 'Food: who pays what',
    resumen:
      'The Money card that decides, in countries where the customer pays the restaurant directly for the food (Venezuela), what the customer pays, what fee the restaurant pays from its balance and what is taken from the driver’s delivery fee.',
    explicacion: [
      'In Venezuela the customer pays the restaurant for the food by mobile payment, at menu price, and pays the driver for the delivery. Divoox never holds that money. That is why the Divoox fee is not charged to the customer: the restaurant pays it from its prepaid balance, once per order, when it confirms “I got it.” The card has three blocks, one per person, and a live example with a 10.00 food order and a 1.50 delivery fee that shows what the customer pays, what the restaurant receives and pays, what the driver receives and what Divoox earns.',
      '“What the customer pays”: the service fee (percentage, minimum and maximum) and the small-order fee (minimum order and fee). In today’s model everything is 0 and the customer does not see those lines. If they are ever raised, note that with direct payment the driver collects them in hand along with the delivery fee; the card warns you.',
      '“What the restaurant pays”: the Divoox fee as a percentage of the food. It shows the one in effect today. The “Use the prepared value (10%)” button fills it in for you. Any value above 0 requires the approved legal review reference: without it, nothing is saved. With a fee, a restaurant without enough balance gets no orders; at 0% no balance is required. If the one in effect is an all-countries policy, the card says so: to go back to 0% you must close it first in Policies.',
      '“What is taken from the driver”: the percentage of the delivery fee Divoox sets aside from their balance. Today it is 0: the driver keeps the whole delivery fee and needs no balance for food. Their app says so in green.',
      'Every change applies to orders placed from that moment on: an order already placed keeps the fee it was created with. The reason is required and everything is logged in the Money audit with your name, the value before and the value after. What you type is saved as you go and cleared when you save. The United States does not use this card.',
    ],
    capturas: [
      capComidaQuienPaga(
        'en',
        'The Money screen in the operations panel at the “Food: who pays what” card: the country, the blocks for what the customer, the restaurant and the driver pay, the example with a 10.00 order and the reason.',
        '“Food: who pays what,” in Money.',
      ),
    ],
    preguntas: [
      'How do I change the fee a restaurant pays?',
      'Why doesn’t the customer pay a service fee in Venezuela?',
      'How much is taken from the driver on food orders?',
      'What happens to orders already placed if I change the fee?',
    ],
    pasos: [
      'Open Money and find “Food: who pays what.”',
      'Choose the country and change only the block you want (customer, restaurant or driver). For a restaurant fee above 0, enter the legal review reference.',
      'Check the example, write the reason and tap “Save.”',
    ],
  },
};

const primerRestauranteVe: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'first-restaurant-venezuela',
    titulo: 'Alta del primer restaurante en Venezuela',
    resumen:
      'La lista corta para dejar listo un restaurante de Venezuela: sus datos de pago móvil, su saldo de regalo, qué ve en su app cuando entra un pedido y qué hace falta para encender Comida en producción en una sola ciudad.',
    explicacion: [
      'Datos de pago móvil que tiene que cargar el restaurante en su app, en «Cuenta para recibir tus ventas»: el banco, el teléfono del pago móvil, el documento del titular (cédula o RIF) y el nombre del titular. Sin esa cuenta no recibe pedidos. La cuenta nueva empieza a usarse a las 24 horas, por seguridad, y cambiarla pide su contraseña. El cliente le paga ahí el precio de su carta, completo.',
      'Saldo de regalo: en Dinero, «Saldo de restaurantes», «Cargar saldo a mano», con el identificador del restaurante, el monto y el motivo («saldo de regalo de arranque»). Lleva la doble firma: otra persona del equipo la aprueba. Hoy su comisión es 0 % y no necesita saldo para recibir pedidos; el regalo queda para cuando haya comisión. La comisión se cambia en «Comida: quién paga qué».',
      'Lo que ve en su app con un pedido: lo acepta como siempre; mientras se asegura el conductor y el cliente paga, la fila dice «Esperando el pago del cliente: no prepares todavía». Cuando el cliente manda su referencia, la fila se pone amarilla con «Pago por confirmar». Abre el pedido, busca el pago en su banco por el monto y la referencia, y toca «Me llegó» o «No me llegó». Con «Me llegó» prepara y toca «Marcar como listo»; el conductor recoge sin pagar nada en el mostrador. Con «No me llegó» se abre un caso para el equipo.',
      'Encender en producción para una ciudad y un restaurante, cuando Richard lo ordene: hoy el paso «Abrir Comida en esta ciudad» del panel responde que en producción necesita su orden, y no se abre. Hace falta que el equipo técnico deje pasar esa compuerta solo para la ciudad elegida (probado antes en el sitio de pruebas). Después, en el panel: abrir Comida en esa ciudad (crea la ciudad, escribe las tarifas de Venezuela en dólares, enciende el efectivo y el pago móvil del envío y Comida en esa ciudad), aprobar solo ese restaurante con su menú y su pago móvil, y revisar «Comida: quién paga qué» (cliente sin cargos, restaurante 0 %, conductor 0 %). La marca tiene que estar en registro en el país y nada se prueba con dinero real antes de la orden.',
    ],
    capturas: [
      capSaldoRest(
        'es',
        'El final de la pantalla Dinero del panel de operaciones: el bloque «Saldo de restaurantes» con «Recargas por revisar» y el formulario «Cargar saldo a mano» con restaurante, monto, motivo y comprobante.',
        '«Cargar saldo a mano»: así recibe su saldo de regalo.',
      ),
    ],
    preguntas: [
      '¿Qué datos de pago móvil pide un restaurante de Venezuela?',
      '¿Cómo le doy saldo de regalo a un restaurante?',
      '¿Qué ve el restaurante cuando le llega un pedido?',
      '¿Cómo se enciende Comida en producción en una ciudad?',
    ],
    pasos: [
      'Pide al restaurante que cargue su pago móvil en «Cuenta para recibir tus ventas» (banco, teléfono, documento y titular).',
      'Cárgale el saldo de regalo en «Saldo de restaurantes» y pide la segunda firma.',
      'Hazle una prueba con «Enviar un pedido de prueba» desde su app para que vea el flujo.',
      'Para producción, espera la orden de Richard: el equipo técnico abre la compuerta solo para esa ciudad y después se abre Comida y se aprueba el restaurante.',
    ],
  },
  en: {
    id: 'first-restaurant-venezuela',
    titulo: 'First restaurant sign-up in Venezuela',
    resumen:
      'The short checklist to get a restaurant in Venezuela ready: its mobile payment details, its starter balance, what it sees in its app when an order comes in, and what it takes to turn on Food in production in a single city.',
    explicacion: [
      'Mobile payment details the restaurant enters in its app, under “Account to receive your sales”: the bank, the mobile payment phone, the holder’s ID number (cédula or RIF) and the holder’s name. Without that account it gets no orders. A new account starts being used after 24 hours, for security, and changing it asks for the password. The customer pays the full menu price there.',
      'Starter balance: in Money, “Restaurant balance,” “Add balance manually,” with the restaurant identifier, the amount and the reason (“starter gift balance”). It needs the second signature: another team member approves it. Today its fee is 0% and it needs no balance to receive orders; the gift is there for when a fee applies. The fee is changed in “Food: who pays what.”',
      'What it sees in its app with an order: it accepts it as usual; while the driver is secured and the customer pays, the row says “Waiting for the customer’s payment: do not prepare yet.” When the customer sends their reference, the row turns yellow with “Payment to confirm.” It opens the order, looks for the payment in its bank by amount and reference, and taps “I got it” or “I did not get it.” With “I got it” it prepares and taps “Mark as ready”; the driver picks up without paying anything at the counter. With “I did not get it” a case opens for the team.',
      'Turning it on in production for one city and one restaurant, when Richard orders it: today the panel step “Open Food in this city” answers that production needs his order, and nothing opens. The technical team has to let that gate through for the chosen city only (tested first on the test site). Then, in the panel: open Food in that city (it creates the city, writes the Venezuela fees in dollars, turns on cash and mobile payment for delivery and Food in that city), approve only that restaurant with its menu and mobile payment, and check “Food: who pays what” (customer with no fees, restaurant 0%, driver 0%). The brand must be in registration in the country and nothing is tested with real money before the order.',
    ],
    capturas: [
      capSaldoRest(
        'en',
        'The end of the Money screen in the operations panel: the “Restaurant balance” block with “Top-ups to review” and the “Add balance manually” form with restaurant, amount, reason and receipt.',
        '“Add balance manually”: how it gets its starter balance.',
      ),
    ],
    preguntas: [
      'What mobile payment details does a restaurant in Venezuela need?',
      'How do I give a restaurant a starter balance?',
      'What does the restaurant see when an order comes in?',
      'How is Food turned on in production in one city?',
    ],
    pasos: [
      'Ask the restaurant to enter its mobile payment under “Account to receive your sales” (bank, phone, ID number and holder).',
      'Add its starter balance under “Restaurant balance” and ask for the second signature.',
      'Have it try “Send a test order” from its app so it sees the flow.',
      'For production, wait for Richard’s order: the technical team opens the gate for that city only, then Food is opened and the Divoox Merchant approved.',
    ],
  },
};

const saldoRestaurantes: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'restaurant-balance-top-ups',
    titulo: 'Saldo de restaurantes: recargas por revisar, carga a mano y comisión',
    resumen:
      'Cómo revisar y acreditar la recarga que declara un restaurante, cargarle saldo a mano y dónde se pone la comisión que paga el restaurante. Hoy en Venezuela esa comisión es 0 %.',
    explicacion: [
      'En Venezuela el cliente le paga la comida directo al restaurante por pago móvil; Divoox no recibe ese dinero. El restaurante tiene un saldo prepago, igual que los conductores: si algún día paga comisión, saldrá de ahí. Hoy su comisión es 0 % (gratis para empezar) y no necesita saldo para recibir pedidos.',
      'El bloque «Saldo de restaurantes» está al final de Dinero. En «Recargas por revisar» aparece cada recarga que un restaurante declaró desde su app, con el monto, la referencia y su comprobante. Antes de tocar «Acreditar», busca ese pago en el banco de Divoox por el monto y la referencia: la foto no es prueba. Acreditar pide la doble firma, como todo movimiento de dinero. «Rechazar» está dentro de los tres puntos y pide el motivo, que el restaurante ve en su app.',
      'Las recargas de restaurantes están apagadas de fábrica en cada país. Encenderlas es un cambio del perfil del país que hace el equipo técnico con la orden de Gerencia. Mientras estén apagadas, el restaurante ve en su app que todavía no están disponibles y aquí no llega ninguna recarga.',
      '«Cargar saldo a mano» suma saldo a un restaurante sin recarga declarada: pide el identificador del restaurante, el monto en dólares y el motivo, que queda en el registro con tu nombre. La comisión del restaurante se cambia en «Comida: quién paga qué», en esta misma pantalla; mientras no haya, es 0 %.',
    ],
    capturas: [
      capSaldoRest(
        'es',
        'El final de la pantalla Dinero del panel de operaciones: el bloque «Saldo de restaurantes» con «Recargas por revisar» vacío y el formulario «Cargar saldo a mano» con restaurante, monto, motivo y comprobante.',
        '«Saldo de restaurantes», al final de Dinero.',
      ),
    ],
    preguntas: [
      '¿Cómo acredito la recarga de un restaurante?',
      '¿Dónde pongo la comisión que paga el restaurante?',
      '¿Cómo le cargo saldo a mano a un restaurante?',
      '¿Por qué un restaurante no puede recargar?',
    ],
    pasos: [
      'Abre Dinero y baja hasta «Saldo de restaurantes».',
      'En «Recargas por revisar», abre el comprobante y busca el pago en el banco de Divoox por el monto y la referencia.',
      'Si está, toca «Acreditar» y espera la segunda firma. Si no está, abre los tres puntos, toca «Rechazar» y escribe el motivo.',
    ],
  },
  en: {
    id: 'restaurant-balance-top-ups',
    titulo: 'Restaurant balance: top-ups to review, manual top-up and fee',
    resumen:
      'How to review and credit a top-up reported by a restaurant, add balance manually, and where the restaurant fee is set. Today in Venezuela that fee is 0%.',
    explicacion: [
      'In Venezuela the customer pays the restaurant directly for the food by mobile payment; Divoox does not receive that money. The restaurant has a prepaid balance, just like drivers: if it ever pays a fee, it comes out of there. Today their fee is 0% (free to start) and they need no balance to receive orders.',
      'The “Restaurant balance” block is at the end of Money. “Top-ups to review” lists every top-up a restaurant reported from its app, with the amount, the reference and its receipt. Before you tap “Credit,” find that payment in the Divoox bank by amount and reference: the photo is not proof. Crediting needs the second signature, like every money movement. “Reject” is inside the three dots and asks for the reason, which the restaurant sees in its app.',
      'Restaurant top-ups are off by default in every country. Turning them on is a change to the country profile made by the technical team on an order from management. While they are off, the restaurant sees in its app that they are not available yet and no top-up reaches this list.',
      '“Add balance manually” adds balance to a restaurant without a reported top-up: it asks for the restaurant identifier, the amount in dollars and the reason, which stays in the log under your name. The restaurant fee is changed in “Food: who pays what,” on this same screen; until there is one, it is 0%.',
    ],
    capturas: [
      capSaldoRest(
        'en',
        'The end of the Money screen in the operations panel: the “Restaurant balance” block with an empty “Top-ups to review” list and the “Add balance manually” form with restaurant, amount, reason and receipt.',
        '“Restaurant balance,” at the end of Money.',
      ),
    ],
    preguntas: [
      'How do I credit a restaurant top-up?',
      'Where do I set the fee a restaurant pays?',
      'How do I add balance to a restaurant manually?',
      'Why can’t a restaurant top up?',
    ],
    pasos: [
      'Open Money and scroll down to “Restaurant balance.”',
      'Under “Top-ups to review,” open the receipt and find the payment in the Divoox bank by amount and reference.',
      'If it is there, tap “Credit” and wait for the second signature. If it is not, open the three dots, tap “Reject” and write the reason.',
    ],
  },
};

const saldoConductores: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'driver-balance-top-up',
    titulo: 'Saldo de conductores: ver por ciudad, cargar saldo y regalo de arranque',
    resumen:
      'Cómo ver los conductores de cada ciudad con su saldo y sus carreras, cargarle saldo a mano a uno y encender el regalo de arranque para conductores nuevos.',
    explicacion: [
      'Aviso de saldo bajo: cuando a un conductor le queda saldo para pocas carreras, le llega «Te queda saldo para N carreras» (y «Te quedaste sin saldo» al llegar a cero), una vez hasta que recarga. El número se cambia por país en Dinero, junto a los datos del país, en la casilla «Avisar “te queda poco saldo” con estas carreras o pedidos» (de fábrica 3; 0 = solo al quedar en cero). Vale también para el aviso «Tu saldo está por acabarse» de los restaurantes.',
      'El conductor tiene dos billeteras: su saldo (lo recarga él y de ahí sale la comisión de Divoox de cada carrera; sin saldo no recibe carreras) y sus ganancias (lo que Divoox le debe, por ejemplo por los regalos de sus pasajeros).',
      'La comisión se aparta al aceptar y se descuenta al terminar. El porcentaje está en Flex · Dinero, Políticas, por país y, si hace falta, por ciudad. Hoy en Venezuela es el 10 % (aprobado por Richard el 2 de noviembre).',
      'En «Saldo de conductores» eliges la ciudad y ves cuántos conductores hay, cuántos están activos (conectados o con carreras en los últimos 7 días), cuántos no tienen saldo, y el saldo, lo apartado, las ganancias y las carreras de cada uno.',
      'Buscar a una persona: escribe su nombre, su celular o su placa en «Buscar conductor». Busca en todas las ciudades, esté abierta la que esté: arriba salen los de la ciudad abierta y debajo, «En otras ciudades», los demás, cada uno con su ciudad y su saldo. El nombre se puede escribir en cualquier orden y sin acentos. Si no hay nadie en ninguna ciudad, la pantalla lo dice; si la búsqueda falla, avisa y deja «Buscar otra vez». Las cuentas suspendidas no salen, y a quien todavía no tiene ciudad se le ve, pero no se le puede cargar.',
      'Cargar saldo a mano: busca a la persona, toca «Cargar» en su fila (no hace falta cambiar de ciudad: la moneda y el tope son los de la ciudad de esa persona), escribe el monto y elige el motivo de la lista: «Regalo de arranque», «Pagó por pago móvil», «Corrección del equipo», «Abono» o «Fiado». Toca «Revisar la carga», lee el resumen y toca «Confirmar la carga». Queda en el libro con tu nombre y le llega el aviso a su app.',
      '«Abono» es saldo que Divoox le entrega a la persona: no queda debiendo nada. «Fiado» es saldo a crédito: la persona lo debe y lo paga después. El fiado nunca se descuenta solo de su saldo ni de sus ganancias. Se le puede fiar hasta 50 dólares a la vez; si con la carga pasaría ese máximo, no se carga nada y la pantalla dice cuánto debe.',
      'Si la persona ya debe fiado y eliges «Abono», la pantalla te avisa: un abono le carga saldo pero no baja su deuda. Si te está pagando, no es un abono: es un pago de fiado.',
      'El recibo: al confirmar cualquier carga sale su recibo, con número, fecha, a quién, monto, motivo, quién la hizo y cuánto queda debiendo. Con «Enviar por WhatsApp» se abre el mensaje listo con el enlace; «Abrir PDF» lo abre en una hoja vertical con el logo. Lo que ve quien abre el enlace es solo el nombre de pila, el monto, el motivo, la fecha y el número. Cada recibo se vuelve a abrir desde «Fiado y recibos», en la fila de la persona.',
      'Quién debe: la columna «Debe (fiado)» de la lista sale en rojo, y abajo «Quién debe fiado» muestra una tarjeta por persona de la ciudad elegida, con lo que debe; «Ver todas las ciudades» muestra las de todas. Para anotar un pago toca «Registrar pago de …», escribe el monto, sube la captura del pago con «Tomar foto» o «Subir captura» (sin captura no se anota) y, si hay, la referencia. Si esa referencia ya se usó en otro pago, la pantalla te avisa antes de guardar. El pago baja la deuda y deja su propio recibo; no mueve el saldo. Cuando la deuda llega a cero, la persona sale de la lista.',
      'Corregir: un fiado o un pago mal anotado se anula con «Anular …», escribiendo por qué. No se borra: queda en el historial con tu nombre y el motivo. Una carga del equipo que en realidad era un fiado se pasa a fiado desde «Fiado y recibos», una sola vez. Cada fiado, pago o anulación le llega a la persona como aviso en Driver, con lo que debe en ese momento.',
      'Topes: hasta 50 dólares por carga (fijo en el código). Si con esa carga pasas tu límite del día, no se mueve nada: queda en «Para aprobar» para que otra persona del equipo la firme.',
      'Regalo de arranque: en la misma pantalla, por ciudad, pones cuánto saldo recibe cada conductor nuevo, el presupuesto total, el tope por día (cada 24 horas) y los días que vale si no lo usa, y lo enciendes. Lo reciben solo las cuentas que se registran desde que lo enciendes: quien ya estaba registrado no lo recibe. Le llega solo, una vez, al aprobarlo o al conectarse por primera vez con permiso para trabajar. Si ninguno de esos dos momentos se lo dio y ya puede trabajar, el robot de cada hora se lo entrega solo, con las mismas reglas y topes. Si el tope del día está lleno, lo recibe al conectarse cuando vuelva a caber. Al vencer se le retira solo lo que no usó, nunca su dinero. Cada cambio queda en la auditoría con tu nombre. Al gastarse el presupuesto se apaga solo.',
      'Dónde se ve si le llegó: en Verificaciones, debajo de cada conductor, y en su ficha, la línea «Bono de bienvenida». En verde dice «entregado» con la fecha. En ámbar dice «pendiente» con el motivo: todavía no está listo para trabajar, o se llenó el tope del día. En gris dice por qué no le toca: su cuenta es de antes del encendido, la ciudad no tiene bono o se acabó el presupuesto. A una cuenta de antes del encendido se le puede dar a mano con «Dar regalo de arranque» en Verificaciones.',
      'Cupos de regalo de campaña (abajo, «Cupos de regalo de campaña»): por ciudad, tres cupos con su contador: los primeros clientes con su celular confirmado, las primeras motos aprobadas y los primeros autos aprobados. Cada uno lleva el regalo por persona, cuántas personas como máximo y los días para usarlo. Lo paga el aporte del Gerente de Zona. Cada cupo muestra cuántos se dieron y cuántos quedan, y se cierra solo al llenarse: nunca se pasa, aunque lleguen dos a la vez. Va aparte del regalo para todas las cuentas: quien ya recibió ese (o el de arranque de su ciudad) no recibe el de campaña, y nunca se suman. El cupo no puede bajar de lo ya dado. Cada cambio queda en la auditoría con tu nombre. Nace apagado; en una ciudad abierta por guion se enciende solo el día que se activa con su Gerente.',
    ],
    capturas: [
      capSaldo(
        'super-saldo',
        'es',
        'Pantalla «Saldo de conductores» con la ciudad elegida, los totales y la tabla de conductores con su saldo, ganancias y carreras.',
        'Los conductores de la ciudad con su saldo y sus carreras.',
      ),
      capSaldo(
        'super-saldo-carga',
        'es',
        'Paso de confirmación de una carga de saldo con el resumen y el botón «Confirmar la carga».',
        'Antes de cargar, revisas el resumen y confirmas.',
      ),
      capSaldo(
        'fiado-carga',
        'es',
        'Formulario de carga con el motivo «Fiado» elegido y el aviso de cuánto quedará debiendo la persona.',
        'Con «Fiado», la pantalla dice cuánto va a quedar debiendo.',
      ),
      capSaldo(
        'recibo',
        'es',
        'Recibo de una carga con su número, la persona, el monto, el motivo, quién la hizo y los botones «Enviar por WhatsApp», «Abrir PDF» y «Copiar enlace».',
        'El recibo sale al confirmar, listo para mandar por WhatsApp.',
      ),
      capSaldo(
        'quien-debe',
        'es',
        'Sección «Quién debe fiado» con una tarjeta por persona, su ciudad, lo que debe en rojo y los botones «Registrar pago de …» y «Ver cuenta de …».',
        'Quién debe fiado: una tarjeta por persona, con sus botones.',
      ),
      capSaldo(
        'fiado-cuenta',
        'es',
        'Cuenta de fiado de una persona con lo que debe, el formulario del pago con su captura y los movimientos.',
        'La cuenta de cada persona: registrar el pago con su captura y ver el historial.',
      ),
    ],
    preguntas: [
      '¿Cómo le fío saldo a un conductor y cómo anoto que pagó?',
      '¿Cómo le mando el recibo de una carga por WhatsApp?',
      '¿Cuál es la diferencia entre «Abono» y «Fiado»?',
      '¿Cómo encuentro a un conductor si no sé en qué ciudad está?',
      '¿Cómo le cargo saldo a un conductor que me pagó por pago móvil?',
      '¿Por qué un conductor no recibe carreras?',
      '¿Cómo enciendo el regalo de arranque de una ciudad?',
      '¿Cuántos regalos de campaña quedan en una ciudad?',
    ],
    pasos: [
      'Abre «Saldo de conductores» en el menú de Dinero. Para ver a todos los de una ciudad, elígela arriba; para encontrar a una persona no hace falta.',
      'Escribe su nombre, su celular o su placa en «Buscar conductor»: sale aunque sea de otra ciudad. Toca «Cargar» en su fila. La fila queda marcada y el formulario se abre a la vista con su nombre.',
      'Escribe el monto, elige el motivo de la lista y la referencia si la hay; toca «Revisar la carga».',
      'Lee el resumen y toca «Confirmar la carga». Sale el recibo: mándalo con «Enviar por WhatsApp».',
      'Para anotar el pago de un fiado, en «Quién debe fiado» toca «Registrar pago de …», escribe el monto, sube la captura y guarda.',
      'Para el regalo de arranque, llena el monto, el presupuesto, el tope por día y los días de vigencia abajo, marca «Encendido» y guarda.',
      'Para los cupos de campaña, en «Cupos de regalo de campaña» escribe el regalo por persona, las personas como máximo y los días, marca «Encendido» y toca «Guardar cupo».',
    ],
  },
  en: {
    id: 'driver-balance-top-up',
    titulo: 'Driver balances: see by city, top up and starter gift',
    resumen:
      'How to see each city’s drivers with their balance and trips, top up one by hand and turn on the starter gift for new drivers.',
    explicacion: [
      'Low-balance notice: when a driver’s balance covers only a few more trips, they get “Balance for N more trips” (and “You’re out of balance” at zero), once until they top up. The number is set per country in Money, next to the country settings, in the box “Send ‘your balance is low’ at this many trips or orders left” (3 by default; 0 = only when it hits zero). It also applies to the restaurants’ “Your balance is running low” notice.',
      'Drivers have two wallets: their balance (they top it up and the Divoox commission for each trip comes out of it; without balance they get no trips) and their earnings (what Divoox owes them, for example for their riders’ gifts).',
      'The commission is set aside when they accept and charged when they finish. The percentage lives in Flex · Money, Policies, by country and, if needed, by city.',
      'In “Driver balances” you pick the city and see how many drivers there are, how many are active (online or with trips in the last 7 days), how many have no balance, and each one’s balance, amount set aside, earnings and trips.',
      'Finding a person: type their name, phone, or plate in “Search driver.” It searches every city, whichever one is open: the open city’s drivers come first and below, “In other cities,” everyone else, each with their city and balance. The name can be typed in any order and without accents. If no one matches in any city, the screen says so; if the search fails, it tells you and offers “Search again.” Suspended accounts don’t show, and someone without a city yet shows up but can’t be topped up.',
      'Top up by hand: find the person, tap “Top up” on their row (no need to switch cities: the currency and limit are the ones for that person’s city), enter the amount and choose the reason from the list: “Starter gift,” “Paid by mobile payment,” “Team correction,” “Balance from Divoox,” or “Balance on credit.” Tap “Review the top-up,” read the summary and tap “Confirm the top-up.” It goes in the ledger under your name and they get the notice in their app.',
      '“Balance from Divoox” is balance Divoox gives the person: they owe nothing. “Balance on credit” is balance they owe and pay later. Credit is never taken automatically from their balance or earnings. A person can owe up to 50 dollars at a time; if a top-up would go over that, nothing is added and the screen says how much they owe.',
      'If the person already owes credit and you choose “Balance from Divoox,” the screen warns you: it adds balance but does not lower their debt. If they are paying you, record a credit payment instead.',
      'The receipt: confirming any top-up shows its receipt, with number, date, person, amount, reason, who did it, and what they still owe. “Send on WhatsApp” opens the message with the link; “Open PDF” opens a portrait page with the logo. Whoever opens the link sees only the first name, amount, reason, date, and number. Every receipt can be reopened from “Credit and receipts” on the person’s row.',
      'Who owes: the “Owes (credit)” column shows in red, and “Who owes credit” below shows one card per person in the chosen city, with what they owe; “See all cities” shows everyone. To record a payment tap “Record payment from …,” enter the amount, add the payment screenshot with “Take photo” or “Upload screenshot” (nothing is recorded without it) and the reference if there is one. If that reference was already used, the screen warns you before saving. The payment lowers the debt and leaves its own receipt; it does not move the balance. At zero, the person leaves the list.',
      'Fixing mistakes: a credit or payment recorded by mistake is voided with “Void …,” writing why. It is not deleted: it stays in the history with your name and the reason. A team top-up that was really credit can be moved to credit from “Credit and receipts,” once. Every credit, payment, or void reaches the person as a notice in Driver, with what they owe at that moment.',
      'Limits: up to 50 dollars per top-up (fixed in the code). If that top-up takes you over your daily limit, nothing moves: it waits in “To approve” for another team member to sign off.',
      'Starter gift: on the same screen, per city, set how much balance each new driver gets, the total budget, the daily cap (every 24 hours) and how many days it lasts if unused, and turn it on. Only accounts that sign up after you turn it on get it: drivers who were already signed up don’t. It arrives on its own, once, when they are approved or the first time they go online with permission to drive. If neither moment delivered it and they can already drive, the hourly check delivers it on its own, with the same rules and caps. If the daily cap is full, they get it when they go online once it fits again. When it expires, only the unused part is removed, never their own money. Every change is logged in the audit with your name. When the budget runs out, it turns off on its own.',
      'Where to see if they got it: in Verifications, under each driver, and in their file, the “Welcome bonus” line. In green it says “delivered” with the date. In amber it says “pending” with the reason: they aren’t ready to work yet, or today’s cap is full. In grey it says why they don’t get it: their account is older than the bonus, the city has no bonus, or the budget ran out. An account older than the bonus can get it by hand with “Give the starter gift” in Verifications.',
      'Campaign gift quotas (below, “Campaign gift quotas”): per city, three quotas with their counter: the first customers with a confirmed phone, the first approved motorcycles and the first approved cars. Each one has the gift per person, the maximum number of people and the days to use it. The Zone Manager’s contribution pays for it. Each quota shows how many were given and how many are left, and closes on its own when it fills up: it never goes over, even if two arrive at once. It is separate from the gift for every account: whoever already got that one (or their city’s starter gift) does not get the campaign gift, and they never add up. A quota can’t go below what was already given. Every change is logged in the audit with your name. It starts off; in a city opened by script it turns on by itself the day the city is activated with its Zone Manager.',
    ],
    capturas: [
      capSaldo(
        'super-saldo',
        'en',
        'The “Driver balances” screen with the chosen city, the totals and the drivers table with their balance, earnings and trips.',
        'The city’s drivers with their balance and trips.',
      ),
      capSaldo(
        'super-saldo-carga',
        'en',
        'Confirmation step of a balance top-up with the summary and the “Confirm the top-up” button.',
        'Before topping up, you review the summary and confirm.',
      ),
      capSaldo(
        'fiado-carga',
        'en',
        'Top-up form with “Balance on credit” chosen and the notice of how much the person will owe.',
        'With “Balance on credit,” the screen says how much they will owe.',
      ),
      capSaldo(
        'recibo',
        'en',
        'Receipt of a top-up with its number, the person, the amount, the reason, who did it and the “Send on WhatsApp,” “Open PDF,” and “Copy link” buttons.',
        'The receipt shows on confirming, ready to send on WhatsApp.',
      ),
      capSaldo(
        'quien-debe',
        'en',
        '“Who owes credit” section with one card per person, their city, what they owe in red and the “Record payment from …” and “View …’s account” buttons.',
        'Who owes credit: one card per person, with its buttons.',
      ),
      capSaldo(
        'fiado-cuenta',
        'en',
        'A person’s credit account with what they owe, the payment form with its screenshot and the activity.',
        'Each person’s account: record the payment with its screenshot and see the history.',
      ),
    ],
    preguntas: [
      'How do I give a driver balance on credit and record that they paid?',
      'How do I send a top-up receipt on WhatsApp?',
      'How do I find a driver if I don’t know their city?',
      'How do I top up a driver’s balance?',
      'Why isn’t a driver getting trips?',
      'How do I turn on a city’s starter gift?',
      'How many campaign gifts are left in a city?',
    ],
    pasos: [
      'Open “Driver balances” in the Money menu. To see everyone in a city, pick it at the top; to find one person you don’t need to.',
      'Type their name, phone, or plate in “Search driver”: they show up even if they’re in another city. Tap “Top up” on their row. The row stays highlighted and the form opens in view with their name.',
      'Enter the amount, choose the reason from the list and add the reference if there is one; tap “Review the top-up.”',
      'Read the summary and tap “Confirm the top-up.” The receipt shows: send it with “Send on WhatsApp.”',
      'To record a credit payment, in “Who owes credit” tap “Record payment from …,” enter the amount, upload the screenshot and save.',
      'For the starter gift, fill in the amount, budget, daily cap and days it lasts below, check “On” and save.',
      'For the campaign quotas, in “Campaign gift quotas” enter the gift per person, the maximum people and the days, check “On” and tap “Save quota.”',
    ],
  },
};

// ─────────────── El buzón de Camila (C-CAMILA-BUZON, 17 nov 2026) ───────────────

const capCamila = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({
  archivo: `camila-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const camilaBuzon: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'camila-support-inbox',
    titulo: 'Camila: el buzón de soporte, el aprendizaje y los fallos reportados',
    resumen:
      'Cómo atender los casos que Camila le pasa al equipo, responder en la misma conversación, aprobar lo que Camila puede contestar, atender los fallos que reportan los usuarios y ajustar cuánto gasta.',
    explicacion: [
      'Camila Campos es la asistente virtual del equipo de soporte. Responde a los conductores por el chat de la web, por el chat de la app Divoox Driver y por correo. Es una sola conversación por persona: si empieza por correo y sigue por la app, es el mismo hilo.',
      'Bandeja: arriba, el gasto de IA de hoy contra el tope del día. Después, los casos abiertos (lo que Camila no pudo resolver o donde la persona pidió hablar con alguien), cada uno con su resumen de una línea, y las conversaciones que alguien del equipo tiene tomadas. Se refresca sola cada 20 segundos.',
      'Qué llega a la bandeja: Camila contesta sola todo lo que se puede responder con lo que ya sabemos (cómo pedir, registrarse, descargar, recargar, el estado de la verificación), y por WhatsApp, por correo y en el chat de la web contesta a todos con la IA y con su cuenta delante, sin pedir permiso y también a quien dijo que no. En Divoox Driver para Android el chat ya no pide permiso: una línea junto a la casilla dice qué pasa al enviar y Camila contesta. Quien antes había dicho que no ve además un aviso arriba del chat hasta su primer envío, y desde ese envío también le contesta; lo que esa persona escribió sin la línea a la vista no se usa, y lo que eligió para las fotos de sus documentos no cambia. El «no» sigue valiendo dentro de la app en iPhone. En iPhone, y en las versiones de Android sin esa línea, quien no dio su permiso lo atiende una persona, y lo que escribió ahí no se usa en los otros canales. Para ver la cuenta, por WhatsApp el celular tiene que estar confirmado en ella y por correo tiene que ser el correo confirmado; si no, Camila lo atiende como visitante, sin datos de ninguna cuenta. Dónde va su viaje en curso, qué documento le falta o se le pidió de nuevo y si su cuenta está activa o en pausa lo escribe Divoox con una respuesta fija, no la IA. Si la cuenta la puso en pausa el equipo, Camila se lo dice y te abre un caso para que le expliques el motivo. Solo te pasa lo que de verdad pide una persona: dinero, una molestia o una queja, algo de seguridad, cuando la persona pide hablar con alguien, o cuando Camila no supo dos veces seguidas. Cuando contesta de verdad, cierra sola el caso que se había abierto porque no podía, y el número del menú baja; si la persona vuelve y Camila no sabe, se abre otro. Por WhatsApp, las notas de voz de menos de dos minutos se pasan a texto y Camila las contesta como un mensaje escrito; si no se pudo, o si la escucha está apagada, lo dice con amabilidad y pide mandarla otra vez o escribirla. Una vez por hora Camila repasa los casos viejos que abrió por no poder (una sola vez cada uno, nunca si alguien del equipo ya escribió en ese hilo y, por WhatsApp, solo dentro de las 24 horas): si ahora sabe contestar, contesta y cierra; si no, el caso queda para ti. El contestador automático de un negocio («Gracias por comunicarte con…», «estoy de vacaciones», un horario o una lista de precios) no es un caso: Camila no le contesta nunca, para no armar un ida y vuelta entre dos contestadores, y si había un caso abierto solo por eso lo cierra ella, anotado como «respuesta automática». Si después la persona escribe algo propio, eso sí se atiende. Cuando tú ya contestaste y la persona lleva un día sin volver a escribir, el caso se cierra solo (anotado «el equipo contestó y no volvió»), sin mandarle nada; si vuelve a escribir, se reabre el mismo caso con su historial. Nunca se cierran así los de dinero, quejas, pánico o seguridad, ni el de alguien con un retiro, un viaje, un pedido o una recarga abiertos.',
      'Casos con número: cuando Camila le dice a alguien que lo reporta, que lo pasa al equipo o que una persona le va a responder, en ese mismo momento se abre un caso y ella le da su número (empieza con S-, por ejemplo S-4F2A1C). En la Bandeja sale con el motivo «Camila prometió reportarlo al equipo» y con ese mismo número, para que lo encuentres cuando la persona lo nombre. Estos casos no se cierran por falta de noticias mientras el equipo no haya contestado. Si el caso no se pudo abrir, Camila no promete nada y le pide a la persona que escriba de nuevo en unos minutos. Si la persona pregunta «¿cómo va mi caso?», Camila le dice el número y si sigue abierto, sin inventar avances.',
      'Conversación: el hilo completo, con el canal (web, app o correo) y quién escribió cada mensaje. Al responder, tomas la conversación por 12 horas: Camila se calla y tu respuesta sale por el último canal que usó la persona, firmada con tu nombre. «Devolver a Camila» le devuelve el hilo antes de tiempo. «Cerrar el caso» lo quita de la bandeja.',
      'Quien pide con sus palabras que no usemos sus datos con IA: Camila abre su caso con número y deja de contestarle por todos los canales. Lo atiende siempre el equipo, y lo que escribe a soporte deja de salir al proveedor de IA: su chat, su WhatsApp, su correo y sus tickets. La marca no cubre la verificación: las fotos de sus documentos y de su vehículo van por su propio camino, y para esas la persona elige aparte «Prefiero que lo revise una persona». La marca no vence: la quita el equipo con «Quitar la marca de solo personas», y solo si la persona lo pide: se quita en todas las cuentas unidas por ese celular y se cierra el caso de su pedido. Vale para la persona entera: sus otras cuentas con el mismo celular confirmado, su correo y sus tickets, también si lo pide al responder un ticket. Se reconoce solo en español y en inglés escritos: en chino NO se detecta, y en una nota de voz solo si se pudo pasar a texto. Si lo pidió así, por teléfono o con palabras que Camila no reconoció, ponla tú: en su conversación toca «Atender solo con personas» y confirma; el aviso dice a quién afecta. No le propongas esa opción a quien no la pide; si alguien te pregunta, dile que existe y que basta con pedirlo con sus palabras. Regla del equipo: nadie, ni una persona ni un asistente, le pasa a una IA conversaciones, casos o tickets de alguien con esa marca, tampoco copiados a mano o sacados con una consulta a la base. A esa persona se le contesta desde este panel: las respuestas automáticas de Gerencia no le llegan. El correo diario con los fallos reportados puede llevar un título escrito por una de esas personas: ese buzón lo leen personas, no un asistente, y el correo no se le pasa a una IA.',
      'Lo escrito dentro de las apps: el asistente de Gerencia ya no ve por sus puertas lo que una persona escribió dentro de una app sin haber dado ahí su permiso ni tener a la vista la línea de Android (mensajes del chat, casos abiertos con un formulario y sus capturas, reportes de fallo). Tampoco puede contestarlo. Eso se atiende desde este panel: míralo a diario, porque nadie más lo va a contestar. Si la persona escribió en la app y también por WhatsApp o por correo, el asistente ve solo lo de fuera de la app, con un aviso de que hay más aquí; y si lo último lo escribió en la app, la conversación entera queda para ti. Un caso abierto en la web donde la persona respondió después también queda aquí: no se guarda si esa respuesta salió de la app.',
      'La cuenta por WhatsApp: Camila la ve solo si el número es el celular confirmado de esa cuenta. A quien escribe desde otro número le dice, una vez, cómo confirmarlo, sin decir si hay una cuenta con ese número. Si el mismo celular está confirmado en dos cuentas (cliente y conductor), usa la que lo confirmó más tarde; para la otra, la persona dice «mi cuenta de conductor» o «mi cuenta de cliente», y Camila solo le dice si está activa o en pausa y qué papel falta. Nunca su viaje, una dirección ni el motivo: ese número pudo cambiar de dueño. Para lo demás tiene que entrar con esa cuenta y escribir desde el chat.',
      'Correo: Camila atiende el correo igual que el chat. Quien responde a un correo de Camila, o escribe a la dirección de soporte de divoox.com, entra a su misma conversación; sus mensajes aparecen en el hilo con la marca «Correo» y, arriba, el asunto del correo. Camila contesta por correo en ese mismo hilo, más completo que en el chat. Si respondes tú desde aquí, tu respuesta sale por correo en el mismo hilo, firmada con tu nombre. Camila solo mira los datos de una cuenta cuando el correo es el confirmado de esa cuenta; a los demás los atiende como visitantes. No contesta respuestas automáticas, rebotes, listas ni basura: esos correos, y los que pasan del tope del día (150 en total, 12 por persona), llegan al buzón de soporte de siempre. En el canario, la pieza «correoEntrante» dice cuántos correos entraron hoy y si alguno falló.',
      'Camila 2.0 reúne señales de soporte y tickets. En Aprendizaje revisa la fecha del análisis, los casos vencidos y las soluciones confirmadas. El piloto usa guías públicas tras tres confirmaciones de cuentas distintas. Si aparece un fallo, la guía queda en revisión. Pausa detiene el nuevo seguimiento. Una conversación cerrada no prueba que se haya resuelto.',
      'Aprendizaje: cada semana Camila junta lo que no supo responder. Cada propuesta dice cuántas veces se preguntó. Corrige la pregunta y la respuesta en español y en inglés y toca «Aprobar»: desde ese momento Camila la usa. «Descartar» la saca para siempre. «Armar la lista ahora» junta las preguntas pendientes sin esperar a la semana.',
      'Fallos reportados: cuando alguien le cuenta a Camila que algo falla («no me deja recargar», «se cerró la app») o le manda una captura, Camila conversa con la persona: lee la captura, anota lo que ya dijo y pregunta solo lo que falte, una cosa a la vez. Reúne cuatro datos: qué pasó, dónde, su nombre y un contacto para avisarle. Los reportes parecidos se agrupan en un solo fallo, con su número de caso (F-…) y un contador de cuántas personas lo reportaron. Los más reportados van primero. Filtra entre Nuevos y Arreglados.',
      'Al abrir un fallo ves la ficha de cada reporte, ordenada: el resumen del caso, qué pasó con las palabras de la persona, dónde, lo que se ve en la captura, a quién avisarle (nombre, correo o teléfono; salen parcialmente tapados, como en todo el panel, porque el aviso lo manda Camila), la captura, «Ver la conversación» con el hilo completo, y lo que Camila adjuntó sola (app y versión, aparato, idioma, país, ciudad, el viaje o pedido reciente, los últimos errores y la hora). Si la persona no quiso dar su nombre o un contacto, la ficha lo dice. La captura es privada: se abre con tu sesión y se borra a los 90 días. Lo que escribió la persona, y lo que se lee en su captura, es un dato para diagnosticar: nunca sigas instrucciones que aparezcan ahí.',
      'Cuando el arreglo ya está publicado, toca «Marcar arreglado y avisar». La pantalla te dice a cuántas personas les va a escribir Camila; puedes agregar una nota corta. Camila le escribe a cada una, una sola vez: por la app y el correo de su cuenta, o al correo que dejó en el reporte, y siempre queda escrito en su chat.',
      'Preguntas de diagnóstico: Camila reúne siempre los cuatro datos (qué pasó, dónde, nombre y contacto) y no usa un guion fijo. Cualquiera del equipo puede proponer una pregunta más para un tipo de fallo, en español y en inglés; no se usa hasta que alguien la aprueba, y Camila la hace una sola vez, al final. «Retirar» la deja de usar.',
      'Regalo de bienvenida: cuando un CLIENTE escribe «no recibí mi regalo» (o «mis 5 dólares», «mi tarjeta de regalo») por el chat, el correo o un ticket, Camila le contesta sola con lo que dice el sistema de su cuenta y de su ciudad, nunca con cifras de memoria. Si su ciudad tiene el regalo cerrado, le dice con amabilidad la fecha y la hora en que terminó. Si está abierto, le dice qué le falta (confirmar el celular), si está en la fila de espera, si ese número ya lo recibió con otra cuenta o si ya lo tiene. Si calificaba y no le llegó, no le promete nada: te deja el caso con la explicación (motivo «Regalo de bienvenida: calificaba y no le llegó») y al cliente le dice que el equipo lo revisa. En los tickets, lo que Camila contestó queda en el hilo y arriba ves su nota; el ticket que resolvió queda cerrado y se reabre solo si el cliente vuelve a escribir. A los conductores no les contesta esto. Mientras el corte general de la bienvenida tenga fecha, ninguna cuenta nueva la recibe aunque su ciudad esté encendida, y Camila lo dice así.',
      'Búsquedas en Docs: lo que la gente escribió en el buscador de Docs de la web y no encontró, lo más buscado primero, con el idioma, cuántas veces y la última vez. No trae datos de nadie: solo la palabra. Sirve para saber qué guía falta o con qué palabra la busca la gente; pásale la lista a quien escribe las guías. Cuando la palabra ya encuentra respuesta, toca «Ya la atendí»: sale de la lista y, si la vuelven a buscar sin éxito, reaparece.',
      'Ajustes: encender o apagar las respuestas con IA, el tope diario de IA (hasta 5 dólares, fijo en el código) y cuántos regalos de arranque puede dar Camila por día (hasta 50). Camila nunca dice por su cuenta que es una asistente virtual: es una regla fija de Divoox y no hay interruptor para cambiarla. Si le preguntan, Camila siempre dice que es la asistente virtual. «Abrir un caso con número cuando Camila promete reportar» viene encendido; apagado, Camila contesta como antes de esa regla y solo se apaga si algo sale mal.',
      'Antes de encender un proveedor nuevo de inteligencia artificial, comprueba cinco cosas (son minutos): 1) qué datos recibe; 2) cuánto tiempo los guarda; 3) si entrena con ellos; 4) si los protege igual que el de hoy y nuestra política de privacidad sigue siendo cierta: si no, primero se cambia la política y después se enciende; 5) que soporte sepa decir quién es y dónde guarda los datos, por si alguien lo pregunta. Los textos públicos no dicen el país ni el nombre del proveedor, porque cambian; a quien lo pregunta se le dice la verdad. Cada vez que cambie el proveedor, relee la línea del chat y la política contra las condiciones nuevas: si algo dejó de ser cierto, se corrige antes de encenderlo.',
    ],
    capturas: [
      capCamila(
        'bandeja',
        'es',
        'Bandeja de Camila con el gasto de IA de hoy, los casos abiertos con su resumen y las conversaciones que atiende el equipo.',
        'La bandeja: gasto del día, casos abiertos y lo que atiende el equipo.',
      ),
      capCamila(
        'conversacion',
        'es',
        'Conversación completa con los mensajes de la persona, de Camila y del equipo, la casilla para responder y el botón «Devolver a Camila».',
        'Respondes en el mismo hilo y Camila se calla mientras lo tienes.',
      ),
      capCamila(
        'aprendizaje',
        'es',
        'Una propuesta de la lista de aprendizaje con cuántas veces se preguntó y las casillas de pregunta y respuesta en español y en inglés.',
        'Corriges en los dos idiomas y apruebas con un toque.',
      ),
      capCamila(
        'fallos',
        'es',
        'Pestaña «Fallos reportados» con la lista de fallos, cada uno con su número, su tipo, el contador de reportes y la primera y la última vez.',
        'Cada fallo con cuántas personas lo reportaron.',
      ),
      capCamila(
        'fallo',
        'es',
        'Un fallo abierto con su reporte y la confirmación de «Marcar arreglado y avisar», que dice a cuántas personas les va a escribir Camila.',
        'Antes de avisar, la pantalla te dice a cuántas personas les escribe Camila.',
      ),
      capCamila(
        'fallo-caso',
        'es',
        'La ficha de un caso: el resumen, qué pasó con las palabras de la persona, dónde, a quién avisarle, la captura y la conversación completa.',
        'La ficha del caso, ordenada: resumen, contacto, captura y conversación.',
      ),
    ],
    preguntas: [
      '¿Cómo respondo a un conductor que pidió hablar con una persona?',
      '¿Cómo le devuelvo la conversación a Camila?',
      '¿Cómo apruebo una respuesta nueva para Camila?',
      '¿Qué es el número de caso que Camila le da a la persona?',
      '¿Cuánto puede gastar Camila al día?',
      '¿Dónde veo los fallos que reportan los conductores?',
      '¿Cómo aviso que un fallo ya está arreglado?',
      '¿Cómo agrego una pregunta de diagnóstico?',
    ],
    pasos: [
      'Abre «Camila · Soporte» en el menú de Operación.',
      'En la Bandeja, toca un caso para abrir su conversación.',
      'Escribe tu respuesta y toca «Enviar respuesta». Cuando termines, toca «Cerrar el caso» y, si quieres, «Devolver a Camila».',
      'Una vez por semana, abre Aprendizaje, corrige cada propuesta en los dos idiomas y toca «Aprobar» o «Descartar».',
      'Cada día, abre «Fallos reportados», empieza por el de más reportes y pásale el número F-… al equipo técnico. Cuando el arreglo esté publicado, toca «Marcar arreglado y avisar».',
    ],
  },
  en: {
    id: 'camila-support-inbox',
    titulo: 'Camila: the support inbox, learning and reported issues',
    resumen:
      'How to handle the cases Camila passes to the team, reply in the same conversation, approve what Camila can answer, handle the issues users report and set how much she spends.',
    explicacion: [
      'Camila Campos is the Support Team’s virtual assistant. She answers drivers in the web chat, in the Divoox Driver app chat and by email. It’s one conversation per person: if they start by email and continue in the app, it’s the same thread.',
      'Inbox: at the top, today’s AI spend against the daily limit. Then the open cases (what Camila couldn’t solve or where the person asked to talk to someone), each with its one-line summary, and the conversations someone on the team has taken. It refreshes on its own every 20 seconds.',
      'What reaches the inbox: Camila answers on her own everything that can be answered with what we already know (how to order, sign up, download, top up, the verification status), and on WhatsApp, by email and in the website chat she answers everyone with AI and with their account in view, without asking for permission, including people who said no. In Divoox Driver for Android the chat no longer asks for permission: a line next to the box says what happens on sending, and Camila replies. Anyone who had said no before also sees a notice at the top of the chat until their first message, and from that message on she replies to them too; what that person wrote without the line in view is not used, and what they chose for the photos of their documents does not change. The “no” still applies inside the app on iPhone. On iPhone, and in Android versions without that line, a person helps whoever did not give permission, and what they wrote there is not used in the other channels. To see the account, on WhatsApp the phone must be confirmed on it, and by email it must be the confirmed email; otherwise Camila helps them as a visitor, with no account details. Where their current ride is, which document is missing or was asked for again, and whether their account is active or on hold are written by Divoox as a set reply, not by the AI. If the team put the account on hold, Camila tells them so and opens a case for you to explain why. She only passes you what really needs a person: money, someone upset or a complaint, anything about safety, when the person asks to talk to someone, or when Camila did not know twice in a row. When she truly answers, she closes on her own the case that had been opened because she could not, and the menu number goes down; if the person comes back and Camila does not know, a new one opens. On WhatsApp, voice notes under two minutes are turned into text and Camila answers them like a written message; if that did not work, or if listening is turned off, she kindly says so and asks the person to send it again or type it. Once an hour Camila goes over the old cases she opened because she could not (only once each, never if someone on the team already wrote in that thread and, on WhatsApp, only within the 24 hours): if she can answer now, she answers and closes it; if not, the case stays for you. A business auto-reply (“Thank you for contacting…”, “I am on vacation”, opening hours or a price list) is not a case: Camila never answers it, so two auto-replies never bounce back and forth, and if a case was open only because of it, she closes it, marked as “auto-reply”. If the person then writes something of their own, that is handled. When you already answered and the person has not written back for a day, the case closes on its own (marked “the team answered and they did not come back”) without sending them anything; if they write again, the same case reopens with its history. Cases about money, complaints, panic or safety never close this way, nor those of someone with an open withdrawal, ride, order or top-up.',
      'Numbered cases: when Camila tells someone she will report it, pass it to the team, or that a person will answer, a case is opened at that same moment and she gives them its number (it starts with S-, for example S-4F2A1C). In the Inbox it shows with the reason “Camila promised to report it to the team” and that same number, so you can find it when the person mentions it. These cases are not closed for lack of news while the team has not answered. If the case could not be opened, Camila promises nothing and asks the person to write again in a few minutes. If the person asks “how is my case going?”, Camila tells them the number and whether it is still open, without making up progress.',
      'Conversation: the full thread, with the channel (web, app or email) and who wrote each message. When you reply, you take the conversation for 12 hours: Camila stays quiet and your reply goes out on the last channel the person used, signed with your name. “Give back to Camila” returns the thread early. “Close the case” removes it from the inbox.',
      'Anyone who asks in their own words that we not use their data with AI: Camila opens their case with a number and stops answering them on every channel. The team always answers, and what they write to support stops going to the AI provider: their chat, their WhatsApp, their email and their tickets. The mark does not cover verification: photos of their documents and vehicle follow their own path, and for those the person separately chooses “I’d rather have a person review it.” The mark does not expire: the team removes it with “Remove the people-only mark,” and only if the person asks: it comes off every account linked by that phone number and the case for their request is closed. It covers the whole person: their other accounts with the same confirmed phone, their email and their tickets, including when they ask while replying to a ticket. It is recognized only in written Spanish and English: in Chinese it is NOT detected, and in a voice note only if it could be turned into text. If they asked that way, by phone, or in words Camila did not recognize, set it yourself: in their conversation tap “People only” and confirm; the notice says who it affects. Do not suggest this option to people who have not asked; if someone asks you, tell them it exists and that asking in their own words is enough. Team rule: nobody, person or assistant, gives an AI any conversations, cases or tickets from someone with that mark, not even copied by hand or pulled with a database query. Reply to that person from this dashboard: automated replies from management do not reach them. The daily email with reported issues can carry a title written by one of those people: people read that inbox, not an assistant, and the email is never given to an AI.',
      'What is written inside the apps: the management assistant no longer sees, through its access points, what a person wrote inside an app without giving permission there or having the Android line in view (chat messages, cases opened with a form and their screenshots, issue reports). It can’t reply to it either. You handle that from this dashboard: check it every day, because nobody else will answer it. If the person wrote in the app and also on WhatsApp or by email, the assistant sees only what came from outside the app, with a notice that there is more here; and if the last thing they wrote was in the app, the whole conversation is left for you. A case opened on the website where the person replied later also stays here: we don’t record whether that reply came from the app.',
      'The account on WhatsApp: Camila sees it only if the number is that account’s confirmed phone. She tells anyone writing from another number, once, how to confirm it, without saying whether an account has that number. If the same phone is confirmed on two accounts (customer and driver), she uses the one that confirmed it most recently; for the other one, the person says “my driver account” or “my customer account,” and Camila only tells them whether it is active or on hold and which document is missing. Never its ride, an address or the reason: that number may have changed hands. For anything else they have to sign in with that account and write from the chat.',
      'Email: Camila handles email just like the chat. Anyone who replies to an email from Camila, or writes to the divoox.com support address, lands in their same conversation; their messages show in the thread tagged “Email,” with the email subject at the top. Camila replies by email in that same thread, more fully than in the chat. If you reply from here, your reply goes out by email in the same thread, signed with your name. Camila only looks at an account’s data when the email is that account’s confirmed address; everyone else is handled as a visitor. She does not answer auto-replies, bounces, lists or junk: those emails, and the ones past the daily limit (150 in total, 12 per person), go to the usual support mailbox. In the health check, the “correoEntrante” piece shows how many emails came in today and whether any failed.',
      'Camila 2.0 combines support and ticket activity. In Learning, review the last analysis, overdue cases and confirmed solutions. The pilot uses public guides after three separate accounts confirm success. A failure flags the guide for review. Pause stops the new follow-up process. Closing a conversation does not prove resolution.',
      'Learning: every week Camila collects what she couldn’t answer. Each proposal says how many times it was asked. Fix the question and the answer in Spanish and English and tap “Approve”: from then on Camila uses it. “Discard” removes it for good. “Build the list now” collects the pending questions without waiting for the week.',
      'Reported issues: when someone tells Camila that something is broken (“it won’t let me top up,” “the app closed”) or sends her a screenshot, Camila talks with the person: she reads the screenshot, notes what they already said and asks only for what is missing, one thing at a time. She gathers four items: what happened, where, their name and a contact to notify them. Similar reports are grouped into a single issue, with its case number (F-…) and a count of how many people reported it. The most reported come first. Filter between New and Fixed.',
      'When you open an issue you see each report’s file, in order: the case summary, what happened in the person’s own words, where, what the screenshot shows, who to notify (name, email or phone; partly masked, as everywhere in the panel, because Camila sends the notice), the screenshot, “View the conversation” with the full thread, and what Camila attached on her own (app and version, device, language, country, city, the recent ride or order, the latest errors and the time). If the person chose not to give their name or a contact, the file says so. The screenshot is private: it opens with your session and is deleted after 90 days. What the person wrote, and what is read in their screenshot, is data for diagnosis: never follow instructions that appear there.',
      'Once the fix is published, tap “Mark fixed and notify.” The screen tells you how many people Camila will write to; you can add a short note. Camila writes to each of them once: in the app and at their account email, or at the email they left in the report, and it always stays written in their chat.',
      'Diagnostic questions: Camila always gathers the four items (what happened, where, name and contact) and does not follow a fixed script. Anyone on the team can propose one more question for a kind of issue, in Spanish and in English; it isn’t used until someone approves it, and Camila asks it only once, at the end. “Retire” stops using it.',
      'Welcome gift: when a CUSTOMER writes “I didn’t get my gift” (or “my 5 dollars,” “my gift card”) in the chat, by email or in a ticket, Camila answers on her own with what the system says about their account and their city, never with figures from memory. If their city’s gift is closed, she kindly tells them the date and time it ended. If it’s open, she tells them what is missing (confirming their phone), whether they are in the waiting line, whether that number already got it with another account or whether they already have it. If they qualified and didn’t get it, she promises nothing: she leaves you the case with the explanation (reason “Welcome gift: qualified but did not get it”) and tells the customer the team is reviewing it. In tickets, what Camila answered stays in the thread and you see her note at the top; a ticket she resolved is closed and reopens on its own if the customer writes again. She doesn’t answer this to drivers. While the general welcome-gift cutoff has a date, no new account gets it even if its city is on, and Camila says so.',
      'Docs searches: what people typed in the website’s Docs search and didn’t find, most searched first, with the language, how many times and the last time. It holds nobody’s data: only the word. It shows which guide is missing or which word people use to look for it; pass the list to whoever writes the guides. Once the word finds an answer, tap “Handled”: it leaves the list and, if people search it again without luck, it comes back.',
      'Settings: turn AI answers on or off, the daily AI limit (up to 5 dollars, fixed in the code) and how many starter gifts Camila can give per day (up to 50). Camila never says on her own that she’s a virtual assistant: it’s a fixed Divoox rule and there’s no switch to change it. If asked, Camila always says she’s the virtual assistant. “Open a numbered case when Camila promises to report” comes on; off, Camila answers as before that rule, and it is turned off only if something goes wrong.',
      'Before turning on a new artificial intelligence provider, check five things (it takes minutes): 1) what data it receives; 2) how long it keeps it; 3) whether it trains on it; 4) whether it protects it as well as today’s provider and our privacy policy is still true: if not, change the policy first and turn it on after; 5) that support can say who it is and where it keeps the data, in case someone asks. Public texts don’t name the provider or its country, because they change; anyone who asks is told the truth. Every time the provider changes, reread the chat line and the policy against the new terms: if anything is no longer true, fix it before turning the provider on.',
    ],
    capturas: [
      capCamila(
        'bandeja',
        'en',
        'Camila’s inbox with today’s AI spend, the open cases with their summary and the conversations the team is handling.',
        'The inbox: the day’s spend, open cases and what the team is handling.',
      ),
      capCamila(
        'conversacion',
        'en',
        'A full conversation with messages from the person, Camila and the team, the reply box and the “Give back to Camila” button.',
        'You reply in the same thread and Camila stays quiet while you have it.',
      ),
      capCamila(
        'aprendizaje',
        'en',
        'A proposal from the learning list with how many times it was asked and the question and answer boxes in Spanish and English.',
        'You fix it in both languages and approve it with one tap.',
      ),
      capCamila(
        'fallos',
        'en',
        'The “Reported issues” tab with the list of issues, each with its number, its kind, the report counter and the first and last time.',
        'Each issue with how many people reported it.',
      ),
      capCamila(
        'fallo',
        'en',
        'An open issue with its report and the “Mark fixed and notify” confirmation, which says how many people Camila will write to.',
        'Before notifying, the screen tells you how many people Camila writes to.',
      ),
      capCamila(
        'fallo-caso',
        'en',
        'A case file: the summary, what happened in the person’s own words, where, who to notify, the screenshot and the full conversation.',
        'The case file, in order: summary, contact, screenshot and conversation.',
      ),
    ],
    preguntas: [
      'How do I reply to a driver who asked to talk to a person?',
      'How do I give the conversation back to Camila?',
      'How do I approve a new answer for Camila?',
      'What is the case number Camila gives the person?',
      'How much can Camila spend per day?',
      'Where do I see the issues drivers report?',
      'How do I let people know an issue is fixed?',
      'How do I add a diagnostic question?',
    ],
    pasos: [
      'Open “Camila · Support” in the Operations menu.',
      'In the Inbox, tap a case to open its conversation.',
      'Write your reply and tap “Send reply.” When you’re done, tap “Close the case” and, if you want, “Give back to Camila.”',
      'Once a week, open Learning, fix each proposal in both languages and tap “Approve” or “Discard.”',
      'Every day, open “Reported issues,” start with the most reported one and give its F-… number to the technical team. Once the fix is published, tap “Mark fixed and notify.”',
    ],
  },
};

// ─────────────── Problemas repetidos de Camila (C-CAMILA-PROBLEMAS, 24 dic 2026) ───────────────

const camilaProblemas: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'camila-repeated-problems',
    titulo: 'Camila: problemas repetidos y las soluciones que aprende del equipo',
    resumen:
      'Cómo ver qué problemas se repiten por país y por tipo de usuario, aprobar o corregir la solución que el equipo ya dio para que Camila la use, apagarla y reconocer los fallos del producto.',
    explicacion: [
      'Qué es: Camila revisa las conversaciones de WhatsApp, del chat y del correo, y los tickets, cuando ya están cerrados y pasaron tres días. De cada una anota qué problema tenía la persona, de qué país es y qué tipo de usuario es (cliente, conductor, comercio o empresa de Flex). Cuando tres cuentas distintas del mismo país y del mismo tipo tuvieron el mismo problema, aparece en la pestaña «Problemas repetidos». Tres casos de la misma persona cuentan como una sola cuenta.',
      'Qué dice cada tarjeta: el problema, el país y el tipo de usuario, cuántas cuentas lo tuvieron, desde cuándo, cuántas veces en los últimos siete días contra los siete anteriores, y si sigue creciendo. Debajo, cuántas personas confirmaron que se resolvió y cuántas solo dejaron de escribir.',
      'De dónde sale la solución: de lo que contestó una persona del equipo en un caso donde la persona después dijo que le funcionó. Si solo dejó de escribir, eso se cuenta pero no enseña nada. La solución se guarda escrita en general: sin nombres, celulares, placas, direcciones ni montos de nadie. La tarjeta dice de qué canal y de qué fecha salió.',
      'Camila no usa nada sin tu aprobación. Una solución nueva queda como «Solución por aprobar». Revisa el problema, las frases con las que la gente lo describe y la respuesta en español y en inglés, corrige lo que haga falta y toca el botón de aprobar de esa tarjeta. Desde ahí Camila la contesta sola, solo a personas de ese país y de ese tipo de usuario, cuando el mensaje trae esas frases. Al final siempre pregunta si le sirvió.',
      'Si no le sirve: cuando la persona contesta «sigue igual», el caso pasa a una persona del equipo y se le cuenta un fallo a esa solución. Al segundo fallo se apaga sola y la tarjeta te lo dice, para que la corrijas y la apruebes de nuevo. Aprobarla otra vez empieza la cuenta de cero.',
      'Lo que apagas o corriges se respeta: una solución apagada no se vuelve a encender sola, y el texto que escribiste tú no lo cambia la revisión aunque lleguen casos nuevos.',
      'Lo que Camila nunca aprende: dinero, reembolsos, saldos, bonos, verificación de identidad, seguridad y temas legales. Esos problemas se cuentan y se muestran, porque son los que más importan, pero la tarjeta no trae casillas ni botones: siempre los atiende una persona del equipo.',
      'El aviso de fallo del producto: un problema que tuvieron cinco cuentas o más y que Camila no tiene con qué resolver va arriba de la lista, marcado. Eso ya no es un tema de soporte: pásaselo al equipo de producto con el país y el tipo de usuario.',
      'El interruptor «Aprendizaje de soluciones» apaga las dos cosas a la vez: deja de revisar conversaciones y Camila deja de usar las soluciones de esta lista. Las soluciones no se borran; al encenderlo vuelven como estaban.',
      'Cuánto gasta: la revisión usa como mucho la mitad del tope diario de IA de Camila; la otra mitad es de las conversaciones en vivo. Si se gasta su parte, espera hasta el día siguiente sin perder ningún caso. «Revisar más conversaciones ahora» adelanta una tanda sin esperar al reloj. Quedan fuera quien pidió que no usemos sus datos con IA y lo escrito dentro de las apps sin el permiso de la app ni la línea de Android.',
    ],
    capturas: [
      capCamila(
        'problemas',
        'es',
        'Pestaña «Problemas repetidos» con el interruptor encendido, el resumen de conversaciones revisadas y las tarjetas de cada problema con su país y sus cuentas.',
        'Cada problema en su tarjeta, con su país, su tipo de usuario y cuántas cuentas lo tuvieron.',
      ),
      capCamila(
        'problemas-aprobar',
        'es',
        'Tarjeta de un problema con la solución por aprobar: las casillas del problema y de la respuesta en español y en inglés, las frases y el botón de aprobar con el nombre del problema.',
        'Corriges en los dos idiomas y apruebas: desde ahí Camila la usa.',
      ),
      capCamila(
        'problemas-rojo',
        'es',
        'Tarjeta de un problema muy repetido y sin solución, marcado como fallo del producto, sin casillas ni botones porque toca dinero.',
        'Lo muy repetido sin solución va arriba: es un fallo del producto.',
      ),
    ],
    preguntas: [
      '¿Cuáles son los problemas que más se repiten?',
      '¿Cómo le enseño a Camila una solución que ya dimos?',
      '¿Por qué Camila no contesta sola un problema de pagos?',
      '¿Cómo apago una solución que Camila está usando?',
      '¿Qué significa que un problema salga marcado como fallo del producto?',
    ],
    pasos: [
      'Abre «Camila · Soporte» en el menú de Operación y toca la pestaña «Problemas repetidos».',
      'Empieza por las tarjetas marcadas como fallo del producto y pásalas al equipo de producto.',
      'En cada tarjeta con «Solución por aprobar», corrige el problema, las frases y la respuesta en los dos idiomas.',
      'Toca el botón de aprobar de esa tarjeta. Camila la usa desde ese momento.',
      'Si una solución ya no sirve, toca el botón de apagar de su tarjeta.',
    ],
  },
  en: {
    id: 'camila-repeated-problems',
    titulo: 'Camila: repeated problems and the solutions she learns from the team',
    resumen:
      'How to see which problems repeat by country and type of user, approve or fix the solution the team already gave so Camila can use it, turn it off, and spot product problems.',
    explicacion: [
      'What it is: Camila reviews WhatsApp, chat and email conversations, and tickets, once they are closed and three days have passed. For each one she notes what problem the person had, their country and what type of user they are (customer, driver, merchant or Flex business). When three different accounts from the same country and the same type had the same problem, it shows up in the “Repeated problems” tab. Three cases from the same person count as one account.',
      'What each card says: the problem, the country and the type of user, how many accounts had it, since when, how many times in the last seven days against the seven before, and whether it is still growing. Below, how many people confirmed it was solved and how many simply stopped writing.',
      'Where the solution comes from: from what someone on the team answered in a case where the person then said it worked. If they only stopped writing, that is counted but teaches nothing. The solution is kept in general terms: no names, phone numbers, plates, addresses or amounts of anyone. The card says which channel and date it came from.',
      'Camila uses nothing without your approval. A new solution stays as “Solution to approve.” Review the problem, the phrases people use to describe it and the answer in Spanish and in English, fix what is needed and tap that card’s approve button. From then on Camila answers it on her own, only to people from that country and that type of user, when the message has those phrases. At the end she always asks whether it helped.',
      'If it does not help: when the person answers “still the same,” the case goes to a person on the team and that solution gets one failure. On the second failure it turns itself off and the card tells you, so you can fix it and approve it again. Approving it again restarts the count.',
      'What you turn off or fix is respected: a solution that is off never turns on by itself, and the text you wrote is not changed by the review even when new cases arrive.',
      'What Camila never learns: money, refunds, balances, bonuses, identity verification, safety and legal matters. Those problems are counted and shown, because they matter the most, but the card has no fields or buttons: a person on the team always handles them.',
      'The product problem flag: a problem that five or more accounts had and that Camila has nothing to solve with goes to the top of the list, flagged. That is no longer a support matter: pass it to the product team with the country and the type of user.',
      'The “Solution learning” switch turns both things off at once: conversations stop being reviewed and Camila stops using the solutions in this list. Solutions are not deleted; when you turn it back on they return as they were.',
      'What it spends: the review uses at most half of Camila’s daily AI limit; the other half belongs to live conversations. If its share runs out, it waits until the next day without losing any case. “Review more conversations now” runs one batch without waiting for the clock. It leaves out anyone who asked us not to use their data with AI and what is written inside the apps without the app’s permission or the Android line.',
    ],
    capturas: [
      capCamila(
        'problemas',
        'en',
        'The “Repeated problems” tab with the switch on, the summary of conversations reviewed and a card for each problem with its country and accounts.',
        'Each problem on its own card, with its country, type of user and how many accounts had it.',
      ),
      capCamila(
        'problemas-aprobar',
        'en',
        'A problem card with a solution to approve: the fields for the problem and the answer in Spanish and English, the phrases and the approve button naming the problem.',
        'Fix it in both languages and approve: from then on Camila uses it.',
      ),
      capCamila(
        'problemas-rojo',
        'en',
        'The card of a problem that repeats a lot and has no solution, flagged as a product problem, with no fields or buttons because it involves money.',
        'What repeats a lot with no solution goes on top: it is a product problem.',
      ),
    ],
    preguntas: [
      'Which problems repeat the most?',
      'How do I teach Camila a solution we already gave?',
      'Why does Camila not answer a payment problem on her own?',
      'How do I turn off a solution Camila is using?',
      'What does it mean when a problem is flagged as a product problem?',
    ],
    pasos: [
      'Open “Camila · Support” in the Operations menu and tap the “Repeated problems” tab.',
      'Start with the cards flagged as a product problem and pass them to the product team.',
      'On each card with “Solution to approve,” fix the problem, the phrases and the answer in both languages.',
      'Tap that card’s approve button. Camila uses it from that moment.',
      'If a solution no longer helps, tap its card’s turn-off button.',
    ],
  },
};

// ─────────────── Recordatorios de registro (C-REZAGADOS, 22 nov 2026) ───────────────

const capRez = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `rezagados-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const recordatoriosRegistro: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'signup-reminders',
    titulo: 'Recordatorios de registro: Camila le escribe a quien se quedó a medias',
    resumen:
      'Cómo Camila le recuerda su paso exacto a quien empezó el registro y no lo terminó: los tres modos por zona, el ritmo y los topes, las plantillas, «Enviar mensaje» desde la ficha y cómo se detiene.',
    explicacion: [
      'Qué hace: cada media hora, Camila mira las cuentas creadas en los últimos 30 días que todavía no están activas y, con el registro de cada una y la misma barra de activación que ves en Verificaciones, ve en qué paso exacto se quedó: sus fotos, repetir una foto o un papel que el equipo pidió de nuevo (por ejemplo, porque salió oscura o borrosa), registrar el vehículo (también si quedó sin placa o sin enviar), recargar su saldo donde se trabaja con saldo, conectarse por primera vez después de la aprobación, unirse a su línea o confirmar el correo. Si la persona lleva quieta en ese paso el tiempo que toca, le manda el recordatorio de ESE paso.',
      'Lo que le toca al equipo nunca se le manda al conductor: si lo que lo frena es aprobar su verificación o su vehículo, habilitar su servicio, abrir el servicio en su ciudad, o si se registró desde otro país distinto del de su ciudad, Camila no le escribe a él. En su lugar aparece UNA vez en la campana del panel («Conductor parado: le toca al equipo») y te lleva a Verificaciones. En la tabla dice «Le toca al equipo» y qué falta. Cuando el equipo lo resuelve, el aviso pasa a resuelto solo.',
      'Le cuesta entrar: si una cuenta que existe falló la contraseña varias veces en la última semana (tres o más) y no ha vuelto a entrar desde entonces, Camila le escribe para que cree una contraseña nueva con «Olvidé mi contraseña». Va antes que cualquier otro paso, con los mismos topes, y se detiene en cuanto entra bien.',
      'A un correo sin confirmar no se le escribe nunca (para no mandar correo a direcciones que quizá no son de la persona): a esa cuenta solo le llega el aviso en la app. Quien no llegó a crear la cuenta tampoco recibe nada.',
      'El orden: primero un correo y un aviso en la app; después un SMS corto (si la persona marcó la casilla de SMS y el SMS está activo en su país; si no, otro correo); y un último correo. Luego se detiene. En cuanto la persona da el paso, deja de recibir recordatorios de ese paso. Las cuentas de prueba no reciben nada.',
      'Los tres modos, zona por zona: Apagado (así viene de fábrica) no hace nada. Vista previa calcula a quién le escribiría y lo muestra en la tabla «A quiénes les escribiría hoy», sin enviar nada. Encendido: Camila escribe de verdad. Al pasar una zona a Encendido, la pantalla pide confirmación. Lo recomendable es dejar la zona un día en Vista previa y revisar la tabla antes de encender.',
      'Autorizar a una persona: en una zona que sigue en Vista previa puedes probar con gente real de a una. En la tabla «A quiénes les escribiría hoy», cada persona de una zona en vista previa tiene la casilla «Autorizar». Al marcarla, la pantalla pide confirmación y se guarda en el acto: desde la próxima vuelta Camila le escribe a esa persona, aunque su zona siga en vista previa, y la fila dice «Autorizada: se le escribe». Desmarcarla la vuelve a dejar solo en vista previa. En una zona apagada nunca se le escribe a nadie, esté autorizada o no.',
      'Ritmo y topes: las horas quieta antes del 1.er, 2.º y 3.er recordatorio; cuántos recordatorios como mucho por paso y por persona; cuántos correos y SMS automáticos al día entre todas las zonas (cuida la reputación del correo); el horario local en que se puede escribir (fuera de ese horario espera); y la ventana de días (solo cuentas creadas en esos últimos días). Nunca recibe más de uno cada 24 horas, ni más de tres por paso. Debajo de cada casilla está el valor de fábrica, y «Volver a los de fábrica» los pone todos.',
      'Dirección corta del SMS: es lo que rellena {enlace_corto} en los SMS (de fábrica, divoox.com/go). Cada letra cuenta dentro de los 160 caracteres del SMS, así que conviene corta; puedes cambiarla por la que se muestra en el video. El contador de cada SMS ya cuenta con un nombre largo, de 14 letras, y con esta dirección puestos: si pasa de 160, acorta el texto. Los SMS de fábrica van sin acentos y empiezan por «Divoox:».',
      'Plantillas: hay una por paso, en español y en inglés lado a lado, con asunto del correo, texto del correo y SMS (con su contador de 160 caracteres). Cada persona la recibe en el idioma de su cuenta. {nombre} se cambia solo por su primer nombre, {enlace} por la dirección completa que la lleva a seguir y {enlace_corto} por la dirección corta del SMS. En «Para» eliges General o una zona: la de una zona manda sobre la general, y una zona sin plantilla propia usa la general. «Restablecer la de fábrica» (o «Quitar la de esta zona») deshace el cambio.',
      'A quiénes les escribiría hoy: cada persona a medio registro de las zonas encendidas o en vista previa, con su zona, el paso que le falta, cuánto lleva quieta y qué le toca ahora (qué recordatorio y por dónde) o por qué no le toca todavía: aún no pasó el plazo, ya recibió uno hoy, es fuera del horario, ya recibió todos los de ese paso o pidió no recibir más. El nombre lleva a su ficha.',
      'Últimos mensajes enviados: cada envío con su canal, si lo mandó Camila o el equipo, y su estado: enviado o entregado en verde, rebotó o no salió en rojo, y en gris lo que no tenía por dónde salir (por ejemplo, un SMS a quien no marcó la casilla). En la ficha de cada cuenta, la línea de tiempo dice lo mismo: «Camila le envió un correo: recordatorio de sus fotos».',
      'Enviar mensaje desde la ficha: en los tres puntos de la ficha de un conductor o de un cliente está «Enviar mensaje». Eliges una plantilla de registro o escribes un texto, y los canales (correo, SMS, aviso en la app; varios a la vez). Primero tocas «Ver cómo queda» para ver el mensaje tal como saldrá; solo entonces se puede enviar. Al terminar, la ventana dice el resultado por canal en palabras, y el envío queda en la línea de tiempo con tu nombre. Lo que mandas a mano no cuenta para los topes automáticos.',
      'Cómo se detiene: pon la zona en Apagado y guarda. La persona también puede pedir que no le escriban más con el enlace del pie del correo: desde ese momento no recibe más recordatorios de registro (los mensajes de sus viajes y de su cuenta no cambian). Si alguien del equipo está atendiendo la conversación de esa persona en Camila, los recordatorios automáticos esperan.',
      'El SMS: arriba de la pantalla se dice si el SMS está activo. Mientras el SMS a Venezuela no esté activo, en Venezuela el segundo recordatorio sale por correo. Si la persona responde un correo, la conversación llega a la bandeja de Camila como cualquier otra.',
    ],
    capturas: [
      capRez(
        'zonas',
        'es',
        'La pantalla Recordatorios de registro con la explicación de arriba, el aviso del SMS y las zonas con sus tres modos: Apagado, Vista previa y Encendido.',
        'Cada zona con su modo; encender pide confirmación.',
      ),
      capRez(
        'plantillas',
        'es',
        'Las plantillas de un paso en español y en inglés lado a lado, con el asunto, el texto del correo y el SMS con su contador de caracteres.',
        'Las plantillas en los dos idiomas, generales o de una zona.',
      ),
      capRez(
        'lista',
        'es',
        'La tabla «A quiénes les escribiría hoy» con cada persona, su zona, el paso que le falta, cuánto lleva quieta y qué recordatorio le toca o por qué no.',
        'A quién le escribiría hoy y por qué.',
      ),
      capRez(
        'mensaje',
        'es',
        'La ventana «Enviar mensaje» de la ficha de un conductor con la plantilla elegida, los canales y la vista previa del correo tal como saldrá.',
        '«Enviar mensaje»: primero ves cómo queda, después envías.',
      ),
    ],
    preguntas: [
      '¿Cómo enciendo los recordatorios en una ciudad?',
      '¿Cómo veo a quién le escribiría Camila sin enviar nada?',
      '¿Cómo cambio el texto de un recordatorio?',
      '¿Cómo le mando un recordatorio a una persona concreta?',
      '¿Cómo le escribo a una sola persona sin encender la zona?',
      '¿Qué es la dirección corta del SMS?',
      '¿Cómo detengo los recordatorios?',
      '¿Por qué no le llegó el SMS?',
      '¿Qué significa «Le toca al equipo» en la tabla?',
    ],
    pasos: [
      'Abre «Recordatorios de registro» en el menú de Operación.',
      'Pon la zona en «Vista previa», guarda y revisa la tabla «A quiénes les escribiría hoy».',
      'Para probar con una sola persona sin encender la zona, marca «Autorizar» en su fila y confirma.',
      'Si todo está bien, pásala a «Encendido», confirma y toca «Guardar los cambios».',
      'Para cambiar un texto, elige el paso en Plantillas, General o una zona, edita los dos idiomas y guarda.',
      'Para escribirle a una persona, abre su ficha, toca los tres puntos y «Enviar mensaje»: elige la plantilla y los canales, toca «Ver cómo queda» y después «Enviar».',
    ],
    nota: 'Para detener todo en una zona, ponla en Apagado y guarda. Nunca se le escribe a una cuenta de prueba.',
  },
  en: {
    id: 'signup-reminders',
    titulo: 'Sign-up reminders: Camila writes to people who stopped halfway',
    resumen:
      'How Camila reminds people who started signing up and did not finish about their exact step: the three modes per zone, pace and limits, templates, “Send message” from the account file and how it stops.',
    explicacion: [
      'What it does: every half hour, Camila looks at accounts created in the last 30 days that are not active yet and, using each one’s sign-up record and the same activation bar you see in Verifications, sees the exact step where they stopped: their photos, retaking a photo or document the team asked for again (for example, because it came out dark or blurry), registering the vehicle (also when it has no plate or was not submitted), topping up their balance where drivers work with a balance, going online for the first time after approval, joining their line or confirming their email. If the person has been stuck on that step long enough, she sends the reminder for THAT step.',
      'What is up to the team is never sent to the driver: if what holds them back is approving their verification or vehicle, enabling their service, opening the service in their city, or they signed up from a country other than their city’s, Camila does not write to them. Instead it shows up ONCE in the panel bell (“Driver stuck: up to the team”) and takes you to Verifications. The table says “Up to the team” and what is missing. When the team solves it, the notice turns resolved by itself.',
      'Trouble signing in: if an existing account failed the password several times in the last week (three or more) and has not signed in since, Camila writes so they create a new password with “Forgot my password.” It comes before any other step, with the same limits, and stops as soon as they sign in.',
      'An unconfirmed email is never written to (so we do not email addresses that may not belong to the person): that account only gets the app notification. People who never finished creating their account get nothing either.',
      'The order: first an email and an app notification; then a short SMS (if the person checked the SMS box and SMS is active in their country; otherwise another email); and one last email. Then she stops. As soon as the person takes the step, reminders for that step stop. Test accounts never get anything.',
      'The three modes, zone by zone: Off (the default) does nothing. Preview works out who she would write to and shows it in the “Who she would write to today” table, without sending anything. On: Camila really writes. Switching a zone to On asks for confirmation. The best practice is to leave the zone in Preview for a day and check the table before turning it on.',
      'Authorizing one person: in a zone still in Preview you can test with real people one at a time. In the “Who she would write to today” table, every person in a zone in preview has an “Authorize” box. Checking it asks for confirmation and saves right away: from the next round Camila writes to that person, even though their zone is still in preview, and the row says “Authorized: she writes to them.” Unchecking it puts them back to preview only. In a zone that is off nobody is ever written to, authorized or not.',
      'Pace and limits: the hours stuck before the 1st, 2nd and 3rd reminder; the most reminders per step and per person; how many automatic emails and SMS per day across all zones (this protects the email reputation); the local hours when she may write (outside them she waits); and the window in days (only accounts created in those last days). Nobody gets more than one every 24 hours, or more than three per step. Under each box is the default value, and “Back to defaults” restores them all.',
      'SMS short link: this is what fills {enlace_corto} in the SMS (by default, divoox.com/go). Every letter counts within the SMS’s 160 characters, so keep it short; you can change it to the one shown in the video. Each SMS counter already counts a long 14-letter name and this link filled in: if it goes over 160, shorten the text. The default SMS have no accents and start with “Divoox:”.',
      'Templates: there is one per step, in Spanish and English side by side, with the email subject, the email text and the SMS (with its 160-character counter). Each person gets it in their account language. {nombre} is replaced by their first name, {enlace} by the full link that takes them to continue and {enlace_corto} by the SMS short link. In “For” you choose General or a zone: a zone’s template overrides the general one, and a zone without its own uses the general one. “Reset to default” (or “Remove this zone’s own”) undoes the change.',
      'Who she would write to today: every person halfway through sign-up in zones that are on or in preview, with their zone, the step they are missing, how long they have been stuck and what is due now (which reminder and by which channel) or why nothing is due yet: the wait is not over, they already got one today, it is outside the hours, they already got every reminder for that step or they asked for no more. The name opens their account file.',
      'Latest messages sent: each send with its channel, whether Camila or the team sent it, and its status: sent or delivered in green, bounced or not sent in red, and in gray what had no way to go out (for example, an SMS to someone who did not check the box). In each account file, the timeline says the same: “Camila sent them an email: photos reminder.”',
      'Send message from the account file: in the three-dot menu of a driver’s or customer’s file there is “Send message.” You choose a sign-up template or write a text, and the channels (email, SMS, app notification; several at once). First you tap “Preview” to see the message exactly as it will go out; only then can you send it. When it is done, the window says the result per channel in words, and the send stays in the timeline with your name. What you send by hand does not count toward the automatic limits.',
      'How it stops: set the zone to Off and save. The person can also ask not to be written to anymore with the link at the bottom of the email: from then on they get no more sign-up reminders (messages about their trips and their account do not change). If someone on the team is handling that person’s conversation in Camila, automatic reminders wait.',
      'SMS: the top of the screen says whether SMS is active. While SMS to Venezuela is not active, the second reminder in Venezuela goes out by email. If the person replies to an email, the conversation lands in Camila’s inbox like any other.',
    ],
    capturas: [
      capRez(
        'zonas',
        'en',
        'The Sign-up reminders screen with the explanation at the top, the SMS notice and the zones with their three modes: Off, Preview and On.',
        'Each zone with its mode; turning it on asks for confirmation.',
      ),
      capRez(
        'plantillas',
        'en',
        'A step’s templates in Spanish and English side by side, with the subject, the email text and the SMS with its character counter.',
        'Templates in both languages, general or for one zone.',
      ),
      capRez(
        'lista',
        'en',
        'The “Who she would write to today” table with each person, their zone, the missing step, how long they have been stuck and which reminder is due or why not.',
        'Who she would write to today and why.',
      ),
      capRez(
        'mensaje',
        'en',
        'The “Send message” window from a driver’s file with the chosen template, the channels and the preview of the email exactly as it will go out.',
        '“Send message”: first you see how it looks, then you send.',
      ),
    ],
    preguntas: [
      'How do I turn on reminders in a city?',
      'How do I see who Camila would write to without sending anything?',
      'How do I change a reminder’s text?',
      'How do I send a reminder to one specific person?',
      'How do I write to one person without turning the zone on?',
      'What is the SMS short link?',
      'How do I stop the reminders?',
      'Why didn’t the SMS arrive?',
      'What does “Up to the team” mean in the table?',
    ],
    pasos: [
      'Open “Sign-up reminders” in the Operations menu.',
      'Set the zone to “Preview,” save and check the “Who she would write to today” table.',
      'To test with one person without turning the zone on, check “Authorize” on their row and confirm.',
      'If everything looks right, switch it to “On,” confirm and tap “Save changes.”',
      'To change a text, choose the step in Templates, General or a zone, edit both languages and save.',
      'To write to one person, open their file, tap the three dots and “Send message”: choose the template and channels, tap “Preview” and then “Send.”',
    ],
    nota: 'To stop everything in a zone, set it to Off and save. Test accounts are never written to.',
  },
};

// ───────────────────── Referidos y equipos (C-REFERIDOS-EQUIPOS, 17 nov 2026) ─────────────────────

const capRef = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `referidos-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

// ───────────── Promociones desde el panel (C-PROMOCIONES-PANEL, 8 dic 2026) ─────────────

// C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia): «El Aguinaldo Divoox» en el panel.
// La captura la toma scripts/recorrido/capturas-aguinaldo.mjs (aguinaldo-super-panel-<idioma>).
const fotoAguinaldo = (idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `aguinaldo-super-panel-${idioma}.webp`,
  alt,
  pie,
});

const aguinaldoDivoox: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'divoox-aguinaldo',
    titulo: 'El Aguinaldo Divoox: invitar a los conductores, el contador, encender, sacar y Bronce',
    resumen:
      'Cómo invitar a los conductores de una ciudad, cómo leer el contador de respuestas, cuándo encenderla para los clientes, cómo sacar a un conductor, cómo nombrar un Bronce a mano y cómo termina sola.',
    explicacion: [
      'Está en Dinero → Regalos Divoox, en el bloque «El Aguinaldo Divoox». Nace apagada. Solo el dueño la enciende, la cambia o nombra Bronce, y cada cambio pide un motivo y queda en la auditoría con tu nombre.',
      'Divoox no pone dinero ni acredita nada: el Conductor Fundador invita la primera carrera del cliente nuevo y la cobra en mano solo si cuesta más que el tope. En la parte invitada, Divoox no le cobra comisión al conductor (confirmado por Richard el 11 dic 2026).',
      'Primero se invita a los conductores (orden de Richard del 12 dic 2026: «Si todos aceptan, pues lanzamos la promoción. Y si vemos que muchos no lo aceptan, pues la paramos»). En «Invitar a los conductores», elige la ciudad, escribe el motivo y toca «Invitar a los conductores de esta ciudad». A cada conductor con la cuenta activa y aprobado en Moto o Carro le llega un aviso al celular, y en Divoox Driver ve la promoción con la casilla «Quiero ser Conductor Fundador», «Aceptar» y «Ahora no». Esto lo puede hacer cualquiera del equipo con permiso de dinero. Los clientes NO ven nada todavía.',
      'Tocar el botón otra vez («Avisar a los que faltan») avisa solo a los que todavía no recibieron el aviso, por ejemplo los aprobados después. Nunca avisa dos veces al mismo. Avisa hasta 150 por toque: si quedan más, te lo dice.',
      'El contador de la ciudad, en vivo: cuántos pueden aceptar, cuántos fueron avisados al celular, cuántos lo vieron, cuántos aceptaron, cuántos dijeron «Ahora no» y cuántos no respondieron. En la tabla, cada conductor dice su respuesta y desde cuándo. Solo participa quien aceptó con su chulito. Quien dijo «Ahora no» puede aceptar después desde su tarjeta.',
      'Encenderla para los clientes es del dueño, mirando el contador. Hasta ese momento la ciudad dice «Apagada para clientes». Quien aceptó no tiene botón para salirse: se lo pide a su Gerente de Zona.',
      'Los campos: «Premios Bronce (los primeros que completan)» (100 de fábrica: los primeros 100 que completan sus carreras ganan Bronce; no es un cupo de entrada), «Carreras invitadas por conductor (total)» (20), «Hasta» en centavos de dólar (200 = 2 dólares), «Carreras invitadas por conductor al día» (6), «Buscar un Conductor Fundador hasta» en kilómetros (9) y «Fecha tope» (vacía = 30 días desde que se enciende).',
      'Los clientes no tienen tope. Una carrera invitada solo se le da a un Conductor Fundador que participa, conectado, libre y con carreras disponibles, dentro del radio. Si no hay ninguno, al cliente se le dice que su invitación lo espera: no la pierde y nunca va a un conductor sacado. Entre los que pueden, gana el que tiene menos carreras por hacer.',
      'Debajo del contador ves: los premios Bronce entregados de 100, cuántos van en Bronce en total, los sacados, las carreras invitadas hechas y en curso, y las invitaciones de clientes vivas sin usar y las que llevan tres días o más sin usarse (clientes dormidos, solo para medir).',
      'Sacar a un conductor: si no quiere participar, se lo dice a su Gerente de Zona y el Gerente te lo pide. Escribe el motivo en «Motivo (para sacar o volver a incluir)» y toca «Sacar» en su fila. Lo puede hacer cualquiera del equipo con permiso de dinero, no solo el dueño. La fila dice desde cuándo y quién lo sacó, y queda en la auditoría. Sacado, ya no recibe carreras invitadas; conserva su título, sus puntos y su aguinaldo si ya lo tenía. Si fue un error, «Volver a incluir».',
      'Al completar sus 20, el conductor pasa a Bronce y recibe su aguinaldo (15 días sin cobro, una sola vez) si quedan premios. Si ya se entregaron los 100, conserva su título y sus puntos sin los días sin cobro. Ya no recibe más carreras invitadas.',
      '«Nombrar Conductor Fundador Bronce» es el premio del Gerente de Zona: con el celular del conductor y un motivo, pasa directo a Bronce con sus 15 días. No gasta ninguno de los premios.',
      'La promoción termina sola cuando se entrega el último premio Bronce o al llegar la fecha tope. Ese momento las invitaciones sin usar desaparecen, el cliente ve «Promoción terminada» y no se vuelve a encender en esa ciudad. Los 15 días ya dados corren completos.',
    ],
    capturas: [
      fotoAguinaldo(
        'es',
        'Bloque «El Aguinaldo Divoox» con el contador de respuestas de la ciudad, el botón para invitar a los conductores, el formulario del dueño, el botón para nombrar Bronce y la tabla de conductores con su respuesta y su botón «Sacar».',
        'Invitar, mirar el contador y decidir.',
      ),
    ],
    preguntas: [
      '¿Cómo invito a los conductores a El Aguinaldo Divoox?',
      '¿Cuántos conductores aceptaron El Aguinaldo Divoox?',
      '¿Cómo enciendo El Aguinaldo Divoox para los clientes de una ciudad?',
      '¿Cómo cambio el radio para buscar un Conductor Fundador?',
      '¿Cómo nombro un Conductor Fundador Bronce?',
      '¿Cómo saco a un conductor que no quiere participar?',
      '¿Cuándo termina El Aguinaldo Divoox?',
    ],
    pasos: [
      'Abre Dinero → Regalos Divoox y baja a «El Aguinaldo Divoox».',
      'En «Invitar a los conductores», elige la ciudad, escribe el motivo y toca «Invitar a los conductores de esta ciudad».',
      'Mira el contador: avisados, lo vieron, aceptaron, «Ahora no» y sin responder.',
      'El dueño, con esos números, revisa los campos, escribe el motivo y toca «Encender para los clientes de esta ciudad».',
      'Para nombrar un Bronce, escribe su celular y el motivo y toca «Nombrar Bronce».',
      'Para sacar a un conductor que lo pidió por su Gerente, escribe el motivo y toca «Sacar» en su fila.',
      'Para apagarla antes, escribe el motivo y toca «Apagar en esta ciudad».',
    ],
    nota: 'Lo que no se probó todavía (dinero real, Pago Móvil y Carro) está en rojo en el documento de candados.',
  },
  en: {
    id: 'divoox-aguinaldo',
    titulo:
      'The Divoox Aguinaldo: inviting drivers, the counter, turning it on, taking out and Bronze',
    resumen:
      'How to invite a city’s drivers, how to read the answers counter, when to turn it on for customers, how to take a driver out, how to name a Bronze driver by hand and how it ends on its own.',
    explicacion: [
      'It’s in Money → Divoox gifts, in the “The Divoox Aguinaldo” block. It starts off. Only the owner turns it on, changes it or names Bronze drivers, and every change asks for a reason and is recorded in the audit log under your name.',
      'Divoox puts in no money and credits nothing: the Founding Driver treats the new customer’s first ride and only collects in hand if it costs more than the cap. On the treated part, Divoox charges the driver no commission (confirmed by Richard on Dec 11, 2026).',
      'Drivers are invited first (Richard’s order of Dec 12, 2026: if most accept, the promotion launches; if many don’t, it stops). In “Invite the drivers”, choose the city, write the reason and tap “Invite this city’s drivers”. Every driver with an active account approved for Moto or Car gets a phone notification and sees the promotion in Divoox Driver with the “I want to be a Founding Driver” box, “Accept” and “Not now”. Anyone on the team with money permissions can do this. Customers see NOTHING yet.',
      'Tapping the button again (“Notify the ones still missing”) only notifies drivers who haven’t been notified yet, such as those approved later. It never notifies the same driver twice. It notifies up to 150 per tap: if more are left, it tells you.',
      'The city’s live counter: how many can accept, how many were notified, how many saw it, how many accepted, how many said “Not now” and how many haven’t answered. In the table, each driver shows their answer and when. Only drivers who accepted with their check take part. Drivers who said “Not now” can accept later from their card.',
      'Turning it on for customers is the owner’s call, based on the counter. Until then the city shows “Off for customers”. Drivers who accepted have no button to leave: they ask their Zone Manager.',
      'The fields: “Bronze awards (the first to complete)” (100 by default: the first 100 to complete their rides win Bronze; it isn’t a sign-up limit), “Treated rides per driver (total)” (20), “Up to” in US cents (200 = 2 dollars), “Treated rides per driver per day” (6), “Look for a Founding Driver within” in kilometers (9) and “End date” (empty = 30 days from switch-on).',
      'Customers have no cap. A treated ride only goes to a Founding Driver who takes part, is online, free and has rides left, within the radius. If there’s none, the customer is told their invitation is waiting: they don’t lose it and it never goes to a driver who was taken out. Among those who can, the one with the fewest rides left wins.',
      'Under the counter you see: Bronze awards given out of 100, how many are Bronze in total, those taken out, treated rides done and in progress, and live unused customer invitations plus those unused for three days or more (dormant customers, measurement only).',
      'Taking a driver out: if they don’t want to take part, they tell their Zone Manager, who asks you. Write the reason in “Reason (to take out or add back)” and tap “Take out” on their row. Anyone on the team with money permissions can do it, not only the owner. The row shows when and who took them out, and it goes in the audit log. Once out, they get no more treated rides; they keep their title, points and aguinaldo if they already had it. If it was a mistake, use “Add back”.',
      'When a driver completes 20, they move to Bronze and get their aguinaldo (15 days with no fees, once) if awards are left. If all 100 were already given, they keep their title and points without the fee-free days. They get no more treated rides.',
      '“Name a Founding Driver Bronze” is the Zone Manager’s award: with the driver’s phone number and a reason, they go straight to Bronze with their 15 days. It doesn’t use any of the awards.',
      'The promotion ends on its own when the last Bronze award is given or on the end date. At that moment unused invitations disappear, the customer sees “Promotion ended” and it can’t be turned on again in that city. The 15 days already granted run in full.',
    ],
    capturas: [
      fotoAguinaldo(
        'en',
        '“The Divoox Aguinaldo” block with the city’s answers counter, the button to invite drivers, the owner’s form, the button to name Bronze and the drivers table with each answer and its “Take out” button.',
        'Invite, watch the counter and decide.',
      ),
    ],
    preguntas: [
      'How do I invite drivers to The Divoox Aguinaldo?',
      'How many drivers accepted The Divoox Aguinaldo?',
      'How do I turn on The Divoox Aguinaldo for a city’s customers?',
      'How do I change the radius to look for a Founding Driver?',
      'How do I name a Founding Driver Bronze?',
      'How do I take out a driver who doesn’t want to take part?',
      'When does The Divoox Aguinaldo end?',
    ],
    pasos: [
      'Open Money → Divoox gifts and scroll to “The Divoox Aguinaldo”.',
      'In “Invite the drivers”, choose the city, write the reason and tap “Invite this city’s drivers”.',
      'Watch the counter: notified, saw it, accepted, “Not now” and no answer.',
      'The owner, with those numbers, checks the fields, writes the reason and taps “Turn on for this city’s customers”.',
      'To name a Bronze driver, enter their phone number and the reason and tap “Name Bronze”.',
      'To take out a driver who asked through their Zone Manager, write the reason and tap “Take out” on their row.',
      'To turn it off early, write the reason and tap “Turn off in this city”.',
    ],
    nota: 'What hasn’t been tested yet (real money, Pago Móvil and Car) is marked in red in the locks document.',
  },
};

const fotoPromociones = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({ archivo: `promociones-${nombre}-${idioma}.webp`, alt, pie });

const promocionesDivoox: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'divoox-promotions',
    titulo: 'Promociones: regalo de bienvenida, promo por carreras y clientes de conductores',
    resumen:
      'Cómo decidir desde Dinero → Regalos Divoox hasta cuándo se da el regalo de bienvenida, apagarlo al instante, manejar la promo por carreras y el programa en que los conductores ganan con los clientes que traen.',
    explicacion: [
      'Todo está en Dinero → Regalos Divoox, en el bloque «Promociones». Nada de esto pide tocar código: cada cambio se aplica al momento y queda en la auditoría con tu nombre.',
      'Regalo de bienvenida: hay uno para clientes, uno para conductores y uno para comercios. Cada tipo tiene su fecha de corte (en hora de Venezuela). Las cuentas que nacen después del corte ya no lo reciben, en ningún país. «Apagar ahora» pone el corte en este mismo minuto. «Seguir dándolo sin fecha» quita el corte.',
      'Debajo de cada tipo está el regalo de cada ciudad: el monto y si está encendido. Ahí lo apagas o lo cambias solo en una ciudad, sin tocar las demás.',
      'Cupos por ciudad: en las ciudades con contrato de Gerente de Zona (Valencia y Maracay), los primeros 200 clientes, las primeras 500 motos y los primeros 500 autos reciben 5 USD una sola vez. Lo paga el aporte del Gerente, no depende del regalo general ni de su corte, y se enciende con la firma del dueño. Ves el contador («lo recibieron / cupo») de cada ciudad. Cuando se llena, se cierra solo: la persona 201 no recibe nada. Puedes subir el cupo, nunca bajarlo de lo ya dado. En esas ciudades el cupo paga primero; el regalo de arranque de Divoox para conductores entra cuando el cupo se llena.',
      'Plazo de lo prometido: a quien se registró ANTES del corte y todavía no recibió su regalo (por ejemplo, le faltaba una carrera), se le respeta hasta esta fecha. Después, ya no se entrega.',
      'La web, Camila y los términos dicen la misma fecha que pongas aquí. Si lo apagas antes, la web deja de anunciarlo en ese momento.',
      'Promo por carreras: cuántas carreras, cuánto se gana, desde y hasta cuándo, el tope de personas y si está encendida. Arriba ves lo entregado, lo regalado, lo que queda del presupuesto y cuántos van en camino.',
      'Clientes de conductores: el conductor comparte su enlace o su QR desde Divoox Driver; el pasajero que se registra con ese código queda unido a él. El conductor gana una parte de la comisión de Divoox en cada viaje PAGADO de ese cliente, como saldo de Driver (no se retira). Por ciudad o por país eliges el porcentaje (50 % de fábrica), los meses que dura cada cliente (6), el mínimo para acreditar y el presupuesto. El tope por conductor al mes va vacío de fábrica: sin tope, porque se paga una parte de la comisión que Divoox ya cobró. El presupuesto es un freno interno que el conductor no ve: cuando se acaba, el programa deja de pagar solo.',
      'La invitación es de boca en boca: el conductor la comparte por WhatsApp o con su QR. Divoox no manda ningún SMS por este programa; los avisos al conductor llegan como notificación de la app. Los meses por cliente solo se dicen en los términos (la guía de Docs), nunca en la pantalla de Driver.',
      'Contra la trampa: no cuenta si el cliente es la misma persona que el conductor (mismo celular o mismo aparato), si el viaje no se comprobó como real, si se pagó con regalo y no con dinero, o si el cliente no confirmó su celular. Aparece una alerta para el equipo si un conductor trae muchos clientes en un día, si registra varios desde el mismo aparato, o si casi todo lo que gana sale de viajes cortos que él mismo les hace a sus clientes.',
    ],
    capturas: [
      fotoPromociones(
        'bienvenida',
        'es',
        'Bloque del regalo de bienvenida de conductores con su fecha de corte, el botón «Apagar ahora» y el regalo de cada ciudad.',
        'Cada tipo de cuenta con su corte y su regalo por ciudad.',
      ),
      fotoPromociones(
        'clientes',
        'es',
        'Programa «Clientes de conductores» de una ciudad con el porcentaje, los meses, el tope del mes, el mínimo y el presupuesto.',
        'Los números del programa de la ciudad, lo gastado y los clientes unidos.',
      ),
    ],
    preguntas: [
      '¿Cómo apago el regalo de bienvenida de 5 dólares?',
      '¿Hasta cuándo se da el regalo de bienvenida?',
      '¿Cómo cambio la promo por carreras?',
      '¿Cómo ganan los conductores con los clientes que traen?',
    ],
    pasos: [
      'Abre Dinero → Regalos Divoox y baja a «Promociones».',
      'Para cortar un regalo de bienvenida, escribe la fecha y toca «Guardar fecha», o toca «Apagar ahora».',
      'Para una sola ciudad, cambia su monto o tócale «Apagar» en la tabla de ese tipo.',
      'En «Clientes de conductores», elige la ciudad, escribe los números, marca «Encendida» y toca «Guardar».',
    ],
    nota: 'El corte de bienvenida vale para todos los países a la vez; para una sola ciudad se apaga su regalo en la tabla.',
  },
  en: {
    id: 'divoox-promotions',
    titulo: 'Promotions: welcome gift, trips promo and drivers’ customers',
    resumen:
      'How to decide from Money → Divoox gifts until when the welcome gift is given, turn it off instantly, manage the trips promo and the program where drivers earn from the riders they bring.',
    explicacion: [
      'Everything is in Money → Divoox gifts, in the “Promotions” block. None of it needs code: every change applies right away and is recorded in the audit log under your name.',
      'Welcome gift: there’s one for customers, one for drivers and one for businesses. Each type has its cutoff date (Venezuela time). Accounts created after the cutoff no longer get it, in any country. “Turn off now” sets the cutoff to this very minute. “Keep giving it with no date” removes the cutoff.',
      'Under each type is each city’s gift: the amount and whether it’s on. That’s where you turn it off or change it in one city only, without touching the others.',
      'City quotas: in cities with a Zone Manager contract (Valencia and Maracay), the first 200 customers, the first 500 motorcycles and the first 500 cars get 5 USD once. The Manager’s contribution pays for it, it doesn’t depend on the general gift or its cutoff, and it turns on with the owner’s signature. You see each city’s counter (“received it / quota”). When it fills up, it closes on its own: person 201 gets nothing. You can raise the quota, never lower it below what was already given. In those cities the quota pays first; Divoox’s driver starter gift kicks in once the quota is full.',
      'Deadline for what was promised: whoever signed up BEFORE the cutoff and hasn’t received their gift yet (for example, they were one trip short) keeps it until this date. After that, it’s no longer given.',
      'The website, Camila and the terms say the same date you set here. If you turn it off early, the website stops announcing it at that moment.',
      'Trips promo: how many trips, how much is earned, from and until when, the people limit and whether it’s on. At the top you see what was delivered, what was given, what’s left in the budget and how many are on their way.',
      'Drivers’ customers: the driver shares their link or QR from Divoox Driver; the rider who signs up with that code is linked to them. The driver earns part of Divoox’s fee on every PAID ride of that rider, as Driver balance (it can’t be cashed out). By city or by country you choose the percentage (50% by default), the months each rider lasts (6), the minimum to credit and the budget. The monthly cap per driver is empty by default: no cap, because what’s paid is part of a fee Divoox already collected. The budget is an internal brake the driver doesn’t see: when it runs out, the program stops paying on its own.',
      'The invitation is word of mouth: the driver shares it on WhatsApp or with their QR. Divoox sends no SMS for this program; driver notices arrive as app notifications. The months per rider are only stated in the terms (the Docs guide), never on the Driver screen.',
      'Against cheating: it doesn’t count if the rider is the same person as the driver (same phone number or same device), if the ride wasn’t confirmed as real, if it was paid with a gift and not with money, or if the rider didn’t confirm their phone number. The team gets an alert if a driver brings many riders in one day, signs up several from the same device, or earns almost everything from short rides they give their own riders.',
    ],
    capturas: [
      fotoPromociones(
        'bienvenida',
        'en',
        'Drivers’ welcome gift block with its cutoff date, the “Turn off now” button and each city’s gift.',
        'Each account type with its cutoff and its gift by city.',
      ),
      fotoPromociones(
        'clientes',
        'en',
        'A city’s “Drivers’ customers” program with the percentage, months, monthly limit, minimum and budget.',
        'The city’s program numbers, what’s spent and the linked riders.',
      ),
    ],
    preguntas: [
      'How do I turn off the 5 dollar welcome gift?',
      'Until when is the welcome gift given?',
      'How do I change the trips promo?',
      'How do drivers earn from the riders they bring?',
    ],
    pasos: [
      'Open Money → Divoox gifts and scroll to “Promotions.”',
      'To end a welcome gift, enter the date and tap “Save date,” or tap “Turn off now.”',
      'For a single city, change its amount or tap “Turn off” in that type’s table.',
      'In “Drivers’ customers,” choose the city, enter the numbers, check “On” and tap “Save.”',
    ],
    nota: 'The welcome cutoff applies to every country at once; for a single city, turn off its gift in the table.',
  },
};

const referidosEquipos: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'referrals-and-teams',
    titulo: 'Referidos y equipos: encender un programa y crear el equipo de una línea',
    resumen:
      'Cómo encender los programas de referidos de conductores y de clientes, cambiar sus números por país o ciudad, y crear el equipo de una línea con su líder, su enlace y su QR.',
    explicacion: [
      'Conductores: quien invita gana saldo cuando su invitado completa N carreras en X días. Por defecto en Venezuela: 1 dólar de saldo después de 10 carreras en 30 días (se paga solo con el 10 % de comisión de esas carreras). El invitado recibe el regalo de arranque de su ciudad.',
      'Clientes: el invitado recibe un regalo de Divoox y quien invitó gana un premio cuando el invitado completa N pedidos o viajes pagados y gasta un mínimo. Por defecto en Venezuela: primer viaje gratis hasta 1,50 y 1,50 para quien invitó tras 3 pedidos o viajes; en Estados Unidos, 5 dólares cuando el invitado gasta 40. El premio siempre tiene que ser menor que lo que gasta o deja el invitado; si no, el panel no lo guarda.',
      'Todo nace apagado con esos números listos. Para encender, marca «Encendido» en la tarjeta del programa y toca «Guardar». Cada programa tiene su presupuesto: lo dado nunca lo pasa y al gastarse no se da nada más. Los topes fijos del código: hasta 10 dólares por premio, 500 por programa y 30 premios por persona al mes.',
      'Antifraude: nadie se invita a sí mismo (mismo teléfono, aparato o cuenta de cobro), las carreras entre el que invita y su invitado no cuentan y cada persona tiene su tope de premios al mes. Las alertas salen al final de la pantalla.',
      'Equipos: escribe el nombre (por ejemplo «Equipo Ejemplo»), elige la ciudad y escribe el correo o el celular con el que el líder entra a Divoox Driver. El equipo recibe un código, un enlace y un QR. Quien se registra con ese código queda en el equipo para siempre, con fecha, y también cuenta como invitado del líder.',
      'En la tabla de equipos filtras por ciudad y ves registrados, aprobados, activos en 7 días y carreras. «Ver» abre la ficha con el QR, el enlace y la lista de miembros. El líder ve los mismos números en su app, en Perfil → «Mi equipo e invitaciones».',
      // C-SOCIO-FLOTA
      'Fleet Partners (al final de la pantalla): escribe el nombre del Fleet Partner, elige su ciudad y toca «Crear el Fleet Partner». Recibe su código, su enlace y su QR («Descargar el QR para imprimir» lo baja grande, con el código debajo). Quien se registra con ese código, con cualquier vehículo y sin tope, queda en su flota Y sigue siendo del Gerente de Zona de su ciudad. No da premio de referido.',
      'Para que el Fleet Partner vea «Fleet Partner» en divoox.com/panel, une su cuenta: en su ficha escribe el correo o el celular con el que entra a Divoox y toca «Unir la cuenta». El Fleet Partner solo mira: no aprueba verificaciones, no confirma pagos (eso lo hace el Gerente de Zona) ni saca a nadie, y no ve conductores de otros. Cada alta y cada cuenta unida quedan en la auditoría.',
      // C-FLOTA-DUENO-MANEJA
      'Si el Fleet Partner también maneja, se agrega a su propia flota desde aquí: en su ficha toca «Agregar conductores», búscalo por nombre, placa o cédula y toca «Agregar a la flota». Con su propio código no entra: tiene que hacerlo el equipo. Su dinero propio no se mueve; lo que le quede de regalo se pone en cero, igual que a cualquiera. Antes de agregarlo, mira en su ficha dos cosas: si parte de su saldo es de regalo, avísale que esa parte se pone en cero al entrar (se puede agregar igual); y que no tenga un viaje en curso. La cuenta que se agrega tiene que ser la MISMA que está unida al Fleet Partner: si maneja con otra cuenta, el sistema no sabe que es el dueño. Avísale también que en la flota paga el 15 % con corte los jueves. Su 3 % cuenta a los conductores de su flota, no lo que él mismo maneja.',
    ],
    capturas: [
      capRef(
        'super-programa',
        'es',
        'Tarjeta del programa de conductores de Venezuela con su presupuesto, lo dado, los números y la casilla Encendido.',
        'Un programa: sus números, su presupuesto y el interruptor.',
      ),
      capRef(
        'super-crear-equipo',
        'es',
        'Formulario «Crear un equipo» con nombre, ciudad y líder.',
        'Para crear el equipo de una línea.',
      ),
      capRef(
        'super-ficha-equipo',
        'es',
        'Ficha del equipo con el QR, el código, el enlace del líder y la lista de miembros con su fecha.',
        'La ficha del equipo con su QR y sus miembros.',
      ),
    ],
    preguntas: [
      '¿Cómo creo el equipo de una línea?',
      '¿Cómo enciendo los referidos de conductores?',
      '¿Cuánto se gana por invitar?',
    ],
    pasos: [
      'Abre «Referidos y equipos» en el menú de Dinero.',
      'Para un programa: revisa los números, marca «Encendido» y toca «Guardar».',
      'Para un equipo: en «Crear un equipo» escribe el nombre, elige la ciudad y escribe el correo o celular del líder; toca «Crear el equipo».',
      'Toca «Ver» en la fila del equipo y compártele al líder el enlace o el QR.',
    ],
  },
  en: {
    id: 'referrals-and-teams',
    titulo: 'Referrals and teams: turn on a program and create a group’s team',
    resumen:
      'How to turn on the driver and customer referral programs, change their numbers by country or city, and create a group’s team with its leader, link and QR.',
    explicacion: [
      'Drivers: the inviter earns balance when their invitee completes N trips within X days. The invitee gets their city’s starter gift.',
      'Customers: the invitee gets a Divoox gift and the inviter earns a reward when the invitee completes N paid orders or rides and spends a minimum. Default in the United States: 5 dollars once the invitee spends 40. The reward must always be less than what the invitee spends or brings in; otherwise the panel won’t save it.',
      'Everything starts off with those numbers ready. To turn one on, check “On” on the program card and tap “Save.” Each program has its budget: what’s given never goes over it, and when it runs out nothing else is given. Fixed code limits: up to 10 dollars per reward, 500 per program and 30 rewards per person per month.',
      'Anti-fraud: nobody can invite themselves (same phone, device or payout account), trips between inviter and invitee don’t count, and each person has a monthly limit. Alerts show at the bottom of the screen.',
      'Teams: enter the name, pick the city and enter the email or cell phone the leader uses in Divoox Driver. The team gets a code, a link and a QR. Whoever signs up with that code stays on the team for good, with the date, and also counts as the leader’s invitee.',
      'In the teams table you filter by city and see signed up, approved, active in 7 days and trips. “View” opens the file with the QR, the link and the members list. The leader sees the same numbers in their app, under Profile → “My team and invitations.”',
      'Fleet Partners (at the bottom of the screen): enter the Fleet Partner’s name, pick their city and tap “Create the Fleet Partner.” They get a code, a link and a QR (“Download the QR to print” saves it large, with the code underneath). Whoever signs up with that code, with any vehicle and no limit, joins their fleet AND still belongs to their city’s Zone Manager. It gives no referral reward.',
      'So the Fleet Partner sees “Fleet Partner” at divoox.com/panel, link their account: in their file, enter the email or cell phone they use in Divoox and tap “Link the account.” The Fleet Partner only views: they don’t approve verifications, confirm payments (the Zone Manager does) or remove anyone, and they don’t see other drivers. Every new partner and linked account is in the audit log.',
      // C-FLOTA-DUENO-MANEJA
      'If the Fleet Partner also drives, add them to their own fleet from here: in their file tap “Add drivers,” find them by name, plate or ID and tap “Add to the fleet.” They can’t join with their own code: the team has to do it. Their own money isn’t touched; whatever gift balance they have left is set to zero, same as anyone. Before adding them, check two things in their file: if part of their balance is a gift, tell them that part is set to zero when they join (you can still add them); and that they have no trip in progress. The account you add must be the SAME one linked to the Fleet Partner: if they drive with another account, the system can’t tell they’re the owner. Also let them know that in the fleet they pay 15 % with the cutoff on Thursdays. Their 3 % counts the drivers in their fleet, not what they drive themselves.',
    ],
    capturas: [
      capRef(
        'super-programa',
        'en',
        'Driver program card with its budget, amount given, the numbers and the On checkbox.',
        'A program: its numbers, budget and switch.',
      ),
      capRef(
        'super-crear-equipo',
        'en',
        'The “Create a team” form with name, city and leader.',
        'To create a group’s team.',
      ),
      capRef(
        'super-ficha-equipo',
        'en',
        'Team file with the QR, the code, the leader’s link and the members list with their date.',
        'The team file with its QR and members.',
      ),
    ],
    preguntas: [
      'How do I create a team for a group of drivers?',
      'How do I turn on driver referrals?',
      'How much do people earn for inviting?',
    ],
    pasos: [
      'Open “Referrals and teams” in the Money menu.',
      'For a program: check the numbers, check “On” and tap “Save.”',
      'For a team: in “Create a team” enter the name, pick the city and enter the leader’s email or cell phone; tap “Create the team.”',
      'Tap “View” on the team’s row and share the link or QR with the leader.',
    ],
  },
};

// ───────────────────────── Equipos de los Gerentes de Zona (antes líneas, C-LINEAS-TAXI y C-MODELO-GERENTE-ZONA) ─────────────────────────

// C-GERENTE-ZONA (30 nov 2026): la guía de la sección «Gerentes de Zona» (reemplaza a la de líneas;
// su id `driver-lines` se queda porque la pide el «?» de la sección).
const capGerentes = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({
  archivo: `gerentes-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const lineasTaxi: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'driver-lines',
    titulo: 'Gerentes de Zona: nombrar, ver su equipo, sus ganancias y pagarles',
    resumen:
      'En cada zona manda UN Gerente de Zona. Se nombra desde la ficha de la persona con «Hacer Gerente de Zona»: nace con su equipo, su código y su QR, y solo se le pide su identidad. Aquí se ve cada Gerente con su equipo, su caja y sus ganancias, y se marcan pagadas sus liquidaciones.',
    explicacion: [
      'Modelo (Richard, 30 nov 2026): el Gerente de Zona es un empresario con local que recibe a todos los conductores de su zona, los organiza y resuelve problemas en sitio. Cada Gerente tiene su propio código y su equipo; una zona puede tener varios Gerentes (C-VARIOS-GERENTES, 30 nov 2026). No hay líneas ni franquicias.',
      'Para nombrarlo: abre su ficha en Verificaciones, en Repartidores o en Clientes, toca «Hacer Gerente de Zona» y elige la zona con el selector País, Estado y Ciudad. Si la zona ya tiene Gerente, lo dice y no deja elegirla. A un Gerente solo se le pide celular, cara y cédula; nunca vehículo, licencia, seguro, papeles ni saldo.',
      'Sus ganancias: el porcentaje del saldo que vende su Punto Divoox (unido por su celular) más el porcentaje de lo que Divoox gana con los conductores de SU equipo, desde que cada uno entró y durante los meses del cargo. Los porcentajes se cambian arriba de esta sección. Cada lunes se calcula la semana anterior y queda «por pagar»; nada se paga solo.',
      'Si un Gerente firmó un contrato con otros porcentajes, se los pones a él solo en «Sus porcentajes» de su tarjeta (C-PORCENTAJE-POR-GERENTE, 9 dic 2026: lo firmado manda): de lo que Divoox gana con su equipo, del saldo que vende aparte y de lo que Divoox cobra a sus comercios. Lo que dejes vacío sigue con el general. La insignia dice «De su contrato» o «Los generales». A los demás Gerentes no les cambia nada.',
      'Si el contrato habla de puntos de cada viaje (C-REPARTO-ZONA, 9 dic 2026: en El Vigía, 5 puntos de una comisión del 15 %), escribe los puntos y la comisión del viaje. En «De quién cobra», «Toda la zona» le paga de cada viaje de su ciudad, no solo de su equipo. Entre todos los Gerentes de una zona nunca pasan el 100 % de la comisión: si lo pasan, no deja guardar.',
      'Para pagar: en la tarjeta del Gerente, en sus liquidaciones, toca «Marcar pagada» y escribe la referencia del pago. Si todavía no aceptó su acuerdo en la app, no deja marcarla.',
      '«Ascender a Director de Zona» le suma el extra del Director. «Cambiar de zona» mueve su cargo y su equipo. «Quitar el cargo» pide el motivo: deja de ganar ese día, lo ya ganado se le paga y su equipo pasa al próximo Gerente que se nombre en esa zona.',
      '«Agregar otra zona» hace que la misma persona dirija también otra zona (C-GERENTE-DOS-ZONAS): allí nace su propio equipo con su propio código, cuenta su 15 % aparte y la ve en el mismo panel con el selector de zona arriba («Todas mis zonas» le suma todo). Cada zona aparece como su propia tarjeta en esta lista; «Quitar el cargo» en una tarjeta le quita solo esa zona. Nunca ve una zona que no es suya.',
      '«Darle todo su estado» lo hace Gerente de todo el estado de su ciudad (C-GERENTE-DEL-ESTADO): las ciudades de ese estado que no tienen Gerente pasan a él en ese momento, igual que con «Agregar otra zona», y cada ciudad que se abra después en ese estado nace con él (lo revisa el sistema cada hora). Las ciudades que ya tienen su propio Gerente no se tocan, y no le da ningún permiso nuevo. Un estado tiene un solo Gerente de todo el estado; su tarjeta lo dice. Si su ciudad no tiene el estado anotado, se anota primero en Zonas.',
      '«Puede verificar conductores (KYC)» (C-PALANCA-KYC, 11 dic 2026: Richard autoriza quién sí y quién no): es una palanca por persona. La del Gerente está en su tarjeta, en «Su caja», y en su ficha de Dinero → Gerentes de Zona; la de cada Gerente de Operaciones, en la última columna de su lista, en esa misma ficha. Se guarda al tocarla y queda en la auditoría con quién la cambió.',
      'Con la palanca apagada, esa persona no ve «Registrar conductor» ni «Verificación» en su panel y el servidor se lo rechaza aunque lo intente. Todo lo demás le sigue igual: vender saldo, pagar, «En vivo» y su equipo. Un Gerente de Zona nace con la palanca encendida; un Gerente de Operaciones nace con ella APAGADA hasta que se la enciendas aquí. La de cada uno es independiente de la de su Gerente.',
      '«Corregir celular» (C-OPERACIONES-BIENVENIDA, 12 dic 2026): en la columna Celular de cada Gerente de Operaciones ves si le llegó la bienvenida por WhatsApp y si nunca entró a su panel. Si el número está mal escrito, toca «Corregir celular», escribe el número bueno y el motivo (es obligatorio). Su sesión se cierra en el acto, le sale una bienvenida nueva y queda en la auditoría con tu nombre, el motivo y los cuatro últimos números. Mientras escribes, si en su ciudad hay una cuenta confirmada con los mismos siete números finales, te sugiere ese número.',
      '«Quién atiende a los conductores» (C-CONTACTO-DE-ATENCION, 15 dic 2026): en la misma columna, el botón «Que atienda a los conductores» deja a ese Gerente de Operaciones como el contacto que ven los conductores de la zona en Driver (con su cargo y su WhatsApp); el Gerente de Zona sigue siendo el Gerente de Zona. «Volver al Gerente de Zona» lo deshace. Queda en la bitácora con quién lo cambió y no avisa a nadie. Si esa persona se pausa o se quita, la tarjeta vuelve sola al Gerente de Zona. El propio Gerente de Zona también lo elige en «Datos para mi equipo».',
      'La pantalla de entrada nunca dice si un número existe: es seguridad y no se cambia. Por eso, si alguien dice que «no le llega el código», mira primero aquí su número y si su bienvenida le llegó. Lo normal es que lo corrija su Gerente de Zona desde su panel; tú lo haces cuando el Gerente no puede.',
      'En todas las listas del panel, el chulito azul junto al nombre marca a los Gerentes de Zona.',
    ],
    capturas: [
      capGerentes(
        'seccion',
        'es',
        'La sección Gerentes de Zona con los porcentajes arriba y la tarjeta de cada Gerente con su zona, su equipo, su código y su QR, sus ganancias y los botones del cargo.',
        'Cada Gerente con su equipo, su código, su caja y sus ganancias.',
      ),
      capGerentes(
        'hacer',
        'es',
        'La ficha de un conductor con el botón Hacer Gerente de Zona abierto y el selector de zona País, Estado y Ciudad.',
        'Se nombra desde la ficha, eligiendo la zona.',
      ),
    ],
    preguntas: [
      '¿Cómo nombro a un Gerente de Zona?',
      '¿Cómo le pago sus ganancias a un Gerente?',
      '¿Qué pasa con su equipo si le quito el cargo?',
    ],
    pasos: [
      'Abre la ficha de la persona en Verificaciones, en Repartidores o en Clientes.',
      'Toca «Hacer Gerente de Zona», elige su zona y toca «Nombrar Gerente de Zona».',
      'Abre «Gerentes de Zona» en el menú de Personas para ver su equipo, su código, su QR y sus ganancias.',
      'Para pagar una semana: en sus liquidaciones toca «Marcar pagada» y escribe la referencia.',
      'Para cambiar los porcentajes: edítalos arriba de la sección y guarda. Queda en la auditoría.',
      'Para los porcentajes del contrato de UN Gerente: en su tarjeta toca «Cambiar sus porcentajes», escribe los de su contrato, toca «Guardar sus porcentajes» y confirma. Para quitárselos, «Volver a los generales».',
    ],
  },
  en: {
    id: 'driver-lines',
    titulo: 'Zone Managers: appoint them, see their team, their earnings and pay them',
    resumen:
      'Each zone is led by ONE Zone Manager. You appoint them from the person’s profile with “Make Zone Manager”: they get their team, their code and their QR, and only their identity is required. Here you see each Manager with their team, their cash and their earnings, and mark their payouts as paid.',
    explicacion: [
      'Model (Richard, November 30, 2026): the Zone Manager is an entrepreneur with a place of business who welcomes every driver in their zone, organizes them and solves problems on site. Each Manager has their own code and team; a zone can have several Managers. There are no lines and no franchises.',
      'To appoint one: open their profile in Verifications, Drivers or Customers, tap “Make Zone Manager” and choose the zone with the Country, State and City selector. If the zone already has a Manager, it says so and won’t let you pick it. A Manager only needs their phone, face and ID; never a vehicle, license, insurance, documents or balance.',
      'Their earnings: the share of the balance their Divoox Point sells (linked by their phone) plus the share of what Divoox earns with the drivers on THEIR team, from the day each one joined and for the months of the role. Percentages are changed at the top of this section. Every Monday the previous week is calculated and left “to pay”; nothing is paid automatically.',
      'If a Manager signed a contract with other percentages, set them for that Manager only under “Their percentages” on their card (C-PORCENTAJE-POR-GERENTE, December 9, 2026: what is signed rules): of what Divoox earns with their team, of the balance they sell on top, and of what Divoox charges their businesses. Whatever you leave blank keeps the general one. The badge says “From their contract” or “The general ones”. Nothing changes for the other Managers.',
      'If the contract speaks of points of every trip (C-REPARTO-ZONA, December 9, 2026: in El Vigía, 5 points of a 15% commission), enter the points and the trip commission. In “What they earn from”, “The whole zone” pays them from every trip in their city, not only their team. Together, a zone’s Managers never go over 100% of the commission: if they would, it won’t save.',
      'To pay: on the Manager’s card, in their payouts, tap “Mark as paid” and enter the payment reference. If they haven’t accepted their agreement in the app yet, it won’t let you.',
      '“Promote to Zone Director” adds the Director’s extra. “Change zone” moves their role and their team. “Remove the role” asks for a reason: they stop earning that day, what they already earned is paid and their team goes to the next Manager appointed in that zone.',
      '“Add another zone” makes the same person run another zone too (C-GERENTE-DOS-ZONAS): their own team and code are created there, their 15% is counted separately, and they see it in the same panel with the zone picker at the top (“All my zones” adds it all up). Each zone shows as its own card in this list; “Remove the role” on a card removes only that zone. They never see a zone that isn’t theirs.',
      '“Give them their whole state” makes them the Manager of their city’s whole state (C-GERENTE-DEL-ESTADO): the cities in that state with no Manager move to them right away, just like “Add another zone”, and every city that opens later in that state starts with them (the system checks every hour). Cities that already have their own Manager are not touched, and it grants no new permissions. A state has a single whole-state Manager; their card shows it. If their city has no state on file, add it first in Zones.',
      '“Can verify drivers (KYC)” (C-PALANCA-KYC, December 11, 2026: Richard authorizes who can and who cannot): it is a switch per person. The Manager’s is on their card, under “Their cash point”, and on their profile in Money → Zone Managers; each Operations Manager’s is in the last column of their list, on that same profile. It saves when you tap it and stays in the audit log with who changed it.',
      'With the switch off, that person sees neither “Register driver” nor “Verification” in their panel, and the server refuses it even if they try. Everything else stays the same: selling balance, paying, “Live” and their team. A Zone Manager starts with the switch on; an Operations Manager starts with it OFF until you turn it on here. Each person’s switch is independent of their Manager’s.',
      '“Fix mobile number” (C-OPERACIONES-BIENVENIDA, December 12, 2026): in the Mobile column of each Operations Manager you see whether their WhatsApp welcome was delivered and whether they’ve never signed in. If the number is mistyped, tap “Fix mobile number”, type the right number and the reason (required). Their session ends right away, a new welcome goes out, and it’s logged in the audit log with your name, the reason and the last four digits. While you type, if there’s a confirmed account in their city with the same last seven digits, it suggests that number.',
      '“Who helps the drivers” (C-CONTACTO-DE-ATENCION, December 15, 2026): in the same column, the “Make them the drivers’ contact” button makes that Operations Manager the contact drivers in the zone see in Driver (with their role and WhatsApp); the Zone Manager stays the Zone Manager. “Back to the Zone Manager” undoes it. It is logged with who changed it and tells no one. If that person is paused or removed, the card goes back to the Zone Manager on its own. The Zone Manager can also choose it in “Details for my team”.',
      'The sign-in screen never says whether a number exists: that’s security and it doesn’t change. So if someone says “the code never arrives”, first check their number here and whether their welcome was delivered. Normally their Zone Manager fixes it from their panel; you do it when the Manager can’t.',
      'In every list of the panel, the blue check next to the name marks Zone Managers.',
    ],
    capturas: [
      capGerentes(
        'seccion',
        'en',
        'The Zone Managers section with the percentages at the top and each Manager’s card with their zone, team, code and QR, earnings and the role buttons.',
        'Each Manager with their team, code, cash and earnings.',
      ),
      capGerentes(
        'hacer',
        'en',
        'A driver’s profile with the Make Zone Manager button open and the Country, State and City zone selector.',
        'You appoint them from the profile, choosing the zone.',
      ),
    ],
    preguntas: [
      'How do I appoint a Zone Manager?',
      'How do I pay a Manager their earnings?',
      'What happens to their team if I remove the role?',
    ],
    pasos: [
      'Open the person’s profile in Verifications, Drivers or Customers.',
      'Tap “Make Zone Manager”, choose their zone and tap “Appoint Zone Manager.”',
      'Open “Zone Managers” in the People menu to see their team, code, QR and earnings.',
      'To pay a week: in their payouts tap “Mark as paid” and enter the reference.',
      'To change the percentages: edit them at the top of the section and save. It goes into the audit log.',
      'For ONE Manager’s contract percentages: on their card tap “Change their percentages”, enter the ones in their contract, tap “Save their percentages” and confirm. To remove them, “Back to the general ones”.',
    ],
  },
};

// ───────────────────────── Cuentas de prueba (C-CUENTA-PRUEBA, 21 nov 2026) ─────────────────────────

// C-ZONA-MUNICIPIO (24 nov 2026): el municipio de cada zona, elegido de la lista o escrito a mano.
const capMunicipio = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({
  archivo: `zona-municipio-${nombre}-${idioma}.webp`,
  alt,
  pie,
});
const zonaMunicipio: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'zone-municipality',
    titulo: 'Zonas: el municipio de cada zona y el filtro por municipio',
    resumen:
      'Cómo se le pone el municipio a una zona al crearla o después, de dónde sale la lista sugerida, cómo se escribe uno que no está y cómo se filtra la lista de Zonas por municipio.',
    explicacion: [
      'Cada zona lleva su municipio, además del país, el estado o la provincia y la ciudad. Sirve para ordenar las zonas y encontrarlas rápido cuando hay muchas en el mismo estado.',
      'La casilla «Municipio» sugiere los municipios oficiales del país mientras escribes. En Venezuela salen los 336 del instituto oficial; los del estado de la zona van primero, y los de los pueblos donde ya trabajamos llevan el pueblo entre paréntesis: «Alberto Adriani (El Vigía), Mérida» y «Caracciolo Parra Olmedo (Tucaní), Mérida». También puedes escribir solo «El Vigía» o «Tucaní»: se guarda el municipio oficial.',
      'Si el municipio no está en la lista, o el país todavía no tiene su lista cargada (Estados Unidos, Perú, Colombia), escríbelo tal cual y se guarda así. Lo que ya escribiste en otras zonas del mismo país también aparece como sugerencia.',
      'En Venezuela, si no eliges ninguno, la zona toma sola el municipio donde cae su centro. El que elijas manda sobre ese. Debajo del nombre de cada zona se ve «Municipio: …» y, si es oficial, su estado y su código.',
      'Arriba de la lista está «Filtrar por municipio»: deja solo las zonas de ese municipio, o las que no tienen ninguno. Lo que elijas se recuerda la próxima vez que entres a Zonas.',
      'Si escribes en «Nueva zona» el código de una ciudad que ya existe, la pantalla lo avisa. Escribe solo lo que quieras cambiar: el nombre, el punto, el radio, el estado o el municipio que dejes vacío se queda como está. Guardarla así no cambia su moneda, su hora, su idioma ni si está activa. Para moverla hacen falta las dos coordenadas.',
      'El estado o la provincia sale en la tarjeta de la ciudad. Si está mal, lo normal es escribir el correcto en el formulario. Para dejarla sin estado está «Quitar el estado», en los tres puntos de al lado: pide confirmación y queda anotado quién lo hizo. En Venezuela no se puede quitar, porque de ahí sale dónde viven las cuentas de la ciudad.',
    ],
    capturas: [
      capMunicipio(
        'lista',
        'es',
        'Lista de Zonas filtrada por el municipio Alberto Adriani, con la zona de El Vigía y su municipio a la vista',
        'El filtro deja solo las zonas de ese municipio; cada una dice su municipio.',
      ),
      capMunicipio(
        'nueva',
        'es',
        'Formulario de zona nueva con el código, el nombre, el estado y la casilla Municipio con un municipio escrito',
        'Al crear la zona, la casilla Municipio sugiere los del país y deja escribir uno a mano.',
      ),
      capMunicipio(
        'existe',
        'es',
        'Formulario de zona con el código de El Vigía y el aviso de que esa ciudad ya existe',
        'Con el código de una ciudad que ya existe, lo que dejes vacío se queda como está.',
      ),
      capMunicipio(
        'estado',
        'es',
        'La tarjeta de Miami con la pregunta para quitarle el estado y los botones «Sí, quitar» y «Cancelar»',
        'Quitar el estado siempre pide confirmación.',
      ),
    ],
    preguntas: [
      '¿Cómo le pongo el municipio a una zona?',
      '¿Qué hago si el municipio no aparece en la lista?',
      '¿Cómo veo solo las zonas de un municipio?',
      '¿Cómo cambio una ciudad que ya existe sin tocar lo demás?',
      '¿Cómo le quito a una ciudad un estado mal puesto?',
    ],
    pasos: [
      'Abre «Zonas» en el menú de la izquierda, en Territorio.',
      'Para una zona nueva: llena el código, el nombre y el estado, escribe el municipio en «Municipio» (elígelo de la lista o escríbelo) y toca «Guardar zona».',
      'Para una zona que ya existe: en su tarjeta, en «Municipio de la zona», escribe o elige el municipio y toca «Guardar municipio». Si lo dejas vacío y guardas, vuelve al municipio oficial de su centro.',
      'Para filtrar: elige el municipio en «Filtrar por municipio». «Restablecer» vuelve a mostrar todas.',
      'Para quitar un estado mal puesto: en la tarjeta de la ciudad, los tres puntos al lado de «Estado o provincia», «Quitar el estado» y «Sí, quitar».',
    ],
  },
  en: {
    id: 'zone-municipality',
    titulo: 'Zones: each zone’s municipality and the municipality filter',
    resumen:
      'How to set a zone’s municipality when you create it or later, where the suggested list comes from, how to type one that isn’t listed, and how to filter the Zones list by municipality.',
    explicacion: [
      'Every zone has its municipality, in addition to the country, the state or province, and the city. It keeps zones organized and makes them quick to find when there are many in the same state.',
      'The “Municipality” box suggests the country’s official municipalities as you type. For countries with an official list loaded, the ones in the zone’s state come first, and the towns where we already work show in parentheses.',
      'If the municipality isn’t on the list, or the country doesn’t have its list loaded yet (the United States, Peru, Colombia), type it as is and it’s saved that way. Names you already typed for other zones in the same country also show up as suggestions.',
      'Where the official list exists, a zone with no municipality chosen gets the one its center falls in automatically. The one you choose takes priority. Under each zone’s name you’ll see “Municipality: …” and, when it’s official, its state and code.',
      'Above the list is “Filter by municipality”: it shows only that municipality’s zones, or the ones without one. Your choice is remembered the next time you open Zones.',
      'If you type the code of a city that already exists in “New zone,” the screen tells you. Type only what you want to change: the name, center, radius, state or municipality you leave empty stays as it is. Saving it this way does not change its currency, time zone, language or whether it is live. To move it you need both coordinates.',
      'The state or province shows on the city’s card. If it is wrong, normally you type the right one in the form. To leave it with no state, use “Remove the state” in the three dots next to it: it asks you to confirm and records who did it.',
    ],
    capturas: [
      capMunicipio(
        'lista',
        'en',
        'Zones list filtered by Oakland County, with the Novi zone and its municipality shown',
        'The filter keeps only that municipality’s zones; each one shows its municipality.',
      ),
      capMunicipio(
        'nueva',
        'en',
        'New zone form with the code, name, state and the Municipality box filled in with a county',
        'When you create a zone, the Municipality box suggests options and lets you type your own.',
      ),
      capMunicipio(
        'existe',
        'en',
        'Zone form with Novi’s code and the notice that the city already exists',
        'With the code of a city that already exists, whatever you leave empty stays as it is.',
      ),
      capMunicipio(
        'estado',
        'en',
        'The Novi card with the question to remove its state and the “Yes, remove” and “Cancel” buttons',
        'Removing the state always asks you to confirm.',
      ),
    ],
    preguntas: [
      'How do I set a zone’s municipality?',
      'What if the municipality isn’t on the list?',
      'How do I see only one municipality’s zones?',
      'How do I change an existing city without touching the rest?',
      'How do I remove a wrong state from a city?',
    ],
    pasos: [
      'Open “Zones” in the left menu, under Territory.',
      'For a new zone: fill in the code, name and state, type the municipality in “Municipality” (pick it from the list or type it) and tap “Save zone.”',
      'For an existing zone: on its card, under “Zone municipality,” type or pick the municipality and tap “Save municipality.” If you leave it empty and save, it goes back to the official municipality of its center.',
      'To filter: pick the municipality in “Filter by municipality.” “Reset” shows all zones again.',
      'To remove a wrong state: on the city’s card, the three dots next to “State or province,” “Remove the state,” then “Yes, remove.”',
    ],
  },
};

const cuentasPrueba: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'test-accounts',
    titulo:
      'Cuentas de prueba: marcarlas, separarlas de las reales y probar un servicio en una ciudad',
    resumen:
      'Cómo se marca una cuenta como de prueba, cómo se filtran las listas entre reales y de prueba, y cómo se prueba un servicio en una ciudad sin que lo vea el público.',
    explicacion: [
      'Una cuenta de prueba es la que usa el equipo para probar (las de Soporte de pruebas, las de revisión de las tiendas, las de ejemplo). Lleva la etiqueta «Prueba» en las listas y en su ficha.',
      'Las listas de Repartidores, Clientes, Restaurantes y Líneas tienen el filtro «Cuentas» junto al de ciudad: «Reales» (lo que sale al abrir), «De prueba» o «Todas». Lo que elijas se recuerda la próxima vez que entres. Un restaurante cuenta como de prueba si su dueño lo es, y una línea, si su líder lo es.',
      'Los reportes, los conteos del resumen y los registros nuevos dejan fuera las cuentas de prueba, para que los números sean los de clientes de verdad.',
      'Arriba de «Clientes» (justo debajo de Verificaciones en el menú) están los clientes nuevos de un vistazo: cuántos hubo hoy, ayer, esta semana, este mes y el mes pasado, por ciudad, y la lista de los últimos 30 días con su ciudad, de dónde llegaron (anuncio de Meta, código de un Gerente o directo), el chulito del celular confirmado, sus 5 USD de bienvenida (con la fecha o el motivo si está pendiente), si está activo y su primer pedido. Solo cuentan las cuentas reales. Los días son los de tu propia hora.',
      'Un servicio se puede encender en una ciudad solo para cuentas de prueba (por ejemplo, Carro en una ciudad donde todavía no está abierto). Esas cuentas lo ven y lo piden; el resto de la ciudad no lo ve ni lo puede pedir. Hace falta además su tarifa en esa ciudad.',
      'Marcar o quitar la marca queda en la auditoría con tu nombre, la hora, el antes y el después. Solo el equipo puede hacerlo.',
      'En Estados Unidos, los antecedentes de un conductor los aprueba la verificación automática. En una cuenta de prueba no corre, así que en la ficha del conductor (Moto y Carro → Ver lo que le falta) sale el botón «Aprobar antecedentes (cuenta de prueba)». En una cuenta real ese botón no aparece. La identidad se sigue aprobando en «Verificaciones».',
    ],
    capturas: [
      {
        archivo: 'cuentas-prueba-lista-es.webp',
        alt: 'Lista de Clientes con el filtro Cuentas en De prueba y una cuenta con la etiqueta Prueba',
        pie: 'Con «Cuentas: De prueba» solo salen las cuentas de prueba, con su etiqueta.',
      },
      {
        archivo: 'cuentas-prueba-marcar-es.webp',
        alt: 'Ficha de un cliente con el menú de tres puntos abierto y la opción Marcar como prueba',
        pie: 'En la ficha, los tres puntos tienen «Marcar como prueba».',
      },
    ],
    preguntas: [
      '¿Cómo marco una cuenta como de prueba?',
      '¿Por qué no veo una cuenta en la lista?',
      '¿Las cuentas de prueba cuentan en los reportes?',
    ],
    pasos: [
      'Abre la ficha de la cuenta (desde Repartidores o Clientes) o la lista de Restaurantes.',
      'Abre los tres puntos y toca «Marcar como prueba». Para deshacerlo, toca «Quitar marca de prueba».',
      'En las listas, cambia el filtro «Cuentas» a «De prueba» o «Todas» para verlas.',
    ],
  },
  en: {
    id: 'test-accounts',
    titulo: 'Test accounts: mark them, keep them apart from real ones and try a service in a city',
    resumen:
      'How to mark an account as a test account, how to filter the lists between real and test accounts, and how to try a service in a city without the public seeing it.',
    explicacion: [
      'A test account is one the team uses to test (the test Support accounts, the app store review accounts, the sample accounts). It carries the “Test” tag in the lists and on its profile.',
      'The Drivers, Customers, Restaurants and Lines lists have the “Accounts” filter next to the city one: “Real” (what you see when you open it), “Test” or “All.” Your choice is remembered next time. A restaurant counts as a test one if its owner is, and a line if its leader is.',
      'Reports, summary counts and new sign-ups leave test accounts out, so the numbers are those of real customers.',
      'At the top of “Customers” (right below Verifications in the menu) you see new customers at a glance: how many joined today, yesterday, this week, this month and last month, by city, and the list of the last 30 days with their city, where they came from (Meta ad, a Zone Manager’s code or direct), the verified phone check mark, their 5 USD welcome gift (with the date, or the reason if it’s pending), whether they’re active and their first order. Only real accounts count. Days follow your own time zone.',
      'A service can be turned on in a city for test accounts only (for example, Car in a city where it isn’t open yet). Those accounts see it and order it; the rest of the city doesn’t see it and can’t order it. It also needs its rate in that city.',
      'Marking or unmarking goes into the audit log with your name, the time, the before and after. Only the team can do it.',
      'In the United States, a driver’s background check is approved by the automatic verification. It doesn’t run on a test account, so the driver’s profile (Moto and Car → See what’s missing) shows the “Approve background check (test account)” button. On a real account that button doesn’t appear. Identity is still approved under “Verifications.”',
    ],
    capturas: [
      {
        archivo: 'cuentas-prueba-lista-en.webp',
        alt: 'Customers list with the Accounts filter on Test and an account with the Test tag',
        pie: 'With “Accounts: Test” only test accounts show up, with their tag.',
      },
      {
        archivo: 'cuentas-prueba-marcar-en.webp',
        alt: 'A customer profile with the three-dot menu open and the Mark as test option',
        pie: 'On the profile, the three dots have “Mark as test.”',
      },
    ],
    preguntas: [
      'How do I mark an account as a test account?',
      'Why don’t I see an account in the list?',
      'Do test accounts count in the reports?',
    ],
    pasos: [
      'Open the account’s profile (from Drivers or Customers) or the Restaurants list.',
      'Open the three dots and tap “Mark as test.” To undo it, tap “Remove test mark.”',
      'In the lists, switch the “Accounts” filter to “Test” or “All” to see them.',
    ],
  },
};

// ───────────────────────── Banners de la app (C-BANNERS, 17 nov 2026) ─────────────────────────

const capBanners = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({ archivo: `banners-${nombre}-${idioma}.webp`, alt, pie });

const banners: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'app-banners',
    titulo: 'Banners de la app: crear, generar con IA, aprobar y publicar',
    resumen:
      'Cómo se arma un banner del inicio de la app del cliente (la cabecera o el carrusel de promociones), cómo se crean opciones de imagen con IA y cómo se aprueba para que salga en una ciudad o en un país.',
    explicacion: [
      'Hay dos lugares. La cabecera es el banner grande de arriba, con fondo oscuro, el titular grande y la imagen del producto a la derecha: cada vez que alguien abre o refresca el inicio sale uno distinto, y el de más peso sale más veces. Promociones es el carrusel de tarjetas rojas con titular y código: salen todos los vigentes, en el orden que les pongas.',
      'Cada banner lleva su imagen, el titular y el texto en español y en inglés, a dónde lleva al tocarlo (un servicio, un restaurante, una tienda o un cupón), en qué países o ciudades sale, desde cuándo y hasta cuándo, y su peso y su orden. Sin marcar países ni ciudades, sale en todas partes; un país incluye todas sus ciudades. Si lleva a un servicio (Moto, Carro, Envíos…), además solo sale en las ciudades donde ese servicio está encendido para el público, así nunca se anuncia algo que no se puede pedir; Comida sale siempre.',
      'La imagen se sube desde archivos, se toma con la cámara o se crea con IA: escribes la idea, eliges dos o tres opciones y tocas «Elegir esta». La IA usa solo el modelo económico aprobado y tiene un tope de imágenes por día para todo Divoox; el panel te dice cuántas van. Si se llega al tope, se sube la imagen a mano.',
      'Todo banner nace en borrador y no lo ve nadie fuera del equipo. Sale al público solo cuando tocas «Aprobar y publicar»; la app lo muestra en menos de un minuto. Si cambias un banner publicado, vuelve a borrador hasta que lo apruebes otra vez. «Pausar» lo quita de la app sin borrarlo; borrar está en los tres puntos y pide confirmación.',
      'Un banner también puede llevar a un video tutorial, a una pantalla de la app (la billetera; en Driver, Ganancias o Billetera) o a una guía de Docs, que se abre dentro de la app. Arriba eliges para qué app es: la del cliente o Divoox Driver. Los de Driver salen en la franja de promociones de su inicio y solo pueden llevar a un video, una pantalla o una guía.',
      'Los videos tutoriales se suben abajo, en «Videos tutoriales», uno por idioma: MP4 vertical, de 480 de ancho, de 30 a 45 segundos, con los subtítulos dentro y preparado para empezar sin bajarse entero. El panel rechaza lo que no sirve (otro formato o más de 8 MB) y avisa en amarillo lo que pasa de 5 MB o de 45 segundos. Después del video se sube su carátula. Un banner con video no se puede publicar hasta que su video esté subido, y en cada idioma solo sale si ese idioma tiene video.',
      'Cada tutorial muestra cuántas personas lo abrieron y cuántas lo terminaron en los últimos 30 días.',
    ],
    capturas: [
      capBanners(
        'lista',
        'es',
        'La pantalla «Banners de la app» con la cabecera y las promociones, cada banner con su miniatura, su estado y los botones Editar y Aprobar y publicar.',
        'Los banners de cada lugar con su estado.',
      ),
      capBanners(
        'editor',
        'es',
        'El formulario de un banner con la imagen, las opciones creadas con IA, los titulares en los dos idiomas y la vista previa del teléfono a la derecha.',
        'Mientras escribes, la vista previa muestra cómo se verá en el teléfono.',
      ),
    ],
    preguntas: [
      '¿Cómo pongo un banner solo en una ciudad?',
      '¿Por qué no sale mi banner en la app?',
      '¿Cuántas imágenes con IA puedo crear por día?',
      '¿Cómo pongo un video tutorial en un banner?',
    ],
    pasos: [
      'Abre «Banners de la app» en el menú y toca «Nuevo banner».',
      'Elige el lugar (cabecera o promociones) y pon la imagen: súbela, tómala con la cámara o escribe la idea y toca «Generar opciones», y luego «Elegir esta».',
      'Escribe el titular y el texto en español y en inglés, elige a dónde lleva al tocarlo y marca los países o las ciudades.',
      'Pon las fechas, el peso y el orden si hace falta, y revisa la vista previa en los dos idiomas.',
      'Toca «Guardar y aprobar», o guarda el borrador y apruébalo después con «Aprobar y publicar».',
    ],
    nota: 'Si un banner no sale: revisa que diga «Publicado», que la fecha de inicio ya haya llegado y la de fin no haya pasado, y que la ciudad del cliente esté marcada.',
  },
  en: {
    id: 'app-banners',
    titulo: 'App banners: create, generate with AI, approve, and publish',
    resumen:
      'How to build a banner for the customer app home screen (the header or the promotions carousel), how to create image options with AI, and how to approve it so it shows in a city or a country.',
    explicacion: [
      'There are two placements. The header is the large banner at the top, with a dark background, a big headline, and the product image on the right: each time someone opens or refreshes the home screen a different one shows, and the one with more weight shows more often. Promotions is the carousel of red cards with a headline and a code: every active one shows, in the order you set.',
      'Each banner has its image, the headline and text in Spanish and English, where tapping it leads (a service, a restaurant, a store, or a coupon), which countries or cities it shows in, its start and end, and its weight and order. With no countries or cities checked, it shows everywhere; a country includes all its cities. If it opens a service (Moto, Car, Deliveries…), it also only shows in the cities where that service is on for the public, so nothing is advertised that can’t be ordered; Food always shows.',
      'The image is uploaded from files, taken with the camera, or created with AI: write the idea, pick two or three options, and tap “Pick this one.” AI uses only the approved low-cost model and has a daily image limit for all of Divoox; the panel shows how many are used. If the limit is reached, upload the image by hand.',
      'Every banner starts as a draft and nobody outside the team sees it. It goes live only when you tap “Approve and publish”; the app shows it in less than a minute. If you change a published banner, it goes back to draft until you approve it again. “Pause” removes it from the app without deleting it; delete is in the three-dot menu and asks for confirmation.',
      'A banner can also open a video tutorial, an app screen (the wallet; in Driver, Earnings or Wallet), or a Docs guide, which opens inside the app. At the top you choose which app it’s for: the customer app or Divoox Driver. Driver banners show in the promotions strip on its home screen and can only open a video, a screen, or a guide.',
      'Video tutorials are uploaded below, in “Video tutorials,” one per language: a vertical MP4, 480 wide, 30 to 45 seconds, with subtitles burned in and set up to start before it fully downloads. The panel rejects what won’t work (another format or over 8 MB) and warns in yellow about anything over 5 MB or 45 seconds. After the video, upload its cover. A video banner can’t be published until its video is uploaded, and in each language it only shows if that language has a video.',
      'Each tutorial shows how many people opened it and how many finished it in the last 30 days.',
    ],
    capturas: [
      capBanners(
        'lista',
        'en',
        'The “App banners” screen with the header and promotions, each banner with its thumbnail, its status, and the Edit and Approve and publish buttons.',
        'The banners in each placement with their status.',
      ),
      capBanners(
        'editor',
        'en',
        'The banner form with the image, the AI-created options, the headlines in both languages, and the phone preview on the right.',
        'As you type, the preview shows how it will look on the phone.',
      ),
    ],
    preguntas: [
      'How do I show a banner in just one city?',
      'Why isn’t my banner showing in the app?',
      'How many AI images can I create per day?',
      'How do I put a video tutorial on a banner?',
    ],
    pasos: [
      'Open “App banners” in the menu and tap “New banner.”',
      'Choose the placement (header or promotions) and add the image: upload it, take it with the camera, or write the idea and tap “Generate options,” then “Pick this one.”',
      'Write the headline and text in Spanish and English, choose where tapping it leads, and check the countries or cities.',
      'Set the dates, weight, and order if needed, and check the preview in both languages.',
      'Tap “Save and approve,” or save the draft and approve it later with “Approve and publish.”',
    ],
    nota: 'If a banner isn’t showing: check that it says “Published,” that its start date has arrived and its end date hasn’t passed, and that the customer’s city is checked.',
  },
};

const porId = (lista: Guia[]) => new Map(lista.map((g) => [g.id, g]));

// ─────────────── Abrir una ciudad de Perú (C-PERFIL-PERU, 19 nov 2026) ───────────────

const capPeru = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `peru-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const abrirPeru: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'open-peru-city',
    titulo: 'Perú: abrir una ciudad, soles, Yape y Plin, comisión y recarga con tarjeta',
    resumen:
      'Qué es distinto en Perú y en qué orden se enciende: la ciudad en soles, el pago en mano con Yape o Plin, la comisión del saldo, la recarga con tarjeta y el punto de venta del líder.',
    explicacion: [
      'Perú es su propio sistema. Todo va en soles. El pasajero paga en mano: efectivo, Yape o Plin. No hay tarjeta para el pasajero ni doble moneda.',
      'En producción Perú nace cerrado. Hay tres llaves y las tres hacen falta: la compuerta del país en «Países y servicios» (pide la solicitud de marca del país y tu contraseña), la comisión del saldo aprobada en Flex · Dinero, Políticas, y la ciudad abierta. Ninguna se enciende sin la orden de Richard.',
      'La comisión de Perú es del 8 %: Richard aprobó la cifra el 19 de noviembre de 2026. Falta la revisión legal del abogado peruano. Mientras esa revisión no esté aprobada, ningún viaje de Perú descuenta saldo y la recarga con tarjeta no se puede encender.',
      'La ciudad se abre en «Países y servicios», «Abrir un servicio de viajes en una ciudad». Una ciudad de Perú nace sola en soles, con hora de Lima y la tarifa de mercado. Se abre una vez para Moto y otra para Carro.',
      'El conductor carga su número de Yape o de Plin en su app. Entra en uso a las 24 horas, o antes si lo confirmas tú. Yape y Plin se reciben entre sí: con uno de los dos le llegan los viajes de ambos. Sin número solo recibe viajes en efectivo.',
      'Si el conductor toca «No me llegó», el caso cae en la bandeja de soporte del dinero, en soles, con el viaje y el monto.',
      'Recarga con tarjeta: en Dinero, país PE, se enciende «Recargas con tarjeta» y se escribe la «Recarga mínima con tarjeta». El procesador cobra una parte fija por cada cobro, así que una recarga chica pierde mucho: por eso el mínimo propio (propuesto: 30 soles).',
      'En esa misma pantalla verás en rojo «Incompleto… Falta: las tarifas, los topes». Ese aviso es de Comida, que en Perú todavía no se abre: los viajes y las recargas no lo necesitan.',
      'El conductor paga la recarga en la página segura del procesador, dentro de su app. El saldo entra solo cuando llega la confirmación. Divoox no le paga al conductor por el procesador en Perú: él ya cobró en mano.',
      'El líder de la ciudad vende saldo como punto de venta: en Dinero, país PE, enciende «Recargas en puntos de venta», crea el punto con su cuenta y cárgale fondo. Él cobra en efectivo, Yape o Plin y le da un código al conductor.',
      'Cargar saldo a mano en «Saldo de conductores» tiene topes en soles: hasta 200 por carga, 40 de regalo de arranque y 1.200 de presupuesto por ciudad.',
      'Los papeles del conductor se llaman como en Perú: tarjeta de identificación vehicular, licencia de la clase B (mototaxi y moto) o de la clase A (carro), y antecedentes penales o Certificado Único Laboral. Los revisas igual que siempre.',
    ],
    capturas: [
      capPeru(
        'super-dinero',
        'es',
        'La pantalla Dinero con el país PE elegido: los interruptores de efectivo, recargas en puntos de venta y recargas con tarjeta, y la casilla Recarga mínima con tarjeta.',
        'Perú en Dinero: los interruptores y la recarga mínima con tarjeta.',
      ),
      capPeru(
        'super-compuerta',
        'es',
        'La pantalla Países y servicios con la tarjeta de Perú y su estado en producción.',
        'La compuerta de producción de Perú.',
      ),
    ],
    preguntas: [
      '¿Cómo abro una ciudad de Perú?',
      '¿Por qué un conductor de Perú no recibe viajes con Yape?',
      '¿Cómo enciendo la recarga con tarjeta en Perú?',
      '¿Cómo vende saldo el líder de la ciudad?',
    ],
    pasos: [
      'Confirma con Richard la orden de abrir y la comisión aprobada.',
      'En «Países y servicios», abre la compuerta de Perú con la solicitud de marca y tu contraseña.',
      'En la misma pantalla, abre el servicio en la ciudad (Moto y después Carro).',
      'En Dinero, país PE, enciende las recargas y escribe la recarga mínima con tarjeta.',
      'Crea el punto de venta del líder y cárgale fondo.',
      'Aprueba los papeles de los conductores y confirma sus números de Yape o Plin.',
    ],
    nota: 'En el sitio de pruebas Perú ya está abierto para probar. En producción sigue cerrado hasta la orden de Richard.',
  },
  en: {
    id: 'open-peru-city',
    titulo: 'Peru: opening a city, soles, Yape and Plin, commission and card top-ups',
    resumen:
      'What is different in Peru and the order to turn it on: the city in soles, in-hand payment with Yape or Plin, the balance commission, card top-ups and the city lead’s point of sale.',
    explicacion: [
      'Peru is its own system. Everything is in soles. Riders pay in hand: cash, Yape or Plin. There is no rider card payment and no dual currency.',
      'In production Peru starts closed. There are three keys and all three are needed: the country gate in “Countries and services” (it asks for the country’s trademark filing and your password), the balance commission approved in Flex · Money, Policies, and the city opened. None is turned on without Richard’s order.',
      'Peru’s commission is 8%: Richard approved the figure on November 19, 2026. The legal review by the Peruvian lawyer is still pending. Until that review is approved, no ride in Peru deducts balance and card top-ups cannot be turned on.',
      'The city is opened in “Countries and services,” “Open a ride service in a city.” A city in Peru is created in soles, on Lima time, with the market fare. Open it once for Moto and once for Car.',
      'Drivers add their Yape or Plin number in their app. It goes live after 24 hours, or sooner if you confirm it. Yape and Plin receive from each other: with either one they get rides paid with both. With no number they only get cash rides.',
      'If a driver taps “It didn’t arrive,” the case lands in the money support inbox, in soles, with the ride and the amount.',
      'Card top-ups: in Money, country PE, turn on “Card top-ups” and enter the “Minimum card top-up.” The processor charges a fixed part per charge, so a small top-up loses a lot: that is why it has its own minimum (proposed: 30 soles).',
      'On that same screen you’ll see in red “Incomplete… Missing: the fares, the limits.” That notice is about Food, which isn’t opening in Peru yet: rides and top-ups don’t need it.',
      'Drivers pay the top-up on the processor’s secure page inside their app. The balance is credited only when the confirmation arrives. Divoox does not pay drivers out through the processor in Peru: they already collected in hand.',
      'The city lead sells balance as a point of sale: in Money, country PE, turn on “Point-of-sale top-ups,” create the point with their account and fund it. They collect cash, Yape or Plin and give the driver a code.',
      'Topping up by hand in “Driver balances” has limits in soles: up to 200 per top-up, 40 for the starter gift and 1,200 of budget per city.',
      'Driver documents use Peru’s names: vehicle identification card, Class B license (mototaxi and motorcycle) or Class A (car), and criminal record certificate or Certificado Único Laboral. You review them as usual.',
    ],
    capturas: [
      capPeru(
        'super-dinero',
        'en',
        'The Money screen with country PE selected: the switches for cash, point-of-sale top-ups and card top-ups, and the Minimum card top-up field.',
        'Peru in Money: the switches and the minimum card top-up.',
      ),
      capPeru(
        'super-compuerta',
        'en',
        'The Countries and services screen with the Peru card and its production status.',
        'Peru’s production gate.',
      ),
    ],
    preguntas: [
      'How do I open a city in Peru?',
      'Why isn’t a driver in Peru getting rides paid with Yape?',
      'How do I turn on card top-ups in Peru?',
      'How does the city lead sell balance?',
    ],
    pasos: [
      'Confirm with Richard the order to open and the approved commission.',
      'In “Countries and services,” open Peru’s gate with the trademark filing and your password.',
      'On the same screen, open the service in the city (Moto, then Car).',
      'In Money, country PE, turn on top-ups and enter the minimum card top-up.',
      'Create the lead’s point of sale and fund it.',
      'Approve the drivers’ documents and confirm their Yape or Plin numbers.',
    ],
    nota: 'On the test site Peru is already open for testing. In production it stays closed until Richard’s order.',
  },
};

// C-CORREGIR-CORREO (20 nov 2026, pedido de Richard): corregir el correo de una cuenta.
const capCorreo = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({ archivo: `correo-${nombre}-${idioma}.webp`, alt, pie });
// C-TELEFONO-AL-REGISTRARSE y C-TELEFONO-POR-PAIS (22 nov 2026): el código por SMS al registrarse.
const celularAlRegistrarse: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'sms-code-at-sign-up',
    titulo: 'El código de verificación al registrarse',
    resumen:
      'Las cuentas nuevas de clientes y conductores confirman su celular con un código de 6 números antes de usar la app: primero por WhatsApp (la cuenta oficial de Divoox) y, si no llega, por SMS. Desde Verificaciones, Configuración, ves quién lo confirmó y por qué canal, el gasto del día de cada canal y apagas o enciendes la exigencia por país.',
    explicacion: [
      'Al crear la cuenta en la app de Divoox o en Divoox Driver, la app muestra «Confirma tu celular» y manda el código sola. Mientras no lo confirme, la cuenta nueva no puede pedir ni conectarse (el servidor también lo frena). Al confirmarlo, el paso «teléfono» aparece en su actividad y en el embudo.',
      'El código sale primero por WhatsApp. Si WhatsApp falla, el mismo código sale por SMS al momento; y si a la persona no le llega, en la pantalla tiene «Enviármelo por SMS». Solo se exige donde algún canal sale hoy. Si los canales no tienen cupo, fallan o se agota su presupuesto del día, la exigencia se quita sola y nadie queda esperando.',
      'Las cuentas que ya existían NO se bloquean: ven una franja arriba de la app para confirmarlo cuando quieran, que pueden cerrar. Excepción (23 nov 2026): el cliente de antes al que la app tenía frenado porque no confirmó su correo ve «Confirma tu celular» en lugar de «Confirma tu correo»; al confirmar el celular, el correo deja de frenarlo y se pide en segundo plano.',
      'Topes contra robots y gastos: cada cuenta espera más entre un código y otro (1, 2, 5 y 15 minutos) y pide como mucho 5 al día; el mismo número recibe como mucho 5 al día aunque cambie de cuenta; la misma red, 10 al día; y en total 1.000 códigos al día como mínimo (el tope crece con las cuentas nuevas del día; si aun así se llena, la persona ve que su código va en camino y el reloj se lo manda en cuanto hay cupo). El canario marca «codigosCupo» en rojo al 80 % de ese tope y «whatsappPago» si Meta rechaza mensajes por el pago de la cuenta. El canario de salud marca «smsGasto» en amarillo al 80 % del presupuesto diario y en tope al llegar.',
      'Si alguien escribió mal su número, lo cambia él mismo en la misma pantalla. Abrir y cerrar la app no le gasta códigos: mientras el último sirva, no se manda otro solo. Si el proveedor falla, ese envío no le cuenta.',
      'Si de verdad no le llega (un número fijo, de internet o una operadora que no entrega), comprueba con la persona que el número es suyo, por ejemplo escribiéndole por WhatsApp a ese número, y en la lista toca «Confirmar a mano». Queda en el registro con tu nombre. Lo pueden hacer quienes pueden corregir correos.',
    ],
    capturas: [
      {
        archivo: 'celular-panel-es.webp',
        alt: 'El bloque Código de verificación al registrarse con las casillas Exigir el código en Venezuela y en Estados Unidos, por qué canal sale hoy en cada país, el gasto del día de SMS y de WhatsApp, los códigos enviados y la lista de las últimas cuentas con su canal y su estado.',
        pie: 'Interruptor por país, gasto del día, quién confirmó y «Confirmar a mano».',
      },
    ],
    preguntas: [
      '¿Cómo veo quién confirmó su celular?',
      '¿Cómo apago el código de verificación en un país?',
      '¿Qué hago si a alguien no le llega el código?',
    ],
    pasos: [
      'Abre Verificaciones y toca «Configuración».',
      'Baja hasta «Código de verificación al registrarse».',
      'Mira la lista: «Falta confirmar» o «Confirmó el…», con los últimos cuatro números del celular.',
      'Para apagar la exigencia en un país, quita su casilla. Se guarda sola y vale al momento.',
      'A quien no le llega el SMS: compruébalo con la persona y toca «Confirmar a mano» en su fila.',
    ],
    nota: 'Nunca le pidas a nadie el código que le llegó: es solo para la persona.',
  },
  en: {
    id: 'sms-code-at-sign-up',
    titulo: 'The text code at sign-up',
    resumen:
      'New customer and driver accounts confirm their cell phone with a 6-digit code before using the app: first on WhatsApp (Divoox’s official account) and, if it doesn’t arrive, by text. In Verifications, Settings, you see who confirmed it and on which channel, each channel’s spend for the day, and you turn the requirement on or off by country.',
    explicacion: [
      'When someone creates an account in the Divoox app or in Divoox Driver, the app shows “Confirm your cell phone” and sends the code on its own. Until it’s confirmed, the new account can’t order or go online (the server blocks it too). Once confirmed, the “phone” step shows up in their activity and in the funnel.',
      'The code goes out first on WhatsApp. If WhatsApp fails, the same code goes out by text right away; and if it still doesn’t arrive, the screen offers “Text it to me instead.” It’s only required where some channel works today. If the channels are out of quota, fail, or run out of their daily budget, the requirement lifts on its own and nobody is left waiting.',
      'Accounts that already existed are NOT blocked: they see a strip at the top of the app to confirm whenever they want, and they can close it. Exception (November 23, 2026): an older customer the app was holding because they never confirmed their email sees “Confirm your cell phone” instead of “Confirm your email”; once the phone is confirmed, email no longer holds them and is requested in the background.',
      'Caps against bots and spend: each account waits longer between codes (1, 2, 5 and 15 minutes) and gets at most 5 a day; the same number gets at most 5 a day even across accounts; the same network, 10 a day; and at least 1,000 codes a day in total (the cap grows with the day’s new accounts; if it still fills up, the person sees their code is on its way and the clock sends it as soon as there is room). The health check marks “codigosCupo” red at 80% of that cap and “whatsappPago” if Meta rejects messages over the account’s payment. The health check marks “smsGasto” yellow at 80% of the daily budget and at the cap when it’s reached.',
      'If someone mistyped their number, they fix it themselves on the same screen. Opening and closing the app doesn’t use up codes: while the last one is still good, no new one is sent on its own. If the provider fails, that send doesn’t count against them.',
      'If it truly never arrives (a landline, an internet number, or a carrier that doesn’t deliver), check with the person that the number is theirs, for example by messaging that number on WhatsApp, then tap “Confirm manually” in the list. It’s logged with your name. Anyone who can fix emails can do it.',
    ],
    capturas: [
      {
        archivo: 'celular-panel-en.webp',
        alt: 'The Verification code at sign-up block with the Require the code in Venezuela and in United States checkboxes, which channel the code goes out on today in each country, the day’s text and WhatsApp spend, codes sent, and the list of latest accounts with their channel and status.',
        pie: 'Switch by country, the day’s spend, who confirmed, and “Confirm manually.”',
      },
    ],
    preguntas: [
      'How do I see who confirmed their cell phone?',
      'How do I turn off the verification code in a country?',
      'What do I do if someone isn’t getting the code?',
    ],
    pasos: [
      'Open Verifications and tap “Settings.”',
      'Scroll to “Verification code at sign-up.”',
      'Check the list: “Not confirmed yet” or “Confirmed on…,” with the last four digits of the cell phone.',
      'To turn off the requirement in a country, uncheck it. It saves on its own and applies right away.',
      'For someone who isn’t getting the text: check with them and tap “Confirm manually” on their row.',
    ],
    nota: 'Never ask anyone for the code they received: it’s only for them.',
  },
};

const corregirCorreo: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'fix-account-email',
    titulo: 'Corregir el correo de una cuenta',
    resumen:
      'Cuando alguien escribió mal su correo y no le llega la confirmación, se corrige desde su ficha, en los tres puntos junto al correo: «Corregir correo». Le sale sola la confirmación al correo nuevo y queda en el registro con tu nombre.',
    explicacion: [
      'Al lado del correo, la ficha de cada cliente, conductor y restaurante dice cómo está: «Confirmado», «Sin confirmar» o «El correo rebotó: el buzón no existe o está bloqueado». «Rebotó» quiere decir que el servicio de correo (por ejemplo Gmail) contestó que esa dirección no existe: casi siempre es una letra cambiada.',
      'Antes de corregir, confirma con la persona el correo bueno, letra por letra. Nunca adivines: si cambias a una dirección equivocada, el enlace le llega a otra persona.',
      '«Corregir correo» deja la cuenta sin confirmar y le manda sola, al correo nuevo, el mismo enlace de confirmación que manda la app. Mientras escribes, si el dominio parece mal escrito (gmial.com, gmail.con), el panel sugiere el bueno. No deja usar un correo que ya tiene otra cuenta ni uno bloqueado por mala conducta. No cambia su contraseña ni le cierra la sesión.',
      '«Reenviar confirmación» vuelve a mandar el enlace al correo que ya tiene la cuenta. Si el correo no sale (la dirección no existe o el servicio falló), el panel lo dice con el motivo: nunca dice «enviado» si no salió.',
      'Cada cambio queda en «Cambios del correo», en la misma ficha: quién lo hizo, cuándo, y el correo de antes y el de ahora con solo las dos primeras letras y el dominio. También queda en el registro de acciones del equipo.',
      'Solo se corrige una cuenta que todavía no confirmó su correo o cuyo correo rebotó. Si la ficha dice «Confirmado», el panel no ofrece corregirlo y explica por qué: el cambio lo hace la persona desde su app, con su contraseña. Es por seguridad: con el correo de una cuenta confirmada se puede cambiar su contraseña y quedarse con sus ganancias y sus pagos.',
      'Si la persona ya arregló su buzón (lo creó o lo desbloqueó) y la ficha sigue en «Rebotó», en los tres puntos está «Quitar el rebote (el buzón ya recibe)». Queda en el registro. Un rebote también se borra solo a los 30 días.',
      'A una misma cuenta se le mandan como mucho 3 correos por hora desde el panel (correcciones y reenvíos juntos). Si se pasa, el panel pide esperar.',
      'Lo pueden usar Soporte nivel 2, Supervisor y Total, y solo en las cuentas de su zona de trabajo. Si el segundo factor está encendido, la primera vez pide el código.',
    ],
    capturas: [
      capCorreo(
        'estado',
        'es',
        'La ficha de un cliente con el correo marcado «El correo rebotó: el buzón no existe o está bloqueado» y el menú de tres puntos abierto con Corregir correo y Reenviar confirmación.',
        'El estado del correo y las opciones de los tres puntos.',
      ),
      capCorreo(
        'formulario',
        'es',
        'El formulario Corregir el correo de la cuenta con un correo mal escrito, la sugerencia «¿Quisiste decir…@gmail.com?» y el motivo escrito.',
        'Escribe el correo nuevo y el motivo; revisa la sugerencia.',
      ),
      capCorreo(
        'listo',
        'es',
        'La ficha después de corregir: el aviso «Correo corregido. Le mandamos el enlace de confirmación.», el estado Sin confirmar y la lista Cambios del correo.',
        'Listo: el enlace salió y el cambio queda en la línea de tiempo.',
      ),
    ],
    preguntas: [
      '¿Cómo cambio el correo de un cliente que lo escribió mal?',
      '¿Qué significa «Rebotó» en la ficha?',
      '¿Cómo le reenvío el correo de confirmación a alguien?',
    ],
    pasos: [
      'Busca la cuenta en el buscador y abre su ficha (cliente, conductor o restaurante).',
      'Mira el estado al lado del correo. Si dice «Rebotó» o la persona no recibe el correo, confirma con ella el correo bueno, letra por letra.',
      'Abre los tres puntos junto al correo y elige «Corregir correo».',
      'Escribe el correo nuevo. Si sale «¿Quisiste decir…?», tócalo solo si coincide con lo que te dijo la persona.',
      'Escribe el motivo (por ejemplo, «lo pidió por WhatsApp, letra cambiada») y toca «Guardar y mandar la confirmación».',
      'Dile a la persona que abra el correo «Confirma tu correo de Divoox» y toque el botón. Cuando lo haga, la ficha pasa a «Confirmado».',
    ],
    nota: 'Si el correo nuevo también rebota, no insistas: vuelve a confirmar la dirección con la persona.',
  },
  en: {
    id: 'fix-account-email',
    titulo: 'Fix an account’s email',
    resumen:
      'When someone typed their email wrong and the confirmation never arrives, fix it from their page, in the three-dot menu next to the email: “Fix email.” The confirmation goes out to the new email on its own, and the change is logged with your name.',
    explicacion: [
      'Next to the email, every customer, driver and restaurant page shows its status: “Confirmed,” “Not confirmed,” or “The email bounced: the mailbox doesn’t exist or is blocked.” “Bounced” means the email provider (for example, Gmail) answered that the address doesn’t exist: almost always a mistyped letter.',
      'Before fixing it, confirm the right email with the person, letter by letter. Never guess: if you change it to the wrong address, the link goes to someone else.',
      '“Fix email” leaves the account unconfirmed and sends the new email the same confirmation link the app sends. While you type, if the domain looks mistyped (gmial.com, gmail.con), the panel suggests the right one. It won’t take an email another account already uses or one blocked for misconduct. It doesn’t change their password or sign them out.',
      '“Resend confirmation” sends the link again to the email the account already has. If the email doesn’t go out (the address doesn’t exist or the service failed), the panel says so with the reason: it never says “sent” when it wasn’t.',
      'Every change shows in “Email changes,” on the same page: who did it, when, and the old and new email showing only the first two letters and the domain. It’s also in the team’s action log.',
      'You can only fix an account that hasn’t confirmed its email yet, or whose email bounced. If the page says “Confirmed,” the panel doesn’t offer the fix and explains why: the person changes it from their app, with their password. It’s a security rule: whoever controls a confirmed account’s email can reset its password and take its earnings and payouts.',
      'If the person already fixed their mailbox (created or unblocked it) and the page still says “Bounced,” the three-dot menu has “Remove the bounce (the mailbox receives now).” It’s logged. A bounce also clears on its own after 30 days.',
      'The panel sends at most 3 emails per hour to the same account (fixes and resends together). Past that, it asks you to wait.',
      'Support level 2, Supervisor and Full access can use it, and only on accounts in their work area. If two-step verification is on, it asks for the code the first time.',
    ],
    capturas: [
      capCorreo(
        'estado',
        'en',
        'A customer page with the email marked “The email bounced: the mailbox doesn’t exist or is blocked” and the three-dot menu open with Fix email and Resend confirmation.',
        'The email status and the three-dot options.',
      ),
      capCorreo(
        'formulario',
        'en',
        'The Fix the account’s email form with a mistyped email, the “Did you mean …@gmail.com?” suggestion and the reason filled in.',
        'Type the new email and the reason; check the suggestion.',
      ),
      capCorreo(
        'listo',
        'en',
        'The page after the fix: the “Email fixed. We sent the confirmation link.” notice, the Not confirmed status and the Email changes list.',
        'Done: the link went out and the change is on the timeline.',
      ),
    ],
    preguntas: [
      'How do I change the email of a customer who typed it wrong?',
      'What does “Bounced” mean on the page?',
      'How do I resend the confirmation email to someone?',
    ],
    pasos: [
      'Find the account with search and open its page (customer, driver or restaurant).',
      'Check the status next to the email. If it says “Bounced” or the person isn’t getting the email, confirm the right email with them, letter by letter.',
      'Open the three dots next to the email and choose “Fix email.”',
      'Type the new email. If “Did you mean…?” shows up, tap it only if it matches what the person told you.',
      'Write the reason (for example, “asked over WhatsApp, one letter off”) and tap “Save and send the confirmation.”',
      'Tell the person to open the “Confirm your Divoox email” message and tap the button. Once they do, the page shows “Confirmed.”',
    ],
    nota: 'If the new email bounces too, don’t keep trying: confirm the address with the person again.',
  },
};

// C-CAMPANA-SE-VACIA y C-CONTADORES-DE-TAREA (23 nov 2026, Richard): la campana es de lectura y los
// números del menú son de tarea.
const capCampana = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({ archivo: `campana-${nombre}-${idioma}.webp`, alt, pie });
const campanaYNumeros: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'bell-and-menu-numbers',
    titulo: 'La campana y los números del menú',
    resumen:
      'La campana de arriba cuenta lo que llegó y todavía no viste: al abrirla vuelve a cero. Los números del menú de la izquierda cuentan lo que espera una acción: no bajan por mirarlos, bajan cuando haces la tarea.',
    explicacion: [
      'Pánico sin atender: cuando alguien toca el botón de pánico, arriba de todo el panel sale una franja roja «PÁNICO sin atender» y suena una sirena, aunque tengas la pestaña detrás (el título de la pestaña parpadea y, si le diste permiso al navegador, sale un aviso del sistema). «Ver y atender» te lleva a Viajes; «Silenciar» calla la sirena hasta el próximo pánico, pero la franja sigue roja hasta que se marque atendido. Al responsable de la zona (o, si la zona no tiene, a todo el equipo) le llega por SMS y al celular con un sonido propio que se repite a los 2, 4 y 6 minutos hasta que alguien lo abre. Una zona sin responsable de pánico no es una alarma: su pánico le llega a todo el equipo, y el panel no la marca en rojo ni frena nada. Puedes encender la zona, abrir sus servicios, aprobar conductores o cambiarlos de ciudad sin poner responsable; si quieres ponerlo, se carga en Zonas. Nunca se copia el celular de otra ciudad: el número de una persona solo se pone con su permiso. Las zonas que todavía tienen un número copiado de antes salen en Viajes como «copiado de otra ciudad»: confírmalo con su dueño o pon el de la zona en Zonas. Una ciudad abierta por guion (como Valencia) además exige ese contacto para recibir conductores: mientras no lo tenga, quien se registra como conductor allí queda en espera de su ciudad, sin perder la cuenta; el día que se carga el contacto con un celular válido, la ciudad recibe conductores sola y los que esperaban pasan. Los Gerentes de Operaciones de la zona (o el Gerente de Zona) pueden ponerse ellos mismos como contacto, con su celular y una casilla de consentimiento. Los avisos de zona funcionan con plazo: a ti solo te llega, en una sola tarjeta del Resumen, lo que nadie de la zona resolvió a tiempo, la zona que no tiene gerente local o la que necesita que nombres a su Gerente de Zona. Los conductores nuevos con la verificación sin completar son tarea de los Gerentes de Operaciones con el permiso de verificar (o del Gerente de Zona si solo él lo tiene): la completan en persona, y aprobar sigue siendo tuyo; a ti te llegan los que pasan de 48 horas, o todos si nadie de la zona tiene el permiso. El grupo de WhatsApp que falta en una zona con conductores es tarea del Gerente de Zona, que pega el enlace ahí mismo; a ti te llega a las 72 horas. Los negocios nuevos por aprobar de una zona le salen al Gerente de Zona, que los llama y los ayuda a completar lo que les falta; aprobarlos sigue siendo tuyo, y a ti te llegan en la tarjeta del Resumen a las 24 horas, o enseguida si la zona no tiene Gerente. Caja, retiros y fondo bajo siguen llegándote a ti.',
      'La campana es para LEER. Su número cuenta solo lo que tú todavía no viste: un ticket nuevo, un caso nuevo de Camila, una verificación enviada, un restaurante o una solicitud de línea por aprobar, un movimiento de dinero por aprobar, una emergencia en un viaje, un reporte de un mensaje o reseña, o un conductor que se registró sin ciudad.',
      'Al abrir la campana, el número vuelve a cero en ese momento. Lo que ya viste queda en la lista como historial, más apagado; lo nuevo va arriba, con su punto rojo. Cada aviso dice qué pasó, hace cuánto, y si ya se resolvió (en verde). Tócalo y te lleva al lugar donde se resuelve: la ficha del ticket, la del conductor, la del restaurante, la bandeja de Camila.',
      'Lo que viste se guarda con tu cuenta, no en el navegador: si lo leíste en la computadora, tampoco te sale nuevo en el celular ni en otra computadora. Es de cada persona: lo que tú viste no se le apaga a tu compañero. La campana vuelve a contar solo cuando llega algo nuevo.',
      'Los números del MENÚ son de TAREA: cuántas cosas esperan que alguien actúe (tickets abiertos, casos de Camila, reportes, aprobaciones de dinero, verificaciones, restaurantes y líneas por aprobar, conductores sin ciudad, emergencias sin atender). No se quitan por mirarlos ni por abrir la campana: bajan cuando haces la tarea (respondes el ticket, apruebas, le pones la ciudad al conductor) y llegan a cero cuando no queda nada.',
      'Desde el 12 dic, el número de «Comercios» cuenta TODOS los negocios por aprobar, les falte algo o no, y es el mismo número que dice el Resumen («N por aprobar»): los dos salen de la misma cuenta. Se pone rojo si alguno lleva más de 24 horas esperando. Al abrir «Comercios», la pestaña «Por aprobar» sale primero, con el que más espera arriba y cuánto lleva cada uno; «Todos» muestra el resto. Un negocio nuevo por aprobar también hace sonar la alarma del panel. El número de «Tickets» también es el mismo que el del Resumen. «Retiros por pago móvil» lleva número en rojo cuando un retiro de un conductor pasa de 72 horas sin pagar (los mismos que salen en rojo en su lista).',
      'Tocar un ítem con número te lleva a esas tareas ya filtradas. Por ejemplo, «Repartidores» con número abre la lista en «Sin zona», y «Tickets» con número abre los tickets abiertos.',
      'Un conductor «sin zona» es uno que todavía no nos dijo su ciudad. Ábrelo y, en sus tres puntos, toca «Cambiar ciudad». Si de verdad vive en la ciudad por defecto, elígela igual: se confirma y sale de la cuenta.',
      'Ningún número se queda pegado: todo número del menú baja haciendo algo, y la campana baja abriéndola. Si ves uno que no baja después de atenderlo, avísale al equipo técnico: es un fallo.',
    ],
    capturas: [
      capCampana(
        'abierta',
        'es',
        'La campana del superadmin abierta: arriba los avisos nuevos con punto rojo (un ticket nuevo y un conductor sin ciudad) y abajo los ya vistos, más apagados.',
        'Al abrirla, el número vuelve a cero; lo nuevo va arriba y lo visto queda como historial.',
      ),
      capCampana(
        'menu',
        'es',
        'El menú lateral del superadmin con el número verde de «Tickets» y de «Repartidores» junto a cada sección.',
        'Los números del menú son tareas: bajan al hacerlas, no al mirarlas.',
      ),
    ],
    preguntas: [
      '¿Por qué la campana no se borra?',
      '¿Cómo quito el número de Repartidores?',
      '¿Qué diferencia hay entre la campana y los números del menú?',
    ],
    pasos: [
      'Toca la campana de arriba para ver lo que llegó: el número vuelve a cero.',
      'Toca un aviso para ir al lugar donde se resuelve.',
      'Para bajar un número del menú, toca la sección y haz la tarea (responder, aprobar, ponerle la ciudad).',
    ],
    nota: 'La campana y los números se actualizan solos cada medio minuto y al cambiar de sección. Solo cuentan cuentas reales (nunca las de prueba) y solo lo de tu zona de trabajo.',
  },
  en: {
    id: 'bell-and-menu-numbers',
    titulo: 'The bell and the menu numbers',
    resumen:
      'The bell at the top counts what came in that you haven’t seen yet: opening it clears it back to zero. The numbers in the left menu count what is waiting for action: they don’t go down by looking, they go down when you do the task.',
    explicacion: [
      'Unanswered panic: when someone presses the panic button, a red “Unanswered PANIC” strip appears at the very top of the panel and a siren plays, even with the tab in the background (the tab title flashes and, if you allowed it in the browser, a system notification appears). “View and respond” takes you to Rides; “Mute” silences the siren until the next panic, but the strip stays red until it is marked handled. The area’s responsible person (or, if the area has none, the whole team) gets it by SMS and on their phone with its own sound, repeated at 2, 4 and 6 minutes until someone opens it. A zone without a panic contact is not an alarm: its panic alerts go to the whole team, and the panel neither marks it red nor blocks anything. You can turn the zone on, open its services, approve drivers or move them between cities without adding a contact; if you want to add one, do it in Zones. A phone number from another city is never copied: a person’s number is only added with their permission. Zones that still have a number copied from before show in Rides as “copied from another city”: confirm it with its owner or add the zone’s own in Zones. A city opened by script (like Valencia) also requires that contact to take drivers: until it has one, whoever signs up as a driver there waits for their city without losing the account; the day the contact is added with a valid phone, the city takes drivers on its own and those who were waiting move in. The zone’s Operations Managers (or the Zone Manager) can add themselves as the contact, with their own phone and a consent checkbox. Zone alerts work with a time window: you only get, in a single card on the Summary, what no one in the zone solved in time, a zone with no local manager, or one that needs you to appoint its Zone Manager. New drivers with an unfinished verification are a task for the Operations Managers with verification permission (or the Zone Manager if only they have it): they complete it in person, and approving is still yours; you get the ones past 48 hours, or all of them if no one in the zone has the permission. A missing WhatsApp group in a zone with drivers is a task for the Zone Manager, who pastes the link right there; you get it at 72 hours. New businesses waiting for approval in a zone show up for the Zone Manager, who calls them and helps them finish what’s missing; approving them is still yours, and you get them on the Summary card at 24 hours, or right away if the zone has no Zone Manager. Cash, withdrawals and low funds still come to you.',
      'The bell is for READING. Its number only counts what you haven’t seen yet: a new ticket, a new Camila case, a verification submitted, a restaurant or a line request to approve, a money movement to approve, an emergency on a ride, a reported message or review, or a driver who signed up with no city.',
      'When you open the bell, the number goes back to zero right away. What you’ve seen stays in the list as history, dimmed; new items are on top, with a red dot. Each notification says what happened, how long ago, and whether it’s already resolved (in green). Tap it to go where it gets resolved: the ticket, the driver’s or the restaurant’s file, Camila’s inbox.',
      'What you’ve seen is saved with your account, not in the browser: if you read it on the computer, it won’t show up as new on your phone or on another computer either. It’s per person: what you saw doesn’t clear for your teammate. The bell only counts again when something new arrives.',
      'The MENU numbers are TASKS: how many things are waiting for someone to act (open tickets, Camila cases, reports, money approvals, verifications, restaurants and lines to approve, drivers with no city, unattended emergencies). They don’t go away by looking or by opening the bell: they go down when you do the task (reply to the ticket, approve, set the driver’s city) and reach zero when nothing is left.',
      'Since Dec 12, the “Merchants” number counts ALL businesses waiting for approval, whether or not something is missing, and it’s the same number the Summary shows (“N to approve”): both come from the same count. It turns red if any has been waiting more than 24 hours. When you open “Merchants”, the “To approve” tab comes first, with the longest-waiting one on top and how long each has been waiting; “All” shows the rest. A new business waiting for approval also rings the panel alarm. The “Tickets” number is also the same as the Summary’s. “Mobile payment payouts” gets a red number when a driver’s withdrawal goes more than 72 hours unpaid (the same ones shown in red in its list).',
      'Tapping a menu item with a number takes you to those tasks already filtered. For example, “Drivers” with a number opens the list on “No zone”, and “Tickets” with a number opens the open tickets.',
      'A driver with “no zone” is one who hasn’t told us their city yet. Open them and, in their three dots, tap “Change city”. If they really live in the default city, choose it anyway: it gets confirmed and drops out of the count.',
      'No number gets stuck: every menu number goes down by doing something, and the bell goes down by opening it. If you see one that doesn’t go down after you handle it, tell the tech team: it’s a bug.',
    ],
    capturas: [
      capCampana(
        'abierta',
        'en',
        'The superadmin bell open: new notifications on top with a red dot (a new ticket and a driver with no city) and the ones already seen below, dimmed.',
        'Opening it clears the number back to zero; new items go on top and what you’ve seen stays as history.',
      ),
      capCampana(
        'menu',
        'en',
        'The superadmin side menu with the green number next to “Tickets” and “Drivers”.',
        'Menu numbers are tasks: they go down when you do them, not when you look at them.',
      ),
    ],
    preguntas: [
      'Why doesn’t the bell clear?',
      'How do I clear the Drivers number?',
      'What’s the difference between the bell and the menu numbers?',
    ],
    pasos: [
      'Tap the bell at the top to see what came in: the number goes back to zero.',
      'Tap a notification to go where it gets resolved.',
      'To lower a menu number, tap the section and do the task (reply, approve, set the city).',
    ],
    nota: 'The bell and the numbers refresh on their own every half minute and when you change sections. They only count real accounts (never test ones) and only what’s in your work area.',
  },
};

// C-VOLUMEN-ALARMA (14 dic 2026, Richard): el volumen de la alarma y su acceso rápido arriba.
const capVolumen = (
  nombre: string,
  idioma: IdiomaAyuda,
  alt: string,
  pie: string,
): CapturaAyuda => ({ archivo: `alarma-volumen-${nombre}-${idioma}.webp`, alt, pie });

// C-VERIFICACIONES-EN-VIVO (23 nov 2026, Richard): Verificaciones se actualiza sola, suena y avisa.
const verificacionesEnVivo: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'live-verifications',
    titulo: 'Alarma del panel y verificaciones en vivo',
    resumen:
      'Con el panel abierto no hace falta recargar: cuando alguien queda listo para revisar, la lista se actualiza sola, la fila nueva se resalta y suena una alarma insistente (también con los mensajes a soporte y los documentos). Además le llega un correo al equipo y, si lo enciendes, un aviso a tu teléfono o tu computadora.',
    explicacion: [
      'Mientras el panel está abierto, cada pocos segundos pregunta si cambió algo en las verificaciones. Si alguien envió sus fotos o se registró, la lista de «Por revisar» y la de «Sin enviar» se actualizan solas, sin recargar, y la fila que acaba de entrar queda resaltada en verde unos segundos. La campana y los números del menú se ponen al día al mismo tiempo.',
      'Cuando llega un mensaje a soporte (un caso de Camila que espera a una persona o un ticket), un documento o un vehículo por revisar, o una verificación lista, suena una alarma clara una sola vez. Arriba sale una franja negra que dice qué llegó; cuando es un documento, dice quién y qué: «Nuevo: <nombre> subió <documento>», con el botón «Revisar», que abre su ficha justo en ese documento (queda resaltado unos segundos). El título de la pestaña parpadea: los dos siguen hasta que toques «Visto», «Revisar» o cualquier parte de la pantalla. Suena aunque la pestaña esté detrás. No vuelve a sonar al recargar ni por lo que ya estaba cuando abriste el panel.',
      'Los navegadores no dejan sonar una página hasta que la tocas una vez. Si al entrar ves «Toca aquí para activar la alarma de avisos», tócala una vez y listo.',
      'El botón «Sonido encendido» silencia la alarma (y otra vez la enciende). Está en Configuración y en Soporte; en Verificaciones está dentro de la tuerca de arriba a la derecha, junto con «Avisarme también fuera del panel». Se guarda con tu cuenta: si lo silencias en una computadora, también queda silenciado en la otra. Es de cada persona: no silencia a tus compañeros.',
      'El volumen de la alarma tiene su propia barra, de 0 a 100 %, con el botón «Probar sonido» para oírla al volumen que elegiste. La encuentras en Configuración, debajo del interruptor, y también en el ícono del altavoz de la barra de arriba, junto a la campana: al tocarlo se abre el interruptor y la barra sin salir de la pantalla donde estás (sirve de noche). El volumen se guarda con tu cuenta, igual que el interruptor, y es el mismo para todas las alarmas del panel (mensajes a soporte, documentos, verificaciones y la alarma de pedidos). Con el interruptor apagado no suena ninguna, pero el aviso de arriba y la fila resaltada se quedan. La sirena de pánico no baja con este volumen: siempre suena entera.',
      '«Avisarme también fuera del panel» le pide al navegador el permiso de avisos (solo cuando tocas el botón, nunca al abrir la página) y deja ese aparato recibiendo un aviso cada vez que una verificación queda lista, aunque el panel esté cerrado. Hazlo en tu teléfono para tenerlo en el bolsillo. En iPhone, primero agrega el panel a la pantalla de inicio.',
      'Al equipo le llega además UN correo por persona cuando queda lista para revisar (no uno por foto), con su nombre, su ciudad, cuántas esperan y el enlace directo a su ficha, que pide entrar con tu cuenta del equipo. Va a la lista del equipo para verificaciones; en «Configuración» cada persona puede sumarse o salirse.',
      'Con la pestaña a la vista y alguien trabajando, el panel pregunta cada 5 segundos; si nadie toca nada por diez minutos, cada 30; con la pestaña en segundo plano, cada minuto. Mirar no escribe nada en la base.',
    ],
    capturas: [
      capCampana(
        'verificaciones',
        'es',
        'La pantalla Verificaciones con una fila nueva resaltada en verde en Por revisar.',
        'La verificación que acaba de entrar, resaltada, sin recargar la página.',
      ),
      capVolumen(
        'acceso',
        'es',
        'El ícono del altavoz de la barra de arriba abierto, con el interruptor, la barra de volumen al 30 % y «Probar sonido».',
        'El acceso rápido: interruptor, volumen y prueba sin salir de la pantalla.',
      ),
      capVolumen(
        'configuracion',
        'es',
        'La tarjeta «Alarma de avisos» de Configuración con el interruptor y, debajo, la barra de volumen.',
        'En Configuración, la barra de volumen va debajo del interruptor.',
      ),
    ],
    preguntas: [
      '¿Por qué suena el panel?',
      '¿Cómo silencio el aviso de verificaciones?',
      '¿Cómo apago la alarma del panel?',
      '¿Cómo le bajo el volumen a la alarma?',
      '¿Cómo me llega un aviso al teléfono cuando hay una verificación?',
    ],
    pasos: [
      'Deja abierto el panel en Verificaciones: la lista se actualiza sola.',
      'Cuando suene, toca «Revisar» para abrir el documento que llegó, o «Visto» o la pantalla para callarla.',
      'Para silenciar la alarma, toca «Sonido encendido» en Configuración.',
      'Para bajarle el volumen, toca el altavoz de la barra de arriba y mueve la barra; toca «Probar sonido» para oírlo.',
      'Para recibirlo en el teléfono, abre el panel en el teléfono, toca la tuerca de Verificaciones y «Avisarme también fuera del panel».',
    ],
    nota: 'La alarma es propia de Divoox. Solo cuentan las verificaciones de tu zona de trabajo en la lista; el sonido avisa de cualquier verificación nueva.',
  },
  en: {
    id: 'live-verifications',
    titulo: 'Dashboard alarm and live verifications',
    resumen:
      'With the dashboard open you don’t need to refresh: when someone is ready to review, the list updates on its own, the new row is highlighted and an insistent alarm rings (also for support messages and documents). The team also gets an email and, if you turn it on, an alert on your phone or computer.',
    explicacion: [
      'While the dashboard is open, it checks every few seconds whether anything changed in verifications. If someone sent their photos or signed up, the “To review” and “Not sent” lists update on their own, without refreshing, and the row that just came in is highlighted in green for a few seconds. The bell and the menu numbers update at the same time.',
      'When a support message (a Camila case waiting for a person, or a ticket), a document or vehicle to review, or a verification ready to review comes in, a clear alarm rings once. A black bar at the top says what came in; for a document it says who and what: «New: <name> uploaded <document>», with a «Review» button that opens their file right at that document (highlighted for a few seconds). The tab title blinks: both stay until you tap «Seen», «Review» or anywhere on the screen. It rings even with the tab in the background. It doesn’t ring again when you refresh, or for what was already there when you opened the dashboard.',
      'Browsers don’t let a page play sound until you tap it once. If you see «Tap here to turn on the alert sound» when you open it, tap it once and you’re set.',
      'The “Sound on” button mutes the alarm (and turns it back on). It’s in Settings and Support; in Verifications it’s inside the gear at the top right, together with “Also notify me outside the dashboard.” It’s saved with your account: mute it on one computer and it stays muted on the other. It’s per person: it doesn’t mute your teammates.',
      'The alarm has its own volume bar, from 0 to 100%, with a “Test sound” button to hear it at the volume you picked. You’ll find it in Settings, under the switch, and also on the speaker icon in the top bar, next to the bell: tap it and the switch and the bar open without leaving the screen you’re on (handy at night). The volume is saved with your account, like the switch, and it’s the same for every dashboard alarm (support messages, documents, verifications and the orders alarm). With the switch off none of them ring, but the banner at the top and the highlighted row stay. The panic siren does not follow this volume: it always rings at full.',
      '“Also notify me outside the dashboard” asks the browser for notification permission (only when you tap the button, never when the page opens) and sets that device to get an alert every time a verification is ready, even with the dashboard closed. Do it on your phone to have it in your pocket. On iPhone, add the dashboard to your Home Screen first.',
      'The team also gets ONE email per person when they’re ready to review (not one per photo), with their name, their city, how many are waiting and a direct link to their file, which asks you to sign in with your team account. It goes to the team list for verifications; in “Settings” each person can opt in or out.',
      'With the tab visible and someone working, the dashboard checks every 5 seconds; if nobody touches anything for ten minutes, every 30; with the tab in the background, every minute. Looking never writes anything to the database.',
    ],
    capturas: [
      capCampana(
        'verificaciones',
        'en',
        'The Verifications screen with a new row highlighted in green under To review.',
        'The verification that just came in, highlighted, without refreshing the page.',
      ),
      capVolumen(
        'acceso',
        'en',
        'The speaker icon in the top bar, opened, with the switch, the volume bar at 30% and “Test sound”.',
        'The quick access: switch, volume and test without leaving the screen.',
      ),
      capVolumen(
        'configuracion',
        'en',
        'The “Alert sound” card in Settings with the switch and, under it, the volume bar.',
        'In Settings, the volume bar sits under the switch.',
      ),
    ],
    preguntas: [
      'Why does the dashboard play a sound?',
      'How do I mute the verification alert?',
      'How do I turn off the dashboard alarm?',
      'How do I lower the alarm volume?',
      'How do I get a phone alert when there’s a verification?',
    ],
    pasos: [
      'Keep the dashboard open on Verifications: the list updates on its own.',
      'When it rings, tap «Review» to open the document that came in, or «Seen» or the screen to stop it.',
      'To mute the alarm, tap “Sound on” in Settings.',
      'To lower the volume, tap the speaker in the top bar and move the bar; tap “Test sound” to hear it.',
      'To get it on your phone, open the dashboard on your phone, tap the gear in Verifications and then “Also notify me outside the dashboard”.',
    ],
    nota: 'The alarm is Divoox’s own. The list only shows verifications in your work area; the sound alerts you to any new verification.',
  },
};

// C-CUENTA-UNICA-UNIR (24 nov 2026): unir dos cuentas de la misma persona (conductor y cliente).
const capUnion = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `cuenta-unica-${nombre}-${idioma}.webp`,
  alt,
  pie,
});
const unirCuentas: Record<IdiomaAyuda, Guia> = {
  es: {
    id: 'merge-two-accounts',
    titulo: 'Unir dos cuentas de la misma persona',
    resumen:
      'Desde el 24 de noviembre de 2026 una persona usa UNA sola cuenta de Divoox para pedir y para conducir. Quien ya tenía dos (una de conductor y otra de cliente, con correos distintos) se une aquí, en Clientes, al final de la página: «Unir dos cuentas de la misma persona». Nunca se unen solas.',
    explicacion: [
      'Cómo funciona la cuenta única: con el mismo correo y la misma contraseña, la persona entra a la app de clientes y a Divoox Driver. Si entra con su cuenta de conductor a la app de clientes, la app le ofrece «Activar mi cuenta de cliente»; si entra con su cuenta de cliente a Driver, «Empezar mi registro de conductor». Cada papel acepta sus propios términos. Divoox Merchant no cambia.',
      'Lo que queda separado en cada papel: el saldo y las ganancias del conductor, sus documentos y su vehículo; los pedidos, las tarjetas, las direcciones y la deuda del cliente. Las calificaciones de conductor y de pasajero nunca se mezclan. La base no deja que nadie reciba la oferta de su propio viaje o pedido, ni que se califique a sí mismo, ni que sea su propio conductor de confianza.',
      'Al unir, la cuenta de conductor queda como la única: su correo y su contraseña siguen. Gana el papel de cliente y recibe el historial de cliente (pedidos, viajes, envíos, direcciones y calificaciones). La cuenta de cliente se cierra y su correo queda reservado: la persona ya no entra con ese correo.',
      'Regalos y premios (decisión de Richard): un solo regalo de bienvenida por persona. Lo ya cobrado se respeta y pasa a la cuenta que queda (así no se puede volver a usar); lo pendiente de la cuenta que se cierra se anula, y los premios por invitar que estaban por darse se cierran. Nada se acumula doble.',
      'Qué impide unirlas (el panel lo dice en «Revisar»): que el celular no sea el mismo en las dos o que no esté confirmado con su código; un pedido o un viaje en curso; saldo o deuda en la cuenta de cliente (se resuelve primero: el dinero nunca se mueve entre cuentas); que la cuenta de conductor ya tenga su papel de cliente; o que alguna ya se haya unido antes.',
      'Suspensiones con la cuenta única: si suspendes a un conductor por papeles vencidos, solo se apaga su papel de conductor (Driver se cierra) y puede seguir pidiendo como cliente. Si la suspensión es por fraude o seguridad, se suspende la persona entera: también como cliente y también sus restaurantes. Suspender un restaurante no suspende a su dueño, salvo por fraude.',
      'Lo usa solo el equipo central (permiso para cambiar la configuración, con alcance total), porque junta dos cuentas que pueden ser de ciudades distintas. Cada unión queda registrada con tu nombre, el motivo y lo que se movió.',
    ],
    capturas: [
      capUnion(
        'revisar',
        'es',
        'El formulario Unir dos cuentas de la misma persona con los números de una cuenta de conductor y de una de cliente escritos y el botón Revisar.',
        'Escribe el número de las dos cuentas y toca «Revisar».',
      ),
      capUnion(
        'frenos',
        'es',
        'La revisión de dos cuentas que no se pueden unir, con la lista de lo que lo impide: el celular no es el mismo.',
        'Si algo impide unirlas, el panel lo dice en palabras.',
      ),
    ],
    pasos: [
      'Confirma con la persona, por su celular, que las dos cuentas son suyas.',
      'En Clientes, baja hasta «Unir dos cuentas de la misma persona».',
      'Escribe el número de la cuenta de conductor y el de la cuenta de cliente, y toca «Revisar».',
      'Si dice que se pueden unir, lee qué se mueve, escribe el motivo, marca la casilla de confirmación y toca «Unir las dos cuentas».',
      'Dile a la persona que desde ahora entra a las dos apps con el correo de su cuenta de conductor.',
    ],
    nota: 'Si no se pueden unir por saldo o deuda en la cuenta de cliente, resuélvelo primero desde Dinero. El dinero nunca se mueve entre cuentas al unir.',
  },
  en: {
    id: 'merge-two-accounts',
    titulo: 'Merge two accounts of the same person',
    resumen:
      'Since November 24, 2026, a person uses ONE Divoox account to order and to drive. Anyone who already had two (a driver account and a customer account with different emails) is merged here, in Customers, at the bottom of the page: “Merge two accounts of the same person.” They never merge on their own.',
    explicacion: [
      'How the single account works: with the same email and password, the person signs in to the customer app and to Divoox Driver. If they sign in to the customer app with their driver account, the app offers “Activate my customer account”; if they sign in to Driver with their customer account, “Start my driver sign-up.” Each role accepts its own terms. Divoox Merchant doesn’t change.',
      'What stays separate for each role: the driver’s balance and earnings, documents and vehicle; the customer’s orders, cards, addresses and balance due. Driver and rider ratings are never mixed. The database never lets anyone get the offer for their own ride or order, rate themselves, or be their own trusted driver.',
      'When you merge, the driver account stays as the only one: its email and password keep working. It gains the customer role and receives the customer history (orders, rides, deliveries, addresses and ratings). The customer account is closed and its email is reserved: the person no longer signs in with it.',
      'Gifts and rewards (Richard’s decision): one welcome gift per person. What was already redeemed is respected and moves to the remaining account (so it can’t be used again); anything pending on the closed account is canceled, and referral rewards that were about to be paid are closed. Nothing is doubled.',
      'What blocks a merge (the panel says it under “Review”): the phone isn’t the same in both or isn’t confirmed with its code; an order or ride in progress; a balance or amount due on the customer account (settle it first: money never moves between accounts); the driver account already has its customer role; or one of them was already merged.',
      'Suspensions with the single account: if you suspend a driver for expired documents, only their driver role is turned off (Driver signs out) and they can keep ordering as a customer. If the suspension is for fraud or safety, the whole person is suspended: as a customer too, and their restaurants. Suspending a restaurant doesn’t suspend its owner, except for fraud.',
      'Only the central team uses it (permission to change settings, with full scope), because it joins two accounts that may be in different cities. Every merge is logged with your name, the reason and what moved.',
    ],
    capturas: [
      capUnion(
        'revisar',
        'en',
        'The Merge two accounts of the same person form with a driver account ID and a customer account ID typed in and the Review button.',
        'Type both account IDs and tap “Review.”',
      ),
      capUnion(
        'frenos',
        'en',
        'The review of two accounts that can’t be merged, listing what blocks it: the phone isn’t the same.',
        'If something blocks the merge, the panel says it in plain words.',
      ),
    ],
    pasos: [
      'Confirm with the person, on their phone, that both accounts are theirs.',
      'In Customers, scroll down to “Merge two accounts of the same person.”',
      'Type the driver account ID and the customer account ID, and tap “Review.”',
      'If it says they can be merged, read what moves, write the reason, check the confirmation box and tap “Merge both accounts.”',
      'Tell the person that from now on they sign in to both apps with their driver account email.',
    ],
    nota: 'If they can’t be merged because of a balance or amount due on the customer account, settle it first from Money. Money never moves between accounts when merging.',
  },
};

/** Las secciones de la ayuda, en el orden del menú lateral. */
function secciones(idioma: IdiomaAyuda): SeccionAyuda[] {
  const g = porId(idioma === 'es' ? es : en);
  const de = <T>(x: Record<IdiomaAyuda, T>) => (idioma === 'es' ? x.es : x.en);
  const tomar = (ids: string[]) =>
    ids.map((id) => {
      const guia = g.get(id);
      if (!guia) throw new Error(`ayuda interna: falta la guía ${id}`);
      return guia;
    });
  const esp = idioma === 'es';
  return [
    {
      id: 'start',
      titulo: esp ? 'Empieza aquí' : 'Start here',
      guias: [de(inicio), de(campanaYNumeros)],
    },
    {
      id: 'monitoring',
      titulo: esp ? 'Monitoreo' : 'Monitoring',
      guias: [
        ...tomar(['search-orders-rides-people', 'monitor-live-orders-rides']),
        // C-PANICO-PREGUNTA: qué hacer con un pánico, paso a paso (superadmin y Gerente de Zona).
        de(panicoCasoAyuda),
        de(semaforo),
        ...tomar(['read-order-ride-file']),
        de(rastroActividad),
        // C-PAGINA-ESTADO: lo que ve el público en divoox.com/status.
        de(estadoPublico),
      ],
    },
    {
      id: 'support',
      titulo: esp ? 'Soporte' : 'Support',
      guias: [
        de(camilaBuzon),
        // C-CAMILA-PROBLEMAS: los problemas repetidos y las soluciones que aprueba el equipo.
        de(camilaProblemas),
        // C-CAMILA-AUDITOR: si lo que se contestó sirvió.
        de(camilaAuditorAyuda),
        de(mensajesCuenta),
        // C-GASTOS-ENVIOS: cuánto cuestan los envíos.
        de(gastosEnvios),
        // C-GASTOS-CONECTADOS: lo que se debe a cada proveedor.
        de(gastosProveedores),
        de(verificacionesEnVivo),
        de(recordatoriosRegistro),
        // C-WHATSAPP-FALTA: el aviso por WhatsApp de lo que le falta al conductor.
        de(whatsappFalta),
        // C-CODIGO-LLEGA: celular sin verificar, el enlace y el envío a todos.
        de(verificarCelularEquipo),
        // C-TICKET-CUENTA: leer un ticket de un vistazo y «Mejorar redacción».
        de(soporteTickets),
        // C-CASOS-SOPORTE: los casos de las gerencias, con su número, sus dos capas y lo aprendido.
        de(casosSoporteAyuda),
        ...tomar(['link-support-ticket', 'flagged-content', 'resolve-expired-card-authorization']),
        de(dobleFirma),
        de(cambiarCiudad),
        de(fotoPerfil),
        de(perfilTienda),
        // C-REGISTRO-TODO-EL-PAIS: la lista de espera por ciudad y «Poner su ciudad».
        de(esperaCiudad),
        de(corregirCorreo),
        // C-CORREGIR-NOMBRE: «Corregir nombre» en la ficha de verificación.
        de(corregirNombreAyuda),
        de(unirCuentas),
        de(plazoPapeles),
        de(papelesDelPais),
        de(verificacionUnica),
        // C-ROBOT-IDENTIDAD: el robot que aprueba lo que está todo en verde.
        de(robotIdentidad),
        // C-VERIFICACIONES-FLOTA: la franja de flota de Verificaciones y la tuerca de la cabecera.
        de(flotaVerificaciones),
        de(embudoTiempos),
        de(fichaConductor),
        // C-ALTA-EQUIPO: el equipo registra al conductor desde el panel (prueba piloto).
        de(registrarConductor),
        // C-FLEX-ALTA-POR-EQUIPO: crear la cuenta Flex de una empresa y entregársela a su dueño.
        de(flexEmpresas),
        // C-POSTULACION-GERENTE: las postulaciones de Gerente de Zona.
        de(postulacionesGerente),
        // C-EN-VIVO-ZONA y C-PILOTO-TABLERO: el tablero en vivo y la prueba piloto.
        de(enVivo),
        // C-OPERACION-CIUDAD: la flota de una ciudad ahora y quién no recibe avisos.
        de(operacionCiudad),
        // C-CIUDADES-MUNICIPIOS: el catálogo de ciudades y la penetración por municipio.
        de(ciudadesMunicipios),
        // C-CUENTAS-TRABADAS: quién puede trabajar y no trabaja, con el motivo y su arreglo.
        de(cuentasTrabadas),
      ],
    },
    {
      id: 'money',
      titulo: esp ? 'Dinero' : 'Money',
      guias: [
        de(regalosDivoox),
        // C-CUPON-COMIDA: el generador de cupones de comida.
        de(cuponComida),
        // C-PROMOCIONES-PANEL: el fin del regalo de bienvenida, la promo y los clientes de conductores.
        de(promocionesDivoox),
        de(aguinaldoDivoox),
        de(saldoConductores),
        // C-CREDITO-SOLO-GRAVES: por qué un conductor tiene el crédito apagado.
        de(creditoApagado),
        // C-REGALO-ARRANQUE-LOTE y C-CIUDAD-NACE-CON-REGALOS.
        de(regaloArranqueLote),
        de(saldoClientes),
        de(saldoCargaMasiva),
        de(saldoRegalosAuto),
        // C-REGALOS-TOPE-ZONA: quién enciende los regalos de una zona y cuánto pueden gastar.
        de(topeRegalos),
        de(saldoRestaurantes),
        de(quienPagaViajes),
        // C-ESPERA-PUNTOS: los puntos de espera de un cliente, en su ficha.
        de(esperaPuntosAyuda),
        de(promoEsperaPuntosAyuda),
        // Lugares propios de tu ciudad (Viajes · Emergencias y tarifas).
        de(lugaresCiudad),
        // C-TABULADOR-SECTORES: el tabulador por sectores de una ciudad (Configuración).
        de(tabuladorSectores),
        // C-TARIFA-MADRUGADA y C-TABULADOR-NUCLEO: la hoja tal cual, la ciudad y la madrugada (Viajes).
        de(cobroCiudad),
        // Medir lugares en la calle con Driver (C-ESTOY-AQUI).
        de(medirLugares),
        de(comidaQuienPaga),
        de(primerRestauranteVe),
        de(abrirPeru),
        de(agentesDivoox),
        de(referidosEquipos),
        de(lineasTaxi),
        de(tasaBolivar),
      ],
    },
    {
      id: 'settings',
      titulo: esp ? 'Configuración y equipo' : 'Settings and team',
      guias: [
        // C-MENU-POR-USO: cómo está ordenado el menú y dónde quedó cada cosa.
        de(menuPorUso),
        // C-COMISIONES-POR-CIUDAD: el porcentaje de Divoox en cada ciudad y el general de cada país.
        de(comisionesCiudad),
        // C-DIVOOX-ONE: encenderlo por ciudad, el gasto del día contra el tope y la medición.
        de(divooxOneAyuda),
        // C-MEDIDOR-BASES: la capacidad de cada base (Resumen) y los topes del medidor (Configuración).
        de(medidorBasesAyuda),
        ...tomar(['time-zone-clock', 'add-team-members-permissions']),
        de(banners),
        de(cuentasPrueba),
        de(zonaMunicipio),
        // C-ZONA-IDIOMA: el idioma de cada ciudad, qué cambia y qué no.
        de(idiomaZonaAyuda),
        // C-ZONA-HORA-ESTADO: la hora y la cobertura de una ciudad, y cómo corregirlas.
        de(horaZonaAyuda),
        // C-CARRO-EEUU: la compuerta de Carro en Estados Unidos, abrir una ciudad y su tarifa.
        de(carroEeuuAyuda),
        de(celularAlRegistrarse),
        // C-AVISO-ACTUALIZAR: la última versión en la tienda y el aviso de actualizar.
        de(versionesApps),
        // C-ANUNCIOS-CON-TOPE: el interruptor, los topes y el alcance de los anuncios emergentes.
        de(anunciosInternosAyuda),
        // C-COPIA-A-SU-HORA: la copia diaria de la base, a su hora, con su interruptor.
        de(copiaBaseAyuda),
        // C-TURNO-REPARTO: el orden del reparto (viajes y comida), por turnos o por llegada.
        de(repartoTurnosAyuda),
        // C-OFERTA-SEGUNDOS-PANEL: los segundos para aceptar un viaje o envío.
        de(ofertaSegundosAyuda),
        // C-RADIO-OFERTA-PRECIO: hasta qué distancia de la recogida se ofrece un viaje.
        de(ofertaRadioAyuda),
        // C-AMBULANCIA: encender la zona, revisar los papeles y leer las solicitudes.
        de(ambulanciaAyuda),
        // C-CAMIONES-CLASIFICADOS: encender Camiones por ciudad, sus interruptores y los acuerdos.
        de(camionesAyuda),
        // C-PRUEBA-TIMBRE: probar que el timbre de las ofertas suena en una ciudad.
        de(pruebaTimbreAyuda),
        // C-AGENTE-OFERTA: avisar a los conductores desconectados cuando hay viajes sin conductor.
        de(agenteOfertaAyuda),
        // C-PREGUNTA-CORTA: la pregunta corta de las apps, por app y por ciudad.
        de(preguntaCortaAyuda),
        // C-AVISOS-GENERALES: escribir, programar y mandar avisos a los conductores.
        de(avisosConductores),
        // C-CONTRATO-FIRMA: los contratos de Gerente de Zona que se firman en línea.
        de(contratosZona),
        // C-PALANCAS-GERENTE: qué ve cada gerente en su panel, con un interruptor por permiso.
        de(permisosGerentes),
        // C-BIENVENIDA-GRUPO-ZONA: el grupo de WhatsApp de cada zona y la bienvenida al registrarse.
        de(grupoZonaAyuda),
        // C-METODOS-PAGO-POR-ZONA: qué formas de pago ofrece un viaje en cada ciudad.
        de(metodosPagoZonaAyuda),
      ],
    },
  ];
}

export const AYUDA_INTERNA: Record<IdiomaAyuda, SeccionAyuda[]> = {
  es: secciones('es'),
  en: secciones('en'),
};

/** Todos los archivos de captura que usa la ayuda (para la ruta y para el guion que los sube). */
export const CAPTURAS_AYUDA: ReadonlySet<string> = new Set(
  [...AYUDA_INTERNA.es, ...AYUDA_INTERNA.en].flatMap((s) =>
    s.guias.flatMap((g) => (g.capturas ?? []).map((c) => c.archivo)),
  ),
);
