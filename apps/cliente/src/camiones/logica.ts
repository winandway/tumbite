import {
  type AcuerdoDeCamion,
  type CargaPublicada,
  type Encargado,
  type Encargados,
  type Idioma,
  errorCasilla,
  esDia,
} from '@tumbite/compartido';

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

// C-CAMIONES-ENCARGADO: quién recibe al camión en cada punta, como lo guarda el formulario.
export const SIN_QUIEN_RECIBE = {
  /** «si»: en la entrega espera la misma persona que en la recogida. Vacío: no lo ha dicho. */
  recibeMisma: '',
  recibeRecogerNombre: '',
  recibeRecogerTelefono: '',
  recibeEntregarNombre: '',
  recibeEntregarTelefono: '',
};
export type DatosQuienRecibe = typeof SIN_QUIEN_RECIBE;

const CASILLAS_QUIEN_RECIBE = [
  ['recibeRecogerNombre', 'nombre'],
  ['recibeRecogerTelefono', 'celular'],
  ['recibeEntregarNombre', 'nombre'],
  ['recibeEntregarTelefono', 'celular'],
] as const;
/**
 * Mientras no lo diga es la misma, salvo que ya haya alguien en la entrega: un borrador de la pantalla de
 * antes trae a las dos personas y no trae esta respuesta.
 */
export const esLaMisma = (d: Partial<DatosQuienRecibe>) =>
  d.recibeMisma ? d.recibeMisma === 'si' : !d.recibeEntregarNombre && !d.recibeEntregarTelefono;
/** Con «La misma persona», lo de la entrega no se ve ni cuenta. */
const queCuentan = (d: Partial<DatosQuienRecibe>) =>
  esLaMisma(d) ? CASILLAS_QUIEN_RECIBE.slice(0, 2) : CASILLAS_QUIEN_RECIBE;

/* eslint-disable security/detect-object-injection -- `campo` es uno de cuatro nombres fijos */
export const tieneQuienRecibe = (d: Partial<DatosQuienRecibe>) =>
  queCuentan(d).some(([campo]) => Boolean(d[campo]));

export function erroresDeQuienRecibe(d: Partial<DatosQuienRecibe>, pais: string, idioma: Idioma) {
  const mal: Partial<DatosQuienRecibe> = {};
  for (const [campo, tipo] of queCuentan(d)) {
    const error = errorCasilla(tipo, d[campo] ?? '', { idioma, pais, obligatorio: false });
    if (error) mal[campo] = error;
  }
  return mal;
}
/* eslint-enable security/detect-object-injection */

/** Lo que trae la carga, listo para las casillas. */
export const quienRecibeDe = (
  e: Encargados | null | undefined,
  conRecogida: boolean,
): DatosQuienRecibe => ({
  recibeMisma:
    !e ||
    (conRecogida &&
      e.recoger?.nombre === e.entregar?.nombre &&
      e.recoger?.telefono === e.entregar?.telefono)
      ? 'si'
      : 'no',
  recibeRecogerNombre: (conRecogida && e?.recoger?.nombre) || '',
  recibeRecogerTelefono: (conRecogida && e?.recoger?.telefono) || '',
  recibeEntregarNombre: e?.entregar?.nombre ?? '',
  recibeEntregarTelefono: e?.entregar?.telefono ?? '',
});

/** Lo que se manda; `null` en la punta donde no puso a nadie, para que se pueda quitar. */
export function quienRecibeAlGuardar(d: Partial<DatosQuienRecibe>) {
  const una = (nombre = '', telefono = ''): Encargado | null =>
    nombre.trim() || telefono.trim() ? { nombre: nombre.trim(), telefono: telefono.trim() } : null;
  const recibeRecoger = una(d.recibeRecogerNombre, d.recibeRecogerTelefono);
  return {
    recibeRecoger,
    recibeEntregar: esLaMisma(d)
      ? recibeRecoger
      : una(d.recibeEntregarNombre, d.recibeEntregarTelefono),
  };
}
