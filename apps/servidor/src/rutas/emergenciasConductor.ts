/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026, orden de Gerencia) — todos los países. Ver, escribir y
 * cerrar la emergencia de un conductor. Los mismos permisos que la de un pasajero: en el superadmin,
 * `viajes.ver` para mirar y `viajes.emergencias` para atender, con el alcance de ciudad de cada persona
 * (`rutasAdmin.ts`); en el panel del Gerente, `panico.zona` y solo su ciudad.
 */
import { Hono } from 'hono';
import { accesoDe, alcanceObjetoSql, tienePermiso } from '../accesoInterno';
import { correosEquipo } from '../avisosEquipo';
import { enviarCorreo } from '../correo';
import { asegurarCuentaSistemaGerente } from '../cuentaSistemaGerente';
import {
  casoConductor,
  casoConductorDeZona,
  casosConductorAbiertos,
  casosConductorCerrados,
  cerrarCasoConductor,
  chatConductor,
  escribirConductor,
} from '../emergenciaConductor';
import { tomarCaso } from '../emergenciaEnCurso';
import type { Env } from '../env';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import { puertaPanicoGerente } from './panicoGerente';
import { cuerpoCierrePanico, cuerpoMensajePanico } from './viajesPasajero';

export const emergenciasConductor = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Las que siguen sin cerrar (o, con `?cerradas=1`, las últimas cerradas). Mirar no escribe. */
emergenciasConductor.get('/admin/seguridad/emergencias', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const alcance = alcanceObjetoSql(accesoDe(c), 'repartidor', 'i.repartidor_id');
  if (c.req.query('cerradas') === '1')
    return c.json({ cerradas: await casosConductorCerrados(db, alcance) });
  const casos = await casosConductorAbiertos(db, alcance);
  // C-PERMISOS-FINOS: el punto y el conductor en vivo, solo con su permiso (igual que la del viaje).
  return c.json({
    emergencias: tienePermiso(c, 'viajes.ubicacion_en_vivo')
      ? casos
      : casos.map((e) => ({
          ...e,
          lat: null,
          lng: null,
          // La hora de ese punto (C-EMERGENCIA-UBICACION-CON-HORA) se va con él.
          ubicacion_en: null,
          conductor_lat: null,
          conductor_lng: null,
        })),
  });
});

const RUTA = '/admin/seguridad/conductores/:id/emergencias/:caso';

emergenciasConductor.post(`${RUTA}/atender`, async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, cuerpoCierrePanico);
  const caso = await casoConductor(db, c.req.param('caso'), c.req.param('id'));
  await cerrarCasoConductor(db, caso, admin.id, d.cierre ?? 'otro', d.nota);
  return c.json({ ok: true });
});

/** «Tomar el caso»: calla la sirena para todos y dice quién lo tiene; no lo cierra. */
emergenciasConductor.post(`${RUTA}/tomar`, async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const caso = await casoConductor(db, c.req.param('caso'), c.req.param('id'));
  await tomarCaso(db, 'incidentes_repartidor', caso.id, admin.id);
  return c.json({ ok: true });
});

emergenciasConductor.get(`${RUTA}/chat`, async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  return c.json(
    await chatConductor(db, await casoConductor(db, c.req.param('caso'), c.req.param('id'))),
  );
});

emergenciasConductor.post(`${RUTA}/chat`, async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, cuerpoMensajePanico);
  const caso = await casoConductor(db, c.req.param('caso'), c.req.param('id'));
  return c.json(await escribirConductor(c.env, db, caso, d.texto, admin.id, 'panico'));
});

// ───────────────────────── El Gerente de Zona y su equipo (permiso `panico.zona`) ─────────────────────────

emergenciasConductor.get('/agent/panic/drivers/:id/chat', async (c) => {
  const { a, db } = await puertaPanicoGerente(c);
  return c.json(
    await chatConductor(db, await casoConductorDeZona(db, c.req.param('id'), a.zona_id)),
  );
});

emergenciasConductor.post(
  '/agent/panic/drivers/:id/chat',
  limiteIntentos(30, 60_000),
  async (c) => {
    const { a, db } = await puertaPanicoGerente(c);
    const caso = await casoConductorDeZona(db, c.req.param('id'), a.zona_id);
    const d = await leerCuerpo(c, cuerpoMensajePanico);
    const firma = a.operador ? `gerencia:operaciones:${a.operador.id}` : `gerencia:gerente:${a.id}`;
    return c.json(await escribirConductor(c.env, db, caso, d.texto, null, firma));
  },
);

emergenciasConductor.post(
  '/agent/panic/drivers/:id/take',
  limiteIntentos(30, 60_000),
  async (c) => {
    const { a, db } = await puertaPanicoGerente(c);
    const caso = await casoConductorDeZona(db, c.req.param('id'), a.zona_id);
    await tomarCaso(
      db,
      'incidentes_repartidor',
      caso.id,
      await asegurarCuentaSistemaGerente(db, a),
    );
    return c.json({ ok: true });
  },
);

emergenciasConductor.post(
  '/agent/panic/drivers/:id/close',
  limiteIntentos(30, 60_000),
  async (c) => {
    const { a, db } = await puertaPanicoGerente(c);
    const caso = await casoConductorDeZona(db, c.req.param('id'), a.zona_id);
    const d = await leerCuerpo(c, cuerpoCierrePanico);
    const actor = await asegurarCuentaSistemaGerente(db, a);
    await cerrarCasoConductor(db, caso, actor, d.cierre ?? 'otro', d.nota);
    // «Problema» sube a Divoox por correo: el SMS de pánico se guarda para las emergencias.
    if (d.cierre === 'problema')
      for (const para of await correosEquipo(c.env, 'sistema'))
        await enviarCorreo(c.env, {
          de: 'avisos',
          para,
          asunto: `Emergencia de un conductor cerrada como «problema»: ${caso.nombre} (${caso.codigo ?? ''})`,
          texto: `${a.nombre} (${caso.zona ?? 'su ciudad'}) cerró la emergencia de ${caso.nombre} (${caso.codigo ?? 'sin código'}) como «problema con el conductor o el pasajero».\n\nNota: ${d.nota ?? 'sin nota'}\n\nRevisa la ficha del conductor.`,
        }).catch((e: unknown) => console.error('emergencia de conductor: aviso del Gerente', e));
    return c.json({ ok: true });
  },
);
