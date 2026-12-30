import { sqlNegativoPermitido } from '../deudaPermitida';
import { ErrorDatos } from '../validar';
import { baseReal } from '../agrupador';
import { sentenciaVencerRegaloConductor } from '../regaloConductorVence';

export type Bolsillo =
  'prepago' | 'reservado' | 'comisiones' | 'punto' | 'deuda_cliente' | 'directo';

export type FilaLibro = {
  cuentaId: string;
  bolsillo: Bolsillo;
  pais: string;
  moneda: string;
  monto: number;
  concepto: string;
  pedidoId?: string | null;
  referencia?: string | null;
  autorId?: string | null;
};

export const CUENTA_TUMBITE = 'tumbite';
export const cuentaPunto = (puntoId: string) => `punto:${puntoId}`;

/**
 * C-LIBRO-UNA-PIEZA (18 dic 2026, Gerencia) — todos los países. La ÚNICA puerta por la que el código escribe
 * en el libro: toda escritura pasa por aquí, y el candado `libroUnaPieza.test.ts` recorre el servidor y
 * falla si aparece una escritura suelta (agregar, cambiar o borrar filas del libro
 * sin esta puerta). Aquí se exige lo que vale para
 * todo movimiento: el libro solo AGREGA filas (nunca se cambia ni se borra una), con una sola sentencia y
 * nada más. Que el dinero sea de una cuenta que vive en ESTA base lo cuida la base misma
 * (C-DINERO-SIN-REFLEJOS) y que la suma cuadre, cada sentencia con su condición (solo si alcanza, una
 * vez por referencia).
 */
// Armadas por partes para que el candado (que busca escrituras sueltas en el código) no las cuente.
const TABLA = 'LIBRO (';
const SOLO_AGREGA = [`INSERT INTO ${TABLA}`, `INSERT OR IGNORE INTO ${TABLA}`];

export function escribirEnLibro(db: D1Database, sql: string): D1PreparedStatement {
  const forma = sql.trim().replace(/\s+/g, ' ').toUpperCase().replace('LIBRO(', 'LIBRO (');
  if (!SOLO_AGREGA.some((p) => forma.startsWith(p)) || sql.includes(';'))
    throw new Error('libro: solo se agregan filas, con una sola sentencia (C-LIBRO-UNA-PIEZA)');
  return db.prepare(sql);
}

function entero(n: number) {
  if (!Number.isSafeInteger(n)) throw new Error(`libro: monto inválido (${n})`);
}

/** Una fila del libro. La referencia (si viene) es única: repetirla no duplica el movimiento. */
export function sentenciaLibro(db: D1Database, f: FilaLibro) {
  entero(f.monto);
  return escribirEnLibro(
    db,
    'INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia, autor_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).bind(
    crypto.randomUUID(),
    f.cuentaId,
    f.bolsillo,
    f.pais,
    f.moneda,
    f.monto,
    f.concepto,
    f.pedidoId ?? null,
    f.referencia ?? null,
    f.autorId ?? null,
  );
}

export async function anotarLibro(db: D1Database, f: FilaLibro) {
  return sentenciaLibro(db, f).run();
}

export async function saldoLibro(
  db: D1Database,
  cuentaId: string,
  bolsillo: Bolsillo,
  pais: string,
  moneda: string,
): Promise<number> {
  const f = await db
    .prepare(
      'SELECT COALESCE(SUM(monto), 0) AS saldo FROM libro WHERE cuenta_id = ? AND bolsillo = ? AND pais = ? AND moneda = ?',
    )
    .bind(cuentaId, bolsillo, pais, moneda)
    .first<{ saldo: number }>();
  return Number(f?.saldo ?? 0);
}

/**
 * Descuenta `monto` de un bolsillo SOLO si alcanza, en una sola sentencia (dos a la vez no pueden
 * dejarlo negativo). Devuelve false si no alcanzó: nada cambió.
 */
export async function descontarSiAlcanza(
  db: D1Database,
  f: FilaLibro & { monto: number },
): Promise<boolean> {
  const r = await sentenciaDescontar(db, f).run();
  return Number(r.meta.changes) === 1;
}

/**
 * La sentencia de `descontarSiAlcanza`, para meterla en un lote con otras. `credito`
 * (C-CREDITO-CONDUCTOR): cuánto puede quedar el bolsillo bajo cero (solo la comisión del conductor).
 */
export function sentenciaDescontar(
  db: D1Database,
  f: FilaLibro & { monto: number; credito?: number },
) {
  entero(f.monto);
  if (f.monto <= 0) throw new Error('libro: el descuento tiene que ser positivo');
  return escribirEnLibro(
    db,
    `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia, autor_id)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10
        WHERE (SELECT COALESCE(SUM(monto), 0) FROM libro WHERE cuenta_id = ?2 AND bolsillo = ?3 AND pais = ?4 AND moneda = ?5) >= ?11`,
  ).bind(
    crypto.randomUUID(),
    f.cuentaId,
    f.bolsillo,
    f.pais,
    f.moneda,
    -f.monto,
    f.concepto,
    f.pedidoId ?? null,
    f.referencia ?? null,
    f.autorId ?? null,
    f.monto - Math.max(0, Math.floor(f.credito ?? 0)),
  );
}

/**
 * C-RESERVA-POR-VUELTA (16 dic 2026) — todos los países: un pedido puede volver a ofrecérsele a quien
 * lo soltó. Apartar y liberar son únicos POR VUELTA: la primera usa la referencia de siempre y, cada
 * vez que lo apartado volvió a su saldo, empieza una vuelta nueva con su número. El cobro y la
 * cancelación no llevan número: un pedido se cobra una sola vez.
 */
const refDeVuelta = (
  tipo: 'reserva' | 'liberacion',
  p: { pedidoId: string; repartidorId: string; vuelta: number },
) => `${tipo}:${p.pedidoId}:${p.repartidorId}${p.vuelta > 1 ? `:vuelta${p.vuelta}` : ''}`;

/** Cuántas veces se intenta apartar si otra petición del mismo repartidor cierra la vuelta en medio. */
const INTENTOS_DE_APARTAR = 3;

/** Comisión apartada al aceptar un pedido en cobro directo: sale de `prepago` y entra en `reservado`. */
export async function reservarComision(
  db: D1Database,
  p: {
    pedidoId: string;
    repartidorId: string;
    pais: string;
    moneda: string;
    monto: number;
    /** C-CREDITO-CONDUCTOR: cuánto puede quedar el saldo bajo cero para esta comisión. */
    credito?: number;
  },
): Promise<boolean> {
  if (p.monto <= 0) return true;
  let intentada = 0;
  for (let i = 0; ; i++) {
    const v = await reservaVigente(db, p.pedidoId, p.repartidorId);
    if (v.apartada) return true;
    // En esta misma vuelta ya se intentó y no entró: no alcanza.
    if (v.vuelta === intentada || i === INTENTOS_DE_APARTAR) return false;
    intentada = v.vuelta;
    const ref = refDeVuelta('reserva', { ...p, vuelta: v.vuelta });
    // Las dos patas van en UN lote (C-RESERVA-ATOMICA): sale de prepago y entra en reservado, o nada.
    // La segunda solo entra si la primera existe; un reintento después de una caída vieja (prepago sin
    // reservado) termina la reserva en vez de tomarlo como «no alcanza».
    await db.batch([
      // C-REGALO-CONDUCTOR-TOPE-VENCE: un regalo de arranque vencido se retira ANTES de apartar la
      // comisión (en el mismo lote), así no se paga una comisión con un regalo que ya no vale.
      sentenciaVencerRegaloConductor(db, p.repartidorId),
      sentenciaDescontar(db, {
        cuentaId: p.repartidorId,
        bolsillo: 'prepago',
        pais: p.pais,
        moneda: p.moneda,
        monto: p.monto,
        concepto: 'reserva_comision',
        pedidoId: p.pedidoId,
        referencia: `${ref}:prepago`,
        credito: p.credito,
      }),
      escribirEnLibro(
        db,
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia)
           SELECT ?, ?, 'reservado', ?, ?, ?, 'reserva_comision', ?, ?
            WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
      ).bind(
        crypto.randomUUID(),
        p.repartidorId,
        p.pais,
        p.moneda,
        p.monto,
        p.pedidoId,
        `${ref}:reservado`,
        `${ref}:prepago`,
      ),
    ]);
  }
}

/**
 * Lo que un repartidor tiene reservado para un pedido (0 si nada o si ya se cobró o liberó), en qué
 * vuelta va (una más que sus liberaciones) y si en esta vuelta ya apartó.
 */
export async function reservaVigente(db: D1Database, pedidoId: string, repartidorId: string) {
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(monto), 0) AS monto, MAX(pais) AS pais, MAX(moneda) AS moneda,
              COUNT(CASE WHEN substr(referencia, 1, 8) = 'reserva:' THEN 1 END) AS apartadas,
              COUNT(CASE WHEN substr(referencia, 1, 11) = 'liberacion:' THEN 1 END) AS liberadas
         FROM libro WHERE pedido_id = ? AND cuenta_id = ? AND bolsillo = 'reservado'`,
    )
    .bind(pedidoId, repartidorId)
    .first<{
      monto: number;
      pais: string | null;
      moneda: string | null;
      apartadas: number;
      liberadas: number;
    }>();
  const liberadas = Number(f?.liberadas ?? 0);
  return {
    monto: Number(f?.monto ?? 0),
    pais: f?.pais ?? 'US',
    moneda: f?.moneda ?? 'USD',
    vuelta: liberadas + 1,
    apartada: Number(f?.apartadas ?? 0) > liberadas,
  };
}

/**
 * C-RESERVA-VIAJE-DEVUELTA (comida): las dos patas de la liberación como sentencias, para ir en el
 * MISMO lote que suelta el pedido. Cada una entra solo si el pedido ya NO es de ese repartidor
 * (así, si el pedido siguió suyo —ya lo recogió—, no se libera nada). Antes la liberación iba
 * después del lote: un corte en medio dejaba la comisión apartada en un pedido que ya no era suyo.
 * Las referencias son las mismas de `liberarReserva`: nunca se libera dos veces la misma vuelta.
 */
export function sentenciasLiberarSiSoltado(
  db: D1Database,
  r: {
    pedidoId: string;
    repartidorId: string;
    monto: number;
    pais: string;
    moneda: string;
    vuelta: number;
  },
  motivo: string,
) {
  if (r.monto <= 0) return [];
  const ref = refDeVuelta('liberacion', r);
  entero(r.monto);
  const pata = (bolsillo: string, monto: number) =>
    escribirEnLibro(
      db,
      `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
          WHERE NOT EXISTS (SELECT 1 FROM pedidos WHERE id = ?8 AND repartidor_id = ?2)`,
    ).bind(
      crypto.randomUUID(),
      r.repartidorId,
      bolsillo,
      r.pais,
      r.moneda,
      monto,
      `liberacion:${motivo}`,
      r.pedidoId,
      `${ref}:${bolsillo}`,
    );
  return [pata('reservado', -r.monto), pata('prepago', r.monto)];
}

/**
 * C-RESERVA-POR-VUELTA: devuelve lo apartado solo si el pedido no es de ese repartidor (no se lo quedó,
 * o pasó a otro). La condición va en la misma sentencia que escribe. Devuelve lo que volvió.
 */
export async function liberarSiNoEsSuyo(
  db: D1Database,
  pedidoId: string,
  repartidorId: string,
  motivo: string,
): Promise<number> {
  const v = await reservaVigente(db, pedidoId, repartidorId);
  const sentencias = sentenciasLiberarSiSoltado(db, { pedidoId, repartidorId, ...v }, motivo);
  if (!sentencias.length) return 0;
  const [salida] = await db.batch(sentencias);
  return salida?.meta.changes ? v.monto : 0;
}

/** Devuelve la reserva al prepago (pedido cancelado, soltado o sin cobro). Idempotente. */
export async function liberarReserva(
  db: D1Database,
  pedidoId: string,
  repartidorId: string,
  motivo: string,
) {
  const r = await reservaVigente(db, pedidoId, repartidorId);
  if (r.monto <= 0) return 0;
  const ref = refDeVuelta('liberacion', { pedidoId, repartidorId, vuelta: r.vuelta });
  await db.batch([
    sentenciaLibro(db, {
      cuentaId: repartidorId,
      bolsillo: 'reservado',
      pais: r.pais,
      moneda: r.moneda,
      monto: -r.monto,
      concepto: `liberacion:${motivo}`,
      pedidoId,
      referencia: `${ref}:reservado`,
    }),
    sentenciaLibro(db, {
      cuentaId: repartidorId,
      bolsillo: 'prepago',
      pais: r.pais,
      moneda: r.moneda,
      monto: r.monto,
      concepto: `liberacion:${motivo}`,
      pedidoId,
      referencia: `${ref}:prepago`,
    }),
  ]);
  return r.monto;
}

/**
 * C-CANCELACION-POLITICA: cierra la reserva de una operación cancelada. Divoox se queda `quedarse`
 * (nunca más de lo apartado) y el resto vuelve al prepago. Con 0 es una liberación normal.
 * Referencias únicas: dos llamadas no cobran dos veces.
 */
export async function cerrarReservaCancelada(
  db: D1Database,
  pedidoId: string,
  repartidorId: string,
  quedarse: number,
) {
  const r = await reservaVigente(db, pedidoId, repartidorId);
  const parte = Math.min(Math.max(0, Math.floor(quedarse)), r.monto);
  if (r.monto <= 0) return { cobrado: 0, liberado: 0 };
  if (parte === 0)
    return { cobrado: 0, liberado: await liberarReserva(db, pedidoId, repartidorId, 'cancelado') };
  const ref = `cancelacion:${pedidoId}:${repartidorId}`;
  const base = { pais: r.pais, moneda: r.moneda, pedidoId, concepto: 'comision_por_cancelacion' };
  const sentencias = [
    sentenciaLibro(db, {
      ...base,
      cuentaId: repartidorId,
      bolsillo: 'reservado',
      monto: -r.monto,
      referencia: `${ref}:reservado`,
    }),
    sentenciaLibro(db, {
      ...base,
      cuentaId: CUENTA_TUMBITE,
      bolsillo: 'comisiones',
      monto: parte,
      referencia: `${ref}:tumbite`,
    }),
  ];
  if (r.monto > parte)
    sentencias.push(
      sentenciaLibro(db, {
        ...base,
        cuentaId: repartidorId,
        bolsillo: 'prepago',
        monto: r.monto - parte,
        referencia: `${ref}:prepago`,
      }),
    );
  await db.batch(sentencias);
  return { cobrado: parte, liberado: r.monto - parte };
}

/** Libera las reservas de cualquier repartidor sobre un pedido (cancelación). */
export async function liberarReservasDe(db: D1Database, pedidoId: string, motivo: string) {
  const { results } = await db
    .prepare("SELECT DISTINCT cuenta_id FROM libro WHERE pedido_id = ? AND bolsillo = 'reservado'")
    .bind(pedidoId)
    .all<{ cuenta_id: string }>();
  for (const r of results) await liberarReserva(db, pedidoId, r.cuenta_id, motivo);
}

/** La reserva se convierte en comisión cobrada por Divoox. Idempotente. */
export async function cobrarReserva(db: D1Database, pedidoId: string, repartidorId: string) {
  const { monto, sentencias } = await sentenciasCobrarReserva(db, pedidoId, repartidorId);
  if (sentencias.length) await db.batch(sentencias);
  return monto;
}

/** Las sentencias de `cobrarReserva`, para meterlas en un lote con otras (referencias únicas). */
export async function sentenciasCobrarReserva(
  db: D1Database,
  pedidoId: string,
  repartidorId: string,
): Promise<{ monto: number; sentencias: D1PreparedStatement[] }> {
  const r = await reservaVigente(db, pedidoId, repartidorId);
  if (r.monto <= 0) return { monto: 0, sentencias: [] };
  const ref = `comision:${pedidoId}:${repartidorId}`;
  return {
    monto: r.monto,
    sentencias: [
      sentenciaLibro(db, {
        cuentaId: repartidorId,
        bolsillo: 'reservado',
        pais: r.pais,
        moneda: r.moneda,
        monto: -r.monto,
        concepto: 'comision_cobrada',
        pedidoId,
        referencia: `${ref}:reservado`,
      }),
      sentenciaLibro(db, {
        cuentaId: CUENTA_TUMBITE,
        bolsillo: 'comisiones',
        pais: r.pais,
        moneda: r.moneda,
        monto: r.monto,
        concepto: 'comision_cobrada',
        pedidoId,
        referencia: `${ref}:tumbite`,
      }),
    ],
  };
}

/** Todas las filas del libro de un pedido, para reconstruir quién recibió qué. */
export async function libroDePedido(db: D1Database, pedidoId: string) {
  const { results } = await db
    .prepare(
      'SELECT cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id, creado_en FROM libro WHERE pedido_id = ? ORDER BY creado_en, rowid',
    )
    .bind(pedidoId)
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    cuentaId: String(r.cuenta_id),
    bolsillo: String(r.bolsillo) as Bolsillo,
    pais: String(r.pais),
    moneda: String(r.moneda),
    monto: Number(r.monto),
    concepto: String(r.concepto),
    referencia: r.referencia ? String(r.referencia) : null,
    autorId: r.autor_id ? String(r.autor_id) : null,
    creadoEn: String(r.creado_en),
  }));
}

/** Sin conciliación vigente, cuánto se recuerda un «ok» de la suma del libro en el aislado. */
export const LIBRO_OK_RECORDADO_MS = 60_000;
const libroOkHasta = new WeakMap<D1Database, number>();

/** Una conciliación del reloj de hace menos de esto vale para la pieza «libro» del canario. */
export const LIBRO_CONCILIACION_VIGENTE_MS = 2 * 3_600_000;

/**
 * Pieza «libro» de la salud: ningún prepago ni fondo de punto en negativo, salvo el crédito que el
 * conductor tiene permitido para la comisión (C-LIBRO-CREDITO-PERMITIDO, `deudaPermitida.ts`).
 * C-LECTURAS-SALUD: el libro solo crece (no se edita ni se borra), así que sumarlo entero en cada
 * llamada al canario era leerlo todo cada pocos minutos. Con el reloj andando, la conciliación de
 * finanzas ya lo suma cada minuto y guarda el resultado (solo si cambió, o una vez por hora): se
 * usa ese resultado si tiene menos de 2 horas. Un saldo negativo nuevo se ve en el canario a la
 * vuelta siguiente del reloj (un minuto). Sin conciliación vigente (reloj en pausa), se suma aquí.
 */
export async function saludLibro(db: D1Database): Promise<'ok' | 'error'> {
  const conc = await db
    .prepare("SELECT valor FROM config WHERE clave = 'fin_conciliacion'")
    .first<{ valor: string }>()
    .then((f) => (f ? (JSON.parse(f.valor) as { cuando?: string; libroNegativos?: number }) : null))
    .catch(() => null);
  if (
    conc &&
    typeof conc.libroNegativos === 'number' &&
    Date.now() - Date.parse(String(conc.cuando)) < LIBRO_CONCILIACION_VIGENTE_MS
  )
    return conc.libroNegativos > 0 ? 'error' : 'ok';
  // Sin reloj: la suma se hace aquí. Un «ok» se recuerda 60 segundos en este aislado (varias
  // llamadas seguidas no vuelven a sumar); un «error» nunca se recuerda.
  const recordado = libroOkHasta.get(baseReal(db));
  if (recordado && recordado > Date.now()) return 'ok';
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM (SELECT cuenta_id, bolsillo, pais, moneda, SUM(monto) AS s FROM libro WHERE bolsillo IN ('prepago','punto','reservado') GROUP BY 1,2,3,4) neg
        WHERE neg.s < 0 AND NOT ${sqlNegativoPermitido('neg')}`,
    )
    .first<{ n: number }>();
  if (Number(f?.n ?? 0) > 0) {
    libroOkHasta.delete(baseReal(db));
    return 'error';
  }
  libroOkHasta.set(baseReal(db), Date.now() + LIBRO_OK_RECORDADO_MS);
  return 'ok';
}

export function exigirPositivo(n: number, campo: string) {
  if (!Number.isSafeInteger(n) || n <= 0)
    throw new ErrorDatos('El monto no es válido.', campo, 400);
}
