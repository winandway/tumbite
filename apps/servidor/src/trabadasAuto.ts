import { contarEnTodas } from './topesGlobales';
import {
  marcaPermiso,
  alertasReportadas,
  contextoDriver,
  enHorario,
  reservarTurno,
} from './camila/pilotoDriver';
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
import { encendidoEn, leerAjustesAvisos, CANAL_AVISO, avisarPorWhatsapp } from './avisosWhatsapp';
import { enviarPorCanal } from './camila/canales';
import { personaDeUsuario, personaPorId, sentenciaMensaje } from './camila/memoria';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { leerAjustesTrabadas } from './trabadasAjustes';
import { appVieja, consentimientos, hayMinimaDriver } from './whatsappFalta';
import { AVISO, type NombreAviso, plantillaAviso, textoAviso } from './whatsappPlantillasAvisos';

/**
 * C-TRABADAS-AUTO (11 dic 2026, orden de Richard por Gerencia) — todos los países.
 *
 * Lo que pasaba: «Cuentas trabadas» detectaba bien a los conductores que pueden trabajar y no
 * trabajan (62 ese día, casi todos en Puerto Ordaz y San Félix), pero el aviso era a mano: Richard
 * escribía uno por uno desde su WhatsApp de empresa. Sus palabras: «todo lo que son cosas repetitivas
 * hay que automatizarlo… trabajamos con un público masivo… que se envíe por nuestro propio WhatsApp».
 *
 * C-CAMILA-PILOTO-DRIVER. Se observa la inactividad. Solo un indicio técnico comprobado
 * admite un aviso, y solo actividad nueva con la misma falla permite reconsiderarlo.
 * Sin campañas, sin plantillas de registro ni teléfono personal. El viaje abierto va al equipo.
 *
 * Qué NO tocar: el índice único de `trabadas_seguimiento` (un caso abierto por conductor), el evento
 * `trabada:<caso>:<n>` (es lo que impide mandar dos veces el mismo aviso) ni el orden «apartar antes
 * de mandar». Regla de la nube: una vuelta sin nada que hacer no escribe nada.
 */

/** Cuántos avisos salen como mucho en una vuelta (los demás, en la siguiente). */
export const LOTE_AVISOS_TRABADA = 40;
/** Horas que un caso espera un camino temporalmente cerrado (tope del día, fallo de Meta) antes de pasar a una persona. */
export const HORAS_SIN_PODER_AVISAR = 48;

/** C-TRABADAS-FOTO-Y-OTRO: cuántos casos vuelven a la fila de avisos como mucho en una vuelta. */
export const LOTE_VUELVEN_A_LA_FILA = 20;

const TITULO_APP = { es: 'Tu cuenta de conductor', en: 'Your driver account' } as const;
/**
 * C-VEHICULO-SIN-FOTOS: «vehículo sin fotos» no tiene aviso automático de trabadas (su recordatorio es
 * el del registro, con su interruptor por ciudad): el tipo lo deja fuera, así no puede salir uno.
 */
export type CausaConAviso = Exclude<CausaTrabada, 'vehiculo_sin_fotos'>;
const AVISO_DE_CAUSA: Record<CausaConAviso, NombreAviso> = {
  viaje_trabado: AVISO.trabadaViaje,
  ofertas_sin_respuesta: AVISO.trabadaSolicitudes,
  app_vieja: AVISO.trabadaActualiza,
  sin_avisos: AVISO.trabadaAvisos,
  nunca_conectado: AVISO.trabadaConectate,
  sin_conectarse: AVISO.trabadaSinConexion,
};

/**
 * La causa que decide el mensaje, por reglas (sin IA). El viaje abierto va primero (lo frena todo);
 * con la app vieja nada más sirve hasta actualizar; quien nunca se conectó recibe el arranque
 * completo (ubicación, avisos y «Conectarse»); después los avisos apagados, las solicitudes vencidas
 * y, al final, los días sin conectarse.
 */
/** C-VEHICULO-SIN-FOTOS: el vehículo sin fotos es lo único que tiene este conductor. */
export const soloVehiculoSinFotos = (motivos: readonly MotivoTrabada[]) =>
  motivos.length > 0 && motivos.every((x) => x === 'vehiculo_sin_fotos');

export function causaPrincipal(motivos: readonly MotivoTrabada[], vieja: boolean): CausaTrabada {
  // C-VEHICULO-SIN-FOTOS: manda solo cuando es lo ÚNICO que tiene. Con cualquier otro motivo (ya puede
  // trabajar y se trabó por otra cosa) el caso sigue su camino de siempre, con sus avisos.
  if (soloVehiculoSinFotos(motivos)) return 'vehiculo_sin_fotos';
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
export function textoAvisoTrabada(causa: CausaConAviso, nombre: string, idioma: 'es' | 'en') {
  return textoAviso(plantillaAviso(AVISO_DE_CAUSA[causa], idioma), [primerNombre(nombre)]);
}

type Seguimiento = {
  id: string;
  conductor_id: string;
  estado: EstadoCasoTrabada;
  porque: PorqueNecesitaPersona | null;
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
 * aviso en la app. Nunca lanza.
 */
async function avisar(
  env: Env,
  db: D1Database,
  p: {
    caso: string;
    numero: number;
    causa: CausaConAviso;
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
    if (p.permiso?.ok && p.permiso.para && !WHATSAPP_VETADO.has(p.permiso.motivo ?? '')) {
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
        const config = await leerAjustesAvisos(db);
        const n = await contarEnTodas(
          env,
          db,
          "SELECT COUNT(*) AS n FROM rezagados_mensajes WHERE canal=? AND creado_en>=date('now') AND estado<>'sin_destino'",
          CANAL_AVISO,
        );
        if (n >= config.topeDiario || (n + 1) * config.costoUsd > config.presupuestoDiaUsd)
          return { via: null, temporal: true };
        // Se aparta ANTES de mandar (el mismo índice único de los avisos): un reintento no manda dos.
        const fila = nuevoId();
        const apartado = await db
          .prepare(
            `INSERT OR IGNORE INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, estado, detalle, texto)
             VALUES (?, ?, ?, ?, ?, 'enviando', '{"sesion":true}', ?)`,
          )
          .bind(fila, p.persona.id, aviso, CANAL_AVISO, evento, texto.slice(0, 1000))
          .run();
        if (!apartado.meta.changes) return { via: null, temporal: false };
        else {
          const camila = await personaPorId(db, abierta.id);
          const r = camila
            ? await enviarPorCanal(
                env,
                db,
                { ...camila, telefono: p.permiso.para },
                'whatsapp',
                texto,
              )
            : { enviado: false, motivo: 'sin_ficha' };
          if (r.enviado) {
            salio = true;
            await db
              .prepare("UPDATE rezagados_mensajes SET estado = 'enviado' WHERE id = ?")
              .bind(fila)
              .run();
          } else {
            await db
              .prepare("UPDATE rezagados_mensajes SET estado='fallido' WHERE id=?")
              .bind(fila)
              .run();
            return { via: null, temporal: false };
          }
        }
      }
      // 2. Fuera de la ventana: la plantilla propia, aprobada por Meta como utilidad.
      if (!salio) {
        const r = await avisarPorWhatsapp(env, db, {
          usuarioId: p.persona.id,
          destinoAutorizado: p.permiso.para,
          aviso,
          evento,
          zonaId: p.zonaId,
          valores: () => [primerNombre(p.persona.nombre)],
        });
        if (r === 'enviado') salio = true;
        else if (r === 'fallido' || r === 'repetido') return { via: null, temporal: false };
        else if (r === 'tope') temporal = true;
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
 * C-TRABADAS-FOTO-Y-OTRO (26 dic 2026): el camino de regreso. Un caso que fue a una persona porque solo
 * le faltaba la foto del vehículo (es el único que llega ahí sin «por qué») y que hoy está trabado por
 * otra cosa vuelve a la fila de avisos. Mientras el motivo de la foto siga abierto no se mueve: todavía
 * no puede trabajar, o la revisión de la hora no lo ha aclarado, y el aviso le diría algo falso.
 *
 * Los avisos de antes no se reinician: con alguno vuelve como «avisado», con su contador y la causa de
 * ese aviso, y siguen valiendo los topes (uno por día, dos por caso, el segundo solo con actividad nueva).
 *
 * Nunca pisa lo que una persona ya atiende: un contacto del Gerente de Zona, un mensaje o una atención
 * del equipo, un caso de Camila o un ticket abierto. Sin candidatos no consulta nada; sin cambios no
 * escribe. El filtro va dentro de la consulta para que los ya atendidos no gasten el tope.
 */
async function volverALaFila(
  db: D1Database,
  vivos: Seguimiento[],
  de: ReadonlyMap<string, { motivos: MotivoTrabada[] }>,
) {
  const candidatos = vivos.flatMap((c) => {
    const motivos = de.get(c.conductor_id)?.motivos ?? [];
    return c.estado === 'necesita_persona' &&
      c.porque === null &&
      motivos.length &&
      !motivos.includes('vehiculo_sin_fotos')
      ? [{ id: c.id, causa: causaPrincipal(motivos, false) }]
      : [];
  });
  if (!candidatos.length) return;
  const { results } = await db
    .prepare(
      `UPDATE trabadas_seguimiento SET estado = CASE WHEN avisos > 0 THEN 'avisado' ELSE 'en_espera' END,
              causa = CASE WHEN avisos > 0 THEN causa
                           ELSE (SELECT json_extract(j.value, '$.causa') FROM json_each(?1) j
                                  WHERE json_extract(j.value, '$.id') = trabadas_seguimiento.id) END
        WHERE id IN (
          SELECT s.id FROM json_each(?1) j
            JOIN trabadas_seguimiento s ON s.id = json_extract(j.value, '$.id')
           WHERE s.cerrado_en IS NULL AND s.estado = 'necesita_persona' AND s.porque IS NULL
             AND NOT EXISTS (SELECT 1 FROM cuentas_trabadas t
                               JOIN contactos_seguimiento_zona x ON x.incidente_id = t.id
                              WHERE t.conductor_id = s.conductor_id AND x.contactado_en >= s.abierto_en)
             AND NOT EXISTS (SELECT 1 FROM tickets k WHERE k.usuario_id = s.conductor_id AND k.estado = 'abierto')
             AND NOT EXISTS (SELECT 1 FROM camila_personas p WHERE p.usuario_id = s.conductor_id
                   AND (p.humano_hasta > datetime('now')
                        OR EXISTS (SELECT 1 FROM camila_casos cc WHERE cc.persona_id = p.id AND cc.estado = 'abierto')
                        OR EXISTS (SELECT 1 FROM camila_mensajes m WHERE m.persona_id = p.id
                                      AND m.autor = 'equipo' AND m.creado_en >= s.abierto_en)))
           ORDER BY s.abierto_en, s.id LIMIT ${LOTE_VUELVEN_A_LA_FILA})
        RETURNING id`,
    )
    .bind(JSON.stringify(candidatos))
    .all<{ id: string }>();
  const volvieron = new Set(results.map((f) => f.id));
  for (const c of vivos) if (volvieron.has(c.id)) c.estado = c.avisos ? 'avisado' : 'en_espera';
}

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
        `SELECT id, conductor_id, estado, porque, avisos, abierto_en, ultimo_aviso_en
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
      porque: null,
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
  // C-VEHICULO-SIN-FOTOS: guardó su vehículo sin la foto. No hay aviso automático de trabadas para
  // eso: el caso pasa de una vez a una persona (el equipo o su Gerente), con los avisos encendidos o
  // apagados. Solo escribe cuando cambia (una vez por caso). Sin «por qué»: esa columna tiene su lista
  // cerrada y el panel saca el texto del motivo (`detalleCasoTrabada`).
  // C-TRABADAS-FOTO-Y-OTRO: el «por qué» de un motivo que ya no tiene también se borra (con tope por
  // vuelta): así dice lo que le falta de verdad y puede volver a la fila cuando la foto deje de faltar.
  let porqueBorrados = 0;
  for (const c of vivos) {
    const motivos = de.get(c.conductor_id)?.motivos ?? [];
    if (!soloVehiculoSinFotos(motivos)) continue;
    const yaEstaba = c.estado === 'necesita_persona';
    if (yaEstaba && (c.porque === null || porqueBorrados++ >= LOTE_VUELVEN_A_LA_FILA)) continue;
    await db
      .prepare(
        "UPDATE trabadas_seguimiento SET estado = 'necesita_persona', porque = NULL WHERE id = ? AND cerrado_en IS NULL",
      )
      .bind(c.id)
      .run();
    c.estado = 'necesita_persona';
    c.porque = null;
    if (!yaEstaba) r.aPersona++;
  }
  await volverALaFila(db, vivos, de);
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
  // C-ACTUALIZAR-COMO-LOS-GRANDES: la mínima de Configuración cuenta igual que la variable.
  const conMinima = pendientes.length > 0 && (await hayMinimaDriver(env, db));
  const candidatos: Seguimiento[] = [];
  for (const c of pendientes) {
    if (c.avisos >= MAX_AVISOS_TRABADA) continue;
    const motivos = de.get(c.conductor_id)?.motivos ?? [];
    if (motivos.includes('viaje_trabado')) {
      await aPersona(c, 'viaje');
      continue;
    }
    // C-VEHICULO-SIN-FOTOS: aquí nunca sale un aviso solo (ya pasó a una persona, arriba).
    if (soloVehiculoSinFotos(motivos)) continue;
    if (!motivos.includes('sin_avisos') && !motivos.includes('ofertas_sin_respuesta')) continue;
    if (!conMinima && !motivos.includes('sin_avisos')) {
      if (horasDesde(c.abierto_en, ahora) >= 48) await aPersona(c, 'sin_cambio');
      continue;
    }
    candidatos.push(c);
  }
  const { ausencias } = await import('./camila/inteligencia');
  const pausados = await ausencias(
    db,
    candidatos.map((c) => c.conductor_id),
  );
  const elegibles = candidatos.filter((c) => !pausados.has(c.conductor_id));
  // Rotar lotes por turno para que ningún grupo monopolice la evaluación.
  const inicio =
    elegibles.length > LOTE_AVISOS_TRABADA
      ? (Math.floor(ahora.getTime() / 900000) % Math.ceil(elegibles.length / LOTE_AVISOS_TRABADA)) *
        LOTE_AVISOS_TRABADA
      : 0;
  const porAvisar = elegibles.slice(inicio, inicio + LOTE_AVISOS_TRABADA);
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
            WHERE canal IN ('whatsapp','whatsapp_aviso') AND creado_en > ?1 AND estado IN ('enviado', 'entregado', 'leido')
              AND usuario_id IN (SELECT value FROM json_each(?2))`,
        )
        .bind(desde, lista)
        .all<{ id: string }>(),
    ]);
  const quien = new Map(gente.map((g) => [g.id, g]));
  const conApp = new Set(aparatos.filter((a) => Number(a.n) > 0).map((a) => a.id));
  const yaHoy = new Set(recientes.map((x) => x.id));

  const ajustesWa = await leerAjustesAvisos(db);
  const suspendidas = await alertasReportadas(db);
  for (const c of porAvisar) {
    const persona = quien.get(c.conductor_id);
    const t = de.get(c.conductor_id);
    if (!persona || !t || yaHoy.has(c.conductor_id)) continue;
    const vieja = await appVieja(env, db, c.conductor_id);
    if (!vieja && !t.motivos.includes('sin_avisos')) {
      if (horasDesde(c.abierto_en, ahora) >= 48) await aPersona(c, 'sin_cambio');
      continue;
    }
    const causa = vieja ? 'app_vieja' : 'sin_avisos';
    const historial = await contextoDriver(db, c.conductor_id, c.id);
    if (!historial || historial.avisos !== c.avisos) continue;
    if (!vieja && historial.aparato) continue;
    const permiso = permisos.get(c.conductor_id);
    if (
      suspendidas.has(AVISO_DE_CAUSA[causa]) ||
      historial.pausa ||
      WHATSAPP_VETADO.has(permiso?.motivo ?? '') ||
      (c.avisos > 0 && (!historial.nuevaActividad || historial.anterior !== causa))
    ) {
      await aPersona(c, 'sin_cambio');
      continue;
    }
    if (!encendidoEn(ajustesWa, 'conductor', t.zona)) continue;
    const whatsapp =
      historial.permiso &&
      permiso?.ok &&
      permiso.para?.replace(/\D/g, '') === historial.permiso &&
      env.META_WHATSAPP_TOKEN &&
      env.META_WHATSAPP_PHONE_ID &&
      env.WHATSAPP_PROVEEDOR !== 'twilio';
    const app = historial.aparato && conApp.has(c.conductor_id);
    if (!whatsapp && !app) {
      await aPersona(c, 'sin_canal');
      continue;
    }
    if (!enHorario(historial.zona, ahora)) continue;
    if (!(await reservarTurno(env, db, ahora))) break;
    const res = await avisar(env, db, {
      caso: c.id,
      numero: c.avisos + 1,
      causa,
      persona,
      zonaId: t.zona,
      permiso: whatsapp ? permiso : undefined,
      tieneApp: app,
      ahora,
    });
    if (res.via) {
      await db
        .prepare(
          `UPDATE trabadas_seguimiento SET avisos = avisos + 1, via = ?, causa = ?, ultimo_aviso_en = ?,
                  estado = ?, porque = ? WHERE id = ? AND cerrado_en IS NULL AND avisos=?`,
        )
        .bind(res.via, causa, sqlFecha(ahora), 'avisado', null, c.id, c.avisos)
        .run();
      r.avisados++;

      continue;
    }
    if (!res.temporal || horasDesde(c.abierto_en, ahora) >= HORAS_SIN_PODER_AVISAR)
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
 (SELECT m.herramienta FROM camila_personas p JOIN camila_mensajes m ON m.persona_id=p.id JOIN usuarios u ON u.id=p.usuario_id WHERE p.usuario_id=t.conductor_id AND m.autor='persona' AND m.canal='whatsapp' AND m.herramienta GLOB 'permiso_driver_v1:*' AND ltrim(coalesce(p.telefono,u.telefono_canonico),'+')=ltrim(u.telefono_canonico,'+') AND m.creado_en>=u.telefono_verificado_en AND m.creado_en>datetime('now','-30 days') ORDER BY m.creado_en DESC,m.rowid DESC LIMIT 1) permiso,
              (SELECT COUNT(*) FROM dispositivos x WHERE x.usuario_id = t.conductor_id AND x.activo = 1
                  AND (x.app IS NULL OR x.app = 'repartidor')) AS aparatos
         FROM cuentas_trabadas t WHERE t.resuelta_en IS NULL AND t.motivo <> 'vehiculo_sin_fotos'${filtro.sql ?? ''}
        GROUP BY t.conductor_id LIMIT 3000`,
    )
    .bind(...(filtro.valores ?? []))
    .all<{ id: string; viaje: number; permiso: string | null; aparatos: number }>();
  const permisos = await consentimientos(
    db,
    results.map((f) => f.id),
  );
  const r: Comprobacion = { total: results.length, porWhatsapp: 0, porApp: 0, aPersona: 0 };
  for (const f of results) {
    const destino = permisos.get(f.id)?.para;
    if (destino && f.permiso && (await marcaPermiso(f.id, destino)) === f.permiso) r.porWhatsapp++;
    else if (Number(f.aparatos) > 0) r.porApp++;
    else r.aPersona++;
  }
  return r;
}
