/**
 * C-CORREO-CUPO (11 dic 2026, Gerencia por orden de Richard; todos los países).
 *
 * El plan de correo trae un cupo diario (lo dice el servicio en cada envío: `incluidos_por_dia`; desde
 * el 13 dic 2026, diez mil al día por plan especial de YaDominios Cloud). El contador
 * vuelve a cero a las 00:00 UTC. Antes, cuando se acababa, se perdía cualquier correo, también el
 * enlace para confirmar la cuenta. Ahora:
 * - cada correo que sale queda contado por tipo y por día (un contador, no una fila por correo);
 * - cuando el día pasa del 80 % del cupo, solo salen los indispensables (confirmar la cuenta,
 *   recuperar el acceso, el segundo factor, la respuesta a un ticket, una emergencia, un cambio de la
 *   cuenta de cobro). Los demás se aplazan y salen solos al día siguiente; los avisos que solo sirven
 *   en el momento se omiten. Nada se pierde en silencio: lo aplazado y lo omitido queda contado.
 */

/** Cómo de importante es un correo cuando el cupo del día va alto. */
export type PrioridadCorreo = 'indispensable' | 'normal' | 'momento';

/** Desde aquí (fracción del cupo del día) solo salen los indispensables. */
export const CUPO_SOLO_INDISPENSABLES = 0.8;
/** Los aplazados solo salen mientras el día va por debajo de esto, para dejar sitio a lo nuevo. */
export const CUPO_VACIAR_APLAZADOS = 0.5;
/** Cuántos aplazados salen por vuelta del reloj. */
export const LOTE_APLAZADOS = 100;
/** A los cuántos días un aplazado sin salir se da por vencido (queda contado). */
export const DIAS_APLAZADO = 3;
/** Cuántos días se guardan las cuentas por tipo. */
export const DIAS_CUENTAS = 60;
/** Fila de las cuentas con lo que dice el servicio de correo (enviados del día y cupo del plan). */
export const FILA_PROVEEDOR = '_proveedor';

/** El día del cupo, en UTC (como el servicio de correo). */
export const diaUtc = (ahora = new Date()) => ahora.toISOString().slice(0, 10);

/**
 * El tipo de un correo para las cuentas: el que da quien lo manda o, si no, el comienzo de su asunto,
 * sin lo que va después de «:», «·», «—» o «(» (nombres, montos, asuntos escritos por la persona), sin
 * números ni direcciones, en minúsculas. Pieza pura.
 */
export function tipoDeCorreo(c: { tipo?: string; asunto: string }): string {
  const base = (c.tipo ?? c.asunto.split(/[:·—(|]/)[0] ?? '')
    .replace(/\S+@\S+/g, ' ')
    .replace(/\d+/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
    .trim();
  return base || 'otro';
}

/** Enviados del día y cupo del plan, según la última respuesta del servicio de correo. */
export async function cupoDelDia(
  db: D1Database,
  dia = diaUtc(),
): Promise<{ enviados: number; incluidos: number } | null> {
  const f = await db
    .prepare('SELECT enviados, incluidos FROM correo_cuentas WHERE dia = ? AND tipo = ?')
    .bind(dia, FILA_PROVEEDOR)
    .first<{ enviados: number; incluidos: number }>();
  return f ? { enviados: Number(f.enviados), incluidos: Number(f.incluidos) } : null;
}

/** ¿El día ya pasó esta fracción del cupo? Sin datos del día, no. */
export function cupoPasado(
  cupo: { enviados: number; incluidos: number } | null,
  fraccion: number,
): boolean {
  return Boolean(cupo && cupo.incluidos > 0 && cupo.enviados >= cupo.incluidos * fraccion);
}

/**
 * Suma uno a la cuenta del tipo (enviados, aplazados u omitidos). Con `proveedor`, guarda también lo
 * que dijo el servicio de correo (nunca baja en el mismo día). Una sola tanda; nunca lanza.
 */
export async function contarCorreo(
  db: D1Database,
  tipo: string,
  campo: 'enviados' | 'aplazados' | 'omitidos',
  proveedor?: { enviados: number; incluidos: number },
): Promise<void> {
  const dia = diaUtc();
  const sumar = db
    .prepare(
      `INSERT INTO correo_cuentas (dia, tipo, ${campo}) VALUES (?, ?, 1)
       ON CONFLICT(dia, tipo) DO UPDATE SET ${campo} = ${campo} + 1`,
    )
    .bind(dia, tipo);
  const lotes = [sumar];
  if (proveedor && proveedor.incluidos > 0)
    lotes.push(
      db
        .prepare(
          `INSERT INTO correo_cuentas (dia, tipo, enviados, incluidos) VALUES (?, ?, ?, ?)
           ON CONFLICT(dia, tipo) DO UPDATE SET enviados = MAX(enviados, excluded.enviados),
             incluidos = excluded.incluidos`,
        )
        .bind(dia, FILA_PROVEEDOR, proveedor.enviados, proveedor.incluidos),
    );
  try {
    await db.batch(lotes);
  } catch (e) {
    console.error('correo: no se pudo contar el envío', String(e));
  }
}

export type CuentasCorreoDia = {
  dia: string;
  proveedor: { enviados: number; incluidos: number } | null;
  enviados: number;
  aplazados: number;
  omitidos: number;
  /** Aplazados que todavía esperan para salir. */
  pendientes: number;
  porTipo: { tipo: string; enviados: number; aplazados: number; omitidos: number }[];
};

/** Las cuentas del día (una lectura por la clave y un conteo de la fila de aplazados). */
export async function cuentasCorreoDia(db: D1Database, dia = diaUtc()): Promise<CuentasCorreoDia> {
  const [filas, pend] = await db.batch<{
    tipo?: string;
    enviados?: number;
    aplazados?: number;
    omitidos?: number;
    incluidos?: number;
    n?: number;
  }>([
    db
      .prepare(
        'SELECT tipo, enviados, aplazados, omitidos, incluidos FROM correo_cuentas WHERE dia = ?',
      )
      .bind(dia),
    db.prepare('SELECT COUNT(*) AS n FROM correos_aplazados'),
  ]);
  const todas = filas?.results ?? [];
  const prov = todas.find((f) => f.tipo === FILA_PROVEEDOR);
  const porTipo = todas
    .filter((f) => f.tipo !== FILA_PROVEEDOR)
    .map((f) => ({
      tipo: String(f.tipo),
      enviados: Number(f.enviados ?? 0),
      aplazados: Number(f.aplazados ?? 0),
      omitidos: Number(f.omitidos ?? 0),
    }))
    .sort((a, b) => b.enviados + b.aplazados - (a.enviados + a.aplazados));
  const suma = (leer: (f: (typeof porTipo)[number]) => number) =>
    porTipo.reduce((t, f) => t + leer(f), 0);
  return {
    dia,
    proveedor: prov
      ? { enviados: Number(prov.enviados ?? 0), incluidos: Number(prov.incluidos ?? 0) }
      : null,
    enviados: suma((f) => f.enviados),
    aplazados: suma((f) => f.aplazados),
    omitidos: suma((f) => f.omitidos),
    pendientes: Number(pend?.results?.[0]?.n ?? 0),
    porTipo,
  };
}
