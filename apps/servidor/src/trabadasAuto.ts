/* eslint-disable security/detect-object-injection -- claves cerradas (causas y idiomas) contra tablas propias */
import {
  type CausaTrabada,
  type EstadoCasoTrabada,
  HORAS_ENTRE_AVISOS_TRABADA,
  MAX_AVISOS_TRABADA,
  type MotivoTrabada,
  type PorqueNecesitaPersona,
  type ViaAvisoTrabada,
} from '@tumbite/compartido';
import { CANAL_AVISO, avisarPorWhatsapp } from './avisosWhatsapp';
import { enviarPorCanal } from './camila/canales';
import { personaDeUsuario, personaPorId, sentenciaMensaje } from './camila/memoria';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { leerAjustesTrabadas } from './trabadasAjustes';
import {
  type FaltaWhatsapp,
  appVieja,
  consentimientos,
  enviarFaltaFijaAuto,
} from './whatsappFalta';
import { AVISO, type NombreAviso, plantillaAviso, textoAviso } from './whatsappPlantillasAvisos';

/**
 * C-TRABADAS-AUTO (11 dic 2026, orden de Richard por Gerencia) — todos los países.
 *
 * Lo que pasaba: «Cuentas trabadas» detectaba bien a los conductores que pueden trabajar y no
 * trabajan (62 ese día, casi todos en Puerto Ordaz y San Félix), pero el aviso era a mano: Richard
 * escribía uno por uno desde su WhatsApp de empresa. Sus palabras: «todo lo que son cosas repetitivas
 * hay que automatizarlo… trabajamos con un público masivo… que se envíe por nuestro propio WhatsApp».
 *
 * Lo que hace esta pieza, en cada vuelta de la hora (después de `revisarCuentasTrabadas`):
 * 1. Abre UN caso por conductor trabado y lo CIERRA SOLO cuando deja de estar trabado («destrabado»).
 * 2. Le avisa UNA vez por el WhatsApp oficial de Divoox (el mismo número de Camila y de los códigos),
 *    con el mensaje de SU causa y el paso exacto, en su idioma, firmado por el equipo de Divoox:
 *    - si nos escribió en las últimas 24 horas, como mensaje de sesión (texto libre, sin costo);
 *    - si no, con su plantilla de utilidad aprobada por Meta (`divoox_driver_trabada_*`);
 *    - mientras Meta no la apruebe, con la plantilla «te falta» que ya está aprobada;
 *    - y si no hay WhatsApp posible, con un aviso en Divoox Driver.
 *    Si responde, la conversación sigue con Camila (el aviso queda en su hilo).
 * 3. Si a las 24 horas sigue igual, un segundo y ÚLTIMO aviso. Otras 24 horas después pasa a
 *    «Necesita a una persona», que es lo único que el equipo mira (y lo único que cuenta el menú).
 * 4. Sin camino para avisarle (no confirmó su celular por WhatsApp y no tiene la app con avisos), o
 *    con un viaje abierto que solo el equipo puede cerrar, pasa a una persona de una vez.
 *
 * Topes: 2 avisos por caso, 1 por día por persona (contando los «te falta»), y los de siempre del
 * WhatsApp (consentimiento, baja, presupuesto diario, país, plantilla aprobada). Nunca SMS.
 *
 * Sin IA a propósito: la causa sale de datos exactos (ofertas vencidas, aparatos, versión de la app),
 * y lo que la persona responde lo lee Camila, que ya tiene su guard de modelos y su tope de gasto.
 *
 * Qué NO tocar: el índice único de `trabadas_seguimiento` (un caso abierto por conductor), el evento
 * `trabada:<caso>:<n>` (es lo que impide mandar dos veces el mismo aviso) ni el orden «apartar antes
 * de mandar». Regla de la nube: una vuelta sin nada que hacer no escribe nada.
 */

/** Cuántos avisos salen como mucho en una vuelta (los demás, en la siguiente). */
export const LOTE_AVISOS_TRABADA = 40;
/** Horas que un caso espera un camino temporalmente cerrado (tope del día, fallo de Meta) antes de pasar a una persona. */
export const HORAS_SIN_PODER_AVISAR = 48;

const AVISO_DE_CAUSA: Record<CausaTrabada, NombreAviso> = {
  viaje_trabado: AVISO.trabadaViaje,
  ofertas_sin_respuesta: AVISO.trabadaSolicitudes,
  app_vieja: AVISO.trabadaActualiza,
  sin_avisos: AVISO.trabadaAvisos,
  nunca_conectado: AVISO.trabadaConectate,
  sin_conectarse: AVISO.trabadaSinConexion,
};

/** Lo mismo, dicho dentro de la plantilla «te falta» ya aprobada (su {{2}}), mientras Meta aprueba las propias. */
const FALTA_DE_CAUSA: Record<CausaTrabada, { clave: FaltaWhatsapp; es: string; en: string }> = {
  viaje_trabado: {
    clave: 'trabada_viaje',
    es: 'cerrar el viaje que tienes abierto desde hace horas',
    en: 'close the trip that has been open for hours',
  },
  ofertas_sin_respuesta: {
    clave: 'trabada_solicitudes',
    es: 'permitir las notificaciones con sonido y volver a conectarte, porque varias solicitudes vencieron sin respuesta',
    en: 'allow notifications with sound and go online again, because several requests expired with no answer',
  },
  app_vieja: {
    clave: 'trabada_actualiza',
    es: 'actualizar la app Divoox Driver en la tienda de tu celular',
    en: 'update the Divoox Driver app in your phone’s store',
  },
  sin_avisos: {
    clave: 'trabada_avisos',
    es: 'permitir las notificaciones de Divoox Driver en tu celular',
    en: 'allow Divoox Driver notifications on your phone',
  },
  nunca_conectado: {
    clave: 'trabada_conectate',
    es: 'permitir la ubicación y las notificaciones y tocar «Conectarse»',
    en: 'allow location and notifications and tap “Go online”',
  },
  sin_conectarse: {
    clave: 'trabada_sin_conexion',
    es: 'volver a conectarte, porque hace varios días que no registramos una conexión tuya',
    en: 'go online again, because we haven’t seen you online in the last few days',
  },
};

const TITULO_APP = { es: 'Tu cuenta de conductor', en: 'Your driver account' } as const;

/**
 * La causa que decide el mensaje, por reglas (sin IA). El viaje abierto va primero (lo frena todo);
 * con la app vieja nada más sirve hasta actualizar; quien nunca se conectó recibe el arranque
 * completo (ubicación, avisos y «Conectarse»); después los avisos apagados, las solicitudes vencidas
 * y, al final, los días sin conectarse.
 */
export function causaPrincipal(motivos: readonly MotivoTrabada[], vieja: boolean): CausaTrabada {
  const m = new Set(motivos);
  if (m.has('viaje_trabado')) return 'viaje_trabado';
  if (vieja) return 'app_vieja';
  if (m.has('nunca_conectado')) return 'nunca_conectado';
  if (m.has('sin_avisos')) return 'sin_avisos';
  if (m.has('ofertas_sin_respuesta')) return 'ofertas_sin_respuesta';
  return 'sin_conectarse';
}

const primerNombre = (nombre: string) =>
  (nombre.trim().split(/\s+/)[0] || nombre.trim()).slice(0, 30);

/** El texto exacto del aviso de una causa (el de su plantilla: sesión, plantilla y app dicen lo mismo). */
export function textoAvisoTrabada(causa: CausaTrabada, nombre: string, idioma: 'es' | 'en') {
  return textoAviso(plantillaAviso(AVISO_DE_CAUSA[causa], idioma), [primerNombre(nombre)]);
}

type Seguimiento = {
  id: string;
  conductor_id: string;
  estado: EstadoCasoTrabada;
  avisos: number;
  abierto_en: string;
  ultimo_aviso_en: string | null;
};

type Permiso = { ok: boolean; motivo: string | null; para: string | null; pais?: string | null };
type Gente = { id: string; nombre: string; idioma: string | null; rol: string };

const sqlFecha = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');
const horasDesde = (desde: string, ahora: Date) =>
  (ahora.getTime() - new Date(`${desde.replace(' ', 'T')}Z`).getTime()) / 3_600_000;

/** Nunca por WhatsApp: pidió la baja, o es una cuenta nuestra o de la revisión de las tiendas. */
const WHATSAPP_VETADO = new Set(['baja', 'cuenta_interna', 'zona_revision']);

export type ResultadoAviso = {
  via: ViaAvisoTrabada | null;
  /** Sin vía: ¿vale la pena volver a intentar en la próxima vuelta? */
  temporal: boolean;
};

/**
 * Manda UN aviso por el mejor camino que haya. El orden: sesión de WhatsApp → plantilla propia →
 * plantilla «te falta» → aviso en la app. Nunca lanza.
 */
async function avisar(
  env: Env,
  db: D1Database,
  p: {
    caso: string;
    numero: number;
    causa: CausaTrabada;
    persona: Gente;
    zonaId: string | null;
    permiso: Permiso | undefined;
    tieneApp: boolean;
    ahora: Date;
  },
): Promise<ResultadoAviso> {
  const idioma: 'es' | 'en' = p.persona.idioma === 'en' ? 'en' : 'es';
  const aviso = AVISO_DE_CAUSA[p.causa];
  const texto = textoAvisoTrabada(p.causa, p.persona.nombre, idioma);
  const evento = `trabada:${p.caso}:${p.numero}`;
  let temporal = false;
  let salio = false;
  try {
    if (!WHATSAPP_VETADO.has(p.permiso?.motivo ?? '')) {
      // 1. Dentro de la ventana de 24 horas: mensaje de sesión (texto libre), sin plantilla.
      const abierta = await db
        .prepare(
          `SELECT c.id FROM camila_personas c WHERE c.usuario_id = ?
              AND EXISTS (SELECT 1 FROM camila_mensajes m WHERE m.persona_id = c.id AND m.canal = 'whatsapp'
                            AND m.autor = 'persona' AND m.creado_en > datetime('now', '-24 hours'))`,
        )
        .bind(p.persona.id)
        .first<{ id: string }>();
      if (abierta) {
        // Se aparta ANTES de mandar (el mismo índice único de los avisos): un reintento no manda dos.
        const fila = nuevoId();
        const apartado = await db
          .prepare(
            `INSERT OR IGNORE INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, estado, detalle, texto)
             VALUES (?, ?, ?, ?, ?, 'enviando', '{"sesion":true}', ?)`,
          )
          .bind(fila, p.persona.id, aviso, CANAL_AVISO, evento, texto.slice(0, 1000))
          .run();
        if (!apartado.meta.changes) salio = true;
        else {
          const camila = await personaPorId(db, abierta.id);
          const r = camila
            ? await enviarPorCanal(env, db, camila, 'whatsapp', texto)
            : { enviado: false, motivo: 'sin_ficha' };
          if (r.enviado) {
            salio = true;
            await db
              .prepare("UPDATE rezagados_mensajes SET estado = 'enviado' WHERE id = ?")
              .bind(fila)
              .run();
          } else {
            // No salió por sesión: la fila se suelta para que la plantilla pueda apartar la suya.
            await db.prepare('DELETE FROM rezagados_mensajes WHERE id = ?').bind(fila).run();
          }
        }
      }
      // 2. Fuera de la ventana: la plantilla propia, aprobada por Meta como utilidad.
      if (!salio) {
        const r = await avisarPorWhatsapp(env, db, {
          usuarioId: p.persona.id,
          aviso,
          evento,
          zonaId: p.zonaId,
          valores: () => [primerNombre(p.persona.nombre)],
        });
        if (r === 'enviado' || r === 'repetido') salio = true;
        else if (r === 'tope' || r === 'fallido') temporal = true;
        else if (r === 'plantilla_no_aprobada') {
          // 3. Mientras Meta la aprueba: la plantilla «te falta», que ya funciona hoy.
          const falta = FALTA_DE_CAUSA[p.causa];
          const f = await enviarFaltaFijaAuto(
            env,
            db,
            {
              id: p.persona.id,
              nombre: p.persona.nombre,
              idioma,
              pais: p.permiso?.pais ?? null,
              rol: p.persona.rol,
            },
            { clave: falta.clave, texto: falta[idioma] },
            p.ahora,
          );
          if (f.resultado?.estado === 'enviado') salio = true;
          else if (
            f.resultado?.estado === 'fallido' ||
            f.evaluacion.motivo === 'ya_hoy' ||
            f.evaluacion.motivo === 'tope_diario'
          )
            temporal = true;
        }
      }
    }
    if (salio) {
      // Queda en su hilo de Camila: si responde, ella sabe de qué se le habló.
      try {
        const camila = await personaDeUsuario(db, p.persona.id);
        await sentenciaMensaje(db, {
          personaId: camila.id,
          canal: 'whatsapp',
          autor: 'camila',
          texto,
          herramienta: 'aviso_trabada',
        }).run();
      } catch (e) {
        console.error('trabadas auto: el aviso no quedó en el hilo de Camila', String(e));
      }
      return { via: 'whatsapp', temporal: false };
    }
    // 4. Sin WhatsApp posible: el aviso dentro de Divoox Driver (si tiene un celular con avisos).
    if (p.tieneApp) {
      await notificar(env, db, { id: p.persona.id, app: 'repartidor' }, (i) => ({
        titulo: TITULO_APP[i === 'en' ? 'en' : 'es'],
        cuerpo: textoAvisoTrabada(p.causa, p.persona.nombre, i === 'en' ? 'en' : 'es'),
        datos: { tipo: 'cuenta_trabada' },
      }));
      return { via: 'app', temporal: false };
    }
  } catch (e) {
    console.error('trabadas auto: el aviso no salió', p.persona.id, String(e));
    temporal = true;
  }
  return { via: null, temporal };
}

export type ResumenSeguimiento = {
  /** Casos abiertos al terminar la vuelta. */
  abiertos: number;
  nuevos: number;
  destrabados: number;
  avisados: number;
  aPersona: number;
};

/**
 * La vuelta de cada hora. Lee las cuentas trabadas abiertas y los casos; cierra, abre, avisa y pasa
 * a una persona según toque.
 */
export async function seguirTrabadas(
  env: Env | undefined,
  db: D1Database,
  o: { ahora?: Date } = {},
): Promise<ResumenSeguimiento> {
  const ahora = o.ahora ?? new Date();
  const [ajustes, { results: trabadas }, { results: casos }] = await Promise.all([
    leerAjustesTrabadas(db),
    db
      .prepare(
        'SELECT conductor_id, motivo, zona_id FROM cuentas_trabadas WHERE resuelta_en IS NULL LIMIT 3000',
      )
      .all<{ conductor_id: string; motivo: MotivoTrabada; zona_id: string | null }>(),
    db
      .prepare(
        `SELECT id, conductor_id, estado, avisos, abierto_en, ultimo_aviso_en
           FROM trabadas_seguimiento WHERE cerrado_en IS NULL LIMIT 3000`,
      )
      .all<Seguimiento>(),
  ]);
  const de = new Map<string, { motivos: MotivoTrabada[]; zona: string | null }>();
  for (const t of trabadas) {
    const c = de.get(t.conductor_id) ?? { motivos: [], zona: t.zona_id };
    c.motivos.push(t.motivo);
    de.set(t.conductor_id, c);
  }
  const r: ResumenSeguimiento = {
    abiertos: 0,
    nuevos: 0,
    destrabados: 0,
    avisados: 0,
    aPersona: 0,
  };

  // 1. Se destrabó: el caso se cierra solo.
  const cerrar = casos.filter((c) => !de.has(c.conductor_id)).map((c) => c.id);
  for (let i = 0; i < cerrar.length; i += 50) {
    await db
      .prepare(
        `UPDATE trabadas_seguimiento SET estado = 'destrabado', cerrado_en = ?1
          WHERE cerrado_en IS NULL AND id IN (SELECT value FROM json_each(?2))`,
      )
      .bind(sqlFecha(ahora), JSON.stringify(cerrar.slice(i, i + 50)))
      .run();
  }
  r.destrabados = cerrar.length;

  // 2. Trabado y sin caso: se abre (en fila para su aviso).
  const vivos = casos.filter((c) => de.has(c.conductor_id));
  const conCaso = new Set(vivos.map((c) => c.conductor_id));
  for (const [id, t] of de) {
    if (conCaso.has(id)) continue;
    const caso: Seguimiento = {
      id: nuevoId(),
      conductor_id: id,
      estado: 'en_espera',
      avisos: 0,
      abierto_en: sqlFecha(ahora),
      ultimo_aviso_en: null,
    };
    const hecho = await db
      .prepare(
        `INSERT OR IGNORE INTO trabadas_seguimiento (id, conductor_id, zona_id, causa, abierto_en)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(caso.id, id, t.zona, causaPrincipal(t.motivos, false), caso.abierto_en)
      .run();
    if (!hecho.meta.changes) continue;
    vivos.push(caso);
    r.nuevos++;
  }
  r.abiertos = vivos.length;
  if (!ajustes.avisos || !env) return r;

  // La inactividad sola no prueba una avería. Conservamos los dos avisos y el caso abierto.
  const observados = new Set<string>();
  const { habilitada } = await import('./camila/inteligencia');
  if (vivos.length && (await habilitada(db))) {
    const { enObservacion } = await import('./camila/resolucion');
    const { results: ayuda } = await db
      .prepare(
        `SELECT s.conductor_id id FROM trabadas_seguimiento s
      WHERE s.cerrado_en IS NULL AND s.avisos=2 AND (
        s.porque IN ('viaje','sin_canal') OR EXISTS(SELECT 1 FROM tickets t WHERE t.usuario_id=s.conductor_id AND t.estado='abierto')
        OR EXISTS(SELECT 1 FROM camila_personas p WHERE p.usuario_id=s.conductor_id AND (
          EXISTS(SELECT 1 FROM camila_casos c WHERE c.persona_id=p.id AND c.estado='abierto')
          OR EXISTS(SELECT 1 FROM camila_mensajes m WHERE m.persona_id=p.id AND m.autor='persona'
           AND m.creado_en>=s.abierto_en AND COALESCE(m.herramienta,'')<>'sin_respuesta'))))`,
      )
      .all<{ id: string }>();
    const conAyuda = new Set(ayuda.map((x) => x.id));
    const recuperar: string[] = [];
    for (const caso of vivos) {
      if (
        !enObservacion(
          de.get(caso.conductor_id)?.motivos ?? [],
          conAyuda.has(caso.conductor_id),
          caso.avisos,
        )
      )
        continue;
      observados.add(caso.id);
      if (caso.estado === 'necesita_persona') recuperar.push(caso.id);
    }
    if (recuperar.length)
      await db
        .prepare(
          `UPDATE trabadas_seguimiento SET estado='avisado',porque=NULL
      WHERE id IN(SELECT value FROM json_each(?)) AND cerrado_en IS NULL AND porque='sin_cambio' AND avisos=2
      AND NOT EXISTS(SELECT 1 FROM cuentas_trabadas c WHERE c.conductor_id=trabadas_seguimiento.conductor_id AND c.resuelta_en IS NULL AND c.motivo NOT IN ('sin_conectarse','nunca_conectado'))`,
        )
        .bind(JSON.stringify(recuperar.slice(0, 20)))
        .run();
  }
  // 3. A quién le toca algo ahora (lo más viejo primero).
  const pasoElDia = (c: Seguimiento) =>
    !c.ultimo_aviso_en || horasDesde(c.ultimo_aviso_en, ahora) >= HORAS_ENTRE_AVISOS_TRABADA;
  const pendientes = vivos
    .filter((c) => c.estado !== 'necesita_persona' && !observados.has(c.id) && pasoElDia(c))
    .sort((a, b) => a.abierto_en.localeCompare(b.abierto_en));
  const aPersona = async (c: Seguimiento, porque: PorqueNecesitaPersona) => {
    await db
      .prepare(
        "UPDATE trabadas_seguimiento SET estado = 'necesita_persona', porque = ? WHERE id = ? AND cerrado_en IS NULL",
      )
      .bind(porque, c.id)
      .run();
    r.aPersona++;
  };
  // Dos avisos y sigue igual un día después: a una persona.
  for (const c of pendientes.filter((x) => x.avisos >= MAX_AVISOS_TRABADA))
    await aPersona(c, 'sin_cambio');
  const candidatos = pendientes.filter((c) => c.avisos < MAX_AVISOS_TRABADA);
  const { ausencias } = await import('./camila/inteligencia');
  const pausados = await ausencias(
    db,
    candidatos.map((c) => c.conductor_id),
  );
  const porAvisar = candidatos
    .filter(
      (c) =>
        !pausados.has(c.conductor_id) ||
        new Set(de.get(c.conductor_id)?.motivos).has('viaje_trabado'),
    )
    .slice(0, LOTE_AVISOS_TRABADA);
  if (!porAvisar.length) return r;

  const ids = porAvisar.map((c) => c.conductor_id);
  const lista = JSON.stringify(ids);
  const desde = sqlFecha(new Date(ahora.getTime() - HORAS_ENTRE_AVISOS_TRABADA * 3_600_000));
  const [permisos, { results: gente }, { results: aparatos }, { results: recientes }] =
    await Promise.all([
      consentimientos(db, ids),
      db
        .prepare(
          'SELECT id, nombre, idioma, rol FROM usuarios WHERE id IN (SELECT value FROM json_each(?))',
        )
        .bind(lista)
        .all<Gente>(),
      db
        .prepare(
          `SELECT usuario_id AS id, COUNT(*) AS n FROM dispositivos
            WHERE activo = 1 AND (app IS NULL OR app = 'repartidor')
              AND usuario_id IN (SELECT value FROM json_each(?)) GROUP BY usuario_id`,
        )
        .bind(lista)
        .all<{ id: string; n: number }>(),
      // Uno por día por persona: otro caso suyo, o un «te falta», en las últimas 24 horas.
      db
        .prepare(
          `SELECT conductor_id AS id FROM trabadas_seguimiento
            WHERE ultimo_aviso_en > ?1 AND conductor_id IN (SELECT value FROM json_each(?2))
           UNION
           SELECT usuario_id AS id FROM rezagados_mensajes
            WHERE canal = 'whatsapp' AND creado_en > ?1 AND estado IN ('enviado', 'entregado', 'leido')
              AND usuario_id IN (SELECT value FROM json_each(?2))`,
        )
        .bind(desde, lista)
        .all<{ id: string }>(),
    ]);
  const quien = new Map(gente.map((g) => [g.id, g]));
  const conApp = new Set(aparatos.filter((a) => Number(a.n) > 0).map((a) => a.id));
  const yaHoy = new Set(recientes.map((x) => x.id));

  for (const c of porAvisar) {
    const persona = quien.get(c.conductor_id);
    const t = de.get(c.conductor_id);
    if (!persona || !t || yaHoy.has(c.conductor_id)) continue;
    const causa = causaPrincipal(t.motivos, await appVieja(env, db, c.conductor_id));
    const res = await avisar(env, db, {
      caso: c.id,
      numero: c.avisos + 1,
      causa,
      persona,
      zonaId: t.zona,
      permiso: permisos.get(c.conductor_id),
      tieneApp: conApp.has(c.conductor_id),
      ahora,
    });
    if (res.via) {
      // Un viaje abierto solo lo cierra el equipo: avisado y, de una vez, a una persona.
      const persona2 = causa === 'viaje_trabado';
      await db
        .prepare(
          `UPDATE trabadas_seguimiento SET avisos = avisos + 1, via = ?, causa = ?, ultimo_aviso_en = ?,
                  estado = ?, porque = ? WHERE id = ? AND cerrado_en IS NULL`,
        )
        .bind(
          res.via,
          causa,
          sqlFecha(ahora),
          persona2 ? 'necesita_persona' : 'avisado',
          persona2 ? 'viaje' : null,
          c.id,
        )
        .run();
      r.avisados++;
      if (persona2) r.aPersona++;
      continue;
    }
    if (causa === 'viaje_trabado') await aPersona(c, 'viaje');
    else if (!res.temporal || horasDesde(c.abierto_en, ahora) >= HORAS_SIN_PODER_AVISAR)
      // No hay por dónde avisarle solo (o lleva dos días sin poder): que lo llame una persona.
      await aPersona(c, c.avisos ? 'sin_cambio' : 'sin_canal');
  }
  return r;
}

/** «Volver a revisar» y las acciones del panel: si ya no está trabado, su caso se cierra ahora. */
export async function cerrarCasoSiDestrabado(db: D1Database, conductorId: string) {
  await db
    .prepare(
      `UPDATE trabadas_seguimiento SET estado = 'destrabado', cerrado_en = datetime('now')
        WHERE conductor_id = ?1 AND cerrado_en IS NULL
          AND NOT EXISTS (SELECT 1 FROM cuentas_trabadas t WHERE t.conductor_id = ?1 AND t.resuelta_en IS NULL)`,
    )
    .bind(conductorId)
    .run();
}

export type CasoTrabada = {
  estado: EstadoCasoTrabada;
  avisos: number;
  via: ViaAvisoTrabada | null;
  porque: PorqueNecesitaPersona | null;
  ultimoAvisoEn: string | null;
};

/** El caso de quien todavía no tiene fila (recién detectado): en fila para su aviso. */
export const CASO_EN_FILA: CasoTrabada = {
  estado: 'en_espera',
  avisos: 0,
  via: null,
  porque: null,
  ultimoAvisoEn: null,
};

export type Destrabada = {
  conductorId: string;
  nombre: string;
  zona: string;
  cerradoEn: string;
  avisos: number;
  via: ViaAvisoTrabada | null;
};

/** Los casos que se cerraron solos en los últimos 7 días (solo lee; `filtro` = el alcance de quien mira). */
export async function listarDestrabadas(
  db: D1Database,
  filtro: { zonas?: readonly string[]; sql?: string; valores?: unknown[] } = {},
): Promise<Destrabada[]> {
  const porZona = filtro.zonas ? ' AND t.zona_id IN (SELECT value FROM json_each(?))' : '';
  const { results } = await db
    .prepare(
      `SELECT t.conductor_id, u.nombre, COALESCE(z.nombre, '') AS zona, t.cerrado_en, t.avisos, t.via
         FROM trabadas_seguimiento t JOIN usuarios u ON u.id = t.conductor_id
         LEFT JOIN zonas z ON z.id = t.zona_id
        WHERE t.cerrado_en > datetime('now', '-7 days') AND t.estado = 'destrabado'${porZona}${filtro.sql ?? ''}
        ORDER BY t.cerrado_en DESC LIMIT 100`,
    )
    .bind(...(filtro.zonas ? [JSON.stringify(filtro.zonas)] : []), ...(filtro.valores ?? []))
    .all<{
      conductor_id: string;
      nombre: string;
      zona: string;
      cerrado_en: string;
      avisos: number;
      via: ViaAvisoTrabada | null;
    }>();
  return results.map((f) => ({
    conductorId: f.conductor_id,
    nombre: f.nombre,
    zona: f.zona,
    cerradoEn: f.cerrado_en,
    avisos: Number(f.avisos),
    via: f.via,
  }));
}

/**
 * El número del menú (C-TRABADAS-AUTO): SOLO los que necesitan a una persona. Con los avisos
 * automáticos apagados, todos (nadie más les va a escribir). En SQL, para el tablero: `t` =
 * cuentas_trabadas.
 */
export const SQL_TRABADA_NECESITA_PERSONA = `(
  COALESCE((SELECT json_extract(c.valor, '$.avisos') FROM config c WHERE c.clave = 'trabadas_auto'), 1) = 0
  OR EXISTS (SELECT 1 FROM trabadas_seguimiento s WHERE s.conductor_id = t.conductor_id
               AND s.cerrado_en IS NULL AND s.estado = 'necesita_persona'))`;

export type Comprobacion = {
  /** Conductores con algo abierto hoy. */
  total: number;
  /** A cuántos les saldría el aviso solo, y por dónde. */
  porWhatsapp: number;
  porApp: number;
  /** Los que van directo a una persona (sin camino para avisarles, o con un viaje abierto). */
  aPersona: number;
};

/**
 * La comprobación: con las cuentas trabadas de AHORA, a cuántos les llegaría el aviso solo y por
 * dónde. Solo lee (tres lecturas); no manda ni escribe nada.
 */
export async function comprobarTrabadas(
  db: D1Database,
  filtro: { sql?: string; valores?: unknown[] } = {},
): Promise<Comprobacion> {
  const { results } = await db
    .prepare(
      `SELECT t.conductor_id AS id, MAX(t.motivo = 'viaje_trabado') AS viaje,
              (SELECT COUNT(*) FROM dispositivos x WHERE x.usuario_id = t.conductor_id AND x.activo = 1
                  AND (x.app IS NULL OR x.app = 'repartidor')) AS aparatos
         FROM cuentas_trabadas t WHERE t.resuelta_en IS NULL${filtro.sql ?? ''}
        GROUP BY t.conductor_id LIMIT 3000`,
    )
    .bind(...(filtro.valores ?? []))
    .all<{ id: string; viaje: number; aparatos: number }>();
  const permisos = await consentimientos(
    db,
    results.map((f) => f.id),
  );
  const r: Comprobacion = { total: results.length, porWhatsapp: 0, porApp: 0, aPersona: 0 };
  for (const f of results) {
    if (permisos.get(f.id)?.ok) r.porWhatsapp++;
    else if (Number(f.aparatos) > 0) r.porApp++;
    else r.aPersona++;
  }
  return r;
}
