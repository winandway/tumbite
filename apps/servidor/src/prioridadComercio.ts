import { comisionRestaurante, inicioComisionRestaurante } from '@tumbite/compartido';
import { comisionesFijasPorZona, fijaDeZona } from './comisionComercio';

/**
 * C-COMISION-10-13 (Richard, 7 dic 2026): el 3 % de más que paga un comercio desde su cuarto mes se
 * le devuelve, de forma automática, en tres cosas: publicidad, PRIORIDAD en la app (sale más arriba
 * en la lista y en la búsqueda, dentro de los que están abiertos) y un BANNER de su negocio en el
 * carrusel de promociones. Nada de esto escribe en la base: solo se lee al mirar.
 */

type ConFechas = { aprobado_en?: unknown; creado_en?: unknown };

/** ¿Este comercio ya está en la etapa del 13 % (la que paga publicidad, prioridad y banner)? */
export function pagaPublicidad(f: ConFechas, ahora: Date = new Date()): boolean {
  const inicio = inicioComisionRestaurante(
    typeof f.aprobado_en === 'string' ? f.aprobado_en : null,
    typeof f.creado_en === 'string' ? f.creado_en : null,
  );
  return comisionRestaurante(inicio, ahora).etapa === 'publicidad';
}

/** Los ids de las filas que están en la etapa del 13 %. */
export const idsConPublicidad = (filas: (ConFechas & { id?: unknown })[], ahora?: Date) =>
  new Set(filas.filter((f) => pagaPublicidad(f, ahora)).map((f) => String(f.id)));

/**
 * Ordena sin perder el orden que ya traía la lista: abiertos primero (eso no cambia nunca), y dentro
 * de los abiertos y de los cerrados, primero los que pagan publicidad. Es estable: entre iguales
 * queda la distancia o el nombre que ya decidía el orden.
 */
export function conPrioridad<T extends { id: string; abiertoAhora?: boolean | null }>(
  lista: T[],
  conPublicidad: Set<string>,
): (T & { destacado?: boolean })[] {
  return lista
    .map((r, i) => ({ r, i }))
    .sort(
      (a, b) =>
        Number(b.r.abiertoAhora !== false) - Number(a.r.abiertoAhora !== false) ||
        Number(conPublicidad.has(b.r.id)) - Number(conPublicidad.has(a.r.id)) ||
        a.i - b.i,
    )
    .map(({ r }) => (conPublicidad.has(r.id) ? { ...r, destacado: true } : r));
}

/** Cuántos banners automáticos de comercios salen como mucho en el carrusel de una ciudad. */
export const MAX_BANNERS_COMERCIO = 6;

export type BannerComercio = {
  id: string;
  lugar: 'promociones';
  titulo: string;
  texto: string;
  imagen: string;
  destino: { tipo: 'restaurante'; valor: string };
  codigo: null;
  peso: number;
  orden: number;
  fin: null;
};

/**
 * Los banners automáticos de los comercios de una ciudad que ya están en el 13 %: con foto, abiertos
 * hoy y aprobados. Rotan por día para que todos salgan (no siempre los mismos primeros).
 */
export async function bannersDeComercios(
  db: D1Database,
  zona: string,
  idioma: 'es' | 'en',
  origen: string,
  ahora: Date = new Date(),
): Promise<BannerComercio[]> {
  const { results } = await db
    .prepare(
      `SELECT id, nombre, categoria, imagen, aprobado_en, creado_en FROM restaurantes
        WHERE zona_id = ? AND estado = 'aprobado' AND abierto = 1
          AND imagen IS NOT NULL AND imagen <> '' LIMIT 300`,
    )
    .bind(zona)
    .all<{
      id: string;
      nombre: string;
      categoria: string;
      imagen: string;
      aprobado_en: string | null;
      creado_en: string | null;
    }>();
  // C-COMISION-ZONA-FIJA: en una zona de comisión fija (15 %) todos pagan la publicidad desde el
  // primer día, así que todos entran a la rotación.
  const fija = fijaDeZona(await comisionesFijasPorZona(db), zona) != null;
  const elegibles = fija ? results : results.filter((f) => pagaPublicidad(f, ahora));
  if (!elegibles.length) return [];
  const dia = Math.floor(ahora.getTime() / 86_400_000);
  const corte = dia % elegibles.length;
  const corrido = [...elegibles.slice(corte), ...elegibles.slice(0, corte)];
  return corrido.slice(0, MAX_BANNERS_COMERCIO).map((f, i) => ({
    id: `comercio-${f.id}`,
    lugar: 'promociones',
    titulo: f.nombre,
    texto: idioma === 'en' ? `Order from ${f.nombre} on Divoox` : `Pide en ${f.nombre} con Divoox`,
    imagen: new URL(f.imagen, origen).toString(),
    destino: { tipo: 'restaurante', valor: f.id },
    codigo: null,
    peso: 1,
    // Después de los banners del equipo (que usan orden desde 0).
    orden: 10_000 + i,
    fin: null,
  }));
}
