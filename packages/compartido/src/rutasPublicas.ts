/**
 * Direcciones públicas de Divoox. El idioma principal es el inglés (regla de Richard, 13 oct
 * 2026): «/privacy» es la página en inglés y «/es/privacy» la misma en español. Ninguna dirección
 * lleva palabras en español. Las viejas en español (que ya circularon en correos, tiendas y
 * buscadores) se redirigen a las nuevas con 301: aquí está el mapa. Candado C-INGLES-PRINCIPAL.
 */
export const PAGINAS = {
  privacy: '/privacy',
  terms: '/terms',
  restaurantTerms: '/restaurant-terms',
  driverTerms: '/driver-terms',
  promoTerms: '/promo-terms',
  deleteAccount: '/delete-account',
  support: '/support',
  smsConsent: '/sms-consent',
  howItWorks: '/how-it-works',
  calculator: '/calculator',
  zoneManagers: '/zone-managers',
  brand: '/brand',
  flex: '/flex',
  download: '/download',
  track: '/track',
  // C-PAGINA-ESTADO: la página pública de estado.
  status: '/status',
  forgotPassword: '/forgot-password',
  confirmEmail: '/confirm-email',
  resetPassword: '/reset-password',
  paymentDone: '/payment/done',
  paymentCancelled: '/payment/cancelled',
  walletReady: '/wallet/ready',
  walletConnect: '/wallet/connect',
} as const;

const PAGINAS_VIEJAS = new Map<string, string>([
  ['/privacidad', PAGINAS.privacy],
  ['/terminos', PAGINAS.terms],
  ['/terminos-restaurantes', PAGINAS.restaurantTerms],
  ['/terminos-repartidores', PAGINAS.driverTerms],
  ['/borrar-cuenta', PAGINAS.deleteAccount],
  ['/soporte', PAGINAS.support],
  ['/como-funciona', PAGINAS.howItWorks],
  ['/olvide', PAGINAS.forgotPassword],
  ['/confirmar', PAGINAS.confirmEmail],
  ['/restablecer', PAGINAS.resetPassword],
  ['/pago/listo', PAGINAS.paymentDone],
  ['/pago/cancelado', PAGINAS.paymentCancelled],
  ['/billetera/lista', PAGINAS.walletReady],
  ['/billetera/conectar', PAGINAS.walletConnect],
  // C-POSTULACION-GERENTE: la dirección corta que se dice en los videos y en la calle.
  ['/gerentes', PAGINAS.zoneManagers],
  // C-CENTRO-MARCA: la dirección que se dice en español (divoox.com/es/marca) lleva al centro de marca.
  ['/marca', PAGINAS.brand],
  // C-DESCARGAS-TRES-FORMAS: divoox.com/descargar y /es/descargar llevan a la página de descargas
  // en español (la dirección corta /apps, que no es de ningún idioma, va en RUTAS_RETIRADAS).
  ['/descargar', PAGINAS.download],
  ['/descargas', PAGINAS.download],
  // C-PAGINA-ESTADO: la dirección que se dice en español (divoox.com/es/estado) lleva al estado.
  ['/estado', PAGINAS.status],
]);

/** Partes de dirección que antes iban en español: países, comidas y Docs. */
const PAISES_VIEJOS = new Map([
  ['estados-unidos', 'united-states'],
  ['republica-dominicana', 'dominican-republic'],
  ['brasil', 'brazil'],
  ['surinam', 'suriname'],
  ['espana', 'spain'],
  ['italia', 'italy'],
  ['francia', 'france'],
  ['alemania', 'germany'],
  ['paises-bajos', 'netherlands'],
  ['reino-unido', 'united-kingdom'],
  ['rumania', 'romania'],
  ['guinea-ecuatorial', 'equatorial-guinea'],
]);
const COMIDAS_VIEJAS = new Map([
  ['hamburguesas', 'burgers'],
  ['cubana', 'cuban'],
  ['venezolana', 'venezuelan'],
  ['colombiana', 'colombian'],
  ['mexicana', 'mexican'],
  ['pollo', 'chicken'],
  ['saludable', 'healthy'],
  ['postres', 'desserts'],
  ['cafe', 'coffee'],
  ['mariscos', 'seafood'],
]);
const SECCIONES_VIEJAS = new Map([
  ['comensales', 'ordering'],
  ['restaurantes', 'restaurants'],
  ['repartidores', 'drivers'],
  ['confianza', 'trust'],
  ['cuenta', 'account'],
]);
const GUIAS_VIEJAS = new Map([
  ['ordering/pedir', 'first-order'],
  ['ordering/seguir', 'track-order'],
  ['ordering/cancelar', 'cancel-order'],
  ['ordering/regalos', 'rewards'],
  ['ordering/calificar', 'rate'],
  ['restaurants/empezar', 'get-started'],
  ['restaurants/agotado', 'sold-out'],
  ['restaurants/pedidos', 'orders'],
  ['restaurants/verificar', 'verify'],
  ['restaurants/regalos', 'gifts'],
  ['restaurants/beneficios', 'earnings'],
  ['drivers/empezar', 'get-started'],
  ['drivers/verificar', 'verify'],
  ['drivers/ofertas', 'offers'],
  ['drivers/niveles', 'levels'],
  ['drivers/billetera', 'wallet'],
  ['trust/semaforo', 'traffic-light'],
  ['trust/verificacion', 'verification'],
  ['account/contrasena', 'password'],
  ['account/confirmar-correo', 'confirm-email'],
  ['account/borrar', 'delete'],
  ['account/soporte', 'support'],
]);

/**
 * La dirección nueva (en inglés) de una dirección vieja en español, o null si no es vieja.
 * Recibe la dirección sin prefijo de idioma: «/pais/brasil» → «/country/brazil».
 */
export function direccionNueva(ruta: string): string | null {
  const exacta = PAGINAS_VIEJAS.get(ruta);
  if (exacta) return exacta;
  const lugar = /^\/(pais|ciudad|comida)\/([a-z-]+)$/.exec(ruta);
  if (lugar?.[1] && lugar[2]) {
    const [, tipo, slug] = lugar;
    if (tipo === 'pais') return `/country/${PAISES_VIEJOS.get(slug) ?? slug}`;
    if (tipo === 'ciudad') return `/city/${slug}`;
    return `/food/${COMIDAS_VIEJAS.get(slug) ?? slug}`;
  }
  // Sin expresiones anidadas (lentas con direcciones raras): se parte por «/».
  const partes = ruta.startsWith('/docs/') ? ruta.slice(6).split('/') : [];
  if (partes.length >= 1 && partes.length <= 2 && partes.every((p) => /^[a-z-]+$/.test(p))) {
    const seccion = SECCIONES_VIEJAS.get(partes[0] ?? '');
    const g = partes[1];
    const guia = g && seccion ? (GUIAS_VIEJAS.get(`${seccion}/${g}`) ?? g) : g;
    if (!seccion) return null;
    return guia ? `/docs/${seccion}/${guia}` : `/docs/${seccion}`;
  }
  return null;
}

/**
 * C-SIN-FRANQUICIAS (30 nov 2026, Richard: «Eso lo eliminamos… nos puede perjudicar»): Divoox no vende
 * franquicias. Las direcciones públicas de franquicias que ya circularon van con 301 a la página de
 * Gerente de Zona, en el MISMO idioma en que se pidieron (sin prefijo = inglés, /es = español).
 */
export const RUTAS_RETIRADAS = new Map<string, string>([
  ['/franchise', PAGINAS.zoneManagers],
  ['/franchises', PAGINAS.zoneManagers],
  ['/franquicia', PAGINAS.zoneManagers],
  ['/franquicias', PAGINAS.zoneManagers],
  ['/investors', PAGINAS.zoneManagers],
  ['/inversionistas', PAGINAS.zoneManagers],
  ['/docs/business/franchises', PAGINAS.zoneManagers],
  // C-DESCARGAS-TRES-FORMAS: la dirección corta para bajar las apps, en el mismo idioma en que se pidió.
  ['/apps', PAGINAS.download],
]);

/** A dónde va una dirección pública retirada (sin prefijo de idioma), o null si no lo está. */
export const direccionRetirada = (ruta: string): string | null =>
  RUTAS_RETIRADAS.get(ruta.replace(/\/+$/, '') || '/') ?? null;

/**
 * C-GUIA-GERENTE (6 dic 2026): enlaces cortos de Docs para compartir por WhatsApp, ya con su idioma.
 * El inglés no necesita uno: /docs/zone-manager-handbook abre la guía sin escribir la sección.
 */
const ENLACES_CORTOS_DOCS = new Map([
  ['/docs/gerente-de-zona', '/es/docs/business/zone-manager-handbook'],
  ['/es/docs/gerente-de-zona', '/es/docs/business/zone-manager-handbook'],
]);

/** A dónde lleva un enlace corto de Docs, o null si no lo es. */
export const enlaceCortoDocs = (ruta: string): string | null =>
  ENLACES_CORTOS_DOCS.get(ruta.toLowerCase().replace(/\/+$/, '')) ?? null;

/** Dirección pública con su idioma: inglés sin prefijo, español bajo /es. */
export const enIdiomaDireccion = (ruta: string, idioma: 'es' | 'en') =>
  idioma === 'es' ? (ruta === '/' ? '/es' : `/es${ruta}`) : ruta;

/** Partes del panel que antes iban en español: «/panel/pedidos» → «/panel/orders». */
const PANEL_VIEJO = new Map([
  ['restaurante', 'restaurant'],
  ['empresa', 'company'],
  ['pedidos', 'orders'],
  ['beneficios', 'earnings'],
  ['regalos', 'gifts'],
  ['configuracion', 'settings'],
  ['franquicias', 'franchises'],
  ['ciudades', 'cities'],
  ['kyc', 'verifications'],
  ['clientes', 'customers'],
  ['restaurantes', 'restaurants'],
  ['dinero', 'money'],
  ['repartidores', 'drivers'],
  ['zonas', 'zones'],
  ['espera', 'waitlist'],
]);

/** La dirección nueva del panel, o null si ya está en inglés. */
export function panelNuevo(ruta: string): string | null {
  if (ruta !== '/panel' && !ruta.startsWith('/panel/')) return null;
  const partes = ruta
    .split('/')
    .map((p, i) =>
      i < 2
        ? p
        : p.startsWith('franquicia-')
          ? p.replace(/^franquicia-/, 'franchise-')
          : (PANEL_VIEJO.get(p) ?? p),
    );
  const nueva = partes.join('/');
  return nueva === ruta ? null : nueva;
}
