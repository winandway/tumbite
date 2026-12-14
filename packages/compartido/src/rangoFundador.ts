import type { Idioma } from './idiomas';

/**
 * C-RANGO-FUNDADOR (14 dic 2026, Richard por Gerencia) — todos los países. El rango PERMANENTE de
 * «Conductor fundador»: los primeros conductores aprobados de cada ciudad, por orden de aprobación,
 * hasta el tope de esa ciudad. Cada uno lleva su número dentro de la ciudad («Conductor fundador #27
 * · Valencia»). No es una promoción ni mueve dinero: es un distintivo.
 *
 * Las cinco reglas (las dictó Richard):
 * 1. Cada ciudad tiene su tope; lo pone y lo cambia el dueño desde el superadmin. Valencia 500, El
 *    Vigía 300, las demás 300 por defecto.
 * 2. Son fundadores los primeros aprobados de la ciudad, en orden, hasta el tope. Del siguiente en
 *    adelante, el perfil de siempre.
 * 3. El rango no se quita nunca. Subir el tope agrega fundadores en orden; bajarlo por debajo de los que
 *    ya lo tienen no le quita el rango a nadie (el panel lo explica).
 * 4. Los ya aprobados lo reciben de forma retroactiva, en el orden en que fueron aprobados.
 * 5. Cada fundador lleva su número dentro de la ciudad.
 *
 * Esta pieza tiene los números de fábrica, las cuentas del tope y los textos (los mismos en Driver, la
 * web de conductores, la app del pasajero y el panel). Quién recibe el rango lo decide el servidor
 * (`apps/servidor/src/rangoFundador.ts`), en una sola consulta.
 */

/** El tope de una ciudad que nadie ha cambiado todavía. */
export const TOPE_FUNDADOR_POR_DEFECTO = 300;
/** El tope más alto que acepta el panel (una ciudad grande, con margen). */
export const TOPE_FUNDADOR_MAXIMO = 100_000;

/** Los topes que dictó Richard el 14 dic 2026 (sin fila guardada, la ciudad usa estos). */
export const TOPES_FUNDADOR_DE_FABRICA: Readonly<Record<string, number>> = {
  'VE-CAR-VALENCIA': 500,
  'VE-MER-ELVIGIA': 300,
};

/** El tope de una ciudad: el guardado por el dueño, o el de fábrica, o 300. */
export function topeFundadorDe(zonaId: string, guardado?: number | null): number {
  if (guardado != null && Number.isFinite(guardado) && guardado >= 0) return Math.floor(guardado);
  return (
    new Map(Object.entries(TOPES_FUNDADOR_DE_FABRICA)).get(zonaId) ?? TOPE_FUNDADOR_POR_DEFECTO
  );
}

export type CuposFundador = {
  tope: number;
  fundadores: number;
  /** Cupos libres (nunca negativo). */
  quedan: number;
  /**
   * Fundadores que quedan por encima de un tope que se bajó después (regla 3: conservan su rango).
   * 0 en el caso normal.
   */
  porEncima: number;
};

/** Cuántos cupos quedan en una ciudad y cuántos fundadores quedaron por encima de un tope bajado. */
export function cuposFundador(tope: number, fundadores: number): CuposFundador {
  const t = Math.max(0, Math.floor(tope));
  const f = Math.max(0, Math.floor(fundadores));
  return { tope: t, fundadores: f, quedan: Math.max(0, t - f), porEncima: Math.max(0, f - t) };
}

/** El rango de un conductor, tal como lo manda el servidor. */
export type RangoFundador = {
  /** Su número dentro de la ciudad (1 = el primero aprobado). */
  numero: number;
  /** El nombre corto de la ciudad («Valencia»). */
  ciudad: string;
};

/** «Valencia, Carabobo» → «Valencia»: el nombre corto que cabe en el distintivo. */
export function ciudadCorta(nombre: string | null | undefined): string {
  return (nombre ?? '').split(',')[0]?.trim() ?? '';
}

/** Lee lo que llega del servidor sin romperse: un rango válido o null. */
export function leerRangoFundador(x: unknown): RangoFundador | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as { numero?: unknown; ciudad?: unknown };
  const numero = Number(r.numero);
  if (!Number.isInteger(numero) || numero < 1) return null;
  return { numero, ciudad: ciudadCorta(typeof r.ciudad === 'string' ? r.ciudad : '') };
}

export const TEXTOS_RANGO_FUNDADOR = {
  es: {
    titulo: 'Conductor fundador',
    /** «Conductor fundador #27 · Valencia» (sin ciudad, solo el número). */
    insignia: (r: RangoFundador) =>
      `Conductor fundador #${r.numero}${r.ciudad ? ` · ${r.ciudad}` : ''}`,
    numero: (r: RangoFundador) => `#${r.numero}`,
    /** La línea bajo el título en «Cuenta»: el número y la ciudad, sin repetir el título. */
    lugar: (r: RangoFundador) =>
      r.ciudad ? `Fundador número ${r.numero} de ${r.ciudad}` : `Fundador número ${r.numero}`,
    /** La frase de orgullo que ve el propio conductor. */
    orgullo: 'Fuiste de los primeros en mover tu ciudad con Divoox.',
    /** Lo que ve el pasajero debajo del distintivo. */
    pasajero: (r: RangoFundador) =>
      r.ciudad
        ? `De los primeros conductores de Divoox en ${r.ciudad}`
        : 'De los primeros conductores de Divoox en su ciudad',
    permanente: 'Es tuyo para siempre.',
  },
  en: {
    titulo: 'Founding driver',
    insignia: (r: RangoFundador) =>
      `Founding driver #${r.numero}${r.ciudad ? ` · ${r.ciudad}` : ''}`,
    numero: (r: RangoFundador) => `#${r.numero}`,
    lugar: (r: RangoFundador) =>
      r.ciudad ? `Founder number ${r.numero} in ${r.ciudad}` : `Founder number ${r.numero}`,
    orgullo: 'You were one of the first to move your city with Divoox.',
    pasajero: (r: RangoFundador) =>
      r.ciudad
        ? `One of the first Divoox drivers in ${r.ciudad}`
        : 'One of the first Divoox drivers in their city',
    permanente: 'It’s yours for good.',
  },
} as const;

export const textosRangoFundador = (idioma: Idioma) =>
  idioma === 'en' ? TEXTOS_RANGO_FUNDADOR.en : TEXTOS_RANGO_FUNDADOR.es;

/** Los textos del panel del superadmin (Conductores fundadores). */
export const TEXTOS_PANEL_RANGO_FUNDADOR = {
  es: {
    titulo: 'Conductores fundadores',
    intro:
      'Los primeros conductores aprobados de cada ciudad, en orden de aprobación, reciben el rango de «Conductor fundador» con su número. El rango no se quita nunca.',
    ciudad: 'Ciudad',
    tope: 'Tope',
    fundadores: 'Fundadores',
    quedan: 'Cupos que quedan',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    guardado: (ciudad: string, n: number) =>
      n > 0
        ? `Listo. ${ciudad} ahora tiene ${n === 1 ? 'un fundador nuevo' : `${n} fundadores nuevos`}.`
        : `Listo. El tope de ${ciudad} quedó guardado.`,
    porEncima: (n: number) =>
      n === 1
        ? 'El tope quedó por debajo de los fundadores que ya hay: el que pasa del tope conserva su rango y no se dan cupos nuevos hasta que el tope vuelva a subir.'
        : `El tope quedó por debajo de los fundadores que ya hay: los ${n} que pasan del tope conservan su rango y no se dan cupos nuevos hasta que el tope vuelva a subir.`,
    porDefecto: 'Por defecto',
    registro: 'Registro de cambios',
    fecha: 'Fecha',
    quien: 'Quién lo cambió',
    otorgados: 'Rangos dados',
    sinCambios: 'Todavía nadie ha cambiado un tope.',
    cambio: (antes: number, despues: number) => `De ${antes} a ${despues}`,
    soloDueno: 'El tope lo cambia solo el dueño de Divoox.',
    vacio: 'Todavía no hay ciudades con conductores aprobados.',
    error: 'No pudimos cargar los conductores fundadores. Vuelve a intentarlo.',
    topeInvalido: 'Escribe un número entero, de 0 en adelante.',
  },
  en: {
    titulo: 'Founding drivers',
    intro:
      'The first approved drivers in each city, in the order they were approved, get the “Founding driver” rank with their number. The rank is never taken away.',
    ciudad: 'City',
    tope: 'Limit',
    fundadores: 'Founding drivers',
    quedan: 'Spots left',
    guardar: 'Save',
    guardando: 'Saving…',
    guardado: (ciudad: string, n: number) =>
      n > 0
        ? `Done. ${ciudad} now has ${n === 1 ? 'one new founding driver' : `${n} new founding drivers`}.`
        : `Done. The limit for ${ciudad} was saved.`,
    porEncima: (n: number) =>
      n === 1
        ? 'The limit is now below the founding drivers who already have the rank: the one above the limit keeps it, and no new spots open until the limit goes back up.'
        : `The limit is now below the founding drivers who already have the rank: the ${n} above the limit keep it, and no new spots open until the limit goes back up.`,
    porDefecto: 'Default',
    registro: 'Change log',
    fecha: 'Date',
    quien: 'Changed by',
    otorgados: 'Ranks given',
    sinCambios: 'No one has changed a limit yet.',
    cambio: (antes: number, despues: number) => `From ${antes} to ${despues}`,
    soloDueno: 'Only the owner of Divoox can change the limit.',
    vacio: 'There are no cities with approved drivers yet.',
    error: 'We couldn’t load the founding drivers. Try again.',
    topeInvalido: 'Enter a whole number, 0 or more.',
  },
} as const;
