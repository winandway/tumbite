import {
  APP_STORE,
  APP_WEB,
  type AppDivoox,
  GOOGLE_PLAY,
  type Idioma,
  enIdioma,
} from '@tumbite/compartido';
import { useState } from 'react';
import { LogoApple, LogoGooglePlay } from './Tiendas';

/**
 * C-DESCARGAS-TRES-FORMAS (9 dic 2026, Richard: «que se vea clara la opción para iPhone») — todos los
 * países · web. Las formas de tener cada app de Divoox, en una sola pieza para la página de descargas y
 * la portada:
 *  1. Android: el botón de Google Play.
 *  2. iPhone: la app web instalable (divoox.com/app, divoox.com/driver), con sus pasos.
 *  3. App Store: SOLO si hay enlace real en APP_STORE (un solo lugar, en compartido). Sin enlace no
 *     se dibuja nada: nunca «Pronto» ni «En revisión» (C-SOLO-LO-TERMINADO, empresa grande).
 * En un iPhone va primero lo del iPhone; en Android y en la computadora, primero Google Play.
 */
export type Aparato = 'iphone' | 'android' | 'otro';

/** El aparato de quien mira. El iPad se presenta como «Macintosh», pero con pantalla táctil. */
export function aparatoDe(agente: string, toques = 0): Aparato {
  if (/iPhone|iPad|iPod/.test(agente)) return 'iphone';
  if (/Macintosh/.test(agente) && toques > 1) return 'iphone';
  if (/Android/.test(agente)) return 'android';
  return 'otro';
}

const aparatoActual = (): Aparato =>
  typeof navigator === 'undefined'
    ? 'otro'
    : aparatoDe(navigator.userAgent || '', navigator.maxTouchPoints || 0);

export type Forma = 'appstore' | 'web' | 'android';

/** El orden de las formas: en iPhone, primero lo del iPhone; en lo demás, primero Google Play. */
export function ordenFormas(aparato: Aparato, hayAppStore: boolean): Forma[] {
  const formas: Forma[] =
    aparato === 'iphone' ? ['appstore', 'web', 'android'] : ['android', 'appstore', 'web'];
  return hayAppStore ? formas : formas.filter((f) => f !== 'appstore');
}

export const TEXTOS_TRES_FORMAS = {
  es: {
    android: 'Android',
    iphone: 'iPhone',
    playArriba: 'Disponible en',
    play: 'Google Play',
    storeArriba: 'Descárgala en el',
    store: 'App Store',
    webArriba: 'iPhone · sin descargar nada',
    web: 'Úsala en tu iPhone desde la web',
    pasos: (direccion: string) => [
      `Abre ${direccion} en Safari.`,
      'Toca las tres rayas junto a la dirección y después «Compartir».',
      'Toca «Ver más», «Agregar a Inicio» y «Agregar».',
    ],
    verPasos: 'Ver los pasos con fotos',
    comoIphone: 'Cómo agregarla a tu iPhone',
  },
  en: {
    android: 'Android',
    iphone: 'iPhone',
    playArriba: 'Get it on',
    play: 'Google Play',
    storeArriba: 'Download on the',
    store: 'App Store',
    webArriba: 'iPhone · nothing to download',
    web: 'Use it on your iPhone from the web',
    pasos: (direccion: string) => [
      `Open ${direccion} in Safari.`,
      'Tap the three lines next to the address, then “Share.”',
      'Tap “View More,” “Add to Home Screen” and “Add.”',
    ],
    verPasos: 'See the steps with photos',
    comoIphone: 'How to add it to your iPhone',
  },
};

const NOMBRES: Record<AppDivoox, string> = {
  cliente: 'Divoox',
  driver: 'Divoox Driver',
  restaurantes: 'Divoox Merchant',
};

/**
 * Las formas de tener una app. «compacta» es la de la portada (los botones y un enlace a los pasos);
 * la completa, la de la página de descargas (cada forma con su título y los pasos del iPhone).
 * «appStore» solo se pasa en las pruebas: el valor real vive en APP_STORE.
 */
export function TresFormas({
  app,
  idioma,
  compacta = false,
  // «app» es una de las tres llaves fijas (AppDivoox), no texto de fuera.
  // eslint-disable-next-line security/detect-object-injection
  appStore = APP_STORE[app],
}: {
  app: AppDivoox;
  idioma: Idioma;
  compacta?: boolean;
  appStore?: string;
}) {
  const t = enIdioma(TEXTOS_TRES_FORMAS, idioma);
  const [aparato] = useState(aparatoActual);
  // eslint-disable-next-line security/detect-object-injection
  const web = APP_WEB[app];
  // eslint-disable-next-line security/detect-object-injection
  const nombre = NOMBRES[app];
  const prefijo = idioma === 'es' ? '/es' : '';
  const formas = ordenFormas(aparato, Boolean(appStore));

  const boton = (forma: Forma) => {
    if (forma === 'android')
      return (
        <a
          className="boton-tienda tres-formas-insignia"
          data-forma="android"
          // eslint-disable-next-line security/detect-object-injection
          href={GOOGLE_PLAY[app]}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${nombre}: ${t.playArriba} ${t.play}`}
        >
          <LogoGooglePlay />
          <span>
            <small>{t.playArriba}</small> <strong>{t.play}</strong>
          </span>
        </a>
      );
    if (forma === 'appstore')
      return (
        <a
          className="boton-tienda tres-formas-insignia"
          data-forma="appstore"
          href={appStore}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${nombre}: ${t.storeArriba} ${t.store}`}
        >
          <LogoApple />
          <span>
            <small>{t.storeArriba}</small> <strong>{t.store}</strong>
          </span>
        </a>
      );
    return (
      <a
        className="tres-formas-web"
        data-forma="web"
        href={web.ruta}
        // C-DESCARGAS-TRES-FORMAS: el nombre accesible repite el texto visible, en su orden.
        aria-label={`${nombre}: ${t.webArriba} ${t.web} ${web.texto}`}
      >
        <LogoApple />
        <span>
          <small>{t.webArriba}</small> <strong>{t.web}</strong> <em>{web.texto}</em>
        </span>
      </a>
    );
  };

  if (compacta)
    return (
      <div className="tres-formas tres-formas-compacta" data-testid={`tres-formas-${app}`}>
        <div className="tres-formas-botones">
          {formas.map((f) => (
            <span key={f}>{boton(f)}</span>
          ))}
        </div>
        <a className="tres-formas-guia" href={`${prefijo}/download#iphone`}>
          {t.comoIphone}
        </a>
      </div>
    );

  return (
    <div className="tres-formas" data-testid={`tres-formas-${app}`}>
      {formas.map((f) => (
        <div key={f} className="tres-formas-opcion">
          <span className="tres-formas-titulo">{f === 'android' ? t.android : t.iphone}</span>
          {boton(f)}
          {f === 'web' ? (
            <>
              <ol className="tres-formas-pasos">
                {t.pasos(web.texto).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ol>
              <a className="tres-formas-guia" href="#iphone">
                {t.verPasos}
              </a>
            </>
          ) : null}
        </div>
      ))}
    </div>
  );
}
