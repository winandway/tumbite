import { distanciaKm } from '@tumbite/compartido';

/**
 * C-TURNO-REPARTO (16 dic 2026, orden de Gerencia) — todos los países. Viajes y comida.
 *
 * Una vuelta del reparto mira como mucho `POR_VUELTA` esperas (cada una cuesta varias lecturas), y cada
 * espera tiene su turno. Como los grandes, el reparto parte de quien pide y de quien se libera, por ciudad:
 * 1. primero las que dispararon la vuelta: la que se acaba de pedir, la del pasajero que mira su viaje,
 *    la que un conductor rechazó o soltó, o las más cercanas al conductor libre que pregunta;
 * 2. después, por turnos entre ciudades: la más vieja de cada ciudad, luego la segunda de cada una…;
 * 3. y si esperan más de las que caben, la ventana avanza `POR_VUELTA` lugares cada
 *    `SEGUNDOS_POR_TURNO`: todas tienen su turno. Con el reloj de cada minuto, la ventana avanza una
 *    vez por vuelta y recorre la fila entera.
 * Las elegidas se reparten por orden de llegada: quien espera desde antes elige conductor primero. Si
 * caben todas, la vuelta es la misma de siempre.
 * Interruptor (Configuración → «Orden del reparto», clave `reparto_turnos` = '0'): vuelve al orden de
 * antes, las más viejas. Se lee dentro de la misma consulta de la vuelta: vale en la siguiente.
 * Solo decide el orden: no escribe nada (C-BASE-OCUPADA) y no cambia quién puede recibir una oferta.
 */
export const POR_VUELTA = 20;
export const SEGUNDOS_POR_TURNO = 60;
/** Las más cercanas al conductor libre que pregunta, que pasan primero. */
export const CERCANAS_PRIMERO = 3;
/** Más lejos que esto no se le ofrece a nadie (el mismo alcance de las ofertas). */
const KM_CERCA = 15;
/** La clave del interruptor en `config`: '0' = por orden de llegada, como antes. */
export const CLAVE_REPARTO_TURNOS = 'reparto_turnos';

export type ModoReparto = 'turnos' | 'llegada';
/** El valor guardado → el modo. Sin valor, por turnos. */
export const modoDeReparto = (valor: string | null | undefined): ModoReparto =>
  valor === '0' ? 'llegada' : 'turnos';

export type EnEspera = {
  id: string;
  /** La ciudad (zona) de la espera. */
  zona: string;
  /** Desde cuándo espera: el orden de llegada dentro de su ciudad (null va primero, como en SQL). */
  desde: string | null;
  /** El servicio (viajes): la cercanía solo suma las del servicio del conductor. */
  servicio?: string | null;
  lat?: number | null;
  lng?: number | null;
};

export type Turno = {
  /** Las que dispararon esta vuelta, en su orden (las que ya no esperan se ignoran). */
  primero?: readonly string[];
  /** El conductor libre que pregunta: las de su ciudad (y su servicio) más cercanas a él pasan primero. */
  cerca?: { zona: string; servicio?: string | null; lat: number; lng: number } | null;
  /** La hora de la vuelta (para la ventana). */
  ahora?: number;
  /** El interruptor: 'llegada' = las más viejas, como antes. */
  modo?: ModoReparto;
};

/** Por orden de llegada (null va primero, como en SQL); a igual hora, por id. */
const porLlegada = (a: EnEspera, b: EnEspera) =>
  (a.desde ?? '').localeCompare(b.desde ?? '') || a.id.localeCompare(b.id);

/** Qué esperas mira esta vuelta, en el orden en que se reparten. */
export function elegirTurno(
  espera: readonly EnEspera[],
  turno: Turno = {},
  cupo = POR_VUELTA,
): string[] {
  const llegada = [...espera].sort(porLlegada);
  if (turno.modo === 'llegada') return llegada.slice(0, cupo).map((e) => e.id);
  // Por turnos entre ciudades: dentro de cada una, por orden de llegada.
  const vistos = new Map<string, number>();
  const fila = llegada
    .map((e) => {
      const n = vistos.get(e.zona) ?? 0;
      vistos.set(e.zona, n + 1);
      return { e, n };
    })
    .sort((a, b) => a.n - b.n)
    .map(({ e }) => e);
  const elegidas: string[] = [];
  const poner = (id: string) => {
    if (elegidas.length < cupo && !elegidas.includes(id)) elegidas.push(id);
  };
  const esperan = new Set(fila.map((e) => e.id));
  for (const id of turno.primero ?? []) if (esperan.has(id)) poner(id);
  const yo = turno.cerca;
  if (yo)
    fila
      .filter(
        (e) =>
          e.zona === yo.zona &&
          (!yo.servicio || !e.servicio || e.servicio === yo.servicio) &&
          e.lat != null &&
          e.lng != null,
      )
      .map((e) => ({ id: e.id, km: distanciaKm(yo, { lat: Number(e.lat), lng: Number(e.lng) }) }))
      .filter((x) => x.km <= KM_CERCA)
      .sort((a, b) => a.km - b.km)
      .slice(0, CERCANAS_PRIMERO)
      .forEach((x) => poner(x.id));
  const n = fila.length;
  const ahora = turno.ahora ?? Date.now();
  const inicio = n ? (Math.floor(ahora / (SEGUNDOS_POR_TURNO * 1000)) * cupo) % n : 0;
  for (let k = 0; k < n && elegidas.length < cupo; k++) poner(fila[(inicio + k) % n]!.id);
  // Se reparten por orden de llegada: quien espera desde antes elige conductor primero.
  const puesto = new Map(llegada.map((e, k) => [e.id, k]));
  return elegidas.sort((a, b) => (puesto.get(a) ?? 0) - (puesto.get(b) ?? 0));
}
