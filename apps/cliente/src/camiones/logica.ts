import { type AcuerdoDeCamion, type CargaPublicada, esDia } from '@tumbite/compartido';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela, visible desde cualquier país. Las decisiones de
 * las pantallas de Camiones del cliente, sin React: el día en la hora de la ciudad, los puntos del mapa
 * de una carga que se cambia y qué sale en «Tus cargas».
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

export type Punto = { lat: number; lng: number } | null;
type Lugares = { recoger: string; entregar: string; puntoRecoger: Punto; puntoEntregar: Punto };

/**
 * Los puntos del mapa y la ciudad de entrega que se mandan al guardar. `previa` es la carga como la
 * tiene el servidor: con la misma dirección, su punto sigue valiendo (aunque la haya borrado y vuelto a
 * escribir). La ciudad de entrega solo va si el destino no cambió: con otro, sería la de antes.
 */
export function lugaresAlGuardar(
  b: Lugares,
  previa: (Lugares & { zonaEntregaId: string | null }) | null,
) {
  const misma = (x: string, y: string | undefined) => x.trim() === y?.trim();
  const mismoPunto = (x: Punto, y: Punto) => x?.lat === y?.lat && x?.lng === y?.lng;
  const mismoDestino = misma(b.entregar, previa?.entregar);
  const puntoEntregar = b.puntoEntregar ?? (mismoDestino && previa ? previa.puntoEntregar : null);
  return {
    puntoRecoger:
      b.puntoRecoger ?? (previa && misma(b.recoger, previa.recoger) ? previa.puntoRecoger : null),
    puntoEntregar,
    zonaEntregaId:
      previa && mismoDestino && mismoPunto(puntoEntregar, previa.puntoEntregar)
        ? previa.zonaEntregaId
        : null,
  };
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
