import {
  OFERTAS_SIN_RESPUESTA_SEGUIDAS,
  UMBRAL_OFERTAS_MAX,
  UMBRAL_OFERTAS_MIN,
} from '@tumbite/compartido';
import { z } from 'zod';

/**
 * C-TRABADAS-AUTO (11 dic 2026, Richard) — todos los países. Los ajustes del seguimiento automático
 * de «Cuentas trabadas», en una sola fila de `config`. Pieza aparte (sin más dependencias) porque la
 * leen el reparto (el umbral que desconecta) y el reloj de cada hora (los avisos).
 */
export const CLAVE_AJUSTES_TRABADAS = 'trabadas_auto';

export const esquemaAjustesTrabadas = z.object({
  /** Los avisos automáticos al conductor (WhatsApp oficial o la app). Apagado: solo queda lo manual. */
  avisos: z.boolean(),
  /** Desconectar solo a quien deja vencer varias ofertas seguidas. */
  desconectar: z.boolean(),
  /** Cuántas ofertas seguidas sin respuesta lo desconectan. */
  ofertasSeguidas: z.number().int().min(UMBRAL_OFERTAS_MIN).max(UMBRAL_OFERTAS_MAX),
  /**
   * C-CARRERA-DE-PRUEBA: la carrera de prueba sale sola a quien deja vencer ofertas o acaba de registrar
   * su celular. NACE APAGADA. Una fila guardada antes de existir vale como apagada (y no se pierde).
   */
  pruebaAutomatica: z.boolean().default(false),
});
export type AjustesTrabadas = z.infer<typeof esquemaAjustesTrabadas>;

/** De fábrica: encendido con el umbral de siempre (como Uber: tres seguidas), menos la prueba automática. */
export const AJUSTES_TRABADAS_DE_FABRICA: AjustesTrabadas = {
  avisos: true,
  desconectar: true,
  ofertasSeguidas: OFERTAS_SIN_RESPUESTA_SEGUIDAS,
  pruebaAutomatica: false,
};

/** Una lectura. Si la fila no existe o es ilegible, van los de fábrica (y se dice en el registro). */
export async function leerAjustesTrabadas(db: D1Database): Promise<AjustesTrabadas> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_AJUSTES_TRABADAS)
    .first<{ valor: string }>();
  if (!f) return AJUSTES_TRABADAS_DE_FABRICA;
  try {
    const r = esquemaAjustesTrabadas.safeParse(JSON.parse(f.valor));
    if (r.success) return r.data;
  } catch (e) {
    console.error('trabadas auto: ajustes ilegibles', String(e));
  }
  console.error('trabadas auto: ajustes ilegibles, van los de fábrica');
  return AJUSTES_TRABADAS_DE_FABRICA;
}

export async function guardarAjustesTrabadas(db: D1Database, a: AjustesTrabadas) {
  await db
    .prepare(
      'INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
    )
    .bind(CLAVE_AJUSTES_TRABADAS, JSON.stringify(esquemaAjustesTrabadas.parse(a)))
    .run();
}
