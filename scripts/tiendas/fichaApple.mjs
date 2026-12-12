// Lo que cada app lleva a App Store Connect, en una sola pieza y sin tocar la red, para poder probarlo.
// C-IPHONE-SOLO-VIAJES (12 dic 2026): el cliente de iPhone lleva solo viajes en Moto y Carro, así que
// su ficha, sus categorías, su clasificación por edad, sus capturas y su texto de prueba pública
// hablan solo de viajes. Android y la web conservan la ficha completa (fichas-google-play.json).
// Los tres guiones que escriben en Apple exigen el nombre de la app: sin nombre no escriben nada.

export const APPS_APPLE = [
  {
    nombre: 'cliente',
    id: '6829108108',
    paquete: 'com.windoce.tumbite',
    categoria: 'TRAVEL',
    segunda: 'NAVIGATION',
    carpetaCapturas: 'Divoox (cliente)',
    tableta: false,
  },
  {
    nombre: 'repartidor',
    id: '6829108327',
    paquete: 'com.windoce.tumbite.driver',
    categoria: 'BUSINESS',
    segunda: 'NAVIGATION',
    carpetaCapturas: 'Divoox Driver (repartidor)',
    tableta: false,
  },
  {
    nombre: 'restaurante',
    id: '6829108322',
    paquete: 'com.windoce.tumbite.restaurants',
    categoria: 'BUSINESS',
    segunda: 'FOOD_AND_DRINK',
    carpetaCapturas: 'Divoox Restaurants (restaurante)',
    tableta: true,
  },
];

const NOMBRES = APPS_APPLE.map((a) => a.nombre);

/**
 * Las apps que se nombraron en la línea de comandos. Sin nombre, o con uno que no existe, devuelve
 * el error: quien llama no escribe nada en Apple.
 */
export function appsPedidas(argv) {
  const pedidas = argv.filter((a) => !a.startsWith('--'));
  const desconocida = pedidas.find((a) => !NOMBRES.includes(a));
  if (desconocida)
    return { error: `No existe la app «${desconocida}». Son: ${NOMBRES.join(', ')}.` };
  if (pedidas.length === 0)
    return { error: `Di qué app: ${NOMBRES.join(', ')}. Sin nombre no se escribe nada en Apple.` };
  return { apps: APPS_APPLE.filter((a) => pedidas.includes(a.nombre)) };
}

/** Sale con el error si no se nombró una app válida; si no, devuelve las apps pedidas. */
export function appsPedidasOSalir(argv) {
  const r = appsPedidas(argv);
  if (r.error) {
    console.error(r.error);
    process.exit(2);
  }
  return r.apps;
}

const LOCALES = [
  ['en-US', 'en-US'],
  ['es-MX', 'es-419'],
];
const SUBTITULO = new Map([
  [
    'repartidor',
    new Map([
      ['en-US', 'Deliver and earn your way'],
      ['es-MX', 'Reparte y gana a tu ritmo'],
    ]),
  ],
  [
    'restaurante',
    new Map([
      ['en-US', 'Orders and menu in one place'],
      ['es-MX', 'Pedidos y menú en un lugar'],
    ]),
  ],
]);
const PALABRAS = new Map([
  ['en-US', 'food,delivery,restaurants,order,driver,courier,Miami,local'],
  ['es-MX', 'comida,domicilio,restaurantes,pedido,repartidor,Miami,local'],
]);

/**
 * Los textos de la ficha de una app, por idioma de Apple. El cliente sale de la ficha de viajes; las
 * otras dos, de la ficha de Google Play, como siempre.
 */
export function textosDeFicha(app, fichasPlay, fichaViajes) {
  return LOCALES.map(([locale, origen]) => {
    if (app.nombre === 'cliente') {
      const t = new Map(Object.entries(fichaViajes)).get(locale);
      return {
        locale,
        name: t.name,
        subtitle: t.subtitle,
        description: t.description,
        promotionalText: t.promotionalText,
        keywords: t.keywords,
      };
    }
    const t = new Map(Object.entries(new Map(Object.entries(fichasPlay)).get(app.paquete))).get(
      origen,
    );
    return {
      locale,
      name: t.title,
      subtitle: SUBTITULO.get(app.nombre).get(locale),
      description: t.fullDescription.slice(0, 4000),
      promotionalText: t.shortDescription.slice(0, 170),
      keywords: PALABRAS.get(locale).slice(0, 100),
    };
  });
}

/** Topes de Apple para cada texto de la ficha. */
export const TOPES_FICHA = {
  name: 30,
  subtitle: 30,
  promotionalText: 170,
  keywords: 100,
  description: 4000,
};

const BOOLEANOS = new Set([
  'advertising',
  // Preguntas nuevas de Apple (dic 2026): son de sí o no.
  'datingAndRelationships',
  'sharedLocation',
  'gambling',
  'lootBox',
  'healthOrWellnessTopics',
  'messagingAndChat',
  'parentalControls',
  'ageAssurance',
  'socialMedia',
  'socialMediaAgeRestricted',
  'unrestrictedWebAccess',
  'userGeneratedContent',
]);
const OMITIR = new Set([
  'kidsAgeBand',
  'gracRatingClassificationNumber',
  'developerAgeRatingInfoUrl',
]);

/**
 * Las respuestas del cuestionario de edad. Las tres apps tienen chat. El restaurante tiene contenido
 * de usuarios (reseñas y sus respuestas). El cliente de iPhone ya no: sin restaurantes no hay reseñas
 * ni licores, así que no declara contenido de usuarios, alcohol ni verificación de edad.
 */
export function respuestasDeEdad(app, claves) {
  const respuestas = Object.fromEntries(
    claves
      .filter(
        (k) =>
          !OMITIR.has(k) && !k.startsWith('ageRatingOverride') && k !== 'koreaAgeRatingOverride',
      )
      .map((k) => [k, BOOLEANOS.has(k) ? false : 'NONE']),
  );
  respuestas.messagingAndChat = true;
  // En un viaje o una entrega, la ubicación se comparte entre la persona y su conductor.
  if ('sharedLocation' in respuestas && app.nombre !== 'restaurante')
    respuestas.sharedLocation = true;
  if (app.nombre === 'restaurante') respuestas.userGeneratedContent = true;
  return respuestas;
}

/**
 * La carpeta de capturas de una app. Las del cliente de iPhone salen de una carpeta propia, tomadas
 * de la compilación de viajes; nunca de las capturas de la app completa.
 */
export function carpetaDeCapturas(app) {
  return [
    app.nombre === 'cliente' ? 'capturas-tiendas-viajes' : 'capturas-tiendas-con-titulo',
    app.carpetaCapturas,
  ];
}

/** «Qué probar» de la prueba pública (TestFlight), por app. */
export const QUE_PROBAR = new Map([
  [
    'cliente',
    'Request a moto or car ride, see the price before you confirm and follow your driver on the map.',
  ],
  ['repartidor', 'Go online, accept delivery offers, follow the route and see your earnings.'],
  ['restaurante', 'Receive and manage orders, edit your menu and see your sales.'],
]);

/**
 * Si este guion escribe las notas del revisor de esa app. Las del cliente las escribe solo
 * notas-revision-apple.mjs, con el texto que aprobó el auditor: la ficha no las pisa.
 */
export const fichaEscribeNotas = (app) => app.nombre !== 'cliente';
