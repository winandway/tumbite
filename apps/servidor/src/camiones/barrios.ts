import { distanciaKm, llanoLugar } from '@tumbite/compartido';
import type { Env } from '../env';
import { ciudadDeZona } from '../sectorPunto';
import { BARRIOS_SIN_PUNTO } from './barriosSinPunto';

/**
 * C-CAMIONES-BARRIOS (Richard, 27 dic 2026: buscó el barrio Rosa Virginia y no salía) — Venezuela. Los
 * barrios de la ciudad por su nombre, para la recogida y la entrega de un camión. Salen de archivos del
 * sitio (`/territorio/VE/barrios`, OpenStreetMap): buscar no lee ni escribe en la base y no cambia ninguna
 * tarifa ni el buscador de los viajes.
 */
export type Barrio = {
  nombre: string;
  punto: { lat: number; lng: number } | null;
  /** Se le puede enseñar al conductor antes del acuerdo; un conjunto o un edificio, no. */
  sector: boolean;
};
type Centro = { nombre: string; pais: string; lat: number; lng: number };
type Fila = [nombre: string, lat: number, lng: number, sector: 0 | 1];

/** Hasta dónde llega «la ciudad» desde su centro. */
const RADIO_KM = 25;
const GRADOS = RADIO_KM / 111;
const CELDAS_EN_MEMORIA = 24;
/** Las celdas ya leídas, nunca la promesa de leerlas (C-SIN-PROMESA-COMPARTIDA). */
const memoria = new Map<string, Fila[]>();

async function celda(env: Env, nombre: string): Promise<Fila[]> {
  const guardada = memoria.get(nombre);
  if (guardada) return guardada;
  const r = await env.ASSETS?.fetch(
    `https://assets.local/territorio/VE/barrios/${nombre}.json`,
  ).catch((e: unknown) => {
    console.error('camiones: no se pudieron leer los barrios', nombre, String(e));
    return null;
  });
  // Un fallo del momento no se guarda: la próxima búsqueda vuelve a leer.
  if (!r || r.status >= 500) return [];
  // Una celda sin barrios no tiene archivo: el sitio contesta 404 o su página de inicio.
  const filas = r.ok ? ((await r.json().catch(() => [])) as Fila[]) : [];
  if (memoria.size >= CELDAS_EN_MEMORIA) memoria.clear();
  memoria.set(nombre, filas);
  return filas;
}

/** Todos los barrios de esa ciudad, del más cercano al centro al más lejano. */
export async function barriosDe(env: Env, zona: Centro): Promise<Barrio[]> {
  if (zona.pais !== 'VE') return [];
  const celdas = new Set<string>();
  for (const lat of [zona.lat - GRADOS, zona.lat + GRADOS])
    for (const lng of [zona.lng - GRADOS, zona.lng + GRADOS])
      celdas.add(`${Math.floor(lat)}_${Math.floor(lng)}`);
  const filas = (await Promise.all([...celdas].map((x) => celda(env, x)))).flat();
  const conPunto = filas
    .map(([nombre, lat, lng, sector]) => ({ nombre, punto: { lat, lng }, sector: sector === 1 }))
    .map((b) => ({ b, km: distanciaKm(zona, b.punto) }))
    .filter(({ km }) => km <= RADIO_KM)
    .sort((x, y) => x.km - y.km)
    .map(({ b }) => b);
  const suyos = BARRIOS_SIN_PUNTO.get(llanoLugar(ciudadDeZona(zona.nombre) ?? '')) ?? [];
  return [...suyos.map((nombre) => ({ nombre, punto: null, sector: true })), ...conPunto];
}

/** «Barrio Rosa Virginia» y «urb. rosa virginia» buscan «rosa virginia». */
const sinTipo = (t: string) =>
  llanoLugar(t).replace(/^(?:(?:el|la) )?(?:barrio|sector|urbanizacion|urb|bo|sec) (?=\S)/, '');

const TOPE = 5;

/** Los barrios que dicen eso: primero los que empiezan así; de un mismo nombre, el más céntrico. */
export function buscarBarrios(lista: readonly Barrio[], texto: string): Barrio[] {
  const q = sinTipo(texto.split(',')[0] ?? '');
  if (q.length < 2) return [];
  const vistos = new Set<string>();
  const empiezan: Barrio[] = [];
  const contienen: Barrio[] = [];
  for (const b of lista) {
    const n = sinTipo(b.nombre);
    const donde = ` ${n}`.indexOf(` ${q}`);
    if (donde < 0 || vistos.has(n)) continue;
    vistos.add(n);
    (donde === 0 ? empiezan : contienen).push(b);
  }
  return [...empiezan, ...contienen].slice(0, TOPE);
}
