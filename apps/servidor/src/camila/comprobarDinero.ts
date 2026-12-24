import { MONEDA_SALDO_DIVOOX, usaPagoMovil } from '@tumbite/compartido';
import { veredictoTrabajo } from '../puedeTrabajar';
import { recargaDelConductor } from '../recargasPagoMovil';
import { esCasoDeDinero } from './dinero';
import { saldoLibro } from '../internacional/libro';
import { saldoDeCliente } from '../saldoCliente';
import { normalizar } from './conocimiento';
import type { Contexto } from './herramientas';
import {
  type Comprobado,
  cuandoFue,
  di,
  horaDe,
  minutosDesde,
  nombreDe,
  plata,
} from './comprobarComun';

/**
 * C-CAMILA-COMPRUEBA, punto 3 (23 dic 2026) — todos los países. «No me llegó la recarga, el retiro, el
 * regalo» o «me descontó»: se busca el movimiento real en la cuenta de quien escribe y se le dice su
 * estado. Solo lee; nunca mueve dinero, ni promete, ni aprueba. El reclamo sigue yendo al equipo
 * (C-CAMILA-DINERO-AL-EQUIPO), ahora con lo comprobado escrito en el caso.
 */
const DIAS = 30;
const DIAS_DESCUENTOS = 5;

type Parte = { texto: string; nota: string; caso?: boolean };

export async function comprobarDinero(c: Contexto): Promise<Comprobado | null> {
  if (!c.persona.usuario_id) return null;
  const hecho = c.rol === 'repartidor' ? await delConductor(c) : await delCliente(c);
  return hecho;
}

const DE_QUE = {
  retiro: /\b(retir\w*|payout|withdraw\w*|no me (han )?pag(aron|ado|an))\b/,
  recarga: /\b(recarg\w*|top(ped)? up|deposit\w*|transfer\w*|abone|pago movil|referencia)\b/,
  regalo: /\b(regalo|bono|bienvenida|gift|bonus)\b/,
  descuento: /\b(descont\w*|descuent\w*|quit\w*|rebaj\w*|debit\w*|cobr\w*|bajo|rest\w*|charged)\b/,
};

/** De qué dinero habla: preguntar por la recarga después de un descuento no es insistir. */
const quejaDeDinero = (t: string) =>
  Object.entries(DE_QUE)
    .filter(([, r]) => r.test(t))
    .map(([cual]) => cual)
    .join('+') || 'saldo';

async function delConductor(c: Contexto): Promise<Comprobado | null> {
  const id = c.persona.usuario_id!;
  const i = c.idioma;
  const db = c.db;
  const [d, tz] = await Promise.all([
    db
      .prepare(
        `SELECT z.pais, z.moneda FROM repartidores r JOIN zonas z ON z.id = r.zona_id WHERE r.usuario_id = ?`,
      )
      .bind(id)
      .first<{ pais: string; moneda: string }>(),
    horaDe(c),
  ]);
  if (!d) return null;
  const t = normalizar(c.pregunta);
  const partes: Parte[] = [];
  if (QUIERE_RECARGAR.test(t) && !esCasoDeDinero(c.pregunta)) return comoRecarga(c, id, d);
  if (DE_QUE.retiro.test(t)) partes.push(await suRetiro(c, id, tz));
  // «¿Cuándo me depositan mi retiro?» habla solo de su retiro.
  if (DE_QUE.recarga.test(t) && (!DE_QUE.retiro.test(t) || /\brecarg/.test(t)))
    partes.push(await suRecarga(c, id, tz));
  if (DE_QUE.regalo.test(t)) {
    const r = await suRegalo(c, id, tz);
    // Sin un regalo acreditado, manda el camino de siempre (la regla de su ciudad y la bandeja).
    if (!r && !partes.length) return null;
    if (r) partes.push(r);
  }
  if (DE_QUE.descuento.test(t) || !partes.length) partes.push(await susDescuentos(c, id, d, tz));
  const saldo = await saldoLibro(db, id, 'prepago', d.pais, d.moneda);
  return {
    tema: 'dinero',
    queja: quejaDeDinero(t),
    respuesta: [
      ...partes.map((p) => p.texto),
      di(
        i,
        `Tu saldo para trabajar ahora es ${plata(saldo, d.moneda, i)}.`,
        `Your working balance right now is ${plata(saldo, d.moneda, i)}.`,
      ),
    ].join('\n\n'),
    resumen: `${partes.map((p) => p.nota).join('; ')}; saldo ${plata(saldo, d.moneda, 'es')}`,
    caso: partes.some((p) => p.caso) ? 'dinero' : null,
  };
}

/** «¿Cómo recargo para poder trabajar?»: una pregunta, no un reclamo (lección 20). */
export const QUIERE_RECARGAR =
  /\b(como|donde|a que numero|por donde)\b.{0,25}\b(recarg\w+|pongo saldo|meto saldo)\b|\b(quiero|necesito|tengo que) recargar\b|\bno (me deja|puedo) recargar\b|\bhow (do|can) i (top up|add balance)\b/;

/** Primero lo que ya tiene (puede que no le haga falta); después, si en su ciudad hay a quién pagarle. */
async function comoRecarga(
  c: Contexto,
  id: string,
  d: { pais: string; moneda: string },
): Promise<Comprobado | null> {
  // Donde no hay pago móvil manda la guía de recargar de siempre.
  if (!usaPagoMovil(d.pais)) return null;
  const i = c.idioma;
  const [saldo, v, r] = await Promise.all([
    saldoLibro(c.db, id, 'prepago', d.pais, d.moneda),
    veredictoTrabajo(c.db, id),
    recargaDelConductor(c.db, id),
  ]);
  // Sin ciudad en su cuenta no se sabe a quién le paga: lo explica la guía de recargar.
  if (!r.disponible && r.motivo === 'sin_zona') return null;
  const s = plata(saldo, d.moneda, i);
  const alcanza = saldo > 0 && !v.sinSaldo;
  const lineas = [
    alcanza
      ? di(
          i,
          `Ya tienes ${s} en tu saldo para trabajar: no necesitas recargar para empezar.`,
          `You already have ${s} in your working balance: you don’t need to add any to start.`,
        )
      : di(i, `Tu saldo para trabajar ahora es ${s}.`, `Your working balance right now is ${s}.`),
  ];
  if (!v.aptos.length)
    lineas.push(
      di(
        i,
        'A tu cuenta todavía le falta un paso para poder trabajar: míralo en el inicio de Divoox Driver antes de recargar.',
        'Your account still needs one more step before you can work: check it on the Divoox Driver home screen before adding balance.',
      ),
    );
  lineas.push(
    r.disponible
      ? di(
          i,
          `${alcanza ? 'Cuando te quede poco' : 'Para recargar'}, toca «Recargar saldo» en Divoox Driver: ahí te salen los datos del pago móvil de tu ciudad y mandas la referencia con la captura.`,
          `${alcanza ? 'When you’re running low' : 'To add balance'}, tap “Add balance” in Divoox Driver: it shows the mobile payment details for your city, and you send the reference with a screenshot.`,
        )
      : di(
          i,
          `En tu ciudad la recarga por pago móvil no está disponible en este momento: no transfieras a ningún número.${alcanza ? ' Escríbeme cuando te quede poco y lo vemos.' : ''} Si consigues un código de recarga en un punto de venta autorizado, canjéalo en Ganancias, «Saldo para comisiones».`,
          `Adding balance by mobile payment isn’t available in your city right now: don’t transfer to any number.${alcanza ? ' Write to me when you’re running low and we’ll sort it out.' : ''} If you get a top-up code at an authorized sales point, redeem it in Earnings, “Balance for fees.”`,
        ),
  );
  return {
    tema: 'dinero',
    queja: 'como_recargo',
    respuesta: lineas.join('\n\n'),
    resumen: `pregunta cómo recargar; saldo ${plata(saldo, d.moneda, 'es')}; recarga ${r.disponible ? 'disponible' : `no disponible (${r.motivo})`} en su ciudad`,
    // Sin saldo y sin a quién pagarle no puede trabajar: eso lo resuelve una persona.
    caso: !alcanza && !r.disponible && v.aptos.length ? 'ayuda' : null,
  };
}

async function suRetiro(c: Contexto, id: string, tz: string): Promise<Parte> {
  const i = c.idioma;
  const [local, banco] = await Promise.all([
    c.db
      .prepare(
        `SELECT monto, moneda, estado, motivo, creado_en, pagado_en FROM retiros_pago_movil
          WHERE conductor_id = ? AND creado_en >= datetime('now', '-${DIAS} days') ORDER BY creado_en DESC LIMIT 1`,
      )
      .bind(id)
      .first<{
        monto: number;
        moneda: string;
        estado: string;
        motivo: string;
        creado_en: string;
        pagado_en: string | null;
      }>(),
    c.db
      .prepare(
        `SELECT monto_centavos AS monto, estado, creado_en FROM retiros
          WHERE usuario_id = ? AND creado_en >= datetime('now', '-${DIAS} days') ORDER BY creado_en DESC LIMIT 1`,
      )
      .bind(id)
      .first<{ monto: number; estado: string; creado_en: string }>(),
  ]);
  if (!local && !banco)
    return {
      texto: di(
        i,
        `No veo ningún retiro pedido desde tu cuenta en los últimos ${DIAS} días. Se pide en Divoox Driver, en Ganancias.`,
        `I don’t see any withdrawal requested from your account in the last ${DIAS} days. You request it in Divoox Driver, under Earnings.`,
      ),
      nota: `sin retiros en ${DIAS} días`,
    };
  if (local && (!banco || local.creado_en >= banco.creado_en)) {
    const m = plata(local.monto, local.moneda, i);
    const cuando = cuandoFue(local.creado_en, tz, i);
    const nota = `retiro de ${plata(local.monto, local.moneda, 'es')} pedido ${local.creado_en} UTC: ${local.estado}`;
    if (local.estado === 'pagado')
      return {
        texto: di(
          i,
          `Tu retiro de ${m} aparece pagado${local.pagado_en ? ` ${cuandoFue(local.pagado_en, tz, i)}` : ''}. Revisa los movimientos de la cuenta de pago móvil que tienes registrada.`,
          `Your ${m} withdrawal shows as paid${local.pagado_en ? ` ${cuandoFue(local.pagado_en, tz, i)}` : ''}. Check the activity of the mobile payment account you registered.`,
        ),
        nota,
      };
    if (local.estado === 'anulado')
      return {
        texto: di(
          i,
          `Tu retiro de ${m}, pedido ${cuando}, se anuló${local.motivo ? `: ${local.motivo}` : ''}.`,
          `Your ${m} withdrawal, requested ${cuando}, was canceled${local.motivo ? `: ${local.motivo}` : ''}.`,
        ),
        nota,
        caso: true,
      };
    return {
      texto: di(
        i,
        `Tu retiro de ${m}, pedido ${cuando}, está pendiente de pago: todavía no ha salido.`,
        `Your ${m} withdrawal, requested ${cuando}, is pending: it hasn’t been sent yet.`,
      ),
      nota,
      caso: minutosDesde(local.creado_en) > 24 * 60,
    };
  }
  const b = banco!;
  const m = plata(b.monto, 'USD', i);
  const cuando = cuandoFue(b.creado_en, tz, i);
  return {
    texto:
      b.estado === 'confirmado'
        ? di(
            i,
            `Tu retiro de ${m}, pedido ${cuando}, ya salió hacia tu banco. El banco puede tardar unos días en mostrarlo.`,
            `Your ${m} withdrawal, requested ${cuando}, has been sent to your bank. The bank may take a few days to show it.`,
          )
        : di(
            i,
            `Tu retiro de ${m}, pedido ${cuando}, todavía no ha salido hacia tu banco.`,
            `Your ${m} withdrawal, requested ${cuando}, hasn’t been sent to your bank yet.`,
          ),
    nota: `retiro al banco de ${plata(b.monto, 'USD', 'es')} pedido ${b.creado_en} UTC: ${b.estado}`,
    caso: b.estado === 'fallido' || b.estado === 'revision',
  };
}

async function suRecarga(c: Contexto, id: string, tz: string): Promise<Parte> {
  const i = c.idioma;
  const [r, carga, anulada] = await Promise.all([
    c.db
      .prepare(
        `SELECT monto, estado, motivo, creado_en FROM recargas_pago_movil
          WHERE conductor_id = ? AND creado_en >= datetime('now', '-${DIAS} days') ORDER BY creado_en DESC LIMIT 1`,
      )
      .bind(id)
      .first<{ monto: number; estado: string; motivo: string | null; creado_en: string }>(),
    c.db
      .prepare(
        // Del libro: ahí está todo lo que de verdad entró, por la vía que sea (código, tarjeta, agente,
        // pago móvil o carga del equipo), menos la venta del agente que después se anuló.
        `SELECT l.monto, l.moneda, l.creado_en FROM libro l
          WHERE l.cuenta_id = ? AND l.bolsillo = 'prepago' AND l.monto > 0
            AND (l.concepto LIKE 'recarga%' OR l.concepto = 'carga_manual')
            AND l.creado_en >= datetime('now', '-${DIAS} days')
            AND NOT EXISTS (SELECT 1 FROM libro x
              WHERE x.cuenta_id = l.cuenta_id AND x.bolsillo = 'prepago'
                AND x.referencia = replace(l.referencia, 'venta-agente:', 'venta-agente-anulada:')
                AND x.monto < 0)
          ORDER BY l.creado_en DESC LIMIT 1`,
      )
      .bind(id)
      .first<{ monto: number; moneda: string; creado_en: string }>(),
    c.db
      .prepare(
        `SELECT monto, moneda, creado_en FROM libro
          WHERE cuenta_id = ? AND bolsillo = 'prepago' AND monto < 0 AND concepto LIKE 'recarga%'
            AND creado_en >= datetime('now', '-${DIAS} days')
          ORDER BY creado_en DESC LIMIT 1`,
      )
      .bind(id)
      .first<{ monto: number; moneda: string; creado_en: string }>(),
  ]);
  // Lo más nuevo manda; una recarga en revisión, siempre primero.
  const entro = carga?.creado_en ?? '';
  if (
    anulada &&
    anulada.creado_en >= entro &&
    r?.estado !== 'pendiente' &&
    anulada.creado_en >= (r?.creado_en ?? '')
  ) {
    const m = plata(anulada.monto, anulada.moneda, i);
    return {
      texto: di(
        i,
        `Tu recarga de ${m} se anuló ${cuandoFue(anulada.creado_en, tz, i)}: ya no está en tu saldo.`,
        `Your ${m} top-up was voided ${cuandoFue(anulada.creado_en, tz, i)}: it’s no longer in your balance.`,
      ),
      nota: `recarga de ${plata(anulada.monto, anulada.moneda, 'es')} anulada ${anulada.creado_en} UTC`,
      caso: true,
    };
  }
  if (
    r &&
    (r.estado === 'pendiente' || !carga || (r.estado !== 'aprobada' && r.creado_en >= entro))
  ) {
    const m = plata(r.monto, 'USD', i);
    const cuando = cuandoFue(r.creado_en, tz, i);
    const nota = `recarga de ${plata(r.monto, 'USD', 'es')} enviada ${r.creado_en} UTC: ${r.estado}`;
    if (r.estado === 'pendiente')
      return {
        texto: di(
          i,
          `Tu recarga de ${m}, enviada ${cuando}, está en revisión. Apenas se confirme el pago aparece sola en tu saldo.`,
          `Your ${m} top-up, sent ${cuando}, is under review. As soon as the payment is confirmed it shows up in your balance on its own.`,
        ),
        nota,
        caso: minutosDesde(r.creado_en) > 120,
      };
    if (r.estado === 'rechazada')
      return {
        texto: di(
          i,
          `Tu recarga de ${m}, enviada ${cuando}, no se aprobó${r.motivo ? `: ${r.motivo}` : ''}. Puedes mandarla otra vez desde «Recargar saldo», con la referencia y la captura completas.`,
          `Your ${m} top-up, sent ${cuando}, wasn’t approved${r.motivo ? `: ${r.motivo}` : ''}. You can send it again from “Add balance”, with the full reference and screenshot.`,
        ),
        nota,
      };
    return {
      texto: di(
        i,
        `Tu recarga de ${m}, enviada ${cuando}, se aprobó y ya está en tu saldo.`,
        `Your ${m} top-up, sent ${cuando}, was approved and is already in your balance.`,
      ),
      nota,
    };
  }
  if (carga)
    return {
      texto: di(
        i,
        `Tu última recarga fue de ${plata(carga.monto, carga.moneda, i)}, ${cuandoFue(carga.creado_en, tz, i)}, y ya está en tu saldo.`,
        `Your last top-up was ${plata(carga.monto, carga.moneda, i)}, ${cuandoFue(carga.creado_en, tz, i)}, and it’s already in your balance.`,
      ),
      nota: `última recarga acreditada ${plata(carga.monto, carga.moneda, 'es')} el ${carga.creado_en} UTC`,
    };
  return {
    texto: di(
      i,
      `No veo ninguna recarga registrada en tu cuenta en los últimos ${DIAS} días. Si ya pagaste, mándame la referencia y la captura del pago.`,
      `I don’t see any top-up registered on your account in the last ${DIAS} days. If you already paid, send me the reference and a screenshot of the payment.`,
    ),
    nota: `sin recargas registradas en ${DIAS} días`,
    caso: true,
  };
}

async function suRegalo(c: Contexto, id: string, tz: string): Promise<Parte | null> {
  const i = c.idioma;
  const r = await c.db
    .prepare(
      `SELECT monto, moneda, creado_en, vence_en FROM cargas_saldo_conductor
        WHERE conductor_id = ? AND tipo = 'regalo_nuevo' ORDER BY creado_en DESC LIMIT 1`,
    )
    .bind(id)
    .first<{ monto: number; moneda: string; creado_en: string; vence_en: string | null }>();
  if (!r) return null;
  const m = plata(r.monto, r.moneda, i);
  const vencido = Boolean(r.vence_en && minutosDesde(r.vence_en) > 0);
  const vence = r.vence_en ? cuandoFue(r.vence_en, tz, i) : '';
  return {
    texto: di(
      i,
      `Tu regalo de ${m} sí entró a tu saldo ${cuandoFue(r.creado_en, tz, i)}. Sirve para las comisiones de tus carreras y no se retira en efectivo.${r.vence_en ? ` ${vencido ? 'Lo que quedaba venció' : 'Lo que no uses vence'} ${vence}.` : ''}`,
      `Your ${m} gift did go into your balance ${cuandoFue(r.creado_en, tz, i)}. It covers the fees on your trips and can’t be cashed out.${r.vence_en ? ` ${vencido ? 'What was left expired' : 'What you don’t use expires'} ${vence}.` : ''}`,
    ),
    nota: `regalo de ${plata(r.monto, r.moneda, 'es')} acreditado ${r.creado_en} UTC${vencido ? ' (vencido)' : ''}`,
  };
}

type Mov = {
  concepto: string;
  monto: number;
  referencia: string | null;
  pedido_id: string | null;
  creado_en: string;
};

/**
 * Qué fue cada descuento que no es de un viaje. `revisa`: no se explica solo (una recarga anulada, un
 * ajuste, una disputa, algo sin nombre) y lo mira una persona. Nunca se dice «no hay descuentos» si algo salió.
 */
const OTROS_DESCUENTOS: readonly (readonly [RegExp, string, string, boolean])[] = [
  [/^vence/, 'venció lo que quedaba de tu regalo', 'what was left of your gift expired', false],
  [/anulad/, 'se anuló una recarga', 'a top-up was voided', true],
  [/^disputa/, 'se apartó por una disputa de pago', 'set aside for a payment dispute', true],
  [
    /^(ajuste_manual|ajuste_billetera)/,
    'un ajuste de nuestro equipo',
    'an adjustment by our team',
    true,
  ],
  [/^(traslado|traspaso)/, 'un traslado de tu saldo', 'a transfer of your balance', true],
  [/flex/, 'la comisión de Divoox Flex', 'the Divoox Flex fee', false],
  [/comision|reserva/, 'la comisión de un pedido', 'the fee for an order', false],
  [/./, 'otro movimiento de tu saldo', 'other activity on your balance', true],
];

/** Lo que salió y lo que volvió de su saldo, viaje por viaje, con su hora. */
async function susDescuentos(
  c: Contexto,
  id: string,
  d: { pais: string; moneda: string },
  tz: string,
): Promise<Parte> {
  const i = c.idioma;
  const { results } = await c.db
    .prepare(
      `SELECT concepto, monto, referencia, pedido_id, creado_en FROM libro
        WHERE cuenta_id = ? AND bolsillo = 'prepago' AND pais = ? AND moneda = ?
          AND creado_en >= datetime('now', '-${DIAS_DESCUENTOS} days')
        ORDER BY creado_en DESC, rowid DESC LIMIT 60`,
    )
    .bind(id, d.pais, d.moneda)
    .all<Mov>();
  const viajes = new Map<
    string,
    { servicio: string; en: string; salio: number; volvio: number; por: string }
  >();
  const sueltos = new Map<string, { concepto: string; en: string; neto: number }>();
  for (const m of results) {
    const op = m.referencia?.startsWith('reserva_viaje:')
      ? (m.referencia.split(':')[1] ?? null)
      : null;
    const monto = Number(m.monto);
    if (!op) {
      // Un pedido puede tener su comisión y su devolución: se juntan. Lo demás va movimiento por movimiento.
      const clave =
        m.pedido_id ?? (monto < 0 ? (m.referencia ?? `${m.concepto}/${m.creado_en}`) : null);
      if (!clave) continue;
      const s = sueltos.get(clave) ?? { concepto: m.concepto, en: m.creado_en, neto: 0 };
      s.neto += monto;
      if (monto < 0) {
        s.concepto = m.concepto;
        s.en = m.creado_en;
      }
      sueltos.set(clave, s);
      continue;
    }
    const v = viajes.get(op) ?? { servicio: '', en: m.creado_en, salio: 0, volvio: 0, por: '' };
    if (monto < 0) {
      v.salio -= monto;
      v.en = m.creado_en;
    } else v.volvio += monto;
    if (/^(reserva|ajuste)_viaje:/.test(m.concepto)) v.servicio = m.concepto.split(':')[1] ?? '';
    if (m.concepto.startsWith('devolucion_viaje:')) v.por = m.concepto.split(':')[1] ?? '';
    viajes.set(op, v);
  }
  const lista = [...viajes.values()].filter((v) => v.salio > 0);
  const otros = [...sueltos.values()]
    .filter((s) => s.neto < 0)
    .map((s) => {
      const [, es, en, revisa] = OTROS_DESCUENTOS.find(([r]) => r.test(s.concepto))!;
      const m = plata(s.neto, d.moneda, i);
      const cuando = cap(cuandoFue(s.en, tz, i));
      return {
        revisa,
        neto: s.neto,
        texto: di(i, `${cuando}: ${m}, ${es}.`, `${cuando}: ${m}, ${en}.`),
        nota: `${s.concepto} ${plata(s.neto, d.moneda, 'es')}`,
      };
    })
    // Lo que tiene que mirar una persona va primero.
    .sort((a, b) => Number(b.revisa) - Number(a.revisa));
  if (!lista.length && !otros.length)
    return {
      texto: di(
        i,
        `En los últimos ${DIAS_DESCUENTOS} días no veo ningún descuento en tu saldo para trabajar.`,
        `I don’t see any deduction from your working balance in the last ${DIAS_DESCUENTOS} days.`,
      ),
      nota: `no se ven descuentos en ${DIAS_DESCUENTOS} días`,
      // Dice que le descontaron y aquí no se ve: no se le lleva la contraria, lo mira una persona.
      caso: DE_QUE.descuento.test(normalizar(c.pregunta)),
    };
  const PORQUE = new Map<string, [string, string]>([
    ['cancelado_por_pasajero', ['el pasajero canceló', 'the rider canceled']],
    ['soltado', ['se soltó', 'it was dropped']],
    ['no_se_presento', ['el pasajero no se presentó', 'the rider didn’t show up']],
    [
      'cliente_pidio_otro',
      ['el pasajero pidió otro conductor', 'the rider asked for another driver'],
    ],
    ['sin_senal', ['se perdió la señal', 'the signal was lost']],
    ['no_aceptado', ['no se llegó a asignar', 'it wasn’t assigned']],
  ]);
  const servicioDe = (s: string) => nombreDe(s === 'ride' ? 'moto' : s === 'car' ? 'carro' : s, i);
  const lineas = lista.slice(0, 3).map((v) => {
    const cual = `${cap(cuandoFue(v.en, tz, i))}, ${di(i, 'viaje de', 'trip:')} ${servicioDe(v.servicio)}`;
    const salio = plata(v.salio, d.moneda, i);
    const par = PORQUE.get(v.por);
    const por = par ? ` ${di(i, `porque ${par[0]}`, `because ${par[1]}`)}` : '';
    if (v.volvio >= v.salio)
      return di(
        i,
        `${cual}: se apartaron ${salio} de comisión y volvieron completos${por}.`,
        `${cual}: ${salio} was set aside for the fee and all of it came back${por}.`,
      );
    if (v.volvio > 0)
      return di(
        i,
        `${cual}: salieron ${salio}, volvieron ${plata(v.volvio, d.moneda, i)} y quedaron cobrados ${plata(v.salio - v.volvio, d.moneda, i)}.`,
        `${cual}: ${salio} went out, ${plata(v.volvio, d.moneda, i)} came back and ${plata(v.salio - v.volvio, d.moneda, i)} was charged.`,
      );
    return di(i, `${cual}: comisión de ${salio}.`, `${cual}: ${salio} fee.`);
  });
  const total =
    lista.reduce((n, v) => n + v.salio - v.volvio, 0) - otros.reduce((n, o) => n + o.neto, 0);
  const sinVolver = await cobradosSinHacerse(c, viajes);
  return {
    // Una comisión cobrada por un viaje que no quedó hecho lo decide una persona: Camila no devuelve nada.
    caso: sinVolver > 0 || otros.some((o) => o.revisa),
    texto: [
      lista.length
        ? di(
            i,
            'Cuando aceptas una carrera se aparta la comisión, y si no se hace, vuelve. Esto es lo que veo en tu saldo:',
            'When you accept a trip, the fee is set aside, and if the trip doesn’t happen, it comes back. This is what I see in your balance:',
          )
        : di(
            i,
            `Esto es lo que salió de tu saldo en los últimos ${DIAS_DESCUENTOS} días:`,
            `This is what came out of your balance in the last ${DIAS_DESCUENTOS} days:`,
          ),
      ...lineas,
      ...otros.slice(0, 3).map((o) => o.texto),
    ].join('\n'),
    nota: `${lista.length} viajes con comisión en ${DIAS_DESCUENTOS} días, neto cobrado ${plata(total, d.moneda, 'es')}${
      otros.length
        ? `, otros: ${otros
            .slice(0, 4)
            .map((o) => o.nota)
            .join(', ')}`
        : ''
    }, cobrados de viajes que no quedaron hechos: ${sinVolver}`,
  };
}

/** De lo que quedó cobrado, cuántos viajes no quedaron hechos (cancelados, sin conductor…). */
async function cobradosSinHacerse(
  c: Contexto,
  viajes: Map<string, { salio: number; volvio: number }>,
): Promise<number> {
  const ids = [...viajes].filter(([, v]) => v.salio > v.volvio).map(([op]) => op);
  if (!ids.length) return 0;
  const n = await c.db
    .prepare(
      `SELECT COUNT(*) AS n FROM operaciones
        WHERE id IN (${ids.map(() => '?').join(',')}) AND estado_general IN ('cancelada', 'sin_conductor')`,
    )
    .bind(...ids)
    .first<number>('n');
  return Number(n ?? 0);
}

const COBRO_DE_UN_VIAJE =
  /\b(cobr\w+|charged|overcharged|billed)\b.{0,60}\b(mas|demas|doble|viaje|carrera|moto|carro|extra|more|much|ride|trip)\b/;

/** «¿Cuánto debo?», «¿tengo una deuda?». */
export const DEBE =
  /\b(cuanto (les )?debo|debo algo|tengo (una |alguna )?deudas?|how much do i owe|do i owe)\b/;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

async function delCliente(c: Contexto): Promise<Comprobado | null> {
  const id = c.persona.usuario_id!;
  const i = c.idioma;
  const [cuenta, saldo, movs, deudas, enRevision, tz, viaje] = await Promise.all([
    c.db
      .prepare("SELECT 1 AS si FROM usuarios WHERE id = ? AND rol = 'cliente'")
      .bind(id)
      .first<{ si: number }>(),
    saldoDeCliente(c.db, id),
    c.db
      .prepare(
        `SELECT concepto, monto, moneda, creado_en FROM saldo_cliente_movimientos
          WHERE cliente_id = ? AND moneda = ? AND creado_en >= datetime('now', '-${DIAS} days')
          ORDER BY creado_en DESC, rowid DESC LIMIT 3`,
      )
      .bind(id, MONEDA_SALDO_DIVOOX)
      .all<{ concepto: string; monto: number; moneda: string; creado_en: string }>(),
    c.db
      .prepare(
        `SELECT COUNT(*) AS n, COALESCE(SUM(monto), 0) AS monto, MAX(moneda) AS moneda FROM deudas_pasajero
          WHERE cliente_id = ? AND estado = 'pendiente'`,
      )
      .bind(id)
      .first<{ n: number; monto: number; moneda: string | null }>(),
    // Un cargo en revisión todavía puede cobrarse: con uno así nunca se dice «no debes nada».
    c.db
      .prepare(
        `SELECT COUNT(*) AS n FROM (SELECT l.cargo_estado FROM operaciones o JOIN llegadas_viaje l ON l.operacion_id = o.id
          WHERE o.cliente_id = ? ORDER BY o.creado_en DESC LIMIT 200) WHERE cargo_estado = 'revision'`,
      )
      .bind(id)
      .first<number>('n'),
    horaDe(c),
    // «Me cobraron de más»: el precio que le mostró la app en su último viaje.
    COBRO_DE_UN_VIAJE.test(normalizar(c.pregunta))
      ? c.db
          .prepare(
            `SELECT o.creado_en, o.servicio_id AS servicio, k.total, k.moneda
               FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
               JOIN cotizaciones_viaje k ON k.id = v.cotizacion_id
              WHERE o.cliente_id = ? AND o.creado_en >= datetime('now', '-${DIAS} days')
              ORDER BY o.creado_en DESC LIMIT 1`,
          )
          .bind(id)
          .first<{ creado_en: string; servicio: string; total: number; moneda: string }>()
      : null,
  ]);
  if (!cuenta) return null;
  const QUE = new Map<string, [string, string]>([
    ['regalo', ['entró un regalo de', 'a gift came in:']],
    ['recarga', ['entró una recarga de', 'a top-up came in:']],
    ['uso_viaje', ['se usaron en un viaje', 'used on a ride:']],
    ['devolucion', ['volvieron a tu saldo', 'came back to your balance:']],
    ['ajuste', ['hubo un ajuste de', 'there was an adjustment of']],
    ['vencimiento', ['venció lo que quedaba de un regalo:', 'what was left of a gift expired:']],
  ]);
  const s = plata(saldo, MONEDA_SALDO_DIVOOX, i);
  const lineas = [
    di(i, `Tu saldo Divoox ahora es ${s}.`, `Your Divoox balance right now is ${s}.`),
  ];
  if (movs.results.length)
    lineas.push(
      [
        di(i, 'Tus últimos movimientos:', 'Your latest activity:'),
        ...movs.results.map((m) => {
          const [es, en] = QUE.get(m.concepto) ?? [
            'hubo un movimiento de',
            'there was a movement of',
          ];
          return `${cap(cuandoFue(m.creado_en, tz, i))} ${di(i, es, en)} ${plata(m.monto, m.moneda, i)}.`;
        }),
      ].join('\n'),
    );
  else
    lineas.push(
      di(
        i,
        `No veo ningún movimiento en tu saldo en los últimos ${DIAS} días.`,
        `I don’t see any activity in your balance in the last ${DIAS} days.`,
      ),
    );
  if (viaje)
    lineas.unshift(
      di(
        i,
        `El precio de tu último viaje (${nombreDe(viaje.servicio, i)}, ${cuandoFue(viaje.creado_en, tz, i)}) en la app fue ${plata(viaje.total, viaje.moneda, i)}. Si te pidieron más, dime cuánto pagaste.`,
        `The app price of your last ride (${nombreDe(viaje.servicio, i)}, ${cuandoFue(viaje.creado_en, tz, i)}) was ${plata(viaje.total, viaje.moneda, i)}. If you were asked for more, tell me how much you paid.`,
      ),
    );
  const debe = Number(deudas?.n ?? 0);
  const revisando = Number(enRevision ?? 0);
  if (!debe && !revisando && DEBE.test(normalizar(c.pregunta)))
    lineas.unshift(
      di(
        i,
        'No debes nada: no tienes ningún cargo pendiente.',
        'You owe nothing: there are no pending fees on your account.',
      ),
    );
  if (debe)
    lineas.push(
      di(
        i,
        `Tienes un cargo pendiente de ${plata(deudas!.monto, deudas!.moneda ?? 'USD', i)} por ${debe === 1 ? 'un viaje cancelado' : `${debe} viajes cancelados`} cuando el conductor ya iba hacia ti.`,
        `You have a pending ${plata(deudas!.monto, deudas!.moneda ?? 'USD', i)} fee for ${debe === 1 ? 'a ride canceled' : `${debe} rides canceled`} when the driver was already on the way.`,
      ),
    );
  if (revisando)
    lineas.unshift(
      di(
        i,
        `Tienes ${revisando === 1 ? 'un cargo' : `${revisando} cargos`} en revisión de nuestro equipo por ${revisando === 1 ? 'un viaje que no se hizo' : 'viajes que no se hicieron'}: todavía no se te ha cobrado.`,
        `You have ${revisando === 1 ? 'one fee' : `${revisando} fees`} under review by our team for ${revisando === 1 ? 'a ride' : 'rides'} that didn’t happen: you haven’t been charged yet.`,
      ),
    );
  return {
    tema: 'dinero',
    queja: DEBE.test(normalizar(c.pregunta)) ? 'debe' : quejaDeDinero(normalizar(c.pregunta)),
    respuesta: lineas.join('\n\n'),
    resumen: `${revisando ? `cargos en revisión ${revisando}; ` : ''}${viaje ? `último viaje cotizado en ${plata(viaje.total, viaje.moneda, 'es')}; ` : ''}saldo ${plata(saldo, MONEDA_SALDO_DIVOOX, 'es')}; movimientos: ${movs.results.map((m) => `${m.concepto} ${m.monto / 100}`).join(', ') || 'ninguno'}; deudas pendientes ${debe}`,
    caso: null,
  };
}
