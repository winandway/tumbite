import { Hono } from 'hono';
import { z } from 'zod';
import { RESULTADOS_TOQUE } from '@tumbite/compartido';
import type { Env } from '../env';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';

/**
 * C-TIEMPO-RESPUESTA-OFERTA (28 dic 2026, Gerencia) — todos los países. A qué hora tocó el conductor Aceptar
 * o Rechazar según SU teléfono y cuánto le tardó la respuesta. Llega aparte y por lotes: la demora solo se
 * sabe cuando la respuesta ya llegó. Se guarda en la fila de la oferta, sin filas nuevas.
 */
export const tiemposOfertaRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Tope por petición: cada uno es, como mucho, una escritura. */
export const TIEMPOS_POR_PETICION = 20;

const Tiempo = z.object({
  de: z.enum(['viaje', 'pedido']),
  id: z.string().min(1).max(80),
  /** Qué vuelta de la oferta contestó (su vencimiento, o su hora en comida): la reoferta es otra. */
  vuelta: z.string().min(1).max(40),
  // Entre 2020 y 2100: fuera de ahí el reloj del teléfono no dice nada.
  tocoEn: z.number().int().min(1_577_836_800_000).max(4_102_444_800_000),
  tardoMs: z.number().int().min(0).max(86_400_000),
  // Fuera de la lista no se guarda, pero el tiempo sí: una app más nueva no pierde la medida.
  resultado: z.enum(RESULTADOS_TOQUE).nullable().catch(null),
});

// Una sola vez por vuelta (`toque_recibido_en IS NULL`): repetir el lote no escribe. Van por la clave
// primaria, así que solo tocan la oferta que fue de ese conductor.
const SQL = {
  viaje: `UPDATE ofertas_operacion
             SET toco_en = ?1, respuesta_tardo_ms = ?2, toque_recibido_en = datetime('now'), toque_resultado = ?6
           WHERE operacion_id = ?3 AND conductor_id = ?4 AND expira_en = ?5 AND toque_recibido_en IS NULL`,
  pedido: `UPDATE ofertas
              SET toco_en = ?1, respuesta_tardo_ms = ?2, toque_recibido_en = datetime('now'), toque_resultado = ?6
            WHERE pedido_id = ?3 AND repartidor_id = ?4 AND creada_en = ?5 AND toque_recibido_en IS NULL`,
};

tiemposOfertaRutas.post(
  '/conductor/ofertas/tiempos',
  // Memoria del aislado, cero escrituras.
  limiteIntentos(30, 60_000, (c) => c.get('usuario')?.id ?? 'sin-sesion'),
  async (c) => {
    const u = exigir(c, 'repartidor');
    const { tiempos } = await leerCuerpo(
      c,
      z.object({ tiempos: z.array(z.unknown()).max(TIEMPOS_POR_PETICION) }),
    );
    // Uno mal escrito se aparta solo: si tumbara el lote, el teléfono lo mandaría para siempre.
    const buenos = tiempos.flatMap((t) => {
      const r = Tiempo.safeParse(t);
      return r.success ? [r.data] : [];
    });
    if (!buenos.length) return c.json({ ok: true, guardados: 0 });
    const db = base(c);
    const hechos = await db.batch(
      buenos.map((t) =>
        db
          .prepare(t.de === 'viaje' ? SQL.viaje : SQL.pedido)
          .bind(
            new Date(t.tocoEn).toISOString().replace('T', ' ').replace('Z', ''),
            t.tardoMs,
            t.id,
            u.id,
            t.vuelta,
            t.resultado,
          ),
      ),
    );
    return c.json({ ok: true, guardados: hechos.reduce((n, r) => n + (r.meta.changes ?? 0), 0) });
  },
);
