import { GOOGLE_PLAY } from '@tumbite/compartido';
import type { IdiomaCamila } from './identidad';

/**
 * C-CAMILA-ENLACES-APPS (11 dic 2026, orden de Richard) — todos los países. Los enlaces que Camila da
 * para instalar cada app, según quién es la persona y qué celular tiene. Una sola pieza: los tickets,
 * el correo y WhatsApp salen de aquí.
 *
 * - Android: la ficha de Google Play (GOOGLE_PLAY, C-ENLACES-TIENDAS).
 * - iPhone: las apps todavía no están en el App Store, así que va la app web, que se instala desde
 *   Safari («Agregar a inicio»): divoox.com/app, /driver, /driver/camion y /restaurant.
 *
 * Comprobados con 200 el 11 dic 2026. Si una app entra al App Store, se cambia aquí y en la prueba.
 */
export type Celular = 'android' | 'iphone' | null;
export type AppParaInstalar = 'cliente' | 'driver' | 'camion' | 'merchant';

export const WEB_APP = {
  cliente: 'https://divoox.com/app',
  driver: 'https://divoox.com/driver',
  camion: 'https://divoox.com/driver/camion',
  merchant: 'https://divoox.com/restaurant',
} as const;

export const PLAY = {
  cliente: GOOGLE_PLAY.cliente,
  driver: GOOGLE_PLAY.driver,
  camion: GOOGLE_PLAY.driver,
  merchant: GOOGLE_PLAY.restaurantes,
} as const;

const NOMBRE_APP: Record<AppParaInstalar, string> = {
  cliente: 'Divoox',
  driver: 'Divoox Driver',
  camion: 'Divoox Driver',
  merchant: 'Divoox Merchant',
};

export const nombreApp = (app: AppParaInstalar) => {
  switch (app) {
    case 'cliente':
      return NOMBRE_APP.cliente;
    case 'merchant':
      return NOMBRE_APP.merchant;
    default:
      return NOMBRE_APP.driver;
  }
};

const play = (app: AppParaInstalar) => {
  switch (app) {
    case 'cliente':
      return PLAY.cliente;
    case 'merchant':
      return PLAY.merchant;
    default:
      return PLAY.driver;
  }
};

const web = (app: AppParaInstalar) => {
  switch (app) {
    case 'cliente':
      return WEB_APP.cliente;
    case 'merchant':
      return WEB_APP.merchant;
    case 'camion':
      return WEB_APP.camion;
    default:
      return WEB_APP.driver;
  }
};

/**
 * Las líneas para instalar la app: solo la de su celular si se sabe, o las dos (Android e iPhone).
 * El comercio puede usar además la computadora (la misma dirección web).
 */
export function lineasInstalar(app: AppParaInstalar, celular: Celular, idioma: IdiomaCamila) {
  const en = idioma === 'en';
  const nombre = nombreApp(app);
  const enIphone = en
    ? `open ${web(app)} in Safari, tap Share and then “Add to Home Screen”.`
    : `abre ${web(app)} en Safari, toca «Compartir» y luego «Agregar a inicio».`;
  const compu =
    app === 'merchant'
      ? en
        ? ` It also works on a computer at ${web(app)}.`
        : ` También funciona en la computadora, en ${web(app)}.`
      : '';
  if (celular === 'android')
    return en
      ? `Download ${nombre} from Google Play: ${play(app)}${compu}`
      : `Descarga ${nombre} en Google Play: ${play(app)}${compu}`;
  if (celular === 'iphone')
    return en ? `On your iPhone, ${enIphone}${compu}` : `En tu iPhone, ${enIphone}${compu}`;
  return en
    ? `Download ${nombre}:\n- Android: ${play(app)}\n- iPhone: ${enIphone}${compu}`
    : `Descarga ${nombre}:\n- Android: ${play(app)}\n- iPhone: ${enIphone}${compu}`;
}

/** Todas las direcciones que Camila puede dar (la prueba comprueba que no se cuele otra). */
export const TODOS_LOS_ENLACES = [...new Set([...Object.values(PLAY), ...Object.values(WEB_APP)])];
