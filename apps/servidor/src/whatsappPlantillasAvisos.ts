/**
 * C-WHATSAPP-PEDIDOS (30 nov 2026, encargo 0.6 de Richard: «avisarle al cliente antes de que
 * pregunte») — todos los países. Las plantillas de UTILIDAD de Meta para los avisos de cada servicio
 * (viajes, envíos, comida y logística), más «saldo cargado» (0.46), el llamado a conectarse (0.5b-2)
 * y el bono por meta (0.5b-3). Español (`es`) e inglés de EE. UU. (`en_US`), con el MISMO nombre.
 *
 * Este archivo NO importa nada a propósito: lo leen el servidor y los guiones de `scripts/whatsapp/`
 * (Node los corre tal cual), así el texto que se crea en Meta y el que se manda son siempre el mismo.
 *
 * Reglas de Meta para UTILIDAD que cumple cada texto [DOC developers.facebook.com, «Template
 * categorization» y «Template guidelines»]: habla de algo que la persona pidió o de su cuenta, sin
 * ofertas ni tono promocional; ninguna variable al principio ni al final del cuerpo, ni dos seguidas;
 * cada variable lleva su ejemplo; nada de «código», «contraseña» ni números de verificación (Meta lee
 * eso como AUTENTICACIÓN y la rechaza, como pasó el 29 nov con la de alta del equipo). La entrega de
 * un envío sale aparte, por la plantilla de verificación.
 *
 * Las que llevan foto (`imagen: true`) se crean con una imagen de muestra arriba; al mandarlas va la
 * foto real (la que tomó el conductor al recoger), por su enlace.
 *
 * Qué NO tocar: el NOMBRE (es la llave en Meta y en la base) ni la cantidad de variables. Si cambia el
 * texto, se crea otra con `_v2`.
 */

export type Servicio =
  | 'viaje'
  | 'envio'
  | 'comida'
  | 'logistica'
  | 'saldo'
  | 'conductor'
  // C-CODIGO-LLEGA: la cuenta de la persona (confirmar su celular). No es un aviso de pedido.
  | 'cuenta'
  // C-RESPUESTA-FUERA-DE-VENTANA: la respuesta del equipo a lo que la persona preguntó por WhatsApp.
  | 'soporte'
  // C-PANICO-ALERTAS-ZONA: la alerta de pánico a quien atiende los pánicos de la ciudad.
  | 'seguridad';

export type PlantillaAviso = {
  nombre: string;
  idioma: 'es' | 'en_US';
  categoria: 'UTILITY';
  servicio: Servicio;
  cuerpo: string;
  /** Un ejemplo por variable, en orden. */
  ejemplos: readonly string[];
  /** Lleva una foto arriba (la del paquete o la comida al recogerlos). */
  imagen?: boolean;
  /** C-RECIBO-VIAJE: lleva un PDF arriba (el recibo del viaje). */
  documento?: boolean;
  /**
   * C-CODIGO-LLEGA: un botón de enlace. `url` termina en `{{1}}` (el final del enlace se pone al
   * mandarla); `ejemplo` es un enlace completo de muestra para la revisión de Meta.
   */
  boton?: { texto: string; url: string; ejemplo: string };
};

type Par = { es: Omit<PlantillaAviso, 'idioma'>; en: Omit<PlantillaAviso, 'idioma'> };

type Idiomas = {
  cuerpo: string;
  ejemplos: readonly string[];
  boton?: { texto: string; url: string; ejemplo: string };
};
const par = (
  nombre: string,
  servicio: Servicio,
  es: Idiomas,
  en: Idiomas,
  imagen = false,
  documento = false,
): Par => ({
  es: { nombre, categoria: 'UTILITY', servicio, imagen, documento, ...es },
  en: { nombre, categoria: 'UTILITY', servicio, imagen, documento, ...en },
});

/** El nombre de cada aviso (la llave en el código). */
export const AVISO = {
  viajeAsignado: 'divoox_viaje_asignado',
  viajeLlego: 'divoox_viaje_llego',
  viajeTerminado: 'divoox_viaje_terminado',
  viajeSinConductor: 'divoox_viaje_sin_conductor',
  envioRecogido: 'divoox_envio_recogido',
  envioVaParaTi: 'divoox_envio_va_para_ti',
  envioEntregado: 'divoox_envio_entregado',
  pedidoAceptado: 'divoox_pedido_aceptado',
  pedidoEnCamino: 'divoox_pedido_en_camino',
  pedidoEntregado: 'divoox_pedido_entregado',
  pedidoCancelado: 'divoox_pedido_cancelado',
  paqueteSaleHoy: 'divoox_paquete_sale_hoy',
  paqueteCerca: 'divoox_paquete_cerca',
  paqueteEntregado: 'divoox_paquete_entregado',
  saldoCargado: 'divoox_saldo_cargado',
  llamadoConectarse: 'divoox_driver_zona_ocupada',
  // C-SIN-CONDUCTORES-CERCA: un cliente espera un viaje cerca del conductor desconectado (Camila).
  clienteCerca: 'divoox_driver_cliente_cerca',
  // Lo mismo para quien usa el instalador viejo de Driver (C-INSTALADOR-VIEJO): con el enlace a Play.
  clienteCercaActualiza: 'divoox_driver_cliente_cerca_actualiza',
  // C-PLANTILLA-UTILITY (6 dic 2026): Meta pasó las dos de arriba a MARKETING. Sus reemplazos de
  // UTILIDAD, mismos parámetros ({{1}} = km): se mandan estos cuando Meta los tiene aprobados.
  viajeCerca: 'divoox_driver_viaje_cerca',
  viajeCercaVersion: 'divoox_driver_viaje_cerca_version',
  bonoMeta: 'divoox_driver_bono_meta',
  // C-UN-VIAJE-UN-CONDUCTOR: respaldo del aviso al conductor sin avisos de Driver en el celular.
  conductorSiguesEnCamino: 'divoox_driver_sigues_en_camino',
  conductorCarreraYaNoEsTuya: 'divoox_driver_carrera_ya_no_es_tuya',
  // C-AGENTE-SOLO-CELULAR: bienvenida del Agente Divoox con el enlace a su panel.
  agenteBienvenida: 'divoox_agente_bienvenida',
  // C-OPERACIONES-BIENVENIDA: al Gerente de Operaciones recién agregado (o con celular nuevo), su panel.
  operacionesBienvenida: 'divoox_operaciones_bienvenida',
  // C-COMERCIOS-REVISOR: al comercio en revisión, exactamente lo que le falta para aprobarlo.
  comercioFalta: 'divoox_comercio_falta',
  // C-COMERCIO-SIN-CARTA: al comercio ya aprobado que todavía no cargó nada que vender.
  comercioCarta: 'divoox_comercio_carta',
  // C-ESPERA-APERTURA: Divoox abrió en la ciudad donde pidió que le avisáramos.
  ciudadAbierta: 'divoox_ciudad_abierta',
  // C-CODIGO-LLEGA: a quien no confirmó su celular, el enlace que abre la pantalla de confirmarlo.
  verificarCelular: 'divoox_verificar_celular',
  confirmarCuenta: 'divoox_confirmar_cuenta',
  // C-PLANTILLA-UTILITY (6 dic 2026): las variantes transaccionales que reemplazan a las que Meta pasó a
  // marketing o que llevaban una palabra prohibida. Se usan apenas Meta las aprueba como UTILITY.
  metaCumplida: 'divoox_driver_meta_cumplida',
  avisoCiudadPedido: 'divoox_aviso_ciudad_pedido',
  // C-TRABADAS-AUTO (11 dic 2026): el aviso automático al conductor trabado, uno por cada causa.
  trabadaSolicitudes: 'divoox_driver_trabada_solicitudes',
  trabadaActualiza: 'divoox_driver_trabada_actualiza',
  trabadaAvisos: 'divoox_driver_trabada_avisos',
  trabadaConectate: 'divoox_driver_trabada_conectate',
  trabadaSinConexion: 'divoox_driver_trabada_sin_conexion',
  trabadaViaje: 'divoox_driver_trabada_viaje',
  // C-PLAZO-AVISA-LO-QUE-FALTA (22 dic 2026): el plazo de los papeles del vehículo, por WhatsApp además de la app.
  papelesPlazo: 'divoox_driver_papeles_plazo',
  papelesVencido: 'divoox_driver_papeles_vencido',
  // C-RESPUESTA-FUERA-DE-VENTANA (13 dic 2026): la respuesta del equipo cuando la persona escribió por
  // WhatsApp hace más de 24 horas (Meta no deja mandar texto libre fuera de esa ventana).
  respuestaSoporte: 'divoox_respuesta_soporte',
  // C-CANDIDATO-ESCRIBIRLE (16 dic 2026): el primer mensaje del equipo a un candidato a Gerente de Zona
  // cuando no hay una conversación abierta en las últimas 24 horas. Lleva el mensaje del equipo.
  candidatoGerente: 'divoox_candidato_gerente',
  // C-PANICO-ALERTAS-ZONA (16 dic 2026, Richard por Gerencia): a quien atiende los pánicos de la
  // ciudad (permiso panico.zona y su propio consentimiento). Nada sensible: nombre de pila, quién es,
  // la hora y el botón al caso en su panel.
  panicoZona: 'divoox_panico_zona',
  // C-RECIBO-VIAJE, paso 2 (26 dic 2026): el recibo de un viaje, con su PDF, a quien lo pidió por WhatsApp.
  reciboViaje: 'divoox_recibo_viaje',
} as const;
export type NombreAviso = (typeof AVISO)[keyof typeof AVISO];

const PARES: readonly Par[] = [
  // ───────── C-CANDIDATO-ESCRIBIRLE: la Gerencia le escribe sobre su postulación de Gerente de Zona.
  par(
    AVISO.candidatoGerente,
    'soporte',
    {
      cuerpo:
        'Hola {{1}}, te escribe la Gerencia de Divoox sobre tu postulación como Gerente de Zona de {{2}}: {{3}} Responde a este mensaje y seguimos la conversación por aquí.',
      ejemplos: [
        'María',
        'Maracay',
        'Revisamos tu postulación y queremos conversar contigo. ¿Qué dos o tres horarios te quedan bien esta semana?',
      ],
    },
    {
      cuerpo:
        'Hi {{1}}, this is Divoox Management about your Zone Manager application for {{2}}: {{3}} Reply to this message and we’ll continue the conversation here.',
      ejemplos: [
        'Maria',
        'Novi',
        'We reviewed your application and we’d like to talk with you. What two or three times this week work for you?',
      ],
    },
  ),
  // ───────── Seguridad (C-PANICO-ALERTAS-ZONA): {{1}} ciudad, {{2}} nombre de pila, {{3}} pasajero o
  // conductor, {{4}} la hora. El botón abre el caso en su panel (el final del enlace es el caso).
  par(
    AVISO.panicoZona,
    'seguridad',
    {
      cuerpo:
        'Alerta de pánico en {{1}}: {{2}}, {{3}} de un viaje, tocó el botón de pánico a las {{4}}. Abre el caso en tu panel de Divoox para ver su respuesta, llamar y escribirle por el canal de Divoox.',
      ejemplos: ['El Vigía', 'María', 'pasajera', '3:25 p. m.'],
      boton: {
        texto: 'Abrir el caso',
        url: 'https://divoox.com/es/gerente?vista=panico&panico={{1}}',
        ejemplo: 'https://divoox.com/es/gerente?vista=panico&panico=3f2a9c1e-ejemplo',
      },
    },
    {
      cuerpo:
        'Panic alert in {{1}}: {{2}}, the {{3}} on a ride, pressed the panic button at {{4}}. Open the case in your Divoox panel to see their answer, call them and message them through the Divoox channel.',
      ejemplos: ['Novi', 'Maria', 'rider', '3:25 PM'],
      boton: {
        texto: 'Open the case',
        url: 'https://divoox.com/manager?vista=panico&panico={{1}}',
        ejemplo: 'https://divoox.com/manager?vista=panico&panico=3f2a9c1e-sample',
      },
    },
  ),
  // ───────── Soporte (C-RESPUESTA-FUERA-DE-VENTANA): contesta lo que la persona nos preguntó.
  par(
    AVISO.respuestaSoporte,
    'soporte',
    {
      cuerpo:
        'Hola {{1}} 👋 Te respondemos lo que nos preguntaste en Soporte de Divoox: {{2}} Si necesitas algo más, responde a este mensaje.',
      ejemplos: [
        'María',
        'Tu cuenta y tu moto ya están aprobadas. Te avisamos apenas abra el servicio en tu ciudad.',
      ],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Here’s our answer to what you asked Divoox Support: {{2}} If you need anything else, reply to this message.',
      ejemplos: [
        'Maria',
        'Your account and your motorcycle are approved. We’ll let you know as soon as the service opens in your city.',
      ],
    },
  ),
  // ───────── Mototaxi y taxi
  par(
    AVISO.viajeAsignado,
    'viaje',
    {
      cuerpo:
        'Hola {{1}} 👋 Tu conductor {{2}} ya va en camino a tu punto de recogida en {{3}}, placa {{4}}. Llega en unos {{5}} minutos. Puedes seguirlo en el mapa desde la app de Divoox.',
      ejemplos: ['María', 'Carlos', 'una moto roja', 'ABC123', '4'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Your driver {{2}} is on the way to your pickup point in {{3}}, plate {{4}}. Arriving in about {{5}} minutes. You can follow them on the map in the Divoox app.',
      ejemplos: ['Maria', 'Carlos', 'a red car', 'ABC123', '4'],
    },
  ),
  par(
    AVISO.viajeLlego,
    'viaje',
    {
      cuerpo:
        'Hola {{1}} 👋 Tu conductor {{2}} ya llegó a tu punto de recogida. Si no lo ves, escríbele desde la app de Divoox.',
      ejemplos: ['María', 'Carlos'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Your driver {{2}} has arrived at your pickup point. If you can’t see them, message them from the Divoox app.',
      ejemplos: ['Maria', 'Carlos'],
    },
  ),
  par(
    AVISO.viajeTerminado,
    'viaje',
    {
      cuerpo:
        'Hola {{1}} 👋 Llegaste a tu destino. El total de tu viaje fue {{2}}. Puedes calificar a tu conductor desde la app de Divoox. Gracias por viajar con nosotros.',
      ejemplos: ['María', '2,50 USD'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 You’ve arrived at your destination. Your trip total was {{2}}. You can rate your driver in the Divoox app. Thanks for riding with us.',
      ejemplos: ['Maria', '$12.40'],
    },
  ),
  par(
    AVISO.viajeSinConductor,
    'viaje',
    {
      cuerpo:
        'Hola {{1}} 👋 No encontramos conductores cerca de tu punto de recogida en {{2}}, así que no se te cobró este viaje. Puedes pedirlo de nuevo en unos minutos desde la app de Divoox.',
      ejemplos: ['María', 'Centro'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 We couldn’t find drivers near your pickup point in {{2}}, so you weren’t charged for this trip. You can request it again in a few minutes in the Divoox app.',
      ejemplos: ['Maria', 'Downtown'],
    },
  ),
  // C-RECIBO-VIAJE: {{1}} nombre de pila, {{2}} fecha del viaje, {{3}} total. El PDF va arriba y el
  // botón abre el recibo (el final del enlace es su código secreto). Sale por su propio camino
  // (recibo/reciboWhatsapp.ts), solo si el pasajero lo pidió.
  par(
    AVISO.reciboViaje,
    'viaje',
    {
      cuerpo:
        'Hola {{1}}, este es el recibo de tu viaje del {{2}} en Divoox. Total: {{3}}. Abre el PDF para ver el detalle.',
      ejemplos: ['María', '26/12/2026, 14:05', '4,00 USD'],
      boton: {
        texto: 'Ver mi recibo',
        url: 'https://divoox.com/es/receipt/{{1}}',
        ejemplo: 'https://divoox.com/es/receipt/reciboEjemplo0000000000000000000000000000001',
      },
    },
    {
      cuerpo:
        'Hi {{1}}, here is the receipt for your Divoox ride on {{2}}. Total: {{3}}. Open the PDF to see the details.',
      ejemplos: ['Maria', '12/26/2026, 2:05 PM', '$14.50'],
      boton: {
        texto: 'View my receipt',
        url: 'https://divoox.com/receipt/{{1}}',
        ejemplo: 'https://divoox.com/receipt/reciboEjemplo0000000000000000000000000000001',
      },
    },
    false,
    true,
  ),
  // ───────── Envíos de persona a persona
  par(
    AVISO.envioRecogido,
    'envio',
    {
      cuerpo:
        'Hola {{1}} 👋 El paquete que envió {{2}} ya va en camino con el conductor {{3}}. Arriba está la foto que tomó al recogerlo. Puedes seguirlo desde la app de Divoox.',
      ejemplos: ['María', 'Ana', 'Carlos'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 The package sent by {{2}} is on the way with driver {{3}}. Above is the photo they took when picking it up. You can follow it in the Divoox app.',
      ejemplos: ['Maria', 'Ana', 'Carlos'],
    },
    true,
  ),
  // `divoox_envio_numero_entrega` (con el número de entrega) la rechazó Meta el 30 nov con
  // INCORRECT_CATEGORY: un número para dar en persona es verificación. El aviso al que recibe va sin
  // número; el número sale aparte por la plantilla de verificación ya aprobada (`divoox_codigo`).
  par(
    AVISO.envioVaParaTi,
    'envio',
    {
      cuerpo:
        'Hola {{1}} 👋 {{2}} te envió un paquete con Divoox y ya va en camino con el conductor {{3}}. En otro mensaje te llega el número que le das al conductor al recibirlo.',
      ejemplos: ['María', 'Ana', 'Carlos'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 {{2}} sent you a package with Divoox and it is on the way with driver {{3}}. In another message you will get the number you give the driver when you receive it.',
      ejemplos: ['Maria', 'Ana', 'Carlos'],
    },
  ),
  par(
    AVISO.envioEntregado,
    'envio',
    {
      cuerpo:
        'Hola {{1}} 👋 Tu paquete fue entregado a {{2}} a las {{3}}. Puedes ver el detalle en la app de Divoox.',
      ejemplos: ['María', 'Ana', '3:15 p. m.'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Your package was delivered to {{2}} at {{3}}. You can see the details in the Divoox app.',
      ejemplos: ['Maria', 'Ana', '3:15 PM'],
    },
  ),
  // ───────── Comida y Merchant
  par(
    AVISO.pedidoAceptado,
    'comida',
    {
      cuerpo:
        'Hola {{1}} 👋 {{2}} aceptó tu pedido. Estará listo en unos {{3}} minutos y te avisamos cuando vaya en camino.',
      ejemplos: ['María', 'Pizzería Ejemplo', '20'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 {{2}} accepted your order. It will be ready in about {{3}} minutes and we’ll let you know when it’s on the way.',
      ejemplos: ['Maria', 'Example Pizzeria', '20'],
    },
  ),
  par(
    AVISO.pedidoEnCamino,
    'comida',
    {
      cuerpo:
        'Hola {{1}} 👋 Tu pedido de {{2}} ya va en camino con {{3}}. Arriba está la foto que tomó al recogerlo. Puedes seguirlo desde la app de Divoox.',
      ejemplos: ['María', 'Pizzería Ejemplo', 'Carlos'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Your order from {{2}} is on the way with {{3}}. Above is the photo they took when picking it up. You can follow it in the Divoox app.',
      ejemplos: ['Maria', 'Example Pizzeria', 'Carlos'],
    },
    true,
  ),
  par(
    AVISO.pedidoEntregado,
    'comida',
    {
      cuerpo:
        'Hola {{1}} 👋 Tu pedido de {{2}} fue entregado. Buen provecho. Puedes calificarlo desde la app de Divoox.',
      ejemplos: ['María', 'Pizzería Ejemplo'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Your order from {{2}} was delivered. Enjoy your meal. You can rate it in the Divoox app.',
      ejemplos: ['Maria', 'Example Pizzeria'],
    },
  ),
  par(
    AVISO.pedidoCancelado,
    'comida',
    {
      cuerpo:
        'Hola {{1}} 👋 {{2}} no pudo tomar tu pedido y quedó cancelado. En la app de Divoox ves qué pasa con tu pago. Si tienes dudas, responde a este mensaje.',
      ejemplos: ['María', 'Pizzería Ejemplo'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 {{2}} couldn’t take your order and it was canceled. You can see what happens with your payment in the Divoox app. If you have any questions, reply to this message.',
      ejemplos: ['Maria', 'Example Pizzeria'],
    },
  ),
  // ───────── Logística (paquetes de empresa)
  par(
    AVISO.paqueteSaleHoy,
    'logistica',
    {
      cuerpo:
        'Hola {{1}} 👋 Tu paquete de {{2}} sale hoy a ruta con Divoox. Llega entre las {{3}}. Te avisamos cuando esté cerca.',
      ejemplos: ['María', 'Tienda Ejemplo', '2 y las 5 p. m.'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Your package from {{2}} goes out for delivery today with Divoox. It arrives between {{3}}. We’ll let you know when it’s close.',
      ejemplos: ['Maria', 'Example Store', '2 and 5 PM'],
    },
  ),
  par(
    AVISO.paqueteCerca,
    'logistica',
    {
      cuerpo:
        'Hola {{1}} 👋 Tu paquete de {{2}} está cerca: faltan {{3}} paradas para llegar a ti. Ten a mano a quien lo va a recibir.',
      ejemplos: ['María', 'Tienda Ejemplo', '3'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Your package from {{2}} is close: {{3}} stops left before it reaches you. Please have someone ready to receive it.',
      ejemplos: ['Maria', 'Example Store', '3'],
    },
  ),
  par(
    AVISO.paqueteEntregado,
    'logistica',
    {
      cuerpo:
        'Hola {{1}} 👋 Tu paquete de {{2}} fue entregado a las {{3}}. Arriba está la foto de la entrega. Si algo no está bien, responde a este mensaje.',
      ejemplos: ['María', 'Tienda Ejemplo', '3:15 p. m.'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Your package from {{2}} was delivered at {{3}}. Above is the delivery photo. If something isn’t right, reply to this message.',
      ejemplos: ['Maria', 'Example Store', '3:15 PM'],
    },
    true,
  ),
  // ───────── Saldo (0.46): cargas, regalos y ventas del Punto Divoox
  par(
    AVISO.saldoCargado,
    'saldo',
    {
      cuerpo:
        'Hola {{1}} 👋 Se cargaron {{2}} a tu saldo de Divoox por {{3}}. Tu saldo ahora es {{4}}. Si no reconoces este movimiento, responde a este mensaje.',
      ejemplos: ['María', '5,00 USD', 'una recarga en un Punto Divoox', '7,50 USD'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 {{2}} was added to your Divoox balance for {{3}}. Your balance is now {{4}}. If you don’t recognize this transaction, reply to this message.',
      ejemplos: ['Maria', '$5.00', 'a top-up at a Divoox Point', '$7.50'],
    },
  ),
  // ───────── Apertura de ciudad (C-ESPERA-APERTURA): lo pidió al anotarse en la lista de espera.
  par(
    AVISO.ciudadAbierta,
    'comida',
    {
      cuerpo:
        'Hola {{1}} 👋 Divoox ya está disponible en {{2}}, la ciudad donde nos pediste que te avisáramos. Abre la app de Divoox cuando quieras hacer tu primer pedido.',
      ejemplos: ['María', 'Caja Seca'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Divoox is now available in {{2}}, the city where you asked us to let you know. Open the Divoox app whenever you want to place your first order.',
      ejemplos: ['Maria', 'Caja Seca'],
    },
  ),
  // C-PLANTILLA-UTILITY: el aviso que la persona misma pidió, dicho como respuesta a su pedido.
  par(
    AVISO.avisoCiudadPedido,
    'viaje',
    {
      cuerpo:
        'Hola {{1}}, este es el aviso que pediste en Divoox: el servicio ya funciona en {{2}}. Puedes hacer tu pedido desde la app de Divoox.',
      ejemplos: ['María', 'Ciudad Ejemplo'],
    },
    {
      cuerpo:
        'Hi {{1}}, this is the alert you requested on Divoox: the service now works in {{2}}. You can place your order in the Divoox app.',
      ejemplos: ['Maria', 'Example City'],
    },
  ),
  // ───────── Conductores (0.5b-2 y 0.5b-3)
  par(
    AVISO.llamadoConectarse,
    'conductor',
    {
      cuerpo:
        'Hola {{1}} 👋 En este momento hay muchos pedidos en {{2}} y pocos conductores conectados. Si estás disponible, abre Divoox Driver y conéctate. Puedes dejar de recibir estos avisos desde tu perfil.',
      ejemplos: ['María', 'Centro'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Right now there are many requests in {{2}} and few drivers online. If you’re available, open Divoox Driver and go online. You can stop these alerts from your profile.',
      ejemplos: ['Maria', 'Downtown'],
    },
  ),
  // C-SIN-CONDUCTORES-CERCA (6 dic 2026, Richard): textos IDÉNTICOS a los creados en Meta
  // (scripts/whatsapp/crear-plantillas-cliente-cerca.mjs). {{1}} = km aproximados.
  par(
    AVISO.clienteCerca,
    'conductor',
    {
      cuerpo:
        'Camila de Divoox: hay un cliente esperando un viaje cerca de ti, a unos {{1}} km. Abre Divoox Driver y conéctate para recibirlo.',
      ejemplos: ['2'],
    },
    {
      cuerpo:
        'Camila from Divoox: a rider is waiting for a trip near you, about {{1}} km away. Open Divoox Driver and go online to get it.',
      ejemplos: ['2'],
    },
  ),
  par(
    AVISO.clienteCercaActualiza,
    'conductor',
    {
      cuerpo:
        'Camila de Divoox: hay un cliente esperando un viaje cerca de ti, a unos {{1}} km. Abre Divoox Driver y conéctate para recibirlo. Actualiza Divoox Driver desde Play Store para recibir los viajes aunque la app esté cerrada: https://play.google.com/store/apps/details?id=com.windoce.tumbite.driver',
      ejemplos: ['2'],
    },
    {
      cuerpo:
        'Camila from Divoox: a rider is waiting for a trip near you, about {{1}} km away. Open Divoox Driver and go online to get it. Update Divoox Driver from the Play Store to get trips even when the app is closed: https://play.google.com/store/apps/details?id=com.windoce.tumbite.driver',
      ejemplos: ['2'],
    },
  ),
  // C-PLANTILLA-UTILITY: textos IDÉNTICOS a los creados en Meta el 6 dic 2026 (UTILITY).
  par(
    AVISO.viajeCerca,
    'conductor',
    {
      cuerpo:
        'Tu cuenta de conductor Divoox: hay una solicitud de viaje a unos {{1}} km de tu ubicación. Conéctate en Divoox Driver para aceptarla.',
      ejemplos: ['2'],
    },
    {
      cuerpo:
        'Your Divoox driver account: there is a trip request about {{1}} km from your location. Go online in Divoox Driver to accept it.',
      ejemplos: ['2'],
    },
  ),
  par(
    AVISO.viajeCercaVersion,
    'conductor',
    {
      cuerpo:
        'Tu cuenta de conductor Divoox: hay una solicitud de viaje a unos {{1}} km de tu ubicación. Conéctate en Divoox Driver para aceptarla. Tu versión de la app no recibe solicitudes con la app cerrada; actualízala en Play Store.',
      ejemplos: ['2'],
    },
    {
      cuerpo:
        'Your Divoox driver account: there is a trip request about {{1}} km from your location. Go online in Divoox Driver to accept it. Your app version does not get requests while closed; update it in the Play Store.',
      ejemplos: ['2'],
    },
  ),
  par(
    AVISO.bonoMeta,
    'conductor',
    {
      cuerpo:
        'Hola {{1}} 👋 Cumpliste la meta {{2}} y se cargó tu bono de {{3}} a tu saldo de Divoox. Puedes verlo en Ganancias, dentro de la app.',
      ejemplos: ['María', '20 viajes esta semana', '5,00 USD'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 You reached the goal {{2}} and your {{3}} bonus was added to your Divoox balance. You can see it in Earnings, in the app.',
      ejemplos: ['Maria', '20 trips this week', '$5.00'],
    },
  ),
  // C-PLANTILLA-UTILITY: la misma noticia, sin «bono» (Meta la lee como promoción).
  par(
    AVISO.metaCumplida,
    'conductor',
    {
      cuerpo:
        'Hola {{1}}, cumpliste la meta {{2}} y se acreditaron {{3}} en tu saldo de Divoox. Puedes verlo en Ganancias, dentro de la app.',
      ejemplos: ['María', '20 viajes esta semana', '5,00 USD'],
    },
    {
      cuerpo:
        'Hi {{1}}, you reached the goal {{2}} and {{3}} was credited to your Divoox balance. You can see it in Earnings, in the app.',
      ejemplos: ['Maria', '20 trips this week', '$5.00'],
    },
  ),
  // ───────── Un viaje, un conductor (C-UN-VIAJE-UN-CONDUCTOR, 6 dic 2026): solo cuando su celular no
  // tiene avisos activos de Divoox Driver; si los tiene, el aviso va por la app. Ninguno quita nada
  // por falta de señal: el primero solo informa y el segundo sale cuando el pasajero canceló o pidió
  // otro conductor.
  par(
    AVISO.conductorSiguesEnCamino,
    'conductor',
    {
      cuerpo:
        'Hola {{1}} 👋 ¿Sigues en camino? No recibimos tu ubicación. El viaje sigue siendo tuyo: cuando vuelva la señal, abre Divoox Driver para que el pasajero te vea.',
      ejemplos: ['María'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 Are you still on your way? We’re not getting your location. The trip is still yours: when your signal is back, open Divoox Driver so the rider can see you.',
      ejemplos: ['Maria'],
    },
  ),
  par(
    AVISO.conductorCarreraYaNoEsTuya,
    'conductor',
    {
      cuerpo:
        'Hola {{1}} 👋 Esta carrera ya no es tuya, no vayas a la recogida. {{2}} Quedas libre para recibir otros viajes en Divoox Driver.',
      ejemplos: ['María', 'El pasajero canceló.'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 This trip is no longer yours, don’t go to the pickup. {{2}} You can take other trips in Divoox Driver.',
      ejemplos: ['Maria', 'The rider canceled.'],
    },
  ),
  // ───────── Agentes Divoox (C-AGENTE-SOLO-CELULAR)
  par(
    AVISO.agenteBienvenida,
    'saldo',
    {
      cuerpo:
        'Hola {{1}} 👋 Ya vendes saldo como Gerente de Zona de Divoox en {{2}}. Abre tu panel desde tu celular en divoox.com/es/gerente, escribe tu número y sigue los pasos para crear tu PIN de 4 números. Ahí vendes saldo y pagas ganancias a los conductores.',
      ejemplos: ['María', 'El Vigía'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 You now sell balance as Divoox Zone Manager in {{2}}. Open your panel on your phone at divoox.com/manager, enter your number and follow the steps to create your 4-digit PIN. That’s where you sell balance and pay drivers their earnings.',
      ejemplos: ['Maria', 'Novi'],
    },
  ),
  // C-OPERACIONES-BIENVENIDA (12 dic 2026): sin ella, un número mal escrito quedaba en silencio.
  par(
    AVISO.operacionesBienvenida,
    'saldo',
    {
      cuerpo:
        'Hola {{1}} 👋 {{2}} te agregó como Gerente de Operaciones de Divoox en {{3}}. Abre tu panel desde tu celular en divoox.com/es/gerente, escribe este mismo número y sigue los pasos para crear tu PIN de 4 números.',
      ejemplos: ['Carlos', 'María', 'El Vigía'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 {{2}} added you as a Divoox Operations Manager in {{3}}. Open your panel on your phone at divoox.com/manager, enter this same number and follow the steps to create your 4-digit PIN.',
      ejemplos: ['Carlos', 'Maria', 'Novi'],
    },
  ),
  // ───────── Comercios (C-COMERCIOS-REVISOR)
  par(
    AVISO.comercioFalta,
    'comida',
    {
      cuerpo:
        'Hola {{1}} 👋 Revisamos {{2}} en Divoox y para aprobarlo solo nos falta: {{3}}. Complétalo en la app Divoox Merchant o en divoox.com/panel y lo aprobamos enseguida.',
      ejemplos: ['María', 'Pizzería Central', 'la foto de portada del comercio'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 We reviewed {{2}} on Divoox and to approve it we only need: {{3}}. Add it in the Divoox Merchant app or at divoox.com/panel and we will approve it right away.',
      ejemplos: ['Maria', 'Central Pizza', 'your cover photo'],
    },
  ),
  // C-COMERCIO-SIN-CARTA (25 dic 2026): transaccional, sobre SU comercio ya aprobado. Sin promoción.
  par(
    AVISO.comercioCarta,
    'comida',
    {
      cuerpo:
        'Hola {{1}} 👋 {{2}} ya está aprobado en Divoox, pero todavía no tiene platos cargados y los clientes no lo pueden ver. Sube tus primeros platos con su precio en la app Divoox Merchant o en divoox.com/panel. Si quieres que carguemos tu carta por ti, responde este mensaje.',
      ejemplos: ['María', 'Pizzería Central'],
    },
    {
      cuerpo:
        'Hi {{1}} 👋 {{2}} is approved on Divoox, but it has no dishes yet and customers cannot see it. Add your first dishes with their price in the Divoox Merchant app or at divoox.com/panel. If you want us to load your menu for you, reply to this message.',
      ejemplos: ['Maria', 'Central Pizza'],
    },
  ),
  // ───────── La cuenta (C-CODIGO-LLEGA, 6 dic 2026)
  // Habla de SU cuenta y lleva un botón al enlace de la app (o la web) en la pantalla de confirmar.
  // Sin «código» ni números en el texto (Meta lo leería como AUTENTICACIÓN). El final del enlace es
  // `app` (clientes) o `driver` (conductores): divoox.com/app y divoox.com/driver abren la app si está
  // instalada (C-ENLACES-ABREN-APP) y la web si no.
  par(
    AVISO.verificarCelular,
    'cuenta',
    {
      cuerpo: 'Hola {{1}}, para usar Divoox confirma tu celular con un toque 👇',
      ejemplos: ['María'],
      boton: {
        texto: 'Confirmar mi celular',
        url: 'https://divoox.com/{{1}}',
        ejemplo: 'https://divoox.com/app',
      },
    },
    {
      cuerpo:
        'Hi {{1}}, the phone number on your Divoox account is not confirmed yet. Tap the button to confirm it.',
      ejemplos: ['Maria'],
      boton: {
        texto: 'Confirm my phone',
        url: 'https://divoox.com/{{1}}',
        ejemplo: 'https://divoox.com/app',
      },
    },
  ),
  // La variante que Meta sí aprobó como UTILITY en los dos idiomas (7 dic 2026): la vieja en español
  // quedó como promoción y el botón del equipo no mandaba nada.
  par(
    AVISO.confirmarCuenta,
    'cuenta',
    {
      cuerpo:
        'Hola {{1}}, tu cuenta Divoox está casi lista. Falta confirmar este celular para completar tu registro.',
      ejemplos: ['María'],
      boton: {
        texto: 'Confirmar celular',
        url: 'https://divoox.com/{{1}}',
        ejemplo: 'https://divoox.com/app',
      },
    },
    {
      cuerpo:
        'Hi {{1}}, your Divoox account is almost ready. Confirm this phone number to complete your sign-up.',
      ejemplos: ['Maria'],
      boton: {
        texto: 'Confirm phone',
        url: 'https://divoox.com/{{1}}',
        ejemplo: 'https://divoox.com/app',
      },
    },
  ),
  // ───────── C-TRABADAS-AUTO (11 dic 2026, Richard: «que se envíe por nuestro propio WhatsApp… como una
  // plantilla»). El aviso al conductor que puede trabajar y no trabaja, uno por causa, con el paso
  // exacto. Hablan SOLO del estado de su cuenta (UTILIDAD), firma el equipo de Divoox y todas terminan
  // invitando a responder: la respuesta la atiende Camila. {{1}} = su primer nombre. Sin la palabra
  // «oferta» (Meta la lee como promoción): se dice «solicitudes de viaje».
  par(
    AVISO.trabadaSolicitudes,
    'conductor',
    {
      cuerpo:
        'Hola {{1}}, te escribe el equipo de Divoox. Te llegaron varias solicitudes de viaje seguidas y vencieron sin respuesta, por eso tu cuenta pasó a desconectada. Abre Divoox Driver, revisa que las notificaciones estén permitidas y con sonido, y toca «Conectarse». Si necesitas ayuda, responde a este mensaje.',
      ejemplos: ['María'],
    },
    {
      cuerpo:
        'Hi {{1}}, this is the Divoox team. Several trip requests in a row reached you and expired with no answer, so your account was set to offline. Open Divoox Driver, make sure notifications are allowed with sound, and tap “Go online”. If you need help, reply to this message.',
      ejemplos: ['Maria'],
    },
  ),
  par(
    AVISO.trabadaActualiza,
    'conductor',
    {
      cuerpo:
        'Hola {{1}}, te escribe el equipo de Divoox. Tu versión de Divoox Driver es antigua. Esto puede afectar los avisos de viaje. Actualízala en la tienda de tu celular, ábrela y toca «Conectarse». Si necesitas ayuda, responde a este mensaje. Responde BAJA para cancelar estos avisos.',
      ejemplos: ['María'],
    },
    {
      cuerpo:
        'Hi {{1}}, this is the Divoox team. Your version of Divoox Driver is out of date. This may affect trip alerts. Update it in your phone’s store, open it and tap “Go online”. If you need help, reply to this message. Reply STOP to cancel these alerts.',
      ejemplos: ['Maria'],
    },
  ),
  par(
    AVISO.trabadaAvisos,
    'conductor',
    {
      cuerpo:
        'Hola {{1}}, te escribe el equipo de Divoox. No vemos un celular registrado para recibir avisos de Divoox Driver. Abre la app y toca «Permitir»; si no te lo pide, activa las notificaciones en los ajustes del celular. Si necesitas ayuda, responde a este mensaje. Responde BAJA para cancelar estos avisos.',
      ejemplos: ['María'],
    },
    {
      cuerpo:
        'Hi {{1}}, this is the Divoox team. We could not find a phone registered for Divoox Driver alerts. Open the app and tap “Allow”; if it doesn’t ask, turn them on in your phone settings. If you need help, reply to this message. Reply STOP to cancel these alerts.',
      ejemplos: ['Maria'],
    },
  ),
  par(
    AVISO.trabadaConectate,
    'conductor',
    {
      cuerpo:
        'Hola {{1}}, te escribe el equipo de Divoox. Tu cuenta de conductor ya está aprobada. Para empezar, abre Divoox Driver, permite la ubicación y las notificaciones, y toca «Conectarse». Si necesitas ayuda, responde a este mensaje.',
      ejemplos: ['María'],
    },
    {
      cuerpo:
        'Hi {{1}}, this is the Divoox team. Your driver account is approved. To start, open Divoox Driver, allow location and notifications, and tap “Go online”. If you need help, reply to this message.',
      ejemplos: ['Maria'],
    },
  ),
  par(
    AVISO.trabadaSinConexion,
    'conductor',
    {
      cuerpo:
        'Hola {{1}}, te escribe el equipo de Divoox. Tu cuenta de conductor sigue activa, pero hace varios días que no registramos una conexión tuya. Si algo en la app no te deja conectarte, responde a este mensaje y te ayudamos.',
      ejemplos: ['María'],
    },
    {
      cuerpo:
        'Hi {{1}}, this is the Divoox team. Your driver account is still active, but we haven’t seen you go online in the last few days. If something in the app keeps you from going online, reply to this message and we’ll help.',
      ejemplos: ['Maria'],
    },
  ),
  par(
    AVISO.trabadaViaje,
    'conductor',
    {
      cuerpo:
        'Hola {{1}}, te escribe el equipo de Divoox. Tu cuenta tiene un viaje abierto desde hace varias horas y mientras siga abierto no recibes otros. Si ya lo terminaste, ciérralo en Divoox Driver. Si no se hizo, responde a este mensaje y lo cerramos.',
      ejemplos: ['María'],
    },
    {
      cuerpo:
        'Hi {{1}}, this is the Divoox team. Your account has a trip that has been open for several hours, and while it stays open you won’t get other trips. If you already finished it, close it in Divoox Driver. If it didn’t happen, reply to this message and we’ll close it.',
      ejemplos: ['Maria'],
    },
  ),
  par(
    AVISO.papelesPlazo,
    'conductor',
    {
      cuerpo:
        'Hola {{1}}, te escribe el equipo de Divoox. Te quedan {{2}} día(s) para subir los papeles de tu vehículo en Divoox Driver: abre «Tus papeles» y sube el registro y el seguro. Pasado ese plazo tu cuenta deja de recibir viajes. Si necesitas ayuda, responde este mensaje.',
      ejemplos: ['María', '5'],
    },
    {
      cuerpo:
        'Hi {{1}}, this is the Divoox team. You have {{2}} day(s) left to upload your vehicle documents in Divoox Driver: open “Your documents” and upload the registration and the insurance. After that your account stops receiving trips. If you need help, reply to this message.',
      ejemplos: ['Maria', '5'],
    },
  ),
  par(
    AVISO.papelesVencido,
    'conductor',
    {
      cuerpo:
        'Hola {{1}}, te escribe el equipo de Divoox. Terminó tu plazo para subir los papeles de tu vehículo y tu cuenta no recibe viajes por ahora. Abre Divoox Driver, entra en «Tus papeles» y sube el registro y el seguro: los revisamos enseguida y vuelves a trabajar. Si necesitas ayuda, responde este mensaje.',
      ejemplos: ['María'],
    },
    {
      cuerpo:
        'Hi {{1}}, this is the Divoox team. Your deadline to upload your vehicle documents ended and your account is not receiving trips for now. Open Divoox Driver, go to “Your documents” and upload the registration and the insurance: we review them right away and you are back to work. If you need help, reply to this message.',
      ejemplos: ['Maria'],
    },
  ),
];

/**
 * C-PLANTILLA-UTILITY (6 dic 2026, orden de Richard): la variante UTILITY que reemplaza a cada
 * plantilla vieja. Al mandar, si la variante ya está aprobada como UTILITY se usa ella; si no, la
 * vieja (que solo sale si sigue siendo UTILITY). Cuando la variante esté aprobada en los dos idiomas,
 * la vieja se puede borrar de aquí y de `LEGADO_CON_PALABRA_PROHIBIDA`.
 */
export const REEMPLAZO_UTILITY: Readonly<Partial<Record<NombreAviso, NombreAviso>>> = {
  [AVISO.bonoMeta]: AVISO.metaCumplida,
  [AVISO.ciudadAbierta]: AVISO.avisoCiudadPedido,
  [AVISO.verificarCelular]: AVISO.confirmarCuenta,
};

/**
 * Las ÚNICAS viejas que todavía llevan una palabra prohibida (C-PLANTILLA-UTILITY). Se quedan solo
 * como respaldo mientras Meta aprueba su variante. Esta lista no crece: el candado lo exige.
 */
export const LEGADO_CON_PALABRA_PROHIBIDA: readonly string[] = [AVISO.bonoMeta];

/** Todas, por idioma (español `es`, inglés `en_US`). */
export const PLANTILLAS_AVISOS: readonly PlantillaAviso[] = PARES.flatMap((p) => [
  { ...p.es, idioma: 'es' as const },
  { ...p.en, idioma: 'en_US' as const },
]);

/** La plantilla de un aviso en el idioma de la persona (inglés para todo lo que no es español). */
export function plantillaAviso(nombre: NombreAviso, idioma: 'es' | 'en'): PlantillaAviso {
  const meta = idioma === 'es' ? 'es' : 'en_US';
  const p = PLANTILLAS_AVISOS.find((x) => x.nombre === nombre && x.idioma === meta);
  if (!p) throw new Error(`plantilla desconocida: ${nombre}`);
  return p;
}

/** Cuántas variables usa el cuerpo ({{1}}…{{n}}). */
export const variablesDe = (cuerpo: string) => new Set(cuerpo.match(/\{\{\d+\}\}/g) ?? []).size;

/** El texto exacto que verá la persona (historial y vista previa). */
export function textoAviso(p: PlantillaAviso, valores: readonly string[]) {
  return p.cuerpo.replace(/\{\{(\d+)\}\}/g, (_, n: string) => valores[Number(n) - 1] ?? '');
}

/** Lo que se manda a Meta para CREARLA. `muestra`: el identificador de la foto o del PDF de muestra. */
export function creacionAvisoEnMeta(p: PlantillaAviso, muestra?: string) {
  return {
    name: p.nombre,
    language: p.idioma,
    category: p.categoria,
    parameter_format: 'positional',
    components: [
      ...(p.imagen || p.documento
        ? [
            {
              type: 'HEADER',
              format: p.documento ? 'DOCUMENT' : 'IMAGE',
              example: { header_handle: [muestra ?? ''] },
            },
          ]
        : []),
      { type: 'BODY', text: p.cuerpo, example: { body_text: [[...p.ejemplos]] } },
      ...(p.boton
        ? [
            {
              type: 'BUTTONS',
              buttons: [
                { type: 'URL', text: p.boton.texto, url: p.boton.url, example: [p.boton.ejemplo] },
              ],
            },
          ]
        : []),
    ],
  };
}

/** Lo que se manda a Meta para ENVIARLA. `imagen`: el enlace público de la foto (si la lleva). */
export function envioAvisoEnMeta(
  p: PlantillaAviso,
  para: string,
  valores: readonly string[],
  imagen?: string | null,
  /** C-CODIGO-LLEGA: el final del enlace del botón (lo que va en su `{{1}}`). */
  finalEnlace?: string,
  /** C-RECIBO-VIAJE: el PDF de arriba (enlace público que baja Meta y el nombre del archivo). */
  pdf?: { enlace: string; nombre: string },
) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: para.replace(/\D/g, ''),
    type: 'template',
    template: {
      name: p.nombre,
      language: { code: p.idioma },
      components: [
        ...(p.imagen && imagen
          ? [{ type: 'header', parameters: [{ type: 'image', image: { link: imagen } }] }]
          : []),
        ...(p.documento && pdf
          ? [
              {
                type: 'header',
                parameters: [
                  { type: 'document', document: { link: pdf.enlace, filename: pdf.nombre } },
                ],
              },
            ]
          : []),
        { type: 'body', parameters: valores.map((text) => ({ type: 'text', text })) },
        ...(p.boton && finalEnlace
          ? [
              {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [{ type: 'text', text: finalEnlace }],
              },
            ]
          : []),
      ],
    },
  };
}

/**
 * C-PLANTILLA-UTILITY (6 dic 2026): qué plantilla sale para un aviso. Si tiene variante UTILITY
 * (`REEMPLAZO_UTILITY`) y Meta ya la aprobó como UTILITY, sale la variante; si no, la vieja, solo si
 * sigue aprobada como UTILITY. Ninguna aprobada → null (no se manda nada como marketing).
 */
export async function plantillaParaMandar<E>(
  aviso: NombreAviso,
  idioma: 'es' | 'en',
  estadoDe: (d: PlantillaAviso) => Promise<E>,
  usable: (e: E) => boolean,
): Promise<PlantillaAviso | null> {
  const otra = new Map(Object.entries(REEMPLAZO_UTILITY)).get(aviso);
  if (otra) {
    const variante = plantillaAviso(otra, idioma);
    if (usable(await estadoDe(variante))) return variante;
  }
  const vieja = plantillaAviso(aviso, idioma);
  return usable(await estadoDe(vieja)) ? vieja : null;
}
