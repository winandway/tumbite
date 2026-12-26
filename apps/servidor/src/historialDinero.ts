import { CONCEPTO_COMISION_RECHAZADA } from './finanzas/conductor';

/**
 * C-HISTORIAL-DINERO (2 dic 2026, orden de Richard por Gerencia: «números reales y métricas para
 * inversionistas») — todos los países. El historial completo de dinero de una persona (cliente o
 * conductor) o de todas, en un rango de fechas: cada viaje o pedido terminado con su precio, cómo se
 * pagó, cuánto salió del regalo, la comisión de Divoox y lo que recibió el conductor; y las recargas y
 * regalos. SOLO LEE lo que ya guardan el libro y las tablas de cada operación: no inventa cifras ni
 * escribe nada por mirar.
 *
 * Lo que la base todavía no tiene queda en `null` y se dice en `faltan` (nunca un cero inventado):
 * - La parte del Gerente de Zona se guarda por viaje al liquidar la semana (`gerente_partes_viaje`,
 *   C-GERENTE-POR-VIAJE); antes de eso, o sin Gerente, va vacía.
 */

export type FilaHistorial = {
  fecha: string;
  tipo: 'viaje' | 'pedido' | 'recarga' | 'regalo' | 'ajuste';
  id: string;
  servicio: string | null;
  origen: string | null;
  destino: string | null;
  clienteId: string | null;
  cliente: string | null;
  conductorId: string | null;
  conductor: string | null;
  moneda: string;
  /** Precio total del viaje o pedido; en recargas y regalos, el monto. Centavos. */
  total: number;
  metodo: string | null;
  /** Lo que salió del Saldo Divoox del cliente: de regalo y de lo que él recargó. */
  saldoRegalo: number;
  saldoPrepago: number;
  /** La parte en Pago Móvil, si la hubo. */
  pagoMovil: number | null;
  comisionDivoox: number | null;
  /** La parte del Gerente de Zona, cuando la semana ya se liquidó (ver arriba). */
  comisionGerente: number | null;
  /** Lo que se llevó el conductor: el total menos la comisión de Divoox (pedidos: lo que guarda el pedido). */
  conductorRecibe: number | null;
};

export const FALTAN_HISTORIAL = {
  comisionGerente:
    'La parte del Gerente de Zona aparece cuando se liquida la semana (cada lunes); en la semana en curso, y en viajes de conductores sin Gerente, va vacía.',
} as const;

const n = (x: unknown) => Number(x ?? 0);
const s = (x: unknown) => (x == null ? null : String(x));

export async function leerHistorial(
  db: D1Database,
  o: { personaId: string | null; desde: string; hasta: string; limite: number },
): Promise<{ filas: FilaHistorial[]; faltan: typeof FALTAN_HISTORIAL; recortado: boolean }> {
  const lim = Math.max(1, Math.min(5000, Math.floor(o.limite)));
  const desde = o.desde;
  const hasta = `${o.hasta} 23:59:59`;
  const p = o.personaId;
  const deViaje = p ? ' AND (o.cliente_id = ?3 OR o.conductor_id = ?3)' : '';
  const dePedido = p ? ' AND (p.cliente_id = ?3 OR p.repartidor_id = ?3)' : '';
  const deMov = p ? ' AND m.cliente_id = ?3' : '';
  const deCarga = p ? ' AND l.cuenta_id = ?3' : '';
  const v = p ? [desde, hasta, p] : [desde, hasta];
  const [viajes, pedidos, movs, cargas] = await db.batch([
    db
      .prepare(
        `SELECT o.id, COALESCE(v.terminado_en, o.actualizado_en) AS fecha, o.servicio_id, v.categoria,
                v.origen_direccion, v.destino_direccion, o.cliente_id, uc.nombre AS cliente,
                o.conductor_id, ud.nombre AS conductor, COALESCE(q.moneda, z.moneda, 'USD') AS moneda,
                v.total_final_centavos AS total, v.metodo_pago, v.pago_movil_parte,
                (SELECT COALESCE(SUM(CASE c.tipo WHEN 'uso' THEN ABS(c.monto) WHEN 'devolucion' THEN -ABS(c.monto) ELSE 0 END), 0)
                   FROM saldo_cliente_consumos c JOIN saldo_cliente_lotes sl ON sl.id = c.lote_id
                  WHERE c.operacion_id = o.id AND sl.tipo = 'regalo') AS saldo_regalo,
                (SELECT COALESCE(SUM(CASE c.tipo WHEN 'uso' THEN ABS(c.monto) WHEN 'devolucion' THEN -ABS(c.monto) ELSE 0 END), 0)
                   FROM saldo_cliente_consumos c JOIN saldo_cliente_lotes sl ON sl.id = c.lote_id
                  WHERE c.operacion_id = o.id AND sl.tipo = 'prepago') AS saldo_prepago,
                (SELECT SUM(lb.monto) FROM libro lb
                  WHERE lb.bolsillo = 'comisiones' AND lb.concepto IN ('comision_viaje', '${CONCEPTO_COMISION_RECHAZADA}')
                    AND lb.referencia >= 'reserva_viaje:' || o.id || ':' AND lb.referencia < 'reserva_viaje:' || o.id || ';') AS comision,
                (SELECT SUM(gp.parte) FROM gerente_partes_viaje gp WHERE gp.operacion_id = o.id) AS gerente,
                EXISTS (SELECT 1 FROM cobros_viaje_revision cr
                         WHERE cr.operacion_id = o.id AND cr.estado = 'rechazado') AS rechazado
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
           LEFT JOIN usuarios uc ON uc.id = o.cliente_id
           LEFT JOIN usuarios ud ON ud.id = o.conductor_id
           LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
           LEFT JOIN zonas z ON z.id = o.zona_id
          WHERE v.estado = 'terminado' AND COALESCE(v.terminado_en, o.actualizado_en) BETWEEN ?1 AND ?2${deViaje}
          ORDER BY fecha DESC LIMIT ${lim + 1}`,
      )
      .bind(...v),
    db
      .prepare(
        `SELECT p.id, COALESCE(p.entregado_en, p.creado_en) AS fecha, r.nombre AS restaurante, p.direccion,
                p.cliente_id, uc.nombre AS cliente, p.repartidor_id, ud.nombre AS conductor,
                p.moneda, p.total, p.metodo_pago, p.comision, p.pago_repartidor,
                (SELECT SUM(gp.parte) FROM gerente_partes_viaje gp WHERE gp.pedido_id = p.id) AS gerente
           FROM pedidos p
           LEFT JOIN restaurantes r ON r.id = p.restaurante_id
           LEFT JOIN usuarios uc ON uc.id = p.cliente_id
           LEFT JOIN usuarios ud ON ud.id = p.repartidor_id
          WHERE p.estado = 'entregado' AND COALESCE(p.entregado_en, p.creado_en) BETWEEN ?1 AND ?2${dePedido}
          ORDER BY fecha DESC LIMIT ${lim + 1}`,
      )
      .bind(...v),
    // Recargas, regalos y ajustes del Saldo Divoox del cliente (los usos ya van en su viaje).
    db
      .prepare(
        `SELECT m.id, m.creado_en AS fecha, m.concepto, m.monto, m.moneda, m.motivo, m.cliente_id, u.nombre AS cliente
           FROM saldo_cliente_movimientos m LEFT JOIN usuarios u ON u.id = m.cliente_id
          WHERE m.concepto IN ('regalo', 'recarga', 'ajuste') AND m.creado_en BETWEEN ?1 AND ?2${deMov}
          ORDER BY m.creado_en DESC LIMIT ${lim + 1}`,
      )
      .bind(...v),
    // Recargas y regalos del saldo prepago del conductor (el libro, bolsillo prepago).
    db
      .prepare(
        `SELECT l.id, l.creado_en AS fecha, l.concepto, l.monto, l.moneda, l.cuenta_id, u.nombre AS conductor
           FROM libro l LEFT JOIN usuarios u ON u.id = l.cuenta_id
          WHERE l.bolsillo = 'prepago' AND l.monto > 0
            AND (l.concepto LIKE 'carga_%' OR l.concepto LIKE 'recarga_%')
            AND l.creado_en BETWEEN ?1 AND ?2${deCarga}
          ORDER BY l.creado_en DESC LIMIT ${lim + 1}`,
      )
      .bind(...v),
  ]);

  const filas: FilaHistorial[] = [];
  for (const r of (viajes?.results ?? []) as Record<string, unknown>[]) {
    // C-INICIO-IMPOSIBLE-DE-OLVIDAR: el equipo rechazó su cobro. El dinero volvió: no es una venta, ni una
    // comisión, ni una ganancia.
    const rechazado = n(r.rechazado) === 1;
    const total = rechazado ? 0 : n(r.total);
    const comision = rechazado ? 0 : r.comision == null ? null : n(r.comision);
    filas.push({
      fecha: String(r.fecha),
      tipo: 'viaje',
      id: String(r.id),
      servicio: [s(r.servicio_id), s(r.categoria)].filter(Boolean).join(' · ') || null,
      origen: s(r.origen_direccion),
      destino: s(r.destino_direccion),
      clienteId: s(r.cliente_id),
      cliente: s(r.cliente),
      conductorId: s(r.conductor_id),
      conductor: s(r.conductor),
      moneda: String(r.moneda),
      total,
      metodo: s(r.metodo_pago),
      saldoRegalo: n(r.saldo_regalo),
      saldoPrepago: n(r.saldo_prepago),
      pagoMovil: r.pago_movil_parte == null ? null : n(r.pago_movil_parte),
      comisionDivoox: comision,
      comisionGerente: r.gerente == null ? null : n(r.gerente),
      conductorRecibe: comision == null ? null : total - comision,
    });
  }
  for (const r of (pedidos?.results ?? []) as Record<string, unknown>[])
    filas.push({
      fecha: String(r.fecha),
      tipo: 'pedido',
      id: String(r.id),
      servicio: 'comida',
      origen: s(r.restaurante),
      destino: s(r.direccion),
      clienteId: s(r.cliente_id),
      cliente: s(r.cliente),
      conductorId: s(r.repartidor_id),
      conductor: s(r.conductor),
      moneda: String(r.moneda ?? 'USD'),
      total: n(r.total),
      metodo: s(r.metodo_pago),
      saldoRegalo: 0,
      saldoPrepago: 0,
      pagoMovil: null,
      comisionDivoox: r.comision == null ? null : n(r.comision),
      comisionGerente: r.gerente == null ? null : n(r.gerente),
      conductorRecibe: r.pago_repartidor == null ? null : n(r.pago_repartidor),
    });
  for (const r of (movs?.results ?? []) as Record<string, unknown>[])
    filas.push({
      fecha: String(r.fecha),
      tipo: r.concepto === 'recarga' ? 'recarga' : r.concepto === 'regalo' ? 'regalo' : 'ajuste',
      id: String(r.id),
      servicio: s(r.motivo) || null,
      origen: null,
      destino: null,
      clienteId: s(r.cliente_id),
      cliente: s(r.cliente),
      conductorId: null,
      conductor: null,
      moneda: String(r.moneda ?? 'USD'),
      total: n(r.monto),
      metodo: 'saldo_divoox',
      saldoRegalo: 0,
      saldoPrepago: 0,
      pagoMovil: null,
      comisionDivoox: null,
      comisionGerente: null,
      conductorRecibe: null,
    });
  for (const r of (cargas?.results ?? []) as Record<string, unknown>[]) {
    const concepto = String(r.concepto);
    filas.push({
      fecha: String(r.fecha),
      tipo: concepto.startsWith('carga_regalo') ? 'regalo' : 'recarga',
      id: String(r.id),
      servicio: concepto,
      origen: null,
      destino: null,
      clienteId: null,
      cliente: null,
      conductorId: s(r.cuenta_id),
      conductor: s(r.conductor),
      moneda: String(r.moneda ?? 'USD'),
      total: n(r.monto),
      metodo: 'saldo_conductor',
      saldoRegalo: 0,
      saldoPrepago: 0,
      pagoMovil: null,
      comisionDivoox: null,
      comisionGerente: null,
      conductorRecibe: null,
    });
  }
  filas.sort((a, z) => z.fecha.localeCompare(a.fecha));
  return { filas: filas.slice(0, lim), faltan: FALTAN_HISTORIAL, recortado: filas.length > lim };
}

/** Los conceptos del libro del conductor, en palabras, para el CSV (la pantalla tiene los suyos). */
const CONCEPTOS_CSV = new Map<string, string>([
  ['carga_diferencia_bienvenida', 'Diferencia del regalo de bienvenida'],
  ['carga_regalo_nuevo', 'Regalo de arranque'],
  ['carga_regalo_restaurante', 'Regalo de comercio'],
  ['carga_manual', 'Carga del equipo'],
  ['recarga_codigo', 'Recarga con código'],
]);

/** Cada columna del CSV: su título, cómo se lee de la fila y si es un monto (centavos). */
const COLUMNAS_CSV: [string, (f: FilaHistorial) => unknown, boolean][] = [
  ['fecha_utc', (f) => f.fecha, false],
  ['tipo', (f) => f.tipo, false],
  ['id', (f) => f.id, false],
  ['servicio', (f) => (f.servicio ? (CONCEPTOS_CSV.get(f.servicio) ?? f.servicio) : null), false],
  ['origen', (f) => f.origen, false],
  ['destino', (f) => f.destino, false],
  ['cliente', (f) => f.cliente, false],
  ['conductor', (f) => f.conductor, false],
  ['moneda', (f) => f.moneda, false],
  ['total', (f) => f.total, true],
  ['metodo_pago', (f) => f.metodo, false],
  ['saldo_de_regalo', (f) => f.saldoRegalo, true],
  ['saldo_recargado', (f) => f.saldoPrepago, true],
  ['pago_movil', (f) => f.pagoMovil, true],
  ['comision_divoox', (f) => f.comisionDivoox, true],
  ['comision_gerente', (f) => f.comisionGerente, true],
  ['recibe_conductor', (f) => f.conductorRecibe, true],
];

/** Montos en unidades (no centavos); vacío = la base no lo guarda. Escapa comillas y fórmulas. */
export function historialCsv(filas: FilaHistorial[]): string {
  const celda = (v: unknown, monto: boolean) => {
    if (v == null) return '';
    let t = monto ? (Number(v) / 100).toFixed(2) : String(v);
    if (!monto && /^[=+\-@]/.test(t)) t = `'${t}`;
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return [
    COLUMNAS_CSV.map(([t]) => t).join(','),
    ...filas.map((f) => COLUMNAS_CSV.map(([, leer, monto]) => celda(leer(f), monto)).join(',')),
  ].join('\n');
}
