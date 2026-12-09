import { type AppDivoox, type Idioma, enIdioma } from '@tumbite/compartido';
import { TresFormas } from './TresFormas';

/**
 * C-DESCARGAS (4 nov 2026, Richard: «una zona de descarga con las 3 aplicaciones, un poquito de texto
 * que explique para qué cada una, que se vea profesional en el celular y en la web»). Las tres apps,
 * con su ícono de verdad, para qué es cada una y su botón de Google Play (en un Android abre la tienda
 * y se instala con un toque). Todos los países.
 *
 * C-DESCARGAS-TRES-FORMAS (9 dic 2026, Richard): cada app muestra sus formas de tenerla (Google Play,
 * en iPhone desde la web y, cuando Apple apruebe, el App Store) con la pieza única TresFormas. Abajo,
 * los pasos del iPhone con capturas reales de Safari (id «iphone», al que llevan la portada y Docs).
 */
const T = {
  es: {
    etiqueta: 'Descargas',
    titulo: 'Descarga las apps de Divoox',
    intro:
      'Una app para cada persona del pedido. Son gratis. En Android, bájala de Google Play. En iPhone, úsala desde la web y agrégala a tu pantalla de inicio: se abre como una app.',
    nota: 'En un teléfono Android, el botón abre Google Play y la instalas con un toque. Desde la computadora, Google Play te deja mandarla a tu teléfono.',
    iphoneTitulo: 'Úsala en tu iPhone desde la web',
    iphoneIntro:
      'Sin descargar nada: abres la dirección en Safari, la agregas a tu pantalla de inicio y queda con su ícono. Se abre a pantalla completa y entras con tu cuenta de siempre.',
    iphonePasos: [
      {
        img: 'abrir',
        texto: 'Abre divoox.com/app en Safari. Para conducir, abre divoox.com/driver.',
        alt: 'Safari en un iPhone con la app de Divoox abierta en divoox.com/app.',
      },
      {
        img: 'menu',
        texto: 'Toca el botón de las tres rayas, junto a la dirección, y después «Compartir».',
        alt: 'El menú de Safari abierto, con la opción «Compartir».',
      },
      {
        img: 'vermas',
        texto: 'Toca «Ver más» y después «Agregar a Inicio».',
        alt: 'Las opciones de compartir de Safari, con «Agregar a Inicio».',
      },
      {
        img: 'agregar',
        texto: 'Deja encendido «Abrir como app web» y toca «Agregar».',
        alt: 'La ventana de Safari para agregar Divoox a la pantalla de inicio, con el botón «Agregar».',
      },
      {
        img: 'inicio',
        texto: 'Listo: Divoox queda en tu pantalla de inicio. Tócala y se abre como una app.',
        alt: 'La pantalla de inicio del iPhone con el ícono de Divoox.',
      },
    ],
    navegadorGuia: 'Ver la guía completa: avisos, Android y más',
    apps: [
      {
        app: 'cliente',
        nombre: 'Divoox',
        para: 'Para pedir comida',
        texto:
          'Mira los restaurantes cerca de ti, arma tu pedido, paga en la app y sigue al repartidor en el mapa hasta tu puerta.',
      },
      {
        app: 'driver',
        nombre: 'Divoox Driver',
        para: 'Para repartir',
        texto:
          'Conéctate cuando quieras, ve cuánto ganas antes de aceptar cada pedido y lleva la comida del restaurante a la puerta.',
      },
      {
        app: 'restaurantes',
        nombre: 'Divoox Merchant',
        para: 'Para comercios',
        texto:
          'Recibe los pedidos con alarma, acéptalos, márcalos listos para el repartidor y pausa lo que se agota.',
      },
    ],
  },
  en: {
    etiqueta: 'Downloads',
    titulo: 'Download the Divoox apps',
    intro:
      'One app for each person in the order. They’re free. On Android, get it on Google Play. On iPhone, use it from the web and add it to your Home Screen: it opens like an app.',
    nota: 'On an Android phone, the button opens Google Play and you install it with one tap. From a computer, Google Play lets you send it to your phone.',
    iphoneTitulo: 'Use it on your iPhone from the web',
    iphoneIntro:
      'Nothing to download: open the address in Safari, add it to your Home Screen, and it gets its own icon. It opens full screen and you sign in with your usual account.',
    iphonePasos: [
      {
        img: 'abrir',
        texto: 'Open divoox.com/app in Safari. To drive, open divoox.com/driver.',
        alt: 'Safari on an iPhone with the Divoox app open at divoox.com/app.',
      },
      {
        img: 'menu',
        texto: 'Tap the three-line button next to the address, then “Share.”',
        alt: 'The Safari menu open, with the Share option.',
      },
      {
        img: 'vermas',
        texto: 'Tap “View More,” then “Add to Home Screen.”',
        alt: 'The Safari share options, with Add to Home Screen.',
      },
      {
        img: 'agregar',
        texto: 'Leave “Open as Web App” on and tap “Add.”',
        alt: 'The Safari window to add Divoox to the Home Screen, with the Add button.',
      },
      {
        img: 'inicio',
        texto: 'Done: Divoox is on your Home Screen. Tap it and it opens like an app.',
        alt: 'The iPhone Home Screen with the Divoox icon.',
      },
    ],
    navegadorGuia: 'See the full guide: notifications, Android and more',
    apps: [
      {
        app: 'cliente',
        nombre: 'Divoox',
        para: 'To order food',
        texto:
          'Browse restaurants near you, build your order, pay in the app, and follow your driver on the map to your door.',
      },
      {
        app: 'driver',
        nombre: 'Divoox Driver',
        para: 'To deliver',
        texto:
          'Go online whenever you want, see what you’ll earn before you accept each order, and bring the food from the restaurant to the door.',
      },
      {
        app: 'restaurantes',
        nombre: 'Divoox Merchant',
        para: 'For businesses',
        texto:
          'Get orders with an alert, accept them, mark them ready for the driver, and pause what runs out.',
      },
    ],
  },
} satisfies Record<
  Idioma,
  {
    etiqueta: string;
    titulo: string;
    intro: string;
    nota: string;
    iphoneTitulo: string;
    iphoneIntro: string;
    iphonePasos: { img: string; texto: string; alt: string }[];
    navegadorGuia: string;
    apps: { app: AppDivoox; nombre: string; para: string; texto: string }[];
  }
>;

export function Descargas({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  return (
    <main className="descargas">
      <section className="descargas-cabeza">
        <span className="ld-etiqueta">{t.etiqueta}</span>
        <h1>{t.titulo}</h1>
        <p>{t.intro}</p>
      </section>
      <ul className="descargas-apps">
        {t.apps.map((a) => (
          <li key={a.app} className="descargas-app" data-testid={`descarga-${a.app}`}>
            <img
              className="descargas-icono"
              src={`/marca/app-${a.app}.webp`}
              alt=""
              width={96}
              height={96}
            />
            <h2>{a.nombre}</h2>
            <strong className="descargas-para">{a.para}</strong>
            <p>{a.texto}</p>
            <TresFormas app={a.app} idioma={idioma} />
          </li>
        ))}
      </ul>
      <p className="descargas-nota">{t.nota}</p>
      {/* C-DESCARGAS-TRES-FORMAS: los pasos del iPhone, con capturas reales de Safari en un iPhone. */}
      <section id="iphone" className="descargas-iphone-pasos" data-testid="descargas-navegador">
        <h2>{t.iphoneTitulo}</h2>
        <p>{t.iphoneIntro}</p>
        <ol>
          {t.iphonePasos.map((p, i) => (
            <li key={p.img}>
              <img
                src={`/docs/iphone-web-${p.img}-${idioma}.webp`}
                alt={p.alt}
                width={220}
                height={478}
                loading="lazy"
              />
              <span className="descargas-paso-numero">{i + 1}</span>
              <p>{p.texto}</p>
            </li>
          ))}
        </ol>
        {/* C-GUIA-INSTALAR-NAVEGADOR: la guía completa en Docs (avisos, Android, límites). */}
        <a href={`${idioma === 'es' ? '/es' : ''}/docs/account/install-from-browser`}>
          {t.navegadorGuia}
        </a>
      </section>
    </main>
  );
}
