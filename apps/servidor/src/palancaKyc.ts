import { ErrorDatos } from './validar';
import type { QuienOpera } from './gerentesOperaciones';

/**
 * C-PALANCA-KYC (11 dic 2026, Richard por Gerencia: «yo necesito autorizar desde aquí quién sí y
 * quién no») — todos los países. Un permiso por persona, «Puede verificar conductores (KYC)», para
 * cada Gerente de Zona (`agentes.puede_kyc`) y cada gerente de operaciones
 * (`gerentes_operaciones.puede_kyc`). Lo enciende y lo apaga solo el superadministrador.
 *
 * - Apagado: esa persona no registra conductores ni hace la verificación en persona (cédula, cara,
 *   papeles), y el servidor lo rechaza con 403 (`sin_permiso_kyc`). Todo lo demás sigue igual: vender
 *   saldo, pagar, «En vivo» y su equipo.
 * - Por defecto: el Gerente de Zona nace ENCENDIDO; el gerente de operaciones nace APAGADO.
 * - Cada persona con SU palanca: la del gerente de operaciones no depende de la de su Gerente.
 */
export const ERROR_SIN_PERMISO_KYC = 'sin_permiso_kyc';

/** ¿Quien está en el panel puede registrar y verificar conductores? */
export const puedeKyc = (a: Pick<QuienOpera, 'puede_kyc' | 'operador'>) =>
  Number((a.operador ? a.operador.puede_kyc : a.puede_kyc) ?? 0) === 1;

export function exigirPalancaKyc(a: Pick<QuienOpera, 'puede_kyc' | 'operador'>) {
  if (!puedeKyc(a))
    throw new ErrorDatos(
      'Tu cuenta no tiene permiso para registrar ni verificar conductores. Si lo necesitas, pídeselo a Divoox.',
      undefined,
      403,
      ERROR_SIN_PERMISO_KYC,
    );
}

/**
 * Los valores iniciales (orden de Richard, 11 dic 2026). Una sola vez, dentro de la migración de
 * arranque, con la marca tomada ANTES (dos servidores a la vez, solo uno corre):
 * - Gerentes de Zona: encendido (es el valor de fábrica de la columna).
 * - Gerentes de operaciones de Valencia: encendido.
 * - El Gerente de El Vigía que solo vende saldo: apagado (por su id de cuenta del panel).
 * - Los demás gerentes de operaciones, y los nuevos: apagado (el valor de fábrica).
 */
export const CLAVE_PALANCA_KYC_INICIAL = 'palanca-kyc:iniciales:1';
export const ZONA_OPERACIONES_CON_KYC = 'VE-CAR-VALENCIA';
export const AGENTE_SOLO_VENDE_SALDO = '96b3672a-6411-407e-93c3-7c9011cb7c35';
export const SQL_PALANCA_KYC_INICIAL = [
  `UPDATE gerentes_operaciones SET puede_kyc = 1
    WHERE estado != 'quitado'
      AND agente_id IN (SELECT id FROM agentes WHERE zona_id = '${ZONA_OPERACIONES_CON_KYC}')`,
  `UPDATE agentes SET puede_kyc = 0 WHERE id = '${AGENTE_SOLO_VENDE_SALDO}'`,
] as const;

/** Devuelve true si puso los valores iniciales; false si ya había corrido (o corre en otro lado). */
export async function sembrarPalancaKyc(db: D1Database): Promise<boolean> {
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(CLAVE_PALANCA_KYC_INICIAL)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return false;
  const r = await db.batch(SQL_PALANCA_KYC_INICIAL.map((s) => db.prepare(s)));
  await db
    .prepare("UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ?")
    .bind(
      JSON.stringify({
        hecha: true,
        operacionesEncendidos: Number(r[0]?.meta?.changes ?? 0),
        gerentesApagados: Number(r[1]?.meta?.changes ?? 0),
      }),
      CLAVE_PALANCA_KYC_INICIAL,
    )
    .run();
  return true;
}

/** El superadministrador mueve la palanca de un Gerente de Zona. Deja su auditoría. */
export async function ponerKycGerente(
  db: D1Database,
  actorId: string,
  agenteId: string,
  puede: boolean,
) {
  const antes = await db
    .prepare('SELECT puede_kyc, nombre FROM agentes WHERE id = ?')
    .bind(agenteId)
    .first<{ puede_kyc: number; nombre: string }>();
  if (!antes) throw new ErrorDatos('Ese Gerente de Zona no tiene panel.', undefined, 404);
  await db.batch([
    db.prepare('UPDATE agentes SET puede_kyc = ? WHERE id = ?').bind(puede ? 1 : 0, agenteId),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        actorId,
        'agente.kyc',
        `agente:${agenteId}`,
        JSON.stringify({ puedeKyc: Number(antes.puede_kyc) === 1 }),
        JSON.stringify({ puedeKyc: puede, nombre: antes.nombre }),
      ),
  ]);
  return { puedeKyc: puede };
}

/** El superadministrador mueve la palanca de un gerente de operaciones. Deja su auditoría. */
export async function ponerKycOperador(
  db: D1Database,
  actorId: string,
  agenteId: string,
  operadorId: string,
  puede: boolean,
) {
  const antes = await db
    .prepare('SELECT puede_kyc, nombre FROM gerentes_operaciones WHERE id = ? AND agente_id = ?')
    .bind(operadorId, agenteId)
    .first<{ puede_kyc: number; nombre: string }>();
  if (!antes) throw new ErrorDatos('Ese gerente de operaciones no existe.', undefined, 404);
  await db.batch([
    db
      .prepare(
        "UPDATE gerentes_operaciones SET puede_kyc = ?, cambiado_en = datetime('now') WHERE id = ?",
      )
      .bind(puede ? 1 : 0, operadorId),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        actorId,
        'agente.operaciones.kyc',
        `agente:${agenteId}`,
        JSON.stringify({ operador: operadorId, puedeKyc: Number(antes.puede_kyc) === 1 }),
        JSON.stringify({ operador: operadorId, puedeKyc: puede, nombre: antes.nombre }),
      ),
  ]);
  return { puedeKyc: puede };
}
