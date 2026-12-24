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
import { PIDE_EL_DIA, PIDE_LA_CUENTA, type PideViaje } from './comprobarTexto';

/**
 * C-CAMILA-COMPRUEBA, punto 2 (23 dic 2026) — todos los países. «Pedí y no llegó», «me rechazaron»,
 * «me cancelaron», «yo no pedí eso»: se mira el último viaje o pedido de quien escribe y se le dice en
 * qué quedó, quién lo cerró y si le costó algo. Solo lee. Nunca sale el nombre, el teléfono ni la
 * ubicación de la otra persona, ni las direcciones del viaje.
 */
const DIAS = 3;

type Viaje = {
  id: string;
  servicio: string;
  creado_en: string;
  actualizado_en: string;
  estado: string;
  actor: string;
  motivo: string;
  metodo_pago: string;
  pin_requerido: number;
  asignado_en: string | null;
  llego_en: string | null;
  iniciado_en: string | null;
  cargo_motivo: string | null;
  cargo_estado: string | null;
  sueltas: number;
};
type Pedido = {
  id: string;
  creado_en: string;
  estado: string;
  con_repartidor: number;
};

const ABIERTOS = new Set(['pago_pendiente', 'buscando', 'asignado', 'conductor_llego', 'en_curso']);

/** Lo que le costó de verdad: la deuda anotada, el cargo en revisión y lo que se movió en su saldo. */
async function loQueCosto(c: Contexto, id: string, v: Viaje) {
  const [deuda, saldo] = await Promise.all([
    c.db
      .prepare(
        `SELECT monto, moneda, estado FROM deudas_pasajero
          WHERE cliente_id = ? AND estado IN ('pendiente', 'cobrada') AND operacion_id = ? LIMIT 1`,
      )
      .bind(id, v.id)
      .first<{ monto: number; moneda: string; estado: string }>(),
    c.db
      .prepare(
        `SELECT COALESCE(SUM(monto), 0) AS neto, COALESCE(SUM(CASE WHEN monto > 0 THEN monto END), 0) AS vuelto,
                MAX(moneda) AS moneda
           FROM saldo_cliente_movimientos
          WHERE cliente_id = ? AND creado_en >= datetime('now', '-${DIAS + 1} days') AND operacion_id = ?`,
      )
      .bind(id, v.id)
      .first<{ neto: number; vuelto: number; moneda: string | null }>(),
  ]);
  return { deuda, saldo };
}

export async function comprobarViaje(
  c: Contexto,
  pide: PideViaje,
  /** Un conductor que quizá no pidió nada: sin un viaje suyo a la vista, no se contesta de viajes. */
  op: { soloSiHay?: boolean } = {},
): Promise<Comprobado | null> {
  const id = c.persona.usuario_id;
  if (!id) return null;
  const db = c.db;
  const [viaje, pedido, tz] = await Promise.all([
    db
      .prepare(
        `SELECT o.id, o.servicio_id AS servicio, o.creado_en, o.actualizado_en, v.estado,
                v.ultimo_actor AS actor, v.motivo_transicion AS motivo, v.metodo_pago, v.pin_requerido,
                v.asignado_en, v.llego_en, v.iniciado_en, l.cargo_motivo, l.cargo_estado,
                (SELECT COUNT(*) FROM eventos_operacion e WHERE e.operacion_id = o.id
                   AND e.estado_nuevo = 'buscando' AND e.actor_rol = 'conductor') AS sueltas
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
           LEFT JOIN llegadas_viaje l ON l.operacion_id = o.id
          WHERE o.cliente_id = ? AND o.creado_en >= datetime('now', '-${DIAS} days')
          ORDER BY o.creado_en DESC, o.rowid DESC LIMIT 1`,
      )
      .bind(id)
      .first<Viaje>(),
    db
      .prepare(
        `SELECT id, creado_en, estado, repartidor_id IS NOT NULL AS con_repartidor FROM pedidos
          WHERE cliente_id = ? AND estado <> 'pago_pendiente' AND creado_en >= datetime('now', '-${DIAS} days')
          ORDER BY creado_en DESC LIMIT 1`,
      )
      .bind(id)
      .first<Pedido>(),
    horaDe(c),
  ]);
  // «¿Cómo cancelo?» sin un viaje abierto es una pregunta: la contesta su guía.
  if (pide === 'como_cancelo' && !ABIERTOS.has(viaje?.estado ?? '')) return null;
  if (
    pedido &&
    (!viaje || pedido.creado_en > viaje.creado_en) &&
    !['codigo', 'como_cancelo'].includes(pide)
  )
    return delPedido(c, pedido, pide, tz);
  if (!viaje) return op.soloSiHay && !LO_VE_UNA_PERSONA.has(pide) ? null : sinViaje(c, pide);
  return delViaje(c, viaje, pide, tz, await loQueCosto(c, id, viaje));
}

/** El vuelto o algo que se quedó con el conductor: en la cuenta no se ve, lo mira siempre una persona. */
const LO_VE_UNA_PERSONA = new Map<PideViaje, { caso: 'dinero' | 'ayuda'; nota: string }>([
  ['vuelto', { caso: 'dinero', nota: 'dice que no le dieron el vuelto' }],
  ['perdido', { caso: 'ayuda', nota: 'dice que algo suyo se quedó con el conductor' }],
]);
/** «Mi conductor no llega» y «llevo una hora esperando» son la misma queja. */
const quejaDe = (pide: PideViaje) => (pide === 'demora' ? 'no_llega' : pide);

/** No hay nada en estos días: se le dice lo que se ve, con respeto, y se le pide el dato que falta. */
function sinViaje(c: Contexto, pide: PideViaje): Comprobado | null {
  const i = c.idioma;
  // «¿Cómo cancelo?» o «¿qué es el código?» sin un viaje a la vista es una pregunta, no un reclamo.
  if (pide === 'como_cancelo' || pide === 'codigo') return null;
  const persona = LO_VE_UNA_PERSONA.get(pide);
  if (persona)
    return {
      tema: 'viaje',
      queja: pide,
      respuesta: di(
        i,
        `Lamento lo que te pasó. En tu cuenta no veo viajes ni pedidos de los últimos ${DIAS} días: dime qué día fue y a qué hora, para ubicarlo.`,
        `I’m sorry that happened. I don’t see rides or orders on your account in the last ${DIAS} days: tell me the day and time so we can find it.`,
      ),
      resumen: `${persona.nota}; sin viajes ni pedidos en ${DIAS} días`,
      caso: persona.caso,
    };
  return {
    tema: 'viaje',
    respuesta: di(
      i,
      `Revisé tu cuenta y no veo ningún viaje ni pedido tuyo en los últimos ${DIAS} días.\n\n${PIDE_LA_CUENTA[0]}`,
      `I checked your account and I don’t see any ride or order of yours in the last ${DIAS} days.\n\n${PIDE_LA_CUENTA[1]}`,
    ),
    resumen: `sin viajes ni pedidos en ${DIAS} días`,
    caso: null,
    queja: quejaDe(pide),
    nada: true,
  };
}

function delPedido(c: Contexto, p: Pedido, pide: PideViaje, tz: string): Comprobado {
  const i = c.idioma;
  const hora = cuandoFue(p.creado_en, tz, i);
  const EN_QUE = new Map<string, [string, string]>([
    ['pagado', ['el comercio todavía no lo acepta', 'the store hasn’t accepted it yet']],
    ['aceptado', ['el comercio lo está preparando', 'the store is preparing it']],
    [
      'listo',
      ['ya está listo y falta que salga hacia ti', 'it’s ready and about to head your way'],
    ],
    ['en_camino', ['va en camino hacia ti', 'it’s on its way to you']],
    ['entregado', ['aparece entregado', 'it shows as delivered']],
    ['cancelado', ['aparece cancelado', 'it shows as canceled']],
  ]);
  const [es, en] = EN_QUE.get(p.estado) ?? [`aparece como ${p.estado}`, `it shows as ${p.estado}`];
  const lineas = [
    di(i, `Tu último pedido es de ${hora}: ${es}.`, `Your last order is from ${hora}: ${en}.`),
  ];
  const abierto = !['entregado', 'cancelado'].includes(p.estado);
  if (abierto)
    lineas.push(
      Number(p.con_repartidor)
        ? di(
            i,
            'Ábrelo en la app: ahí lo sigues en el mapa y con «Escribir al repartidor» le hablas directo.',
            'Open it in the app: you can follow it on the map and tap “Message the driver” to talk to them.',
          )
        : di(
            i,
            'Ábrelo en la app para seguirlo paso a paso.',
            'Open it in the app to follow each step.',
          ),
    );
  const tarde = abierto && minutosDesde(p.creado_en) > 90;
  const persona = LO_VE_UNA_PERSONA.get(pide);
  return {
    tema: 'viaje',
    respuesta: lineas.join('\n\n'),
    queja: quejaDe(pide),
    resumen: `${persona ? `${persona.nota}; ` : ''}último pedido ${p.estado}, creado ${p.creado_en} UTC`,
    // Un pedido entregado o cancelado del que se queja, o uno que lleva mucho abierto, lo ve el equipo.
    caso: persona?.caso ?? (tarde || !abierto ? 'ayuda' : null),
  };
}

function delViaje(
  c: Contexto,
  v: Viaje,
  pide: PideViaje,
  tz: string,
  costo: Awaited<ReturnType<typeof loQueCosto>>,
): Comprobado {
  const i = c.idioma;
  const servicio = nombreDe(v.servicio, i);
  const hora = cuandoFue(v.creado_en, tz, i);
  const abierto = ABIERTOS.has(v.estado);
  const lineas: string[] = [];
  const nota = [
    `último viaje ${v.servicio} pedido ${v.creado_en} UTC: ${v.estado} (${v.actor}${v.motivo ? `, ${v.motivo}` : ''})`,
  ];
  if (Number(v.sueltas)) nota.push(`soltado por el conductor ${v.sueltas} vez/veces`);
  let caso: Comprobado['caso'] = null;
  const persona = LO_VE_UNA_PERSONA.get(pide);

  if (persona) {
    nota.unshift(persona.nota);
    lineas.push(
      di(
        i,
        `Lamento lo que te pasó. Tu último viaje fue de ${servicio}, pedido ${hora}, y ${enQueQuedo(v, i)}.`,
        `I’m sorry that happened. Your last ride was ${servicio}, requested ${hora}, and ${enQueQuedo(v, i)}.`,
      ),
    );
    caso = persona.caso;
  } else if (pide === 'codigo') {
    lineas.push(
      Number(v.pin_requerido) === 1
        ? di(
            i,
            'Ese viaje sí lleva código: lo ves en la pantalla de tu viaje, en la app Divoox. Díselo a tu conductor solo cuando ya estés con él.',
            'That ride does use a code: you’ll see it on your ride screen in the Divoox app. Give it to your driver only once you’re with them.',
          )
        : di(
            i,
            'Tu viaje no necesita código: el conductor lo inicia sin pedirte nada.',
            'Your ride doesn’t need a code: the driver starts it without asking you for anything.',
          ),
    );
    if (abierto) lineas.push(...enCurso(c, v));
  } else if (pide === 'no_lo_pidio') {
    lineas.push(
      di(
        i,
        `Esto es lo que veo en tu cuenta: un viaje de ${servicio} pedido ${hora}, y ${enQueQuedo(v, i)}.`,
        `This is what I see on your account: a ${servicio} ride requested ${hora}, and ${enQueQuedo(v, i)}.`,
      ),
      di(
        i,
        'Gracias por avisarme. ¿Alguien más usa tu teléfono o tu cuenta?',
        'Thanks for letting me know. Does anyone else use your phone or account?',
      ),
    );
    if (v.estado === 'buscando' || v.estado === 'asignado')
      lineas.push(
        di(
          i,
          'Si no lo quieres, ábrelo en la app y toca «Cancelar el viaje».',
          'If you don’t want it, open it in the app and tap “Cancel ride”.',
        ),
      );
    caso = 'ayuda';
  } else if (abierto) {
    if (pide === 'demora')
      lineas.push(di(i, 'Tienes razón, esa espera es larga.', 'You’re right, that’s a long wait.'));
    lineas.push(...enCurso(c, v));
    // Asignado hace rato y sin llegar: mientras le habla, el equipo ya lo está mirando.
    if (
      pide !== 'como_cancelo' &&
      v.estado === 'asignado' &&
      v.asignado_en &&
      minutosDesde(v.asignado_en) >= 20
    )
      caso = 'ayuda';
  } else {
    if (pide === 'demora')
      lineas.push(
        di(i, 'Lamento esa espera: es demasiado.', 'I’m sorry about that wait: it’s too long.'),
      );
    lineas.push(
      di(
        i,
        `Tu último viaje fue de ${servicio}, pedido ${hora}, y ${enQueQuedo(v, i)}.`,
        `Your last ride was ${servicio}, requested ${hora}, and ${enQueQuedo(v, i)}.`,
      ),
    );
    if (Number(v.sueltas) && v.estado !== 'terminado')
      lineas.push(
        Number(v.sueltas) === 1
          ? di(
              i,
              'Sí hubo un conductor que lo tomó y después lo soltó; ahí volvimos a buscarte otro.',
              'A driver did take it and then dropped it; we went back to finding you another one.',
            )
          : di(
              i,
              `Sí, ${v.sueltas} conductores lo tomaron y después lo soltaron; cada vez volvimos a buscarte otro.`,
              `Yes, ${v.sueltas} drivers took it and then dropped it; each time we went back to finding you another one.`,
            ),
      );
    const dinero = loQuePago(c, v, costo);
    lineas.push(dinero.texto);
    nota.push(dinero.nota);
    if (pide === 'si_se_hizo' && v.estado !== 'terminado') {
      // Pagó y el viaje no quedó hecho: el dinero de un conductor y de un pasajero lo mira una persona.
      lineas.push(
        di(
          i,
          'Me dices que el viaje sí se hizo. ¿Te llevó el mismo conductor que te salió en la app?',
          'You tell me the ride did happen. Was it the same driver the app showed you?',
        ),
      );
      caso = 'dinero';
    } else if (pide === 'cancelado' && v.estado === 'cancelado' && v.actor === 'cliente')
      lineas.push(
        di(
          i,
          'Si no lo cancelaste tú, dímelo y lo pasamos al equipo.',
          'If it wasn’t you who canceled it, tell me and we’ll pass it to the team.',
        ),
      );
    if (dinero.reclamable && pide !== 'como_cancelo') caso = 'dinero';
  }
  return {
    tema: 'viaje',
    queja: quejaDe(pide),
    respuesta: lineas.join('\n\n'),
    resumen: nota.join('; '),
    caso,
  };
}

/** Un viaje que está pasando AHORA: en qué va y dónde están los botones para hablarle. */
function enCurso(c: Contexto, v: Viaje): string[] {
  const i = c.idioma;
  const hablar = di(
    i,
    'En la pantalla de tu viaje tienes «Llamar» y «Escribirle al conductor» para hablarle ya mismo.',
    'On your ride screen you have “Call” and “Message your driver” to reach them right now.',
  );
  const cancelar = di(
    i,
    'Si ya no lo quieres, ahí mismo está «Cancelar el viaje».',
    'If you no longer want it, “Cancel ride” is right there too.',
  );
  if (v.estado === 'pago_pendiente')
    return [
      di(
        i,
        'Tu viaje está esperando que se complete el pago; apenas pase, buscamos conductor.',
        'Your ride is waiting for the payment to go through; as soon as it does, we look for a driver.',
      ),
    ];
  if (v.estado === 'buscando')
    return [
      di(
        i,
        `Tu viaje está abierto y todavía buscamos un conductor cerca de ti (lo pediste hace ${minutos(v.creado_en, i)}).`,
        `Your ride is open and we’re still looking for a driver near you (you requested it ${minutos(v.creado_en, i)} ago).`,
      ),
      cancelar,
    ];
  if (v.estado === 'asignado')
    return [
      di(
        i,
        `Tu conductor aceptó hace ${minutos(v.asignado_en ?? v.actualizado_en, i)} y va hacia ti. Lo ves moverse en el mapa de tu viaje.`,
        `Your driver accepted ${minutos(v.asignado_en ?? v.actualizado_en, i)} ago and is on the way. You can see them move on your ride’s map.`,
      ),
      hablar,
      cancelar,
    ];
  if (v.estado === 'conductor_llego')
    return [
      di(
        i,
        `Tu conductor marcó que llegó al punto de recogida hace ${minutos(v.llego_en ?? v.actualizado_en, i)}. Si no lo ves, llámalo: puede estar del otro lado de la calle.`,
        `Your driver marked that they reached the pickup point ${minutos(v.llego_en ?? v.actualizado_en, i)} ago. If you don’t see them, call: they may be across the street.`,
      ),
      hablar,
    ];
  return [
    di(
      i,
      `Tu viaje aparece en curso desde hace ${minutos(v.iniciado_en ?? v.actualizado_en, i)}. Si no estás en el vehículo, toca «No estoy en el vehículo» en la pantalla de tu viaje.`,
      `Your ride shows as in progress since ${minutos(v.iniciado_en ?? v.actualizado_en, i)} ago. If you’re not in the vehicle, tap “I’m not in the vehicle” on your ride screen.`,
    ),
    hablar,
  ];
}

const minutos = (s: string, i: Contexto['idioma']) => {
  const n = Math.max(1, minutosDesde(s));
  return n === 1 ? di(i, 'un minuto', 'one minute') : di(i, `${n} minutos`, `${n} minutes`);
};

function enQueQuedo(v: Viaje, i: Contexto['idioma']): string {
  switch (v.estado) {
    case 'terminado':
      return di(i, 'aparece terminado', 'it shows as completed');
    case 'sin_conductor':
      return di(
        i,
        'se cerró porque ningún conductor cercano lo tomó',
        'it closed because no nearby driver took it',
      );
    case 'no_show':
      return di(
        i,
        'el conductor marcó que llegó y no te encontró en el punto',
        'the driver marked that they arrived and didn’t find you at the pickup point',
      );
    case 'cancelado':
      return v.actor === 'cliente'
        ? di(i, 'aparece cancelado desde tu cuenta', 'it shows as canceled from your account')
        : v.actor === 'soporte'
          ? di(i, 'lo canceló nuestro equipo', 'our team canceled it')
          : di(i, 'aparece cancelado', 'it shows as canceled');
    default:
      return di(i, 'todavía aparece abierto', 'it still shows as open');
  }
}

function loQuePago(
  c: Contexto,
  v: Viaje,
  { deuda, saldo }: Awaited<ReturnType<typeof loQueCosto>>,
): { texto: string; nota: string; reclamable: boolean } {
  const i = c.idioma;
  const neto = Number(saldo?.neto ?? 0);
  const vuelto = Number(saldo?.vuelto ?? 0);
  const moneda = saldo?.moneda ?? 'USD';
  if (deuda) {
    const m = plata(deuda.monto, deuda.moneda, i);
    return {
      texto:
        deuda.estado === 'cobrada'
          ? di(
              i,
              `Por ese viaje se te cobró un cargo de ${m} porque el conductor ya había ido hacia ti.`,
              `You were charged a ${m} fee for that ride because the driver had already headed to you.`,
            )
          : di(
              i,
              `Por ese viaje quedó un cargo pendiente de ${m} porque el conductor ya había ido hacia ti.`,
              `That ride left a pending ${m} fee because the driver had already headed to you.`,
            ),
      nota: `cargo de ${m} (${deuda.estado})`,
      reclamable: true,
    };
  }
  if (v.estado === 'terminado') {
    return {
      texto:
        neto < 0
          ? di(
              i,
              `Se pagó con tu saldo: ${plata(neto, moneda, i)}.`,
              `It was paid with your balance: ${plata(neto, moneda, i)}.`,
            )
          : di(
              i,
              'No tienes nada pendiente por ese viaje.',
              'You have nothing pending for that ride.',
            ),
      nota: 'sin deuda',
      reclamable: false,
    };
  }
  if (v.cargo_motivo && v.cargo_estado === 'revision')
    return {
      texto: di(
        i,
        'No se te ha cobrado nada por ese viaje: el cargo quedó en revisión de nuestro equipo.',
        'You haven’t been charged for that ride: the fee is under review by our team.',
      ),
      nota: 'cargo en revisión, sin cobrar',
      reclamable: false,
    };
  if (neto < 0)
    return {
      texto: di(
        i,
        `De tu saldo salieron ${plata(neto, moneda, i)} por ese viaje y todavía no vuelven.`,
        `${plata(neto, moneda, i)} came out of your balance for that ride and hasn’t come back yet.`,
      ),
      nota: `saldo descontado sin devolver: ${plata(neto, moneda, 'es')}`,
      reclamable: true,
    };
  if (v.metodo_pago === 'tarjeta')
    return {
      texto: di(
        i,
        'No quedó ningún cargo por cancelar. Si tu banco muestra un monto retenido, se suelta solo.',
        'There’s no cancellation fee. If your bank shows a held amount, it’s released on its own.',
      ),
      nota: 'sin deuda; pagaba con tarjeta',
      reclamable: false,
    };
  return {
    texto:
      vuelto > 0
        ? di(
            i,
            `No se te cobró nada: los ${plata(vuelto, moneda, i)} volvieron a tu saldo.`,
            `You weren’t charged: the ${plata(vuelto, moneda, i)} went back to your balance.`,
          )
        : di(
            i,
            'No se te cobró nada ni debes nada por ese viaje.',
            'You weren’t charged and you owe nothing for that ride.',
          ),
    nota: 'sin cobro ni deuda',
    reclamable: false,
  };
}

/** El conductor pregunta por un viaje SUYO: su última asignación, en qué quedó y qué pasó con su comisión. */
export async function comprobarViajeDelConductor(c: Contexto): Promise<Comprobado | null> {
  const id = c.persona.usuario_id;
  if (!id) return null;
  const i = c.idioma;
  const [a, tz] = await Promise.all([
    c.db
      .prepare(
        `SELECT a.operacion_id AS id, a.inicio, a.resultado, a.motivo, o.servicio_id AS servicio, v.estado
           FROM asignaciones_operacion a JOIN operaciones o ON o.id = a.operacion_id
           LEFT JOIN viajes v ON v.operacion_id = a.operacion_id
          WHERE a.conductor_id = ? AND a.inicio >= datetime('now', '-${DIAS} days')
          ORDER BY a.inicio DESC LIMIT 1`,
      )
      .bind(id)
      .first<{
        id: string;
        inicio: string;
        resultado: string | null;
        motivo: string;
        servicio: string;
        estado: string | null;
      }>(),
    horaDe(c),
  ]);
  if (!a) return null;
  const { results } = await c.db
    .prepare(
      `SELECT concepto, monto, moneda FROM libro
        WHERE referencia >= ?1 || ':' AND referencia < ?1 || ';' AND cuenta_id = ?2 AND bolsillo = 'prepago'`,
    )
    .bind(`reserva_viaje:${a.id}:${id}`, id)
    .all<{ concepto: string; monto: number; moneda: string }>();
  const neto = results.reduce((n, x) => n + Number(x.monto), 0);
  const moneda = results[0]?.moneda ?? 'USD';
  const QUEDO = new Map<string, [string, string]>([
    ['completada', ['quedó terminado', 'was completed']],
    ['cancelada', ['lo canceló el pasajero', 'was canceled by the rider']],
    [
      'no_show',
      ['quedó como «el pasajero no se presentó»', 'was closed as “the rider didn’t show up”'],
    ],
    ['liberada_conductor', ['aparece soltado desde tu app', 'shows as dropped from your app']],
    ['liberada_sistema', ['se le pasó a otro conductor', 'was passed to another driver']],
    [
      'reasignada_soporte',
      ['nuestro equipo se lo pasó a otro conductor', 'was reassigned by our team'],
    ],
  ]);
  const [es, en] = (a.resultado && QUEDO.get(a.resultado)) || [
    'sigue abierto: ábrelo en Divoox Driver para terminarlo',
    'is still open: open it in Divoox Driver to finish it',
  ];
  const lineas = [
    di(
      i,
      `Tu último viaje de ${nombreDe(a.servicio, i)} lo aceptaste ${cuandoFue(a.inicio, tz, i)} y ${es}.`,
      `You accepted your last ${nombreDe(a.servicio, i)} trip ${cuandoFue(a.inicio, tz, i)} and it ${en}.`,
    ),
  ];
  if (results.length)
    lineas.push(
      neto >= 0
        ? di(
            i,
            'La comisión que se apartó volvió completa a tu saldo.',
            'The fee that was set aside went back to your balance in full.',
          )
        : di(
            i,
            `De tu saldo salieron ${plata(neto, moneda, i)} por la comisión.`,
            `${plata(neto, moneda, i)} came out of your balance for the fee.`,
          ),
    );
  return {
    tema: 'viaje',
    respuesta: lineas.join('\n\n'),
    resumen: `última asignación ${a.servicio} ${a.inicio} UTC: ${a.resultado ?? 'abierta'}${a.motivo ? ` (${a.motivo})` : ''}; comisión neta ${plata(neto, moneda, 'es')}${neto < 0 ? ' en contra' : ''}`,
    caso: 'ayuda',
  };
}

/** El conductor habla de un viaje suyo y no hay ninguno aceptado a la vista: se le dice y se le pide el dato. */
export function sinViajeAceptado(c: Contexto): Comprobado {
  return {
    tema: 'viaje',
    queja: 'sin_asignacion',
    respuesta: di(
      c.idioma,
      `Revisé tu cuenta y no veo ningún viaje aceptado por ti en los últimos ${DIAS} días.\n\n${PIDE_EL_DIA[0]}`,
      `I checked your account and I don’t see any trip you accepted in the last ${DIAS} days.\n\n${PIDE_EL_DIA[1]}`,
    ),
    resumen: `sin viajes aceptados en ${DIAS} días`,
    caso: null,
    nada: true,
  };
}

/** Algo del pasajero quedó en su vehículo: el equipo ubica a la persona; aquí no sale ningún dato de ella. */
export async function comprobarOlvidado(c: Contexto): Promise<Comprobado> {
  const r = await comprobarViajeDelConductor(c);
  return {
    tema: 'viaje',
    queja: 'olvidado',
    respuesta: di(
      c.idioma,
      'Gracias por avisar. Guárdalo contigo mientras ubicamos al pasajero.',
      'Thanks for letting us know. Keep it with you while we reach the rider.',
    ),
    resumen: `algo del pasajero quedó en su vehículo; ${r?.resumen ?? `sin viajes aceptados en ${DIAS} días`}`,
    caso: 'ayuda',
  };
}

/** Contestó el dato que se le pidió porque en su cuenta no se veía nada: con eso lo busca una persona. */
export function conElDato(c: Contexto): Comprobado {
  return {
    tema: 'viaje',
    queja: 'dato',
    respuesta: di(c.idioma, 'Gracias por el dato.', 'Thanks for that.'),
    resumen: `da el dato de un viaje que no se ve en su cuenta en ${DIAS} días`,
    caso: 'ayuda',
    nada: true,
  };
}

/** El pasajero no le pagó: no se promete nada, el equipo lo ve con su último viaje ya comprobado. */
export async function comprobarSinPago(c: Contexto): Promise<Comprobado> {
  const r = await comprobarViajeDelConductor(c);
  return {
    tema: 'viaje',
    queja: 'sin_pago',
    respuesta: di(
      c.idioma,
      'Lamento que te pasara eso con el pago del viaje.',
      'I’m sorry that happened with the payment for your trip.',
    ),
    resumen: `dice que el pasajero no le pagó; ${r?.resumen ?? `sin viajes aceptados en ${DIAS} días`}`,
    caso: 'dinero',
  };
}
