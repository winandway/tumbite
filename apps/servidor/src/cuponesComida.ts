import { ErrorDatos } from './validar';

/**
 * C-CUPON-COMIDA (25 dic 2026) — todos los países con pago directo al restaurante.
 *
 * Un cupón de comida es un vale de UN solo uso que Divoox le regala a una persona: paga la COMIDA de
 * un restaurante concreto (Divoox ya se la compró al restaurante), nunca la carrera. El cliente lo
 * escribe al pagar, como una tarjeta; si pidió de más, la diferencia de la comida se la paga al
 * restaurante como siempre, y la carrera se la paga al repartidor en mano.
 *
 * Es distinto del regalo de Divoox (C-CUPON-DIVOOX), que descuenta lo que se paga en mano al
 * repartidor. Con el pago directo al restaurante ese regalo dejaba la comida sin pagar.
 *
 * El estado no depende de avisos: un cupón apartado por un pedido que se canceló vuelve a servir
 * solo, y uno cuyo pedido se entregó cuenta como usado (`ESTADO_VISIBLE`).
 */
export const TOPES_CUPON_COMIDA = {
  /** Lo más que cubre un cupón, en centavos de dólar. */
  valorMaximo: 2000,
  /** Cuántos cupones salen en un lote. */
  porLote: 100,
} as const;

/** Sin letras ni números que se confunden al dictarlos (0/O, 1/I/L). */
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LARGO = 8;

export const normalizarCuponComida = (escrito: string) =>
  escrito.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function codigoCuponComida() {
  const azar = crypto.getRandomValues(new Uint8Array(LARGO));
  let s = '';
  for (const b of azar) s += ALFABETO[b % ALFABETO.length];
  return `C${s}`;
}

export type FilaCuponComida = {
  codigo: string;
  lote: string;
  restaurante_id: string;
  valor: number;
  moneda: string;
  nota: string;
  vence_en: string | null;
  estado: 'libre' | 'apartado' | 'anulado';
  pedido_id: string | null;
  cubierto: number | null;
  creado_en: string;
};

/** El pedido que lo apartó se canceló: el cupón vuelve a servir. */
const PEDIDO_CAIDO = `(estado = 'apartado' AND pedido_id IN (SELECT id FROM pedidos WHERE estado = 'cancelado'))`;

/** Lo que ve el equipo: libre, apartado (pedido en curso), usado (entregado), vencido o anulado. */
export const ESTADO_VISIBLE = `CASE
  WHEN cc.estado = 'anulado' THEN 'anulado'
  WHEN cc.estado = 'apartado' AND p.estado = 'entregado' THEN 'usado'
  WHEN cc.estado = 'apartado' AND p.estado <> 'cancelado' THEN 'apartado'
  WHEN cc.vence_en IS NOT NULL AND cc.vence_en < datetime('now') THEN 'vencido'
  ELSE 'libre' END`;

/** Crea un lote de cupones de un solo uso para un restaurante. Devuelve los códigos. */
export async function crearLoteCuponesComida(
  db: D1Database,
  p: {
    restauranteId: string;
    valor: number;
    moneda: string;
    cantidad: number;
    nota: string;
    venceEn: string | null;
    creadoPor: string;
    /** C-CUPON-COMIDA-GERENTE: el lote ya anotado (con su combo y su captura). */
    lote?: string;
  },
) {
  if (!Number.isSafeInteger(p.valor) || p.valor <= 0 || p.valor > TOPES_CUPON_COMIDA.valorMaximo)
    throw new ErrorDatos(
      `Cada cupón cubre como mucho ${TOPES_CUPON_COMIDA.valorMaximo / 100} dólares de comida.`,
      'valor',
      422,
    );
  if (
    !Number.isSafeInteger(p.cantidad) ||
    p.cantidad < 1 ||
    p.cantidad > TOPES_CUPON_COMIDA.porLote
  )
    throw new ErrorDatos(
      `Un lote lleva entre 1 y ${TOPES_CUPON_COMIDA.porLote} cupones.`,
      'cantidad',
      422,
    );
  const lote = p.lote ?? crypto.randomUUID();
  const codigos: string[] = [];
  let intentos = 0;
  while (codigos.length < p.cantidad) {
    if (++intentos > p.cantidad * 5)
      throw new Error('cupones de comida: no se pudo generar el lote');
    const codigo = codigoCuponComida();
    // Un código nunca choca con un cupón de restaurante ni con un regalo de Divoox.
    const r = await db
      .prepare(
        `INSERT INTO cupones_comida (codigo, lote, restaurante_id, valor, moneda, nota, vence_en, creado_por)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8
         WHERE NOT EXISTS (SELECT 1 FROM cupones_comida WHERE codigo = ?1)
           AND NOT EXISTS (SELECT 1 FROM cupones_divoox WHERE codigo = ?1)
           AND NOT EXISTS (SELECT 1 FROM cupones WHERE codigo = ?1)`,
      )
      .bind(codigo, lote, p.restauranteId, p.valor, p.moneda, p.nota, p.venceEn, p.creadoPor)
      .run();
    if (r.meta.changes) codigos.push(codigo);
  }
  return { lote, codigos };
}

/** ¿Lo escrito es un cupón de comida? (una lectura por llave). */
export async function cuponComidaEscrito(db: D1Database, escrito: string) {
  const codigo = normalizarCuponComida(escrito);
  if (codigo.length < 3) return null;
  return db
    .prepare('SELECT * FROM cupones_comida WHERE codigo = ?')
    .bind(codigo)
    .first<FilaCuponComida>();
}

/**
 * Cuánto de la comida cubre este cupón en este pedido, o el motivo claro de por qué no sirve.
 * `comida` es lo que el cliente le pagaría al restaurante sin el cupón.
 */
export async function cubrirConCuponComida(
  db: D1Database,
  f: FilaCuponComida,
  p: { restauranteId: string; moneda: string; comida: number; pagoDirecto: boolean },
) {
  if (!p.pagoDirecto)
    throw new ErrorDatos(
      'Este cupón de comida se usa pagando en efectivo o con pago móvil.',
      'cupon',
      409,
    );
  if (f.estado === 'anulado')
    throw new ErrorDatos('Ese cupón ya no está disponible.', 'cupon', 409);
  if (f.restaurante_id !== p.restauranteId) {
    const r = await db
      .prepare('SELECT nombre FROM restaurantes WHERE id = ?')
      .bind(f.restaurante_id)
      .first<{ nombre: string }>();
    throw new ErrorDatos(
      r ? `Este cupón es para pedir en ${r.nombre}.` : 'Este cupón es de otro restaurante.',
      'cupon',
      409,
    );
  }
  if (f.moneda !== p.moneda)
    throw new ErrorDatos('Ese cupón no aplica a este pedido.', 'cupon', 409);
  if (f.vence_en && f.vence_en < new Date().toISOString().slice(0, 19).replace('T', ' '))
    throw new ErrorDatos('Ese cupón ya venció.', 'cupon', 409);
  if (f.estado === 'apartado') {
    const vivo = await db
      .prepare("SELECT 1 FROM pedidos WHERE id = ? AND estado <> 'cancelado'")
      .bind(f.pedido_id)
      .first();
    if (vivo) throw new ErrorDatos('Ese cupón ya se usó.', 'cupon', 409);
  }
  return Math.max(0, Math.min(f.valor, p.comida));
}

/** Lo aparta para ESTE pedido en un solo paso: dos pedidos con el mismo código, solo uno gana. */
export async function apartarCuponComida(
  db: D1Database,
  p: { codigo: string; pedidoId: string; clienteId: string; cubierto: number },
) {
  const r = await db
    .prepare(
      `UPDATE cupones_comida SET estado = 'apartado', pedido_id = ?2, cliente_id = ?3, cubierto = ?4,
         apartado_en = datetime('now')
       WHERE codigo = ?1 AND (estado = 'libre' OR ${PEDIDO_CAIDO})`,
    )
    .bind(p.codigo, p.pedidoId, p.clienteId, p.cubierto)
    .run();
  return r.meta.changes > 0;
}

/** El pedido no llegó a salir: el cupón queda libre de una vez. */
export async function soltarCuponComida(db: D1Database, pedidoId: string) {
  await db
    .prepare(
      "UPDATE cupones_comida SET estado = 'libre', pedido_id = NULL, cliente_id = NULL, cubierto = NULL, apartado_en = NULL WHERE pedido_id = ? AND estado = 'apartado'",
    )
    .bind(pedidoId)
    .run();
}

/** Lo que Divoox cubrió de la comida de un pedido (0 si no llevó cupón de comida). */
export async function cubiertoPorDivoox(db: D1Database, pedidoId: string): Promise<number> {
  const f = await db
    .prepare("SELECT cubierto FROM cupones_comida WHERE pedido_id = ? AND estado = 'apartado'")
    .bind(pedidoId)
    .first<{ cubierto: number | null }>();
  return Number(f?.cubierto ?? 0);
}

/** Los cupones para el equipo, lo más nuevo arriba, con su estado a la vista y su pedido. */
export async function listarCuponesComida(
  db: D1Database,
  limite = 300,
  /** Solo los lotes de ese Gerente (su panel). */
  deAgente: string | null = null,
) {
  const { results } = await db
    .prepare(
      `SELECT cc.codigo, cc.lote, cc.restaurante_id, r.nombre AS restaurante, cc.valor, cc.moneda, cc.nota,
              cc.vence_en, cc.creado_en, cc.pedido_id, cc.cubierto, ${ESTADO_VISIBLE} AS estado,
              COALESCE(l.combo, '') AS combo, COALESCE(l.origen, 'equipo') AS origen,
              COALESCE(l.vence_dia, substr(cc.vence_en, 1, 10)) AS vence,
              l.captura IS NOT NULL AS con_captura, g.nombre AS gerente
       FROM cupones_comida cc
       JOIN restaurantes r ON r.id = cc.restaurante_id
       LEFT JOIN pedidos p ON p.id = cc.pedido_id
       LEFT JOIN lotes_cupon_comida l ON l.lote = cc.lote
       LEFT JOIN agentes g ON g.id = l.agente_id
       WHERE (?2 IS NULL OR l.agente_id = ?2)
       ORDER BY cc.creado_en DESC, cc.codigo LIMIT ?1`,
    )
    .bind(limite, deAgente)
    .all<Record<string, unknown>>();
  return results.map((f) => ({
    codigo: String(f.codigo),
    lote: String(f.lote),
    restauranteId: String(f.restaurante_id),
    restaurante: String(f.restaurante),
    valor: Number(f.valor),
    moneda: String(f.moneda),
    nota: String(f.nota ?? ''),
    combo: String(f.combo ?? ''),
    origen: String(f.origen) === 'gerente' ? ('gerente' as const) : ('equipo' as const),
    gerente: f.gerente ? String(f.gerente) : null,
    conCaptura: Number(f.con_captura) === 1,
    venceEn: f.vence_en ? String(f.vence_en) : null,
    /** El último día que sirve, en la fecha de la ciudad del comercio (para el tique). */
    vence: f.vence ? String(f.vence) : null,
    creadoEn: String(f.creado_en),
    estado: String(f.estado),
    pedidoId:
      f.estado === 'libre' || f.estado === 'vencido' ? null : (f.pedido_id as string | null),
    cubierto: f.estado === 'usado' || f.estado === 'apartado' ? Number(f.cubierto ?? 0) : null,
  }));
}

/** Anula los cupones de un lote que nadie usó todavía. Devuelve cuántos anuló. */
export async function anularCuponesComida(db: D1Database, p: { lote?: string; codigo?: string }) {
  const r = await db
    .prepare(
      `UPDATE cupones_comida SET estado = 'anulado', pedido_id = NULL, cliente_id = NULL, cubierto = NULL
       WHERE (lote = ?1 OR codigo = ?2) AND (estado = 'libre' OR ${PEDIDO_CAIDO})`,
    )
    .bind(p.lote ?? '', p.codigo ?? '')
    .run();
  return r.meta.changes;
}
