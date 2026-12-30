import { distanciaKm } from './catalogo';
import { formatoPorDefecto } from './formatoHora';
import type { Idioma } from './idiomas';

/**
 * C-CERCA-ANTES-DE-PEDIR (30 dic 2026, diseño aprobado por Richard) — todos los países. «Motos y carros
 * cerca de ti»: antes de pedir, la persona ve cuántas motos y carros libres hay cerca y en unos cuántos
 * minutos llega el más cercano. Aquí vive lo que comparten el servidor y la app: el redondeo del punto
 * de cada vehículo, los minutos y los textos.
 *
 * Privacidad: la respuesta nunca lleva identificador, nombre, placa ni celular, y el punto es el centro
 * de un cuadro de unos 170 metros (500 si hay uno solo), no donde está el conductor. Sin sesión no
 * salen puntos: solo cuántos hay y en cuántos minutos. Los minutos se calculan desde ese MISMO
 * punto redondeado: así ni preguntando desde muchos sitios se puede acercar a la posición real.
 */
export type ServicioCerca = 'moto' | 'carro';
export type PuntoCerca = { lat: number; lng: number };
export type CercaDeServicio = {
  /** El servicio se puede pedir en esa ciudad (con cero libres, la app lo dice en vez de esconderlo). */
  abierto: boolean;
  /** Cuántos libres hay dentro del radio al que el despacho ofrecería el viaje. */
  cuantos: number;
  /** Minutos aproximados del más cercano hasta el punto (null si no hay ninguno). */
  minutos: number | null;
  /** Dónde se dibujan: cuadros redondeados, los más cercanos, sin repetir y en orden fijo. */
  puntos: PuntoCerca[];
};
export type CercaRespuesta = { activo: false } | ({ activo: true } & Cerca);
export type Cerca = Record<ServicioCerca, CercaDeServicio>;

/** Lado del cuadro al que se redondea cada punto: 0,0015 grados, unos 167 metros. */
export const CUADRO_GRADOS = 0.0015;
/** Lado del cuadro grueso, unos 500 metros: cuando solo hay un conductor o quien mira no entró. */
export const CUADRO_GRUESO_GRADOS = CUADRO_GRADOS * 3;
/** Cuántos vehículos se dibujan como mucho por servicio. */
export const PUNTOS_MAXIMOS_CERCA = 10;
/** Cada cuánto pregunta la app, solo con la pantalla a la vista: la portada, una vez por minuto. */
export const MS_CERCA_PORTADA = 60_000;
/** En «Elige cómo ir», donde se decide, cada 20 segundos. */
export const MS_CERCA_ELIGIENDO = 20_000;

const seis = (n: number) => Math.round(n * 1e6) / 1e6;
const alCuadro = (n: number, lado: number) => seis((Math.floor(n / lado) + 0.5) * lado);

/** El centro del cuadro (de unos 170 m, o el que se pida) donde cae el punto; se ensancha con la latitud. */
export function redondearPuntoCerca(p: PuntoCerca, lado: number = CUADRO_GRADOS): PuntoCerca {
  const lat = alCuadro(p.lat, lado);
  const ancho = lado / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return { lat, lng: alCuadro(p.lng, ancho) };
}

/** Lo que la app manda para preguntar: su punto con tres decimales (unos 100 m), no el exacto. */
export function puntoDePregunta(p: PuntoCerca): PuntoCerca {
  return { lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000 };
}

/**
 * Minutos aproximados: la MISMA fórmula de la hora de llegada sin tráfico (`llegadaPorFormula` del
 * servidor: la recta por 1,3 de calle a 25 km/h de ciudad), hacia arriba y nunca menos de uno. No
 * llama a Google.
 */
export const FACTOR_CALLE_CERCA = 1.3;
export const KMH_CIUDAD_CERCA = 25;
export function minutosCerca(desde: PuntoCerca, hasta: PuntoCerca): number {
  const km = distanciaKm(desde, hasta) * FACTOR_CALLE_CERCA;
  return Math.max(1, Math.ceil((km / KMH_CIUDAD_CERCA) * 60));
}

/**
 * A qué hora llegaría: la espera más el viaje de la cotización, en la hora del teléfono y con el reloj
 * del país (12 horas en Estados Unidos y Venezuela, 24 en España).
 */
export function horaDeLlegadaCerca(
  p: { minutos: number; duracionS: number; idioma: Idioma; pais?: string | null },
  ahora: Date = new Date(),
): string {
  const d = new Date(ahora.getTime() + p.minutos * 60_000 + p.duracionS * 1000);
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (formatoPorDefecto(p.pais) === '24') return `${String(d.getHours()).padStart(2, '0')}:${mm}`;
  const tarde = d.getHours() >= 12;
  const h = d.getHours() % 12 || 12;
  if (p.idioma === 'en') return `${h}:${mm} ${tarde ? 'PM' : 'AM'}`;
  return `${h}:${mm} ${tarde ? 'p. m.' : 'a. m.'}`;
}

/** Lo que llega de la red, comprobado: cualquier cosa rara vale como «sin datos» y la app queda igual. */
export function leerCerca(x: unknown): Cerca | null {
  const r = x as Partial<Record<string, unknown>> | null;
  if (!r || r.activo !== true) return null;
  const uno = (v: unknown): CercaDeServicio | null => {
    const s = v as Partial<CercaDeServicio> | null;
    if (!s || typeof s.cuantos !== 'number' || !Array.isArray(s.puntos)) return null;
    const puntos = s.puntos.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng));
    const minutos = typeof s.minutos === 'number' && s.minutos > 0 ? s.minutos : null;
    // «Libres» sin minutos no se puede contar con honestidad: cuenta como ninguno.
    return {
      abierto: s.abierto === true,
      cuantos: minutos == null ? 0 : Math.max(0, Math.floor(s.cuantos)),
      minutos,
      puntos,
    };
  };
  const moto = uno(r.moto);
  const carro = uno(r.carro);
  return moto && carro ? { moto, carro } : null;
}

export const cercaDe = (c: Cerca, s: ServicioCerca): CercaDeServicio =>
  s === 'carro' ? c.carro : c.moto;
export const otroServicioCerca = (s: ServicioCerca): ServicioCerca =>
  s === 'moto' ? 'carro' : 'moto';

const cuantas = (n: number, s: ServicioCerca, en: boolean) =>
  s === 'carro'
    ? `${n} ${en ? (n === 1 ? 'car' : 'cars') : n === 1 ? 'carro' : 'carros'}`
    : `${n} ${n === 1 ? 'moto' : 'motos'}`;

/** Los textos de las cuatro pantallas, en español e inglés. */
export function textosCerca(idioma: Idioma) {
  const en = idioma === 'en';
  const nombre = (s: ServicioCerca) => (s === 'carro' ? (en ? 'Car' : 'Carro') : 'Moto');
  return {
    nombre,
    /** Portada: «a unos 2 min». */
    aMinutos: (n: number) => (en ? `about ${n} min away` : `a unos ${n} min`),
    /** «4 motos y 1 carro» + «libres cerca de ti» (la primera parte va en verde). */
    libres: (moto: number, carro: number): [string, string] => {
      const partes = [
        moto > 0 ? cuantas(moto, 'moto', en) : '',
        carro > 0 ? cuantas(carro, 'carro', en) : '',
      ].filter(Boolean);
      const libre = en ? 'available' : moto + carro === 1 ? 'libre' : 'libres';
      return [partes.join(en ? ' and ' : ' y '), `${libre} ${en ? 'near you' : 'cerca de ti'}`];
    },
    /** Debajo de la recogida: «4 motos libres» + «cerca de tu recogida». */
    libresRecogida: (n: number, s: ServicioCerca): [string, string] => [
      `${cuantas(n, s, en)} ${en ? 'available' : n === 1 ? 'libre' : 'libres'}`,
      en ? 'near your pickup' : 'cerca de tu recogida',
    ],
    masCercana: (n: number, s: ServicioCerca): [string, string] =>
      en
        ? ['The closest one is about ', `${n} min away`]
        : [`${s === 'carro' ? 'El más cercano' : 'La más cercana'} llega en unos `, `${n} min`],
    segmento: (s: ServicioCerca, minutos: number | null) =>
      minutos == null ? nombre(s) : `${nombre(s)} · ~${minutos} min`,
    eligeComoIr: en ? 'Choose your ride' : 'Elige cómo ir',
    /** Siempre como aproximado: «~2 min» (cabe a 360 de ancho; «unos 2 min», no). */
    teRecoge: (n: number) => (en ? `~${n} min away` : `Te recoge en ~${n} min`),
    llegas: (hora: string) =>
      en ? `Arrive around ${hora}` : `Llegas ${hora.startsWith('1:') ? 'a la' : 'a las'} ${hora}`,
    ninguna: (s: ServicioCerca) =>
      en ? 'None available nearby' : `${s === 'carro' ? 'Ninguno' : 'Ninguna'} libre cerca ahora`,
    teAvisamos: (s: ServicioCerca) =>
      en
        ? 'We’ll tell you when one is'
        : `Te avisamos apenas haya ${s === 'carro' ? 'uno' : 'una'}`,
    avisame: (s: ServicioCerca) =>
      en
        ? `Tell me when a ${s === 'carro' ? 'car' : 'moto'} is available`
        : `Avísame cuando haya ${s === 'carro' ? 'un carro' : 'una moto'}`,
    avisado: en
      ? 'Done. We’ll notify you in the app over the next 2 hours.'
      : 'Listo. Te avisamos por la app durante las próximas 2 horas.',
    /** El botón rojo: «Pedir moto · $1.50». */
    pedir: (s: ServicioCerca, precio: string) =>
      `${en ? `Request ${s === 'carro' ? 'car' : 'moto'}` : `Pedir ${s === 'carro' ? 'carro' : 'moto'}`} · ${precio}`,
    /** Sin nadie libre de lo suyo: el otro, aparte. «Ver carro · $2.80». */
    ver: (s: ServicioCerca, precio: string) =>
      `${en ? `See ${s === 'carro' ? 'car' : 'moto'}` : `Ver ${s === 'carro' ? 'carro' : 'moto'}`}${precio ? ` · ${precio}` : ''}`,
    cambiar: en ? 'Change' : 'Cambiar',
    calculando: en ? 'Getting the price…' : 'Calculando el precio…',
    mapa: en ? 'Map of vehicles available near you' : 'Mapa de los vehículos libres cerca de ti',
    muevete: en ? 'Get moving' : 'Muévete ahora',
    /** Portada sin nadie libre: se dice la verdad, sin esconder el servicio. */
    nadie: en
      ? 'No motos or cars available nearby right now'
      : 'Ninguna moto ni carro libre cerca ahora',
    ninguno: (s: ServicioCerca) =>
      en ? 'none nearby now' : `${s === 'carro' ? 'ninguno' : 'ninguna'} libre ahora`,
    aDondeVas: en ? 'Where to?' : '¿A dónde vas?',
  };
}
