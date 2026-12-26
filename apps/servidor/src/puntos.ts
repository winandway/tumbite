import { baseReal } from './agrupador';
import {
  HITOS_PUNTOS,
  type HitoPuntos,
  type NivelRep,
  ORDEN_NIVELES,
  VALOR_PUNTO_USD_CENTAVOS,
  centipuntosDeComision,
  unidadesQueCuentan,
} from '@tumbite/compartido';
import { CONCEPTO_TARIFA_SERVICIO } from './finanzas/conductor';
import { itemsParaHito, pagarPremios, registrarHito } from './rewards/sombra';

/**
 * C-PUNTOS-POR-COMISION (6 dic 2026, orden de Richard vía Gerencia; docs/PUNTOS-Y-PREMIOS.md).
 *
 * Los puntos salen del LIBRO: cada comisión de Divoox que el conductor pagó con su saldo (viaje de
 * Moto, Carro o Envíos, pedido de comida o paquete de Flex) es una fila de `puntos_movimientos`,
 * con su clave única (el id de la fila del libro): aunque se cuente diez veces, suma una vez.
 * Un punto = 0,10 USD de comisión (o lo que diga `puntos_valor` para esa ciudad y moneda).
 * No cuentan: lo pedido por el mismo conductor (cliente = conductor) ni lo que tuvo un reclamo con
 * devolución aprobada (se anula). `repartidores.puntos` es solo el total ya calculado.
 *
 * Premios: al pasar un hito se registra en `rewards_hitos` (programa «puntos-2026») con la condición
 * de calidad, el tope mensual por ciudad (`rewards_presupuesto`) y el antifraude de Rewards. El pago a
 * la billetera queda APAGADO hasta que el equipo encienda `config.puntos_pagos = 'activos'`.
 */

export const PROGRAMA_PUNTOS = 'puntos-2026';

/**
 * Conceptos del libro que son la parte de Divoox en la carrera del conductor (bolsillo «reservado»).
 * C-PUNTOS-QUIEN-PAGA (11 dic 2026): la pague quien la pague. Con la zona en «cliente» la parte de
 * Divoox se anota como tarifa de servicio del pasajero (C-QUIEN-PAGA-VIAJES) y salía del cálculo:
 * los conductores de Venezuela hacían carreras y sus puntos no se movían.
 */
const CONDICION_COMISION = `l.bolsillo = 'reservado' AND l.monto < 0
  AND (l.concepto IN ('comision_viaje', 'comision_cobrada', '${CONCEPTO_TARIFA_SERVICIO}')
       OR substr(l.concepto, 1, 14) = 'comision_flex:')`;

/** Los hitos leídos por base, un minuto (Driver pregunta su estado cada pocos segundos). */
const CACHE_HITOS = new WeakMap<D1Database, { en: number; hitos: HitoPuntos[] }>();
export const olvidarHitos = (db: D1Database) => CACHE_HITOS.delete(baseReal(db));

/** Los ocho hitos con los montos de la tabla de configuración (si el equipo ya los cambió). */
export async function hitosConfig(db: D1Database): Promise<HitoPuntos[]> {
  const guardado = CACHE_HITOS.get(baseReal(db));
  if (guardado && Date.now() - guardado.en < 60_000) return guardado.hitos;
  const hitos = await leerHitos(db);
  CACHE_HITOS.set(baseReal(db), { en: Date.now(), hitos });
  return hitos;
}

async function leerHitos(db: D1Database): Promise<HitoPuntos[]> {
  const { results } = await db
    .prepare(
      'SELECT hito_puntos, premio_centavos, nivel_minimo FROM puntos_premios ORDER BY hito_puntos',
    )
    .all<{ hito_puntos: number; premio_centavos: number; nivel_minimo: string }>();
  const cambios = new Map(results.map((r) => [Number(r.hito_puntos), r]));
  return HITOS_PUNTOS.map((h) => {
    const c = cambios.get(h.puntos);
    const nivel = ORDEN_NIVELES.find((n) => n === c?.nivel_minimo);
    return c
      ? { ...h, premioCentavos: Number(c.premio_centavos), nivelMinimo: nivel ?? h.nivelMinimo }
      : h;
  });
}

/** Centavos de comisión por punto en esa ciudad y moneda (la ciudad, luego «*», luego 0,10 USD). */
export async function valorPunto(db: D1Database, zona: string | null, moneda: string) {
  const f = await db
    .prepare(
      `SELECT centavos_por_punto AS v FROM puntos_valor WHERE moneda = ?1 AND zona_id IN (?2, '*')
        ORDER BY zona_id = '*' LIMIT 1`,
    )
    .bind(moneda, zona ?? '*')
    .first<{ v: number }>();
  if (f) return Number(f.v);
  return moneda === 'USD' ? VALOR_PUNTO_USD_CENTAVOS : 0;
}

/** ¿El pago de premios de puntos está encendido? (apagado hasta que Gerencia confirme los montos). */
export async function pagosPuntosActivos(db: D1Database): Promise<boolean> {
  const f = await db
    .prepare("SELECT valor FROM config WHERE clave = 'puntos_pagos'")
    .first<{ valor: string }>();
  return f?.valor === 'activos';
}

type FilaLibro = {
  id: string;
  concepto: string;
  monto: number;
  moneda: string;
  pedido_id: string | null;
  referencia: string | null;
  creado_en: string;
};

/** El viaje de una referencia «reserva_viaje:<viaje>:<conductor>:cobrada:reservado». */
const viajeDe = (ref: string | null) =>
  ref?.startsWith('reserva_viaje:') ? (ref.split(':').at(1) ?? null) : null;

/**
 * Pone al día los puntos de un conductor: anota las comisiones nuevas del libro, anula las de
 * reclamos aprobados, recalcula el total y registra los hitos que pasó. Idempotente.
 * Escribe solo lo nuevo: si no hay comisiones nuevas ni cambios, no escribe nada.
 */
export async function acreditarPuntos(db: D1Database, rid: string, autorId: string | null = null) {
  const ficha = await db
    .prepare(
      `SELECT r.puntos, u.zona_id,
              EXISTS (SELECT 1 FROM puntos_auditoria a WHERE a.repartidor_id = r.usuario_id) AS auditado
         FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id WHERE r.usuario_id = ?`,
    )
    .bind(rid)
    .first<{ puntos: number; zona_id: string | null; auditado: number }>();
  if (!ficha) return null;
  const zona = ficha.zona_id ?? null;
  const { results: nuevas } = await db
    .prepare(
      `SELECT l.id, l.concepto, l.monto, l.moneda, l.pedido_id, l.referencia, l.creado_en FROM libro l
        WHERE l.cuenta_id = ? AND ${CONDICION_COMISION}
          AND NOT EXISTS (SELECT 1 FROM puntos_movimientos m WHERE m.libro_id = l.id)
        ORDER BY l.creado_en LIMIT 500`,
    )
    .bind(rid)
    .all<FilaLibro>();
  const lote: D1PreparedStatement[] = [];
  const valores = new Map<string, number>();
  for (const l of nuevas) {
    if (!valores.has(l.moneda)) valores.set(l.moneda, await valorPunto(db, zona, l.moneda));
    const valor = valores.get(l.moneda) ?? 0;
    // Sin valor para esa moneda todavía: se deja para cuando el equipo lo configure.
    if (valor <= 0) continue;
    const viaje = viajeDe(l.referencia);
    lote.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO puntos_movimientos
             (libro_id, repartidor_id, origen, operacion_id, pedido_id, comision_centavos, moneda, zona_id,
              centipuntos, anulado, motivo, hecho_en)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9,
                  -- C-PUNTOS-POR-COMISION: lo que pidió el mismo conductor no suma (antifraude).
                  CASE WHEN COALESCE((SELECT o.cliente_id FROM operaciones o WHERE o.id = ?4),
                                     (SELECT p.cliente_id FROM pedidos p WHERE p.id = ?5)) = ?2 THEN 1 ELSE 0 END,
                  CASE WHEN COALESCE((SELECT o.cliente_id FROM operaciones o WHERE o.id = ?4),
                                     (SELECT p.cliente_id FROM pedidos p WHERE p.id = ?5)) = ?2 THEN 'propio' ELSE '' END,
                  ?10`,
        )
        .bind(
          l.id,
          rid,
          l.concepto,
          viaje,
          l.pedido_id,
          -Number(l.monto),
          l.moneda,
          zona,
          centipuntosDeComision(-Number(l.monto), valor),
          l.creado_en,
        ),
    );
  }
  if (lote.length) await db.batch(lote);
  // Un reclamo con devolución aprobada anula los puntos de ese pedido (solo cambia lo que cambia).
  await db
    .prepare(
      `UPDATE puntos_movimientos SET anulado = 1, motivo = 'reclamo'
        WHERE repartidor_id = ?1 AND anulado = 0 AND pedido_id IS NOT NULL
          AND EXISTS (SELECT 1 FROM tickets t WHERE t.pedido_id = puntos_movimientos.pedido_id
                        AND t.tipo = 'queja' AND json_extract(t.datos_json, '$.reembolso_aprobado') = 1)`,
    )
    .bind(rid)
    .run();
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: el equipo rechazó el cobro del viaje y su comisión volvió al conductor.
  await db
    .prepare(
      `UPDATE puntos_movimientos SET anulado = 1, motivo = 'cobro_rechazado'
        WHERE repartidor_id = ?1 AND anulado = 0
          AND operacion_id IN (SELECT operacion_id FROM cobros_viaje_revision
                                WHERE conductor_id = ?1 AND estado = 'rechazado')`,
    )
    .bind(rid)
    .run();
  const suma = await db
    .prepare(
      'SELECT COALESCE(SUM(centipuntos), 0) AS c FROM puntos_movimientos WHERE repartidor_id = ? AND anulado = 0',
    )
    .bind(rid)
    .first<{ c: number }>();
  const puntos = Math.floor(Number(suma?.c ?? 0) / 100);
  const antes = Number(ficha.puntos ?? 0);
  if (puntos !== antes || !ficha.auditado) {
    const lote2: D1PreparedStatement[] = [];
    if (puntos !== antes)
      lote2.push(
        db.prepare('UPDATE repartidores SET puntos = ? WHERE usuario_id = ?').bind(puntos, rid),
      );
    // La primera vez de cada conductor queda en la auditoría: de cuánto a cuánto pasó al sistema nuevo.
    if (!ficha.auditado)
      lote2.push(
        db
          .prepare(
            'INSERT INTO puntos_auditoria (id, repartidor_id, antes, despues, motivo, autor_id) VALUES (?, ?, ?, ?, ?, ?)',
          )
          .bind(
            crypto.randomUUID(),
            rid,
            antes,
            puntos,
            'paso al sistema por comisión (C-PUNTOS-POR-COMISION): puntos de sus carreras y entregas ya hechas',
            autorId,
          ),
      );
    await db.batch(lote2);
  }
  await registrarHitosPuntos(db, rid, puntos, zona);
  return { puntos, antes, nuevas: lote.length };
}

/**
 * Registra los hitos que el conductor ya pasó y todavía no están ganados ni pagados. Cada hito queda
 * UNA vez (clave primaria). Con señales de fraude (unidadesQueCuentan) queda retenido: no avanza.
 */
async function registrarHitosPuntos(
  db: D1Database,
  rid: string,
  puntos: number,
  zona: string | null,
) {
  const hitos = (await hitosConfig(db)).filter((h) => puntos >= h.puntos && h.premioCentavos > 0);
  if (!hitos.length) return;
  const { results: hechos } = await db
    .prepare(
      "SELECT hito_unidades AS u FROM rewards_hitos WHERE repartidor_id = ? AND programa = ? AND estado IN ('ganado', 'pagado', 'cancelado')",
    )
    .bind(rid, PROGRAMA_PUNTOS)
    .all<{ u: number }>();
  const listos = new Set(hechos.map((h) => Number(h.u)));
  const pendientes = hitos.filter((h) => !listos.has(h.puntos));
  if (!pendientes.length) return;
  const { bloqueo } = unidadesQueCuentan(await itemsParaHito(db, rid));
  if (bloqueo) {
    console.warn('puntos: hito retenido por antifraude', rid, bloqueo);
    return;
  }
  const rep = await db
    .prepare(
      'SELECT nivel_con_gracia AS nivel FROM reputacion_diaria WHERE repartidor_id = ? ORDER BY fecha DESC LIMIT 1',
    )
    .bind(rid)
    .first<{ nivel: NivelRep }>();
  const mes = new Date().toISOString().slice(0, 7);
  for (const h of pendientes)
    await registrarHito(
      db,
      rid,
      {
        programa: PROGRAMA_PUNTOS,
        unidades: h.puntos,
        montoCentavos: h.premioCentavos,
        nivelMinimo: h.nivelMinimo,
        servicio: 'todos',
      },
      { unidades: puntos, nivel: rep?.nivel ?? 'inicial', zona: zona ?? 'sin-zona', mes },
    );
}

/** Hasta qué fila del libro (su rowid) ya miró la vuelta de los puntos. */
const CURSOR_LIBRO = 'puntos_cursor_libro';
/** Marca de que ya no quedan conductores del sistema viejo sin pasar (la pasada se apaga sola). */
const MIGRADOS = 'puntos_migrados';
/**
 * C-PUNTOS-QUIEN-PAGA: marca de que ya se pusieron al día las carreras con tarifa de servicio que el
 * cursor del libro dejó atrás antes del arreglo (desde el 8 dic). La pasada se apaga sola.
 */
const TARIFA_AL_DIA = 'puntos_tarifa_servicio_al_dia';
/** Filas del libro que mira cada vuelta como mucho (lecturas acotadas). */
const VENTANA_LIBRO = 500;

/**
 * La vuelta del reloj (cada media hora). Lo normal es que los puntos sumen al terminar la carrera;
 * esto pone al día lo que se haya escapado y a los conductores de antes.
 * - Lee el libro desde donde quedó (`config.puntos_cursor_libro`, por su rowid) y como mucho
 *   `VENTANA_LIBRO` filas: nunca recorre el libro entero (13.000 filas por vuelta con volumen).
 * - Mientras no esté la marca `puntos_migrados`, pasa a los conductores del sistema viejo (puntos
 *   sin auditoría) de a `tope`; cuando no queda ninguno, pone la marca y no vuelve a mirar.
 */
export async function ponerAlDiaPuntos(db: D1Database, tope = 25) {
  const marcas = await db
    .prepare('SELECT clave, valor FROM config WHERE clave IN (?, ?, ?)')
    .bind(CURSOR_LIBRO, MIGRADOS, TARIFA_AL_DIA)
    .all<{ clave: string; valor: string }>();
  const marca = new Map(marcas.results.map((x) => [x.clave, x.valor]));
  const desde = Number(marca.get(CURSOR_LIBRO) ?? 0) || 0;
  const ventana = await db
    .prepare(
      `SELECT l.rowid AS fila, CASE WHEN ${CONDICION_COMISION} THEN l.cuenta_id END AS cuenta
         FROM libro l WHERE l.rowid > ? ORDER BY l.rowid LIMIT ?`,
    )
    .bind(desde, VENTANA_LIBRO)
    .all<{ fila: number; cuenta: string | null }>();
  const conductores = new Set<string>();
  let hasta = desde;
  for (const f of ventana.results) {
    // Si en la ventana hay más conductores que el tope, el resto queda para la vuelta siguiente.
    if (f.cuenta && !conductores.has(f.cuenta) && conductores.size >= tope) break;
    if (f.cuenta) conductores.add(f.cuenta);
    hasta = f.fila;
  }
  let migrados = marca.get(MIGRADOS) === '1';
  if (!migrados) {
    const viejos = await db
      .prepare(
        `SELECT r.usuario_id AS id FROM repartidores r
          WHERE r.puntos > 0
            AND NOT EXISTS (SELECT 1 FROM puntos_auditoria a WHERE a.repartidor_id = r.usuario_id)
          LIMIT ?`,
      )
      .bind(tope)
      .all<{ id: string }>();
    for (const v of viejos.results) conductores.add(v.id);
    migrados = viejos.results.length === 0;
  }
  let tarifaAlDia = marca.get(TARIFA_AL_DIA) === '1';
  if (!tarifaAlDia) {
    const atras = await db
      .prepare(
        // Entra por el índice parcial libro_tarifa_servicio (el texto del WHERE debe coincidir).
        `SELECT DISTINCT l.cuenta_id AS id FROM libro l INDEXED BY libro_tarifa_servicio
          WHERE l.concepto = '${CONCEPTO_TARIFA_SERVICIO}' AND l.bolsillo = 'reservado'
            AND l.monto < 0 AND l.rowid <= ?
            AND NOT EXISTS (SELECT 1 FROM puntos_movimientos m WHERE m.libro_id = l.id)
          LIMIT ?`,
      )
      .bind(desde, tope)
      .all<{ id: string }>();
    for (const v of atras.results) conductores.add(v.id);
    tarifaAlDia = atras.results.length === 0;
  }
  // Solo los que son conductores (el libro también tiene cuentas de comercios y empresas).
  const ids = [...conductores];
  const reales = ids.length
    ? await db
        .prepare(
          `SELECT usuario_id AS id FROM repartidores WHERE usuario_id IN (${ids.map(() => '?').join(', ')})`,
        )
        .bind(...ids)
        .all<{ id: string }>()
    : { results: [] as { id: string }[] };
  for (const r of reales.results)
    await acreditarPuntos(db, r.id).catch((e: unknown) => console.error('puntos: vuelta', r.id, e));
  // Las marcas se escriben solo si cambiaron (presupuesto de escrituras).
  const escribir: D1PreparedStatement[] = [];
  const guardar = (clave: string, valor: string) =>
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(clave, valor);
  if (hasta !== desde) escribir.push(guardar(CURSOR_LIBRO, String(hasta)));
  if (migrados && marca.get(MIGRADOS) !== '1') escribir.push(guardar(MIGRADOS, '1'));
  if (tarifaAlDia && marca.get(TARIFA_AL_DIA) !== '1') escribir.push(guardar(TARIFA_AL_DIA, '1'));
  if (escribir.length) await db.batch(escribir);
  // Los premios ganados se pagan solo con el pago encendido (pagarPremios lo vuelve a comprobar).
  if (await pagosPuntosActivos(db)) await pagarPremios(db);
  return { conductores: reales.results.length };
}
