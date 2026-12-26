import type { Idioma, PasoCamion } from '@tumbite/compartido';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela, visible desde cualquier país.
 * Los textos de Camiones en la app del cliente, en español y en inglés. Sin «acepto», sin casillas y
 * sin pasos de más: la persona entra, publica su carga y escoge.
 */
const ES = {
  titulo: 'Camiones',
  volver: 'Volver',
  cargando: 'Cargando…',
  reintentar: 'Volver a intentar',
  noSeCerro: 'No pudimos cerrar tu carga. Revisa tu conexión y vuelve a tocar.',
  sinRed: 'No pudimos cargar esto. Revisa tu conexión y vuelve a intentar.',
  // Ciudad
  enQueCiudad: '¿En qué ciudad necesitas el camión?',
  enQueCiudadSub:
    'Elige la ciudad donde se recoge la carga. Puedes contratar desde cualquier país.',
  ciudad: 'Ciudad',
  cambiarCiudad: 'Cambiar de ciudad',
  sinCiudades: 'Todavía no hay camiones publicados. Te avisamos apenas abramos en tu ciudad.',
  // Portada de Camiones
  publicaTitulo: 'Publica tu carga una sola vez',
  publicaSub: (ciudad: string) =>
    `Les avisamos a todos los camiones de ${ciudad}. Te contestan con su precio y tú escoges.`,
  publicar: 'Publicar mi carga',
  tusCargas: 'Tus cargas',
  respuestas: (n: number) =>
    n === 0 ? 'Esperando precios' : n === 1 ? '1 precio recibido' : `${n} precios recibidos`,
  mensajesNuevos: (n: number) => (n === 1 ? '1 mensaje nuevo' : `${n} mensajes nuevos`),
  camionesDe: (ciudad: string) => `Camiones de ${ciudad}`,
  sinCamiones: 'Todavía no hay camiones publicados en esta ciudad. Publica tu carga y te avisamos.',
  conectado: 'Conectado',
  desconectado: 'Desconectado',
  viajes: (n: number) => (n === 1 ? '1 flete' : `${n} fletes`),
  nuevoEnDivoox: 'Nuevo en Divoox',
  // Ficha del camión
  avisarle: (nombre: string) => `Avisarle a ${nombre} que lo necesito`,
  avisarleSub:
    'Le llega tu carga al momento, aunque esté desconectado. Te contesta con su precio por aquí.',
  // Publicar
  publicarTitulo: 'Publica tu carga',
  paraCamion: (nombre: string) => `Este aviso le llega solo a ${nombre}.`,
  paraTodos: (ciudad: string) => `Este aviso les llega a todos los camiones de ${ciudad}.`,
  queLlevas: '¿Qué vas a llevar?',
  queLlevasEjemplo: 'Una nevera, un juego de sala y diez cajas',
  recoger: '¿Dónde se recoge?',
  entregar: '¿Dónde se entrega?',
  dia: '¿Qué día?',
  hoy: 'Hoy',
  manana: 'Mañana',
  faltaQue: 'Cuéntanos qué vas a llevar.',
  faltaRecoger: 'Escribe dónde se recoge la carga.',
  faltaEntregar: 'Escribe dónde se entrega la carga.',
  faltaDia: 'Elige el día del viaje: hoy o más adelante.',
  enviarATodos: 'Publicar y avisar a los camiones',
  enviarAUno: (nombre: string) => `Avisarle a ${nombre}`,
  precioEntreUstedes:
    'El precio lo acuerdan tú y el conductor por el chat. Le pagas directo a él cuando entregue.',
  // Carga y respuestas
  tuCarga: 'Tu carga',
  avisados: (n: number) =>
    n === 1 ? 'Le avisamos a 1 camión.' : `Les avisamos a ${n} camiones de la ciudad.`,
  esperando: 'Cuando un conductor conteste, verás aquí su precio.',
  avisadoA: (nombre: string) => `Le avisamos a ${nombre}. Cuando conteste, verás aquí su precio.`,
  preciosRecibidos: 'Precios que te contestaron',
  escribirle: (nombre: string) => `Escribirle a ${nombre}`,
  cerrada: 'Cerraste esta carga. Los camiones ya no la ven.',
  vencida: 'Esta carga ya pasó su fecha. Publica otra cuando quieras.',
  contratada: 'Ya contrataste un camión para esta carga.',
  cerrarCarga: 'Cerrar esta carga',
  cerrarCargaSeguro: '¿Cerrar esta carga? Los camiones dejarán de verla.',
  siCerrar: 'Sí, cerrar',
  no: 'No',
  referencia: (desde: string, hasta: string) =>
    `Viajes parecidos se han acordado entre ${desde} y ${hasta}.`,
  // Chat
  chatCon: (nombre: string) => `Chat con ${nombre}`,
  escribe: 'Escribe un mensaje…',
  enviar: 'Enviar',
  sinMensajes: 'Escríbele aquí para acordar los detalles.',
  // Acuerdo
  acuerdoTitulo: 'Acuerdo',
  acuerdoDe: (nombre: string) => `${nombre} te envió este acuerdo`,
  precio: 'Precio',
  adelanto: 'Adelanto que acordaron',
  aceptar: (monto: string) => `Aceptar precio de ${monto}`,
  pedirCambio: 'Pedirle un cambio',
  queCambiar: '¿Qué quieres cambiar?',
  queCambiarEjemplo: 'Prefiero salir más temprano',
  enviarCambio: (nombre: string) => `Enviar el cambio a ${nombre}`,
  cambioPedido: (nombre: string) => `Le pediste un cambio a ${nombre}. Te enviará otro acuerdo.`,
  acordado: 'Precio acordado',
  verFlete: 'Ver mi flete',
  // Tarjeta viva
  fleteCon: (nombre: string) => `Tu flete con ${nombre}`,
  pasos: {
    contratado: 'Contratado',
    recogida: 'Carga recogida',
    en_viaje: 'En viaje',
    entregado: 'Entregado',
    pagado: 'Pagado',
  } satisfies Record<PasoCamion, string>,
  faltan: (dias: number) =>
    dias <= 0 ? 'El viaje es hoy' : dias === 1 ? 'Falta 1 día' : `Faltan ${dias} días`,
  pagaA: (nombre: string) => `Págale a ${nombre}`,
  pagaSub: 'El pago es directo entre ustedes, por pago móvil.',
  banco: 'Banco',
  titular: 'Titular',
  pagoMovil: 'Pago móvil',
  yaPague: (nombre: string) => `Ya le pagué a ${nombre}`,
  esperandoConfirme: (nombre: string) => `Esperando que ${nombre} confirme que recibió tu pago.`,
  sinPagoMovil: (nombre: string) => `Pídele a ${nombre} por el chat a dónde pagarle.`,
  califica: (nombre: string) => `¿Cómo te fue con ${nombre}?`,
  estrellas: (n: number) => (n === 1 ? '1 estrella' : `${n} estrellas`),
  comentario: 'Cuéntanos más (opcional)',
  calificar: (nombre: string) => `Calificar a ${nombre}`,
  gracias: 'Gracias. Tu flete quedó registrado.',
  cancelarFlete: 'Cancelar este flete',
  cancelarSeguro: (nombre: string) => `¿Cancelar tu flete con ${nombre}?`,
  siCancelar: 'Sí, cancelar',
  abrirChat: (nombre: string) => `Chat con ${nombre}`,
  fotoRecogida: 'Foto de la carga al recogerla',
};

const EN: typeof ES = {
  titulo: 'Trucks',
  volver: 'Back',
  cargando: 'Loading…',
  reintentar: 'Try again',
  noSeCerro: 'We could not close your load. Check your connection and tap again.',
  sinRed: 'We couldn’t load this. Check your connection and try again.',
  enQueCiudad: 'Which city do you need the truck in?',
  enQueCiudadSub: 'Choose the city where the load is picked up. You can hire from any country.',
  ciudad: 'City',
  cambiarCiudad: 'Change city',
  sinCiudades: 'No trucks are listed yet. We’ll let you know as soon as we open in your city.',
  publicaTitulo: 'Post your load just once',
  publicaSub: (ciudad: string) =>
    `We notify every truck in ${ciudad}. They reply with their price and you choose.`,
  publicar: 'Post my load',
  tusCargas: 'Your loads',
  respuestas: (n: number) =>
    n === 0 ? 'Waiting for prices' : n === 1 ? '1 price received' : `${n} prices received`,
  mensajesNuevos: (n: number) => (n === 1 ? '1 new message' : `${n} new messages`),
  camionesDe: (ciudad: string) => `Trucks in ${ciudad}`,
  sinCamiones: 'No trucks are listed in this city yet. Post your load and we’ll notify you.',
  conectado: 'Online',
  desconectado: 'Offline',
  viajes: (n: number) => (n === 1 ? '1 haul' : `${n} hauls`),
  nuevoEnDivoox: 'New on Divoox',
  avisarle: (nombre: string) => `Tell ${nombre} I need this truck`,
  avisarleSub: 'They get your load right away, even when offline, and reply here with their price.',
  publicarTitulo: 'Post your load',
  paraCamion: (nombre: string) => `This request goes only to ${nombre}.`,
  paraTodos: (ciudad: string) => `This request goes to every truck in ${ciudad}.`,
  queLlevas: 'What are you hauling?',
  queLlevasEjemplo: 'A fridge, a living room set and ten boxes',
  recoger: 'Where is the pickup?',
  entregar: 'Where is the drop-off?',
  dia: 'Which day?',
  hoy: 'Today',
  manana: 'Tomorrow',
  faltaQue: 'Tell us what you are hauling.',
  faltaRecoger: 'Enter where the load is picked up.',
  faltaEntregar: 'Enter where the load is dropped off.',
  faltaDia: 'Choose the day of the haul: today or later.',
  enviarATodos: 'Post and notify the trucks',
  enviarAUno: (nombre: string) => `Notify ${nombre}`,
  precioEntreUstedes:
    'You and the driver agree on the price in the chat. You pay them directly on delivery.',
  tuCarga: 'Your load',
  avisados: (n: number) =>
    n === 1 ? 'We notified 1 truck.' : `We notified ${n} trucks in the city.`,
  esperando: 'When a driver replies, their price will show up here.',
  avisadoA: (nombre: string) =>
    `We notified ${nombre}. When they reply, their price will show up here.`,
  preciosRecibidos: 'Prices you received',
  escribirle: (nombre: string) => `Message ${nombre}`,
  cerrada: 'You closed this load. Trucks no longer see it.',
  vencida: 'This load is past its date. Post another one anytime.',
  contratada: 'You already booked a truck for this load.',
  cerrarCarga: 'Close this load',
  cerrarCargaSeguro: 'Close this load? Trucks will stop seeing it.',
  siCerrar: 'Yes, close it',
  no: 'No',
  referencia: (desde: string, hasta: string) =>
    `Similar hauls have been agreed between ${desde} and ${hasta}.`,
  chatCon: (nombre: string) => `Chat with ${nombre}`,
  escribe: 'Write a message…',
  enviar: 'Send',
  sinMensajes: 'Message them here to agree on the details.',
  acuerdoTitulo: 'Deal',
  acuerdoDe: (nombre: string) => `${nombre} sent you this deal`,
  precio: 'Price',
  adelanto: 'Advance you agreed on',
  aceptar: (monto: string) => `Accept the price of ${monto}`,
  pedirCambio: 'Ask for a change',
  queCambiar: 'What would you like to change?',
  queCambiarEjemplo: 'I’d rather leave earlier',
  enviarCambio: (nombre: string) => `Send the change to ${nombre}`,
  cambioPedido: (nombre: string) => `You asked ${nombre} for a change. They’ll send a new deal.`,
  acordado: 'Price agreed',
  verFlete: 'See my haul',
  fleteCon: (nombre: string) => `Your haul with ${nombre}`,
  pasos: {
    contratado: 'Booked',
    recogida: 'Load picked up',
    en_viaje: 'On the way',
    entregado: 'Delivered',
    pagado: 'Paid',
  },
  faltan: (dias: number) =>
    dias <= 0 ? 'The haul is today' : dias === 1 ? '1 day to go' : `${dias} days to go`,
  pagaA: (nombre: string) => `Pay ${nombre}`,
  pagaSub: 'You pay the driver directly, by Venezuelan mobile payment (pago móvil).',
  banco: 'Bank',
  titular: 'Account holder',
  pagoMovil: 'Pago móvil',
  yaPague: (nombre: string) => `I paid ${nombre}`,
  esperandoConfirme: (nombre: string) => `Waiting for ${nombre} to confirm they got your payment.`,
  sinPagoMovil: (nombre: string) => `Ask ${nombre} in the chat where to pay them.`,
  califica: (nombre: string) => `How did it go with ${nombre}?`,
  estrellas: (n: number) => (n === 1 ? '1 star' : `${n} stars`),
  comentario: 'Tell us more (optional)',
  calificar: (nombre: string) => `Rate ${nombre}`,
  gracias: 'Thank you. Your haul is on record.',
  cancelarFlete: 'Cancel this haul',
  cancelarSeguro: (nombre: string) => `Cancel your haul with ${nombre}?`,
  siCancelar: 'Yes, cancel',
  abrirChat: (nombre: string) => `Chat with ${nombre}`,
  fotoRecogida: 'Photo of the load at pickup',
};

export const textosCamiones = (idioma: Idioma) => (idioma === 'en' ? EN : ES);

/** El nombre de un paso del flete («Carga recogida», «En viaje»…). */
export const nombreDePaso = (idioma: Idioma, paso: PasoCamion): string =>
  new Map(Object.entries(textosCamiones(idioma).pasos)).get(paso) ?? '';

/** «2026-12-28» → «lunes 28 de diciembre» / «Monday, December 28». Sin zona: el día es el que es. */
export function diaLargo(dia: string, idioma: Idioma): string {
  const [a, m, d] = dia.split('-').map(Number);
  if (!a || !m || !d) return dia;
  return new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(a, m - 1, d)));
}

/** El día de hoy del teléfono, «AAAA-MM-DD» (para contar los días que faltan). */
export function hoyDelTelefono(ahora = new Date(), masDias = 0): string {
  const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + masDias);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}
