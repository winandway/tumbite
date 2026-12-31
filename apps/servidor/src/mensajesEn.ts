import { MENSAJES_EN_EQUIPO } from './mensajesEnEquipo';
import { MENSAJES_EN_LINEAS } from './mensajesEnLineas';
import { MENSAJES_EN_CLASIFICAR } from './mensajesEnClasificar';
import { MENSAJES_EN_FLEX_CHINA } from './mensajesEnFlexChina';
import { MENSAJES_EN_REGALOS } from './mensajesEnRegalos';
import { MENSAJES_EN_SALDO_CLIENTE } from './mensajesEnSaldoCliente';
import { MENSAJES_EN_AGENTES } from './mensajesEnAgentes';
import { MENSAJES_EN_RETIROS_PAGO_MOVIL } from './mensajesEnRetirosPagoMovil';
import { MENSAJES_EN_CREDITO } from './mensajesEnCredito';
import { MENSAJES_EN_RECIBO } from './mensajesEnRecibo';
import { MENSAJES_EN_VISITANTE } from './mensajesEnVisitante';
import { MENSAJES_EN_BANNERS } from './mensajesEnBanners';
import { MENSAJES_EN_PANICO } from './mensajesEnPanico';
import { MENSAJES_EN_FLEX_COMPRADOR } from './mensajesEnFlexComprador';
import { MENSAJES_EN_CONTRATOS } from './mensajesEnContratos';
import { MENSAJES_EN_CAMILA } from './mensajesEnCamila';
import { MENSAJES_EN_PAPELES } from './mensajesEnPapeles';
import { MENSAJES_EN_PAGO_COMIDA } from './mensajesEnPagoComida';
import { MENSAJES_EN_CELULAR } from './mensajesEnCelular';
import { MENSAJES_EN_AGUA } from './mensajesEnAgua';
import { MENSAJES_EN_CAMIONES, MENSAJES_EN_PATRONES_CAMIONES } from './mensajesEnCamiones';
import { MENSAJES_EN_COPIA_BASE, MENSAJES_EN_PATRONES_COPIA_BASE } from './mensajesEnCopiaBase';
import { MENSAJES_EN_PREGUNTA_CORTA } from './mensajesEnPreguntaCorta';
import {
  MENSAJES_EN_PATRONES_VIAJE_DIRECTO,
  MENSAJES_EN_VIAJE_DIRECTO,
} from './mensajesEnViajeDirecto';
import { MENSAJES_EN_VIAJE_SIN_PIN } from './mensajesEnViajeSinPin';
import {
  MENSAJES_EN_CUPON_GERENTE,
  MENSAJES_EN_PATRONES_CUPON_GERENTE,
} from './mensajesEnCuponGerente';
import { MENSAJES_EN_CASOS_SOPORTE } from './mensajesEnCasosSoporte';
import { TEXTOS_TIPO_COMERCIO_CERRADO } from '@tumbite/compartido';

/**
 * Los mensajes que el servidor le muestra a la persona, en inglés (el idioma principal de
 * Divoox). El código los escribe en español; al responder se pasan a inglés si la app o el
 * panel pidieron inglés (cabecera «x-idioma»). La prueba `mensajesEn.test.ts` falla si aparece un
 * mensaje nuevo sin su traducción. Candado C-INGLES-PRINCIPAL.
 */
export const MENSAJES_EN = new Map<string, string>([
  // C-SCOOTER-ES-MOTO
  [
    'El tipo solo se corrige a moto o a carro.',
    'The type can only be changed to motorcycle or car.',
  ],
  [
    'Está conectado con este vehículo. Para corregir el tipo, primero tiene que desconectarse.',
    'The driver is online with this vehicle. They need to go offline before you change the type.',
  ],
  [
    'No pudimos guardar tu documento. Intenta de nuevo.',
    'We couldn’t save your document. Please try again.',
  ],
  ['Otro verificador debe revisar tu cuenta.', 'Another reviewer must review your account.'],
  // C-AMBULANCIA (17 dic 2026): el directorio de ambulancias por zona.
  ['Entra a tu cuenta para enviar tu ubicación.', 'Sign in to send your location.'],
  [
    'Escribe tu celular para que el dueño te llame.',
    'Enter your phone number so the owner can call you.',
  ],
  ['Esa ambulancia ya no está disponible.', 'That ambulance is no longer available.'],
  ['Ambulancia no está disponible en esa zona.', 'Ambulance is not available in that zone.'],
  [
    'Esa ambulancia trabaja en otra zona. Elige una de tu zona.',
    'That ambulance works in another zone. Choose one in your zone.',
  ],
  [
    'Ya enviaste varias solicitudes. Llama directamente al dueño.',
    'You already sent several requests. Call the owner directly.',
  ],
  [
    'Escribe un celular válido para que te llamen.',
    'Enter a valid phone number so people can call you.',
  ],
  ['Ese vehículo no es una ambulancia.', 'That vehicle is not an ambulance.'],
  ['Elige la zona donde trabajas.', 'Choose the zone where you work.'],
  [
    'Una ambulancia no se usa para repartos ni viajes: los clientes te llaman directamente.',
    'An ambulance is not used for deliveries or rides: customers call you directly.',
  ],
  // C-ACTUALIZAR-OBLIGATORIO: Driver por debajo de la mínima no se conecta.
  [
    'Tu versión de Divoox Driver ya no sirve para conectarse. Actualízala desde Google Play y vuelve a conectarte. Tu cuenta y tu saldo se quedan igual.',
    'Your version of Divoox Driver can no longer go online. Update it from Google Play and go online again. Your account and balance stay the same.',
  ],
  // C-ACTUALIZAR-COMO-LOS-GRANDES: guardar una mínima pide confirmar a cuántos conectados toca.
  [
    'Hay conductores conectados con una versión más vieja que esa mínima. Revisa cuántos son y confirma para guardarla.',
    'Some online drivers are on a version older than that minimum. Check how many and confirm to save it.',
  ],
  [
    'Una mínima crítica deja sin ofertas nuevas a los conductores conectados con una versión más vieja. Revisa cuántos son y confirma para guardarla.',
    'A critical minimum stops new offers for online drivers on an older version. Check how many and confirm to save it.',
  ],
  [
    'Hay una mínima crítica puesta y con este cambio se quita. Confirma para guardarlo.',
    'A critical minimum is in effect and this change removes it. Confirm to save it.',
  ],
  [
    'Ese conductor tiene que actualizar Divoox Driver antes de recibir una ruta nueva. Pídele que la actualice o elige a otro.',
    'That driver has to update Divoox Driver before getting a new route. Ask them to update it or choose someone else.',
  ],
  [
    'La marca «Crítica» es solo para Divoox Driver, y pide una versión mínima.',
    'The “Critical” mark is only for Divoox Driver, and it needs a minimum version.',
  ],
  // C-VERSION-SOLA: una Divoox por debajo de la mínima no pide nada nuevo.
  [
    'Actualiza Divoox en Google Play para pedir tu viaje o tu pedido. Tu cuenta y tu saldo se quedan igual.',
    'Update Divoox on Google Play to request your ride or place your order. Your account and balance stay the same.',
  ],
  // C-VERSION-MINIMA-POR-PLATAFORMA: lo mismo en iPhone, con su tienda.
  [
    'Tu versión de Divoox Driver ya no sirve para conectarse. Actualízala desde la App Store o TestFlight y vuelve a conectarte. Tu cuenta y tu saldo se quedan igual.',
    'Your version of Divoox Driver can no longer go online. Update it from the App Store or TestFlight and go online again. Your account and balance stay the same.',
  ],
  // C-MERCHANT-SIN-DORMIDOS: un tipo de tienda con su servicio apagado en todas partes.
  [TEXTOS_TIPO_COMERCIO_CERRADO.es.error, TEXTOS_TIPO_COMERCIO_CERRADO.en.error],
  // C-LISTA-PRECIOS: subir la lista de precios.
  [
    'Solo puedes cambiar los precios de tu propia ciudad.',
    'You can only change the prices of your own city.',
  ],
  [
    'No pudimos leer la hoja ahora. Escribe los precios a mano en la tabla.',
    'We couldn’t read the sheet right now. Type the prices into the table by hand.',
  ],
  [
    'Una página pesa demasiado. Tómale la foto otra vez.',
    'One page is too large. Take the photo again.',
  ],
  ['La lista no trae ningún precio para aplicar.', 'The list has no prices to apply.'],
  [
    'Esta ciudad todavía no tiene la tarifa de este servicio. Créala primero.',
    'This city doesn’t have a rate for this service yet. Create it first.',
  ],
  [
    'Esos precios ya son los de hoy: no hay nada que cambiar.',
    'Those are already today’s prices: there’s nothing to change.',
  ],
  ['Tu permiso cubre los precios por recorrido.', 'Your access covers route prices only.'],
  [
    'Solo puedes deshacer tus propias listas de recorridos.',
    'You can only undo your own route lists.',
  ],
  ['Archivo no encontrado.', 'File not found.'],
  ['Intenta de nuevo en unos minutos.', 'Try again in a few minutes.'],
  ['Archivo no disponible.', 'File unavailable.'],
  ['Formato no compatible.', 'Unsupported file format.'],
  ['La programación de aumentos está desactivada.', 'Scheduling fare increases is disabled.'],
  ['Se requiere acceso nacional.', 'National access is required.'],
  ['No tienes zonas activas.', 'You have no active zones.'],
  [
    'Hora local inexistente. Elige otra hora.',
    'That local time does not exist. Choose another time.',
  ],
  ['Revisa el alcance de la tarifa.', 'Check which areas the fare covers.'],
  [
    'Revisa el inicio y el fin en la hora local de cada ciudad.',
    'Check the start and end times in each city’s local time.',
  ],
  [
    'Ya existe una tarifa especial en ese horario. Revisa las fechas.',
    'A special fare already covers that time. Check the dates.',
  ],
  ['Tarifa no disponible para cancelar.', 'This fare cannot be canceled.'],
  [
    'Cambió la tarifa especial. Vuelve a cotizar el viaje.',
    'The special fare changed. Get a new quote for the ride.',
  ],
  ['Esa carga ya se deshizo.', 'That list was already undone.'],
  [
    'Primero deshaz la lista más nueva de esta ciudad.',
    'First undo the newest list for this city.',
  ],
  [
    'La tarifa de la ciudad cambió después de esta lista. Corrígela a mano.',
    'The city rate changed after this list. Fix it by hand.',
  ],
  ['Sube la hoja.', 'Upload the sheet.'],
  ['Escribe el nombre del lugar.', 'Type the name of the place.'],
  [
    'Hay cambios de más de la mitad del precio de hoy. Confírmalos para aplicar.',
    'Some prices change by more than half of today’s price. Confirm them to apply.',
  ],
  // C-AVISOS-GENERALES: «Avisos a conductores» del panel.
  ['Revisa el aviso.', 'Check the notice.'],
  [
    'Sube la imagen desde el botón «Agregar imagen».',
    'Upload the image with the “Add image” button.',
  ],
  [
    'Ese botón no existe. Elige uno de la lista.',
    'That button does not exist. Choose one from the list.',
  ],
  ['Escribe la versión así: 0.1.100.', 'Write the version like this: 0.1.100.'],
  [
    'Los avisos urgentes los manda el equipo de Divoox.',
    'Urgent notices are sent by the Divoox team.',
  ],
  ['Ese aviso ya no existe.', 'That notice no longer exists.'],
  ['Elige a quién va el aviso.', 'Choose who gets the notice.'],
  [
    'Solo se edita un borrador. Si está programado, cancélalo primero.',
    'Only a draft can be edited. If it is scheduled, cancel it first.',
  ],
  ['Solo se descarta un borrador.', 'Only a draft can be discarded.'],
  [
    'Ese aviso ya no está programado: ya salió o se canceló.',
    'That notice is no longer scheduled: it already went out or was canceled.',
  ],
  ['Ese aviso ya salió o está programado.', 'That notice already went out or is scheduled.'],
  [
    'Ningún conductor cumple lo que elegiste. Revisa el país, la ciudad o la versión.',
    'No driver matches what you chose. Check the country, the city or the version.',
  ],
  ['Elige en qué hora se programa el aviso.', 'Choose which time zone the notice is scheduled in.'],
  [
    'Esa hora ya pasó en la ciudad. Elige una hora de más adelante o mándalo ahora.',
    'That time already passed in the city. Choose a later time or send it now.',
  ],
  ['Se puede programar hasta con 30 días.', 'You can schedule up to 30 days ahead.'],
  ['Ese aviso ya salió.', 'That notice already went out.'],
  ['No llegó ninguna imagen.', 'No image was received.'],
  ['La imagen pesa demasiado. El máximo es 3 MB.', 'The image is too large. The maximum is 3 MB.'],
  ['Sube una imagen en JPG, PNG o WebP.', 'Upload a JPG, PNG or WebP image.'],
  // C-CARGA-REFRIGERADA
  [
    'Para pasarlo a camión refrigerado, primero sube y aprueba la foto del equipo de frío y el permiso sanitario.',
    'To switch it to a refrigerated truck, first upload and approve the cooling unit photo and the health permit.',
  ],
  [
    'Elige la temperatura y qué tipo de mercancía llevas.',
    'Choose the temperature and the kind of goods you are shipping.',
  ],
  // C-DIVOOX-ONE
  [
    'Se me cortó la conexión. Inténtalo otra vez o pide a mano.',
    'The connection dropped. Try again or request by hand.',
  ],
  ['Escribe o di a dónde vas.', 'Type or say where you are going.'],
  ['Esa tarjeta ya no existe. Vuelve a pedirlo.', 'That card no longer exists. Ask again.'],
  // C-GERENTE-CAMILA
  ['Ese caso ya estaba cerrado.', 'That case was already closed.'],
  ['No encontramos esa conversación.', 'We could not find that conversation.'],
  [
    'Falta la cabecera x-quien con el nombre de quien contesta.',
    'The x-quien header with the name of who is answering is missing.',
  ],
  [
    'Se alcanzó el tope de respuestas por hora de la puerta.',
    'The hourly reply limit for this door was reached.',
  ],
  // C-TUTORIALES-VIDEO (13 dic 2026)
  [
    'Ese archivo no es un video MP4. Expórtalo como MP4 (H.264) y vuelve a subirlo.',
    'That file isn’t an MP4 video. Export it as MP4 (H.264) and upload it again.',
  ],
  [
    'El video tiene que ser H.264 para que se vea en todos los teléfonos. Expórtalo así.',
    'The video has to be H.264 to play on every phone. Export it that way.',
  ],
  [
    'El video no tiene el arranque rápido (el índice al comienzo): el teléfono tendría que bajarlo entero antes de verlo. Expórtalo con «optimizar para web» o «faststart».',
    'The video doesn’t have fast start (the index at the beginning): the phone would have to download all of it before playing. Export it with “optimize for web” or “faststart.”',
  ],
  [
    'Un banner de Divoox Driver lleva a un video, a una pantalla o a una guía.',
    'A Divoox Driver banner opens a video, a screen, or a guide.',
  ],
  [
    'En Divoox Driver los banners van en la franja de promociones.',
    'In Divoox Driver, banners go in the promotions strip.',
  ],
  ['Ese video tutorial no existe en esta app.', 'That video tutorial doesn’t exist in this app.'],
  [
    'Ese tutorial todavía no tiene video. Súbelo en «Videos tutoriales» y vuelve a publicar.',
    'That tutorial doesn’t have a video yet. Upload it in “Video tutorials” and publish again.',
  ],
  ['Esa pantalla no existe en esta app.', 'That screen doesn’t exist in this app.'],
  ['Esa guía de Docs no existe.', 'That Docs guide doesn’t exist.'],
  ['Ese tutorial no existe.', 'That tutorial doesn’t exist.'],
  [
    'El almacén de videos no está disponible en este momento. Intenta más tarde.',
    'Video storage isn’t available right now. Try again later.',
  ],
  ['Elige el idioma del video.', 'Choose the video’s language.'],
  ['No llegó ningún video.', 'No video was received.'],
  [
    'Sube primero el video de este idioma y después su carátula.',
    'Upload this language’s video first, then its cover.',
  ],
  ['No llegó ninguna imagen.', 'No image was received.'],
  ['Sube la carátula en JPG, PNG o WebP.', 'Upload the cover as JPG, PNG, or WebP.'],
  ['Ese idioma no tiene video.', 'That language doesn’t have a video.'],
  ['El video pesa demasiado. El máximo es 8 MB.', 'The video is too large. The maximum is 8 MB.'],
  // C-AVISOS-ZONA-LOCALES
  [
    'Marca la casilla: aceptas recibir las emergencias de tu zona en tu celular.',
    'Check the box: you agree to receive your zone’s emergencies on your phone.',
  ],
  [
    'Tu perfil no tiene un celular válido. Ponlo en tu perfil y vuelve a intentarlo.',
    'Your profile has no valid phone number. Add it to your profile and try again.',
  ],
  [
    'Solo puedes quitar tu propio número de contacto.',
    'You can only remove your own contact number.',
  ],
  [
    'Solo el Gerente de Zona carga el grupo de su zona.',
    'Only the Zone Manager can add their zone’s group.',
  ],
  ['Solo el Gerente de la zona carga sus grupos.', 'Only the zone’s Manager can add its groups.'],
  ['Pega el enlace de invitación del grupo.', 'Paste the group’s invite link.'],
  // C-CIUDADES-MUNICIPIOS
  [
    'El catálogo de ciudades es de toda la empresa: lo cambia alguien con alcance total.',
    'The city catalog belongs to the whole company: only someone with full scope can change it.',
  ],
  ['El archivo no trae ninguna ciudad.', 'The file has no cities.'],
  ['Esa ciudad ya no está en el catálogo.', 'That city is no longer in the catalog.'],
  [
    'Ya hay otra ciudad con ese nombre en ese municipio.',
    'There is already another city with that name in that municipality.',
  ],
  ['Esta tabla es del Gerente de Zona.', 'This table is for the Zone Manager.'],
  ['No es una ciudad (faltan sus datos).', 'This is not a city (its details are missing).'],
  ['Falta el estado.', 'The state is missing.'],
  ['Falta la ciudad.', 'The city is missing.'],
  ['Falta el municipio.', 'The municipality is missing.'],
  [
    'Los habitantes estimados tienen que ser un número entero.',
    'The estimated population must be a whole number.',
  ],
  ['La prioridad va del 1 al 3.', 'Priority goes from 1 to 3.'],
  ['El archivo tiene que ser una lista de ciudades.', 'The file must be a list of cities.'],
  // C-AVISO-ACTUALIZAR
  ['Esa app no existe.', 'That app does not exist.'],
  // C-ANUNCIOS-CON-TOPE: un anuncio emergente que no está en el catálogo.
  ['Ese anuncio no existe.', 'That announcement does not exist.'],
  // C-PAUSA-POR-ESTADO: el interruptor de cada estado.
  ['Ese estado no existe.', 'That state does not exist.'],
  ['Esas zonas ya tienen su estado oficial.', 'Those zones already have their official state.'],
  ['La configuración no está disponible.', 'Settings are not available.'],
  ['Rutas de arranque no válidas.', 'Invalid startup routes.'],
  // C-OFERTA-SEGUNDOS-PANEL: dos tiempos propios para el mismo servicio y país.
  [
    'Hay dos ajustes para el mismo servicio y país.',
    'There are two custom times for the same service and country.',
  ],
  [
    'Pon primero la última versión aprobada en la tienda.',
    'First enter the latest version approved in the store.',
  ],
  [
    'La versión mínima no puede ser más nueva que la última aprobada en la tienda.',
    'The minimum version cannot be newer than the latest one approved in the store.',
  ],
  [
    'Escribe la versión con tres números, como 0.1.52.',
    'Write the version with three numbers, like 0.1.52.',
  ],
  // C-ZONA-SIN-PANICO-SIN-CONDUCTORES y C-CUPOS-REGALO-ZONA
  [
    'Esta ciudad todavía no recibe conductores. Te avisamos apenas abra.',
    "This city isn't taking drivers yet. We'll let you know as soon as it opens.",
  ],
  // C-SIN-AVISO-PANICO-SIN-RESPONSABLE: el mensaje ya no habla del contacto de pánico.
  [
    'Esta ciudad todavía no recibe conductores. Escribe al equipo de Divoox para abrirla.',
    "This city isn't taking drivers yet. Write to the Divoox team to open it.",
  ],
  ['Ese cupo no existe.', 'That quota does not exist.'],
  // C-PAGINA-ESTADO: la pantalla «Estado público» del superadmin.
  ['Ese paso no corresponde a este tipo.', 'That step does not apply to this type.'],
  ['Un mantenimiento lleva la hora en que termina.', 'A maintenance needs the time it ends.'],
  ['Ese incidente no existe.', 'That incident does not exist.'],
  ['El fin no puede ser antes del inicio.', 'The end cannot be before the start.'],
  ['La hora de la actualización no puede ser futura.', 'The update time cannot be in the future.'],
  [
    'La hora de la actualización no puede ser antes del inicio.',
    'The update time cannot be before the start.',
  ],
  [
    'Ese regalo pasa el máximo permitido de Divoox por persona.',
    'That gift is over the maximum Divoox allows per person.',
  ],
  // C-PUNTOS-POR-COMISION
  ['Ese hito no existe.', 'That milestone does not exist.'],
  [
    'La moneda va en tres letras (USD, VES, COP, PEN).',
    'The currency goes in three letters (USD, VES, COP, PEN).',
  ],
  ['El mes va como AAAA-MM.', 'The month goes as YYYY-MM.'],
  // C-BONO-UNA-VEZ
  [
    'Ese conductor ya recibió su bono de bienvenida: es uno solo por cuenta.',
    'That driver already received their welcome bonus: it is one per account.',
  ],
  // C-TABULADOR-ENCUESTA
  [
    'Solo puedes manejar los precios de tu propia zona.',
    'You can only manage the prices of your own zone.',
  ],
  [
    'Tu lista todavía no tiene precios. Escribe al menos uno.',
    'Your list has no prices yet. Enter at least one.',
  ],
  ['Esa encuesta no es de tu zona.', 'That survey is not from your zone.'],
  [
    'Ese enlace de encuesta no existe o ya no está activo.',
    'That survey link does not exist or is no longer active.',
  ],
  [
    'Esta encuesta ya cerró: el Gerente aprobó los precios.',
    'This survey is closed: the Zone Manager approved the prices.',
  ],
  ['Escribe bien tu número de celular.', 'Enter a valid phone number.'],
  // C-TABULADOR-EQUIPO
  ['Esa clave del equipo no es válida.', 'That team code isn’t valid.'],
  [
    'Ese formulario todavía no está abierto para esa ciudad. Escríbenos a soporte.',
    'That form isn’t open for that city yet. Contact support.',
  ],
  // C-TABULADOR-SERVIDOR
  [
    'Llegaste al tope de propuestas de hoy. Sigue mañana.',
    'You reached today’s proposal limit. Continue tomorrow.',
  ],
  ['Esa propuesta no existe.', 'That proposal doesn’t exist.'],
  [
    'Sin permiso para actualizar precios en esta zona.',
    'You don’t have permission to update prices in this zone.',
  ],
  [
    'Este sector requiere revisión antes de cambiar su precio.',
    'This area needs to be reviewed before you can change its price.',
  ],
  ['La ruta cambió. Actualiza la lista.', 'The route changed. Refresh the list.'],
  [
    'Solo puedes proponer precios de tu propia zona.',
    'You can only propose prices for your own zone.',
  ],
  ['Esta propuesta ya se decidió.', 'This proposal was already decided.'],
  [
    'Pon el punto del sector en el mapa (dentro de su ciudad) para aprobarlo.',
    'Place the area on the map (inside its city) to approve it.',
  ],
  ['Solo se deshace un precio que ya se aplicó.', 'Only a price that was applied can be undone.'],
  [
    'Ese precio ya cambió después. Corrígelo en «Precios por zona».',
    'That price changed afterwards. Fix it in “Zone prices.”',
  ],
  [
    'La salida tiene que quedar dentro de la ciudad.',
    'The starting point must be inside the city.',
  ],
  ['Escribe el nombre del sector.', 'Enter the area name.'],
  ['Escribe el precio.', 'Enter the price.'],
  ['Ese precio no parece real.', 'That price doesn’t look real.'],
  // C-PAGO-DIVIDIDO (30 nov 2026): saldo, Pago Móvil y efectivo en cualquier combinación.
  [
    'El Saldo Divoox y el pago dividido se usan pagando en mano: en efectivo o por Pago Móvil.',
    'Divoox Balance and split payment work when you pay in hand: cash or Pago Móvil.',
  ],
  [
    'Primero confirma el Pago Móvil con «Sí, me llegó» o «No me llegó»; después, el efectivo.',
    'First confirm the Pago Móvil with “Yes, I got it” or “I didn’t get it”; then the cash.',
  ],
  [
    'Confirma el efectivo cuando el pasajero ya esté a bordo.',
    'Confirm the cash once the rider is on board.',
  ],
  ['Este viaje no tiene nada que cobrar en efectivo.', 'This ride has nothing to collect in cash.'],
  [
    'Ya confirmaste este efectivo. Si hay que cambiarlo, escribe a soporte desde Ayuda.',
    'You already confirmed this cash. To change it, contact support from Help.',
  ],
  [
    'Para dividir el pago, elige Pago Móvil y escribe cuánto mandas por Pago Móvil; el resto va en efectivo.',
    'To split the payment, choose Pago Móvil and enter how much you’ll send by Pago Móvil; the rest is paid in cash.',
  ],
  [
    'Lo que queda por pagar es muy poco para dividirlo. Elige Pago Móvil o Efectivo.',
    'What’s left to pay is too little to split. Choose Pago Móvil or Cash.',
  ],
  // C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026): anular un cargo a un pasajero desde el panel.
  [
    'Escribe el motivo de la anulación (10 letras o más).',
    'Write the reason for canceling the charge (10 letters or more).',
  ],
  ['No encontramos esa deuda.', 'We couldn’t find that charge.'],
  // C-GERENTE-ZONA (30 nov 2026): Gerentes de Zona, su acuerdo y sus liquidaciones.
  ['Ese Gerente de Zona ya no tiene el cargo.', 'That Zone Manager no longer holds the role.'],
  ['No encontramos ese Gerente de Zona.', 'We couldn’t find that Zone Manager.'],
  [
    'Solo el Gerente de Zona acepta este acuerdo.',
    'Only the Zone Manager can accept this agreement.',
  ],
  [
    'Este acuerdo cambió. Actualiza la app para leer el vigente.',
    'This agreement changed. Update the app to read the current one.',
  ],
  ['Esta zona ya tiene Gerente de Zona.', 'This zone already has a Zone Manager.'],
  ['No encontramos esa cuenta.', 'We couldn’t find that account.'],
  ['Esta persona ya es Gerente de Zona.', 'This person is already a Zone Manager.'],
  // C-GERENTE-DOS-ZONAS
  ['Este Gerente ya tiene esa zona.', 'This Zone Manager already has that zone.'],
  // C-GERENTE-DEL-ESTADO (13 dic 2026)
  [
    'Su ciudad no tiene el estado anotado. Anótalo en Zonas y vuelve a intentarlo.',
    'Their city has no state on file. Add it in Zones and try again.',
  ],
  ['Esa zona no es tuya.', 'That zone isn’t yours.'],
  ['No pudimos crear su código. Intenta de nuevo.', 'We couldn’t create their code. Try again.'],
  ['No encontramos esa liquidación.', 'We couldn’t find that settlement.'],
  ['Esta liquidación ya está pagada.', 'This settlement is already paid.'],
  [
    'Falta que el Gerente de Zona acepte su acuerdo en la app para poder pagarle.',
    'The Zone Manager has to accept their agreement in the app before they can be paid.',
  ],
  ['Escribe un número entero de 0 a 50.', 'Enter a whole number from 0 to 50.'],
  ['Escribe un número entero de 0 a 100.', 'Enter a whole number from 0 to 100.'],
  ['Escribe los puntos con hasta dos decimales.', 'Enter the points with up to two decimals.'],
  [
    'Elige de quién cobra: su equipo o toda la zona.',
    'Choose what they earn from: their team or the whole zone.',
  ],
  [
    'Escribe los puntos de cada viaje y la comisión del viaje, los dos.',
    'Enter both the points of every trip and the trip commission.',
  ],
  [
    'Los puntos de cada viaje no pueden pasar la comisión del viaje.',
    'The points of every trip cannot exceed the trip commission.',
  ],
  [
    'Con esos porcentajes, los Gerentes de esta zona se llevarían más del 100 % de la comisión de un viaje. Bájalos.',
    'With those percentages, the Managers of this zone would take more than 100% of a trip’s commission. Lower them.',
  ],
  ['Elige una zona.', 'Choose a zone.'],
  ['Elige a la persona.', 'Choose the person.'],
  ['Escribe la referencia del pago.', 'Enter the payment reference.'],
  ['La referencia es muy larga.', 'The reference is too long.'],
  ['El motivo es muy largo.', 'The reason is too long.'],
  // C-VIDEOS-AYUDA: faltaba su traducción en main (30 nov 2026, la marcaba mensajesEn.test.ts).
  ['Ese video está retirado y no se puede usar.', 'That video is retired and can’t be used.'],
  [
    'Marca que la persona aceptó participar en la prueba.',
    'Check that the person agreed to take part in the pilot.',
  ],
  // C-ENTREGA-CON-REPARTIDOR (30 nov 2026): sin repartidor disponible no se autoriza el pago.
  [
    'Ahora no hay repartidores disponibles cerca de este restaurante. Intenta en unos minutos o elige recoger en el local.',
    'No drivers are available near this restaurant right now. Try again in a few minutes or choose pickup.',
  ],
  // C-REVISOR-SIN-TRATO-ESPECIAL (11 dic 2026): el comercio de revisión no recibe pedidos de nadie.
  ['Este comercio no está recibiendo pedidos.', 'This business isn’t taking orders.'],
  // C-CATALOGO-FOTO y C-QRBOTT-SYNC (29 nov 2026): leer productos con una foto y conectar QRBott.
  [
    'Esa foto no es de tu tienda. Tómala otra vez.',
    'That photo isn’t from your store. Take it again.',
  ],
  [
    'No pudimos leer la foto ahora. Escribe los datos a mano.',
    'We couldn’t read the photo right now. Type the details.',
  ],
  ['No encontramos esa foto. Tómala otra vez.', 'We couldn’t find that photo. Take it again.'],
  [
    'Ponle la zona al negocio antes de conectar QRBott.',
    'Set the business area before connecting QRBott.',
  ],
  [
    'QRBott se conecta con tiendas (mercado, farmacia, ferretería…). Este negocio es un restaurante.',
    'QRBott connects with stores (grocery, pharmacy, hardware…). This business is a restaurant.',
  ],
  ['Esta tienda no tiene QRBott conectado.', 'This store doesn’t have QRBott connected.'],
  // C-NEGOCIO-CON-CIUDAD y C-MERCHANT-POR-FOTO (29 nov 2026): la ciudad del negocio y su verificación.
  ['Elige la ciudad de tu negocio.', 'Choose the city of your business.'],
  ['Elige la ciudad de tu negocio de la lista.', 'Choose the city of your business from the list.'],
  ['No encontramos ese negocio.', 'We couldn’t find that business.'],
  ['Ponle la zona al negocio antes de aprobarlo.', 'Set the business area before approving it.'],
  [
    'Aprueba cada foto con su botón antes de aprobar el negocio.',
    'Approve each photo with its button before approving the business.',
  ],
  ['Esa foto todavía no llegó.', 'That photo hasn’t arrived yet.'],
  [
    'Escribe el motivo: le llega al negocio para que lo corrija.',
    'Write the reason: the business gets it so they can fix it.',
  ],
  // C-REGISTRO-TODO-EL-PAIS (25 nov 2026): el lugar donde vive la cuenta y la espera de su ciudad.
  [
    'Tu cuenta quedó creada. En tu ciudad todavía no hay viajes; te avisamos apenas abramos. Mientras tanto, ya puedes subir tus papeles.',
    'Your account is set up. There are no trips in your city yet; we’ll let you know as soon as we open. In the meantime, you can upload your documents.',
  ],
  // C-GERENTE-SOLO-EN-LA-PAGINA (23 dic 2026).
  [
    'Las postulaciones para Gerente de Zona se hacen en divoox.com/zone-managers.',
    'Zone Manager applications are made at divoox.com/zone-managers.',
  ],
  [
    'Elige tu país, tu estado y tu ciudad de la lista.',
    'Choose your country, state, and city from the list.',
  ],
  ['Elige una ciudad de la lista.', 'Choose a city from the list.'],
  [
    'Este conductor ya tiene su ciudad. Para cambiársela usa «Cambiar ciudad» en su ficha.',
    'This driver already has a city. To change it, use “Change city” on their profile.',
  ],
  // C-REGRESO-PASAJERO (25 nov 2026): «Voy de regreso a mi ciudad».
  [
    'Todavía no tienes una ciudad base. Conéctate una vez en tu ciudad o pídesela a soporte.',
    'You don’t have a home city yet. Go online once in your city or ask support to set it.',
  ],
  [
    'Termina tu viaje en curso antes de encender el regreso.',
    'Finish your current trip before turning on Heading home.',
  ],
  [
    'Estás cerca de tu ciudad base. El regreso se enciende después de un viaje largo, lejos de ella.',
    'You’re close to your home city. Heading home turns on after a long trip, far from it.',
  ],
  [
    'Ya usaste el regreso dos veces hoy. Vuelve a estar disponible mañana.',
    'You’ve used Heading home twice today. It’ll be available again tomorrow.',
  ],
  ['Ese país no tiene ciudades.', 'That country has no cities.'],
  // C-QUIEN-PAGA-VIAJES
  ['Esa ciudad no es de ese país.', 'That city is not in that country.'],
  ['Esa ciudad es solo para cuentas de prueba.', 'That city is only for test accounts.'],
  // C-ESPERA-PUNTOS-PROMO
  ['Los minutos sin puntos van de 0 a 30.', 'Minutes with no points go from 0 to 30.'],
  ['Los puntos por minuto van de 1 a 10.', 'Points per minute go from 1 to 10.'],
  [
    'Los puntos de la equivalencia van de 1 a 1000.',
    'The points in the conversion go from 1 to 1000.',
  ],
  ['El valor de los puntos va de 0,01 a 100 USD.', 'The points value goes from USD 0.01 to 100.'],
  ['El tope por viaje va de 1 a 100 puntos.', 'The cap per ride goes from 1 to 100 points.'],
  ['Elige quién paga en todo el país.', 'Choose who pays across the whole country.'],
  ['Elige el país.', 'Choose the country.'],
  // C-PERFIL-CONDUCTOR (20 nov 2026): «Así te ven los pasajeros».
  ['No encontramos tu cuenta.', 'We couldn’t find your account.'],
  ['Escribe algo más corto: hasta 120 letras.', 'Keep it shorter: up to 120 characters.'],
  [
    'Tu dato tiene palabras que no se permiten. Escríbelo de otra forma.',
    'Your note has words that aren’t allowed. Please write it another way.',
  ],
  // C-OCHO-ICONOS-SIEMPRE (18 nov 2026): «Avísame cuando llegue».
  [
    'No pudimos reconocer este teléfono. Actualiza la app y vuelve a intentarlo.',
    'We couldn’t recognize this phone. Update the app and try again.',
  ],
  ['Servicio desconocido.', 'Unknown service.'],
  ['Entra a tu cuenta para que te avisemos.', 'Sign in so we can notify you.'],
  [
    'Ahora mismo no podemos guardarlo. Vuelve a intentarlo más tarde.',
    'We can’t save it right now. Please try again later.',
  ],
  // C-MODERACION (16 nov 2026): reportar, bloquear y la bandeja del equipo.
  ['Eso ya no está disponible.', 'That’s no longer available.'],
  [
    'Escribe el celular con el código del país, por ejemplo +58 412 0000000.',
    'Enter the cell phone with the country code, for example +1 248 000 0000.',
  ],
  [
    'Recibimos muchos reportes seguidos. Espera un momento.',
    'We received many reports in a row. Please wait a moment.',
  ],
  ['Todavía no hay nadie asignado a quien bloquear.', 'There’s no one assigned yet to block.'],
  ['Ese bloqueo no existe.', 'That block doesn’t exist.'],
  ['Ese reporte no existe.', 'That report doesn’t exist.'],
  ['Este contenido no tiene autor.', 'This content has no author.'],
  ['Esa cuenta no se puede suspender desde aquí.', 'That account can’t be suspended from here.'],
  ['Indica el pedido o el viaje.', 'Say which order or ride.'],
  [
    'Tu respuesta tiene palabras que no se permiten. Escríbela de otra forma.',
    'Your reply has words that aren’t allowed. Please write it another way.',
  ],
  // C-DESLIZAR-SIEMPRE (16 nov 2026)
  [
    'Esta app de pruebas es una versión vieja: guardamos la foto, pero la entrega se cierra deslizando. Instala la app de pruebas nueva desde la página de progreso.',
    'This test app is an old version: we saved the photo, but the delivery is completed by sliding. Install the new test app from the progress page.',
  ],
  // C-FLEX-EXCLUSIVO (16 nov 2026)
  ['Un bloque dura de 1 h 30 min a 5 horas.', 'A block lasts from 1 h 30 min to 5 hours.'],
  [
    'Estás haciendo un bloque de Flex. Todo lo demás está desconectado hasta que termines el bloque.',
    'You’re doing a Flex block. Everything else is off until you finish the block.',
  ],
  // C-PERMISOS-FINOS (MON-5): los del equipo interno viven en su propio archivo.
  ...MENSAJES_EN_EQUIPO,
  ...MENSAJES_EN_REGALOS,
  ...MENSAJES_EN_CELULAR,
  ...MENSAJES_EN_SALDO_CLIENTE,
  ...MENSAJES_EN_LINEAS,
  ...MENSAJES_EN_CLASIFICAR,
  ...MENSAJES_EN_FLEX_CHINA,
  ...MENSAJES_EN_AGENTES,
  ...MENSAJES_EN_RETIROS_PAGO_MOVIL,
  ...MENSAJES_EN_CREDITO,
  ...MENSAJES_EN_RECIBO,
  ...MENSAJES_EN_BANNERS,
  ...MENSAJES_EN_PANICO,
  ...MENSAJES_EN_FLEX_COMPRADOR,
  ...MENSAJES_EN_CONTRATOS,
  ...MENSAJES_EN_CAMILA,
  ...MENSAJES_EN_VISITANTE,
  ...MENSAJES_EN_PAPELES,
  ...MENSAJES_EN_PAGO_COMIDA,
  // C-CAMBIAR-FOTO-PERFIL (10 dic 2026).
  [
    'Ya tienes una foto en revisión. Te avisamos cuando la veamos.',
    'You already have a photo under review. We’ll let you know when we’ve checked it.',
  ],
  [
    'Podrás cambiar tu foto cuando tu verificación esté aprobada.',
    'You can change your photo once your verification is approved.',
  ],
  [
    'Esa solicitud ya se decidió o cambió. Vuelve a cargar.',
    'That request was already decided or changed. Reload the page.',
  ],
  ...MENSAJES_EN_AGUA,
  ...MENSAJES_EN_CAMIONES,
  ...MENSAJES_EN_COPIA_BASE,
  ...MENSAJES_EN_PREGUNTA_CORTA,
  ...MENSAJES_EN_VIAJE_DIRECTO,
  ...MENSAJES_EN_VIAJE_SIN_PIN,
  ...MENSAJES_EN_CUPON_GERENTE,
  ...MENSAJES_EN_CASOS_SOPORTE,
  // C-CAMBIAR-DESTINO (2 dic 2026): cambiar el destino con el viaje en curso.
  [
    'Este viaje ya no admite cambiar el destino.',
    'This ride’s destination can’t be changed anymore.',
  ],
  [
    'Un envío no admite cambiar la dirección de entrega. Si necesitas otra, cancela y pide otro envío.',
    'A delivery’s drop-off address can’t be changed. If you need another one, cancel and request a new delivery.',
  ],
  [
    'Este viaje tiene precio de la zona: no admite cambiar el destino. Si necesitas ir a otro lugar, pide otro viaje.',
    'This ride has a local fixed price: its destination can’t be changed. If you need to go somewhere else, request another ride.',
  ],
  ['Mira el precio nuevo antes de confirmar.', 'Check the new price before you confirm.'],
  [
    'El precio del viaje cambió. Revísalo y confirma otra vez.',
    'The ride price changed. Check it and confirm again.',
  ],
  [
    'Con tarjeta, el precio no puede subir después de pedir el viaje. Elige un destino que no suba el precio o pide otro viaje.',
    'With a card, the price can’t go up after you request the ride. Choose a destination that doesn’t raise the price, or request another ride.',
  ],
  [
    'Ese punto está demasiado lejos de donde pediste el viaje. Elige un punto dentro del círculo o cancela y pide otro viaje.',
    'That point is too far from where you requested the ride. Choose a point inside the circle, or cancel and request another ride.',
  ],
  [
    'Tu conductor ya llegó al punto de recogida: ya no se puede mover. Escríbele por el chat.',
    'Your driver is already at the pickup point, so it can’t be moved anymore. Message them in the chat.',
  ],
  [
    'Ya moviste el punto de recogida de este viaje. Si necesitas otro cambio, escríbele a tu conductor por el chat.',
    'You already moved this ride’s pickup point. If you need another change, message your driver in the chat.',
  ],
  [
    'El viaje cambió mientras movías el punto. Revísalo y vuelve a intentarlo.',
    'The ride changed while you were moving the point. Check it and try again.',
  ],
  [
    'Un envío no admite mover el punto de recogida. Si necesitas otro, cancela y pide otro envío.',
    'A delivery can’t move its pickup point. If you need another one, cancel and request a new delivery.',
  ],
  [
    'Este viaje ya no admite mover el punto de recogida.',
    'This ride can no longer move its pickup point.',
  ],
  [
    'La llamada no está disponible en este viaje. Escríbele por el chat del viaje.',
    'Calling isn’t available on this ride. Send a message in the ride chat.',
  ],
  // C-LLAMADA-APP: la llamada por internet de app a app.
  [
    'La llamada por la app no está disponible en este viaje. Escríbele por el chat del viaje.',
    'In-app calling isn’t available for this ride. Message them through the ride chat.',
  ],
  ['Esa llamada no existe.', 'That call doesn’t exist.'],
  [
    'Esa llamada ya terminó. Puedes llamar tú desde el viaje.',
    'That call has ended. You can call from the ride.',
  ],
  [
    'La otra persona no tiene celular registrado. Escríbele por el chat del viaje.',
    'The other person has no phone number on file. Send a message in the ride chat.',
  ],
  [
    'Ya cambiaste el destino de este viaje muchas veces. Si necesitas otro cambio, díselo a tu conductor.',
    'You’ve changed this ride’s destination many times. If you need another change, tell your driver.',
  ],
  [
    'El precio con ese destino cambió. Revísalo y confirma otra vez.',
    'The price with that destination changed. Check it and confirm again.',
  ],
  // C-CARRO-CATEGORIAS, C-CARRO-DINAMICA y C-VIAJE-PARADAS (14 nov 2026, bloque propio)
  [
    'Ya cambiaste las paradas de este viaje muchas veces. Si necesitas otro cambio, díselo a tu conductor.',
    'You’ve changed this ride’s stops many times. If you need another change, tell your driver.',
  ],
  ['Falta el punto.', 'The location is missing.'],
  ['Ese servicio no tiene tarifa dinámica.', 'That service doesn’t have dynamic pricing.'],
  ['Este viaje ya no admite cambios de paradas.', 'This ride can no longer change its stops.'],
  [
    'Un envío va de un punto a otro, sin paradas.',
    'A delivery goes from one point to another, with no stops.',
  ],
  ['Un viaje puede llevar una parada como máximo.', 'A ride can have one stop at most.'],
  [
    'No pudimos recalcular este viaje. Escríbenos desde Ayuda.',
    'We couldn’t recalculate this ride. Message us from Help.',
  ],
  ['Con esas paradas el viaje queda demasiado largo.', 'With those stops the ride gets too long.'],
  [
    'El precio con esas paradas cambió. Revísalo y confirma otra vez.',
    'The price with those stops changed. Review it and confirm again.',
  ],
  [
    'El viaje cambió mientras lo calculábamos. Vuelve a intentarlo.',
    'The ride changed while we were calculating. Please try again.',
  ],
  ['Esa parada no existe.', 'That stop doesn’t exist.'],
  [
    'Esa no es la parada que sigue. Actualiza la pantalla.',
    'That isn’t the next stop. Refresh the screen.',
  ],
  [
    'Todavía no estás en la parada. Acércate y vuelve a intentarlo.',
    'You’re not at the stop yet. Get closer and try again.',
  ],
  ['Primero marca que llegaste a la parada.', 'First mark that you arrived at the stop.'],
  ['Esa parada ya se hizo. Toca «Seguir».', 'That stop is already done. Tap “Continue.”'],
  ['Solo un carro puede ser Comfort o Premium.', 'Only a car can be Comfort or Premium.'],
  // C-CAMIONETA: corregir la carrocería de un vehículo que no es carro.
  ['Solo un carro tiene carrocería.', 'Only a car has a body type.'],
  [
    'Solo una moto puede registrarse como motocarro.',
    'Only a motorbike can be registered as a covered trike.',
  ],
  // C-MOTOCARRO (13 dic 2026).
  [
    'Esa foto no parece un motocarro. Tómale la foto a tu motocarro entero, con la cámara.',
    'That photo doesn’t look like a covered trike. Take a photo of your whole covered trike with the camera.',
  ],
  // C-MOTOCARGA (13 dic 2026).
  [
    'Esa foto no parece una motocarga. Tómale la foto a tu motocarga entera, con la cámara.',
    'That photo doesn’t look like a cargo trike. Take a photo of your whole cargo trike with the camera.',
  ],
  [
    'Solo una moto puede registrarse como motocarga.',
    'Only a motorbike can be registered as a cargo trike.',
  ],
  [
    'Una pick-up doble cabina tiene al menos 3 plazas para pasajeros. Si tiene 2 puertas, elige «Pick-up cabina sencilla».',
    'A crew-cab pickup has at least 3 passenger seats. If it has 2 doors, choose “Single-cab pickup”.',
  ],
  [
    'Te falta una parada. Si tu pasajero ya no va a parar, toca «Saltar parada».',
    'You still have a stop to make. If your rider no longer wants to stop, tap “Skip stop.”',
  ],
  [
    'Una parada queda fuera de la ciudad del viaje.',
    'One of the stops is outside the ride’s city.',
  ],
  ['Esa ciudad no tiene tarifa de este servicio.', 'That city has no fare for this service.'],
  [
    'Ese multiplicador pasa del tope de la ciudad. Sube primero el tope en la tarifa.',
    'That multiplier is above the city’s cap. Raise the cap in the fare first.',
  ],
  [
    'Carro Comfort todavía no está disponible en tu ciudad.',
    'Car Comfort isn’t available in your city yet.',
  ],
  [
    'Carro Premium todavía no está disponible en tu ciudad.',
    'Car Premium isn’t available in your city yet.',
  ],
  [
    'Con tarjeta, el precio no puede subir después de pedir el viaje. Agrega tus paradas antes de pedirlo.',
    'With a card, the price can’t go up after you request the ride. Add your stops before requesting it.',
  ],
  // Pulido de la noche del 14 nov (bloque propio)
  [
    'Ese papel no está en la lista. Usa licencia_conducir (Carro), licencia_moto (Moto) o antecedentes_penales.',
    'That document isn’t on the list. Use licencia_conducir (Car), licencia_moto (Moto), or antecedentes_penales.',
  ],
  [
    'Este pedido se paga por pago móvil: confírmalo con «Sí, me llegó» o «No me llegó».',
    'This order is paid by Pago Móvil: confirm it with “Yes, the mobile payment arrived” or “It didn’t arrive.”',
  ],
  [
    'Estás enviando muchos mensajes seguidos. Espera un momento.',
    'You’re sending a lot of messages in a row. Please wait a moment.',
  ],
  // C-FLEX-EXPORTAR y Flex Fase 7 (bloque propio)
  ['Cursor inválido.', 'Invalid cursor.'],
  ['Esa lista no se puede exportar.', 'That list can’t be exported.'],
  ['La ruta no tiene paradas con coordenadas.', 'The route has no stops with coordinates.'],
  ['Esa foto no está disponible.', 'That photo isn’t available.'],
  [
    'Llegaste al máximo de fotos de comprobante por hoy. Intenta mañana o escríbenos.',
    'You reached today’s limit of receipt photos. Try again tomorrow or contact us.',
  ],
  [
    'Esa foto de comprobante ya se usó en otra recarga. Sube la foto de este pago.',
    'That receipt photo was already used for another top-up. Upload the photo of this payment.',
  ],
  [
    'Las recargas las declara una persona de la empresa, no una clave de API.',
    'Top-ups are reported by a person at the company, not an API key.',
  ],
  [
    'Las recargas con pago local no están activas en tu país.',
    'Local-payment top-ups aren’t available in your country yet.',
  ],
  ['Falta la foto del comprobante.', 'The receipt photo is missing.'],
  [
    'Ese método de pago no está disponible en tu país.',
    'That payment method isn’t available in your country.',
  ],
  [
    'El monto está fuera de los límites de tu país.',
    'The amount is outside your country’s limits.',
  ],
  [
    'Esa referencia de pago ya se declaró. Si es otro pago, escribe su referencia.',
    'That payment reference was already reported. If it’s a different payment, enter its reference.',
  ],
  ['País inválido.', 'Invalid country.'],
  ['La foto del comprobante no está disponible.', 'The receipt photo isn’t available.'],
  ['Esa recarga ya se acreditó.', 'That top-up was already credited.'],
  ['Esa recarga se rechazó.', 'That top-up was declined.'],
  [
    'La empresa cambió de país o de moneda: revisa la recarga.',
    'The company changed its country or currency: review the top-up.',
  ],
  ['Esa recarga ya no está pendiente.', 'That top-up is no longer pending.'],
  // C-REFERIDOS
  ['Las invitaciones no están activas.', 'Invites aren’t active.'],
  // C-CIUDAD-JUEGO (SIM-7)
  ['La base no está disponible.', 'The database isn’t available.'],
  [
    'Este sitio no tiene el secreto del reloj (RELOJ_SECRETO): sin él no se pueden armar las cuentas robot.',
    'This site doesn’t have the clock secret (RELOJ_SECRETO): the robot accounts can’t be set up without it.',
  ],
  ['No puedes usar tu propio código.', 'You can’t use your own code.'],
  // C-FIADO-RECIBO (26 dic 2026)
  ['Elige el motivo de la carga.', 'Choose the reason for the top-up.'],
  [
    'No encontramos la captura del pago. Vuelve a subirla.',
    'We couldn’t find the payment screenshot. Upload it again.',
  ],
  ['Ese recibo no existe.', 'That receipt doesn’t exist.'],
  ['No se pudo guardar la carga. Intenta de nuevo.', 'The top-up couldn’t be saved. Try again.'],
  ['Sube la captura del pago.', 'Upload the payment screenshot.'],
  ['Esta persona no debe nada de fiado.', 'This person doesn’t owe any credit.'],
  [
    'Esa referencia ya se usó en otro pago de fiado. Revísala; si es correcta, confirma y guarda.',
    'That reference was already used on another credit payment. Check it; if it’s right, confirm and save.',
  ],
  ['Escribe por qué se anula.', 'Write why it’s being voided.'],
  ['Ese fiado no existe.', 'That credit doesn’t exist.'],
  ['Ese fiado ya estaba anulado.', 'That credit was already voided.'],
  [
    'Ese fiado ya está pagado en parte: lo que debe es menos que el fiado. Anula primero el pago que esté mal.',
    'That credit is already partly paid: what’s owed is less than the credit. Void the wrong payment first.',
  ],
  ['Ese pago no existe.', 'That payment doesn’t exist.'],
  ['Ese pago ya estaba anulado.', 'That payment was already voided.'],
  ['Escribe por qué pasa a fiado.', 'Write why it’s being moved to credit.'],
  [
    'Un regalo no se puede pasar a fiado: solo una carga del equipo.',
    'A gift can’t be moved to credit: only a top-up made by the team.',
  ],
  ['Esa carga ya es un fiado.', 'That top-up is already a credit.'],
  [
    'Esa captura ya se usó en otro pago. Sube la captura de este pago.',
    'That screenshot was already used on another payment. Upload this payment’s screenshot.',
  ],
  [
    'No puedes entrar a tu propia flota con tu código. Escríbele al equipo de Divoox para que te agregue.',
    'You can’t join your own fleet with your code. Message the Divoox team and they’ll add you.',
  ],
  ['El código es solo para tu primer pedido.', 'This code is only for your first order.'],
  ['Ya usaste un código de invitación.', 'You already used an invite code.'],
  ['No pudimos crear tu código. Intenta de nuevo.', 'We couldn’t create your code. Try again.'],
  [
    'Para encender las invitaciones, fija al menos un monto.',
    'To turn on invites, set at least one amount.',
  ],
  // C-TARJETAS-REGALO
  ['Las tarjetas de regalo todavía no están disponibles.', 'Gift cards aren’t available yet.'],
  ['Elige un monto dentro del rango permitido.', 'Choose an amount within the allowed range.'],
  ['Ese código no es válido o ya se usó.', 'That code isn’t valid or was already used.'],
  [
    'Tu saldo de regalo cambió. Revisa el total.',
    'Your gift card balance changed. Check the total.',
  ],
  [
    'Las tarjetas de regalo se encienden con dinero real cuando su cobro esté probado de punta a punta.',
    'Gift cards go live with real money once their payment is fully tested end to end.',
  ],
  // C-PLUS
  ['Divoox Plus todavía no está disponible.', 'Divoox Plus isn’t available yet.'],
  ['Ya tienes Divoox Plus.', 'You already have Divoox Plus.'],
  ['No tienes Divoox Plus.', 'You don’t have Divoox Plus.'],
  ['Stripe no devolvió el cobro. Intenta otra vez.', 'Stripe didn’t return the charge. Try again.'],
  [
    'Divoox Plus se enciende con dinero real cuando su cobro esté probado de punta a punta.',
    'Divoox Plus goes live with real money once its billing is fully tested end to end.',
  ],
  // C-ANUNCIOS
  ['Los anuncios todavía no están disponibles.', 'Sponsored listings aren’t available yet.'],
  [
    'Escribe tu presupuesto semanal para encender el anuncio.',
    'Enter your weekly budget to turn on your ad.',
  ],
  // C-TABULADOR-ENCUESTA
  [
    'Solo puedes manejar los precios de tu propia zona.',
    'You can only manage prices for your own zone.',
  ],
  [
    'Tu lista todavía no tiene precios. Escribe al menos uno.',
    'Your list has no prices yet. Enter at least one.',
  ],
  ['Esa encuesta no es de tu zona.', 'That survey is not from your zone.'],
  [
    'Ese enlace de encuesta no existe o ya no está activo.',
    'That survey link doesn’t exist or is no longer active.',
  ],
  [
    'Esta encuesta ya cerró: el Gerente aprobó los precios.',
    'This survey is closed: the Zone Manager approved the prices.',
  ],
  ['Escribe bien tu número de celular.', 'Enter a valid mobile number.'],
  // C-MARKETING-AVISOS
  ['Elige un grupo para contar.', 'Choose a group to count.'],
  ['Revisa la plantilla.', 'Check the template.'],
  [
    'Ya hay una plantilla con ese nombre. Ponle otro para no confundirlas.',
    'A template with that name already exists. Use another name so you don’t mix them up.',
  ],
  ['Esa plantilla es de fábrica o ya no existe.', 'That template is built in or no longer exists.'],
  [
    'Esa plantilla no existe. Elige una de la lista.',
    'That template doesn’t exist. Choose one from the list.',
  ],
  [
    'Tu teléfono no tiene las notificaciones activas. Entra a la app con tu cuenta y vuelve a intentarlo.',
    'Your phone doesn’t have notifications on. Open the app with your account and try again.',
  ],
  [
    'Esa plantilla es para otro grupo. Elige una del grupo que quieres avisar.',
    'That template is for another group. Choose one from the group you want to notify.',
  ],
  [
    'Ese mismo aviso ya salió hace un momento. Espera un minuto antes de repetirlo.',
    'That same notice just went out. Wait a minute before sending it again.',
  ],
  [
    'Nadie de ese grupo tiene las notificaciones activas. Revisa el grupo o la ciudad.',
    'Nobody in that group has notifications on. Check the group or the city.',
  ],
  // C-GANAR-POR-TIEMPO
  [
    'Ganar por tiempo todavía no está disponible en tu zona.',
    'Earn by Time isn’t available in your area yet.',
  ],
  // C-CASOS-CAPTURAS
  ['Falta la captura.', 'The screenshot is missing.'],
  [
    'La captura pesa demasiado. El máximo es 10 MB.',
    'The screenshot is too large. The limit is 10 MB.',
  ],
  ['Adjunta una imagen JPG, PNG o WebP.', 'Attach a JPG, PNG or WebP image.'],
  // C-CAMILA-REPORTE-CONVERSADO: la captura en el borrador del chat.
  [
    'Esa captura ya no está disponible. Adjúntala otra vez.',
    'That screenshot is no longer available. Attach it again.',
  ],
  [
    'Hoy no podemos recibir más capturas. Cuéntanos qué pasó con palabras y el reporte queda igual.',
    'We can’t take more screenshots today. Tell us what happened in words and the report still goes through.',
  ],
  ['Esa imagen ya no está disponible.', 'That image is no longer available.'],
  ['Esa imagen ya se envió.', 'That image was already sent.'],
  ['No encontramos ese reporte.', 'We couldn’t find that report.'],
  ['Ese tamaño de foto no existe.', 'That photo size doesn’t exist.'],
  [
    'Esa foto no es de tu negocio. Súbela otra vez.',
    'That photo isn’t from your business. Upload it again.',
  ],
  [
    'Esa foto no es de tu tienda. Súbela otra vez.',
    'That photo isn’t from your store. Upload it again.',
  ],
  ['Primero sube la foto completa.', 'Upload the full photo first.'],
  ['Ese tamaño de foto no cumple las medidas.', 'That photo size doesn’t meet the requirements.'],
  [
    'Tu activación para repartir Comida está en revisión. Te avisamos cuando esté lista.',
    'Your activation to deliver Food is under review. We’ll let you know when it’s ready.',
  ],
  [
    'Para repartir Comida te faltan papeles por aprobar (identidad, licencia o seguro). Revísalos en «Mis datos y vehículo».',
    'To deliver Food you still have documents pending approval (ID, license or insurance). Check them in “My details and vehicle.”',
  ],
  [
    'Tu vehículo todavía no está aprobado para repartir Comida. Revísalo en «Mis datos y vehículo».',
    'Your vehicle isn’t approved to deliver Food yet. Check it in “My details and vehicle.”',
  ],
  [
    'Tienes Comida apagado en tus servicios. Enciéndelo para recibir pedidos.',
    'Food is turned off in your services. Turn it on to receive orders.',
  ],
  [
    'Tu cuenta está en pausa para repartir Comida. Escríbenos desde Ayuda y lo revisamos.',
    'Your account is paused for Food deliveries. Write to us from Help and we’ll review it.',
  ],
  [
    'Comida no está disponible en tu zona en este momento.',
    'Food isn’t available in your area right now.',
  ],
  [
    'Tu cuenta todavía no está activada para repartir Comida. Escríbenos desde Ayuda y la revisamos.',
    'Your account isn’t activated to deliver Food yet. Write to us from Help and we’ll review it.',
  ],
  [
    'Comida no está disponible en esa zona: enciéndela antes de usar el catálogo para repartir.',
    'Food isn’t available in that area: turn it on before using the catalog for dispatch.',
  ],
  [
    'Esta foto está en HEIC, el formato del iPhone, y no la guardamos porque lleva tu ubicación. Mándala en JPG (en el iPhone: Ajustes → Cámara → Formatos → Más compatible) o haz una captura de pantalla.',
    'This photo is in HEIC, the iPhone format, and we don’t store it because it carries your location. Send it as JPG (on the iPhone: Settings → Camera → Formats → Most Compatible) or take a screenshot.',
  ],
  [
    'Una de las capturas ya no está. Vuelve a adjuntarla.',
    'One of the screenshots is gone. Attach it again.',
  ],
  ['Escribe un mensaje o adjunta una captura.', 'Write a message or attach a screenshot.'],
  ['Este enlace no es válido o ya venció.', 'This link isn’t valid or has expired.'],
  ['Esta captura ya no existe.', 'This screenshot no longer exists.'],
  // C-GERENTE-TICKETS
  ['No autorizado.', 'Not authorized.'],
  // C-FLEX-INVITAR-CONDUCTOR
  ['Escribe el celular o el correo del conductor.', 'Enter the driver’s phone or email.'],
  ['Esa invitación ya no está pendiente.', 'That invitation is no longer pending.'],
  ['Esta invitación no existe.', 'This invitation doesn’t exist.'],
  [
    'Esa invitación no es tuya o ya no está pendiente.',
    'That invitation isn’t yours or is no longer pending.',
  ],
  // C-PAGO-PICO
  [
    'El presupuesto del día tiene que alcanzar al menos para un pago.',
    'The daily budget has to cover at least one payment.',
  ],
  // C-TELEFONO-VUELTA
  ['No hace falta confirmar tu teléfono ahora.', 'You don’t need to confirm your phone right now.'],
  ['Espera un minuto para pedir otro código.', 'Wait a minute before requesting another code.'],
  // C-TELEFONO-AL-REGISTRARSE y C-TELEFONO-TOPES
  [
    'Escribe tu número de celular para mandarte el código.',
    'Enter your cell phone number so we can text you the code.',
  ],
  [
    'Ese número ya recibió varios códigos hoy. Inténtalo mañana o escribe a soporte.',
    'That number already got several codes today. Try again tomorrow or contact support.',
  ],
  [
    'Se pidieron demasiados códigos desde esta conexión. Inténtalo más tarde o escribe a soporte.',
    'Too many codes were requested from this connection. Try again later or contact support.',
  ],
  [
    'Confirma tu celular con el código que te mandamos por SMS para seguir.',
    'Confirm your cell phone with the code we texted you to continue.',
  ],
  [
    'Confirma tu celular con el código que te mandamos por SMS para conectarte.',
    'Confirm your cell phone with the code we texted you to go online.',
  ],
  // C-CAMBIAR-CELULAR
  [
    'Tu celular ya está confirmado. Para cambiarlo, entra a Configuración y toca «Cambiar número».',
    'Your cell phone is already confirmed. To change it, go to Settings and tap “Change number”.',
  ],
  [
    'Cambiaste tu celular varias veces hoy. Inténtalo mañana o escribe a soporte.',
    'You changed your cell phone several times today. Try again tomorrow or contact support.',
  ],
  [
    'Hoy ya no podemos mandarte un código a ese número. Cambia tu celular mañana o escribe a soporte.',
    'We can’t send a code to that number today. Change your cell phone tomorrow or contact support.',
  ],
  [
    'Desconéctate antes de cambiar tu número de celular.',
    'Go offline before changing your cell phone number.',
  ],
  ['Escribe tu número de celular.', 'Enter your cell phone number.'],
  // C-CODIGO-CANALES
  [
    'Ahora no podemos mandarte el código por SMS. Escribe a soporte.',
    'We can’t text you the code right now. Please contact support.',
  ],
  [
    'Ahora no podemos mandarte el código. Inténtalo en unos minutos o escribe a soporte.',
    'We can’t send you the code right now. Try again in a few minutes or contact support.',
  ],
  [
    'No pudimos mandar el código. Inténtalo en unos minutos o escribe a soporte.',
    'We couldn’t send the code. Try again in a few minutes or contact support.',
  ],
  ['Espera un momento para pedir otro código.', 'Wait a moment before requesting another code.'],
  ['Esa cuenta ya tiene su celular confirmado.', 'That account’s cell phone is already confirmed.'],
  [
    'Esa cuenta no tiene celular: la persona tiene que escribirlo en la app.',
    'That account has no cell phone: the person has to enter it in the app.',
  ],
  [
    'A esa cuenta ya se le mandaron varios códigos hace poco o hoy. Inténtalo más tarde.',
    'That account was already sent several codes recently or today. Try again later.',
  ],
  ['Ahora el código no sale por ningún canal.', 'The code can’t go out on any channel right now.'],
  [
    'A esa cuenta hoy no se le puede pedir el código (su país lo tiene apagado o su número no recibe).',
    'That account can’t be asked for the code today (it’s turned off in their country or their number doesn’t receive it).',
  ],
  ['Esa cuenta no existe.', 'That account doesn’t exist.'],
  [
    'Pediste demasiados códigos hoy. Inténtalo mañana o escribe a soporte.',
    'You requested too many codes today. Try again tomorrow or contact support.',
  ],
  [
    'No pudimos mandar el SMS. Inténtalo en unos minutos o escribe a soporte.',
    'We couldn’t send the text. Try again in a few minutes or contact support.',
  ],
  ['Ese código ya venció. Pide uno nuevo.', 'That code has expired. Request a new one.'],
  [
    'El código no coincide. Revísalo e inténtalo otra vez.',
    'That code doesn’t match. Check it and try again.',
  ],
  [
    'Bienvenido de vuelta. Confirma tu teléfono con el código que te mandamos por SMS.',
    'Welcome back. Confirm your phone with the code we text you.',
  ],
  // C-OPCIONES-ANIDADAS
  [
    'Una opción solo puede abrir otro grupo del plato, de un solo nivel.',
    'An option can only open another group of the same item, one level deep.',
  ],
  // Divoox Rewards · Fase 2
  ['El modo sombra está apagado.', 'Shadow mode is off.'],
  // C-MENU-HORARIO
  [
    'Uno de los platos solo se sirve en otro horario. Revisa tu carrito.',
    'One of the items is only served at another time. Check your cart.',
  ],
  [
    'Una franja no puede empezar y terminar a la misma hora.',
    'A time window can’t start and end at the same time.',
  ],
  ['Hora como 07:30.', 'Time like 07:30.'],
  // C-MENU-PLANILLA
  [
    'La planilla necesita al menos una columna de nombre y una de precio. Descarga la plantilla para ver el formato.',
    'The sheet needs at least a name column and a price column. Download the template to see the format.',
  ],
  [
    'Este correo ya pertenece a una cuenta que no es de revisión. No se modificó ninguna cuenta.',
    'This email belongs to an account that was not created for review. No accounts were changed.',
  ],
  [
    'Otra solicitud creó estas cuentas. Vuelve a consultar; no se cambiaron sus contraseñas.',
    'Another request created these accounts. Check again; their passwords were not changed.',
  ],
  ['Cuenta de revisión desconocida.', 'Unknown reviewer account.'],
  [
    'Primero crea o revisa esta cuenta de revisión.',
    'Create or check this reviewer account first.',
  ],

  ['Este pedido ya se entregó.', 'This order was already delivered.'],
  [
    'El restaurante no está recibiendo pedidos en este momento. Intenta en unos minutos.',
    'This restaurant isn’t taking orders right now. Try again in a few minutes.',
  ],
  [
    'Falta la clave de la solicitud. Actualiza la app.',
    'This request is missing its key. Please update the app.',
  ],
  ['Este viaje ya no está asignado a ti.', 'This trip is no longer assigned to you.'],
  [
    'Esta carrera ya no es tuya. No vayas a la recogida.',
    'This ride is no longer yours. Don’t go to the pickup.',
  ],
  [
    'Este envío ya no es tuyo. No vayas a la recogida.',
    'This delivery is no longer yours. Don’t go to the pickup.',
  ],
  ['Otro conductor ya tomó este viaje.', 'Another driver already took this trip.'],
  ['Este viaje ya no se puede soltar.', 'This trip can no longer be released.'],
  [
    'El código no coincide. Pídeselo otra vez a tu pasajero.',
    'The code doesn’t match. Ask your rider for it again.',
  ],
  [
    'Este paso ya no corresponde. Actualiza la pantalla.',
    'This step no longer applies. Refresh the screen.',
  ],
  [
    'Algo salió mal de nuestro lado. Ya lo estamos revisando.',
    'Something went wrong on our end. We’re already looking into it.',
  ],
  ['La base está ocupada, reintentando.', 'We’re very busy right now. Retrying…'],
  ['Estamos con mucho movimiento. Reintentando…', 'We’re very busy right now. Retrying…'],
  [
    'Antes de conectarte, verifica tu identidad en «Mis datos y vehículo».',
    'Before going online, verify your identity in “My details and vehicle.”',
  ],
  ['Datos inválidos.', 'Invalid information.'],
  [
    'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
    'Photo storage isn’t available right now. Please try again later.',
  ],
  [
    'El almacén no está disponible en este momento. Intenta más tarde.',
    'Storage isn’t available right now. Please try again later.',
  ],
  ['El almacén no está disponible.', 'Storage isn’t available.'],
  ['El correo o la contraseña no coinciden.', 'The email or password is incorrect.'],
  // C-MENSAJES-ACCESO (24 nov 2026): cada caso de entrar y recuperar con su mensaje.
  [
    'Hiciste muchos intentos con este correo. Espera 15 minutos y vuelve a intentarlo.',
    'Too many tries with this email. Wait 15 minutes and try again.',
  ],
  [
    'Hubo demasiados intentos con correos sin cuenta desde esta conexión. Espera una hora o escríbenos a soporte.',
    'Too many tries with emails that have no account from this connection. Wait an hour or contact support.',
  ],
  ['No hay ninguna cuenta con ese correo.', 'There’s no account with that email.'],
  [
    'Por tu seguridad pausamos la entrada a esta cuenta por 15 minutos, después de varios intentos con la contraseña equivocada. Espera o recupera tu contraseña.',
    'For your security, we paused sign-in to this account for 15 minutes after several tries with the wrong password. Wait or reset your password.',
  ],
  [
    'Esta cuenta está cerrada. Si crees que es un error, escríbenos a soporte.',
    'This account is closed. If you think this is a mistake, contact support.',
  ],
  [
    'No pudimos confirmar que eres una persona. Espera unos segundos y vuelve a intentarlo.',
    'We couldn’t confirm you’re a person. Wait a few seconds and try again.',
  ],
  // C-ZONA-GUARDAR-SIN-PISAR (26 dic 2026).
  [
    'Escribe la latitud y la longitud del centro, las dos, o deja las dos vacías.',
    'Enter both the latitude and the longitude of the center, or leave both empty.',
  ],
  [
    'Una ciudad nueva necesita su nombre, su latitud y su longitud.',
    'A new city needs its name, latitude and longitude.',
  ],
  [
    'Esa zona horaria no existe. Escríbela con su nombre completo, como America/Chicago.',
    'That time zone does not exist. Type its full name, like America/Chicago.',
  ],
  [
    'Esta ciudad ya existe en otro país, y volver a guardarla no se lo cambia. No se guardó nada.',
    'This city already exists in another country, and saving it again doesn’t change that. Nothing was saved.',
  ],
  [
    'Esta ciudad ya cobra en otra moneda, y volver a guardarla no se la cambia. No se guardó nada.',
    'This city already charges in another currency, and saving it again doesn’t change it. Nothing was saved.',
  ],
  [
    'En Venezuela el estado no se puede quitar: de ahí sale dónde viven las cuentas de la ciudad. Guarda la ciudad con el estado correcto.',
    'In Venezuela the state can’t be removed: it decides where the city’s accounts live. Save the city with the correct state.',
  ],
  [
    'El código de la ciudad va como US-FL-MIAMI (país, estado, ciudad).',
    'The city code looks like US-FL-MIAMI (country, state, city).',
  ],
  [
    'Esa ciudad no existe todavía. El código de una ciudad nueva lleva tres partes: país, estado y ciudad, como US-FL-MIAMI.',
    'That city does not exist yet. The code of a new city has three parts: country, state and city, like US-FL-MIAMI.',
  ],
  [
    'El dueño todavía no tiene la verificación (KYC) aprobada.',
    'The owner’s identity verification hasn’t been approved yet.',
  ],
  ['El plato de regalo no está en tu menú.', 'The gift item isn’t on your menu.'],
  ['El porcentaje va de 0 a 20.', 'The percentage must be between 0 and 20.'],
  ['El precio va en centavos.', 'The price must be in cents.'],
  [
    'El restaurante acaba de cerrar. Intenta más tarde.',
    'The restaurant just closed. Please try again later.',
  ],
  [
    'El restaurante todavía no marcó el pedido como listo.',
    'The restaurant hasn’t marked the order as ready yet.',
  ],
  [
    'El restaurante ya está preparando tu pedido y no se puede cancelar. Si hay un problema, repórtalo y te ayudamos.',
    'The restaurant is already preparing your order, so it can’t be canceled. If something is wrong, report it and we’ll help you.',
  ],
  ['El retiro mínimo es de 10 dólares.', 'The minimum withdrawal is $10.'],
  [
    'Esa ciudad no existe. Créala primero en Zonas.',
    'That city doesn’t exist. Create it first in Zones.',
  ],
  ['Esa ciudad ya tiene franquicia.', 'That city already has a franchise.'],
  ['Esa cuenta no existe.', 'That account doesn’t exist.'],
  ['Ese restaurante no existe.', 'That restaurant doesn’t exist.'],
  ['Solo el dueño o un manager puede hacer esto.', 'Only the owner or a manager can do this.'],
  ['Esa reseña no existe.', 'That review doesn’t exist.'],
  [
    'Escribe el tipo de documento, sus últimos cuatro dígitos y el nombre de quien recibe.',
    'Enter the ID type, its last four digits and the name of the person receiving.',
  ],
  ['La fecha tiene que ser AAAA-MM-DD.', 'The date must be YYYY-MM-DD.'],
  [
    'Esa persona todavía no tiene cuenta de comercio en Divoox: pídele que se registre en el panel primero.',
    'That person doesn’t have a merchant account on Divoox yet: ask them to sign up in the panel first.',
  ],
  ['Ya eres el dueño.', 'You are already the owner.'],
  [
    'Esa persona ya pertenece a otro restaurante.',
    'That person already belongs to another restaurant.',
  ],
  ['Ese cupón no existe o ya no está activo.', 'That coupon doesn’t exist or is no longer active.'],
  ['Ese cupón ya venció.', 'That coupon has expired.'],
  ['Ya tienes el envío gratis con Divoox Plus.', 'You already get free delivery with Divoox Plus.'],
  ['Ese cupón es de otro restaurante.', 'That coupon is for another restaurant.'],
  ['Ese cupón no vale en tu ciudad.', 'That coupon isn’t valid in your city.'],
  ['Tu pedido no llega al mínimo de ese cupón.', 'Your order doesn’t reach that coupon’s minimum.'],
  ['Ese cupón ya se agotó.', 'That coupon has run out.'],
  ['Ya usaste ese cupón.', 'You already used that coupon.'],
  ['Ese cupón es solo para tu primer pedido.', 'That coupon is only for your first order.'],
  ['El porcentaje no puede pasar de 100.', 'The percentage can’t exceed 100.'],
  ['La fecha de vencimiento no es válida.', 'The expiration date isn’t valid.'],
  ['Ya existe un cupón con ese código.', 'A coupon with that code already exists.'],
  [
    'Ya tienes el máximo de direcciones guardadas. Borra una para agregar otra.',
    'You already have the maximum number of saved addresses. Delete one to add another.',
  ],
  [
    'Divoox todavía no recibe pedidos en este país.',
    'Divoox isn’t taking orders in this country yet.',
  ],
  [
    'La moneda de esta zona no coincide con la del país. Escríbenos a soporte.',
    'This area’s currency doesn’t match the country’s. Please contact support.',
  ],
  [
    'El pago con tarjeta todavía no está disponible en este país.',
    'Card payment isn’t available in this country yet.',
  ],
  // C-COMIDA-VE-QUIEN-PAGA: la palanca «¿Quién paga qué en la comida?».
  [
    'En Estados Unidos la comida se cobra con tarjeta como siempre: esta palanca no aplica.',
    'In the United States food is charged by card as always: this setting doesn’t apply.',
  ],
  [
    'Este país no usa el pago directo de la comida al restaurante: esta palanca no aplica.',
    'This country doesn’t use direct food payment to the restaurant: this setting doesn’t apply.',
  ],
  [
    'Este país todavía no tiene las tarifas de comida escritas: abre Comida en una ciudad primero.',
    'This country doesn’t have its food rates set yet: open Food in a city first.',
  ],
  [
    'Rige una política de comisión de restaurantes para todos los países: ciérrala en Finanzas → Políticas y vuelve a intentarlo.',
    'A restaurant commission policy for all countries is in effect: close it in Finance → Policies and try again.',
  ],
  [
    'La tarifa de servicio mínima no puede ser mayor que la máxima.',
    'The minimum service fee can’t be higher than the maximum.',
  ],
  [
    'Para cobrarle comisión al restaurante escribe la referencia de la revisión legal aprobada (al menos 10 letras).',
    'To charge the restaurant a commission, enter the reference of the approved legal review (at least 10 characters).',
  ],
  [
    'Este país todavía no acepta pago en efectivo.',
    'This country doesn’t accept cash payment yet.',
  ],
  [
    'Este país todavía no acepta transferencia al repartidor.',
    'This country doesn’t accept transfers to the driver yet.',
  ],
  [
    'Tienes un saldo pendiente con Divoox. Escríbenos a soporte para resolverlo antes de pedir.',
    'You have an outstanding balance with Divoox. Contact support to resolve it before ordering.',
  ],
  [
    'Te falta saldo para la comisión de este pedido. Recarga y vuelve a intentar.',
    'You don’t have enough balance for this order’s fee. Top up and try again.',
  ],
  [
    'Llegaste al tope de efectivo del día. Concilia o recarga para seguir con pedidos en efectivo.',
    'You reached today’s cash limit. Settle or top up to keep taking cash orders.',
  ],
  ['Ese pedido no se cobra en mano.', 'That order isn’t paid in person.'],
  [
    'Este país no tiene tarifas escritas: no se puede encender ningún método de pago.',
    'This country has no fees set: no payment method can be turned on.',
  ],
  [
    'Este país no tiene sus topes escritos: no se puede encender ningún método de pago.',
    'This country has no limits set: no payment method can be turned on.',
  ],
  [
    'Este país todavía no tiene sus tarifas y topes escritos: la ciudad no se puede activar.',
    'This country doesn’t have its fees and limits set yet: the city can’t be activated.',
  ],
  [
    'El precio de una opción pasa del máximo permitido.',
    'An option’s price is over the allowed maximum.',
  ],
  ['La propina pasa del máximo permitido.', 'The tip is over the allowed maximum.'],
  ['Esa propina está fuera de lo permitido.', 'That tip is outside the allowed range.'],
  [
    'Ese país no tiene sus topes escritos todavía.',
    'That country doesn’t have its limits set yet.',
  ],
  [
    'El monto del cupón pasa del máximo permitido.',
    'The coupon amount is over the allowed maximum.',
  ],
  ['Ese caso no existe.', 'That case doesn’t exist.'],
  ['Esa acción no está permitida en este caso.', 'That action isn’t allowed for this case.'],
  [
    'En ese caso no hay una respuesta que haya salido sola y falte corregir.',
    'That case has no automatic reply left to correct.',
  ],
  ['Ese caso ya está resuelto.', 'That case is already resolved.'],
  ['Ese caso no puede pasar a esa ciudad.', 'That case can’t be moved to that city.'],
  [
    'Esa respuesta ya no vale: el caso cambió. Vuelve a abrirlo.',
    'That reply is no longer valid: the case changed. Open it again.',
  ],
  ['Alguien ya decidió sobre esa respuesta.', 'Someone already decided on that reply.'],
  [
    'Esta marca no se quita: el sistema vio que la gerencia escribió dentro de la app.',
    'This mark can’t be removed: the system saw the manager write inside the app.',
  ],
  ['Escribe qué pasó y con qué evidencia.', 'Write what happened and what evidence you have.'],
  [
    'Ese comprobante ya se usó para este punto de venta. Escribe el número del pago nuevo.',
    'That receipt was already used for this point of sale. Enter the new payment’s number.',
  ],
  ['Ese código no existe.', 'That code doesn’t exist.'],
  [
    'Solo el dueño puede cambiar los datos del restaurante.',
    'Only the owner can change the restaurant’s details.',
  ],
  [
    'La propina extra con tarjeta es solo para pedidos pagados con tarjeta.',
    'An extra card tip is only for orders paid by card.',
  ],
  [
    'Este pedido se cobra en mano: no se puede dejar sin entregarlo. Si el cliente no aparece, toca «El cliente no pagó».',
    'This order is paid in person: it can’t be left without handing it over. If the customer doesn’t show up, tap “The customer didn’t pay.”',
  ],
  [
    // C-CLIENTE-AUSENTE (13 nov 2026).
    'Este pedido se cobra en mano: si el cliente no aparece, toca «El cliente no pagó».',
    'This order is paid in person: if the customer doesn’t show up, tap “The customer didn’t pay.”',
  ],
  ['Ya confirmaste el cobro de este pedido.', 'You already confirmed the payment for this order.'],
  [
    'Este pedido se pagó en mano al repartidor: no hay cobro con tarjeta que devolver. Soporte coordina la devolución con el repartidor o el restaurante.',
    'This order was paid in hand to the driver: there is no card charge to refund. Support arranges the refund with the driver or the restaurant.',
  ],
  [
    'Primero registra lo que pagaste al restaurante y el importe del ticket.',
    'First record what you paid the restaurant and the amount on the receipt.',
  ],
  ['Este pedido no se paga en el local.', 'This order is not paid at the restaurant.'],
  [
    'Registra el pago cuando estés en el restaurante.',
    'Record the payment when you are at the restaurant.',
  ],
  ['Ya registraste el pago de este pedido.', 'You already recorded the payment for this order.'],
  [
    'Este pedido no tiene una transferencia por verificar.',
    'This order has no transfer waiting to be checked.',
  ],
  [
    'Ya pagaste la comida de este pedido: entrégalo, o escribe a soporte si no puedes seguir.',
    'You already paid for the food on this order: deliver it, or contact support if you can’t continue.',
  ],
  [
    'Confirma el cobro cuando estés con el cliente.',
    'Confirm the payment when you’re with the customer.',
  ],
  ['El monto no es válido.', 'The amount isn’t valid.'],
  ['Ese punto de venta no existe.', 'That sales point doesn’t exist.'],
  [
    'Las recargas en puntos de venta no están activas en este país.',
    'Sales-point top-ups aren’t active in this country.',
  ],
  ['La recarga está fuera de los límites permitidos.', 'The top-up is outside the allowed limits.'],
  [
    'Ese punto de venta no tiene saldo suficiente.',
    'That sales point doesn’t have enough balance.',
  ],
  [
    'Ese código ya se canjeó: no se puede anular.',
    'That code was already redeemed: it can’t be voided.',
  ],
  // C-INGLES-LIMITE (2 dic 2026): los que se colaban en español (el candado no miraba sus archivos).
  ['Esa campana no existe.', 'That campaign doesn’t exist.'],
  ['Fecha inválida.', 'Invalid date.'],
  ['Escribe el motivo del cambio.', 'Write the reason for the change.'],
  ['El PIN tiene 4 números.', 'The PIN has 4 digits.'],
  [
    'La columna de paquetes debe ser un número entero entre 1 y 50.',
    'The packages column must be a whole number between 1 and 50.',
  ],
  ['Latitud o longitud no numéricas.', 'Latitude or longitude isn’t a number.'],
  ['El peso debe ser un número en gramos.', 'The weight must be a number in grams.'],
  [
    'El cobro debe ser un monto, por ejemplo 25.00.',
    'The amount to collect must be a number, for example 25.00.',
  ],
  ['La meta termina antes de empezar.', 'The goal ends before it starts.'],
  ['Una meta dura como mucho 31 días.', 'A goal lasts 31 days at most.'],
  ['El bono no puede ser mayor que el presupuesto.', 'The bonus can’t be larger than the budget.'],
  [
    'Ese papel no está en la lista de papeles que se pueden pedir.',
    'That document isn’t on the list of documents that can be requested.',
  ],
  ['Solo en el sitio de pruebas.', 'Only on the test site.'],
  ['no autorizado', 'not authorized'],
  ['Sin almacén (BUCKET).', 'No storage (BUCKET).'],
  ['Falta el día (AAAA-MM-DD).', 'The day is missing (YYYY-MM-DD).'],
  // C-INGLES-LIMITE: el freno de intentos por dirección (salía en español en la app en inglés).
  [
    'Demasiados intentos. Espera un momento y vuelve a probar.',
    'Too many attempts. Wait a moment and try again.',
  ],
  [
    'Demasiados intentos. Espera una hora y vuelve a intentar.',
    'Too many attempts. Wait an hour and try again.',
  ],
  [
    'Pediste muchos códigos seguidos. Espera una hora y vuelve a intentar, o escríbele a Divoox.',
    'You asked for too many codes in a row. Wait an hour and try again, or contact Divoox.',
  ],
  ['Llegaste al máximo de recargas de esta semana.', 'You reached this week’s top-up limit.'],
  ['Ese código no sirve o ya se usó.', 'That code isn’t valid or was already used.'],
  // C-MOTIVO-CODIGO-RECARGA
  [
    'No encontramos ese código de recarga. Revísalo: esta casilla es solo para los códigos de un punto de venta.',
    'We couldn’t find that top-up code. Check it: this box is only for codes from a point of sale.',
  ],
  [
    'Ese código de recarga fue anulado. Pide otro en el punto de venta donde lo compraste.',
    'That top-up code was canceled. Ask for another one at the point of sale where you bought it.',
  ],
  [
    'Ese código de recarga es de otra moneda y no sirve para tu saldo. Pide uno en la moneda de tu cuenta.',
    'That top-up code is in another currency and doesn’t work for your balance. Ask for one in your account’s currency.',
  ],
  [
    'Las recargas con tarjeta no están activas en este país.',
    'Card top-ups aren’t active in this country.',
  ],
  // C-PAGO-A-CELULAR (Perú): la billetera del conductor.
  ['Esa billetera no está disponible en tu país.', 'That wallet isn’t available in your country.'],
  [
    'Escribe el celular de tu billetera: nueve cifras que empiezan por 9.',
    'Enter your wallet’s mobile number: nine digits starting with 9.',
  ],
  ['Tu cuenta no es de un punto de venta.', 'Your account isn’t a sales point.'],
  ['La contraseña no es correcta.', 'That password isn’t correct.'],
  ['Escribe tu contraseña.', 'Enter your password.'],
  ['Escribe el nombre del titular.', 'Enter the account holder’s name.'],
  ['Escribe el número de la cuenta o el teléfono.', 'Enter the account number or phone number.'],
  ['Esa cuenta de cobro no existe.', 'That payout account doesn’t exist.'],
  [
    'Solo se devuelve dinero de un pedido entregado y cobrado.',
    'Refunds apply only to delivered and charged orders.',
  ],
  ['La devolución supera lo que pagó el cliente.', 'The refund exceeds what the customer paid.'],
  ['Este pedido no tuvo repartidor.', 'This order had no driver.'],
  ['Stripe no está configurado.', 'Stripe is not configured.'],
  [
    'Esa dirección está fuera del área de entrega de este restaurante.',
    'That address is outside this restaurant’s delivery area.',
  ],
  ['Esa foto no corresponde.', 'That photo isn’t valid here.'],
  ['Esa foto no es válida. Vuelve a subirla.', 'That photo isn’t valid. Please upload it again.'],
  ['Falta la foto. Tómala y vuelve a intentar.', 'The photo is missing. Take it and try again.'],
  [
    'El restaurante está cerrado a esta hora. Mira a qué hora abre.',
    'The restaurant is closed at this hour. Check when it opens.',
  ],
  [
    'Un turno no puede abrir y cerrar a la misma hora.',
    'A shift can’t open and close at the same time.',
  ],
  ['Ese plato no existe.', 'That item doesn’t exist.'],
  ['El mínimo no puede ser mayor que el máximo.', 'The minimum can’t be greater than the maximum.'],
  ['Una de las opciones ya no está disponible.', 'One of the options is no longer available.'],
  ['Una de las opciones no es de este plato.', 'One of the options doesn’t belong to this item.'],
  ['Escribe el nombre del grupo.', 'Enter the group name.'],
  ['Escribe el nombre de la opción.', 'Enter the option name.'],
  ['Cada grupo necesita al menos una opción.', 'Each group needs at least one option.'],
  ['Hora como 09:30.', 'A time like 09:30.'],
  ['Hora como 22:00.', 'A time like 22:00.'],
  [
    'El PIN no es correcto. Pídeselo a quien recibe el pedido: está en su app.',
    'That PIN isn’t right. Ask the person receiving the order: it’s in their app.',
  ],
  [
    'No pudimos cobrar en este momento. Intenta otra vez.',
    'We couldn’t charge the card right now. Try again.',
  ],
  ['Este pedido ya no tiene nada que decidir.', 'There’s nothing left to decide on this order.'],
  ['Este pedido ya cambió de estado.', 'This order already changed status.'],
  ['Este pedido ya no se puede cancelar.', 'This order can no longer be canceled.'],
  ['No pudimos hacer la devolución en este momento.', 'We couldn’t process the refund right now.'],
  ['Stripe no confirmó la devolución.', 'Stripe didn’t confirm the refund.'],
  // C-DEVOLUCION-SIN-ID
  [
    'Stripe no confirmó la devolución. Intenta otra vez: el reintento nunca devuelve dos veces.',
    'Stripe didn’t confirm the refund. Try again: retrying never refunds twice.',
  ],
  [
    'Stripe no aceptó la devolución. Revisa el monto y el cobro en Stripe.',
    'Stripe didn’t accept the refund. Check the amount and the charge in Stripe.',
  ],
  [
    'Elige el producto que quieres si este no está (otro distinto).',
    'Choose the product you want if this one is out (a different one).',
  ],
  [
    'El reemplazo que elegiste ya no está disponible. Elige otro o cambia qué hacer si falta.',
    'The replacement you chose is no longer available. Choose another one or change what to do if it’s out.',
  ],
  [
    'Este pedido ya salió o ya cambió de estado: no se puede quitar un plato.',
    'This order already went out or changed status: an item can’t be removed.',
  ],
  ['Ya avisaste de un plato en este pedido.', 'You already flagged an item on this order.'],
  ['Ese plato no está en este pedido.', 'That item isn’t on this order.'],
  [
    'Espera a que el cliente decida sobre el plato que falta.',
    'Wait for the customer to decide about the missing item.',
  ],
  [
    'Ya hay un repartidor en camino: el tiempo no se puede cambiar. Avísale por la app si va a tardar.',
    'A driver is already on the way: the time can’t be changed. Let them know in the app if it’ll take longer.',
  ],
  [
    'Ese código no es de este pedido. Escanea el de la pantalla del restaurante.',
    'That code isn’t for this order. Scan the one on the restaurant’s screen.',
  ],
  [
    'Primero avisa que el cliente no aparece y espera 5 minutos.',
    'First report that the customer isn’t there and wait 5 minutes.',
  ],
  ['Todavía no estás en la puerta del cliente.', 'You’re not at the customer’s door yet.'],
  ['Escribe dónde dejaste el pedido.', 'Write where you left the order.'],
  [
    'Este pedido ya no está activo: el chat se cerró.',
    'This order is no longer active: the chat is closed.',
  ],
  [
    'Ya recogiste el pedido: ahora hay que entregarlo. Si tienes un problema, repórtalo.',
    'You already picked up the order: now it has to be delivered. If there’s a problem, report it.',
  ],
  ['Este pedido no está contigo.', 'This order isn’t assigned to you.'],
  ['Para pausar, primero tienes que estar conectado.', 'To pause, you need to be online first.'],
  ['El restaurante no tiene ubicación en el mapa.', 'The restaurant has no map location.'],
  [
    'Necesitamos tu ubicación para confirmar que estás en el lugar. Revisa que el GPS esté encendido.',
    'We need your location to confirm you’re there. Check that your GPS is on.',
  ],
  [
    'Todavía no estás en el restaurante. Acércate y vuelve a tomar la foto.',
    'You’re not at the restaurant yet. Get closer and take the photo again.',
  ],
  [
    'El repartidor todavía no tomó la foto del pedido. Pídele que la tome en su app.',
    'The driver hasn’t taken the photo of the order yet. Ask them to take it in their app.',
  ],
  [
    'Todavía no llegas a la dirección de entrega. El botón se activa cuando estés en la puerta.',
    'You haven’t reached the delivery address yet. The button turns on when you’re at the door.',
  ],
  [
    'Necesitamos tu ubicación para darte esta entrega. Revisa que el GPS esté encendido.',
    'We need your location to give you this delivery. Check that your GPS is on.',
  ],
  [
    'En una entrega de práctica no hay excepción de ubicación: acércate al punto.',
    'A practice delivery has no location exception: move closer to the point.',
  ],
  [
    'Todavía no confirmamos tu ubicación en la puerta. Espera unos segundos con el GPS encendido o pide la excepción a soporte.',
    'We haven’t confirmed your location at the door yet. Wait a few seconds with GPS on, or request the exception from support.',
  ],
  ['Este pedido no tiene una excepción pendiente.', 'This order has no pending exception.'],
  ['Este pedido no está en marcha contigo.', 'This order isn’t in progress with you.'],
  [
    'La verificación de antecedentes se activa muy pronto. Te avisamos en la app.',
    'Background checks are coming very soon. We’ll let you know in the app.',
  ],
  [
    'No pudimos conectar con la verificación de antecedentes. Intenta más tarde.',
    'We couldn’t reach the background check service. Try again later.',
  ],
  ['No tienes ninguna foto de control pendiente.', 'You have no identity check photo pending.'],
  ['Primero toma la foto de frente.', 'Take the photo facing the camera first.'],
  [
    'Actualizamos los términos para conductores. Léelos y acéptalos para conectarte.',
    'We updated the terms for drivers. Read and accept them to go online.',
  ],
  [
    'Esa no es la versión vigente de los términos. Vuelve a abrir la app.',
    'That isn’t the current version of the terms. Open the app again.',
  ],
  [
    'Este pedido no es una recogida lista para entregar.',
    'This order isn’t a pickup ready to hand over.',
  ],
  [
    'El PIN no es correcto. Pídeselo al cliente: está en su app.',
    'The PIN isn’t correct. Ask the customer: it’s in their app.',
  ],
  [
    'Revisa el documento de quien recibe y confirma que es mayor de 21 antes de entregar.',
    'Check the recipient’s ID and confirm they’re 21 or older before handing it over.',
  ],
  [
    'Este pedido tiene productos para mayores de 21: entrégalo en mano y revisa el documento.',
    'This order has 21+ items: hand it over in person and check the ID.',
  ],
  [
    'Este pedido se recoge en el local: no lleva dirección.',
    'This order is picked up in store: it has no delivery address.',
  ],
  [
    'El repartidor ya salió con tu pedido: ya no se puede cambiar la dirección. Escríbele por el chat.',
    'The driver already left with your order: the address can’t be changed now. Message them in the chat.',
  ],
  [
    'La propina extra se agrega cuando el pedido ya fue entregado.',
    'The extra tip can be added once the order is delivered.',
  ],
  ['Ya agregaste una propina a este pedido.', 'You already added a tip to this order.'],
  [
    'La propina extra se puede agregar hasta 7 días después de la entrega.',
    'The extra tip can be added up to 7 days after delivery.',
  ],
  [
    'No encontramos una tarjeta guardada para cobrar la propina.',
    'We couldn’t find a saved card to charge the tip.',
  ],
  [
    'No pudimos cobrar la propina con tu tarjeta guardada. Intenta más tarde.',
    'We couldn’t charge the tip to your saved card. Try again later.',
  ],
  ['Escribe la dirección de entrega.', 'Enter the delivery address.'],
  // C-REGALAR-PEDIDO
  [
    'Un regalo se entrega a domicilio, no se recoge.',
    'A gift is delivered to a door; it can’t be picked up.',
  ],
  ['Escribe el celular de quien recibe.', 'Enter the recipient’s mobile number.'],
  ['Escribe el nombre de quien recibe.', 'Enter the recipient’s name.'],
  [
    'El envío cambia con la nueva dirección. Acepta el nuevo total para aplicarla.',
    'The delivery fee changes with the new address. Accept the new total to apply it.',
  ],
  [
    'El total cambió. Revisa tu carrito y vuelve a intentar.',
    'The total changed. Check your cart and try again.',
  ],
  ['Escribe el motivo.', 'Enter the reason.'],
  [
    'Este vehículo está retirado; no se puede cambiar.',
    'This vehicle is retired; it can’t be changed.',
  ],
  ['Elige qué foto estás subiendo.', 'Choose which photo you are uploading.'],
  ['Escribe la marca.', 'Enter the make.'],
  ['Escribe el color.', 'Enter the color.'],
  [
    'Escribe el motivo (por ejemplo: prueba piloto con el equipo).',
    'Enter the reason (for example: pilot test with the team).',
  ],
  [
    'Este pedido no tiene repartidor asignado o ya salió.',
    'This order has no driver assigned or already left.',
  ],
  ['Esa cuenta no existe.', 'That account doesn’t exist.'],
  [
    'Esa liquidación no existe o ya se cobró.',
    'That settlement doesn’t exist or was already charged.',
  ],
  ['Stripe no muestra ese cobro como capturado.', 'Stripe doesn’t show that charge as captured.'],
  ['Ese abono fallido no existe.', 'That failed payout doesn’t exist.'],
  // C-INSTALADOR-VIEJO: el instalador directo viejo de Driver pasa a Google Play.
  [
    'Hay una versión nueva de Divoox Driver. Actualízala desde Google Play (busca «Divoox Driver») para recibir viajes y avisos.',
    'There’s a new version of Divoox Driver. Update it from Google Play (search “Divoox Driver”) to get requests and notifications.',
  ],
  [
    'Esta versión de Divoox Driver ya no funciona. Instala la nueva desde Google Play (busca «Divoox Driver») para seguir recibiendo viajes.',
    'This version of Divoox Driver no longer works. Install the new one from Google Play (search “Divoox Driver”) to keep getting requests.',
  ],
  [
    'Hay una versión nueva de la app. Actualízala desde la App Store o TestFlight para seguir.',
    'There is a new version of the app. Update it from the App Store or TestFlight to continue.',
  ],
  [
    'Hay una versión nueva de la app. Actualízala desde la tienda para seguir.',
    'There is a new version of the app. Update it from the store to continue.',
  ],
  [
    'Demasiados intentos con el PIN. Pídele al cliente que confirme la entrega desde su app o escribe a soporte.',
    'Too many PIN attempts. Ask the customer to confirm the delivery from their app, or contact support.',
  ],
  // C-PIN-SIN-FOTO
  [
    'Este pedido se entrega en mano con el PIN del cliente. Pídeselo y escríbelo para entregar.',
    'This order is handed over in person with the customer’s PIN. Ask them for it and enter it to deliver.',
  ],
  [
    'No pudimos actualizar el cobro con el nuevo total. La dirección no cambió; intenta de nuevo.',
    'We couldn’t update the charge to the new total. The address didn’t change; try again.',
  ],
  [
    'Esa foto de control no existe o no se tomó.',
    'That check photo doesn’t exist or wasn’t taken.',
  ],
  [
    'Antes de conectarte, tómate la foto de control: es rápida y confirma que eres tú.',
    'Before going online, take the identity check photo: it’s quick and confirms it’s you.',
  ],
  [
    'Las llamadas todavía no están activas. Escríbele por el chat del pedido.',
    'Calls aren’t active yet. Message them through the order chat.',
  ],
  ['Todavía no hay repartidor asignado.', 'No driver has been assigned yet.'],
  [
    'Agrega tu número de celular en tu cuenta para poder llamar.',
    'Add your mobile number to your account to be able to call.',
  ],
  [
    'La otra persona no tiene celular registrado. Escríbele por el chat del pedido.',
    'The other person has no mobile number on file. Message them through the order chat.',
  ],
  [
    'La llamada no está disponible en este pedido. Escríbele por el chat del pedido.',
    'Calling isn’t available for this order. Message them through the order chat.',
  ],
  [
    'No pudimos conectar la llamada. Intenta otra vez o escribe por el chat.',
    'We couldn’t connect the call. Try again or use the chat.',
  ],
  [
    'Antes de abrir, completa la lista de activación: te falta algo (mírala en «Mi comercio»).',
    'Before opening, complete the activation checklist: something is missing (see “My business”).',
  ],
  ['Esa foto no existe.', 'That photo doesn’t exist.'],
  ['Esa franquicia no existe.', 'That franchise doesn’t exist.'],
  ['Esa postulación no existe.', 'That application doesn’t exist.'],
  ['Ese video está retirado y no se puede usar.', 'That video has been retired and can’t be used.'],
  ['Esa tarjeta no existe.', 'That card doesn’t exist.'],
  ['Esa verificación no está pendiente.', 'That verification isn’t pending.'],
  [
    'Esa verificación no la aprobó la revisión automática o ya se corrigió.',
    'The automatic check didn’t approve that verification, or it was already corrected.',
  ],
  // C-CORREGIR-NOMBRE
  ['Esa cuenta ya tiene ese nombre.', 'That account already has that name.'],
  [
    'Su identidad ya está aprobada: ese nombre lo corrige el equipo de Divoox.',
    'Their identity is already approved: the Divoox team fixes that name.',
  ],
  [
    'A esta cuenta ya se le corrigió el nombre varias veces hoy. Inténtalo mañana.',
    'This account’s name was already fixed several times today. Try again tomorrow.',
  ],
  [
    'Alguien cambió ese nombre hace un momento. Vuelve a abrir la ficha.',
    'Someone changed that name a moment ago. Open the file again.',
  ],
  ['Esa zona no existe.', 'That zone doesn’t exist.'],
  [
    'La forma de pago de este viaje fijo ya no está disponible en tu ciudad. Elige otra.',
    'This regular ride’s payment method is no longer available in your city. Choose another.',
  ],
  [
    'Tu Saldo Divoox no alcanza para todo el viaje. Elige cómo pagas el resto.',
    'Your Divoox Balance doesn’t cover the whole ride. Choose how you pay the rest.',
  ],
  [
    'En tu ciudad no se puede dividir el pago. Paga todo por Pago Móvil.',
    'Splitting the payment isn’t available in your city. Pay it all by Pago Móvil.',
  ],
  [
    'Esa forma de pago no existe en el país de esta ciudad.',
    'That payment method doesn’t exist in this city’s country.',
  ],
  [
    'La ciudad tiene que quedar con al menos una forma de pago encendida.',
    'The city has to keep at least one payment method turned on.',
  ],
  // C-WHATSAPP-FALTA
  [
    'Esa es la zona de revisión de las tiendas: ahí no se manda nada.',
    'That is the app store review zone: nothing is sent there.',
  ],
  ['Esa ciudad no existe o no está activa.', 'That city doesn’t exist or isn’t active.'],
  [
    'Ya hay muchas ciudades con este recordatorio aparte. Apágalo en alguna y vuelve a intentar.',
    'Too many cities already have this reminder on its own. Turn it off in one of them and try again.',
  ],
  [
    'Esta ciudad ya recibe todos los recordatorios del registro. Se cambia en «Recordatorios de registro».',
    'This city already gets every sign-up reminder. Change it under “Sign-up reminders”.',
  ],
  [
    'Esto es de toda la empresa: lo hace alguien con alcance total.',
    'This covers the whole company: someone with full access does it.',
  ],
  [
    'Ese viaje no tiene comisión colgada de ese conductor.',
    'That trip has no stuck commission for that driver.',
  ],
  [
    'Ya le mandamos un WhatsApp hace menos de 24 horas. Confirma para mandarlo igual.',
    'We already sent them a WhatsApp message less than 24 hours ago. Confirm to send it anyway.',
  ],
  ['Este aviso de pánico no es para tu cuenta.', 'This panic alert isn’t for your account.'],
  // C-TELEFONO-E164 y C-TERRITORIO-OFICIAL (21 nov 2026).
  [
    'Ese celular no existe en el país de la zona. Revisa los dígitos o escribe el código del país, por ejemplo +58 412 0000000.',
    'That mobile number doesn’t exist in the zone’s country. Check the digits or include the country code, for example +58 412 0000000.',
  ],
  [
    'Ese municipio no existe en el país de la zona.',
    'That municipality doesn’t exist in the zone’s country.',
  ],
  // C-INVITAR-LIDER-UN-PASO (21 nov 2026).
  [
    'Esta invitación no tiene correo: mándale el enlace por WhatsApp.',
    'This invitation has no email: send them the link on WhatsApp.',
  ],
  [
    'El correo no salió. Revisa la dirección o mándale el enlace por WhatsApp.',
    'The email didn’t go out. Check the address or send them the link on WhatsApp.',
  ],
  ['Esta invitación ya no está vigente.', 'This invitation is no longer active.'],
  [
    'Tu proveedor de correo no aceptó el mensaje por ahora. Intenta otra vez mañana; si sigue sin llegar, revisa que tu correo esté bien escrito o escríbenos a soporte.',
    'Your email provider didn’t accept the message for now. Try again tomorrow; if it still doesn’t arrive, check that your email is spelled right or contact support.',
  ],
  [
    'Escribe el motivo: le llega a la persona para que lo corrija.',
    'Write the reason: the person receives it so they can fix it.',
  ],
  ['Escribe el nombre del plato.', 'Enter the item name.'],
  ['Escribe el nombre del restaurante.', 'Enter the restaurant name.'],
  ['Elige el tipo de negocio.', 'Choose your business type.'],
  ['Escribe el número de tu licencia.', 'Enter your license number.'],
  ['Escribe la póliza de tu seguro.', 'Enter your insurance policy number.'],
  [
    'Para repartir en carro o moto, escribe tu licencia y su vencimiento en «Mis datos y vehículo».',
    'To deliver by car or motorcycle, enter your license and its expiration date in “My details and vehicle.”',
  ],
  [
    'Tu licencia está vencida. Actualízala en «Mis datos y vehículo» para conectarte.',
    'Your license has expired. Update it in “My details and vehicle” to go online.',
  ],
  [
    'Para repartir en carro o moto, escribe tu seguro y su vencimiento en «Mis datos y vehículo».',
    'To deliver by car or motorcycle, enter your insurance and its expiration date in “My details and vehicle.”',
  ],
  [
    'Tu seguro está vencido. Actualízalo en «Mis datos y vehículo» para conectarte.',
    'Your insurance has expired. Update it in “My details and vehicle” to go online.',
  ],
  ['Escribe la dirección de entrega.', 'Enter the delivery address.'],
  ['Escribe la dirección del restaurante.', 'Enter the restaurant address.'],
  ['Escribe la placa del vehículo.', 'Enter the vehicle’s license plate.'],
  ['Escribe tu ciudad.', 'Enter your city.'],
  // C-ESPERA-LUGAR-REAL, C-ESPERA-TIPO-CLARO y C-ESPERA-APERTURA (2 dic 2026).
  [
    'Escribe tu ciudad o pueblo, no solo el estado o el país.',
    'Enter your city or town, not just the state or country.',
  ],
  ['Elige qué vende tu negocio.', 'Choose what your business sells.'],
  ['Escribe la dirección de tu negocio.', 'Enter your business address.'],
  ['Escribe el teléfono de tu negocio.', 'Enter your business phone number.'],
  ['Elige con qué vehículo vas a repartir.', 'Choose the vehicle you’ll deliver with.'],
  ['Confirma la apertura para mandar el aviso.', 'Confirm the opening to send the notice.'],
  [
    'Esa zona no está abierta: abre la zona antes de avisar.',
    'That zone isn’t open: open the zone before sending the notice.',
  ],
  ['Ese pendiente no existe.', 'That item doesn’t exist.'],
  [
    'La mejora de redacción no está disponible en este momento. Tu texto quedó igual.',
    'Writing help isn’t available right now. Your text stayed the same.',
  ],
  ['Escribe tu contraseña actual.', 'Enter your current password.'],
  ['Escribe tu contraseña para confirmar.', 'Enter your password to confirm.'],
  ['Escribe tu contraseña.', 'Enter your password.'],
  ['Escribe tu nombre.', 'Enter your name.'],
  ['Escribe un correo válido.', 'Enter a valid email.'],
  ['El regalo para todas las cuentas está apagado.', 'The gift for every account is turned off.'],
  [
    'Revisa tu correo: lo que va después de la arroba tiene un error de escritura.',
    'Check your email: the part after the @ has a typo.',
  ],
  ['Escribe tu número de celular o tu correo.', 'Enter your cell phone number or your email.'],
  ['Ese cliente no existe.', 'That customer doesn’t exist.'],
  ['Esa cuenta no existe o ya está borrada.', 'That account doesn’t exist or was already deleted.'],
  // C-RASTRO: el embudo del registro (panel del equipo).
  ['La fecha inicial va antes que la final.', 'The start date must come before the end date.'],
  ['Elige un período de un año o menos.', 'Choose a period of one year or less.'],
  ['Elige un período de tres meses o menos.', 'Choose a period of three months or less.'],
  ['Ese Gerente de Zona no está activo.', 'That Zone Manager isn’t active.'],
  [
    'Las cuentas de revisión de las tiendas no se borran.',
    'The app store review accounts can’t be deleted.',
  ],
  ['Escribe BORRAR para confirmar.', 'Type DELETE to confirm.'],
  [
    'Ya hay una cuenta con este mismo correo escrito de otra forma (por ejemplo, con un «+» o con puntos). Entra con esa cuenta o usa otro correo.',
    'There’s already an account with this same email written another way (for example, with a “+” or with dots). Sign in with that account or use a different email.',
  ],
  ['Ese pedido no existe.', 'That order doesn’t exist.'],
  // C-TIENDAS-PESO-REAL (SIG-3): el peso real de los pesables.
  ['El peso real es solo para pedidos de tiendas.', 'The actual weight is only for store orders.'],
  [
    'Este pedido ya está listo o cambió de estado: el peso ya no se puede cambiar.',
    'This order is already ready or changed status: the weight can’t be changed anymore.',
  ],
  [
    'Espera a que el cliente decida sobre el producto que falta.',
    'Wait for the customer to decide about the missing item.',
  ],
  ['Ese producto no está en este pedido.', 'That item isn’t in this order.'],
  ['Escribe un peso válido.', 'Enter a valid weight.'],
  ['Ese producto no se vende por peso.', 'That item isn’t sold by weight.'],
  ['Este comercio ya no está disponible.', 'This store is no longer available.'],
  [
    'Solo una cuenta con perfil Total cambia los perfiles.',
    'Only a Full profile account can change profiles.',
  ],
  [
    'No puedes cambiar tu propio perfil. Pídeselo a otra cuenta Total.',
    'You can’t change your own profile. Ask another Full account.',
  ],
  ['Esa cuenta no es del equipo.', 'That account isn’t on the team.'],
  [
    'La foto llegó dañada y no se pudo abrir. Tómala otra vez y vuelve a intentar.',
    'The photo arrived damaged and couldn’t be opened. Take it again and try once more.',
  ],
  [
    'Ese producto va en varias líneas del pedido: pesa cada línea por separado.',
    'That item is on several lines of the order: weigh each line separately.',
  ],
  // C-CONTROL-DUAL (SIG-4): la segunda firma del dinero hecho a mano.
  ['Esa solicitud ya la revisó otra persona.', 'Someone else already reviewed that request.'],
  [
    'Solo una cuenta con perfil Total o Finanzas aprueba dinero.',
    'Only a Full or Finance profile account can approve money.',
  ],
  [
    'No puedes aprobar lo que tú pediste. Lo aprueba otra persona del equipo.',
    'You can’t approve your own request. Another team member approves it.',
  ],
  [
    'Solo una cuenta con perfil Total o Finanzas rechaza dinero.',
    'Only a Full or Finance profile account can reject money.',
  ],
  [
    'Solo una cuenta con perfil Total cambia el límite del control dual.',
    'Only a Full profile account can change the dual-control limit.',
  ],
  [
    'Subir el límite del control dual lo aprueba otra cuenta con perfil Total.',
    'Raising the dual-control limit is approved by another Full profile account.',
  ],
  ['Esa solicitud no existe.', 'That request doesn’t exist.'],
  // C-DINERO-30-DIAS (NXT-1): excusar un día de la conciliación.
  [
    'Solo una cuenta con perfil Total o Finanzas excusa un día de la conciliación.',
    'Only a Full or Finance profile account can excuse a reconciliation day.',
  ],
  ['Ese día no tiene conciliación.', 'That day has no reconciliation.'],
  ['Ese día cuadra: no hay nada que excusar.', 'That day balances: there’s nothing to excuse.'],
  [
    'Ese día ya tiene su excepción con estas cifras.',
    'That day already has an exception for these figures.',
  ],
  [
    'Las cifras de ese día cambiaron desde que se pidió la excusa. Pídela otra vez con las nuevas.',
    'That day’s figures changed since the exception was requested. Request it again with the new ones.',
  ],
  ['Escribe el motivo (al menos 10 letras).', 'Write the reason (at least 10 characters).'],
  ['Elige la fecha inicial y la final.', 'Pick the start and end dates.'],
  ['Esa persona no es del equipo.', 'That person isn’t on the team.'],
  ['Ponle un título.', 'Give it a title.'],
  ['Escribe la respuesta en español.', 'Write the reply in Spanish.'],
  ['No hay nada que cambiar.', 'There’s nothing to change.'],
  ['Revisa el turno.', 'Check the shift.'],
  ['Ponle un nombre a la llave.', 'Give the key a name.'],
  [
    'Ya tienes 5 llaves activas. Revoca una antes de crear otra.',
    'You already have 5 active keys. Revoke one before creating another.',
  ],
  ['Esa llave no existe o ya estaba revocada.', 'That key doesn’t exist or was already revoked.'],
  ['Cuéntanos qué pasó.', 'Tell us what happened.'],
  [
    'Solo calificas a clientes de tus entregas de hoy.',
    'You can only rate customers from today’s deliveries.',
  ],
  ['Ya calificaste este pedido.', 'You already rated this order.'],
  ['Este pedido ya terminó.', 'This order is already finished.'],
  ['Ese pedido en grupo no existe.', 'That group order doesn’t exist.'],
  [
    'Solo quien armó el pedido en grupo pone la hora.',
    'Only the person who started the group order can set the time.',
  ],
  [
    'Elige una hora entre 15 minutos y 24 horas desde ahora.',
    'Pick a time between 15 minutes and 24 hours from now.',
  ],
  ['Este pedido en grupo ya se cerró.', 'This group order is already closed.'],
  [
    'Este pedido en grupo ya tiene demasiados platos.',
    'This group order already has too many items.',
  ],
  ['Este pedido en grupo ya está completo.', 'This group order is already full.'],
  ['Ese plato no es tuyo.', 'That item isn’t yours.'],
  [
    'Solo quien armó el pedido en grupo lo cierra.',
    'Only the person who started the group order can close it.',
  ],
  ['Este pedido en grupo se canceló.', 'This group order was canceled.'],
  ['Todavía nadie agregó platos.', 'Nobody has added items yet.'],
  [
    'Solo quien armó el pedido en grupo lo cancela.',
    'Only the person who started the group order can cancel it.',
  ],
  ['Primero completa tu registro de repartidor.', 'First complete your driver sign-up.'],
  ['Ya tienes un turno en esas horas.', 'You already have a shift in those hours.'],
  ['Ese turno ya empezó o no existe.', 'That shift already started or doesn’t exist.'],
  ['Elige horas en punto o y media.', 'Pick times on the hour or half hour.'],
  ['Un turno dura al menos una hora.', 'A shift lasts at least one hour.'],
  ['Un turno dura como mucho 12 horas.', 'A shift lasts at most 12 hours.'],
  [
    'Ese turno ya empezó hace rato. Elige otro.',
    'That shift started a while ago. Pick another one.',
  ],
  ['Se reserva hasta 7 días adelante.', 'You can book up to 7 days ahead.'],
  [
    'Esa hora está muy cerca. Elige una franja de al menos una hora desde ahora.',
    'That time is too soon. Pick a window at least one hour from now.',
  ],
  ['Se puede programar hasta 6 días adelante.', 'You can schedule up to 6 days ahead.'],
  [
    'El restaurante está cerrado a esa hora. Elige otra franja.',
    'The restaurant is closed at that time. Pick another window.',
  ],
  ['Elige una de las franjas que te mostramos.', 'Pick one of the windows we show you.'],
  ['Ese plato no existe en tu menú.', 'That item isn’t on your menu.'],
  ['Ese regalo ya no está disponible.', 'That gift is no longer available.'],
  [
    'Tu pago anterior todavía se está procesando. Espera un momento y vuelve a intentar.',
    'Your previous payment is still processing. Wait a moment and try again.',
  ],
  ['Ese repartidor no existe.', 'That driver doesn’t exist.'],
  ['Ese restaurante no existe.', 'That restaurant doesn’t exist.'],
  ['Ese ticket no existe.', 'That ticket doesn’t exist.'],
  ['Esta conversación no existe.', 'This conversation doesn’t exist.'],
  ['Esta oferta ya no está disponible.', 'This offer is no longer available.'],
  // C-ENTREGA-PRACTICA
  ['Esta entrega no es para tu cuenta.', 'This delivery isn’t for your account.'],
  ['Esta entrega no está contigo.', 'This delivery isn’t with you.'],
  ['Primero recoge el pedido en el restaurante.', 'Pick up the order at the restaurant first.'],
  [
    'En una entrega de práctica no hay a quién llamar.',
    'There’s no one to call on a practice delivery.',
  ],
  ['Esta página no existe.', 'This page doesn’t exist.'],
  ['Esta dirección no existe.', 'This address doesn’t exist.'],
  [
    'Ya cambiaste tu correo varias veces hoy. Mañana puedes cambiarlo otra vez. Si necesitas ayuda, escríbenos desde «Ayuda».',
    'You’ve already changed your email several times today. You can change it again tomorrow. If you need help, write to us from “Help”.',
  ],
  [
    'Ya te mandamos varios enlaces hoy. Revisa tu bandeja de entrada y el correo no deseado: el último que te llegó sigue sirviendo. Mañana puedes pedir otro.',
    'We’ve already sent you several links today. Check your inbox and spam folder: the latest one you received still works. You can request another tomorrow.',
  ],
  [
    'Este enlace ya no sirve. Entra a tu cuenta y pide otro.',
    'This link has expired. Sign in and request a new one.',
  ],
  [
    'Este enlace ya no sirve. Pide uno nuevo desde «Olvidé mi contraseña».',
    'This link has expired. Request a new one from “Forgot password.”',
  ],
  [
    'Ese código ya venció. Pide uno nuevo desde «Olvidé mi contraseña».',
    'That code has expired. Request a new one from “Forgot password.”',
  ],
  ['Este pedido no está en camino contigo.', 'This order isn’t on the way with you.'],
  [
    'Este pedido ya cambió de estado. Actualiza la pantalla.',
    'This order has already changed status. Refresh the screen.',
  ],
  ['Este pedido ya no se puede rechazar.', 'This order can no longer be rejected.'],
  ['Este restaurante no está disponible.', 'This restaurant isn’t available.'],
  [
    'Este teléfono sigue con otra cuenta. Cierra sesión allí primero.',
    'This phone is still signed in to another account. Sign out there first.',
  ],
  ['Faltan fotos por tomar antes de enviar.', 'Some photos are still missing before you can send.'],
  [
    'La base de datos no está disponible en este momento.',
    'The service isn’t available right now.',
  ],
  ['La contraseña actual no es correcta.', 'Your current password is incorrect.'],
  // C-BASE-POR-PAIS: la celda de un país encendida sin su base conectada (celdas.ts).
  ['El servicio no está disponible en este momento.', 'The service isn’t available right now.'],
  [
    'La contraseña debe tener al menos 8 caracteres.',
    'Your password must be at least 8 characters.',
  ],
  ['La contraseña es demasiado larga.', 'Your password is too long.'],
  ['La contraseña no es correcta.', 'That password isn’t correct.'],
  [
    'La contraseña nueva debe tener al menos 8 caracteres.',
    'Your new password must be at least 8 characters.',
  ],
  ['La foto pesa demasiado. El máximo es 3 MB.', 'The photo is too large. The maximum is 3 MB.'],
  [
    'La propina con tarjeta es para viajes pagados con tarjeta.',
    'Card tips are for rides paid by card.',
  ],
  [
    'La propina se agrega cuando el viaje ya terminó.',
    'You can add a tip once the ride has ended.',
  ],
  ['Ya dejaste una propina en este viaje.', 'You already tipped on this ride.'],
  ['Escribe el nombre.', 'Enter the name.'],
  ['Ese número no parece un celular.', 'That number doesn’t look like a mobile number.'],
  ['Puedes tener hasta 5 contactos de confianza.', 'You can have up to 5 trusted contacts.'],
  // C-CONDUCTOR-CONFIANZA y C-VIAJES-FIJOS (16 nov 2026).
  [
    'Solo puedes elegir de confianza a un conductor con quien ya viajaste.',
    'You can only choose a driver you’ve already ridden with as your trusted driver.',
  ],
  ['No puedes elegir a este conductor.', 'You can’t choose this driver.'],
  ['Ese viaje no tiene conductor.', 'That ride has no driver.'],
  [
    'Ese conductor ya no está entre los tuyos.',
    'That driver is no longer one of your trusted drivers.',
  ],
  [
    'Puedes tener hasta 3 conductores de confianza. Quita uno primero.',
    'You can have up to 3 trusted drivers. Remove one first.',
  ],
  [
    'Para un viaje fijo con tarjeta, primero paga un viaje con tarjeta en la app (queda guardada).',
    'To pay a regular ride by card, first pay for one ride by card in the app (it gets saved).',
  ],
  [
    'Ese conductor no está entre tus conductores de confianza.',
    'That driver isn’t one of your trusted drivers.',
  ],
  [
    'Tu conductor no tiene activado «Acepto llevar menores». Pídele que lo active en su app.',
    'Your driver hasn’t turned on “I accept minors.” Ask them to turn it on in their app.',
  ],
  ['Puedes tener hasta 10 viajes fijos.', 'You can have up to 10 regular rides.'],
  ['Ese viaje fijo no existe.', 'That regular ride doesn’t exist.'],
  ['Elige una fecha de hoy hasta 90 días.', 'Choose a date from today up to 90 days ahead.'],
  [
    'Falta menos de una hora para ese viaje: cancélalo desde la pantalla del viaje.',
    'That ride is less than an hour away: cancel it from the ride screen.',
  ],
  [
    'Divoox ya no ofrece viajes para un menor que va solo. Los que ya tenías siguen igual.',
    'Divoox no longer offers rides for a minor traveling alone. The ones you already had stay the same.',
  ],
  [
    'En este viaje fijo no se puede cambiar al menor. Puedes cambiar lo demás, su PIN, o borrarlo.',
    'You can’t change the minor on this regular ride. You can change everything else, their PIN, or delete it.',
  ],
  ['Este viaje fijo no lleva a un menor.', 'This regular ride isn’t for a minor.'],
  ['Ese viaje fijo ya no es tuyo.', 'That regular ride is no longer yours.'],
  [
    'Ese viaje todavía no está en tu agenda de hoy y mañana.',
    'That ride isn’t in your schedule for today and tomorrow yet.',
  ],
  ['La vuelta tiene que ser después de la ida.', 'The return has to be after the outbound ride.'],
  ['Falta qué envías.', 'Tell us what you’re sending.'],
  ['Un envío no lleva pasajero.', 'A delivery doesn’t carry a passenger.'],
  ['Un envío va solo de ida.', 'A delivery is one-way only.'],
  ['Ese número ya está en tus contactos.', 'That number is already in your contacts.'],
  ['Ese aviso ya no está abierto.', 'That alert is no longer open.'],
  [
    'No pudimos avisar al equipo. Toca otra vez «Necesito ayuda» o llama al número de emergencias.',
    'We couldn’t alert the team. Tap “I need help” again or call the emergency number.',
  ],
  ['Hay una persona repetida o en las dos listas.', 'Someone is repeated or on both lists.'],
  ['Entre las dos listas caben 600 personas.', 'The two lists hold 600 people in total.'],
  ['Camioneta todavía no está disponible en tu ciudad.', 'SUV isn’t available in your city yet.'],
  [
    'Cuéntanos qué envías y quién lo recibe.',
    'Tell us what you’re sending and who’s receiving it.',
  ],
  [
    'El valor de lo que envías pasa el máximo permitido en tu ciudad.',
    'The value of your item is above the maximum allowed in your city.',
  ],
  [
    'El celular de quien recibe no parece válido.',
    'The recipient’s mobile number doesn’t look valid.',
  ],
  ['Ya tienes un envío en curso.', 'You already have a delivery in progress.'],
  // C-VIAJE-TERCERO (6 dic 2026): el viaje para otra persona.
  [
    'Un envío no se pide para otra persona: pon sus datos en quien recibe.',
    'A delivery isn’t requested for someone else: add their details as the recipient.',
  ],
  [
    'El celular de la persona que viaja no parece válido. Revísalo o déjalo en blanco.',
    'The rider’s phone number doesn’t look valid. Check it or leave it blank.',
  ],
  [
    'Para pagar en efectivo tienes que estar en el punto de recogida. Si no estás ahí, elige saldo o pago móvil.',
    'To pay in cash you need to be at the pickup point. If you’re not there, choose balance or another payment method.',
  ],
  [
    'El viaje para otra persona se pide para ahora. Para reservar, pídelo cuando falte poco.',
    'A ride for someone else is requested for now. To plan ahead, request it shortly before.',
  ],
  ['Este enlace ya no está activo.', 'This link is no longer active.'],
  [
    'Antes de empezar, cobra el viaje en efectivo y toca «Cobré en efectivo».',
    'Before starting, collect the cash and tap “Cash collected”.',
  ],
  ['Toma la foto del paquete antes de salir.', 'Take a photo of the package before you leave.'],
  ['Escribe el PIN de entrega.', 'Enter the delivery PIN.'],
  [
    'Demasiados intentos con el PIN. Llama a soporte desde la app.',
    'Too many PIN attempts. Call support from the app.',
  ],
  [
    'El PIN no coincide. Pídeselo a quien recibe.',
    'The PIN doesn’t match. Ask the recipient for it.',
  ],
  ['Este envío ya no está asignado a ti.', 'This delivery is no longer assigned to you.'],
  [
    'Antes de aceptar viajes, tómate una selfie con el casco puesto.',
    'Before accepting rides, take a selfie with your helmet on.',
  ],
  ['Esa ciudad no existe.', 'That city doesn’t exist.'],
  ['Esa página ya no existe.', 'That page no longer exists.'],
  // C-TARIFAS-PUBLICAS: la página de precios de una ciudad sin precios publicados.
  ['Sin precios publicados en esa ciudad.', 'No prices posted for that city.'],
  [
    'La propina se puede agregar hasta 7 días después del viaje.',
    'You can add a tip up to 7 days after the ride.',
  ],
  [
    'No podemos crear esta cuenta. Si crees que es un error, escríbenos a soporte.',
    'We can’t create this account. If you think this is a mistake, contact support.',
  ],
  [
    'Ese teléfono ya tiene una cuenta. Entra con ella o escríbenos a soporte.',
    'That phone number already has an account. Sign in with it or contact support.',
  ],
  ['Esa cuenta no tiene foto que liberar.', 'That account has no photo to release.'],
  [
    'No hay ninguna cuenta con ese correo. La persona tiene que registrarse primero en la app.',
    'There’s no account with that email. The person has to sign up in the app first.',
  ],
  ['Esa persona no está en el piloto.', 'That person isn’t in the pilot.'],
  ['Tu nivel todavía no está activo.', 'Your level isn’t active yet.'],
  [
    'No hay una entrega anterior en esta dirección.',
    'There’s no earlier delivery at this address.',
  ],
  ['Esa entrega no es tuya o no existe.', 'That delivery isn’t yours or doesn’t exist.'],
  ['Ya pediste revisar esa entrega.', 'You already asked us to review that delivery.'],
  [
    'Esa apelación ya se resolvió o no existe.',
    'That appeal was already resolved or doesn’t exist.',
  ],
  [
    'Los umbrales van en orden: Plata menor que Oro, y Oro menor que Diamante.',
    'Thresholds go in order: Silver below Gold, and Gold below Diamond.',
  ],
  [
    'Ese servicio no se puede encender en el piloto. Moto y Carro llevan pasajeros y esperan la aprobación legal y el seguro.',
    'That service can’t be turned on for the pilot. Moto and Car carry passengers and are waiting for legal approval and insurance.',
  ],
  ['Escribe el motivo de la mala conducta.', 'Write the reason for the misconduct.'],
  ['Los pagos con tarjeta todavía no están activados.', 'Card payments aren’t turned on yet.'],
  ['No pudimos cobrar el viaje en este momento.', 'We couldn’t charge the ride right now.'],
  [
    'La autorización del viaje venció o se anuló.',
    'The ride’s card authorization expired or was canceled.',
  ],
  [
    'Ese reemplazo no está disponible en tu tienda. Elige otro producto.',
    'That replacement isn’t available in your store. Pick another product.',
  ],
  [
    'Elige uno de los reemplazos que te propuso la tienda.',
    'Pick one of the replacements the store suggested.',
  ],
  ['Esa disputa no tiene un pedido de Divoox.', 'That dispute isn’t linked to a Divoox order.'],
  ['Esa queja no existe.', 'That complaint doesn’t exist.'],
  ['Falta la foto.', 'The photo is missing.'],
  [
    'Las cuentas de nuestro equipo deben llevar «Soporte» en el nombre.',
    'Our team’s accounts must include “Soporte” in the name.',
  ],
  ['Los pagos no están disponibles ahora.', 'Payments aren’t available right now.'],
  [
    'Los cobros a tu cuenta bancaria todavía no están disponibles en tu país. Tu saldo está a salvo.',
    'Payouts to your bank account aren’t available in your country yet. Your balance is safe.',
  ],
  [
    'Los cobros a tu cuenta bancaria están en pausa por revisión. Tu saldo está a salvo.',
    'Payouts to your bank account are paused for review. Your balance is safe.',
  ],
  ['No existe ese restaurante o repartidor.', 'That restaurant or driver doesn’t exist.'],
  ['Este enlace ya no sirve.', 'This link is no longer valid.'],
  [
    'Los cobros a tu cuenta bancaria todavía no están activados. Tu saldo está a salvo y te avisamos en cuanto puedas conectar tu banco.',
    'Payouts to your bank account aren’t active yet. Your balance is safe, and we’ll let you know as soon as you can connect your bank.',
  ],
  [
    'Los pagos todavía no están activados. Te avisamos muy pronto.',
    'Payments aren’t turned on yet. We’ll let you know very soon.',
  ],
  [
    'El alta dentro de Divoox no está lista; usa la página de Stripe.',
    'Setup inside Divoox isn’t ready; use Stripe’s page.',
  ],
  ['El país no es válido.', 'That country isn’t valid.'],
  [
    'La flota propia todavía no está disponible en tu ciudad. Te avisamos apenas se pueda encender.',
    'Your own fleet isn’t available in your city yet. We’ll let you know as soon as it can be turned on.',
  ],
  ['Esta invitación ya no está disponible.', 'This invitation is no longer available.'],
  ['Escribe el nombre del repartidor.', 'Enter the driver’s name.'],
  ['Escribe el correo o el celular del repartidor.', 'Enter the driver’s email or mobile number.'],
  ['No encontramos ese pedido.', 'We couldn’t find that order.'],
  [
    'Solo se pide a soporte la cancelación de un pedido que ya está listo y todavía no salió.',
    'You can only ask support to cancel an order that is ready and hasn’t left yet.',
  ],
  [
    'Ya pediste la cancelación de este pedido. Soporte la está revisando.',
    'You already asked to cancel this order. Support is reviewing it.',
  ],
  ['Esta solicitud ya fue resuelta.', 'This request was already resolved.'],
  ['Elige quién asume la comida antes de aprobar.', 'Choose who covers the food before approving.'],
  [
    'Este pedido ya no está listo (salió o ya se canceló). Revisa el pedido.',
    'This order is no longer ready (it left or was already canceled). Check the order.',
  ],
  ['Elige el motivo de la cancelación.', 'Choose the reason for the cancellation.'],
  ['Cuéntanos qué pasó.', 'Tell us what happened.'],
  [
    'Llegaste al máximo de invitaciones de hoy. Mañana puedes invitar a más repartidores.',
    'You reached today’s invitation limit. You can invite more drivers tomorrow.',
  ],
  ['No encontrado.', 'Not found.'],
  ['No llegó ninguna foto.', 'No photo was received.'],
  [
    'No pudimos confirmar que eres una persona. Recarga la página e intenta de nuevo.',
    'We couldn’t confirm you’re a person. Reload the page and try again.',
  ],
  ['No pudimos leer los datos enviados.', 'We couldn’t read the information sent.'],
  ['Ese «desde» no es un número de cuenta.', 'That “from” value is not an account number.'],
  [
    'Primero toma la foto de la entrega en la puerta.',
    'First take the delivery photo at the door.',
  ],
  ['No se pudo completar.', 'It couldn’t be completed.'],
  [
    'No se pudo devolver el dinero ahora mismo. Intenta otra vez en un momento o escríbenos.',
    'We couldn’t refund the money right now. Try again in a moment or contact us.',
  ],
  ['No se pudo hacer la copia de seguridad.', 'The backup couldn’t be completed.'],
  [
    'Los retiros están en pausa por mantenimiento. Tu saldo está a salvo; vuelve a intentarlo más tarde.',
    'Withdrawals are paused for maintenance. Your balance is safe; please try again later.',
  ],
  [
    'Stripe no aceptó el retiro. El dinero volvió a tu saldo.',
    'Stripe didn’t accept the withdrawal. The money is back in your balance.',
  ],
  [
    'No tienes saldo suficiente para ese retiro.',
    'You don’t have enough balance for that withdrawal.',
  ],
  ['Otro repartidor ya tomó este pedido.', 'Another driver already took this order.'],
  ['Primero completa los datos de tu comercio.', 'First complete your restaurant’s details.'],
  // C-PROMO-RESTAURANTE (BRE-5)
  ['Las promociones todavía no están disponibles.', 'Promotions aren’t available yet.'],
  ['El descuento tiene que ir del 1 al 50 %.', 'The discount must be between 1% and 50%.'],
  ['Escribe cuánto ahorra el cliente.', 'Enter how much the customer saves.'],
  [
    'Lo que ahorra el cliente tiene que ser menos de lo que gasta.',
    'What the customer saves must be less than what they spend.',
  ],
  [
    'La promoción tiene que terminar después de empezar.',
    'The promotion must end after it starts.',
  ],
  ['El ahorro pasa del máximo permitido.', 'The savings are over the maximum allowed.'],
  ['Puedes tener hasta 5 promociones a la vez.', 'You can have up to 5 promotions at a time.'],
  ['Esa promoción no existe o ya terminó.', 'That promotion doesn’t exist or already ended.'],
  ['La fecha no es válida.', 'The date isn’t valid.'],
  // C-MODO-DESTINO (BRE-6)
  [
    'Agotaste los usos de modo destino de hoy. Vuelve a intentarlo mañana.',
    'You’ve reached today’s destination mode limit. Try again tomorrow.',
  ],
  // C-PEDIDO-PRUEBA (BRE-4)
  ['La promoción se acabó. Revisa el total.', 'That promotion just ran out. Check your total.'],
  [
    'Ya hiciste 10 pedidos de prueba hoy. Puedes enviarte otro mañana.',
    'You already sent yourself 10 test orders today. You can send another tomorrow.',
  ],
  [
    'Ya tienes un pedido de prueba abierto. Termínalo o recházalo antes de pedir otro.',
    'You already have an open test order. Finish or reject it before sending another.',
  ],
  [
    'Agrega al menos un plato disponible a tu menú para enviarte un pedido de prueba.',
    'Add at least one available item to your menu to send yourself a test order.',
  ],
  ['Solo se terminan pedidos de prueba.', 'Only test orders can be finished.'],
  [
    'Primero conecta tu cuenta bancaria en «Billetera».',
    'First connect your bank account in “Wallet.”',
  ],
  ['Primero crea tu comercio.', 'First create your business.'],
  ['Primero guarda los datos de tu comercio.', 'First save your restaurant’s details.'],
  [
    'Revisa los mínimos y máximos: el mínimo no puede ser mayor que el máximo.',
    'Check the minimums and maximums: the minimum can’t be higher than the maximum.',
  ],
  ['Solo se califican pedidos entregados.', 'Only delivered orders can be rated.'],
  ['Sube una foto en JPG, PNG o WebP.', 'Upload a JPG, PNG, or WebP photo.'],
  // C-FOTO-PUERTA (15 nov 2026).
  ['No encontrado', 'Not found'],
  ['Esa dirección ya no está guardada.', 'That address is no longer saved.'],
  [
    'Una casa lleva dos fotos: el frente y la puerta.',
    'A house takes two photos: the front and the door.',
  ],
  ['Primero sube la foto.', 'Upload the photo first.'],
  ['Ese pedido no es tuyo.', 'That order isn’t yours.'],
  ['Ese viaje no es tuyo.', 'That ride isn’t yours.'],
  ['Ese no es el nombre de un video del almacén.', 'That isn’t the name of a video in storage.'],
  ['Esa pantalla no tiene video de ayuda.', 'That screen has no help video.'],
  [
    'Ese video todavía no está en el almacén. Súbelo primero y vuelve a intentarlo.',
    'That video isn’t in storage yet. Upload it first and try again.',
  ],
  [
    'En esta zona hace falta una foto del frente de tu casa o edificio para que tu repartidor te encuentre. Agrégala y vuelve a intentar.',
    'This area requires a photo of the front of your house or building so your courier can find you. Add it and try again.',
  ],
  ['No llegó ningún cambio.', 'No change was sent.'],
  [
    'Termina tu entrega actual antes de aceptar otra.',
    'Finish your current delivery before accepting another.',
  ],
  [
    'Tienes un pedido en curso. Espera a que termine para borrar tu cuenta.',
    'You have an order in progress. Wait until it’s done to delete your account.',
  ],
  [
    'Tienes un viaje o un envío en curso. Espera a que termine para borrar tu cuenta.',
    'You have a ride or a package delivery in progress. Wait until it’s done to delete your account.',
  ],
  ['Tu carrito está vacío.', 'Your cart is empty.'],
  ['Tu cuenta no tiene permiso para esto.', 'Your account doesn’t have permission for this.'],
  [
    'Tu restaurante todavía está en revisión. Te avisamos al aprobarlo.',
    'Your business is still under review. We’ll let you know once it’s approved.',
  ],
  ['Tu sesión terminó. Vuelve a entrar.', 'Your session ended. Please sign in again.'],
  ['Tu verificación ya está aprobada.', 'Your verification is already approved.'],
  [
    'Uno de los platos ya no está disponible. Revisa tu carrito.',
    'One of the items is no longer available. Check your cart.',
  ],
  ['Usa el formato AAAA-MM-DD.', 'Use the format YYYY-MM-DD.'],
  ['Ya existe una cuenta con ese correo.', 'An account with that email already exists.'],
  // C-BASE-POR-PAIS fase 2: alguien que no es del equipo intenta mirar otro estado.
  ['No tienes acceso a esa región.', "You don't have access to that region."],
  // C-CORREGIR-CORREO (20 nov 2026): corregir el correo desde el superadmin.
  ['Esa cuenta no existe o está suspendida.', 'That account doesn’t exist or is suspended.'],
  ['Esa cuenta ya tiene ese correo.', 'That account already has that email.'],
  ['Ese correo está bloqueado por mala conducta.', 'That email is blocked for misconduct.'],
  ['Esa cuenta ya confirmó su correo.', 'That account already confirmed its email.'],
  [
    'Esta cuenta ya confirmó su correo; el cambio lo hace la persona desde su app.',
    'This account already confirmed its email; the person changes it from their app.',
  ],
  [
    'Ya mandamos 3 correos a esta cuenta en la última hora. Espera un rato antes de volver a intentarlo.',
    'We already sent 3 emails to this account in the last hour. Wait a while before trying again.',
  ],
  ['El correo de esa cuenta no tiene rebote.', 'That account’s email has no bounce.'],
  [
    'Escribe un correo válido, por ejemplo nombre@dominio.com.',
    'Enter a valid email, for example name@domain.com.',
  ],
  // C-CORREO-HONESTO (19 nov 2026): el enlace de confirmación que no salió se dice como es.
  [
    'No pudimos entregar el correo: esa dirección no existe o no recibe mensajes. Revisa que esté bien escrita o cambia tu correo.',
    'We couldn’t deliver the email: that address doesn’t exist or can’t receive mail. Check the spelling or change your email.',
  ],
  [
    'No pudimos mandar el correo en este momento. Intenta otra vez en unos minutos; si sigue sin llegar, escríbenos a soporte.',
    'We couldn’t send the email right now. Try again in a few minutes; if it still doesn’t arrive, contact support.',
  ],
  [
    'Cambiamos tu correo, pero no pudimos mandarte el enlace en este momento. Toca «Mandar el enlace otra vez» en unos minutos.',
    'We changed your email, but couldn’t send you the link right now. Tap «Send the link again» in a few minutes.',
  ],
  [
    'Ya existe una cuenta con ese correo. Entra con tu contraseña.',
    'An account with that email already exists. Sign in with your password.',
  ],
  ['La fecha debe ser AAAA-MM-DD.', 'The date must be YYYY-MM-DD.'],
  ['Ese token de avisos no es válido.', 'That notification token isn’t valid.'],
  // C-AVISOS-WEB
  [
    'Los avisos en el navegador todavía no están encendidos.',
    'Browser notifications aren’t turned on yet.',
  ],
  ['Ese destino de avisos no es válido.', 'That notification address isn’t valid.'],
  ['firma inválida', 'invalid signature'],
  ['Escribe el nombre de tu comercio.', 'Enter your restaurant’s name.'],
  ['Escribe un celular para llamarte.', 'Enter a mobile number we can call you at.'],
  ['Ese servicio no existe.', 'That service doesn’t exist.'],
  [
    'Ese Gerente de Operaciones no está activo en tu equipo.',
    'That Operations Manager is not active on your team.',
  ],
  ['Ese Gerente de Zona no existe.', 'That Zone Manager doesn’t exist.'],
  [
    'Ya lo pediste hace poco. Corrige lo que te indicamos y vuelve a pedirlo mañana.',
    'You asked recently. Fix what we pointed out and ask again tomorrow.',
  ],
  ['Ese servicio no se conecta desde aquí.', 'That service can’t be turned on from here.'],
  ['Ese servicio no se pide desde aquí.', 'That service can’t be requested from here.'],
  ['Ese servicio no está disponible en tu ciudad.', 'That service isn’t available in your city.'],
  ['Este servicio todavía no está aprobado para ti.', 'This service isn’t approved for you yet.'],
  ['Este servicio todavía no está disponible para ti.', 'This service isn’t available to you yet.'],
  ['No encontramos ese vehículo.', 'We couldn’t find that vehicle.'],
  ['Puedes tener hasta 5 vehículos registrados.', 'You can have up to 5 registered vehicles.'],
  ['Revisa los datos del vehículo.', 'Check the vehicle details.'],
  [
    'Este vehículo ya está en revisión o aprobado; no se puede editar.',
    'This vehicle is already under review or approved, so it can’t be edited.',
  ],
  ['Este vehículo no acepta documentos nuevos.', 'This vehicle can’t take new documents.'],
  // C-FOTO-ES-VEHICULO
  [
    'Esa foto parece una captura o la foto de una pantalla. Tómale la foto a tu vehículo de verdad, con la cámara.',
    'That photo looks like a screenshot or a picture of a screen. Take the photo of your actual vehicle with the camera.',
  ],
  [
    'Esa foto no parece el interior de tu vehículo. Abre la puerta y toma los asientos y el tablero.',
    'That photo doesn’t look like the inside of your vehicle. Open the door and take the seats and the dashboard.',
  ],
  [
    'Esa foto no parece un carro. Tómale la foto a tu carro entero, con la cámara.',
    'That photo doesn’t look like a car. Take a photo of your whole car with the camera.',
  ],
  [
    'Esa foto no parece una moto. Tómale la foto a tu moto entera, con la cámara.',
    'That photo doesn’t look like a motorcycle. Take a photo of your whole motorcycle with the camera.',
  ],
  ['Elige qué documento estás subiendo.', 'Choose which document you’re uploading.'],
  ['El archivo pesa demasiado. El máximo es 5 MB.', 'The file is too large. The maximum is 5 MB.'],
  ['No llegó ningún archivo.', 'No file was received.'],
  [
    'Sube el documento en JPG, PNG, WebP o PDF.',
    'Upload the document as a JPG, PNG, WebP, or PDF.',
  ],
  [
    'Escribe la placa y el estado que la emitió.',
    'Enter the license plate and the state that issued it.',
  ],
  ['Escribe la placa de tu vehículo.', 'Enter your vehicle’s license plate.'],
  [
    'Todavía no hay restaurantes en tu zona. Te avisamos cuando abra el primero.',
    'There are no restaurants in your area yet. We’ll let you know when the first one opens.',
  ],
  [
    'Escribe el estado que emitió la placa (dos letras, por ejemplo, FL).',
    'Enter the state that issued the plate (two letters, for example, FL).',
  ],
  [
    'Sube el registro y el seguro antes de enviarlo.',
    'Upload the vehicle’s registration and insurance before submitting it.',
  ],
  [
    'Sube el registro del vehículo antes de enviarlo.',
    'Upload the vehicle’s registration before submitting it.',
  ],
  [
    'Termina tu entrega en curso antes de cambiar de vehículo.',
    'Finish your current delivery before switching vehicles.',
  ],
  ['Ese vehículo todavía no está aprobado.', 'That vehicle isn’t approved yet.'],
  [
    'Ese vehículo todavía no está disponible en tu ciudad.',
    'That vehicle isn’t available in your city yet.',
  ],
  [
    'No se pudo cambiar el vehículo. Intenta otra vez.',
    'We couldn’t switch your vehicle. Please try again.',
  ],
  // C-ESPERA-PUNTOS: los puntos por esperar pagan el Servicio Divoox.
  [
    'Tus puntos se usan en los viajes de ahora. Vuelve a ver el precio para reservar.',
    'Your points apply to rides you request now. Check the price again to book.',
  ],
  [
    'Tus puntos cambiaron mientras pedías. Revisa el precio y vuelve a pedir.',
    'Your points changed while you were requesting. Check the price and request again.',
  ],
  // C-RECARGO-NOCHE: una reserva cotizada con otra hora vuelve a cotizarse.
  [
    'El precio cambia a esa hora por la tarifa nocturna. Revisa el precio antes de reservar.',
    'The price changes at that time because of the night fare. Check the price before you book.',
  ],
  [
    'Los servicios de pasajeros (Moto y Carro) no se pueden encender todavía.',
    'Passenger services (Moto and Car) can’t be turned on yet.',
  ],
  ['No encontramos ese documento.', 'We couldn’t find that document.'],
  [
    'Escribe el motivo para que la persona sepa qué corregir.',
    'Enter the reason so the person knows what to fix.',
  ],
  ['No encontramos esa persona o ese servicio.', 'We couldn’t find that person or that service.'],
  ['Ese requisito no existe.', 'That requirement doesn’t exist.'],
  [
    'Este requisito lo aprueba la verificación automática, no el panel.',
    'This requirement is approved by automatic verification, not from the dashboard.',
  ],
  ['Elige el vehículo de esta persona.', 'Choose this person’s vehicle.'],
  [
    'La placa solo lleva letras, números, espacios o guiones.',
    'License plates can only contain letters, numbers, spaces, or hyphens.',
  ],
  [
    'El estado de la placa son dos letras (por ejemplo, FL).',
    'The plate’s state is two letters (for example, FL).',
  ],
  [
    'Este servicio todavía no está programado; no se puede encender.',
    'This service hasn’t been built yet, so it can’t be turned on.',
  ],
  [
    'Un servicio de pasajeros no se puede encender sin sus requisitos mínimos de seguridad.',
    'A passenger service can’t be turned on without its minimum safety requirements.',
  ],
  [
    'Este vehículo todavía no tiene completos sus fotos, su placa y sus papeles: no se puede aprobar sin ellos.',
    'This vehicle’s photos, plate and documents aren’t complete yet: it can’t be approved without them.',
  ],
  [
    'No hay una fecha leída de su documento para usar.',
    'There’s no date read from their ID to use.',
  ],
  [
    'Esta persona ya tiene una fecha de nacimiento guardada.',
    'This person already has a saved date of birth.',
  ],
  [
    'Esa fecha no es válida para una persona que trabaja.',
    'That date isn’t valid for a working person.',
  ],
  [
    'Falta la fecha de nacimiento de esta persona: escríbela en su ficha o apruébale la identidad.',
    'This person’s date of birth is missing: enter it in their file or approve their identity.',
  ],
  [
    'Ese cambio de estado no está permitido para este vehículo.',
    'That status change isn’t allowed for this vehicle.',
  ],
  [
    'Primero aprueba el registro y el seguro vigentes del vehículo.',
    'First approve the vehicle’s current registration and insurance.',
  ],
  [
    'Primero aprueba el registro vigente del vehículo.',
    'First approve the vehicle’s current registration.',
  ],
  [
    'Primero aprueba el seguro vigente del vehículo.',
    'First approve the vehicle’s current insurance.',
  ],
  [
    'A esta persona todavía le faltan requisitos para este servicio.',
    'This person is still missing requirements for this service.',
  ],
  [
    'Esa placa ya está registrada en otra cuenta.',
    'That license plate is already registered to another account.',
  ],
  [
    'Faltan datos obligatorios para ese cambio (por ejemplo, la placa).',
    'Required details are missing for that change (for example, the license plate).',
  ],
  ['Petición demasiado grande.', 'Request too large.'],
  ['Firma no válida.', 'Invalid signature.'],
  ['Cuerpo no válido.', 'Invalid body.'],
  ['Ventana fuera de tiempo.', 'Time window out of range.'],
  [
    'El seguimiento en vivo no está disponible ahora; la app sigue funcionando como siempre.',
    'Live tracking isn’t available right now; the app keeps working as usual.',
  ],
  ['Este pedido ya no se puede seguir en vivo.', 'This order can no longer be tracked live.'],
  ['Solo con Stripe en modo prueba.', 'Only with Stripe in test mode.'],
  ['Ese pago ya se capturó.', 'That payment was already captured.'],
  ['Esa área no existe.', 'That area doesn’t exist.'],
  ['Esa solicitud ya tiene su franquicia.', 'That request already has its franchise.'],
  [
    'Solo se asignan áreas de la ciudad de la franquicia.',
    'You can only assign areas from the franchise’s city.',
  ],
  [
    'Esa área ya es de otra franquicia. Quítasela primero.',
    'That area already belongs to another franchise. Remove it from that one first.',
  ],
  [
    'Esa dirección está fuera de la zona de cobertura de Divoox.',
    'That address is outside Divoox’s coverage area.',
  ],
  [
    'El área no es válida: revisa que tenga al menos 3 puntos y que su borde no se cruce.',
    'That area isn’t valid: it needs at least 3 points and its border can’t cross itself.',
  ],
  [
    'Esta área se pisa con otra área publicada de la ciudad. Ajusta el borde (pueden compartirlo) o deja una de las dos en borrador.',
    'This area overlaps another published area in the city. Adjust the border (they can share it) or keep one of them as a draft.',
  ],
  // Divoox Flex · Fase 1 (27 oct 2026).
  ['Esa empresa no existe.', 'That company doesn’t exist.'],
  [
    'Falta la cabecera Idempotency-Key (una clave única por operación, hasta 200 caracteres).',
    'Missing the Idempotency-Key header (one unique key per operation, up to 200 characters).',
  ],
  [
    'Esa Idempotency-Key ya se usó con otros datos. Usa una clave nueva.',
    'That Idempotency-Key was already used with different data. Use a new key.',
  ],
  ['Esa operación todavía se está procesando.', 'That operation is still being processed.'],
  ['Una clave de API no puede hacer esto.', 'An API key can’t do this.'],
  [
    'Confirma tu correo antes de crear una empresa (te mandamos un enlace al registrarte).',
    'Confirm your email before creating a company (we sent you a link when you signed up).',
  ],
  ['Esa persona no está en el equipo.', 'That person isn’t on the team.'],
  ['El dueño de la empresa no se cambia por aquí.', 'The company owner can’t be changed here.'],
  ['Esa persona ya está en el equipo.', 'That person is already on the team.'],
  ['Esa invitación no está pendiente.', 'That invitation isn’t pending.'],
  [
    'Esta invitación no existe o ya no sirve.',
    'This invitation doesn’t exist or is no longer valid.',
  ],
  ['Esta invitación ya se usó o fue revocada.', 'This invitation was already used or revoked.'],
  ['Esta invitación venció. Pide otra.', 'This invitation expired. Ask for a new one.'],
  [
    'Esta invitación es para otro correo. Entra con la cuenta invitada.',
    'This invitation is for a different email. Sign in with the invited account.',
  ],
  [
    'Confirma tu correo antes de aceptar la invitación.',
    'Confirm your email before accepting the invitation.',
  ],
  ['Esta invitación ya se usó.', 'This invitation was already used.'],
  ['Ese centro no existe.', 'That hub doesn’t exist.'],
  [
    'No hay una cuenta de repartidor con ese correo. La persona debe crearla primero en Divoox Driver.',
    'There’s no driver account with that email. The person must create one first in Divoox Driver.',
  ],
  ['Ese conductor no está vinculado.', 'That driver isn’t linked.'],
  [
    'Elige al menos un permiso válido para la clave.',
    'Choose at least one valid permission for the key.',
  ],
  ['Esa clave no existe o ya estaba revocada.', 'That key doesn’t exist or was already revoked.'],
  ['Ese centro no existe en tu empresa.', 'That hub doesn’t exist in your company.'],
  [
    'Ya existe un envío con esa referencia externa en tu empresa.',
    'A shipment with that external reference already exists in your company.',
  ],
  [
    'El código generado chocó con otro. Vuelve a intentar.',
    'The generated code collided with another one. Try again.',
  ],
  ['Ese envío no existe.', 'That shipment doesn’t exist.'],
  ['Ese paquete no existe.', 'That package doesn’t exist.'],
  [
    'Ese código no corresponde a un paquete de tu empresa.',
    'That code doesn’t match a package of your company.',
  ],
  ['Ese evento ya se registró.', 'That event was already recorded.'],
  [
    'El paquete cambió de estado mientras tanto. Vuelve a consultarlo.',
    'The package changed status in the meantime. Check it again.',
  ],
  [
    'La hoja necesita una fila de encabezados y al menos una fila de datos.',
    'The sheet needs a header row and at least one data row.',
  ],
  ['Esa importación no existe.', 'That import doesn’t exist.'],
  ['Esa importación se canceló.', 'That import was canceled.'],
  [
    'Solo se cancela una importación que no se ha confirmado.',
    'Only an import that hasn’t been confirmed can be canceled.',
  ],
  ['Ese lote no existe.', 'That batch doesn’t exist.'],
  ['Ese lote ya está cerrado.', 'That batch is already closed.'],
  ['Ese paquete no está en el lote.', 'That package isn’t in the batch.'],
  ['Hay envíos repetidos en la ruta.', 'There are repeated shipments in the route.'],
  [
    'Alguno de esos envíos no existe en tu empresa.',
    'One of those shipments doesn’t exist in your company.',
  ],
  ['Esa ruta no existe.', 'That route doesn’t exist.'],
  [
    'Este viaje tiene precio de la zona: no admite cambios de paradas. Si necesitas otra cosa, pide otro viaje.',
    'This ride has a local fixed price: its stops can’t be changed. If you need something else, request another ride.',
  ],
  ['Solo se edita una ruta en borrador.', 'Only a draft route can be edited.'],
  [
    'Hay referencias externas repetidas dentro del mismo lote.',
    'There are repeated external references within the same batch.',
  ],
  // Divoox Flex · Fase 2 (27 oct 2026).
  ['Una clave de API no puede actuar como conductor.', 'An API key can’t act as a driver.'],
  ['La ruta no está en el paso que permite esto.', 'The route isn’t at the step that allows this.'],
  ['Esa oferta ya venció.', 'That offer has expired.'],
  ['Esa ruta ya no se puede aceptar.', 'That route can no longer be accepted.'],
  ['Esa oferta ya venció o cambió.', 'That offer expired or changed.'],
  // C-RADIO-OFERTA-PRECIO: la tarjeta «Distancia máxima hasta la recogida».
  ['Un decimal como mucho.', 'One decimal place at most.'],
  ['El radio inicial no puede pasar del techo.', 'The starting radius can’t be over the maximum.'],
  ['Ese código no es de una etiqueta de Divoox.', 'That code isn’t from a Divoox label.'],
  ['Ese paquete no es de tu ruta.', 'That package isn’t on your route.'],
  ['Ese paquete no está listo para cargarse.', 'That package isn’t ready to be loaded.'],
  ['Ese paquete ya se cargó.', 'That package was already loaded.'],
  ['No hay paquetes cargados en esta ruta.', 'There are no loaded packages on this route.'],
  [
    'Hay paradas sin coordenadas verificadas: la empresa tiene que corregirlas antes de salir.',
    'Some stops have no verified coordinates: the company must fix them before you leave.',
  ],
  [
    'La ruta cambió mientras tanto. Vuelve a cargarla.',
    'The route changed in the meantime. Reload it.',
  ],
  ['Falta la ubicación.', 'Location is missing.'],
  ['Actualiza tu ubicación para conectarte.', 'Refresh your location to go online.'],
  ['Falta tu ubicación.', 'Your location is missing.'],
  ['Ese viaje ya no es tuyo.', 'That trip is no longer yours.'],
  ['Esa parada no es de tu ruta.', 'That stop isn’t on your route.'],
  ['Algún paquete no es de esta parada.', 'A package isn’t from this stop.'],
  ['Tipo de prueba desconocido.', 'Unknown proof type.'],
  [
    'El almacén de fotos no está disponible en este momento.',
    'Photo storage isn’t available right now.',
  ],
  [
    'Este envío no tiene PIN: pídele a la empresa que lo genere.',
    'This shipment has no PIN: ask the company to generate one.',
  ],
  [
    'El PIN se bloqueó por demasiados intentos. Registra una incidencia.',
    'The PIN is locked after too many attempts. Report an exception.',
  ],
  [
    'El PIN no coincide. Pídeselo otra vez a quien recibe.',
    'The PIN doesn’t match. Ask the recipient again.',
  ],
  [
    'No hay paquetes en camino para entregar en esta parada.',
    'There are no packages on the way to deliver at this stop.',
  ],
  [
    'Esta empresa no permite entregar sin contacto.',
    'This company doesn’t allow contactless delivery.',
  ],
  ['la foto', 'the photo'],
  ['el PIN', 'the PIN'],
  ['la firma', 'the signature'],
  ['Esa foto no es de esta parada.', 'That photo isn’t from this stop.'],
  ['Esa firma no es de esta parada.', 'That signature isn’t from this stop.'],
  [
    'Con «otro motivo», cuenta qué pasó en las observaciones.',
    'With “other reason”, explain what happened in the notes.',
  ],
  ['No hay paquetes en camino en esta parada.', 'There are no packages on the way at this stop.'],
  ['Ese paquete no tiene una entrega fallida.', 'That package has no failed delivery.'],
  [
    'Ese reintento no está autorizado: devuélvelo al centro.',
    'That retry isn’t authorized: return it to the hub.',
  ],
  ['Ese paquete no está en devolución.', 'That package isn’t being returned.'],
  [
    'Ese conductor ya está ocupado con otra ruta o pedido.',
    'That driver is busy with another route or order.',
  ],
  [
    'Algún paquete de esta ruta ya está en otra ruta activa.',
    'A package on this route is already on another active route.',
  ],
  [
    'La ruta ya no está en un estado que permita esto.',
    'The route is no longer in a state that allows this.',
  ],
  ['Un paquete no puede pasar a ese estado.', 'A package can’t move to that status.'],
  ['Ese conductor no está vinculado a tu empresa.', 'That driver isn’t linked to your company.'],
  [
    'A un conductor de la red Divoox no se le asigna: se le ofrece la ruta y él la acepta.',
    'A Divoox network driver isn’t assigned: offer them the route and they accept it.',
  ],
  [
    'A un conductor propio se le asigna la ruta directamente.',
    'Your own drivers get the route assigned directly.',
  ],
  ['Ese vehículo no es del conductor.', 'That vehicle doesn’t belong to the driver.'],
  ['La ruta no tiene paradas.', 'The route has no stops.'],
  ['La ruta no tiene paquetes listos para salir.', 'The route has no packages ready to go.'],
  ['Solo se asigna una ruta en borrador.', 'Only a draft route can be assigned.'],
  ['Solo se ofrece una ruta en borrador.', 'Only a draft route can be offered.'],
  [
    'Esa ruta ya salió a la calle: no se puede retirar, se cierra con devoluciones.',
    'That route is already out: it can’t be withdrawn, it’s closed with returns.',
  ],
  [
    'Una ruta en la calle no se cancela: se cierra con sus devoluciones.',
    'A route that’s out isn’t canceled: it’s closed with its returns.',
  ],
  [
    'El orden se cambia antes de salir a la calle.',
    'The order is changed before the route goes out.',
  ],
  [
    'La lista tiene que traer todas las paradas de la ruta, una vez cada una.',
    'The list must include every stop on the route, once each.',
  ],
  ['Esa prueba no existe.', 'That proof doesn’t exist.'],
  ['La latitud y la longitud van juntas.', 'Latitude and longitude go together.'],
  [
    'Ese envío ya va en camino: no se cambia ahora.',
    'That shipment is already on the way: it can’t be changed now.',
  ],
  ['Ese envío ya se entregó con su PIN.', 'That shipment was already delivered with its PIN.'],
  ['Esa incidencia no está abierta.', 'That exception isn’t open.'],
  [
    'La recepción la confirma una persona del centro, no una clave de API.',
    'Reception is confirmed by a person at the hub, not an API key.',
  ],
  [
    'Ese paquete no está pendiente de devolución en tu empresa.',
    'That package isn’t pending return in your company.',
  ],
  ['Ese paquete no viene de vuelta.', 'That package isn’t coming back.'],
  // Divoox Flex · Fase 3 (integraciones, capacidad, indicadores, retención).
  [
    'Primero corre la simulación y revisa qué se borraría.',
    'Run the simulation first and review what would be deleted.',
  ],
  ['Esa dirección no es válida.', 'That address isn’t valid.'],
  ['La dirección tiene que empezar con https://.', 'The address must start with https://.'],
  [
    'La dirección no puede llevar usuario ni contraseña.',
    'The address can’t include a username or password.',
  ],
  ['Solo se admite el puerto 443 de HTTPS.', 'Only HTTPS port 443 is allowed.'],
  ['Usa un nombre de dominio, no una dirección IP.', 'Use a domain name, not an IP address.'],
  [
    'Esa dirección apunta a una red interna o no permitida.',
    'That address points to an internal or disallowed network.',
  ],
  ['La dirección es demasiado larga.', 'The address is too long.'],
  [
    'No pudimos comprobar esa dirección (DNS). Intenta de nuevo en un momento.',
    'We couldn’t verify that address (DNS). Try again in a moment.',
  ],
  ['Ese dominio no existe o no tiene dirección.', 'That domain doesn’t exist or has no address.'],
  [
    'Las integraciones no están activadas en este servidor todavía.',
    'Integrations aren’t enabled on this server yet.',
  ],
  ['Esa integración no existe.', 'That integration doesn’t exist.'],
  ['No se pudo preparar la prueba.', 'The test couldn’t be prepared.'],
  ['Ese vehículo no existe.', 'That vehicle doesn’t exist.'],
  ['La fecha inicial va antes que la final.', 'The start date must be before the end date.'],
  ['Consulta como máximo tres meses.', 'Query three months at most.'],
  [
    'La ruta no cabe en ese vehículo según la capacidad declarada. Revisa la capacidad o confirma que igual quieres asignarla.',
    'The route doesn’t fit that vehicle’s declared capacity. Review the capacity or confirm you still want to assign it.',
  ],
  [
    'Tu empresa llegó al máximo de integraciones activas (10).',
    'Your company reached the maximum of active integrations (10).',
  ],
  ['Elige al menos un evento.', 'Choose at least one event.'],
  ['País en dos letras (o * para todos).', 'Two-letter country code (or * for all).'],
  // Divoox Flex · Fase 4 (billetera, recargas, políticas).
  [
    'Los importes sugeridos tienen que estar entre el mínimo y el máximo.',
    'Suggested amounts must be between the minimum and the maximum.',
  ],
  [
    'Las recargas todavía no están activas en tu país.',
    'Top-ups aren’t available in your country yet.',
  ],
  ['El importe está fuera de los límites permitidos.', 'The amount is outside the allowed limits.'],
  ['Los pagos no están configurados todavía.', 'Payments aren’t set up yet.'],
  ['Esa clave ya se usó para otra recarga.', 'That key was already used for another top-up.'],
  [
    'No pudimos iniciar el pago. Intenta de nuevo en un momento.',
    'We couldn’t start the payment. Try again in a moment.',
  ],
  ['Esa recarga no se puede reembolsar.', 'That top-up can’t be refunded.'],
  ['El reembolso supera lo que se recargó.', 'The refund exceeds what was topped up.'],
  [
    'La empresa no tiene ese saldo disponible para devolver.',
    'The company doesn’t have that much available balance to refund.',
  ],
  [
    'El ajuste dejaría el saldo disponible en negativo.',
    'The adjustment would leave the available balance negative.',
  ],
  [
    'Tu billetera tiene un saldo pendiente de pago. Recarga para enviar rutas nuevas.',
    'Your wallet has an outstanding balance. Top up to send new routes.',
  ],
  [
    'Saldo insuficiente en la billetera para esta ruta. Recarga para continuar.',
    'Not enough wallet balance for this route. Top up to continue.',
  ],
  ['Una política nueva no puede empezar en el pasado.', 'A new policy can’t start in the past.'],
  ['La fecha final va después de la inicial.', 'The end date must be after the start date.'],
  ['Esa política no existe.', 'That policy doesn’t exist.'],
  [
    'Una política solo se cierra desde ahora en adelante.',
    'A policy can only be closed from now on.',
  ],
  ['País en dos letras.', 'Two-letter country code.'],
  [
    'Escribe la referencia de la revisión legal y comercial aprobada.',
    'Enter the reference of the approved legal and business review.',
  ],
  ['Esa recarga no existe.', 'That top-up doesn’t exist.'],
  ['Ese comprobante no existe.', 'That receipt doesn’t exist.'],
  [
    'La recarga automática no está disponible en tu país.',
    'Automatic top-up isn’t available in your country.',
  ],
  ['Primero haz una recarga guardando tu tarjeta.', 'First make a top-up saving your card.'],
  [
    'Revisa el umbral y el importe de la recarga automática.',
    'Check the threshold and amount of the automatic top-up.',
  ],
  ['No hay aviso principal para este sitio.', 'There is no main webhook for this site.'],
  // Tiendas · catálogo (C-TIENDAS-CATALOGO).
  ['Este servicio llega muy pronto.', 'This service is coming soon.'],
  // C-ASIGNAR-EQUIPO-FICHA
  [
    'Solo se puede asignar al equipo de un Gerente de Zona de su ciudad.',
    'You can only assign a driver to the team of a Zone Manager in their city.',
  ],
  [
    'Este conductor todavía no tiene ciudad. Elige su ciudad antes de asignarle un equipo.',
    'This driver has no city yet. Choose their city before assigning a team.',
  ],
  ['Esa tienda no existe.', 'That store does not exist.'],
  ['Ese código de barras no es válido.', 'That barcode is not valid.'],
  [
    'No pudimos buscar ese código ahora. Escríbelo a mano.',
    'We couldn’t look up that barcode right now. Type it in by hand.',
  ],
  [
    'Uno de los productos ya no está disponible. Revisa tu carrito.',
    'One of the products is no longer available. Check your cart.',
  ],
  ['Falta el nombre del producto.', 'The product name is missing.'],
  [
    'Los medicamentos con receta todavía no se pueden vender en Divoox.',
    'Prescription medicines can’t be sold on Divoox yet.',
  ],
  [
    'Si se vende por peso, escribe el peso promedio.',
    'If it’s sold by weight, enter the average weight.',
  ],
  ['Ese producto no existe en tu tienda.', 'That product isn’t in your store.'],
  ['Falta el precio (el producto es nuevo).', 'The price is missing (it’s a new product).'],
  // Divoox Flex · retiro en un punto (C-FLEX-RETIRO).
  ['Elige el centro donde se retira el paquete.', 'Choose the hub where the package is picked up.'],
  ['Escribe el nombre del punto de encuentro.', 'Enter the name of the meeting point.'],
  ['No encontramos ese número de seguimiento.', 'We couldn’t find that tracking number.'],
  [
    'Ese número de seguimiento no tiene la forma correcta.',
    'That tracking number doesn’t look right.',
  ],
  ['Marca en el mapa el punto de encuentro.', 'Mark the meeting point on the map.'],
  [
    'Ese número fiscal no tiene la forma del país (revisa los dígitos).',
    'That tax ID doesn’t match the country’s format (check the digits).',
  ],
  [
    'Hay envíos que se retiran en un punto: no van en una ruta a domicilio.',
    'Some shipments are picked up at a point: they don’t go on a delivery route.',
  ],
  [
    'Hay envíos en traslado entre centros: salen a ruta cuando se reciban en el centro de llegada.',
    'Some shipments are being transferred between hubs: they can go on a route once the destination hub receives them.',
  ],
  [
    'Este envío se entrega a domicilio, no en un punto.',
    'This shipment is delivered to a home, not a pickup point.',
  ],
  ['Este envío ya no está en el punto.', 'This shipment is no longer at the pickup point.'],
  ['Una entrega en el mostrador la hace una persona.', 'A counter pickup is done by a person.'],
  [
    'Ese número de seguimiento no es de este envío.',
    'That tracking number isn’t from this shipment.',
  ],
  ['Este paquete no está disponible para retirar.', 'This package isn’t ready for pickup.'],
  [
    'Escribe la cédula de quien retira (por ejemplo V-12345678).',
    'Enter the ID of the person picking up (for example V-12345678).',
  ],
  [
    'La cédula no es la del destinatario. Si retira otra persona, márcalo como tercero autorizado.',
    'That ID isn’t the recipient’s. If someone else is picking up, mark them as an authorized third party.',
  ],
  [
    'Este envío se cobra al retirar: registra el cobro.',
    'This shipment is paid at pickup: record the payment.',
  ],
  // Divoox Flex · Fase 6 (cobro contra entrega).
  ['La tasa la pone una persona, no una clave.', 'The rate is set by a person, not an API key.'],
  ['En este país no hace falta una tasa del día.', 'This country doesn’t need a daily rate.'],
  ['Filtro inválido.', 'Invalid filter.'],
  [
    'Recibir dinero lo hace una persona, no una clave.',
    'Receiving money is done by a person, not an API key.',
  ],
  ['Esta ruta no tiene cobros por recibir.', 'This route has no collections to receive.'],
  [
    'Este envío se cobra al entregar: no se puede dejar sin contacto.',
    'This shipment is cash on delivery: it can’t be left without contact.',
  ],
  [
    'Este envío se cobra al entregar: registra el cobro.',
    'This shipment is cash on delivery: record the payment.',
  ],
  [
    'Escribe el nombre de quien recibe y paga.',
    'Enter the name of the person receiving and paying.',
  ],
  [
    'Escribe la cédula de quien recibe y paga (por ejemplo V-12345678).',
    'Enter the ID of the person receiving and paying (for example V-12345678).',
  ],
  [
    'Ese método no va en esa moneda (por ejemplo, Zelle es en dólares y pago móvil en bolívares).',
    'That method doesn’t use that currency (for example, Zelle is in dollars and pago móvil in bolívares).',
  ],
  [
    'Escribe la referencia del pago (los últimos números del comprobante).',
    'Enter the payment reference (the last digits of the receipt).',
  ],
  [
    'El monto cobrado es menor que lo que hay que cobrar.',
    'The amount collected is less than the amount due.',
  ],
  [
    'En este país Flex no lleva cobro contra entrega.',
    'Flex doesn’t offer cash on delivery in this country.',
  ],
  // Divoox Flex · Fase 5 (ubicación exacta).
  [
    'El documento del destinatario no tiene una forma válida (por ejemplo V-12345678).',
    'The recipient’s ID doesn’t look valid (for example V-12345678).',
  ],
  [
    'Escribe un punto de referencia (por ejemplo: «casa azul frente a la panadería»).',
    'Add a landmark (for example: “blue house across from the bakery”).',
  ],
  [
    'Este paquete ya va en camino: ya no se cambia la ubicación.',
    'This package is already on its way: the location can no longer be changed.',
  ],
  ['Este enlace no existe o venció.', 'This link doesn’t exist or has expired.'],
  ['Ese paquete no existe.', 'That package doesn’t exist.'],
  [
    'La búsqueda de direcciones se activa muy pronto. Marca el punto en el mapa.',
    'Address search is coming soon. Mark the spot on the map.',
  ],
  [
    'No pudimos buscar la dirección. Marca el punto en el mapa.',
    'We couldn’t search for the address. Mark the spot on the map.',
  ],
  ['Esa dirección no existe.', 'That address doesn’t exist.'],
  ['Ese lugar no existe.', 'That place doesn’t exist.'],
  ['Esa tarea de medición no existe.', 'That measuring task doesn’t exist.'],
  ['Elige solo cuentas de conductor activas.', 'Choose active driver accounts only.'],
  ['Todos los lugares tienen que ser de esta ciudad.', 'Every place has to be in this city.'],
  ['Esta tarea ya está cerrada.', 'This task is already closed.'],
  ['Esa medición no existe.', 'That measurement doesn’t exist.'],
  ['Esta medición ya se revisó.', 'This measurement was already reviewed.'],
  ['Un lugar no cambia de ciudad.', 'A place never changes city.'],
  [
    'Esta medición no tiene la precisión mínima.',
    'This measurement doesn’t meet the minimum accuracy.',
  ],
  [
    'El lugar cambió desde que se tomó esta medición. Recházala y pide medirlo otra vez.',
    'The place changed after this measurement was taken. Reject it and ask for a new one.',
  ],
  ['Esta medición no tiene foto.', 'This measurement has no photo.'],
  [
    'Esta tarea ya se cerró. Gracias por tu ayuda.',
    'This task is already closed. Thanks for your help.',
  ],
  ['Ese lugar no está en esta tarea.', 'That place isn’t in this task.'],
  [
    'La foto llegó sin tu ubicación. Activa la ubicación y tómala otra vez.',
    'The photo arrived without your location. Turn on location and take it again.',
  ],
  [
    'Esa foto es vieja. Tómala otra vez en el lugar.',
    'That photo is old. Take it again at the place.',
  ],
  ['Toma la foto en el lugar que mediste.', 'Take the photo at the place you measured.'],
  ['Esa foto no existe.', 'That photo doesn’t exist.'],
  [
    'La hora de tu teléfono no está bien. Corrígela y vuelve a intentar.',
    'Your phone’s time is wrong. Fix it and try again.',
  ],
  [
    'Esa ubicación es vieja. Toca «Estoy aquí» otra vez.',
    'That location is old. Tap «I’m here» again.',
  ],
  // C-LUGARES-PROPIOS (27 nov 2026): los lugares propios de cada ciudad.
  [
    'Ese precio del tabulador no es de esta ciudad.',
    'That fixed-price route isn’t from this city.',
  ],
  [
    'Un lugar no cambia de ciudad: créalo en la otra.',
    'A place can’t move to another city: create it in the other one.',
  ],
  // Divoox Moto · M1 (cotización de viajes).
  ['Esa emergencia ya fue atendida.', 'That emergency was already handled.'],
  [
    'La persona no lo contestó en la app. Si te lo dijo hablando, elige «Hablamos: fue sin querer».',
    'The person didn’t answer that in the app. If they told you by phone, choose «We talked: it was an accident».',
  ],
  ['Solo se califica un viaje terminado.', 'Only completed rides can be rated.'],
  [
    'Tu saldo prepago no alcanza para la comisión de este viaje. Recarga para aceptarlo.',
    'Your prepaid balance doesn’t cover the commission for this ride. Top up to accept it.',
  ],
  ['Este viaje ya terminó.', 'This ride has already ended.'],
  // C-VIAJE-PROGRAMADO (14 nov 2026).
  [
    'Elige una hora de al menos 30 minutos desde ahora.',
    'Pick a time at least 30 minutes from now.',
  ],
  ['Se puede reservar hasta 7 días adelante.', 'You can schedule up to 7 days ahead.'],
  [
    'Puedes tener hasta 5 viajes programados a la vez.',
    'You can have up to 5 scheduled rides at a time.',
  ],
  [
    'Para reservar con tarjeta, primero paga un viaje con tarjeta en la app (queda guardada).',
    'To schedule with a card, first pay for a ride with a card in the app (it stays saved).',
  ],
  ['Esa reserva no existe.', 'That reservation doesn’t exist.'],
  [
    'Tu viaje ya está buscando conductor: cancélalo desde la pantalla del viaje.',
    'Your ride is already looking for a driver: cancel it from the ride screen.',
  ],
  ['La reserva cambió. Actualiza la pantalla.', 'The reservation changed. Refresh the screen.'],
  ['Esa miniatura no cumple las medidas.', 'That thumbnail doesn’t meet the size limits.'],
  ['Primero aprueba la verificación.', 'Approve the verification first.'],
  [
    'Este viaje ya no está activo: el chat se cerró.',
    'This ride is no longer active: the chat is closed.',
  ],
  ['Escribe un mensaje.', 'Write a message.'],
  [
    'La foto de entrega se toma con el paquete a bordo.',
    'The delivery photo is taken with the package on board.',
  ],
  [
    'El Autodriver de pruebas tiene un viaje abierto: ciérralo primero.',
    'The test driver has an open ride: close it first.',
  ],
  // C-MOTO-VENEZUELA (13 nov 2026).
  ['Escribe la tarifa del servicio para esta ciudad.', 'Enter the service fare for this city.'],
  [
    'Este país todavía no tiene su perfil de viajes. Hay que crearlo antes de abrir una ciudad.',
    'This country does not have its ride profile yet. Create it before opening a city.',
  ],
  // C-COMIDA-CIUDAD y C-COMIDA-VENEZUELA (13 nov 2026).
  [
    'En Estados Unidos Comida usa la configuración de siempre: no se abre con este paso.',
    'In the United States, Food uses the usual settings: it isn’t opened with this step.',
  ],
  [
    'En producción Comida no se abre en un país nuevo desde aquí: necesita la orden de Richard.',
    'In production, Food isn’t opened in a new country from here: it needs Richard’s go-ahead.',
  ],
  ['Escribe las tarifas de comida de este país.', 'Enter this country’s food fees.'],
  // C-COMIDA-VE-CIRCUITO (13 nov 2026).
  [
    'Este pedido se paga por pago móvil y no tienes una cuenta para recibirlo. Agrégala en Ganancias.',
    'This order is paid by mobile payment and you don’t have an account to receive it. Add one in Earnings.',
  ],
  ['Este pedido no es tuyo.', 'This order isn’t yours.'],
  ['Este pedido no se paga por pago móvil.', 'This order isn’t paid by mobile payment.'],
  ['Escribe los topes de comida de este país.', 'Enter this country’s food limits.'],
  // C-PAPELES-CONDUCTOR (13 nov 2026).
  ['Esa ciudad no está disponible.', 'That city isn’t available.'],
  ['Falta el viaje o los segundos (1 a 3600).', 'The trip or the seconds (1 to 3600) are missing.'],
  ['Ese viaje no es del conductor de pruebas.', "That trip doesn't belong to the test driver."],
  ['Primero hay que abrir la ciudad de pruebas.', 'Open the test city first.'],
  [
    'El conductor de pruebas tiene un viaje abierto: ciérralo primero.',
    'The test driver has an open ride: close it first.',
  ],
  ['Desconéctate antes de cambiar de ciudad.', 'Go offline before changing your city.'],
  ['Desconéctate antes de cambiar de vehículo.', 'Go offline before changing your vehicle.'],
  ['Ya está en esa ciudad.', 'They’re already in that city.'],
  [
    'No se pudo preparar su código nuevo. Intenta otra vez.',
    'We couldn’t prepare their new code. Try again.',
  ],
  [
    'Se conectó o empezó un trabajo mientras tanto: no se cambió nada. Intenta otra vez cuando esté desconectado.',
    'They went online or started a job in the meantime: nothing changed. Try again when they’re offline.',
  ],
  [
    'Está conectado: tiene que desconectarse antes de cambiar de ciudad.',
    'They’re online: they have to go offline before changing city.',
  ],
  [
    'En este país los viajes no necesitan tasa de referencia.',
    'Rides in this country don’t need a reference rate.',
  ],
  ['El pago cambió. Actualiza la pantalla.', 'The payment changed. Refresh the screen.'],
  [
    'Solo puedes elegir una ciudad de tu país. Para cambiar de país, escribe a soporte.',
    'You can only choose a city in your country. To change countries, contact support.',
  ],
  [
    'Ya cambiaste de ciudad hoy. Podrás cambiarla otra vez dentro de 24 horas.',
    'You already changed your city today. You can change it again in 24 hours.',
  ],
  [
    'Tiene un viaje en curso: cámbiala cuando termine.',
    'They have a ride in progress: change it once it ends.',
  ],
  [
    'Ya confirmaste este pago. Si hay que cambiarlo, escribe a soporte desde Ayuda.',
    'You already confirmed this payment. To change it, contact support from Help.',
  ],
  [
    'No se pudo aprobar: a esta verificación le faltan el documento o la selfie. Pídele a la persona que vuelva a tomar las fotos.',
    'It couldn’t be approved: this verification is missing the ID or the selfie. Ask the person to take the photos again.',
  ],
  ['No encontramos a esa persona.', 'We couldn’t find that person.'],
  // C-RECARGAS-PREPAGO y C-PAGO-MOVIL-VIAJE (13 nov 2026).
  [
    'Ninguna ciudad de ese país cobra en esa moneda.',
    'No city in that country charges in that currency.',
  ],
  ['Este viaje no es tuyo.', 'This ride isn’t yours.'],
  // C-MOTO-POR-PAIS (13 nov 2026).
  ['Este servicio no se puede abrir en ese país.', 'This service can’t be opened in that country.'],
  [
    'Confirma que lo legal y el seguro de pasajeros de ese país están listos.',
    'Confirm that the legal work and rider insurance for that country are ready.',
  ],
  ['Este viaje no se paga por pago móvil.', 'This ride isn’t paid by mobile payment.'],
  [
    'Confirma el pago cuando el pasajero ya esté a bordo.',
    'Confirm the payment once the rider is on board.',
  ],
  [
    'Ese método de pago no está disponible en tu ciudad.',
    'That payment method isn’t available in your city.',
  ],
  [
    'Termina tu viaje en curso antes de cambiar de ciudad.',
    'Finish your current ride before changing cities.',
  ],
  [
    'Falta la fecha de nacimiento de esta persona para aprobar la edad.',
    'This person’s date of birth is missing, so their age can’t be approved.',
  ],
  ['Este enlace no existe.', 'This link doesn’t exist.'],
  ['Esa cotización no existe.', 'That quote doesn’t exist.'],
  [
    'El precio venció. Vuelve a cotizar el viaje.',
    'The price expired. Get a new quote for the ride.',
  ],
  ['La tarea ya no está disponible.', 'This task is no longer available.'],
  [
    'Los viajes para ti ya no usan código de inicio.',
    'Rides you book for yourself no longer require a pickup code.',
  ],
  ['Ya tienes un viaje en curso.', 'You already have a ride in progress.'],
  [
    'El viaje ya empezó: ya no se puede cambiar de conductor.',
    'The ride already started: you can’t change drivers anymore.',
  ],
  [
    'Este viaje ya no tiene conductor asignado. Actualiza la pantalla.',
    'This ride no longer has a driver assigned. Refresh the screen.',
  ],
  ['Ese viaje no existe.', 'That ride doesn’t exist.'],
  [
    'El viaje ya empezó: ya no se puede cancelar desde la app.',
    'The ride has started and can’t be canceled from the app.',
  ],
  ['El viaje cambió. Actualiza la pantalla.', 'The ride changed. Refresh the screen.'],
  [
    'Todavía no estás en el punto de recogida. Acércate y vuelve a intentarlo.',
    'You’re not at the pickup point yet. Get closer and try again.',
  ],
  // C-PIN-MATA-MAPA
  [
    'Estás lejos del punto de recogida. Si ya estás con tu pasajero, pídele su PIN para empezar.',
    'You’re far from the pickup point. If you’re already with your rider, ask for their PIN to start.',
  ],
  [
    'Empiezas a más de 1 km del punto marcado: tu pasajero tiene que aceptar el precio desde aquí en su app. Pídele que lo confirme y vuelve a deslizar.',
    'You’re starting more than 1 km from the pickup point: your rider has to accept the price from here in their app. Ask them to confirm it and slide again.',
  ],
  [
    'Tu pasajero no aceptó el precio desde aquí. Empieza a menos de 1 km del punto marcado, con el mismo precio, o suelta el viaje.',
    'Your rider didn’t accept the price from here. Start within 1 km of the pickup point, at the same price, or release the ride.',
  ],
  // C-PIN-CON-SALIDA
  [
    'El código no coincide. Tu pasajero lo tiene en su app, en la pantalla del viaje: pídele que te lo lea de ahí. Le acabamos de mandar un aviso con su código.',
    'The code doesn’t match. Your rider has it in their app, on the trip screen: ask them to read it from there. We just sent them a notification with their code.',
  ],
  [
    'El código no coincidió cinco veces, así que le mandamos un código NUEVO a tu pasajero. Pídele que lo lea en su app, en la pantalla del viaje, y escríbelo.',
    'The code didn’t match five times, so we sent your rider a NEW code. Ask them to read it in their app, on the trip screen, and type it in.',
  ],
  [
    'El código no coincide. Pídele a tu pasajero que abra el viaje en su app y toque «Ya estoy con mi conductor»: con eso empiezas sin código.',
    'The code doesn’t match. Ask your rider to open the trip in their app and tap “I’m with my driver”: that lets you start without a code.',
  ],
  ['Tu viaje ya empezó.', 'Your trip already started.'],
  [
    'Ya no hay un precio por confirmar en este viaje.',
    'There’s no price left to confirm on this ride.',
  ],
  [
    'El precio cambió. Revísalo y confirma otra vez.',
    'The price changed. Check it and confirm again.',
  ],
  ['Este viaje ya no admite cambiar la recogida.', 'This ride can no longer change its pickup.'],
  [
    'El viaje cambió mientras lo confirmabas. Vuelve a intentarlo.',
    'The ride changed while you were confirming. Try again.',
  ],
  ['Tu conductor todavía no está en camino.', 'Your driver isn’t on the way yet.'],
  ['Tu conductor todavía no marcó que llegó.', 'Your driver hasn’t marked that they arrived yet.'],
  ['Ese aviso no existe.', 'That alert doesn’t exist.'],
  [
    'Desde aquí el viaje es demasiado largo para este servicio.',
    'From here the ride is too long for this service.',
  ],
  [
    'Estás lejos del punto de recogida. Vuelve a donde te espera tu pasajero para iniciar el viaje.',
    'You’re far from the pickup point. Go back to where your rider is waiting to start the ride.',
  ],
  ['¿El pasajero se bajó antes del destino?', 'Did the rider get off before the drop-off?'],
  [
    'Espera a tu pasajero hasta que termine el tiempo de espera gratis.',
    'Wait for your rider until the free waiting time is over.',
  ],
  [
    'Demasiados intentos con el código. Llama a soporte desde la app.',
    'Too many attempts with the code. Call support from the app.',
  ],
  ['Todavía no llegamos a esa dirección.', 'We don’t serve that address yet.'],
  [
    'El destino queda fuera de la ciudad del viaje.',
    'The destination is outside the city of this ride.',
  ],
  [
    'El destino tiene que estar en el mismo país del viaje.',
    'The destination has to be in the same country as the pickup.',
  ],
  // C-PRECIO-ZONA (24 nov 2026): precios fijos de la zona e ida y vuelta.
  ['Este trayecto no tiene precio de ida y vuelta.', 'This trip doesn’t have a round-trip price.'],
  ['Esa ruta no existe.', 'That route doesn’t exist.'],
  ['Un envío no tiene precio de ida y vuelta.', 'A delivery can’t have a round-trip price.'],
  [
    'El precio de ida y vuelta no puede ser menor que el de ida.',
    'The round-trip price can’t be lower than the one-way price.',
  ],
  // C-TARIFA-MADRUGADA y C-TABULADOR-NUCLEO (17 dic 2026).
  [
    'El precio de noche no puede ser menor que el de día.',
    'The night price can’t be lower than the day price.',
  ],
  [
    'El precio de madrugada no puede ser menor que el de día.',
    'The late-night price can’t be lower than the day price.',
  ],
  [
    'Ese grupo no tiene rutas encendidas en esta ciudad.',
    'That group has no routes turned on in this city.',
  ],
  [
    'La madrugada tiene que empezar y terminar a horas distintas.',
    'Late night has to start and end at different hours.',
  ],
  [
    'Una parada tiene que estar en el mismo país del viaje.',
    'Each stop has to be in the same country as the pickup.',
  ],
  [
    'No pudimos comprobar esa dirección. Prueba otra vez en un momento.',
    'We couldn’t check that address. Please try again in a moment.',
  ],
  [
    'Este servicio todavía no está disponible en tu ciudad.',
    'This service isn’t available in your city yet.',
  ],
  [
    'Este servicio todavía no tiene precio en tu ciudad.',
    'This service doesn’t have pricing in your city yet.',
  ],
  [
    'El destino está demasiado cerca del punto de recogida.',
    'The destination is too close to the pickup point.',
  ],
  [
    'El destino está demasiado lejos para este servicio.',
    'The destination is too far for this service.',
  ],
  // Divoox Carro (rama fase-carro-1, 13 nov 2026).
  ['No hay foto para mostrar.', 'There’s no photo to show.'],
  ['Este viaje no llegó a tener conductor.', 'This ride never had a driver.'],
  [
    'Pasaron más de 30 días desde este viaje. Escríbenos desde Ayuda.',
    'It’s been more than 30 days since this ride. Write to us from Help.',
  ],
  // C-BUSCADOR-SERIO y C-FILTROS-GUARDADOS (15 nov 2026).
  ['La página pedida no es válida.', 'The requested page isn’t valid.'],
  ['Esa pantalla no guarda filtros.', 'That screen doesn’t save filters.'],
  ['Los filtros guardados son demasiado grandes.', 'The saved filters are too large.'],
  // C-FICHA-OPERACION y C-MONITOREO-SERVICIOS (15 nov 2026).
  [
    'Escribe el código del pedido o del viaje (por ejemplo, 407F2F).',
    'Type the order or ride code (for example, 407F2F).',
  ],
  [
    'No encontramos un pedido ni un viaje con ese código.',
    'We couldn’t find an order or a ride with that code.',
  ],
  [
    'Hay varios pedidos o viajes con ese código: escribe más letras del código.',
    'Several orders or rides match that code: type more of the code.',
  ],
  [
    'No encontramos al cliente de ese pedido o viaje.',
    'We couldn’t find the customer for that order or ride.',
  ],
  ['Escribe el asunto.', 'Type the subject.'],
  ['Cuenta qué pasó.', 'Tell us what happened.'],
  // C-PLACA-CRUZADA (5 dic 2026)
  ['Ese documento no existe.', 'That document does not exist.'],
  ['Ese documento ya no está pedido de nuevo.', 'That document is no longer requested again.'],
  ['Ese documento no tiene una pausa puesta.', 'That document has no pause on it.'],
  [
    'Ese documento no estaba aprobado: no se puede dar por bueno sin una foto nueva.',
    'That document was not approved: it cannot be accepted without a new photo.',
  ],
  [
    'Esa pausa la puso el equipo de Divoox. Escríbele a soporte para que la revise.',
    'That pause was set by the Divoox team. Write to support to have it reviewed.',
  ],
  ['No encontramos el archivo.', 'We could not find that file.'],
  [
    'La placa solo se lee en la foto de la placa o en el registro.',
    'The plate is only read from the photo of the plate or the registration.',
  ],
  [
    'La lectura automática no está disponible en este momento; la revisa una persona.',
    'Automatic reading is not available right now; a person will review it.',
  ],
  // C-LECTURA-SIN-CASILLA (12 dic 2026)
  [
    'Este conductor eligió revisión solo por una persona: la placa la revisa una persona.',
    'This driver chose review by a person only: a person reviews the plate.',
  ],
  // C-IPHONE-ESPERA-EL-SI (12 dic 2026)
  ['No pudimos guardar tu foto. Inténtalo otra vez.', 'We couldn’t save your photo. Try again.'],
  [
    'No pudimos enviar tu verificación. Inténtalo otra vez.',
    'We couldn’t send your verification. Try again.',
  ],
  [
    'Este conductor usa iPhone y todavía no contestó el aviso de la app: la placa la revisa una persona.',
    'This driver uses iPhone and hasn’t answered the in-app notice yet: a person reviews the plate.',
  ],
  // C-GERENTE-CONTACTO: «Datos para mi equipo».
  [
    'Ese enlace abre un chat, no un grupo. Pega el enlace de invitación del grupo (empieza con chat.whatsapp.com).',
    'That link opens a chat, not a group. Paste the group invite link (it starts with chat.whatsapp.com).',
  ],
  [
    'Ese número no parece un teléfono válido.',
    "That number doesn't look like a valid phone number.",
  ],
  ['Elige tu banco de la lista.', 'Pick your bank from the list.'],
  // C-GEOBLOQUEO-SANCIONES
  [
    'No hay servicio en ese lugar. Escribe otra dirección.',
    'There is no service at that location. Enter another address.',
  ],
  [
    'País no válido. Usa dos letras, como CU o US.',
    'Invalid country. Use two letters, like CU or US.',
  ],
  ['Divoox no está disponible en tu región.', 'Divoox is not available in your region.'],
  [
    'Escribe la cédula o el RIF con su letra, por ejemplo V-12345678.',
    'Enter the ID or RIF with its letter, for example V-12345678.',
  ],
  [
    'Solo un Gerente de Zona puede cargar los datos para su equipo.',
    'Only a Zone Manager can enter the details for their team.',
  ],
]);

/** El idioma que pidió quien llama: «x-idioma» (apps y panel) o, si no viene, el del navegador. */
export function idiomaDeLaPeticion(cabecera: (n: string) => string | undefined): 'es' | 'en' {
  const pedido = cabecera('x-idioma');
  if (pedido === 'es' || pedido === 'en') return pedido;
  return (cabecera('accept-language') ?? '').toLowerCase().startsWith('es') ? 'es' : 'en';
}

/**
 * Mensajes con datos variables (cantidades, códigos, nombres de columnas). Lo variable se copia
 * tal cual; las palabras fijas alrededor se traducen. Candado C-INGLES-PRINCIPAL.
 */
const PARTES = new Map([
  ['la foto', 'the photo'],
  ['el PIN', 'the PIN'],
  ['la firma', 'the signature'],
]);
/** C-VENTA-MOTIVO: «10,50 dólares» → «10.50 dollars». */
const dolaresEn = (s = '') =>
  s
    .replace(/[.,]/g, (c) => (c === '.' ? ',' : '.'))
    .replace(/dólares$/, 'dollars')
    .replace(/dólar$/, 'dollar');

const VEHICULO_EN = new Map([
  ['moto', 'motorcycle'],
  ['carro', 'car'],
  ['bicicleta', 'bicycle'],
]);

/** C-SCOOTER-ES-MOTO: lo que falta para pasar un vehículo a otro tipo (`FALTA_DICHA`). */
const FALTA_VEHICULO_EN = new Map([
  ['la placa', 'the license plate'],
  ['el estado de la placa', 'the plate state'],
  ['la foto del frente', 'the front photo'],
  ['la foto de la placa', 'the plate photo'],
  ['la foto del interior', 'the interior photo'],
  ['el título o carnet de circulación', 'the title or registration'],
  ['el seguro', 'the insurance'],
]);

export const MENSAJES_EN_PATRONES: [RegExp, (m: RegExpExecArray) => string][] = [
  [
    /^Para pasarlo a (moto|carro), primero sube en su ficha: (.+)\.$/,
    (m) =>
      `To change it to ${VEHICULO_EN.get(m[1] ?? '') ?? m[1]}, first upload in their file: ${(
        m[2] ?? ''
      )
        .split(', ')
        .map((x) => FALTA_VEHICULO_EN.get(x) ?? x)
        .join(', ')}.`,
  ],
  [
    /^Cambiaron tus ganancias\. Puedes pasar hasta (\d+\.\d{2} [A-Z]{3})\. Revisa el monto antes de confirmar\.$/,
    (m) => `Your earnings changed. You can move up to ${m[1]}. Check the amount before confirming.`,
  ],
  ...MENSAJES_EN_PATRONES_COPIA_BASE,
  ...MENSAJES_EN_PATRONES_CAMIONES,
  ...MENSAJES_EN_PATRONES_VIAJE_DIRECTO,
  ...MENSAJES_EN_PATRONES_CUPON_GERENTE,
  // C-FIADO-RECIBO (26 dic 2026): los montos van como los escribe el servidor.
  [
    /^Esta persona ya debe (.+) de fiado\. Con esta carga pasaría el máximo de (.+) que se le puede fiar\.$/,
    (m) =>
      `This person already owes ${m[1]} in credit. With this top-up they would pass the ${m[2]} maximum that can be given on credit.`,
  ],
  [
    /^Esta persona debe (.+)\. El pago no puede ser mayor que lo que debe\.$/,
    (m) => `This person owes ${m[1]}. The payment can’t be more than what they owe.`,
  ],
  [
    /^Esa carga ya se guardó: (.+) por «(.+)»\. Para hacer otra, cierra este formulario y ábrelo de nuevo\.$/,
    (m) =>
      `That top-up was already saved: ${m[1]} for “${m[2]}”. To make another one, close this form and open it again.`,
  ],
  [
    /^Ese pago ya se guardó por (.+)\. Para anotar otro, cierra este formulario y ábrelo de nuevo\.$/,
    (m) =>
      `That payment was already saved for ${m[1]}. To record another one, close this form and open it again.`,
  ],
  // C-CUPON-COMIDA (25 dic 2026)
  [/^Este cupón es para pedir en (.+)\.$/, (m) => `This coupon is for ordering from ${m[1]}.`],
  [
    /^Cada cupón cubre como mucho (\d+) dólares de comida\.$/,
    (m) => `Each coupon covers at most ${m[1]} dollars of food.`,
  ],
  [
    /^Un lote lleva entre 1 y (\d+) cupones\.$/,
    (m) => `A batch has between 1 and ${m[1]} coupons.`,
  ],
  // C-GERENTE-DEL-ESTADO (13 dic 2026)
  [
    /^(.+) ya tiene su Gerente de todo el estado\.$/,
    (m) => `${m[1]} already has its whole-state Manager.`,
  ],
  // C-VENTA-MOTIVO (13 dic 2026): por qué no entró una venta de saldo, con sus montos.
  [
    /^La recarga mínima en tu ciudad es de (.+)\.$/,
    (m) => `The minimum top-up in your city is ${dolaresEn(m[1])}.`,
  ],
  [/^El máximo por venta es de (.+)\.$/, (m) => `The maximum per sale is ${dolaresEn(m[1])}.`],
  // C-RECARGA-MONTO-RECIBIDO (24 dic 2026): lo que llegó no se puede acreditar, y qué hacer.
  [
    /^Ese monto es mucho más alto que el que reportó el conductor: lo más que puedes confirmar aquí es (.+)\. Revisa los ceros\. Si de verdad llegó tanto, escríbele a Divoox\.$/,
    (m) =>
      `That amount is much higher than what the driver reported: the most you can confirm here is ${dolaresEn(m[1])}. Check the zeros. If that much really arrived, write to Divoox.`,
  ],
  // C-RECARGA-SIN-COMPROBANTE (30 dic 2026).
  [
    /^Lo que llegó alcanza para (.+) de saldo y la recarga mínima en tu ciudad es de (.+)\. No se acreditó nada\.$/,
    (m) =>
      `What arrived covers ${dolaresEn(m[1])} of balance and the minimum top-up in your city is ${dolaresEn(m[2])}. Nothing was credited.`,
  ],
  [
    /^Sin el comprobante del conductor, lo más que puedes acreditar de una vez es (.+) y este pago es de (.+)\. No se acreditó nada: escríbele a Divoox\.$/,
    (m) =>
      `Without the driver’s receipt, the most you can credit at once is ${dolaresEn(m[1])} and this payment is ${dolaresEn(m[2])}. Nothing was credited: write to Divoox.`,
  ],
  [
    /^Tu saldo para vender es de (.+) y este pago es de (.+)\. No se acreditó nada: pídele a Divoox que te lo recargue\.$/,
    (m) =>
      `Your balance to sell is ${dolaresEn(m[1])} and this payment is ${dolaresEn(m[2])}. Nothing was credited: ask Divoox to top it up.`,
  ],
  [
    /^Sin el comprobante del conductor puedes acreditar hasta (.+) en 24 horas y ya llevas (.+)\. No se acreditó nada\.$/,
    (m) =>
      `Without the driver’s receipt you can credit up to ${dolaresEn(m[1])} in 24 hours and you have already credited ${dolaresEn(m[2])}. Nothing was credited.`,
  ],
  [
    /^En las últimas (\d+) horas ya le vendiste ese mismo monto a este conductor en «Vender saldo»\. No se acreditó otra vez\. Si es otro pago, pídele que lo envíe desde su app\.$/,
    (m) =>
      `In the last ${m[1]} hours you already sold this driver that same amount in “Sell balance.” It was not credited again. If it is another payment, ask them to send it from their app.`,
  ],
  [
    /^En las últimas (\d+) horas ya le vendiste ese mismo monto a este conductor, anotado en efectivo\. No se acreditó otra vez\. Si este es otro pago, confírmalo con tu PIN\.$/,
    (m) =>
      `In the last ${m[1]} hours you already sold this driver that same amount, recorded as cash. It was not credited again. If this is another payment, confirm it with your PIN.`,
  ],
  [
    /^Ese pago móvil ya se registró sin el comprobante del conductor, con la referencia (.+)\. No se acreditó otra vez\. Revisa «Recargas»\.$/,
    (m) =>
      `This mobile payment was already registered without the driver’s receipt, with reference ${m[1]}. It was not credited again. Check “Top-ups.”`,
  ],
  [
    /^Lo que llegó alcanza para (.+) de saldo y la recarga mínima en tu ciudad es de (.+)\. No se acreditó nada: pídele al conductor que te mande lo que falta y confirma con el total que llegó\.$/,
    (m) =>
      `What arrived covers ${dolaresEn(m[1])} of balance and the minimum top-up in your city is ${dolaresEn(m[2])}. Nothing was credited: ask the driver to send the rest and confirm with the total that arrived.`,
  ],
  [
    /^Lo que llegó equivale a (.+) de saldo y el máximo por venta es de (.+)\. No se acreditó nada: escríbele a Divoox para que te suba el tope\.$/,
    (m) =>
      `What arrived equals ${dolaresEn(m[1])} of balance and the maximum per sale is ${dolaresEn(m[2])}. Nothing was credited: write to Divoox to raise your limit.`,
  ],
  [
    /^Llegó menos de lo pedido: se acreditan (.+) en vez de (.+)\. Revisa los ceros\. Si es lo que llegó, marca que lo confirmas\.$/,
    (m) =>
      `Less than requested arrived: ${dolaresEn(m[1])} will be credited instead of ${dolaresEn(m[2])}. Check the zeros. If that is what arrived, tick the box to confirm it.`,
  ],
  // C-RECARGA-PAGO-MOVIL: lo más que el conductor puede recargar ahora con su Gerente.
  [
    /^Lo más que puedes recargar ahora es (.+)\.$/,
    (m) => `The most you can top up right now is ${dolaresEn(m[1])}.`,
  ],
  [
    /^Hoy ya vendiste (.+) y tu tope del día es de (.+)\. Hoy puedes vender hasta (.+) más\.$/,
    (m) =>
      `Today you already sold ${dolaresEn(m[1])} and your daily limit is ${dolaresEn(m[2])}. You can sell up to ${dolaresEn(m[3])} more today.`,
  ],
  [
    /^Ya llegaste a tu tope de ventas del día, de (.+)\. Mañana puedes seguir vendiendo\.$/,
    (m) => `You reached your daily sales limit of ${dolaresEn(m[1])}. You can sell again tomorrow.`,
  ],
  [
    /^Tu saldo para vender es de (.+) y esta venta es de (.+)\. Pídele a Divoox que te lo recargue\.$/,
    (m) =>
      `Your balance to sell is ${dolaresEn(m[1])} and this sale is ${dolaresEn(m[2])}. Ask Divoox to top it up.`,
  ],
  [
    /^El saldo para vender de tu Gerente de Zona es de (.+) y esta venta es de (.+)\. Avísale para que Divoox se lo recargue\.$/,
    (m) =>
      `Your Zone Manager’s balance to sell is ${dolaresEn(m[1])} and this sale is ${dolaresEn(m[2])}. Let them know so Divoox can top it up.`,
  ],
  [
    /^Tienes (.+) vendidos sin entregar a Divoox y tu tope es de (.+)\. Entrega lo vendido para seguir\.$/,
    (m) =>
      `You have ${dolaresEn(m[1])} sold and not yet handed to Divoox, and your limit is ${dolaresEn(m[2])}. Hand it over to keep selling.`,
  ],
  // C-TUTORIALES-VIDEO (13 dic 2026)
  [
    /^El video pesa ([\d.]+ MB)\. El máximo es ([\d.]+ MB); la meta, menos de ([\d.]+ MB)\.$/,
    (m) => `The video is ${m[1]}. The maximum is ${m[2]}; the goal is under ${m[3]}.`,
  ],
  [
    /^El video dura (\d+) segundos\. Un tutorial dura como mucho (\d+); la meta es de 30 a (\d+)\.$/,
    (m) =>
      `The video is ${m[1]} seconds long. A tutorial is at most ${m[2]}; the goal is 30 to ${m[3]}.`,
  ],
  [
    /^La carátula pesa demasiado\. El máximo es (\d+) KB: guárdala como WebP o JPG\.$/,
    (m) => `The cover is too large. The maximum is ${m[1]} KB: save it as WebP or JPG.`,
  ],
  // C-AGUA-RECARGA (9 dic 2026)
  [
    /^En un viaje caben de 1 a (\d+) botellones\. Ajusta la cantidad\.$/,
    (m) => `One trip carries 1 to ${m[1]} jugs. Adjust the quantity.`,
  ],
  // C-VIAJE-TERCERO (6 dic 2026): los mensajes con el nombre de la persona o de quien pidió.
  [
    /^Para pagar en efectivo tienes que estar con (.+) cuando la recojan\. Si no, elige saldo o pago móvil\.$/,
    (m) =>
      `To pay in cash you need to be with ${m[1]} at pickup. If not, choose balance or another payment method.`,
  ],
  [
    /^Antes de que (.+) suba, confirma que te llegó el pago móvil\.$/,
    (m) => `Before ${m[1]} gets in, confirm you received the mobile payment.`,
  ],
  [
    /^Antes de empezar, cobra el viaje en efectivo a (.+) y toca «Cobré en efectivo»\.$/,
    (m) => `Before starting, collect the cash from ${m[1]} and tap “Cash collected”.`,
  ],
  // C-FLOTA-REGIMEN: agregar a la flota a quien ya está en la de otro socio.
  [
    /^Ya está en la flota de (.+)\. Primero hay que quitarlo de esa flota\.$/,
    (m) => `Already in ${m[1]}’s fleet. Remove them from that fleet first.`,
  ],
  // C-INGLES-LIMITE (2 dic 2026): los errores por fila de la importación de Flex.
  [
    /^Ya existe un envío con la referencia «(.+)»\.$/,
    (m) => `A shipment with reference “${m[1]}” already exists.`,
  ],
  [
    /^Referencia «(.+)» repetida en la hoja \(fila (\d+)\)\.$/,
    (m) => `Reference “${m[1]}” is repeated in the sheet (row ${m[2]}).`,
  ],
  // C-CANCELACION-JUSTA (2 dic 2026): la suspensión por strikes (apagada hasta que el equipo la encienda).
  [
    /^Tu cuenta no puede pedir viajes hasta el (\S+) por cancelar viajes cuando tu conductor ya iba en camino\.$/,
    (m) =>
      `Your account can’t request rides until ${m[1]} for canceling rides after your driver was already on the way.`,
  ],
  // C-PAGO-DIVIDIDO: el rango de la parte por Pago Móvil.
  [
    /^Por Pago Móvil puedes mandar entre ([\d.]+) y ([\d.]+) ([A-Z]{3}); el resto va en efectivo\.$/,
    (m) =>
      `By Pago Móvil you can send between ${m[1]} and ${m[2]} ${m[3]}; the rest is paid in cash.`,
  ],
  // C-ESTOY-AQUI: la precisión del GPS y la distancia al lugar al medir.
  [
    /^El GPS todavía no es preciso \((\d+) m\)\. Espera unos segundos al aire libre o acércate más, hasta (\d+) m o menos\.$/,
    (m) =>
      `Your GPS isn’t accurate yet (${m[1]} m). Wait a few seconds outdoors or move closer, to ${m[2]} m or less.`,
  ],
  [
    /^Estás a ([\d.,]+ k?m) de «(.+)»\. Toca «Estoy aquí» cuando llegues al lugar\.$/,
    (m) => `You’re ${m[1]!.replace(',', '.')} from «${m[2]}». Tap «I’m here» when you get there.`,
  ],
  [
    /^La medición queda a más de (\d+) km del lugar\. Si de verdad está allá, cámbialo a mano en «Lugares propios»\.$/,
    (m) =>
      `The measurement is more than ${m[1]} km from the place. If it really is there, change it by hand in «Own places».`,
  ],
  // C-TELEFONO-TOPES: la espera creciente entre códigos.
  [
    /^Espera (\d+) segundos para pedir otro código\.$/,
    (m) => `Wait ${m[1]} seconds before requesting another code.`,
  ],
  [/^Un viaje puede llevar hasta (\d+) paradas\.$/, (m) => `A ride can have up to ${m[1]} stops.`],
  // C-REGALO-TODAS: la entrega de una vez exige escribir cuántas cuentas faltan.
  [
    /^Faltan (\d+) cuentas, no (\d+)\. Revisa el número y vuelve a intentar\.$/,
    (m) => `${m[1]} accounts are missing, not ${m[2]}. Check the number and try again.`,
  ],
  // C-TASA-CORDURA
  [
    /^Esa tasa se aleja más de (\d+) % de la oficial del Banco Central \(([\d.]+) por dólar\)\. Revisa el número\.$/,
    (m) =>
      `That rate is more than ${m[1]}% away from the Central Bank’s official rate (${m[2]} per dollar). Check the number.`,
  ],
  // C-CAMBIAR-CIUDAD-ADMIN (18 nov 2026)
  [
    /^Tiene papeles, vehículo o servicios de ([A-Z]{2}), que no valen en ([A-Z]{2}): el equipo tiene que revisarlos antes de cambiarlo de país\.$/,
    (m) =>
      `They have documents, a vehicle or services from ${m[1]} that aren’t valid in ${m[2]}: the team has to review them before changing their country.`,
  ],
  // C-CORREGIR-NOMBRE
  [
    /^Su identidad ya está aprobada: el nombre nuevo tiene que ser el de su documento \((.+)\)\.$/,
    (m) =>
      `Their identity is already approved: the new name has to be the one on their document (${m[1]}).`,
  ],
  [
    /^Es un cambio de país \(de ([A-Z]{2}) a ([A-Z]{2})\): confírmalo para seguir\.$/,
    (m) => `This is a country change (from ${m[1]} to ${m[2]}): confirm it to continue.`,
  ],
  [
    /^Tiene saldo o una cuenta de cobro en ([A-Z]{2}): ciérralos antes de cambiarlo de país\.$/,
    (m) =>
      `They have a balance or a payout account in ${m[1]}: close them before changing their country.`,
  ],
  [
    /^Este carro no cumple lo que pide esa categoría: (\d+) años como máximo y (\d+) plazas o más\.$/,
    (m) =>
      `This car doesn’t meet that category’s requirements: at most ${m[1]} years old and ${m[2]} seats or more.`,
  ],
  [
    // C-CLIENTE-AUSENTE (13 nov 2026): la espera sale de la configuración.
    /^Primero avisa que el cliente no aparece y espera (\d+) minutos\.$/,
    (m) => `First report that the customer isn’t there and wait ${m[1]} minutes.`,
  ],
  // G3: la edad mínima de reparto de su estado y su vehículo.
  [
    /^Esta persona tiene (\d+) años; para repartir en (.+) hacen falta (\d+)\.$/,
    (m) => {
      const [lugar, vehiculo] = String(m[2]).split(' en ');
      const con = vehiculo ? ` by ${VEHICULO_EN.get(vehiculo) ?? vehiculo}` : '';
      return `This person is ${m[1]}; to deliver in ${lugar}${con} they must be ${m[3]}.`;
    },
  ],
  [
    /^Esta persona todavía no tiene (\d+) años: no se puede aprobar\.$/,
    (m) => `This person isn’t ${m[1]} yet, so this can’t be approved.`,
  ],
  // C-COMIDA-CIUDAD (13 nov 2026).
  [
    /^Las tarifas de comida de este país están en ([A-Z]{3}) y esta ciudad cobra en ([A-Z]{3})\. Cambia primero la configuración del país\.$/,
    (m) =>
      `This country’s food fees are in ${m[1]} and this city charges in ${m[2]}. Change the country settings first.`,
  ],
  [
    /^En este país la comisión de comida está en ([A-Z, ]+) y esta ciudad cobra en ([A-Z]{3})\. Crea la política de comida en [A-Z]{3} antes de abrir Comida\.$/,
    (m) =>
      `In this country the food commission is set in ${m[1]} and this city charges in ${m[2]}. Create the food policy in ${m[2]} before opening Food.`,
  ],
  [
    // C-COMISION-MONEDA (13 nov 2026).
    /^En este país la comisión de los conductores está en ([A-Z, ]+) y esta ciudad cobra en ([A-Z]{3})\. Crea la política de comisión en [A-Z]{3} antes de activar el servicio\.$/,
    (m) =>
      `In this country the driver commission is set in ${m[1]} and this city charges in ${m[2]}. Create the commission policy in ${m[2]} before turning on the service.`,
  ],
  [
    /^Ese peso pasa del 15 % sobre lo que pidió el cliente \(máximo ([\d.]+ ?[a-zA-Z]*)\)\. Quita un poco o márcalo como faltante\.$/,
    (m) =>
      `That weight is more than 15% over what the customer ordered (up to ${m[1]}). Take some off or mark it as missing.`,
  ],
  [
    /^A esta hora la ley no permite vender alcohol aquí\. Se puede pedir desde las (\d{1,2}:\d{2})\. Quita el alcohol del carrito o prográmalo para más tarde\.$/,
    (m) =>
      `Alcohol can’t be sold here at this hour by law. You can order it from ${m[1]}. Remove the alcohol from your cart or schedule the order for later.`,
  ],
  [
    /^Estás fuera del área de entrega \(a (\d+) m\)\. Acércate a la dirección para entregar o escribe a soporte\.$/,
    (m) =>
      `You’re outside the delivery area (${m[1]} m away). Get closer to the address to deliver, or message support.`,
  ],
  [
    /^En el piloto cada pedido puede ser de hasta \$([\d.]+)\.$/,
    (m) => `In the pilot each order can be up to $${m[1]}.`,
  ],
  [
    /^En el piloto puedes pedir hasta \$([\d.]+) por día\.$/,
    (m) => `In the pilot you can order up to $${m[1]} a day.`,
  ],
  [
    /^Llevas (\d+) horas manejando\. Por tu seguridad, descansa: vuelves a recibir viajes en (\d+) horas\.$/,
    (m) =>
      `You’ve been driving for ${m[1]} hours. For your safety, take a break: you’ll get rides again in ${m[2]} hours.`,
  ],
  [
    /^Tu perfil del equipo \((.+)\) no permite este cambio\. Pídeselo a una cuenta con perfil Total\.$/,
    (m) =>
      `Your team profile (${({ Total: 'Full', Soporte: 'Support', Finanzas: 'Finance', 'Solo lectura': 'Read only' } as Record<string, string>)[m[1] ?? ''] ?? m[1]}) doesn’t allow this change. Ask a Full profile account.`,
  ],
  [
    /^Faltan (\d+) paquetes por escanear \(o márcalos como faltantes\)\.$/,
    (m) => `${m[1]} packages still need to be scanned (or marked as missing).`,
  ],
  [
    /^Para entregar falta: (.+)\.$/,
    (m) =>
      `To deliver you still need: ${(m[1] ?? '')
        .split(', ')
        .map((x) => PARTES.get(x) ?? x)
        .join(', ')}.`,
  ],
  [
    /^Hay (\d+) paquetes sin cerrar: entrégalos, registra la incidencia y devuélvelos al centro \((.*)\)\.$/,
    (m) =>
      `${m[1]} packages are not closed yet: deliver them, report the exception and return them to the hub (${m[2]}).`,
  ],
  [
    /^Hay destinatarios sin ubicación confirmada: pídeles su ubicación antes de asignar \((.+)\)\.$/,
    (m) =>
      `Some recipients are without a confirmed location: request their location before assigning (${m[1]}).`,
  ],
  [
    /^Hay paradas sin coordenadas verificadas: corrígelas antes de asignar \((.*)\)\.$/,
    (m) => `Some stops have no verified coordinates: fix them before assigning (${m[1]}).`,
  ],
  [
    /^Una ruta lleva como máximo (\d+) paquetes\. Divídela\.$/,
    (m) => `A route carries at most ${m[1]} packages. Split it.`,
  ],
  [
    /^Un paquete «(.+)» no puede pasar a «(.+)»\.$/,
    (m) => `A package in “${m[1]}” can’t move to “${m[2]}”.`,
  ],
  [
    /^La hoja tiene (\d+) filas y el máximo por importación es (\d+)\. Divídela\.$/,
    (m) => `The sheet has ${m[1]} rows and the import limit is ${m[2]}. Split it.`,
  ],
  [
    /^Falta la columna «(.+)» \(acepta también sus nombres en inglés: recipient, address\)\.$/,
    (m) => `Missing the “${m[1]}” column (English names are accepted too: recipient, address).`,
  ],
];

export const enIdiomaDePeticion = (mensaje: string, idioma: 'es' | 'en') => {
  if (idioma !== 'en') return mensaje;
  const fijo = MENSAJES_EN.get(mensaje);
  if (fijo) return fijo;
  for (const [patron, traducir] of MENSAJES_EN_PATRONES) {
    const m = patron.exec(mensaje);
    if (m) return traducir(m);
  }
  return mensaje;
};
