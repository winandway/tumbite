import type { Env } from './env';
import { todosOmitidos } from './destinosDePruebas';
import { SQL_QUIEN_VA } from './panicoQuienVa';
import { SQL_BIEN_DESPUES } from './panicoRespuesta';
import { correosEquipo, smsEquipo } from './avisosEquipo';
import { baseCentral } from './celdas';
import { type Idioma, notificar } from './notificaciones';
import { zonaPara } from './rutas/zonas';
import { avisarLinea } from './lineas';
import { LINEAS_CON_JEFE_ACTIVAS } from '@tumbite/compartido';
import { enviarSms, telefonoE164 } from './sms';
import { cortoPanico } from './smsVenezuelaTextos';
import { conRespaldo } from './emergenciaColumnas';
import { enFranjaSql, recienteSql, senalSql, sinTomarSql } from './emergenciaEnCurso';
import { type Correr, correrSinMarca, sinFrenar } from './panicoSalida';
import { correoNoDePruebaSql } from './correosDePrueba';
import {
  type LugarPanico,
  edadDe,
  elegirLugar,
  sinLugar,
  textoLugar,
  textoOtra,
} from './ubicacionPanico';

/**
 * C-PANICO-ZONA (16 nov 2026, piloto de El Vigía y Tucaní; aplica a todos los países).
 *
 * Cuando un conductor, un repartidor o un pasajero toca el botón de pánico, además del correo al
 * equipo, le llega un SMS a la persona RESPONSABLE DE ESA ZONA (zonas.responsable_telefono, que se
 * carga en el superadmin): quién es, su teléfono, el enlace del mapa con su ubicación y el viaje o
 * pedido. Si ese teléfono es también el de una cuenta de Divoox con la app instalada, le llega
 * además el aviso al celular.
 *
 * El SMS de pánico sale a CUALQUIER país (también +58), aunque SMS_PREFIJOS no lo tenga: es la
 * única excepción (los demás SMS a Venezuela siguen apagados por costo). Nunca frena la operación.
 */
export const TIPO_SMS_PANICO = 'equipo_panico';
/** «Necesito ayuda» confirmado: cupo reservado, aparte del tope del día de los toques sin confirmar. */
export const TIPO_SMS_AYUDA = 'equipo_panico_ayuda';

export type Panico = {
  /** Quien tocó el botón (el envío queda registrado a su nombre en sms_enviados). */
  usuarioId: string;
  zonaId: string | null | undefined;
  rol: 'pasajero' | 'conductor' | 'repartidor';
  nombre: string;
  telefono: string | null | undefined;
  /** Dónde, con su antigüedad (C-EMERGENCIA-UBICACION-CON-HORA). */
  lugar?: LugarPanico;
  /** Una ubicación nueva de la MISMA alerta: se dice así, no como otra emergencia. */
  ubicacionNueva?: boolean;
  /** «viaje …» o «pedido …»; vacío si no estaba en ninguno. */
  referencia: string;
  /**
   * C-PANICO-INSISTE: el id de la emergencia (`emergencias_viaje` o `incidentes_repartidor`), para que
   * el aviso insista hasta que alguien lo abra o lo marque atendido.
   */
  panicoId?: string;
  /**
   * C-PANICO-CENTRAL: el que llama ya le mandó el SMS al equipo (la emergencia del repartidor y la del
   * viaje lo hacen siempre). Si la zona no tiene responsable, no se repite.
   */
  smsEquipoHecho?: boolean;
  /** El número de emergencias que la app YA abrió («911»). Se dice «abrió la llamada», nunca «llamó». */
  llamadaAbierta?: string | null;
  /** Contestó «Necesito ayuda»: el aviso al celular lo dice en el título. */
  pideAyuda?: boolean;
};

const ROL: Record<Panico['rol'], string> = {
  pasajero: 'el pasajero',
  conductor: 'el conductor',
  repartidor: 'el repartidor',
};
const ROL_EN: Record<Panico['rol'], string> = {
  pasajero: 'the rider',
  conductor: 'the driver',
  repartidor: 'the delivery driver',
};

/**
 * C-PANICO-INSISTE (24 nov 2026) — todos los países. El aviso de pánico al celular, en el idioma de
 * cada aparato, por el canal PROPIO de pánico (sonido fuerte y distinto, importancia máxima, atraviesa
 * «no molestar» donde el teléfono lo deja). Las apps de antes lo reciben por su canal de siempre.
 */
export function avisoPanico(p: Panico, zona: string | null, i: Idioma) {
  const quien = p.nombre || (i === 'en' ? 'no name' : 'sin nombre');
  const tel = p.telefono || (i === 'en' ? 'no phone' : 'sin teléfono');
  const lugar = p.lugar ?? sinLugar(p.rol);
  if (p.ubicacionNueva)
    return {
      titulo:
        i === 'en'
          ? `PANIC${zona ? ` in ${zona}` : ''}: new location`
          : `PÁNICO${zona ? ` en ${zona}` : ''}: ubicación nueva`,
      cuerpo:
        i === 'en'
          ? `Same alert from ${ROL_EN[p.rol]} ${quien} (phone ${tel}). Now: ${textoLugar(lugar, i)}`
          : `La misma alerta del ${p.rol} ${quien} (tel. ${tel}). Ahora: ${textoLugar(lugar, i)}`,
      canal: 'panico' as const,
      datos: { tipo: 'panico', ...(p.panicoId ? { panicoId: p.panicoId } : {}) },
    };
  const confirma = p.pideAyuda ? (i === 'en' ? ' · asks for help' : ' · pide ayuda') : '';
  return {
    titulo:
      i === 'en'
        ? zona
          ? `PANIC in ${zona}${confirma}`
          : 'PANIC: someone needs help'
        : zona
          ? `PÁNICO en ${zona}${confirma}`
          : 'PÁNICO: alguien pide ayuda',
    cuerpo:
      i === 'en'
        ? [
            `${ROL_EN[p.rol]} ${quien} (phone ${tel}) asked for help${p.llamadaAbierta ? ` and opened the call to ${p.llamadaAbierta}` : ''}.`,
            `Where: ${textoLugar(lugar, i)}.`,
            p.referencia ? `${p.referencia}.` : '',
            'Call them now.',
            textoOtra(lugar, i),
          ]
            .filter(Boolean)
            .join(' ')
        : textoPanico(p, zona ?? 'tu zona'),
    canal: 'panico' as const,
    datos: { tipo: 'panico', ...(p.panicoId ? { panicoId: p.panicoId } : {}) },
  };
}

/**
 * A quién le llega el pánico de una zona: su responsable (SMS a su teléfono y aviso a la cuenta con
 * ese número) o, si la zona no tiene responsable con teléfono, el EQUIPO CENTRAL (C-PANICO-CENTRAL):
 * las cuentas del equipo que reciben los avisos de «sistema».
 */
export async function destinosPanico(
  env: Env,
  db: D1Database,
  zonaId: string | null,
): Promise<{ zona: string | null; telefono: string | null; usuarios: string[]; central: boolean }> {
  const z = zonaId
    ? await db
        .prepare('SELECT nombre, responsable_telefono FROM zonas WHERE id = ?')
        .bind(zonaId)
        .first<{ nombre: string; responsable_telefono: string }>()
        .catch((e: unknown) => {
          console.error('pánico: no se pudo leer la zona', String(e));
          return null;
        })
    : null;
  const para = telefonoE164(z?.responsable_telefono);
  if (z && para) {
    // El aviso al celular, si el responsable tiene cuenta con ese mismo número.
    const ultimos = para.replace(/\D/g, '').slice(-8);
    const { results } = await db
      .prepare(
        "SELECT id, telefono FROM usuarios WHERE activo = 1 AND telefono LIKE ? AND telefono <> '' LIMIT 5",
      )
      .bind(`%${ultimos}`)
      .all<{ id: string; telefono: string }>()
      .catch((e: unknown) => {
        // Nunca en silencio: sin esta lectura el responsable no recibe el aviso al celular.
        console.error('pánico: no se pudo buscar la cuenta del responsable', String(e));
        return { results: [] as { id: string; telefono: string }[] };
      });
    return {
      zona: z.nombre,
      telefono: para,
      usuarios: results.filter((u) => telefonoE164(u.telefono) === para).map((u) => u.id),
      central: false,
    };
  }
  return {
    zona: z?.nombre ?? null,
    telefono: null,
    // C-BASE-POR-PAIS: el equipo vive en la central, aunque el pánico nazca en un estado.
    usuarios: await equipoCentralPanico(env, baseCentral(env) ?? db),
    central: true,
  };
}

/**
 * C-PANICO-SIEMPRE-CON-DESTINO (15 dic 2026, Gerencia por orden de Richard) — todos los países. El
 * botón de pánico nunca queda sin destino: va a quien recibe los avisos de «sistema»; si esa lista no
 * tiene ninguna cuenta activa, va a cualquier cuenta activa del equipo de Divoox (soporte central).
 */
export async function equipoCentralPanico(env: Env, db: D1Database): Promise<string[]> {
  const correos = await correosEquipo(env, 'sistema');
  const leer = (sql: string, ...v: unknown[]) =>
    db
      .prepare(sql)
      .bind(...v)
      .all<{ id: string }>()
      .then((r) => r.results.map((u) => u.id))
      .catch((e: unknown) => {
        console.error('pánico: no se pudo buscar al equipo central', String(e));
        return [] as string[];
      });
  const deSistema = await leer(
    // C-AVISOS-EQUIPO-LECTURAS: cada cuenta por su correo (índice único, sin mayúsculas), no
    // recorriendo a todos los administradores.
    `SELECT u.id FROM json_each(?) j CROSS JOIN usuarios u ON u.correo = j.value
       WHERE u.rol = 'admin' AND u.activo = 1 LIMIT 20`,
    JSON.stringify(correos),
  );
  if (deSistema.length) return deSistema;
  return leer(
    "SELECT id FROM usuarios WHERE rol = 'admin' AND activo = 1 AND es_prueba = 0 ORDER BY creado_en LIMIT 20",
  );
}

/**
 * Pieza de la salud: «ok» si un pánico sin responsable tiene a quién llegar; «error» si a nadie. Con la
 * caída a cualquier cuenta activa del equipo, basta con que exista una: una sola fila (C-LECTURAS-SALUD).
 */
export async function saludPanicoDestino(_env: Env, db: D1Database): Promise<'ok' | 'error'> {
  const f = await db
    .prepare(
      "SELECT 1 AS hay FROM usuarios WHERE rol = 'admin' AND activo = 1 AND es_prueba = 0 LIMIT 1",
    )
    .first<{ hay: number }>();
  return f ? 'ok' : 'error';
}

/** El mismo aviso en un solo SMS (+58), con de quién es la ubicación y de cuándo. */
export const panicoCorto = (p: Panico, zona: string) =>
  cortoPanico(
    {
      ...(p.lugar ?? sinLugar(p.rol)),
      nombre: p.nombre,
      telefono: p.telefono,
      ubicacionNueva: p.ubicacionNueva,
      llamadaAbierta: p.llamadaAbierta,
    },
    ROL[p.rol],
    zona,
  );

export function textoPanico(p: Panico, zona: string): string {
  const lugar = p.lugar ?? sinLugar(p.rol);
  if (p.ubicacionNueva)
    return `Divoox PÁNICO en ${zona}, ubicación nueva de la misma alerta del ${p.rol} ${p.nombre || 'sin nombre'} (tel. ${p.telefono || 'sin teléfono'}): ${textoLugar(lugar)}`;
  const base = [
    `Divoox PÁNICO en ${zona}: ${ROL[p.rol]} ${p.nombre || 'sin nombre'}`,
    `tel. ${p.telefono || 'sin teléfono'} pidió ayuda${p.llamadaAbierta ? ` y abrió la llamada al ${p.llamadaAbierta}` : ''}.`,
    `Dónde: ${textoLugar(lugar)}.`,
    p.referencia ? `${p.referencia}.` : '',
    'Llámalo ya.',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 480);
  // La segunda ubicación, solo si cabe entera (un enlace partido no abre).
  const conOtra = lugar.otra ? `${base} ${textoOtra(lugar)}` : base;
  return conOtra.length <= 480 ? conOtra : base;
}

/**
 * C-PANICO-SMS-POR-PERSONA (24 nov 2026): el SMS de pánico cuesta y tiene un tope diario para todos.
 * Una persona que toca el botón una y otra vez no puede gastarlo y dejar sin SMS a un pánico real de
 * otra: con más de `PANICO_SMS_POR_PERSONA_HORA` pánicos suyos en la última hora, los siguientes salen
 * solo por el celular y la campana (que salen siempre). Cuenta lo que ya está guardado (los pánicos de
 * la persona, incluido el de ahora): no escribe nada.
 */
export const PANICO_SMS_POR_PERSONA_HORA = 3;

export async function smsDePanicoPermitido(db: D1Database, usuarioId: string): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM emergencias_viaje WHERE actor_id = ?1 AND creado_en >= datetime('now', '-1 hour'))
            + (SELECT COUNT(*) FROM incidentes_repartidor WHERE repartidor_id = ?1 AND tipo = 'emergencia'
                 AND creado_en >= datetime('now', '-1 hour')) AS n`,
    )
    .bind(usuarioId)
    .first<{ n: number }>()
    .catch((e: unknown) => {
      // Si no se puede contar, el SMS sale: ante la duda, que el pánico llegue.
      console.error('pánico: no se pudo contar los pánicos de la persona', String(e));
      return null;
    });
  const permitido = Number(f?.n ?? 0) <= PANICO_SMS_POR_PERSONA_HORA;
  if (!permitido)
    console.error(
      `pánico: ${usuarioId} pasó ${PANICO_SMS_POR_PERSONA_HORA} pánicos en una hora; sale sin SMS`,
    );
  return permitido;
}

/** Cada vez que un caso pasa a «Necesito ayuda» queda una marca: con ellas se cuenta el límite de abajo. */
export const vueltaDeAyudaSql = `INSERT INTO flex_avisos (clave, usuario_id, tipo)
  SELECT 'panico:' || id || ':ayuda:' || lower(hex(randomblob(8))), actor_id, 'panico_vuelta'
    FROM emergencias_viaje WHERE id = ? AND (respuesta IS NOT 'ayuda' OR atendida_en IS NOT NULL OR ${SQL_BIEN_DESPUES})`;

/** Con SMS, como mucho tantas peticiones de ayuda de un caso al día y de una persona por hora. */
export const AYUDAS_CON_SMS = 3;
/** Y de una persona al día, con todos sus casos: el proveedor de Venezuela tiene un tope diario para todos. */
export const AYUDAS_CON_SMS_DIA = 6;

/**
 * C-AYUDA-DESPUES-DE-RESPONDER: la ayuda confirmada tiene su propio cupo de SMS (ni los 40 del día ni los
 * toques sin confirmar se lo quitan), y lo que la frena es la persona y el caso: quien alterna «bien» y
 * «ayuda» deja de mandar SMS y no toca el cupo de nadie más. El aviso al celular y el rojo salen siempre.
 */
export async function ayudaPorSmsPermitida(
  db: D1Database,
  usuarioId: string,
  casoId: string,
): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM flex_avisos WHERE clave > 'panico:' || ?2 || ':ayuda:'
                  AND clave < 'panico:' || ?2 || ':ayuda;' AND creado_en >= datetime('now', '-1 day')) AS caso,
              COUNT(*) AS dia, COALESCE(SUM(a.creado_en >= datetime('now', '-1 hour')), 0) AS hora
         FROM emergencias_viaje e CROSS JOIN flex_avisos a
        WHERE e.actor_id = ?1 AND a.clave > 'panico:' || e.id || ':ayuda:'
          AND a.clave < 'panico:' || e.id || ':ayuda;' AND a.creado_en >= datetime('now', '-1 day')`,
    )
    .bind(usuarioId, casoId)
    .first<{ caso: number; dia: number; hora: number }>()
    .catch((e: unknown) => {
      // Si no se puede contar, el SMS sale: ante la duda, que la ayuda llegue.
      console.error('pánico: no se pudo contar las peticiones de ayuda', String(e));
      return null;
    });
  return (
    Math.max(Number(f?.caso ?? 0), Number(f?.hora ?? 0)) <= AYUDAS_CON_SMS &&
    Number(f?.dia ?? 0) <= AYUDAS_CON_SMS_DIA
  );
}

/** Con qué tipo sale el SMS de este pánico, o nada si la persona pasó su límite. */
export async function tipoDeSms(
  db: D1Database,
  p: { usuarioId: string; panicoId?: string | null; pideAyuda?: boolean },
): Promise<string | null> {
  if (p.pideAyuda && p.panicoId)
    return (await ayudaPorSmsPermitida(db, p.usuarioId, p.panicoId)) ? TIPO_SMS_AYUDA : null;
  return (await smsDePanicoPermitido(db, p.usuarioId)) ? TIPO_SMS_PANICO : null;
}

/** La zona de ese punto; si no se puede leer, el pánico sigue sin zona (va al equipo central). */
const zonaDelLugar = (db: D1Database, lat: number, lng: number) =>
  sinFrenar('la zona del lugar', async () => (await zonaPara(db, lat, lng, false))?.id ?? null);

/** Avisa al responsable de la zona. Devuelve cuántos avisos salieron (SMS + celular). */
export async function avisarResponsableZona(
  env: Env,
  db: D1Database,
  p: Panico,
  /** C-EMERGENCIA-SIN-FRENO: el SMS y el aviso al celular, cada uno con su respaldo (y su marca). */
  correr: Correr = correrSinMarca,
): Promise<number> {
  // C-LINEAS-TAXI: si el conductor está en una línea, el líder y el segundo contacto reciben el aviso además
  // del responsable de la zona (más avisos, nunca menos). Si falla, la emergencia sigue su camino.
  // C-MODELO-GERENTE-ZONA: sin líneas con jefe, la emergencia ya no le llega al jefe de una línea; sigue
  // llegando al responsable de la zona y al equipo de Divoox, como siempre.
  let deLinea = 0;
  if (p.rol !== 'pasajero' && LINEAS_CON_JEFE_ACTIVAS && !p.ubicacionNueva)
    deLinea = await avisarLinea(env, db, {
      usuarioId: p.usuarioId,
      nombre: p.nombre,
      telefono: p.telefono,
      lat: p.lugar?.lat,
      lng: p.lugar?.lng,
      referencia: p.referencia,
    }).catch((e: unknown) => {
      console.error('pánico: no se pudo avisar a la línea', String(e));
      return 0;
    });
  // Sin zona guardada (cuenta sin ficha completa), se usa la zona del lugar donde está.
  const zonaId =
    p.zonaId ??
    (p.lugar?.lat != null && p.lugar.lng != null
      ? await zonaDelLugar(db, p.lugar.lat, p.lugar.lng)
      : null);
  const d = await destinosPanico(env, db, zonaId);
  const sms = async () => {
    if (!d.telefono) {
      // C-PANICO-CENTRAL: sin responsable con teléfono, el pánico NO se queda sin nadie: va al equipo
      // central (SMS si el que llama no lo mandó ya, y aviso al celular abajo). El canario lo marca.
      console.error(`pánico: la zona ${zonaId ?? 'desconocida'} no tiene responsable con teléfono`);
      if (p.smsEquipoHecho) return null;
    }
    const tipo = await tipoDeSms(db, p);
    if (!tipo) return null;
    if (!d.telefono)
      return smsEquipo(
        env,
        'sistema',
        textoPanico(p, d.zona ?? 'una zona sin responsable'),
        tipo,
        panicoCorto(p, d.zona ?? 'sin responsable'),
      );
    const salio = await enviarSms(env, db, {
      usuarioId: p.usuarioId,
      pedidoId: null,
      tipo,
      telefono: d.telefono,
      texto: textoPanico(p, d.zona ?? ''),
      textoCorto: panicoCorto(p, d.zona ?? ''),
    });
    // C-PRUEBAS-SOLO-AUTORIZADOS: en pruebas, a quien no puede recibir no se le vuelve a intentar.
    if (!salio && (await todosOmitidos(env, [telefonoE164(d.telefono)]))) return null;
    return Number(salio);
  };
  // C-BASE-POR-PAIS: el aviso al celular del equipo central sale de la central (allí están sus
  // aparatos); el del responsable de la zona, de la base de la zona.
  const dbAviso = d.central ? (baseCentral(env) ?? db) : db;
  const celular = async () => {
    const salieron = await Promise.all(
      d.usuarios.map((u) =>
        notificar(env, dbAviso, u, (i) => avisoPanico(p, d.zona, i)).catch((e: unknown) => {
          console.error('pánico: aviso al celular', String(e));
          return { enviados: 0, telefonos: 1 };
        }),
      ),
    );
    const enviados = salieron.reduce((n, r) => n + r.enviados, 0);
    return enviados || (salieron.some((r) => r.telefonos) ? 0 : null);
  };
  const [porSms, porCelular] = await Promise.all([
    correr('zona_sms', sms),
    correr('zona_celular', celular),
  ]);
  return (porSms ?? 0) + (porCelular ?? 0) + deLinea;
}

/**
 * C-PANICO-INSISTE (24 nov 2026) — todos los países. Un pánico que nadie abre no se queda en un solo
 * aviso: el reloj lo repite a los 2, 4 y 6 minutos (tres veces, ni una más) a los mismos destinos,
 * hasta que alguien abre el aviso (la app marca «visto») o el equipo lo marca atendido en el panel.
 * Solo el aviso al celular (el SMS sale una vez: cuesta y ya llegó). Cada repetición deja su marca
 * de una vez en la tabla que ya existe (`flex_avisos`); con nada que repetir, la vuelta no escribe.
 */
export const PANICO_REPETIR_MIN = [2, 4, 6] as const;
const VENTANA_MIN = 10;

export const clavePanicoVisto = (id: string) => `panico:${id}:visto`;

type Abierto = {
  id: string;
  actor: string;
  rol: Panico['rol'];
  zona: string | null;
  nombre: string;
  telefono: string | null;
  lat: number | null;
  lng: number | null;
  ubicacion_en: string | null;
  /** La última del conductor del viaje (o la del propio repartidor), con su hora. */
  c_lat: number | null;
  c_lng: number | null;
  c_en: string | null;
  /** 1 = no es del conductor: es el destino del viaje, que ya terminó. */
  c_destino: number;
  referencia: string;
  minutos: number;
};

/** Desde cuándo cuenta un caso: cuando se tocó o, si después pidió ayuda, desde entonces. */
export const desdeSql = (e: string) =>
  `MAX(${e}.creado_en, COALESCE((SELECT r.creado_en FROM flex_avisos r WHERE r.clave = 'panico:' || ${e}.id || ':reabierta'), ''))`;

/** Con el viaje terminado, el conductor ya no va con el pasajero (igual que `ubicacionGuardada`). */
const conductorOdestino = (conductor: string, destino: string) =>
  `CASE WHEN e.rol = 'pasajero' AND v.estado = 'terminado' AND v.terminado_en >= datetime('now', '-1 day') THEN ${destino}
        WHEN e.rol = 'pasajero' AND v.estado IN ('terminado', 'cancelado', 'no_show') THEN NULL ELSE ${conductor} END`;

/**
 * Los pánicos de los últimos minutos sin atender, que nadie ha tomado ni abierto, con algo en curso o que
 * pidieron ayuda. Con `solo`, ese y nada más, aunque alguien ya haya abierto el aviso (`avisarOtroToque`).
 */
const sqlAbiertos = (
  solo: boolean,
) => `SELECT e.id, e.actor_id AS actor, e.rol, o.zona_id AS zona, ${SQL_QUIEN_VA}, e.lat, e.lng, e.ubicacion_en AS ubicacion_en,
              ${conductorOdestino('d.lat', 'v.destino_lat')} AS c_lat,
              ${conductorOdestino('d.lng', 'v.destino_lng')} AS c_lng,
              ${conductorOdestino('d.ubicacion_en', 'v.terminado_en')} AS c_en,
              ${conductorOdestino('0', '1')} AS c_destino,
              CAST((julianday('now') - julianday(${desdeSql('e')})) * 1440 AS INTEGER) AS minutos
         FROM emergencias_viaje e JOIN operaciones o ON o.id = e.operacion_id
         JOIN usuarios u ON u.id = e.actor_id
         LEFT JOIN repartidores d ON d.usuario_id = CASE WHEN e.rol = 'conductor' THEN e.actor_id ELSE o.conductor_id END
         LEFT JOIN viajes v ON v.operacion_id = o.id
        WHERE e.atendida_en IS NULL AND ${
          solo
            ? 'e.id = ?'
            : `${desdeSql('e')} >= datetime('now', ?) AND ${sinTomarSql('e', true)}
          AND (COALESCE(e.en_curso, 1) <> 0 OR e.respuesta = 'ayuda')
          AND NOT EXISTS (SELECT 1 FROM flex_avisos f WHERE f.clave = 'panico:' || e.id || ':visto')`
        }
       UNION ALL
       SELECT i.id, i.repartidor_id, 'repartidor', d.zona_id, u.nombre, u.telefono,
              CASE WHEN i.pedido_id IS NULL THEN '' ELSE 'Pedido ' || i.pedido_id END, i.lat, i.lng, i.ubicacion_en AS ubicacion_en,
              d.lat, d.lng, d.ubicacion_en, 0,
              CAST((julianday('now') - julianday(i.creado_en)) * 1440 AS INTEGER)
         FROM incidentes_repartidor i JOIN usuarios u ON u.id = i.repartidor_id
         LEFT JOIN repartidores d ON d.usuario_id = i.repartidor_id
        WHERE i.tipo = 'emergencia' AND i.atendida_en IS NULL AND ${
          solo
            ? 'i.id = ?'
            : `i.creado_en >= datetime('now', ?)
          AND ${sinTomarSql('i', false)} AND COALESCE(i.en_curso, 1) <> 0
          AND NOT EXISTS (SELECT 1 FROM flex_avisos f WHERE f.clave = 'panico:' || i.id || ':visto')`
        }
       LIMIT 20`;

function panicosAbiertos(db: D1Database, solo?: string): Promise<Abierto[]> {
  return conRespaldo('los pánicos abiertos', sqlAbiertos(solo !== undefined), async (sql) => {
    const valor = solo ?? `-${VENTANA_MIN} minutes`;
    return (await db.prepare(sql).bind(valor, valor).all<Abierto>()).results;
  });
}

/**
 * C-AYUDA-DESPUES-DE-RESPONDER (27 dic 2026) — todos los países. La persona confirma que necesita ayuda:
 * la insistencia empieza de nuevo (2, 4 y 6 minutos) y el caso cuenta como de ahora, aunque sea de hace
 * días o alguien hubiera abierto el primer aviso.
 */
export async function reiniciarInsistencia(db: D1Database, id: string): Promise<void> {
  await db.batch([
    db
      .prepare('DELETE FROM flex_avisos WHERE clave IN (?, ?, ?, ?, ?)')
      .bind(
        clavePanicoVisto(id),
        `panico:${id}:ayuda`,
        ...PANICO_REPETIR_MIN.map((_, i) => `panico:${id}:${i + 1}`),
      ),
    db
      .prepare(
        `INSERT OR REPLACE INTO flex_avisos (clave, usuario_id, tipo)
         SELECT 'panico:' || id || ':reabierta', actor_id, 'panico_reabierto' FROM emergencias_viaje WHERE id = ?`,
      )
      .bind(id),
    // El turno de completar avisos es de esta ayuda: el reloj no manda los mismos a la vez.
    db
      .prepare(
        `INSERT OR REPLACE INTO flex_avisos (clave, usuario_id, tipo)
         SELECT 'panico:' || id || ':completa', actor_id, 'panico_completa' FROM emergencias_viaje WHERE id = ?`,
      )
      .bind(id),
  ]);
}

/** El mismo aviso al celular otra vez, a los mismos destinos (nunca otro SMS). Devuelve a cuántos. */
async function avisarDeNuevo(
  env: Env,
  db: D1Database,
  a: Abierto,
  coletilla: { es: string; en: string },
): Promise<number> {
  let avisados = 0;
  const p: Panico = {
    usuarioId: a.actor,
    zonaId: a.zona,
    rol: a.rol,
    nombre: a.nombre,
    telefono: a.telefono,
    lugar: elegirLugar(
      { lat: a.lat, lng: a.lng, edadS: edadDe(a.ubicacion_en) },
      { lat: a.c_lat, lng: a.c_lng, en: a.c_en, destino: a.c_destino },
      a.rol,
    ),
    referencia: a.referencia,
    panicoId: a.id,
  };
  const d = await destinosPanico(
    env,
    db,
    a.zona ??
      (a.lat != null && a.lng != null
        ? ((await zonaPara(db, a.lat, a.lng, false))?.id ?? null)
        : null),
  );
  const dbAviso = d.central ? (baseCentral(env) ?? db) : db;
  for (const u of d.usuarios) {
    await notificar(env, dbAviso, u, (i) => {
      const aviso = avisoPanico(p, d.zona, i);
      return {
        ...aviso,
        titulo: `${aviso.titulo} · ${i === 'en' ? coletilla.en : coletilla.es}`,
      };
    }).catch((e: unknown) => console.error('pánico: aviso repetido', String(e)));
    avisados++;
  }
  return avisados;
}

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026): la persona volvió a tocar el botón y su caso sigue sin
 * atender. Vuelve a avisar en ese momento al celular de los mismos destinos, aunque alguno ya haya
 * abierto el primer aviso. Sin otro SMS ni otro correo.
 */
export async function avisarOtroToque(env: Env, db: D1Database, id: string): Promise<number> {
  let avisados = 0;
  for (const a of await panicosAbiertos(db, id))
    avisados += await avisarDeNuevo(env, db, a, {
      es: 'volvió a tocar el botón',
      en: 'pressed the button again',
    });
  return avisados;
}

/** Una vuelta del reloj: repite lo que toca repetir. Devuelve cuántos avisos repitió. */
export async function insistirPanicos(env: Env, db: D1Database): Promise<number> {
  let repetidos = 0;
  for (const a of await panicosAbiertos(db)) {
    const vuelta = PANICO_REPETIR_MIN.filter((m) => a.minutos >= m).length;
    if (!vuelta) continue;
    const marca = await db
      .prepare(
        "INSERT OR IGNORE INTO flex_avisos (clave, usuario_id, tipo) VALUES (?, ?, 'panico_repetido')",
      )
      .bind(`panico:${a.id}:${vuelta}`, a.actor)
      .run();
    if (!marca.meta.changes) continue;
    repetidos += await avisarDeNuevo(env, db, a, { es: 'sin atender', en: 'still unanswered' });
  }
  return repetidos;
}

/** La zona de un pánico: la del viaje, la del repartidor o, si no la tiene, la del lugar donde lo tocó. */
async function zonaDePanico(db: D1Database, id: string) {
  const f = await db
    .prepare(
      `SELECT o.zona_id AS zona, e.lat, e.lng FROM emergencias_viaje e JOIN operaciones o ON o.id = e.operacion_id WHERE e.id = ?1
       UNION ALL SELECT d.zona_id, i.lat, i.lng FROM incidentes_repartidor i
         LEFT JOIN repartidores d ON d.usuario_id = i.repartidor_id WHERE i.id = ?1 AND i.tipo = 'emergencia'
       LIMIT 1`,
    )
    .bind(id)
    .first<{ zona: string | null; lat: number | null; lng: number | null }>();
  if (!f) return undefined;
  if (f.zona) return f.zona;
  return f.lat != null && f.lng != null
    ? ((await zonaPara(db, f.lat, f.lng, false))?.id ?? null)
    : null;
}

/**
 * Quien abrió el aviso de pánico lo marca visto: deja de insistir (una escritura, por la acción).
 * C-PANICO-VISTO-SOLO-DESTINO: solo puede hacerlo quien recibe ese pánico (el responsable de la zona o,
 * si la zona no tiene, el equipo central) o una cuenta del equipo; cualquier otra recibe 403.
 */
export async function marcarPanicoVisto(
  env: Env,
  db: D1Database,
  id: string,
  usuario: { id: string; rol: string },
): Promise<'ok' | 'no_existe' | 'prohibido'> {
  const zona = await zonaDePanico(db, id);
  if (zona === undefined) return 'no_existe';
  if (
    usuario.rol !== 'admin' &&
    !(await destinosPanico(env, db, zona)).usuarios.includes(usuario.id)
  )
    return 'prohibido';
  await db
    .prepare(
      "INSERT OR IGNORE INTO flex_avisos (clave, usuario_id, tipo) VALUES (?, ?, 'panico_visto')",
    )
    .bind(clavePanicoVisto(id), usuario.id)
    .run();
  return 'ok';
}

/**
 * C-PANICO-PANEL: lo que el panel del equipo necesita para sonar y ponerse en rojo aunque la pestaña
 * esté detrás. Una lectura chica por los índices de siempre; mirar no escribe nada.
 *
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026, Gerencia): `cantidad` es la franja roja (algo en curso, o
 * pidió ayuda, y nadie lo ha tomado) y `suenan`, los que además tienen la sirena encendida: hasta 30
 * minutos. Sin nada en curso, ni sirena ni franja: el caso espera en la lista.
 */
export async function panicosSinAtender(db: D1Database) {
  const f = await conRespaldo(
    'los pánicos sin atender',
    `WITH abiertos AS (
         SELECT ${senalSql('e', true)} AS en, ${recienteSql('e', true)} AS suena,
                e.respuesta = 'ayuda' OR (e.escalada_en IS NOT NULL AND COALESCE(e.respuesta, '') <> 'bien') AS rojo
           FROM emergencias_viaje e WHERE ${enFranjaSql('e', true)}
         UNION ALL
         SELECT ${senalSql('i', false)}, ${recienteSql('i', false)}, 0
           FROM incidentes_repartidor i WHERE i.tipo = 'emergencia' AND ${enFranjaSql('i', false)})
       SELECT COUNT(*) AS cantidad, SUM(suena) AS suenan, SUM(COALESCE(rojo, 0)) AS en_rojo,
              -- La última señal de las que suenan: si alguien vuelve a tocar o pide ayuda, lo que se
              -- había silenciado suena otra vez.
              COALESCE(MAX(CASE WHEN suena THEN en END), MAX(en)) AS ultimo,
              -- C-PANICO-PREGUNTA: en la MISMA lectura (sin consultas nuevas por minuto), los que llevan
              -- 2 minutos sin respuesta y no han subido.
              (SELECT COUNT(*) FROM emergencias_viaje e WHERE e.atendida_en IS NULL
                 AND e.creado_en >= datetime('now', '-1 day') AND e.creado_en <= datetime('now', '-2 minutes')
                 AND e.respuesta IS NULL AND e.escalada_en IS NULL AND COALESCE(e.en_curso, 1) <> 0) AS por_subir
         FROM abiertos`,
    (sql) =>
      db.prepare(sql).first<{
        cantidad: number;
        suenan: number | null;
        en_rojo: number | null;
        ultimo: string | null;
        por_subir: number;
      }>(),
  );
  return {
    cantidad: Number(f?.cantidad ?? 0),
    suenan: Number(f?.suenan ?? 0),
    ultimo: f?.ultimo ?? null,
    porSubir: Number(f?.por_subir ?? 0),
    enRojo: Number(f?.en_rojo ?? 0),
  };
}

/**
 * C-PANICO-SOLO-REALES (25 nov 2026, Gerencia) — todos los países. Los avisos de zona solo
 * cuentan una zona abierta que tiene al menos un conductor REAL que puede trabajar: cuenta que no es
 * de prueba (`es_prueba = 0` ni una cuenta de los guiones, correo `@prueba.invalid`), que no es nuestra (correo de windoce.com o «Soporte» en el nombre) y con
 * un vehículo aprobado o un plazo de papeles vigente. Fuera siempre la zona de revisión de las
 * tiendas (`VE-ZZ-REVIEW`, la usa el revisor de Apple). Una zona sin nadie que la recorra (Miami
 * antes del lanzamiento, Novi de pruebas) no genera avisos de zona.
 */
export const ZONA_REVISION_TIENDAS = 'VE-ZZ-REVIEW';
/** Hay al menos un conductor REAL que puede trabajar en la zona `z` (C-PANICO-SOLO-REALES). */
export const CONDUCTOR_REAL_EN_ZONA = `EXISTS (
           SELECT 1 FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id
            WHERE r.zona_id = z.id
              AND u.es_prueba = 0
              AND lower(u.correo) NOT LIKE '%@windoce.com'
              AND ${correoNoDePruebaSql('u.correo')}
              AND lower(u.nombre) NOT LIKE '%soporte%'
              AND (EXISTS (SELECT 1 FROM vehiculos v
                            WHERE v.conductor_id = r.usuario_id AND v.estado = 'aprobado')
                   OR EXISTS (SELECT 1 FROM plazo_papeles pp
                               WHERE pp.conductor_id = r.usuario_id AND pp.estado = 'en_plazo'
                                 AND pp.vence_en > datetime('now'))))`;
/**
 * C-SIN-AVISO-PANICO-SIN-RESPONSABLE (15 dic 2026, orden de Richard: «quitar del panel todo aviso o
 * alerta de pánico sin responsable… no lo quiere ver más») — todos los países. Se retiraron:
 * - la pieza `panicoZonas` de /datos/salud (ya no se pone en rojo ni en «espera» por una zona sin
 *   responsable, C-PANICO-CENTRAL en su parte de canario, y C-SEMAFORO-ESPERA-DUENO);
 * - el freno de C-PANICO-ANTES-DE-ACTIVAR: encender una zona, abrir Moto/Carro o Comida, o borrarle el
 *   teléfono ya no se rechaza ni pide el celular del responsable;
 * - la lista roja de zonas sin responsable, el aviso de la ficha del conductor y la tarea de zona
 *   `panico_sin_responsable`.
 * Lo que NO se toca: un pánico real de una zona sin responsable con teléfono sigue llegando al equipo
 * central (C-PANICO-CENTRAL, `avisarResponsableZona`), y el responsable se puede seguir poniendo en Zonas.
 */

export type ResponsableHeredado = { zonaId: string; deZonaId: string; deNombre: string };

/**
 * C-PANICO-SIN-COPIA (11 dic 2026, Richard: «poner el número de alguien como contacto de pánico requiere
 * el consentimiento de esa persona») — todos los países. Antes, esta pieza le copiaba a cada zona sin
 * responsable el teléfono de la zona más cercana: así Valencia recibió el de un Gerente de El Vigía, a
 * cientos de kilómetros, sin que él lo supiera. Ya no copia NADA: una zona sin responsable propio manda
 * su pánico al equipo central (C-PANICO-CENTRAL), que sí lo atiende. Se deja con el mismo nombre para
 * quien la llama (aprobar, cambiar de ciudad, conectarse) y siempre responde que no heredó nada.
 */
export async function heredarResponsablesPanico(
  db: D1Database,
  soloZona?: string | null,
): Promise<ResponsableHeredado[]> {
  void db;
  void soloZona;
  return [];
}

/** Las zonas activas cuyo responsable se copió de otra y el equipo todavía no confirmó. */
export async function zonasConResponsableHeredado(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT z.id, z.nombre, f.nombre AS de FROM zonas z LEFT JOIN zonas f ON f.id = z.responsable_heredado_de
        WHERE z.activa = 1 AND z.responsable_heredado_de <> '' LIMIT 500`,
    )
    .all<{ id: string; nombre: string; de: string | null }>();
  return results.map((z) => ({ id: z.id, nombre: z.nombre, de: z.de ?? '' }));
}
