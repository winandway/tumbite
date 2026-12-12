import { CORREOS_SOPORTE } from '@tumbite/compartido';
import type { Env } from '../env';
import { enviarCorreo } from '../correo';
import { ErrorDatos } from '../validar';

// C-PAGO-A-CELULAR: Yape y Plin (Perú). La lista vive también en el CHECK de la tabla (esquemaCuentasCobro.ts).
export const TIPOS_CUENTA = [
  'banco',
  'nequi',
  'daviplata',
  'pago_movil',
  'zelle',
  'yape',
  'plin',
  'otro',
] as const;
export type TipoCuenta = (typeof TIPOS_CUENTA)[number];
/**
 * C-PAGO-MOVIL-VALE-YA: al REEMPLAZAR una cuenta que ya valía, la nueva entra en vigor a las 24 h
 * (protección contra el robo de la cuenta). La primera cuenta, o la que reemplaza una pendiente que
 * nunca llegó a valer, vale al instante.
 */
export const HORAS_ESPERA_CUENTA = 24;

/**
 * C-PAGO-MOVIL-VALE-YA: ¿la cuenta `p` llegó alguna vez a valer? Activa y ya en vigor, o desactivada
 * DESPUÉS de entrar en vigor (lo dice su historial: «desactivada…» con fecha posterior a `activa_desde`).
 * Una pendiente que se reemplazó antes de su hora nunca valió.
 */
export function cuentaLlegoAValerSql(p: string): string {
  return `(${p}.activa_desde <= datetime('now') AND (${p}.activa = 1 OR EXISTS (
    SELECT 1 FROM cuentas_cobro_historial hv WHERE hv.cuenta_id = ${p}.id
       AND hv.cambio LIKE 'desactivada%' AND hv.creado_en >= ${p}.activa_desde)))`;
}

/**
 * C-PAGO-MOVIL-VALE-YA — LA ÚNICA regla de «cuenta de cobro vigente» (la usan el cliente que paga, el
 * reparto, la cotización y «qué te falta»). Activa y: ya en vigor, o pendiente pero SIN ninguna otra
 * cuenta del mismo usuario, país y moneda que haya llegado a valer (la espera solo protege un
 * reemplazo; así valen también las pendientes que dejó la regla vieja, sin tocar la base a mano).
 */
export function cuentaCobroVigenteSql(a: string): string {
  return `(${a}.activa = 1 AND (${a}.activa_desde <= datetime('now') OR NOT EXISTS (
    SELECT 1 FROM cuentas_cobro pv WHERE pv.usuario_id = ${a}.usuario_id AND pv.pais = ${a}.pais
       AND pv.moneda = ${a}.moneda AND pv.id != ${a}.id AND ${cuentaLlegoAValerSql('pv')})))`;
}

export type CuentaCobro = {
  id: string;
  tipo: TipoCuenta;
  banco: string;
  titular: string;
  identificador: string;
  verificacion: 'declarada' | 'confirmada';
  activa: boolean;
  activaDesde: string;
  vigente: boolean;
  creadoEn: string;
};

/** Muestra solo el final del número (para listas y correos). */
export function enmascarar(identificador: string): string {
  const limpio = identificador.trim();
  return limpio.length <= 4
    ? limpio
    : `${'•'.repeat(Math.max(2, limpio.length - 4))}${limpio.slice(-4)}`;
}

function aCuenta(r: Record<string, unknown>): CuentaCobro {
  const activaDesde = String(r.activa_desde);
  // C-PAGO-MOVIL-VALE-YA: «vigente» lo calcula la base con la regla única (`cuentaCobroVigenteSql`).
  const vigente = Number(r.vigente) === 1;
  return {
    id: String(r.id),
    tipo: String(r.tipo) as TipoCuenta,
    banco: String(r.banco ?? ''),
    titular: String(r.titular),
    identificador: String(r.identificador),
    verificacion: String(r.verificacion) as 'declarada' | 'confirmada',
    activa: Number(r.activa) === 1,
    activaDesde,
    vigente,
    creadoEn: String(r.creado_en),
  };
}

export async function cuentasDe(db: D1Database, usuarioId: string): Promise<CuentaCobro[]> {
  const { results } = await db
    .prepare(
      `SELECT k.*, ${cuentaCobroVigenteSql('k')} AS vigente FROM cuentas_cobro k
        WHERE k.usuario_id = ? ORDER BY k.activa DESC, k.creado_en DESC`,
    )
    .bind(usuarioId)
    .all<Record<string, unknown>>();
  return results.map((r) => aCuenta(r));
}

/** La cuenta que el cliente ve para transferir: activa y ya en vigor, del país y moneda del pedido. */
export async function cuentaVigente(
  db: D1Database,
  usuarioId: string,
  pais: string,
  moneda: string,
) {
  const r = await db
    .prepare(
      `SELECT k.*, 1 AS vigente FROM cuentas_cobro k
        WHERE k.usuario_id = ? AND k.pais = ? AND k.moneda = ? AND ${cuentaCobroVigenteSql('k')}
        ORDER BY k.creado_en DESC LIMIT 1`,
    )
    .bind(usuarioId, pais, moneda)
    .first<Record<string, unknown>>();
  return r ? aCuenta(r) : null;
}

/**
 * Alta de una cuenta de cobro. La ruta ya comprobó la contraseña. La cuenta anterior activa se
 * desactiva; la nueva vale YA si no había ninguna que hubiera llegado a valer (primera cuenta, o
 * reemplazo de una pendiente), y si reemplaza una que valía entra en vigor a las 24 h (el equipo puede
 * confirmarla antes) (C-PAGO-MOVIL-VALE-YA). Todo queda en el historial y el repartidor recibe un
 * correo (si no fue él, puede reaccionar).
 */
export async function crearCuentaCobro(
  env: Env,
  db: D1Database,
  p: {
    usuarioId: string;
    pais: string;
    moneda: string;
    tipo: TipoCuenta;
    banco: string;
    titular: string;
    identificador: string;
    autorId: string;
    correo: string;
    nombre: string;
    idioma: 'es' | 'en';
  },
): Promise<CuentaCobro> {
  const id = crypto.randomUUID();
  const { results: todas } = await db
    .prepare(
      `SELECT k.id, k.activa, ${cuentaLlegoAValerSql('k')} AS valio FROM cuentas_cobro k
        WHERE k.usuario_id = ? AND k.pais = ? AND k.moneda = ?`,
    )
    .bind(p.usuarioId, p.pais, p.moneda)
    .all<{ id: string; activa: number; valio: number }>();
  const previas = todas.filter((c) => Number(c.activa) === 1);
  // C-PAGO-MOVIL-VALE-YA: la espera solo protege el reemplazo de una cuenta que ya valía.
  const espera = todas.some((c) => Number(c.valio) === 1);
  await db.batch([
    ...previas.map((c) =>
      db.prepare('UPDATE cuentas_cobro SET activa = 0 WHERE id = ?').bind(c.id),
    ),
    ...previas.map((c) =>
      db
        .prepare(
          'INSERT INTO cuentas_cobro_historial (id, cuenta_id, usuario_id, cambio, autor_id) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(
          crypto.randomUUID(),
          c.id,
          p.usuarioId,
          'desactivada por una cuenta nueva',
          p.autorId,
        ),
    ),
    db
      .prepare(
        `INSERT INTO cuentas_cobro (id, usuario_id, pais, moneda, tipo, banco, titular, identificador, activa, activa_desde)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now', ?))`,
      )
      .bind(
        id,
        p.usuarioId,
        p.pais,
        p.moneda,
        p.tipo,
        p.banco,
        p.titular,
        p.identificador,
        espera ? `+${HORAS_ESPERA_CUENTA} hours` : '+0 hours',
      ),
    db
      .prepare(
        'INSERT INTO cuentas_cobro_historial (id, cuenta_id, usuario_id, cambio, autor_id) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        crypto.randomUUID(),
        id,
        p.usuarioId,
        `alta ${p.tipo} ${enmascarar(p.identificador)} · ${p.titular}`,
        p.autorId,
      ),
  ]);
  const en = p.idioma === 'en';
  const cuando = espera
    ? en
      ? `It becomes active in ${HORAS_ESPERA_CUENTA} hours.`
      : `Entra en vigor en ${HORAS_ESPERA_CUENTA} horas.`
    : en
      ? 'It is active now.'
      : 'Ya está activa.';
  await enviarCorreo(env, {
    de: 'avisos',
    para: p.correo,
    asunto: en ? 'Your Divoox payout account was changed' : 'Cambió tu cuenta de cobro en Divoox',
    // C-CORREO-CUPO: aviso de seguridad del dinero, indispensable.
    prioridad: 'indispensable',
    tipo: 'cuenta de cobro cambiada',
    texto: en
      ? `Hi ${p.nombre},\n\nA new account for receiving customer transfers was added to your Divoox driver profile: ${p.tipo} ${p.banco} ${enmascarar(p.identificador)} (${p.titular}). ${cuando}\n\nIf it wasn’t you, reply to this email right now.`
      : `Hola, ${p.nombre}.\n\nSe agregó una cuenta nueva para recibir las transferencias de los clientes en tu perfil de repartidor de Divoox: ${p.tipo} ${p.banco} ${enmascarar(p.identificador)} (${p.titular}). ${cuando}\n\nSi no fuiste tú, responde este correo ahora mismo.`,
    responderA: CORREOS_SOPORTE.driver,
  }).catch((e: unknown) => console.error('cuenta de cobro: correo', e));
  const r = await db
    .prepare(
      `SELECT k.*, ${cuentaCobroVigenteSql('k')} AS vigente FROM cuentas_cobro k WHERE k.id = ?`,
    )
    .bind(id)
    .first<Record<string, unknown>>();
  return aCuenta(r!);
}

export async function desactivarCuentaCobro(
  db: D1Database,
  p: { id: string; usuarioId: string; autorId: string },
) {
  const r = await db
    .prepare('UPDATE cuentas_cobro SET activa = 0 WHERE id = ? AND usuario_id = ? AND activa = 1')
    .bind(p.id, p.usuarioId)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa cuenta de cobro no existe.', undefined, 404);
  await db
    .prepare(
      'INSERT INTO cuentas_cobro_historial (id, cuenta_id, usuario_id, cambio, autor_id) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(crypto.randomUUID(), p.id, p.usuarioId, 'desactivada', p.autorId)
    .run();
}

/** El equipo revisó la cuenta (documento, llamada): entra en vigor ya y queda «confirmada». Nunca dice «verificada por el banco». */
export async function confirmarCuentaCobro(db: D1Database, p: { id: string; autorId: string }) {
  const r = await db
    .prepare(
      "UPDATE cuentas_cobro SET verificacion = 'confirmada', activa_desde = MIN(activa_desde, datetime('now')) WHERE id = ?",
    )
    .bind(p.id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa cuenta de cobro no existe.', undefined, 404);
  const c = (await db
    .prepare('SELECT usuario_id FROM cuentas_cobro WHERE id = ?')
    .bind(p.id)
    .first<{ usuario_id: string }>())!;
  await db
    .prepare(
      'INSERT INTO cuentas_cobro_historial (id, cuenta_id, usuario_id, cambio, autor_id) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(crypto.randomUUID(), p.id, c.usuario_id, 'confirmada por el equipo', p.autorId)
    .run();
}

export async function historialCuentas(db: D1Database, usuarioId: string) {
  const { results } = await db
    .prepare(
      'SELECT cuenta_id, cambio, autor_id, creado_en FROM cuentas_cobro_historial WHERE usuario_id = ? ORDER BY creado_en DESC LIMIT 50',
    )
    .bind(usuarioId)
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    cuentaId: String(r.cuenta_id),
    cambio: String(r.cambio),
    autorId: r.autor_id ? String(r.autor_id) : null,
    creadoEn: String(r.creado_en),
  }));
}
