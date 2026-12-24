import { type AppDivoox, GOOGLE_PLAY, type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
/** El símbolo de Apple conserva la tinta del botón. */
export function LogoApple() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M16.37 12.6c-.02-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.47.83-.72 0-1.82-.81-2.99-.79-1.54.02-2.96.9-3.75 2.27-1.6 2.78-.41 6.89 1.15 9.14.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.78.74 2.99.72 1.24-.02 2.02-1.12 2.77-2.23.88-1.28 1.24-2.52 1.26-2.59-.03-.01-2.41-.92-2.43-3.65zM14.1 5.86c.63-.77 1.06-1.83.94-2.89-.91.04-2.02.61-2.67 1.37-.58.67-1.1 1.76-.96 2.8 1.02.08 2.06-.52 2.69-1.28z"
      />
    </svg>
  );
}

export function LogoGooglePlay() {
  return (
    <svg viewBox="0 0 40 40" width="20" height="20" aria-hidden="true" focusable="false">
      <g>
        <path
          d="M19.7,19.2L4.3,35.3c0,0,0,0,0,0c0.5,1.7,2.1,3,4,3c0.8,0,1.5-0.2,2.1-0.6l0,0l17.4-9.9L19.7,19.2z"
          fill="#EA4335"
        />
        <path
          d="M35.3,16.4L35.3,16.4l-7.5-4.3l-8.4,7.4l8.5,8.3l7.5-4.2c1.3-0.7,2.2-2.1,2.2-3.6C37.5,18.5,36.6,17.1,35.3,16.4z"
          fill="#FBBC04"
        />
        <path
          d="M4.3,4.7C4.2,5,4.2,5.4,4.2,5.8v28.5c0,0.4,0,0.7,0.1,1.1l16-15.7L4.3,4.7z"
          fill="#4285F4"
        />
        <path
          d="M19.8,20l8-7.9L10.5,2.3C9.9,1.9,9.1,1.7,8.3,1.7c-1.9,0-3.6,1.3-4,3c0,0,0,0,0,0L19.8,20z"
          fill="#34A853"
        />
      </g>
    </svg>
  );
}

/**
 * C-ENLACES-TIENDAS: el botón «Get it on Google Play» de una de las tres apps. Se abre en una pestaña
 * nueva. El texto de la app va en el nombre accesible para que se lea cuál es.
 */
export function BotonGooglePlay({
  app,
  texto,
  className = 'boton-tienda',
}: {
  app: AppDivoox;
  texto: string;
  className?: string;
}) {
  return (
    // «app» es una de las tres llaves fijas de GOOGLE_PLAY (tipo AppDivoox), no texto de fuera.
    // eslint-disable-next-line security/detect-object-injection
    <a className={className} href={GOOGLE_PLAY[app]} target="_blank" rel="noopener noreferrer">
      <LogoGooglePlay /> {texto}
    </a>
  );
}

export const TEXTOS_TIENDAS = {
  es: {
    app: 'Descarga la app',
    zona: 'Descargas',
    cliente: 'Divoox en Google Play',
    driver: 'Divoox Driver en Google Play',
    restaurantes: 'Divoox Merchant en Google Play',
  },
  en: {
    app: 'Get the app',
    zona: 'Downloads',
    cliente: 'Get Divoox on Google Play',
    driver: 'Get Divoox Driver on Google Play',
    restaurantes: 'Get Divoox Merchant on Google Play',
  },
};

/**
 * C-DESCARGAS: el botón que lleva a la zona de descarga (/download), para que cada quien elija su
 * app. Va en la cabecera y en la portada.
 */
export function BotonDescargas({
  idioma,
  className = 'boton-tienda',
}: {
  idioma: Idioma;
  className?: string;
}) {
  return (
    <Enlace a="/download" className={className}>
      <LogoGooglePlay /> {enIdioma(TEXTOS_TIENDAS, idioma).app}
    </Enlace>
  );
}

/** Logo de Android (la cabeza del robot), en una sola tinta. */
export function LogoAndroid() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M17.6 9.48l1.84-3.18a.38.38 0 1 0-.66-.38l-1.86 3.22a11.5 11.5 0 0 0-9.84 0L5.22 5.92a.38.38 0 1 0-.66.38L6.4 9.48A10.8 10.8 0 0 0 1 18h22a10.8 10.8 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z"
      />
    </svg>
  );
}
