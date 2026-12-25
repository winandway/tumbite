import { dolaresDeLocal, equivalenteLocal } from '@tumbite/compartido';
import { saldoPrepago } from './saldoPrepagoGerente';

/**
 * C-BILLETERA-GERENTE (13 dic 2026, Richard: «que diga en cuántos bolívares lo recibió, para que
 * sepamos cuántos bolívares hay, porque ellos manejan el dinero, pero todo queda registrado… como si
 * fuésemos una billetera») — Venezuela (todo país; los bolívares solo existen allá).
 *
 * La billetera de ventas de un Gerente de Zona: lo que cobró por vender saldo, en la moneda en que lo
 * cobró (dólares y bolívares, cada venta con su tasa BCV fijada), lo que ya entregó a Divoox y lo que
 * tiene en su poder, con el movimiento venta por venta. Es una lectura: nada aquí escribe.
 *
 * El cuadre: cada venta suma lo MISMO en las dos monedas (sus bolívares son sus dólares por su tasa) y
 * el total en dólares de las ventas es igual a lo que el libro del Gerente anotó por ellas. Si algo no
 * cuadra, `cuadre.cuadra` es falso y dice qué venta.
 */

export type MovimientoBilletera = {
  id: string;
  tipo: 'venta' | 'venta_comercio' | 'entrega';
  fecha: string;
  persona: string | null;
  /** Centavos de dólar (el saldo vendido o lo entregado). */
  usd: number;
  moneda: 'USD' | 'VES';
  /** Céntimos de bolívar cobrados (solo en bolívares). */
  bs: number | null;
  tasa: number | null;
  medio: 'efectivo' | 'pago_movil' | null;
  anulada: boolean;
  referencia: string | null;
};

type FilaVenta = {
  id: string;
  tipo: 'venta' | 'venta_comercio';
  creado_en: string;
  monto: number;
  paga_en: string;
  ref_tasa: number | null;
  ref_monto: number | null;
  medio: string | null;
  nombre: string | null;
  anulada: number;
  recibido: number | null;
};

/**
 * ¿Los bolívares de esta venta son exactamente sus dólares por su tasa? C-RECARGA-MONTO-RECIBIDO: si
 * nació de una recarga, los bolívares son los que el Gerente anotó como llegados y el saldo es
 * exactamente lo que dan a esa tasa (hacia abajo).
 */
export function ventaCuadra(v: {
  monto: number;
  paga_en: string;
  ref_tasa: number | null;
  ref_monto: number | null;
  recibido?: number | null;
}) {
  if (v.paga_en !== 'VES') return v.ref_monto == null;
  if (v.ref_tasa == null || v.ref_monto == null || !(v.ref_tasa > 0)) return false;
  if (v.recibido != null)
    return (
      Number(v.recibido) === Number(v.ref_monto) &&
      dolaresDeLocal(Number(v.ref_monto), Number(v.ref_tasa)) === Number(v.monto)
    );
  return equivalenteLocal(Number(v.monto), Number(v.ref_tasa)) === Number(v.ref_monto);
}

export async function billeteraVentas(db: D1Database, agenteId: string) {
  const [ventas, entregas, libro, ag] = await db.batch([
    db
      .prepare(
        `SELECT v.id, 'venta' AS tipo, v.creado_en, v.monto, v.paga_en, v.ref_tasa, v.ref_monto, v.medio, u.nombre,
                EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = v.id) AS anulada,
                -- La venta de una recarga lleva el id de la recarga (va-<8 del agente>-<recarga de 40>): por su
                -- llave. La anulada ya no está en la recarga: se compara con lo que ella misma anotó.
                (SELECT CASE WHEN EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = v.id)
                             THEN v.ref_monto ELSE r.recibido END FROM recargas_pago_movil r
                  WHERE r.id = substr(v.id, length(substr(v.agente_id, 1, 8)) + 5, 40) AND r.agente_id = v.agente_id) AS recibido
           FROM ventas_saldo_agente v LEFT JOIN usuarios u ON u.id = v.conductor_id WHERE v.agente_id = ?1
         UNION ALL
         SELECT v.id, 'venta_comercio', v.creado_en, v.monto, v.paga_en, v.ref_tasa, v.ref_monto, v.medio, u.nombre, 0, NULL
           FROM ventas_saldo_comercio v LEFT JOIN usuarios u ON u.id = v.comercio_id WHERE v.agente_id = ?1
         ORDER BY 3 DESC`,
      )
      .bind(agenteId),
    db
      .prepare(
        `SELECT id, creado_en, -monto AS monto, bolivares, tasa, referencia FROM agente_libro
          WHERE agente_id = ? AND cuenta = 'deuda' AND concepto = 'entrega' ORDER BY creado_en DESC`,
      )
      .bind(agenteId),
    db
      .prepare(
        `SELECT COALESCE(SUM(monto), 0) AS s FROM agente_libro WHERE agente_id = ? AND cuenta = 'deuda'
            AND concepto IN ('venta_saldo', 'venta_anulada', 'venta_saldo_comercio')`,
      )
      .bind(agenteId),
    db
      .prepare(
        `SELECT COALESCE(c.paga_en, 'USD') AS paga_en,
                (SELECT COALESCE(SUM(monto), 0) FROM agente_libro WHERE agente_id = ?1 AND cuenta = 'deuda') AS deuda
           FROM agentes a LEFT JOIN agentes_ciudad c ON c.zona_id = a.zona_id WHERE a.id = ?1`,
      )
      .bind(agenteId),
  ]);
  const filas = (ventas?.results ?? []) as FilaVenta[];
  const vigentes = filas.filter((v) => !Number(v.anulada));
  const suma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
  const usdCobrado = suma(vigentes.filter((v) => v.paga_en !== 'VES').map((v) => Number(v.monto)));
  const enBs = vigentes.filter((v) => v.paga_en === 'VES');
  const bsCobrado = suma(enBs.map((v) => Number(v.ref_monto ?? 0)));
  const usdDeBs = suma(enBs.map((v) => Number(v.monto)));

  const ent = (entregas?.results ?? []) as {
    id: string;
    creado_en: string;
    monto: number;
    bolivares: number | null;
    tasa: number | null;
    referencia: string;
  }[];
  const entregadoBs = suma(ent.filter((e) => e.bolivares != null).map((e) => Number(e.bolivares)));
  const entregadoUsdDeBs = suma(ent.filter((e) => e.bolivares != null).map((e) => Number(e.monto)));
  const entregadoUsd = suma(ent.filter((e) => e.bolivares == null).map((e) => Number(e.monto)));

  const fila = (ag?.results?.[0] ?? null) as { paga_en: string; deuda: number } | null;
  const ventasLibro = Number((libro?.results?.[0] as { s: number } | undefined)?.s ?? 0);
  const descuadradas = filas.filter((v) => !ventaCuadra(v)).map((v) => v.id);
  const totalUsd = usdCobrado + usdDeBs;

  const movimientos: MovimientoBilletera[] = [
    ...filas.map((v) => ({
      id: v.id,
      tipo: v.tipo,
      fecha: v.creado_en,
      persona: v.nombre,
      usd: Number(v.monto),
      moneda: (v.paga_en === 'VES' ? 'VES' : 'USD') as 'USD' | 'VES',
      bs: v.paga_en === 'VES' && v.ref_monto != null ? Number(v.ref_monto) : null,
      tasa: v.paga_en === 'VES' && v.ref_tasa != null ? Number(v.ref_tasa) : null,
      medio: (v.medio === 'pago_movil' ? 'pago_movil' : 'efectivo') as 'efectivo' | 'pago_movil',
      anulada: Boolean(Number(v.anulada)),
      referencia: null,
    })),
    ...ent.map((e) => ({
      id: e.id,
      tipo: 'entrega' as const,
      fecha: e.creado_en,
      persona: null,
      usd: Number(e.monto),
      moneda: (e.bolivares != null ? 'VES' : 'USD') as 'USD' | 'VES',
      bs: e.bolivares == null ? null : Number(e.bolivares),
      tasa: e.tasa == null ? null : Number(e.tasa),
      medio: null,
      anulada: false,
      referencia: String(e.referencia).split(':').slice(2).join(':') || String(e.referencia),
    })),
  ]
    .sort((x, y) => (x.fecha < y.fecha ? 1 : x.fecha > y.fecha ? -1 : 0))
    .slice(0, 200);

  return {
    /** Donde el saldo es prepago lo cobrado ya es suyo (pagó el saldo al cargarlo): no le debe nada. */
    prepago: saldoPrepago(fila?.paga_en === 'VES' ? 'VES' : 'USD'),
    cobrado: { usd: usdCobrado, bs: bsCobrado, usdDeBs, ventas: vigentes.length },
    entregado: { usd: entregadoUsd, bs: entregadoBs, usdDeBs: entregadoUsdDeBs },
    enSuPoder: { usd: usdCobrado - entregadoUsd, bs: bsCobrado - entregadoBs },
    /** Lo que le debe a Divoox según su libro (dólares). */
    debe: Math.max(0, Number(fila?.deuda ?? 0)),
    cuadre: {
      ventasUsd: totalUsd,
      libroUsd: ventasLibro,
      cuadra: descuadradas.length === 0 && totalUsd === ventasLibro,
      descuadradas,
    },
    movimientos,
  };
}

export type BilleteraVentas = Awaited<ReturnType<typeof billeteraVentas>>;
