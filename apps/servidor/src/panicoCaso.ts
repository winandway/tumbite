/**
 * C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia) — todos los países. El pánico de un viaje
 * como un CASO: la persona contesta «¿Estás bien?», dos toques del mismo viaje en 5 minutos son uno
 * solo, sin respuesta en 2 minutos (o con «Necesito ayuda») sube a rojo con SMS al equipo «Llamar ya»,
 * y el equipo (o el Gerente de la ciudad con `panico.zona`) lo atiende con mapa, llamada, chat por el
 * canal oficial y un cierre con opciones.
 *
 * Nada de esto consulta la base por minuto: la subida a rojo la disparan la app de la persona (su
 * reloj de 2 minutos) o la lectura de pánicos sin atender que el panel ya hacía (la misma consulta).
 * Ficha: docs/investigaciones-rea/2026-12-16-panico-pregunta-automatica.md
 */
import {
  MENSAJE_PANICO_SIN_RESPUESTA,
  PANICO_DUPLICADO_MIN,
  type RespuestaPanico,
  cierrePanico,
} from '@tumbite/compartido';
import { smsEquipo } from './avisosEquipo';
import { responderComoEquipo } from './camila/respuestaEquipo';
import { personaDeUsuario } from './camila/memoria';
import type { Env } from './env';
import { TIPO_SMS_PANICO, avisarReabierto } from './panicoZona';
import { ErrorDatos } from './validar';

/**
 * El pánico abierto de la MISMA persona en el mismo viaje en los últimos 5 minutos (va por el índice
 * de abiertas). Si el pasajero y el conductor tocan cada uno, son dos personas: dos casos.
 * `pideAyuda` («Necesito ayuda» en «¿Todo bien?»): vale el que siga abierto, sin los 5 minutos.
 */
export async function panicoReciente(
  db: D1Database,
  operacionId: string,
  actorId: string,
  pideAyuda = false,
) {
  return db
    .prepare(
      `SELECT id, toques FROM emergencias_viaje
        WHERE atendida_en IS NULL AND creado_en >= datetime('now', '-1 day')
          AND operacion_id = ? AND actor_id = ?
          AND (? OR COALESCE(ultimo_toque_en, creado_en) >= datetime('now', '-${PANICO_DUPLICADO_MIN} minutes'))
        ORDER BY creado_en DESC LIMIT 1`,
    )
    .bind(operacionId, actorId, pideAyuda ? 1 : 0)
    .first<{ id: string; toques: number }>();
}

/** Un toque más sobre el mismo caso: no se repiten SMS ni correos (Alfredo García, 15 dic). */
export async function sumarToque(
  db: D1Database,
  id: string,
  lugar: { lat?: number; lng?: number },
) {
  await db
    .prepare(
      `UPDATE emergencias_viaje SET toques = toques + 1, ultimo_toque_en = datetime('now'),
              lat = COALESCE(?, lat), lng = COALESCE(?, lng) WHERE id = ?`,
    )
    .bind(lugar.lat ?? null, lugar.lng ?? null, id)
    .run();
}

type FilaCaso = {
  id: string;
  operacion_id: string;
  actor_id: string;
  rol: string;
  respuesta: string | null;
  escalada_en: string | null;
  atendida_en: string | null;
  nombre: string;
  telefono: string | null;
  zona_id: string | null;
  zona: string | null;
};

async function filaCaso(db: D1Database, id: string) {
  return db
    .prepare(
      `SELECT e.id, e.operacion_id, e.actor_id, e.rol, e.respuesta, e.escalada_en, e.atendida_en,
              u.nombre, u.telefono, o.zona_id, z.nombre AS zona
         FROM emergencias_viaje e JOIN usuarios u ON u.id = e.actor_id
         JOIN operaciones o ON o.id = e.operacion_id LEFT JOIN zonas z ON z.id = o.zona_id
        WHERE e.id = ?`,
    )
    .bind(id)
    .first<FilaCaso>();
}

/**
 * Sube el caso a rojo UNA sola vez: SMS al equipo «Llamar ya» y, si no contestó, la pregunta le llega
 * a la persona por su canal oficial (WhatsApp, aviso al celular o correo, la vía del soporte).
 */
export async function escalarPanico(
  env: Env,
  db: D1Database,
  id: string,
  motivo: 'ayuda' | 'sin_respuesta',
): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE emergencias_viaje SET escalada_en = datetime('now')
        WHERE id = ? AND escalada_en IS NULL AND atendida_en IS NULL
          AND (respuesta IS NULL OR respuesta = 'ayuda')`,
    )
    .bind(id)
    .run();
  if (!r.meta.changes) return false;
  const f = await filaCaso(db, id);
  if (!f) return true;
  const quien = f.rol === 'conductor' ? 'conductor' : 'pasajero';
  const texto = [
    `Divoox PÁNICO ${motivo === 'ayuda' ? 'PIDE AYUDA' : 'SIN RESPUESTA (2 min)'}${f.zona ? ` en ${f.zona}` : ''}:`,
    `${quien} ${f.nombre || 'sin nombre'}, tel. ${f.telefono || 'sin teléfono'}.`,
    `Viaje ${f.operacion_id}.`,
    'Llamar ya.',
  ].join(' ');
  await smsEquipo(env, 'sistema', texto, TIPO_SMS_PANICO).catch((e: unknown) =>
    console.error('pánico: SMS «Llamar ya» al equipo', e),
  );
  if (motivo === 'sin_respuesta') {
    try {
      const p = await personaDeUsuario(db, f.actor_id);
      const texto =
        p.idioma === 'en' ? MENSAJE_PANICO_SIN_RESPUESTA.en : MENSAJE_PANICO_SIN_RESPUESTA.es;
      await responderComoEquipo(env, db, p, texto, null, {
        herramienta: 'panico',
      });
    } catch (e) {
      console.error('pánico: la pregunta por el canal oficial', e);
    }
  }
  return true;
}

/** Los que llevan 2 minutos sin respuesta y todavía no subieron (cuando la lectura del panel los ve). */
export async function escalarPendientes(env: Env, db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT id FROM emergencias_viaje
        WHERE atendida_en IS NULL AND creado_en >= datetime('now', '-1 day')
          AND creado_en <= datetime('now', '-2 minutes')
          AND respuesta IS NULL AND escalada_en IS NULL
        LIMIT 5`,
    )
    .all<{ id: string }>();
  let n = 0;
  for (const f of results) if (await escalarPanico(env, db, f.id, 'sin_respuesta')) n++;
  return n;
}

/**
 * La respuesta de la persona a «¿Estás bien?». «Fue sin querer» NO cierra el caso (lo deja en verde
 * para que el equipo lo cierre con un clic); «Necesito ayuda» lo sube a rojo al instante.
 * `sin_respuesta` es el reloj de 2 minutos de la app: sube el caso si nadie contestó.
 * C-AYUDA-DESPUES-DE-RESPONDER (27 dic 2026): «Necesito ayuda» después de «Fue sin querer», o con el
 * caso ya cerrado, lo reabre y avisa otra vez. Repetirla sobre un caso que ya la pidió no hace nada.
 */
export async function responderPanico(
  env: Env,
  db: D1Database,
  operacionId: string,
  id: string,
  respuesta: RespuestaPanico | 'sin_respuesta',
) {
  const f = await db
    .prepare(
      'SELECT id, respuesta, atendida_en FROM emergencias_viaje WHERE id = ? AND operacion_id = ?',
    )
    .bind(id, operacionId)
    .first<{ id: string; respuesta: string | null; atendida_en: string | null }>();
  if (!f) throw new ErrorDatos('No encontramos esa alerta.', undefined, 404);
  if (respuesta === 'sin_respuesta') {
    if (!f.respuesta) await escalarPanico(env, db, id, 'sin_respuesta');
    return { ok: true };
  }
  if (respuesta === 'bien') {
    await db
      .prepare(
        "UPDATE emergencias_viaje SET respuesta = 'bien', respondida_en = datetime('now') WHERE id = ?",
      )
      .bind(id)
      .run();
    return { ok: true };
  }
  // `escalada_en` se vacía solo al reabrir: así «Llamar ya» vuelve a salir. Quién lo había cerrado y cómo
  // queda escrito hasta que alguien lo cierre otra vez.
  const r = await db
    .prepare(
      `UPDATE emergencias_viaje
          SET escalada_en = CASE WHEN atendida_en IS NOT NULL OR respuesta = 'bien' THEN NULL ELSE escalada_en END,
              atendida_en = NULL, respuesta = 'ayuda', respondida_en = datetime('now')
        WHERE id = ? AND (respuesta IS NOT 'ayuda' OR atendida_en IS NOT NULL)`,
    )
    .bind(id)
    .run();
  if (!r.meta.changes) return { ok: true };
  await escalarPanico(env, db, id, 'ayuda');
  if (f.atendida_en || f.respuesta === 'bien')
    await avisarReabierto(env, db, id).catch((e: unknown) =>
      console.error('pánico: aviso del caso reabierto', e),
    );
  return { ok: true };
}

/** La consulta de los casos abiertos (superadmin con su alcance, o el Gerente con su ciudad). */
export const SQL_CASOS_PANICO = `
  SELECT e.id, e.operacion_id, e.rol, e.lat, e.lng, e.creado_en, e.actor_id,
         e.respuesta, e.respondida_en, e.toques, e.ultimo_toque_en, e.escalada_en,
         u.nombre, u.correo, u.telefono,
         o.zona_id, z.nombre AS zona, o.servicio_id,
         o.cliente_id, cli.nombre AS cliente_nombre, cli.telefono AS cliente_telefono,
         o.conductor_id, con.nombre AS conductor_nombre, con.telefono AS conductor_telefono,
         d.lat AS conductor_lat, d.lng AS conductor_lng, d.ubicacion_en AS conductor_ubicacion_en,
         v.origen_lat, v.origen_lng, v.origen_direccion, v.destino_lat, v.destino_lng, v.destino_direccion,
         -- C-PANICO-ALERTAS-ZONA: a quién se avisó, por qué canal y si llegó (en la misma lectura).
         (SELECT json_group_array(json_object('nombre', pa.nombre, 'canal', pa.canal, 'estado', pa.estado, 'motivo', pa.motivo))
            FROM panico_avisos pa WHERE pa.emergencia_id = e.id) AS avisos
    FROM emergencias_viaje e
    JOIN usuarios u ON u.id = e.actor_id
    JOIN operaciones o ON o.id = e.operacion_id
    LEFT JOIN zonas z ON z.id = o.zona_id
    LEFT JOIN usuarios cli ON cli.id = o.cliente_id
    LEFT JOIN usuarios con ON con.id = o.conductor_id
    LEFT JOIN repartidores d ON d.usuario_id = o.conductor_id
    LEFT JOIN viajes v ON v.operacion_id = o.id
   WHERE e.atendida_en IS NULL`;

/** Los casos abiertos de UNA ciudad (el Gerente con `panico.zona`). */
export async function casosDeZona(db: D1Database, zonaId: string) {
  const { results } = await db
    .prepare(
      `${SQL_CASOS_PANICO} AND e.creado_en >= datetime('now', '-7 days') AND o.zona_id = ?
       ORDER BY e.creado_en DESC LIMIT 30`,
    )
    .bind(zonaId)
    .all<Record<string, unknown>>();
  return results;
}

/** ¿Este caso es de esa ciudad y sigue abierto? (la puerta del Gerente). */
export async function casoDeZona(db: D1Database, id: string, zonaId: string) {
  const f = await filaCaso(db, id);
  if (!f || f.zona_id !== zonaId)
    throw new ErrorDatos('No encontramos esa alerta en tu ciudad.', undefined, 404);
  return f;
}

/** El chat del caso: la conversación oficial de quien tocó el botón. Mirar no escribe. */
export async function chatPanico(db: D1Database, id: string) {
  const f = await filaCaso(db, id);
  if (!f) throw new ErrorDatos('No encontramos esa alerta.', undefined, 404);
  const p = await db
    .prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
    .bind(f.actor_id)
    .first<{ id: string }>();
  if (!p) return { mensajes: [] };
  const { results } = await db
    .prepare(
      `SELECT id, autor, texto, creado_en AS fecha FROM camila_mensajes
        WHERE persona_id = ? ORDER BY creado_en DESC LIMIT 30`,
    )
    .bind(p.id)
    .all<{ id: string; autor: string; texto: string; fecha: string }>();
  return { mensajes: results.reverse() };
}

/** Escribirle a la persona del caso por el canal oficial de Divoox (nunca un número personal). */
export async function escribirPanico(
  env: Env,
  db: D1Database,
  id: string,
  texto: string,
  autorId: string | null,
  herramienta: string,
) {
  const f = await filaCaso(db, id);
  if (!f) throw new ErrorDatos('No encontramos esa alerta.', undefined, 404);
  const p = await personaDeUsuario(db, f.actor_id);
  const r = await responderComoEquipo(env, db, p, texto, autorId, { herramienta });
  return { ok: true, enviado: r.enviado, por: r.por };
}

/**
 * Cierre con opciones (en vez de la casilla vacía). «Fue sin querer» solo si la persona lo dijo;
 * «Otro» exige la nota. Devuelve la fila para que la ruta avise lo que haga falta.
 */
export async function cerrarPanico(
  db: D1Database,
  id: string,
  quienId: string,
  cierre: string,
  notaCruda: string | undefined,
) {
  const c = cierrePanico(cierre);
  if (!c) throw new ErrorDatos('Elige cómo se cerró la alerta.', undefined, 400);
  const nota = (notaCruda ?? '').trim();
  if (c.notaObligatoria && nota.length < 3)
    throw new ErrorDatos('Escribe qué pasó para cerrar con «Otro».', undefined, 400);
  const f = await filaCaso(db, id);
  if (!f) throw new ErrorDatos('No encontramos esa alerta.', undefined, 404);
  if (c.soloSiDijoBien && f.respuesta !== 'bien')
    throw new ErrorDatos(
      'La persona no respondió «Fue sin querer». Elige otra opción.',
      undefined,
      409,
    );
  const r = await db
    .prepare(
      `UPDATE emergencias_viaje SET atendida_en = datetime('now'), atendida_por = ?, cierre = ?, nota = ?
        WHERE id = ? AND atendida_en IS NULL`,
    )
    .bind(quienId, c.clave, nota.slice(0, 500), id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa emergencia ya fue atendida.', undefined, 409);
  return f;
}
