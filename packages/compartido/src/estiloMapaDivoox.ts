/**
 * C-MAPA-GOOGLE-WEB y C-MAPA-DIA-NOCHE (14 nov 2026) y sistema de diseño fase cero (aprobado por
 * Richard el 16 nov 2026, sección 7) — todos los países. Los DOS estilos del mapa de Divoox, de una
 * sola fuente (las paletas de abajo):
 *
 * - «Día»: suelo gris muy claro, manzanas un tono más, calles y avenidas blancas, parques verdes y
 *   agua celeste suaves, nombres en gris. La ruta en tinta y el destino en rojo resaltan encima.
 * - «Noche»: grafito (suelo casi negro, calles y avenidas en grises oscuros), nombres en gris.
 *
 * Sin rojo en el mapa base: el rojo #F20D20 es de nuestras marcas y de los problemas. Sin puntos de
 * interés ni transporte (solo los parques, como mancha de color sin rótulo).
 *
 * Cada estilo sale en dos formatos, los dos de estas mismas paletas:
 * - `ESTILO_MAPA_DIA` / `ESTILO_MAPA_NOCHE` (formato clásico de reglas): lo usa el código en la opción
 *   `styles` del mapa de Google sin Map ID y en `customMapStyle` de las apps de Android.
 * - `ESTILO_NUBE_DIA` / `ESTILO_NUBE_NOCHE` (formato de los estilos en la nube): se importan en la
 *   consola de Google Cloud («Map styles» → «Create style» → pestaña JSON) y se asocian al Map ID
 *   «Divoox web» como estilo claro y oscuro. Con Map ID el estilo NO sale del código.
 *
 * Los archivos de `identidad-divoox/` (`mapa-google-estilo-divoox-dia.json`, `…-noche.json`,
 * `mapa-google-nube-dia.json`, `…-noche.json`) se generan con
 * `node scripts/marca/generar-estilos-mapa.mjs`; una prueba exige que sean iguales a estas constantes.
 * Ficha con las fuentes: docs/investigaciones-rea/2026-11-14-mapa-dia-noche-e-isotipo.md
 */
export type ReglaEstiloMapa = {
  featureType?: string;
  elementType?: string;
  stylers: Record<string, string | number>[];
};

export type PaletaMapa = {
  nombre: string;
  tierra: string;
  calle: string;
  bordeCalle: string;
  avenida: string;
  bordeAvenida: string;
  autopista: string;
  bordeAutopista: string;
  agua: string;
  parque: string;
  /** Los edificios (de cerca se ven en relieve): un tono apenas distinto de la tierra. */
  edificio: string;
  texto: string;
  textoFuerte: string;
  bordeTexto: string;
  textoAgua: string;
};

export const PALETA_MAPA_DIA: PaletaMapa = {
  nombre: 'Día · gris Divoox',
  tierra: '#EEF0F3',
  calle: '#FFFFFF',
  bordeCalle: '#E3E6EA',
  avenida: '#FFFFFF',
  bordeAvenida: '#E3E6EA',
  autopista: '#FFFFFF',
  bordeAutopista: '#E3E6EA',
  agua: '#CFE3F3',
  parque: '#DCEFE0',
  edificio: '#E3E6EA',
  texto: '#8A919C',
  textoFuerte: '#666B73',
  bordeTexto: '#FFFFFF',
  textoAgua: '#8A919C',
};

export const PALETA_MAPA_NOCHE: PaletaMapa = {
  nombre: 'Noche · grafito Divoox',
  tierra: '#141416',
  calle: '#26262A',
  bordeCalle: '#1B1B1E',
  avenida: '#303035',
  bordeAvenida: '#1B1B1E',
  autopista: '#38383E',
  bordeAutopista: '#1B1B1E',
  agua: '#0F1923',
  parque: '#15201A',
  edificio: '#1B1B1E',
  texto: '#6E6E78',
  textoFuerte: '#A1A1AA',
  bordeTexto: '#141416',
  textoAgua: '#6E6E78',
};

/** El estilo clásico (reglas `featureType` / `elementType` / `stylers`) de una paleta. */
export function estiloDePaleta(p: PaletaMapa): ReglaEstiloMapa[] {
  return [
    { elementType: 'geometry', stylers: [{ color: p.tierra }] },
    { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: p.texto }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: p.bordeTexto }, { weight: 3 }] },
    {
      featureType: 'administrative',
      elementType: 'geometry.stroke',
      stylers: [{ color: p.bordeCalle }],
    },
    { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
    {
      featureType: 'administrative.locality',
      elementType: 'labels.text.fill',
      stylers: [{ color: p.textoFuerte }],
    },
    // Los puntos de interés se apagan enteros (figura, ícono y texto) y uno por uno, para que
    // ningún negocio, residencia o edificio público de Google quede a la vista.
    { featureType: 'poi', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
    {
      featureType: 'poi.park',
      elementType: 'geometry',
      stylers: [{ visibility: 'on' }, { color: p.parque }],
    },
    { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'off' }] },
    {
      featureType: 'landscape.man_made',
      elementType: 'geometry',
      stylers: [{ color: p.edificio }],
    },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: p.calle }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: p.bordeCalle }] },
    { featureType: 'road.local', elementType: 'labels.text.fill', stylers: [{ color: p.texto }] },
    { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: p.avenida }] },
    {
      featureType: 'road.arterial',
      elementType: 'geometry.stroke',
      stylers: [{ color: p.bordeAvenida }],
    },
    {
      featureType: 'road.arterial',
      elementType: 'labels.text.fill',
      stylers: [{ color: p.textoFuerte }],
    },
    { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: p.autopista }] },
    {
      featureType: 'road.highway',
      elementType: 'geometry.stroke',
      stylers: [{ color: p.bordeAutopista }],
    },
    {
      featureType: 'road.highway',
      elementType: 'labels.text.fill',
      stylers: [{ color: p.textoFuerte }],
    },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: p.agua }] },
    { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: p.textoAgua }] },
  ];
}

/** Una regla del formato de los estilos en la nube de Google (referencia «JSON style reference»). */
export type ReglaEstiloNube = {
  id: string;
  geometry?: { visible?: boolean; fillColor?: string; strokeColor?: string };
  label?: {
    visible?: boolean;
    textFillColor?: string;
    textStrokeColor?: string;
  };
};
export type EstiloNube = {
  variant: 'light' | 'dark';
  backgroundColor: string;
  styles: ReglaEstiloNube[];
};

/** El estilo en la nube (el que se importa en la consola de Google) de una paleta. */
export function estiloNubeDePaleta(p: PaletaMapa, variante: 'light' | 'dark'): EstiloNube {
  const texto = (color: string) => ({ textFillColor: color, textStrokeColor: p.bordeTexto });
  const oculto = { geometry: { visible: false }, label: { visible: false } };
  // Cada regla lleva solo los elementos que el editor de Google reconoce para ese identificador
  // (comprobado al importarlo el 14 nov 2026: sin advertencias).
  return {
    variant: variante,
    backgroundColor: p.tierra,
    styles: [
      { id: 'natural.land', geometry: { fillColor: p.tierra } },
      // La mancha de «zona urbana» tapa la tierra en las ciudades: va del mismo color.
      { id: 'infrastructure.urbanArea', geometry: { fillColor: p.tierra } },
      { id: 'natural.water', geometry: { fillColor: p.agua }, label: texto(p.textoAgua) },
      // Ningún punto de interés de Google a la vista: ni la figura, ni el pin, ni el texto.
      { id: 'pointOfInterest', ...oculto },
      {
        id: 'pointOfInterest.recreation.park',
        geometry: { visible: true, fillColor: p.parque },
        label: { visible: false },
      },
      { id: 'infrastructure.building', geometry: { fillColor: p.edificio } },
      { id: 'infrastructure.transitStation', label: { visible: false } },
      { id: 'infrastructure.railwayTrack', geometry: { visible: false } },
      { id: 'infrastructure.businessCorridor', geometry: { visible: false } },
      { id: 'political.landParcel', geometry: { visible: false } },
      { id: 'political.city', label: texto(p.textoFuerte) },
      { id: 'political.sublocality', label: texto(p.texto) },
      { id: 'political.neighborhood', label: texto(p.texto) },
      {
        id: 'infrastructure.roadNetwork.road',
        geometry: { fillColor: p.calle, strokeColor: p.bordeCalle },
        label: texto(p.texto),
      },
      {
        id: 'infrastructure.roadNetwork.road.arterial',
        geometry: { fillColor: p.avenida, strokeColor: p.bordeAvenida },
        label: texto(p.textoFuerte),
      },
      {
        id: 'infrastructure.roadNetwork.road.highway',
        geometry: { fillColor: p.autopista, strokeColor: p.bordeAutopista },
        label: texto(p.textoFuerte),
      },
    ],
  };
}

export const ESTILO_MAPA_DIA = estiloDePaleta(PALETA_MAPA_DIA);
export const ESTILO_MAPA_NOCHE = estiloDePaleta(PALETA_MAPA_NOCHE);
export const ESTILO_NUBE_DIA = estiloNubeDePaleta(PALETA_MAPA_DIA, 'light');
export const ESTILO_NUBE_NOCHE = estiloNubeDePaleta(PALETA_MAPA_NOCHE, 'dark');

export type TemaMapa = 'dia' | 'noche';

/** El estilo clásico del tema (para `styles` sin Map ID y `customMapStyle` en Android). */
export const estiloMapaDe = (tema: TemaMapa): ReglaEstiloMapa[] =>
  tema === 'noche' ? ESTILO_MAPA_NOCHE : ESTILO_MAPA_DIA;

/**
 * C-MAPA-GOOGLE-AL-MANEJAR (Richard, 21 dic 2026; todos los países): el estilo de los mapas de manejo
 * de Driver (esperando carreras y en el viaje). Sus palabras, con su Android en la mano: «yo sigo sin
 * ver el mapa en 3D… usted tiene seleccionado un mapa plano». El estilo de siempre apaga edificios y
 * locales; al manejar hacen falta para ubicarse.
 * - De día: ninguna regla. Es el mapa de Google como viene, con edificios en relieve y locales.
 * - De noche: la noche de Divoox (Google no trae mapa oscuro sin estilo), sin las reglas que apagan
 *   los locales y sus íconos, y con sus nombres en un gris que se lee sobre el fondo oscuro.
 * No toca el estilo de la web ni el de los demás mapas de las apps.
 */
export const estiloMapaManejoDe = (tema: TemaMapa): ReglaEstiloMapa[] =>
  tema === 'noche'
    ? [
        ...REGLAS_MANEJO_NOCHE.filter(
          (r) =>
            !r.stylers.some((s) => s.visibility === 'off') ||
            !(
              r.featureType?.startsWith('poi') ||
              (!r.featureType && r.elementType === 'labels.icon')
            ),
        ),
        {
          featureType: 'poi',
          elementType: 'labels.text.fill',
          stylers: [{ color: NOCHE_MANEJO.textoFuerte }],
        },
        ...VIAS_DE_NOCHE_AL_MANEJAR,
      ]
    : [];

/**
 * C-MAPA-COMO-GOOGLE (22 dic 2026, Richard en Novi: «marca una sola raya negra… ¿por qué no marca las
 * 4 vías?»). De noche, al manejar, cada nivel de vía con su tono (autopista más clara que la avenida,
 * y la avenida más que la calle), con su borde oscuro y sus nombres legibles: se ve el ancho de cada
 * calle como en el modo noche de Google Maps. Grises neutros (sin colores de marca en el mapa base).
 */
const NOCHE_MANEJO: PaletaMapa = {
  ...PALETA_MAPA_NOCHE,
  tierra: '#31444B',
  edificio: '#31444B',
  calle: '#A1AEBB',
  avenida: '#C6D0DA',
  autopista: '#E6EBF0',
  bordeCalle: '#181F22',
  bordeAvenida: '#181F22',
  bordeAutopista: '#181F22',
  texto: '#C3C6CA',
  textoFuerte: '#C3C6CA',
  bordeTexto: '#12191C',
  parque: '#133E36',
  agua: '#10313D',
  textoAgua: '#FFFFFF',
};
const REGLAS_MANEJO_NOCHE = estiloDePaleta(NOCHE_MANEJO);
export const VIAS_DE_NOCHE_AL_MANEJAR: ReglaEstiloMapa[] = [
  {
    featureType: 'road.local',
    elementType: 'geometry.fill',
    stylers: [{ color: NOCHE_MANEJO.calle }],
  },
  {
    featureType: 'road.arterial',
    elementType: 'geometry.fill',
    stylers: [{ color: NOCHE_MANEJO.avenida }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry.fill',
    stylers: [{ color: NOCHE_MANEJO.autopista }],
  },
];

/** El color de fondo mientras el mapa carga (el de la tierra del tema). */
export const fondoMapaDe = (tema: TemaMapa): string =>
  (tema === 'noche' ? PALETA_MAPA_NOCHE : PALETA_MAPA_DIA).tierra;

/** Los archivos de `identidad-divoox/` y la constante que tiene que ser igual a cada uno. */
export const ARCHIVOS_ESTILO_MAPA: Record<string, unknown> = {
  'mapa-google-estilo-divoox-dia.json': ESTILO_MAPA_DIA,
  'mapa-google-estilo-divoox-noche.json': ESTILO_MAPA_NOCHE,
  'mapa-google-nube-dia.json': ESTILO_NUBE_DIA,
  'mapa-google-nube-noche.json': ESTILO_NUBE_NOCHE,
};
