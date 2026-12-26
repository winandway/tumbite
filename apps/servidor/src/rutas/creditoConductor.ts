import { Hono } from 'hono';
import { z } from 'zod';
import {
  deudores,
  estadoCredito,
  guardarLimiteCiudad,
  limitesPorCiudad,
  monedaDeConductor,
  pagarDeudaConGanancias,
} from '../creditoConductor';
import type { Env } from '../env';
import { limiteIntentos } from '../seguridad';
import { creditoApagado, devolucionCredito } from '../senalesCredito';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { exigirAgente, gerenteActivo } from './agentes';

/**
 * C-CREDITO-CONDUCTOR (8 dic 2026): las rutas del crédito de Divoox para la comisión.
 * - `/repartidor/credito*`: el conductor ve lo que debe y lo paga con sus ganancias.
 * - `/admin/credito-conductores*`: el equipo ve quién debe y fija el límite de cada ciudad.
 * - `/agent/owed`: el Gerente de Zona ve quién debe en su zona y a quién se le apagó el crédito.
 */
export const creditoConductor = new Hono<{ Bindings: Env; Variables: Variables }>();

creditoConductor.get('/repartidor/credito', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const z = await monedaDeConductor(db, u.id);
  if (!z)
    return c.json({ limite: 0, debe: 0, disponible: 0, ganancias: 0, moneda: 'USD', flota: null });
  // C-FLOTA-REGIMEN: si es de una flota, su estado de cuenta de la semana y el día de pago.
  const { estadoCuentaConductor } = await import('../flotaRegimen');
  const [credito, flota] = await Promise.all([
    estadoCredito(db, u.id, z.pais, z.moneda),
    estadoCuentaConductor(db, u.id),
  ]);
  return c.json({ ...credito, moneda: z.moneda, flota });
});

/** «Pagar con mis ganancias»: lo que debe sale de sus ganancias (nunca de más). */
creditoConductor.post('/repartidor/credito/pagar', limiteIntentos(20, 60_000), async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const z = await monedaDeConductor(db, u.id);
  const antes = z ? await estadoCredito(db, u.id, z.pais, z.moneda) : null;
  if (!z || !antes || antes.debe <= 0)
    throw new ErrorDatos('No tienes deuda con Divoox.', undefined, 409);
  if (antes.ganancias <= 0)
    throw new ErrorDatos('No tienes ganancias para pagar tu deuda.', undefined, 409);
  const pagado = await pagarDeudaConGanancias(db, u.id, z.pais, z.moneda);
  return c.json({
    pagado,
    moneda: z.moneda,
    credito: await estadoCredito(db, u.id, z.pais, z.moneda),
  });
});

creditoConductor.get('/admin/credito-conductores', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  // C-CREDITO-SOLO-GRAVES: quién tiene el crédito apagado y por qué, y lo que dejó anotado la
  // devolución del 26 dic 2026 (cuántos lo recuperaron y cuántos siguen apagados).
  const [ciudades, deben, apagados, nota] = await Promise.all([
    limitesPorCiudad(db),
    deudores(db),
    creditoApagado(db),
    devolucionCredito(db),
  ]);
  return c.json({
    ciudades,
    deudores: deben,
    apagados,
    devolucion: nota
      ? { fecha: nota.fecha, devueltos: nota.devueltos.length, siguen: nota.siguen.length }
      : null,
  });
});

creditoConductor.put('/admin/credito-conductores/:zona', async (c) => {
  const u = exigir(c, 'admin');
  const { limite } = await leerCuerpo(
    c,
    z.object({ limite: z.number().int().min(0).max(100_000) }),
  );
  const db = base(c);
  const zona = await db
    .prepare('SELECT id FROM zonas WHERE id = ?')
    .bind(c.req.param('zona'))
    .first<{ id: string }>();
  if (!zona) throw new ErrorDatos('Esa ciudad no existe.', undefined, 404);
  await guardarLimiteCiudad(db, { zonaId: zona.id, limite, autorId: u.id });
  return c.json({ ok: true, limite });
});

/** El Gerente de Zona: quién debe en su zona y cuánto. */
creditoConductor.get('/agent/owed', async (c) => {
  const a = await exigirAgente(c);
  if (a.operador || !a.zona_id || !(await gerenteActivo(base(c), a)))
    return c.json({ deudores: [], apagados: [] });
  const [filas, apagados] = await Promise.all([
    deudores(base(c), a.zona_id),
    creditoApagado(base(c), a.zona_id),
  ]);
  return c.json({
    // C-CREDITO-SOLO-GRAVES: el Gerente ve a quién de SU zona se le apagó el crédito y por qué.
    apagados: apagados.map(({ conductorId, nombre, motivos, senales, hasta, avisos }) => ({
      conductorId,
      nombre,
      motivos,
      senales,
      hasta,
      avisos,
    })),
    deudores: filas.map(({ conductorId, nombre, moneda, debe }) => ({
      conductorId,
      nombre,
      moneda,
      debe,
    })),
  });
});
