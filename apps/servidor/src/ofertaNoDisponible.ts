/**
 * C-OFERTA-NO-DISPONIBLE (8 dic 2026, emergencia en Guayana; todos los países y servicios).
 *
 * Lo que pasó: a un conductor de Moto le llegó «Viaje nuevo: $3.44 · Tienes 30 segundos para
 * aceptarlo». La oferta venció a los 30 s, pasó a otros dos conductores, el tercero la aceptó y luego
 * el pasajero canceló. Cuando él abrió Driver no había nada: ni el viaje ni una explicación. La campana
 * seguía diciendo «Tienes 30 segundos para aceptarlo» para siempre.
 *
 * Regla: un aviso de oferta (viaje, envío o comida) que ya no se puede aceptar NUNCA lleva a una
 * pantalla vacía. La campana y el toque dicen «Este viaje ya no está disponible» y el motivo:
 * - `vencida`: pasaron los segundos sin aceptarla (y se le ofreció a otro conductor);
 * - `tomada`: otro conductor la aceptó primero;
 * - `cancelada`: el pasajero (o el cliente) canceló;
 * - `rechazada`: la rechazó él mismo.
 * Y el aviso al celular dura lo que la oferta (`vigenciaSegundos`): si el teléfono estaba sin señal,
 * no llega después (notificaciones.ts y avisosWeb.ts).
 */

/** Lo que dura una oferta de comida (rutas/operacion.ts la usa de aquí). */
export const SEGUNDOS_OFERTA_COMIDA = 45;

export type MotivoNoDisponible = 'vencida' | 'tomada' | 'cancelada' | 'rechazada';

export type EstadoOferta =
  { disponible: true; tuya: boolean } | { disponible: false; motivo: MotivoNoDisponible };

/** Lo que hace falta de la oferta y de su viaje/pedido para decidir. */
export type FilaOferta = {
  /** ofrecida | aceptada | rechazada | vencida | retirada */
  estado: string;
  /** Hasta cuándo se podía aceptar (UTC, «AAAA-MM-DD HH:MM:SS»); null si no se sabe. */
  expira_en: string | null;
  /** Estado del viaje o pedido: buscando, asignada, cancelada, sin_conductor… */
  estado_general: string;
  /** Quién lo tiene ahora (null si nadie). */
  conductor_id: string | null;
};

const ESTADOS_CANCELADOS = new Set([
  'cancelada',
  'cancelado',
  'sin_conductor',
  'no_show',
  'cancelado_por_cliente',
  'cancelado_por_restaurante',
  'reembolsado',
]);

export const aMs = (t: string) => Date.parse(`${t.replace(' ', 'T').replace(/Z?$/, 'Z')}`);

/** Si la oferta todavía se puede aceptar y, si no, por qué. Pura: la prueba la cubre entera. */
export function estadoOferta(
  fila: FilaOferta | null,
  yo: string,
  ahoraMs: number = Date.now(),
): EstadoOferta {
  if (!fila) return { disponible: false, motivo: 'vencida' };
  if (fila.conductor_id === yo && fila.estado === 'aceptada')
    return { disponible: true, tuya: true };
  if (fila.estado === 'rechazada') return { disponible: false, motivo: 'rechazada' };
  const otro = fila.conductor_id != null && fila.conductor_id !== yo;
  const cancelado = ESTADOS_CANCELADOS.has(fila.estado_general);
  const vencioPorHora = fila.expira_en != null && aMs(fila.expira_en) <= ahoraMs;
  // Para ÉL, lo primero que pasó: si la dejó vencer, eso es lo que se le dice (aunque después otro la
  // tomara o el pasajero cancelara); si seguía abierta, lo que la cerró.
  if (fila.estado === 'vencida') return { disponible: false, motivo: 'vencida' };
  if (fila.estado === 'retirada' || fila.estado === 'aceptada' || otro || cancelado) {
    if (cancelado && !otro) return { disponible: false, motivo: 'cancelada' };
    if (otro) return { disponible: false, motivo: 'tomada' };
    if (cancelado) return { disponible: false, motivo: 'cancelada' };
    return { disponible: false, motivo: 'vencida' };
  }
  if (vencioPorHora) return { disponible: false, motivo: 'vencida' };
  if (fila.estado === 'ofrecida') return { disponible: true, tuya: false };
  return { disponible: false, motivo: 'vencida' };
}

/** El texto que ve el conductor (campana, toque del aviso), en su idioma. */
export function textoNoDisponible(
  motivo: MotivoNoDisponible,
  idioma: 'es' | 'en',
  opciones: { segundos?: number; comida?: boolean } = {},
) {
  const en = idioma === 'en';
  const s = opciones.segundos;
  const titulo = opciones.comida
    ? en
      ? 'This delivery is no longer available'
      : 'Esta entrega ya no está disponible'
    : en
      ? 'This ride is no longer available'
      : 'Este viaje ya no está disponible';
  const cuerpos: Record<MotivoNoDisponible, string> = {
    vencida: en
      ? `${s ? `The ${s} seconds to accept it ran out` : 'The time to accept it ran out'} and it was offered to another driver.`
      : `${s ? `Pasaron los ${s} segundos para aceptarlo` : 'Se acabó el tiempo para aceptarlo'} y se le ofreció a otro conductor.`,
    tomada: en ? 'Another driver accepted it first.' : 'Otro conductor lo aceptó primero.',
    cancelada: opciones.comida
      ? en
        ? 'The order was canceled.'
        : 'El pedido se canceló.'
      : en
        ? 'The rider canceled the trip.'
        : 'El pasajero canceló el viaje.',
    rechazada: en ? 'You declined it.' : 'Lo rechazaste.',
  };
  const cuerpo = new Map(Object.entries(cuerpos)).get(motivo) ?? '';
  return { titulo, cuerpo };
}

/** El estado de UNA oferta de viaje/envío de este conductor (para el toque del aviso). */
export async function leerEstadoOfertaOperacion(
  db: D1Database,
  conductorId: string,
  operacionId: string,
): Promise<EstadoOferta & { segundos?: number }> {
  const fila = await db
    .prepare(
      `SELECT f.estado, f.expira_en, o.estado_general, o.conductor_id,
              CAST(ROUND((julianday(f.expira_en) - julianday(f.creada_en)) * 86400) AS INTEGER) AS segundos
         FROM ofertas_operacion f JOIN operaciones o ON o.id = f.operacion_id
        WHERE f.operacion_id = ? AND f.conductor_id = ?`,
    )
    .bind(operacionId, conductorId)
    .first<FilaOferta & { segundos: number | null }>();
  const estado = estadoOferta(fila ?? null, conductorId);
  // C-OFERTA-30-SEGUNDOS: cuánto duró ESTA oferta, para decir «Pasaron los N segundos».
  return !estado.disponible && fila?.segundos
    ? { ...estado, segundos: Number(fila.segundos) }
    : estado;
}

/** El estado de UNA oferta de comida de este repartidor (para el toque del aviso). */
export async function leerEstadoOfertaPedido(
  db: D1Database,
  repartidorId: string,
  pedidoId: string,
): Promise<EstadoOferta> {
  const fila = await db
    .prepare(
      `SELECT f.estado, datetime(f.creada_en, ?) AS expira_en, p.estado AS estado_general,
              p.repartidor_id AS conductor_id
         FROM ofertas f JOIN pedidos p ON p.id = f.pedido_id
        WHERE f.pedido_id = ? AND f.repartidor_id = ?`,
    )
    .bind(`+${SEGUNDOS_OFERTA_COMIDA} seconds`, pedidoId, repartidorId)
    .first<FilaOferta>();
  return estadoOferta(fila ?? null, repartidorId);
}

/** Un aviso de la campana de Driver tal como lo arma `historialParaRepartidor`. */
export type AvisoCampana = {
  tipo: string;
  restaurante: string | null;
  titulo?: string;
  cuerpo?: string;
  tipoAviso?: string;
  en: string;
  datos?: Record<string, unknown>;
  noDisponible?: MotivoNoDisponible;
};

type OfertaReciente = FilaOferta & { id: string; creada_en: string };

/** A cuántos segundos de la hora del aviso se reconoce su oferta (los avisos viejos no traen el id). */
const SEGUNDOS_PARA_EMPAREJAR = 5;

/**
 * La campana: cada aviso de oferta que ya no se puede aceptar cambia su texto por «Este viaje ya no
 * está disponible · motivo». Pura. Busca la oferta por su id; si el aviso es viejo (sin id), por la
 * hora en que se creó; si no la encuentra y ya pasó su tiempo, «venció».
 */
export function marcarOfertasEnCampana<T extends AvisoCampana>(
  avisos: T[],
  ofertas: { viajes: OfertaReciente[]; comida: OfertaReciente[] },
  yo: string,
  idioma: 'es' | 'en',
  segundos: { viaje: number; comida: number; clienteFijo: number },
  ahoraMs: number = Date.now(),
): (T & { noDisponible?: MotivoNoDisponible })[] {
  return avisos.map((a): T & { noDisponible?: MotivoNoDisponible } => {
    const tipo = a.tipoAviso ?? '';
    if (tipo !== 'oferta_operacion' && tipo !== 'oferta_pedido') return a;
    const comida = tipo === 'oferta_pedido';
    const datos = a.datos ?? {};
    const id = comida ? datos.pedidoOferta : datos.operacionId;
    const lista = comida ? ofertas.comida : ofertas.viajes;
    const t = aMs(a.en);
    const fila =
      (typeof id === 'string' ? lista.find((o) => o.id === id) : undefined) ??
      lista.find((o) => Math.abs(aMs(o.creada_en) - t) <= SEGUNDOS_PARA_EMPAREJAR * 1000);
    // C-OFERTA-30-SEGUNDOS: si se encontró la oferta, lo que duró ella misma (Moto y Carro, 15).
    const propia =
      fila && !comida && fila.expira_en
        ? Math.round((aMs(fila.expira_en) - aMs(fila.creada_en)) / 1000)
        : 0;
    const dura =
      propia > 0
        ? propia
        : comida
          ? segundos.comida
          : datos.clienteFijo === '1'
            ? segundos.clienteFijo
            : segundos.viaje;
    let estado: EstadoOferta;
    if (fila) estado = estadoOferta(fila, yo, ahoraMs);
    else if (ahoraMs - t > dura * 1000) estado = { disponible: false, motivo: 'vencida' };
    else return a;
    if (estado.disponible) return a;
    const texto = textoNoDisponible(estado.motivo, idioma, { segundos: dura, comida });
    const original = a.titulo ?? a.tipo;
    // La forma que pinta Driver de la tienda: título en `tipo`, texto en `restaurante`.
    return {
      ...a,
      tipo: `${original} · ${idioma === 'en' ? 'no longer available' : 'ya no disponible'}`,
      titulo: `${original} · ${idioma === 'en' ? 'no longer available' : 'ya no disponible'}`,
      restaurante: `${texto.titulo}. ${texto.cuerpo}`,
      cuerpo: `${texto.titulo}. ${texto.cuerpo}`,
      noDisponible: estado.motivo,
    };
  });
}

/** Las ofertas de estos días de un conductor (viajes y comida), en dos lecturas por índice. */
export async function leerOfertasRecientes(
  db: D1Database,
  conductorId: string,
  dias: number,
  segundosComida: number,
) {
  const [viajes, comida] = await Promise.all([
    db
      .prepare(
        `SELECT f.operacion_id AS id, f.creada_en, f.estado, f.expira_en, o.estado_general, o.conductor_id
           FROM ofertas_operacion f JOIN operaciones o ON o.id = f.operacion_id
          WHERE f.conductor_id = ? AND f.creada_en > datetime('now', ?)
          ORDER BY f.creada_en DESC LIMIT 60`,
      )
      .bind(conductorId, `-${dias} days`)
      .all<OfertaReciente>(),
    db
      .prepare(
        `SELECT f.pedido_id AS id, f.creada_en, f.estado, datetime(f.creada_en, ?) AS expira_en, p.estado AS estado_general,
                p.repartidor_id AS conductor_id
           FROM ofertas f JOIN pedidos p ON p.id = f.pedido_id
          WHERE f.repartidor_id = ? AND f.creada_en > datetime('now', ?)
          ORDER BY f.creada_en DESC LIMIT 60`,
      )
      .bind(`+${segundosComida} seconds`, conductorId, `-${dias} days`)
      .all<OfertaReciente>(),
  ]);
  return { viajes: viajes.results, comida: comida.results };
}
