import {
  type Agente,
  ventaMinimaDe,
  anotarAccion,
  ciudadAgentes,
  dolaresEnPalabras,
  enMano,
  exigirMontoDeVenta,
  exigirOperando,
  numeroRecibo,
  saldoAgente,
  topeVentaDia,
} from './agentes';
import { comerciosDelEquipo } from './comerciosEquipo';
import { equipoDe } from './equipoLider';
import { leerConfigPais } from './internacional/paises';
import { saldoRestaurante } from './internacional/pagoComida';
import { filasVentaPrepagada, reglasSaldoDe } from './saldoPrepagoGerente';
import { ErrorDatos } from './validar';

/**
 * C-VENTA-COMERCIO (1 dic 2026, Richard por Gerencia: «el Gerente también vende saldo a sus comercios,
 * con su 10 %») — todos los países con prepago; arranca en Venezuela. El mismo patrón que la venta a
 * un conductor (agentes.ts, que NO cambia): UNA sentencia que solo entra si el agente está activo, el
 * comercio es de SU equipo y tiene su tienda en su ciudad, y no pasa el tope del día ni el de deuda
 * (los dos cuentan también las ventas a conductores). El disparador `ventas_saldo_comercio_acredita`
 * acredita el saldo del comercio y sube la deuda del Gerente; la caja lo cuenta como vendido.
 */

/** Los comercios del equipo del Gerente que tienen tienda (a los demás todavía no se les vende). */
export async function comerciosDelAgente(db: D1Database, a: Agente) {
  if (!a.usuario_id) return [];
  const e = await equipoDe(db, a.usuario_id);
  if (!e) return [];
  return (await comerciosDelEquipo(db, e.id))
    .filter((c) => c.tienda)
    .map((c) => ({
      usuarioId: c.usuarioId,
      nombre: c.nombre,
      telefono: c.telefono,
      estado: c.tienda!.estado,
      saldo: c.saldo,
    }));
}

const SELECT_VENTA = `SELECT v.id, v.monto, v.moneda, v.pais, v.paga_en, v.ref_tasa, v.ref_monto, v.creado_en,
   v.comercio_id, v.restaurante_id, r.nombre
   FROM ventas_saldo_comercio v JOIN restaurantes r ON r.id = v.restaurante_id
  WHERE v.id = ? AND v.agente_id = ?`;

async function reciboVentaComercio(db: D1Database, agenteId: string, ventaId: string) {
  const f = await db.prepare(SELECT_VENTA).bind(ventaId, agenteId).first<{
    id: string;
    monto: number;
    moneda: string;
    pais: string;
    paga_en: string;
    ref_tasa: number | null;
    ref_monto: number | null;
    creado_en: string;
    comercio_id: string;
    restaurante_id: string;
    nombre: string;
  }>();
  if (!f) return null;
  return {
    tipo: 'venta' as const,
    ventaId: f.id,
    numero: numeroRecibo(f.id.split('-').slice(2).join('')),
    monto: Number(f.monto),
    moneda: f.moneda,
    pagaEn: f.paga_en,
    refTasa: f.ref_tasa == null ? null : Number(f.ref_tasa),
    refMonto: f.ref_monto == null ? null : Number(f.ref_monto),
    cuando: f.creado_en,
    // El recibo del panel nombra a quien recibió el saldo (aquí, el comercio).
    conductor: f.nombre,
    comercioId: f.comercio_id,
    saldoConductor: await saldoRestaurante(db, f.restaurante_id, f.pais, f.moneda),
    deuda: await saldoAgente(db, agenteId, 'deuda'),
  };
}

/** Vende saldo a un comercio de su equipo. `idem`: la misma llave nunca cobra dos veces. */
export async function venderSaldoComercio(
  db: D1Database,
  a: Agente,
  p: {
    usuarioId: string;
    monto: number;
    idem: string;
    ip?: string;
    medio?: 'efectivo' | 'pago_movil';
  },
) {
  exigirOperando(a);
  if (!Number.isSafeInteger(p.monto) || p.monto <= 0)
    throw new ErrorDatos('El monto no es válido.', 'monto', 400);
  const ciudad = await ciudadAgentes(db, a.zona_id);
  if (!ciudad.activo)
    throw new ErrorDatos(
      'La venta de saldo del Gerente de Zona todavía no está encendida en tu ciudad.',
      undefined,
      409,
    );
  const cfg = await leerConfigPais(db, ciudad.pais);
  const maximo = Math.min(Number(a.tope_venta), cfg.recargaMax);
  exigirMontoDeVenta(p.monto, ventaMinimaDe(ciudad, cfg), maximo);
  const id = `vc-${a.id.slice(0, 8)}-${p.idem}`;
  const ya = await reciboVentaComercio(db, a.id, id);
  if (ya) {
    // La misma llave solo vale para la misma venta (mismo comercio y mismo monto).
    if (ya.comercioId !== p.usuarioId || ya.monto !== p.monto)
      throw new ErrorDatos('Esa venta ya quedó hecha. Empieza una venta nueva.', undefined, 409);
    return sinComercio(ya);
  }
  const equipo = a.usuario_id ? await equipoDe(db, a.usuario_id) : null;
  const mano = await enMano(db, ciudad.pais, ciudad.pagaEn, p.monto);
  // C-SALDO-PREPAGO-GERENTE: donde su saldo para vender es prepago, la venta exige que le alcance y lo
  // baja en la MISMA tanda (y cancela la deuda que sube el disparador), igual que a un conductor.
  const { prepago } = await reglasSaldoDe(db, a.id);
  const venta = db
    .prepare(
      `INSERT OR IGNORE INTO ventas_saldo_comercio (id, agente_id, comercio_id, restaurante_id, zona_id, pais, moneda, monto, paga_en, ref_tasa, ref_fecha, ref_monto, medio)
       SELECT ?1, ?2, ?3, r.id, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?13
         FROM restaurantes r
        WHERE r.dueno_id = ?3 AND r.zona_id = ?4
          AND EXISTS (SELECT 1 FROM comercios_equipo ce WHERE ce.usuario_id = ?3 AND ce.equipo_id = ?15)
          AND EXISTS (SELECT 1 FROM usuarios u WHERE u.id = ?3 AND u.rol = 'restaurante' AND u.activo = 1)
          AND EXISTS (SELECT 1 FROM agentes g WHERE g.id = ?2 AND g.estado = 'activo' AND g.bloqueado_en IS NULL)
          AND (SELECT COALESCE(SUM(x.monto), 0) FROM ventas_saldo_agente x WHERE x.agente_id = ?2 AND x.creado_en > datetime('now', '-1 day')
                 AND NOT EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = x.id))
            + (SELECT COALESCE(SUM(y.monto), 0) FROM ventas_saldo_comercio y WHERE y.agente_id = ?2 AND y.creado_en > datetime('now', '-1 day'))
            + ?7 <= ?14
          AND (SELECT COALESCE(SUM(l.monto), 0) FROM agente_libro l WHERE l.agente_id = ?2 AND l.cuenta = 'deuda') + ?7 <= ?12
          AND (?16 = 0 OR (SELECT COALESCE(SUM(l.monto), 0) FROM agente_libro l WHERE l.agente_id = ?2 AND l.cuenta = 'fondo') >= ?7)`,
    )
    .bind(
      id,
      a.id,
      p.usuarioId,
      a.zona_id,
      ciudad.pais,
      ciudad.moneda,
      p.monto,
      ciudad.pagaEn,
      mano.tasa,
      mano.fecha,
      mano.refMonto,
      a.tope_deuda,
      p.medio === 'pago_movil' ? 'pago_movil' : 'efectivo',
      topeVentaDia(a),
      equipo?.id ?? '',
      prepago ? 1 : 0,
    );
  const [r] = await db.batch([
    venta,
    ...(prepago
      ? filasVentaPrepagada(db, { ventaId: id, agenteId: a.id, monto: p.monto, aComercio: true })
      : []),
  ]);
  if (!r?.meta.changes) {
    const repetido = await reciboVentaComercio(db, a.id, id);
    if (repetido) return sinComercio(repetido);
    await anotarAccion(db, a.id, 'venta_comercio_rechazada', p.usuarioId, String(p.monto), p.ip);
    if (a.bloqueado_en)
      throw new ErrorDatos(
        'Tu panel está bloqueado. Habla con Divoox para reactivarlo.',
        'bloqueado',
        403,
      );
    const fondo = prepago ? Math.max(0, await saldoAgente(db, a.id, 'fondo')) : 0;
    if (prepago && fondo < p.monto)
      throw new ErrorDatos(
        (a as { operador?: unknown }).operador
          ? `El saldo para vender de tu Gerente de Zona es de ${dolaresEnPalabras(fondo)} y esta venta es de ${dolaresEnPalabras(p.monto)}. Avísale para que Divoox se lo recargue.`
          : `Tu saldo para vender es de ${dolaresEnPalabras(fondo)} y esta venta es de ${dolaresEnPalabras(p.monto)}. Pídele a Divoox que te lo recargue.`,
        'saldo',
        409,
      );
    if ((await saldoAgente(db, a.id, 'deuda')) + p.monto > Number(a.tope_deuda))
      throw new ErrorDatos(
        'Llegaste al tope de saldo vendido sin entregar a Divoox. Entrega lo vendido para seguir.',
        'tope',
        409,
      );
    throw new ErrorDatos(
      'Ese comercio no es de tu equipo, no tiene su tienda en tu ciudad o pasaste tu tope del día.',
      'comercio',
      404,
    );
  }
  await anotarAccion(db, a.id, 'venta_comercio', p.usuarioId, String(p.monto), p.ip).catch(
    (e: unknown) => console.error('agente: registro de la venta a comercio', e),
  );
  return sinComercio((await reciboVentaComercio(db, a.id, id))!);
}

function sinComercio<T extends { comercioId: string }>(r: T): Omit<T, 'comercioId'> {
  const copia: Partial<T> = { ...r };
  delete copia.comercioId;
  return copia as Omit<T, 'comercioId'>;
}
