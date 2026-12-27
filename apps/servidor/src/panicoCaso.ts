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
import { PARA_OTRA, SQL_QUIEN_VA } from './panicoQuienVa';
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
import { avisarEmergenciaViaje } from './panicoAvisosCaso';
import {
  SQL_BIEN_DESPUES,
  anotarAyudaTocada,
  anotarBien,
  dijoBienDespues,
} from './panicoRespuesta';
import { type Correr, conTurnoDeAyuda, correrConMarca, sinFrenar } from './panicoSalida';
import {
  TIPO_SMS_PANICO,
  ayudaPorSmsPermitida,
  desdeSql,
  reiniciarInsistencia,
  vueltaDeAyudaSql,
} from './panicoZona';
import { cortoLlamarYa } from './smsVenezuelaTextos';
import { edadDe, elegirLugar, ubicacionGuardada } from './ubicacionPanico';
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
      `SELECT id, toques, respuesta, ${SQL_BIEN_DESPUES} AS bien_despues FROM emergencias_viaje
        WHERE atendida_en IS NULL AND creado_en >= datetime('now', '-1 day')
          AND operacion_id = ? AND actor_id = ?
          AND (? OR COALESCE(ultimo_toque_en, creado_en) >= datetime('now', '-${PANICO_DUPLICADO_MIN} minutes'))
        ORDER BY creado_en DESC LIMIT 1`,
    )
    .bind(operacionId, actorId, pideAyuda ? 1 : 0)
    .first<{ id: string; toques: number; respuesta: string | null; bien_despues: number }>();
}

/** Un toque más sobre el mismo caso: no se repiten SMS ni correos (Alfredo García, 15 dic). */
export async function sumarToque(db: D1Database, id: string) {
  await db
    .prepare(
      "UPDATE emergencias_viaje SET toques = toques + 1, ultimo_toque_en = datetime('now') WHERE id = ?",
    )
    .bind(id)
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
  referencia: string;
  /** Solo en un viaje para otra persona: ella, y quien lo pidió. */
  para_otra: string | null;
  dueno: string;
  dueno_telefono: string | null;
};

async function filaCaso(db: D1Database, id: string) {
  return db
    .prepare(
      `SELECT e.id, e.operacion_id, e.actor_id, e.rol, e.respuesta, e.escalada_en, e.atendida_en,
              ${SQL_QUIEN_VA}, CASE WHEN ${PARA_OTRA} THEN v.pasajero_nombre END AS para_otra,
              u.nombre AS dueno, u.telefono AS dueno_telefono, o.zona_id, z.nombre AS zona
         FROM emergencias_viaje e JOIN usuarios u ON u.id = e.actor_id
         JOIN operaciones o ON o.id = e.operacion_id LEFT JOIN zonas z ON z.id = o.zona_id
         LEFT JOIN viajes v ON v.operacion_id = o.id
        WHERE e.id = ?`,
    )
    .bind(id)
    .first<FilaCaso>();
}

/** El SMS «Llamar ya» al equipo, y su versión de un solo SMS: sin ella, a +58 se cortaba antes del teléfono. */
function llamarYa(f: FilaCaso, motivo: 'ayuda' | 'sin_respuesta') {
  const rol = f.rol === 'conductor' ? 'conductor' : 'pasajero';
  return {
    texto: [
      `Divoox PÁNICO ${motivo === 'ayuda' ? 'PIDE AYUDA' : 'SIN RESPUESTA (2 min)'}${f.zona ? ` en ${f.zona}` : ''}:`,
      `${rol} ${f.nombre || 'sin nombre'}, tel. ${f.telefono || 'sin teléfono'}.`,
      `${f.referencia}.`,
      'Llamar ya.',
    ].join(' '),
    corto: cortoLlamarYa({
      motivo,
      rol,
      nombre: f.para_otra ?? f.nombre,
      telefono: f.telefono,
      pidio: f.para_otra ? { nombre: f.dueno, telefono: f.dueno_telefono } : null,
      zona: f.zona,
    }),
  };
}

/**
 * Nadie contestó en 2 minutos: sube el caso a rojo UNA sola vez, con SMS al equipo «Llamar ya», y la
 * pregunta le llega a la persona por su canal oficial (WhatsApp, aviso al celular o correo).
 */
export async function escalarPanico(env: Env, db: D1Database, id: string): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE emergencias_viaje SET escalada_en = datetime('now')
        WHERE id = ? AND escalada_en IS NULL AND atendida_en IS NULL AND respuesta IS NULL`,
    )
    .bind(id)
    .run();
  if (!r.meta.changes) return false;
  const f = await filaCaso(db, id);
  if (!f) return true;
  const { texto: sms, corto } = llamarYa(f, 'sin_respuesta');
  await smsEquipo(env, 'sistema', sms, TIPO_SMS_PANICO, corto).catch((e: unknown) =>
    console.error('pánico: SMS «Llamar ya» al equipo', e),
  );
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
  for (const f of results) if (await escalarPanico(env, db, f.id)) n++;
  return n;
}

const claveAyudaAvisada = (id: string) => `panico:${id}:ayuda`;

/** ¿El aviso de esta petición de ayuda ya salió? Si no se puede saber, se avisa otra vez. */
async function ayudaAvisada(db: D1Database, id: string): Promise<boolean> {
  const f = await db
    .prepare('SELECT 1 FROM flex_avisos WHERE clave = ?')
    .bind(claveAyudaAvisada(id))
    .first()
    .catch(() => null);
  return Boolean(f);
}

const anotarAyudaAvisada = (db: D1Database, id: string) =>
  db
    .prepare(
      `INSERT OR REPLACE INTO flex_avisos (clave, usuario_id, tipo)
       SELECT ?, actor_id, 'panico_ayuda' FROM emergencias_viaje WHERE id = ?`,
    )
    .bind(claveAyudaAvisada(id), id)
    .run()
    .catch((e: unknown) => console.error('pánico: la marca de «Necesito ayuda»', e));

/**
 * El caso queda abierto y en rojo. Si estaba cerrado, quién lo cerró, cuándo y cómo pasa al historial
 * (`auditoria_admin`, objeto «emergencia:<id>») en la misma escritura que lo quita del caso. Si el
 * historial falla, se reabre igual y esos datos se quedan en el caso. Falso si ya estaba pidiendo ayuda.
 */
export async function subirPorAyuda(db: D1Database, id: string): Promise<boolean> {
  const abrir = (limpiar: string) =>
    db
      .prepare(
        `UPDATE emergencias_viaje
            SET escalada_en = datetime('now'), atendida_en = NULL${limpiar},
                respuesta = 'ayuda', respondida_en = datetime('now')
          WHERE id = ? AND (respuesta IS NOT 'ayuda' OR atendida_en IS NOT NULL OR ${SQL_BIEN_DESPUES})`,
      )
      .bind(id);
  try {
    const [, , r] = await db.batch([
      db.prepare(vueltaDeAyudaSql).bind(id),
      db
        .prepare(
          `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
           SELECT actor_id, 'emergencia_reabierta', 'emergencia:' || id,
                  json_object('atendida_en', atendida_en, 'atendida_por', atendida_por, 'cierre', cierre,
                              'nota', nota, 'respuesta', respuesta, 'respondida_en', respondida_en),
                  json_object('respuesta', 'ayuda')
             FROM emergencias_viaje WHERE id = ? AND atendida_en IS NOT NULL`,
        )
        .bind(id),
      abrir(", atendida_por = NULL, cierre = NULL, nota = ''"),
    ]);
    return Boolean(r?.meta.changes);
  } catch (e) {
    console.error('pánico: el historial al reabrir; se reabre igual', e);
    return Boolean((await abrir('').run()).meta.changes);
  }
}

/**
 * Los avisos de «Necesito ayuda». Contesta apenas sale el primero de verdad (SMS, celular o correo) o
 * cuando ninguno salió. Pasado el límite de SMS de la persona, el aviso al celular sale igual y los demás
 * se callan; el correo al equipo queda de respaldo si el celular no le llegó a nadie.
 */
async function avisarAyuda(
  env: Env,
  db: D1Database,
  id: string,
  reabierto: boolean,
  seguir: (trabajo: Promise<unknown>) => Promise<unknown>,
): Promise<boolean> {
  await sinFrenar('volver a insistir', () => reiniciarInsistencia(db, id));
  const f = await filaCaso(db, id);
  if (!f) return false;
  const [punto, guardada, permitido] = await Promise.all([
    sinFrenar('dónde fue', () =>
      db
        .prepare('SELECT lat, lng, ubicacion_en FROM emergencias_viaje WHERE id = ?')
        .bind(id)
        .first<{ lat: number | null; lng: number | null; ubicacion_en: string | null }>(),
    ),
    ubicacionGuardada(
      db,
      f.rol === 'conductor' ? f.actor_id : f.operacion_id,
      f.rol === 'conductor' ? 'conductor' : 'pasajero',
    ),
    sinFrenar('el límite de SMS', () => ayudaPorSmsPermitida(db, f.actor_id, id)),
  ]);
  const rol = f.rol === 'conductor' ? 'conductor' : 'pasajero';
  let salieron = 0;
  let avisarPrimero: () => void = () => undefined;
  const primero = new Promise<void>((listo) => {
    avisarPrimero = listo;
  });
  // Lo que sale aquí también queda anotado: el reloj completa solo lo que falte, nunca lo repite.
  const conMarca = correrConMarca(db, { id, actorId: f.actor_id });
  const correr: Correr = async (canal, enviar) => {
    const completo = reabierto && permitido !== false;
    if (canal === 'correo' && !completo && salieron > 0) return 0;
    if (canal === 'alertas' && !completo) return 0;
    if (canal === 'zona_sms' && !reabierto) return 0;
    const n = (await conMarca(canal, enviar)) ?? 0;
    // «alertas» cuenta personas, no envíos: no prueba que algo haya salido.
    if (n > 0 && canal !== 'alertas') {
      salieron += n;
      avisarPrimero();
    }
    return n;
  };
  const todo = avisarEmergenciaViaje(
    env,
    db,
    {
      usuarioId: f.actor_id,
      zonaId: f.zona_id,
      rol,
      nombre: f.nombre,
      telefono: f.telefono,
      lugar: elegirLugar(
        { lat: punto?.lat, lng: punto?.lng, edadS: edadDe(punto?.ubicacion_en ?? null) },
        guardada,
        rol,
      ),
      referencia: f.referencia,
      panicoId: id,
      smsEquipoHecho: true,
      pideAyuda: true,
    },
    f.operacion_id,
    correr,
    llamarYa(f, 'ayuda'),
  );
  await seguir(todo);
  await Promise.race([primero, todo]);
  return salieron > 0;
}

/**
 * La respuesta de la persona a «¿Estás bien?». «Fue sin querer» NO cierra el caso (lo deja en verde
 * para que el equipo lo cierre con un clic); «Necesito ayuda» lo sube a rojo al instante.
 * Un «sin querer» que llega con la ayuda ya pedida no la apaga (`panicoRespuesta.ts`).
 * `sin_respuesta` es el reloj de 2 minutos de la app: sube el caso si nadie contestó.
 * C-AYUDA-DESPUES-DE-RESPONDER (27 dic 2026): «Necesito ayuda» después de «Fue sin querer», o con el
 * caso ya cerrado, lo reabre. «Necesito ayuda» SIEMPRE avisa, con o sin viaje en curso; repetirla no manda
 * otro aviso si el primero ya salió. `seguir`: lo que falte por salir sigue sin hacer esperar la respuesta.
 */
export async function responderPanico(
  env: Env,
  db: D1Database,
  operacionId: string,
  id: string,
  respuesta: RespuestaPanico | 'sin_respuesta',
  seguir: (trabajo: Promise<unknown>) => Promise<unknown> = (t) => t,
  tocadoEn?: number,
) {
  const leer = () =>
    db
      .prepare(
        `SELECT id, actor_id, respuesta, atendida_en, ${SQL_BIEN_DESPUES} AS bien_despues
           FROM emergencias_viaje WHERE id = ? AND operacion_id = ?`,
      )
      .bind(id, operacionId)
      .first<{
        id: string;
        actor_id: string;
        respuesta: string | null;
        atendida_en: string | null;
        bien_despues: number;
      }>();
  const f = await leer();
  if (!f) throw new ErrorDatos('No encontramos esa alerta.', undefined, 404);
  if (respuesta === 'sin_respuesta') {
    if (!f.respuesta) await escalarPanico(env, db, id);
    return { ok: true };
  }
  if (respuesta === 'bien') {
    await anotarBien(db, id, tocadoEn);
    return { ok: true };
  }
  // De una en una por caso: muchas a la vez no mandan cada una sus SMS antes de anotarse la primera.
  const avisado = await conTurnoDeAyuda(db, { id, actorId: f.actor_id }, async () => {
    // Cómo estaba el caso justo antes de esta respuesta, no antes de esperar el turno.
    const antes = (await sinFrenar('el caso al tomar el turno', leer)) ?? f;
    const cambio = await subirPorAyuda(db, id);
    await seguir(anotarAyudaTocada(db, id, tocadoEn));
    // Si dijo «sin querer» después de pedirla y la pide otra vez, es pedirla de nuevo, no repetirla.
    // Repetirla cuando el aviso ya salió no manda otro; si no había salido por ningún lado, se intenta otra vez.
    if (!cambio && (await ayudaAvisada(db, id))) return true;
    // Reabrir avisa como un caso nuevo. Confirmar uno que seguía abierto no repite los SMS ni los correos
    // de su primer aviso: solo «PIDE AYUDA» al equipo y el aviso al celular.
    const reabierto =
      antes.respuesta === 'bien' || antes.atendida_en != null || Number(antes.bien_despues) === 1;
    const salio = await avisarAyuda(env, db, id, reabierto, seguir);
    if (salio) await anotarAyudaAvisada(db, id);
    return salio;
  });
  // La app dice «te va a contactar ya» con cualquier respuesta buena: si nadie recibió el aviso, no se
  // le da. El caso queda abierto y en rojo en el panel, y al tocar otra vez se vuelve a intentar.
  if (!avisado)
    throw new ErrorDatos(
      'No pudimos avisar al equipo. Toca otra vez «Necesito ayuda» o llama al número de emergencias.',
      undefined,
      503,
    );
  return { ok: true, avisado: true };
}

/** La consulta de los casos abiertos (superadmin con su alcance, o el Gerente con su ciudad). */
export const SQL_CASOS_PANICO = `
  SELECT e.id, e.operacion_id, e.rol, e.lat, e.lng, e.ubicacion_en, e.creado_en, e.actor_id,
         e.respuesta, e.respondida_en, e.toques, e.ultimo_toque_en, e.escalada_en,
         u.nombre, u.correo, u.telefono,
         o.zona_id, z.nombre AS zona, o.servicio_id,
         o.cliente_id, cli.nombre AS cliente_nombre, cli.telefono AS cliente_telefono,
         o.conductor_id, con.nombre AS conductor_nombre, con.telefono AS conductor_telefono,
         d.lat AS conductor_lat, d.lng AS conductor_lng, d.ubicacion_en AS conductor_ubicacion_en,
         v.origen_lat, v.origen_lng, v.origen_direccion, v.destino_lat, v.destino_lng, v.destino_direccion,
         -- Pidió ayuda y después dijo «Fue sin querer»: el caso sigue abierto y esto lo cuenta.
         (SELECT f.creado_en FROM flex_avisos f WHERE f.clave = 'panico:' || e.id || ':bien_despues') AS bien_despues_en,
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
      `${SQL_CASOS_PANICO} AND ${desdeSql('e')} >= datetime('now', '-7 days') AND o.zona_id = ?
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
  if (c.soloSiDijoBien && f.respuesta !== 'bien' && !(await dijoBienDespues(db, id)))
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
