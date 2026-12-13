/**
 * C-DIVOOX-ONE-CAMILA (13 dic 2026, Richard por Gerencia): lo que no es dibujo de Camila, la que
 * atiende Divoox One. Funciones puras para poder probarlas sin celular.
 */
export type EstadoCamila = 'reposo' | 'escuchando' | 'pensando' | 'hablando';
export type CuadroCamila = 'reposo' | 'parpadeo' | 'escucha' | 'piensa' | 'habla' | 'habla2';

/** Cada cuántos tics parpadea en reposo (un tic son 350 ms: unos cuatro segundos). */
export const TICS_PARPADEO = 12;

/** Qué cara toca en cada tic: parpadea en reposo y abre y cierra la boca al hablar. */
export function cuadroCamila(estado: EstadoCamila, tic: number): CuadroCamila {
  if (estado === 'escuchando') return 'escucha';
  if (estado === 'pensando') return 'piensa';
  if (estado === 'hablando') return tic % 2 === 0 ? 'habla' : 'habla2';
  return tic % TICS_PARPADEO === TICS_PARPADEO - 1 ? 'parpadeo' : 'reposo';
}

/** Una voz del sistema, tal como la dan el celular o el navegador. */
export type VozSistema = { identifier: string; name: string; language: string; quality?: string };

// Voces de mujer conocidas en iPhone, Android y los navegadores (Safari, Chrome, Edge). Los sistemas no
// dicen el género de una voz: se reconoce por el nombre, y en Android por el código de Google según la
// lista abierta de voces de Readium (es-us-x-esc y sfb, en-us-x-tpc… son de mujer). Lo que no se
// reconoce no se elige; las voces de juguete de Apple (Flo, Sandy, Shelley, Grandma…) quedan fuera a
// propósito: suenan robóticas.
const FEMENINA =
  /female|femenin|paulina|m[oó]nica|marisol|soledad|ang[eé]lica|isabela|helena|elvira|dalia|sabina|laura|paloma|lupe|pen[eé]lope|conchita|luc[ií]a|esperanza|samantha|karen|moira|tessa|fiona|victoria|allison|\bava\b|susan|\bzoe\b|nicky|serena|kate|joanna|salli|kimberly|\bivy\b|\baria\b|jenny|michelle|zira|google español|google us english|-x-(esc|sfb|eea|eec|eee|tpc|iob|iog|tpf|sfg)\b|es-us-language/i;
const MASCULINA =
  /(^|[^a-z])male|jorge|juan|diego|carlos|ra[uú]l|pablo|[aá]lvaro|enrique|miguel|andr[eé]s|\balex\b|daniel|\bfred\b|\btom\b|aaron|arthur|\bdavid\b|\bmark\b|\bguy\b|eddy|reed|rocko|grandpa|ralph|-x-(esd|esf|eed|eef|iom|iol|tpd)\b/i;

const REGIONES_ES = ['es-us', 'es-mx', 'es-419', 'es-ve', 'es-co', 'es-ar', 'es-es'];
const REGIONES_EN = ['en-us', 'en-ca', 'en-gb', 'en-au'];

/**
 * C-DIVOOX-ONE-VOZ: la voz de Camila es de mujer, del propio celular, en el idioma de la persona. Si el
 * equipo no tiene ninguna voz de mujer reconocible en ese idioma, devuelve null y se usa la que el
 * sistema tenga por defecto: nunca falla por eso.
 */
export function elegirVozCamila(voces: VozSistema[], idioma: string): VozSistema | null {
  const lengua = idioma === 'en' ? 'en' : 'es';
  const deLengua = voces.filter((v) =>
    v.language.toLowerCase().replace('_', '-').startsWith(lengua),
  );
  const mujeres = deLengua.filter(
    (v) =>
      FEMENINA.test(`${v.name} ${v.identifier}`) && !MASCULINA.test(`${v.name} ${v.identifier}`),
  );
  if (!mujeres.length) return null;
  const regiones = lengua === 'en' ? REGIONES_EN : REGIONES_ES;
  const region = (v: VozSistema) => {
    const i = regiones.indexOf(v.language.toLowerCase().replace('_', '-'));
    return i === -1 ? regiones.length : i;
  };
  const calidad = (v: VozSistema) =>
    /enhanced|premium|neural|natural|mejorad|mejorée|verbessert/i.test(`${v.quality} ${v.name}`)
      ? 0
      : 1;
  return [...mujeres].sort((a, b) => region(a) - region(b) || calidad(a) - calidad(b))[0] ?? null;
}
