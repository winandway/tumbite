/**
 * C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia: «si yo no sé, menos van a saber los gerentes
 * de zona») — todos los países. La pestaña «Pánico» del Gerente de Zona (y de su equipo, si se la
 * pasa): la MISMA tarjeta de caso del superadmin, solo con los pánicos de los viajes de SU ciudad.
 * Todo detrás del permiso `panico.zona`, que nace apagado.
 */
import { Hono } from 'hono';
import { z } from 'zod';
import { PERMISO_PANICO_ZONA } from '@tumbite/compartido';
import { smsEquipo } from '../avisosEquipo';
import { asegurarCuentaSistemaGerente } from '../cuentaSistemaGerente';
import { tomarCaso } from '../emergenciaEnCurso';
import type { Env } from '../env';
import { casosConductorDeZona } from '../emergenciaConductor';
import { casoDeZona, casosDeZona, cerrarPanico, chatPanico, escribirPanico } from '../panicoCaso';
import { alertaDe, contarPanicosZona, equipoAlertasZona, ponerAlerta } from '../panicoAlertasZona';
import { exigirPermisoGerente, tienePermisoGerente } from '../permisosGerente';
import { limiteIntentos } from '../seguridad';
import { type Variables, base } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { exigirAgente } from './agentes';
import { cuerpoCierrePanico, cuerpoMensajePanico } from './viajesPasajero';

export const panicoGerente = new Hono<{ Bindings: Env; Variables: Variables }>();

/** La puerta de la pestaña «Pánico» (también la usa la emergencia de un conductor). */
export async function puertaPanicoGerente(c: Parameters<typeof exigirAgente>[0]) {
  const a = await exigirAgente(c);
  const db = base(c);
  await exigirPermisoGerente(db, a, PERMISO_PANICO_ZONA);
  return { a, db };
}

/** Los pánicos abiertos de su ciudad (una lectura al abrir la pestaña; no sondea la base). */
panicoGerente.get('/agent/panic', async (c) => {
  const { a, db } = await puertaPanicoGerente(c);
  // C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: las de los conductores de su ciudad, en la misma pestaña.
  const [casos, conductores] = await Promise.all([
    casosDeZona(db, a.zona_id),
    casosConductorDeZona(db, a.zona_id),
  ]);
  return c.json({ casos, conductores });
});

panicoGerente.get('/agent/panic/:id/chat', async (c) => {
  const { a, db } = await puertaPanicoGerente(c);
  await casoDeZona(db, c.req.param('id'), a.zona_id);
  return c.json(await chatPanico(db, c.req.param('id')));
});

panicoGerente.post('/agent/panic/:id/chat', limiteIntentos(30, 60_000), async (c) => {
  const { a, db } = await puertaPanicoGerente(c);
  await casoDeZona(db, c.req.param('id'), a.zona_id);
  const d = await leerCuerpo(c, cuerpoMensajePanico);
  // Firma como el equipo de Divoox (la persona nunca ve el número ni el nombre del Gerente).
  const firma = a.operador ? `gerencia:operaciones:${a.operador.id}` : `gerencia:gerente:${a.id}`;
  return c.json(await escribirPanico(c.env, db, c.req.param('id'), d.texto, null, firma));
});

/** C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: «Tomar el caso» calla la sirena para todos; no lo cierra. */
panicoGerente.post('/agent/panic/:id/take', limiteIntentos(30, 60_000), async (c) => {
  const { a, db } = await puertaPanicoGerente(c);
  const caso = await casoDeZona(db, c.req.param('id'), a.zona_id);
  await tomarCaso(db, 'emergencias_viaje', caso.id, await asegurarCuentaSistemaGerente(db, a));
  return c.json({ ok: true });
});

panicoGerente.post('/agent/panic/:id/close', limiteIntentos(30, 60_000), async (c) => {
  const { a, db } = await puertaPanicoGerente(c);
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

/**
 * C-PANICO-ALERTAS-ZONA: el interruptor «Recibir alertas de pánico de mi zona» de cada persona y el
 * aviso de su panel. Una lectura al entrar; escribe solo cuando la persona mueve el interruptor.
 */
const sujetoDe = (a: Awaited<ReturnType<typeof exigirAgente>>) =>
  a.operador
    ? { tipo: 'operaciones' as const, id: a.operador.id }
    : { tipo: 'gerente' as const, id: a.id };

panicoGerente.get('/agent/panic/alerts', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const [permiso, mia, equipo, abiertos] = await Promise.all([
    tienePermisoGerente(db, a, PERMISO_PANICO_ZONA),
    alertaDe(db, sujetoDe(a)),
    equipoAlertasZona(db, a.zona_id),
    contarPanicosZona(db, a.zona_id),
  ]);
  return c.json({
    tienePermiso: permiso.activo,
    activo: Number(mia?.activo ?? 0) === 1,
    correo: mia?.correo ?? (a.operador ? null : a.correo),
    celular: Boolean(a.operador ? a.operador.telefono : a.telefono),
    /** ¿Alguien de la ciudad recibe hoy las alertas? (si no, el Gerente de Zona lo ve en su panel). */
    zonaCubierta: equipo.some((x) => x.activo),
    // Solo el Gerente de Zona ve a su equipo (elige a quién le pasa el permiso en «Equipo»).
    equipo: a.operador ? [] : equipo.map(({ tipo, nombre, activo }) => ({ tipo, nombre, activo })),
    // La campana del panel: pánicos abiertos de su ciudad (solo con el permiso).
    panicos: permiso.activo ? abiertos : null,
  });
});

const cuerpoAlerta = z.object({
  activo: z.boolean(),
  /** Al encenderla, la persona confirma que acepta recibirlas en su celular y su correo. */
  confirmo: z.literal(true).optional(),
  correo: z.email().max(200).nullable().optional(),
});

panicoGerente.put('/agent/panic/alerts', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const d = await leerCuerpo(c, cuerpoAlerta);
  if (d.activo) {
    await exigirPermisoGerente(db, a, PERMISO_PANICO_ZONA);
    if (d.confirmo !== true)
      throw new ErrorDatos(
        'Confirma que aceptas recibir las alertas en tu celular y tu correo.',
        undefined,
        400,
      );
  }
  const correo = d.correo === undefined ? (a.operador ? null : a.correo) : d.correo;
  await ponerAlerta(db, sujetoDe(a), d.activo, correo);
  return c.json({ ok: true, activo: d.activo });
});
