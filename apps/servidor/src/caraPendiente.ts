import type { Env } from './env';
import { sqlCaraAlDia, sqlIphoneSinSi } from './verificacionIa';

/**
 * C-CARA-PENDIENTE (13 dic 2026, fallo real en producción) — todos los países.
 *
 * Qué pasó: 75 conductores enviaron su identidad mientras la lectura automática todavía esperaba la
 * casilla. La comparación de su cara con la del documento quedó guardada como «sin hacer». Después la
 * relectura leyó sus fotos (la cédula quedó en verde), pero NADIE rehízo la comparación: sin ella la
 * aprobación automática no aprueba, y las 75 las tuvo que aprobar una persona a mano.
 *
 * Qué hace: en cada vuelta del reloj (trabajo de fondo) toma UN conductor con la identidad por decidir,
 * sus dos fotos puestas y la comparación sin hacer, y la pone al día (`ponerAlDiaIdentidad`: compara y
 * corre la aprobación automática para esa persona). Lo mismo si el lector falló o el tope del día cortó.
 * C-CARA-INSTRUCCION (15 dic 2026): también rehace, UNA vez, la que quedó «dudoso» con una instrucción
 * anterior a la de hoy (`INSTRUCCION_CARAS`): la de antes daba «dudoso» a casi toda cédula venezolana.
 *
 * Límites: una comparación por vuelta; a la misma persona, como mucho una vez por hora (la fila guarda
 * cuándo se intentó); nunca a quien eligió revisión solo por una persona ni al conductor de iPhone sin
 * su «sí» (C-IPHONE-ESPERA-EL-SI). Cada intento pasa por el tope de gasto del día de siempre. Sin nadie
 * pendiente es UNA lectura y cero escrituras.
 */
export const ESPERA_ENTRE_INTENTOS = '-1 hour';

export const SQL_CARA_PENDIENTE = `SELECT k.usuario_id AS id FROM kyc k
   JOIN usuarios u ON u.id = k.usuario_id AND u.activo = 1 AND u.rol = 'repartidor'
  WHERE k.estado = 'pendiente' AND k.selfie IS NOT NULL AND k.doc_frente IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM verificacion_caras vc
                     WHERE vc.conductor_id = k.usuario_id
                       AND (${sqlCaraAlDia('vc')} OR vc.comparado_en > datetime('now', '${ESPERA_ENTRE_INTENTOS}')))
    AND NOT EXISTS (SELECT 1 FROM verificacion_permiso_ia p
                     WHERE p.conductor_id = k.usuario_id AND p.acepto = 0)
    AND NOT ${sqlIphoneSinSi('k.usuario_id')}
  ORDER BY k.enviado_en LIMIT 1`;

type PonerAlDia = (
  env: Env,
  db: D1Database,
  conductorId: string,
) => Promise<{ comparada: boolean; aprobada: boolean }>;

export async function compararCarasPendientes(
  env: Env,
  db: D1Database,
  ponerAlDia: PonerAlDia,
): Promise<{ conductores: number; comparadas: number; aprobadas: number }> {
  const u = await db.prepare(SQL_CARA_PENDIENTE).first<{ id: string }>();
  if (!u) return { conductores: 0, comparadas: 0, aprobadas: 0 };
  const r = await ponerAlDia(env, db, u.id);
  if (!r.comparada)
    // Sin sus dos fotos vigentes no hubo qué comparar: se deja anotado el intento para no volver a
    // esta persona en cada vuelta (la mira el equipo, como siempre).
    await db
      .prepare(
        `INSERT INTO verificacion_caras (conductor_id, resultado, confianza, color) VALUES (?, 'sin_ia', NULL, 'sin_ia')
         ON CONFLICT(conductor_id) DO UPDATE SET comparado_en = datetime('now')`,
      )
      .bind(u.id)
      .run();
  return { conductores: 1, comparadas: r.comparada ? 1 : 0, aprobadas: r.aprobada ? 1 : 0 };
}
