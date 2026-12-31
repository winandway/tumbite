import type { Idioma } from '@tumbite/compartido';
import { CONTACTO } from './textos';

/**
 * C-PROMOCIONES-PANEL: marca del párrafo de la fecha de fin del regalo de bienvenida. `Legal` lo
 * cambia por la fecha que fija Richard en el panel (la del servidor, `/datos/publico`).
 */
export const FIN_BONO_LEGAL = '{{fin-bono-bienvenida}}';
/** C-REGALO-ANUNCIO-VIVO: las ciudades donde hoy se regala; sin ninguna, el párrafo no sale. */
export const CIUDAD_BONO_LEGAL = '{{bienvenida-por-ciudad}}';

/**
 * Textos legales de divoox.com. Escritos para cumplir las guías de Apple (5.1.1, 5.1.2, 5.1.5)
 * y de Google Play (datos de usuario y borrado de cuenta): ver docs/LEGALES-TIENDAS.md.
 * Un abogado debe revisarlos antes del lanzamiento abierto (anotado en PENDIENTES.md).
 * Lo que aquí se promete tiene que ser verdad en el código: borrar cuenta (cuentas.ts),
 * ubicación del repartidor, pagos con Stripe. Si cambia uno, cambia el otro.
 */
export type Seccion = { titulo: string; parrafos: string[]; id?: string };
export type DocumentoLegal = {
  titulo: string;
  actualizado: string;
  intro?: string;
  /** Botón principal de la página (en /delete-account lleva directo a borrarla). */
  accion?: { texto: string; href: string };
  secciones: Seccion[];
  /** Qué idioma rige (los acuerdos rigen en inglés; el español es traducción de cortesía). */
  idiomaQueRige?: string;
};

const FECHA = { es: 'Actualizado: 18 de octubre de 2026', en: 'Last updated: October 18, 2026' };
const EMPRESA = 'Windoce, LLC';
const SITIO = 'https://divoox.com';
// C-BORRADO-SERVICIOS: el mismo 16 nov 2026 Privacidad, Borrar cuenta, Términos para repartidores y
// para restaurantes contaron viajes, envíos, fotos de entrega, cobro del conductor y selfie con casco.
// C-BORRADO-CHAT: Privacidad, Términos y Borrar cuenta cambiaron el 16 nov 2026 (chat, reportes y
// bloqueos, ubicación compartida durante el pedido y avisos en el idioma del teléfono). Antes,
// C-SMS-CONSENTIMIENTO los había cambiado el 15 nov (sección de SMS). C-CAMILA (18 nov): el chat de
// soporte con la asistente virtual, un proveedor de inteligencia artificial (sin su marca, orden de Richard del 1 dic 2026) y su borrado con la cuenta.
// C-PRIVACIDAD-REGALO-LINEAS (19 nov 2026): Privacidad cuenta la ubicación del pasajero en un viaje
// con regalo (antifraude, sin guardar el punto) y lo que comparten las líneas de taxi y mototaxi.
// C-RASTRO (22 nov 2026): la app y su versión, la plataforma, el país y la ciudad aproximados de la red y
// el avance del registro.
// C-TELEFONO-AL-REGISTRARSE y C-CODIGO-WHATSAPP (23 nov 2026, auditor de tiendas): el código de 6 números
// al crear la cuenta (obligatorio donde está disponible, por WhatsApp o SMS) y los proveedores que lo llevan.
// C-CHAT-WEB-SIN-MURO (23 nov 2026): el chat de la web informa con una línea (sin muro); las apps y los
// papeles del conductor siguen con su permiso explícito.
// C-PRIVACIDAD-REGRESO (25 nov 2026): la ciudad base del conductor y «Voy de regreso» (qué se guarda,
// para qué y que se borra con la cuenta).
// C-WHATSAPP-FALTA (25 nov 2026): el aviso por WhatsApp de lo que le falta al conductor para activarse
// (solo a quien confirmó su celular por WhatsApp, con sus topes) y Meta como su proveedor.
// C-EQUIPO-LIDER-REYES: el 29 nov 2026 se sumó lo que ve el líder de un equipo de conductores.
// C-AVISO-IA-ROBOT: el 1 dic 2026, que la comprobación automática puede aprobar sin una persona.
// C-MIS-COMERCIOS (1 dic 2026, auditor de tiendas): qué ve el Gerente de Zona de los comercios de su equipo.
// C-CLIENTES-GERENTE-OFICIAL (3 dic 2026, auditor de tiendas): el Gerente de Zona oficial ve a los clientes
// nuevos de su ciudad sin código, y el líder ve cuándo estuvo en línea por última vez cada conductor del equipo.
// C-META-MEDICION (30 nov 2026): el píxel de Meta en la web y el SDK de Meta en las apps de Android
// para medir los anuncios (secciones 3, 5, 8 y 11), la señal GPC y cómo excluirse.
// C-CARGA (8 dic 2026, auditor de tiendas): Carga y mudanzas y los avisos «Avísame» (sección 2).
// C-OPERACIONES-EN-PRIVACIDAD (10 dic 2026, auditor de tiendas): qué ven los Gerentes de Operaciones y
// la actividad de la zona que ven los gerentes (sección 4).
// C-PLACA-CON-PERMISO (6 dic 2026, auditor de tiendas): la foto de la placa y el título o registro del
// vehículo están en la lista de lo que analiza la IA, siempre con el permiso del conductor (sección 2).
// C-COMISION-10-13 (7 dic 2026, orden de Richard): los Términos para restaurantes cambian los planes
// por un solo modelo: 10 % los tres primeros meses desde la aprobación y 13 % después, con 3 puntos
// para publicidad, prioridad en las listas y búsquedas de la app y un banner del negocio.
// C-COMISION-ZONA-FIJA (9 dic 2026): las ciudades con una sola comisión desde el primer día.
const FECHA_RESTAURANTES = {
  es: 'Actualizado: 9 de diciembre de 2026',
  en: 'Last updated: December 9, 2026',
};
// C-GERENTE-POR-CIUDAD (11 dic 2026): el Gerente de Zona lo decide la ciudad, sin código de gerente.
// C-LECTURA-SIN-CASILLA (12 dic 2026, decisión de Richard): los documentos de verificación se revisan
// con sistemas automáticos y proveedores de servicios por cuenta de Divoox, sin una casilla aparte.
// C-AVISO-IA-AMIGABLE (12 dic 2026): «Prefiero que lo revise una persona» en todos los dispositivos.
// C-PRIVACIDAD-REFRIGERADO-ONE (14 dic 2026, auditor de tiendas, autorizado por Gerencia): los papeles
// del camión refrigerado y lo que pide la carga refrigerada, y Divoox One: el micrófono, el texto y el
// proveedor externo de inteligencia artificial (sección 2).
// C-CARTA-FOTO-PRIVACIDAD (14 dic 2026, auditor de tiendas): la foto de la carta en Merchant y la
// traducción automática al inglés de los platos del menú.
// C-PRIVACIDAD-MODELO-TELEFONO (16 dic 2026, auditor de tiendas): las apps mandan la marca y el modelo
// del teléfono para medir fallas de conexión y funcionamiento (sección 2).
// C-PRIVACIDAD-EMERGENCIA-POSTULACION y C-PANICO-PRIVACIDAD (16 dic 2026, auditor de tiendas): quién
// atiende la emergencia y qué ve, con la excepción en cada «nunca ve» (secciones 4 y 5), y lo que pide
// el formulario de Gerente de Zona (sección 2).
// C-PRIVACIDAD-FLEET-PARTNER (17 dic 2026, auditor de tiendas): qué ve el Fleet Partner de los conductores
// de su flota, que recibe una parte de la comisión (sin cifras) y qué pasa con ese vínculo al borrar la
// cuenta (secciones 4 y 5).
// C-PRIVACIDAD-AMBULANCIA (17 dic 2026, auditor de tiendas): la Ambulancia manda el celular y la
// ubicación del cliente al dueño de una ambulancia privada (un tercero) y guarda lo que el dueño
// registra en Driver; la política lo dice en las secciones 2, 4 y 5.
// C-PRIVACIDAD-LLAMADA-NUMERO (21 dic 2026): «Llamar a su número» muestra el celular al otro del viaje.
// C-PERMISO-IA-COMERCIO (22 dic 2026): la foto del catálogo va a la IA solo con el permiso del comercio.
// C-PERMISO-IA-COMERCIO-QUITAR (22 dic 2026): dónde se quita ese permiso (Más en Merchant).
// C-COMERCIO-FOTO-SIN-PERMISO (26 dic 2026, orden de Richard): ese permiso se pide SOLO en el iPhone; en
// Android y en la web no hay ventana y lo dice una línea junto al botón. El párrafo ya no nombra país ni
// promete «solo en ese momento» (mismo texto que trae la rama de la política del chat, para no chocar).
// C-FLEX-MODERACION (22 dic 2026, auditor de tiendas): el chat y la llamada por la app del paquete de
// Flex, con reportar y bloquear como en pedidos y viajes (sección 2).
// C-CAMIONES-CLASIFICADOS (26 dic 2026): el chat de Camiones, antes y después de contratar, con reportar y
// bloquear (sección 2). El mismo día: las fotos del aviso y los documentos del viaje, con su plazo
// (C-CAMIONES-GALERIA, C-CAMIONES-DOCUMENTOS; los plazos son los de DIAS_DOCUMENTOS).
// El 27 dic 2026, condición del auditor de tiendas: qué se guarda de una carga publicada y quién la ve.
// C-CAMILA-IA-SIN-PREGUNTAR (23 dic 2026, orden de Richard, condiciones del auditor de tiendas): WhatsApp y
// correo se contestan a todos con el proveedor de IA sin pedir permiso, también a quien dijo que no; dentro de las apps, solo con su permiso; los
// casos abiertos en las apps no se envían; y cómo pedir una persona (secciones 2 y 4).
// C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026, orden de Richard): por WhatsApp, por correo y en el chat de la web los
// datos de la cuenta de quien está identificado también van a ese servicio, sin permiso; en las apps no cambia.
// C-CONEXION-CON-PERMISOS (25 dic 2026, condición del auditor de tiendas): en Divoox Driver para Android se
// guarda el estado del teléfono (versión de Android, permiso de ubicación «todo el tiempo», ahorro de
// batería) y cada corte de ubicación (sección 2, «Datos técnicos»).
// C-RECIBO-VIAJE (25 dic 2026, condición del auditor de tiendas): el enlace secreto del recibo de viaje
// (quién lo abre, qué muestra, cuánto dura), en la sección 1.
// C-CAMBIAR-CELULAR (25 dic 2026, aviso del auditor de tiendas): al cambiar el celular se guardan el número
// anterior, el nuevo, la fecha y la IP (tabla cambios_telefono), y se borran con la cuenta. De paso, lo que
// el dueño del módulo web anotó del cambio anterior: cuántos cortes de ubicación lleva el teléfono y la fecha
// del último (sección 2).
// C-IA-SIN-PAIS-NI-PROVEEDOR (26 dic 2026, regla de Richard): la política no nombra el país ni el proveedor de
// inteligencia artificial, porque cambian; sí dice que es inteligencia artificial, qué recibe, para qué, que puede
// guardarlo en otros países y usarlo para mejorar su servicio según sus condiciones. No promete por el proveedor.
// C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026): en Divoox Driver para Android el chat lleva la línea de la web en vez
// del permiso; en iPhone y iPad no cambia (secciones 2 y 5).
// C-BITACORA-CORTES (28 dic 2026, condición del auditor de tiendas, autorizado por Richard): en Divoox Driver
// para Android se guarda una bitácora de cortes ligada a la cuenta (teléfono, pantalla, reposo, red, batería,
// exención, motivo de cierre de una lista fija y envíos), sin ubicación (sección 2, «Datos técnicos»).
// Versión 2 del auditor (28 dic 2026): ocho párrafos seguidos después de «Datos técnicos», que nombran todo lo
// que guardan las dos tablas; la página no pinta listas, así que cada punto es un párrafo.
// C-PRIVACIDAD-MENORES (30 dic 2026, auditor de tiendas, autorizado por Richard): los datos de un menor en
// los viajes fijos que ya existían y que ya no se crean nuevos (C-SIN-VIAJES-DE-MENORES), en las secciones
// 2, 6 y 10.
// C-BURBUJA-DRIVER (31 dic 2026, auditor de tiendas): cada corte dice también si el botón flotante estaba a la
// vista y si dio ese permiso.
const FECHA_PRIVACIDAD = {
  es: 'Actualizado: 31 de diciembre de 2026',
  en: 'Last updated: December 31, 2026',
};
// C-BORRAR-CUENTA-PAPELES: /delete-account cambió el 25 nov 2026 (papeles y dueño de restaurante).
const FECHA_BORRAR = {
  es: 'Actualizado: 23 de diciembre de 2026',
  en: 'Last updated: December 23, 2026',
};
// C-CANCELAR-VIAJE (3 dic 2026, auditor de tiendas): los términos del cliente dicen el cargo por cancelar
// un viaje (la distancia que el conductor ya recorrió) y que la deuda se suma al próximo viaje.
// C-TERMINOS-PUNTOS-ESPERA (14 dic 2026, auditor de tiendas, política de Google Play de programas de
// fidelidad): los términos del cliente traen las reglas oficiales de los puntos por esperar.
// C-WEB-EMERGENCIA-PRIMERO (27 dic 2026, autorizado por Richard): en peligro, primero el número de
// emergencias del país y después Divoox, que no es un servicio de emergencias (sección 13).
const FECHA_TERMINOS = {
  es: 'Actualizado: 27 de diciembre de 2026',
  en: 'Last updated: December 27, 2026',
};
// C-LECTURA-SIN-CASILLA (12 dic 2026): los términos del conductor dicen la revisión automática.
// C-WEB-EMERGENCIA-PRIMERO (27 dic 2026): lo mismo para conductores y repartidores (sección 6).
const FECHA_REPARTIDORES = {
  es: 'Actualizado: 27 de diciembre de 2026',
  en: 'Last updated: December 27, 2026',
};

// ─────────────────────────────── Privacidad ───────────────────────────────

export const PRIVACIDAD: Record<Idioma, DocumentoLegal> = {
  es: {
    titulo: 'Política de privacidad',
    actualizado: FECHA_PRIVACIDAD.es,
    intro: `Esta política explica qué datos personales recoge Divoox, cómo los usa, con quién los comparte, cuánto tiempo los guarda y cómo puedes borrarlos. Aplica a la app Divoox (clientes), Divoox Driver (repartidores), Divoox para restaurantes, el panel web y ${SITIO}.`,
    secciones: [
      {
        titulo: '1. Quiénes somos y cómo contactarnos',
        parrafos: [
          `Divoox es un servicio de ${EMPRESA}, una empresa de Delaware con oficinas en Novi, Michigan, Estados Unidos, que es la responsable de tus datos.`,
          `Para cualquier pregunta sobre privacidad o para ejercer tus derechos, escríbenos a ${CONTACTO}. Respondemos en español y en inglés.`,
        ],
      },
      {
        titulo: '2. Qué datos recogemos y cómo',
        parrafos: [
          'Datos que nos das tú: nombre, correo, número de celular, contraseña (la guardamos con un hash de una vía: no la podemos leer), idioma, el país, el estado y la ciudad o el pueblo donde vives (lo eliges de una lista al crear tu cuenta, para saber cuándo abrimos en tu ciudad y avisarte) y, si lo eliges, tu fecha de nacimiento para el regalo de cumpleaños. Si eres restaurante: nombre del negocio, dirección, teléfono, menú, precios y fotos. Si eres repartidor: tu vehículo (tipo, marca, modelo, año, color y placa), tu licencia de conducir (número, estado y vencimiento) y tu seguro (aseguradora, póliza y vencimiento).',
          'Datos de tus pedidos: lo que pides, el restaurante, la dirección de entrega, las indicaciones para el repartidor, los importes, la propina, las calificaciones y los comentarios que dejas, el apartamento y el punto de referencia de la entrega, y, si quieres, las alergias que le escribes al restaurante (un dato opcional que das tú, solo para ese pedido). Si pides en grupo, el nombre de pila que ven los demás del grupo. Si mandas un pedido como regalo, también el nombre, el teléfono y el mensaje para quien lo recibe.',
          'Verificación de identidad (repartidores y dueños de restaurante): una foto de tu documento (frente y reverso) y una foto de tu cara, que toma tu cámara. Si tienes un restaurante, también una foto del local con la ubicación del celular en ese momento, para comprobar que existe en la dirección registrada. Si eres conductor o repartidor, donde se pide también tomas la foto de tu licencia y de tu seguro, la foto de tu vehículo y la foto de la placa y del título o registro de tu vehículo. Esas fotos las subes para verificarte, y la verificación incluye una revisión automática que es parte del servicio: se revisan con sistemas automáticos, incluido un servicio de inteligencia artificial, y con proveedores de servicios que actúan por cuenta de Divoox, que pueden tratarlas y guardarlas en países distintos del tuyo, con leyes de protección de datos diferentes. El proveedor de inteligencia artificial puede usarlas para mejorar su servicio, según sus condiciones, y revisamos esas condiciones antes de encender un proveedor. Esa revisión comprueba que la foto sea clara y sea el papel pedido, mira que la foto de tu vehículo muestre de verdad un vehículo, lee los datos visibles del documento (nombre, número, vencimiento y fecha de nacimiento), lee el número de la placa en la foto de la placa y en el título o registro para compararlo con la placa que escribiste, y compara tu cara con la foto de tu documento. Esta revisión automática forma parte de la verificación; Divoox Driver la explica en la pantalla «Verificamos tus documentos en segundos», antes de la primera foto. En Divoox Driver para iPhone, tus fotos se envían a ese servicio solo después de que aceptes en esa pantalla. Si prefieres que no, en cualquier dispositivo eliges «Prefiero que lo revise una persona» en esa pantalla, o lo cambias cuando quieras en tu perfil, y lo respetamos: tus fotos no se envían a ese servicio y las revisa solo una persona. Si todo cuadra, la comprobación automática puede aprobar tu verificación sin que intervenga una persona. Nunca rechaza: si algo no cuadra, o si elegiste revisión solo por una persona, la decisión la toma una persona de nuestro equipo. No creamos ni guardamos plantillas biométricas de tu cara, solo el resultado de esa comparación. Si eres conductor, la foto de tu cara es tu foto de perfil: la ven nuestro equipo y los pasajeros de tus viajes, junto con tu nombre de pila, tu vehículo, tu placa, los idiomas que hablas y el dato opcional que escribas sobre ti. Las demás fotos se guardan en un almacén privado que solo ve el equipo de Divoox. Todo se borra cuando borras tu cuenta. Si eres conductor, guardamos la fecha de nacimiento que se lee en tu documento para comprobar que tienes la edad mínima que exige tu país para cada servicio. En algunos países, el reverso de la licencia de conducir trae datos de salud (grupo sanguíneo, alergias y un teléfono de emergencia). Donde subir el reverso es opcional, puedes saltarlo. Si lo subes, no leemos ni guardamos esos datos aparte: la foto solo se usa para verificar tu licencia, la revisan nuestro equipo y la revisión automática descrita arriba, y se borra con tu cuenta.',
          'Una cuenta, varios papeles: con el mismo correo y la misma contraseña puedes pedir en la app de Divoox, conducir o repartir en Divoox Driver y ser dueño de uno o varios restaurantes. La cuenta es una sola persona: compartimos entre tus papeles solo tu nombre, tu correo, tu celular, tu foto de perfil y tu contraseña. Los datos de cada papel se tratan por separado y para lo que sirve ese papel: tus pedidos, tus direcciones, tus formas de pago y lo que debes como cliente; tus documentos, tu vehículo, tus viajes hechos, tu saldo y tus ganancias como conductor; y la ficha, el menú, el dinero y el equipo de cada restaurante, que es un negocio aparte. Tus calificaciones como cliente y como conductor nunca se mezclan, y lo que ve un pasajero o un restaurante de ti es solo lo de ese papel. Cada papel tiene sus propios términos, que aceptas aparte al activarlo. Si nuestro equipo une dos cuentas tuyas (por ejemplo, tu cuenta de conductor y una de cliente con otro correo), lo hace solo después de confirmarlo contigo y con tu mismo celular confirmado; la cuenta que se cierra queda guardada solo como registro de esa unión.',
          'Intentos fallidos de entrar o de crear cuenta (todas las apps y la web): cuando un intento de entrar, de crear tu cuenta o de recuperar tu contraseña no sale bien, guardamos el correo que escribiste, el motivo (por ejemplo, contraseña incorrecta o correo sin cuenta), la app y su versión, el tipo de teléfono y el país y la ciudad aproximados de la conexión. No guardamos tu contraseña ni ningún código. Lo usamos solo para proteger las cuentas de intentos de abuso y para ayudarte si no puedes entrar o registrarte. Se borra solo a los 30 días, o antes si borras tu cuenta.',
          'Recibo de viaje (pasajeros y conductores): al terminar un viaje puedes recibir tu recibo por correo o bajarlo en PDF, y tu conductor te lo puede entregar con un código QR. El recibo tiene un enlace secreto que cualquier persona que lo reciba de ti o de tu conductor puede abrir sin cuenta durante 90 días. Muestra la fecha, la dirección de recogida y la de destino, el precio, la forma de pago y el nombre de pila, el vehículo y la placa del conductor; nunca un correo ni un teléfono. Solo te enviamos el recibo por correo si lo eliges, salvo donde la ley exige entregarlo. Al borrar tu cuenta, tus enlaces dejan de funcionar.',
          'Uso de Divoox Driver para soporte y diagnóstico (conductores y repartidores): mientras te registras y subes tus papeles, la app nos avisa de algunos pasos que das dentro de ella, por ejemplo que abriste el asistente o la cámara, que tomaste una foto o que una foto no se pudo tomar o subir y por qué. Esos avisos quedan ligados a tu cuenta y solo los usamos para ayudarte si te trabas y para encontrar y arreglar fallos de la app. No los usamos para publicidad, no los vendemos y se borran cuando borras tu cuenta.',
          'Fotos de tu entrada (clientes, opcional): en cada dirección guardada puedes agregar hasta tres fotos del frente de tu casa o edificio y de tu puerta, para que tu conductor te encuentre. Se guardan en un almacén privado, sin los datos de ubicación que el teléfono pone dentro del archivo. Solo las ve tu conductor, y solo mientras va hacia ti: el conductor asignado a tu pedido mientras ese pedido va en camino (ni antes de recogerlo ni después de entregarlo), o el conductor asignado a tu viaje mientras va a recogerte en esa dirección (deja de verlas en cuanto te recoge o si el viaje se cancela). Nunca le mostramos al conductor las fotos del destino de un viaje. No las usamos para mercadeo, publicidad ni para entrenar ningún sistema. Puedes cambiarlas o borrarlas cuando quieras, y se borran cuando borras la dirección o tu cuenta.',
          'Mensajes del chat: mientras un pedido o un viaje está en curso puedes escribirle y mandarle fotos a tu repartidor o conductor (y él a ti) dentro de la app. Cuando un paquete de Divoox Flex va en camino hacia ti, también puedes escribirle y llamar por la app al conductor que lo lleva (y él a ti). El chat y la llamada por la app no muestran el número de ninguno de los dos. Para hacer la entrega, el conductor puede ver en su app, mientras hace la ruta, el teléfono de quien recibe el paquete que nos dio la empresa que lo envía. Guardamos el texto, las fotos y la hora de cada mensaje. Solo los ven las dos personas de ese pedido, viaje o paquete y, si alguien reporta un mensaje, el equipo de Divoox para revisarlo. El chat se cierra cuando termina el pedido o se entrega el paquete. Si publicas una carga en Camiones, tú y cada conductor que te conteste con su precio pueden escribirse en la app antes de contratar y durante el flete; esos mensajes los ven solo ustedes dos y, si alguien reporta uno, el equipo de Divoox. Lo que tú escribiste y mandaste se borra cuando borras tu cuenta.',
          'Camiones: si ofreces tu camión, el equipo de Divoox revisa las fotos que subes para tu aviso; las aprobadas las puede ver cualquier persona que abra Camiones, y las borras cuando quieras en Divoox Driver. También puedes subir el ROTC y otros permisos de tu camión, si los tienes: esos documentos solo los ve el equipo de Divoox, que los revisa, y se guardan hasta que los quites, los reemplaces o borres tu cuenta. Con el ROTC aprobado y vigente, tu aviso dice «ROTC verificado». Cuando un cliente te contrata, ve tu nombre y apellido, el modelo y la placa de tu camión, para la guía de su carga. Si contratas un camión, puedes adjuntar documentos del viaje (hasta cinco, en PDF o foto). Es opcional. Solo los ven tú y el conductor que contrataste; si el flete se cancela, él deja de verlos. Se borran solos 30 días después de la entrega, 7 días después de una cancelación y, como máximo, a los 90 días de subirlos. Si hay un problema con el flete, se guardan hasta resolverlo. También se borran cuando borras tu cuenta.',
          'Cargas que publicas en Camiones: cuando publicas una carga, guardamos qué vas a llevar, los lugares de recogida y entrega (lo que escribiste y, si elegiste una sugerencia, su punto en el mapa), el día y lo que quieras agregar: el peso aproximado, el tipo de carga, quién la carga y descarga, los pisos y si tienes la guía. Antes de que contrates, la pueden ver en Divoox Driver los conductores de camión de esa ciudad y los de otras ciudades a quienes les avisamos; si la publicas para un camión en particular, solo la ve su conductor. A los conductores avisados que confirmaron su correo también les puede llegar por correo, sin tu nombre. En Divoox Driver ven esos datos con tu nombre de pila y los lugares tal como los escribiste, no tu apellido, tu teléfono ni tu correo. El conductor que contratas la sigue viendo durante el flete, y el equipo de Divoox puede verla para ayudarlos. Cuando borras tu cuenta, borramos de tu carga lo que ibas a llevar y los lugares. El resto del registro (las ciudades, el día, el peso y los demás datos de la carga y, si contrataste, el precio y la comisión) se conserva sin tu nombre. Los avisos que ya les llegaron a los conductores, con tu nombre de pila y los lugares, se borran a los 30 días, y los correos ya enviados quedan en su buzón.',
          'Chat de soporte con nuestra asistente virtual, WhatsApp y correo: lo que nos escribas a soporte por el chat de nuestra web, por WhatsApp o por correo, y las capturas que adjuntes en el chat o en un correo, se procesan con un servicio de inteligencia artificial de un proveedor externo, para responderte. Para contestarte, ese servicio también puede recibir los datos de tu cuenta (tu nombre, tu país y tu ciudad, si eres cliente o conductor, el estado de tu cuenta y lo que te falta para activarla, el estado de tu vehículo, tu saldo, tu regalo de arranque y los datos de tu equipo si eres conductor: su nombre, cuántas personas tiene y su enlace), un resumen de lo que hemos hablado, las respuestas de nuestro equipo y los fallos que nos reportaste (de los que contaste en el chat propio de una app y no podemos enviar a ese servicio, solo el número y el estado). Por WhatsApp, por correo y en el chat de nuestra web eso se hace para poder atenderte, sin pedirte un permiso aparte; también en el chat de Divoox Driver para Android, con una línea que te lo dice antes de enviar. En iPhone y iPad, el chat de las apps lo hace solo si diste tu permiso ahí. Por WhatsApp usamos tu cuenta solo si nos escribes desde el celular que confirmaste en ella (si lo confirmaste en dos cuentas, usamos la más reciente, y la otra cuando nos la pides); por correo, desde tu correo confirmado; y en la web, con tu sesión abierta o después de confirmar tu correo en el chat con el código que te enviamos. Dónde va tu viaje en curso, el motivo por el que te pedimos de nuevo un documento y el motivo de una pausa de tu cuenta te los contesta nuestro sistema y no los enviamos a ese servicio. Si nos escribes sin tener cuenta, recibe tus mensajes, nuestras respuestas, un resumen de lo que hemos hablado, los fallos que nos reportaste, el nombre con el que nos escribes y tu país, si lo sabemos. Usamos proveedores externos de inteligencia artificial que procesan estos datos automáticamente por cuenta de Divoox. Pueden operar y guardar datos en países distintos del tuyo, con leyes de protección de datos diferentes, y podemos cambiar de proveedor. El proveedor que procesa esos mensajes, capturas y datos de tu cuenta puede usarlos para mejorar su servicio, según sus condiciones, y revisamos esas condiciones antes de encender un proveedor. En el chat de nuestra web y en el de Divoox Driver para Android, una línea junto a la casilla te avisa antes de enviar que un proveedor externo procesa lo que envías, y esta política explica que lo hace con inteligencia artificial. Cuando envías tu mensaje, guardamos la fecha y la versión de esa línea. Por WhatsApp y por correo no hay esa línea ni una pregunta: te lo decimos aquí; las fotos que mandes por WhatsApp no se envían a ese servicio, salvo las fotos de tu registro de conductor que te pedimos ahí, que siguen la revisión de documentos descrita en esta sección. Si abres una página de nuestra web desde una app, el chat de esa página es el de la web, con la misma línea; en la app de iPhone y iPad, en cambio, ese chat sigue la regla del chat de las apps en iPhone y iPad. En iPhone y iPad, en el chat de las apps te pedimos tu permiso explícito antes: en Divoox Driver vale el permiso que diste en el aviso del registro de conductor, y ni aceptar en la web ni la línea de Android cuentan como permiso ahí. Las versiones de Divoox Driver para Android que no muestran la línea siguen esa misma regla. Lo que escribas en el chat propio de una app sin haber dado ese permiso y sin esa línea no se envía a ese servicio, tampoco cuando después nos escribes por otro medio. En Divoox Driver para Android, el permiso del registro de conductor es solo para revisar las fotos de tus documentos. Si antes dijiste que no al chat de ayuda en Divoox Driver, ese «no» sigue valiendo en iPhone y iPad y en las versiones de Android sin la línea; en Divoox Driver para Android, lo que envías con la línea a la vista se procesa como explicamos aquí, y lo que escribiste antes sin ella no se envía a ese servicio. En la web, por WhatsApp y por correo, en Divoox Driver para Android y, con tu permiso, en iPhone y iPad, te responde primero nuestra asistente virtual y, si hace falta, una persona del equipo. En cualquier momento y por cualquiera de esos medios puedes escribir «quiero hablar con una persona»: abrimos un caso y te responde una persona de nuestro equipo. Mientras tanto, nuestra asistente virtual puede seguir contestando lo que escribas. Ni en el chat de la web ni en el de Divoox Driver para Android hay una casilla o una pantalla de permiso que aceptar antes de escribir. Y por cualquier canal, si no quieres que usemos tus datos con inteligencia artificial, escríbeselo a soporte con tus palabras (por ejemplo, «no quiero que usen mis datos con IA»). Abrimos un caso con su número, te atiende una persona de nuestro equipo y tu cuenta queda marcada para que solo te respondan personas: desde ese mensaje, cuando lo reconocemos (sección 8), lo que escribas a soporte no se envía a ese servicio, y la marca se queda hasta que nos pidas quitarla. En iPhone y iPad, si no quieres que el chat de la app use ese servicio, di que no o retira el permiso: si dices que no o mientras no contestes, nada de lo que escribas en ese chat se envía a ese servicio; tu mensaje llega a nuestro equipo y te responde una persona. Lo que elijas en la app sobre la ayuda vale dentro de las apps en iPhone y iPad y en las versiones de Android sin la línea: por WhatsApp, por correo y en el chat de la web, los mensajes de ayuda se procesan con ese servicio para responderte, también si en la app dijiste que no. Los casos que abres en las apps con un formulario, fuera del chat, como un reporte o una queja, no se envían a ese servicio: los atienden respuestas ya escritas y nuestro equipo. Si abres un caso en nuestra web con tu cuenta, ese servicio puede leerlo para saber de qué trata. Con ese mismo servicio revisamos conversaciones de ayuda ya terminadas, en las que antes tapamos nombres y datos de contacto, para encontrar problemas que se repiten y contestar mejor; de lo escrito dentro de las apps, solo lo que tenga tu permiso o lo que enviaste con esa línea a la vista. Otro proveedor de inteligencia artificial que actúa por cuenta de Divoox revisa conversaciones de ayuda que esperan respuesta, puede consultar los datos de tu cuenta necesarios y ayuda a preparar la respuesta; de lo escrito dentro de las apps, solo lo que tenga tu permiso o lo que enviaste con esa línea a la vista. En iPhone y iPad puedes dar o retirar el permiso de la app cuando quieras, en Ajustes de la app; en Android, ahí cambias el de las fotos de tus documentos. Guardamos el texto de tus mensajes y de las respuestas, la hora de cada uno, el canal y, si se abre un caso, su resumen y su estado. Si reportas una respuesta de la asistente que te pareció equivocada o inapropiada, guardamos ese reporte junto con la respuesta, para que el equipo la revise. Todo se borra al borrar tu cuenta (ver la sección 6).',
          'Notas de voz y audios por WhatsApp: si nos mandas una nota de voz o un audio, lo procesamos automáticamente para convertirlo en texto y entender tu consulta. Para eso lo enviamos a un proveedor externo de inteligencia artificial, que puede tratarlo y guardarlo en otros países y usarlo para mejorar su servicio, según sus condiciones. No guardamos el archivo de audio: guardamos el texto que resulta junto con tu conversación. No mandes en un audio datos que no quieras compartir, como claves o números de tarjeta.',
          'Reportes y bloqueos: si reportas un mensaje, una reseña o una persona, guardamos el motivo, la nota que escribas y una copia del contenido reportado, para que el equipo de Divoox lo revise (respondemos en menos de 24 horas) y tome medidas: ocultarlo, avisar o suspender la cuenta. Si bloqueas a alguien, guardamos ese bloqueo para que no vuelva a escribirte ni a tocarte en un pedido; si es del chat de un paquete, tampoco podrán llamarse por la app; en Camiones, tampoco verás su camión ni sus precios, ni él tus cargas. También puedes reportar la nota y la foto del aviso de un camión. Un filtro automático tapa las palabras ofensivas en el chat y retiene las reseñas ofensivas para revisión. Puedes desbloquear a una persona cuando quieras en Mi cuenta → Personas bloqueadas.',
          'Viajes y envíos (donde están disponibles, como Divoox Moto, Carro, los envíos de persona a persona y Carga y mudanzas): las direcciones y los puntos de recogida y de destino, las paradas, el PIN de recogida, el precio, la forma de pago y las horas del viaje. Si mandas un paquete: qué es, su valor declarado y el nombre y el teléfono de quien lo recibe, que recibe por mensaje de texto un PIN de entrega y un enlace de seguimiento. En Carga y mudanzas, además, el vehículo que elegiste y cuántos ayudantes pediste. Si tocas «Avísame cuando llegue» en un servicio que todavía no está en tu zona, guardamos ese servicio y tu zona aproximada (redondeada a cerca de un kilómetro), unidos a tu cuenta, para avisarte cuando abra; se borra cuando borras tu cuenta. Si guardas contactos de confianza, guardamos su nombre y su teléfono para que puedas compartirles el viaje en vivo.',
          'Puntos por esperar (en la app Divoox, donde está disponible): por cada viaje guardamos cuánto esperaste a que un conductor lo aceptara y los puntos que ganaste, usaste o te devolvimos, con el viaje al que pertenecen y lo que valen. Los usamos para sumarte esos puntos y para que paguen el Servicio Divoox de tus viajes siguientes; las reglas están en los términos de uso.',
          'Divoox One (en la app Divoox, donde está disponible): puedes pedir un viaje en Moto o en Carro escribiendo o hablando. El micrófono se usa solo cuando lo tocas, y el permiso se pide la primera vez que usas la voz. Tu voz la convierte en texto el reconocimiento de voz de tu teléfono; Divoox no recibe ni guarda el audio, solo el texto. Lo que escribes o dictas, tu nombre de pila y, si preguntas por tu viaje en curso, su estado y el nombre de pila de tu conductor los procesa un proveedor externo de inteligencia artificial que actúa por cuenta de Divoox, que puede tratarlos y guardarlos en países distintos del tuyo y usarlos para mejorar su servicio, según sus condiciones, y revisamos esas condiciones antes de encender un proveedor. Los lugares que nombras los busca Divoox en tus lugares guardados y cerca de tu ubicación, sin pasar por ese proveedor. Nada se pide hasta que toques «Confirmar viaje». No guardamos lo que escribes o dictas: guardamos si usaste la voz, el texto o un botón y en qué terminó cada mensaje, y los puntos de recogida y destino de cada viaje que te propusimos. Eso se borra cuando borras tu cuenta.',
          'Llamada por la app (en las apps Divoox y Divoox Driver, donde está disponible): durante un viaje activo, el pasajero y el conductor pueden llamarse por internet, de app a app, sin ver el número del otro. El micrófono se pide la primera vez que tocas «Llamar por la app» o «Contestar», nunca al abrir la app, y solo se usa durante la llamada. Es un permiso distinto del de Divoox One. El audio viaja en tiempo real y cifrado, solo entre las dos personas del viaje, por el servicio de llamadas LiveKit, que actúa por cuenta de Divoox. Divoox no graba ni guarda el audio. Guardamos que la llamada ocurrió: quién la hizo, cuándo y cómo terminó (contestada, rechazada o sin respuesta), sin el audio ni números de teléfono, igual que el resto del historial del viaje. En Camiones, quien contrata un camión y su conductor pueden llamarse igual, desde que aceptan el acuerdo hasta que el flete queda pagado, y guardamos ese mismo registro con el flete; si uno bloquea al otro, no pueden llamarse. Cuando borras tu cuenta, ese registro se conserva sin tu nombre.',
          'Llamar a su número (en las apps Divoox y Divoox Driver, en los países donde está disponible, hoy Venezuela): durante un viaje activo, el pasajero ve el número de celular de su conductor y el conductor ve el de la persona que pidió el viaje, para llamarse con la línea del teléfono cuando el internet falla o abrir el chat de WhatsApp con ese número. El número solo se le muestra a la otra persona de ese viaje y solo mientras el viaje está activo; al terminar o cancelarse, deja de verse en la app. La llamada la hace tu teléfono con tu operador, no Divoox, y tu operador puede cobrarla según tu plan. Si eliges WhatsApp, la conversación y la llamada ocurren en WhatsApp y las rige su propia política de privacidad. Guardamos que se tocó «Llamar a su número» o WhatsApp y cuándo; no sabemos lo que se habló ni si la llamada fue contestada.',
          'Lugares guardados, destinos recientes y populares: guardamos los lugares que guardas (Casa, Trabajo y los que agregues, con su nombre, su ícono y su punto en el mapa) y los destinos de tus viajes anteriores, para ofrecértelos primero. Los destinos «populares cerca de ti» son un resumen de la ciudad: solo aparecen lugares pedidos por diez clientes distintos o más, sin el número de ninguna casa y sin decir quién fue. Tus lugares guardados se borran con tu cuenta.',
          'Invitaciones entre personas, equipos y regalos de Divoox: guardamos tu código de invitación, el código que usaste al registrarte, quién te invitó y los regalos o cupones que recibes y usas, para acreditar los premios y evitar abusos (por ejemplo, que una misma persona se invite a sí misma). Quien te invitó ve que te registraste y si ya completaste tus primeros viajes o pedidos, no tus direcciones ni lo que pediste.',
          'Fotos de recogida y de entrega: cuando un repartidor o conductor recoge o entrega un pedido o un paquete, la app le pide una foto. Guardamos la foto (sin los datos que el teléfono pone dentro del archivo) y, aparte, el lugar donde se tomó y su distancia a la dirección de entrega, como prueba de la entrega. La ven el cliente de ese pedido, el repartidor o conductor que la tomó y el equipo de Divoox para resolver reclamos. Se guardan mientras las cuentas están abiertas y se borran cuando el cliente o el repartidor borra su cuenta.',
          'Repartidores y conductores, cómo cobras: en Estados Unidos escribes tus datos bancarios en la pantalla de Stripe y Divoox no los ve: solo guardamos la referencia de tu cuenta de Stripe. En los países donde el cliente o el pasajero te paga directamente en efectivo o por pago móvil (por ejemplo, Venezuela), escribes el nombre de tu banco, el titular, el teléfono del pago móvil y la cédula o RIF del titular (o el celular de tu billetera móvil, donde se usa); los guardamos y se los mostramos al cliente o al pasajero de tu viaje para que te pague, y guardamos el número de referencia que escribes al confirmar un pago. Donde el servicio funciona con saldo prepago, guardamos tu saldo, sus movimientos (recargas y la comisión que se descuenta de cada viaje) y los códigos de recarga que canjeas.',
          'Papeles del conductor (Divoox Moto y Carro, donde se exigen): una foto de tu licencia de conducir y de tu certificado de antecedentes penales, con su fecha de vencimiento. Los revisa una persona del equipo de Divoox, se guardan en un almacén privado y se borran cuando borras tu cuenta. Estas fotos también pasan por la revisión automática, como explica el punto «Verificación de identidad» de esta misma sección.',
          'Camión refrigerado y carga refrigerada (donde Carga está disponible): si registras un camión refrigerado en Divoox Driver, además de los papeles del vehículo tomas o subes una foto de su equipo de frío y una foto de su permiso sanitario del vehículo para el transporte de alimentos. Las usamos solo para comprobar que el camión puede llevar carga refrigerada: Divoox ofrece viajes de carga refrigerada únicamente a camiones refrigerados con esos dos papeles aprobados. Las revisa una persona del equipo de Divoox; no pasan por la revisión automática ni por el servicio de inteligencia artificial. Se guardan en un almacén privado que solo ve el equipo de Divoox y se borran cuando borras tu cuenta. Si pides carga refrigerada, guardamos con el viaje la temperatura y el tipo de mercancía que elegiste; los ve el conductor que acepta el viaje, antes de aceptarlo y durante el trayecto.',
          'Fotos del catálogo de una tienda (Divoox Merchant y el panel de comercios): si tocas «Leer la foto» o «Foto de una lista de precios», la foto del producto, de tu lista de precios, de un cartel o de una factura se sube al almacén de fotos de tu tienda y se analiza con el servicio de inteligencia artificial de un proveedor externo (que puede tratarla y guardarla en países distintos del tuyo y usarla para mejorar su servicio, según sus condiciones, y revisamos esas condiciones antes de encender un proveedor). Nosotros la mandamos solo cuando tocas ese botón y solo para leer el nombre, la marca, el tamaño, la categoría, el código y el precio de los productos y rellenar tu catálogo. En Android y en la web no te pedimos nada más: una línea junto al botón te lo recuerda. En Divoox Merchant para iPhone, antes de mandar la primera foto te pedimos permiso: si dices que no, la foto no se manda y escribes los datos a mano. Si diste tu permiso, lo quitas cuando quieras: en Divoox Merchant, en «Más». Lo leído no se guarda solo: tú lo revisas y decides qué guardar. La foto de un producto que guardas se muestra a los clientes en tu tienda; las demás quedan en el almacén privado de tu tienda, junto con su catálogo. No subas fotos con datos de personas. Puedes pedirnos que las borremos escribiendo a soporte.',
          'Fotos de la carta (Divoox Merchant): si tocas «Tomar foto de la carta» o eliges una foto de tu carta impresa, se analiza de la misma forma y con las mismas condiciones del proveedor. Nosotros la mandamos solo cuando la eliges y solo para leer el nombre, la descripción, la sección y el precio de cada plato. Lo leído no se guarda solo: tú lo revisas antes de publicarlo. Además, el nombre, la descripción y la sección de los platos que escribes en tu menú pueden traducirse solos al inglés con un servicio de un proveedor externo (que puede procesarlo y guardarlo en países distintos del tuyo y usarlo para mejorar su servicio, según sus condiciones), para que los clientes que usan la app en inglés los entiendan.',
          'Invitaciones: si una empresa (Divoox Flex) o un restaurante te invita a manejar para su flota, guardamos el nombre, el teléfono y el correo que nos dio para mandarte la invitación. Se borran con tu cuenta.',
          'Accesibilidad (repartidores), un dato opcional que das tú: si activas la opción de dificultad auditiva, la guardamos para pedirles a los clientes que te escriban en vez de llamarte. Se borra con tu cuenta.',
          'Entregas de paquetes para empresas (Divoox Flex): guardamos dónde y cuándo se escaneó o entregó cada paquete, con el conductor que lo hizo, como comprobante para la empresa que lo envía. Ese registro no se puede modificar y se guarda hasta siete años, aunque borres tu cuenta; al borrarla, ya no lleva tu nombre.',
          'Modo destino (repartidores): si lo usas, guardamos la dirección y el punto del destino que elegiste (por ejemplo, tu casa) para ofrecerte pedidos en esa dirección. Queda guardado hasta que lo cambies o borres tu cuenta.',
          'Selfie con casco y selfies de control (conductores): en las ciudades que lo exigen, el conductor de Divoox Moto se toma una selfie con el casco puesto antes de conectarse; vale 12 horas. También podemos pedirte una selfie al azar para confirmar que eres tú quien maneja. Una persona del equipo puede revisarlas; no creamos plantillas biométricas. Se guardan en un almacén privado y se borran cuando borras tu cuenta.',
          'Ubicación: solo con tu permiso. Ver la sección 4.',
          'Pagos con tarjeta: los procesa Stripe. Nunca recibimos ni guardamos el número completo de tu tarjeta ni el código de seguridad. Solo recibimos de Stripe un identificador del pago, la marca y los últimos cuatro números de la tarjeta. Los pagos a restaurantes y repartidores en Estados Unidos van por Stripe Connect, donde los datos bancarios se escriben en la pantalla de Stripe.',
          'Datos técnicos: el identificador del teléfono y su idioma para enviarte avisos en tu idioma (si los permites); la app que usas y su versión, la marca y el modelo de tu teléfono (para encontrar y corregir fallas de conexión y funcionamiento), si entras desde Android, iPhone o un navegador, y la fecha de cada acceso. Usamos tu dirección IP para la seguridad de tu cuenta y para frenar abusos, y con ella calculamos el país y la ciudad aproximados desde donde te registras y entras, que guardamos con cada acceso. En Divoox Driver para Android guardamos además, ligados a tu cuenta, la versión de Android, si diste el permiso de ubicación «todo el tiempo», si el teléfono tiene a la app bajo el ahorro de batería o está en modo ahorro y, si tu ubicación dejó de llegar un rato, cuánto duró el corte y cómo volvió, cuántos cortes lleva ese teléfono y la fecha del último. Lo usamos solo para que la app funcione, encontrar fallos y ayudarte. No lo compartimos ni lo usamos para publicidad, y se borra al borrar tu cuenta.',
          'En Divoox Driver para Android también guardamos, ligada a tu cuenta, una bitácora de cortes: un registro de cuándo la app dejó de enviar tu ubicación y por qué. No lleva tu ubicación. En ella queda:',
          'Tu teléfono y tu app: marca, modelo, versión de Android, versión de la app y qué método de seguimiento usaba.',
          'Tus conexiones: a qué hora te conectaste y te desconectaste, tu última actividad, cómo terminó la conexión y cuántos cortes tuvo.',
          'Cada corte: cuándo empezó y terminó, cuánto duró, por qué pasó, cómo volvió y si tenías un viaje en curso.',
          'Conteos: cuántas veces el teléfono leyó la ubicación (solo el número), cuántos envíos llegaron y cuántos fallaron y por qué, y la hora de la última lectura.',
          'Cómo estaba el teléfono antes y después: pantalla, reposo, tipo de red, nivel de batería, si estaba cargando, ahorro de energía, si la app estaba libre del ahorro de batería o tenía la batería restringida (también al conectarte y al desconectarte), el permiso de ubicación en segundo plano, qué tan seguido usas la app según el teléfono, si el botón flotante estaba a la vista y si diste ese permiso, y si el servicio de la app seguía activo y con prioridad.',
          'Si el sistema cerró la app: la hora, el motivo en un código fijo, el código de salida y qué tan activa estaba la app en ese momento.',
          'La usamos solo para encontrar y corregir fallos y ayudarte. No la compartimos ni la usamos para publicidad. Se borra después de 90 días, y también cuando borras tu cuenta.',
          'Cambio de número de celular: si cambias el celular de tu cuenta con la opción «Cambiar número», guardamos el número anterior, el número nuevo, la fecha y la hora del cambio y la dirección IP desde la que lo hiciste. Lo usamos para proteger tu cuenta: para que nadie se quede con ella cambiando el número, para limitar esos cambios a tres por día y para ayudarte a recuperarla si el cambio no fue tuyo. Te avisamos de ese cambio a tu correo. Solo lo puede consultar nuestro equipo; no lo compartimos ni lo usamos para publicidad. Lo guardamos mientras tu cuenta exista y se borra al borrar tu cuenta. Mientras tu número no esté confirmado, también puedes corregirlo en la pantalla del código o en «Mis datos»; el número nuevo reemplaza al anterior en tu cuenta.',
          'Avance de tu registro: anotamos qué pasos del registro completaste y cuándo, para ayudarte a terminarlo y para mejorar el proceso. Antes de que crees tu cuenta solo contamos cuántas personas llegan a cada pantalla del registro, sin identificar a nadie.',
          'Ambulancia (donde está disponible): si eres dueño de una ambulancia y la registras en Divoox Driver, guardamos su placa, sus fotos, su permiso sanitario, su seguro, la zona donde trabaja y tu celular de contacto. Los revisa una persona de nuestro equipo y se guardan en un almacén privado. Tu celular de contacto lo ven los clientes de tu zona en la lista de ambulancias, para llamarte. Si eres cliente y pides una ambulancia desde la app, guardamos tu celular, tu ubicación en ese momento y la nota que escribas, con la hora de la solicitud. Todo se borra cuando borras tu cuenta.',
          'Lista de espera: si te anotas en divoox.com, tu nombre, correo, ciudad y, si lo das, tu teléfono.',
          'Postulación a Gerente de Zona (opcional): si llenas el formulario, en la app o en la web, guardamos tu nombre, celular o correo, país y ciudad, tu experiencia, si conoces conductores o grupos de taxi o moto, el tiempo que puedes dedicar, si invertirías en publicidad local y en qué rango, por qué te interesa y cuándo llamarte; en el formulario de la web, además, tu documento de identidad, si tienes local u oficina y su dirección, a qué te dedicas, cómo conseguirías clientes y conductores y tus redes sociales. Lo usa el equipo de Divoox para evaluar tu postulación y contactarte. Se borra cuando borras tu cuenta o si nos lo pides.',
          'Datos de un menor en un viaje fijo: Divoox ya no ofrece viajes para un menor que va solo y no se pueden crear viajes fijos nuevos para un menor. Si antes creaste un viaje fijo para un menor, sigue activo hasta que lo pauses o lo borres. De él guardamos el nombre del menor y un PIN de 4 números, junto con lo de cualquier viaje fijo: el nombre que le pusiste, las direcciones y los puntos de salida y de llegada, los días y las horas, la forma de pago y, si elegiste uno, tu conductor de confianza. Esos datos nos los dio el adulto dueño de la cuenta, no el menor. Los usamos para reservar y hacer esos viajes, ofrecerlos solo a conductores que aceptan menores, comprobar el PIN al recogerlo y avisarte de cada paso. El conductor de confianza que elegiste ve el nombre del menor, las direcciones y el horario mientras tenga asignado ese viaje fijo. A los demás conductores la oferta les dice que viaja un menor, sin su nombre; lo ve quien acepta el viaje. El equipo de Divoox puede ver el nombre y los datos del viaje para dar soporte y seguridad. El PIN lo ves tú en tu cuenta. Si el conductor escribe un código que no coincide, te mandamos un aviso con el PIN, y el equipo de Divoox puede verlo en el historial de avisos de tu cuenta. No se lo mostramos al conductor, que lo escribe cuando el menor se lo dice.',
        ],
      },
      {
        titulo: '3. Para qué usamos tus datos',
        parrafos: [
          'Para tomar, preparar, entregar y cobrar tus pedidos, viajes y envíos; pagar a restaurantes, repartidores y conductores; cuidar la seguridad de pasajeros, destinatarios y conductores (viaje compartido en vivo, PIN y fotos de entrega); darte soporte; enviarte avisos del estado de tu pedido y correos de tu cuenta (confirmar correo, recuperar contraseña, recibos); darte los beneficios de fidelidad (sellos, regalo de cumpleaños, niveles); prevenir fraudes y abusos; y cumplir la ley, incluidas las obligaciones de impuestos.',
          'Medición de nuestros anuncios: usamos el píxel de Meta en divoox.com y el SDK de Meta en las apps de Divoox y Divoox Driver para Android. Con ellos, Meta (Facebook e Instagram) nos dice cuántas personas vieron un anuncio nuestro y después visitaron la web, bajaron la app, crearon su cuenta o hicieron su primer viaje. Para eso Meta recibe de tu navegador o de tu teléfono la página que visitaste y lo que hiciste en ella (por ejemplo, tocar el botón de Google Play o crear tu cuenta), tu dirección IP, el tipo de navegador o de teléfono, el identificador de publicidad de Android y, si creas tu cuenta en la web, tu correo, tu teléfono y tu nombre convertidos en un código cifrado (hash) que no deja leerlos. Meta los trata según su propia política de datos. La app de iPhone y la app de restaurantes no usan el SDK de Meta.',
          `Cómo excluirte: en divoox.com respetamos la señal Control Global de Privacidad (GPC) de tu navegador; con ella, la web no carga el píxel de Meta ni le manda esos datos. En Android puedes borrar o desactivar tu identificador de publicidad en Ajustes → Privacidad → Anuncios. También puedes escribirnos a ${CONTACTO}.`,
          'No vendemos ni alquilamos tus datos personales. Si algún día quisiéramos usar tus datos para algo distinto de lo que dice esta política, te pediremos permiso antes.',
        ],
      },
      {
        titulo: '4. Ubicación',
        parrafos: [
          'App de clientes: con tu permiso, usamos tu ubicación mientras usas la app para mostrarte los restaurantes cercanos y marcar el punto de entrega. Si no das el permiso, puedes escribir tu dirección a mano y la app funciona igual. El punto de entrega de tu pedido se comparte con el repartidor asignado, solo mientras lo lleva. En un viaje usamos tus puntos de recogida y de destino; mientras el viaje está en curso, tu conductor ve tu punto de recogida y tú ves su posición en el mapa. Si compartes el viaje, tus contactos de confianza lo siguen con el enlace hasta que termina. Si tu viaje lleva un regalo de Divoox o lo pagas, todo o en parte, con Saldo Divoox, mientras el viaje está en curso y con la app abierta, la app nos envía tu ubicación una vez por minuto para comprobar que vas con tu conductor y evitar fraudes con los regalos y con el saldo. No guardamos ese punto: solo anotamos si estabas cerca o lejos del conductor. Solo ocurre si ya diste el permiso de ubicación; si no lo diste, el viaje funciona igual.',
          'App de repartidores y conductores: la ubicación es necesaria para recibir y hacer entregas y viajes. Se comparte solo mientras estás conectado o tienes una entrega o un viaje activo, para ofrecerte solicitudes cercanas y para que el cliente o el pasajero te siga en el mapa. Durante ese tiempo la app sigue enviando tu ubicación también con la pantalla apagada o la app en segundo plano (Android lo muestra con un aviso fijo); al desconectarte y sin un trabajo en curso, deja de enviarla. Guardamos solo tu última posición, no tu recorrido, y se borra al desconectarte o al borrar la cuenta. Además guardamos el lugar donde se tomó cada foto de recogida o de entrega (ver la sección 2).',
          'Ciudad base y «Voy de regreso» (conductores): guardamos tu ciudad base, que es la ciudad donde vives y trabajas. Se llena sola la primera vez que te conectas en tu ciudad, y nuestro equipo la puede corregir si nos lo pides (queda anotado quién la cambió y por qué). Sirve para una sola cosa: cuando terminas un viaje largo fuera de tu ciudad y tocas «Voy de regreso», la app te ofrece solo los viajes que van hacia tu ciudad base y te da prioridad en ellos. Mientras el regreso está encendido usamos tu ubicación del momento para saber si un viaje te acerca a casa; no guardamos tu recorrido. Guardamos si el regreso está encendido, cuándo lo encendiste y lo apagaste, y cuántas veces lo usaste cada día (hay un tope diario). Tu ciudad base no cambia tu ciudad de trabajo ni tu código, y nadie fuera de nuestro equipo la ve. Todo esto se borra cuando borras tu cuenta.',
          'Equipos de conductores con su líder, el Gerente de Zona (conductores): si te registras en una ciudad con Gerente de Zona (o entras a un equipo), su líder ve tu nombre, tu teléfono (para escribirte o llamarte), si estás conectado y cuándo fue la última vez que tu app estuvo en línea, cuántas carreras llevas y qué pasos de tu registro te faltan (por ejemplo, confirmar tu celular o que revisemos tu identidad), para ayudarte a empezar. El líder también ve el tipo, la marca, el modelo y la placa de tu vehículo, y si estás en un viaje. Si lo permites en Divoox Driver, mientras estás conectado y sin viaje el líder también ve tu posición en el mapa de tu ciudad. Puedes apagarlo cuando quieras en «Mi equipo». El líder nunca ve tus documentos, tus fotos, tu correo ni tu saldo, y solo ve a las personas de su propio equipo, salvo lo que dice «Actividad de la zona». Las únicas excepciones son los datos que le das para un retiro o una compra de saldo por pago móvil, descritos en los párrafos siguientes. Y en una emergencia, quien atiende los pánicos de la ciudad ve además lo que dice «Emergencias».',
          'Retiros por pago móvil con tu Gerente de Zona (conductores, en los países donde el retiro no va al banco por Stripe): si pides retirar tus ganancias a tu pago móvil, el Gerente de Zona de tu zona ve tu nombre, el banco, la cédula o RIF del titular y el celular de ese pago móvil, el monto y cuándo lo pediste, para transferirte. El Gerente de Zona es un empresario independiente que trabaja con Divoox, no un empleado de Divoox. Después de transferir sube una captura del comprobante del pago, que ven tú, en Divoox Driver, y nuestro equipo. Guardamos tus datos de pago móvil para tu próximo retiro y para el historial de tu billetera. Cuando borras tu cuenta se borran el banco, la cédula y el celular de tus retiros y las capturas de los comprobantes; de cada retiro solo queda, sin esos datos, el monto y la fecha, por obligaciones contables y por no más de siete años.',
          'Compra de saldo por pago móvil (conductores, en los países con pago móvil): para comprar saldo para viajes, le haces el pago móvil a la cuenta que te muestra Divoox Driver (la de quien atiende las recargas en tu ciudad) y escribes el monto, el número de referencia, el banco desde el que pagaste y una captura o foto del comprobante. La app puede leer el comprobante para llenarte la referencia y el monto; esa lectura se hace en tu teléfono y la imagen no se envía a nadie para eso. Guardamos tu solicitud y la imagen del comprobante en privado. Para confirmar el pago, las ven, con tu nombre, quien atiende las recargas en tu ciudad (tu Gerente de Zona o el responsable que asigna nuestro equipo), los Gerentes de Operaciones que le ayudan y nuestro equipo; si nadie la confirma en una hora (entre las 7 de la mañana y las 10 de la noche, hora de tu ciudad), le avisamos a nuestro equipo, que puede revisarla y confirmarla. Mientras llenas el formulario, Divoox Driver guarda en tu teléfono, en su almacenamiento seguro y sin la imagen, el monto, la moneda, el banco y la referencia. Ese borrador sirve por 30 minutos: se borra al vencer (o, si la app está cerrada, la próxima vez que la abras), al enviar, al descartar, al cerrar sesión o al cambiar de cuenta. Mientras una compra de saldo espera respuesta no puedes borrar tu cuenta: si ya pagaste, ese saldo es tuyo. Cuando borras tu cuenta se borran las imágenes de los comprobantes y el banco de tus compras de saldo, también los comprobantes que subiste y nunca enviaste; de cada compra solo quedan, sin tu nombre, los datos contables (el monto, la moneda, la tasa, la fecha y el número de referencia) y si se aprobó o no, como parte de los registros contables que se describen en «Lo que guardamos sin tu nombre».',
          'Gerentes de Operaciones: el Gerente de Zona puede nombrar personas que le ayudan a atender la zona. No son empleados de Divoox. En esa zona usan las herramientas del Gerente de Zona y ven los mismos datos de conductores y comercios que aquí se describen, incluidos los de tus retiros por pago móvil (nombre, banco, cédula o RIF y celular), tus compras de saldo con su comprobante y, si atienden los pánicos, los de «Emergencias».',
          'Actividad de la zona: el Gerente de Zona y sus Gerentes de Operaciones ven además, de todos los conductores de su zona, aunque no sean de su equipo: tu nombre, tu código de conductor, si tu cuenta aparece trabada y por qué y, de las últimas 72 horas, cuándo y por qué te conectaste o desconectaste, desde dónde, tu tipo de teléfono y la versión de la app.',
          'Ambulancia (clientes, donde está disponible): si pides una ambulancia privada desde la app, enviamos tu ubicación en ese momento, junto con tu celular, al dueño de esa ambulancia para que te llame y llegue a ti; también la ve nuestro equipo. Solo se envía cuando tocas el botón para solicitarla. Divoox no despacha ambulancias: en una emergencia grave llama también al número de emergencias de tu país.',
          'Fleet Partner y su flota (conductores): si te registras con el código de un Fleet Partner, o nuestro equipo te agrega a su flota, ese Fleet Partner (una empresa o persona independiente que trabaja con Divoox, no un empleado de Divoox) ve en su panel «Mi flota» tu nombre, desde cuándo estás en su flota, el tipo de tu vehículo, si estás conectado, si tu cuenta ya está aprobada o en verificación y, de la semana en curso, cuántos viajes llevas, lo que generaste, la comisión que debes y si estás al día o en pausa. Nunca ve tus documentos, tus fotos, tu correo, tu teléfono, tu ubicación ni tu saldo. En Divoox Driver, en Cuenta, ves el nombre de tu Fleet Partner («Tu flota»). Los pasajeros no ven a tu Fleet Partner. Tu Fleet Partner recibe una parte de la comisión que Divoox cobra por los viajes de su flota. Si borras tu cuenta, sales de su flota de inmediato y deja de ver tus datos; solo queda, por número interno y sin tu nombre, el historial de altas y de cobros semanales (ver la sección 6). Si eres Fleet Partner y borras tu cuenta, tu flota queda sin cuenta: su código y sus conductores siguen.',
          'Si eres Gerente de Zona, los conductores de tu equipo (o de tu zona) ven los datos que guardas en «Datos para mi equipo»: tu nombre, tu teléfono, tu WhatsApp y el enlace del grupo, tu punto de venta con su dirección y horario, y tus datos de pago móvil, incluida tu cédula o RIF.',
          'Comercios del equipo de un Gerente de Zona: si tu comercio está en la ciudad de un Gerente de Zona (o nuestro equipo lo suma a su equipo a tu pedido, o le compras saldo), ese Gerente ve el nombre de tu comercio, tu teléfono y si está verificado (para escribirte o llamarte), si tu comercio está aprobado, cuántos productos subiste, tu saldo prepago en Divoox, si ya recibiste tu primer pedido y qué pasos te faltan. Nunca ve tus documentos, tus fotos, tu correo, tus datos bancarios, tus clientes ni el detalle de tus pedidos, y solo ve a los comercios de su propio equipo. La excepción es una emergencia en un viaje o envío (ver «Emergencias»).',
          'Clientes en una ciudad con Gerente de Zona oficial: si te unes a Divoox en una ciudad que tiene Gerente de Zona, ese Gerente ve tu nombre, la fecha en que te uniste, si confirmaste tu número de celular y si ya hiciste tu primer viaje o pedido, para ayudarte a empezar. Nunca ve tu teléfono, tu correo, tus direcciones, tus pagos, tu saldo ni el detalle de tus viajes o pedidos. La excepción es una emergencia en tu viaje, ya sea que toques tú el botón de emergencia o tu conductor (ver «Emergencias»).',
          'Emergencias (pasajeros, conductores y repartidores): si tocas el botón de emergencia, nuestro equipo y la persona responsable de tu zona reciben un aviso y un mensaje de texto con tu nombre, tu teléfono y el lugar donde estás, para que puedan ayudarte. Además, quienes atienden los pánicos de tu ciudad (el Gerente de Zona y sus Gerentes de Operaciones que tengan ese encargo; no son empleados de Divoox) pueden ver el caso en su panel y, si activan sus alertas, reciben un aviso por WhatsApp, mensaje de texto y correo. En los casos de un viaje o un envío ven, de quien tocó el botón, su nombre, correo y teléfono; el nombre y el teléfono del pasajero y del conductor; el lugar de la emergencia y la ubicación del conductor; las direcciones de origen y destino; tu respuesta a «¿Estás bien?»; y los mensajes recientes de tu conversación con soporte, donde también pueden escribirte. Usan estos datos solo para atender la emergencia. No le llega a nadie más.',
          'Puedes quitar el permiso de ubicación cuando quieras en los ajustes de tu teléfono.',
        ],
      },
      {
        titulo: '5. Con quién compartimos tus datos',
        parrafos: [
          'Con el restaurante y el repartidor de cada pedido, y con el conductor de cada viaje o envío, solo lo necesario: tu nombre, lo que pediste o lo que mandas, las direcciones de recogida y de entrega y las indicaciones. El cliente o el pasajero de un viaje ve el nombre del conductor, su vehículo, su placa y su posición y, en los países donde le paga directamente, sus datos de pago móvil. Quien recibe un paquete recibe por mensaje de texto un enlace de seguimiento y un PIN de entrega. Si pides un viaje para otra persona, el conductor ve el nombre y el teléfono que escribas de ella, para recogerla. En un paquete de Divoox Flex, el conductor ve además, mientras hace la ruta, el teléfono de quien recibe que nos dio la empresa que lo envía, para la entrega.',
          'Ambulancia (donde está disponible): si pides una ambulancia privada desde la app, enviamos al dueño de esa ambulancia, que es un proveedor independiente y no Divoox, tu celular y tu ubicación para que te llame. También lo ve nuestro equipo. Divoox no cobra ni fija el precio. Se borra con tu cuenta.',
          'Si eres dueño de una ambulancia: tu celular de contacto lo ven los clientes de tu zona en la lista de ambulancias, y nuestro equipo ve lo que registraste en Divoox Driver (placa, fotos, permiso sanitario, seguro y celular). Tus fotos y papeles no los ve ningún cliente.',
          'Con tu Fleet Partner, si estás en su flota: solo lo que dice «Fleet Partner y su flota» en la sección 4.',
          'En una emergencia, con quienes la atienden: nuestro equipo, la persona responsable de tu zona y los Gerentes que atienden los pánicos de tu ciudad, como explica «Emergencias» en la sección 4.',
          'Con los proveedores que nos ayudan a operar, y solo para eso: Stripe (pagos y pagos a restaurantes y repartidores), YaDominios Cloud (servidores, base de datos y correo electrónico), Twilio (mensajes de texto, WhatsApp y llamadas), LiveKit (el audio de la llamada por la app entre el pasajero y el conductor, entre quien recibe un paquete de Divoox Flex y su conductor, y entre quien contrata un camión y su conductor, sin grabarlo), Meta (WhatsApp Business Platform, para mandarte el código de verificación por WhatsApp, los avisos de tus pedidos, viajes, envíos y saldo y, si eres conductor, el aviso de lo que te falta para activar tu cuenta, los avisos de mucha demanda y de tus bonos; el píxel y el SDK de Meta, para medir nuestros anuncios, no son un proveedor: están en la sección 3), SMS Masivo Venezuela y LabsMobile (mensajes de texto a celulares de Venezuela), Expo, Apple y Google (avisos al celular), los servicios de mapas de Apple y Google (para sugerirte direcciones, lo que escribes en las casillas de dirección se envía a Google), y proveedores de inteligencia artificial que actúan por cuenta de Divoox (revisan conversaciones de ayuda, también las que esperan respuesta, para mejorar la atención; ayudan a preparar las respuestas de soporte del chat de la web, de WhatsApp, del correo y de Divoox Driver para Android y, solo si diste tu permiso, las del chat de las apps en iPhone y iPad, para lo que reciben el texto de tus mensajes y la captura de pantalla que adjuntes en el chat o en un correo y los datos de tu cuenta que explica la sección 2: tu nombre, tu país y tu ciudad, si eres cliente o conductor, el estado de tu cuenta y de tu vehículo, tu saldo, tu regalo de arranque, tu equipo y los fallos que reportaste; si eres conductor o repartidor, analizan las fotos de tu verificación, es decir, tu documento, tu licencia, tu seguro y tu cara, salvo que hayas elegido revisión solo por una persona; y, si tienes una tienda, leen las fotos de productos y de listas de precios cuando tocas «Leer la foto». No reciben tus datos de pago). Les exigimos una protección de tus datos igual o mayor a la que describe esta política y que no los usen para sus propios fines, con una excepción que debes conocer: el proveedor de inteligencia artificial que ayuda a preparar las respuestas y lee las fotos puede tratar y guardar en países distintos del tuyo, con leyes de protección de datos diferentes, lo que recibe (mensajes, capturas, fotos de verificación y de catálogo y los datos de tu cuenta que explica la sección 2) y usarlo para mejorar su servicio, según sus condiciones, y revisamos esas condiciones antes de encender un proveedor.',
          'Con las autoridades, cuando una ley, una orden judicial o la protección de la seguridad de alguien lo exija.',
          'Si la empresa se vende o se fusiona, tus datos pasarían a la nueva dueña con esta misma política, y te avisaríamos antes.',
        ],
      },
      {
        id: 'cuanto-tiempo',
        titulo: '6. Cuánto tiempo guardamos tus datos',
        parrafos: [
          'Mientras tu cuenta esté abierta, guardamos los datos de tu cuenta y de tus pedidos para darte el servicio.',
          'Cuando borras tu cuenta, borramos de inmediato tu nombre, correo, teléfono, fecha de nacimiento, contraseña, sesiones, los identificadores de tus teléfonos, tus direcciones guardadas y las fotos de tu puerta, las fotos y datos de tu verificación de identidad, tu vehículo, licencia y seguro, las direcciones, indicaciones y ubicación de tus pedidos, el apartamento, el punto de referencia y las alergias de tus pedidos, tu nombre en los pedidos en grupo, el texto de tus calificaciones (de pedidos y de viajes), el nombre, teléfono y mensaje de tus pedidos de regalo, las direcciones de tus cotizaciones de viaje, el texto y las fotos de tus mensajes del chat, la nota de tus reportes y la copia de lo que escribiste en los reportes de otros, la recogida, el destino y las paradas de tus viajes, los enlaces de viaje que compartiste y tus contactos de confianza, lo que mandaste y el nombre y teléfono de quien recibía tus paquetes, las fotos de recogida y de entrega de tus pedidos y paquetes y el lugar donde se tomaron, tus bloqueos, tus códigos de invitación y tu anotación en la lista de espera. Si eres conductor o repartidor, también lo que escribiste para cobrar (banco, titular e identificador de pago móvil) y su historial, los datos de pago móvil de tus retiros y las capturas de sus comprobantes, las imágenes de los comprobantes y el banco de tus compras de saldo, las fotos de tu licencia y de tu certificado de antecedentes penales, tu modo destino y tu regreso a tu ciudad base (con los usos de cada día), tu posición en vivo en las rutas de Divoox Flex, tu opción de accesibilidad, las invitaciones de empresas y restaurantes que te nombran, lo que escribiste al calificar a clientes y pasajeros, y tus selfies con casco y de control. Si eres restaurante, tus respuestas públicas a las reseñas y los datos de contacto del dueño y del manager.',
          'Lo que guardamos sin tu nombre: el importe, la fecha y el restaurante o el servicio de cada pedido, viaje o envío, el número de referencia de los pagos en efectivo o por pago móvil y los movimientos de tu saldo prepago y de tu Saldo Divoox, durante siete años, porque lo exigen las leyes de impuestos y contabilidad y para resolver reclamos de pago o fraude. Esos registros ya no te identifican.',
          'Tu Saldo Divoox: si borras tu cuenta con saldo, antes te avisamos del monto y lo pierdes; el saldo se cierra en cero y ese movimiento se guarda sin tu nombre. Si parte de ese saldo era dinero que recargaste, nuestro equipo te lo devuelve: escríbenos antes de borrar la cuenta.',
          'Los avisos de emergencia y los reportes de incidentes hechos durante un viaje o una entrega (con su ubicación) se guardan hasta siete años, para proteger a las personas involucradas y responder a las autoridades.',
          'En las entregas de paquetes para empresas (Divoox Flex), dónde y cuándo se escaneó o entregó cada paquete se guarda hasta siete años, aunque borres tu cuenta, como comprobante para la empresa que lo envió; ya no lleva tu nombre.',
          'Las conversaciones con soporte: el chat de soporte de la app y de la web (con nuestra asistente virtual y con el equipo) se borra entero al borrar tu cuenta. Cuando nos reportas un fallo por ese chat, guardamos lo que nos cuentas y, sin preguntarte, la versión de la app, el modelo y sistema de tu teléfono, tu idioma, tu ciudad, el pedido o viaje reciente y los errores técnicos que registró la app, para poder arreglarlo. Si mandas una captura de pantalla, la ve nuestro equipo y la lee la asistente virtual para entender el problema (en el chat propio de la app para iPhone, solo si diste tu permiso); se guarda en privado, se borra a los 90 días y también al borrar tu cuenta. Antes de mandarla, tapa cualquier contraseña o número de tarjeta. Al borrar tu cuenta se borra tu reporte; del fallo queda solo una descripción corta, sin tu nombre, para poder arreglarlo. Solo conservamos, sin tu nombre ni tus datos de contacto, el texto de los casos que tienen dinero o un reclamo de por medio (un cobro, un reembolso, un incidente), durante el tiempo que exija la ley y como máximo siete años.',
          'Copias de seguridad: guardamos copias diarias durante 30 días. Lo que borres desaparece de ellas cuando caducan, como máximo 30 días después.',
          'De Stripe solo guardamos la referencia de tu cuenta de Stripe (nunca tus números de tarjeta ni bancarios), junto con los registros de pagos que exige la ley. Stripe guarda los datos de tus pagos según su propia política y las leyes financieras.',
          'Datos de un menor en tus viajes fijos: los guardamos mientras tu cuenta esté abierta, aunque borres el viaje fijo. Al borrar tu cuenta, borramos de inmediato el nombre del menor de tus viajes fijos y de tus viajes hechos, y el PIN, las direcciones y el nombre de tus viajes fijos. Los avisos con el nombre del menor se borran a los 30 días; los tuyos, también al borrar tu cuenta. Los códigos usados o escritos en viajes ya hechos quedan en el registro del viaje, sin fecha de borrado y sin el nombre del menor ni el tuyo.',
        ],
      },
      {
        id: 'borrar',
        titulo: '7. Cómo borrar tu cuenta o retirar tu consentimiento',
        parrafos: [
          'En la app: menú de los tres puntos → «Borrar mi cuenta». En la web: divoox.com/panel/settings → tres puntos junto al título → «Borrar mi cuenta».',
          `Sin la app: escríbenos a ${CONTACTO} desde el correo de tu cuenta y la borramos en un máximo de 30 días. No hace falta reinstalar nada. Todos los detalles están en ${SITIO}/delete-account.`,
          'Para retirar tu consentimiento sin borrar la cuenta: quita el permiso de ubicación o de avisos en los ajustes del teléfono, borra tu fecha de nacimiento en Configuración, o pídenos por correo que dejemos de usar algún dato. Para que no usemos tus datos con inteligencia artificial en el soporte, escríbeselo a soporte con tus palabras: abrimos un caso con su número, te atiende una persona y tu cuenta queda marcada para que solo te respondan personas (sección 2).',
        ],
      },
      {
        titulo: '8. Tus derechos',
        parrafos: [
          `Puedes pedirnos una copia de tus datos, corregirlos, borrarlos o limitar su uso, escribiendo a ${CONTACTO}. Para proteger tu cuenta, comprobaremos que el pedido viene del correo de tu cuenta. Respondemos en un máximo de 45 días. Limitar el uso de tus datos con inteligencia artificial en el soporte se pide igual, en cualquier mensaje a soporte, y vale desde ese mensaje cuando lo reconocemos en lo que escribiste; si lo dices en una nota de voz, vale desde que la pasamos a texto y lo reconocemos ahí, cuando ese audio ya se envió al proveedor que lo pasa a texto; si llega de otra forma que no reconocemos, vale desde que nuestro equipo lo revisa y lo marca. No te tratamos distinto por ejercer tus derechos.`,
          'Residentes de California y de otros estados con leyes de privacidad (como Virginia, Colorado, Connecticut, Utah y Texas): tienen además los derechos que esas leyes les dan, incluido saber qué datos tenemos y para qué, pedir que se borren y que se corrijan, y no ser discriminados por pedirlo. No vendemos datos personales. Sí compartimos con Meta datos de uso de la web y de las apps de Android para medir nuestros anuncios (sección 3), lo que algunas de esas leyes llaman «compartir» para publicidad: puedes excluirte con la señal GPC de tu navegador, con el identificador de publicidad de Android o escribiéndonos, sin necesidad de tener cuenta. Puedes pedirlo tú o una persona autorizada por ti.',
          'Si vives fuera de Estados Unidos, tus datos se procesan en servidores ubicados en distintos países con las mismas protecciones de esta política.',
        ],
      },
      {
        titulo: '9. Seguridad',
        parrafos: [
          'Toda la comunicación viaja cifrada (HTTPS). Las contraseñas se guardan con un hash de una vía: no las podemos leer. Limitamos los intentos de entrada para frenar a quien prueba contraseñas, y solo el personal que lo necesita para su trabajo puede ver los datos. Ningún sistema es perfecto: si hubiera un problema de seguridad que te afecte, te avisaremos como manda la ley.',
        ],
      },
      {
        titulo: '10. Menores de edad',
        parrafos: [
          `Para crear una cuenta hay que tener al menos 18 años. Divoox no está dirigido a menores: no les pedimos datos directamente a sabiendas y ya no ofrecemos viajes para un menor que va solo. En los viajes fijos para un menor que se crearon antes, un adulto nos dio el nombre del menor, que puede tener cualquier edad, incluso menos de 13 años, como explica la sección 2. Ese adulto puede ver, corregir o pedir que borremos esos datos escribiendo a ${CONTACTO}. Si crees que un menor nos dio sus datos, escríbenos y los borramos.`,
        ],
      },
      {
        titulo: '11. Cookies y almacenamiento del navegador',
        parrafos: [
          'Usamos una cookie necesaria para mantener tu sesión abierta. Para medir nuestros anuncios (sección 3), la web guarda además una cookie propia, «divoox_origen», con el anuncio o el enlace por el que llegaste (dura 30 días y la usamos solo nosotros), y las cookies del píxel de Meta («_fbp» y «_fbc»). Si tu navegador envía la señal GPC, la web no usa el píxel de Meta. El navegador también guarda lo que estás escribiendo en un formulario para que no lo pierdas si se cierra, y se borra al enviarlo o al cerrar sesión.',
        ],
      },
      {
        id: 'sms',
        titulo: '12. Mensajes de texto (SMS)',
        parrafos: [
          'Cómo se aceptan: al crear tu cuenta en las apps o en divoox.com, y en la configuración de tu cuenta, hay una casilla propia para los mensajes de texto. Viene sin marcar y va aparte de la aceptación de estos documentos. Solo te enviamos mensajes de texto de tu cuenta si la marcas tú, y guardamos la fecha, la versión del texto y si fue en la app o en la web. Marcarla no es una condición para comprar. Detalles y captura de la casilla en divoox.com/sms-consent.',
          'Al registrarte, te enviamos un código de 6 números para confirmar tu número de celular. Es obligatorio para crear una cuenta nueva donde está disponible. Te lo mandamos por WhatsApp, desde la cuenta oficial de Divoox, o por mensaje de texto; si no te llega por WhatsApp, te lo mandamos por mensaje de texto. Ese mensaje no depende de la casilla de mensajes de texto: es parte de crear tu cuenta, te llega solo en ese momento y no lleva publicidad.',
          'Si eres conductor de Divoox Driver y confirmaste tu celular con el código por WhatsApp, también podemos enviarte por WhatsApp un aviso corto con el paso que te falta para activar tu cuenta: como mucho uno cada 24 horas y tres por el mismo paso, sin publicidad, y dejan de llegar al completarlo o si cambias tu número. Para no recibirlos más, responde «BAJA» o «STOP» a ese WhatsApp, toca «No enviarme más recordatorios» en cualquiera de nuestros correos de registro o escríbenos. Guardamos qué se te envió, cuándo y si llegó.',
          'Si confirmaste tu celular con el código por WhatsApp, te avisamos por WhatsApp los momentos importantes de lo que pediste: tu conductor va en camino, llegó y el total de tu viaje; tu paquete fue recogido (con la foto que tomó el conductor), va para ti o fue entregado; el negocio aceptó tu pedido, va en camino (con la foto que tomó el repartidor al recogerlo), fue entregado o se canceló; y cuando se carga saldo a tu cuenta. Si eres conductor, también te avisamos cuando tu zona tiene mucha demanda (como mucho una vez al día y solo en horario, y lo apagas en tu perfil de Divoox Driver) y cuando cumples una meta con bono. Son avisos de servicio, sin publicidad, una sola vez por cada momento. Si alguien te envía un paquete y tienes cuenta de Divoox con ese número, te avisamos que va para ti y te mandamos aparte el número de entrega. Guardamos qué se te envió, cuándo y si llegó o se leyó. Para no recibirlos más, responde «BAJA» o «STOP» a cualquiera de esos WhatsApp.',
          'Si nos escribes por WhatsApp, tu mensaje entra a tu conversación de soporte, unida a tu cuenta si nos escribes desde el celular que confirmaste en ella, y te responde nuestro equipo de soporte por el mismo WhatsApp dentro de las 24 horas desde tu último mensaje. Lo que escribes se procesa con el servicio de inteligencia artificial descrito en la sección 2 para responderte, sin pedirte un permiso aparte, también si dijiste que no en una app. Si prefieres que te atienda una persona, escribe «quiero hablar con una persona». Si mandas una foto, un video o un documento, anotamos que lo mandaste y no lo enviamos a ese servicio; una persona autorizada de nuestro equipo puede abrirlo para ayudarte. Las notas de voz y los audios los pasamos a texto como explica la sección 2; una persona autorizada también puede abrirlos. La excepción son las fotos de tu registro de conductor que te pedimos en ese chat, como la de tu documento de identidad o la de tu vehículo: las guardamos con los documentos de tu cuenta y pasan por la misma revisión que si las subieras en la app (sección 2). Guardamos el texto de tus mensajes y de las respuestas, y se borran al borrar tu cuenta.',
          'Qué enviamos: solo mensajes de tu cuenta y tus pedidos, como códigos de verificación, el estado del pedido (confirmado, en camino, por llegar, entregado) y avisos de la entrega. El código de verificación que pides en la app te llega una vez, en ese momento, porque lo pediste tú. Si eres el destinatario de un regalo o de un paquete, o el contacto con quien alguien comparte un viaje, recibes un único mensaje con el enlace de seguimiento porque quien lo envía nos dio tu número para eso. No enviamos publicidad por mensaje de texto.',
          `Frecuencia y tarifas: la cantidad de mensajes varía según tu actividad y tus pedidos. Pueden aplicar tarifas de mensajes y datos de tu operador. Responde STOP para dejar de recibirlos, START para volver a recibirlos y HELP para pedir ayuda; también puedes desmarcar la casilla en tu cuenta o escribirnos a ${CONTACTO}.`,
          'No vendemos tu número de celular. No compartimos tu número de celular ni tu consentimiento para SMS con terceros ni con afiliados para sus fines de publicidad. Solo lo usa el proveedor que entrega el mensaje por nosotros (Twilio, Meta por WhatsApp, SMS Masivo Venezuela o LabsMobile).',
        ],
      },
      {
        titulo: '13. Cambios a esta política',
        parrafos: [
          'Si la cambiamos, publicaremos la nueva versión aquí con su fecha. Si el cambio es importante, te avisaremos por correo o en la app antes de que entre en vigor.',
        ],
      },
    ],
  },
  en: {
    titulo: 'Privacy Policy',
    actualizado: FECHA_PRIVACIDAD.en,
    intro: `This policy explains what personal data Divoox collects, how we use it, who we share it with, how long we keep it, and how you can delete it. It applies to the Divoox app (customers), Divoox Driver, Divoox Merchant, the web dashboard, and ${SITIO}.`,
    secciones: [
      {
        titulo: '1. Who we are and how to reach us',
        parrafos: [
          `Divoox is a service of ${EMPRESA}, a Delaware company with offices in Novi, Michigan, United States, which is responsible for your data.`,
          `For any privacy question or to exercise your rights, email us at ${CONTACTO}. We answer in English and Spanish.`,
        ],
      },
      {
        titulo: '2. What we collect and how',
        parrafos: [
          'Information you give us: name, email, mobile number, password (stored as a one-way hash: we can’t read it), language, the country, state, and city or town where you live (you pick it from a list when you create your account, so we know when we open in your city and can let you know), and, if you choose, your birthday for your birthday gift. Restaurants: business name, address, phone, menu, prices, and photos. Drivers: your vehicle (type, make, model, year, color, and plate), your driver’s license (number, issuing state, and expiration), and your insurance (insurer, policy, and expiration).',
          'Order information: what you order, the restaurant, the delivery address, notes for your driver, amounts, tip, and the ratings and comments you leave, the apartment and landmark for the delivery, and, if you choose, the allergy requests you write to the restaurant (optional information you provide, for that order only). If you order in a group, the first name the rest of the group sees. If you send an order as a gift, also the recipient’s name, phone number, and your message.',
          'Identity verification (drivers and restaurant owners): a photo of your ID document (front and back) and a photo of your face, taken with your camera. If you own a restaurant, also a photo of the storefront with your phone’s location at that moment, to confirm it exists at the registered address. If you are a driver or courier, where required you also take a photo of your license and your insurance, a photo of your vehicle, and a photo of your vehicle’s license plate and of its title or registration. You upload those photos to get verified, and verification includes an automated review that is part of the service: they are reviewed with automated systems, including an artificial intelligence service, and with service providers acting on behalf of Divoox, which may process and store them in countries other than yours, with different data protection laws. The artificial intelligence provider may use them to improve its service, under its own terms, and we review those terms before turning on a provider. That review checks that the photo is clear and is the requested document, checks that the photo of your vehicle really shows a vehicle, reads the details visible on the document (name, number, expiration date, and date of birth), reads the plate number on the plate photo and on the title or registration to compare it with the plate you entered, and compares your face with the photo on your ID. This automated review is part of verification; Divoox Driver explains it on the “We verify your documents in seconds” screen, before the first photo. In Divoox Driver for iPhone, your photos are sent to that service only after you accept on that screen. If you’d rather not, on any device you choose “I’d rather have a person review it” on that screen, or change it anytime in your profile, and we honor it: your photos are not sent to that service and only a person reviews them. If everything matches, the automated check can approve your verification without a person being involved. It never rejects: if something doesn’t match, or if you chose review by a person only, a person on our team makes the decision. We don’t create or store biometric templates of your face, only the result of that comparison. If you are a driver, your face photo is your profile photo: our team and the riders on your trips see it, together with your first name, your vehicle, your license plate, the languages you speak, and the optional detail you write about yourself. The other photos are stored privately and only the Divoox team can see them. All of it is deleted when you delete your account. If you are a driver, we store the date of birth read from your document to confirm you meet the minimum age your country requires for each service. In some countries, the back of a driver’s license shows health details (blood type, allergies, and an emergency phone number). Where the back is optional, you can skip it. If you upload it, we don’t read or store those details separately: the photo is only used to verify your license, it is reviewed by our team and by the automated review described above, and it is deleted with your account.',
          'One account, several roles: with the same email and password you can order in the Divoox app, drive or deliver in Divoox Driver, and own one or more restaurants. The account is one person: across your roles we share only your name, email, phone, profile photo and password. The data of each role is handled separately and only for what that role needs: your orders, addresses, payment methods and any amount you owe as a customer; your documents, vehicle, completed trips, balance and earnings as a driver; and each restaurant’s profile, menu, money and team, which is a separate business. Your customer and driver ratings are never mixed, and what a rider or a restaurant sees about you is only what belongs to that role. Each role has its own terms, which you accept separately when you turn it on. If our team merges two of your accounts (for example, your driver account and a customer account with another email), it does so only after confirming it with you and with the same confirmed phone; the account that is closed is kept only as a record of that merge.',
          'Failed attempts to sign in or create an account (all apps and the web): when an attempt to sign in, create your account, or reset your password doesn’t go through, we keep the email you typed, the reason (for example, a wrong password or an email with no account), the app and its version, the type of phone, and the approximate country and city of the connection. We never keep your password or any code. We use it only to protect accounts from abuse and to help you if you can’t sign in or sign up. It is deleted automatically after 30 days, or sooner if you delete your account.',
          'Ride receipt (riders and drivers): after a ride you can get your receipt by email or as a PDF, and your driver can hand it to you with a QR code. The receipt has a secret link that anyone who receives it from you or your driver can open without an account for 90 days. It shows the date, the pickup and drop-off addresses, the price, the payment method, and the driver’s first name, vehicle, and plate; never an email or a phone number. We only email you the receipt if you choose it, except where the law requires us to provide it. Deleting your account disables your links.',
          'Use of Divoox Driver for support and diagnostics (drivers and couriers): while you sign up and upload your documents, the app tells us about some steps you take in it, for example that you opened the assistant or the camera, that you took a photo, or that a photo could not be taken or uploaded and why. These events are linked to your account, and we use them only to help you if you get stuck and to find and fix problems in the app. We don’t use them for advertising, we don’t sell them, and they are deleted when you delete your account.',
          'Photos of your entrance (customers, optional): for each saved address you can add up to three photos of the front of your house or building and of your door, so your driver can find you. They are stored in a private store, without the location data your phone embeds in the file. Only your driver sees them, and only while on the way to you: the driver assigned to your order while that order is on its way (not before pickup and not after delivery), or the driver assigned to your ride while heading to pick you up at that address (they stop seeing them as soon as they pick you up or if the ride is canceled). We never show a driver the photos of a ride’s destination. We do not use them for marketing, advertising, or to train any system. You can change or delete them at any time, and they are deleted when you delete the address or your account.',
          'Chat messages: while an order or a ride is in progress you can text and send photos to your courier or driver (and they to you) inside the app. When a Divoox Flex package is on its way to you, you can also message and call the driver carrying it through the app (and they you). The in-app chat and call don’t show either person’s number. To make the delivery, the driver can see in their app, while running the route, the recipient’s phone number that the company sending the package gave us. We store the text, the photos, and the time of each message. Only the two people on that order, ride, or package can see them and, if someone reports a message, the Divoox team, to review it. The chat closes when the order ends or the package is delivered. If you post a load in Trucks, you and each driver who replies with a price can message each other in the app before you book and during the haul; only the two of you can see those messages and, if someone reports one, the Divoox team. What you wrote and sent is deleted when you delete your account.',
          'Trucks: if you offer your truck, the Divoox team reviews the photos you upload for your listing; approved ones can be seen by anyone who opens Trucks, and you can delete them at any time in Divoox Driver. You can also upload the ROTC and other permits for your truck, if you have them: only the Divoox team, which reviews them, sees those documents, and they are kept until you remove them, replace them or delete your account. With an approved ROTC that has not expired, your listing says “ROTC verified.” When a customer hires you, they see your first and last name and your truck’s model and plate, for their load’s transport document. If you hire a truck, you can attach trip documents (up to five, as PDFs or photos). This is optional. Only you and the driver you hired can see them; if the haul is canceled, the driver can no longer see them. They are deleted automatically 30 days after delivery, 7 days after a cancellation and, at most, 90 days after you upload them. If there is a problem with the haul, they are kept until it is resolved. They are also deleted when you delete your account.',
          'Loads you post in Trucks: when you post a load, we store what you need to move, the pickup and delivery places (what you typed and, if you picked a suggestion, its point on the map), the day, and anything you choose to add: the approximate weight, the type of load, who loads and unloads it, the floors, and whether you have the transport document. Before you hire anyone, truck drivers in that city, and drivers in other cities we notify, can see it in Divoox Driver; if you post it for one specific truck, only its driver sees it. Notified drivers who confirmed their email may also get it by email, without your name. In Divoox Driver they see those details with your first name and the places exactly as you typed them, not your last name, phone number, or email. The driver you hire keeps seeing it during the haul, and the Divoox team can see it to help you both. When you delete your account, we delete from your load what you were moving and the places. The rest of the record (the cities, the day, the weight and other load details and, if you hired, the price and the commission) is kept without your name. Notifications drivers already received, with your first name and the places, are deleted after 30 days, and emails already sent stay in their inbox.',
          'Support chat with our virtual assistant, WhatsApp, and email: what you write to support in the chat on our website, on WhatsApp, or by email, and the screenshots you attach in the chat or to an email, are processed with an artificial intelligence service from an outside provider, to answer you. To answer you, that service may also receive your account details (your name, your country and city, whether you are a customer or a driver, your account status and what is missing to activate it, the status of your vehicle, your balance, your starter gift, and your team’s details if you are a driver: its name, how many people it has, and its link), a summary of what we have talked about, our team’s replies, and the issues you reported to us (for those you told us about in an app’s own chat that we cannot send to that service, only the number and the status). On WhatsApp, by email, and in the chat on our website, this is done so we can help you, without asking you for a separate permission; the same goes for the chat in Divoox Driver for Android, with a line that tells you before you send. On iPhone and iPad, the apps’ chat does this only if you gave your permission there. On WhatsApp we use your account only if you write from the phone you confirmed on it (if you confirmed it on two accounts, we use the most recent one, and the other when you ask for it); by email, from your confirmed email; and on the website, when you are signed in or after you confirm your email in the chat with the code we send you. Where your current ride is, the reason we asked you again for a document, and the reason your account is on hold are answered by our own system, and we do not send them to that service. If you write to us without an account, it receives your messages, our replies, a summary of what we have talked about, the issues you reported to us, the name you write to us with, and your country, if we know it. We use outside artificial intelligence providers that process this data automatically on behalf of Divoox. They may operate and store data in countries other than yours, with different data protection laws, and we may change providers. The provider that processes those messages, screenshots, and account details may use them to improve its service, under its own terms, and we review those terms before turning on a provider. In the chat on our website and in Divoox Driver for Android, a line next to the chat box tells you before you send that an outside provider processes what you send, and this policy explains that it does so with artificial intelligence. When you send your message, we keep the date and version of that line. On WhatsApp and by email there is no such line and no question: we tell you here; the photos you send on WhatsApp are not sent to that service, except the photos for your driver sign-up that we ask you for there, which go through the document review described in this section. If you open a page of our website from an app, the chat on that page is the website chat, with the same line; in the iPhone and iPad app, however, that chat follows the rule of the apps’ chat on iPhone and iPad. On iPhone and iPad, in the apps’ chat we ask for your explicit permission first: in Divoox Driver, the permission you gave in the driver sign-up notice applies, and neither agreeing on the website nor the Android line counts as permission there. Versions of Divoox Driver for Android that do not show the line follow that same rule. What you write in an app’s own chat without having given that permission and without that line is not sent to that service, not even when you later write to us another way. In Divoox Driver for Android, the driver sign-up permission is only for reviewing the photos of your documents. If you said no before to the help chat in Divoox Driver, that “no” still applies on iPhone and iPad and in Android versions without the line; in Divoox Driver for Android, what you send with the line in view is processed as explained here, and what you wrote before without it is not sent to that service. On the website, on WhatsApp, and by email, in Divoox Driver for Android and, with your permission, on iPhone and iPad, our virtual assistant replies first and, if needed, a person on our team. At any time and in any of those places you can write “I want to talk to a person”: we open a case and a person on our team replies. In the meantime, our virtual assistant may keep answering what you write. Neither the website chat nor the one in Divoox Driver for Android has a checkbox or permission screen to accept before you write. And on any channel, if you do not want us to use your data with artificial intelligence, tell support in your own words (for example, “I don’t want my data used with AI”). We open a case with its number, a person on our team helps you, and your account is marked so only people answer you: from that message on, when we recognize it (section 8), what you write to support is not sent to that service, and the mark stays until you ask us to remove it. On iPhone and iPad, if you don’t want the app’s chat to use that service, say no or withdraw your permission: if you say no, or until you answer, nothing you write in that chat is sent to that service; your message goes to our team and a person replies. What you choose in the app about help applies inside the apps on iPhone and iPad and in Android versions without the line: on WhatsApp, by email, and in the website chat, help messages are processed with that service to answer you, even if you said no in the app. The cases you open in the apps with a form, outside the chat, such as a report or a complaint, are not sent to that service: replies already written and our team take care of them. If you open a case on our website with your account, that service may read it to tell what it is about. With that same service we review help conversations that have already ended, where we first cover names and contact details, to find problems that repeat and to answer better; of what is written inside the apps, only what has your permission or what you sent with that line in view. Another artificial intelligence provider acting on behalf of Divoox reviews help conversations that are waiting for a reply, may check the account details needed, and helps prepare the reply; of what is written inside the apps, only what has your permission or what you sent with that line in view. On iPhone and iPad you can give or withdraw the app permission at any time, in the app’s Settings; on Android, that is where you change the one for the photos of your documents. We store the text of your messages and of the replies, the time of each one, the channel, and, if a case is opened, its summary and status. If you report one of the assistant’s replies as wrong or inappropriate, we store that report together with the reply so our team can review it. All of it is deleted when you delete your account (see section 6).',
          'Voice notes and audio on WhatsApp: if you send us a voice note or an audio file, we process it automatically to turn it into text and understand your request. To do that, we send it to an outside artificial intelligence provider, which may process and store it in other countries and use it to improve its service, under its own terms. We do not keep the audio file: we keep the resulting text with your conversation. Do not send information you would not want to share, such as passwords or card numbers, in an audio message.',
          'Reports and blocks: if you report a message, a review, or a person, we store the reason, any note you add, and a copy of the reported content, so the Divoox team can review it (we respond within 24 hours) and act on it: hide it, warn, or suspend the account. If you block someone, we store that block so they can’t message you or be matched with you on an order again; in a package chat, neither of you can call the other through the app either; in Trucks, you also won’t see their truck or prices, nor they your loads. You can also report the note and photo on a truck’s listing. An automatic filter masks offensive words in chat and holds offensive reviews for review. You can unblock a person at any time in My account → Blocked people.',
          'Rides and package deliveries (where available, such as Divoox Moto, Car, person-to-person deliveries, and Cargo and moving): the pickup and drop-off addresses and points, any stops, the pickup PIN, the price, the payment method, and the times of the trip. For a package you send: what it is, its declared value, and the name and phone number of the person receiving it, who gets a delivery PIN and a tracking link by text message. For cargo and moving, also the vehicle you chose and how many helpers you requested. If you tap “Notify me when it arrives” on a service that isn’t in your area yet, we save that service and your approximate area (rounded to about 1 km), linked to your account, to let you know when it opens; it is deleted when you delete your account. If you save trusted contacts, we store their name and phone number so you can share a live link of your ride with them.',
          'Wait points (in the Divoox app, where available): for each ride we keep how long you waited for a driver to accept it and the points you earned, used, or got back, with the ride they belong to and what they’re worth. We use this to add those points to your account and to apply them to the Divoox service fee on your next rides; the rules are in the Terms of Service.',
          'Divoox One (in the Divoox app, where available): you can request a Moto or Car ride by typing or speaking. The microphone is used only when you tap it, and permission is requested the first time you use your voice. Your phone’s speech recognition turns your voice into text; Divoox does not receive or store the audio, only the text. What you type or dictate, your first name and, if you ask about your current ride, its status and your driver’s first name are processed by an external artificial intelligence provider acting on behalf of Divoox, which may process and store them in countries other than yours and use them to improve its service, under its own terms, and we review those terms before turning on a provider. Divoox looks up the places you name in your saved places and near your location, without going through that provider. Nothing is requested until you tap “Confirm ride.” We don’t store what you type or dictate: we store whether you used your voice, text, or a button and how each message ended, and the pickup and drop-off points of each ride we proposed to you. That is deleted when you delete your account.',
          'In-app call (in the Divoox and Divoox Driver apps, where available): during an active ride, the passenger and the driver can call each other over the internet, app to app, without seeing each other’s number. The microphone permission is requested the first time you tap “Call in the app” or “Answer,” never when you open the app, and the microphone is used only during the call. It is a separate permission from Divoox One’s. The audio travels in real time and encrypted, only between the two people on the ride, through the LiveKit calling service, which acts on behalf of Divoox. Divoox does not record or store the audio. We store that the call happened: who made it, when, and how it ended (answered, declined, or unanswered), without the audio or phone numbers, like the rest of the ride history. In Trucks, the person who books a truck and its driver can call each other the same way, from the time they accept the deal until the haul is paid, and we keep that same record with the haul; if one blocks the other, they can’t call each other. When you delete your account, that record is kept without your name.',
          'Call their number (in the Divoox and Divoox Driver apps, in the countries where it is available, currently Venezuela): during an active ride, the passenger sees the driver’s phone number and the driver sees the number of the person who requested the ride, so they can call each other on their phone line when the internet fails or open a WhatsApp chat with that number. The number is shown only to the other person on that ride and only while the ride is active; once the ride ends or is canceled, it is no longer shown in the app. Your phone makes the call through your carrier, not Divoox, and your carrier may charge for it under your plan. If you choose WhatsApp, the conversation and the call happen in WhatsApp and are governed by its own privacy policy. We store that “Call their number” or WhatsApp was tapped and when; we do not know what was said or whether the call was answered.',
          'Saved places, recent and popular destinations: we store the places you save (Home, Work, and any you add, with their name, icon, and spot on the map) and the destinations of your past rides, so we can offer them first. “Popular near you” destinations are a city-level summary: a place only shows up when ten or more different customers have requested it, with no house number and without saying who went there. Your saved places are deleted with your account.',
          'Invitations between people, teams, and Divoox gifts: we store your invite code, the code you used when you signed up, who invited you, and the gifts or coupons you receive and use, to credit rewards and prevent abuse (for example, someone inviting themselves). The person who invited you can see that you signed up and whether you completed your first rides or orders, not your addresses or what you ordered.',
          'Pickup and delivery photos: when a courier or driver picks up or delivers an order or a package, the app asks them to take a photo. We store the photo (without the data the phone embeds in the file) and, separately, the location where it was taken and its distance from the delivery address, as proof of delivery. The customer of that order, the courier or driver who took it, and the Divoox team (to resolve claims) can see it. These photos are kept while the accounts are open and are deleted when the customer or the courier deletes their account.',
          'Drivers and couriers, how you get paid: in the United States you enter your bank details on Stripe’s screen and Divoox doesn’t see them: we only store the reference to your Stripe account. In countries where customers and passengers pay you directly in cash or by mobile payment (for example, pago móvil in Venezuela), you enter your bank name, account holder name, the mobile payment phone number, and the account holder’s national ID or tax ID number (or the mobile number of your phone wallet, where one is used); we store them and show them to the customer or passenger of your trip so they can pay you, and we store the reference number you enter when you confirm a payment. Where the service runs on a prepaid balance, we store your balance, its movements (top-ups and the commission deducted from each trip), and the top-up codes you redeem.',
          'Driver documents (Divoox Moto and Car, where required): a photo of your driver’s license and of your criminal record certificate, with their expiration date. A person on the Divoox team reviews them; they’re stored privately and deleted when you delete your account. These photos also go through the automated review, as explained under “Identity verification” in this same section.',
          'Refrigerated trucks and refrigerated cargo (where Cargo is available): if you register a refrigerated truck in Divoox Driver, in addition to the vehicle documents you take or upload a photo of its cooling unit and a photo of its vehicle health permit for food transport. We use them only to confirm the truck can carry refrigerated cargo: Divoox offers refrigerated cargo trips only to refrigerated trucks with those two documents approved. A person on the Divoox team reviews them; they do not go through the automated review or the artificial intelligence service. They’re kept in private storage that only the Divoox team can see, and they’re deleted when you delete your account. If you order refrigerated cargo, we save with the trip the temperature and the type of goods you chose; the driver who accepts the trip sees them, before accepting and during the trip.',
          'Store catalog photos (Divoox Merchant and the business dashboard): if you tap “Read the photo” or “Photo of a price list”, the photo of the product, your price list, a sign, or an invoice is uploaded to your store’s photo storage and analyzed with an artificial intelligence service from an outside provider (which may process and store it in countries other than yours and use it to improve its service, under its own terms, and we review those terms before turning on a provider). We send it only when you tap that button and only to read the products’ name, brand, size, category, code, and price and fill in your catalog. On Android and on the web we don’t ask you for anything else: a line next to the button reminds you. In Divoox Merchant for iPhone, before the first photo is sent we ask for your permission: if you say no, the photo isn’t sent and you type the details yourself. If you gave your permission, you can remove it anytime: in Divoox Merchant, under “More”. What is read isn’t saved on its own: you review it and decide what to save. The photo of a product you save is shown to customers in your store; the others stay in your store’s private storage, together with its catalog. Don’t upload photos with personal information. You can ask us to delete them by writing to support.',
          'Menu photos (Divoox Merchant): if you tap “Take a photo of the menu” or choose a photo of your printed menu, it is analyzed the same way and under the same provider terms. We send it only when you choose it and only to read each dish’s name, description, section, and price. What is read isn’t saved on its own: you review it before publishing. The name, description, and section of the dishes you write in your menu may also be translated automatically into English by an outside provider’s service (which may process and store it in countries other than yours and use it to improve its service, under its own terms), so customers using the app in English can read them.',
          'Invitations: if a business (Divoox Flex) or a restaurant invites you to drive for its fleet, we store the name, phone number, and email it gave us to send you the invitation. They’re deleted with your account.',
          'Accessibility (couriers), optional information you provide: if you turn on the hearing accessibility option, we store it so customers are asked to text you instead of calling. It’s deleted with your account.',
          'Package deliveries for businesses (Divoox Flex): we store where and when each package was scanned or delivered, and by which driver, as proof for the business that sent it. That record can’t be changed and is kept for up to seven years, even if you delete your account; once you do, it no longer carries your name.',
          'Destination mode (couriers): if you use it, we store the destination address and point you chose (for example, your home) to offer you orders heading that way. It stays saved until you change it or delete your account.',
          'Helmet selfie and identity check selfies (drivers): in cities that require it, Divoox Motodrivers take a selfie with their helmet on before going online; it’s valid for 12 hours. We may also ask for a selfie at random to confirm it’s you driving. A person on our team may review them; we don’t create biometric templates. They’re stored privately and deleted when you delete your account.',
          'Location: only with your permission. See section 4.',
          'Card payments: processed by Stripe. We never receive or store your full card number or security code. Stripe only sends us a payment ID, the card brand, and its last four digits. Payouts to restaurants and drivers in the United States go through Stripe Connect, where bank details are entered on Stripe’s screen.',
          'Technical information: your device token and its language, to send you notifications in your language (if you allow them); the app you use and its version, your phone’s make and model (to find and fix connection and performance problems), whether you sign in from Android, iPhone or a browser, and the time of each sign-in. We use your IP address to protect your account and prevent abuse, and to estimate the approximate country and city you sign up and sign in from, which we store with each sign-in. In Divoox Driver for Android we also store, linked to your account, your Android version, whether you granted location access “all the time,” whether your phone keeps the app under battery optimization or is in power saving mode and, if your location stopped arriving for a while, how long the gap lasted and how it resumed, how many gaps that phone has had and the date of the latest one. We use this only to make the app work, find problems and help you. We don’t share it or use it for advertising, and it is deleted when you delete your account.',
          'In Divoox Driver for Android we also store, linked to your account, a log of interruptions: a record of when the app stopped sending your location and why. It does not include your location. It contains:',
          'Your phone and app: brand, model, Android version, app version and which tracking method it was using.',
          'Your sessions: what time you went online and offline, your last activity, how the session ended and how many interruptions it had.',
          'Each interruption: when it started and ended, how long it lasted, why it happened, how it resumed and whether you had a trip in progress.',
          'Counts: how many times the phone read the location (just the number), how many updates arrived, how many failed and why, and the time of the last reading.',
          'How the phone was before and after: screen, idle state, network type, battery level, whether it was charging, power saving, whether the app was exempt from battery optimization or had its battery use restricted (also when you went online and offline), background location permission, how often you use the app according to the phone, whether the floating button was visible and whether you granted that permission, and whether the app’s service was still running and had priority.',
          'If the system closed the app: the time, the reason as a fixed code, the exit code and how active the app was at that moment.',
          'We use it only to find and fix problems and to help you. We don’t share it or use it for advertising. It is deleted after 90 days, and also when you delete your account.',
          'Changing your phone number: if you change the phone number on your account with the “Change number” option, we store the previous number, the new number, the date and time of the change and the IP address you made it from. We use it to protect your account: so nobody can take it over by changing the number, to limit those changes to three per day, and to help you recover it if the change wasn’t yours. We notify you of that change by email. Only our team can look it up; we don’t share it or use it for advertising. We keep it for as long as your account exists, and it is deleted when you delete your account. While your number isn’t confirmed, you can also correct it on the code screen or in “My details”; the new number replaces the previous one on your account.',
          'Sign-up progress: we record which sign-up steps you completed and when, to help you finish and to improve the process. Before you create an account we only count how many people reach each sign-up screen, without identifying anyone.',
          'Ambulance (where available): if you own an ambulance and register it in Divoox Driver, we store its license plate, photos, health permit, insurance, the zone where it works, and your contact phone number. A person on our team reviews them and they are kept in private storage. Customers in your zone see your contact phone number in the ambulance list so they can call you. If you are a customer and request an ambulance in the app, we store your phone number, your location at that moment, and any note you write, with the time of the request. All of it is deleted when you delete your account.',
          'Waitlist: if you sign up on divoox.com, your name, email, city, and, if you share it, your phone number.',
          'Zone Manager application (optional): if you fill out the form, in the app or on the website, we keep your name, phone number or email, country and city, your experience, whether you know drivers or taxi or motorcycle groups, the time you can put in, whether you would invest in local advertising and in what range, why you are interested and when to call you; on the website form, also your ID number, whether you have a shop or office and its address, what you do for a living, how you would bring in customers and drivers, and your social media. The Divoox team uses it to review your application and contact you. It is deleted when you delete your account or if you ask us to.',
          'A minor’s information in a regular ride: Divoox no longer offers rides for a minor traveling alone, and new regular rides for a minor can’t be created. If you set up a regular ride for a minor before, it stays active until you pause or delete it. For that ride we store the minor’s name and a 4-digit PIN, along with what any regular ride has: the name you gave it, the pickup and drop-off addresses and points, the days and times, the payment method and, if you chose one, your trusted driver. The adult who owns the account gave us this information, not the minor. We use it to book and provide those rides, offer them only to drivers who accept minors, check the PIN at pickup, and notify you of each step. The trusted driver you chose sees the minor’s name, the addresses, and the schedule while assigned to that regular ride. For other drivers, the request says a minor is riding, without their name; the driver who accepts the ride sees it. The Divoox team can see the name and ride details for support and safety. You see the PIN in your account. If the driver types a code that doesn’t match, we send you a notification with the PIN, and the Divoox team can see it in your account’s notification history. We don’t show it to the driver, who types it when the minor says it.',
        ],
      },
      {
        titulo: '3. How we use your data',
        parrafos: [
          'To take, prepare, deliver, and charge for your orders, rides, and package deliveries; pay restaurants, couriers, and drivers; keep passengers, recipients, and drivers safe (live trip sharing, PINs, and delivery photos); support you; send order status notifications and account emails (email confirmation, password reset, receipts); provide loyalty benefits (punch card, birthday gift, levels); prevent fraud and abuse; and comply with the law, including tax obligations.',
          'Measuring our ads: we use the Meta Pixel on divoox.com and the Meta SDK in the Divoox and Divoox Driver apps for Android. With them, Meta (Facebook and Instagram) tells us how many people saw one of our ads and then visited the website, downloaded the app, created an account, or took their first trip. For this, Meta receives from your browser or phone the page you visited and what you did on it (for example, tapping the Google Play button or creating your account), your IP address, your browser or phone type, your Android advertising ID and, if you create your account on the website, your email, phone number, and name turned into an encrypted code (hash) that cannot be read. Meta handles them under its own data policy. The iPhone app and the restaurant app do not use the Meta SDK.',
          `How to opt out: on divoox.com we honor your browser’s Global Privacy Control (GPC) signal; with it, the website does not load the Meta Pixel or send it that data. On Android you can reset or turn off your advertising ID in Settings → Privacy → Ads. You can also email us at ${CONTACTO}.`,
          'We don’t sell or rent your personal data. If we ever want to use your data for something not described in this policy, we’ll ask for your permission first.',
        ],
      },
      {
        titulo: '4. Location',
        parrafos: [
          'Customer app: with your permission, we use your location while you use the app to show nearby restaurants and set your delivery spot. If you don’t allow it, you can type your address and the app works the same. Your order’s delivery spot is shared with the assigned courier, only while they are delivering it. For a ride, we use your pickup and drop-off points; while the ride is in progress, your driver sees your pickup point and you see their position on the map. If you share your ride, your trusted contacts can follow it with the link until it ends. If your ride includes a Divoox gift or you pay for it, in full or in part, with Divoox Balance, while the ride is in progress and the app is open, the app sends us your location once a minute to confirm you are riding with your driver and to prevent fraud with gifts and with the balance. We do not store that point: we only record whether you were near or far from the driver. It only happens if you have already allowed location access; if you have not, the ride works the same.',
          'Driver app: location is required to receive and complete deliveries and rides. It’s shared only while you’re online or on an active delivery or ride, to offer you nearby requests and let the customer or passenger follow you on a map. During that time the app keeps sending your location even with the screen off or the app in the background (Android shows an ongoing notification); once you go offline with no job in progress, it stops. We keep only your latest position, not your route, and it’s cleared when you go offline or delete your account. We also record where each pickup or delivery photo was taken (see section 2).',
          'Home city and “Heading home” (drivers): we store your home city, which is the city where you live and work. It is filled in automatically the first time you go online in your city, and our team can correct it if you ask us (we record who changed it and why). It is used for one thing only: when you finish a long trip outside your city and tap “Heading home,” the app only offers you trips that head toward your home city and gives you priority on them. While heading home is on, we use your current location to tell whether a trip brings you closer to home; we do not store your route. We store whether heading home is on, when you turned it on and off, and how many times you used it each day (there is a daily limit). Your home city does not change your work city or your driver code, and no one outside our team sees it. All of this is deleted when you delete your account.',
          'Driver teams with a leader, the Zone Manager (drivers): if you sign up in a city with a Zone Manager (or join a team), its leader sees your name, your phone number (to text or call you), whether you are online and when your app was last online, how many trips you have done and which sign-up steps you still have left (for example, confirming your phone or our review of your identity), to help you get started. The leader also sees your vehicle type, make, model and license plate, and whether you are on a trip. If you allow it in Divoox Driver, while you are online and not on a trip the leader also sees your position on a map of your city. You can turn this off at any time under “My team”. The leader never sees your documents, your photos, your email or your balance, and only sees people on their own team, except as described under “Zone activity”. The only exceptions are the information you give them for a mobile payment withdrawal or a balance top-up, described in the next paragraphs. And in an emergency, whoever handles panic alerts in the city also sees what “Emergencies” describes.',
          'Mobile payment withdrawals with your Zone Manager (drivers, in countries where withdrawals don’t go to your bank through Stripe): if you ask to withdraw your earnings to your mobile payment account, the Zone Manager for your zone sees your name, the bank, the account holder’s ID number, and the phone number of that mobile payment account, the amount, and when you asked, so they can send you the transfer. The Zone Manager is an independent business owner who works with Divoox, not a Divoox employee. After sending the transfer, they upload a screenshot of the payment receipt, which you see in Divoox Driver and our team sees. We keep your mobile payment details for your next withdrawal and for your wallet history. When you delete your account, the bank, ID number, and phone number of your withdrawals and the receipt screenshots are deleted; for each withdrawal only the amount and the date remain, without those details, for accounting obligations and for no more than seven years.',
          'Balance top-ups by mobile payment (drivers, in countries with mobile payment): to buy balance for trips, you send a mobile payment to the account Divoox Driver shows you (that of the person who handles top-ups in your city) and enter the amount, the reference number, the bank you paid from, and a screenshot or photo of your payment receipt. The app can read the receipt to fill in the reference and the amount for you; that reading happens on your phone and the image is not sent anywhere for it. We store your request and the receipt image privately. To confirm the payment, they are seen, with your name, by the person who handles top-ups in your city (your Zone Manager or the manager our team assigns), the Operations Managers who help them, and our team; if no one confirms it within an hour (between 7 a.m. and 10 p.m., your city’s time), we alert our team, which can review and confirm it. While you fill in the form, Divoox Driver keeps the amount, currency, bank, and reference on your phone, in its secure storage and without the image. That draft is good for 30 minutes: it is erased when it expires (or, if the app is closed, the next time you open it), when you send, discard, sign out, or switch accounts. While a top-up is waiting for an answer you cannot delete your account: if you already paid, that balance is yours. When you delete your account, the receipt images and the bank of your top-ups are deleted, including receipts you uploaded but never sent; for each top-up only the accounting data (the amount, currency, rate, date, and reference number) and whether it was approved remain, without your name, as part of the accounting records described under “What we keep without your name”.',
          'Operations Managers: a Zone Manager can appoint people to help run the zone. They are not Divoox employees. For that zone they use the Zone Manager’s tools and see the same driver and business data described here, including your mobile payment withdrawal details (name, bank, ID or tax ID number and phone), your balance top-ups with their receipts, and, if they handle panic alerts, the data described in “Emergencies”.',
          'Zone activity: the Zone Manager and their Operations Managers also see, for every driver in their zone, including drivers who are not on their team: your name, your driver code, whether your account appears stuck and why, and, for the last 72 hours, when and why you went online or were disconnected, where the change came from, your phone type and your app version.',
          'Ambulance (customers, where available): if you request a private ambulance in the app, we send your location at that moment, along with your phone number, to the owner of that ambulance so they can call you and reach you; our team can also see it. It is only sent when you tap the button to request it. Divoox does not dispatch ambulances: in a serious emergency, also call 911.',
          'Fleet Partner and its fleet (drivers): if you sign up with a Fleet Partner’s code, or our team adds you to its fleet, that Fleet Partner (an independent business or person that works with Divoox, not a Divoox employee) sees in its “My fleet” panel your name, since when you have been in its fleet, your vehicle type, whether you are online, whether your account is already approved or under review and, for the current week, how many trips you have done, what you generated, the commission you owe and whether you are up to date or paused. It never sees your documents, your photos, your email, your phone number, your location or your balance. In Divoox Driver, under Account, you see your Fleet Partner’s name (“Your fleet”). Passengers do not see your Fleet Partner. Your Fleet Partner receives a share of the commission Divoox charges on its fleet’s trips. If you delete your account, you leave its fleet right away and it stops seeing your data; all that remains, by internal number and without your name, is the history of sign-ups and weekly charges (see section 6). If you are a Fleet Partner and delete your account, your fleet is left without an account: its code and its drivers stay.',
          'If you are a Zone Manager, the drivers on your team (or in your zone) see the details you save under “Details for my team”: your name, phone, WhatsApp and group link, your sales point with its address and hours, and your mobile payment details, including your national ID or tax ID.',
          'Businesses on a Zone Manager’s team: if your business is in a Zone Manager’s city (or our team adds it to their team at your request, or you buy balance from them), that Zone Manager sees your business name, your phone number and whether it is verified (to text or call you), whether your business is approved, how many products you have uploaded, your prepaid balance with Divoox, whether you have received your first order, and which steps you still have left. They never see your documents, your photos, your email, your bank details, your customers or the details of your orders, and only see businesses on their own team. The exception is an emergency during a ride or delivery (see “Emergencies”).',
          'Customers in a city with an official Zone Manager: if you join Divoox in a city that has a Zone Manager, that Zone Manager sees your name, the date you joined, whether you have confirmed your phone number and whether you have taken your first trip or order, to help you get started. They never see your phone number, email, addresses, payments, balance or the details of your trips or orders. The exception is an emergency during your ride, whether you or your driver tap the emergency button (see “Emergencies”).',
          'Emergencies (passengers, drivers and couriers): if you tap the emergency button, our team and the person in charge of your zone receive an alert and a text message with your name, your phone number, and where you are, so they can help you. In addition, the people who handle panic alerts in your city (the Zone Manager and their Operations Managers who have that assignment; they are not Divoox employees) can see the case in their panel and, if they turn their alerts on, receive a notice by WhatsApp, text message and email. In cases from a ride or a delivery they see the name, email and phone number of whoever tapped the button; the name and phone number of the passenger and the driver; where the emergency happened and the driver’s location; the pickup and drop-off addresses; your answer to “Are you OK?”; and the recent messages of your conversation with support, where they can also write to you. They use this information only to handle the emergency. Nobody else receives it.',
          'You can turn off location access at any time in your phone’s settings.',
        ],
      },
      {
        titulo: '5. Who we share your data with',
        parrafos: [
          'The restaurant and courier for each order, and the driver for each ride or package, only what they need: your name, what you ordered or what you’re sending, the pickup and drop-off addresses, and delivery notes. The customer or passenger of a trip sees the driver’s name, vehicle, plate, and position and, in countries where they pay the driver directly, the driver’s mobile payment details. The person receiving a package gets a tracking link and a delivery PIN by text message. If you book a ride for someone else, the driver sees the name and phone number you enter for them, to pick them up. For a Divoox Flex package, the driver also sees, while running the route, the recipient’s phone number that the sending business gave us, to make the delivery.',
          'Ambulance (where available): if you request a private ambulance in the app, we send your phone number and your location to the owner of that ambulance, who is an independent provider and not Divoox, so they can call you. Our team can also see it. Divoox does not charge for it or set the price. It is deleted with your account.',
          'If you own an ambulance: customers in your zone see your contact phone number in the ambulance list, and our team sees what you registered in Divoox Driver (license plate, photos, health permit, insurance, and phone number). No customer sees your photos or papers.',
          'Your Fleet Partner, if you are in its fleet: only what “Fleet Partner and its fleet” says in section 4.',
          'In an emergency, with those who handle it: our team, the person in charge of your zone and the Managers who handle panic alerts in your city, as described under “Emergencies” in section 4.',
          'Service providers that help us operate, and only for that purpose: Stripe (payments and payouts to restaurants and drivers), YaDominios Cloud (servers, database, and email), Twilio (text messages, WhatsApp, and calls), LiveKit (the audio of the in-app call between the passenger and the driver, between the person receiving a Divoox Flex package and their driver, and between the person who books a truck and its driver, without recording it), Meta (WhatsApp Business Platform, to send you your verification code on WhatsApp, updates about your orders, rides, deliveries, and balance and, if you are a driver, the notice of what is missing to activate your account, high-demand alerts, and your bonuses; the Meta Pixel and SDK, used to measure our ads, are not a service provider: see section 3), SMS Masivo Venezuela and LabsMobile (text messages to phones in Venezuela), Expo, Apple, and Google (push notifications), Apple and Google map services (to suggest addresses, what you type in address fields is sent to Google), and artificial intelligence providers acting on behalf of Divoox (they review help conversations, including those waiting for a reply, to improve our support; they help prepare support replies in the website chat, on WhatsApp, by email, and in Divoox Driver for Android and, only if you gave your permission, in the apps’ chat on iPhone and iPad, for which they receive the text of your messages and any screenshot you attach in the chat or to an email and the account details explained in section 2: your name, your country and city, whether you are a customer or a driver, the status of your account and your vehicle, your balance, your starter gift, your team, and the issues you reported; if you are a driver or courier, they analyze your verification photos, that is, your ID, your license, your insurance, and your face, unless you chose review by a person only; and, if you have a store, they read the product and price list photos when you tap “Read the photo”. They do not receive your payment details). We require them to protect your data at least as well as this policy does and not to use it for their own purposes, with one exception you should know: the artificial intelligence provider that helps prepare the replies and reads the photos may process and store in countries other than yours, with different data protection laws, what it receives (messages, screenshots, verification and catalog photos and the account details explained in section 2) and use it to improve its service, under its own terms, and we review those terms before turning on a provider.',
          'Authorities, when required by law, a court order, or to protect someone’s safety.',
          'If the company is sold or merged, your data would pass to the new owner under this same policy, and we would notify you first.',
        ],
      },
      {
        id: 'how-long',
        titulo: '6. How long we keep your data',
        parrafos: [
          'While your account is open, we keep your account and order data to provide the service.',
          'When you delete your account, we immediately delete your name, email, phone, birthday, password, sessions, device tokens, your saved addresses and the photos of your door, your identity verification photos and details, your vehicle, license, and insurance, the addresses, notes, and location of your orders, the apartment, landmark, and allergy requests of your orders, your name in group orders, the text of your ratings (for orders and rides), the recipient name, phone, and message of your gift orders, the addresses in your ride quotes, the text and photos of your chat messages, the notes on your reports and the copy of what you wrote in other people’s reports, the pickup, drop-off, and stops of your rides, the trip links you shared and your trusted contacts, what you sent and the name and phone number of the recipient of your packages, the pickup and delivery photos of your orders and packages and the location where they were taken, your blocks, your invite codes, and your waitlist entry. If you’re a driver or courier, also the payout details you entered (bank, account holder, and mobile payment ID) and their history, the mobile payment details of your withdrawals and their receipt screenshots, the receipt images and the bank of your balance top-ups, the photos of your driver’s license and criminal record certificate, your destination mode and your heading-home setting with your home city (and its daily uses), your live position on Divoox Flex routes, your accessibility option, the business and restaurant invitations that name you, what you wrote when rating customers and passengers, and your helmet and identity check selfies. If you’re a restaurant, your public replies to reviews and the owner’s and manager’s contact details.',
          'What we keep without your name: the amount, date, and restaurant or service of each order, ride, or package delivery, the reference numbers of cash and mobile payments, and your prepaid balance and Divoox Balance movements, for seven years, as required by tax and accounting laws and to resolve payment disputes or fraud. Those records no longer identify you.',
          'Your Divoox Balance: if you delete your account with a balance, we first tell you the amount and you lose it; the balance is closed at zero and that entry is kept without your name. If part of that balance was money you topped up, our team refunds it to you: write to us before deleting your account.',
          'Emergency alerts and incident reports made during a ride or a delivery (with their location) are kept for up to seven years, to protect the people involved and to respond to authorities.',
          'For package deliveries for businesses (Divoox Flex), where and when each package was scanned or delivered is kept for up to seven years, even if you delete your account, as proof for the business that sent it; it no longer carries your name.',
          'Support conversations: the support chat in the app and on the web (with our virtual assistant and with the team) is deleted in full when you delete your account. When you report an issue through that chat, we store what you tell us and, without asking you, the app version, your phone model and system, your language, your city, your recent order or trip, and the technical errors the app recorded, so we can fix it. If you send a screenshot, our team sees it and the virtual assistant reads it to understand the problem (in the iPhone app’s own chat, only if you gave your permission); it is stored privately, deleted after 90 days and also when you delete your account. Before sending it, cover any password or card number. When you delete your account your report is deleted; only a short description of the issue remains, without your name, so we can fix it. We only keep, without your name or contact details, the text of cases that involve money or a claim (a charge, a refund, an incident), for as long as the law requires and for no more than seven years.',
          'Backups: we keep daily backups for 30 days. Deleted data disappears from them as they expire, at most 30 days later.',
          'From Stripe we only keep the reference to your Stripe account (never your card or bank numbers), along with the payment records the law requires. Stripe keeps your payment data under its own policy and financial regulations.',
          'A minor’s information in your regular rides: we keep it while your account is open, even if you delete the regular ride. When you delete your account, we immediately delete the minor’s name from your regular rides and past rides, along with the PIN, addresses, and name of your regular rides. Notifications with the minor’s name are deleted after 30 days; yours are also deleted when you delete your account. Codes used or typed on past rides stay in the ride record, with no set deletion date and without the minor’s name or yours.',
        ],
      },
      {
        id: 'delete',
        titulo: '7. How to delete your account or withdraw consent',
        parrafos: [
          'In the app: three-dot menu → “Delete my account”. On the web: divoox.com/panel/settings → three dots next to the title → “Delete my account”.',
          `Without the app: email ${CONTACTO} from your account’s email address and we’ll delete it within 30 days. No need to reinstall anything. Full details at ${SITIO}/delete-account.`,
          'To withdraw consent without deleting your account: turn off location or notification access in your phone’s settings, remove your birthday in Settings, or email us to stop using any piece of data. To keep us from using your data with artificial intelligence in support, tell support in your own words: we open a case with its number, a person helps you, and your account is marked so only people answer you (section 2).',
        ],
      },
      {
        titulo: '8. Your rights',
        parrafos: [
          `You can ask us for a copy of your data, or to correct, delete, or limit its use, by emailing ${CONTACTO}. To protect your account, we’ll verify the request comes from your account’s email. We respond within 45 days. Limiting the use of your data with artificial intelligence in support works the same way, in any message to support, and applies from that message when we recognize it in what you wrote; if you say it in a voice note, it applies once we turn it into text and recognize it there, when that audio has already been sent to the provider that turns it into text; if it arrives in another form we do not recognize, it applies once our team reviews it and marks it. We won’t treat you differently for exercising your rights.`,
          'Residents of California and other states with privacy laws (such as Virginia, Colorado, Connecticut, Utah, and Texas) also have the rights those laws provide, including to know what data we hold and why, to request deletion and correction, and not to be discriminated against for asking. We don’t sell personal data. We do share website and Android app usage data with Meta to measure our ads (section 3), which some of those laws call “sharing” for advertising: you can opt out with your browser’s GPC signal, with your Android advertising ID settings, or by emailing us, without needing an account. You or an authorized agent may submit a request.',
          'If you live outside the United States, your data is processed on servers located in several countries with the same protections described here.',
        ],
      },
      {
        titulo: '9. Security',
        parrafos: [
          'All communication is encrypted (HTTPS). Passwords are stored as a one-way hash: we can’t read them. We limit sign-in attempts to stop password guessing, and only staff who need it for their job can access data. No system is perfect: if a security incident affects you, we’ll notify you as the law requires.',
        ],
      },
      {
        titulo: '10. Children',
        parrafos: [
          `You must be at least 18 to create an account. Divoox is not directed to children: we don’t knowingly ask them for information directly, and we no longer offer rides for a minor traveling alone. For regular rides for a minor created before, an adult gave us the name of the minor, who may be any age, including under 13, as explained in section 2. That adult can view, correct, or ask us to delete that information by emailing ${CONTACTO}. If you believe a child gave us their data, email us and we’ll delete it.`,
        ],
      },
      {
        titulo: '11. Cookies and browser storage',
        parrafos: [
          'We use a cookie needed to keep you signed in. To measure our ads (section 3), the website also stores a first-party cookie, “divoox_origen”, with the ad or link you came from (it lasts 30 days and only we use it), and the Meta Pixel cookies (“_fbp” and “_fbc”). If your browser sends the GPC signal, the website does not use the Meta Pixel. Your browser also saves what you’re typing in a form so you don’t lose it if it closes; it’s cleared when you submit or sign out.',
        ],
      },
      {
        id: 'sms',
        titulo: '12. Text messages (SMS)',
        parrafos: [
          'How you opt in: when you create an account in the apps or on divoox.com, and in your account settings, there is a separate checkbox for text messages. It is unchecked by default and separate from accepting these documents. We only send account text messages if you check it yourself, and we store the date, the version of the consent text and whether you used the app or the website. Consent is not a condition of purchase. Details and a screenshot of the checkbox at divoox.com/sms-consent.',
          'When you sign up, we send a 6-digit code to confirm your phone number. It is required to create a new account where it is available. We send it on WhatsApp, from Divoox’s official account, or by text message; if it doesn’t arrive on WhatsApp, we text it to you. This message does not depend on the text-message checkbox: it is part of creating your account, it is sent only at that moment, and it contains no marketing.',
          'If you are a Divoox Driver driver and confirmed your phone with the WhatsApp code, we may also send you a short WhatsApp notice with the step still missing to activate your account: at most one every 24 hours and three for the same step, with no marketing, and they stop once you complete it or if you change your number. To stop them, reply “STOP” or “BAJA” to that WhatsApp message, tap “Stop the reminders” in any of our sign-up emails or write to us. We keep a record of what we sent you, when, and whether it was delivered.',
          'If you confirmed your phone with the WhatsApp code, we send you WhatsApp updates at the important moments of what you ordered: your driver is on the way, has arrived and your trip total; your package was picked up (with the photo the driver took), is on its way to you or was delivered; the store accepted your order, it is on the way (with the photo the courier took at pickup), was delivered or was canceled; and when balance is added to your account. If you are a driver, we also let you know when your area has high demand (at most once a day and only during set hours, and you can turn it off in your Divoox Driver profile) and when you reach a goal with a bonus. These are service updates, with no marketing, sent once for each moment. If someone sends you a package and you have a Divoox account with that number, we let you know it is on its way to you and send you the delivery number separately. We keep a record of what we sent you, when, and whether it was delivered or read. To stop them, reply “STOP” or “BAJA” to any of those WhatsApp messages.',
          'If you write to us on WhatsApp, your message goes into your support conversation, linked to your account if you write from the phone you confirmed on it, and our support team replies on the same WhatsApp within 24 hours of your last message. What you write is processed with the artificial intelligence service described in section 2 to answer you, without asking you for a separate permission, even if you said no in an app. If you prefer to be helped by a person, write “I want to talk to a person.” If you send a photo, a video, or a document, we note that you sent it and do not send it to that service; an authorized person on our team can open it to help you. We turn voice notes and audio messages into text as section 2 explains; an authorized person can also open them. The exception is the photos for your driver sign-up that we ask you for in that chat, such as your ID or your vehicle: we keep them with your account’s documents, and they go through the same review as if you had uploaded them in the app (section 2). We keep the text of your messages and the replies, and they are deleted when you delete your account.',
          'What we send: only account and order messages, such as verification codes, order status (confirmed, on the way, arriving, delivered) and delivery updates. A verification code you request in the app is sent once, at that moment, because you asked for it. If you are the recipient of a gift or a package, or the contact someone shares a ride with, you get a single message with the tracking link because the sender gave us your number for that purpose. We do not send marketing by text message.',
          `Frequency and rates: message frequency varies with your activity and orders. Message and data rates may apply. Reply STOP to opt out, START to opt back in and HELP for help; you can also uncheck the box in your account or email ${CONTACTO}.`,
          'We do not sell your mobile number. We do not share your mobile number or SMS consent with third parties or affiliates for their marketing purposes. It is used only by the provider that delivers the message on our behalf (Twilio, Meta for WhatsApp, SMS Masivo Venezuela, or LabsMobile).',
        ],
      },
      {
        titulo: '13. Changes to this policy',
        parrafos: [
          'If we change it, we’ll post the new version here with its date. If the change is significant, we’ll notify you by email or in the app before it takes effect.',
        ],
      },
    ],
  },
};

// ─────────────────────────── Términos (clientes) ───────────────────────────

export const TERMINOS: Record<Idioma, DocumentoLegal> = {
  es: {
    titulo: 'Términos de uso',
    actualizado: FECHA_TERMINOS.es,
    intro: `Estos términos son un acuerdo entre tú y ${EMPRESA} para usar Divoox. Al crear una cuenta o hacer un pedido los aceptas. Los restaurantes y los repartidores tienen además sus propios términos.`,
    secciones: [
      {
        titulo: '1. Qué es Divoox',
        parrafos: [
          'Divoox es una plataforma que conecta a clientes con restaurantes locales y con repartidores independientes. Los restaurantes preparan la comida y son responsables de ella, de sus ingredientes y de la información de alérgenos. Los repartidores la llevan a tu puerta. Divoox no cocina ni vende comida por su cuenta.',
          'La lista de ciudades y pueblos donde eliges dónde vives viene de GeoNames (geonames.org), con licencia Creative Commons Atribución 4.0 (CC BY 4.0).',
        ],
      },
      {
        titulo: '2. Tu cuenta',
        parrafos: [
          'Para usar Divoox debes tener al menos 18 años, dar datos verdaderos y cuidar tu contraseña. Eres responsable de lo que se haga con tu cuenta. Puedes borrarla cuando quieras desde la app o en divoox.com/delete-account.',
          'Tu cuenta es personal y una sola: con ella puedes pedir, conducir o repartir y ser dueño de restaurantes. Cada papel se activa aparte y tiene sus propios términos (los de conductores y los de restaurantes se suman a estos). Nadie puede pedir un viaje o un pedido y tomarlo él mismo, ni calificarse a sí mismo. Si te suspendemos como conductor por papeles vencidos, puedes seguir pidiendo; si es por fraude o por seguridad, la suspensión es de toda la cuenta.',
        ],
      },
      {
        titulo: '3. Precios, cargos y pagos',
        parrafos: [
          'Los precios de la comida los pone cada restaurante. Antes de pagar ves el desglose completo: comida, envío, tarifa de servicio, cargo por pedido pequeño cuando aplica, propina y total. No hay cargos escondidos.',
          'La propina es para el repartidor, el 100 %. Puedes elegir el porcentaje o escribir otra cantidad, incluso cero.',
          'El pago se hace dentro de la app con tarjeta u otros métodos que ofrece Stripe. Si lo autorizas, Stripe guarda tu tarjeta para tus próximas compras; puedes quitarla cuando quieras. El cobro se hace al confirmar el pedido.',
        ],
      },
      {
        titulo: '4. Cancelaciones y reembolsos',
        parrafos: [
          'Puedes cancelar sin costo mientras el restaurante no haya aceptado el pedido. Después de aceptado, la comida ya se está preparando y puede que no haya reembolso.',
          'Viajes: puedes cancelar sin costo hasta que un conductor acepte el viaje. Después de aceptado, si cancelas, la app te muestra el monto y el motivo antes de que confirmes: se calcula con la distancia que el conductor ya había recorrido para ir a buscarte, y ese monto se le paga al conductor. Si no tienes saldo, queda como deuda a tu nombre y se suma a tu próximo viaje. Si cancelas varias veces, te pedimos que pongas esa deuda al día antes de seguir pidiendo.',
          `Si tu pedido no llega, llega incompleto o equivocado, escríbenos dentro de las 48 horas a ${CONTACTO} con el número de pedido. Lo revisamos y, si corresponde, te devolvemos el dinero de lo que falló al mismo método de pago. El banco puede tardar de 5 a 10 días hábiles en mostrarlo.`,
          'Si el restaurante cancela el pedido, te devolvemos todo.',
        ],
      },
      {
        titulo: '5. Regalos, sellos y niveles',
        parrafos: [
          'Los regalos de cumpleaños, la tarjeta de sellos, los regalos de bienvenida de vuelta y los niveles son beneficios gratuitos que ofrecen los restaurantes y Divoox. No tienen valor en efectivo, no se pueden vender ni transferir, y pueden cambiar o terminar. Si detectamos abuso (por ejemplo, varias cuentas de la misma persona), podemos anularlos.',
        ],
      },
      {
        titulo: '6. Calificaciones y comentarios',
        parrafos: [
          'Puedes calificar al restaurante y al repartidor. Tus comentarios deben ser honestos y respetuosos. Nos das permiso para mostrarlos dentro de Divoox. Podemos quitar los que tengan insultos, datos personales de otros, contenido ilegal o falso. Cada reseña y cada mensaje del chat tiene un botón «Reportar» dentro de la app, y puedes bloquear a una persona desde el chat; el equipo revisa cada reporte en menos de 24 horas. También puedes escribirnos.',
          'Chat y fotos: el chat con tu repartidor o conductor existe solo mientras el pedido o el viaje está en curso y es solo para coordinar la entrega. Está prohibido mandar insultos, acoso, amenazas, contenido sexual o datos personales de otros. Quien lo haga puede perder su cuenta.',
        ],
      },
      {
        titulo: '7. Uso correcto',
        parrafos: [
          'No puedes usar Divoox para fraude, para pedir con tarjetas ajenas, para acosar o amenazar a repartidores o restaurantes, para pedir cosas ilegales, ni para intentar entrar a sistemas o cuentas ajenas. Podemos suspender o cerrar las cuentas que lo hagan.',
        ],
      },
      {
        titulo: '8. Disponibilidad y limitación de responsabilidad',
        parrafos: [
          'Trabajamos para que Divoox funcione siempre, pero puede haber fallas, demoras o zonas sin servicio. Los tiempos de entrega son estimados.',
          'En la medida que lo permita la ley, Divoox no responde por daños indirectos, y nuestra responsabilidad total por un reclamo se limita a lo que pagaste por el pedido relacionado. Nada de esto limita los derechos que la ley te da como consumidor.',
        ],
      },
      {
        titulo: '9. Cambios y fin del servicio',
        parrafos: [
          'Podemos cambiar estos términos. Publicaremos la nueva versión aquí con su fecha y, si el cambio es importante, te avisaremos antes. Si sigues usando Divoox después, aceptas los nuevos términos.',
        ],
      },
      {
        titulo: '10. Ley aplicable y contacto',
        parrafos: [
          `Estos términos se rigen por las leyes del estado de Florida, Estados Unidos. Antes de cualquier reclamo formal, escríbenos a ${CONTACTO}: casi todo se resuelve hablando. Si no, los tribunales del condado de Miami-Dade, Florida, son los competentes.`,
        ],
      },
      {
        id: 'sms',
        titulo: '11. Mensajes de texto (SMS)',
        parrafos: [
          'Divoox (Windoce, LLC) te envía mensajes de texto de tu cuenta y tus pedidos solo si marcas la casilla de mensajes de texto al crear tu cuenta o en la configuración de tu cuenta. La casilla viene sin marcar, va aparte de la aceptación de estos términos y marcarla no es una condición para comprar.',
          'Los mensajes son de tu cuenta y tus pedidos: códigos de verificación, estado del pedido y avisos de la entrega. No enviamos publicidad por mensaje de texto. La cantidad varía según tu actividad. Pueden aplicar tarifas de mensajes y datos.',
          `Responde STOP para dejar de recibirlos, START para volver a recibirlos y HELP para pedir ayuda, o escríbenos a ${CONTACTO}. Los operadores no son responsables de mensajes demorados o no entregados. No vendemos ni compartimos tu número de celular ni tu consentimiento para SMS con terceros para su publicidad. Más detalles en divoox.com/sms-consent y en la Política de privacidad.`,
        ],
      },
      {
        id: 'puntos-espera',
        titulo: '12. Puntos por esperar',
        parrafos: [
          'Puntos por esperar es una promoción gratuita de Divoox, sin sorteo ni azar, para los viajes de personas (Moto, Carro y sus categorías) que pides para ahora. Está disponible en las ciudades donde, mientras buscas conductor, la app muestra la tarjeta verde «¡Estás ganando por esperar!»: hoy, los viajes que se cobran en dólares (USD) y llevan la línea «Servicio Divoox». No aplica a los envíos ni a los viajes programados.',
          'Cuenta el tiempo desde que pides el viaje hasta que un conductor lo acepta, medido por Divoox y no por tu teléfono. Los primeros minutos no suman; después ganas puntos por cada minuto completo, hasta un tope por viaje. La regla de fábrica es: los primeros 2 minutos no suman, después 1 punto por cada minuto completo, hasta 10 puntos por viaje, y 10 puntos valen 1 dólar (USD). Cada ciudad puede tener su propia regla: la de tu viaje la ves en la tarjeta verde mientras esperas, y es la que tenía la promoción cuando pediste ese viaje.',
          'Los puntos se suman a tu cuenta cuando el viaje termina. Si el viaje se cancela o no se consigue conductor, esa espera no suma puntos.',
          'Los puntos solo pagan el «Servicio Divoox» de tus siguientes viajes de personas para ahora en dólares, hasta el total de esa línea, y se usan solos: al confirmar el viaje ves cuánto pagan tus puntos y cuánto pagas tú. Nunca pagan el precio del viaje: el conductor recibe siempre su viaje completo. Los puntos que sobran quedan guardados. Si un viaje que usó puntos no se hace (se cancela, no se consigue conductor o no te presentas), los puntos vuelven enteros a tu cuenta.',
          'Cada punto guarda el valor con que lo ganaste: si la promoción cambia, tus puntos siguen valiendo lo mismo. Los puntos no son dinero: no se cambian por efectivo ni se pasan a otra cuenta. Divoox puede cambiar la regla o apagar la promoción en una ciudad; el cambio vale para las esperas que empiezan después, nunca para un viaje que ya estaba buscando conductor, y los puntos que ya ganaste se siguen usando aunque la promoción esté apagada.',
          'Los puntos no vencen mientras tu cuenta esté activa. Si algún día les ponemos un plazo, te avisaremos antes por la app y por correo electrónico, y ese plazo no se aplicará a los puntos que ya tenías sin ese aviso. Si borras tu cuenta, los puntos que no usaste se pierden y no se cambian por dinero; para cumplir con la contabilidad guardamos un registro de esos movimientos sin tus datos personales.',
        ],
      },
      {
        id: 'emergencias',
        titulo: '13. En una emergencia',
        parrafos: [
          'Si estás en peligro, llama primero al número de emergencias de tu país. Después, avísanos. Divoox no es un servicio de emergencias ni reemplaza a la policía, los bomberos o una ambulancia.',
        ],
      },
    ],
  },
  en: {
    titulo: 'Terms of Service',
    actualizado: FECHA_TERMINOS.en,
    intro: `These terms are an agreement between you and ${EMPRESA} for using Divoox. By creating an account or placing an order you accept them. Restaurants and drivers also have their own terms.`,
    secciones: [
      {
        titulo: '1. What Divoox is',
        parrafos: [
          'Divoox is a platform that connects customers with local restaurants and independent drivers. Restaurants prepare the food and are responsible for it, its ingredients, and allergen information. Drivers bring it to your door. Divoox doesn’t cook or sell food itself.',
          'The list of cities and towns you choose from when you tell us where you live comes from GeoNames (geonames.org), licensed under Creative Commons Attribution 4.0 (CC BY 4.0).',
        ],
      },
      {
        titulo: '2. Your account',
        parrafos: [
          'To use Divoox you must be at least 18, provide accurate information, and keep your password safe. You’re responsible for activity on your account. You can delete it at any time in the app or at divoox.com/delete-account.',
          'Your account is personal and there is only one: with it you can order, drive or deliver, and own restaurants. Each role is turned on separately and has its own terms (the driver and restaurant terms add to these). No one can request a ride or an order and take it themselves, or rate themselves. If we suspend you as a driver for expired documents, you can keep ordering; if it is for fraud or safety, the whole account is suspended.',
        ],
      },
      {
        titulo: '3. Prices, fees, and payments',
        parrafos: [
          'Each restaurant sets its food prices. Before you pay, you see the full breakdown: food, delivery, service fee, small order fee when it applies, tip, and total. No hidden fees.',
          'Tips go to the driver, 100%. You can pick a percentage or enter any amount, including zero.',
          'You pay inside the app by card or other methods offered by Stripe. If you allow it, Stripe saves your card for future orders; you can remove it at any time. You’re charged when you confirm the order.',
        ],
      },
      {
        titulo: '4. Cancellations and refunds',
        parrafos: [
          'You can cancel at no cost until the restaurant accepts the order. Once accepted, the food is being prepared and a refund may not be available.',
          'Rides: you can cancel at no cost until a driver accepts the ride. After that, if you cancel, the app shows you the amount and the reason before you confirm: it is based on the distance the driver had already traveled to pick you up, and that amount is paid to the driver. If you have no balance, it stays as a debt in your name and is added to your next ride. If you cancel several times, we ask you to settle that debt before you keep requesting rides.',
          `If your order doesn’t arrive, or arrives incomplete or wrong, email ${CONTACTO} within 48 hours with your order number. We’ll review it and, when appropriate, refund what went wrong to your original payment method. Your bank may take 5 to 10 business days to show it.`,
          'If the restaurant cancels the order, we refund everything.',
        ],
      },
      {
        titulo: '5. Gifts, punch cards, and levels',
        parrafos: [
          'Birthday gifts, punch cards, welcome-back gifts, and levels are free benefits offered by restaurants and Divoox. They have no cash value, can’t be sold or transferred, and may change or end. If we detect abuse (for example, multiple accounts by the same person), we may cancel them.',
        ],
      },
      {
        titulo: '6. Ratings and comments',
        parrafos: [
          'You can rate the restaurant and the driver. Your comments must be honest and respectful. You give us permission to display them within Divoox. We may remove those with insults, other people’s personal information, or illegal or false content. Every review and every chat message has a “Report” button in the app, and you can block a person from the chat; our team reviews every report within 24 hours. You can also email us.',
          'Chat and photos: the chat with your courier or driver exists only while the order or ride is in progress and is only for coordinating the delivery. Insults, harassment, threats, sexual content, or other people’s personal information are not allowed. Anyone who does this may lose their account.',
        ],
      },
      {
        titulo: '7. Acceptable use',
        parrafos: [
          'You may not use Divoox for fraud, to order with someone else’s card, to harass or threaten drivers or restaurants, to order anything illegal, or to try to access other people’s systems or accounts. We may suspend or close accounts that do.',
        ],
      },
      {
        titulo: '8. Availability and limitation of liability',
        parrafos: [
          'We work to keep Divoox running, but there may be outages, delays, or areas without service. Delivery times are estimates.',
          'To the extent permitted by law, Divoox isn’t liable for indirect damages, and our total liability for any claim is limited to what you paid for the related order. Nothing here limits your rights as a consumer under the law.',
        ],
      },
      {
        titulo: '9. Changes and termination',
        parrafos: [
          'We may change these terms. We’ll post the new version here with its date and, if the change is significant, notify you in advance. If you keep using Divoox afterward, you accept the new terms.',
        ],
      },
      {
        titulo: '10. Governing law and contact',
        parrafos: [
          `These terms are governed by the laws of the State of Florida, United States. Before any formal claim, email us at ${CONTACTO}: almost everything gets solved by talking. Otherwise, the courts of Miami-Dade County, Florida, have jurisdiction.`,
        ],
      },
      {
        id: 'sms',
        titulo: '11. Text messages (SMS)',
        parrafos: [
          'Divoox (Windoce, LLC) sends account and order text messages only if you check the text message box when you create your account or in your account settings. The box is unchecked by default, it is separate from accepting these terms, and consent is not a condition of purchase.',
          'Messages are about your account and orders: verification codes, order status and delivery updates. We do not send marketing by text message. Message frequency varies with your activity. Msg & data rates may apply.',
          `Reply STOP to opt out, START to opt back in and HELP for help, or email ${CONTACTO}. Carriers are not liable for delayed or undelivered messages. We do not sell or share your mobile number or SMS consent with third parties for their marketing purposes. More details at divoox.com/sms-consent and in our Privacy Policy.`,
        ],
      },
      {
        id: 'wait-points',
        titulo: '12. Wait points',
        parrafos: [
          'Wait points is a free Divoox promotion, with no drawing or element of chance, for rides for people (Moto, Car, and their categories) that you request for now. It’s available in cities where, while you wait for a driver, the app shows the green card “You’re earning for waiting!”: today, rides charged in US dollars (USD) that include the “Divoox service fee” line. It doesn’t apply to package deliveries or scheduled rides.',
          'The time counts from when you request the ride until a driver accepts it, measured by Divoox and not by your phone. The first few minutes don’t earn points; after that you earn points for each full minute, up to a cap per ride. The default rule is: the first 2 minutes don’t earn points, then 1 point for each full minute, up to 10 points per ride, and 10 points are worth 1 US dollar (USD). Each city may have its own rule: the one for your ride is shown on the green card while you wait, and it’s the one the promotion had when you requested that ride.',
          'Points are added to your account when the ride is completed. If the ride is canceled or no driver is found, that wait earns no points.',
          'Points only pay the “Divoox service fee” on your next rides for people, requested for now and charged in US dollars, up to the full amount of that line, and they’re applied automatically: at checkout you see how much your points pay and how much you pay. They never pay the ride fare: your driver always gets the full fare. Any points left over stay saved. If a ride that used points doesn’t happen (it’s canceled, no driver is found, or you don’t show up), the points go back to your account in full.',
          'Each point keeps the value it was earned with: if the promotion changes, your points keep their value. Points aren’t money: they can’t be exchanged for cash or moved to another account. Divoox may change the rule or turn off the promotion in a city; the change applies to waits that start afterward, never to a ride that was already looking for a driver, and points you’ve already earned can still be used even if the promotion is off.',
          'Points don’t expire while your account is active. If we ever set an expiration period, we’ll let you know in advance in the app and by email, and it won’t apply to points you already had without that notice. If you delete your account, any unused points are lost and aren’t exchanged for money; to meet our accounting obligations we keep a record of those transactions without your personal information.',
        ],
      },
      {
        id: 'emergencies',
        titulo: '13. In an emergency',
        parrafos: [
          'If you’re in danger, call your country’s emergency number first. Then let us know. Divoox is not an emergency service and doesn’t replace the police, the fire department, or an ambulance.',
        ],
      },
    ],
  },
};

// ───────────────────────── Términos (restaurantes) ─────────────────────────

export const TERMINOS_RESTAURANTES: Record<Idioma, DocumentoLegal> = {
  es: {
    titulo: 'Términos para restaurantes',
    actualizado: FECHA_RESTAURANTES.es,
    intro: `Estos términos se suman a los Términos de uso y aplican a los negocios que venden en Divoox. Al registrar tu restaurante los aceptas en nombre del negocio.`,
    secciones: [
      {
        titulo: '1. Tu comisión, la publicidad y la prioridad en la app',
        parrafos: [
          'Todos los restaurantes y comercios tienen el mismo modelo, en todos los países y con todas las funciones incluidas. No hay planes que elegir.',
          'Tus tres primeros meses: 10 % de comisión sobre tus ventas. Los tres meses cuentan desde el día en que tu comercio queda aprobado en Divoox. Es nuestro apoyo para que consigas tus primeros clientes.',
          'Desde el cuarto mes: 13 % de comisión sobre tus ventas. Los 3 puntos adicionales se destinan a tu negocio y se invierten en tres cosas: (1) publicidad, con anuncios para traerte más clientes, clientes de más calidad y más ventas; (2) prioridad en el posicionamiento dentro de la app, para que tu negocio aparezca más arriba en las listas y en las búsquedas de Divoox; y (3) un banner de tu negocio en la app.',
          'El cambio del 10 % al 13 % lo hace el sistema solo, sin trámites ni contratos nuevos. Te avisamos antes del cambio, y la comisión que rige se ve siempre en tu panel y en el desglose de cada pedido.',
          'En algunas ciudades la comisión es una sola desde el primer día, sin la etapa del 10 %: en esas ciudades pagas ese porcentaje fijo, que incluye la publicidad, la prioridad y el banner de tu negocio. La comisión que rige para tu comercio se ve siempre en tu panel, en «Tu comisión».',
          'Si alguna vez cambiamos las comisiones, te avisamos con al menos 30 días de anticipación.',
          'El cliente paga aparte el envío, la tarifa de servicio y la propina: eso no sale de tus ventas.',
        ],
      },
      {
        titulo: '2. Cómo y cuándo cobras',
        parrafos: [
          'Tus ventas, menos la comisión, se acreditan en tu billetera de Divoox cuando el pedido se entrega. Retiras a tu banco a través de Stripe Connect. Tus datos bancarios los escribes en la pantalla de Stripe; Divoox nunca los ve. Stripe verifica tu identidad y emite los formularios de impuestos que correspondan.',
        ],
      },
      {
        titulo: '3. Tu menú y tu comida',
        parrafos: [
          'Eres responsable de que el menú, los precios, las fotos y la información de alérgenos sean verdaderos, y de que la comida se prepare cumpliendo las leyes de salud y seguridad alimentaria. Debes tener las licencias y permisos que tu ciudad y tu estado exigen, y pagar tus impuestos.',
          'No puedes vender alcohol, tabaco ni productos regulados a través de Divoox mientras no lo habilitemos por escrito.',
        ],
      },
      {
        titulo: '4. Pedidos, tiempos y cancelaciones',
        parrafos: [
          'Debes aceptar o rechazar cada pedido a tiempo y avisar cuando esté listo. Si cancelas un pedido ya pagado por causas tuyas, el cliente recibe todo su dinero y podemos descontar de tu billetera lo que costó. Las cancelaciones frecuentes afectan tu nivel y pueden pausar tu restaurante.',
        ],
      },
      {
        titulo: '5. Regalos y marketing',
        parrafos: [
          'Si activas regalos (cumpleaños, sellos, cliente que vuelve), su valor lo pagas tú con el porcentaje que eliges en tu panel. Puedes cambiarlos o apagarlos cuando quieras; los regalos ya ganados por clientes se respetan.',
        ],
      },
      {
        titulo: '6. Datos de los clientes',
        parrafos: [
          'Recibes el nombre, el pedido y la dirección del cliente solo para preparar y entregar ese pedido. No puedes usarlos para otra cosa, guardarlos fuera de Divoox, ni contactar al cliente por fuera para publicidad.',
        ],
      },
      {
        titulo: '7. Pausa y salida',
        parrafos: [
          'Puedes pausar o cerrar tu restaurante cuando quieras. Podemos pausarlo o darlo de baja por problemas de seguridad alimentaria, fraude, quejas graves y repetidas o incumplimiento de estos términos. El saldo que te deban se te paga igual.',
        ],
      },
      {
        titulo: '8. Reseñas y tus respuestas',
        parrafos: [
          'Puedes responder en público a las reseñas de tus clientes. Tus respuestas deben ser respetuosas, no pueden llevar datos personales del cliente y siguen las reglas de contenido de los Términos de uso. Cada reseña tiene un botón «Reportar» para avisarnos de una que rompa esas reglas; el equipo la revisa en menos de 24 horas. Tus respuestas se borran cuando borras tu cuenta.',
        ],
      },
    ],
  },
  en: {
    titulo: 'Restaurant Terms',
    actualizado: FECHA_RESTAURANTES.en,
    intro:
      'These terms add to the Terms of Service and apply to businesses selling on Divoox. By registering your restaurant you accept them on behalf of the business.',
    secciones: [
      {
        titulo: '1. Your commission, advertising, and in-app priority',
        parrafos: [
          'Every restaurant and business has the same model, in every country, with every feature included. There are no plans to choose from.',
          'Your first three months: a 10% commission on your sales. The three months start on the day your business is approved on Divoox. It’s our way of backing you while you build your customer base.',
          'From month four: a 13% commission on your sales. The 3 additional points go to your business and are invested in three things: (1) advertising, with ads that bring you more customers, better customers, and more sales; (2) priority placement in the app, so your business shows up higher in Divoox lists and search results; and (3) a banner for your business in the app.',
          'The system switches you from 10% to 13% automatically, with no paperwork and no new contract. We let you know before the change, and the commission in effect always shows in your dashboard and in every order’s breakdown.',
          'In some cities there is a single commission from day one, with no 10% period: there you pay that flat rate, which includes the advertising, priority placement, and banner for your business. The commission that applies to your business always shows in your dashboard, under “Your commission”.',
          'If we ever change commissions, we’ll notify you at least 30 days in advance.',
          'Customers pay delivery, service fee, and tip separately: none of that comes out of your sales.',
        ],
      },
      {
        titulo: '2. How and when you get paid',
        parrafos: [
          'Your sales, minus commission, are credited to your Divoox wallet when the order is delivered. You withdraw to your bank through Stripe Connect. You enter your bank details on Stripe’s screen; Divoox never sees them. Stripe verifies your identity and issues any required tax forms.',
        ],
      },
      {
        titulo: '3. Your menu and your food',
        parrafos: [
          'You’re responsible for keeping your menu, prices, photos, and allergen information accurate, and for preparing food in compliance with health and food safety laws. You must hold the licenses and permits your city and state require, and pay your taxes.',
          'You may not sell alcohol, tobacco, or regulated products through Divoox unless we enable it in writing.',
        ],
      },
      {
        titulo: '4. Orders, timing, and cancellations',
        parrafos: [
          'You must accept or decline each order on time and mark it ready when it is. If you cancel a paid order for reasons on your side, the customer gets a full refund and we may deduct the cost from your wallet. Frequent cancellations affect your level and may pause your restaurant.',
        ],
      },
      {
        titulo: '5. Gifts and marketing',
        parrafos: [
          'If you turn on gifts (birthday, punch card, welcome back), you fund their value with the percentage you set in your dashboard. You can change or turn them off at any time; gifts customers have already earned are honored.',
        ],
      },
      {
        titulo: '6. Customer data',
        parrafos: [
          'You receive the customer’s name, order, and address only to prepare and deliver that order. You may not use them for anything else, store them outside Divoox, or contact the customer outside the platform for marketing.',
        ],
      },
      {
        titulo: '7. Pausing and leaving',
        parrafos: [
          'You can pause or close your restaurant at any time. We may pause or remove it for food safety issues, fraud, serious repeated complaints, or breach of these terms. Any balance owed to you is still paid out.',
        ],
      },
      {
        titulo: '8. Reviews and your replies',
        parrafos: [
          'You can reply publicly to your customers’ reviews. Replies must be respectful, can’t include the customer’s personal information, and follow the content rules in the Terms of Service. Every review has a “Report” button to flag one that breaks those rules; our team reviews it within 24 hours. Your replies are deleted when you delete your account.',
        ],
      },
    ],
  },
};

// ───────────────────────── Términos (repartidores) ─────────────────────────

export const TERMINOS_REPARTIDORES: Record<Idioma, DocumentoLegal> = {
  es: {
    titulo: 'Términos para repartidores',
    actualizado: FECHA_REPARTIDORES.es,
    intro:
      'Estos términos se suman a los Términos de uso y aplican a quienes hacen entregas de pedidos y paquetes o llevan pasajeros con Divoox Driver. Al crear tu cuenta de repartidor o conductor los aceptas.',
    secciones: [
      {
        titulo: '1. Eres independiente',
        parrafos: [
          `Como repartidor de Divoox eres un contratista independiente, no un empleado de ${EMPRESA}. Tú decides cuándo te conectas, qué pedidos aceptas y por qué camino vas. No hay horario mínimo ni exclusividad: puedes trabajar con otras plataformas.`,
        ],
      },
      {
        titulo: '2. Requisitos',
        parrafos: [
          'Debes tener al menos 18 años, poder trabajar legalmente en el país donde manejas y, si usas un vehículo con motor, licencia de conducir y seguro vigentes según la ley del lugar. Los documentos y las fotos que subes para verificarte se revisan con sistemas automáticos y con proveedores de servicios que actúan por cuenta de Divoox, como explica la Política de privacidad. Debes respetar las leyes de tránsito y manejar la comida con higiene.',
          'En las ciudades que lo exigen, el conductor de Divoox Moto se toma una selfie con el casco puesto antes de conectarse (vale 12 horas), y podemos pedirte una selfie al azar para confirmar que eres tú quien maneja.',
        ],
      },
      {
        titulo: '3. Lo que ganas',
        parrafos: [
          'Antes de aceptar cada solicitud ves lo que vas a ganar. En las entregas de comida ganas el envío más el 100 % de la propina; si eso no llega al mínimo por pedido que muestra la app, Divoox completa la diferencia.',
          'Cómo cobras depende de tu país. En Estados Unidos lo que ganas se acredita en tu billetera al entregar y retiras a tu banco a través de Stripe Connect; tus datos bancarios los escribes en la pantalla de Stripe y Divoox no los ve, y Stripe emite los formularios de impuestos que correspondan.',
          'Donde el cliente o el pasajero te paga directamente en efectivo o por pago móvil (por ejemplo, Venezuela), registras el nombre de tu banco, el titular, el teléfono del pago móvil y la cédula o RIF del titular (o el celular de tu billetera móvil, donde se usa). Divoox los guarda y se los muestra al cliente o al pasajero de tu viaje para que te pague, y tú confirmas cada cobro en la app (con su número de referencia si es pago móvil). En esos países la comisión de Divoox se descuenta de tu saldo prepago, que recargas con códigos; la app te muestra tu saldo y cada movimiento.',
          'Eres responsable de declarar y pagar tus impuestos.',
        ],
      },
      {
        titulo: '4. Ubicación',
        parrafos: [
          'Mientras estás conectado o con una entrega o un viaje activo, la app usa tu ubicación para ofrecerte solicitudes cercanas y para que el cliente o el pasajero te siga en el mapa. Al desconectarte deja de compartirse. Guardamos solo tu última posición, no tu recorrido.',
          'Al recoger y al entregar, la app te pide una foto. La guardamos con el lugar donde la tomaste, como prueba de la entrega; la ven el cliente de ese pedido y el equipo de Divoox para resolver reclamos.',
        ],
      },
      {
        titulo: '5. Calificaciones, niveles y desactivación',
        parrafos: [
          'Los clientes te califican; si marcan que una mala nota fue culpa del restaurante, esa nota no cuenta en tu promedio. Tu nivel sube con tus entregas completadas y, a igual distancia del restaurante, te da prioridad en las ofertas. Tus estrellas, tu tasa de aceptación, tu finalización y tu puntualidad se muestran en tu app. Podemos pausar o desactivar tu cuenta por fraude, por poner en riesgo a alguien, por quedarte con comida o dinero, o por calificaciones muy bajas sostenidas. Si crees que fue un error, escríbenos y lo revisamos. Lo que ya ganaste se te paga igual.',
        ],
      },
      {
        titulo: '6. Seguridad',
        parrafos: [
          'Tu seguridad va primero: nunca uses el celular mientras manejas, y si una entrega te parece peligrosa, no la hagas y avísanos. Eres responsable de los daños que causes por manejar de forma imprudente.',
          'Si estás en peligro, llama primero al número de emergencias de tu país. Después, avísanos. Divoox no es un servicio de emergencias ni reemplaza a la policía, los bomberos o una ambulancia.',
        ],
      },
      {
        titulo: '7. Viajes y paquetes',
        parrafos: [
          'En un viaje, confirma el PIN de recogida antes de empezar. En un envío, toma la foto de recogida y pide el PIN de entrega a quien recibe. Trata con respeto a pasajeros y destinatarios: las reglas del chat de los Términos de uso aplican, y cada chat tiene «Reportar» y bloquear.',
        ],
      },
    ],
  },
  en: {
    titulo: 'Driver Terms',
    actualizado: FECHA_REPARTIDORES.en,
    intro:
      'These terms add to the Terms of Service and apply to anyone delivering orders and packages or giving rides with Divoox Driver. By creating a courier or driver account you accept them.',
    secciones: [
      {
        titulo: '1. You’re independent',
        parrafos: [
          `As a Divoox driver you’re an independent contractor, not an employee of ${EMPRESA}. You decide when to go online, which orders to accept, and which route to take. There’s no minimum schedule and no exclusivity: you may work with other platforms.`,
        ],
      },
      {
        titulo: '2. Requirements',
        parrafos: [
          'You must be at least 18, legally able to work in the country where you drive, and, if you use a motor vehicle, hold a valid driver’s license and insurance as local law requires. The documents and photos you upload to get verified are reviewed with automated systems and with service providers acting on behalf of Divoox, as explained in the Privacy Policy. You must follow traffic laws and handle food hygienically.',
          'In cities that require it, Divoox Motodrivers take a selfie with their helmet on before going online (valid for 12 hours), and we may ask for a selfie at random to confirm it’s you driving.',
        ],
      },
      {
        titulo: '3. What you earn',
        parrafos: [
          'Before accepting each request you see what you’ll earn. For food deliveries you earn the delivery fee plus 100% of the tip; if that falls short of the per-order minimum shown in the app, Divoox makes up the difference.',
          'How you get paid depends on your country. In the United States, earnings are credited to your wallet when you deliver and you withdraw to your bank through Stripe Connect; you enter your bank details on Stripe’s screen and Divoox doesn’t see them, and Stripe issues any required tax forms.',
          'Where customers or passengers pay you directly in cash or by mobile payment (for example, Venezuela), you register your bank name, account holder name, the mobile payment phone number, and the account holder’s national ID or tax ID number (or the mobile number of your phone wallet, where one is used). Divoox stores them and shows them to the customer or passenger of your trip so they can pay you, and you confirm each payment in the app (with its reference number for mobile payments). In those countries, Divoox’s commission is deducted from your prepaid balance, which you top up with codes; the app shows your balance and every movement.',
          'You’re responsible for reporting and paying your taxes.',
        ],
      },
      {
        titulo: '4. Location',
        parrafos: [
          'While you’re online or on an active delivery or ride, the app uses your location to offer you nearby requests and let the customer or passenger follow you on a map. When you go offline it stops being shared. We keep only your latest position, not your route.',
          'When you pick up and deliver, the app asks you for a photo. We store it with the place where you took it, as proof of delivery; the customer of that order and the Divoox team (to resolve claims) can see it.',
        ],
      },
      {
        titulo: '5. Ratings, levels, and deactivation',
        parrafos: [
          'Customers rate you; if they mark that a low rating was the restaurant’s fault, it doesn’t count toward your average. Your level goes up with completed deliveries and, at the same distance from the restaurant, gives you priority on offers. Your stars, acceptance rate, completion rate, and punctuality are shown in your app. We may pause or deactivate your account for fraud, endangering anyone, keeping food or money, or sustained very low ratings. If you think it was a mistake, email us and we’ll review it. What you’ve already earned is still paid out.',
        ],
      },
      {
        titulo: '6. Safety',
        parrafos: [
          'Your safety comes first: never use your phone while driving, and if a delivery feels unsafe, don’t do it and let us know. You’re responsible for damage you cause by driving recklessly.',
          'If you’re in danger, call your country’s emergency number first. Then let us know. Divoox is not an emergency service and doesn’t replace the police, the fire department, or an ambulance.',
        ],
      },
      {
        titulo: '7. Rides and packages',
        parrafos: [
          'On a ride, confirm the pickup PIN before you start. On a package delivery, take the pickup photo and ask the recipient for the delivery PIN. Treat passengers and recipients with respect: the chat rules in the Terms of Service apply, and every chat has Report and Block.',
        ],
      },
    ],
  },
};

// ───────────────────────────── Borrar la cuenta ─────────────────────────────

/** Página pública que exige Google Play (y que Apple acepta como camino directo desde la app). */
export const BORRAR_CUENTA: Record<Idioma, DocumentoLegal> = {
  es: {
    titulo: 'Borrar tu cuenta de Divoox',
    actualizado: FECHA_BORRAR.es,
    accion: { texto: 'Borrar mi cuenta ahora', href: '/panel/settings' },
    intro: `Así borras tu cuenta de Divoox (app de clientes, Divoox Driver o Divoox para restaurantes), de ${EMPRESA}. No hace falta tener la app instalada.`,
    secciones: [
      {
        id: 'como',
        titulo: 'Opción 1: tú mismo, al instante',
        parrafos: [
          'En la app de clientes: «Mi cuenta» → los tres puntos (debajo de «Cerrar sesión») → «Borrar mi cuenta» → escribe BORRAR → «Borrar mi cuenta». Todo pasa dentro de la app y te dice «Tu cuenta quedó borrada».',
          'Sin la app: toca el botón «Borrar mi cuenta ahora» de esta página.',
          'Entra con el correo y la contraseña de tu cuenta. En Configuración, toca los tres puntos junto al título → «Borrar mi cuenta» y escribe BORRAR para confirmar.',
          'Si tienes un pedido, un viaje o un envío en curso, espera a que termine: después ya puedes borrarla.',
          'Si tienes Saldo Divoox, antes de borrar te mostramos el monto y marcas «Entiendo que pierdo mi Saldo Divoox». Si es dinero que recargaste, escríbenos antes y te lo devolvemos.',
          'Tu cuenta es una sola: al borrarla se borran a la vez todos tus papeles en Divoox (cliente, conductor o repartidor y dueño de restaurante), en todas las apps.',
          'Si eres dueño de un restaurante activo, primero escríbenos a soporte para cerrarlo o traspasarlo; después ya puedes borrar tu cuenta.',
        ],
      },
      {
        titulo: 'Opción 2: por correo (sin la app)',
        parrafos: [
          `Escribe a ${CONTACTO} desde el correo de tu cuenta con el asunto «Borrar mi cuenta». La borramos en un máximo de 30 días y te confirmamos por correo.`,
        ],
      },
      {
        titulo: 'Qué se borra',
        parrafos: [
          'Tu nombre, correo, teléfono, fecha de nacimiento y contraseña; tus sesiones abiertas; los identificadores de tus teléfonos para avisos; tus direcciones guardadas y las fotos de tu puerta; tus lugares guardados; tus códigos de invitación; el chat con nuestra asistente virtual; las direcciones, indicaciones y ubicación de tus pedidos; el apartamento, el punto de referencia y las alergias de tus pedidos; tu nombre en los pedidos en grupo; el texto de tus calificaciones (de pedidos y de viajes); el nombre, teléfono y mensaje de tus pedidos de regalo; las direcciones de tus cotizaciones de viaje; el texto y las fotos de tus mensajes del chat; la nota de tus reportes y la copia de lo que escribiste en los reportes de otros; la recogida, el destino y las paradas de tus viajes, los enlaces de viaje que compartiste y tus contactos de confianza; lo que mandaste y el nombre y teléfono de quien recibía tus paquetes; las fotos de recogida y de entrega de tus pedidos y paquetes y el lugar donde se tomaron; tus bloqueos; y tu anotación en la lista de espera. Si eres repartidor o conductor, también tu última ubicación, tu vehículo, licencia y seguro, lo que escribiste para cobrar (banco, titular e identificador de pago móvil) y su historial, los datos de pago móvil de tus retiros y las capturas de sus comprobantes, las imágenes de los comprobantes y el banco de tus compras de saldo, las fotos de tu licencia y de tu certificado de antecedentes penales, tu modo destino, tu posición en vivo en las rutas de Divoox Flex, tu opción de accesibilidad, las invitaciones de empresas y restaurantes que te nombran, lo que escribiste al calificar a clientes y pasajeros, y tus selfies con casco y de control. Si eres restaurante, tus respuestas públicas a las reseñas y los datos de contacto del dueño y del manager. De tus casos de soporte, tu nombre, correo y teléfono y las fotos que adjuntaste. Y las fotos de tu verificación de identidad (documento, cara y local).',
        ],
      },
      {
        titulo: 'Qué se guarda y por cuánto tiempo',
        parrafos: [
          'El importe, la fecha y el restaurante o el servicio de cada pedido, viaje o envío, el número de referencia de los pagos en efectivo o por pago móvil y los movimientos del saldo prepago, sin tu nombre, durante siete años, porque lo exigen las leyes de impuestos y contabilidad y para resolver reclamos de pago o fraude.',
          'Los avisos de emergencia y los reportes de incidentes hechos durante un viaje o una entrega, hasta siete años, para proteger a las personas involucradas y responder a las autoridades.',
          'El texto de los casos de soporte que tienen dinero o un reclamo de por medio, sin tu nombre ni tus datos de contacto, durante el tiempo que exija la ley y como máximo siete años. El resto del chat de soporte se borra con tu cuenta.',
          'En las entregas de paquetes para empresas (Divoox Flex), dónde y cuándo se escaneó o entregó cada paquete, hasta siete años, como comprobante para la empresa que lo envió.',
          'Las copias de seguridad diarias caducan a los 30 días: lo borrado desaparece de ellas en ese plazo.',
          'Stripe guarda los datos de tus pagos según su propia política. Si eras restaurante o repartidor con saldo, te lo pagamos antes de cerrar.',
        ],
      },
    ],
  },
  en: {
    titulo: 'Delete your Divoox account',
    actualizado: FECHA_BORRAR.en,
    accion: { texto: 'Delete my account now', href: '/panel/settings' },
    intro: `Here’s how to delete your Divoox account (customer app, Divoox Driver, or Divoox Merchant), by ${EMPRESA}. You don’t need the app installed.`,
    secciones: [
      {
        id: 'how',
        titulo: 'Option 1: yourself, right away',
        parrafos: [
          'In the customer app: “My account” → the three dots (below “Sign out”) → “Delete my account” → type DELETE → “Delete my account.” It all happens inside the app, which tells you “Your account was deleted.”',
          'Without the app: tap the “Delete my account now” button on this page.',
          'Sign in with your account’s email and password. In Settings, tap the three dots next to the title → “Delete my account” and type DELETE to confirm.',
          'If you have an order, ride, or package delivery in progress, wait until it’s done: then you can delete it.',
          'If you have Divoox Balance, before deleting we show you the amount and you check “I understand I lose my Divoox Balance.” If it’s money you topped up, write to us first and we’ll refund it.',
          'You have one account: deleting it removes all your roles in Divoox at once (customer, driver or courier, and restaurant owner), in every app.',
          'If you own an active restaurant, first contact support to close it or transfer it; then you can delete your account.',
        ],
      },
      {
        titulo: 'Option 2: by email (without the app)',
        parrafos: [
          `Email ${CONTACTO} from your account’s email address with the subject “Delete my account”. We’ll delete it within 30 days and confirm by email.`,
        ],
      },
      {
        titulo: 'What gets deleted',
        parrafos: [
          'Your name, email, phone, birthday, and password; your open sessions; your device tokens for notifications; your saved addresses and the photos of your door; your saved places; your invite codes; the chat with our virtual assistant; the addresses, notes, and location of your orders; the apartment, landmark, and allergy requests of your orders; your name in group orders; the text of your ratings (for orders and rides); the recipient name, phone, and message of your gift orders; the addresses in your ride quotes; the text and photos of your chat messages; the notes on your reports and the copy of what you wrote in other people’s reports; the pickup, drop-off, and stops of your rides, the trip links you shared, and your trusted contacts; what you sent and the name and phone number of the recipient of your packages; the pickup and delivery photos of your orders and packages and the location where they were taken; your blocks; and your waitlist entry. If you’re a courier or driver, also your latest location, vehicle, license, and insurance, the payout details you entered (bank, account holder, and mobile payment ID) and their history, the mobile payment details of your withdrawals and their receipt screenshots, the receipt images and the bank of your balance top-ups, the photos of your driver’s license and criminal record certificate, your destination mode, your live position on Divoox Flex routes, your accessibility option, the business and restaurant invitations that name you, what you wrote when rating customers and passengers, and your helmet and identity check selfies. If you’re a restaurant, your public replies to reviews and the owner’s and manager’s contact details. From your support cases, your name, email, and phone, and the photos you attached. And your identity verification photos (document, face, and storefront).',
        ],
      },
      {
        titulo: 'What we keep and for how long',
        parrafos: [
          'The amount, date, and restaurant or service of each order, ride, or package delivery, the reference numbers of cash and mobile payments, and prepaid balance movements, without your name, for seven years, as required by tax and accounting laws and to resolve payment disputes or fraud.',
          'Emergency alerts and incident reports made during a ride or a delivery, for up to seven years, to protect the people involved and to respond to authorities.',
          'The text of support cases that involve money or a claim, without your name or contact details, for as long as the law requires and for no more than seven years. The rest of the support chat is deleted with your account.',
          'For package deliveries for businesses (Divoox Flex), where and when each package was scanned or delivered, for up to seven years, as proof for the business that sent it.',
          'Daily backups expire after 30 days: deleted data disappears from them within that time.',
          'Stripe keeps your payment data under its own policy. If you were a restaurant or driver with a balance, we pay it out before closing.',
        ],
      },
    ],
  },
};

// ───────────────────────────────── Soporte ─────────────────────────────────

export const SOPORTE: Record<Idioma, DocumentoLegal> = {
  es: {
    titulo: 'Soporte',
    actualizado: FECHA.es,
    secciones: [
      {
        titulo: 'Escríbenos',
        parrafos: [
          'Usa el formulario de abajo: te responde una persona de nuestro equipo, en español o en inglés, y la conversación te llega al correo con su enlace privado.',
        ],
      },
      {
        titulo: 'Problemas con un pedido',
        parrafos: [
          `Escríbenos dentro de las 48 horas a ${CONTACTO} con el número de pedido (está en tu recibo y en la pantalla del pedido) y cuéntanos qué pasó. Te respondemos lo antes posible.`,
        ],
      },
      {
        titulo: 'Reportar un comentario o una persona',
        parrafos: [
          `Si un comentario es ofensivo o alguien te trató mal, escríbenos a ${CONTACTO} con el número de pedido. Lo revisamos y tomamos medidas.`,
        ],
      },
      {
        titulo: 'Borrar tu cuenta',
        parrafos: [`Todos los pasos en ${SITIO}/delete-account.`],
      },
    ],
  },
  en: {
    titulo: 'Support',
    actualizado: FECHA.en,
    secciones: [
      {
        titulo: 'Contact us',
        parrafos: [
          'Use the form below: a person on our team replies, in English or Spanish, and the conversation is emailed to you with its private link.',
        ],
      },
      {
        titulo: 'Problems with an order',
        parrafos: [
          `Email ${CONTACTO} within 48 hours with your order number (it’s on your receipt and on the order screen) and tell us what happened. We’ll get back to you as soon as possible.`,
        ],
      },
      {
        titulo: 'Report a comment or a person',
        parrafos: [
          `If a comment is offensive or someone treated you badly, email ${CONTACTO} with the order number. We’ll review it and take action.`,
        ],
      },
      {
        titulo: 'Delete your account',
        parrafos: [`All the steps at ${SITIO}/delete-account.`],
      },
    ],
  },
};

// ─────────────────────── El inglés es el que rige ───────────────────────
// Divoox es una empresa de EE.UU. y el inglés es su idioma principal (regla de Richard, 13 oct
// 2026). En los acuerdos, la versión en inglés es la que vale; la española es una traducción.
/**
 * C-PROMO-CONDICIONES (20 nov 2026): las condiciones de la promoción «primer viaje de regalo», la
 * página que citan los comerciales («Aplican condiciones: divoox.com»). No nombra ciudades
 * (C-SIN-LISTA-DE-CIUDADES): la app dice dónde está vigente al mostrar el regalo.
 */
export const CONDICIONES_PROMO: Record<Idioma, DocumentoLegal> = {
  es: {
    titulo: 'Condiciones de las promociones de bienvenida',
    actualizado: 'Actualizado: 10 de diciembre de 2026',
    intro:
      'Estas son las condiciones de los regalos de bienvenida de Divoox: los 5 US$ de Saldo Divoox que recibieron las cuentas nuevas mientras la promoción estuvo vigente (ya terminó) y el regalo de primer viaje en Divoox Moto. Se suman a los Términos de uso.',
    secciones: [
      {
        titulo: 'A. Bienvenida de 5 US$ de Saldo Divoox (promoción terminada)',
        parrafos: [
          'Mientras la promoción estuvo vigente, las cuentas de cliente nuevas que confirmaron su número de celular recibieron 5 US$ de Saldo Divoox, en las ciudades donde el regalo estaba activo, con un aviso en la app con el monto y la fecha en que vence. Las cuentas nuevas ya no lo reciben.',
          'Un regalo por persona, por número de celular y por teléfono, solo para cuentas nuevas. Vence a los 30 días de recibirlo. El Saldo Divoox de regalo se usa para pagar tus viajes en la app; no se cambia por dinero ni se transfiere a otra persona.',
          'La promoción tiene un presupuesto: cuando se acaba en una ciudad, el regalo deja de entregarse allí. Divoox puede anular los regalos obtenidos con cuentas duplicadas, números o teléfonos repetidos, viajes simulados o cualquier otro uso indebido.',
          // C-FIN-BONO-12DIC y C-PROMOCIONES-PANEL: la fecha de fin la pone la página con la MISMA que
          // corta la entrega en el servidor (Richard la fija en el panel): nunca escrita aquí.
          FIN_BONO_LEGAL,
          CIUDAD_BONO_LEGAL,
        ],
      },
      {
        titulo: 'B. Primer viaje de regalo en Divoox Moto',
        parrafos: ['Las condiciones de esta promoción son las de los puntos 1 a 7.'],
      },
      {
        titulo: '1. Dónde y hasta cuándo',
        parrafos: [
          'La promoción vale en las ciudades donde la app te muestra el regalo al crear tu cuenta, desde el 23 de noviembre de 2026 y hasta que se entreguen 125 viajes de regalo o hasta el 31 de diciembre de 2026, lo que ocurra primero. Cuando se acaba, el regalo deja de aparecer en la app.',
        ],
      },
      {
        titulo: '2. Para quién',
        parrafos: [
          'Un viaje de regalo por persona, para cuentas nuevas con teléfono verificado. Una cuenta por persona y por teléfono.',
        ],
      },
      {
        titulo: '3. Qué cubre',
        parrafos: [
          'Divoox cubre hasta 2 dólares de tu primer viaje en moto. Si el viaje cuesta más, pagas la diferencia al conductor, en efectivo o por pago móvil. La app te muestra cuánto cubre el regalo y cuánto pagas tú antes de pedir.',
        ],
      },
      {
        titulo: '4. Cómo se usa',
        parrafos: [
          'El regalo aparece en la app al crear tu cuenta y se aplica solo al pedir tu primer viaje. No se cambia por dinero ni se transfiere a otra persona.',
          'Si el viaje se cancela, el regalo vuelve a tu cuenta mientras la promoción siga vigente.',
        ],
      },
      {
        titulo: '5. Uso indebido',
        parrafos: [
          'Divoox puede anular los regalos obtenidos con cuentas duplicadas, viajes simulados o cualquier otro uso indebido.',
        ],
      },
      {
        titulo: '6. Dónde está la app',
        parrafos: [
          'Por ahora la app está disponible para Android en Google Play. También puedes usarla desde el navegador de tu celular.',
        ],
      },
      {
        titulo: '7. Ayuda',
        parrafos: [`¿Dudas? Escríbenos desde la app o en ${SITIO}/es/support.`],
      },
    ],
  },
  en: {
    titulo: 'Welcome promotion terms',
    actualizado: 'Last updated: December 10, 2026',
    intro:
      'These are the terms of the Divoox welcome gifts: the $5 of Divoox Balance that new accounts received while the promotion was running (it has ended) and the first-ride gift on Divoox Moto. They are in addition to the Terms of Use.',
    secciones: [
      {
        titulo: 'A. $5 Divoox Balance welcome gift (promotion ended)',
        parrafos: [
          'While the promotion was running, new customer accounts that confirmed their phone number received $5 of Divoox Balance, in the cities where the gift was active, with an in-app notification showing the amount and the date it expires. New accounts no longer receive it.',
          'One gift per person, per phone number and per device, for new accounts only. It expires 30 days after it was received. The gift balance is used to pay for your rides in the app; it cannot be exchanged for cash or transferred to someone else.',
          'The promotion has a budget: when it runs out in a city, the gift is no longer given there. Divoox may void gifts obtained with duplicate accounts, repeated numbers or devices, simulated rides or any other misuse.',
          FIN_BONO_LEGAL,
          CIUDAD_BONO_LEGAL,
        ],
      },
      {
        titulo: 'B. First ride on us on Divoox Moto',
        parrafos: ['The terms of this promotion are points 1 to 7.'],
      },
      {
        titulo: '1. Where and until when',
        parrafos: [
          'The promotion is valid in the cities where the app shows you the gift when you create your account, from November 23, 2026 until 125 gift rides have been given or until December 31, 2026, whichever comes first. When it ends, the gift no longer appears in the app.',
        ],
      },
      {
        titulo: '2. Who it is for',
        parrafos: [
          'One gift ride per person, for new accounts with a verified phone number. One account per person and per phone.',
        ],
      },
      {
        titulo: '3. What it covers',
        parrafos: [
          'Divoox covers up to 2 US dollars of your first motorcycle ride. If the ride costs more, you pay the difference to the driver, in cash or by mobile payment. The app shows how much the gift covers and how much you pay before you request.',
        ],
      },
      {
        titulo: '4. How it works',
        parrafos: [
          'The gift appears in the app when you create your account and is applied automatically when you request your first ride. It cannot be exchanged for cash or transferred to someone else.',
          'If the ride is canceled, the gift returns to your account while the promotion is still running.',
        ],
      },
      {
        titulo: '5. Misuse',
        parrafos: [
          'Divoox may void gifts obtained with duplicate accounts, simulated rides or any other misuse.',
        ],
      },
      {
        titulo: '6. Where to get the app',
        parrafos: [
          'For now the app is available for Android on Google Play. You can also use it from your phone’s browser.',
        ],
      },
      {
        titulo: '7. Help',
        parrafos: [`Questions? Write to us from the app or at ${SITIO}/support.`],
      },
    ],
  },
};

const RIGE = {
  es: 'Esta es una traducción de cortesía. Si hay alguna diferencia, rige la versión en inglés.',
  en: 'This English version is the governing version. Any translation is provided for convenience only.',
};
for (const doc of [
  PRIVACIDAD,
  TERMINOS,
  TERMINOS_RESTAURANTES,
  TERMINOS_REPARTIDORES,
  CONDICIONES_PROMO,
]) {
  doc.es.idiomaQueRige = RIGE.es;
  doc.en.idiomaQueRige = RIGE.en;
}
