import {
  ESTADO_VISIBLE,
  TOPES_CUPON_COMIDA,
  anularCuponesComida,
  codigoCuponComida,
  crearLoteCuponesComida,
} from './cuponesComida';
import type { QuienOpera } from './gerentesOperaciones';
import { usaPagoRestaurante } from './internacional/pagoComida';
import { zonasDeRegistros } from './registrosCiudad';
import { sqlTieneQueVender } from './servicioSinOferta';
import {
  type AlcancePermiso,
  fechaLocal,
  formatearMonto,
  instanteLocal,
} from '@tumbite/compartido';
import { ErrorDatos } from './validar';

/**
 * C-CUPON-COMIDA-GERENTE (26 dic 2026, Richard: «el gerente de zona… irá a visitar un negocio y
 * llegará a un acuerdo… comprará 30, 40 combos… dejarlo abierto para que el mismo gerente agregue los
 * datos y genere el cupón con el precio correcto») — todos los países con pago directo al comercio.
 *
 * El Gerente le paga los combos al comercio, en persona, con su dinero. Aquí solo queda ANOTADO (el
 * lote, con su combo, su precio, cuántos son y la captura del pago): no se mueve ninguna caja ni
 * billetera. Lo que cuida al comercio y al dinero: la captura es obligatoria y no se repite (se
 * compara la huella de la imagen), el comercio tiene que poder recibir pagos, recibe un aviso de cada
 * lote y de cada anulación, el equipo ve los lotes con su Gerente y puede anularlos, y hay topes.
 *
 * El lote y sus cupones nacen JUNTOS en una sola transacción: o queda todo, o no queda nada (un fallo
 * a mitad no deja un lote cojo ni quema la captura), y los topes cuentan siempre lotes completos.
 */
export const TOPES_CUPON_GERENTE = {
  /** Cuántos cupones salen en un lote del Gerente. */
  porLote: 40,
  /** Cuántos cupones puede generar un Gerente en un día (hora del servidor). */
  porDia: 100,
  /** Cuántos cupones suyos pueden estar sin usar a la vez. */
  sinUsar: 200,
  /** El lote vence, como mucho, a estos días. */
  diasMaximo: 60,
  /** Largo del nombre del combo. */
  comboMaximo: 80,
  /** Cuántos lotes trae cada página de «Tus cupones». */
  lotesPorPagina: 30,
} as const;

/** Dónde vive la captura del pago de un lote (siempre privada). */
export const prefijoCapturaCombo = (agenteId: string) => `cupon-combo/${agenteId}/`;

type Agente = Pick<QuienOpera, 'id' | 'operador'>;

const SIN_PRUEBA = `NOT (COALESCE(u.es_prueba, 0) = 1 OR lower(u.correo) LIKE '%@windoce.com' OR lower(u.nombre) LIKE '%soporte%')`;

/** Con cuenta vigente para recibir el pago: sin ella el pedido con cupón se rechaza. */
const CON_CUENTA = `EXISTS (SELECT 1 FROM cuentas_cobro_restaurante q
  WHERE q.restaurante_id = r.id AND q.pais = z.pais AND q.activa = 1 AND q.activa_desde <= datetime('now'))`;

const utc = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');

/** El primer y el último día que se puede elegir como vencimiento, en la fecha local de la ciudad. */
export function fechasCupon(zonaHoraria: string, ahora = new Date()) {
  return {
    hoy: fechaLocal(zonaHoraria, ahora),
    maximo: fechaLocal(
      zonaHoraria,
      new Date(ahora.getTime() + TOPES_CUPON_GERENTE.diasMaximo * 86_400_000),
    ),
  };
}

/** El último segundo de ese día en la ciudad, en UTC (como se guarda `vence_en`). */
export const finDelDiaLocal = (dia: string, zonaHoraria: string) =>
  utc(new Date(instanteLocal(dia, '23:59', zonaHoraria).getTime() + 59_000));

/**
 * Los comercios de SUS ciudades: a cuáles ya les puede comprar combos (aprobados, con carta y con su
 * cuenta para recibir pagos) y cuáles tienen carta pero todavía no cargaron esa cuenta.
 */
export async function comerciosDelGerente(db: D1Database, a: Agente, alcance: AlcancePermiso) {
  const { zonas } = await zonasDeRegistros(db, a, alcance);
  if (!zonas.length) return { listos: [], sinCuenta: [] };
  const marcas = zonas.map((_, i) => `?${i + 1}`).join(', ');
  const { results } = await db
    .prepare(
      `SELECT r.id, r.nombre, r.zona_id, z.nombre AS ciudad, z.moneda, z.pais, z.zona_horaria,
              ${CON_CUENTA} AS con_cuenta
         FROM restaurantes r JOIN zonas z ON z.id = r.zona_id JOIN usuarios u ON u.id = r.dueno_id
        WHERE r.zona_id IN (${marcas}) AND r.estado = 'aprobado' AND ${sqlTieneQueVender('r')}
          AND ${SIN_PRUEBA}
        ORDER BY r.nombre LIMIT 300`,
    )
    .bind(...zonas.map((z) => z.id))
    .all<{
      id: string;
      nombre: string;
      zona_id: string;
      ciudad: string;
      moneda: string;
      pais: string;
      zona_horaria: string;
      con_cuenta: number;
    }>();
  const directo = new Map<string, boolean>();
  for (const r of results)
    if (!directo.has(r.pais)) directo.set(r.pais, await usaPagoRestaurante(db, r.pais));
  const suyos = results.filter((r) => directo.get(r.pais));
  return {
    listos: suyos
      .filter((r) => Number(r.con_cuenta) === 1)
      .map((r) => ({
        id: r.id,
        nombre: r.nombre,
        ciudad: r.ciudad,
        moneda: r.moneda,
        zonaId: r.zona_id,
        zonaHoraria: r.zona_horaria,
        ...fechasCupon(r.zona_horaria),
      })),
    sinCuenta: suyos
      .filter((r) => Number(r.con_cuenta) !== 1)
      .map((r) => ({ id: r.id, nombre: r.nombre, ciudad: r.ciudad })),
  };
}

/** Los comercios a los que ya les puede comprar combos. */
export const comerciosParaCupon = async (db: D1Database, a: Agente, alcance: AlcancePermiso) =>
  (await comerciosDelGerente(db, a, alcance)).listos;

/** Lo que el Gerente lleva generado hoy y lo que tiene sin usar (para los topes y su pantalla). */
export async function usoCuponesGerente(db: D1Database, agenteId: string) {
  const f = await db
    .prepare(
      `SELECT
         (SELECT COALESCE(SUM(cantidad), 0) FROM lotes_cupon_comida
           WHERE agente_id = ?1 AND creado_en >= datetime('now', 'start of day')) AS hoy,
         (SELECT COUNT(*) FROM cupones_comida cc JOIN lotes_cupon_comida l ON l.lote = cc.lote
           WHERE l.agente_id = ?1 AND cc.estado = 'libre'
             AND (cc.vence_en IS NULL OR cc.vence_en >= datetime('now'))) AS sin_usar`,
    )
    .bind(agenteId)
    .first<{ hoy: number; sin_usar: number }>();
  return { hoy: Number(f?.hoy ?? 0), sinUsar: Number(f?.sin_usar ?? 0) };
}

export type NuevoLoteGerente = {
  restauranteId: string;
  combo: string;
  valor: number;
  cantidad: number;
  /** AAAA-MM-DD: el último día que sirve, en la fecha local de la ciudad. Obligatorio. */
  vence: string;
  /** La clave de la captura que subió (sin prefijo). */
  captura: string;
};

async function huellaDe(bytes: ArrayBuffer) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Crea el lote del Gerente. Todo lo que cuida el dinero se comprueba aquí, en el servidor: el
 * comercio es de SUS ciudades, está aprobado, tiene carta y puede recibir pagos; la captura existe,
 * es suya y esa imagen no respalda otra compra; los topes por lote, por día y sin usar se cumplen
 * DENTRO de la transacción que crea el lote con sus cupones (dos lotes a la vez no los saltan).
 */
export async function crearLoteGerente(
  db: D1Database,
  bucket: R2Bucket | undefined,
  a: Agente,
  alcance: AlcancePermiso,
  d: NuevoLoteGerente,
) {
  const combo = d.combo.trim().replace(/\s+/g, ' ');
  if (combo.length < 3 || combo.length > TOPES_CUPON_GERENTE.comboMaximo)
    throw new ErrorDatos(
      'Escribe qué combo lleva el cupón (por ejemplo: «Perro caliente con refresco»).',
      'combo',
      422,
    );
  if (
    !Number.isSafeInteger(d.cantidad) ||
    d.cantidad < 1 ||
    d.cantidad > TOPES_CUPON_GERENTE.porLote
  )
    throw new ErrorDatos(
      `Un lote lleva entre 1 y ${TOPES_CUPON_GERENTE.porLote} cupones.`,
      'cantidad',
      422,
    );
  const suyos = await comerciosDelGerente(db, a, alcance);
  const comercio = suyos.listos.find((c) => c.id === d.restauranteId);
  if (!comercio) {
    if (suyos.sinCuenta.some((c) => c.id === d.restauranteId))
      throw new ErrorDatos(
        'Ese comercio todavía no cargó su cuenta para recibir pagos. Ayúdalo a cargarla en Divoox Merchant antes de comprarle combos.',
        'restauranteId',
        409,
      );
    throw new ErrorDatos(
      'Ese comercio no es de tu ciudad, o todavía no está aprobado con su carta.',
      'restauranteId',
      409,
    );
  }
  if (!Number.isSafeInteger(d.valor) || d.valor <= 0 || d.valor > TOPES_CUPON_COMIDA.valorMaximo)
    throw new ErrorDatos(
      `Cada cupón cubre como mucho ${formatearMonto(TOPES_CUPON_COMIDA.valorMaximo, comercio.moneda, 'es')} de comida.`,
      'valor',
      422,
    );
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.vence) || d.vence < comercio.hoy || d.vence > comercio.maximo)
    throw new ErrorDatos(
      `Elige hasta qué día sirven los cupones (como mucho ${TOPES_CUPON_GERENTE.diasMaximo} días).`,
      'vence',
      422,
    );
  if (!/^[\w-]{8,64}$/.test(d.captura))
    throw new ErrorDatos('Adjunta la captura del pago al comercio.', 'captura', 422);
  const clave = `${prefijoCapturaCombo(a.id)}${d.captura}`;
  const archivo = bucket ? await bucket.get(clave) : null;
  if (!archivo)
    throw new ErrorDatos('No encontramos la captura del pago. Vuelve a subirla.', 'captura', 422);
  const huella = await huellaDe(await archivo.arrayBuffer());
  const lote = crypto.randomUUID();
  const venceEn = finDelDiaLocal(d.vence, comercio.zonaHoraria);
  // Los códigos se eligen antes; cada cupón entra solo si el lote entró (misma transacción).
  const codigos = Array.from({ length: d.cantidad }, () => codigoCuponComida());
  const res = await db.batch([
    // El lote se anota solo si caben los topes del día y de los que tiene sin usar, y si esa captura
    // (la misma clave o la misma imagen) no respalda ya otra compra.
    db
      .prepare(
        `INSERT INTO lotes_cupon_comida
           (lote, restaurante_id, zona_id, combo, valor, moneda, cantidad, vence_en, vence_dia, origen,
            agente_id, captura, captura_huella, creado_por)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?13, 'gerente', ?9, ?10, ?14, ?9
          WHERE (SELECT COALESCE(SUM(cantidad), 0) FROM lotes_cupon_comida
                  WHERE agente_id = ?9 AND creado_en >= datetime('now', 'start of day')) + ?7 <= ?11
            AND (SELECT COUNT(*) FROM cupones_comida cc JOIN lotes_cupon_comida l ON l.lote = cc.lote
                  WHERE l.agente_id = ?9 AND cc.estado = 'libre'
                    AND (cc.vence_en IS NULL OR cc.vence_en >= datetime('now'))) + ?7 <= ?12
            AND NOT EXISTS (SELECT 1 FROM lotes_cupon_comida WHERE captura = ?10 OR captura_huella = ?14)`,
      )
      .bind(
        lote,
        comercio.id,
        comercio.zonaId,
        combo,
        d.valor,
        comercio.moneda,
        d.cantidad,
        venceEn,
        a.id,
        clave,
        TOPES_CUPON_GERENTE.porDia,
        TOPES_CUPON_GERENTE.sinUsar,
        d.vence,
        huella,
      ),
    ...codigos.map((codigo) =>
      db
        .prepare(
          `INSERT INTO cupones_comida (codigo, lote, restaurante_id, valor, moneda, nota, vence_en, creado_por)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8
            WHERE EXISTS (SELECT 1 FROM lotes_cupon_comida WHERE lote = ?2)
              AND NOT EXISTS (SELECT 1 FROM cupones_comida WHERE codigo = ?1)
              AND NOT EXISTS (SELECT 1 FROM cupones_divoox WHERE codigo = ?1)
              AND NOT EXISTS (SELECT 1 FROM cupones WHERE codigo = ?1)`,
        )
        .bind(codigo, lote, comercio.id, d.valor, comercio.moneda, combo, venceEn, a.id),
    ),
  ]);
  if (!res[0]?.meta.changes) {
    const repetida = await db
      .prepare('SELECT 1 FROM lotes_cupon_comida WHERE captura = ?1 OR captura_huella = ?2')
      .bind(clave, huella)
      .first();
    if (repetida)
      throw new ErrorDatos(
        'Esa captura ya respalda otro lote. Sube la captura de esta compra.',
        'captura',
        409,
      );
    const uso = await usoCuponesGerente(db, a.id);
    throw new ErrorDatos(
      uso.hoy + d.cantidad > TOPES_CUPON_GERENTE.porDia
        ? `Puedes generar hasta ${TOPES_CUPON_GERENTE.porDia} cupones por día. Hoy llevas ${uso.hoy}.`
        : `Tienes ${uso.sinUsar} cupones sin usar. El máximo es ${TOPES_CUPON_GERENTE.sinUsar}: espera a que se usen o anula los que no vas a entregar.`,
      'cantidad',
      409,
    );
  }
  const creados = codigos.filter((_, i) => res[i + 1]?.meta.changes);
  // Un código que chocó con otro ya existente (rarísimo) se repone aparte, dentro del mismo lote.
  if (creados.length < d.cantidad) {
    const mas = await crearLoteCuponesComida(db, {
      restauranteId: comercio.id,
      valor: d.valor,
      moneda: comercio.moneda,
      cantidad: d.cantidad - creados.length,
      nota: combo,
      venceEn,
      creadoPor: a.id,
      lote,
    });
    creados.push(...mas.codigos);
  }
  return {
    lote,
    comercio,
    combo,
    valor: d.valor,
    moneda: comercio.moneda,
    cantidad: d.cantidad,
    vence: d.vence,
    codigos: creados,
  };
}

const CUENTAS_LOTE = `
  COALESCE(SUM(e.estado = 'libre'), 0) AS libres,
  COALESCE(SUM(e.estado = 'apartado'), 0) AS en_pedido,
  COALESCE(SUM(e.estado = 'usado'), 0) AS usados,
  COALESCE(SUM(e.estado = 'vencido'), 0) AS vencidos,
  COALESCE(SUM(e.estado = 'anulado'), 0) AS anulados`;

/**
 * Los lotes (del Gerente, o de todos para el equipo) con sus cuentas, lo más nuevo arriba y por
 * páginas: un lote viejo con cupones sin usar nunca se pierde de vista, se llega con «ver más».
 * Primero se eligen los lotes de la página (por su índice) y solo se cuentan SUS cupones: el costo
 * no crece con los cupones de los demás.
 */
export async function lotesCuponComida(
  db: D1Database,
  p: { agenteId?: string | null; antesDe?: string | null; limite?: number },
) {
  const limite = Math.min(Math.max(p.limite ?? TOPES_CUPON_GERENTE.lotesPorPagina, 1), 100);
  const filtros: string[] = [];
  const valores: unknown[] = [];
  if (p.agenteId) {
    filtros.push('l.agente_id = ?');
    valores.push(p.agenteId);
  }
  if (p.antesDe) {
    // El cursor es «fecha y hora» (19 letras), un espacio y el lote.
    filtros.push('(l.creado_en, l.lote) < (?, ?)');
    valores.push(p.antesDe.slice(0, 19), p.antesDe.slice(20));
  }
  const { results } = await db
    .prepare(
      `WITH pagina AS (
         SELECT l.* FROM lotes_cupon_comida l
          ${filtros.length ? `WHERE ${filtros.join(' AND ')}` : ''}
          ORDER BY l.creado_en DESC, l.lote DESC LIMIT ?)
       SELECT l.lote, l.restaurante_id, r.nombre AS restaurante, l.combo, l.valor, l.moneda, l.cantidad,
              COALESCE(l.vence_dia, substr(l.vence_en, 1, 10)) AS vence, l.creado_en, l.origen,
              l.captura IS NOT NULL AS con_captura, g.nombre AS gerente, l.anulado_en,
              ${CUENTAS_LOTE}
         FROM pagina l
         JOIN restaurantes r ON r.id = l.restaurante_id
         LEFT JOIN agentes g ON g.id = l.agente_id
         LEFT JOIN (SELECT cc.lote, ${ESTADO_VISIBLE} AS estado
                      FROM cupones_comida cc LEFT JOIN pedidos p ON p.id = cc.pedido_id
                     WHERE cc.lote IN (SELECT lote FROM pagina)) e ON e.lote = l.lote
        GROUP BY l.lote
        ORDER BY l.creado_en DESC, l.lote DESC`,
    )
    .bind(...valores, limite + 1)
    .all<Record<string, unknown>>();
  const pagina = results.slice(0, limite);
  const ultimo = pagina.at(-1);
  return {
    lotes: pagina.map((f) => ({
      lote: String(f.lote),
      restauranteId: String(f.restaurante_id),
      restaurante: String(f.restaurante),
      combo: String(f.combo ?? ''),
      valor: Number(f.valor),
      moneda: String(f.moneda),
      cantidad: Number(f.cantidad),
      vence: f.vence ? String(f.vence) : null,
      creadoEn: String(f.creado_en),
      origen: String(f.origen) === 'gerente' ? ('gerente' as const) : ('equipo' as const),
      gerente: f.gerente ? String(f.gerente) : null,
      conCaptura: Number(f.con_captura) === 1,
      anuladoEn: f.anulado_en ? String(f.anulado_en) : null,
      libres: Number(f.libres),
      enPedido: Number(f.en_pedido),
      usados: Number(f.usados),
      vencidos: Number(f.vencidos),
      anulados: Number(f.anulados),
    })),
    /** Para pedir la página siguiente; null si no hay más. */
    siguiente:
      results.length > limite && ultimo
        ? `${String(ultimo.creado_en)} ${String(ultimo.lote)}`
        : null,
  };
}

/** Los cupones de UN lote suyo, con su estado a la vista (para los tiques). */
export async function cuponesDeLoteGerente(db: D1Database, agenteId: string, lote: string) {
  const { results } = await db
    .prepare(
      `SELECT cc.codigo, cc.lote, r.nombre AS restaurante, cc.valor, cc.moneda, l.combo,
              COALESCE(l.vence_dia, substr(cc.vence_en, 1, 10)) AS vence, ${ESTADO_VISIBLE} AS estado
         FROM cupones_comida cc
         JOIN lotes_cupon_comida l ON l.lote = cc.lote
         JOIN restaurantes r ON r.id = cc.restaurante_id
         LEFT JOIN pedidos p ON p.id = cc.pedido_id
        WHERE cc.lote = ?1 AND l.agente_id = ?2
        ORDER BY cc.codigo LIMIT 200`,
    )
    .bind(lote, agenteId)
    .all<Record<string, unknown>>();
  return results.map((f) => ({
    codigo: String(f.codigo),
    lote: String(f.lote),
    restaurante: String(f.restaurante),
    valor: Number(f.valor),
    moneda: String(f.moneda),
    combo: String(f.combo ?? ''),
    vence: f.vence ? String(f.vence) : null,
    estado: String(f.estado),
  }));
}

/**
 * Anula cupones que nadie usó (un lote entero o un solo código) y deja el rastro en el lote: cuándo,
 * quién y cuántos. Sirve igual para el Gerente (solo lotes suyos: con `agenteId`) y para el equipo.
 * Devuelve lo que hace falta para avisarle al comercio, o null si no existe o no es suyo.
 */
export async function anularCuponesConRastro(
  db: D1Database,
  p: { lote?: string; codigo?: string; agenteId?: string; por: string },
) {
  const cupon = p.codigo
    ? await db
        .prepare('SELECT lote, restaurante_id, nota FROM cupones_comida WHERE codigo = ?')
        .bind(p.codigo)
        .first<{ lote: string; restaurante_id: string; nota: string | null }>()
    : null;
  const lote = cupon?.lote ?? p.lote ?? '';
  if (!lote) return null;
  const anotado = await db
    .prepare(
      'SELECT restaurante_id, combo, cantidad, agente_id FROM lotes_cupon_comida WHERE lote = ?',
    )
    .bind(lote)
    .first<{ restaurante_id: string; combo: string; cantidad: number; agente_id: string | null }>();
  if (p.agenteId && anotado?.agente_id !== p.agenteId) return null;
  // Un lote del equipo de antes de C-CUPON-COMIDA-GERENTE no tiene su fila: se lee de sus cupones.
  const suelto = anotado
    ? null
    : await db
        .prepare(
          'SELECT restaurante_id, MAX(nota) AS nota, COUNT(*) AS cantidad FROM cupones_comida WHERE lote = ?',
        )
        .bind(lote)
        .first<{ restaurante_id: string | null; nota: string | null; cantidad: number }>();
  const restauranteId = anotado?.restaurante_id ?? suelto?.restaurante_id ?? null;
  if (!restauranteId) return null;
  const anulados = await anularCuponesComida(db, p.codigo ? { codigo: p.codigo } : { lote });
  if (anulados > 0 && anotado)
    await db
      .prepare(
        `UPDATE lotes_cupon_comida SET anulado_en = datetime('now'), anulado_por = ?2,
           anulados = COALESCE(anulados, 0) + ?3 WHERE lote = ?1`,
      )
      .bind(lote, p.por, anulados)
      .run();
  return {
    lote,
    restaurante_id: restauranteId,
    combo: anotado?.combo ?? suelto?.nota ?? '',
    cantidad: Number(anotado?.cantidad ?? suelto?.cantidad ?? 0),
    anulados,
  };
}

/** Anula los cupones de un lote SUYO que nadie usó. Devuelve el lote, o null si no es suyo. */
export const anularLoteGerente = (db: D1Database, agenteId: string, lote: string) =>
  anularCuponesConRastro(db, { lote, agenteId, por: agenteId });
