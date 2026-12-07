/**
 * C-FICHA-FALTA (30 nov 2026, orden de Richard por Gerencia) — todos los países. Cómo se reparte la
 * gente en «Mi equipo» del Gerente de Zona: arriba «Pueden trabajar» (luz verde, el MISMO cálculo que
 * la luz del superadmin y el reparto) y abajo «Le falta a mi equipo», solo los pendientes. Quien pasa
 * a verde sale solo de la lista de pendientes y sube. Las solicitudes del modelo viejo van aparte.
 */
export function seccionesEquipo<P extends { puede: boolean; estado: 'miembro' | 'solicitud' }>(
  personas: readonly P[],
) {
  // C-EQUIPO-SIN-ACEPTAR (1 dic 2026, Richard): nadie espera que lo acepten; quien entró con el código
  // es del equipo, también una «solicitud» vieja que quedara en la base.
  const miembros = personas;
  return {
    pueden: miembros.filter((p) => p.puede),
    pendientes: miembros.filter((p) => !p.puede),
  };
}

/**
 * C-ESTADO-MIEMBRO (2 dic 2026, Richard por Gerencia: Yusbaldo preguntó dónde ve lo que le falta a su
 * gente) — todos los países. Una sola lista en «Mi equipo»: primero quien tiene algo pendiente (lo que el
 * Gerente tiene que resolver) y después quien ya puede trabajar; dentro de cada grupo, primero quien está
 * conectado o en una carrera. Sin cambiar el orden de llegada entre iguales.
 */
export function ordenEquipo<P extends { puede: boolean; conectado: boolean; trabajando?: boolean }>(
  personas: readonly P[],
): P[] {
  const peso = (p: P) => (p.puede ? 2 : 0) + (p.conectado || p.trabajando ? 0 : 1);
  return personas
    .map((p, i) => ({ p, i }))
    .sort((a, b) => peso(a.p) - peso(b.p) || a.i - b.i)
    .map((x) => x.p);
}

/**
 * C-ESTADO-MIEMBRO: «hace 5 min», «hace 2 h», «hace 3 días» desde la última vez que la app mandó su
 * ubicación (fecha de la base en UTC, «2026-12-01 10:00:00»). Vacío si no se sabe.
 */
export function haceCuanto(
  vistoEn: string | null | undefined,
  idioma: 'es' | 'en',
  ahora = Date.now(),
): string {
  if (!vistoEn) return '';
  const t = new Date(`${vistoEn.replace(' ', 'T')}${vistoEn.endsWith('Z') ? '' : 'Z'}`).getTime();
  if (Number.isNaN(t)) return '';
  const min = Math.max(0, Math.floor((ahora - t) / 60_000));
  const en = idioma === 'en';
  if (min < 1) return en ? 'just now' : 'hace un momento';
  if (min < 60) return en ? `${min} min ago` : `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return en ? `${h} h ago` : `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (en) return d === 1 ? '1 day ago' : `${d} days ago`;
  return d === 1 ? 'hace 1 día' : `hace ${d} días`;
}

/** C-EQUIPO-CONTACTAR: los filtros de arriba de «Mi equipo». */
export type FiltroEquipo = 'todos' | 'conectados' | 'carros' | 'motos';

const sinAcentos = (x: string) =>
  x
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\s-]+/g, '');

/**
 * C-EQUIPO-CONTACTAR (6 dic 2026, Richard: a Yusbaldo le piden carros y no sabe a quién llamar) — todos
 * los países. Filtra la gente del equipo: conectados ahora (o en una carrera), carros, motos, y la
 * búsqueda por nombre o por placa (sin acentos, mayúsculas, espacios ni guiones).
 */
export function filtrarEquipo<
  P extends {
    nombre: string;
    conectado: boolean;
    trabajando?: boolean;
    vehiculo?: { tipo: string; placa: string } | null;
  },
>(personas: readonly P[], filtro: FiltroEquipo, busqueda: string): P[] {
  const q = sinAcentos(busqueda.trim());
  return personas.filter((p) => {
    if (filtro === 'conectados' && !(p.conectado || p.trabajando)) return false;
    if (filtro === 'carros' && p.vehiculo?.tipo !== 'carro') return false;
    if (filtro === 'motos' && p.vehiculo?.tipo !== 'moto') return false;
    if (!q) return true;
    return sinAcentos(p.nombre).includes(q) || sinAcentos(p.vehiculo?.placa ?? '').includes(q);
  });
}
