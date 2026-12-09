import {
  TEXTO_LIMITE_CREDITO,
  pagarDeudaAlGanar,
  poderParaComision,
  prepararComision,
} from '../creditoConductor';
import { cerrarSaldoDeViaje } from '../saldoCliente';
import { operacionDePedido } from '../pagoDividido';
import { calcularPedido, porcentajeDe } from '@tumbite/compartido';
import { anotarEvento } from '../manager';
import { cerrarRegalo } from '../regalosDivoox';
import { ErrorDatos } from '../validar';
import {
  anotarLibro,
  cerrarReservaCancelada,
  liberarReserva,
  reservaVigente,
  reservarComision,
  saldoLibro,
  sentenciaLibro,
  sentenciasCobrarReserva,
} from './libro';
import { leerConfigPais, paisDeZona, type ConfigPais } from './paises';
import { registrarPerdidaComida } from './pagoLocal';
import { cuentaVigente } from './cuentasCobro';
import { comisionConductor } from '../finanzas/conductor';
import { politicaCancelacionVigente } from '../finanzas/politicas';
import { comisionPorCancelacion } from '@tumbite/compartido';

export type MetodoPago = 'tarjeta' | 'efectivo' | 'transferencia_repartidor';

type FilaPedidoDirecto = {
  id: string;
  estado: string;
  zona_id: string;
  subtotal: number;
  envio: number;
  total: number;
  propina: number;
  ganancia: number;
  pago_restaurante: number;
  cliente_id: string;
  repartidor_id: string | null;
  metodo_pago: string;
  cobro_estado: string;
  monto_recibido: number | null;
  conciliacion_estado: string;
  entregado_en: string | null;
  descuento: number | null;
  /** C-COMIDA-PAGO-RESTAURANTE: lo que el cliente le paga directo al restaurante (null = no aplica). */
  comida_directa: number | null;
  /** C-PAGO-DIVIDIDO: lo que cubre el Saldo Divoox (Divoox se lo paga al repartidor al conciliar). */
  saldo_divoox?: number | null;
  /** C-PAGO-DIVIDIDO: con Pago Móvil, la parte por Pago Móvil (el resto en efectivo). */
  pago_movil_parte?: number | null;
};

/**
 * Lo que el conductor cobra en mano: el total sin propina, con pago directo sin la comida y sin lo que
 * cubre el Saldo Divoox del cliente (C-PAGO-DIVIDIDO).
 */
export const esperadoEnMano = (
  f: Pick<FilaPedidoDirecto, 'total' | 'propina' | 'comida_directa' | 'saldo_divoox'>,
) =>
  Math.max(
    0,
    Number(f.total) -
      Number(f.propina) -
      Number(f.comida_directa ?? 0) -
      Number(f.saldo_divoox ?? 0),
  );

async function filaDirecta(db: D1Database, pedidoId: string) {
  return db
    .prepare(
      `SELECT id, estado, zona_id, subtotal, envio, total, propina, ganancia, pago_restaurante, cliente_id, repartidor_id, metodo_pago, cobro_estado, monto_recibido, conciliacion_estado, entregado_en, descuento,
         COALESCE(saldo_divoox, 0) AS saldo_divoox, pago_movil_parte,
         (SELECT pc.monto FROM pagos_comida pc WHERE pc.pedido_id = pedidos.id) AS comida_directa
       FROM pedidos WHERE id = ?`,
    )
    .bind(pedidoId)
    .first<FilaPedidoDirecto>();
}

/** Lo que el cliente debe por pedidos que no pagó (unidad menor de esa moneda). */
export async function deudaCliente(
  db: D1Database,
  clienteId: string,
  pais: string,
  moneda: string,
) {
  return saldoLibro(db, clienteId, 'deuda_cliente', pais, moneda);
}

/**
 * Comisión que Divoox cobra en un pedido de cobro directo: la del país (porcentaje sobre la comida
 * más cargo fijo) o, sin cifra fijada, la ganancia que ya calculó el desglose.
 */
export function comisionDirecta(p: { subtotal: number; ganancia: number }, cfg: ConfigPais) {
  if (cfg.comisionPb == null) return Math.max(0, p.ganancia) + cfg.cargoFijo;
  return porcentajeDe(p.subtotal, cfg.comisionPb) + cfg.cargoFijo;
}

/**
 * C-FOOD-POLITICAS (29 oct 2026): la comisión de Food en cobro directo pasa por la capa común de
 * políticas (la misma de Moto y Flex). Si el mercado tiene una política de conductor en prepago con
 * la revisión legal aprobada, manda ella; si no, se cobra exactamente lo de antes (la del país).
 */
export async function comisionFood(
  db: D1Database,
  p: { subtotal: number; ganancia: number },
  pais: string,
  moneda: string,
  cfg: ConfigPais,
) {
  const pol = await comisionConductor(db, { servicio: 'food', pais, moneda, valor: p.subtotal });
  return pol ? pol.monto : comisionDirecta(p, cfg);
}

/**
 * C-COMIDA-VE-QUIEN-PAGA (23 nov 2026): la comisión que se le aparta al conductor en un pedido de
 * comida en mano. Con pago directo al restaurante (el pedido tiene su fila en `pagos_comida`) es un
 * porcentaje del ENVÍO, el de la configuración del país (`comidaComisionEnvioPb`, de fábrica 0): ni la
 * política de conductor ni la ganancia del desglose ni `comisionPb`, porque en ese modelo la comisión
 * de Divoox la paga el restaurante de su saldo. Sin pago directo, la de siempre (`comisionFood`).
 */
export async function comisionConductorComida(
  db: D1Database,
  f: Pick<FilaPedidoDirecto, 'subtotal' | 'ganancia' | 'envio' | 'comida_directa'>,
  pais: string,
  moneda: string,
  cfg: ConfigPais,
) {
  if (f.comida_directa != null)
    return porcentajeDe(Math.max(0, Number(f.envio)), cfg.comidaComisionEnvioPb ?? 0);
  return comisionFood(db, f, pais, moneda, cfg);
}

/** Un pedido típico para «te alcanza para unos N pedidos»: 10 de comida (unidad mayor), 3 km. */
const PEDIDO_TIPICO_UNIDADES = 10;
const KM_PEDIDO_TIPICO = 3;

/**
 * C-COMIDA-VE-CIRCUITO (13 nov 2026): la comisión de un pedido típico en cobro directo, con las
 * tarifas y la comisión vigentes del país (la misma cuenta que `comisionFood`). 0 si el país no
 * tiene tarifas (o es EE. UU., que cobra con tarjeta). Aproximado: así se dice en la app.
 */
export async function comisionTipicaComida(
  db: D1Database,
  pais: string,
  moneda: string,
): Promise<number> {
  if (pais === 'US') return 0;
  const cfg = await leerConfigPais(db, pais);
  if (!cfg.tarifas || cfg.moneda !== moneda) return 0;
  const subtotal = PEDIDO_TIPICO_UNIDADES * 10 ** cfg.decimales;
  const d = calcularPedido({
    lineas: [{ precioCentavos: subtotal, cantidad: 1 }],
    plan: 'inicial',
    propina: 0,
    distanciaKm: KM_PEDIDO_TIPICO,
    config: cfg.tarifas,
  });
  // C-COMIDA-VE-QUIEN-PAGA: con pago directo al restaurante, la misma cuenta que al tomar el pedido.
  if (cfg.comidaPagoRestaurante) return porcentajeDe(d.envio, cfg.comidaComisionEnvioPb ?? 0);
  return comisionFood(db, { subtotal, ganancia: d.gananciaPlataforma }, pais, moneda, cfg);
}

/**
 * Convierte un pedido recién creado (pago_pendiente) en un pedido de cobro directo: el cliente paga
 * al repartidor al recibir. Exige el interruptor del país y que el cliente no tenga deuda.
 * El pedido pasa a «pagado» (= confirmado para el restaurante) sin tocar Stripe.
 */
export async function abrirPedidoDirecto(
  db: D1Database,
  p: {
    pedidoId: string;
    zonaId: string;
    clienteId: string;
    metodo: Exclude<MetodoPago, 'tarjeta'>;
    /** C-CIUDAD-JUEGO: restaurante robot del juego en pruebas o local (lo decide efectivoDeJuego). */
    efectivoDeJuego?: boolean;
  },
) {
  const { pais, moneda } = await paisDeZona(db, p.zonaId);
  const cfg = await leerConfigPais(db, pais);
  if (p.metodo === 'efectivo' && !cfg.efectivoActivo && !p.efectivoDeJuego)
    throw new ErrorDatos('Este país todavía no acepta pago en efectivo.', 'metodoPago', 409);
  if (p.metodo === 'transferencia_repartidor' && !cfg.transferenciaRepartidorActiva)
    throw new ErrorDatos(
      'Este país todavía no acepta transferencia al repartidor.',
      'metodoPago',
      409,
    );
  const deuda = await deudaCliente(db, p.clienteId, pais, moneda);
  if (deuda > cfg.umbralDeudaCliente)
    throw new ErrorDatos(
      'Tienes un saldo pendiente con Divoox. Escríbenos a soporte para resolverlo antes de pedir.',
      undefined,
      409,
    );
  const r = await db
    .prepare(
      `UPDATE pedidos SET metodo_pago = ?, cobro_estado = 'pendiente', conciliacion_estado = 'pendiente', estado = 'pagado', pagado_en = datetime('now')
        WHERE id = ? AND estado = 'pago_pendiente'`,
    )
    .bind(p.metodo, p.pedidoId)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Este pedido ya cambió de estado.', undefined, 409);
  await anotarEvento(db, p.pedidoId, 'cobro_directo', p.metodo);
  return { pais, moneda };
}

/** ¿Este pedido se cobra en mano (efectivo o transferencia al repartidor)? */
export const esDirecto = (metodo: string | null | undefined) =>
  metodo === 'efectivo' || metodo === 'transferencia_repartidor';

/**
 * Antes de ofrecer o aceptar un pedido directo: el repartidor necesita saldo prepago para la
 * comisión y no haber pasado el tope de efectivo sin conciliar del país.
 */
export async function puedeTomarDirecto(
  db: D1Database,
  pedidoId: string,
  repartidorId: string,
): Promise<
  | { ok: true; comision: number; pais: string; moneda: string }
  | { ok: false; motivo: 'saldo' | 'tope' | 'cuenta' }
> {
  const f = await filaDirecta(db, pedidoId);
  if (!f || !esDirecto(f.metodo_pago)) return { ok: true, comision: 0, pais: 'US', moneda: 'USD' };
  const { pais, moneda } = await paisDeZona(db, f.zona_id);
  const cfg = await leerConfigPais(db, pais);
  const comision = await comisionConductorComida(db, f, pais, moneda, cfg);
  // C-CREDITO-CONDUCTOR: alcanza con su saldo, sus ganancias y el crédito de su ciudad.
  const poder = (await poderParaComision(db, [repartidorId], pais, moneda)).get(repartidorId) ?? 0;
  if (comision > 0 && poder < comision) return { ok: false, motivo: 'saldo' };
  // C-COMIDA-VE-CIRCUITO: fuera de EE. UU. un pedido por pago móvil (transferencia al repartidor)
  // solo va a quien tiene una cuenta para recibirlo en ese país y esa moneda, como en los viajes.
  if (
    f.metodo_pago === 'transferencia_repartidor' &&
    pais !== 'US' &&
    !(await cuentaVigente(db, repartidorId, pais, moneda))
  )
    return { ok: false, motivo: 'cuenta' };
  if (cfg.topeEfectivoDiario != null) {
    const enMano = await db
      .prepare(
        `SELECT COALESCE(SUM(monto_recibido), 0) AS m FROM pedidos WHERE repartidor_id = ? AND metodo_pago = 'efectivo'
           AND cobro_estado IN ('confirmado','parcial') AND conciliacion_estado <> 'conciliado' AND cobro_confirmado_en > datetime('now', '-1 day')`,
      )
      .bind(repartidorId)
      .first<{ m: number }>();
    if (Number(enMano?.m ?? 0) >= cfg.topeEfectivoDiario) return { ok: false, motivo: 'tope' };
  }
  return { ok: true, comision, pais, moneda };
}

/** Al aceptar: aparta la comisión. Lanza 409 si no alcanza (y el llamador suelta el pedido). */
export async function reservarAlAceptar(db: D1Database, pedidoId: string, repartidorId: string) {
  const p = await puedeTomarDirecto(db, pedidoId, repartidorId);
  if (!p.ok)
    throw new ErrorDatos(
      p.motivo === 'saldo'
        ? 'Te falta saldo para la comisión de este pedido. Recarga y vuelve a intentar.'
        : p.motivo === 'cuenta'
          ? 'Este pedido se paga por pago móvil y no tienes una cuenta para recibirlo. Agrégala en Ganancias.'
          : 'Llegaste al tope de efectivo del día. Concilia o recarga para seguir con pedidos en efectivo.',
      undefined,
      409,
    );
  if (p.comision <= 0) return null;
  // C-CREDITO-CONDUCTOR: primero el saldo, después sus ganancias (solas) y después el crédito.
  const credito = await prepararComision(db, {
    conductorId: repartidorId,
    pais: p.pais,
    moneda: p.moneda,
    monto: p.comision,
  });
  const ok = await reservarComision(db, {
    pedidoId,
    repartidorId,
    pais: p.pais,
    moneda: p.moneda,
    monto: p.comision,
    credito,
  });
  if (!ok)
    throw new ErrorDatos(
      credito > 0
        ? TEXTO_LIMITE_CREDITO.pedido
        : 'Te falta saldo para la comisión de este pedido. Recarga y vuelve a intentar.',
      undefined,
      409,
    );
  // C-SALDO-BAJO: lo apartado, para mirar si le queda poco saldo.
  return { pais: p.pais, moneda: p.moneda, monto: p.comision };
}

/**
 * C-RESERVA-AJUSTE (19 oct 2026): al quitar un plato agotado de un pedido en mano, la comisión
 * baja con la comida. Lo apartado de más vuelve al saldo prepago del repartidor, una sola vez
 * (referencia única). Antes se cobraba la comisión del pedido original.
 */
export async function ajustarReservaDirecta(db: D1Database, pedidoId: string) {
  const f = await filaDirecta(db, pedidoId);
  if (!f || !esDirecto(f.metodo_pago) || !f.repartidor_id) return 0;
  const { pais, moneda } = await paisDeZona(db, f.zona_id);
  const nueva = await comisionConductorComida(db, f, pais, moneda, await leerConfigPais(db, pais));
  const vigente = await reservaVigente(db, pedidoId, f.repartidor_id);
  const sobra = vigente.monto - nueva;
  if (sobra <= 0) return 0;
  const ref = `reserva-ajuste:${pedidoId}:${f.repartidor_id}`;
  await db.batch([
    sentenciaLibro(db, {
      cuentaId: f.repartidor_id,
      bolsillo: 'reservado',
      pais,
      moneda,
      monto: -sobra,
      concepto: 'reserva_ajustada_plato_quitado',
      pedidoId,
      referencia: `${ref}:reservado`,
    }),
    sentenciaLibro(db, {
      cuentaId: f.repartidor_id,
      bolsillo: 'prepago',
      pais,
      moneda,
      monto: sobra,
      concepto: 'reserva_ajustada_plato_quitado',
      pedidoId,
      referencia: `${ref}:prepago`,
    }),
  ]);
  return sobra;
}

/** El repartidor confirma lo que recibió del cliente (efectivo o transferencia que vio en su banco). */
export async function confirmarCobro(
  db: D1Database,
  p: { pedidoId: string; repartidorId: string; montoRecibido: number; nota: string },
) {
  const f = await filaDirecta(db, p.pedidoId);
  if (!f || f.repartidor_id !== p.repartidorId || !esDirecto(f.metodo_pago))
    throw new ErrorDatos('Ese pedido no se cobra en mano.', undefined, 409);
  if (f.cobro_estado !== 'pendiente')
    throw new ErrorDatos('Ya confirmaste el cobro de este pedido.', undefined, 409);
  if (!['en_camino', 'entregado'].includes(f.estado))
    throw new ErrorDatos('Confirma el cobro cuando estés con el cliente.', undefined, 409);
  if (!Number.isSafeInteger(p.montoRecibido) || p.montoRecibido < 0)
    throw new ErrorDatos('El monto no es válido.', 'montoRecibido', 400);
  // La propina en efectivo es del repartidor y no entra aquí: se compara contra el total sin propina
  // (y, con pago directo al restaurante, sin la comida: C-COMIDA-PAGO-RESTAURANTE).
  const esperado = esperadoEnMano(f);
  const estado =
    p.montoRecibido >= esperado ? 'confirmado' : p.montoRecibido > 0 ? 'parcial' : 'no_pagado';
  const r = await db
    .prepare(
      "UPDATE pedidos SET cobro_estado = ?, monto_recibido = ?, cobro_confirmado_en = datetime('now'), cobro_nota = ?, cobro_confirmado_por = 'repartidor' WHERE id = ? AND cobro_estado = 'pendiente'",
    )
    .bind(estado, p.montoRecibido, p.nota.slice(0, 300), p.pedidoId)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('Ya confirmaste el cobro de este pedido.', undefined, 409);
  // Confirmación MANUAL del repartidor: no es una verificación bancaria. Queda quién, cuánto y cuándo.
  await anotarEvento(
    db,
    p.pedidoId,
    'cobro_confirmado',
    `${estado} · ${p.montoRecibido} · ${f.metodo_pago} · confirmación manual del repartidor ${p.repartidorId}`,
  );
  const { pais, moneda } = await paisDeZona(db, f.zona_id);
  // Informativo: ese dinero fue del cliente al repartidor, nunca pasó por Divoox.
  await anotarLibro(db, {
    cuentaId: p.repartidorId,
    bolsillo: 'directo',
    pais,
    moneda,
    monto: p.montoRecibido,
    concepto: `cobro_${f.metodo_pago}`,
    pedidoId: p.pedidoId,
    referencia: `directo:${p.pedidoId}`,
    autorId: p.repartidorId,
  });
  await conciliarPedidoDirecto(db, p.pedidoId);
  return estado;
}

/**
 * El cliente no pagó: el pedido no se entrega, se cancela, la comisión reservada vuelve al prepago
 * y el cliente queda con deuda (no puede pedir hasta resolverla). Quién absorbe la comida es
 * decisión de Richard: aquí queda registrado, no decidido.
 */
export async function clienteNoPago(
  db: D1Database,
  p: { pedidoId: string; repartidorId: string; motivo: string },
) {
  const f = await filaDirecta(db, p.pedidoId);
  if (!f || f.repartidor_id !== p.repartidorId || !esDirecto(f.metodo_pago))
    throw new ErrorDatos('Ese pedido no se cobra en mano.', undefined, 409);
  if (f.estado !== 'en_camino')
    throw new ErrorDatos('Confirma el cobro cuando estés con el cliente.', undefined, 409);
  if (f.cobro_estado !== 'pendiente')
    throw new ErrorDatos('Ya confirmaste el cobro de este pedido.', undefined, 409);
  const { pais, moneda } = await paisDeZona(db, f.zona_id);
  const r = await db
    .prepare(
      // Solo si el cobro sigue pendiente: un pedido ya cobrado no se puede dar por «no pagado».
      "UPDATE pedidos SET estado = 'cancelado', cancelado_en = datetime('now'), cobro_estado = 'no_pagado', monto_recibido = 0, cobro_confirmado_en = datetime('now'), cobro_nota = ?, conciliacion_estado = 'con_diferencia' WHERE id = ? AND estado = 'en_camino' AND cobro_estado = 'pendiente'",
    )
    .bind(p.motivo.slice(0, 300), p.pedidoId)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Este pedido ya cambió de estado.', undefined, 409);
  await liberarReserva(db, p.pedidoId, p.repartidorId, 'cliente_no_pago');
  // La comida que el repartidor ya pagó en el local queda como pérdida pendiente de decisión.
  await registrarPerdidaComida(db, p.pedidoId, 'cliente_no_pago');
  await anotarLibro(db, {
    cuentaId: f.cliente_id,
    bolsillo: 'deuda_cliente',
    pais,
    moneda,
    monto: esperadoEnMano(f),
    concepto: 'cliente_no_pago',
    pedidoId: p.pedidoId,
    referencia: `deuda:${p.pedidoId}`,
    autorId: p.repartidorId,
  });
  await anotarEvento(db, p.pedidoId, 'cliente_no_pago', p.motivo);
}

/**
 * Conciliación de un pedido directo: corre cuando la entrega Y el cobro están cerrados. Cobra la
 * comisión reservada, anota la diferencia como deuda del cliente si pagó de menos, y deja el pago
 * al restaurante como hecho en el local por el repartidor (modelo aprobado). Idempotente.
 */
export async function conciliarPedidoDirecto(db: D1Database, pedidoId: string) {
  const f = await filaDirecta(db, pedidoId);
  if (!f || !esDirecto(f.metodo_pago) || f.conciliacion_estado !== 'pendiente') return null;
  if (
    f.estado !== 'entregado' ||
    !['confirmado', 'parcial', 'no_pagado'].includes(f.cobro_estado) ||
    !f.repartidor_id
  )
    return null;
  const { pais, moneda } = await paisDeZona(db, f.zona_id);
  const esperado = esperadoEnMano(f);
  const recibido = Number(f.monto_recibido ?? 0);
  const diferencia = esperado - recibido;
  // Lo que el repartidor dice que pagó en el local, y cuánto decía el ticket (C-COBRO-DIRECTO-LOCAL).
  const local = await db
    .prepare(
      'SELECT monto_pagado, diferencia_pago, diferencia_ticket FROM pagos_local WHERE pedido_id = ?',
    )
    .bind(pedidoId)
    .first<{ monto_pagado: number; diferencia_pago: number; diferencia_ticket: number }>();
  const conDiferenciaLocal =
    !!local && (Number(local.diferencia_pago) !== 0 || Number(local.diferencia_ticket) !== 0);
  // Si el cliente entregó también la propina, eso es del repartidor y no es un excedente.
  const excedente = Math.max(0, recibido - esperado - Number(f.propina));
  const estado =
    diferencia > 0 || excedente > 0 || conDiferenciaLocal ? 'con_diferencia' : 'conciliado';
  // C-CONCILIACION-ATOMICA: la comisión, la deuda, el excedente, el registro del pago en el local y
  // el cambio de estado van en UN lote. Antes se marcaba el estado primero: si el proceso se cortaba
  // después, el pedido quedaba «conciliado» sin la comisión cobrada y nadie lo retomaba.
  const { sentencias: comision } = await sentenciasCobrarReserva(db, pedidoId, f.repartidor_id);
  const resultados = await db.batch([
    ...comision,
    ...(diferencia > 0
      ? [
          sentenciaLibro(db, {
            cuentaId: f.cliente_id,
            bolsillo: 'deuda_cliente',
            pais,
            moneda,
            monto: diferencia,
            concepto: 'pago_incompleto',
            pedidoId,
            referencia: `deuda:${pedidoId}`,
          }),
        ]
      : []),
    // El cliente pagó de MÁS (por ejemplo, una transferencia repetida): el repartidor le debe la
    // diferencia. Queda escrito; Divoox no la devuelve porque ese dinero nunca pasó por Divoox.
    ...(excedente > 0
      ? [
          sentenciaLibro(db, {
            cuentaId: f.repartidor_id,
            bolsillo: 'directo',
            pais,
            moneda,
            monto: -excedente,
            concepto: 'excedente_cliente_por_devolver',
            pedidoId,
            referencia: `excedente:${pedidoId}`,
          }),
        ]
      : []),
    // Informativo: el restaurante recibió su parte en el local, de manos del repartidor; o, con pago
    // directo (C-COMIDA-PAGO-RESTAURANTE), del cliente por pago móvil. Divoox nunca tuvo ese dinero.
    sentenciaLibro(
      db,
      f.comida_directa != null
        ? {
            cuentaId: `restaurante-de:${pedidoId}`,
            bolsillo: 'directo',
            pais,
            moneda,
            monto: Number(f.comida_directa),
            concepto: 'pagado_directo_por_cliente',
            pedidoId,
            referencia: `local:${pedidoId}`,
          }
        : {
            cuentaId: `restaurante-de:${pedidoId}`,
            bolsillo: 'directo',
            pais,
            moneda,
            monto: local ? Number(local.monto_pagado) : f.pago_restaurante,
            concepto: 'pagado_en_local_por_repartidor',
            pedidoId,
            referencia: `local:${pedidoId}`,
          },
    ),
    db
      .prepare(
        "UPDATE pedidos SET conciliacion_estado = ? WHERE id = ? AND conciliacion_estado = 'pendiente'",
      )
      .bind(estado, pedidoId),
  ]);
  if (!resultados.at(-1)?.meta.changes) return null;
  await anotarEvento(db, pedidoId, 'conciliado', `${estado} · recibido ${recibido} de ${esperado}`);
  // C-CUPON-DIVOOX: lo que pagó Divoox con el regalo (el cliente pagó en mano solo el resto) se le
  // acredita al repartidor en su saldo prepago, una vez. Si se corta aquí, el reloj lo retoma.
  await cerrarRegalo(db, {
    operacionId: pedidoId,
    conductorId: f.repartidor_id,
    maximo: Number(f.descuento ?? 0),
    pedidoId,
  });
  // C-PAGO-DIVIDIDO: lo que el cliente pagó con su Saldo Divoox se le paga al repartidor, una vez
  // (mismo camino de los viajes: a sus ganancias, con su contrapartida en el libro de Divoox).
  if (Number(f.saldo_divoox ?? 0) > 0 && f.repartidor_id)
    await cerrarSaldoDeViaje(db, {
      operacionId: operacionDePedido(pedidoId),
      conductorId: f.repartidor_id,
      maximo: Number(f.saldo_divoox),
      alTerminar: true,
    });
  // C-CREDITO-CONDUCTOR: si debe a Divoox, lo que ganó en la app paga primero la deuda.
  if (f.repartidor_id) await pagarDeudaAlGanar(db, f.repartidor_id);
  return estado;
}

/**
 * C-CANCELACION-POLITICA: al cancelar un pedido de comida, cada reserva de comisión se cierra según
 * la política de cancelaciones del mercado (antes o después de recoger). Sin política, todo vuelve
 * al prepago del repartidor, como siempre.
 */
export async function cerrarReservasPorCancelacion(db: D1Database, pedidoId: string) {
  const f = await db
    .prepare('SELECT zona_id, recogido_en FROM pedidos WHERE id = ?')
    .bind(pedidoId)
    .first<{ zona_id: string; recogido_en: string | null }>();
  const { results } = await db
    .prepare("SELECT DISTINCT cuenta_id FROM libro WHERE pedido_id = ? AND bolsillo = 'reservado'")
    .bind(pedidoId)
    .all<{ cuenta_id: string }>();
  if (!f || !results.length) return 0;
  const { pais, moneda } = await paisDeZona(db, f.zona_id);
  const regla = await politicaCancelacionVigente(db, { servicio: 'food', pais, moneda });
  let cobrado = 0;
  for (const r of results) {
    const vigente = await reservaVigente(db, pedidoId, r.cuenta_id);
    const quedarse = comisionPorCancelacion(regla, {
      apartado: vigente.monto,
      recogido: Boolean(f.recogido_en),
    });
    cobrado += (await cerrarReservaCancelada(db, pedidoId, r.cuenta_id, quedarse)).cobrado;
  }
  return cobrado;
}
