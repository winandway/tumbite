import { liberarSaldoViaje } from './saldoCliente';
import { operacionDePedido } from './pagoDividido';
import { avisarPasoComida } from './avisosComida';
import { avisarGruposVencidos } from './rutas/grupos';
import { actualizarTurnos } from './rutas/turnos';
import { correosEquipo } from './avisosEquipo';
import { cerrarReservasPorCancelacion } from './internacional/cobroDirecto';
import { registrarPerdidaComida } from './internacional/pagoLocal';
import { alCancelarPedido } from './internacional/pagoComida';
import { enviarCorreo } from './correo';
import type { Env } from './env';
import { anotar } from './historial';
import { notificar } from './notificaciones';
import { ErrorStripe, crearStripe, type Stripe } from './stripe';
import { guardarError } from './errores';
import { ErrorDatos } from './validar';
import { aceptarSiEsAutomatico } from './rutas/operacion';
import { aplicarAjuste } from './rutas/pedidos';

/**
 * El Manager de Divoox, fase de reglas (sin IA y sin costo): vigila que ningún pedido pagado
 * se quede olvidado. Corre en el reloj externo y también cada vez que el cliente mira su
 * seguimiento (la app pregunta cada pocos segundos), así no depende de que el reloj sea puntual.
 * Candado C-MANAGER-1.
 */
export const REGLAS = {
  /** Minutos sin que el restaurante acepte: primer recordatorio. */
  recordatorio1: 1,
  /** Segundo recordatorio. */
  recordatorio2: 3,
  /** Cancelación con devolución automática del dinero. */
  cancelar: 6,
  /** Minutos sin señal del repartidor (con pedido y sin llegar): solo avisa, nunca se lo quita. */
  repartidorPerdido: 10,
  /** Minutos que tiene el cliente para decidir sobre un plato agotado; después se quita solo. */
  ajusteSinRespuesta: 5,
  /** Minutos desde que el restaurante aceptó sin que ningún repartidor tome el pedido. */
  sinRepartidor: 5,
} as const;

/** Anota un evento del Manager; devuelve false si ya estaba (así el aviso no se repite). */
export async function anotarEvento(
  db: D1Database,
  pedidoId: string,
  evento: string,
  detalle = '',
): Promise<boolean> {
  const r = await db
    .prepare('INSERT OR IGNORE INTO bitacora_pedidos (pedido_id, evento, detalle) VALUES (?, ?, ?)')
    .bind(pedidoId, evento, detalle)
    .run();
  return Boolean(r.meta.changes);
}

/**
 * La única forma de cancelar un pedido cobrado: primero lo aparta (nadie más lo puede aceptar),
 * después devuelve el dinero en Stripe y, si Stripe falla, lo deja como estaba y avisa del error.
 * Nunca queda un pedido cancelado con el dinero sin devolver.
 */
/**
 * ¿Stripe ya devolvió el dinero de este pago? Se consulta tras un error (p. ej. respuesta perdida).
 * Autorizado: el cobro quedó anulado. Capturado: existe un reembolso que no falló. Si la consulta
 * misma falla, se responde «no»: el pedido vuelve a su estado y reintentar es seguro (misma clave).
 */
async function devolucionHecha(
  stripe: Stripe,
  pi: string,
  soloAutorizado: boolean,
): Promise<boolean> {
  try {
    if (soloAutorizado) {
      const r = await stripe.get<{ status?: string }>(`/payment_intents/${pi}`);
      return r.status === 'canceled';
    }
    const r = await stripe.get<{ data?: { status?: string }[] }>('/refunds', {
      payment_intent: pi,
      limit: 10,
    });
    return (r.data ?? []).some((x) => x.status !== 'failed' && x.status !== 'canceled');
  } catch {
    return false;
  }
}

export async function cancelarConReembolso(
  env: Env,
  db: D1Database,
  pedidoId: string,
  p: { desde: string[]; actorId: string | null; restauranteId?: string; clienteId?: string },
): Promise<boolean> {
  const filtros = [
    p.restauranteId ? ' AND restaurante_id = ?' : '',
    p.clienteId ? ' AND cliente_id = ?' : '',
  ].join('');
  const extra = [p.restauranteId, p.clienteId].filter((x): x is string => Boolean(x));
  const antes = await db
    .prepare(
      `SELECT estado, stripe_pago, stripe_sesion FROM pedidos WHERE id = ?${filtros} AND estado IN (${p.desde.map(() => '?').join(',')})`,
    )
    .bind(pedidoId, ...extra, ...p.desde)
    .first<{ estado: string; stripe_pago: string | null; stripe_sesion: string | null }>();
  if (!antes) return false;
  const apartado = await db
    .prepare(
      "UPDATE pedidos SET estado = 'cancelado', cancelado_en = datetime('now') WHERE id = ? AND estado = ?",
    )
    .bind(pedidoId, antes.estado)
    .run();
  if (!apartado.meta.changes) return false;
  // C-FALLOS-CRITICOS 2: antes del aviso de Stripe el pago vive en stripe_sesion (el PaymentIntent
  // recién creado). También se anula, para que la tarjeta no quede retenida por un pedido cancelado.
  const intento =
    antes.stripe_pago ||
    (antes.estado === 'pago_pendiente' && env.STRIPE_SECRET_KEY ? antes.stripe_sesion : null);
  if (intento) {
    const stripe = crearStripe(env.STRIPE_SECRET_KEY);
    const cobro = await db
      .prepare('SELECT capturado_en FROM cobros WHERE pedido_id = ?')
      .bind(pedidoId)
      .first<{ capturado_en: string | null }>();
    const soloAutorizado = !antes.stripe_pago || Boolean(cobro && !cobro.capturado_en);
    try {
      if (!stripe) throw new Error('Stripe no está configurado');
      if (soloAutorizado) {
        // Solo autorizado: se anula la autorización. Sin reembolso y sin comisión de Stripe.
        await stripe.post(`/payment_intents/${intento}/cancel`, {}, `anular-${pedidoId}`);
        await db
          .prepare("UPDATE cobros SET cancelado_en = datetime('now') WHERE pedido_id = ?")
          .bind(pedidoId)
          .run();
      } else {
        await stripe.post(
          '/refunds',
          { payment_intent: intento, metadata: { pedido_id: pedidoId } },
          `reembolso-${pedidoId}`,
        );
      }
    } catch (e) {
      // Candado C-ANULACION-VERIFICADA (Fase 0): una respuesta perdida no es un «no». Antes de
      // revivir el pedido se le pregunta a Stripe si la anulación o el reembolso SÍ ocurrieron.
      if (stripe && (await devolucionHecha(stripe, intento, soloAutorizado))) {
        console.error(
          'manager: Stripe sí devolvió el dinero aunque la respuesta se perdió',
          pedidoId,
          e,
        );
        if (soloAutorizado)
          await db
            .prepare("UPDATE cobros SET cancelado_en = datetime('now') WHERE pedido_id = ?")
            .bind(pedidoId)
            .run();
        await anotar(db, pedidoId, 'cancelado', p.actorId);
        return true;
      }
      await db
        .prepare(
          "UPDATE pedidos SET estado = ?, cancelado_en = NULL WHERE id = ? AND estado = 'cancelado'",
        )
        .bind(antes.estado, pedidoId)
        .run();
      console.error('manager: no se pudo devolver el dinero', pedidoId, e);
      throw new ErrorDatos(
        'No se pudo devolver el dinero ahora mismo. Intenta otra vez en un momento o escríbenos.',
        undefined,
        422,
      );
    }
  }
  // C-RESERVA-VIAJE-DEVUELTA: si esto falla, queda en el registro de errores (nunca solo en la
  // consola) y el reloj lo termina en su próxima pasada (reparación de reservas colgadas).
  await cerrarReservasPorCancelacion(db, pedidoId).catch(async (e: unknown) => {
    console.error('cancelación: cerrar reservas', e);
    await guardarError(db, 'CANCELAR', `reservas:${pedidoId}`, e).catch(() => undefined);
  });
  // C-PAGO-DIVIDIDO: el Saldo Divoox apartado vuelve entero al cliente (si esto falla, el reloj lo
  // devuelve en su próxima pasada: barrerSaldos).
  await liberarSaldoViaje(db, operacionDePedido(pedidoId), 'cancelado').catch((e: unknown) =>
    console.error('cancelación: devolver el saldo', e),
  );
  // C-COMIDA-PAGO-RESTAURANTE: si el cliente ya le había pagado la comida al restaurante, la
  // devolución queda pendiente (la hace el restaurante) con su caso para el equipo. Si esto falla, el
  // error queda guardado en el registro de errores (lo ve el equipo), nunca solo en la consola.
  await alCancelarPedido(env, db, pedidoId).catch(async (e: unknown) => {
    console.error('cancelación: pago de la comida', e);
    await guardarError(db, 'CANCELAR', `pago-comida:${pedidoId}`, e).catch(() => undefined);
  });
  // Cobro directo: si el repartidor ya había pagado la comida, queda registrada como pérdida
  // pendiente de decisión (nunca se pierde el rastro de ese dinero).
  await registrarPerdidaComida(db, pedidoId, 'cancelado').catch((e: unknown) =>
    console.error('cancelación: pérdida de la comida comprada', e),
  );
  await anotar(db, pedidoId, 'cancelado', p.actorId);
  return true;
}

const TEXTOS = {
  // C-PEDIDO-PROGRAMADO: como el segundo aviso de Uber Eats, «empieza a preparar».
  programadoPreparar: (i: string, corto: string) =>
    i === 'en'
      ? {
          titulo: `Scheduled order #${corto}: start preparing`,
          cuerpo: 'Its delivery window starts in about 45 minutes. Start preparing it now.',
        }
      : {
          titulo: `Pedido programado #${corto}: empieza a prepararlo`,
          cuerpo: 'Su franja de entrega empieza en unos 45 minutos. Empieza a prepararlo ya.',
        },
  recordatorio: (i: string, corto: string, min: number) =>
    i === 'en'
      ? {
          titulo: `Order #${corto} is waiting`,
          cuerpo: `The customer paid ${min} minutes ago. Accept it or it will be canceled.`,
        }
      : {
          titulo: `El pedido #${corto} está esperando`,
          cuerpo: `El cliente pagó hace ${min} minutos. Acéptalo o se cancelará.`,
        },
  canceladoAlCliente: (i: string, rest: string) =>
    i === 'en'
      ? {
          titulo: 'Order canceled, money back',
          cuerpo: `${rest} didn’t confirm in time. We refunded your money in full.`,
        }
      : {
          titulo: 'Pedido cancelado, dinero devuelto',
          cuerpo: `${rest} no confirmó a tiempo. Te devolvimos todo tu dinero.`,
        },
  canceladoAlRestaurante: (i: string, corto: string) =>
    i === 'en'
      ? {
          titulo: `Order #${corto} was canceled`,
          cuerpo: 'Nobody accepted it in 6 minutes. The customer got a refund.',
        }
      : {
          titulo: `Se canceló el pedido #${corto}`,
          cuerpo: 'Nadie lo aceptó en 6 minutos. Al cliente le devolvimos el dinero.',
        },
};

type Vigilado = {
  id: string;
  cliente_id: string;
  dueno_id: string;
  restaurante: string;
  idioma_cliente: string;
  idioma_dueno: string;
  minutos: number;
};

/** Una vuelta del Manager. Con pedidoId, solo mira ese pedido (lo usa el seguimiento). */
export async function vigilarPedidos(env: Env, db: D1Database, pedidoId?: string) {
  const resumen = {
    recordatorios: 0,
    cancelados: 0,
    sinRepartidor: 0,
    abandonados: 0,
    perdidos: 0,
    ajustes: 0,
  };
  const solo = pedidoId ? ' AND p.id = ?' : '';
  // C-TURNOS-REPARTIDOR: turnos que empiezan, se pierden o terminan (solo en la vuelta general).
  if (!pedidoId)
    await actualizarTurnos(db).catch((e: unknown) => console.error('manager: turnos', e));
  // C-PEDIDO-GRUPO-HORA: pedidos en grupo que llegaron a su hora de cierre.
  if (!pedidoId)
    await avisarGruposVencidos(env, db).catch((e: unknown) => console.error('manager: grupos', e));
  // C-PEDIDO-PROGRAMADO: 45 minutos antes de la franja, el restaurante recibe «empieza a prepararlo»
  // (una sola vez por pedido: la bitácora no deja repetir el evento).
  if (!pedidoId) {
    const { results: aPreparar } = await db
      .prepare(
        `SELECT p.id, r.dueno_id, ud.idioma AS idioma_dueno FROM pedidos p
           JOIN restaurantes r ON r.id = p.restaurante_id JOIN usuarios ud ON ud.id = r.dueno_id
          WHERE p.programado_para IS NOT NULL AND p.estado IN ('pagado','aceptado')
            AND p.programado_para <= datetime('now', '+45 minutes') AND p.programado_para > datetime('now', '-30 minutes')
            AND NOT EXISTS (SELECT 1 FROM bitacora_pedidos b WHERE b.pedido_id = p.id AND b.evento = 'programado_preparar')
          LIMIT 50`,
      )
      .all<{ id: string; dueno_id: string; idioma_dueno: string }>();
    for (const p of aPreparar)
      if (await anotarEvento(db, p.id, 'programado_preparar'))
        await notificar(env, db, { id: p.dueno_id, app: 'restaurante' }, (i) => ({
          ...TEXTOS.programadoPreparar(i, p.id.slice(0, 6).toUpperCase()),
          datos: { pedidoId: p.id },
        })).catch((e: unknown) => console.error('manager: aviso de programado', p.id, e));
  }
  // C-ACEPTAR-SOLO: los pagados de restaurantes con aceptación automática que todavía esperan
  // (un programado cuya ventana ya se abrió, o uno cuyo cliente ya decidió sobre un plato agotado).
  const { results: automaticos } = await db
    .prepare(
      `SELECT p.id FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
        WHERE p.estado = 'pagado' AND r.aceptar_solo = 1${solo} ORDER BY p.pagado_en LIMIT 50`,
    )
    .bind(...(pedidoId ? [pedidoId] : []))
    .all<{ id: string }>();
  for (const p of automaticos)
    await aceptarSiEsAutomatico(env, db, p.id).catch((e: unknown) =>
      console.error('manager: aceptación automática', p.id, e),
    );
  // La espera del restaurante cuenta desde el pago o, si hubo un plato agotado, desde que el
  // cliente decidió (el restaurante recién ahí puede aceptar). C-PEDIDO-PROGRAMADO: si es para más
  // tarde, desde 45 minutos antes de su franja (PROGRAMADO.liberarAntesMin).
  const { results: esperando } = await db
    .prepare(
      `SELECT p.id, p.cliente_id, r.dueno_id, r.nombre AS restaurante, uc.idioma AS idioma_cliente, ud.idioma AS idioma_dueno,
        CAST((julianday('now') - julianday(COALESCE((SELECT a.resuelto_en FROM ajustes_pedido a WHERE a.pedido_id = p.id AND a.estado = 'quitado'), CASE WHEN p.programado_para IS NOT NULL THEN MAX(COALESCE(p.pagado_en, p.creado_en), datetime(p.programado_para, '-45 minutes')) END, p.pagado_en, p.creado_en))) * 1440 AS INTEGER) AS minutos
       FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
       JOIN usuarios uc ON uc.id = p.cliente_id JOIN usuarios ud ON ud.id = r.dueno_id
       WHERE p.estado = 'pagado' AND COALESCE((SELECT a.resuelto_en FROM ajustes_pedido a WHERE a.pedido_id = p.id AND a.estado = 'quitado'), CASE WHEN p.programado_para IS NOT NULL THEN MAX(COALESCE(p.pagado_en, p.creado_en), datetime(p.programado_para, '-45 minutes')) END, p.pagado_en, p.creado_en) <= datetime('now', ?)
       AND NOT EXISTS (SELECT 1 FROM ajustes_pedido a WHERE a.pedido_id = p.id AND a.estado = 'pendiente')${solo}
       ORDER BY p.pagado_en LIMIT 50`,
    )
    .bind(`-${REGLAS.recordatorio1} minutes`, ...(pedidoId ? [pedidoId] : []))
    .all<Vigilado>();
  for (const p of esperando) {
    const corto = p.id.slice(0, 6).toUpperCase();
    try {
      if (p.minutos >= REGLAS.cancelar) {
        // C-AVISOS-COMIDA: avisa abajo (canceladoAlCliente y canceladoAlRestaurante).
        if (await cancelarConReembolso(env, db, p.id, { desde: ['pagado'], actorId: null })) {
          await anotarEvento(db, p.id, 'cancelado_sin_respuesta', `${p.minutos} min`);
          resumen.cancelados++;
          await notificar(env, db, { id: p.cliente_id, app: 'cliente' }, (i) => ({
            ...TEXTOS.canceladoAlCliente(i, p.restaurante),
            datos: { pedidoId: p.id },
          }));
          await notificar(env, db, { id: p.dueno_id, app: 'restaurante' }, (i) =>
            TEXTOS.canceladoAlRestaurante(i, corto),
          );
        }
        continue;
      }
      const evento = p.minutos >= REGLAS.recordatorio2 ? 'recordatorio_2' : 'recordatorio_1';
      if (await anotarEvento(db, p.id, evento, `${p.minutos} min`)) {
        resumen.recordatorios++;
        await notificar(env, db, { id: p.dueno_id, app: 'restaurante' }, (i) => ({
          ...TEXTOS.recordatorio(i, corto, p.minutos),
          // C-PEDIDO-NUEVO-INSISTE: el recordatorio suena como la alarma del pedido nuevo.
          sonido: 'alarma.wav',
          canal: 'pedido_nuevo',
          datos: { pedidoId: p.id },
        }));
      }
    } catch (e) {
      // Un pedido con problema no frena la vuelta: queda en el registro y se reintenta en la próxima.
      console.error('manager: pedido', p.id, e);
    }
  }

  // Plato agotado sin respuesta del cliente en 5 minutos: se quita y se le devuelve esa parte.
  const { results: ajustes } = await db
    .prepare(
      `SELECT a.pedido_id AS id FROM ajustes_pedido a JOIN pedidos p ON p.id = a.pedido_id
       WHERE a.estado = 'pendiente' AND a.creado_en <= datetime('now', ?)${solo} LIMIT 20`,
    )
    .bind(`-${REGLAS.ajusteSinRespuesta} minutes`, ...(pedidoId ? [pedidoId] : []))
    .all<{ id: string }>();
  for (const a of ajustes) {
    try {
      await aplicarAjuste(env, db, a.id, 'quitar', 'manager');
      resumen.ajustes++;
    } catch (e) {
      console.error('manager: ajuste sin respuesta', a.id, e);
    }
  }

  // C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard): la falta de señal NUNCA le quita un pedido
  // aceptado al conductor (antes, a los 10 minutos sin ubicación, se le quitaba y se ofrecía a otro).
  // Solo cambia de conductor si él lo suelta, si soporte lo pasa o si se cancela. A los 10 minutos sin
  // ubicación: UN aviso informativo al conductor («¿Sigues en camino?») y UN correo al equipo para que
  // lo mire. La marca de la bitácora (única por pedido y evento) evita repetirlos.
  const { results: sinSenal } = await db
    .prepare(
      `SELECT p.id, p.repartidor_id AS repartidor, r.nombre AS restaurante
       FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id JOIN repartidores d ON d.usuario_id = p.repartidor_id
       WHERE p.estado IN ('aceptado','listo') AND p.repartidor_id IS NOT NULL
       AND d.ubicacion_en <= datetime('now', ?)
       AND NOT EXISTS (SELECT 1 FROM hitos_pedido h WHERE h.pedido_id = p.id AND h.hito = 'llego_restaurante')
       AND NOT EXISTS (SELECT 1 FROM bitacora_pedidos b WHERE b.pedido_id = p.id AND b.evento = 'repartidor_sin_senal')${solo}
       LIMIT 20`,
    )
    .bind(`-${REGLAS.repartidorPerdido} minutes`, ...(pedidoId ? [pedidoId] : []))
    .all<{ id: string; repartidor: string; restaurante: string }>();
  for (const p of sinSenal) {
    if (
      !(await anotarEvento(
        db,
        p.id,
        'repartidor_sin_senal',
        `${REGLAS.repartidorPerdido} min sin señal (sigue asignado)`,
      ))
    )
      continue;
    resumen.perdidos++;
    await avisarPasoComida(env, db, p.id, 'sin_senal_sigue', p.repartidor);
    const corto = p.id.slice(0, 6).toUpperCase();
    for (const para of await correosEquipo(env, 'pedidos'))
      await enviarCorreo(env, {
        de: 'avisos',
        para,
        asunto: `Pedido #${corto}: el repartidor lleva ${REGLAS.repartidorPerdido} min sin señal`,
        texto: `El repartidor del pedido #${corto} de ${p.restaurante} lleva ${REGLAS.repartidorPerdido} minutos sin mandar su ubicación y no ha llegado al restaurante. El pedido SIGUE siendo suyo (la falta de señal nunca quita un pedido). Si hace falta, llámalo; solo soporte puede pasarlo a otro conductor desde la ficha del pedido.`,
      }).catch((e: unknown) => console.error('manager: correo repartidor sin señal', e));
  }

  const { results: solos } = await db
    .prepare(
      `SELECT p.id, r.nombre AS restaurante, p.direccion,
        CAST((julianday('now') - julianday(MAX(p.aceptado_en, COALESCE(datetime(p.programado_para, '-45 minutes'), p.aceptado_en)))) * 1440 AS INTEGER) AS minutos
       FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
       WHERE p.estado IN ('aceptado','listo') AND p.repartidor_id IS NULL AND MAX(p.aceptado_en, COALESCE(datetime(p.programado_para, '-45 minutes'), p.aceptado_en)) <= datetime('now', ?)
       AND NOT EXISTS (SELECT 1 FROM recogidas rc WHERE rc.pedido_id = p.id)${solo}
       LIMIT 50`,
    )
    .bind(`-${REGLAS.sinRepartidor} minutes`, ...(pedidoId ? [pedidoId] : []))
    .all<{ id: string; restaurante: string; direccion: string; minutos: number }>();
  const admins = await correosEquipo(env, 'pedidos');
  for (const p of solos) {
    if (!(await anotarEvento(db, p.id, 'sin_repartidor', `${p.minutos} min`))) continue;
    resumen.sinRepartidor++;
    const corto = p.id.slice(0, 6).toUpperCase();
    for (const para of admins)
      await enviarCorreo(env, {
        de: 'avisos',
        para,
        asunto: `Pedido #${corto} sin repartidor (${p.minutos} min)`,
        texto: `El pedido #${corto} de ${p.restaurante} lleva ${p.minutos} minutos aceptado y ningún repartidor lo ha tomado.\n\nEntrega en: ${p.direccion}\n\nRevisa la bitácora del pedido en el superadmin y, si hace falta, llama a un repartidor de la zona.`,
      }).catch((e: unknown) => console.error('manager: correo sin repartidor', e));
  }
  // Pedidos abandonados en el pago: después de 2 horas se anula el cobro en Stripe (para que ya
  // no se pueda pagar) y se cierran. Si Stripe no lo deja anular (porque sí se pagó), no se
  // tocan: el aviso del pago los pondrá como pagados.
  if (!pedidoId) {
    const stripe = crearStripe(env.STRIPE_SECRET_KEY);
    const { results: abandonados } = await db
      .prepare(
        "SELECT id, stripe_sesion FROM pedidos WHERE estado = 'pago_pendiente' AND creado_en <= datetime('now', '-2 hours') LIMIT 20",
      )
      .all<{ id: string; stripe_sesion: string | null }>();
    for (const p of abandonados) {
      try {
        if (p.stripe_sesion) {
          if (!stripe) continue;
          const anulado = await stripe
            .post(`/payment_intents/${p.stripe_sesion}/cancel`, {}, `anular-${p.id}`)
            .then(() => true)
            .catch(() => false);
          // C-ABANDONADOS: Stripe no deja anular un cobro que ya venció o ya se anuló. Se mira su
          // estado real: si ya no se puede pagar, se cierra; si se pagó, se deja y queda escrito.
          if (!anulado) {
            const real = await stripe
              .get<{ status: string }>(`/payment_intents/${p.stripe_sesion}`)
              .then((r) => r.status)
              .catch((e: unknown) =>
                e instanceof ErrorStripe && e.estado === 404 ? 'no_existe' : null,
              );
            if (real !== 'canceled' && real !== 'no_existe') {
              await guardarError(
                db,
                'RELOJ',
                `manager:abandonado:${p.id}`,
                new Error(
                  `Pedido sin pagar que Stripe no deja anular (estado del cobro: ${real ?? 'sin respuesta'})`,
                ),
              );
              continue;
            }
          }
        }
        const r = await db
          .prepare(
            "UPDATE pedidos SET estado = 'cancelado', cancelado_en = datetime('now') WHERE id = ? AND estado = 'pago_pendiente'",
          )
          .bind(p.id)
          .run();
        if (r.meta.changes) {
          await anotarEvento(db, p.id, 'abandonado_sin_pagar');
          resumen.abandonados++;
        }
      } catch (e) {
        console.error('manager: no se pudo cerrar un pedido sin pagar', p.id, e);
        await guardarError(db, 'RELOJ', `manager:abandonado:${p.id}`, e).catch(() => undefined);
      }
    }
  }
  return resumen;
}
