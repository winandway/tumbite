/**
 * C-SALDO-PREPAGO-GERENTE (8 dic 2026, orden de Richard, parte 2 de C-GERENTE-DOS-CAJAS) — Venezuela
 * (toda ciudad que paga en bolívares).
 *
 * Donde el Gerente tiene sus dos cajas, el «Saldo para vender (USD)» es PREPAGO: Divoox se lo carga
 * antes y cada venta a un conductor lo baja (vende 10 USD, cobra 10 × la tasa del día y le salen 10 USD
 * de su saldo). Ya no queda una deuda por saldo vendido.
 *
 * Los disparadores de la base no se cambian (corren en producción tal como están): la venta sigue
 * subiendo la deuda y aquí, en la MISMA tanda, se anotan dos filas que la compensan y bajan el saldo.
 * Ids fijos: repetir el toque nunca anota dos veces.
 *
 * Su comisión (el 10 % de lo que vende) se cobra como diga el ajuste de la ciudad, que el superadmin
 * cambia sin tocar código («Ciudades», «Comisión del saldo»):
 *   a) `sumar_saldo` (de fábrica): cada lunes se suma a su saldo para vender.
 *   b) `pago_aparte`: la liquidación de la semana queda pendiente y el equipo se la paga aparte.
 *   c) `descuento_carga`: se le carga el saldo con descuento (paga 90 y recibe 100); la semana no
 *      genera comisión, porque ya la recibió al cargar.
 */

export const MODOS_COMISION_SALDO = ['sumar_saldo', 'pago_aparte', 'descuento_carga'] as const;
export type ModoComisionSaldo = (typeof MODOS_COMISION_SALDO)[number];
export const MODO_COMISION_FABRICA: ModoComisionSaldo = 'sumar_saldo';

export const modoComision = (v: unknown): ModoComisionSaldo =>
  MODOS_COMISION_SALDO.includes(v as ModoComisionSaldo)
    ? (v as ModoComisionSaldo)
    : MODO_COMISION_FABRICA;

/** ¿El saldo para vender es prepago en esa ciudad? Donde se paga en bolívares (las dos cajas). */
export const saldoPrepago = (pagaEn: string) => pagaEn === 'VES';

/** La ciudad del Gerente: si su saldo es prepago y cómo cobra su comisión. */
export async function reglasSaldoDe(db: D1Database, agenteId: string) {
  const f = await db
    .prepare(
      `SELECT c.paga_en, c.comision_saldo FROM agentes a
         LEFT JOIN agentes_ciudad c ON c.zona_id = a.zona_id WHERE a.id = ?`,
    )
    .bind(agenteId)
    .first<{ paga_en: string | null; comision_saldo: string | null }>();
  return {
    prepago: saldoPrepago(f?.paga_en ?? 'USD'),
    modo: modoComision(f?.comision_saldo),
  };
}

/**
 * Las dos filas que convierten una venta en prepago: bajan el saldo para vender y cancelan la deuda
 * que subió el disparador. Solo se anotan si la venta existe (si la venta se ignoró, no pasa nada).
 */
export function filasVentaPrepagada(
  db: D1Database,
  p: { ventaId: string; agenteId: string; monto: number; aComercio?: boolean },
) {
  // C-SALDO-PREPAGO-GERENTE: la venta a un comercio baja el mismo saldo que la de un conductor.
  const ventas = p.aComercio ? 'ventas_saldo_comercio' : 'ventas_saldo_agente';
  const fila = (id: string, cuenta: 'fondo' | 'deuda', referencia: string) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO agente_libro (id, agente_id, cuenta, monto, concepto, referencia, motivo)
         SELECT ?1, ?2, ?3, ?4, 'venta_prepagada', ?5, 'Venta de saldo prepago'
          WHERE EXISTS (SELECT 1 FROM ${ventas} v WHERE v.id = ?6 AND v.agente_id = ?2)`,
      )
      .bind(id, p.agenteId, cuenta, -p.monto, referencia, p.ventaId);
  return [
    fila(`al-prep-f-${p.ventaId}`, 'fondo', `venta-prepago:${p.ventaId}`),
    fila(`al-prep-d-${p.ventaId}`, 'deuda', `venta-prepago-deuda:${p.ventaId}`),
  ];
}

/**
 * Al anular una venta prepago, el disparador baja la deuda: aquí se compensa y el saldo vuelve a su
 * caja. Solo si esa venta fue prepago y quedó anulada.
 */
export function filasAnulacionPrepagada(db: D1Database, p: { ventaId: string; agenteId: string }) {
  const fila = (id: string, cuenta: 'fondo' | 'deuda', referencia: string) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO agente_libro (id, agente_id, cuenta, monto, concepto, referencia, motivo)
         SELECT ?1, ?2, ?3, n.monto, 'venta_prepagada_anulada', ?4, 'Venta de saldo anulada'
           FROM ventas_saldo_agente_anuladas n
          WHERE n.venta_id = ?5 AND n.agente_id = ?2
            AND EXISTS (SELECT 1 FROM agente_libro l WHERE l.referencia = 'venta-prepago:' || ?5)`,
      )
      .bind(id, p.agenteId, cuenta, referencia, p.ventaId);
  return [
    fila(`al-prep-af-${p.ventaId}`, 'fondo', `venta-prepago-anulada:${p.ventaId}`),
    fila(`al-prep-ad-${p.ventaId}`, 'deuda', `venta-prepago-anulada-deuda:${p.ventaId}`),
  ];
}

/**
 * c) Cargar con descuento: por cada 90 que paga recibe 100. Con una comisión de `bp` (1000 = 10 %),
 * lo que paga es el (100 − 10) % de lo que recibe; el regalo es la diferencia.
 */
export const bonoPorCarga = (pagado: number, bp: number) =>
  bp <= 0 || bp >= 10_000 ? 0 : Math.floor((pagado * bp) / (10_000 - bp));

/**
 * c) Al cargarle saldo para vender con la opción «descuento en la carga», en la misma operación recibe
 * su comisión por adelantado: lo que pagó más el regalo. Una sola vez por comprobante. Devuelve el
 * regalo (0 si la ciudad no usa esta opción).
 */
export async function bonoDeCarga(
  db: D1Database,
  p: { agenteId: string; comprobante: string; pagado: number; bp: number; autorId: string },
) {
  const reglas = await reglasSaldoDe(db, p.agenteId);
  if (!reglas.prepago || reglas.modo !== 'descuento_carga') return 0;
  const bono = bonoPorCarga(p.pagado, p.bp);
  if (bono <= 0) return 0;
  const comprobante = p.comprobante.toUpperCase().replace(/\s+/g, '');
  await db
    .prepare(
      `INSERT OR IGNORE INTO agente_libro (id, agente_id, cuenta, monto, concepto, referencia, motivo, autor_id)
       VALUES (?, ?, 'fondo', ?, 'bono_carga', ?, 'Comisión por adelantado al cargar', ?)`,
    )
    .bind(
      `al-bono-${p.agenteId.slice(0, 8)}-${comprobante}`,
      p.agenteId,
      bono,
      `bono-carga:${p.agenteId}:${comprobante}`,
      p.autorId,
    )
    .run();
  return bono;
}
