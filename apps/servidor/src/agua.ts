import {
  MAX_BOTELLONES_VIAJE,
  TRAMOS_RECARGA,
  TRANSICIONES_RECARGA,
  botellonesDe,
  type ModoAgua,
} from '@tumbite/compartido';
import { ErrorDatos } from './validar';

/**
 * C-AGUA-RECARGA (9 dic 2026) — la pieza del servidor. Todos los países; los modos y tamaños de
 * cada país viven en packages/compartido/src/agua.ts. Ficha:
 * docs/investigaciones-rea/2026-12-09-agua-botellon-recarga.md.
 *
 * Una recarga es UN pedido con tres paradas (casa del cliente → recargadora → casa del cliente),
 * llevado entero por UN repartidor (como C-FLEX-OCUPACION). El pedido sigue la máquina de siempre
 * (aceptado → listo → en_camino → entregado) y la tabla `recargas_pedido` dice en qué parada va.
 */

/** La base rechaza un salto de etapa que no esté en la lista (igual que C-TRANSICIONES-PEDIDO). */
export const DISPARADOR_RECARGA = 'recargas_etapa_valida';
export const ESQUEMA_AGUA: readonly string[] = [
  `CREATE TRIGGER IF NOT EXISTS ${DISPARADOR_RECARGA}
BEFORE UPDATE OF etapa ON recargas_pedido
WHEN NEW.etapa <> OLD.etapa AND NOT (${TRANSICIONES_RECARGA.map(
    ([a, b]) => `(OLD.etapa = '${a}' AND NEW.etapa = '${b}')`,
  ).join(' OR ')})
BEGIN
  SELECT RAISE(ABORT, 'transicion_de_recarga_no_permitida');
END`,
];

/** El modo del comercio de agua, o null si el comercio no es de agua. */
export async function modoAguaDe(
  db: D1Database,
  comercioId: string,
  tipoComercio?: string | null,
): Promise<ModoAgua | null> {
  if (tipoComercio != null && tipoComercio !== 'agua') return null;
  const f = await db
    .prepare(
      `SELECT r.tipo_comercio AS tipo, a.modo FROM restaurantes r
         LEFT JOIN agua_comercios a ON a.comercio_id = r.id WHERE r.id = ?`,
    )
    .bind(comercioId)
    .first<{ tipo: string; modo: string | null }>();
  if (f?.tipo !== 'agua') return null;
  return f.modo === 'venta' ? 'venta' : 'recarga';
}

/**
 * Antes de crear el pedido de una recarga: de uno a cuatro botellones (lo que cabe en una moto) y
 * siempre a domicilio (la recarga es ir a buscar los vacíos). Devuelve los tramos del envío.
 */
export function validarRecarga(
  lineas: readonly { cantidad: number }[],
  entrega: string,
): { botellones: number; tramos: number } {
  const botellones = botellonesDe(lineas);
  if (botellones < 1 || botellones > MAX_BOTELLONES_VIAJE)
    throw new ErrorDatos(
      `En un viaje caben de 1 a ${MAX_BOTELLONES_VIAJE} botellones. Ajusta la cantidad.`,
      'lineas',
      422,
    );
  if (entrega === 'recoger')
    throw new ErrorDatos(
      'La recarga es a domicilio: tu repartidor busca los botellones vacíos en tu casa.',
      'entrega',
      422,
    );
  return { botellones, tramos: TRAMOS_RECARGA };
}

/** Código de cuatro dígitos que el cliente le dicta al repartidor al entregarle los vacíos. */
export function codigoRecarga(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 10_000;
  return String(n).padStart(4, '0');
}

export function sentenciaCrearRecarga(db: D1Database, pedidoId: string, botellones: number) {
  return db
    .prepare(
      'INSERT OR IGNORE INTO recargas_pedido (pedido_id, botellones, codigo) VALUES (?, ?, ?)',
    )
    .bind(pedidoId, botellones, codigoRecarga());
}

export type FilaRecarga = {
  pedido_id: string;
  botellones: number;
  etapa: string;
  codigo: string;
  llego_cliente_en: string | null;
  vacios_en: string | null;
  foto_vacios: string | null;
  recargadora_en: string | null;
  llenos_en: string | null;
  sin_recarga_en: string | null;
  devueltos_en: string | null;
  foto_devueltos: string | null;
  cancelada_en: string | null;
  motivo: string | null;
  cargo: number;
};

export async function recargaDe(db: D1Database, pedidoId: string): Promise<FilaRecarga | null> {
  return db
    .prepare('SELECT * FROM recargas_pedido WHERE pedido_id = ?')
    .bind(pedidoId)
    .first<FilaRecarga>();
}

/** Las recargas de varios pedidos en UNA lectura (listas del restaurante, del superadmin). */
export async function recargasDe(
  db: D1Database,
  ids: readonly string[],
): Promise<Map<string, FilaRecarga>> {
  if (!ids.length) return new Map();
  const { results } = await db
    .prepare('SELECT * FROM recargas_pedido WHERE pedido_id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(ids))
    .all<FilaRecarga>();
  return new Map(results.map((r) => [r.pedido_id, r]));
}

/** Lo que ven las apps de una recarga (nunca el código para el repartidor ni el comercio). */
export function vistaRecarga(
  r: FilaRecarga,
  para: 'cliente' | 'repartidor' | 'comercio' | 'equipo',
) {
  return {
    botellones: Number(r.botellones),
    etapa: r.etapa,
    llegoCliente: Boolean(r.llego_cliente_en),
    vaciosEn: r.vacios_en,
    recargadoraEn: r.recargadora_en,
    llenosEn: r.llenos_en,
    sinRecargaEn: r.sin_recarga_en,
    devueltosEn: r.devueltos_en,
    canceladaEn: r.cancelada_en,
    motivo: r.motivo,
    cargo: Number(r.cargo ?? 0),
    fotoVacios: Boolean(r.foto_vacios),
    fotoDevueltos: Boolean(r.foto_devueltos),
    // El cliente lo dicta en la puerta; el equipo lo ve para ayudar. Nunca el repartidor ni el comercio.
    ...(para === 'cliente' || para === 'equipo' ? { codigo: r.codigo } : {}),
  };
}

/** Avanza la etapa solo si está en la de antes (dos toques a la vez no avanzan dos veces). */
export async function pasarEtapa(
  db: D1Database,
  pedidoId: string,
  desde: string,
  hacia: string,
  extra = '',
  valores: unknown[] = [],
): Promise<boolean> {
  const r = await db
    .prepare(`UPDATE recargas_pedido SET etapa = ?${extra} WHERE pedido_id = ? AND etapa = ?`)
    .bind(hacia, ...valores, pedidoId, desde)
    .run();
  return r.meta.changes > 0;
}
