import { guiaPorRuta, respuestaDeGuia } from './buscadorDocs';
import { normalizar } from './conocimiento';
import type { IdiomaCamila } from './identidad';

/**
 * C-CAMILA-FRECUENTES (10 dic 2026, Richard: «analizar todas las conversaciones y mejorar las
 * respuestas») — todos los países. Lo que la gente pregunta una y otra vez se contesta desde el código,
 * sin proveedor de IA: sirve cuando la IA no está (sin saldo, caída, tope) y cuando la persona no dio
 * su permiso (no sale nada suyo a ningún proveedor). Solo hechos que están en la app y en el código;
 * lo que no se sabe (prendas, accesorios con la marca) se dice que lo confirma el equipo.
 * Los ejemplos de las pruebas son inventados: aquí no va ningún texto real de nadie.
 */
export type Tema = 'identificacion' | 'trabajar' | 'sin_carreras' | 'seguro' | 'pedir_viaje';

export type QuienPregunta = {
  papel?: 'pasajero' | 'conductor' | 'otro' | 'visitante';
  pais?: string | null;
};

const PRENDAS =
  /\b(bolsos?|morral(es)?|mochilas?|sudaderas?|franelas?|camisetas?|chalecos?|chaquetas?|uniformes?|gorras?|carnet|credencial(es)?|calcomanias?|distintivos?|cascos?(?! (urbano|central|historico))|backpacks?|vests?|uniforms?|helmets?|badges?)\b/;
const NOS_IDENTIFIQUE =
  /\b(que|q|algo para que) (nos|me) identifi\w+|\bidentificacion(es)? (para|de) (el |los |mi |un )?(vehiculos?|motos?|carros?|conductor(es)?)\b/;

/** Una prenda se pregunta como cosa de la marca (o suelta); «perdí mi casco» es otra cosa. */
const DE_LA_MARCA =
  /\b(tienen|tienes|entregan|dan|venden|regalan|hay|ustedes|divoox|identifi\w*|do you)\b/;
const esDeLaMarca = (t: string) => t.split(' ').length <= 4 || DE_LA_MARCA.test(t);

const QUIERE_TRABAJAR =
  /\b(quiero|quisiera|deseo|me interesa|como (hago|se hace|puedo|me)|colp hago)\b.{0,40}\b(trabajar|trabajo|ser (conductor|chofer|motorizado|repartidor|mototaxista|taxista|delivery)|registrarme como|unirme|me uno|recibir (pedidos|carreras|viajes))\b|\b(como me uno|flota (de )?delivery|como (asi )?(como )?repartidor|de que (es|se trata) el trabajo|want to (drive|work)|become a (driver|courier))\b/;

const SIN_CARRERAS =
  /\bno (me |nos )?(llega|llegan|entra|entran|cae|caen|sale|salen|suena|han llegado|ha llegado)\w*\b.{0,30}\b(pedidos?|carreras?|carreritas?|viajes?|solicitud(es)?|servicios?|notificacion(es)?|ofertas?|nada)\b|\b(pedidos?|carreras?|carreritas?|solicitud(es)?|notificacion(es)?)\b.{0,25}\bno (me )?(llega|llegan|suena|suenan)\b|\b(no suena nada|no (me )?llegan (pedidos|carreras|viajes)|no (trips|rides|offers))\b/;

const SEGURO =
  /\b(rcv|poliza|seguro)\b.{0,50}\b(pasajeros?|acompanantes?|dos|2|aparte|mismo|otro)\b|\b(pasajeros?|dos|2)\b.{0,30}\b(rcv|poliza|seguro)\b/;

const PEDIR_VIAJE =
  /\b(como (hago para )?(pido|pedir|solicito|solicitar|uso)\b.{0,30}\b(taxi|moto|carro|viaje|carrera)|no se como (usarl[oa]|pedir))\b/;

/** El tema del mensaje, por palabras. Null = no es uno de los frecuentes. */
export function temaFrecuente(texto: string, quien: QuienPregunta = {}): Tema | null {
  const t = normalizar(texto);
  const sinCirculacion = t.replace(/carnet de circulacion/g, ' ');
  if ((PRENDAS.test(sinCirculacion) && esDeLaMarca(t)) || NOS_IDENTIFIQUE.test(t))
    return 'identificacion';
  if (SIN_CARRERAS.test(t) && quien.papel !== 'pasajero') return 'sin_carreras';
  if (SEGURO.test(t) && quien.pais === 'VE') return 'seguro';
  if (PEDIR_VIAJE.test(t)) return 'pedir_viaje';
  if (QUIERE_TRABAJAR.test(t)) return 'trabajar';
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

const DRIVER = 'https://play.google.com/store/apps/details?id=com.windoce.tumbite.driver';

const RESPUESTAS: Record<Exclude<Tema, 'pedir_viaje'>, { es: string; en: string }> = {
  identificacion: {
    es: 'Sobre bolsos, ropa, cascos o distintivos con la marca de Divoox, eso lo confirma el equipo: ya les pasé tu pregunta.\n\nHoy lo que te identifica ante el pasajero está en la app: él ve tu nombre, tu vehículo y tu placa.\n\nSi vas en moto, la app te pide casco para el pasajero.',
    en: 'About bags, clothing, helmets or badges with the Divoox brand, the team has to confirm that: I passed them your question.\n\nToday what identifies you to the rider is in the app: they see your name, your vehicle and your plate.\n\nIf you ride a motorcycle, the app asks for a helmet for your passenger.',
  },
  trabajar: {
    es: `Como conductor o repartidor llevas pasajeros en moto o en carro, o entregas comida y envíos, con tu propio vehículo y sin horario fijo.\n\nPara empezar:\n1. Descarga Divoox Driver: ${DRIVER}\n2. Crea tu cuenta.\n3. En «Empieza a repartir», manda tu documento, tu foto y los datos de tu vehículo.\n4. Cuando el equipo te apruebe, desliza para conectarte.`,
    en: `As a driver or courier you carry riders by motorcycle or car, or deliver food and packages, with your own vehicle and no fixed schedule.\n\nTo get started:\n1. Download Divoox Driver: ${DRIVER}\n2. Create your account.\n3. Under “Start driving,” send your document, your photo and your vehicle details.\n4. Once the team approves you, slide to go online.`,
  },
  sin_carreras: {
    es: 'Revisa esto en tu celular:\n1. Actualiza Divoox Driver en Google Play.\n2. Desliza para conectarte.\n3. Permite la ubicación «Todo el tiempo» y las notificaciones con sonido.\n4. Mira que tengas saldo para comisiones.\n5. Mira que tu cuenta esté activada para ese servicio.\n\nSi todo está bien, depende de que haya clientes pidiendo cerca de ti.',
    en: 'Check this on your phone:\n1. Update Divoox Driver on Google Play.\n2. Slide to go online.\n3. Allow location “All the time” and notifications with sound.\n4. Make sure you have balance for fees.\n5. Make sure your account is activated for that service.\n\nIf all of that is fine, it depends on riders requesting near you.',
  },
  seguro: {
    es: 'En Venezuela es la misma póliza RCV: sirve para el seguro de tu vehículo y para el que cubre al pasajero.\n\nLa subes desde «Tus papeles», en Divoox Driver.',
    en: 'In Venezuela it is the same RCV policy: it counts both as your vehicle insurance and as rider coverage.\n\nYou upload it under “Your documents” in Divoox Driver.',
  },
};

/** Cómo pedir ya está en su guía de Docs, con su enlace. */
export const respuestaFrecuente = (tema: Tema, idioma: IdiomaCamila) => {
  if (tema === 'pedir_viaje') {
    const guia = guiaPorRuta('ordering/ride-moto', idioma);
    return guia ? respuestaDeGuia(guia, idioma) : '';
  }
  // eslint-disable-next-line security/detect-object-injection -- «tema» es de la lista cerrada Tema
  const r = RESPUESTAS[tema];
  return idioma === 'en' ? r.en : r.es;
};

/** El tema que además queda en la bandeja para que el equipo conteste. */
export const PIDE_RESPUESTA_DEL_EQUIPO = new Set<Tema>(['identificacion']);

/**
 * C-CAMILA-AUTOMATICOS: la respuesta automática de otro negocio («Gracias por comunicarte con…») o un
 * código de otra app no son una pregunta: se guardan y no se contestan (ni abren caso).
 */
const AUTOMATICO =
  /\b(gracias por comunicarte con|te has comunicado con|gracias por (tu|su) mensaje\b.{0,60}\b(no (podemos|puedo|podre)|lo antes posible)|este es un (msj|mensaje) automatico|es tu codigo de (instagram|facebook|whatsapp|tiktok)|thank you for contacting)\b/;
export const esRespuestaAutomatica = (texto: string) => AUTOMATICO.test(normalizar(texto));

/** Solo caritas o pulgares: no hay nada que contestar. */
export const soloEmojis = (texto: string) =>
  /\p{Extended_Pictographic}/u.test(texto) && !/[\p{L}\p{N}?¿]/u.test(texto);
