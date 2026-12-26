import {
  type AcuerdoDeCamion,
  type Almacen,
  type CargaPublicada,
  esDia,
  llaveBorrador,
} from '@tumbite/compartido';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela, visible desde cualquier país. Las decisiones de
 * las pantallas de Camiones del cliente, sin React: el día en la hora de la ciudad, a qué chat lleva un
 * acuerdo propuesto y los puntos del mapa de una carga que se va a cambiar.
 */

/** El día de hoy («AAAA-MM-DD») en la hora de una ciudad. `null` si no se sabe su zona horaria. */
export function hoyEn(zonaHoraria: string | null | undefined, ahora = new Date()): string | null {
  if (!zonaHoraria) return null;
  try {
    const m = new Intl.DateTimeFormat('en-US', {
      timeZone: zonaHoraria,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(ahora)
      .match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? `${m[3]}-${m[1]}-${m[2]}` : null;
  } catch {
    // El teléfono no conoce esa zona: decide el servidor.
    return null;
  }
}

/**
 * ¿Sirve ese día para el viaje? Se compara con el hoy de la ciudad de recogida. Si la app todavía no
 * sabe su hora, no se compara con el teléfono (desde otro país rechazaría un día bueno): lo decide el
 * servidor, que dice su motivo.
 */
export function diaVale(dia: string, zonaHoraria: string | null | undefined, ahora = new Date()) {
  if (!esDia(dia)) return false;
  const hoy = hoyEn(zonaHoraria, ahora);
  return !hoy || dia >= hoy;
}

type DeQuien = { conductorId: string; camion: { nombre: string; conductor: string } };

/**
 * De qué conductor es un acuerdo propuesto. El acuerdo no trae su id: se reconoce por el nombre y el
 * camión entre los que contestaron (o el que él avisó) y, en un empate, por el precio. Si no queda uno
 * solo, `null`: nunca se abre el chat de otro.
 */
export function conductorDelAcuerdo(
  a: Pick<AcuerdoDeCamion, 'conductor' | 'camion' | 'precio'>,
  respuestas: readonly (DeQuien & { precio: number })[],
  avisado: DeQuien | null,
): string | null {
  const suyo = (x: DeQuien) => x.camion.conductor === a.conductor && x.camion.nombre === a.camion;
  const solo = (lista: readonly DeQuien[]) => {
    const ids = new Set(lista.map((x) => x.conductorId));
    return ids.size === 1 ? ([...ids][0] ?? null) : null;
  };
  const posibles = [...respuestas.filter(suyo), ...(avisado && suyo(avisado) ? [avisado] : [])];
  return solo(posibles) ?? solo(respuestas.filter((x) => suyo(x) && x.precio === a.precio)) ?? null;
}

export type Punto = { lat: number; lng: number } | null;
type Lugares = { recoger: string; entregar: string };
type ConPuntos = Lugares & { puntoRecoger: Punto; puntoEntregar: Punto };
const CARGAS_RECORDADAS = 10;

function leerPuntos(guardado: string | null): Map<string, ConPuntos> {
  try {
    const x = JSON.parse(guardado ?? '{}') as unknown;
    return new Map(Object.entries(x && typeof x === 'object' ? (x as object) : {}));
  } catch {
    return new Map();
  }
}

/** Lo guardado más los puntos de esta carga (solo las últimas diez). */
export function conPuntos(guardado: string | null, id: string, d: ConPuntos): string {
  const m = leerPuntos(guardado);
  m.delete(id);
  m.set(id, {
    recoger: d.recoger,
    entregar: d.entregar,
    puntoRecoger: d.puntoRecoger,
    puntoEntregar: d.puntoEntregar,
  });
  return JSON.stringify(Object.fromEntries([...m].slice(-CARGAS_RECORDADAS)));
}

/** Los puntos del mapa de esa carga, cada uno solo si su dirección sigue siendo la misma. */
export function puntosDe(guardado: string | null, id: string, l: Lugares) {
  const p = leerPuntos(guardado).get(id);
  return {
    puntoRecoger: p && p.recoger === l.recoger ? p.puntoRecoger : null,
    puntoEntregar: p && p.entregar === l.entregar ? p.puntoEntregar : null,
  };
}

const llavePuntos = (cuenta: string | undefined) => llaveBorrador('camiones-puntos', cuenta);

/**
 * El servidor no devuelve los puntos de una carga y al cambiarla los borraría: el teléfono que la
 * publicó los recuerda. Van con los borradores de la cuenta, que se borran al cerrar sesión.
 */
export async function recordarPuntos(
  almacen: Almacen,
  cuenta: string | undefined,
  id: string,
  d: ConPuntos,
) {
  try {
    const llave = llavePuntos(cuenta);
    await almacen.guardar(llave, conPuntos(await almacen.leer(llave), id, d));
  } catch (e) {
    console.warn('camiones: no se pudieron recordar los puntos', e);
  }
}

export async function puntosRecordados(
  almacen: Almacen,
  cuenta: string | undefined,
  id: string,
  l: Lugares,
) {
  const guardado = await Promise.resolve(almacen.leer(llavePuntos(cuenta))).catch(() => null);
  return puntosDe(guardado, id, l);
}

const DIA_MS = 86_400_000;
/** Una carga vive siete días como mucho; vencida se queda unos días más, para publicarla otra vez. */
const DIAS_A_LA_VISTA = 10;

/** ¿Sale en «Tus cargas»? Las abiertas siempre; las vencidas, unos días. */
export function seVeEnTusCargas(
  c: Pick<CargaPublicada, 'estado' | 'creadaEn'>,
  ahoraMs = Date.now(),
): boolean {
  if (c.estado === 'abierta') return true;
  if (c.estado !== 'vencida') return false;
  const creada = Date.parse(`${c.creadaEn.replace(' ', 'T').replace(/Z$/, '')}Z`);
  return Number.isFinite(creada) && ahoraMs - creada <= DIAS_A_LA_VISTA * DIA_MS;
}

/** «Tus cargas»: sin la vencida que ya se publicó otra vez (la misma carga, más nueva). */
export function tusCargas<
  T extends Pick<
    CargaPublicada,
    'id' | 'estado' | 'creadaEn' | 'queLleva' | 'recoger' | 'entregar'
  >,
>(cargas: readonly T[], ahoraMs = Date.now()): T[] {
  // Vienen de la más nueva a la más vieja.
  return cargas.filter(
    (c, i) =>
      seVeEnTusCargas(c, ahoraMs) &&
      (c.estado === 'abierta' ||
        !cargas
          .slice(0, i)
          .some(
            (x) =>
              x.queLleva === c.queLleva && x.recoger === c.recoger && x.entregar === c.entregar,
          )),
  );
}

/**
 * Un flete ya pagado que salió de los contratos vivos (lo calificó, o pasó su semana): se arma con el
 * acuerdo para que su recibo, su calificación y «Tengo un problema» sigan ahí.
 */
export function fletePagado(a: AcuerdoDeCamion | null) {
  if (a?.estado !== 'aceptado' || a.paso !== 'pagado') return null;
  return { ...a, conductorId: '', pagoMovil: null, calificado: a.miCalificacion != null };
}
