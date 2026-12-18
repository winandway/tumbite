import { Hono } from 'hono';
import type { Env } from '../env';
import { leerCuerpo } from '../validar';
import { type Variables, base, exigir } from '../sesion';
import {
  type BaseGasto,
  TARIFAS_DE_FABRICA,
  cuadres,
  esquemaTarifas,
  gastosDelRango,
  guardarTarifasGastos,
  leerTarifasGastos,
  periodos,
} from '../gastos';
import { whatsappSegunMeta } from '../gastosMeta';
import { TERRITORIOS_VE } from '../territorios';

/**
 * C-GASTOS-ENVIOS (2 dic 2026, Richard vía Gerencia) — todos los países. La sección «Gastos» del
 * superadmin: cuánto se gasta en envíos (hoy, la semana, el mes y el periodo de factura), el detalle
 * por canal, categoría y país, lo que salió gratis y el cuadre contra la factura real. Solo mira y
 * calcula: nunca frena ni limita un envío. Mirar no escribe; guardar las tarifas escribe UNA fila.
 */
export const gastosRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

/**
 * C-GASTOS-TODOS-LOS-ESTADOS: la central y cada estado encendido (la entrada manda esta lectura a la
 * central sin juntarla: aquí se suma una sola vez).
 */
async function basesDeGastos(env: Env, db: D1Database): Promise<BaseGasto[]> {
  if (env.CELDA) return [{ celda: null, db }];
  const { baseDeCelda, listaEncendidas } = await import('../celdas');
  return [
    { celda: null, db },
    ...listaEncendidas(env).map((celda) => ({ celda, db: baseDeCelda(env, celda) })),
  ];
}

const nombreDelEstado = (celda: string) =>
  TERRITORIOS_VE.find((x) => x.celda === celda)?.nombre ?? celda;

gastosRutas.get('/admin/gastos', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const bases = await basesDeGastos(c.env, db);
  const tarifas = await leerTarifasGastos(db);
  const p = periodos(tarifas);
  // C-GASTOS-META-OFICIAL: cada periodo con lo que anotó Divoox y, al lado, lo que dice Meta.
  const conMeta = async (r: (typeof p)['hoy']) => {
    const [divoox, segunMeta] = await Promise.all([
      gastosDelRango(bases, tarifas, r),
      whatsappSegunMeta(c.env, r.desdeMeta, r.finMeta),
    ]);
    return { ...divoox, segunMeta };
  };
  const [hoy, semana, mes, factura, cuadre] = await Promise.all([
    conMeta(p.hoy),
    conMeta(p.semana),
    conMeta(p.mes),
    conMeta(p.factura),
    cuadres(bases, tarifas, c.env),
  ]);
  // Un total sin un estado nunca se muestra como el real: la pantalla dice cuál falta.
  const faltan = [
    ...new Set(
      [hoy, semana, mes, factura, ...cuadre].flatMap((x) =>
        'faltan' in x ? (x.faltan ?? []) : [],
      ),
    ),
  ].sort();
  return c.json({
    tarifas,
    periodos: { hoy, semana, mes, factura },
    cuadres: cuadre,
    estados: bases.filter((x) => x.celda).map((x) => nombreDelEstado(String(x.celda))),
    faltan: faltan.map(nombreDelEstado),
  });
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
