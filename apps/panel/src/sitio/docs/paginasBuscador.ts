import type { Idioma } from '@tumbite/compartido';

/**
 * C-BUSCADOR-TODO-EL-SITIO (12 dic 2026, orden de Richard): el buscador de Docs encuentra TODAS las
 * páginas públicas útiles, no solo las guías. «logo» no traía la página de marca porque el índice
 * solo tenía guías.
 *
 * Aquí vive la lista única de páginas públicas fijas (la usa el prearmado para escribirlas y el
 * buscador para indexarlas) y lo que cada una aporta al buscador: su sección y sus palabras clave en
 * los dos idiomas. El título, el resumen, los encabezados y el texto NO se escriben aquí: salen de la
 * página real al compilar (`indicePaginas.ts`), para que el índice nunca quede viejo.
 *
 * Una página pública nueva tiene que decidir: entra al buscador (PAGINAS_BUSCADOR) o queda fuera con
 * su motivo (FUERA_DEL_BUSCADOR). Si no decide, la prueba y la compilación fallan.
 */

/** Las páginas públicas fijas que se prearman (las de Docs, países y ciudades se suman al compilar). */
export const RUTAS_FIJAS = [
  '/',
  '/how-it-works',
  '/calculator',
  '/zone-managers',
  '/brand',
  '/flex',
  '/investor-relations',
  '/download',
  '/track',
  // C-PAGINA-ESTADO: la página pública de estado.
  '/status',
  '/privacy',
  '/terms',
  '/restaurant-terms',
  '/driver-terms',
  '/promo-terms',
  '/delete-account',
  '/support',
  '/sms-consent',
  '/contact',
  '/register-line',
  '/docs',
  '/docs/how-to',
] as const;

type Texto = Record<Idioma, string>;

export type PaginaBuscador = {
  ruta: string;
  /** Un trozo de la página con su propia ancla (por ejemplo, «restaurants» en la portada). */
  ancla?: string;
  /** Bajo qué nombre sale en los resultados. */
  seccion: Texto;
  /** Palabras con que la gente la busca, en español y en inglés (sin acentos, en minúsculas). */
  claves: readonly string[];
  /** La página puede salir sin título (una pieza de marketing ya retirada): entonces no se indexa. */
  opcional?: boolean;
};

const SITIO: Texto = { es: 'Sitio de Divoox', en: 'Divoox website' };
const LEGAL: Texto = { es: 'Legal', en: 'Legal' };
const AYUDA: Texto = { es: 'Ayuda', en: 'Help' };
const MARKETING: Texto = { es: 'Marketing y tutoriales', en: 'Marketing and tutorials' };
const LUGARES: Texto = { es: 'Ciudades y países', en: 'Cities and countries' };

export const PAGINAS_BUSCADOR: readonly PaginaBuscador[] = [
  {
    ruta: '/brand',
    seccion: { es: 'Marca', en: 'Brand' },
    claves: [
      'logo',
      'logos',
      'logotipo',
      'logotipos',
      'isotipo',
      'emblema',
      'emblemas',
      'icono',
      'marca',
      'brand',
      'branding',
      'kit de marca',
      'brand kit',
      'press kit',
      'media kit',
      'identidad',
      'identity',
      'colores',
      'colors',
      'tipografia',
      'fuentes',
      'fonts',
      'descargar logo',
      'download logo',
      'descargar',
      'download',
      'png',
      'svg',
      'vector',
      'qr',
      'marketing',
      'publicidad',
      'advertising',
      'anunciar',
      'anuncio',
      'materiales',
      'materials',
      'volante',
      'flyer',
      'afiche',
      'pendon',
      'banner',
      'sticker',
      'calcomania',
      'imprimir',
      'print',
    ],
  },
  {
    ruta: '/calculator',
    seccion: SITIO,
    claves: [
      'calculadora',
      'calculator',
      'calcular',
      'calculate',
      'cuanto gano',
      'cuanto ahorro',
      'ganancias',
      'earnings',
      'comision',
      'commission',
      'ahorro',
      'savings',
      'simulador',
      'comparar',
      'compare',
    ],
  },
  {
    ruta: '/how-it-works',
    seccion: SITIO,
    claves: [
      'como funciona',
      'how it works',
      'que es divoox',
      'what is divoox',
      'preguntas',
      'faq',
      'explicacion',
      'presentacion',
    ],
  },
  {
    ruta: '/investor-relations',
    seccion: SITIO,
    claves: ['inversionistas', 'investors', 'alianzas', 'partners', 'financiación', 'funding'],
  },
  {
    ruta: '/flex',
    seccion: SITIO,
    claves: [
      'flex',
      'empresa',
      'empresas',
      'business',
      'logistica',
      'logistics',
      'paquetes',
      'packages',
      'envios',
      'shipping',
      'mensajeria',
      'courier',
      'ultima milla',
      'last mile',
    ],
  },
  {
    // C-PAGINA-ESTADO: quien busca «no funciona» o «caída» encuentra el estado de Divoox.
    ruta: '/status',
    seccion: SITIO,
    claves: [
      'estado',
      'status',
      'estado del sistema',
      'system status',
      'no funciona',
      'not working',
      'caida',
      'caido',
      'esta caido',
      'divoox caido',
      'divoox no funciona',
      'outage',
      'down',
      'is divoox down',
      'divoox status',
      'incidente',
      'incident',
      'mantenimiento',
      'maintenance',
      'error',
    ],
  },
  {
    ruta: '/download',
    seccion: SITIO,
    claves: [
      'descargar app',
      'download app',
      'descargar',
      'download',
      'instalar',
      'install',
      'app',
      'apps',
      'aplicacion',
      'android',
      'iphone',
      'ios',
      'apk',
      'google play',
      'app store',
      'play store',
    ],
  },
  {
    ruta: '/track',
    seccion: SITIO,
    claves: [
      'rastrear',
      'rastreo',
      'tracking',
      'track',
      'seguimiento',
      'guia',
      'numero de guia',
      'tracking number',
      'donde esta mi paquete',
    ],
  },
  {
    ruta: '/zone-managers',
    seccion: SITIO,
    claves: [
      'gerente',
      'gerente de zona',
      'zone manager',
      'manager',
      'postular',
      'postulacion',
      'apply',
      'trabajo',
      'job',
      'cargo',
      'liderar',
      'franquicia',
      'franchise',
    ],
  },
  {
    ruta: '/register-line',
    seccion: SITIO,
    claves: [
      'linea',
      'linea de taxi',
      'mototaxi',
      'taxi line',
      'unirse',
      'equipo',
      'team',
      'conductor',
      'conductores',
      'chofer',
      'motorizado',
      'driver',
    ],
  },
  {
    ruta: '/',
    seccion: SITIO,
    claves: ['divoox', 'inicio', 'home', 'portada', 'que es divoox'],
  },
  {
    ruta: '/',
    ancla: 'customers',
    seccion: SITIO,
    claves: ['cliente', 'clientes', 'customer', 'customers', 'pedir', 'order', 'comensal'],
  },
  {
    ruta: '/',
    ancla: 'restaurants',
    seccion: SITIO,
    claves: [
      'comercio',
      'comercios',
      'restaurante',
      'restaurantes',
      'negocio',
      'negocios',
      'tienda',
      'tiendas',
      'local',
      'merchant',
      'merchants',
      'restaurant',
      'store',
      'business',
      'vender',
      'sell',
    ],
  },
  {
    ruta: '/',
    ancla: 'drivers',
    seccion: SITIO,
    claves: [
      'conductor',
      'conductores',
      'repartidor',
      'repartidores',
      'chofer',
      'choferes',
      'motorizado',
      'motorizados',
      'driver',
      'drivers',
      'courier',
      'rider',
      'manejar',
      'drive',
      'ganar dinero',
      'trabajar',
    ],
  },
  {
    ruta: '/support',
    seccion: AYUDA,
    claves: [
      'soporte',
      'support',
      'ayuda',
      'help',
      'contacto',
      'contact',
      'reclamo',
      'queja',
      'complaint',
      'problema',
      'problem',
      'atencion al cliente',
      'customer service',
      'camila',
    ],
  },
  {
    ruta: '/contact',
    seccion: AYUDA,
    claves: [
      'contacto',
      'contact',
      'escribir',
      'correo',
      'email',
      'mensaje',
      'message',
      'prensa',
      'press',
      'alianza',
      'partnership',
    ],
  },
  {
    ruta: '/privacy',
    seccion: LEGAL,
    claves: ['privacidad', 'privacy', 'datos personales', 'personal data', 'politica', 'policy'],
  },
  {
    ruta: '/terms',
    seccion: LEGAL,
    claves: ['terminos', 'terms', 'condiciones', 'conditions', 'legal', 'contrato', 'reglas'],
  },
  {
    ruta: '/restaurant-terms',
    seccion: LEGAL,
    claves: ['terminos', 'terms', 'restaurante', 'comercio', 'merchant', 'restaurant', 'contrato'],
  },
  {
    ruta: '/driver-terms',
    seccion: LEGAL,
    claves: ['terminos', 'terms', 'conductor', 'repartidor', 'driver', 'contrato'],
  },
  {
    ruta: '/promo-terms',
    seccion: LEGAL,
    claves: ['promocion', 'promo', 'promotion', 'regalo', 'gift', 'bono', 'bonus', 'condiciones'],
  },
  {
    ruta: '/delete-account',
    seccion: LEGAL,
    claves: [
      'borrar cuenta',
      'eliminar cuenta',
      'delete account',
      'cerrar cuenta',
      'close account',
      'darme de baja',
    ],
  },
  {
    ruta: '/sms-consent',
    seccion: LEGAL,
    claves: ['sms', 'mensajes de texto', 'text messages', 'consentimiento', 'consent'],
  },
  {
    ruta: '/docs/marketing',
    seccion: MARKETING,
    claves: [
      'marketing',
      'videos',
      'video',
      'tutorial',
      'tutoriales',
      'tutorials',
      'publicidad',
      'advertising',
      'redes',
      'redes sociales',
      'social media',
      'anuncios',
      'ads',
      'materiales',
      'materials',
    ],
  },
  {
    ruta: '/docs/videos',
    seccion: MARKETING,
    claves: ['videos', 'video', 'tutorial', 'tutoriales', 'ver', 'watch'],
  },
];

/** Páginas públicas que NO van al buscador, cada una con su motivo. */
export const FUERA_DEL_BUSCADOR: Readonly<Record<string, string>> = {
  '/docs': 'Es la portada donde vive el buscador.',
  '/docs/how-to': 'Es la lista de preguntas; cada pregunta ya está indexada con su guía.',
  '/forgot-password': 'Trámite de la cuenta, se llega desde el acceso.',
  '/reset-password': 'Enlace privado de un solo uso.',
  '/confirm-email': 'Enlace privado de un solo uso.',
  '/team-invite': 'Invitación privada del equipo interno.',
};

/** Familias de páginas que se quedan fuera (direcciones privadas o páginas que no ayudan a buscar). */
const FAMILIAS_FUERA: readonly RegExp[] = [
  // Cada guía y cada sección de Docs ya entra al índice desde sus datos, con más detalle.
  /^\/docs\/(?!marketing(\/|$)|videos$)/,
  // Páginas para buscadores por tipo de comida: no responden ninguna pregunta de uso.
  /^\/food\//,
];

const clave = (ruta: string, ancla?: string) => (ancla ? `${ruta}#${ancla}` : ruta);
const POR_CLAVE = new Map(PAGINAS_BUSCADOR.map((p) => [clave(p.ruta, p.ancla), p]));

/** Lo que el buscador sabe de una dirección: sus entradas (la página y sus anclas), o nada. */
export function entradasDeRuta(ruta: string): PaginaBuscador[] {
  const propias = PAGINAS_BUSCADOR.filter((p) => p.ruta === ruta);
  if (propias.length) return propias;
  if (/^\/docs\/marketing\/[a-z0-9-]+$/.test(ruta))
    return [
      {
        ruta,
        seccion: MARKETING,
        claves: ['video', 'videos', 'tutorial', 'marketing'],
        opcional: true,
      },
    ];
  if (/^\/(country|city)\/[a-z-]+(\/prices)?$/.test(ruta))
    return [
      {
        ruta,
        seccion: LUGARES,
        claves: /\/prices$/.test(ruta)
          ? ['tarifas', 'tarifa', 'precios', 'precio', 'fares', 'prices', 'cuanto cuesta']
          : ['ciudad', 'city', 'pais', 'country', 'cobertura', 'coverage'],
      },
    ];
  return [];
}

export type EstadoEnBuscador = 'entra' | 'fuera' | 'sin-decidir';

/** ¿Esta página pública ya decidió si entra al buscador? */
export function estadoEnBuscador(ruta: string): EstadoEnBuscador {
  if (entradasDeRuta(ruta).length) return 'entra';
  if (ruta in FUERA_DEL_BUSCADOR || FAMILIAS_FUERA.some((f) => f.test(ruta))) return 'fuera';
  return 'sin-decidir';
}

/** La entrada del buscador de una página ya extraída (por su dirección y su ancla). */
export const entradaDe = (ruta: string, ancla?: string) =>
  POR_CLAVE.get(clave(ruta, ancla)) ?? entradasDeRuta(ruta).find((p) => p.ancla === ancla);

/** Las páginas de ciudades y países pesan menos: son muchas y dicen casi lo mismo. */
export const esPaginaDeLugar = (ruta: string) => /^\/(country|city)\//.test(ruta);
