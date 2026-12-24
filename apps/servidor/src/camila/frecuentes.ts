import { enlaceDeGuia, guiaPorRuta, respuestaDeGuia } from './buscadorDocs';
import { hablaDeSuViaje } from './comprobarTexto';
import { normalizar } from './conocimiento';
import { type Celular, lineasInstalar } from './enlacesApps';
import type { IdiomaCamila } from './identidad';

/**
 * C-CAMILA-FRECUENTES (10 dic 2026, Richard: «analizar todas las conversaciones y mejorar las
 * respuestas») — todos los países. Lo que la gente pregunta una y otra vez se contesta desde el código,
 * sin proveedor de IA: sirve cuando la IA no está (sin saldo, caída, tope) y cuando la persona no dio
 * su permiso (no sale nada suyo a ningún proveedor). Solo hechos que están en la app y en el código;
 * las prendas y el código del viaje se contestan con lo que dicen la app y el centro de marca.
 * Los ejemplos de las pruebas son inventados: aquí no va ningún texto real de nadie.
 */
export type Tema =
  | 'identificacion'
  | 'trabajar'
  | 'sin_carreras'
  | 'seguro'
  | 'pedir_viaje'
  // C-CAMILA-TICKETS (11 dic 2026): quién quiere unirse y con qué app.
  | 'camion'
  | 'comercio'
  | 'usar_app'
  // C-CAMILA-COMPRUEBA (23 dic 2026): lo que se contestaba con un menú o con «lo confirma el equipo».
  | 'como_pago'
  | 'cuando_me_pagan'
  | 'donde_papeles'
  | 'codigo_viaje';

export type QuienPregunta = {
  papel?: 'pasajero' | 'conductor' | 'otro' | 'visitante';
  pais?: string | null;
};

const PRENDAS =
  /\b(bolsos?|morral(es)?|mochilas?|sudaderas?|franelas?|camisas?|camisetas?|chalecos?|chaquetas?|uniformes?|gorras?|carnet|credencial(es)?|calcomanias?|distintivos?|cascos?(?! (urbano|central|historico))|backpacks?|vests?|uniforms?|helmets?|badges?)\b/;
const NOS_IDENTIFIQUE =
  /\b(que|q|algo para que) (nos|me) identifi\w+|\bidentificacion(es)? (para|de) (el |los |mi |un )?(vehiculos?|motos?|carros?|conductor(es)?)\b/;

/** Una prenda se pregunta como cosa de la marca (o suelta); «perdí mi casco» es otra cosa. */
const DE_LA_MARCA =
  /\b(mand\w+ a hacer|tienen|tienes|entregan|dan|venden|regalan|hay|ustedes|divoox|identifi\w*|do you)\b/;
const esDeLaMarca = (t: string) => t.split(' ').length <= 4 || DE_LA_MARCA.test(t);

const QUIERE_TRABAJAR =
  /\b(quiero|quisiera|deseo|me interesa|como (hago|se hace|puedo|me|ago)|colp hago)\b.{0,40}\b(trabajar|trabajo|ser (conductor|chofer|motorizado|repartidor|mototaxista|taxista|delivery|moto ?delivery|moto ?taxi)|registrarme (como|para) (conductor|chofer|moto|mototaxi|moto taxi|repartidor|delivery)|agregarme (como|de) (conductor|chofer|repartidor)|unirme|me uno|recibir (pedidos|carreras|viajes))\b|\b(como me uno|flota (de )?delivery|como (asi )?(como )?repartidor|de que (es|se trata) el trabajo|afiliacion para mi (moto|carro)|afiliar mi (moto|carro)|quiero (trabajar|ser conductor)|want to (drive|work)|become a (driver|courier))\b|\btrabajar\b.{0,40}\b(como se hace|que (debo|tengo que) hacer)\b|\b(registr\w*|inscrib\w*|afili\w*)\b.{0,20}\b(como|para|de) (conductor|chofer|moto ?taxi\w*|mototaxi\w*|motorizado|repartidor|delivery|driver)\b/;

/** C-CAMILA-TICKETS: un camión o pick-up de carga, con ganas de trabajar (no quien pide una mudanza). */
const CAMION = /\b(camion(es)?|gandola|pick ?ups?|trucks?|camioneta de carga)\b/;
const CAMION_TRABAJA =
  /\b(trabaj\w*|registr\w*|afili\w*|unirme|me uno|mi camion|tengo (un )?camion|tengo (una )?pick ?up|ser (conductor|chofer)|drive|work|sign up)\b/;

const NEGOCIO =
  '(restaurantes?|restaurant|negocios?|comercios?|supermercados?|bodegas?|abastos?|panaderias?|farmacias?|licorerias?|charcuterias?|tiendas?|locales?|local|pizzerias?|areperas?|business|store|shop)';
/** C-CAMILA-TICKETS: el dueño de un comercio que quiere vender en Divoox (no quien pide en uno). */
const COMERCIO = new RegExp(
  `\\b(mi|mis|nuestro|nuestra|nuestros|my|our)\\s+${NEGOCIO}\\b|\\b(tengo|tenemos|soy (el |la )?(dueno|duena|propietari\\w*) de|i own|we own|i have)\\s+(un |una |el |la |a |an )?(pequen[oa] )?${NEGOCIO}\\b|\\b(afili\\w+|registr\\w+|inscrib\\w+|agregar|sumar|publicar|list)\\s+(mi |nuestro |nuestra |un |una |el |la |my |our )?${NEGOCIO}\\b|\\b(vender (en|por|con) (divoox|ustedes|la app)|become a merchant|divoox merchant)\\b`,
);

/** C-CAMILA-TICKETS: el cliente que pregunta cómo bajar la app o crear su cuenta. */
const USAR_APP =
  /\b(como|donde|link|enlace)\b.{0,25}\b(descargo|descargar|bajo|bajar|instalo|instalar|consigo)\b.{0,15}\b(app|aplicacion|divoox)\b|\bcomo (me registro|me inscribo|creo (mi|una) cuenta|entro a la (app|aplicacion|plicasion))\b|\b(how do i|how to) (download|install|sign up|create an account)\b/;

const PARA_TRABAJAR =
  /\b(trabajar|repartidor\w*|conductor\w*|chofer|motorizado|driver|motodriver|autodriver|courier)\b/;

const SIN_CARRERAS =
  /\bno (me |nos )?(llega|llegan|entra|entran|cae|caen|sale|salen|suena|han llegado|ha llegado)\w*\b.{0,30}\b(pedidos?|carreras?|carreritas?|viajes?|solicitud(es)?|servicios?|notificacion(es)?|ofertas?|nada)\b|\b(pedidos?|carreras?|carreritas?|solicitud(es)?|notificacion(es)?)\b.{0,25}\bno (me )?(llega|llegan|suena|suenan)\b|\b(no suena nada|no (me )?llegan (pedidos|carreras|viajes)|no (trips|rides|offers))\b/;

const SEGURO =
  /\b(rcv|poliza|seguro)\b.{0,50}\b(pasajeros?|acompanantes?|dos|2|aparte|mismo|otro)\b|\b(pasajeros?|dos|2)\b.{0,30}\b(rcv|poliza|seguro)\b/;

const PEDIR_VIAJE =
  /\b(como (hago para )?(pido|pedir|solicito|solicitar|uso)\b.{0,30}\b(taxi|moto|carro|viaje|carrera)|no se como (usarl[oa]|pedir))\b|\b(un servicio|taxi|moto|carro|viaje|carrera)\b.{0,40}\bcomo (puedo |hago para )?(pedirl\w*|solicitarl\w*)\b/;

/** El pasajero que pregunta a quién y cómo le paga (no el de comida ni el de una recarga). */
const COMO_PAGO =
  /\b(como|donde|a quien)\b.{0,12}\b(pago|pagar|se paga|cancelo)\b.{0,45}\b(carreras?|viajes?|conductor|chofer|servicio|moto|carro|taxi|aplicacion|app|divoox|agarre|llegue)\b|^(y )?(como|a quien) (le |se |lo )?(pago|paga|pagar)$|\bhow (do|can) i pay\b/;
const PAGO_DE_OTRA_COSA =
  /\b(comida|pedido|restaurante|recarg\w+|saldo|comision|deuda|food|order|no (me )?(deja|puedo|llego))\b/;
const CUANDO_ME_PAGAN =
  /\bcortes? de pagos?\b|\b(cuando|cada cuanto|que dia|como)\b.{0,12}\b(me |nos |les )?(pagan|depositan|cancelan)\b|\bcuanto pagan (semanal|quincenal|mensual)\w*\b|\b(when|how) (do|will) (i|we|you) (get|pay) (paid|drivers)\b/;
const DONDE_PAPELES =
  /\b(donde|como|por donde)\b.{0,20}\b(mand\w+|envi\w+|sub\w+|carg\w+|poner|pongo)\b.{0,25}\b(papeles|documentos|requisitos|licencia|cedula|carnet)\b|\bwhere\b.{0,20}\b(send|upload)\b.{0,20}\b(documents|papers|license)\b/;

/** El tema del mensaje, por palabras. Null = no es uno de los frecuentes. */
export function temaFrecuente(texto: string, quien: QuienPregunta = {}): Tema | null {
  const t = normalizar(texto);
  const sinCirculacion = t.replace(/carnet de circulacion/g, ' ');
  if ((PRENDAS.test(sinCirculacion) && esDeLaMarca(t)) || NOS_IDENTIFIQUE.test(t))
    return 'identificacion';
  if (hablaDeSuViaje(texto) === 'codigo') return 'codigo_viaje';
  // El conductor ya está en Divoox Driver: a él lo guían sus papeles, no este aviso.
  if (DONDE_PAPELES.test(t) && quien.papel === 'pasajero') return 'donde_papeles';
  // «¿Cuándo me depositan mi retiro?» es de su retiro: lo contesta su cuenta, no los cortes de pago.
  if (
    quien.pais === 'VE' &&
    quien.papel === 'conductor' &&
    CUANDO_ME_PAGAN.test(t) &&
    !/\bretir\w*\b/.test(t)
  )
    return 'cuando_me_pagan';
  if (
    quien.pais === 'VE' &&
    quien.papel === 'pasajero' &&
    COMO_PAGO.test(t) &&
    !PAGO_DE_OTRA_COSA.test(t)
  )
    return 'como_pago';
  if (SIN_CARRERAS.test(t) && quien.papel !== 'pasajero') return 'sin_carreras';
  if (SEGURO.test(t) && quien.pais === 'VE') return 'seguro';
  if (COMERCIO.test(t) && quien.papel !== 'conductor') return 'comercio';
  if (CAMION.test(t) && CAMION_TRABAJA.test(t)) return 'camion';
  if (PEDIR_VIAJE.test(t)) return 'pedir_viaje';
  // Consultas breves de incorporación. No basta con mencionar un vehículo.
  if (
    /^(hola |buenas )?(estoy interesad[oa] en trabajar con ustedes|para trabajar con (la empresa|ustedes)|quiero registrar mi (moto|carro)|como (ago|hago) (aqui )?para hacer carreras|quiero meterme a conduc?tor de divoox|yo tengo mi auto para trabajar en el con la aplicacion)$/.test(
      t,
    )
  )
    return 'trabajar';
  if (QUIERE_TRABAJAR.test(t)) return 'trabajar';
  // C-CAMILA-SOY: «cómo descargo la app para trabajar de repartidor» es Driver, no la de clientes.
  if (USAR_APP.test(t) && PARA_TRABAJAR.test(t)) return 'trabajar';
  if (USAR_APP.test(t) && quien.papel !== 'conductor') return 'usar_app';
  return null;
}

/** Una repregunta corta («¿y eso?», «¿cómo así?») no dice de qué habla: se lee con lo anterior. */
export const esRepregunta = (texto: string) => {
  const t = normalizar(texto);
  return t.split(' ').length <= 4 || /^(y|pero|como asi|entonces|and|but|so)\b/.test(t);
};

export function temaConContexto(
  texto: string,
  anterior: string | null,
  quien: QuienPregunta = {},
): Tema | null {
  const solo = temaFrecuente(texto, quien);
  if (solo || !anterior || !esRepregunta(texto)) return solo;
  return temaFrecuente(`${anterior} ${texto}`, quien);
}

type Fijas = Exclude<Tema, 'pedir_viaje' | 'trabajar' | 'camion' | 'comercio' | 'usar_app'>;
const RESPUESTAS: Record<Fijas, { es: string; en: string }> = {
  identificacion: {
    es: 'Para trabajar, la app no te pide uniforme, bolso ni calcomanía. El pasajero te reconoce por tu nombre, tu vehículo y tu placa.\n\nSi quieres la camisa oficial, el modelo es gratis y la imprenta la pagas tú:\n1. Entra a divoox.com/es/brand y baja hasta «Camisa oficial Divoox».\n2. Toca «Todo para la imprenta» y mándale ese archivo a quien te hace las camisas. Es negra, de manga larga.\n3. Pide una sola de muestra antes de hacer las demás.\n\nTu Gerente de Zona te dice si va a mandar a hacer camisas para el equipo.\n\nEl casco del pasajero la app no lo pide. Un consejo: si vas en moto, lleva uno para tu pasajero.',
    en: 'To work, the app doesn’t ask you for a uniform, a bag or a sticker. The rider recognizes you by your name, your vehicle and your plate.\n\nIf you want the official shirt, the design is free and you pay the print shop:\n1. Go to divoox.com/brand and scroll to “Official Divoox shirt.”\n2. Tap “Everything for the print shop” and send that file to whoever makes your shirts. It’s black, long sleeve.\n3. Ask for one sample before making the rest.\n\nYour Zone Manager can tell you whether shirts will be made for the team.\n\nThe app doesn’t ask for a rider helmet. A tip: if you ride a motorcycle, bring one for your rider.',
  },
  // Solo donde el pasajero le paga directo al conductor (Venezuela).
  como_pago: {
    es: 'Le pagas directo a tu conductor cuando llegas: en efectivo o por pago móvil, y sus datos de pago móvil te salen en la app cuando te lo asignan.\n\nEl precio lo ves antes de pedir. No tienes que recargar nada para pedir un viaje.',
    en: 'You pay your driver directly when you arrive: in cash or by mobile payment, and their mobile payment details show in the app once they’re assigned.\n\nYou see the price before you request. You don’t need to add any balance to request a ride.',
  },
  cuando_me_pagan: {
    es: 'No hay cortes de pago: el pasajero te paga directo a ti al terminar cada carrera, en efectivo o por pago móvil.\n\nDe tu saldo para trabajar solo sale la comisión de esa carrera.\n\nCuando el pasajero paga con un regalo o con su Saldo Divoox, esa parte te la abona Divoox: la ves en «Ganancias».',
    en: 'There are no pay periods: the rider pays you directly at the end of each trip, in cash or by mobile payment.\n\nOnly the fee for that trip comes out of your working balance.\n\nWhen the rider pays with a gift or with their Divoox balance, Divoox credits you that part: you see it under “Earnings.”',
  },
  donde_papeles: {
    es: 'Los papeles se mandan en la app Divoox Driver, no en la app Divoox de pedir viajes. Entra con tu misma cuenta y toca «Empieza a repartir»: ahí te pide cada foto, una por una, y te dice qué te falta.',
    en: 'You send your documents in the Divoox Driver app, not in the Divoox app for requesting rides. Sign in with the same account and tap “Start driving”: it asks for each photo one by one and tells you what is missing.',
  },
  codigo_viaje: {
    es: 'El viaje ya no necesita código: el conductor lo inicia sin pedirlo.\n\nSolo lleva código el viaje que se pide para otra persona o para un menor, y quien lo pidió lo ve en la pantalla del viaje.',
    en: 'Rides don’t need a code anymore: the driver starts the ride without asking for one.\n\nOnly a ride requested for someone else or for a minor has a code, and the person who requested it sees it on the ride screen.',
  },
  sin_carreras: {
    es: 'Revisa esto en tu celular:\n1. Actualiza Divoox Driver en Google Play.\n2. Desliza para conectarte.\n3. Permite la ubicación «Todo el tiempo» y las notificaciones con sonido.\n4. Mira que tengas saldo para comisiones.\n5. Mira que tu cuenta esté activada para ese servicio.\n\nSi todo está bien, depende de que haya clientes pidiendo cerca de ti.',
    en: 'Check this on your phone:\n1. Update Divoox Driver on Google Play.\n2. Slide to go online.\n3. Allow location “All the time” and notifications with sound.\n4. Make sure you have balance for fees.\n5. Make sure your account is activated for that service.\n\nIf all of that is fine, it depends on riders requesting near you.',
  },
  seguro: {
    es: 'Es un solo papel: tu seguro vigente. No hace falta otro aparte para el pasajero.\n\nLe tomas la foto desde «Tus papeles», en Divoox Driver.',
    en: 'It is a single document: your valid insurance. You don’t need a separate one for the rider.\n\nYou take its photo under “Your documents” in Divoox Driver.',
  },
};

/**
 * C-CAMILA-TICKETS (11 dic 2026, orden de Richard): cómo instalar, cómo registrarse y qué se pide,
 * con el enlace de SU app y de SU celular (C-CAMILA-ENLACES-APPS). Solo pasos que existen en la app.
 */
function unirse(
  tema: 'trabajar' | 'camion' | 'comercio' | 'usar_app',
  idioma: IdiomaCamila,
  celular: Celular,
) {
  const en = idioma === 'en';
  switch (tema) {
    case 'trabajar':
      return [
        en
          ? 'To work with Divoox as a Motodriver or Autodriver (motorcycle or car), or as a courier:'
          : 'Para trabajar con Divoox como Motodriver o Autodriver (en moto o en carro), o como repartidor:',
        `1. ${lineasInstalar('driver', celular, idioma)}`,
        en
          ? '2. Create your account with your email and your phone number. If you already have a Divoox customer account, sign in with the same details: you do not need another account.'
          : '2. Crea tu cuenta con tu correo y tu celular. Si ya tienes cuenta de Divoox como cliente, entra con los mismos datos: no hace falta otra cuenta.',
        en
          ? '3. Under “Start driving,” send what the app asks for: your ID, your driver’s license, a photo of your face, and your vehicle’s details and papers. The app tells you one by one what is missing.'
          : '3. En «Empieza a repartir», manda lo que te pide la app: tu documento de identidad, tu licencia, una foto de tu cara y los datos y papeles de tu vehículo. La app te dice uno por uno qué te falta.',
        en
          ? '4. Once the team approves you, slide to go online and receive trips.'
          : '4. Cuando el equipo te apruebe, desliza para conectarte y recibir carreras.',
        '',
        enlaceDeGuia('drivers/get-started', idioma),
      ].join('\n');
    case 'camion':
      return [
        en
          ? 'To work with your truck or cargo pickup (moving and freight):'
          : 'Para trabajar con tu camión o tu pick-up de carga (mudanzas y fletes):',
        `1. ${lineasInstalar('camion', celular, idioma)}`,
        en
          ? '2. Create your account with your email and your phone number. If you already have a Divoox account, sign in with the same details.'
          : '2. Crea tu cuenta con tu correo y tu celular. Si ya tienes cuenta de Divoox, entra con los mismos datos.',
        en
          ? '3. Register your truck: make, model, year, color and plate, and upload its papers and photos. If you open https://divoox.com/driver/camion, the moving truck is already selected.'
          : '3. Registra tu camión: marca, modelo, año, color y placa, y sube sus papeles y sus fotos. Si abres https://divoox.com/driver/camion, el camión de mudanza ya viene elegido.',
        en
          ? '4. Send it for review. We let you know in the app when it is approved.'
          : '4. Envíalo a revisión. Te avisamos en la app cuando esté aprobado.',
        '',
        // C-ANUNCIOS-CON-TOPE: la guía del aviso del camión salió de Docs (16 dic); el registro sigue.
        enlaceDeGuia('drivers/get-started', idioma),
      ].join('\n');
    case 'comercio':
      return [
        en
          ? 'To sell on Divoox with your restaurant, supermarket or store:'
          : 'Para vender en Divoox con tu restaurante, supermercado o comercio:',
        `1. ${lineasInstalar('merchant', celular, idioma)}`,
        // C-CARTA-FACIL (14 dic 2026): el alta es de tres datos y la carta se sube con foto, nombre y
        // precio, o con una foto de la carta impresa. Los nombres de botón son los de Divoox Merchant.
        en
          ? '2. Tap “Create a business account.” Then pick what you sell and type your business name and address: that is all you need to start.'
          : '2. Toca «Crear cuenta de comercio». Luego eliges qué vendes y escribes el nombre y la dirección de tu negocio: con eso ya empiezas.',
        en
          ? '3. Follow the steps on your screen: a photo, a name and a price for each item, then “Save and add another” (have a printed menu? Tap “Take a photo of the menu” and review the list); then your cover photo and your hours.'
          : '3. Sigue los pasos de la pantalla: foto, nombre y precio de cada producto, y «Guardar y agregar otro» (¿tienes tu carta impresa? Toca «Tomar foto de la carta» y revisa la lista); luego tu foto de portada y tu horario.',
        en
          ? '4. At the end, tap “Turn on my business.” If something is missing, the screen tells you what. If you leave halfway, tap “Continue step by step” on the home screen.'
          : '4. Al final toca «Encender mi negocio». Si falta algo, la pantalla te dice qué. Si sales a mitad de camino, toca «Seguir paso a paso» en el inicio.',
        '',
        enlaceDeGuia('restaurants/quick-menu-upload', idioma),
        '',
        en
          ? 'A person on our team will also contact you to help you get started.'
          : 'Además, una persona de nuestro equipo te contacta para acompañarte en el arranque.',
      ].join('\n');
    default:
      return [
        en
          ? 'To order with Divoox (motorcycle and car rides, food and deliveries):'
          : 'Para pedir con Divoox (moto, carro, comida y envíos):',
        `1. ${lineasInstalar('cliente', celular, idioma)}`,
        en
          ? '2. Tap “New here? Create your account,” fill in your details and confirm your phone with the code we send you by WhatsApp.'
          : '2. Toca «¿Eres nuevo? Crea tu cuenta», completa tus datos y confirma tu celular con el código que te llega por WhatsApp.',
        en
          ? '3. Enter your address and choose what you need.'
          : '3. Pon tu dirección y elige lo que necesitas.',
        '',
        enlaceDeGuia('account/create-account', idioma),
      ].join('\n');
  }
}

/** La guía de Docs que explica lo mismo con capturas. */
const GUIA_DEL_TEMA = new Map<Tema, string>([
  ['como_pago', 'ordering/ride-moto-pago'],
  ['donde_papeles', 'drivers/get-started'],
]);

/** Cómo pedir ya está en su guía de Docs, con su enlace. */
export const respuestaFrecuente = (
  tema: Tema,
  idioma: IdiomaCamila,
  celular: Celular = null,
  papel?: QuienPregunta['papel'],
) => {
  if (tema === 'pedir_viaje') {
    const guia = guiaPorRuta('ordering/ride-moto', idioma);
    return guia ? respuestaDeGuia(guia, idioma) : '';
  }
  if (tema === 'trabajar' || tema === 'camion' || tema === 'comercio' || tema === 'usar_app')
    return unirse(tema, idioma, celular);
  // eslint-disable-next-line security/detect-object-injection -- «tema» es de la lista cerrada Tema
  const r = RESPUESTAS[tema];
  const guia = GUIA_DEL_TEMA.get(tema);
  const texto = `${idioma === 'en' ? r.en : r.es}${guia ? `\n\n${enlaceDeGuia(guia, idioma)}` : ''}`;
  // Al pasajero no se le habla del equipo del conductor ni de su Gerente.
  return papel === 'pasajero'
    ? texto
        .split('\n\n')
        .filter((p) => !/Gerente de Zona|Zone Manager/.test(p))
        .join('\n\n')
    : texto;
};

/** Lo que se contesta SIEMPRE desde el código, también con IA (el modelo llegó a inventarlo). */
export const SIEMPRE_POR_CODIGO: ReadonlySet<Tema> = new Set<Tema>([
  'identificacion',
  'como_pago',
  'cuando_me_pagan',
  'donde_papeles',
  'codigo_viaje',
]);

/**
 * C-CAMILA-AUTOMATICOS: la respuesta automática de otro negocio («Gracias por comunicarte con…») o un
 * código de otra app no son una pregunta: se guardan y no se contestan (ni abren caso).
 */
const AUTOMATICO: RegExp[] = [
  /\b(gracias por comunicarte con|te has comunicado con|thank you for contacting)\b/,
  /\bgracias por (tu|su) mensaje\b.{0,60}\b(no podemos|no puedo|no podre|lo antes posible)\b/,
  /\beste es un (msj|mensaje) automatico\b/,
  /\b(estoy de vacaciones|fuera de la oficina|fuera de oficina|con acceso limitado|out of office|out of the office)\b/,
  /\bmi nombre es\b.{0,80}\ben (que|q) (te |le )?(puedo|podemos) (ayudar|servir)/,
  /\ben breve (estaremos|te) (atendiendo|atenderemos|responderemos)\b/,
  /\b(te respondere tan pronto como|con quien tengo el gusto|pronto seras atendido)\b/,
  /\ba la brevedad (posible )?te (estaremos|estare) respondiendo\b/,
  /^(hola )?somos\b.{1,60}\b(que|en que) (te|le) (gustaria|podemos|puedo)\b/,
  /\b(horario de atencion|horario de lunes|domingo de descanso|domingos de descanso)\b/,
];
/** Se declara a sí mismo: no hace falta mirar nada más. */
const SE_DECLARA_AUTOMATICO =
  /^(hola )?(este es un )?(mensaje|respuesta) automatic[oa]\b|\beste (mensaje )?es un mensaje( en)? automatico\b/;
const CODIGO_AJENO = /\bes tu codigo de (instagram|facebook|whatsapp|tiktok)\b/;
const AYUDARTE = '(te |le )?(puedo|podemos) (ayudar|servir|apoyar|atender)\\w*';
/** C-CAMILA-CONTESTADORES (23 dic 2026): los que se escapaban, de tiendas, oficinas y personas. */
const CONTESTADOR: RegExp[] = [
  new RegExp(
    `\\bgracias por (comunicar|contactar|escribir)\\w*\\b.{0,220}\\b((como|en que) ${AYUDARTE}|en (breves?|lo mas|un momento|unos minutos)|te (atender|responder)\\w*|hemos recibido (tu|su) mensaje|nuestr[oa]s? (menu|producto|productos|catalogo|horario|horarios|servicios))\\b`,
  ),
  /\bgracias por (tu|su) mensaje\b.{0,60}\b(en breves?|pronto te|te respondere|le respondere|le atender\w*|te atender\w*)\b/,
  /\b(en (este|estos|el) momentos?|por ahora|ahora mismo) no (puedo (responder|contestar|atender)\w*|podemos (responder|contestar|atender)\w*|podre|estoy disponible|estamos disponibles)\b.{0,60}\b(lo antes posible|a la brevedad|lo hare|lo haremos|deja (tu|su) mensaje|dejame (tu|su) mensaje)\b/,
  new RegExp(
    `^(hola )?bienvenid\\w*( [oa])? (a|al)\\b.{0,240}\\b(gracias por|nuestro (menu|horario|catalogo)|(como|en que) ${AYUDARTE}|realizar un pedido)\\b`,
  ),
  // Se presenta y pide el nombre para ayudar: así empieza un negocio, no quien nos pide ayuda.
  /\b(soy|mi nombre es|te saluda|le saluda)\b.{0,160}\b(indicame|me indicas|escribeme|dime)\b.{0,60}\b(tu|su) nombre\b.{0,80}\b(ayudar|servir|apoyar|atender)\w*\b/,
  /\b(te|le) saluda\b.{0,120}\b(en (este|estos|el) momentos?|por ahora) no (me encuentro|estoy|estamos) disponibles?\b/,
  /\bthanks? (you )?for (contacting|messaging|reaching out to)\b.{0,160}\b(how can we help|get back to you|we (will|ll) (reply|respond|answer|contact)|as soon as (possible|we can))\b/,
];
/**
 * Quien habla de LO SUYO es una persona, aunque empiece como un contestador («gracias por escribirme, no
 * me cargan el saldo»). Ante la duda se le contesta: callar a una persona es peor que contestarle a un
 * contestador.
 */
const HABLA_DE_LO_SUYO =
  /\b(ayudenme|ayudeme|ayudame|me (pueden|puede|puedes) ayudar|no me (?!encuentro)\w+|me sale|me dice|se me|todavia no|aun no|no (puedo|pude|logro) (entrar|abrir|recargar|pedir|conectar\w*|iniciar|ver|usar|retirar|registrar\w*)|me (cobr|descont|debit|quit)\w+|(una|la) captura|mi (cedula|licencia|foto|documento)|(mi|el|la) (saldo|cuenta|viaje|carrera|registro|recarga|promocion|app|aplicacion)|registrarme|inscribirme|afiliarme|soy (conductor|conductora|cliente|chofer|mototaxista)|divoox|my (account|ride|order|balance)|i (can t|cannot|need))\b/;
/** Una lista de precios (el catálogo que manda un negocio): tres precios o más en un mensaje. */
const CATALOGO = /\d\s?\$|\$\s?\d/g;
export const esRespuestaAutomatica = (texto: string) => {
  // NFKC: las letras «de adorno» de muchos negocios (𝗴𝗿𝗮𝗰𝗶𝗮𝘀) se leen como letras normales.
  const t = normalizar(texto.normalize('NFKC'));
  if (SE_DECLARA_AUTOMATICO.test(t) || CODIGO_AJENO.test(t)) return true;
  // «Me cobraron 3$ y eran 2$, ayer también 5$» es una queja de dinero, no un catálogo.
  if (HABLA_DE_LO_SUYO.test(t)) return false;
  return (
    AUTOMATICO.some((r) => r.test(t)) ||
    CONTESTADOR.some((r) => r.test(t)) ||
    (texto.match(CATALOGO)?.length ?? 0) >= 3
  );
};

/** Solo caritas o pulgares: no hay nada que contestar. */
export const soloEmojis = (texto: string) =>
  /\p{Extended_Pictographic}/u.test(texto) && !/[\p{L}\p{N}?¿]/u.test(texto);
