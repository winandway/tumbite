import { alcanceEsTotal } from '@tumbite/compartido';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { accesoDe, filtroAlcance } from '../accesoInterno';
import { CLAVE_INTERRUPTOR } from '../auditor/avance';
import { asuntosDe, resumenAuditor } from '../auditor/lecturas';
import { aSql, esEstado, ms } from '../auditor/reglas';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. La pestaña «Auditor» de «Camila · Soporte»: lo
 * que midió el auditor y su interruptor. Mirar no escribe. Quien trabaja una ciudad ve solo los
 * asuntos de personas de su ciudad, en el número y en la lista. Con varias bases, la entrada le pregunta a
 * cada una y junta: los números se suman y la lista se une.
 */
type Ctx = Context<{ Bindings: Env; Variables: Variables }>;
export const auditorRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

const alcance = (c: Ctx) =>
  filtroAlcance(accesoDe(c), {
    zona: 'p.zona_id',
    servicioEn: (lista) =>
      `EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = p.usuario_id AND h.servicio_id IN ${lista})`,
  });

auditorRutas.get('/admin/camila/auditor', async (c) => {
  exigir(c, 'admin');
  return c.json(await resumenAuditor(base(c), alcance(c)));
});

const HORA_BASE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
auditorRutas.get('/admin/camila/auditor/asuntos', async (c) => {
  exigir(c, 'admin');
  const estado = c.req.query('estado') ?? '';
  if (!esEstado(estado)) throw new ErrorDatos('Ese estado no existe.', 'estado');
  // La semana es la misma del número que se tocó: por eso su hora viaja en la dirección.
  const hasta = c.req.query('hasta') ?? '';
  return c.json(
    await asuntosDe(base(c), alcance(c), {
      hasta: HORA_BASE.test(hasta) && ms(hasta) !== null ? hasta : aSql(Date.now()),
      estado,
      sigue: c.req.query('sigue') ?? null,
    }),
  );
});

/** Se guarda en la central y la réplica lo lleva a cada estado (CONFIG_GLOBAL). */
auditorRutas.put('/admin/camila/auditor/interruptor', async (c) => {
  exigir(c, 'admin');
  const a = accesoDe(c);
  if (a && !alcanceEsTotal(a.alcance))
    throw new ErrorDatos(
      'Esto es de toda la empresa: lo cambia alguien con alcance total.',
      'permiso',
      403,
    );
  const { encendido } = await leerCuerpo(c, z.object({ encendido: z.boolean() }));
  await base(c)
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?1, ?2)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_INTERRUPTOR, encendido ? 'encendido' : 'apagado')
    .run();
  return c.json({ ok: true });
});
