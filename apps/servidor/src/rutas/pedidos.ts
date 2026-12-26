import { comisionDelComercio, momentoDelPedido } from '../comisionComercio';
import { exigirOperacionEnSuEstado } from '../celdas';
import { avisarPasoComida } from '../avisosComida';
import { frenarSinCelularConfirmado } from '../telefonoVuelta';
import { recobroDesdeAviso } from '../autorizacionVencida';
import { direccionDelPedido } from './fotoPuerta';
import { apartarSaldo, avisoTarjetaRegalo, saldoRegalo } from '../tarjetasRegalo';
import { avisoPlus, leerPlus, tienePlus } from '../plus';
import { anotarPedidoDeAnuncio } from '../anuncios';
import { anotarPromocion, promocionDelPedido, promocionesVigentes } from '../promociones';
import { exigirTopePiloto } from './piloto';
import { correosEquipo } from '../avisosEquipo';
import { ajustarReservaDirecta } from '../internacional/cobroDirecto';
import { validarCupon } from './cupones';
import { apartarCuponComida, cubrirConCuponComida, cuponComidaEscrito } from '../cuponesComida';
import {
  type DescuentosRecalculados,
  guardarDescuentos,
  recalcularConDescuentos,
} from '../descuentosPedido';
import {
  modoAguaDe,
  recargaDe,
  sentenciaCrearRecarga,
  validarRecarga,
  vistaRecarga,
} from '../agua';
import { abrirPedidoDirecto } from '../internacional/cobroDirecto';
import {
  abrirPagoComida,
  anularPagoComida,
  comidaAlRestaurante,
  exigirCuentaRestaurante,
  exigirSaldoRestaurante,
  usaPagoRestaurante,
  vistaDePedido,
} from '../internacional/pagoComida';
import { efectivoDeJuego } from '../ciudadJuego';
import { acreditarRecargaStripe } from '../internacional/recargas';
import {
  TEXTOS_FINANZAS,
  acreditarRecargaEmpresa,
  avisarFinanzas,
  disputaDeRecarga,
  recargaCancelada,
  recargaRechazada,
  reembolsoDeRecarga,
} from '../finanzas/billetera';
import { registrarDisputa } from '../disputas';
import { avisoDeTransferencia } from '../retiros';
import { Hono } from 'hono';
import { z } from 'zod';
import { zCelular, zNombre } from '@tumbite/compartido';
import {
  type OpcionElegida,
  type Plan,
  type Turno,
  abiertoPorHorario,
  calcularPedido,
  calcularConPromocion,
  mejorPromocion,
  descuentoPlus,
  saldoAplicable,
  distanciaKm,
  conSenal,
  NOTA_PLATO_MAX,
  gruposActivos,
  categoriaEnHorario,
  conNotaPlato,
  margenPesables,
  type LineaPesable,
  huellaPedido,
  direccionConReferencia,
} from '@tumbite/compartido';
import { liquidarDesdeAviso } from '../liquidaciones';
import { minutosPausa } from '../pausa';
import {
  MENSAJE_SIN_REPARTIDOR,
  exigeRepartidorAlPedir,
  hayRepartidorDisponible,
  zonaExigeRepartidor,
} from '../disponibilidadEntrega';
import { MENSAJE_SOLO_REVISION, esComercioDeRevision } from '../revisionAislada';
import { conHorarios, gruposDe, ventanasDe } from './catalogo';
import type { Env } from '../env';
import { nuevoId, nuevoToken, sha256 } from '../cripto';
import { enviarSms, telefonoE164 } from '../sms';
import {
  SUSTITUCIONES,
  type Sustitucion,
  aSqlUtc,
  validarProgramado,
  formatearDolares,
  formatearMonto,
  partesConMonto,
  partesEnMano,
} from '@tumbite/compartido';
import { type Variables, base, exigir } from '../sesion';
import { ErrorStripe, crearStripe, firmaValida } from '../stripe';
import {
  exigirDireccionPermitida,
  paisBloqueadoDelPago,
  revertirPagoBloqueado,
} from '../geobloqueo';
import { guardarError } from '../errores';
import { autorizacionViaje } from '../viajesCobro';
import { cambiarEstadoViaje, repartirOperaciones } from '../operaciones';
import { ErrorDatos, leerCuerpo } from '../validar';
import { leerConfigDinero } from './dinero';
import { tarifasDeZona, tarifasDelPedido, topesDeZona } from '../internacional/tarifas';
import { paisDeZona } from '../internacional/paises';
import { aparatoDe } from './regalosDivoox';
import { guardarDividido, planDividido } from '../pagoDividido';
import { liberarSaldoViaje } from '../saldoCliente';
import { apartarRegalo, esCodigoRegalo, regaloDeCodigo } from '../regalosDivoox';
import { enManoDePedido, referenciaDePedido, tasaParaFijar } from './tasasReferencia';
import { regalosDisponibles } from './regalos';
import { ZONA_INICIAL } from './zonas';
import { exigirCobertura } from '../territorio';
import { anotar } from '../historial';
import { anotarEvento, cancelarConReembolso } from '../manager';
import { avisoPedidoAlRestaurante, reciboDePedido } from '../avisos';
import { AVISOS, notificar } from '../notificaciones';
import { enviarCorreo } from '../correo';
import { cortoRegalo } from '../smsVenezuelaTextos';
import { alcoholAhora, lineasDeTienda } from './tiendas';
import { aceptarSiEsAutomatico } from './operacion';
import { frenarDivooxVieja } from '../appVieja';

export const pedidos = new Hono<{ Bindings: Env; Variables: Variables }>();

export const esquemaNuevoPedido = z.object({
  restauranteId: z.string().min(1),
  lineas: z
    .array(
      z.object({
        platoId: z.string().min(1),
        cantidad: z.number().int().min(1).max(99),
        // Opciones elegidas (ids): el servidor valida mínimos, máximos y precios.
        opciones: z.array(z.string().min(1)).max(40).default([]),
        // C-TIENDAS-COMPRA: en una tienda, qué hacer si falta este producto (como Instacart y DoorDash).
        sustitucion: z.enum(SUSTITUCIONES).optional(),
        // ETP-4: el producto de la misma tienda que eligió como reemplazo («especifico»).
        reemplazoId: z.string().min(1).max(64).optional(),
        // C-NOTA-PLATO: «sin cebolla», «bien cocido» (instrucciones especiales de Uber Eats y DoorDash).
        nota: z.string().max(NOTA_PLATO_MAX).optional(),
      }),
    )
    .min(1, { error: 'Tu carrito está vacío.' })
    .max(50),
  /** Lo que la app le mostró al cliente: si no coincide con el cálculo del servidor, no se cobra (F6). */
  totalEsperado: z.number().int().min(0).optional(),
  // El tope real es el del país (C-TOPES-PAIS; EE. UU.: 500 dólares).
  propinaCentavos: z.number().int().min(0).max(100_000_000),
  direccion: z.string().trim().max(200).default(''),
  // C-DIRECCION-APTO: apartamento, piso o edificio (se suma a la dirección que ve el repartidor).
  apto: z.string().trim().max(60).default(''),
  // C-PUNTO-EXACTO: punto de referencia («frente a la panadería»); lo ven el repartidor y el local.
  referencia: z.string().trim().max(160).default(''),
  notas: z.string().trim().max(300).default(''),
  // C-ALERGIAS: lo que el cliente no puede comer; el restaurante lo ve resaltado y en el ticket.
  alergias: z.string().trim().max(200).default(''),
  // C-REGALAR-PEDIDO: para otra persona; recibe el seguimiento por SMS. Se paga con el cobro normal.
  paraOtro: z
    .object({
      // C-CASILLA-CON-SU-TIPO: quien recibe es una persona: letras, sin @ ni números.
      nombre: zNombre(),
      telefono: zCelular()
        .trim()
        .regex(/^\+?[0-9 ()-]{7,20}$/, { error: 'Escribe el celular de quien recibe.' }),
      mensaje: z.string().trim().max(200).default(''),
    })
    .nullable()
    .default(null),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
  regalo: z.enum(['cumpleanos', 'sellos', 'vuelve']).nullable().default(null),
  // Cómo quiere recibir: en la puerta (foto obligatoria) o en mano (foto opcional).
  entrega: z.enum(['puerta', 'mano', 'recoger']).default('puerta'),
  // Si es en mano: PIN de 4 dígitos que da quien recibe (se apaga si va a recibir otra persona).
  pin: z.boolean().default(true),
  /** Cupón escrito en el carrito: el servidor lo valida otra vez y guarda su uso. */
  cupon: z.string().trim().max(30).optional(),
  /** Fase 2: cobro directo (el cliente paga al repartidor al recibir). Solo con el interruptor del país. */
  metodoPago: z.enum(['tarjeta', 'efectivo', 'transferencia_repartidor']).default('tarjeta'),
  /** C-PEDIDO-PROGRAMADO: inicio de la franja elegida (ISO, UTC). Sin él, lo antes posible. */
  programadoPara: z.iso.datetime().optional(),
  /** C-ANUNCIOS: el pedido llegó desde el anuncio de este restaurante (se cobra al entregar). */
  anuncioId: z.string().min(1).max(64).optional(),
  /** C-TARJETAS-REGALO: usar el saldo de regalo del cliente en este pedido. */
  usarSaldoRegalo: z.boolean().default(false),
  /**
   * C-PAGO-DIVIDIDO (30 nov 2026): pagando en mano, usar el Saldo Divoox primero (hasta lo que cobra
   * el repartidor) y, con transferencia, cuánto del resto va por Pago Móvil (lo demás en efectivo).
   */
  usarSaldoDivoox: z.boolean().default(false),
  pagoMovilParte: z.number().int().positive().max(100_000_000).optional(),
});

export type FilaPedido = Record<string, unknown>;

/** Para sumar a un SELECT con el pedido como «p»: si hay foto de recogida y de entrega. */
export const CON_EVIDENCIAS = `(SELECT creada_en FROM evidencias e WHERE e.pedido_id = p.id AND e.tipo = 'recogida') AS ev_recogida,
  (SELECT confirmada_en FROM evidencias e WHERE e.pedido_id = p.id AND e.tipo = 'recogida') AS ev_recogida_ok,
  (SELECT creada_en FROM evidencias e WHERE e.pedido_id = p.id AND e.tipo = 'entrega' AND e.clave <> '' AND e.confirmada_en IS NOT NULL) AS ev_entrega,
  (SELECT creada_en FROM evidencias e WHERE e.pedido_id = p.id AND e.tipo = 'entrega' AND e.clave <> '') AS ev_entrega_foto,
  (SELECT modo FROM evidencias e WHERE e.pedido_id = p.id AND e.tipo = 'entrega') AS ev_entrega_modo,
  (SELECT nota FROM evidencias e WHERE e.pedido_id = p.id AND e.tipo = 'entrega') AS ev_entrega_nota,
  (SELECT modo FROM preferencias_entrega pe WHERE pe.pedido_id = p.id) AS entrega,
  (SELECT 1 FROM recogidas rc WHERE rc.pedido_id = p.id) AS recogida,
  (SELECT centavos FROM propinas_extra px WHERE px.pedido_id = p.id) AS propina_extra,
  (SELECT grupo_id FROM grupos_pedido gp WHERE gp.pedido_id = p.id) AS grupo_id,
  (SELECT 1 FROM pines_entrega pe WHERE pe.pedido_id = p.id) AS pin_requerido,
  (SELECT capturado_en FROM cobros co WHERE co.pedido_id = p.id) AS cobro_capturado_en`;

/** Para sumar a un SELECT con el pedido como «p»: el plato agotado pendiente de decisión. */
export const CON_AJUSTE = `(SELECT plato_id FROM ajustes_pedido a WHERE a.pedido_id = p.id) AS aj_plato,
  (SELECT nombre_es FROM ajustes_pedido a WHERE a.pedido_id = p.id) AS aj_es,
  (SELECT nombre_en FROM ajustes_pedido a WHERE a.pedido_id = p.id) AS aj_en,
  (SELECT estado FROM ajustes_pedido a WHERE a.pedido_id = p.id) AS aj_estado,
  (SELECT devolucion FROM ajustes_pedido a WHERE a.pedido_id = p.id) AS aj_devolucion,
  (SELECT creado_en FROM ajustes_pedido a WHERE a.pedido_id = p.id) AS aj_en_fecha,
  (SELECT propuestas_json FROM ajustes_pedido a WHERE a.pedido_id = p.id) AS aj_propuestas,
  (SELECT reemplazo_id FROM ajustes_pedido a WHERE a.pedido_id = p.id) AS aj_reemplazo`;

/** C-TIENDAS-REEMPLAZOS: un reemplazo propuesto, con el precio que pagaría (nunca más que el original). */
export type Propuesta = {
  platoId: string;
  nombreEs: string;
  nombreEn: string;
  precioCentavos: number;
  /** La foto del producto propuesto, para que el cliente vea qué le llega (como Instacart). */
  imagen?: string | null;
};
export function propuestasDe(f: FilaPedido): Propuesta[] {
  try {
    return JSON.parse(String(f.aj_propuestas ?? '[]')) as Propuesta[];
  } catch {
    return [];
  }
}

type Linea = {
  platoId: string;
  nombreEs: string;
  nombreEn: string;
  precioCentavos: number;
  cantidad: number;
};

/**
 * Recalcula un pedido ya creado con sus líneas nuevas: las tarifas, la promoción, el cupón, Plus y
 * el saldo de regalo con que se cobró, sin pasar nunca de `totalMaximo` (lo que sobra lo absorbe
 * Divoox, C-DESCUENTOS-RECALCULO). Lo usan «falta un producto» y el peso real (C-TIENDAS-PESO-REAL).
 */
export async function recalcularLineas(
  db: D1Database,
  f: FilaPedido,
  nuevas: Linea[],
  totalMaximo: number,
) {
  // C-TARIFAS-PAIS: se recalcula con las tarifas que se aplicaron al pedido, no con las de hoy.
  const config = tarifasDelPedido(f) ?? (await leerConfigDinero(db));
  const subtotal = nuevas.reduce((s, l) => s + l.precioCentavos * l.cantidad, 0);
  // C-FALLOS-DINERO (F8): un pedido para recoger se cobró sin envío; se recalcula igual.
  const recogida =
    f.recogida != null
      ? Boolean(f.recogida)
      : Boolean(
          await db
            .prepare('SELECT 1 AS r FROM recogidas WHERE pedido_id = ?')
            .bind(String(f.id))
            .first(),
        );
  // C-PROMO-RESTAURANTE: se recalcula con la misma promoción con que se cobró (si sigue valiendo).
  // C-DESCUENTOS-RECALCULO (BRE-5c): y con el cupón, Plus y el saldo de regalo con que se cobró.
  const descuentos = await recalcularConDescuentos(
    db,
    { id: String(f.id), cupon: f.cupon, descuento: f.descuento },
    {
      lineas: nuevas,
      plan: String(f.plan) as Plan,
      propina: Number(f.propina),
      distanciaKm: f.distancia_km == null ? null : Number(f.distancia_km),
      config,
      regalo: Math.min(Number(f.regalo ?? 0), subtotal),
      recogida,
      // C-COMISION-10-13: la comisión que regía cuando se pidió (el pago directo la deja en 0).
      comisionRestaurantePb: (
        await comisionDelComercio(db, String(f.restaurante_id), momentoDelPedido(f.creado_en))
      ).pb,
    },
    await promocionDelPedido(db, String(f.id)),
    totalMaximo,
  );
  return descuentos;
}

/** Lo propio de un producto por peso: el reemplazo no lo hereda (SIG-3x). */
const CAMPOS_PESO = new Set<keyof LineaPesable | string>([
  'pesable',
  'precioPorPeso',
  'pesoEstimado',
  'pesoReal',
  'precioEstimadoCentavos',
  'unidadPeso',
]);

/** Lo que se le devolvería al cliente si se quita ese plato (el resto del pedido se recalcula). */
export async function calcularSinPlato(
  db: D1Database,
  f: FilaPedido,
  platoId: string,
  reemplazo?: Propuesta,
) {
  const lineas = JSON.parse(String(f.lineas_json)) as Linea[];
  // C-TIENDAS-REEMPLAZOS: con reemplazo, la línea cambia de producto y se queda con el menor precio.
  // C-TIENDAS-PESO-REAL (SIG-3x): el reemplazo NO hereda el peso ni el precio por kilo del
  // producto que faltaba (si no, unas papas se pesarían y cobrarían como bananas).
  const sinPeso = (l: Linea): Linea =>
    Object.fromEntries(Object.entries(l).filter(([k]) => !CAMPOS_PESO.has(k))) as Linea;
  // ETP-4x: la línea reemplazada ya no lleva preferencia de reemplazo (si no, apuntaría a sí
  // misma): si también falta, se devuelve («reembolsar»).
  const sinPreferencia = (l: Linea): Linea => {
    const { reemplazo: _r, ...resto } = l as Linea & { reemplazo?: unknown };
    void _r;
    return ('sustitucion' in l ? { ...resto, sustitucion: 'reembolsar' } : resto) as Linea;
  };
  const nuevas = reemplazo
    ? lineas.map((l) =>
        l.platoId === platoId
          ? {
              ...sinPeso(sinPreferencia(l)),
              // ETP-4y: el producto que se pidió, con lo que el cliente eligió si faltaba, para
              // «Pedir otra vez». Solo informativo: el cobro y el reparto salen del precio de la línea.
              original: (l as Linea & { original?: unknown }).original ?? {
                platoId: l.platoId,
                nombreEs: l.nombreEs,
                nombreEn: l.nombreEn,
                // LAN-5: con sus opciones, para que vuelva al carrito como lo pidió.
                ...((l as { opciones?: unknown[] }).opciones?.length
                  ? { opciones: (l as { opciones?: unknown[] }).opciones }
                  : {}),
                ...('sustitucion' in l
                  ? { sustitucion: (l as { sustitucion?: string }).sustitucion }
                  : {}),
                ...((l as { reemplazo?: unknown }).reemplazo
                  ? { reemplazo: (l as { reemplazo?: unknown }).reemplazo }
                  : {}),
              },
              platoId: reemplazo.platoId,
              nombreEs: reemplazo.nombreEs,
              nombreEn: reemplazo.nombreEn,
              precioCentavos: Math.min(l.precioCentavos, reemplazo.precioCentavos),
              opciones: [],
            }
          : l,
      )
    : lineas.filter((l) => l.platoId !== platoId);
  if (!nuevas.length)
    return { nuevas, desglose: null, descuentos: null, devolucion: Number(f.total) };
  const descuentos = await recalcularLineas(db, f, nuevas, Number(f.total));
  const desglose = descuentos.desglose;
  return {
    nuevas,
    desglose,
    descuentos,
    devolucion: Math.max(0, Number(f.total) - desglose.totalCliente),
  };
}

/** Las sentencias que guardan un recálculo: el pedido, la promoción y los demás descuentos. */
export function sentenciasRecalculo(
  db: D1Database,
  pedidoId: string,
  nuevas: unknown[],
  descuentos: DescuentosRecalculados,
): D1PreparedStatement[] {
  const desglose = descuentos.desglose;
  return [
    db
      .prepare(
        'UPDATE pedidos SET lineas_json = ?, subtotal = ?, envio = ?, servicio = ?, cargo_pequeno = ?, propina = ?, total = ?, descuento = ?, impuesto = ?, comision = ?, pago_restaurante = ?, pago_repartidor = ?, complemento = ?, ganancia = ? WHERE id = ?',
      )
      .bind(
        JSON.stringify(nuevas),
        desglose.subtotal,
        desglose.envio,
        desglose.servicio,
        desglose.cargoPedidoPequeno,
        desglose.propina,
        desglose.totalCliente,
        desglose.descuento,
        desglose.impuesto,
        desglose.comisionRestaurante,
        desglose.pagoRestaurante,
        desglose.pagoRepartidor,
        desglose.complementoRepartidor,
        desglose.gananciaPlataforma,
        pedidoId,
      ),
    db
      .prepare('UPDATE pedidos_promocion SET descuento = ? WHERE pedido_id = ?')
      .bind(desglose.descuentoRestaurante, pedidoId),
    // C-COMIDA-PAGO-RESTAURANTE: si el cliente todavía no pagó, lo que le paga al restaurante sigue
    // a la comida nueva (sin fila, no hace nada).
    db
      .prepare(
        "UPDATE pagos_comida SET monto = ? WHERE pedido_id = ? AND estado = 'esperando_conductor'",
      )
      .bind(desglose.pagoRestaurante, pedidoId),
    ...guardarDescuentos(db, pedidoId, descuentos),
  ];
}

/**
 * El cliente decidió (o pasaron 5 minutos): quitar el plato agotado y devolverle esa parte, o
 * cancelar todo. La devolución parcial se hace en Stripe ANTES de tocar el pedido; si Stripe
 * falla, el pedido queda como estaba y se avisa.
 */
export async function aplicarAjuste(
  env: Env,
  db: D1Database,
  pedidoId: string,
  decision: 'quitar' | 'cancelar' | 'reemplazar',
  actorId: string,
  reemplazoId?: string,
) {
  const f = await db
    .prepare(`SELECT p.*, ${CON_AJUSTE} FROM pedidos p WHERE p.id = ?`)
    .bind(pedidoId)
    .first<FilaPedido>();
  if (!f || f.aj_estado !== 'pendiente')
    throw new ErrorDatos('Este pedido ya no tiene nada que decidir.', undefined, 409);
  if (!['pagado', 'aceptado'].includes(String(f.estado)))
    throw new ErrorDatos('Este pedido ya cambió de estado.', undefined, 409);
  const reemplazo =
    decision === 'reemplazar' ? propuestasDe(f).find((x) => x.platoId === reemplazoId) : undefined;
  if (decision === 'reemplazar' && !reemplazo)
    throw new ErrorDatos('Elige uno de los reemplazos que te propuso la tienda.', 'platoId', 409);
  const { nuevas, desglose, descuentos, devolucion } = await calcularSinPlato(
    db,
    f,
    String(f.aj_plato),
    reemplazo,
  );
  if (decision === 'cancelar' || !desglose) {
    const ok = await cancelarConReembolso(env, db, pedidoId, {
      desde: ['pagado', 'aceptado'],
      actorId,
    });
    if (!ok) throw new ErrorDatos('Este pedido ya no se puede cancelar.', undefined, 409);
    await db
      .prepare(
        "UPDATE ajustes_pedido SET estado = 'cancelado', devolucion = ?, resuelto_en = datetime('now') WHERE pedido_id = ?",
      )
      .bind(Number(f.total), pedidoId)
      .run();
    await anotarEvento(db, pedidoId, 'cancelado_por_plato_agotado');
    // C-AVISOS-COMIDA: si lo canceló el cliente, el restaurante deja de prepararlo; si no quedó nada
    // que entregar, el cliente sabe que el restaurante no pudo y qué pasa con su dinero.
    await avisarPasoComida(
      env,
      db,
      pedidoId,
      decision === 'cancelar' ? 'cancelado_cliente' : 'cancelado_restaurante',
    );
    return { devolucion: Number(f.total), cancelado: true };
  }
  const capturado = await db
    .prepare('SELECT capturado_en FROM cobros WHERE pedido_id = ?')
    .bind(pedidoId)
    .first<{ capturado_en: string | null }>();
  // Con el cobro solo autorizado, no hay nada que devolver: al entregar se captura el total nuevo.
  // C-DEVOLUCIONES-AJUSTE (ETP-2): el reembolso deja su fila en el MISMO lote que el recálculo.
  const filaDevolucion: D1PreparedStatement[] = [];
  if (devolucion > 0 && f.stripe_pago && capturado?.capturado_en) {
    const stripe = crearStripe(env.STRIPE_SECRET_KEY);
    if (!stripe)
      throw new ErrorDatos('No pudimos hacer la devolución en este momento.', undefined, 503);
    // Una devolución por producto: en una tienda puede faltar más de uno.
    const clave = `ajuste-${pedidoId}-${String(f.aj_plato)}`;
    const reembolso = await stripe.post<{ id?: string }>(
      '/refunds',
      {
        payment_intent: String(f.stripe_pago),
        amount: devolucion,
        metadata: { pedido_id: pedidoId, motivo: 'plato_agotado' },
      },
      clave,
    );
    if (!reembolso.id) throw new ErrorDatos('Stripe no confirmó la devolución.', undefined, 503);
    filaDevolucion.push(
      db
        .prepare(
          'INSERT OR IGNORE INTO devoluciones_ajuste (id, pedido_id, plato_id, monto, stripe_reembolso, clave) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(crypto.randomUUID(), pedidoId, String(f.aj_plato), devolucion, reembolso.id, clave),
    );
  }
  await db.batch([
    ...filaDevolucion,
    ...sentenciasRecalculo(db, pedidoId, nuevas, descuentos!),
    db
      .prepare(
        "UPDATE ajustes_pedido SET estado = 'quitado', devolucion = ?, reemplazo_id = ?, resuelto_en = datetime('now') WHERE pedido_id = ?",
      )
      .bind(devolucion, reemplazo?.platoId ?? null, pedidoId),
  ]);
  await anotarEvento(
    db,
    pedidoId,
    reemplazo ? 'plato_reemplazado' : 'plato_quitado',
    reemplazo ? `${reemplazo.nombreEs} · ${devolucion} centavos` : `${devolucion} centavos`,
  );
  // Pedido en mano: la comisión apartada baja con la comida (C-RESERVA-AJUSTE).
  await ajustarReservaDirecta(db, pedidoId);
  await notificar(env, db, { id: String(f.cliente_id), app: 'cliente' }, (i) => {
    const nombreFalta = i === 'en' ? String(f.aj_en || f.aj_es) : String(f.aj_es);
    return {
      ...(reemplazo
        ? AVISOS.platoReemplazado(
            i,
            nombreFalta,
            i === 'en' ? reemplazo.nombreEn || reemplazo.nombreEs : reemplazo.nombreEs,
          )
        : AVISOS.platoQuitado(i, nombreFalta, devolucion, String(f.moneda ?? 'USD'))),
      datos: { pedidoId },
    };
  });
  return { devolucion, cancelado: false };
}

/** Las líneas del pedido tal como se congelaron al pedir (nombres, precios, opciones, edad). */
export function lineasDe(f: FilaPedido): {
  platoId: string;
  nombreEs: string;
  nombreEn: string;
  precioCentavos: number;
  cantidad: number;
  opciones?: OpcionElegida[];
  requiereEdad?: boolean;
  nota?: string;
}[] {
  try {
    const v = JSON.parse(String(f.lineas_json ?? '[]')) as unknown;
    return Array.isArray(v) ? (v as ReturnType<typeof lineasDe>) : [];
  } catch {
    return [];
  }
}

export function aPedido(f: FilaPedido) {
  return {
    id: String(f.id),
    estado: String(f.estado),
    restauranteId: String(f.restaurante_id),
    restauranteNombre: f.restaurante_nombre == null ? undefined : String(f.restaurante_nombre),
    // C-MIS-PEDIDOS-MINIATURA: la foto y la categoría del local para la miniatura de la lista.
    restauranteImagen: f.restaurante_imagen == null ? undefined : String(f.restaurante_imagen),
    restauranteCategoria:
      f.restaurante_categoria == null ? undefined : String(f.restaurante_categoria),
    lineas: JSON.parse(String(f.lineas_json)) as {
      platoId: string;
      nombreEs: string;
      nombreEn: string;
      precioCentavos: number;
      cantidad: number;
      opciones?: OpcionElegida[];
    }[],
    subtotal: Number(f.subtotal),
    envio: Number(f.envio),
    servicio: Number(f.servicio),
    impuesto: Number(f.impuesto ?? 0),
    descuento: Number(f.descuento ?? 0),
    /** C-PROMO-RESTAURANTE: lo que pagó el restaurante con su promoción. */
    descuentoRestaurante: Number(f.descuento_restaurante ?? 0),
    cupon: f.cupon ? String(f.cupon) : null,
    metodoPago: String(f.metodo_pago ?? 'tarjeta'),
    moneda: String(f.moneda ?? 'USD'),
    /** C-PEDIDO-PROGRAMADO: inicio de la franja (UTC «AAAA-MM-DD HH:MM:SS»), o null. */
    programadoPara: f.programado_para ? String(f.programado_para) : null,
    cobroEstado: String(f.cobro_estado ?? 'no_aplica'),
    montoRecibido: f.monto_recibido == null ? null : Number(f.monto_recibido),
    conciliacionEstado: String(f.conciliacion_estado ?? 'no_aplica'),
    cobroConfirmadoPor: f.cobro_confirmado_por ? String(f.cobro_confirmado_por) : null,
    cargoPedidoPequeno: Number(f.cargo_pequeno),
    propina: Number(f.propina),
    regalo: Number(f.regalo),
    total: Number(f.total),
    direccion: String(f.direccion),
    notas: String(f.notas ?? ''),
    alergias: String(f.alergias ?? ''),
    paraOtro: f.para_nombre
      ? {
          nombre: String(f.para_nombre),
          telefono: String(f.para_telefono ?? ''),
          mensaje: String(f.para_mensaje ?? ''),
        }
      : null,
    lat: f.lat == null ? null : Number(f.lat),
    lng: f.lng == null ? null : Number(f.lng),
    tiempoPrepMin: f.tiempo_prep_min == null ? null : Number(f.tiempo_prep_min),
    creadoEn: String(f.creado_en),
    pagadoEn: (f.pagado_en as string | null) ?? null,
    aceptadoEn: (f.aceptado_en as string | null) ?? null,
    listoEn: (f.listo_en as string | null) ?? null,
    recogidoEn: (f.recogido_en as string | null) ?? null,
    entregadoEn: (f.entregado_en as string | null) ?? null,
    repartidorId: (f.repartidor_id as string | null) ?? null,
    // Las fotos se piden aparte, con sesión (GET /datos/pedidos/:id/evidencia/:tipo).
    fotoRecogida: f.ev_recogida
      ? {
          tomadaEn: String(f.ev_recogida),
          confirmadaEn: (f.ev_recogida_ok as string | null) ?? null,
        }
      : null,
    fotoEntrega: f.ev_entrega ? { tomadaEn: String(f.ev_entrega) } : null,
    // Cómo pidió recibirlo y cómo se entregó de verdad (en mano, en la puerta, en lugar seguro).
    // C-COBRO-EN-MANO: un pedido que se cobra al recibir se entrega en mano (también los viejos).
    entrega: f.recogida
      ? 'recoger'
      : (f.entrega as string | null) === 'mano' || String(f.metodo_pago ?? 'tarjeta') !== 'tarjeta'
        ? 'mano'
        : 'puerta',
    propinaExtra: f.propina_extra == null ? null : Number(f.propina_extra),
    grupoId: (f.grupo_id as string | null) ?? null,
    requiereEdad: lineasDe(f).some((l) => l.requiereEdad),
    entregadoComo: (f.ev_entrega_modo as string | null) ?? null,
    notaEntrega: String(f.ev_entrega_nota ?? ''),
    // El PIN mismo solo lo ve el cliente (va aparte, en el seguimiento).
    pinRequerido: f.pin_requerido != null,
    // Plato agotado: qué falta, qué se devolvería y si el cliente ya decidió.
    ajuste: f.aj_plato
      ? {
          platoId: String(f.aj_plato),
          nombreEs: String(f.aj_es ?? ''),
          nombreEn: String(f.aj_en ?? ''),
          estado: String(f.aj_estado) as 'pendiente' | 'quitado' | 'cancelado',
          devolucion: f.aj_devolucion == null ? null : Number(f.aj_devolucion),
          creadoEn: String(f.aj_en_fecha ?? ''),
          propuestas: propuestasDe(f),
          reemplazoId: f.aj_reemplazo ? String(f.aj_reemplazo) : null,
        }
      : null,
  };
}

/**
 * Crear un pedido. El precio SIEMPRE lo calcula el servidor con los precios de la base:
 * lo que mande el teléfono solo dice qué platos y cuántos.
 */
/** Las líneas de un pedido de restaurante: platos con sus opciones, validados y con su precio. */
export async function lineasDeRestaurante(
  db: D1Database,
  rest: Record<string, unknown>,
  lineasPedidas: z.infer<typeof esquemaNuevoPedido>['lineas'],
  /** C-MENU-HORARIO: cuándo se sirve (ahora, o la franja de un pedido programado). */
  cuando = new Date(),
) {
  const d = { lineas: lineasPedidas };
  const ids = [...new Set(d.lineas.map((l) => l.platoId))];
  const { results: platos } = await db
    .prepare(
      `SELECT * FROM platos WHERE restaurante_id = ? AND eliminado = 0 AND id IN (${ids.map(() => '?').join(',')})`,
    )
    .bind(rest.id, ...ids)
    .all<Record<string, unknown>>();
  const porId = new Map(platos.map((p) => [String(p.id), p]));
  const grupos = await gruposDe(db, ids);
  const ventanas = new Map(
    (await ventanasDe(db, String(rest.id))).map((v) => [v.categoria, v] as const),
  );
  const zona = await db
    .prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
    .bind(String(rest.zona_id ?? ''))
    .first<{ zona_horaria: string }>();
  return d.lineas.map((l) => {
    const p = porId.get(l.platoId);
    if (!p || Number(p.disponible) !== 1)
      throw new ErrorDatos(
        'Uno de los platos ya no está disponible. Revisa tu carrito.',
        'lineas',
        409,
      );
    if (
      !categoriaEnHorario(
        ventanas.get(String(p.categoria ?? '')),
        zona?.zona_horaria ?? 'America/New_York',
        cuando,
      )
    )
      throw new ErrorDatos(
        'Uno de los platos solo se sirve en otro horario. Revisa tu carrito.',
        'lineas',
        409,
      );
    // Opciones: cada grupo dentro de su mínimo y máximo, solo opciones disponibles, precio sumado.
    const elegidas: OpcionElegida[] = [];
    // C-OPCIONES-ANIDADAS: solo cuentan los grupos de primer nivel y los que abren las elegidas.
    for (const g of gruposActivos(grupos.get(l.platoId) ?? [], l.opciones)) {
      const delGrupo = g.opciones.filter((o) => l.opciones.includes(o.id));
      if (delGrupo.length < g.minimo || delGrupo.length > g.maximo)
        throw new ErrorDatos(
          `Elige entre ${g.minimo} y ${g.maximo} en «${g.nombreEs}».`,
          'lineas',
          409,
        );
      for (const o of delGrupo) {
        if (!o.disponible)
          throw new ErrorDatos('Una de las opciones ya no está disponible.', 'lineas', 409);
        elegidas.push({
          id: o.id,
          nombreEs: o.nombreEs,
          nombreEn: o.nombreEn,
          precioCentavos: o.precioCentavos,
        });
      }
    }
    const conocidas = new Set(elegidas.map((o) => o.id));
    if (l.opciones.some((id) => !conocidas.has(id)))
      throw new ErrorDatos('Una de las opciones no es de este plato.', 'lineas', 409);
    return {
      platoId: l.platoId,
      nombreEs: String(p.nombre_es),
      nombreEn: String(p.nombre_en),
      precioCentavos:
        Number(p.precio_centavos) + elegidas.reduce((s, o) => s + o.precioCentavos, 0),
      cantidad: l.cantidad,
      opciones: elegidas,
      // Congelado al pedir: si el plato es para mayores de 21, la entrega lo exige en mano.
      requiereEdad: Number(p.requiere_edad ?? 0) === 1,
      ...conNotaPlato(l.nota),
    };
  });
}

/**
 * C-PENDIENTE-ABANDONADO: al crear un pedido nuevo, los pedidos anteriores de ese cliente que se
 * quedaron sin pagar se cierran con la misma pieza que cancela un pedido en pago pendiente (anula
 * su PaymentIntent). Así no retienen el cupón ni el saldo de regalo hasta que el Manager los cierre
 * a las 2 horas. Si Stripe dice que ese cobro ya se autorizó o no responde, no se toca (lo resuelve
 * el aviso del pago o el Manager).
 */
async function cerrarPendientesSinPagar(
  env: Env,
  db: D1Database,
  clienteId: string,
  /** El pedido que se va a reutilizar (mismos datos, C-PENDIENTE-ABANDONADO): no se cierra. */
  respetar: string | null = null,
) {
  const { results } = await db
    .prepare(
      // Uno sin cobro de Stripe todavía puede estar creándose en otra petición: solo se cierra si
      // lleva más de 2 minutos así (quedó huérfano).
      `SELECT id, stripe_sesion FROM pedidos WHERE cliente_id = ? AND estado = 'pago_pendiente'
        AND (stripe_sesion IS NOT NULL OR creado_en <= datetime('now', ?)) AND id <> ? LIMIT 10`,
    )
    .bind(clienteId, `-${PENDIENTE_EN_CURSO_MIN} minutes`, respetar ?? '')
    .all<{ id: string; stripe_sesion: string | null }>();
  for (const p of results) {
    try {
      if (p.stripe_sesion) {
        const stripe = crearStripe(env.STRIPE_SECRET_KEY);
        if (!stripe) continue;
        const real = await stripe
          .get<{ status?: string }>(`/payment_intents/${p.stripe_sesion}`)
          .then((r) => r.status ?? null)
          .catch(() => null);
        if (!real || !SIN_PAGAR_STRIPE.has(real)) continue;
      }
      const cerrado = await cancelarConReembolso(env, db, p.id, {
        desde: ['pago_pendiente'],
        actorId: clienteId,
        clienteId,
      });
      // C-AVISOS-COMIDA: sin aviso — nunca se pagó y el cliente ya está pagando el nuevo.
      if (cerrado) await anotarEvento(db, p.id, 'reemplazado_sin_pagar');
    } catch (e) {
      await guardarError(db, 'POST', `/pedidos:pendiente-sin-pagar:${p.id}`, e).catch(
        () => undefined,
      );
    }
  }
}

/** Minutos en que un pedido sin pagar se considera «en curso» (otra petición lo está creando). */
const PENDIENTE_EN_CURSO_MIN = 2;

/**
 * C-PENDIENTE-ABANDONADO (revisión del 13 nov 2026): dos «Continuar al pago» casi a la vez con los
 * mismos datos. El segundo no anula el cobro que el primero acaba de crear (y que la app puede estar
 * usando): devuelve ese mismo cobro, como hace Stripe con la misma llave de operación. Solo si los
 * datos son idénticos (misma huella), el total que vio el cliente coincide y Stripe dice que sigue
 * sin pagar. Si no, se sigue como siempre (el viejo se cierra y se crea uno nuevo).
 */
async function cobroVigenteMismosDatos(
  env: Env,
  db: D1Database,
  clienteId: string,
  huella: string,
  totalEsperado: number | undefined,
): Promise<{ id: string; total: number; clientSecret: string } | null> {
  const p = await db
    .prepare(
      `SELECT id, total, stripe_sesion FROM pedidos WHERE cliente_id = ? AND estado = 'pago_pendiente'
        AND huella_cuerpo = ? AND stripe_sesion IS NOT NULL AND creado_en > datetime('now', ?)
        ORDER BY creado_en DESC LIMIT 1`,
    )
    .bind(clienteId, huella, `-${PENDIENTE_EN_CURSO_MIN} minutes`)
    .first<{ id: string; total: number; stripe_sesion: string }>();
  if (!p || (totalEsperado != null && totalEsperado !== p.total)) return null;
  const stripe = crearStripe(env.STRIPE_SECRET_KEY);
  if (!stripe) return null;
  const real = await stripe
    .get<{ status?: string; client_secret?: string }>(`/payment_intents/${p.stripe_sesion}`)
    .catch(() => null);
  if (!real?.client_secret || !real.status || real.status === 'canceled') return null;
  if (!SIN_PAGAR_STRIPE.has(real.status)) return null;
  return { id: p.id, total: p.total, clientSecret: real.client_secret };
}

/** Estados de un PaymentIntent en los que todavía no se pagó nada (se puede anular sin más). */
const SIN_PAGAR_STRIPE = new Set([
  'requires_payment_method',
  'requires_confirmation',
  'requires_action',
  'canceled',
]);

pedidos.post('/pedidos', async (c) => {
  const u = exigir(c, 'cliente');
  // C-VERSION-SOLA: una Divoox por debajo de la mínima no pide nada nuevo (lo ya empezado sigue).
  await frenarDivooxVieja(base(c), c.env, c.req.header('x-tumbite-app'), u.id);
  // C-TELEFONO-AL-REGISTRARSE: antes que nada, la cuenta nueva confirma su celular.
  await frenarSinCelularConfirmado(c.env, base(c), u.id);
  const d = await leerCuerpo(c, esquemaNuevoPedido);
  const db = base(c);
  const rest = await db
    .prepare("SELECT * FROM restaurantes WHERE id = ? AND estado = 'aprobado'")
    .bind(d.restauranteId)
    .first<Record<string, unknown>>();
  if (!rest) throw new ErrorDatos('Este restaurante no está disponible.', undefined, 404);
  // C-VIAJE-EN-SU-ESTADO: el pedido vive en el estado del local, donde empieza.
  await exigirOperacionEnSuEstado(c.env, String(rest.zona_id ?? ''));
  const [restConHorario] = await conHorarios(db, [rest]);
  // C-PEDIDO-PROGRAMADO: un pedido para más tarde no necesita al local abierto AHORA, sino en su
  // franja; el restaurante lo recibe 45 minutos antes (el Manager y los repartidores esperan).
  const programado = d.programadoPara ? new Date(d.programadoPara) : null;
  if (programado) {
    const v = validarProgramado(
      programado,
      restConHorario!.horarios as Turno[],
      String(restConHorario!.zona_horaria),
      new Date(),
      (restConHorario!.cierres as string[] | undefined) ?? [],
    );
    if (v !== 'ok')
      throw new ErrorDatos(
        v === 'pronto'
          ? 'Esa hora está muy cerca. Elige una franja de al menos una hora desde ahora.'
          : v === 'lejos'
            ? 'Se puede programar hasta 6 días adelante.'
            : v === 'cerrado'
              ? 'El restaurante está cerrado a esa hora. Elige otra franja.'
              : 'Elige una de las franjas que te mostramos.',
        'programadoPara',
        409,
      );
  }
  if (!programado && Number(rest.abierto) !== 1)
    throw new ErrorDatos('El restaurante acaba de cerrar. Intenta más tarde.', undefined, 409);
  if (
    !programado &&
    !abiertoPorHorario(restConHorario!.horarios as Turno[], String(restConHorario!.zona_horaria))
  )
    throw new ErrorDatos(
      'El restaurante está cerrado a esta hora. Mira a qué hora abre.',
      undefined,
      409,
    );
  // C-REVISOR-SIN-TRATO-ESPECIAL: nadie le pide al comercio de revisión (antes de cobrar), tampoco la
  // cuenta de revisión: la misma regla para todas las cuentas.
  if (await esComercioDeRevision(c, rest))
    throw new ErrorDatos(MENSAJE_SOLO_REVISION, undefined, 409);
  // C-PAUSA-SIN-SENAL: si su app o su panel no están escuchando, el pedido no le llegaría a nadie.
  if (!programado && !conSenal(rest.senal_en as string | null, new Date(), await minutosPausa(db)))
    throw new ErrorDatos(
      'El restaurante no está recibiendo pedidos en este momento. Intenta en unos minutos.',
      undefined,
      409,
    );

  // C-TIENDAS-COMPRA: en una tienda las líneas salen de su catálogo; el resto del pedido es el de siempre.
  const esTienda = String(rest.tipo_comercio ?? 'restaurante') !== 'restaurante';
  const lineas = esTienda
    ? await lineasDeTienda(c, rest, d.lineas)
    : await lineasDeRestaurante(
        db,
        rest,
        d.lineas,
        d.programadoPara ? new Date(d.programadoPara) : new Date(),
      );

  // C-AGUA-RECARGA: en una recargadora en modo «recarga», de 1 a 4 botellones, siempre a domicilio,
  // y el envío se cobra por los dos tramos (ida y vuelta). La app hace la misma cuenta.
  const recarga =
    (await modoAguaDe(db, String(rest.id), String(rest.tipo_comercio ?? ''))) === 'recarga'
      ? validarRecarga(lineas, d.entrega)
      : null;
  const conTramos = recarga ? { tramos: recarga.tramos } : {};

  // C-ALCOHOL-HORARIO: como DoorDash y Uber Eats, el alcohol solo se pide en la hora legal del
  // estado (para un pedido programado, a la hora de la entrega). En una tienda cuenta la restricción
  // «alcohol»; en un restaurante, el plato para mayores de 21. El recorrido local lo salta con
  // ALCOHOL_SIN_HORARIO (solo en la computadora: en los sitios, nunca).
  const conAlcohol = lineas.some((l) =>
    esTienda ? (l as { alcohol?: boolean }).alcohol === true : l.requiereEdad,
  );
  if (conAlcohol) {
    const legal = alcoholAhora(
      c,
      String(rest.zona_id ?? ZONA_INICIAL),
      String(restConHorario!.zona_horaria),
      programado ?? new Date(),
    );
    if (!legal.ok)
      throw new ErrorDatos(
        `A esta hora la ley no permite vender alcohol aquí. Se puede pedir desde las ${legal.abre ?? '7:00'}. Quita el alcohol del carrito o prográmalo para más tarde.`,
        'lineas',
        409,
      );
  }

  // C-EDAD-EN-MANO: con alcohol o tabaco no se deja en la puerta (DoorDash y Uber Eats lo entregan
  // en mano y piden identificación). Si la app mandó «en la puerta», pasa a «en mano».
  if (d.entrega === 'puerta' && lineas.some((l) => l.requiereEdad)) d.entrega = 'mano';
  const recogida = d.entrega === 'recoger';
  if (recogida) {
    // Recogida en el local: la «dirección de entrega» es el propio restaurante.
    d.direccion = String(rest.direccion ?? '');
    d.lat = rest.lat == null ? null : Number(rest.lat);
    d.lng = rest.lng == null ? null : Number(rest.lng);
  } else if (d.direccion.length < 5)
    throw new ErrorDatos('Escribe la dirección de entrega.', 'direccion', 422);
  // C-GEOBLOQUEO-SANCIONES: nada se entrega en Cuba ni en otro lugar bloqueado (texto o punto).
  exigirDireccionPermitida({ direccion: d.direccion, lat: d.lat, lng: d.lng });
  // C-FOTO-PUERTA: el texto tal como lo escribió el cliente (sin el apartamento) es el que se
  // compara con sus direcciones guardadas para saber de cuál salió el pedido.
  const direccionEscrita = d.direccion;
  if (!recogida && d.direccion.length >= 5 && d.apto)
    d.direccion = `${d.direccion} · ${d.apto.replace(/\s+/g, ' ')}`;
  if (!recogida && d.direccion.length >= 5)
    d.direccion = direccionConReferencia(d.direccion, d.referencia);
  if (recogida) {
    d.apto = '';
    d.referencia = '';
  }
  // C-REGALAR-PEDIDO: un regalo se lleva a la puerta de otra persona; no hay regalo para recoger.
  if (d.paraOtro && recogida)
    throw new ErrorDatos('Un regalo se entrega a domicilio, no se recoge.', 'paraOtro', 422);
  if (d.paraOtro) {
    if (!telefonoE164(d.paraOtro.telefono))
      throw new ErrorDatos('Escribe el celular de quien recibe.', 'paraOtro', 422);
    // El repartidor y el restaurante saben a quién entregar (sin el teléfono, que queda privado).
    d.notas = `${d.notas ? `${d.notas} · ` : ''}Regalo para ${d.paraOtro.nombre}`.slice(0, 300);
  }
  const km =
    d.lat != null && d.lng != null && rest.lat != null && rest.lng != null
      ? distanciaKm({ lat: d.lat, lng: d.lng }, { lat: Number(rest.lat), lng: Number(rest.lng) })
      : null;
  if (km != null && km > 25)
    throw new ErrorDatos(
      'Esa dirección está fuera del área de entrega de este restaurante.',
      'direccion',
      409,
    );
  await exigirCobertura(db, String(rest.zona_id ?? ZONA_INICIAL), d.lat, d.lng, recogida);
  // C-ENTREGA-CON-REPARTIDOR: a domicilio, en una zona con operación comercial (hoy Venezuela),
  // tiene que haber quien lo lleve ANTES de crear el pedido y cobrar. Regla por zona, igual para
  // todas las cuentas. Recoger, programado o flota propia no lo necesitan.
  if (
    !recogida &&
    !programado &&
    String(rest.flota_modo ?? 'divoox') === 'divoox' &&
    (await exigeRepartidorAlPedir(c.env, db)) &&
    (await zonaExigeRepartidor(db, String(rest.zona_id ?? ZONA_INICIAL))) &&
    !(await hayRepartidorDisponible(db, String(rest.zona_id ?? ZONA_INICIAL)))
  )
    throw new ErrorDatos(MENSAJE_SIN_REPARTIDOR, 'entrega', 409);
  const plan = rest.plan as Plan;
  // C-TARIFAS-PAIS: tarifas y moneda del país de la zona (EE. UU. = la configuración de siempre).
  const { pais, moneda, config } = await tarifasDeZona(db, String(rest.zona_id ?? ZONA_INICIAL));
  // C-COMIDA-VENEZUELA: tarjeta, Plus y saldo de regalo son de Estados Unidos. Venezuela también
  // cobra en dólares, pero en mano: la moneda sola no basta para encenderlos.
  const enEeuu = pais === 'US' && moneda === 'USD';
  const { topes } = await topesDeZona(db, String(rest.zona_id ?? ZONA_INICIAL));
  if (d.propinaCentavos > (topes?.propinaMax ?? 0))
    throw new ErrorDatos('La propina pasa del máximo permitido.', 'propinaCentavos', 400);
  if (d.metodoPago === 'tarjeta' && !enEeuu)
    throw new ErrorDatos(
      'El pago con tarjeta todavía no está disponible en este país.',
      'metodoPago',
      409,
    );
  // C-COMIDA-PAGO-RESTAURANTE: en los países con la bandera, la comida se le paga DIRECTO al
  // restaurante (que necesita su cuenta de cobro) y el restaurante no paga comisión por la venta.
  const pagoRestaurante =
    d.metodoPago !== 'tarjeta' && !enEeuu && (await usaPagoRestaurante(db, pais));
  if (pagoRestaurante) await exigirCuentaRestaurante(db, String(rest.id), pais);
  // C-COMISION-10-13: la comisión la decide el sistema por el tiempo del comercio con Divoox (10 %
  // sus tres primeros meses, 13 % después). En el pago directo al restaurante no hay comisión aquí.
  const comisionComercio = await comisionDelComercio(db, String(rest.id));
  const sinComision = { comisionRestaurantePb: pagoRestaurante ? 0 : comisionComercio.pb };
  let regalo = 0;
  if (d.regalo) {
    const subtotal = lineas.reduce((s, l) => s + l.precioCentavos * l.cantidad, 0);
    const precios = new Map(lineas.map((l) => [l.platoId, l.precioCentavos]));
    const disponible = (
      await regalosDisponibles(db, String(rest.id), u.id, subtotal, precios)
    ).find((r) => r.tipo === d.regalo);
    if (!disponible) throw new ErrorDatos('Ese regalo ya no está disponible.', 'regalo', 409);
    regalo = disponible.valorCentavos;
  }
  // El pedido sin descuentos: sobre él se validan el cupón, Plus y la promoción del restaurante.
  const previo = calcularPedido({
    lineas,
    plan,
    propina: d.propinaCentavos,
    distanciaKm: km,
    config,
    regalo,
    recogida,
    ...conTramos,
    ...sinComision,
  });
  // C-PLUS: con la suscripción vigente, envío en cero y servicio rebajado (lo absorbe Divoox, como
  // el cupón). Solo en dólares. La app hace la misma cuenta con descuentoPlus.
  const planPlus = enEeuu && !recogida && (await tienePlus(db, u.id)) ? await leerPlus(db) : null;
  const plusAplica = planPlus ? descuentoPlus(previo, planPlus) > 0 : false;
  // Cupón: se valida con el envío ya calculado (para «envío gratis») y nunca se confía en la app.
  // C-ENVIO-UNA-VEZ (BRE-R3): si Plus ya deja el envío en cero, un cupón de envío gratis se rechaza
  // (antes los dos descontaban el mismo envío y Divoox quedaba en negativo).
  let cupon: { codigo: string; descuento: number; tipo: string } | null = null;
  // C-PENDIENTE-ABANDONADO: antes de mirar el cupón y el saldo de regalo, el pedido anterior sin
  // pagar de este cliente se cierra (el cliente está pidiendo de nuevo).
  const huellaCuerpo = huellaPedido({ ...d, totalEsperado: undefined });
  let vigente =
    d.metodoPago === 'tarjeta'
      ? await cobroVigenteMismosDatos(c.env, db, u.id, huellaCuerpo, d.totalEsperado)
      : null;
  await cerrarPendientesSinPagar(c.env, db, u.id, vigente?.id ?? null);
  // C-CUPON-DIVOOX: un código de regalo de Divoox va por su propio camino (lo paga Divoox, se cobra
  // en mano y tiene presupuesto). Se aparta después de crear el pedido.
  // C-CUPON-COMIDA: un cupón de comida paga la COMIDA (Divoox ya se la compró al restaurante), no la
  // carrera. Baja lo que el cliente le paga al restaurante; se aparta después de crear el pedido.
  const cuponComida = d.cupon ? await cuponComidaEscrito(db, d.cupon) : null;
  const codigoRegalo = d.cupon && !cuponComida ? await esCodigoRegalo(db, d.cupon) : null;
  const aparato = codigoRegalo ? await aparatoDe(c) : null;
  if (cuponComida) {
    cupon = {
      codigo: cuponComida.codigo,
      descuento: await cubrirConCuponComida(db, cuponComida, {
        restauranteId: String(rest.id),
        moneda,
        comida: previo.pagoRestaurante,
        pagoDirecto: Boolean(pagoRestaurante),
      }),
      tipo: 'cupon_comida',
    };
  } else if (codigoRegalo) {
    if (d.metodoPago === 'tarjeta')
      throw new ErrorDatos(
        'El regalo de Divoox se usa pagando en mano: en efectivo o por transferencia al repartidor.',
        'cupon',
        409,
      );
    const r = await regaloDeCodigo(
      db,
      {
        clienteId: u.id,
        servicio: 'comida',
        zonaId: String(rest.zona_id ?? ZONA_INICIAL),
        moneda,
        base: previo.totalCliente - previo.propina,
        aparato,
      },
      codigoRegalo,
    );
    cupon = { codigo: r.codigo, descuento: r.monto, tipo: 'regalo_divoox' };
  } else if (d.cupon) {
    const v = await validarCupon(db, {
      codigo: d.cupon,
      usuarioId: u.id,
      restauranteId: String(rest.id),
      subtotal: previo.subtotal,
      envio: previo.envio,
      zonaId: String(rest.zona_id ?? ZONA_INICIAL),
      plusCubreEnvio: plusAplica && previo.envio > 0,
      ignorarPedido: vigente?.id,
    });
    cupon = { codigo: v.cupon.codigo, descuento: v.descuento, tipo: v.cupon.tipo };
  }
  // BRE-R2: el envío que ya absorbe Divoox (Plus o cupón de envío gratis) no lo vuelve a pagar la
  // promoción «envío gratis» del restaurante.
  const envioCubierto = plusAplica || cupon?.tipo === 'envio_gratis' ? previo.envio : 0;
  // C-PROMO-RESTAURANTE (BRE-5): la promoción del restaurante se aplica sola en los pedidos con
  // tarjeta (los únicos que Divoox liquida) y sale de su pago. La app hace la misma cuenta.
  const promo =
    d.metodoPago === 'tarjeta'
      ? mejorPromocion(
          (await promocionesVigentes(db, [String(rest.id)])).get(String(rest.id)),
          previo,
          { regalo, envioCubierto },
        )
      : null;
  const conPromo = (p: Parameters<typeof calcularPedido>[0]) =>
    calcularConPromocion({ ...p, ...sinComision }, promo, { envioCubierto });
  const sinPlus = conPromo({
    lineas,
    plan,
    propina: d.propinaCentavos,
    distanciaKm: km,
    config,
    regalo,
    recogida,
    ...conTramos,
    descuento: cupon?.descuento ?? 0,
  });
  const descPlus = planPlus && plusAplica ? descuentoPlus(sinPlus, planPlus) : 0;
  const conPlus = descPlus
    ? conPromo({
        lineas,
        plan,
        propina: d.propinaCentavos,
        distanciaKm: km,
        config,
        regalo,
        recogida,
        ...conTramos,
        descuento: (cupon?.descuento ?? 0) + descPlus,
      })
    : sinPlus;
  // C-TARJETAS-REGALO: el saldo de regalo baja el total como un descuento (Divoox ya cobró la
  // tarjeta). Solo en dólares y con tarjeta; se aparta al crear el pedido.
  const usoRegalo =
    d.usarSaldoRegalo && enEeuu && d.metodoPago === 'tarjeta'
      ? saldoAplicable(conPlus, await saldoRegalo(db, u.id, vigente?.id))
      : 0;
  const desglose = usoRegalo
    ? conPromo({
        lineas,
        plan,
        propina: d.propinaCentavos,
        distanciaKm: km,
        config,
        regalo,
        recogida,
        ...conTramos,
        descuento: (cupon?.descuento ?? 0) + descPlus + usoRegalo,
      })
    : conPlus;
  // C-PENDIENTE-ABANDONADO (revisión 2 del 13 nov 2026): el total se calculó como si el pendiente
  // vigente no existiera (su cupón y su saldo de regalo no cuentan). Si aun así no coincide, ese
  // pendiente se cierra AHORA (libera su saldo y su cupón): nunca dos pendientes vivos con cobro para
  // el mismo carrito, tampoco con apps viejas que no mandan totalEsperado.
  if (vigente && vigente.total !== desglose.totalCliente) {
    await cerrarPendientesSinPagar(c.env, db, u.id, null);
    const sigue = await db
      .prepare("SELECT 1 FROM pedidos WHERE id = ? AND estado = 'pago_pendiente'")
      .bind(vigente.id)
      .first();
    // Si no se pudo cerrar (Stripe ya lo autorizó o no responde), su cupón y su saldo siguen
    // apartados: no se crea otro pedido encima.
    if (sigue)
      throw new ErrorDatos(
        'Tu pago anterior todavía se está procesando. Espera un momento y vuelve a intentar.',
        undefined,
        409,
      );
    vigente = null;
  }
  // C-FALLOS-DINERO (F6): el cliente paga exactamente lo que vio. Si la app calculó otra cosa
  // (envío en una recogida, configuración vieja), se le devuelve el total correcto y no se cobra.
  if (d.totalEsperado != null && d.totalEsperado !== desglose.totalCliente)
    return c.json(
      {
        error: 'El total cambió. Revisa tu carrito y vuelve a intentar.',
        campo: 'total',
        totalActual: d.totalEsperado,
        nuevoTotal: desglose.totalCliente,
        desglose,
      },
      409,
    );

  // C-CUPON-COMIDA: lo que el cliente le paga de verdad al restaurante (lo demás ya lo pagó Divoox).
  const cubiertoDivoox = cupon?.tipo === 'cupon_comida' ? cupon.descuento : 0;
  const comidaACobrar = Math.max(0, desglose.pagoRestaurante - cubiertoDivoox);
  // C-PILOTO-LIMITES: un participante del piloto no pasa del tope por pedido ni por día.
  await exigirTopePiloto(db, u.id, desglose.totalCliente);
  // C-SALDO-RESTAURANTE: con una comisión del restaurante encendida, sin saldo no recibe pedidos.
  const comisionRestaurante = pagoRestaurante
    ? await exigirSaldoRestaurante(c.env, db, {
        rid: String(rest.id),
        pais,
        moneda,
        comida: comidaACobrar,
      })
    : null;
  // C-PENDIENTE-ABANDONADO: con los mismos datos, ya validados (cupón, topes), y el mismo total, se
  // devuelve el cobro que la otra petición acaba de crear en vez de crear y anular otro.
  if (vigente && vigente.total === desglose.totalCliente) {
    const stripe = crearStripe(c.env.STRIPE_SECRET_KEY)!;
    const fila = await db
      .prepare('SELECT stripe_cliente FROM usuarios WHERE id = ?')
      .bind(u.id)
      .first<{ stripe_cliente: string | null }>();
    const clienteStripe = fila?.stripe_cliente ?? '';
    const funciones = {
      payment_method_save: 'enabled',
      payment_method_redisplay: 'enabled',
      payment_method_remove: 'enabled',
    };
    const sesionCliente = clienteStripe
      ? await stripe.post<{ client_secret: string }>('/customer_sessions', {
          customer: clienteStripe,
          components: {
            payment_element: { enabled: true, features: funciones },
            mobile_payment_element: { enabled: true, features: funciones },
          },
        })
      : { client_secret: '' };
    return c.json(
      {
        pedidoId: vigente.id,
        clientSecret: vigente.clientSecret,
        sesionCliente: sesionCliente.client_secret,
        clienteStripe,
        clavePublica: c.env.STRIPE_PUBLISHABLE_KEY ?? '',
        desglose: { totalCliente: vigente.total },
        reutilizado: true,
      },
      201,
    );
  }
  // C-FOTO-PUERTA: el pedido recuerda de qué dirección guardada salió, para que el repartidor vea
  // las fotos de esa puerta. Un regalo va a la casa de otra persona y una recogida al local: sin
  // enlace. Si la zona exige la primera foto (interruptor del superadmin), sin ella no se pide.
  const puerta =
    recogida || d.paraOtro
      ? null
      : await direccionDelPedido(db, u.id, direccionEscrita, String(rest.zona_id ?? ZONA_INICIAL));
  if (puerta?.obligatoria && !puerta.tieneFoto)
    throw new ErrorDatos(
      'En esta zona hace falta una foto del frente de tu casa o edificio para que tu repartidor te encuentre. Agrégala y vuelve a intentar.',
      'fotoPuerta',
      422,
    );
  // C-PAGO-DIVIDIDO: lo que el cliente paga en mano al repartidor (sin propina y, con pago directo, sin
  // la comida) se reparte: primero el Saldo Divoox, después Pago Móvil y efectivo. Se valida ANTES de
  // crear el pedido; el saldo se aparta después, con su clave.
  const dividido = await planDividido(db, {
    clienteId: u.id,
    metodo: d.metodoPago,
    pais,
    moneda,
    enMano: Math.max(
      0,
      desglose.totalCliente - desglose.propina - (pagoRestaurante ? comidaACobrar : 0),
    ),
    usarSaldo: d.usarSaldoDivoox,
    pagoMovilParte: d.pagoMovilParte ?? null,
  });
  const id = nuevoId();
  // C-BS-EN-MANO (Venezuela): la tasa del día queda FIJADA con el pedido (cliente y repartidor ven el
  // mismo monto en bolívares aunque la tasa cambie después). Solo lee; va en el mismo INSERT.
  // El país ya se leyó con las tarifas: sin lecturas de más (y ninguna fuera de Venezuela).
  const tasaLocal = await tasaParaFijar(db, pais, moneda);
  await db
    .prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision,
        pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, notas, lat, lng, distancia_km, tiempo_prep_min, regalo, regalo_tipo, zona_id, area_id, impuesto, cupon, descuento, moneda, tarifas_json, apto, referencia, alergias, para_nombre, para_telefono, para_mensaje, direccion_id, ref_tasa, ref_fecha)
       VALUES (?, ?, ?, 'pago_pendiente', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      u.id,
      rest.id,
      JSON.stringify(lineas),
      desglose.subtotal,
      desglose.envio,
      desglose.servicio,
      desglose.cargoPedidoPequeno,
      desglose.propina,
      desglose.totalCliente,
      desglose.comisionRestaurante,
      desglose.pagoRestaurante,
      desglose.pagoRepartidor,
      desglose.complementoRepartidor,
      desglose.gananciaPlataforma,
      plan,
      d.direccion,
      d.notas,
      d.lat,
      d.lng,
      km,
      Number(rest.tiempo_prep_min),
      regalo,
      d.regalo,
      String(rest.zona_id ?? ZONA_INICIAL),
      (rest.area_id as string | null) ?? null,
      desglose.impuesto,
      cupon?.codigo ?? null,
      desglose.descuento,
      moneda,
      JSON.stringify(config),
      d.apto,
      d.referencia,
      d.alergias.replace(/\s+/g, ' '),
      d.paraOtro?.nombre ?? '',
      d.paraOtro?.telefono ?? '',
      d.paraOtro?.mensaje ?? '',
      puerta?.direccionId ?? null,
      tasaLocal?.tasa ?? null,
      tasaLocal?.fecha ?? null,
    )
    .run();
  // C-AGUA-RECARGA: la recarga nace en su primera parada (ir por los vacíos a la casa del cliente).
  if (recarga) await sentenciaCrearRecarga(db, id, recarga.botellones).run();
  await anotarPedidoDeAnuncio(db, id, String(rest.id), d.anuncioId);
  // C-TIENDAS-PESO-REAL: con productos por peso se autoriza el total más un margen; el peso real
  // que escriba la tienda puede subir el total hasta ahí y nunca más (Instacart y DoorDash).
  const margen = esTienda ? margenPesables(lineas, desglose.totalCliente, desglose.subtotal) : 0;
  const autorizado = desglose.totalCliente + margen;
  if (margen > 0)
    await db
      .prepare('INSERT INTO autorizaciones_pedido (pedido_id, autorizado, margen) VALUES (?, ?, ?)')
      .bind(id, autorizado, margen)
      .run();
  // C-CUPON-COMIDA: el cupón se aparta para ESTE pedido en un solo paso. Si otro pedido lo tomó
  // primero, este no sale con una comida que nadie pagó.
  if (
    cupon?.tipo === 'cupon_comida' &&
    !(await apartarCuponComida(db, {
      codigo: cupon.codigo,
      pedidoId: id,
      clienteId: u.id,
      cubierto: cupon.descuento,
    }))
  ) {
    await db
      .prepare(
        "UPDATE pedidos SET estado = 'cancelado', cancelado_en = datetime('now') WHERE id = ? AND estado = 'pago_pendiente'",
      )
      .bind(id)
      .run();
    throw new ErrorDatos('Ese cupón ya se usó.', 'cupon', 409);
  }
  // C-CUPON-DIVOOX: el regalo se aparta contra el presupuesto del cupón, en un solo paso. Si otro
  // pedido gastó lo último, este no sale con un descuento que ya no existe.
  if (
    cupon?.tipo === 'regalo_divoox' &&
    !(await apartarRegalo(db, {
      clienteId: u.id,
      servicio: 'comida',
      zonaId: String(rest.zona_id ?? ZONA_INICIAL),
      moneda,
      base: cupon.descuento,
      aparato,
      operacionId: id,
      pais: (await paisDeZona(db, String(rest.zona_id ?? ZONA_INICIAL))).pais,
      codigo: cupon.codigo,
      exacto: true,
    }))
  ) {
    await db
      .prepare(
        "UPDATE pedidos SET estado = 'cancelado', cancelado_en = datetime('now') WHERE id = ? AND estado = 'pago_pendiente'",
      )
      .bind(id)
      .run();
    throw new ErrorDatos(
      'Tu regalo de Divoox ya no está disponible. Revisa el total.',
      'cupon',
      409,
    );
  }
  // BRE-5d: el uso de la promoción se reserva antes que todo lo demás; si otro pedido gastó el
  // último, este no se cobra con un descuento que ya no existe y el cliente revisa el total.
  if (!(await anotarPromocion(db, id, String(rest.id), promo, desglose.descuentoRestaurante))) {
    await db
      .prepare(
        "UPDATE pedidos SET estado = 'cancelado', cancelado_en = datetime('now') WHERE id = ? AND estado = 'pago_pendiente'",
      )
      .bind(id)
      .run();
    throw new ErrorDatos('La promoción se acabó. Revisa el total.', undefined, 409);
  }
  if (usoRegalo && !(await apartarSaldo(db, id, u.id, usoRegalo))) {
    // Otro pedido usó el saldo al mismo tiempo: este no se cobra y se avisa.
    await db
      .prepare(
        "UPDATE pedidos SET estado = 'cancelado', cancelado_en = datetime('now') WHERE id = ? AND estado = 'pago_pendiente'",
      )
      .bind(id)
      .run();
    throw new ErrorDatos('Tu saldo de regalo cambió. Revisa el total.', undefined, 409);
  }
  if (descPlus)
    await db
      .prepare(
        'INSERT OR IGNORE INTO pedidos_plus (pedido_id, usuario_id, descuento) VALUES (?, ?, ?)',
      )
      .bind(id, u.id, descPlus)
      .run();
  if (cupon && cupon.tipo !== 'regalo_divoox' && cupon.tipo !== 'cupon_comida')
    await db
      .prepare(
        'INSERT OR IGNORE INTO usos_cupon (pedido_id, codigo, usuario_id, descuento) VALUES (?, ?, ?, ?)',
      )
      .bind(id, cupon.codigo, u.id, desglose.descuento)
      .run();
  await db
    .prepare('INSERT OR REPLACE INTO preferencias_entrega (pedido_id, modo) VALUES (?, ?)')
    .bind(id, recogida ? 'mano' : d.entrega)
    .run();
  if (programado)
    await db
      .prepare('UPDATE pedidos SET programado_para = ? WHERE id = ?')
      .bind(aSqlUtc(programado), id)
      .run();
  if (recogida)
    await db.prepare('INSERT OR IGNORE INTO recogidas (pedido_id) VALUES (?)').bind(id).run();
  // PIN también en la recogida en el local: el cliente lo muestra en el mostrador. BRE-7b: en la
  // recogida va siempre (el interruptor solo se ve en «En mano»; sin PIN el local no comprueba nada).
  if (recogida || (d.entrega === 'mano' && d.pin)) {
    const pin = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 9000));
    await db
      .prepare('INSERT OR REPLACE INTO pines_entrega (pedido_id, pin) VALUES (?, ?)')
      .bind(id, pin)
      .run();
  }
  await anotar(db, id, 'pago_pendiente', u.id);

  // Fase 2 · cobro directo: sin Stripe. El pedido queda confirmado para el restaurante y el
  // cliente paga al repartidor al recibir (efectivo o transferencia a su cuenta).
  if (d.metodoPago !== 'tarjeta') {
    // C-COMIDA-PAGO-RESTAURANTE: la fila del pago nace ANTES de confirmar el pedido, así ningún
    // restaurante lo ve sin ella (sin la fila correría el cobro en mano de siempre).
    if (pagoRestaurante)
      await abrirPagoComida(db, {
        pedidoId: id,
        restauranteId: String(rest.id),
        clienteId: u.id,
        moneda,
        monto: comidaACobrar,
        // C-COMIDA-VE-QUIEN-PAGA: se cobra al «Me llegó» lo que regía ahora, al pedir.
        comision: comisionRestaurante,
      });
    // C-PAGO-DIVIDIDO: el saldo se aparta ahora (la misma sentencia comprueba que alcanza). Si otro
    // pedido lo gastó mientras tanto, este no sale con un saldo que ya no existe.
    if (
      !(await guardarDividido(
        db,
        { pedidoId: id, clienteId: u.id, pais, aparato: await aparatoDe(c) },
        dividido,
      ))
    ) {
      if (pagoRestaurante) await anularPagoComida(db, id);
      await db
        .prepare(
          "UPDATE pedidos SET estado = 'cancelado', cancelado_en = datetime('now') WHERE id = ? AND estado = 'pago_pendiente'",
        )
        .bind(id)
        .run();
      throw new ErrorDatos(
        'Tu Saldo Divoox cambió mientras pedías. Revisa cómo pagas y vuelve a pedir.',
        'usarSaldoDivoox',
        409,
      );
    }
    let abierto: { pais: string; moneda: string };
    try {
      abierto = await abrirPedidoDirecto(db, {
        pedidoId: id,
        zonaId: String(rest.zona_id ?? ZONA_INICIAL),
        clienteId: u.id,
        metodo: d.metodoPago,
        // C-CIUDAD-JUEGO: los restaurantes robot del juego aceptan efectivo (solo pruebas y local).
        efectivoDeJuego:
          d.metodoPago === 'efectivo' && (await efectivoDeJuego(c.req.url, db, String(rest.id))),
      });
    } catch (e) {
      if (pagoRestaurante) await anularPagoComida(db, id);
      if (dividido.saldo > 0) await liberarSaldoViaje(db, `pedido:${id}`, 'no_abierto');
      throw e;
    }
    await anotar(db, id, 'pagado', u.id);
    await correosDePedidoPagado(c.env, db, id).catch((e: unknown) =>
      console.error('cobro directo: avisos', e),
    );
    return c.json(
      {
        pedidoId: id,
        directo: true,
        metodoPago: d.metodoPago,
        pais: abierto.pais,
        moneda: abierto.moneda,
        desglose,
        pagoComida: pagoRestaurante ? await vistaDePedido(db, id, 'cliente') : null,
      },
      201,
    );
  }

  const stripe = crearStripe(c.env.STRIPE_SECRET_KEY);
  if (!stripe) {
    // Honesto: sin llaves de Stripe no se cobra. El pedido queda sin pagar y no le llega a nadie.
    throw new ErrorDatos(
      'Los pagos todavía no están activados. Te avisamos muy pronto.',
      undefined,
      422,
    );
  }
  // Pago dentro de la app (sin salto): un PaymentIntent del cliente de Stripe de esta persona,
  // y una sesión de cliente para que la hoja de pago muestre y guarde sus tarjetas.
  const fila = await db
    .prepare('SELECT stripe_cliente FROM usuarios WHERE id = ?')
    .bind(u.id)
    .first<{ stripe_cliente: string | null }>();
  let clienteStripe = fila?.stripe_cliente ?? null;
  if (!clienteStripe) {
    const cliente = await stripe.post<{ id: string }>(
      '/customers',
      { email: u.correo, name: u.nombre, metadata: { usuario_id: u.id } },
      `cliente-${u.id}`,
    );
    clienteStripe = cliente.id;
    await db
      .prepare('UPDATE usuarios SET stripe_cliente = ? WHERE id = ?')
      .bind(clienteStripe, u.id)
      .run();
  }
  const intento = await stripe.post<{ id: string; client_secret: string }>(
    '/payment_intents',
    {
      amount: autorizado,
      currency: 'usd',
      customer: clienteStripe,
      automatic_payment_methods: { enabled: true },
      // Se AUTORIZA al pedir y se CAPTURA al entregar: si el restaurante no acepta, se anula la
      // autorización sin reembolso (Stripe no devuelve su comisión en un reembolso).
      capture_method: 'manual',
      // Obligatorio cuando la sesión del cliente permite guardar la tarjeta: sin esto, Stripe
      // se niega a pintar el formulario (y lo hace en silencio). Candado C-PAGO-FORMULARIO.
      setup_future_usage: 'off_session',
      description: `Divoox · ${String(rest.nombre)}`,
      metadata: { pedido_id: id },
    },
    `pedido-${id}`,
  );
  const funciones = {
    payment_method_save: 'enabled',
    payment_method_redisplay: 'enabled',
    payment_method_remove: 'enabled',
  };
  const sesionCliente = await stripe.post<{ client_secret: string }>('/customer_sessions', {
    customer: clienteStripe,
    components: {
      payment_element: { enabled: true, features: funciones },
      mobile_payment_element: { enabled: true, features: funciones },
    },
  });
  await db
    .prepare('UPDATE pedidos SET stripe_sesion = ?, huella_cuerpo = ? WHERE id = ?')
    .bind(intento.id, huellaCuerpo, id)
    .run();
  return c.json(
    {
      pedidoId: id,
      clientSecret: intento.client_secret,
      sesionCliente: sesionCliente.client_secret,
      clienteStripe,
      // La clave pública viaja con el cobro: la app no depende de otra consulta (que puede venir
      // vieja de la caché) para pintar el formulario de tarjeta.
      clavePublica: c.env.STRIPE_PUBLISHABLE_KEY ?? '',
      desglose,
      // C-TIENDAS-PESO-REAL: lo que queda retenido en la tarjeta (total + margen de los pesables).
      autorizado,
    },
    201,
  );
});

/**
 * Aviso de Stripe. Sin firma válida no se toca nada. Cada aviso se procesa una sola vez.
 */
pedidos.post('/stripe/aviso', async (c) => {
  const cuerpo = await c.req.text();
  // Stripe firma con un secreto distinto los avisos de la cuenta propia y los de las cuentas
  // conectadas (son dos endpoints en su panel). C-FALLOS-DINERO (F10): se aceptan los dos.
  const secretos = [c.env.STRIPE_WEBHOOK_SECRET, c.env.STRIPE_WEBHOOK_SECRET_CONECTADAS].filter(
    (s): s is string => Boolean(s),
  );
  let firmada = false;
  for (const secreto of secretos)
    if (await firmaValida(cuerpo, c.req.header('stripe-signature'), secreto)) {
      firmada = true;
      break;
    }
  if (!firmada) {
    console.error('aviso de stripe con firma inválida o sin secreto configurado');
    return c.json({ error: 'firma inválida' }, 400);
  }
  const evento = JSON.parse(cuerpo) as {
    id: string;
    type: string;
    /** En los avisos de cuentas conectadas, la cuenta a la que pertenece. */
    account?: string;
    data: { object: Record<string, unknown> };
  };
  const db = base(c);
  // C-FALLOS-CRITICOS 1 (idempotencia persistente): la marca del aviso tiene estado. Solo quien
  // la crea («procesando») procesa; «hecho» responde repetido sin tocar nada; una marca a medias
  // ajena responde 409 para que Stripe reintente más tarde; una marca a medias abandonada (el
  // servidor murió hace más de 5 minutos) se reclama y se vuelve a procesar.
  const nuevo = await db
    .prepare("INSERT OR IGNORE INTO avisos_stripe (id, tipo, estado) VALUES (?, ?, 'procesando')")
    .bind(evento.id, evento.type)
    .run();
  if (!nuevo.meta.changes) {
    const reclamada = await db
      .prepare(
        "UPDATE avisos_stripe SET recibido_en = datetime('now') WHERE id = ? AND estado = 'procesando' AND recibido_en < datetime('now', '-5 minutes')",
      )
      .bind(evento.id)
      .run();
    if (!reclamada.meta.changes) {
      const marca = await db
        .prepare('SELECT estado FROM avisos_stripe WHERE id = ?')
        .bind(evento.id)
        .first<{ estado: string }>();
      if (marca?.estado === 'procesando') return c.json({ ok: false, enCurso: true }, 409);
      return c.json({ ok: true, repetido: true });
    }
    console.error('aviso de Stripe a medias abandonado; se vuelve a procesar', evento.id);
  }

  // Si el aviso falla a medias, se suelta SU marca (solo si sigue «procesando») para que el
  // reintento de Stripe (mismo id de evento) sí lo aplique. Un aviso perdido es dinero sin acreditar.
  try {
    const obj = evento.data.object;
    // C-GEOBLOQUEO-SANCIONES: un pago autorizado o cobrado con tarjeta o facturación de un lugar
    // bloqueado (Cuba, Irán, Corea del Norte, Siria, Crimea, Donetsk, Luhansk) se anula o se devuelve
    // y no se acredita nada: ni el pedido, ni el viaje, ni la recarga.
    if (
      !evento.account &&
      (evento.type === 'payment_intent.amount_capturable_updated' ||
        evento.type === 'payment_intent.succeeded')
    ) {
      const stripe = crearStripe(c.env.STRIPE_SECRET_KEY);
      const bloqueo = stripe ? await paisBloqueadoDelPago(stripe, obj) : null;
      if (stripe && bloqueo) {
        await revertirPagoBloqueado(stripe, obj, bloqueo);
        await db
          .prepare("UPDATE avisos_stripe SET estado = 'hecho' WHERE id = ?")
          .bind(evento.id)
          .run();
        return c.json({ ok: true, bloqueado: bloqueo });
      }
    }
    if (evento.type === 'checkout.session.completed' && obj.payment_status === 'paid') {
      const pedidoId = (obj.metadata as Record<string, string> | undefined)?.pedido_id;
      const pedido = pedidoId
        ? await db
            .prepare('SELECT total, stripe_sesion, estado FROM pedidos WHERE id = ?')
            .bind(pedidoId)
            .first<{ total: number; stripe_sesion: string; estado: string }>()
        : null;
      // C-RECARGA-TARJETA-ALOJADA: la página de pago de una recarga también manda este aviso; su
      // saldo se acredita con `payment_intent.succeeded`. No es un pedido ni un error.
      const esRecarga = (obj.metadata as Record<string, string> | undefined)?.tipo === 'recarga';
      if (!pedido && esRecarga) {
        // nada que hacer aquí
      } else if (!pedido) {
        console.error('aviso de pago sin pedido conocido', pedidoId);
      } else if (
        pedido.stripe_sesion !== obj.id ||
        Number(obj.amount_total) !== Number(pedido.total)
      ) {
        console.error(
          'aviso de pago que no cuadra con el pedido',
          pedidoId,
          obj.amount_total,
          pedido.total,
        );
      } else if (pedido.estado === 'pago_pendiente') {
        await db
          .prepare(
            "UPDATE pedidos SET estado = 'pagado', pagado_en = datetime('now'), stripe_pago = ? WHERE id = ?",
          )
          .bind(String(obj.payment_intent ?? ''), pedidoId)
          .run();
        await anotar(db, pedidoId as string, 'pagado', null);
        await correosDePedidoPagado(c.env, db, pedidoId as string);
      }
    }
    // C-VIAJE-TARJETA: la tarjeta de un viaje quedó autorizada: el viaje empieza a buscar conductor.
    if (
      evento.type === 'payment_intent.amount_capturable_updated' &&
      (obj.metadata as Record<string, string> | undefined)?.viaje_id
    ) {
      const op = await autorizacionViaje(db, obj);
      if (
        op &&
        (await cambiarEstadoViaje(db, {
          operacionId: op,
          desde: 'pago_pendiente',
          hacia: 'buscando',
          actor: 'sistema',
          actorId: null,
          clave: `autorizado:${op}`,
          motivo: 'pago_autorizado',
          // C-AVISOS-VIAJE: sin aviso — la tarjeta quedó autorizada y el viaje empieza a buscar;
          // el pasajero lo está viendo en la app y su próximo aviso es «Tu conductor aceptó».
        }))
      )
        await repartirOperaciones(c.env, db, undefined, { primero: [op] }).catch((e: unknown) =>
          console.error('viajes: despacho al autorizar', e),
        );
    }
    if (evento.type === 'payment_intent.amount_capturable_updated') {
      // La tarjeta quedó AUTORIZADA por el total: el pedido pasa a pagado y se cobra al entregar.
      const pedidoId = (obj.metadata as Record<string, string> | undefined)?.pedido_id;
      const pedido = pedidoId
        ? await db
            .prepare(
              // C-TIENDAS-PESO-REAL: con pesables se autorizó el total más el margen.
              'SELECT COALESCE((SELECT a.autorizado FROM autorizaciones_pedido a WHERE a.pedido_id = p.id), p.total) AS total, p.stripe_sesion, p.estado FROM pedidos p WHERE p.id = ?',
            )
            .bind(pedidoId)
            .first<{ total: number; stripe_sesion: string; estado: string }>()
        : null;
      if (!pedido) {
        if (pedidoId) console.error('aviso de autorización sin pedido conocido', pedidoId);
      } else if (
        pedido.stripe_sesion !== obj.id ||
        Number(obj.amount_capturable) !== Number(pedido.total)
      ) {
        console.error(
          'aviso de autorización que no cuadra con el pedido',
          pedidoId,
          obj.amount_capturable,
          pedido.total,
        );
      } else if (pedido.estado === 'pago_pendiente') {
        await db.batch([
          db
            .prepare(
              "UPDATE pedidos SET estado = 'pagado', pagado_en = datetime('now'), stripe_pago = ? WHERE id = ?",
            )
            .bind(String(obj.id), pedidoId),
          db.prepare('INSERT OR IGNORE INTO cobros (pedido_id) VALUES (?)').bind(pedidoId),
        ]);
        await anotar(db, pedidoId as string, 'pagado', null);
        await correosDePedidoPagado(c.env, db, pedidoId as string);
      }
    }
    // Flex · Fase 4 (C-FIN-RECARGAS): recargas de la billetera de una empresa. Solo por este aviso
    // firmado se acredita saldo; nunca por lo que diga el navegador.
    if ((obj.metadata as Record<string, string> | undefined)?.tipo === 'recarga_empresa') {
      const meta = obj.metadata as Record<string, string>;
      if (evento.type === 'payment_intent.succeeded') {
        if (await acreditarRecargaEmpresa(c.env, db, obj))
          await avisarFinanzas(
            c.env,
            db,
            meta.empresa_id ?? '',
            `recarga:${meta.recarga_empresa_id}`,
            TEXTOS_FINANZAS.recargaAcreditada,
          );
      } else if (evento.type === 'payment_intent.payment_failed') {
        if (await recargaRechazada(db, obj))
          await avisarFinanzas(
            c.env,
            db,
            meta.empresa_id ?? '',
            `auto_fallida:${meta.recarga_empresa_id}`,
            TEXTOS_FINANZAS.recargaAutomaticaFallida,
          );
      } else if (evento.type === 'payment_intent.canceled') await recargaCancelada(db, obj);
    }
    // C-PLUS: facturas y cierre de la suscripción (nunca son pedidos).
    await avisoPlus(db, evento.type, obj as Record<string, unknown>);
    // C-TARJETAS-REGALO: la tarjeta pagada queda lista y le llega el código a quien la recibe.
    await avisoTarjetaRegalo(c.env, db, evento.type, obj as Record<string, unknown>);
    if (evento.type === 'charge.refunded') await reembolsoDeRecarga(db, obj);
    if (evento.type === 'payment_intent.succeeded') {
      // Fase 2: recarga del saldo prepago de un repartidor (nunca es un pedido).
      if ((obj.metadata as Record<string, string> | undefined)?.recarga_id)
        await acreditarRecargaStripe(db, obj, c.env);
      // C-AUTORIZACION-VENCIDA (menor 3): el cobro de reemplazo de una autorización vencida se
      // reconoce por su metadata, aunque el pedido siga apuntando al pago viejo («processing»).
      const recobro = await recobroDesdeAviso(c.env, db, obj);
      const pedidoId = recobro
        ? undefined
        : (obj.metadata as Record<string, string> | undefined)?.pedido_id;
      const pedido = pedidoId
        ? await db
            .prepare('SELECT total, stripe_sesion, estado FROM pedidos WHERE id = ?')
            .bind(pedidoId)
            .first<{ total: number; stripe_sesion: string; estado: string }>()
        : null;
      if (!pedido) {
        if (pedidoId) console.error('aviso de pago sin pedido conocido', pedidoId);
      } else if (
        pedido.stripe_sesion !== obj.id ||
        Number(obj.amount_received) !== Number(pedido.total)
      ) {
        console.error(
          'aviso de pago que no cuadra con el pedido',
          pedidoId,
          obj.amount_received,
          pedido.total,
        );
      } else if (pedido.estado === 'pago_pendiente') {
        // Cobro inmediato (sin autorización previa): se guarda ya capturado.
        await db.batch([
          db
            .prepare(
              "UPDATE pedidos SET estado = 'pagado', pagado_en = datetime('now'), stripe_pago = ? WHERE id = ?",
            )
            .bind(String(obj.id), pedidoId),
          db
            .prepare(
              "INSERT OR REPLACE INTO cobros (pedido_id, capturado_en, capturado) VALUES (?, datetime('now'), ?)",
            )
            .bind(pedidoId, Number(obj.amount_received)),
        ]);
        await anotar(db, pedidoId as string, 'pagado', null);
        await correosDePedidoPagado(c.env, db, pedidoId as string);
      } else {
        // Captura confirmada por Stripe (al entregar): queda anotada aunque el servidor ya lo supiera,
        // y cierra la liquidación si quedó a medias (C-COBRO-AL-ENTREGAR).
        await liquidarDesdeAviso(db, pedidoId as string, Number(obj.amount_received));
      }
    }
    if (evento.type === 'account.updated') {
      const activo = obj.payouts_enabled === true && obj.charges_enabled !== false ? 1 : 0;
      await db
        .prepare('UPDATE cuentas_stripe SET pagos_activos = ? WHERE stripe_cuenta = ?')
        .bind(activo, String(obj.id))
        .run();
    }
    // Fase 0: el aviso de transferencia confirma el retiro; si Stripe transfirió un retiro marcado
    // «fallido» (saldo ya devuelto) o revirtió una transferencia, se avisa al equipo.
    if (evento.type === 'transfer.created' || evento.type === 'transfer.reversed') {
      const r = await avisoDeTransferencia(db, evento.type, obj);
      if (r === 'alerta')
        for (const para of await correosEquipo(c.env, 'dinero'))
          await enviarCorreo(c.env, {
            de: 'avisos',
            para,
            asunto: `Revisar retiro: ${evento.type} ${String(obj.id ?? '')}`,
            texto: `Stripe envió ${evento.type} para la transferencia ${String(obj.id ?? '')} (${String(obj.transfer_group ?? '')}). El retiro quedó en revisión: compruébalo en Stripe antes de tocar el saldo.`,
          }).catch((e: unknown) => console.error('retiro: correo equipo', e));
    }
    // Abono fallido (el banco rechazó el depósito): se avisa a quien es el dinero y al equipo.
    if (evento.type === 'payout.failed') {
      const cuentaStripe = String(evento.account ?? '');
      const duenio = await db
        .prepare(
          'SELECT s.usuario_id, u.nombre, u.correo, u.idioma FROM cuentas_stripe s JOIN usuarios u ON u.id = s.usuario_id WHERE s.stripe_cuenta = ?',
        )
        .bind(cuentaStripe)
        .first<{ usuario_id: string; nombre: string; correo: string; idioma: string }>();
      const motivo = String(obj.failure_message ?? obj.failure_code ?? '');
      await db
        .prepare(
          'INSERT INTO abonos_fallidos (id, usuario_id, stripe_cuenta, motivo) VALUES (?, ?, ?, ?)',
        )
        .bind(nuevoId(), duenio?.usuario_id ?? null, cuentaStripe, motivo)
        .run();
      const monto = formatearDolares(
        Number(obj.amount ?? 0),
        duenio?.idioma === 'en' ? 'en' : 'es',
      );
      if (duenio) {
        await notificar(c.env, db, { id: duenio.usuario_id, app: 'restaurante' }, (i) =>
          AVISOS.abonoFallido(i, formatearDolares(Number(obj.amount ?? 0), i)),
        ).catch((e: unknown) => console.error('abono fallido: aviso', e));
        await enviarCorreo(c.env, {
          de: 'avisos',
          para: duenio.correo,
          asunto:
            duenio.idioma === 'en'
              ? `Your ${monto} payout didn’t go through`
              : `Tu abono de ${monto} no llegó al banco`,
          texto:
            duenio.idioma === 'en'
              ? `The bank rejected your ${monto} payout${motivo ? ` (${motivo})` : ''}. Open “Wallet” in your app and check your bank details; the money is still in your Divoox balance.`
              : `El banco rechazó tu abono de ${monto}${motivo ? ` (${motivo})` : ''}. Entra a «Billetera» en tu app y revisa los datos de tu cuenta bancaria; el dinero sigue en tu saldo de Divoox.`,
        }).catch((e: unknown) => console.error('abono fallido: correo', e));
      }
      for (const para of await correosEquipo(c.env, 'dinero'))
        await enviarCorreo(c.env, {
          de: 'avisos',
          para,
          asunto: `Abono fallido: ${duenio?.nombre ?? cuentaStripe} (${monto})`,
          texto: `Stripe no pudo depositar ${monto} a ${duenio?.nombre ?? 'una cuenta sin dueño en la base'} (${cuentaStripe}). Motivo: ${motivo || 'sin detalle'}. Queda en abonos_fallidos.`,
        }).catch((e: unknown) => console.error('abono fallido: correo equipo', e));
    }
    // Disputas (contracargos): se anotan con su plazo y se avisa al equipo; la evidencia se manda
    // desde el panel de Stripe (auditoría final, A.12). Nunca se tocan saldos desde aquí.
    if (evento.type.startsWith('charge.dispute.')) {
      // Flex · Fase 4: una recarga de empresa disputada retiene lo disputado (C-FIN-DISPUTAS).
      if (await disputaDeRecarga(db, evento.type, obj))
        for (const para of await correosEquipo(c.env, 'dinero'))
          if (evento.type === 'charge.dispute.created')
            await enviarCorreo(c.env, {
              de: 'avisos',
              para,
              asunto: `Disputa de una recarga de empresa (Flex): ${formatearDolares(Number(obj.amount ?? 0), 'es')}`,
              texto: `Se disputó una recarga de la billetera de una empresa. Lo disputado quedó retenido en su billetera hasta que Stripe cierre la disputa. Responder en Stripe.`,
            }).catch((e: unknown) => console.error('disputa recarga empresa: correo', e));
      const r = await registrarDisputa(db, evento.type, obj);
      if (r?.nueva)
        for (const para of await correosEquipo(c.env, 'dinero'))
          await enviarCorreo(c.env, {
            de: 'avisos',
            para,
            asunto: `Disputa abierta: ${formatearDolares(r.monto, 'es')} (${r.motivo || 'sin motivo'})`,
            texto: r.recarga
              ? `Un repartidor (${r.recarga.repartidorId}) disputó la recarga ${r.recarga.id} de su saldo prepago por ${formatearDolares(r.monto, 'es')}. Motivo: ${r.motivo || 'sin detalle'}. El saldo NO se tocó: decide qué hacer con él. Responder en Stripe antes de ${r.venceEn ?? 'la fecha que indique Stripe'}.`
              : `Un cliente disputó un cobro de ${formatearDolares(r.monto, 'es')}${r.pedidoId ? ` del pedido ${r.pedidoId}` : ''}. Motivo: ${r.motivo || 'sin detalle'}. Responder en Stripe antes de ${r.venceEn ?? 'la fecha que indique Stripe'} con la foto de entrega y la bitácora del pedido.`,
          }).catch((e: unknown) => console.error('disputa: correo equipo', e));
    }
  } catch (e) {
    await db
      .prepare("DELETE FROM avisos_stripe WHERE id = ? AND estado = 'procesando'")
      .bind(evento.id)
      .run();
    console.error('aviso de Stripe sin terminar; se deja reintentar', evento.id, evento.type, e);
    throw e;
  }
  await db.prepare("UPDATE avisos_stripe SET estado = 'hecho' WHERE id = ?").bind(evento.id).run();
  return c.json({ ok: true });
});

/**
 * Recibo al cliente y aviso al restaurante. Si el correo falla, el pedido sigue igual. Al final,
 * siempre, la aceptación automática (C-ACEPTAR-SOLO) si el restaurante la tiene encendida.
 */
async function correosDePedidoPagado(env: Env, db: D1Database, pedidoId: string) {
  try {
    await avisosDePedidoPagado(env, db, pedidoId);
  } finally {
    await aceptarSiEsAutomatico(env, db, pedidoId).catch((e: unknown) =>
      console.error('aceptación automática', pedidoId, e),
    );
  }
}

async function avisosDePedidoPagado(env: Env, db: D1Database, pedidoId: string) {
  const f = await db
    .prepare(
      `SELECT p.id, p.lineas_json, p.subtotal, p.envio, p.servicio, p.impuesto, p.propina, p.regalo, p.total, p.direccion, p.notas, p.pago_restaurante, p.moneda,
        c.correo AS cliente_correo, c.nombre AS cliente_nombre, c.idioma AS cliente_idioma,
        r.nombre AS restaurante, d.id AS dueno_id, d.correo AS dueno_correo, d.idioma AS dueno_idioma
       FROM pedidos p JOIN usuarios c ON c.id = p.cliente_id
       JOIN restaurantes r ON r.id = p.restaurante_id JOIN usuarios d ON d.id = r.dueno_id WHERE p.id = ?`,
    )
    .bind(pedidoId)
    .first<Record<string, unknown>>();
  if (!f) return;
  const lineas = JSON.parse(String(f.lineas_json)) as {
    nombreEs: string;
    nombreEn: string;
    precioCentavos: number;
    cantidad: number;
  }[];
  await reciboDePedido(env, {
    correo: String(f.cliente_correo),
    nombre: String(f.cliente_nombre),
    idioma: f.cliente_idioma === 'en' ? 'en' : 'es',
    pedidoId,
    restaurante: String(f.restaurante),
    lineas,
    subtotal: Number(f.subtotal),
    envio: Number(f.envio),
    servicio: Number(f.servicio),
    impuesto: Number(f.impuesto ?? 0),
    propina: Number(f.propina),
    regalo: Number(f.regalo),
    total: Number(f.total),
    direccion: String(f.direccion),
    moneda: String(f.moneda ?? 'USD'),
  });
  await avisoPedidoAlRestaurante(env, {
    correo: String(f.dueno_correo),
    idioma: f.dueno_idioma === 'en' ? 'en' : 'es',
    pedidoId,
    restaurante: String(f.restaurante),
    lineas,
    pagoRestaurante: Number(f.pago_restaurante),
    notas: String(f.notas ?? ''),
    moneda: String(f.moneda ?? 'USD'),
  });
  await avisoDeRegalo(env, db, pedidoId);
  await notificar(env, db, { id: String(f.dueno_id), app: 'restaurante' }, (i) => ({
    ...AVISOS.pedidoNuevo(i, pedidoId.slice(0, 8).toUpperCase()),
    datos: { pedidoId },
  }));
}

/**
 * C-REGALAR-PEDIDO: al pagarse un regalo, quien lo recibe recibe un SMS con el mensaje y el enlace
 * de seguimiento (el mismo de «Compartir seguimiento», sin dirección ni dinero). Si el SMS no está
 * encendido en ese país, no sale y el cliente puede compartir el enlace desde su pedido.
 */
export async function avisoDeRegalo(env: Env, db: D1Database, pedidoId: string) {
  const f = await db
    .prepare(
      `SELECT p.cliente_id, p.para_nombre, p.para_telefono, p.para_mensaje, c.nombre AS remitente, c.idioma, r.nombre AS restaurante
         FROM pedidos p JOIN usuarios c ON c.id = p.cliente_id JOIN restaurantes r ON r.id = p.restaurante_id
        WHERE p.id = ?`,
    )
    .bind(pedidoId)
    .first<Record<string, unknown>>();
  if (!f?.para_telefono) return false;
  const codigo = nuevoToken();
  await db
    .prepare('INSERT INTO pedidos_compartidos (huella, pedido_id, creado_por) VALUES (?, ?, ?)')
    .bind(await sha256(codigo), pedidoId, String(f.cliente_id))
    .run();
  const url = `${(env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '')}/order-status/${codigo}`;
  const de = String(f.remitente ?? '').split(' ')[0] || 'Divoox';
  const en = f.idioma === 'en';
  const m = String(f.para_mensaje ?? '');
  const mensaje = m ? (en ? ` “${m}”` : ` «${m}»`) : '';
  const texto = en
    ? `${de} sent you a gift from ${String(f.restaurante)} on Divoox.${mensaje} Track it here: ${url}`
    : `${de} te mandó un regalo de ${String(f.restaurante)} con Divoox.${mensaje} Síguelo aquí: ${url}`;
  return enviarSms(env, db, {
    usuarioId: String(f.cliente_id),
    pedidoId,
    tipo: 'regalo_destinatario',
    telefono: String(f.para_telefono),
    texto,
    textoCorto: cortoRegalo(en ? 'en' : 'es', de, String(f.restaurante), url),
  });
}

pedidos.get('/mis-pedidos', async (c) => {
  const u = exigir(c, 'cliente');
  const { results } = await base(c)
    .prepare(
      `SELECT p.*, r.nombre AS restaurante_nombre, r.imagen AS restaurante_imagen, r.categoria AS restaurante_categoria,
        -- C-CLIENTE-AUSENTE: cómo se cerró la entrega, para que la lista no diga «Entregado» si no se entregó.
        (SELECT modo FROM evidencias e WHERE e.pedido_id = p.id AND e.tipo = 'entrega') AS ev_entrega_modo
      FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
      WHERE p.cliente_id = ? AND p.estado != 'pago_pendiente'
        -- C-PENDIENTE-ABANDONADO: el que se cerró porque pidió de nuevo sin pagarlo no es un pedido.
        AND NOT EXISTS (SELECT 1 FROM bitacora_pedidos b WHERE b.pedido_id = p.id AND b.evento = 'reemplazado_sin_pagar')
      ORDER BY p.creado_en DESC LIMIT 50`,
    )
    .bind(u.id)
    .all<FilaPedido>();
  return c.json({ pedidos: results.map(aPedido) });
});

pedidos.get('/pedidos/:id', async (c) => {
  const u = exigir(c);
  const f = await base(c)
    .prepare(
      `SELECT p.*, ${CON_EVIDENCIAS}, ${CON_AJUSTE}, (SELECT pp.descuento FROM pedidos_promocion pp WHERE pp.pedido_id = p.id) AS descuento_restaurante, r.nombre AS restaurante_nombre, r.dueno_id, r.lat AS rest_lat, r.lng AS rest_lng FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ?`,
    )
    .bind(c.req.param('id'))
    .first<FilaPedido>();
  const puede =
    f &&
    (u.rol === 'admin' || f.cliente_id === u.id || f.dueno_id === u.id || f.repartidor_id === u.id);
  if (!f || !puede) throw new ErrorDatos('Ese pedido no existe.', undefined, 404);
  // C-COMIDA-VENEZUELA: un pedido en dólares fuera de EE. UU. lleva su equivalente en bolívares con
  // la tasa del día (solo informativo: el cobro y la comisión siguen en dólares).
  const db = base(c);
  // C-BS-EN-MANO: con la tasa FIJADA al crear el pedido (la misma que ve el repartidor).
  const referencia =
    f.moneda === 'USD' && f.zona_id ? await referenciaDePedido(db, f, Number(f.total)) : null;
  // Con pago al recibir: lo que se paga en mano (sin la propina), lo mismo que cobra el repartidor.
  // C-COMIDA-PAGO-RESTAURANTE: con pago directo al restaurante, en mano va solo el envío.
  const enMano =
    f.metodo_pago === 'efectivo' || f.metodo_pago === 'transferencia_repartidor'
      ? await enManoDePedido(
          db,
          f,
          Math.max(
            0,
            Number(f.total) -
              Number(f.propina ?? 0) -
              (await comidaAlRestaurante(db, String(f.id))) -
              // C-PAGO-DIVIDIDO: lo que pagó con su Saldo Divoox no se paga en mano.
              Number(f.saldo_divoox ?? 0),
          ),
        )
      : null;
  const rolPago =
    u.rol === 'admin'
      ? 'admin'
      : f.cliente_id === u.id
        ? 'cliente'
        : f.dueno_id === u.id
          ? 'restaurante'
          : 'conductor';
  return c.json({
    pedido: {
      ...aPedido(f),
      referencia,
      enMano,
      // C-PAGO-DIVIDIDO: lo que pagó con saldo y cómo se reparte lo que paga en mano.
      saldoDivoox: Number(f.saldo_divoox ?? 0),
      partes: partesConMonto(
        enMano,
        partesEnMano({
          enMano: enMano?.monto ?? 0,
          metodo: String(f.metodo_pago ?? 'tarjeta'),
          pagoMovilParte: f.pago_movil_parte == null ? null : Number(f.pago_movil_parte),
        }),
      ),
      pagoComida: await vistaDePedido(db, String(f.id), rolPago),
      // C-AGUA-RECARGA: el código solo lo ven el cliente y el equipo.
      recarga: await recargaDe(db, String(f.id)).then((r) =>
        r
          ? vistaRecarga(
              r,
              rolPago === 'admin'
                ? 'equipo'
                : rolPago === 'restaurante'
                  ? 'comercio'
                  : rolPago === 'cliente'
                    ? 'cliente'
                    : 'repartidor',
            )
          : null,
      ),
    },
  });
});

/**
 * C-PEDIR-OTRA-VEZ (29 oct 2026), como «Reorder» de DoorDash y Uber Eats: lo mismo de un pedido
 * anterior, con el precio de HOY y solo lo que sigue disponible; lo que ya no está se devuelve
 * aparte para avisarlo. No crea nada: la app lo pone en el carrito y el cliente paga como siempre.
 */
pedidos.get('/pedidos/:id/repetir', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const f = await db
    .prepare('SELECT cliente_id, restaurante_id, lineas_json FROM pedidos WHERE id = ?')
    .bind(c.req.param('id'))
    .first<FilaPedido>();
  if (!f || f.cliente_id !== u.id) throw new ErrorDatos('Ese pedido no existe.', undefined, 404);
  const rest = await db
    .prepare(
      `SELECT r.*, z.moneda AS zona_moneda FROM restaurantes r LEFT JOIN zonas z ON z.id = r.zona_id
        WHERE r.id = ? AND r.estado = 'aprobado'`,
    )
    .bind(f.restaurante_id)
    .first<Record<string, unknown>>();
  if (!rest) throw new ErrorDatos('Este comercio ya no está disponible.', undefined, 404);
  const esTienda = String(rest.tipo_comercio ?? 'restaurante') !== 'restaurante';
  type Preferencia = { sustitucion?: Sustitucion; reemplazo?: { platoId: string } };
  const viejas = lineasDe(f) as (ReturnType<typeof lineasDe>[number] &
    Preferencia & {
      original?: Preferencia & {
        platoId: string;
        nombreEs?: string;
        nombreEn?: string;
        opciones?: { id: string }[];
      };
    })[];
  const lineas: Awaited<ReturnType<typeof lineasDeRestaurante>> = [];
  const faltan: { nombreEs: string; nombreEn: string }[] = [];
  for (const v of viejas) {
    const deLinea = (opciones: { id: string }[] | undefined) => ({
      cantidad: v.cantidad,
      opciones: (opciones ?? []).map((o) => o.id),
      nota: v.nota,
    });
    /** El producto con su preferencia; sin el reemplazo elegido (agotado o inválido), la de siempre. */
    const con = (platoId: string, p: Preferencia, base = deLinea(v.opciones)) => {
      // ETP-4x: un reemplazo que apunta al mismo producto (pedidos de antes del arreglo) no cuenta.
      const valido =
        p.sustitucion === 'especifico' && p.reemplazo && p.reemplazo.platoId !== platoId;
      return [
        ...(valido
          ? [{ ...base, platoId, sustitucion: p.sustitucion, reemplazoId: p.reemplazo!.platoId }]
          : []),
        {
          ...base,
          platoId,
          sustitucion: p.sustitucion === 'especifico' ? undefined : p.sustitucion,
        },
      ];
    };
    // ETP-4y: si la línea viene de un reemplazo, primero el producto que se pidió (con lo que el
    // cliente eligió), después el reemplazo que llegó; si ninguno está, «faltan».
    const intentos = [
      ...(v.original ? con(v.original.platoId, v.original, deLinea(v.original.opciones)) : []),
      ...con(v.platoId, v),
    ];
    let hecha = false;
    for (const pedida of intentos) {
      try {
        const [l] = esTienda
          ? await lineasDeTienda(c, rest, [pedida])
          : await lineasDeRestaurante(db, rest, [pedida]);
        if (l) lineas.push(l);
        hecha = true;
        break;
      } catch (e) {
        if (!(e instanceof ErrorDatos)) throw e;
      }
    }
    // LAN-5: lo que falta es lo que el cliente pidió (el original), no el reemplazo que llegó.
    if (!hecha)
      faltan.push({
        nombreEs: v.original?.nombreEs ?? v.nombreEs,
        nombreEn: v.original?.nombreEn ?? v.nombreEn,
      });
  }
  // Fotos de los platos (las de las tiendas ya vienen en la línea).
  const sinFoto = lineas.filter((l) => !('imagen' in l)).map((l) => l.platoId);
  const fotos = new Map<string, string | null>();
  if (sinFoto.length) {
    const { results } = await db
      .prepare('SELECT id, imagen FROM platos WHERE id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(sinFoto))
      .all<{ id: string; imagen: string | null }>();
    for (const r of results) fotos.set(r.id, r.imagen);
  }
  return c.json({
    restaurante: {
      id: String(rest.id),
      nombre: String(rest.nombre),
      plan: String(rest.plan ?? 'inicial'),
      lat: rest.lat == null ? null : Number(rest.lat),
      lng: rest.lng == null ? null : Number(rest.lng),
      moneda: String(rest.zona_moneda ?? 'USD'),
      esTienda,
      abierto: Number(rest.abierto) === 1,
    },
    lineas: lineas.map((l) => ({ imagen: fotos.get(l.platoId) ?? null, ...l })),
    faltan,
  });
});

/** El cliente decide qué hacer con el plato agotado. */
pedidos.post('/pedidos/:id/ajuste', async (c) => {
  const u = exigir(c, 'cliente');
  const { decision, platoId } = await leerCuerpo(
    c,
    z.object({
      decision: z.enum(['quitar', 'cancelar', 'reemplazar']),
      platoId: z.string().min(1).max(64).optional(),
    }),
  );
  const f = await base(c)
    .prepare('SELECT cliente_id FROM pedidos WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ cliente_id: string }>();
  if (!f || f.cliente_id !== u.id) throw new ErrorDatos('Ese pedido no existe.', undefined, 404);
  const r = await aplicarAjuste(c.env, base(c), c.req.param('id'), decision, u.id, platoId);
  return c.json({ ok: true, ...r });
});

// ======================= Tarjetas guardadas (Mi cuenta) =======================

type MetodoStripe = {
  id: string;
  customer: string | null;
  card?: { brand: string; last4: string; exp_month: number; exp_year: number };
};

/** Las tarjetas que la persona guardó en Stripe (Divoox nunca ve el número completo). */
pedidos.get('/mis-tarjetas', async (c) => {
  const u = exigir(c, 'cliente');
  const stripe = crearStripe(c.env.STRIPE_SECRET_KEY);
  const fila = await base(c)
    .prepare('SELECT stripe_cliente FROM usuarios WHERE id = ?')
    .bind(u.id)
    .first<{ stripe_cliente: string | null }>();
  if (!stripe || !fila?.stripe_cliente) return c.json({ tarjetas: [] });
  const r = await stripe.get<{ data: MetodoStripe[] }>(
    `/customers/${fila.stripe_cliente}/payment_methods`,
    { type: 'card', limit: 20 },
  );
  return c.json({
    tarjetas: r.data
      .filter((m) => m.card)
      .map((m) => ({
        id: m.id,
        marca: m.card?.brand ?? '',
        ultimos4: m.card?.last4 ?? '',
        vence: `${String(m.card?.exp_month ?? '').padStart(2, '0')}/${String(m.card?.exp_year ?? '').slice(-2)}`,
      })),
  });
});

/** Quitar una tarjeta guardada: solo si es de esta persona. */
pedidos.post('/mis-tarjetas/:id/quitar', async (c) => {
  const u = exigir(c, 'cliente');
  const stripe = crearStripe(c.env.STRIPE_SECRET_KEY);
  if (!stripe) throw new ErrorDatos('Los pagos no están disponibles ahora.', undefined, 503);
  const id = c.req.param('id');
  if (!/^pm_[A-Za-z0-9]+$/.test(id)) throw new ErrorDatos('Esa tarjeta no existe.', undefined, 404);
  const fila = await base(c)
    .prepare('SELECT stripe_cliente FROM usuarios WHERE id = ?')
    .bind(u.id)
    .first<{ stripe_cliente: string | null }>();
  const metodo = await stripe.get<MetodoStripe>(`/payment_methods/${id}`).catch(() => null);
  if (!metodo || !fila?.stripe_cliente || metodo.customer !== fila.stripe_cliente)
    throw new ErrorDatos('Esa tarjeta no existe.', undefined, 404);
  await stripe.post(`/payment_methods/${id}/detach`, {});
  return c.json({ ok: true });
});

/**
 * Cambio de dirección por el cliente (como permiten los grandes): se recalcula la cobertura, el
 * envío y el total; si el total cambia, el cliente tiene que aceptar el nuevo antes de aplicarlo.
 * Solo antes de que el repartidor salga del restaurante y nunca en una recogida en el local.
 */
pedidos.patch('/pedidos/:id/direccion', async (c) => {
  const u = exigir(c, 'cliente');
  const d = await leerCuerpo(
    c,
    z.object({
      direccion: z.string().trim().min(5, { error: 'Escribe la dirección de entrega.' }).max(200),
      lat: z.number().min(-90).max(90).nullable().default(null),
      lng: z.number().min(-180).max(180).nullable().default(null),
      apto: z.string().trim().max(60).default(''),
      referencia: z.string().trim().max(160).default(''),
      aceptarTotal: z.boolean().default(false),
    }),
  );
  // C-FOTO-PUERTA: la dirección tal como se escribió (sin el apartamento) decide de nuevo con qué
  // dirección guardada queda enlazado el pedido.
  // C-GEOBLOQUEO-SANCIONES: cambiar la entrega a Cuba (o a otro lugar bloqueado) tampoco se puede.
  exigirDireccionPermitida({ direccion: d.direccion, lat: d.lat, lng: d.lng });
  const direccionSinApto = d.direccion;
  // C-DIRECCION-APTO: el apartamento nuevo se suma a la dirección, como al pedir.
  if (d.apto) d.direccion = `${d.direccion} · ${d.apto.replace(/\s+/g, ' ')}`;
  // C-PUNTO-EXACTO: y la referencia, igual.
  d.direccion = direccionConReferencia(d.direccion, d.referencia);
  const db = base(c);
  const id = c.req.param('id');
  const f = await db
    .prepare(
      `SELECT p.*, r.lat AS rest_lat, r.lng AS rest_lng, (SELECT 1 FROM recogidas rc WHERE rc.pedido_id = p.id) AS recogida FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ? AND p.cliente_id = ?`,
    )
    .bind(id, u.id)
    .first<FilaPedido>();
  if (!f) throw new ErrorDatos('Ese pedido no existe.', undefined, 404);
  if (f.recogida)
    throw new ErrorDatos('Este pedido se recoge en el local: no lleva dirección.', undefined, 409);
  // C-AGUA-RECARGA: el repartidor busca los vacíos en esa puerta y los devuelve ahí.
  if (await db.prepare('SELECT 1 FROM recargas_pedido WHERE pedido_id = ?').bind(id).first())
    throw new ErrorDatos(
      'En la recarga, tus botellones se buscan y se devuelven en la misma dirección: no se puede cambiar. Cancela y pide de nuevo.',
      undefined,
      409,
    );
  if (!['pago_pendiente', 'pagado', 'aceptado', 'listo'].includes(String(f.estado)))
    throw new ErrorDatos(
      'El repartidor ya salió con tu pedido: ya no se puede cambiar la dirección. Escríbele por el chat.',
      undefined,
      409,
    );
  const km =
    d.lat != null && d.lng != null && f.rest_lat != null && f.rest_lng != null
      ? distanciaKm(
          { lat: d.lat, lng: d.lng },
          { lat: Number(f.rest_lat), lng: Number(f.rest_lng) },
        )
      : null;
  if (km != null && km > 25)
    throw new ErrorDatos(
      'Esa dirección está fuera del área de entrega de este restaurante.',
      'direccion',
      409,
    );
  await exigirCobertura(db, String(f.zona_id ?? ZONA_INICIAL), d.lat, d.lng);
  const config = tarifasDelPedido(f) ?? (await leerConfigDinero(db));
  const lineas = lineasDe(f);
  const promo = await promocionDelPedido(db, id);
  // C-DESCUENTOS-RECALCULO (BRE-5c): el cupón, Plus y el saldo de regalo siguen al mudarse.
  const descuentos = await recalcularConDescuentos(
    db,
    { id, cupon: f.cupon, descuento: f.descuento },
    {
      lineas,
      plan: String(f.plan) as Plan,
      propina: Number(f.propina),
      distanciaKm: km,
      config,
      regalo: Number(f.regalo ?? 0),
      // C-COMISION-10-13: la comisión que regía cuando se pidió (el pago directo la deja en 0).
      comisionRestaurantePb: (
        await comisionDelComercio(db, String(f.restaurante_id), momentoDelPedido(f.creado_en))
      ).pb,
    },
    promo,
  );
  const desglose = descuentos.desglose;
  const nuevoTotal = desglose.totalCliente;
  if (nuevoTotal !== Number(f.total) && !d.aceptarTotal)
    return c.json(
      {
        error: 'El envío cambia con la nueva dirección. Acepta el nuevo total para aplicarla.',
        campo: 'total',
        totalActual: Number(f.total),
        nuevoTotal,
        envio: desglose.envio,
      },
      409,
    );
  // El cobro (autorizado y no capturado, o todavía sin confirmar) se actualiza en Stripe ANTES de
  // tocar nada. C-FALLOS-DINERO (F7): antes del pago el intento vive en stripe_sesion; si Stripe
  // rechaza el nuevo monto, la dirección no cambia y se responde 409, nunca 500.
  const intento = String(f.stripe_pago ?? f.stripe_sesion ?? '');
  // C-TIENDAS-PESO-REAL: el margen de los pesables sigue retenido encima del total nuevo.
  const margenPeso = Number(
    (
      await db
        .prepare('SELECT margen FROM autorizaciones_pedido WHERE pedido_id = ?')
        .bind(id)
        .first<{ margen: number }>()
    )?.margen ?? 0,
  );
  // SIG-3x: lo autorizado en la base solo se mueve si Stripe aceptó el monto nuevo; si no, sigue
  // siendo lo que Stripe tiene retenido (el techo real de lo que se puede capturar).
  let stripeActualizado = false;
  // LAN-2 (C-DIRECCION-REAUTORIZA): el intento que se cobra pasa a ser otro si hubo que reautorizar.
  let intentoNuevo: string | null = null;
  const noSePudo = () =>
    new ErrorDatos(
      'No pudimos actualizar el cobro con el nuevo total. La dirección no cambió; intenta de nuevo.',
      'total',
      409,
    );
  if (nuevoTotal !== Number(f.total) && intento.startsWith('pi_')) {
    const stripe = crearStripe(c.env.STRIPE_SECRET_KEY);
    const monto = nuevoTotal + margenPeso;
    if (stripe && !f.stripe_pago) {
      // Todavía sin pagar: el intento se puede cambiar de monto.
      try {
        await stripe.post(`/payment_intents/${intento}`, { amount: monto });
        stripeActualizado = true;
      } catch (e) {
        console.error('cambio de dirección: Stripe no aceptó el nuevo monto', id, e);
        throw noSePudo();
      }
    } else if (stripe) {
      // LAN-2 (comprobado con Stripe de prueba el 3 nov): con la tarjeta ya AUTORIZADA, Stripe no
      // deja cambiar el monto («status of requires_capture»). Si el total baja, no se toca: al
      // entregar se captura el total menor y el resto se libera. Si sube, se autoriza el total nuevo
      // con la tarjeta guardada (sin pedirla otra vez) y solo entonces se anula la autorización
      // vieja: el cliente nunca queda con dos retenciones ni el pedido sin autorización.
      const retenido = Number(
        (
          await db
            .prepare('SELECT autorizado FROM autorizaciones_pedido WHERE pedido_id = ?')
            .bind(id)
            .first<{ autorizado: number }>()
        )?.autorizado ?? f.total,
      );
      if (monto > retenido) {
        const viejo = await stripe
          .get<{ status?: string; payment_method?: string | null; customer?: string | null }>(
            `/payment_intents/${intento}`,
          )
          .catch((e: unknown) => {
            console.error('cambio de dirección: no se pudo leer la autorización', id, e);
            return null;
          });
        if (viejo?.status !== 'requires_capture' || !viejo.payment_method || !viejo.customer)
          throw noSePudo();
        let nuevo: { id?: string; status?: string };
        try {
          nuevo = await stripe.post<{ id?: string; status?: string }>(
            '/payment_intents',
            {
              amount: monto,
              currency: 'usd',
              customer: viejo.customer,
              payment_method: viejo.payment_method,
              off_session: true,
              confirm: true,
              capture_method: 'manual',
              description: 'Divoox · cambio de dirección',
              metadata: { pedido_id: id, reautoriza: intento },
            },
            // LAN-2x: una clave por intento. Stripe guarda 24 h la primera respuesta de una clave
            // (también un error o un «requires_action»): con una clave fija, «intenta de nuevo»
            // repetiría el mismo fallo. Es la lección de las capturas (liquidaciones.ts).
            `reautoriza-${id}-${monto}-${crypto.randomUUID().slice(0, 8)}`,
          );
        } catch (e) {
          console.error('cambio de dirección: la tarjeta no autorizó el total nuevo', id, e);
          // Sin respuesta no se sabe si Stripe retuvo: queda a la vista del equipo (vence a los 7 días).
          if (!(e instanceof ErrorStripe))
            await guardarError(db, 'PATCH', `/pedidos/${id}/direccion`, e).catch(() => undefined);
          throw noSePudo();
        }
        if (nuevo.status !== 'requires_capture' || !nuevo.id) {
          console.error('cambio de dirección: autorización nueva sin retener', id, nuevo.status);
          if (nuevo.id)
            await stripe
              .post(`/payment_intents/${nuevo.id}/cancel`, {}, `anula-${nuevo.id}`)
              .catch((e: unknown) => console.error('cambio de dirección: anular la nueva', e));
          throw noSePudo();
        }
        intentoNuevo = nuevo.id;
        stripeActualizado = true;
      }
    }
  }
  // LAN-2x: dirección, total y autorización en UNA sola sentencia. Con reautorización, solo si el
  // pedido sigue apuntando a la autorización que se reemplazó: si otro cambio ganó la carrera, esta
  // no escribe nada, se anula la autorización nueva y se responde 409.
  const escrito = await db
    .prepare(
      `UPDATE pedidos SET direccion = ?,
         -- C-FOTO-PUERTA: al cambiar el destino, el pedido deja las fotos de la puerta anterior y toma
         -- las de la dirección guardada nueva (o ninguna). Un regalo nunca se enlaza.
         direccion_id = CASE WHEN para_nombre <> '' THEN NULL ELSE (SELECT dc.id FROM direcciones_cliente dc
           WHERE dc.usuario_id = pedidos.cliente_id AND lower(dc.direccion) = lower(?) LIMIT 1) END,
         apto = ?, lat = ?, lng = ?, distancia_km = ?, envio = ?, servicio = ?, total = ?, descuento = ?, pago_repartidor = ?, complemento = ?, ganancia = ?, pago_restaurante = ?,
         stripe_pago = COALESCE(?, stripe_pago), stripe_sesion = COALESCE(?, stripe_sesion)
       WHERE id = ? AND (? IS NULL OR stripe_pago = ?)`,
    )
    .bind(
      d.direccion,
      direccionSinApto.trim(),
      d.apto,
      d.lat,
      d.lng,
      km,
      desglose.envio,
      desglose.servicio,
      nuevoTotal,
      desglose.descuento,
      desglose.pagoRepartidor,
      desglose.complementoRepartidor,
      desglose.gananciaPlataforma,
      desglose.pagoRestaurante,
      intentoNuevo,
      intentoNuevo,
      id,
      intentoNuevo ? intento : null,
      intento,
    )
    .run();
  const stripeCobro = crearStripe(c.env.STRIPE_SECRET_KEY);
  if (!escrito.meta.changes) {
    if (intentoNuevo)
      await stripeCobro
        ?.post(`/payment_intents/${intentoNuevo}/cancel`, {}, `anula-${intentoNuevo}`)
        .catch((e: unknown) =>
          guardarError(db, 'PATCH', `/pedidos/${id}/direccion`, e).catch(() => undefined),
        );
    throw noSePudo();
  }
  await db.batch([
    ...guardarDescuentos(db, id, descuentos),
    ...(stripeActualizado
      ? [
          db
            .prepare('UPDATE autorizaciones_pedido SET autorizado = ? + margen WHERE pedido_id = ?')
            .bind(nuevoTotal, id),
        ]
      : []),
  ]);
  // La autorización vieja se suelta DESPUÉS de que el pedido ya apunta a la nueva (nunca queda un
  // pedido apuntando a una autorización anulada). Queda anotada para que la conciliación compruebe
  // en Stripe que quedó anulada; si no se pudo, se ve en los errores del servidor.
  if (intentoNuevo) {
    // LAN-2z: un registro por autorización reemplazada (la bitácora admite un evento por pedido y
    // nombre): con dos cambios seguidos, la conciliación revisa en Stripe las DOS anuladas.
    await anotarEvento(db, id, `cobro_reautorizado:${intento}`, `${intento}>${intentoNuevo}`);
    await stripeCobro
      ?.post(`/payment_intents/${intento}/cancel`, {}, `anula-${intento}`)
      .catch((e: unknown) =>
        guardarError(
          db,
          'PATCH',
          `/pedidos/${id}/direccion`,
          new Error(
            `No se pudo anular la autorización vieja ${intento} del pedido ${id} (vence sola a los 7 días): ${e instanceof Error ? e.message : String(e)}`,
          ),
        ).catch(() => undefined),
      );
  }
  // C-PROMO-RESTAURANTE: con «envío gratis», lo que paga el restaurante sigue al envío nuevo.
  if (promo)
    await db
      .prepare('UPDATE pedidos_promocion SET descuento = ? WHERE pedido_id = ?')
      .bind(desglose.descuentoRestaurante, id)
      .run();
  await anotarEvento(db, id, 'direccion_cambiada', d.direccion);
  // El repartidor asignado se entera en el momento (C-REPARTIDOR-GRANDES).
  const asignado = await db
    .prepare(
      'SELECT p.repartidor_id, u.idioma FROM pedidos p JOIN usuarios u ON u.id = p.repartidor_id WHERE p.id = ?',
    )
    .bind(id)
    .first<{ repartidor_id: string; idioma: string }>();
  if (asignado)
    await notificar(c.env, db, { id: asignado.repartidor_id, app: 'repartidor' }, (i) => ({
      ...AVISOS.repDireccion(i, d.direccion),
      datos: { pedidoId: id },
    })).catch((e: unknown) => console.error('aviso dirección al repartidor', e));
  return c.json({ ok: true, total: nuevoTotal, envio: desglose.envio });
});

/**
 * Propina después de entregar: se cobra aparte con la tarjeta guardada (sin que el cliente la
 * vuelva a escribir) y va entera al repartidor. Una sola vez por pedido, hasta 7 días después.
 */
pedidos.post('/pedidos/:id/propina', async (c) => {
  const u = exigir(c, 'cliente');
  const { centavos } = await leerCuerpo(
    c,
    z.object({ centavos: z.number().int().min(1).max(100_000_000) }),
  );
  const db = base(c);
  const id = c.req.param('id');
  // C-TOPES-PAIS: mínimo y máximo de la propina posterior, los del país del pedido.
  const zonaPed = await db
    .prepare('SELECT zona_id FROM pedidos WHERE id = ? AND cliente_id = ?')
    .bind(id, u.id)
    .first<{ zona_id: string }>();
  if (zonaPed) {
    const { topes } = await topesDeZona(db, zonaPed.zona_id);
    if (!topes || centavos < topes.propinaExtraMin || centavos > topes.propinaExtraMax)
      throw new ErrorDatos('Esa propina está fuera de lo permitido.', 'centavos', 400);
  }
  const f = await db
    .prepare(
      `SELECT p.*, (SELECT centavos FROM propinas_extra px WHERE px.pedido_id = p.id) AS propina_extra, u.stripe_cliente
       FROM pedidos p JOIN usuarios u ON u.id = p.cliente_id WHERE p.id = ? AND p.cliente_id = ?`,
    )
    .bind(id, u.id)
    .first<FilaPedido>();
  if (!f) throw new ErrorDatos('Ese pedido no existe.', undefined, 404);
  if (String(f.estado) !== 'entregado' || !f.repartidor_id)
    throw new ErrorDatos(
      'La propina extra se agrega cuando el pedido ya fue entregado.',
      undefined,
      409,
    );
  if (f.propina_extra != null)
    throw new ErrorDatos('Ya agregaste una propina a este pedido.', undefined, 409);
  // Un pedido pagado en mano no tiene tarjeta guardada: la propina se le da al repartidor en mano.
  if (String(f.metodo_pago ?? 'tarjeta') !== 'tarjeta' || !f.stripe_pago)
    throw new ErrorDatos(
      'La propina extra con tarjeta es solo para pedidos pagados con tarjeta.',
      undefined,
      409,
    );
  const entregado = Date.parse(`${String(f.entregado_en).replace(' ', 'T')}Z`);
  if (Date.now() - entregado > 7 * 86_400_000)
    throw new ErrorDatos(
      'La propina extra se puede agregar hasta 7 días después de la entrega.',
      undefined,
      409,
    );
  const stripe = crearStripe(c.env.STRIPE_SECRET_KEY);
  if (!stripe)
    throw new ErrorDatos(
      'Los pagos todavía no están activados. Te avisamos muy pronto.',
      undefined,
      422,
    );
  // La tarjeta con la que pagó, guardada en su cliente de Stripe.
  const original = await stripe.get<{ payment_method?: string | null }>(
    `/payment_intents/${String(f.stripe_pago)}`,
  );
  if (!original.payment_method || !f.stripe_cliente)
    throw new ErrorDatos(
      'No encontramos una tarjeta guardada para cobrar la propina.',
      undefined,
      409,
    );
  let cobro: { id: string; status?: string };
  try {
    cobro = await stripe.post<{ id: string; status?: string }>(
      '/payment_intents',
      {
        amount: centavos,
        currency: 'usd',
        customer: String(f.stripe_cliente),
        payment_method: original.payment_method,
        off_session: true,
        confirm: true,
        description: `Divoox · propina extra`,
        metadata: { pedido_id: id, propina_extra: '1' },
      },
      `propina-${id}`,
    );
  } catch (e) {
    console.error('propina extra', e);
    throw new ErrorDatos(
      'No pudimos cobrar la propina con tu tarjeta guardada. Intenta más tarde.',
      undefined,
      409,
    );
  }
  // C-FALLOS-CRITICOS 3: el movimiento al repartidor solo existe si Stripe confirmó el cobro.
  if (cobro.status !== 'succeeded') {
    console.error('propina extra: Stripe no confirmó el cobro', id, cobro.id, cobro.status);
    throw new ErrorDatos(
      'No pudimos cobrar la propina con tu tarjeta guardada. Intenta más tarde.',
      undefined,
      409,
    );
  }
  await db.batch([
    db
      .prepare('INSERT INTO propinas_extra (pedido_id, centavos, stripe_pago) VALUES (?, ?, ?)')
      .bind(id, centavos, cobro.id),
    db
      .prepare(
        // La referencia lleva el pedido: así la leen las ganancias y la campana del repartidor.
        "INSERT INTO movimientos (id, usuario_id, pedido_id, monto, concepto, referencia) VALUES (?, ?, ?, ?, 'ajuste', 'propina-extra-' || ?)",
      )
      .bind(nuevoId(), String(f.repartidor_id), id, centavos, id),
  ]);
  await notificar(c.env, db, { id: String(f.repartidor_id), app: 'repartidor' }, (i) =>
    AVISOS.propinaExtra(
      i,
      // C-MONEDA-RECORRIDO: en la moneda del pedido (con tarjeta hoy siempre es USD).
      formatearMonto(centavos, String(f.moneda ?? 'USD'), i),
    ),
  ).catch((e: unknown) => console.error('propina extra: aviso', e));
  return c.json({ ok: true, centavos });
});
