import { escribirEnLibro } from './internacional/libro';
import { formatearMonto } from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { notificar } from './notificaciones';
import { huellaTelefono } from './regalosDivoox';
import { asegurarLotes } from './saldoLotes';
import { sentenciaMovimientoDeLote } from './saldoRegalos';
import { CUENTA_REAL_SQL, entregarRegaloTodas } from './regaloTodas';

/**
 * C-CUPOS-REGALO-ZONA (6 dic 2026, apertura de Valencia, Richard por Gerencia) — todos los países, por
 * zona. Los cupos de regalo de CAMPAÑA de una zona, que paga el aporte de su Gerente de Zona:
 *
 * - Tres cupos por zona: los primeros N CLIENTES de la zona (celular confirmado, uno por número), las
 *   primeras N MOTOS aprobadas y los primeros N AUTOS aprobados (los carros, con sus categorías). Cada
 *   cupo tiene su monto (centavos de dólar), su tope de personas y sus días de vigencia.
 * - El cupo se cierra solo al llenarse y NUNCA se pasa: el conteo y la entrega van en la MISMA sentencia
 *   (`INSERT … SELECT … WHERE (SELECT COUNT(*)) < cupo`) dentro de un lote atómico, aunque lleguen dos a
 *   la vez por el último lugar.
 * - Va APARTE del regalo general (C-REGALO-TODAS) y no lo toca: primero corre el general; quien ya
 *   recibió cualquier regalo de bienvenida (el general o el de su ciudad) no recibe el de campaña. Usa
 *   los mismos huecos de «una vez en la vida» (carga `regalo_nuevo` del conductor, `saldo_bienvenidas`
 *   del cliente), así que nunca se duplica, ni por carrera.
 * - El dinero entra como el de bienvenida: el conductor, a su saldo prepago (`carga_regalo_nuevo` en el
 *   libro, vence como el regalo de arranque); el cliente, a un lote de regalo de su Saldo Divoox.
 * - Aviso al celular del conductor con el texto de siempre del regalo, sin nombre de ciudad. NUNCA va
 *   en una plantilla de WhatsApp.
 * - Se configura por zona desde el superadmin (Saldo de conductores → Cupos de campaña), con su fila en
 *   la auditoría. Nace apagado.
 */
export const TIPOS_CUPO = ['clientes', 'motos', 'autos'] as const;
export type TipoCupo = (typeof TIPOS_CUPO)[number];

export const MOTIVO_CAMPANA = 'Regalo de campaña de Divoox';
export const reglaCampana = (zonaId: string) => `campana:${zonaId}`;

export type CupoCampana = {
  zonaId: string;
  tipo: TipoCupo;
  monto: number;
  cupo: number;
  vigenciaDias: number;
  encendido: boolean;
  dados: number;
  restante: number;
  /** Lleno: ya no entrega a nadie (se cerró solo). */
  lleno: boolean;
  actualizadoPor: string | null;
  actualizadoEn: string | null;
};

type FilaCupo = {
  zona_id: string;
  tipo: TipoCupo;
  monto: number;
  cupo: number;
  vigencia_dias: number;
  encendido: number;
  actualizado_por: string | null;
  actualizado_en: string | null;
  dados: number;
};

const aCupo = (f: FilaCupo): CupoCampana => {
  const dados = Number(f.dados);
  const cupo = Number(f.cupo);
  return {
    zonaId: f.zona_id,
    tipo: f.tipo,
    monto: Number(f.monto),
    cupo,
    vigenciaDias: Number(f.vigencia_dias),
    encendido: Number(f.encendido) === 1,
    dados,
    restante: Math.max(0, cupo - dados),
    lleno: dados >= cupo,
    actualizadoPor: f.actualizado_por,
    actualizadoEn: f.actualizado_en,
  };
};

const SQL_CUPOS = `SELECT k.zona_id, k.tipo, k.monto, k.cupo, k.vigencia_dias, k.encendido, k.actualizado_por,
       k.actualizado_en,
       (SELECT COUNT(*) FROM campana_regalos_dados d WHERE d.zona_id = k.zona_id AND d.tipo = k.tipo) AS dados
  FROM campana_cupos k`;

/** Los cupos de una zona, con lo dado y lo que queda (el contador del panel). */
export async function leerCupos(db: D1Database, zonaId: string): Promise<CupoCampana[]> {
  const { results } = await db
    .prepare(
      `${SQL_CUPOS} WHERE k.zona_id = ? ORDER BY CASE k.tipo WHEN 'clientes' THEN 0 WHEN 'motos' THEN 1 ELSE 2 END`,
    )
    .bind(zonaId)
    .all<FilaCupo>();
  return results.map(aCupo);
}

/**
 * C-BONO-CUPO-CIUDAD (8 dic 2026): todos los cupos de todas las zonas, con el nombre de la ciudad, para
 * el panel de Promociones (contador de cada ciudad a la vista). Una sola lectura.
 */
export async function leerTodosLosCupos(
  db: D1Database,
): Promise<(CupoCampana & { ciudad: string })[]> {
  const { results } = await db
    .prepare(
      `SELECT x.*, COALESCE(z.nombre, x.zona_id) AS ciudad FROM (${SQL_CUPOS}) x
         LEFT JOIN zonas z ON z.id = x.zona_id
        ORDER BY ciudad, CASE x.tipo WHEN 'clientes' THEN 0 WHEN 'motos' THEN 1 ELSE 2 END LIMIT 300`,
    )
    .all<FilaCupo & { ciudad: string }>();
  return results.map((f) => ({ ...aCupo(f), ciudad: f.ciudad }));
}

/** Todas las zonas con algún cupo (para elegir la zona en el panel). */
export async function zonasConCupos(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare('SELECT DISTINCT zona_id FROM campana_cupos ORDER BY zona_id')
    .all<{ zona_id: string }>();
  return results.map((r) => r.zona_id);
}

export type CambioCupo = {
  monto: number;
  cupo: number;
  vigenciaDias: number;
  encendido: boolean;
};

/**
 * Crea o cambia un cupo (con su fila en la auditoría, con el antes y el después). El cupo nunca baja de
 * lo ya dado: lo entregado no se quita.
 */
export async function guardarCupo(
  db: D1Database,
  autorId: string,
  zonaId: string,
  tipo: TipoCupo,
  c: CambioCupo,
): Promise<CupoCampana> {
  const antes = (await leerCupos(db, zonaId)).find((x) => x.tipo === tipo) ?? null;
  const cupo = Math.max(c.cupo, antes?.dados ?? 0);
  const despues = { ...c, cupo };
  await db.batch([
    db
      .prepare(
        `INSERT INTO campana_cupos (zona_id, tipo, monto, cupo, vigencia_dias, encendido, actualizado_por, actualizado_en)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, datetime('now'))
         ON CONFLICT(zona_id, tipo) DO UPDATE SET monto = excluded.monto, cupo = excluded.cupo,
           vigencia_dias = excluded.vigencia_dias, encendido = excluded.encendido,
           actualizado_por = excluded.actualizado_por, actualizado_en = excluded.actualizado_en`,
      )
      .bind(zonaId, tipo, c.monto, cupo, c.vigenciaDias, c.encendido ? 1 : 0, autorId),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'campana_cupo', ?, ?, ?)`,
      )
      .bind(autorId, `campana:${zonaId}:${tipo}`, JSON.stringify(antes), JSON.stringify(despues)),
  ]);
  const hoy = (await leerCupos(db, zonaId)).find((x) => x.tipo === tipo);
  if (!hoy) throw new Error('el cupo no quedó guardado');
  return hoy;
}

type Persona = {
  id: string;
  rol: string;
  real: number;
  zona: string | null;
  espera: number | null;
  verificado: string | null;
  telefono: string | null;
  moto: number;
  auto: number;
  ya: number;
};

async function leerPersona(db: D1Database, id: string): Promise<Persona | null> {
  return db
    .prepare(
      `SELECT u.id, u.rol, (${CUENTA_REAL_SQL}) AS real,
              CASE WHEN u.rol = 'repartidor' THEN COALESCE(r.zona_id, u.zona_id) ELSE u.zona_id END AS zona,
              u.lugar_espera AS espera, u.telefono_verificado_en AS verificado,
              COALESCE(u.telefono_canonico, u.telefono) AS telefono,
              EXISTS (SELECT 1 FROM vehiculos v WHERE v.conductor_id = u.id AND v.tipo = 'moto' AND v.estado = 'aprobado') AS moto,
              EXISTS (SELECT 1 FROM vehiculos v WHERE v.conductor_id = u.id AND v.tipo = 'carro' AND v.estado = 'aprobado') AS auto,
              (EXISTS (SELECT 1 FROM cargas_saldo_conductor c WHERE c.conductor_id = u.id AND c.tipo = 'regalo_nuevo')
               OR EXISTS (SELECT 1 FROM saldo_bienvenidas b WHERE b.cliente_id = u.id)
               OR EXISTS (SELECT 1 FROM saldo_cliente_lotes l WHERE l.cliente_id = u.id AND l.origen = 'bienvenida')
               OR EXISTS (SELECT 1 FROM campana_regalos_dados d WHERE d.usuario_id = u.id)) AS ya
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
        WHERE u.id = ?`,
    )
    .bind(id)
    .first<Persona>();
}

/** El cupo que le tocaría a esta persona (sin mirar si queda lugar), o null. */
function tipoDePersona(p: Persona): TipoCupo | null {
  if (p.rol === 'cliente') return 'clientes';
  if (p.rol !== 'repartidor') return null;
  if (Number(p.moto) === 1) return 'motos';
  if (Number(p.auto) === 1) return 'autos';
  return null;
}

/**
 * La condición, en SQL, de que el cupo de (zona, tipo) esté encendido y tenga lugar. Va DENTRO de la
 * sentencia que entrega: así contar y entregar son una sola cosa.
 */
const SQL_HAY_LUGAR = `k.zona_id = ?2 AND k.tipo = ?3 AND k.encendido = 1
  AND (SELECT COUNT(*) FROM campana_regalos_dados d WHERE d.zona_id = k.zona_id AND d.tipo = k.tipo) < k.cupo`;

/**
 * Entrega el regalo de campaña a ESTA cuenta si le toca. Antes corre el regalo general (si está
 * encendido, va primero y entonces el de campaña ya no toca). Devuelve el monto entregado o 0. Nunca
 * lanza: un fallo deja el regalo para la próxima vuelta.
 */
export async function entregarCampana(
  env: Env | undefined,
  db: D1Database,
  id: string,
): Promise<number> {
  try {
    await entregarRegaloTodas(env, db, id);
    const p = await leerPersona(db, id);
    if (!p || Number(p.real) !== 1 || Number(p.ya) === 1 || !p.zona) return 0;
    if (Number(p.espera ?? 0) === 1) return 0;
    const tipo = tipoDePersona(p);
    if (!tipo) return 0;
    return tipo === 'clientes'
      ? await alCliente(db, p, p.zona)
      : await alConductor(env, db, p, p.zona, tipo);
  } catch (e) {
    console.error('cupos de campaña: no se pudo entregar', id, String(e));
    return 0;
  }
}

async function alConductor(
  env: Env | undefined,
  db: D1Database,
  p: Persona,
  zonaId: string,
  tipo: TipoCupo,
): Promise<number> {
  // C-ESCUDO-BASE (plan V4): antes de escribir se mira, leyendo, si el cupo está encendido y con lugar
  // (la misma condición que la sentencia que entrega). Sin cupo, mirar el regalo no escribe nada.
  const z = await db
    .prepare(
      `SELECT z.pais, z.moneda, EXISTS (SELECT 1 FROM campana_cupos k WHERE ${SQL_HAY_LUGAR}) AS hay
         FROM zonas z WHERE z.id = ?2`,
    )
    .bind(null, zonaId, tipo)
    .first<{ pais: string; moneda: string; hay: number }>();
  // El regalo es en dólares: solo al saldo en dólares (como el general).
  if (!z || z.moneda !== 'USD' || Number(z.hay) !== 1) return 0;
  const dadoId = nuevoId();
  const cargaId = nuevoId();
  const [ins] = await db.batch([
    // 1. El lugar en el cupo: contar y tomar el lugar en la MISMA sentencia.
    db
      .prepare(
        `INSERT OR IGNORE INTO campana_regalos_dados (id, zona_id, tipo, usuario_id, monto)
         SELECT ?1, k.zona_id, k.tipo, ?4, k.monto FROM campana_cupos k
          WHERE ${SQL_HAY_LUGAR}
            AND NOT EXISTS (SELECT 1 FROM cargas_saldo_conductor c WHERE c.conductor_id = ?4 AND c.tipo = 'regalo_nuevo')`,
      )
      .bind(dadoId, zonaId, tipo, p.id),
    // 2. El saldo, solo si tomó el lugar (una vez en la vida: índice único de regalo_nuevo).
    db
      .prepare(
        `INSERT OR IGNORE INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, vence_en)
         SELECT ?1, d.usuario_id, d.zona_id, ?3, 'USD', d.monto, 'regalo_nuevo', '${MOTIVO_CAMPANA}',
                datetime('now', '+' || k.vigencia_dias || ' days')
           FROM campana_regalos_dados d JOIN campana_cupos k ON k.zona_id = d.zona_id AND k.tipo = d.tipo
          WHERE d.id = ?2`,
      )
      .bind(cargaId, dadoId, z.pais),
    // 3. Su asiento en el libro (como todo regalo de arranque: «carga_…», nunca cuenta como gastado).
    escribirEnLibro(
      db,
      `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?1, c.conductor_id, 'prepago', c.pais, 'USD', c.monto, 'carga_regalo_nuevo', 'carga-saldo:' || c.id
           FROM cargas_saldo_conductor c WHERE c.id = ?2`,
    ).bind(crypto.randomUUID(), cargaId),
  ]);
  if (!ins?.meta.changes) return 0;
  const f = await db
    .prepare('SELECT monto FROM cargas_saldo_conductor WHERE id = ?')
    .bind(cargaId)
    .first<{ monto: number }>();
  const monto = Number(f?.monto ?? 0);
  if (monto > 0 && env) await avisarConductor(env, db, p.id, monto);
  return monto;
}

/** El aviso al celular del conductor: el texto de siempre del regalo, sin ciudad ni WhatsApp. */
async function avisarConductor(env: Env, db: D1Database, id: string, monto: number) {
  try {
    await notificar(env, db, { id, app: 'repartidor' }, (i) => ({
      titulo:
        i === 'en'
          ? `We gave you ${formatearMonto(monto, 'USD', 'en')} in balance`
          : `Te regalamos ${formatearMonto(monto, 'USD', 'es')} de saldo`,
      cuerpo:
        i === 'en'
          ? 'It is your Divoox starter gift. Use it for your first trips: open Divoox Driver and swipe to go online.'
          : 'Es tu regalo de arranque de Divoox. Úsalo en tus primeras carreras: abre Divoox Driver y desliza para conectarte.',
      datos: { tipo: 'saldo_recargado' },
      canal: 'dinero',
    }));
  } catch (e) {
    console.error('cupos de campaña: no salió el aviso', String(e));
  }
}

async function alCliente(db: D1Database, p: Persona, zonaId: string): Promise<number> {
  // La protección de siempre: celular confirmado por código y un regalo por número.
  if (!p.verificado) return 0;
  const tel = await huellaTelefono(p.telefono);
  if (!tel) return 0;
  // C-ESCUDO-BASE: sin cupo encendido y con lugar, nada que escribir (misma condición que la entrega).
  const hay = await db
    .prepare(`SELECT EXISTS (SELECT 1 FROM campana_cupos k WHERE ${SQL_HAY_LUGAR}) AS hay`)
    .bind(null, zonaId, 'clientes')
    .first<{ hay: number }>();
  if (Number(hay?.hay) !== 1) return 0;
  await asegurarLotes(db, p.id);
  const dadoId = nuevoId();
  const loteId = nuevoId();
  const regla = reglaCampana(zonaId);
  const [ins] = await db.batch([
    // 1. El lugar en el cupo, con la huella del número libre, en la MISMA sentencia.
    db
      .prepare(
        `INSERT OR IGNORE INTO campana_regalos_dados (id, zona_id, tipo, usuario_id, monto)
         SELECT ?1, k.zona_id, k.tipo, ?4, k.monto FROM campana_cupos k
          WHERE ${SQL_HAY_LUGAR}
            AND NOT EXISTS (SELECT 1 FROM saldo_bienvenidas b WHERE b.cliente_id = ?4 OR b.telefono = ?5)`,
      )
      .bind(dadoId, zonaId, 'clientes', p.id, tel),
    // 2. La huella de bienvenida (una por persona y por número), solo si tomó el lugar.
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_bienvenidas (cliente_id, telefono, aparato, regla_id, lote_id, monto)
         SELECT d.usuario_id, ?2, 'sin-aparato:' || d.usuario_id, ?3, ?4, d.monto
           FROM campana_regalos_dados d WHERE d.id = ?1`,
      )
      .bind(dadoId, tel, regla, loteId),
    // 3. El lote de regalo en su Saldo Divoox.
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, regla_id, zona_id, monto_inicial, restante, vence_en, movimiento_ref)
         SELECT ?1, b.cliente_id, 'USD', 'regalo', 'bienvenida', ?2, ?3, b.monto, b.monto,
                datetime('now', '+' || k.vigencia_dias || ' days'), 'bienvenida:' || b.cliente_id
           FROM saldo_bienvenidas b JOIN campana_cupos k ON k.zona_id = ?3 AND k.tipo = 'clientes'
          WHERE b.cliente_id = ?4 AND b.lote_id = ?1`,
      )
      .bind(loteId, regla, zonaId, p.id),
    sentenciaMovimientoDeLote(db, loteId, 'Regalo de bienvenida'),
  ]);
  if (!ins?.meta.changes) return 0;
  const f = await db
    .prepare('SELECT monto_inicial AS monto FROM saldo_cliente_lotes WHERE id = ?')
    .bind(loteId)
    .first<{ monto: number }>();
  return Number(f?.monto ?? 0);
}

/**
 * La vuelta del reloj: con algún cupo encendido y con lugar, entrega a quienes ya califican (de a 25).
 * Sin cupos encendidos, una sola lectura. Así un conductor recién aprobado o un cliente que acaba de
 * confirmar su celular reciben sin tener que abrir la app.
 */
export async function regalosCampanaAtrasados(
  env: Env | undefined,
  db: D1Database,
  limite = 25,
): Promise<{ cuentas: number; total: number }> {
  const { results: abiertos } = await db
    .prepare(`${SQL_CUPOS} WHERE k.encendido = 1`)
    .all<FilaCupo>();
  const conLugar = abiertos.map(aCupo).filter((c) => !c.lleno);
  if (!conLugar.length) return { cuentas: 0, total: 0 };
  let cuentas = 0;
  let total = 0;
  for (const c of conLugar) {
    const ids = await candidatos(db, c.zonaId, c.tipo, Math.min(limite, c.restante));
    for (const id of ids) {
      const m = await entregarCampana(env, db, id);
      if (m > 0) {
        cuentas++;
        total += m;
      }
    }
  }
  return { cuentas, total };
}

/** Quienes califican para el cupo y todavía no tienen ningún regalo de bienvenida (por orden de llegada). */
async function candidatos(
  db: D1Database,
  zonaId: string,
  tipo: TipoCupo,
  limite: number,
): Promise<string[]> {
  if (limite <= 0) return [];
  const filtro =
    tipo === 'clientes'
      ? "u.rol = 'cliente' AND u.zona_id = ?1 AND u.telefono_verificado_en IS NOT NULL"
      : `u.rol = 'repartidor' AND COALESCE(r.zona_id, u.zona_id) = ?1
         AND EXISTS (SELECT 1 FROM vehiculos v WHERE v.conductor_id = u.id AND v.estado = 'aprobado'
                      AND v.tipo = '${tipo === 'motos' ? 'moto' : 'carro'}')`;
  const { results } = await db
    .prepare(
      `SELECT u.id FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
        WHERE ${filtro} AND ${CUENTA_REAL_SQL} AND COALESCE(u.lugar_espera, 0) = 0
          AND NOT EXISTS (SELECT 1 FROM cargas_saldo_conductor c WHERE c.conductor_id = u.id AND c.tipo = 'regalo_nuevo')
          AND NOT EXISTS (SELECT 1 FROM saldo_bienvenidas b WHERE b.cliente_id = u.id)
          AND NOT EXISTS (SELECT 1 FROM campana_regalos_dados d WHERE d.usuario_id = u.id)
        ORDER BY u.creado_en LIMIT ?2`,
    )
    .bind(zonaId, limite)
    .all<{ id: string }>();
  return results.map((r) => r.id);
}
