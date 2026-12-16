import { Hono } from 'hono';
import { z } from 'zod';
import { alcanceEsTotal } from '@tumbite/compartido';
import { accesoDe } from '../accesoInterno';
import type { Env } from '../env';
import { devolverReservaViaje, reservasSinViaje } from '../finanzas/conductor';
import { reservasColgadasAnteriores } from '../reservasColgadas';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-RESERVA-VIAJE-DEVUELTA: las comisiones de viajes que quedaron apartadas ANTES de que el arreglo
 * corriera en producción (la reparación del reloj no las toca). Se devuelven a mano, una por una,
 * con el sí de Richard: es dinero de conductores. Alcance total y queda en la auditoría.
 */
export const reservasColgadasRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

function exigirAlcanceTotal(c: Parameters<typeof accesoDe>[0]) {
  const acceso = accesoDe(c);
  if (acceso && !alcanceEsTotal(acceso.alcance))
    throw new ErrorDatos(
      'Esto es de toda la empresa: lo hace alguien con alcance total.',
      'permiso',
      403,
    );
}

reservasColgadasRutas.get('/admin/reservas-colgadas', async (c) => {
  exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const db = base(c);
  const lista = await reservasColgadasAnteriores(db);
  if (!lista.length) return c.json({ reservas: [] });
  // Nombre y moneda de cada una, en UN lote (pantalla de soporte: «Saldo de conductores»).
  const extra = await db.batch(
    lista.flatMap((r) => [
      db.prepare('SELECT nombre FROM usuarios WHERE id = ?').bind(r.conductorId),
      db
        .prepare('SELECT moneda FROM libro WHERE referencia = ?')
        .bind(`reserva_viaje:${r.operacionId}:${r.conductorId}:reservado`),
    ]),
  );
  return c.json({
    reservas: lista.map((r, i) => ({
      ...r,
      nombre:
        (extra[i * 2]?.results[0] as { nombre?: string } | undefined)?.nombre ?? r.conductorId,
      moneda: (extra[i * 2 + 1]?.results[0] as { moneda?: string } | undefined)?.moneda ?? 'USD',
    })),
  });
});

reservasColgadasRutas.post('/admin/reservas-colgadas/devolver', async (c) => {
  const u = exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const p = await leerCuerpo(
    c,
    z.object({ operacionId: z.string().min(1).max(80), conductorId: z.string().min(1).max(80) }),
  );
  const db = base(c);
  // Solo si de verdad está colgada (el viaje ya no es suyo): nunca la reserva de un viaje en curso.
  const colgada = (await reservasSinViaje(db, { operacionId: p.operacionId })).find(
    (r) => r.conductorId === p.conductorId,
  );
  if (!colgada)
    throw new ErrorDatos('Ese viaje no tiene comisión colgada de ese conductor.', undefined, 409);
  const devuelto = await devolverReservaViaje(
    db,
    p.operacionId,
    p.conductorId,
    'devuelta_por_soporte',
  );
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      u.id,
      'reservas_colgadas.devolver',
      `viaje:${p.operacionId}`,
      JSON.stringify(colgada),
      JSON.stringify({ devuelto }),
    )
    .run();
  return c.json({ ok: true, devuelto });
});
