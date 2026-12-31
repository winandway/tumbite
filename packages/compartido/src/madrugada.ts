import { type VersionesTienda, versionMayor, versionMenor } from './avisoVersion';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard) — todos los países · Divoox Driver. La mínima de RUTINA
 * empieza a obligar solo de madrugada, a la hora de la ciudad del conductor: a esa hora hay menos viajes y
 * el teléfono suele estar en casa, con wifi, antes del turno de la mañana. Ya empezada, sigue obligando a
 * cualquier hora. La CRÍTICA no espera: obliga al instante.
 */
export const CORTE_DESDE_H = 3;
export const CORTE_HASTA_H = 5;

const MINUTO = 60_000;
const DIA = 24 * 60;

/** Una mínima y desde cuándo está puesta (hora UTC del servidor, «2026-12-31 04:10:00»). */
export type MinimaPuesta = { version: string; desde: string };

/** «2026-12-31 04:10:00» (UTC) en milisegundos; NaN si no se entiende. */
export const msUtc = (f: string) => Date.parse(f.includes('T') ? f : `${f.replace(' ', 'T')}Z`);

/** El primer instante, desde que se puso, en que en esa ciudad son entre las tres y las cinco. */
export function empiezaARegir(puestaMs: number, desfaseMin: number): number {
  const local = puestaMs + desfaseMin * MINUTO;
  const minuto = (((local / MINUTO) % DIA) + DIA) % DIA;
  const desde = CORTE_DESDE_H * 60;
  if (minuto >= desde && minuto < CORTE_HASTA_H * 60) return puestaMs;
  const faltan = minuto < desde ? desde - minuto : DIA - minuto + desde;
  return puestaMs + faltan * MINUTO;
}

/**
 * La mínima que obliga AHORA a quien está en esa hora local. Sin la lista (Divoox, Merchant, iPhone o un
 * servidor anterior), la mínima obliga desde que se pone, como siempre.
 */
export function minimaVigente(
  v: Pick<VersionesTienda, 'minima' | 'minimas' | 'critica'>,
  desfaseMin: number,
  ahora: number = Date.now(),
): string | null {
  if (!v.minimas) return v.minima;
  return v.minimas.reduce<string | null>((mayor, m) => {
    const puesta = msUtc(m.desde);
    // Una fecha dañada nunca corta a nadie antes de tiempo ni lo deja libre para siempre: ya obliga.
    const rige = Number.isNaN(puesta) || empiezaARegir(puesta, desfaseMin) <= ahora;
    return rige ? versionMayor(mayor, m.version) : mayor;
  }, v.critica ?? null);
}

/**
 * La madrugada desde la que esta versión será necesaria, o null si ninguna la alcanza todavía. Mira lo ya
 * puesto y lo anunciado: puede ser más tarde (la mínima espera a que la mitad actualice), nunca antes.
 */
export function madrugadaDelCorte(
  instalada: string,
  v: VersionesTienda,
  desfaseMin: number,
  ahora: number = Date.now(),
): number | null {
  if (!v.minimas) return null;
  const puestas = v.pendiente ? [...v.minimas, v.pendiente] : v.minimas;
  const cortes = puestas
    .filter((m) => versionMenor(instalada, m.version))
    .map((m) => empiezaARegir(msUtc(m.desde), desfaseMin))
    .filter((t) => t > ahora);
  return cortes.length ? Math.min(...cortes) : null;
}

const HORAS_QUE_SE_RECUERDAN = 48;
/** Una mínima que ya estaba puesta cuando empezó esta regla: ya obliga. */
export const DESDE_SIEMPRE = '2000-01-01 00:00:00';

/**
 * La lista al poner `nueva`. Una subida seguida de otra no aplaza sin fin (cada una conserva su fecha) ni
 * libera a quien ya estaba obligado por la anterior. Al bajarla, conserva la fecha de las que se quitan.
 */
export function ponerMinima(
  lista: readonly MinimaPuesta[],
  antes: string | null,
  nueva: string | null,
  ahora: string,
): MinimaPuesta[] {
  if (!nueva) return [];
  const todas = [...lista];
  if (antes && !todas.some((m) => m.version === antes))
    todas.push({ version: antes, desde: DESDE_SIEMPRE });
  const quedan = todas.filter((m) => !versionMenor(nueva, m.version));
  if (!quedan.some((m) => m.version === nueva)) {
    const quitadas = todas.filter((m) => versionMenor(nueva, m.version)).map((m) => m.desde);
    quedan.push({ version: nueva, desde: quitadas.sort()[0] ?? ahora });
  }
  // De lo que ya pasó su madrugada en cualquier país basta la más nueva.
  const limite = msUtc(ahora) - HORAS_QUE_SE_RECUERDAN * 60 * MINUTO;
  const viejas = quedan.filter((m) => msUtc(m.desde) < limite);
  const masNueva = viejas.reduce<string | null>((a, m) => versionMayor(a, m.version), null);
  return quedan.filter((m) => !viejas.includes(m) || m.version === masNueva);
}

/** Lo guardado en la base; un texto dañado es una lista vacía (la mínima obliga como siempre). */
export function leerMinimas(texto: string | null | undefined): MinimaPuesta[] {
  try {
    const x: unknown = JSON.parse(texto ?? '[]');
    if (!Array.isArray(x)) return [];
    return x.filter(
      (m): m is MinimaPuesta =>
        typeof (m as MinimaPuesta)?.version === 'string' &&
        typeof (m as MinimaPuesta)?.desde === 'string',
    );
  } catch {
    return [];
  }
}
