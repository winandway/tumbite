import { distanciaKm } from '@tumbite/compartido';
import type { Env } from '../env';
import { catalogoDelSitio, lugarDePunto } from '../esperaLugar';
import { barrioGoogle, ciudadDeZona, sectorDelPunto, sectoresDeLaCiudad } from '../sectorPunto';
import { type Barrio, barriosDe } from './barrios';
import type { FilaAcuerdo, Zona } from './comun';
import type { FilaCarga } from './trato';

/**
 * C-CAMIONES-SOLO-SECTOR (Richard, 27 dic 2026) — Venezuela. Antes del acuerdo el conductor ve el sector y
 * la distancia; la dirección exacta le llega cuando el cliente acepta. El sector se saca UNA vez, al
 * publicar o cambiar la carga, y se guarda con ella: aquí nunca sale lo que escribió el cliente.
 */

type ZonaDePunta = Pick<Zona, 'id' | 'nombre' | 'pais' | 'lat' | 'lng'>;
type Punto = { lat: number; lng: number };
type Idioma = 'es' | 'en';

export const otraCiudad = (idioma: Idioma) => (idioma === 'en' ? 'Another city' : 'Otra ciudad');

const juntar = (...partes: (string | null | undefined)[]) =>
  [...new Set(partes.map((p) => p?.trim()).filter(Boolean))].join(', ');

const llano = (t: string) =>
  ` ${t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

/** «Sector La Blanca» y «en La Guaira» nombran a «La Blanca» y a «La Guaira». */
const sinPalabraDeLugar = (t: string) =>
  llano(t).replace(/^ (?:(?:el|la) )?(?:sector|barrio|urbanizacion|urb|ciudad|en) /, ' ');

/**
 * El nombre conocido que dice ese texto: solo si es un tramo entero entre comas (o lo que va después de
 * «en»). «Avenida Mérida» no es Mérida.
 */
export function nombrado<T extends { nombre: string }>(lista: readonly T[], texto: string) {
  const tramos = texto.split(/[,·]/).flatMap((t) => {
    const enLugar = / en ([^,]+)$/i.exec(t);
    return [t, ...(enLugar?.[1] ? [enLugar[1]] : [])].map(sinPalabraDeLugar);
  });
  return lista.find((l) => tramos.includes(llano(l.nombre))) ?? null;
}

/** Hasta dónde puede quedar el pin del centro del barrio que la persona nombró. */
const KM_DE_SU_BARRIO = 3;

/** C-CAMIONES-BARRIOS: el barrio que escribió la persona, si es uno conocido y el pin no lo contradice. */
function suBarrio(barrios: readonly Barrio[], punto: Punto | null, texto: string) {
  const posibles = barrios.filter(
    (b) => b.sector && (!punto || !b.punto || distanciaKm(punto, b.punto) <= KM_DE_SU_BARRIO),
  );
  return nombrado(posibles, texto)?.nombre;
}

/** Una punta en una ciudad nuestra. Sin sector conocido, el pueblo y el municipio donde cae el punto. */
async function enSuCiudad(
  env: Env,
  db: D1Database,
  zona: ZonaDePunta,
  punto: Punto | null,
  texto: string,
): Promise<string> {
  // Sin los lugares propios: «Farmacia tal» a 400 metros dice casi la dirección.
  const datos = { ...(await sectoresDeLaCiudad(db, zona.id)), lugares: [] };
  const ciudad = ciudadDeZona(zona.nombre);
  const delCatalogo = suBarrio(await barriosDe(env, zona), punto, texto);
  if (!punto) return juntar(nombrado(datos.sectores, texto)?.nombre ?? delCatalogo, ciudad);
  if (delCatalogo) return juntar(delCatalogo, ciudad);
  const s = await sectorDelPunto(env, db, zona.id, datos, punto);
  if (s.sector) return juntar(s.sector, s.ciudad);
  const lugar = await lugarDePunto(env, punto.lat, punto.lng, zona.pais);
  return juntar(lugar?.ciudad, lugar?.municipio, s.ciudad ?? ciudad);
}

/** Una entrega que no cae en ninguna ciudad nuestra: su barrio si se sabe, su pueblo y su municipio. */
async function fueraDeLasNuestras(
  env: Env,
  db: D1Database,
  zona: ZonaDePunta,
  punto: Punto | null,
  texto: string,
): Promise<string> {
  if (punto) {
    const [g, lugar] = await Promise.all([
      barrioGoogle(env, db, zona.id, punto),
      lugarDePunto(env, punto.lat, punto.lng, zona.pais),
    ]);
    return juntar(g?.barrio, lugar?.ciudad ?? g?.localidad, lugar?.municipio);
  }
  if (zona.pais !== 'VE') return '';
  const principales = (await catalogoDelSitio(env)?.principales('VE')) ?? [];
  const lugar = nombrado(
    principales.map((l) => ({ nombre: l.ciudad, municipio: l.municipio })),
    texto,
  );
  return juntar(lugar?.nombre, lugar?.municipio);
}

/**
 * Lo que ve el conductor de cada punta. Vacío = no se sabe ni la ciudad (una entrega fuera de las
 * nuestras, escrita a mano y sin nombrarla). Nunca lanza: si algo falla, queda la ciudad.
 */
export async function lugaresALaVista(
  env: Env,
  db: D1Database,
  c: {
    zona: ZonaDePunta;
    zonaEntrega: ZonaDePunta | null;
    recogida: Punto | null;
    entrega: Punto | null;
    recoger: string;
    entregar: string;
  },
): Promise<{ recoger: string; entregar: string }> {
  const sinTumbar = (p: Promise<string>, zona: ZonaDePunta | null) =>
    p.catch((e: unknown) => {
      console.error('camiones: el sector de la carga', String(e));
      return ciudadDeZona(zona?.nombre) ?? '';
    });
  const [recoger, entregar] = await Promise.all([
    sinTumbar(enSuCiudad(env, db, c.zona, c.recogida, c.recoger), c.zona),
    sinTumbar(
      c.zonaEntrega
        ? enSuCiudad(env, db, c.zonaEntrega, c.entrega, c.entregar)
        : fueraDeLasNuestras(env, db, c.zona, c.entrega, c.entregar),
      c.zonaEntrega,
    ),
  ]);
  return { recoger, entregar };
}

/** Las dos puntas de la carga como las ve un conductor sin acuerdo aceptado. */
export const rutaALaVista = (
  g: Pick<FilaCarga, 'recoger_sector' | 'entregar_sector' | 'ciudad_recoger' | 'ciudad_entregar'>,
  idioma: Idioma,
) => ({
  recoger: g.recoger_sector || ciudadDeZona(g.ciudad_recoger) || otraCiudad(idioma),
  entregar: g.entregar_sector || ciudadDeZona(g.ciudad_entregar) || otraCiudad(idioma),
});

/** Lo que dice la tarjeta de acuerdo para el conductor mientras el cliente no la acepta, o si se canceló. */
export const acuerdoALaVista = (
  a: Pick<FilaAcuerdo, 'recoger_visto' | 'entregar_visto'>,
  idioma: Idioma,
) => ({
  recoger: a.recoger_visto || otraCiudad(idioma),
  entregar: a.entregar_visto || otraCiudad(idioma),
});

/** Kilómetros en línea recta entre los dos puntos reales, redondeados (1 como poco). `null` = falta un punto. */
export function kilometrosDe(
  g: Pick<FilaCarga, 'recoger_lat' | 'recoger_lng' | 'entregar_lat' | 'entregar_lng'>,
): number | null {
  if (
    g.recoger_lat === null ||
    g.recoger_lng === null ||
    g.entregar_lat === null ||
    g.entregar_lng === null
  )
    return null;
  const km = distanciaKm(
    { lat: g.recoger_lat, lng: g.recoger_lng },
    { lat: g.entregar_lat, lng: g.entregar_lng },
  );
  return Math.max(1, Math.round(km));
}
