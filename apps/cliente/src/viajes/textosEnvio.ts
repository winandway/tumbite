/**
 * C-PAQUETE-SIN-PIEZAS-AJENAS (30 dic 2026): los textos de Envíos y de los filtros de comida y tiendas.
 * Viven aparte porque la app de clientes de iPhone solo lleva viajes: allí este archivo no viaja (lo
 * quita `SOLO_VIAJES` en `textos.ts`). En Android y en la web todo se ve igual que siempre.
 */
export const TEXTOS_ENVIO = {
  es: {
    tituloEnvios: 'Envíos',
    paqueteQue: '¿Qué envías?',
    paqueteQueEjemplo: 'Por ejemplo: llaves, documentos, un regalo',
    paqueteValor: 'Valor aproximado',
    // C-ENVIO-A-NOMBRE-DE (17 dic 2026): lo que el conductor dice en la tienda.
    aNombreDe: 'Compra o paquete a nombre de',
    // C-ENVIO-TAMANO (14 nov 2026).
    paqueteTamano: 'Tamaño del paquete',
    tamanos: { sobre: 'Sobre', pequeno: 'Pequeño', mediano: 'Mediano', grande: 'Grande' },
    tamanoAyuda: {
      sobre: 'Documentos o llaves. Lo lleva cualquier conductor.',
      pequeno: 'Cabe en una mochila. Lo lleva cualquier conductor.',
      mediano: 'Una caja mediana. Va en carro o en moto con cajón.',
      grande: 'Una caja grande o pesada. Solo va en carro.',
    },
    destinatarioNombre: 'Nombre de quien recibe',
    destinatarioTelefono: 'Celular de quien recibe',
    sinProhibidos: 'No envío nada prohibido (alcohol, medicinas, armas, dinero en efectivo)',
    pedirEnvio: 'Enviar',
    pinEntrega: 'PIN de entrega',
    pinEntregaAyuda:
      'Le llega a quien recibe. Si no está, pásalo por WhatsApp a quien reciba por él. No vence y se usa una sola vez.',
    compartirPin: 'Compartir el PIN',
    mensajePin: (pin: string) =>
      `Tu PIN de entrega de Divoox es ${pin}. Díselo al conductor al recibir el paquete.`,
    entregadoEl: (cuando: string) => `Entregado el ${cuando}. El PIN ya se usó.`,
    paraQuien: 'Para',
    recogidaEnvio: 'Dónde recogemos el paquete',
    destinoEnvio: '¿A dónde lo llevamos?',
    avisoEnvio:
      'Algo que quepa en el maletero de un carro mediano. Quien recibe tendrá un PIN de entrega; si no está, otra persona puede recibirlo con él.',
    faltaProhibidos: 'Marca la casilla para confirmar que no envías nada prohibido.',
    faltaDatosEnvio: 'Completa qué envías y el nombre y celular de quien recibe.',
    // C-ENVIO-TEXTOS (14 nov 2026, todos los países): en un envío cada pantalla habla del paquete.
    envio: {
      buscando: 'Buscando un conductor para tu paquete…',
      asignado: 'Tu conductor va a recoger el paquete',
      llego: 'Tu conductor llegó a recoger el paquete',
      enCurso: 'Tu paquete va en camino',
      terminado: 'Entregamos tu paquete',
      cancelado: 'Cancelaste el envío',
      noShow: 'El envío se cerró porque no te encontramos en el punto de recogida',
      codigo: 'Tu código para entregar el paquete',
      codigoAyuda: 'Díselo a tu conductor cuando recoja el paquete. No lo compartas por mensaje.',
      destinoEn: (n: number) => `El paquete llega en unos ${n} min`,
      destinoALas: (h: string, n: number) => `El paquete llega a las ${h} · faltan ${n} min`,
      cargoCobrado: 'Se cobrará en tu próximo envío o viaje:',
      compartir: 'Compartir mi envío',
      compartirMensaje: 'Sigue mi envío en Divoox en vivo:',
      calificar: '¿Cómo estuvo tu envío?',
      gracias: '¡Gracias por calificar tu envío!',
      propinaEnMano: 'Si quieres dejar propina, dásela a tu conductor al recoger el paquete.',
    },
    vehiculoEnvio: 'Envío',
    cancelarEnvio: 'Cancelar el envío',
    reservadoEnvio: 'Tu envío quedó programado',
  },
  en: {
    tituloEnvios: 'Delivery',
    paqueteQue: 'What are you sending?',
    paqueteQueEjemplo: 'For example: keys, documents, a gift',
    paqueteValor: 'Approximate value',
    aNombreDe: 'Purchase or package is under the name of',
    paqueteTamano: 'Package size',
    tamanos: { sobre: 'Envelope', pequeno: 'Small', mediano: 'Medium', grande: 'Large' },
    tamanoAyuda: {
      sobre: 'Documents or keys. Any driver can take it.',
      pequeno: 'Fits in a backpack. Any driver can take it.',
      mediano: 'A medium box. Goes by car or by motorcycle with a delivery box.',
      grande: 'A large or heavy box. Car only.',
    },
    destinatarioNombre: 'Recipient’s name',
    destinatarioTelefono: 'Recipient’s mobile number',
    sinProhibidos: 'I’m not sending anything prohibited (alcohol, medication, weapons, cash)',
    pedirEnvio: 'Send',
    pinEntrega: 'Delivery PIN',
    pinEntregaAyuda:
      'The recipient gets it by text. If they’re away, send it on WhatsApp to whoever receives for them. It never expires and works once.',
    compartirPin: 'Share the PIN',
    mensajePin: (pin: string) =>
      `Your Divoox delivery PIN is ${pin}. Tell it to the driver when you receive the package.`,
    entregadoEl: (cuando: string) => `Delivered on ${cuando}. The PIN has been used.`,
    paraQuien: 'To',
    recogidaEnvio: 'Where we pick up the package',
    destinoEnvio: 'Where are we taking it?',
    avisoEnvio:
      'Something that fits in the trunk of a midsize car. The recipient gets a delivery PIN; if they’re away, someone else can receive with it.',
    faltaProhibidos: 'Check the box to confirm you’re not sending anything prohibited.',
    faltaDatosEnvio: 'Fill in what you’re sending and the recipient’s name and phone.',
    envio: {
      buscando: 'Looking for a driver for your package…',
      asignado: 'Your driver is on the way to pick up the package',
      llego: 'Your driver is here to pick up the package',
      enCurso: 'Your package is on its way',
      terminado: 'Your package was delivered',
      cancelado: 'You canceled the delivery',
      noShow: 'The delivery was closed because we couldn’t find you at the pickup point',
      codigo: 'Your code to hand over the package',
      codigoAyuda: 'Tell it to your driver at pickup. Don’t share it by message.',
      destinoEn: (n: number) => `The package arrives in about ${n} min`,
      destinoALas: (h: string, n: number) => `The package arrives at ${h} · ${n} min left`,
      cargoCobrado: 'It will be charged on your next delivery or ride:',
      compartir: 'Share my delivery',
      compartirMensaje: 'Follow my Divoox delivery live:',
      calificar: 'How was your delivery?',
      gracias: 'Thanks for rating your delivery!',
      propinaEnMano: 'If you’d like to leave a tip, hand it to your driver at pickup.',
    },
    vehiculoEnvio: 'Delivery',
    cancelarEnvio: 'Cancel delivery',
    reservadoEnvio: 'Your delivery is scheduled',
  },
};

/** Los filtros de «Mis viajes y pedidos». */
export const TEXTOS_CHIPS = {
  es: { chipComida: 'Comida', chipTiendas: 'Tiendas', chipComidaTiendas: 'Comida y tiendas' },
  en: { chipComida: 'Food', chipTiendas: 'Stores', chipComidaTiendas: 'Food and stores' },
};
