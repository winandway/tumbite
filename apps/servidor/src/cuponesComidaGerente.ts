import { TOPES_CUPON_COMIDA, crearLoteCuponesComida } from './cuponesComida';
import type { QuienOpera } from './gerentesOperaciones';
import { usaPagoRestaurante } from './internacional/pagoComida';
import { zonasDeRegistros } from './registrosCiudad';
import { sqlTieneQueVender } from './servicioSinOferta';
import type { AlcancePermiso } from '@tumbite/compartido';
import { ErrorDatos } from './validar';

/**
 * C-CUPON-COMIDA-GERENTE (26 dic 2026, Richard: «el gerente de zona… irá a visitar un negocio y
 * llegará a un acuerdo… comprará 30, 40 combos… dejarlo abierto para que el mismo gerente agregue los
 * datos y genere el cupón con el precio correcto») — todos los países con pago directo al comercio.
 *
 * El Gerente le paga los combos al comercio, en persona, con su dinero. Aquí solo queda ANOTADO (el
 * lote, con su combo, su precio, cuántos son y la captura del pago): no se mueve ninguna caja ni
 * billetera. Lo que cuida al comercio y al dinero: la captura es obligatoria, el comercio recibe un
 * aviso de cada lote, el equipo ve todos los lotes con su Gerente y puede anularlos, y hay topes.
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
} as const;

/** Dónde vive la captura del pago de un lote (siempre privada). */
export const prefijoCapturaCombo = (agenteId: string) => `cupon-combo/${agenteId}/`;

type Agente = Pick<QuienOpera, 'id' | 'operador'>;

const SIN_PRUEBA = `NOT (COALESCE(u.es_prueba, 0) = 1 OR lower(u.correo) LIKE '%@windoce.com' OR lower(u.nombre) LIKE '%soporte%')`;

/** Los comercios de SUS ciudades a los que ya les puede comprar combos (aprobados y con carta). */
export async function comerciosParaCupon(db: D1Database, a: Agente, alcance: AlcancePermiso) {
  const { zonas } = await zonasDeRegistros(db, a, alcance);
  if (!zonas.length) return [];
  const marcas = zonas.map((_, i) => `?${i + 1}`).join(', ');
  const { results } = await db
    .prepare(
      `SELECT r.id, r.nombre, z.nombre AS ciudad, z.moneda, z.pais
         FROM restaurantes r JOIN zonas z ON z.id = r.zona_id JOIN usuarios u ON u.id = r.dueno_id
        WHERE r.zona_id IN (${marcas}) AND r.estado = 'aprobado' AND ${sqlTieneQueVender('r')}
          AND ${SIN_PRUEBA}
        ORDER BY r.nombre LIMIT 300`,
    )
    .bind(...zonas.map((z) => z.id))
    .all<{ id: string; nombre: string; ciudad: string; moneda: string; pais: string }>();
  const directo = new Map<string, boolean>();
  for (const r of results)
    if (!directo.has(r.pais)) directo.set(r.pais, await usaPagoRestaurante(db, r.pais));
  return results
    .filter((r) => directo.get(r.pais))
    .map((r) => ({ id: r.id, nombre: r.nombre, ciudad: r.ciudad, moneda: r.moneda }));
}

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
  /** AAAA-MM-DD: el último día que sirve. Obligatorio. */
  vence: string;
  /** La clave de la captura que subió (sin prefijo). */
  captura: string;
};

/**
 * Crea el lote del Gerente. Todo lo que cuida el dinero se comprueba aquí, en el servidor: el
 * comercio es de SUS ciudades, está aprobado y tiene carta; la captura existe y es suya; los topes
 * por lote, por día y sin usar se cumplen DENTRO de la sentencia que anota el lote (dos lotes a la
 * vez no los saltan).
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
  if (!Number.isSafeInteger(d.valor) || d.valor <= 0 || d.valor > TOPES_CUPON_COMIDA.valorMaximo)
    throw new ErrorDatos(
      `Cada cupón cubre como mucho ${TOPES_CUPON_COMIDA.valorMaximo / 100} dólares de comida.`,
      'valor',
      422,
    );
  const hoy = new Date().toISOString().slice(0, 10);
  const limite = new Date(Date.now() + TOPES_CUPON_GERENTE.diasMaximo * 86_400_000)
    .toISOString()
    .slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.vence) || d.vence < hoy || d.vence > limite)
    throw new ErrorDatos(
      `Elige hasta qué día sirven los cupones (como mucho ${TOPES_CUPON_GERENTE.diasMaximo} días).`,
      'vence',
      422,
    );
  const suyos = await comerciosParaCupon(db, a, alcance);
  const comercio = suyos.find((c) => c.id === d.restauranteId);
  if (!comercio)
    throw new ErrorDatos(
      'Ese comercio no es de tu ciudad, o todavía no está aprobado con su carta.',
      'restauranteId',
      409,
    );
  if (!/^[\w-]{8,64}$/.test(d.captura))
    throw new ErrorDatos('Adjunta la captura del pago al comercio.', 'captura', 422);
  const clave = `${prefijoCapturaCombo(a.id)}${d.captura}`;
  if (!bucket || !(await bucket.head(clave)))
    throw new ErrorDatos('No encontramos la captura del pago. Vuelve a subirla.', 'captura', 422);
  const zona = await db
    .prepare('SELECT zona_id FROM restaurantes WHERE id = ?')
    .bind(comercio.id)
    .first<{ zona_id: string }>();
  const lote = crypto.randomUUID();
  const venceEn = `${d.vence} 23:59:59`;
  // El lote se anota solo si caben los topes del día y de los que tiene sin usar, y si esa captura no
  // respalda ya otro lote (una captura, una compra).
  const anotado = await db
    .prepare(
      `INSERT INTO lotes_cupon_comida
         (lote, restaurante_id, zona_id, combo, valor, moneda, cantidad, vence_en, origen, agente_id, captura, creado_por)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'gerente', ?9, ?10, ?9
        WHERE (SELECT COALESCE(SUM(cantidad), 0) FROM lotes_cupon_comida
                WHERE agente_id = ?9 AND creado_en >= datetime('now', 'start of day')) + ?7 <= ?11
          AND (SELECT COUNT(*) FROM cupones_comida cc JOIN lotes_cupon_comida l ON l.lote = cc.lote
                WHERE l.agente_id = ?9 AND cc.estado = 'libre'
                  AND (cc.vence_en IS NULL OR cc.vence_en >= datetime('now'))) + ?7 <= ?12
          AND NOT EXISTS (SELECT 1 FROM lotes_cupon_comida WHERE captura = ?10)`,
    )
    .bind(
      lote,
      comercio.id,
      zona?.zona_id ?? '',
      combo,
      d.valor,
      comercio.moneda,
      d.cantidad,
      venceEn,
      a.id,
      clave,
      TOPES_CUPON_GERENTE.porDia,
      TOPES_CUPON_GERENTE.sinUsar,
    )
    .run();
  if (!anotado.meta.changes) {
    const repetida = await db
      .prepare('SELECT 1 FROM lotes_cupon_comida WHERE captura = ?')
      .bind(clave)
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
  const r = await crearLoteCuponesComida(db, {
    restauranteId: comercio.id,
    valor: d.valor,
    moneda: comercio.moneda,
    cantidad: d.cantidad,
    nota: combo,
    venceEn,
    creadoPor: a.id,
    lote,
  });
  return {
    lote,
    comercio,
    combo,
    valor: d.valor,
    moneda: comercio.moneda,
    cantidad: d.cantidad,
    vence: d.vence,
    codigos: r.codigos,
  };
}
