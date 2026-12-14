import { darleElEstado, estadosPorGerente } from '../gerenteDelEstado';
import { marcarGerenteOficial } from '../equipoAutomatico';
import { Hono } from 'hono';
import { billeteraGerente } from '../billeteraGerente';
import { z } from 'zod';
import type { Env } from '../env';
import {
  aceptarAcuerdo,
  agregarZonaGerente,
  ascenderGerente,
  cambiarZonaGerente,
  guardarPorcentajes,
  guardarPropios,
  liquidacionesDe,
  cargoPorId,
  listarGerentes,
  marcarPagada,
  nombrarGerente,
  quitarGerente,
} from '../gerentesZona';
import { codigoDeEquipoParaComercio, ligarComercio } from '../comerciosEquipo';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-GERENTE-ZONA (30 nov 2026): las rutas del Gerente de Zona. Las del equipo de Divoox van con el
 * permiso de superadmin de las demás de personas; «acuerdo» es del propio gerente en Divoox Driver.
 * La lógica vive en `gerentesZona.ts`.
 */
export const gerentesZona = new Hono<{ Bindings: Env; Variables: Variables }>();

const pct = z
  .number({ error: 'Escribe un número entero de 0 a 50.' })
  .int({ error: 'Escribe un número entero de 0 a 50.' })
  .min(0, { error: 'Escribe un número entero de 0 a 50.' })
  .max(50, { error: 'Escribe un número entero de 0 a 50.' });
const zonaId = z.string().trim().min(2, { error: 'Elige una zona.' }).max(60);

gerentesZona.get('/admin/gerentes-zona', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const lista = await listarGerentes(db);
  // C-BILLETERA-GANANCIAS: en la ficha de cada Gerente activo, su «Total por cobrar» sin cortes de
  // semana (lo liquidado sin pagar, lo cerrado que el reloj todavía no liquidó y lo de esta semana).
  const gerentes = [];
  for (const v of lista.gerentes) {
    const g = await cargoPorId(db, v.id);
    gerentes.push(g ? { ...v, porCobrar: (await billeteraGerente(db, g)).porCobrar } : v);
  }
  // C-GERENTE-DEL-ESTADO: la ficha dice quién es Gerente de todo su estado.
  return c.json({ ...lista, gerentes, estados: await estadosPorGerente(db) });
});

/**
 * C-MIS-COMERCIOS: el equipo de Divoox liga a «Mis comercios» de un Gerente una cuenta de comercio que
 * ya existía (se registró sin el código). Con el código del equipo; queda en la auditoría.
 */
gerentesZona.post('/admin/comercios-equipo', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({
      usuarioId: z.string().trim().min(1, { error: 'Elige el comercio.' }).max(80),
      codigo: z.string().trim().min(4, { error: 'Escribe el código del equipo.' }).max(40),
    }),
  );
  const equipo = await codigoDeEquipoParaComercio(db, d.codigo);
  const quedo = await ligarComercio(db, {
    usuarioId: d.usuarioId,
    equipoId: equipo.equipoId,
    origen: 'equipo',
    por: u.id,
  });
  if (quedo?.equipo_id !== equipo.equipoId)
    throw new ErrorDatos('Ese comercio ya está en el equipo de otro Gerente.', 'usuarioId', 409);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, NULL, ?)',
    )
    .bind(
      u.id,
      'comercio_equipo',
      `usuario:${d.usuarioId}`,
      JSON.stringify({ equipoId: equipo.equipoId, codigo: equipo.codigo }),
    )
    .run();
  return c.json({ ok: true, equipoId: equipo.equipoId });
});

gerentesZona.get('/admin/gerentes-zona/:id/liquidaciones', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const g = await db
    .prepare('SELECT id FROM gerentes_zona WHERE id = ?')
    .bind(c.req.param('id'))
    .first();
  if (!g) throw new ErrorDatos('No encontramos ese Gerente de Zona.', undefined, 404);
  const liquidaciones = await liquidacionesDe(db, c.req.param('id'));
  return c.json({ liquidaciones });
});

gerentesZona.post('/admin/gerentes-zona', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      usuarioId: z.string().trim().min(1, { error: 'Elige a la persona.' }).max(80),
      zonaId,
    }),
  );
  const gerente = await nombrarGerente(c.env, base(c), { ...d, actorId: u.id });
  return c.json({ gerente }, 201);
});

gerentesZona.put('/admin/gerentes-zona/porcentajes', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ saldo: pct, equipo: pct, extraDirector: pct }));
  return c.json({ porcentajes: await guardarPorcentajes(base(c), u.id, d) });
});

// C-PORCENTAJE-POR-GERENTE: los porcentajes del contrato de UN Gerente (null = rige el general).
const pctPropio = z
  .number({ error: 'Escribe un número entero de 0 a 100.' })
  .int({ error: 'Escribe un número entero de 0 a 100.' })
  .min(0, { error: 'Escribe un número entero de 0 a 100.' })
  .max(100, { error: 'Escribe un número entero de 0 a 100.' })
  .nullable();

const centesimas = z
  .number({ error: 'Escribe los puntos con hasta dos decimales.' })
  .int({ error: 'Escribe los puntos con hasta dos decimales.' })
  .min(0, { error: 'Escribe los puntos con hasta dos decimales.' })
  .max(10_000, { error: 'Escribe los puntos con hasta dos decimales.' })
  .nullable();

gerentesZona.put('/admin/gerentes-zona/:id/porcentajes', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      equipo: pctPropio,
      saldo: pctPropio,
      restaurantes: pctPropio,
      // C-REPARTO-ZONA: puntos de cada viaje y comisión del viaje, en centésimas (500 = 5 puntos).
      puntosViaje: centesimas.optional(),
      tasaViaje: centesimas.optional(),
      alcance: z
        .enum(['equipo', 'zona'], { error: 'Elige de quién cobra: su equipo o toda la zona.' })
        .nullable()
        .optional(),
    }),
  );
  const gerente = await guardarPropios(base(c), c.req.param('id'), u.id, d);
  return c.json({ gerente });
});

gerentesZona.post('/admin/gerentes-zona/liquidaciones/:id/pagada', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      referencia: z
        .string()
        .trim()
        .min(2, { error: 'Escribe la referencia del pago.' })
        .max(120, { error: 'La referencia es muy larga.' }),
    }),
  );
  const liquidacion = await marcarPagada(base(c), c.req.param('id'), d.referencia, u.id);
  return c.json({ liquidacion });
});

// C-GERENTE-OFICIAL: el Gerente oficial de una ciudad con varios Gerentes (lo nuevo sin código va a él).
gerentesZona.post('/admin/gerentes-zona/:id/oficial', async (c) => {
  const u = exigir(c, 'admin');
  return c.json(await marcarGerenteOficial(c.env, base(c), c.req.param('id'), u.id));
});

gerentesZona.post('/admin/gerentes-zona/:id/ascender', async (c) => {
  const u = exigir(c, 'admin');
  return c.json({ gerente: await ascenderGerente(base(c), c.req.param('id'), u.id) });
});

gerentesZona.post('/admin/gerentes-zona/:id/zona', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ zonaId }));
  return c.json({
    gerente: await cambiarZonaGerente(base(c), c.req.param('id'), d.zonaId, u.id),
  });
});

// C-GERENTE-DEL-ESTADO: Gerente de todo su estado (las ciudades libres de hoy y las que se abran).
gerentesZona.post('/admin/gerentes-zona/:id/estado', async (c) => {
  const u = exigir(c, 'admin');
  return c.json(await darleElEstado(base(c), c.req.param('id'), u.id));
});

// C-GERENTE-DOS-ZONAS: agregarle otra zona a un Gerente (cargo, equipo y código propios en ella).
gerentesZona.post('/admin/gerentes-zona/:id/zonas', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ zonaId }));
  return c.json(
    { gerente: await agregarZonaGerente(base(c), c.req.param('id'), d.zonaId, u.id) },
    201,
  );
});

gerentesZona.post('/admin/gerentes-zona/:id/quitar', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      motivo: z
        .string()
        .trim()
        .min(3, { error: 'Escribe el motivo.' })
        .max(500, { error: 'El motivo es muy largo.' }),
    }),
  );
  return c.json({
    gerente: await quitarGerente(base(c), c.req.param('id'), d.motivo, u.id),
  });
});

/** El propio Gerente de Zona acepta su acuerdo desde «Mi equipo» de Divoox Driver. */
gerentesZona.post('/repartidor/mi-equipo/acuerdo', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(c, z.object({ version: z.string().trim().min(1).max(40) }));
  return c.json(await aceptarAcuerdo(base(c), u.id, d.version));
});
