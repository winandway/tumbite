/**
 * C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia: «si yo no sé, menos van a saber los gerentes
 * de zona») — todos los países. La pestaña «Pánico» del Gerente de Zona (y de su equipo, si se la
 * pasa): la MISMA tarjeta de caso del superadmin, solo con los pánicos de los viajes de SU ciudad.
 * Todo detrás del permiso `panico.zona`, que nace apagado.
 */
import { Hono } from 'hono';
import { PERMISO_PANICO_ZONA } from '@tumbite/compartido';
import { smsEquipo } from '../avisosEquipo';
import { asegurarCuentaSistemaGerente } from '../cuentaSistemaGerente';
import type { Env } from '../env';
import { casoDeZona, casosDeZona, cerrarPanico, chatPanico, escribirPanico } from '../panicoCaso';
import { exigirPermisoGerente } from '../permisosGerente';
import { limiteIntentos } from '../seguridad';
import { type Variables, base } from '../sesion';
import { leerCuerpo } from '../validar';
import { exigirAgente } from './agentes';
import { cuerpoCierrePanico, cuerpoMensajePanico } from './viajesPasajero';

export const panicoGerente = new Hono<{ Bindings: Env; Variables: Variables }>();

async function puerta(c: Parameters<typeof exigirAgente>[0]) {
  const a = await exigirAgente(c);
  const db = base(c);
  await exigirPermisoGerente(db, a, PERMISO_PANICO_ZONA);
  return { a, db };
}

/** Los pánicos abiertos de su ciudad (una lectura al abrir la pestaña; no sondea la base). */
panicoGerente.get('/agent/panic', async (c) => {
  const { a, db } = await puerta(c);
  return c.json({ casos: await casosDeZona(db, a.zona_id) });
});

panicoGerente.get('/agent/panic/:id/chat', async (c) => {
  const { a, db } = await puerta(c);
  await casoDeZona(db, c.req.param('id'), a.zona_id);
  return c.json(await chatPanico(db, c.req.param('id')));
});

panicoGerente.post('/agent/panic/:id/chat', limiteIntentos(30, 60_000), async (c) => {
  const { a, db } = await puerta(c);
  await casoDeZona(db, c.req.param('id'), a.zona_id);
  const d = await leerCuerpo(c, cuerpoMensajePanico);
  // Firma como el equipo de Divoox (la persona nunca ve el número ni el nombre del Gerente).
  const firma = a.operador ? `gerencia:operaciones:${a.operador.id}` : `gerencia:gerente:${a.id}`;
  return c.json(await escribirPanico(c.env, db, c.req.param('id'), d.texto, null, firma));
});

panicoGerente.post('/agent/panic/:id/close', limiteIntentos(30, 60_000), async (c) => {
  const { a, db } = await puerta(c);
  const caso = await casoDeZona(db, c.req.param('id'), a.zona_id);
  const d = await leerCuerpo(c, cuerpoCierrePanico);
  // Cada cierre queda a su nombre: su cuenta de sistema (la misma de las verificaciones).
  const actor = await asegurarCuentaSistemaGerente(db, a);
  await cerrarPanico(db, caso.id, actor, d.cierre ?? 'otro', d.nota);
  // «Problema con el conductor o el pasajero»: el reporte sube a Divoox (que puede suspender).
  if (d.cierre === 'problema')
    await smsEquipo(
      c.env,
      'sistema',
      `Divoox: ${a.nombre} (${caso.zona ?? 'su ciudad'}) cerró un pánico como «problema con el conductor o el pasajero». Viaje ${caso.operacion_id}. Revisa la ficha del viaje.`,
    ).catch((e: unknown) => console.error('pánico: aviso del reporte del Gerente', e));
  return c.json({ ok: true });
});
