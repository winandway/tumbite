import { Hono } from 'hono';
import { z } from 'zod';
import { EMERGENCIA_EN_CURSO_MIN, EMERGENCIA_EN_CURSO_MIN_RANGO } from '@tumbite/compartido';
import { CLAVE_EN_CURSO_MIN, minutosDeValor } from '../emergenciaEnCurso';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026) — todos los países. En Configuración: hasta cuántos
 * minutos después de terminar un viaje, pedido o ruta cuenta como «en curso» para una emergencia. Los 30
 * de fábrica son decisión nuestra, sin fuente. Cada cambio queda en `auditoria_admin`; vale desde la
 * siguiente emergencia y no toca las que ya están.
 */
export const emergenciaEnCursoMinRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

const RUTA = '/admin/emergencia-en-curso';

const guardado = async (db: D1Database) =>
  minutosDeValor(
    (
      await db
        .prepare('SELECT valor FROM config WHERE clave = ?')
        .bind(CLAVE_EN_CURSO_MIN)
        .first<{ valor: string }>()
    )?.valor,
  );

emergenciaEnCursoMinRutas.get(RUTA, async (c) => {
  exigir(c, 'admin');
  return c.json({
    minutos: await guardado(base(c)),
    deFabrica: EMERGENCIA_EN_CURSO_MIN,
    ...EMERGENCIA_EN_CURSO_MIN_RANGO,
  });
});

emergenciaEnCursoMinRutas.put(RUTA, async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const { min, max } = EMERGENCIA_EN_CURSO_MIN_RANGO;
  const { minutos } = await leerCuerpo(
    c,
    z.object({ minutos: z.number().int().min(min).max(max) }),
  );
  const antes = await guardado(db);
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_EN_CURSO_MIN, String(minutos)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        'emergencia_en_curso.cambiar',
        `config:${CLAVE_EN_CURSO_MIN}`,
        JSON.stringify({ minutos: antes }),
        JSON.stringify({ minutos }),
      ),
  ]);
  return c.json({ minutos });
});
