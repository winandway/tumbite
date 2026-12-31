import { CORREOS_SOPORTE } from '@tumbite/compartido';
import type { Idioma } from '@tumbite/compartido';

/** Textos de la landing y las páginas legales, en los dos idiomas. */
// C-SOPORTE-UN-BUZON: el buzón de soporte de la app Divoox (clientes).
export const CONTACTO = CORREOS_SOPORTE.divoox;

const es = {
  menu: {
    comensales: 'Pedir',
    restaurantes: 'Comercios',
    repartidores: 'Repartidores',
    flex: 'Flex',
    como: 'Cómo funciona',
    calculadora: 'Calculadora',
    docs: 'Docs',
    panel: 'Panel',
  },
  acciones: {
    comensal: {
      titulo: 'Pide hoy desde la web',
      texto:
        'Crea tu cuenta gratis en un minuto y pide desde el navegador. En Android, baja la app Divoox de Google Play; en iPhone, agrégala a tu pantalla de inicio desde Safari y se abre como una app.',
      boton: 'Pedir ahora',
    },
    restaurante: {
      titulo: 'Abre tu comercio en Divoox',
      texto:
        'Crea tu cuenta de Divoox Merchant, sube tu menú o tu catálogo y empieza a recibir pedidos. Sin permanencia.',
      boton: 'Crear mi cuenta de comercio',
    },
    // C-TIENDAS-CATALOGO: las tiendas suben su catálogo antes del lanzamiento.
    tienda: {
      titulo: '¿Tienes un supermercado, una farmacia o una tienda?',
      texto:
        'Sube ya tu catálogo con una planilla o con el código de barras: supermercados, farmacias, licorerías, ferreterías y más. Tus clientes verán tu tienda por pasillos, buscarán tus productos y elegirán qué hacer si falta algo. Las tiendas abren ciudad por ciudad: te avisamos cuando la tuya pueda vender en tu zona.',
      boton: 'Subir mis productos',
      guia: 'Cómo subir el catálogo',
    },
    repartidor: {
      titulo: 'Empieza a conducir',
      texto:
        'Crea tu cuenta en Divoox Driver, verifica tu identidad, registra tu moto o tu carro y únete al equipo del Gerente de Zona de tu ciudad.',
      boton: 'Crear mi cuenta de conductor',
    },
  },
  hero: {
    etiqueta: 'Viajes, envíos y comida',
    titulo: 'Tu ciudad, en una sola app.',
    texto:
      'Pide moto o carro con el precio fijo antes de subir, envía lo que necesites y recibe tu comida en la puerta.',
    pedir: 'Quiero viajar o pedir',
    restaurante: 'Tengo un negocio',
    repartir: 'Quiero conducir',
    publicos: ['Clientes', 'Negocios', 'Conductores'],
    entradas: [
      [
        'Quiero viajar o pedir',
        'Moto, carro, envíos y comida, con el precio claro antes de pedir.',
        'Crear mi cuenta',
      ],
      [
        'Tengo un negocio',
        'Restaurantes, mercados, farmacias y tiendas venden con Divoox Merchant.',
        'Entrar al panel',
      ],
      [
        'Quiero conducir',
        'Ves cuánto ganas antes de aceptar y te unes al equipo de tu Gerente de Zona.',
        'Crear mi cuenta',
      ],
    ],
  },
  ventajas: [
    ['ver', 'Precio fijo antes de pedir', 'sin regatear'],
    ['proteccion', 'Sabes quién te busca', 'antes de subirte'],
    ['propina', 'El 100 % de la propina', 'es para el conductor'],
    ['soporte', 'Soporte humano', 'personas reales, rápido'],
  ],
  // C-PORTADA-CAMPANA (30 nov 2026): los cuatro servicios con su pantalla real.
  servicios: {
    etiqueta: 'Todo en Divoox',
    titulo: 'Viaja, envía y pide desde la misma app',
    lista: [
      [
        'Viaja en moto',
        'Pones a dónde vas y ves el precio fijo antes de pedir. Pagas en efectivo, por pago móvil o con tu Saldo Divoox.',
      ],
      [
        'Pide un carro',
        'Eliges la categoría que te conviene, ves quién te busca y compartes tu viaje con quien quieras.',
      ],
      [
        'Envía lo que necesites',
        'Un paquete, unas llaves o lo que se te quedó: lo recoge un conductor y lo entrega con un código.',
      ],
      [
        'Pide comida',
        'Los restaurantes de tu zona, con el pedido en vivo desde la cocina hasta tu puerta.',
      ],
    ],
  },
  // C-PORTADA-CAMPANA: los 5 US$ de bienvenida (regla por ciudad, C-SALDO-BIENVENIDA).
  bienvenida: {
    etiqueta: 'Regalo de bienvenida',
    titulo: '5 US$ de regalo para tus viajes',
    texto:
      'Crea tu cuenta, confirma tu celular y te regalamos 5 US$ de Saldo Divoox. Te llega un aviso y lo ves en tu app.',
    pasos: [
      'Descarga Divoox y crea tu cuenta.',
      'Confirma tu celular con el código que te llega.',
      'Recibe 5 US$ de Saldo Divoox para pagar tus viajes.',
    ],
    nota: 'En las ciudades con el regalo activo, una vez por persona. Vence a los 30 días.',
    condiciones: 'Condiciones de la promoción',
    boton: 'Crear mi cuenta',
  },
  comensales: {
    etiqueta: 'Para los que tienen hambre',
    titulo: 'Pides en segundos y lo sigues en el mapa',
    pasos: [
      [
        'Elige',
        'Los restaurantes de tu zona, ordenados por cercanía, con su menú en español e inglés.',
      ],
      [
        'Paga claro',
        'Antes de pagar ves todo: comida, envío, servicio y propina. Pagas con tu tarjeta dentro de la app, sin salir a otra página.',
      ],
      ['Síguelo', 'Confirmado, en cocina, en camino y entregado. Ves a tu repartidor acercarse.'],
    ],
    fidelidad:
      'Premiamos que vuelvas: regalo en tu cumpleaños, tarjeta de sellos y sorpresas de tus restaurantes favoritos.',
    form: 'Avísame cuando Divoox llegue a mi zona',
  },
  restaurantes: {
    etiqueta: 'Divoox Merchant',
    titulo: 'Vende más con una comisión baja y publicidad que te trae clientes',
    texto:
      'Divoox Merchant es la app de todos los negocios: restaurantes, mercados, farmacias y tiendas. Todas las funciones incluidas, sin contratos de permanencia y con el desglose exacto de cada pedido. En algunas ciudades la comisión es un solo porcentaje fijo desde el primer día. Recibes los pedidos en una tablet, en tu celular o en la computadora.',
    // C-COMISION-10-13: [título, cifra, a qué se aplica, lo que cobran otras plataformas, texto].
    planes: [
      [
        'Tus tres primeros meses',
        '10 %',
        'de comisión',
        '15 % a 30 % en otras plataformas',
        'Desde que tu comercio queda aprobado. Te apoyamos para que consigas tus primeros clientes.',
      ],
      [
        'Desde el cuarto mes',
        '13 %',
        'de comisión',
        '15 % a 30 % en otras plataformas',
        'El sistema hace el cambio solo, sin trámites, y te avisa antes. Lo ves en tu panel y en cada pedido.',
      ],
      [
        'Publicidad y prioridad',
        '3 %',
        'de tus ventas',
        '',
        'Los 3 puntos de más se invierten completos en publicidad que te trae más clientes, prioridad en las listas y búsquedas de la app y un banner de tu negocio.',
      ],
    ],
    funciones: [
      [
        'alarma',
        'Alarma que no se calla',
        'Suena fuerte hasta que alguien acepta el pedido. Ningún pedido se queda olvidado en hora pico.',
      ],
      [
        'agotado',
        'Agotado en un toque',
        'Se acabó el pollo: lo apagas por hoy y nadie lo puede pedir.',
      ],
      [
        'regalo',
        'Regalos y marketing',
        'Apartas un porcentaje de tus ventas para premiar a tus clientes fieles: cumpleaños, sellos y clientes que vuelven.',
      ],
      [
        'resumen',
        'Resumen del día',
        'Cuántos pedidos hiciste, cuánto vendiste, la comisión y lo que te toca, pedido por pedido.',
      ],
      [
        'listo',
        'Falta un plato: el cliente decide',
        'Si se acabó algo de un pedido, se lo preguntas al cliente desde la app y esperas su respuesta antes de marcarlo listo. Nadie paga lo que no recibe.',
      ],
    ],
    form: 'Quiero mi negocio en Divoox',
  },
  repartidores: {
    etiqueta: 'Para conductores',
    titulo: 'Conduce cuando quieras y gana de verdad',
    texto:
      'Con Divoox Driver haces viajes en moto o en carro, envíos y pedidos de comida. Te registras desde el celular y te unes al equipo del Gerente de Zona de tu ciudad, que te recibe y te acompaña.',
    pantallas: ['Tu registro', 'Cada oferta', 'Tus ganancias', 'Tu equipo'],
    puntos: [
      [
        'saludo',
        'Únete al equipo de tu Gerente de Zona',
        'con su código te registras en su equipo y te atiende en persona.',
      ],
      ['ver', 'Ves cuánto ganas antes de aceptar', 'el pago, la distancia y dónde recoger.'],
      ['rechazar', 'Rechazar no te castiga', 'tú decides qué pedidos tomar.'],
      [
        'proteccion',
        'Las malas notas por culpa del restaurante no cuentan',
        'si la comida tardó, no es tu culpa.',
      ],
      [
        'nivel',
        'Sube de nivel',
        'Bronce, Plata, Oro y Diamante: los niveles altos ven primero los pedidos grandes.',
      ],
      ['billetera', 'Tu billetera', 'saldo e historial de lo que ganas en cada pedido.'],
      [
        'ruta',
        'Cómo llegar en un toque',
        'con la app que prefieras: Google Maps, Waze o Apple Maps.',
      ],
      [
        'pin',
        'Entrega en mano con PIN',
        'si el cliente lo pide, se lo entregas solo con su PIN de 4 dígitos.',
      ],
    ],
    form: 'Quiero repartir con Divoox',
  },
  preguntas: {
    titulo: 'Preguntas frecuentes',
    lista: [
      [
        '¿Dónde funciona Divoox?',
        'Abrimos ciudad por ciudad, cada una con su Gerente de Zona. Descarga la app y escribe tu dirección: te dice qué servicios llegan a tu puerta. Las ciudades que vienen están arriba, en Lanzamientos.',
      ],
      [
        '¿Cómo recibo los 5 US$ de bienvenida?',
        'Crea tu cuenta y confirma tu celular con el código. En las ciudades con el regalo activo te llegan al momento como Saldo Divoox, con un aviso, y se usan al pagar tus viajes. Vencen a los 30 días.',
      ],
      [
        '¿Cuánto cobra Divoox a los comercios?',
        '10 % por pedido los tres primeros meses desde que tu comercio queda aprobado y 13 % desde el cuarto mes. Esos 3 puntos se invierten en publicidad para traerte más clientes, prioridad en el posicionamiento dentro de la app (más arriba en las listas y en las búsquedas de Divoox) y un banner de tu negocio en la app. En algunas ciudades es un solo porcentaje fijo desde el primer día. Las grandes plataformas cobran del 15 al 30 %. Sin contratos de permanencia.',
      ],
      [
        '¿La propina es para el repartidor?',
        'Sí, el 100 %. Y nunca la usamos para completar su pago mínimo.',
      ],
      [
        '¿Cómo se le paga al comercio y al repartidor?',
        'Cada uno ve en su billetera de la app lo que gana en cada pedido. Los pagos van por Stripe: los datos bancarios se guardan allí, nunca en Divoox.',
      ],
      [
        '¿Qué pasa si hay un problema con mi pedido?',
        'Te atiende una persona real. Escríbenos y lo resolvemos rápido.',
      ],
    ],
  },
  soporte: {
    titulo: 'Personas reales, rápido',
    texto: '¿Tienes una duda o un problema? Te contesta alguien de nuestro equipo, no un robot.',
    whatsapp: 'Escríbenos por WhatsApp',
    correo: 'Escríbenos un correo',
  },
  form: {
    nombre: 'Nombre',
    correo: 'Correo',
    telefono: 'Celular',
    ciudad: 'Ciudad o pueblo',
    codigoPostal: 'Código postal (opcional)',
    negocio: 'Nombre del negocio',
    rubro: 'Qué vende tu negocio',
    direccionNegocio: 'Dirección del negocio',
    telefonoNegocio: 'Teléfono del negocio',
    vehiculo: 'Vehículo',
    vehiculos: { carro: 'Carro', moto: 'Moto', bicicleta: 'Bicicleta', otro: 'Otro' },
    elegir: 'Elige uno',
    enviar: 'Anotarme',
    enviando: 'Un momento…',
    listo: '¡Listo! Te avisamos primero.',
    recuperado: 'Recuperamos lo que estabas escribiendo.',
    empezar: 'Empezar de nuevo',
    privacidad: 'Usamos tus datos solo para avisarte de Divoox.',
  },
  pantallas: {
    cerca: 'Cerca de ti',
    abierto: 'Abierto',
    min: 'min',
    tuPedido: 'Tu pedido',
    comida: 'Comida',
    envio: 'Envío',
    servicio: 'Servicio',
    propina: 'Propina',
    total: 'Total',
    pagar: 'Pagar',
    enCamino: 'Tu repartidor va en camino',
    llega: 'Llega en 8 min',
    oferta: 'Nueva oferta',
    ganas: 'Ganas',
    aceptar: 'Aceptar',
    noGracias: 'No, gracias',
    recoge: 'Recoge en',
    nuevo: 'Pedido nuevo',
    aceptarMin: 'Aceptar · 15 min',
    saldo: 'Tu saldo',
    retirar: 'Retirar',
    nivel: 'Nivel Oro',
  },
  pie: {
    privacidad: 'Privacidad',
    terminos: 'Términos',
    soporte: 'Soporte',
    terminosRestaurantes: 'Términos para comercios',
    terminosRepartidores: 'Términos para repartidores',
    condicionesPromo: 'Condiciones de la promoción',
    borrarCuenta: 'Borrar tu cuenta',
    docs: 'Docs',
    derechos: 'Todos los derechos reservados.',
    desarrollo: 'Desarrollado por',
    activo: 'Activo',
    conocenos: 'Conócenos',
    sobre: 'Cómo funciona Divoox',
    contacto: 'Escríbenos',
    ayuda: 'Te ayudamos',
    comoPedir: 'Cómo hacer un pedido',
    seguir: 'Seguir tu pedido',
    clave: 'Olvidé mi contraseña',
    soporteHumano: 'Soporte humano',
    panel: 'Panel de Divoox Merchant',
    negocios: 'Negocios',
    restaurante: 'Pon tu negocio en Divoox',
    repartir: 'Reparte con Divoox',
    guiaRestaurante: 'Guía para comercios',
    guiaRepartidor: 'Guía para repartidores',
    calculadora: 'Calcula cuánto ganas',
    arranque: 'Cómo abrimos una ciudad',
    appWeb: 'Pide desde el navegador',
    repartidorWeb: 'Reparte desde el navegador',
    apps: 'Las apps',
  },
  lugar: {
    volver: '← Volver al inicio',
    activo: 'Activo',
    comida: 'Tipo de comida',
    tituloActivo: 'Comida a domicilio en {lugar} con Divoox',
    tituloLugar: 'Divoox en {lugar}',
    // C-PAIS-ABIERTO-SIN-PRONTO: país con un servicio abierto (sale del servidor, no de este texto).
    tituloAbierto: 'Ya estamos en {lugar}',
    textoAbierto:
      'Divoox ya funciona en {lugar} con {servicios}. Descarga la app y pídelo desde tu celular.',
    descargar: 'Descarga la app',
    textoActivo:
      'Pide de los restaurantes de {lugar}, síguelo en el mapa y recíbelo en tu puerta. Comisión baja y publicidad para los restaurantes, y el 100 % de la propina para el repartidor.',
    textoLugar:
      'Divoox une a los vecinos de {lugar} con sus restaurantes y sus conductores, con soporte en tu idioma. Descarga la app: te dice qué servicios llegan a tu dirección.',
    enPais: 'Forma parte de nuestra red en {pais}.',
    tresPublicos: 'Divoox en tu ciudad es para tres',
    paraComensales:
      'Para los vecinos: pides comida en segundos y la sigues en vivo hasta tu puerta.',
    paraRestaurantes:
      'Para comercios: comisión baja y clara, y publicidad que te trae clientes, sin contratos de permanencia.',
    paraRepartidores:
      'Para repartidores: ves cuánto ganas antes de aceptar y rechazar no te castiga.',
    avisame: 'Avísame cuando Divoox llegue aquí',
    quieroRestaurante: 'Quiero mi negocio en Divoox',
    quieroRepartir: 'Quiero repartir con Divoox',
    cocinaTitulo: '{comida} a domicilio con Divoox',
    cocinaTexto:
      'Los mejores lugares de {comida} de tu zona, con el menú en español e inglés y el pedido seguido en vivo hasta tu puerta.',
    restauranteCocina: '¿Tienes un restaurante de {comida}?',
    noExiste: 'Esta página no existe.',
    datos: 'Divoox en {lugar}',
    idioma: 'Idioma de la app',
    moneda: 'Precios en',
    region: 'Región',
    franquiciaTitulo: '¿Quieres llevar Divoox a tu ciudad en {lugar}?',
    franquiciaTexto:
      'Cada zona nueva arranca con un Gerente de Zona: un empresario local que invierte su tiempo y sus recursos en armar el equipo, organizarlo y atenderlo en sitio.',
    franquiciaEnlace: 'Postúlate como Gerente de Zona →',
  },
  volver: '← Volver al inicio',
};

type Textos = typeof es;

const en: Textos = {
  menu: {
    comensales: 'Order',
    restaurantes: 'Merchants',
    repartidores: 'Drivers',
    flex: 'Flex',
    como: 'How it works',
    calculadora: 'Calculator',
    docs: 'Docs',
    panel: 'Dashboard',
  },
  acciones: {
    comensal: {
      titulo: 'Order today from the web',
      texto:
        'Create your free account in a minute and order from your browser. On Android, get the Divoox app on Google Play; on iPhone, add it to your Home Screen from Safari and it opens like an app.',
      boton: 'Order now',
    },
    restaurante: {
      titulo: 'Open your business on Divoox',
      texto:
        'Create your Divoox Merchant account, upload your menu or catalog and start receiving orders. No lock-in.',
      boton: 'Create my merchant account',
    },
    tienda: {
      titulo: 'Do you run a grocery store, pharmacy or shop?',
      texto:
        'Upload your catalog now with a spreadsheet or by barcode: grocery, pharmacy, liquor, hardware and more. Customers will browse your store by aisle, search your products and choose what happens if something is out. Stores open city by city: we’ll let you know when yours can start selling in your area.',
      boton: 'Upload my products',
      guia: 'How to upload your catalog',
    },
    repartidor: {
      titulo: 'Start driving',
      texto:
        'Create your Divoox Driver account, verify your identity, register your motorcycle or car and join your city’s Zone Manager team.',
      boton: 'Create my driver account',
    },
  },
  hero: {
    etiqueta: 'Rides, delivery and food',
    titulo: 'Your city, in one app.',
    texto:
      'Get a motorcycle or car ride with a fixed price before you go, send whatever you need and get food delivered to your door.',
    pedir: 'I want to ride or order',
    restaurante: 'I own a business',
    publicos: ['Customers', 'Businesses', 'Drivers'],
    entradas: [
      [
        'I want to ride or order',
        'Moto, car, delivery and food, with a clear price before you order.',
        'Create my account',
      ],
      [
        'I own a business',
        'Restaurants, groceries, pharmacies and shops sell with Divoox Merchant.',
        'Open the dashboard',
      ],
      [
        'I want to drive',
        'See what you earn before you accept and join your Zone Manager’s team.',
        'Sign me up',
      ],
    ],
    repartir: 'I want to drive',
  },
  ventajas: [
    ['ver', 'Fixed price before you request', 'no haggling'],
    ['proteccion', 'Know who’s picking you up', 'before you get in'],
    ['propina', '100% of the tip', 'goes to the driver'],
    ['soporte', 'Human support', 'real people, fast'],
  ],
  servicios: {
    etiqueta: 'All in Divoox',
    titulo: 'Ride, send and order from the same app',
    lista: [
      [
        'Ride on a motorcycle',
        'Enter where you’re going and see the fixed price before you request. Pay in cash, by card or with your Divoox Balance.',
      ],
      [
        'Get a car',
        'Choose the category that suits you, see who’s picking you up and share your trip with anyone you like.',
      ],
      [
        'Send anything',
        'A package, your keys or something you forgot: a driver picks it up and delivers it with a code.',
      ],
      [
        'Order food',
        'Restaurants in your area, with your order tracked live from the kitchen to your door.',
      ],
    ],
  },
  bienvenida: {
    etiqueta: 'Welcome gift',
    titulo: 'A $5 gift for your rides',
    texto:
      'Create your account, confirm your phone number and we’ll give you $5 of Divoox Balance. You get a notification and see it in your app.',
    pasos: [
      'Download Divoox and create your account.',
      'Confirm your phone with the code we send you.',
      'Get $5 of Divoox Balance to pay for your rides.',
    ],
    nota: 'In cities where the gift is active, once per person. Expires after 30 days.',
    condiciones: 'Promotion terms',
    boton: 'Create my account',
  },
  comensales: {
    etiqueta: 'For the hungry',
    titulo: 'Order in seconds and track it on the map',
    pasos: [
      [
        'Choose',
        'Restaurants in your area, sorted by distance, with menus in English and Spanish.',
      ],
      [
        'Pay clearly',
        'See everything before you pay: food, delivery, service, and tip. Pay with your card inside the app, without leaving to another page.',
      ],
      [
        'Track it',
        'Confirmed, in the kitchen, on the way, delivered. Watch your driver get closer.',
      ],
    ],
    fidelidad:
      'We reward you for coming back: a birthday gift, punch cards, and surprises from your favorite restaurants.',
    form: 'Let me know when Divoox reaches my area',
  },
  restaurantes: {
    etiqueta: 'Divoox Merchant',
    titulo: 'Sell more with a low commission and advertising that brings you customers',
    texto:
      'Divoox Merchant is the app for every business: restaurants, groceries, pharmacies and shops. Every feature included, no long-term contracts, and an exact breakdown of every order. In some cities the commission is a single fixed rate from day one. Get orders on a tablet, your phone, or your computer.',
    planes: [
      [
        'Your first three months',
        '10%',
        'commission',
        '15% to 30% on other platforms',
        'Starting the day your business is approved. We back you while you build your customer base.',
      ],
      [
        'From month four',
        '13%',
        'commission',
        '15% to 30% on other platforms',
        'The system switches it automatically, no paperwork, and lets you know ahead of time. You see it in your dashboard and on every order.',
      ],
      [
        'Advertising and priority',
        '3%',
        'of your sales',
        '',
        'Those extra 3 points go entirely into advertising that brings you more customers, priority in app lists and search results, and a banner for your business.',
      ],
    ],
    funciones: [
      [
        'alarma',
        'An alert that won’t stop',
        'It rings loud until someone accepts the order. No order gets forgotten at rush hour.',
      ],
      [
        'agotado',
        'Sold out in one tap',
        'Out of chicken? Turn it off for today and nobody can order it.',
      ],
      [
        'regalo',
        'Gifts and marketing',
        'Set aside a share of sales to reward loyal customers: birthdays, punch cards, and win-backs.',
      ],
      [
        'resumen',
        'Daily summary',
        'Orders, sales, commission, and what you’re owed, order by order.',
      ],
      [
        'listo',
        'Missing an item? The customer decides',
        'If something in an order runs out, you ask the customer from the app and wait for their answer before marking it ready. Nobody pays for what they don’t get.',
      ],
    ],
    form: 'I want my business on Divoox',
  },
  repartidores: {
    etiqueta: 'For drivers',
    titulo: 'Drive when you want and actually earn',
    texto:
      'With Divoox Driver you take motorcycle and car rides, deliveries and food orders. You sign up from your phone and join your city’s Zone Manager team, who welcomes you and has your back.',
    pantallas: ['Sign up', 'Every offer', 'Your earnings', 'Your team'],
    puntos: [
      [
        'saludo',
        'Join your Zone Manager’s team',
        'sign up with their code and get help in person.',
      ],
      ['ver', 'See what you earn before you accept', 'pay, distance, and pickup spot.'],
      ['rechazar', 'Declining never counts against you', 'you choose which orders to take.'],
      [
        'proteccion',
        'Low ratings caused by the restaurant don’t count',
        'if the food was late, it’s not on you.',
      ],
      [
        'nivel',
        'Level up',
        'Bronze, Silver, Gold, and Diamond: higher levels see bigger orders first.',
      ],
      ['billetera', 'Your wallet', 'balance and a history of what you earn on every order.'],
      [
        'ruta',
        'Directions in one tap',
        'with the app you prefer: Google Maps, Waze, or Apple Maps.',
      ],
      [
        'pin',
        'Hand-it-to-me with a PIN',
        'when the customer asks for it, you hand over the order only with their 4-digit PIN.',
      ],
    ],
    form: 'I want to drive with Divoox',
  },
  preguntas: {
    titulo: 'Frequently asked questions',
    lista: [
      [
        'Where does Divoox work?',
        'We open city by city, each with its own Zone Manager. Download the app and enter your address: it shows which services reach your door. Upcoming cities are listed above, under Launches.',
      ],
      [
        'How do I get the $5 welcome gift?',
        'Create your account and confirm your phone with the code. In cities where the gift is active, it arrives right away as Divoox Balance, with a notification, and you use it to pay for your rides. It expires after 30 days.',
      ],
      [
        'How much does Divoox charge merchants?',
        'A 10% commission per order for the first three months after your business is approved, and 13% from month four. Those 3 points are invested in advertising to bring you more customers, priority placement in the app (higher in Divoox lists and search results), and a banner for your business in the app. In some cities it is a single fixed rate from day one. The big platforms charge 15% to 30%. No long-term contracts.',
      ],
      [
        'Does the driver get the tip?',
        'Yes, 100% of it. And we never use it to cover their minimum pay.',
      ],
      [
        'How do merchants and drivers get paid?',
        'Each one sees what they earn on every order in their in-app wallet. Payments go through Stripe: bank details are stored there, never with Divoox.',
      ],
      [
        'What if there’s a problem with my order?',
        'A real person helps you. Message us and we’ll fix it fast.',
      ],
    ],
  },
  soporte: {
    titulo: 'Real people, fast',
    texto: 'Have a question or a problem? Someone from our team answers, not a bot.',
    whatsapp: 'Message us on WhatsApp',
    correo: 'Email us',
  },
  form: {
    nombre: 'Name',
    correo: 'Email',
    telefono: 'Mobile phone',
    ciudad: 'City or town',
    codigoPostal: 'ZIP code (optional)',
    negocio: 'Business name',
    rubro: 'What your business sells',
    direccionNegocio: 'Business address',
    telefonoNegocio: 'Business phone',
    vehiculo: 'Vehicle',
    vehiculos: { carro: 'Car', moto: 'Motorcycle', bicicleta: 'Bicycle', otro: 'Other' },
    elegir: 'Choose one',
    enviar: 'Sign me up',
    enviando: 'One moment…',
    listo: 'You’re in! We’ll let you know first.',
    recuperado: 'We restored what you were typing.',
    empezar: 'Start over',
    privacidad: 'We only use your info to tell you about Divoox.',
  },
  pantallas: {
    cerca: 'Near you',
    abierto: 'Open',
    min: 'min',
    tuPedido: 'Your order',
    comida: 'Food',
    envio: 'Delivery',
    servicio: 'Service',
    propina: 'Tip',
    total: 'Total',
    pagar: 'Pay',
    enCamino: 'Your driver is on the way',
    llega: 'Arrives in 8 min',
    oferta: 'New offer',
    ganas: 'You earn',
    aceptar: 'Accept',
    noGracias: 'No, thanks',
    recoge: 'Pick up at',
    nuevo: 'New order',
    aceptarMin: 'Accept · 15 min',
    saldo: 'Your balance',
    retirar: 'Cash out',
    nivel: 'Gold level',
  },
  pie: {
    privacidad: 'Privacy',
    terminos: 'Terms',
    soporte: 'Support',
    terminosRestaurantes: 'Merchant terms',
    terminosRepartidores: 'Driver terms',
    condicionesPromo: 'Promotion terms',
    borrarCuenta: 'Delete your account',
    docs: 'Docs',
    derechos: 'All rights reserved.',
    desarrollo: 'Developed by',
    activo: 'Live',
    conocenos: 'Get to know us',
    sobre: 'How Divoox works',
    contacto: 'Write to us',
    ayuda: 'Let us help you',
    comoPedir: 'How to place an order',
    seguir: 'Track your order',
    clave: 'Forgot my password',
    soporteHumano: 'Human support',
    panel: 'Divoox Merchant dashboard',
    negocios: 'Doing business',
    restaurante: 'Put your business on Divoox',
    repartir: 'Deliver with Divoox',
    guiaRestaurante: 'Merchant guide',
    guiaRepartidor: 'Driver guide',
    calculadora: 'See how much you earn',
    arranque: 'How we launch a city',
    appWeb: 'Order from your browser',
    repartidorWeb: 'Deliver from your browser',
    apps: 'The apps',
  },
  lugar: {
    volver: '← Back to home',
    activo: 'Live',
    comida: 'Cuisine',
    tituloActivo: 'Food delivery in {lugar} with Divoox',
    tituloLugar: 'Divoox in {lugar}',
    tituloAbierto: 'Now in {lugar}',
    textoAbierto:
      'Divoox is now live in {lugar} with {servicios}. Download the app and request it from your phone.',
    descargar: 'Get the app',
    textoActivo:
      'Order from {lugar} restaurants, track it on the map, and get it at your door. A low commission and advertising for restaurants, and 100% of the tip for the driver.',
    textoLugar:
      'Divoox connects neighbors in {lugar} with their restaurants and their drivers, with support in your language. Get the app: it tells you which services reach your address.',
    enPais: 'Part of our network in {pais}.',
    tresPublicos: 'Divoox in your city is for three',
    paraComensales: 'For neighbors: order food in seconds and track it live to your door.',
    paraRestaurantes:
      'For merchants: a low, clear commission and advertising that brings you customers, no lock-in contracts.',
    paraRepartidores:
      'For drivers: see what you earn before you accept, and declining never counts against you.',
    avisame: 'Let me know when Divoox gets here',
    quieroRestaurante: 'I want my business on Divoox',
    quieroRepartir: 'I want to deliver with Divoox',
    cocinaTitulo: '{comida} delivery with Divoox',
    cocinaTexto:
      'The best {comida} spots in your area, with menus in English and Spanish and your order tracked live to your door.',
    restauranteCocina: 'Do you run a {comida} restaurant?',
    noExiste: 'This page doesn’t exist.',
    datos: 'Divoox in {lugar}',
    idioma: 'App language',
    moneda: 'Prices in',
    region: 'Region',
    franquiciaTitulo: 'Want to bring Divoox to your city in {lugar}?',
    franquiciaTexto:
      'Every new zone launches with a Zone Manager: a local entrepreneur who invests their time and resources in building the team, organizing it, and supporting it on site.',
    franquiciaEnlace: 'Apply to be a Zone Manager →',
  },
  volver: '← Back to home',
};

export const TEXTOS_SITIO: Record<Idioma, Textos> = { es, en };
