import { bonoBienvenidaDe } from '../saldoConductores';
import { timbreDeConductor } from '../timbreBienvenida';
import { Hono } from 'hono';
import { barraActivacion } from '../activacion';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { z } from 'zod';
import { accesoDe, alcanceObjetoSql } from '../accesoInterno';
import { type ClaveDoc, fichaKyc, lucesDeVarios } from '../kycSimple';
import { notificar } from '../notificaciones';
import { PREFIJO_CUENTA_GERENCIA } from '../cuentaSistemaGerente';
import { llegaSoloARevision } from './verificacionConductor';
import {
  abrirPedido,
  diasReemplazo,
  aprobarLoPedido,
  pedidoAbiertoDe,
  guardarDiasReemplazo,
  pideSinMirar,
  quitarPausaDelPedido,
} from '../pedidosReemplazo';
import { enviarUno } from '../whatsappFalta';
import { personaDe } from './whatsappFalta';
import { motivoEnFrase } from '../motivoEnFrase';

/**
 * C-BARRA-ACTIVACION (23 nov 2026) — todos los países. La barra de activación de un conductor para el
 * panel (Verificaciones y su ficha): los pasos mínimos para recibir carreras, de quién depende cada uno
 * y la frase final, con el veredicto de la MISMA vista del reparto. Mirar no escribe.
 */
export const activacion = new Hono<{ Bindings: Env; Variables: Variables }>();

activacion.get('/admin/conductores/:id/activacion', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const persona = await db
    .prepare("SELECT 1 AS si FROM usuarios WHERE id = ? AND rol = 'repartidor'")
    .bind(id)
    .first<{ si: number }>();
  if (!persona) throw new ErrorDatos('No encontramos a ese conductor.', undefined, 404);
  // C-PERMISOS-FINOS: el alcance (su zona de trabajo) lo aplica el mapa de rutas (ficha del conductor).
  c.header('cache-control', 'private, no-store');
  return c.json(await barraActivacion(db, id, c.env));
});

// ───────────────────────── C-KYC-SIMPLE (28 nov 2026) ─────────────────────────

/** La ficha única del conductor: la luz y la lista de documentos, del mismo cálculo. Mirar no escribe. */
activacion.get('/admin/conductores/:id/kyc', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  await esConductor(db, id);
  c.header('cache-control', 'private, no-store');
  // C-BONO-VISIBLE: donde se aprueba se ve si le llegó el bono de bienvenida (o por qué todavía no).
  // C-TIMBRE-BIENVENIDA: y si el timbre de su teléfono ya se probó («Timbre: probado ✓ / falló»).
  const [ficha, bono, timbre] = await Promise.all([
    fichaKyc(db, id, c.env),
    bonoBienvenidaDe(db, id),
    timbreDeConductor(db, id),
  ]);
  return c.json({ ...ficha, bono, timbre });
});

/** La luz de una página de las listas (Verificaciones y Repartidores), de una sola vez. */
activacion.get('/admin/conductores/luces', async (c) => {
  exigir(c, 'admin');
  const d = {
    ids: (c.req.query('ids') ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x.length > 0 && x.length <= 64)
      .slice(0, 50),
  };
  const db = base(c);
  // C-PERMISOS-FINOS: solo los conductores de su alcance (los demás no se calculan ni se dicen).
  const alc = alcanceObjetoSql(accesoDe(c), 'repartidor', 'u.id');
  const { results } = d.ids.length
    ? await db
        .prepare(
          `SELECT u.id FROM json_each(?) j JOIN usuarios u ON u.id = j.value
            WHERE u.rol = 'repartidor'${alc.sql}`,
        )
        .bind(JSON.stringify(d.ids), ...alc.valores)
        .all<{ id: string }>()
    : { results: [] };
  c.header('cache-control', 'private, no-store');
  return c.json({
    luces: await lucesDeVarios(
      db,
      results.map((r) => r.id),
      c.env,
    ),
  });
});

/**
 * La foto ya tomada que todavía no llegó a revisión (C-KYC-SIN-BOTON): el equipo la manda a revisión
 * con el mismo envío solo de siempre; después la aprueba con su fila.
 */
activacion.post('/admin/conductores/:id/kyc/enviar', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  await esConductor(db, id);
  const r = await llegaSoloARevision(db, id);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(admin.id, 'kyc.enviar_por_el_equipo', `conductor:${id}`, '{}', JSON.stringify(r))
    .run();
  return c.json({ ok: true, ...r });
});

const NOMBRE_PEDIDO: Record<ClaveDoc, { es: string; en: string }> = {
  cedula: { es: 'tu documento de identidad', en: 'your ID document' },
  cara: { es: 'tu foto de la cara', en: 'your face photo' },
  licencia: { es: 'tu licencia', en: 'your driver’s license' },
  seguro: { es: 'tu seguro', en: 'your insurance' },
  vehiculo: { es: 'los datos de tu vehículo', en: 'your vehicle details' },
  foto_frente: { es: 'la foto del frente de tu vehículo', en: 'the front photo of your vehicle' },
  foto_placa: { es: 'la foto de la placa', en: 'the license plate photo' },
  foto_interior: { es: 'la foto del interior', en: 'the interior photo' },
  foto_equipo_frio: { es: 'la foto del equipo de frío', en: 'the cooling unit photo' },
  permiso_sanitario: { es: 'el permiso sanitario del vehículo', en: 'the vehicle health permit' },
  registro: { es: 'el título o registro del vehículo', en: 'your vehicle registration' },
  papel_vehiculo: { es: 'un documento de tu vehículo', en: 'a document of your vehicle' },
};
const PASOS_DE_PEDIDO: Partial<Record<ClaveDoc, string[]>> = {
  cedula: ['doc_frente', 'doc_reverso'],
  cara: ['cara'],
  licencia: ['licencia_frente', 'licencia_reverso'],
  seguro: ['seguro'],
};

/**
 * «Pedir de nuevo» (C-KYC-PEDIR-LLEGA): después de que el equipo rechaza la fila con su motivo, la
 * foto del asistente queda en «repetir» y al conductor le llega el aviso con qué repetir y por qué.
 */
activacion.post('/admin/conductores/:id/kyc/pedido', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      clave: z.enum([
        'cedula',
        'cara',
        'licencia',
        'seguro',
        'vehiculo',
        'foto_frente',
        'foto_placa',
        'foto_interior',
        'foto_equipo_frio',
        'permiso_sanitario',
        'registro',
      ]),
      motivo: z.string().trim().min(3).max(200),
      /** C-PEDIR-NO-QUITA-VERDE: solo con esta marca deja de trabajar ya (cédula falsa, por ejemplo). */
      bloquear: z.boolean().optional(),
    }),
  );
  const db = base(c);
  const id = c.req.param('id');
  await esConductor(db, id);
  return c.json({
    ok: true,
    ...(await pedirDeNuevo(c.env, db, admin.id, id, {
      clave: d.clave,
      motivo: d.motivo,
      bloquear: Boolean(d.bloquear),
    })),
  });
});

/**
 * «Pedir de nuevo» un documento o una foto. Una sola pieza para el botón de la ficha y para la
 * verificación automática (C-KYC-AUTO): el pedido con su plazo, la foto del asistente en «repetir»,
 * la auditoría, el aviso a la app con el motivo y el WhatsApp de «te falta» con sus candados.
 */
export async function pedirDeNuevo(
  env: Env,
  db: D1Database,
  actorId: string,
  id: string,
  d: {
    clave: ClaveDoc;
    motivo: string;
    bloquear: boolean;
    /** El motivo en los dos idiomas (lo automático): el aviso sale en el idioma de cada aparato. */
    motivos?: { es: string; en: string };
  },
) {
  const pedido = await abrirPedido(db, {
    conductorId: id,
    clave: d.clave,
    motivo: d.motivo,
    bloquear: d.bloquear,
    actorId,
  });
  const pasos = PASOS_DE_PEDIDO[d.clave] ?? [];
  if (pasos.length)
    await db
      .prepare(
        `UPDATE verificacion_fotos SET estado = 'repetir', motivo = ? WHERE conductor_id = ?
          AND estado = 'vigente' AND paso IN (${pasos.map(() => '?').join(',')})`,
      )
      .bind(d.motivo, id, ...pasos)
      .run();
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      actorId,
      'kyc.pedir_de_nuevo',
      `conductor:${id}`,
      '{}',
      JSON.stringify({ clave: d.clave, motivo: d.motivo, bloquear: d.bloquear }),
    )
    .run();
  const nombre = NOMBRE_PEDIDO[d.clave];
  // C-ROBOT-NO-PAUSA: lo que pide el robot no tiene plazo que pause; no se le promete uno.
  const sinPlazo = pideSinMirar(actorId);
  const textos = textoPedido(nombre, d.motivo, pedido.dias, pedido.bloqueado, sinPlazo);
  const enIdioma = (i: 'es' | 'en') =>
    d.motivos
      ? textoPedido(
          nombre,
          i === 'en' ? d.motivos.en : d.motivos.es,
          pedido.dias,
          pedido.bloqueado,
          sinPlazo,
        )
      : textos;
  await notificar(env, db, { id, app: 'repartidor' }, (i) => ({
    ...enIdioma(i === 'en' ? 'en' : 'es')[i === 'en' ? 'en' : 'es'],
    datos: { tipo: 'papeles', documento: d.clave },
  })).catch((err: unknown) => console.error('kyc: aviso de pedir de nuevo', String(err)));
  // Y por WhatsApp, con la plantilla «te falta» ya aprobada (consentimiento, topes y país: los de
  // siempre; si no se puede, queda el aviso de la app y no falla nada).
  let whatsapp = 'no';
  try {
    const p = await personaDe(db, id);
    const { resultado, evaluacion } = await enviarUno(env, db, p, {
      actorId,
      faltaFija: { clave: 'pedido', texto: enIdioma(p.idioma).falta[p.idioma] },
    });
    whatsapp = resultado?.estado ?? evaluacion.motivo ?? 'no';
  } catch (err) {
    console.error('kyc: WhatsApp de pedir de nuevo', String(err));
  }
  return { venceEn: pedido.venceEn, dias: pedido.dias, bloqueado: pedido.bloqueado, whatsapp };
}

const CLAVE_PEDIDO = z.enum([
  'cedula',
  'cara',
  'licencia',
  'seguro',
  'vehiculo',
  'foto_frente',
  'foto_placa',
  'foto_interior',
  'foto_equipo_frio',
  'permiso_sanitario',
  'registro',
]);

/**
 * C-PEDIDO-LO-RESUELVE-EL-EQUIPO (25 dic 2026, EMERGENCIA, Richard por Gerencia) — todos los países.
 * El equipo (y el Gerente en su ciudad, por el puente) resuelve un «Pedido de nuevo» sin esperar al
 * conductor: «Aprobar esta foto» (la que ya está sirve: cierra el pedido y levanta la pausa) y
 * «Quitar la pausa» con su motivo (el pedido sigue abierto; el conductor vuelve a trabajar). Cada una
 * queda en la auditoría con quién la hizo.
 */
activacion.post('/admin/conductores/:id/kyc/pedido/aprobar', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ clave: CLAVE_PEDIDO }).strict());
  const db = base(c);
  const id = c.req.param('id');
  await esConductor(db, id);
  await exigirPedidoQuePuedeTocar(db, id, d.clave, admin.id);
  // Solo se da por bueno lo que seguía aprobado: si la foto estaba rechazada o en revisión, no hay
  // nada que «aprobar» aquí (se decide en su tarjeta, o se quita la pausa).
  const doc = (await fichaKyc(db, id, c.env)).documentos.find((x) => x.clave === d.clave);
  if (!doc?.pedido?.aprobable)
    throw new ErrorDatos(
      'Ese documento no estaba aprobado: no se puede dar por bueno sin una foto nueva.',
      undefined,
      409,
    );
  if (!(await aprobarLoPedido(db, id, d.clave, admin.id)))
    throw new ErrorDatos('Ese documento ya no está pedido de nuevo.', undefined, 409);
  // La foto del asistente que se había marcado «repetir» vuelve a valer (si no llegó otra en su lugar).
  const pasos = PASOS_DE_PEDIDO[d.clave] ?? [];
  if (pasos.length)
    await db
      .prepare(
        `UPDATE verificacion_fotos SET estado = 'vigente', motivo = NULL WHERE conductor_id = ?
          AND estado = 'repetir' AND paso IN (${pasos.map(() => '?').join(',')})
          AND NOT EXISTS (SELECT 1 FROM verificacion_fotos g WHERE g.conductor_id = verificacion_fotos.conductor_id
                           AND g.paso = verificacion_fotos.paso AND g.estado = 'vigente')`,
      )
      .bind(id, ...pasos)
      .run();
  await anotarPedido(db, admin.id, id, 'kyc.pedido_aprobado', { clave: d.clave });
  await notificar(c.env, db, { id, app: 'repartidor' }, (i) =>
    i === 'en'
      ? {
          titulo: 'All good with what we asked for',
          cuerpo: 'Our team reviewed it and you do not need to send it again.',
          datos: { tipo: 'papeles', documento: d.clave },
        }
      : {
          titulo: 'Ya está bien lo que te pedimos',
          cuerpo: 'El equipo lo revisó y no hace falta que lo mandes de nuevo.',
          datos: { tipo: 'papeles', documento: d.clave },
        },
  ).catch((e: unknown) => console.error('pedido aprobado: aviso', String(e)));
  return c.json({ ok: true });
});

activacion.post('/admin/conductores/:id/kyc/pedido/quitar-pausa', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ clave: CLAVE_PEDIDO, motivo: z.string().trim().min(3).max(200) }).strict(),
  );
  const db = base(c);
  const id = c.req.param('id');
  await esConductor(db, id);
  await exigirPedidoQuePuedeTocar(db, id, d.clave, admin.id);
  if (!(await quitarPausaDelPedido(db, id, d.clave, admin.id)))
    throw new ErrorDatos('Ese documento no tiene una pausa puesta.', undefined, 409);
  await anotarPedido(db, admin.id, id, 'kyc.pedido_sin_pausa', {
    clave: d.clave,
    motivo: d.motivo,
  });
  await notificar(c.env, db, { id, app: 'repartidor' }, (i) =>
    i === 'en'
      ? {
          titulo: 'You can work again',
          cuerpo: 'We lifted the pause. Please still send what we asked for when you can.',
          datos: { tipo: 'papeles', documento: d.clave },
        }
      : {
          titulo: 'Ya puedes volver a trabajar',
          cuerpo: 'Te quitamos la pausa. Igual manda lo que te pedimos cuando puedas.',
          datos: { tipo: 'papeles', documento: d.clave },
        },
  ).catch((e: unknown) => console.error('pedido sin pausa: aviso', String(e)));
  return c.json({ ok: true });
});

/** La pausa inmediata que puso el equipo de Divoox no la toca la cuenta de un Gerente. */
export const pausaReservadaAlEquipo = (
  p: { creadoPor: string; bloquearYa: boolean },
  actorId: string,
): boolean =>
  actorId.startsWith(PREFIJO_CUENTA_GERENCIA) &&
  p.bloquearYa &&
  !p.creadoPor.startsWith(PREFIJO_CUENTA_GERENCIA);

/**
 * El pedido tiene que estar abierto, y un Gerente (su cuenta de sistema, por el puente de su ciudad) no
 * toca la pausa inmediata que puso el equipo de Divoox («bloquear hasta que lo mande», por algo grave).
 */
async function exigirPedidoQuePuedeTocar(
  db: D1Database,
  conductorId: string,
  clave: string,
  actorId: string,
) {
  const p = await pedidoAbiertoDe(db, conductorId, clave);
  if (!p) throw new ErrorDatos('Ese documento ya no está pedido de nuevo.', undefined, 409);
  if (pausaReservadaAlEquipo(p, actorId))
    throw new ErrorDatos(
      'Esa pausa la puso el equipo de Divoox. Escríbele a soporte para que la revise.',
      undefined,
      403,
    );
}

function anotarPedido(
  db: D1Database,
  actorId: string,
  id: string,
  accion: string,
  despues: Record<string, string>,
) {
  return db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(actorId, accion, `conductor:${id}`, '{}', JSON.stringify(despues))
    .run();
}

/** Los textos del pedido: el aviso de la app y la frase de WhatsApp (va en «te falta: …»). */
export function textoPedido(
  nombre: { es: string; en: string },
  motivo: string,
  dias: number,
  bloqueado: boolean,
  sinPlazo = false,
) {
  // C-MOTIVO-SIN-DOBLE-PUNTO: el motivo trae su punto; la frase no le suma otro.
  const enFrase = motivoEnFrase(motivo);
  const plazoEs = bloqueado
    ? 'Mientras tanto quedas en pausa; vuelves a trabajar apenas la mandes.'
    : sinPlazo
      ? 'Mientras tanto sigues trabajando.'
      : `Tienes ${dias} días y mientras tanto sigues trabajando.`;
  const plazoEn = bloqueado
    ? 'You are paused until you send it; you can work again right after.'
    : sinPlazo
      ? 'You can keep working meanwhile.'
      : `You have ${dias} days and you can keep working meanwhile.`;
  return {
    es: {
      titulo: 'Necesitamos algo otra vez',
      cuerpo: `Envía de nuevo ${nombre.es} en Divoox Driver. Motivo: ${enFrase} ${plazoEs}`,
    },
    en: {
      titulo: 'We need something again',
      cuerpo: `Please send ${nombre.en} again in Divoox Driver. Reason: ${enFrase} ${plazoEn}`,
    },
    falta: {
      es: `enviar de nuevo ${nombre.es} (${motivo}). ${plazoEs}`,
      en: `send ${nombre.en} again (${motivo}). ${plazoEn}`,
    },
  };
}

/** C-PEDIR-NO-QUITA-VERDE: el plazo para mandar lo pedido de nuevo (días, 1 a 30). */
activacion.get('/admin/reemplazo-plazo', async (c) => {
  exigir(c, 'admin');
  return c.json({ dias: await diasReemplazo(base(c)) });
});
activacion.put('/admin/reemplazo-plazo', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ dias: z.number().int().min(1).max(30) }));
  const db = base(c);
  await guardarDiasReemplazo(db, d.dias);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(admin.id, 'verificacion.reemplazo_dias', 'config', '{}', JSON.stringify(d))
    .run();
  return c.json({ dias: d.dias });
});

async function esConductor(db: D1Database, id: string) {
  const persona = await db
    .prepare("SELECT 1 AS si FROM usuarios WHERE id = ? AND rol = 'repartidor'")
    .bind(id)
    .first<{ si: number }>();
  if (!persona) throw new ErrorDatos('No encontramos a ese conductor.', undefined, 404);
}
