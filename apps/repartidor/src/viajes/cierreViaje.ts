import type { MontoEnMano } from '@tumbite/compartido';

/**
 * C-CIERRE-VIAJE-QUEDA (paquete 13, 19 nov 2026; segunda vuelta tras el revisor) — todos los países.
 * El cierre de un viaje o envío («Viaje terminado» / «Envío entregado»: el cobro en mano y la
 * calificación) vive en el INICIO, no dentro de `ViajeActivo`, para que sobreviva a que el sondeo
 * deje de ver el viaje y a que la pantalla se vuelva a montar.
 *
 * La secuencia:
 * 1. el conductor desliza el paso final → `empezarCierre` ANTES de mandar el paso al servidor (el
 *    inicio ya no suelta ese viaje aunque el sondeo traiga `null` antes de la respuesta);
 * 2. llega la respuesta → `cierreConRespuesta` (el cobro final del servidor) y se ve el cierre;
 * 3. si el paso falla → se suelta (`null`) y vuelve el viaje en curso, o el inicio si ya no hay;
 * 4. «Listo» → se suelta.
 * Un viaje NUEVO (otra oferta aceptada) manda sobre el que se cierra, y suelta el cierre.
 * Vive solo en memoria: si la app se reinicia, el conductor no queda atrapado.
 */
export type FinalViaje = 'terminado' | 'no_show';

export type CierreViaje<V, R = unknown> = {
  viaje: V;
  final: FinalViaje;
  /** `false` mientras el paso final va de camino al servidor. */
  respondido: boolean;
  respuesta: R | null;
  estrellas: number;
  /** C-COBRO-EFECTIVO-CLARO: ya dijo que no le pagaron; no se le vuelve a preguntar. */
  efectivoNoPagado?: boolean;
};

export function empezarCierre<V, R = unknown>(viaje: V, final: FinalViaje): CierreViaje<V, R> {
  return { viaje, final, respondido: false, respuesta: null, estrellas: 0 };
}

export function cierreConRespuesta<V, R>(c: CierreViaje<V, R>, respuesta: R): CierreViaje<V, R> {
  return { ...c, respondido: true, respuesta };
}

/** Qué viaje pinta el inicio: uno nuevo en curso manda; si no, el que se cierra; si no, el en curso. */
export function viajeEnPantalla<V extends { id: string }>(
  enCurso: V | null,
  enCierre: V | null,
): V | null {
  if (enCurso && (!enCierre || enCurso.id !== enCierre.id)) return enCurso;
  return enCierre ?? enCurso;
}

/** El cierre que sigue vigente con el trabajo de ahora (otro viaje, o un pedido de comida, lo suelta). */
export function cierreVigente<V extends { id: string }, R>(
  cierre: CierreViaje<V, R> | null,
  enCurso: V | null,
  /** Hay un pedido de comida activo (aceptado desde la oferta sobre el cierre). */
  conOtroTrabajo = false,
): CierreViaje<V, R> | null {
  if (!cierre) return null;
  if (conOtroTrabajo) return null;
  if (enCurso && enCurso.id !== cierre.viaje.id) return null;
  return cierre;
}

/**
 * C-RECHAZO-NO-SE-PIERDE: el servidor no aceptó un paso guardado de ese viaje. El cierre que se pintó
 * sin conexión no fue: se suelta. El de otro viaje, o el que el servidor ya confirmó, se queda.
 */
export function cierreTrasRechazo<V extends { id: string }, R extends { sinSenal?: boolean }>(
  cierre: CierreViaje<V, R> | null,
  operacionId: string,
): CierreViaje<V, R> | null {
  if (cierre?.viaje.id !== operacionId) return cierre;
  return cierre.respondido && !cierre.respuesta?.sinSenal ? cierre : null;
}

export type PantallaViaje<V> =
  | { modo: 'activo'; viaje: V }
  | { modo: 'enviando'; viaje: V }
  | { modo: 'cierre'; viaje: V }
  | null;

/** Lo que ve el conductor en el inicio. */
export function pantallaViaje<V extends { id: string }, R>(
  enCurso: V | null,
  cierre: CierreViaje<V, R> | null,
): PantallaViaje<V> {
  const vigente = cierreVigente(cierre, enCurso);
  const viaje = viajeEnPantalla(enCurso, vigente?.viaje ?? null);
  if (!viaje) return null;
  if (vigente && vigente.viaje.id === viaje.id)
    return { modo: vigente.respondido ? 'cierre' : 'enviando', viaje };
  return { modo: 'activo', viaje };
}

/** Mientras se ve un cierre ya respondido (no un viaje en curso), las ofertas nuevas van encima. */
export function ofertasEncimaDelCierre<V extends { id: string }, R>(
  enCurso: V | null,
  cierre: CierreViaje<V, R> | null,
): boolean {
  return pantallaViaje(enCurso, cierre)?.modo === 'cierre';
}

// C-CIERRE-SIN-PROMESA. El contrato es 409. Reconocer el mismo código en otros rechazos definitivos.
// Los demás (p. ej., confirmar fuera de destino) conservan su flujo.
export function esCobroDevuelto(paso: string, error: unknown): boolean {
  const x = error as { estado?: unknown; datos?: { codigo?: unknown } } | null;
  const codigo = x?.datos?.codigo;
  return (
    paso === 'terminar' &&
    typeof x?.estado === 'number' &&
    [400, 403, 409, 410, 422].includes(x.estado) &&
    (codigo === 'COBRO_VIAJE_RECHAZADO' ||
      codigo === 'SALDO_VIAJE_RECHAZADO' ||
      codigo === 'COBRO_VIAJE_EN_REVISION')
  );
}

export function sinImporteConfirmado(c: CierreViaje<{ id: string }> | null, id: string): boolean {
  if (c?.viaje.id !== id || c.final !== 'terminado') return false;
  const r = c.respuesta as {
    sinSenal?: boolean;
    cobrarEnMano?: number | null;
    totalFinal?: number | null;
    enMano?: { monto?: number } | null;
    ok?: boolean;
    error?: string;
  } | null;
  return (
    !c.respondido ||
    !r ||
    r.sinSenal === true ||
    r.ok === false ||
    !!r.error ||
    r.cobrarEnMano == null ||
    !Number.isSafeInteger(r.cobrarEnMano) ||
    r.cobrarEnMano < 0 ||
    (r.enMano != null && r.enMano.monto !== r.cobrarEnMano) ||
    (r.cobrarEnMano === 0 &&
      !(r.totalFinal && r.totalFinal > 0) &&
      !(r.ok === true && r.totalFinal === undefined && r.enMano?.monto === 0))
  );
}

/**
 * C-RECHAZO-CIERRE: con SOLO el saldo rechazado, lo que el pasajero sí paga en mano, como lo dijo el
 * servidor. Sin un monto bueno, null: no se inventa (un servidor anterior no lo manda).
 */
export function efectivoDelRechazo(error: unknown): MontoEnMano | null {
  const datos = (error as { datos?: { codigo?: unknown; enMano?: unknown } } | null)?.datos;
  if (datos?.codigo !== 'SALDO_VIAJE_RECHAZADO') return null;
  const m = datos.enMano as Partial<MontoEnMano> | null | undefined;
  return m && Number.isSafeInteger(m.monto) && Number(m.monto) >= 0 && typeof m.moneda === 'string'
    ? (m as MontoEnMano)
    : null;
}

/**
 * C-COBRO-EFECTIVO-CLARO (31 dic 2026, caso C-12 de Valencia) — todo país con pago en efectivo. Al
 * cerrar un viaje en efectivo, la pantalla dice en grande «Cóbrale al pasajero ahora» y pregunta si le
 * pagó. Solo en viajes con pasajero que paga él mismo: en envíos, carga y motocarga paga quien envía, al
 * recoger, y en un viaje para otra persona paga quien lo pidió, antes de que suba; al terminar, el
 * conductor está con alguien que no debe nada. Tampoco pregunta lo ya confirmado (pago dividido) ni lo
 * que todavía no se sabe (sin conexión, monto en revisión).
 */
export function hayQueCobrarEfectivo(p: {
  terminado: boolean;
  conPasajero: boolean;
  paraOtro: boolean;
  enRevision: boolean;
  metodo: string | null | undefined;
  monto: number;
  sinImporte: boolean;
  dividido: boolean;
  sinSenal: boolean;
}): boolean {
  return (
    p.terminado &&
    p.conPasajero &&
    !p.paraOtro &&
    !p.enRevision &&
    p.metodo === 'efectivo' &&
    p.monto > 0 &&
    !p.sinImporte &&
    !p.dividido &&
    !p.sinSenal
  );
}

/**
 * C-COBRO-EFECTIVO-CLARO: la pregunta nunca atrapa. «Ya me pagó» sale aunque no se haya podido anotar;
 * «No me pagó» se queda para decirle que quedó anotado, o que no se pudo (y ahí también puede salir).
 */
export function salidaTrasEfectivo(
  recibido: boolean,
  fallo: boolean,
): 'salir' | 'anotado' | 'fallo' {
  if (recibido) return 'salir';
  return fallo ? 'fallo' : 'anotado';
}

/** C-COBRO-EFECTIVO-CLARO: guarda en el cierre de ese viaje que no le pagaron. */
export function cierreConEfectivoNoPagado<V extends { id: string }, R>(
  c: CierreViaje<V, R> | null,
  operacionId: string,
): CierreViaje<V, R> | null {
  return c?.viaje.id === operacionId ? { ...c, efectivoNoPagado: true } : c;
}
