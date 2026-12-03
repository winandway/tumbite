import { Hono } from 'hono';
import type { Env } from '../env';
import { leerCuerpo } from '../validar';
import { type Variables, base, exigir } from '../sesion';
import {
  TARIFAS_DE_FABRICA,
  cuadres,
  esquemaTarifas,
  gastosDelRango,
  guardarTarifasGastos,
  leerTarifasGastos,
  periodos,
} from '../gastos';

/**
 * C-GASTOS-ENVIOS (2 dic 2026, Richard vía Gerencia) — todos los países. La sección «Gastos» del
 * superadmin: cuánto se gasta en envíos (hoy, la semana, el mes y el periodo de factura), el detalle
 * por canal, categoría y país, lo que salió gratis y el cuadre contra la factura real. Solo mira y
 * calcula: nunca frena ni limita un envío. Mirar no escribe; guardar las tarifas escribe UNA fila.
 */
export const gastosRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

gastosRutas.get('/admin/gastos', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const tarifas = await leerTarifasGastos(db);
  const p = periodos(tarifas);
  const [hoy, semana, mes, factura, cuadre] = await Promise.all([
    gastosDelRango(db, tarifas, p.hoy),
    gastosDelRango(db, tarifas, p.semana),
    gastosDelRango(db, tarifas, p.mes),
    gastosDelRango(db, tarifas, p.factura),
    cuadres(db, tarifas),
  ]);
  return c.json({ tarifas, periodos: { hoy, semana, mes, factura }, cuadres: cuadre });
});

gastosRutas.put('/admin/gastos/tarifas', async (c) => {
  exigir(c, 'admin');
  const tarifas = await leerCuerpo(c, esquemaTarifas);
  await guardarTarifasGastos(base(c), tarifas);
  return c.json({ tarifas });
});

/** Las de fábrica, para «Volver a las tarifas oficiales» (no escribe nada). */
gastosRutas.get('/admin/gastos/tarifas-oficiales', (c) => {
  exigir(c, 'admin');
  return c.json({ tarifas: TARIFAS_DE_FABRICA });
});
