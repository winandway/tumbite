import { useState } from 'react';
import { type Idioma, MARCA, enIdioma } from '@tumbite/compartido';
import ARCHIVOS from './centroMarcaArchivos.json';
import { Icono } from './Icono';

/**
 * C-CENTRO-MARCA (30 nov 2026, orden de Richard por Gerencia, roadmap 0.49): el centro de marca
 * público (/brand y /es/brand; /marca, /es/marca y /en/brand llevan aquí). Logotipo, isotipo y
 * emblemas en SVG, PNG y PDF, los colores con sus códigos, las tipografías, qué sí y qué no, los
 * paquetes de publicidad y «Descargar todo» en .zip. Las vistas previas son los vectores del sitio
 * (/marca/*.svg); los archivos para bajar viven en el almacén (/media/marca/<archivo>), armados por
 * scripts/marca/generar-centro-marca.mjs. La página solo ofrece lo que el kit de verdad trae: lee
 * centroMarcaArchivos.json, que escribe ese mismo guion.
 */
export const ENLACE_KIT = '/media/marca/';
const KIT = new Map(Object.entries(ARCHIVOS as Record<string, number>));
const de = <V,>(tabla: Record<string, V>, clave: string) =>
  new Map(Object.entries(tabla)).get(clave);

type Pieza = { id: string; vista: string; fondo: string; es: string; en: string };

const PIEZAS: { grupo: 'logo' | 'isotipo' | 'emblemas'; piezas: Pieza[] }[] = [
  {
    grupo: 'logo',
    piezas: [
      {
        id: 'divoox-logo',
        vista: 'divoox-logo.svg',
        fondo: '#FFFFFF',
        es: 'Logo para fondo claro',
        en: 'Logo for light backgrounds',
      },
      {
        id: 'divoox-logo-fondo-oscuro',
        vista: 'divoox-logo-oscuro.svg',
        fondo: MARCA.colores.secundario,
        es: 'Logo para fondo oscuro',
        en: 'Logo for dark backgrounds',
      },
      {
        id: 'divoox-logo-blanco',
        vista: 'divoox-logo-blanco.svg',
        fondo: MARCA.colores.primario,
        es: 'Logo blanco, sobre rojo',
        en: 'White logo, on red',
      },
      {
        id: 'divoox-logotipo',
        vista: 'divoox-palabra.svg',
        fondo: '#FFFFFF',
        es: 'Logotipo (solo la palabra)',
        en: 'Wordmark (the word only)',
      },
      {
        id: 'divoox-logotipo-fondo-oscuro',
        vista: 'divoox-palabra-oscuro.svg',
        fondo: MARCA.colores.secundario,
        es: 'Logotipo para fondo oscuro',
        en: 'Wordmark for dark backgrounds',
      },
    ],
  },
  {
    grupo: 'isotipo',
    piezas: [
      {
        id: 'divoox-isotipo',
        vista: 'divoox-isotipo.svg',
        fondo: '#FFFFFF',
        es: 'Isotipo para fondo claro',
        en: 'Symbol for light backgrounds',
      },
      {
        id: 'divoox-isotipo-fondo-oscuro',
        vista: 'divoox-isotipo-oscuro.svg',
        fondo: MARCA.colores.secundario,
        es: 'Isotipo para fondo oscuro',
        en: 'Symbol for dark backgrounds',
      },
      {
        id: 'divoox-isotipo-fondo-rojo',
        vista: 'divoox-isotipo-blanco.svg',
        fondo: MARCA.colores.primario,
        es: 'Isotipo sobre rojo',
        en: 'Symbol on red',
      },
    ],
  },
  {
    grupo: 'emblemas',
    piezas: [
      {
        id: 'divoox-emblema-app',
        vista: 'divoox-isotipo-blanco.svg',
        fondo: MARCA.colores.primario,
        es: 'App Divoox',
        en: 'Divoox app',
      },
      {
        id: 'divoox-emblema-driver',
        vista: 'divoox-isotipo-oscuro.svg',
        fondo: MARCA.colores.logistica,
        es: 'App Divoox Driver',
        en: 'Divoox Driver app',
      },
      {
        id: 'divoox-emblema-merchant',
        vista: 'divoox-isotipo-oscuro.svg',
        fondo: MARCA.colores.secundario,
        es: 'App Divoox Merchant',
        en: 'Divoox Merchant app',
      },
    ],
  },
];

/**
 * C-QR-APPS (8 dic 2026, orden de Richard): el QR de cada app en Google Play, para camisetas e
 * impresos. Los arma scripts/marca/generar-qr-apps.mjs (isotipo aprobado al centro, nivel H) y los
 * comprueba comprobar-qr-apps.mjs con dos lectores, también simulados a 5 cm.
 */
const QRS = [
  {
    id: 'app',
    idEn: 'app-en',
    es: 'Descarga Divoox',
    en: 'Download Divoox',
    paquete: 'com.windoce.tumbite',
  },
  { id: 'driver', es: 'Divoox Driver', en: 'Divoox Driver', paquete: 'com.windoce.tumbite.driver' },
  {
    id: 'merchant',
    es: 'Divoox Merchant',
    en: 'Divoox Merchant',
    paquete: 'com.windoce.tumbite.restaurants',
  },
];

const RGB = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(' ');

const COLORES = [
  {
    hex: MARCA.colores.primario,
    es: 'Rojo Divoox',
    en: 'Divoox Red',
    uso: { es: 'El color de la marca.', en: 'The brand color.' },
  },
  {
    hex: MARCA.colores.acento,
    es: 'Rojo oscuro',
    en: 'Dark red',
    uso: {
      es: 'Apoyo del rojo: bordes y botones al pasar el mouse.',
      en: 'Supports the red: borders and button hover.',
    },
  },
  {
    hex: MARCA.colores.secundario,
    es: 'Negro',
    en: 'Black',
    uso: { es: 'Textos y fondos oscuros.', en: 'Text and dark backgrounds.' },
  },
  {
    hex: MARCA.colores.fondo,
    es: 'Blanco',
    en: 'White',
    uso: { es: 'Fondos claros.', en: 'Light backgrounds.' },
  },
  {
    hex: MARCA.colores.gris,
    es: 'Gris',
    en: 'Gray',
    uso: { es: 'Textos de apoyo.', en: 'Supporting text.' },
  },
  {
    hex: MARCA.colores.logistica,
    es: 'Azul petróleo',
    en: 'Petrol blue',
    uso: {
      es: 'Las letras del logo sobre fondo claro, Divoox Driver y logística.',
      en: 'Logo lettering on light backgrounds, Divoox Driver and logistics.',
    },
  },
];

const T = {
  es: {
    etiqueta: 'Centro de marca',
    titulo: 'La marca Divoox',
    texto:
      'Logotipo, isotipo, emblemas, colores, tipografías y piezas listas para publicar. Úsalos tal cual: así Divoox se ve igual en todas partes.',
    todo: 'Descargar todo (.zip)',
    atajoCamisa: 'Ir a la camisa oficial',
    grupos: { logo: 'Logotipo', isotipo: 'Isotipo', emblemas: 'Emblemas de las apps' },
    gruposTexto: {
      logo: 'El logo completo es la firma de Divoox. El logotipo es solo la palabra.',
      isotipo: 'El símbolo de Divoox. Va solo cuando el espacio es pequeño.',
      emblemas: 'El ícono de cada app, con su color.',
    },
    qr: 'Códigos QR de las apps',
    qrTexto:
      'Cada código abre su app en Google Play. Listos para camisetas, volantes y vitrinas: impresos a 5 cm o más se leen con la cámara del celular.',
    qrClaro: 'Para fondo claro',
    qrOscuro: 'Para fondo oscuro',
    qrTransparente: 'PNG sin fondo',
    qrTodo: 'Todos los QR (.zip)',
    colores: 'Colores',
    copiar: 'Copiar',
    copiado: 'Copiado',
    tipos: 'Tipografías',
    tipoPoppins: 'Para títulos y botones.',
    tipoMontserrat: 'Para los textos.',
    verFuente: 'Ver en Google Fonts',
    siNo: 'Qué sí y qué no',
    si: 'Sí',
    no: 'No',
    sies: [
      'Usa los archivos tal cual, sin redibujarlos.',
      'Deja espacio libre alrededor del logo.',
      'En tamaños pequeños, usa el isotipo.',
      'Sobre fondo claro, la versión clara; sobre fondo oscuro, la de fondo oscuro.',
      'Sobre rojo, el logo blanco.',
    ],
    noes: [
      'Estirar, inclinar o girar el logo.',
      'Ponerle sombras, brillos o efectos 3D.',
      'Cambiar sus colores.',
      'Poner el logo con la X roja sobre fondo rojo.',
    ],
    ejemplos: ['Estirado', 'Con sombra', 'Otro color', 'X roja sobre rojo'],
    publicidad: 'Paquetes de publicidad',
    publicidadTexto:
      'Piezas para redes en tres medidas (cuadrado, historia vertical y banner), en rojo y en negro.',
    paqueteEs: 'Paquete en español (.zip)',
    paqueteEn: 'Paquete en inglés (.zip)',
    medidas: { cuadrado: 'Cuadrado', historia: 'Historia', banner: 'Banner' },
    legal:
      'Divoox es una marca de Windoce, LLC. Estos archivos son para hablar de Divoox o anunciarlo; no se pueden usar para hacer creer que otra empresa es Divoox.',
  },
  en: {
    etiqueta: 'Brand center',
    titulo: 'The Divoox brand',
    texto:
      'Logo, symbol, app emblems, colors, typefaces and ready-to-post pieces. Use them as they are, so Divoox looks the same everywhere.',
    todo: 'Download all (.zip)',
    atajoCamisa: 'Go to the official shirt',
    grupos: { logo: 'Logo', isotipo: 'Symbol', emblemas: 'App emblems' },
    gruposTexto: {
      logo: 'The full logo is the Divoox signature. The wordmark is the word only.',
      isotipo: 'The Divoox symbol. Use it alone when space is small.',
      emblemas: 'The icon of each app, in its color.',
    },
    qr: 'App QR codes',
    qrTexto:
      'Each code opens its app on Google Play. Ready for T-shirts, flyers and storefronts: printed at 5 cm (2 in) or larger, any phone camera reads them.',
    qrClaro: 'For light backgrounds',
    qrOscuro: 'For dark backgrounds',
    qrTransparente: 'PNG, no background',
    qrTodo: 'All QR codes (.zip)',
    colores: 'Colors',
    copiar: 'Copy',
    copiado: 'Copied',
    tipos: 'Typefaces',
    tipoPoppins: 'For headlines and buttons.',
    tipoMontserrat: 'For body text.',
    verFuente: 'View on Google Fonts',
    siNo: 'Do’s and don’ts',
    si: 'Do',
    no: 'Don’t',
    sies: [
      'Use the files as they are, without redrawing them.',
      'Leave clear space around the logo.',
      'At small sizes, use the symbol.',
      'On light backgrounds, the light version; on dark backgrounds, the dark-background version.',
      'On red, the white logo.',
    ],
    noes: [
      'Stretch, slant or rotate the logo.',
      'Add shadows, glows or 3D effects.',
      'Change its colors.',
      'Place the logo with the red X on red.',
    ],
    ejemplos: ['Stretched', 'With a shadow', 'Another color', 'Red X on red'],
    publicidad: 'Advertising packs',
    publicidadTexto:
      'Social media pieces in three sizes (square, vertical story and banner), in red and in black.',
    paqueteEs: 'Spanish pack (.zip)',
    paqueteEn: 'English pack (.zip)',
    medidas: { cuadrado: 'Square', historia: 'Story', banner: 'Banner' },
    legal:
      'Divoox is a trademark of Windoce, LLC. These files are for talking about or advertising Divoox; they may not be used to suggest that another company is Divoox.',
  },
};

const peso = (bytes: number) =>
  bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Un botón de descarga por formato, solo si el kit lo trae. */
function Formatos({ id }: { id: string }) {
  return (
    <div className="marca-formatos">
      {(['svg', 'png', 'pdf'] as const).map((ext) => {
        const archivo = `${id}.${ext}`;
        const bytes = KIT.get(archivo);
        return bytes ? (
          <a
            key={ext}
            href={`${ENLACE_KIT}${archivo}`}
            download={archivo}
            aria-label={`${ext.toUpperCase()} · ${archivo}`}
          >
            {ext.toUpperCase()} <small>{peso(bytes)}</small>
          </a>
        ) : null;
      })}
    </div>
  );
}

/** Las descargas de un QR: SVG, PNG con fondo y PNG sin fondo, solo si el kit las trae. */
function QrFormatos({ base, sinFondo }: { base: string; sinFondo: string }) {
  const opciones = [
    { archivo: `${base}.svg`, nombre: 'SVG' },
    { archivo: `${base}.png`, nombre: 'PNG' },
    { archivo: `${base}-transparente.png`, nombre: sinFondo },
  ];
  return (
    <div className="marca-formatos">
      {opciones.map(({ archivo, nombre }) => {
        const bytes = KIT.get(archivo);
        return bytes ? (
          <a key={archivo} href={`${ENLACE_KIT}${archivo}`} download={archivo}>
            {nombre} <small>{peso(bytes)}</small>
          </a>
        ) : null;
      })}
    </div>
  );
}

function Muestra({
  hex,
  nombre,
  uso,
  t,
}: {
  hex: string;
  nombre: string;
  uso: string;
  t: { copiar: string; copiado: string };
}) {
  const copiar = async (e: React.MouseEvent<HTMLButtonElement>) => {
    const boton = e.currentTarget;
    try {
      await navigator.clipboard.writeText(hex);
      boton.textContent = t.copiado;
      setTimeout(() => {
        boton.textContent = t.copiar;
      }, 1500);
    } catch {
      /* Sin portapapeles el código sigue a la vista para copiarlo a mano. */
    }
  };
  return (
    <li className="marca-color">
      <span className="marca-color-muestra" style={{ background: hex }} aria-hidden="true" />
      <strong>{nombre}</strong>
      <code>{hex}</code>
      <small>RGB {RGB(hex)}</small>
      <p>{uso}</p>
      <button type="button" className="marca-copiar" onClick={copiar}>
        {t.copiar}
      </button>
    </li>
  );
}

/**
 * C-CAMISA-OFICIAL (12 dic 2026, orden de Richard): la camisa oficial, para que quien manda a hacer
 * camisas baje el modelo y lo lleve a la imprenta. Es una sola: negra, de manga larga. Se voltea al
 * pasarle el mouse, al tocarla y con el botón «Ver espalda» (teclado). Las vistas y el arte los arma
 * scripts/marca/generar-camisa.mjs y viven en el almacén, como los QR (C-PAQUETE-DIETA).
 */
const T_CAMISA = {
  es: {
    titulo: 'Camisa oficial Divoox',
    texto:
      'Es una sola: negra, de manga larga. Descarga los archivos y llévalos a quien te hace las camisas: ya traen cada pieza en su tamaño y en su lugar.',
    ayuda: 'Pasa el mouse sobre la camisa o tócala para voltearla.',
    frente: 'Frente',
    espalda: 'Espalda',
    verEspalda: 'Ver espalda',
    verFrente: 'Ver frente',
    altFrente:
      'Camisa oficial Divoox, negra de manga larga, de frente: el logo en blanco en el pecho y, debajo, los QR de las tres apps y divoox.com.',
    altEspalda:
      'Camisa oficial Divoox, de espalda: tres franjas verticales al centro, una roja entre dos blancas, cortadas por el logo en blanco.',
    puntos: [
      'El pecho lleva el logo en blanco y, debajo, los QR de las tres apps.',
      'La espalda lleva las tres franjas y el logo. Debajo no va ningún texto.',
      'Cada QR se imprime a 5 cm o más, para que la cámara del celular lo lea.',
      'Antes de hacerlas todas, imprime una y prueba los QR con tu celular.',
    ],
    arteFrente: 'Arte del frente',
    arteEspalda: 'Arte de la espalda',
    sinFondo: 'PNG sin fondo',
    medidas: 'Hoja de medidas y colores (PDF)',
    medidasTexto: 'Cuánto mide cada pieza, dónde va y los colores exactos.',
    todo: 'Todo para la imprenta (.zip)',
  },
  en: {
    titulo: 'Official Divoox shirt',
    texto:
      'There is only one: black, long sleeve. Download the files and take them to your print shop: every piece already comes at its size and in its place.',
    ayuda: 'Hover over the shirt or tap it to flip it.',
    frente: 'Front',
    espalda: 'Back',
    verEspalda: 'See the back',
    verFrente: 'See the front',
    altFrente:
      'Official Divoox shirt, black with long sleeves, front: the white logo on the chest and, below it, the QR codes of the three apps and divoox.com.',
    altEspalda:
      'Official Divoox shirt, back: three vertical stripes down the center, one red between two white, cut by the white logo.',
    puntos: [
      'The chest carries the white logo and, below it, the QR codes of the three apps.',
      'The back carries the three stripes and the logo. No text goes under them.',
      'Print each QR code at 5 cm (2 in) or larger, so phone cameras can read it.',
      'Before making them all, print one and test the QR codes with your phone.',
    ],
    arteFrente: 'Front artwork',
    arteEspalda: 'Back artwork',
    sinFondo: 'PNG, no background',
    medidas: 'Size and color sheet (PDF)',
    medidasTexto: 'How big each piece is, where it goes and the exact colors.',
    todo: 'Everything for the print shop (.zip)',
  },
};

/** Las descargas del arte de un lado: SVG, PDF y PNG sin fondo, solo si el kit las trae. */
function ArteFormatos({ base, sinFondo }: { base: string; sinFondo: string }) {
  const opciones = [
    { archivo: `${base}.svg`, nombre: 'SVG' },
    { archivo: `${base}.pdf`, nombre: 'PDF' },
    { archivo: `${base}.png`, nombre: sinFondo },
  ];
  return (
    <div className="marca-formatos">
      {opciones.map(({ archivo, nombre }) => {
        const bytes = KIT.get(archivo);
        return bytes ? (
          <a key={archivo} href={`${ENLACE_KIT}${archivo}`} download={archivo}>
            {nombre} <small>{peso(bytes)}</small>
          </a>
        ) : null;
      })}
    </div>
  );
}

function CamisaOficial({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T_CAMISA, idioma);
  // Fijada: la dejó de espalda con el botón o tocándola. Encima: el mouse está sobre la camisa.
  const [fijada, setFijada] = useState(false);
  const [encima, setEncima] = useState(false);
  const espalda = fijada || encima;
  const vistaFrente = `${ENLACE_KIT}divoox-camisa-vista-frente-${idioma}.svg`;
  const vistaEspalda = `${ENLACE_KIT}divoox-camisa-vista-espalda.svg`;
  const medidas = `divoox-camisa-medidas-${idioma}.pdf`;
  const todo = 'divoox-camisa-oficial.zip';
  return (
    <section className="ld-seccion camisa" id="shirt" data-testid="marca-camisa">
      <h2>{t.titulo}</h2>
      <p>{t.texto}</p>
      <div className="camisa-cuerpo">
        <div className="camisa-mesa">
          <div
            className="camisa-escena"
            data-testid="camisa-escena"
            data-lado={espalda ? 'espalda' : 'frente'}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setEncima(true)}
            onPointerLeave={() => setEncima(false)}
            onPointerUp={(e) => e.pointerType !== 'mouse' && setFijada((f) => !f)}
          >
            <div className="camisa-giro">
              <img
                className="camisa-cara"
                src={vistaFrente}
                alt={t.altFrente}
                aria-hidden={espalda}
              />
              <img
                className="camisa-cara camisa-cara-espalda"
                src={vistaEspalda}
                alt={t.altEspalda}
                aria-hidden={!espalda}
              />
            </div>
          </div>
          <div className="camisa-controles">
            <strong aria-live="polite">{espalda ? t.espalda : t.frente}</strong>
            <button
              type="button"
              className="camisa-voltear"
              data-testid="camisa-voltear"
              onClick={() => {
                setFijada(!espalda);
                setEncima(false);
              }}
            >
              <Icono nombre="ver" tamano={18} /> {espalda ? t.verFrente : t.verEspalda}
            </button>
          </div>
          <small className="camisa-ayuda">{t.ayuda}</small>
        </div>

        <div className="camisa-datos">
          <ul className="camisa-puntos">
            {t.puntos.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <div className="marca-qr-version">
            <span>{t.arteFrente}</span>
            <ArteFormatos base={`divoox-camisa-frente-${idioma}`} sinFondo={t.sinFondo} />
          </div>
          <div className="marca-qr-version">
            <span>{t.arteEspalda}</span>
            <ArteFormatos base="divoox-camisa-espalda" sinFondo={t.sinFondo} />
          </div>
          <div className="marca-qr-version">
            <span>{t.medidasTexto}</span>
            <div className="marca-formatos">
              <a href={`${ENLACE_KIT}${medidas}`} download={medidas}>
                {t.medidas} <small>{peso(KIT.get(medidas) ?? 0)}</small>
              </a>
            </div>
          </div>
          <a
            className="boton camisa-todo"
            href={`${ENLACE_KIT}${todo}`}
            download={todo}
            data-testid="camisa-todo"
          >
            {t.todo} · {peso(KIT.get(todo) ?? 0)}
          </a>
        </div>
      </div>
    </section>
  );
}

export function CentroMarca({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const zip = (a: string) => `${ENLACE_KIT}${a}`;
  return (
    <main className="ld inv marca" data-testid="centro-marca">
      <section className="inv-hero">
        <span className="ld-etiqueta">{t.etiqueta}</span>
        <h1>{t.titulo}</h1>
        <p className="ld-entrada">{t.texto}</p>
        <a
          className="boton"
          href={zip('divoox-marca.zip')}
          download="divoox-marca.zip"
          data-testid="marca-todo"
        >
          {t.todo} · {peso(KIT.get('divoox-marca.zip') ?? 0)}
        </a>
        {KIT.has('divoox-camisa-oficial.zip') ? (
          <div className="marca-formatos marca-atajos">
            <a href="#shirt" data-testid="marca-atajo-camisa">
              {t.atajoCamisa}
            </a>
          </div>
        ) : null}
      </section>

      {PIEZAS.map(({ grupo, piezas }) => (
        <section key={grupo} className="ld-seccion">
          <h2>{de(t.grupos, grupo)}</h2>
          <p>{de(t.gruposTexto, grupo)}</p>
          <ul className={`marca-piezas marca-${grupo}`}>
            {piezas.map((p) => (
              <li key={p.id}>
                <div
                  className={`marca-vista${grupo === 'emblemas' ? ' marca-vista-emblema' : ''}`}
                  style={{ background: grupo === 'emblemas' ? 'transparent' : p.fondo }}
                >
                  {grupo === 'emblemas' ? (
                    <span className="marca-emblema" style={{ background: p.fondo }}>
                      <img src={`/marca/${p.vista}`} alt="" />
                    </span>
                  ) : (
                    <img src={`/marca/${p.vista}`} alt="" />
                  )}
                </div>
                <strong>{idioma === 'en' ? p.en : p.es}</strong>
                <Formatos id={p.id} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {KIT.has('divoox-camisa-oficial.zip') ? <CamisaOficial idioma={idioma} /> : null}

      {KIT.has('divoox-qr-apps.zip') ? (
        <section className="ld-seccion" data-testid="marca-qr">
          <h2>{t.qr}</h2>
          <p>{t.qrTexto}</p>
          <ul className="marca-piezas marca-qr">
            {QRS.map(({ idEn, ...q }) => ({ ...q, id: idioma === 'en' && idEn ? idEn : q.id })).map(
              (q) => (
                <li key={q.id}>
                  <div className="marca-vista marca-vista-qr">
                    <img
                      src={`${ENLACE_KIT}divoox-qr-${q.id}-claro.svg`}
                      alt={`QR · ${idioma === 'en' ? q.en : q.es}`}
                    />
                  </div>
                  <strong>{idioma === 'en' ? q.en : q.es}</strong>
                  <small className="marca-qr-paquete">Google Play · {q.paquete}</small>
                  {(['claro', 'oscuro'] as const).map((v) => (
                    <div key={v} className="marca-qr-version">
                      <span>{v === 'claro' ? t.qrClaro : t.qrOscuro}</span>
                      <QrFormatos base={`divoox-qr-${q.id}-${v}`} sinFondo={t.qrTransparente} />
                    </div>
                  ))}
                </li>
              ),
            )}
          </ul>
          <div className="marca-formatos marca-paquetes">
            <a href={zip('divoox-qr-apps.zip')} download="divoox-qr-apps.zip">
              {t.qrTodo} <small>{peso(KIT.get('divoox-qr-apps.zip') ?? 0)}</small>
            </a>
          </div>
        </section>
      ) : null}

      <section className="ld-seccion">
        <h2>{t.colores}</h2>
        <ul className="marca-colores">
          {COLORES.map((c) => (
            <Muestra
              key={c.hex}
              hex={c.hex}
              nombre={idioma === 'en' ? c.en : c.es}
              uso={de(c.uso, idioma) ?? ''}
              t={t}
            />
          ))}
        </ul>
      </section>

      <section className="ld-seccion">
        <h2>{t.tipos}</h2>
        <ul className="marca-tipos">
          <li>
            <span
              className="marca-tipo-muestra"
              style={{ fontFamily: 'Poppins, sans-serif', fontWeight: 700 }}
            >
              Poppins
            </span>
            <p>{t.tipoPoppins}</p>
            <a
              href="https://fonts.google.com/specimen/Poppins"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.verFuente}
            </a>
          </li>
          <li>
            <span className="marca-tipo-muestra" style={{ fontFamily: 'Montserrat, sans-serif' }}>
              Montserrat
            </span>
            <p>{t.tipoMontserrat}</p>
            <a
              href="https://fonts.google.com/specimen/Montserrat"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.verFuente}
            </a>
          </li>
        </ul>
      </section>

      <section className="ld-seccion">
        <h2>{t.siNo}</h2>
        <div className="marca-sino">
          <div>
            <h3 className="marca-si">{t.si}</h3>
            <ul>
              {t.sies.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="marca-no">{t.no}</h3>
            <ul>
              {t.noes.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        </div>
        <ul className="marca-errores" aria-label={t.no}>
          {t.ejemplos.map((nombre, i) => (
            <li key={nombre}>
              <div
                className={`marca-vista marca-error-${i}`}
                style={{ background: i === 3 ? MARCA.colores.primario : '#FFFFFF' }}
              >
                <img
                  src={`/marca/${i === 3 ? 'divoox-logo-oscuro.svg' : 'divoox-logo.svg'}`}
                  alt=""
                />
              </div>
              <span>
                <Icono nombre="rechazar" tamano={16} /> {nombre}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="ld-seccion">
        <h2>{t.publicidad}</h2>
        <p>{t.publicidadTexto}</p>
        <ul className="marca-publicidad">
          {(['cuadrado', 'historia', 'banner'] as const).map((m) => {
            const archivo = `divoox-publicidad-${idioma}-${m}-rojo.png`;
            return KIT.has(archivo) ? (
              <li key={m}>
                <img
                  src={`${ENLACE_KIT}${archivo}`}
                  alt=""

                  className={`marca-pub-${m}`}
                />
                <span>{de(t.medidas, m)}</span>
              </li>
            ) : null;
          })}
        </ul>
        <div className="marca-formatos marca-paquetes">
          {(['es', 'en'] as const).map((i) => {
            const archivo = `divoox-publicidad-${i}.zip`;
            return KIT.has(archivo) ? (
              <a key={i} href={zip(archivo)} download={archivo}>
                {i === 'es' ? t.paqueteEs : t.paqueteEn}{' '}
                <small>{peso(KIT.get(archivo) ?? 0)}</small>
              </a>
            ) : null;
          })}
        </div>
      </section>

      <section className="ld-seccion">
        <p className="marca-legal">{t.legal}</p>
      </section>
    </main>
  );
}
