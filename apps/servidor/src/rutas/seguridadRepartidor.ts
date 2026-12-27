import { Hono } from 'hono';
import { z } from 'zod';
import { numeroEmergencia } from '@tumbite/compartido';
import {
  avisarResponsableZona,
  panicoCorto,
  smsDePanicoPermitido,
  marcarPanicoVisto,
  panicosSinAtender,
  zonasConResponsableHeredado,
} from '../panicoZona';
import type { Env } from '../env';
import { nuevoId, nuevoToken, sha256 } from '../cripto';
import { type Ctx, type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { correosEquipo, smsEquipo } from '../avisosEquipo';
import { escalarPendientes } from '../panicoCaso';
import { enviarCorreo } from '../correo';
import {
  correoPanicoEquipo,
  leerEmergencia,
  ubicacionNuevaDePanico,
} from '../panicoUbicacionNueva';
import {
  aunqueSeCorte,
  correrSinMarca,
  enSegundoPlano,
  sacarAvisos,
  sinFrenar,
} from '../panicoSalida';
import {
  anotarHora,
  camposUbicacion,
  elegirLugar,
  horaDeLectura,
  textoLugar,
  textoOtra,
  ubicacionGuardada,
} from '../ubicacionPanico';

/**
 * C-SEGURIDAD-REPARTIDOR (29 oct 2026), como el centro de seguridad de Dasher y Uber Driver:
 * botón de emergencia (avisa al equipo con el aviso de sistema, que nunca se apaga, y da el número
 * de emergencias del país), reportar un incidente y compartir el recorrido con un contacto por un
 * enlace secreto que dura 12 horas.
 */
export const seguridadRepartidor = new Hono<{ Bindings: Env; Variables: Variables }>();

async function datosRepartidor(db: D1Database, id: string) {
  return db
    .prepare(
      `SELECT u.nombre, u.telefono, d.codigo, d.zona_id, z.pais FROM usuarios u LEFT JOIN repartidores d ON d.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = d.zona_id WHERE u.id = ?`,
    )
    .bind(id)
    .first<{
      nombre: string;
      telefono: string | null;
      codigo: string | null;
      zona_id: string | null;
      pais: string | null;
    }>();
}

seguridadRepartidor.post('/repartidor/emergencia', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json(await aunqueSeCorte(c, emergenciaDeRepartidor(c, u.id)), 201);
});

async function emergenciaDeRepartidor(
  c: Ctx,
  id: string,
): Promise<{ numero: string; panicoId?: string }> {
  const d = await leerEmergencia(c);
  const db = base(c);
  // C-EMERGENCIA-SIN-FRENO: sin su ficha o sin poder guardar el caso, los avisos salen igual.
  const [r, guardada] = await Promise.all([
    sinFrenar('la ficha del repartidor', () => datosRepartidor(db, id)),
    ubicacionGuardada(db, id),
  ]);
  const panicoId = nuevoId();
  // C-EMERGENCIA-UBICACION-CON-HORA: la de mejor hora entre la del teléfono y la que ya teníamos.
  const lugar = elegirLugar(d, guardada, 'repartidor');
  const guardado = await sinFrenar('NO SE GUARDÓ la del repartidor; los avisos salen igual', () =>
    db
      .prepare(
        "INSERT INTO incidentes_repartidor (id, repartidor_id, tipo, pedido_id, lat, lng) VALUES (?, ?, 'emergencia', ?, ?, ?)",
      )
      .bind(panicoId, id, d.pedidoId ?? null, lugar.lat, lugar.lng)
      .run(),
  );
  const caso = guardado ? { panicoId } : {};
  const panico = {
    usuarioId: id,
    zonaId: r?.zona_id,
    rol: 'repartidor' as const,
    nombre: r?.nombre ?? '',
    telefono: r?.telefono,
    lugar,
    referencia: d.pedidoId ? `Pedido ${d.pedidoId}` : '',
    ...caso,
    // El SMS al equipo sale abajo: si la zona no tiene responsable, no se repite.
    smsEquipoHecho: true,
  };
  const quien = `${r?.nombre || 'sin nombre'} (${r?.codigo || 'sin código'}`;
  const donde = [textoLugar(lugar), textoOtra(lugar)].filter(Boolean).join(' ');
  const avisos = sacarAvisos(
    [
      // C-PANICO-SMS-POR-PERSONA: quien toca el botón una y otra vez no gasta los SMS de todos.
      correrSinMarca('equipo_sms', async () =>
        (await smsDePanicoPermitido(db, id))
          ? smsEquipo(
              c.env,
              'sistema',
              `Divoox EMERGENCIA: ${quien}, tel. ${r?.telefono ?? 'sin teléfono'}) tocó el botón de emergencia. ${textoLugar(lugar)}`,
              undefined,
              panicoCorto(panico, 'un reparto'),
            )
          : 0,
      ),
      // C-PANICO-ZONA: SMS (y aviso al celular) a la persona responsable de la zona del repartidor.
      avisarResponsableZona(c.env, db, panico),
    ],
    () =>
      correrSinMarca('correo', () =>
        correoPanicoEquipo(c.env, {
          asunto: `EMERGENCIA de un repartidor: ${quien})`,
          texto: `El repartidor ${quien}, teléfono ${r?.telefono ?? 'sin teléfono'}) tocó el botón de emergencia.\n\nDónde: ${donde}\nPedido: ${d.pedidoId ?? 'ninguno'}${guardado ? '' : '\nEl caso no se pudo guardar.'}\n\nLlámalo ya.`,
        }),
      ),
  );
  await enSegundoPlano(c, avisos);
  if (guardado) await anotarHora(db, 'incidentes_repartidor', panicoId, horaDeLectura(lugar.edadS));
  return { numero: numeroEmergencia(r?.pais), ...caso };
}

/** C-EMERGENCIA-UBICACION-CON-HORA: la lectura fresca que llega después, para la MISMA alerta. */
seguridadRepartidor.post('/repartidor/emergencia/:panico/ubicacion', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerEmergencia(c);
  return c.json(
    await ubicacionNuevaDePanico(c, {
      tipo: 'repartidor',
      id: c.req.param('panico'),
      actorId: u.id,
      lugar: elegirLugar(d, null, 'repartidor'),
    }),
  );
});

seguridadRepartidor.post('/repartidor/incidentes', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(
    c,
    z.object({
      ...camposUbicacion,
      motivo: z.enum(['accidente', 'acoso', 'robo', 'animal', 'otro']),
      detalle: z.string().trim().min(3, { error: 'Cuéntanos qué pasó.' }).max(1000),
      pedidoId: z.string().max(80).optional(),
    }),
  );
  const db = base(c);
  const r = await datosRepartidor(db, u.id);
  const lugar = elegirLugar(d, await ubicacionGuardada(db, u.id), 'repartidor');
  const id = nuevoId();
  await db
    .prepare(
      "INSERT INTO incidentes_repartidor (id, repartidor_id, tipo, motivo, detalle, pedido_id, lat, lng) VALUES (?, ?, 'incidente', ?, ?, ?, ?, ?)",
    )
    .bind(id, u.id, d.motivo, d.detalle, d.pedidoId ?? null, lugar.lat, lugar.lng)
    .run();
  await anotarHora(db, 'incidentes_repartidor', id, horaDeLectura(lugar.edadS));
  for (const para of await correosEquipo(c.env, 'pedidos'))
    await enviarCorreo(c.env, {
      de: 'avisos',
      para,
      asunto: `Incidente de un repartidor (${d.motivo}): ${r?.nombre ?? ''}`,
      texto: `${r?.nombre ?? ''} (${r?.codigo ?? ''}, ${r?.telefono ?? 'sin teléfono'}) reportó un incidente: ${d.motivo}.\n\n${d.detalle}\n\nPedido: ${d.pedidoId ?? 'ninguno'}`,
    }).catch((e: unknown) => console.error('seguridad: correo de incidente', e));
  return c.json({ ok: true }, 201);
});

seguridadRepartidor.post('/repartidor/compartir-recorrido', async (c) => {
  const u = exigir(c, 'repartidor');
  const codigo = nuevoToken();
  await base(c)
    .prepare(
      "INSERT INTO recorridos_compartidos (huella, repartidor_id, expira_en) VALUES (?, ?, datetime('now', '+12 hours'))",
    )
    .bind(await sha256(codigo), u.id)
    .run();
  const sitio = (c.env.SITIO_URL ?? new URL(c.req.url).origin).replace(/\/$/, '');
  return c.json({ url: `${sitio}/driver-trip/${codigo}` }, 201);
});

seguridadRepartidor.get('/publico/recorrido/:codigo', async (c) => {
  const codigo = c.req.param('codigo');
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(codigo))
    throw new ErrorDatos('Este enlace no existe.', undefined, 404);
  const f = await base(c)
    .prepare(
      `SELECT u.nombre, d.lat, d.lng, d.ubicacion_en, d.conectado, s.expira_en > datetime('now') AS vigente
         FROM recorridos_compartidos s JOIN usuarios u ON u.id = s.repartidor_id
         LEFT JOIN repartidores d ON d.usuario_id = s.repartidor_id WHERE s.huella = ?`,
    )
    .bind(await sha256(codigo))
    .first<Record<string, unknown>>();
  if (!f) throw new ErrorDatos('Este enlace no existe.', undefined, 404);
  c.header('x-robots-tag', 'noindex, nofollow');
  if (!Number(f.vigente)) return c.json({ recorrido: { terminado: true } });
  return c.json({
    recorrido: {
      terminado: false,
      nombre: String(f.nombre ?? '').split(' ')[0],
      conectado: Number(f.conectado ?? 0) === 1,
      ubicacion: f.lat != null && f.lng != null ? { lat: Number(f.lat), lng: Number(f.lng) } : null,
      ubicacionEn: f.ubicacion_en ?? null,
    },
  });
});

seguridadRepartidor.get('/admin/seguridad', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      `SELECT i.id, i.tipo, i.motivo, i.detalle, i.pedido_id AS pedidoId, i.lat, i.lng, i.ubicacion_en AS ubicacionEn,
              i.creado_en AS fecha,
              u.nombre, d.codigo FROM incidentes_repartidor i JOIN usuarios u ON u.id = i.repartidor_id
         LEFT JOIN repartidores d ON d.usuario_id = i.repartidor_id ORDER BY i.creado_en DESC LIMIT 200`,
    )
    .all();
  return c.json({ incidentes: results });
});

/**
 * C-PANICO-INSISTE: quien abre el aviso de pánico (la app lo manda al tocarlo) lo marca visto y deja
 * de insistir. Cualquiera con sesión: el aviso solo le llega al responsable o al equipo.
 */
seguridadRepartidor.post('/panico/:id/visto', async (c) => {
  const u = exigir(c);
  const id = c.req.param('id');
  if (!/^[\w-]{6,80}$/.test(id)) throw new ErrorDatos('No encontrado.', undefined, 404);
  const r = await marcarPanicoVisto(c.env, base(c), id, u);
  if (r === 'no_existe') throw new ErrorDatos('No encontrado.', undefined, 404);
  if (r === 'prohibido')
    throw new ErrorDatos('Este aviso de pánico no es para tu cuenta.', undefined, 403);
  return c.json({ ok: true });
});

/**
 * C-PANICO-PANEL: el panel del equipo pregunta esto aunque la pestaña esté detrás, para sonar y
 * ponerse en rojo con un pánico sin atender. Una lectura chica; no escribe nada.
 */
seguridadRepartidor.get('/admin/panico/sin-atender', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  // C-SIN-AVISO-PANICO-SIN-RESPONSABLE (15 dic 2026, orden de Richard): ya no se manda la lista de
  // zonas sin responsable de pánico; el pánico real sin atender sigue aquí.
  const [abiertos, heredado] = await Promise.all([
    panicosSinAtender(db),
    // C-PANICO-ANTES-DE-ACTIVAR: las que tienen un responsable copiado de otra zona, por confirmar.
    zonasConResponsableHeredado(db),
  ]);
  // C-PANICO-PREGUNTA: lo que lleva 2 minutos sin respuesta sube a rojo ahora (una sola vez cada uno),
  // sin esperar la respuesta: la alarma ya está sonando con lo que esta lectura devuelve.
  if (abiertos.porSubir > 0) {
    const subir = escalarPendientes(c.env, db).catch((e: unknown) =>
      console.error('pánico: subir los que no contestaron', e),
    );
    try {
      c.executionCtx.waitUntil(subir);
    } catch {
      await subir;
    }
  }
  const { porSubir, ...resto } = abiertos;
  return c.json({
    ...resto,
    enRojo: resto.enRojo + porSubir,
    zonasResponsableHeredado: heredado,
  });
});
