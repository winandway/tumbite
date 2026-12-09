/**
 * C-ENLACES-TIENDAS (4 nov 2026): las fichas públicas de las tres apps en Google Play (publicadas y
 * comprobadas ese día). Una sola lista para la web, los correos y las invitaciones. El App Store se
 * agrega cuando Apple apruebe cada app.
 */
export const GOOGLE_PLAY = {
  cliente: 'https://play.google.com/store/apps/details?id=com.windoce.tumbite',
  driver: 'https://play.google.com/store/apps/details?id=com.windoce.tumbite.driver',
  restaurantes: 'https://play.google.com/store/apps/details?id=com.windoce.tumbite.restaurants',
} as const;
export type AppDivoox = keyof typeof GOOGLE_PLAY;

/**
 * C-DESCARGAS-TRES-FORMAS (9 dic 2026, Richard): el App Store de cada app, en UN solo lugar. Vacío
 * mientras Apple no apruebe: sin enlace, la web no muestra ningún botón del App Store (nada de
 * «Pronto», C-SOLO-LO-TERMINADO). El día que Apple apruebe una app, se pone aquí su enlace y el botón
 * aparece solo en la página de descargas y en la portada.
 */
export const APP_STORE: Readonly<Partial<Record<AppDivoox, string>>> = {};

/**
 * C-DESCARGAS-TRES-FORMAS: la app web instalable (C-APP-INSTALABLE) de cada app, la forma oficial de
 * usar Divoox en un iPhone mientras no haya App Store. «ruta» es el enlace (sirve en cualquier sitio:
 * divoox.com, el de pruebas); «texto» es la dirección que se lee y se dicta.
 */
export const APP_WEB = {
  cliente: { ruta: '/app/', texto: 'divoox.com/app' },
  driver: { ruta: '/driver/', texto: 'divoox.com/driver' },
  restaurantes: { ruta: '/restaurant/', texto: 'divoox.com/restaurant' },
} as const satisfies Record<AppDivoox, { ruta: string; texto: string }>;
