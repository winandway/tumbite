import { ONE_TOPE_CENTAVOS_DIA } from '@tumbite/compartido';
import type { Env } from '../env';
import {
  type PedidoModelo,
  type RespuestaModelo,
  costoMicro,
  hoy,
  llamarModelo,
} from '../camila/modelo';

/**
 * C-DIVOOX-ONE-TOPE (13 dic 2026, decisión de Richard: 5 dólares por día) — todos los países.
 *
 * Divoox One lleva SU gasto de IA aparte del de Camila (tabla one_gasto, en millonésimas de dólar) y
 * su tope está FIJO en código: ningún ajuste del panel lo sube. Antes de CADA llamada se mira lo
 * gastado hoy; al llegar al tope, Divoox One se apaga con un mensaje amable hasta el día siguiente y
 * la app sigue con el pedido a mano. El canario lo muestra (pieza «divooxOne»).
 */
export const ONE_TOPE_MICRO = ONE_TOPE_CENTAVOS_DIA * 10_000;
/** Llamadas al modelo por mensaje, como mucho (cada mensaje cuesta unos pocos milésimos de centavo). */
export const ONE_LLAMADAS_POR_MENSAJE = 3;

export async function gastoOneHoy(db: D1Database) {
  const f = await db
    .prepare('SELECT microdolares, llamadas, avisado FROM one_gasto WHERE dia = ?')
    .bind(hoy())
    .first<{ microdolares: number; llamadas: number; avisado: number }>();
  return {
    microdolares: Number(f?.microdolares ?? 0),
    llamadas: Number(f?.llamadas ?? 0),
    avisado: Number(f?.avisado ?? 0) === 1,
  };
}

/** ¿Puede Divoox One usar la IA ahora? Sin llave o con el tope del día alcanzado, no. */
export async function oneConIa(env: Env, db: D1Database) {
  if (!env.DEEPSEEK_API_KEY) return { ok: false as const, motivo: 'sin_ia' as const };
  const g = await gastoOneHoy(db);
  if (g.microdolares >= ONE_TOPE_MICRO) return { ok: false as const, motivo: 'tope' as const };
  return { ok: true as const };
}

/**
 * Una llamada al modelo, contada. Mira el tope ANTES de llamar (también entre dos llamadas del mismo
 * mensaje) y suma lo gastado DESPUÉS, en una sola escritura. Null = tope alcanzado.
 */
export async function preguntarOne(
  env: Env,
  db: D1Database,
  p: PedidoModelo,
): Promise<RespuestaModelo | null> {
  const g = await gastoOneHoy(db);
  if (g.microdolares >= ONE_TOPE_MICRO) return null;
  const r = await llamarModelo(env, p);
  await db
    .prepare(
      `INSERT INTO one_gasto (dia, microdolares, llamadas) VALUES (?, ?, 1)
       ON CONFLICT(dia) DO UPDATE SET microdolares = microdolares + excluded.microdolares,
         llamadas = llamadas + 1`,
    )
    .bind(hoy(), costoMicro(p.nivel, r.entrada, r.salida))
    .run();
  return r;
}

/** Hoy se llegó al tope: queda anotado UNA vez (y en el registro, para el equipo). */
export async function marcarTopeOne(db: D1Database) {
  const r = await db
    .prepare(
      `INSERT INTO one_gasto (dia, avisado) VALUES (?, 1)
       ON CONFLICT(dia) DO UPDATE SET avisado = 1 WHERE one_gasto.avisado = 0`,
    )
    .bind(hoy())
    .run();
  if ((r.meta.changes ?? 0) > 0)
    console.error(
      `divoox-one: llegó al tope de IA del día (${ONE_TOPE_CENTAVOS_DIA / 100} USD); sigue a mano hasta mañana`,
    );
}

/** El modelo falló: queda anotado para que el canario lo vea. */
export async function anotarErrorOne(db: D1Database, e: unknown) {
  const texto = (e instanceof Error ? e.message : String(e)).slice(0, 300);
  console.error('divoox-one: el modelo falló', texto);
  await db
    .prepare(
      `INSERT INTO one_gasto (dia, error_en, error) VALUES (?, datetime('now'), ?)
       ON CONFLICT(dia) DO UPDATE SET error_en = excluded.error_en, error = excluded.error`,
    )
    .bind(hoy(), texto)
    .run();
}

/** El modelo intentó pedir un viaje sin el toque de la persona: el servidor lo negó y lo cuenta. */
export async function contarIntentoSinToque(db: D1Database) {
  await db
    .prepare(
      `INSERT INTO one_gasto (dia, intentos_sin_toque) VALUES (?, 1)
       ON CONFLICT(dia) DO UPDATE SET intentos_sin_toque = intentos_sin_toque + 1`,
    )
    .bind(hoy())
    .run();
}

/**
 * Pieza «divooxOne» del canario: «tope» si hoy llegó al tope (se apaga con su mensaje: no es un
 * fallo), «atrasado» si el modelo falló en la última hora, «error» si el gasto pasó el tope en más de
 * un 10 % (no debe pasar nunca), «ok» en lo demás. Una sola lectura, por la llave del día.
 */
export async function saludOne(db: D1Database): Promise<'ok' | 'tope' | 'atrasado' | 'error'> {
  const g = await db
    .prepare(
      `SELECT microdolares, (error_en > datetime('now', '-1 hour')) AS fallo FROM one_gasto WHERE dia = ?`,
    )
    .bind(hoy())
    .first<{ microdolares: number; fallo: number | null }>();
  const micro = Number(g?.microdolares ?? 0);
  if (micro > ONE_TOPE_MICRO * 1.1 + 10_000) return 'error';
  if (Number(g?.fallo ?? 0) === 1) return 'atrasado';
  if (micro >= ONE_TOPE_MICRO) return 'tope';
  return 'ok';
}
