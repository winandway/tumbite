import { correosEquipo } from './avisosEquipo';
import { enviarCorreo } from './correo';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { NUEVA_SQL, SUBIDAS_SQL } from './rutas/kycBandeja';

/**
 * C-DOCUMENTOS-ESPERANDO (24 dic 2026, Richard: «búscale automatización») — todos los países.
 *
 * La bandeja de problemas repetidos de Camila mostró que lo que más escriben los conductores es «mis
 * documentos del vehículo siguen pendientes tras días». En producción había diez pólizas de seguro
 * esperando hace más de dos días: el robot nunca aprueba un seguro solo y nadie recibía un aviso
 * cuando un documento envejecía (el correo al equipo sale una sola vez, al enviarse).
 *
 * Qué hace, una vez por hora, dentro de la vuelta del robot de identidad:
 * - Al EQUIPO: un correo al día mientras haya documentos de vehículo con más de 48 horas esperando su
 *   decisión. Dice cuántos son, de cuántos conductores, desde cuándo espera el más viejo y de qué tipo.
 *   No lleva nombres ni placas. Si el correo no sale, se reintenta en la vuelta siguiente.
 * - Al CONDUCTOR: «Seguimos revisando tu seguro», un solo aviso por conductor cada siete días como
 *   mucho, y solo si lo subió en los últimos treinta días. No promete plazo.
 *
 * Qué cuenta: EXACTAMENTE lo que la cola del panel le pone al equipo por decidir (`SUBIDAS_SQL`, la
 * pieza única de «qué subió y cuándo»: identidad, vehículo, papeles y documentos del vehículo que NO
 * se pidieron de nuevo), de conductores reales y activos, subido hace más de 48 horas. Así el correo
 * nunca cuenta algo que el equipo no ve, ni le dice «no envíes nada» a quien se le pidió otra foto.
 * El correo dice en qué pestaña está cada grupo: «Cuentas nuevas» o «Documentos por revisar».
 * Escribe una marca por conductor avisado y una fila de configuración al día. No decide nada.
 */
export const HORAS_DOCUMENTO_ESPERANDO = 48;
/** Al conductor solo se le avisa de lo que subió hace poco: lo de hace meses ya no espera una señal. */
export const DIAS_AVISO_CONDUCTOR = 30;
/** Y como mucho un aviso cada tantos días, tenga los documentos que tenga. */
export const DIAS_ENTRE_AVISOS = 7;
const CLAVE_CONFIG = 'documentos_esperando';
/** La marca del «seguimos revisando» vive en `avisos_vencimiento` con este plazo, que ningún vencimiento usa. */
const MARCA_SEGUIMOS = -2;
const LOTE_CONDUCTORES = 40;
/** Más de esto no se lee en una vuelta; el correo dice «o más» si se llega. */
const TOPE_SUBIDAS = 3000;

/**
 * ¿Hay algo que el conductor tenga que hacer? Un pedido abierto de cualquier pieza o una foto del
 * asistente en «repetir». A ese no se le dice «no tienes que volver a enviarlo»: tiene algo pendiente
 * suyo y ya recibió ese pedido. Se pregunta por todos los candidatos juntos, por sus índices.
 */
const CON_ALGO_PEDIDO = `SELECT c.value AS id FROM json_each(?1) c
  WHERE EXISTS (SELECT 1 FROM pedidos_reemplazo p WHERE p.conductor_id = c.value AND p.resuelto_en IS NULL)
     OR EXISTS (SELECT 1 FROM verificacion_fotos f WHERE f.conductor_id = c.value AND f.estado = 'repetir')`;
/** Los candidatos se preguntan de a tantos por consulta (una o dos consultas por vuelta, no una por conductor). */
const TANDA_PEDIDOS = 500;

type Subida = { id: string; que: string; en: string; nueva: number };

/** Lo que espera al equipo hace más de dos días, lo más viejo primero. Solo lee. */
async function subidasViejas(db: D1Database): Promise<Subida[]> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.que, s.en, ${NUEVA_SQL('s.id')} AS nueva
         FROM (${SUBIDAS_SQL}) s JOIN usuarios u ON u.id = s.id
        WHERE s.en <= datetime('now', '-${HORAS_DOCUMENTO_ESPERANDO} hours')
          AND u.rol = 'repartidor' AND u.es_prueba = 0 AND u.activo = 1
        ORDER BY s.en LIMIT ${TOPE_SUBIDAS}`,
    )
    .all<Subida>();
  return results;
}

/** `doc_vehiculo:seguro` → `seguro`; `vehiculo:moto` → `vehiculo`; `licencia_conducir` → `licencia`. */
const tipoDe = (que: string) =>
  que.startsWith('doc_vehiculo:')
    ? que.slice('doc_vehiculo:'.length)
    : que.startsWith('vehiculo:')
      ? 'vehiculo'
      : que.startsWith('licencia')
        ? 'licencia'
        : que;

export type DocumentosEsperando = {
  documentos: number;
  conductores: number;
  /** De esos conductores, cuántos están en «Cuentas nuevas» y cuántos en «Documentos por revisar». */
  enCuentasNuevas: number;
  enPorRevisar: number;
  /** La fecha de subida del que más espera (de la base, en UTC). */
  masViejo: string | null;
  /** Se llegó al tope de lectura: hay esos o más. */
  alTope?: boolean;
  porTipo: Record<string, number>;
};

const resumir = (filas: Subida[]): DocumentosEsperando => {
  const cuenta = new Map<string, number>();
  const nuevas = new Set<string>();
  const viejas = new Set<string>();
  for (const f of filas) {
    const tipo = tipoDe(f.que);
    cuenta.set(tipo, (cuenta.get(tipo) ?? 0) + 1);
    (Number(f.nueva) ? nuevas : viejas).add(f.id);
  }
  return {
    documentos: filas.length,
    conductores: nuevas.size + viejas.size,
    enCuentasNuevas: nuevas.size,
    enPorRevisar: viejas.size,
    masViejo: filas[0]?.en ?? null,
    alTope: filas.length >= TOPE_SUBIDAS,
    porTipo: Object.fromEntries([...cuenta].sort(([x], [y]) => x.localeCompare(y))),
  };
};

/** Cuánto espera al equipo hace más de dos días (lo mismo que muestra la cola). Solo lee. */
export const documentosEsperando = async (db: D1Database) => resumir(await subidasViejas(db));

const NOMBRES: Record<string, { es: string; en: string }> = {
  identidad: { es: 'verificación', en: 'verification' },
  vehiculo: { es: 'vehículo', en: 'vehicle' },
  licencia: { es: 'licencia', en: 'license' },
  seguro: { es: 'seguro', en: 'insurance' },
  // C-SEGURO-UNICO: hay un solo seguro para el conductor; el tipo viejo se nombra igual.
  seguro_pasajeros: { es: 'seguro', en: 'insurance' },
  registro: { es: 'título del vehículo', en: 'vehicle registration' },
  inspeccion: { es: 'inspección', en: 'inspection' },
  foto_frente: { es: 'foto del frente', en: 'front photo' },
  foto_lado: { es: 'foto del lado', en: 'side photo' },
  foto_placa: { es: 'foto de la placa', en: 'plate photo' },
  foto_interior: { es: 'foto del interior', en: 'interior photo' },
  // Lo que se pide de nuevo (las claves de los pedidos de reemplazo).
  cedula: { es: 'documento de identidad', en: 'ID document' },
  cara: { es: 'foto de tu cara', en: 'photo of your face' },
  foto_equipo_frio: { es: 'foto del equipo de frío', en: 'cooling equipment photo' },
  permiso_sanitario: { es: 'permiso sanitario', en: 'health permit' },
};
const nombreDe = (tipo: string, i: 'es' | 'en') =>
  // eslint-disable-next-line security/detect-object-injection -- se lee con `Object.hasOwn` antes
  Object.hasOwn(NOMBRES, tipo) ? NOMBRES[tipo]![i] : i === 'en' ? 'document' : 'documento';

/** El aviso al conductor. No promete plazo: dice que no tiene que hacer nada. Puro. */
export function textoSeguimos(tipo: string, i: 'es' | 'en') {
  const que = nombreDe(tipo, i);
  return i === 'en'
    ? {
        titulo: `We are still reviewing your ${que}`,
        cuerpo:
          'We received it and our team is reviewing it. You don’t need to send anything again: we will let you know here as soon as we finish.',
      }
    : {
        titulo: `Seguimos revisando tu ${que}`,
        cuerpo:
          'Lo recibimos y el equipo lo está revisando. No tienes que volver a mandar nada de esto: te avisamos aquí apenas terminemos.',
      };
}

const MESES = [
  ...['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio'],
  ...['julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
];
const fechaLarga = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()] ?? ''}`;
};

/** El correo al equipo: cuántos, de cuántos, en qué pestaña, desde cuándo y de qué tipo. Sin nombres. Puro. */
export function textoEquipo(r: DocumentosEsperando, sitio: string) {
  const uno = r.documentos === 1;
  const docs = `${r.documentos}${r.alTope ? ' o más' : ''} documento${uno ? '' : 's'} de conductores`;
  const de = (n: number) => `${n} conductor${n === 1 ? '' : 'es'}`;
  const tipos = Object.entries(r.porTipo)
    .sort((a, b) => b[1] - a[1])
    .map(([tipo, n]) => `- ${nombreDe(tipo, 'es')}: ${n}`);
  return {
    asunto: `${docs} ${uno ? 'espera' : 'esperan'} revisión hace más de dos días`,
    texto: [
      `${docs} (${de(r.conductores)}) ${uno ? 'espera' : 'esperan'} una decisión del equipo hace más de dos días.`,
      r.masViejo ? `El que más espera se subió el ${fechaLarga(r.masViejo)}.` : '',
      '',
      'Dónde están, en Verificaciones:',
      ...(r.enCuentasNuevas ? [`- En «Cuentas nuevas»: ${de(r.enCuentasNuevas)}.`] : []),
      ...(r.enPorRevisar ? [`- En «Documentos por revisar»: ${de(r.enPorRevisar)}.`] : []),
      'En cada pestaña, elige el orden «Más tiempo esperando» para verlos arriba.',
      '',
      'Por tipo:',
      ...tipos,
      '',
      'Ábrelo aquí (pide entrar con tu cuenta del equipo):',
      `${sitio.replace(/\/$/, '')}/panel/verifications`,
      '',
      'Este aviso se repite una vez al día mientras sigan esperando.',
    ]
      .filter((l, i, t) => l !== '' || t[i - 1] !== '')
      .join('\n'),
  };
}

// ───────────── C-RECORDAR-LO-PEDIDO: a quien se le pidió algo y no lo ha subido ─────────────

/** El pedido tiene que llevar al menos tantas horas abierto (al pedirlo ya recibió su aviso). */
export const HORAS_PEDIDO_SIN_SUBIR = 48;
/** Y se recuerda como mucho cada tantos días. */
export const DIAS_ENTRE_RECORDATORIOS = 3;
/** Pasado este tiempo desde el pedido ya no se insiste: esa persona dejó de usar la app. */
export const DIAS_RECORDAR_PEDIDO = 30;
const MARCA_RECORDATORIO = -3;
/**
 * Solo de día. Sin leer la zona de cada conductor (sería una búsqueda más por persona): de las 13 a
 * la 1 UTC es de día en toda América, que es donde operamos (9 a 21 en Venezuela, 8 a 20 en Michigan).
 */
const esDeDia = (ahora: Date) => ahora.getUTCHours() >= 13 || ahora.getUTCHours() < 1;

const lista = (partes: string[], i: 'es' | 'en') =>
  partes.length <= 1
    ? (partes[0] ?? '')
    : `${partes.slice(0, -1).join(', ')} ${i === 'en' ? 'and' : 'y'} ${partes.at(-1) ?? ''}`;

/** El recordatorio: qué le falta y dónde se sube. `enPausa` = ya se cumplió el plazo. Puro. */
export function textoLoPedido(claves: string[], enPausa: boolean, i: 'es' | 'en') {
  // El pedido «vehículo» son sus fotos (frente y placa).
  const nombres = [
    ...new Set(
      [...claves]
        .sort()
        .map((c) =>
          c === 'vehiculo'
            ? i === 'en'
              ? 'vehicle photos'
              : 'fotos del vehículo'
            : nombreDe(c, i),
        ),
    ),
  ];
  const que = lista(nombres, i);
  if (i === 'en')
    return {
      titulo: 'You still need to send something',
      cuerpo: `We asked you to send again your ${que}. Open Divoox Driver and send it from your account: ${
        enPausa
          ? 'you can work again as soon as you do.'
          : 'our team reviews it as soon as it arrives.'
      }`,
    };
  return {
    titulo: 'Te falta subir algo para seguir',
    cuerpo: `Te pedimos que subas de nuevo tu ${que}. Abre Divoox Driver y mándalo desde tu cuenta: ${
      enPausa ? 'vuelves a trabajar apenas lo mandes.' : 'el equipo lo revisa apenas llegue.'
    }`,
  };
}

/**
 * La vuelta de la hora: a cada conductor con algo pedido hace más de dos días y sin subir, un
 * recordatorio que nombra lo que falta. Uno cada tres días como mucho, solo de día y solo durante el
 * primer mes del pedido. Devuelve a cuántos se les avisó. No decide ni bloquea nada.
 */
export async function recordarLoPedido(
  env: Env,
  db: D1Database,
  o: { ahora?: Date; notificar?: typeof notificar } = {},
) {
  const ahora = o.ahora ?? new Date();
  if (!esDeDia(ahora)) return 0;
  const hoy = ahora.toISOString().slice(0, 10);
  const { results } = await db
    .prepare(
      `SELECT p.conductor_id AS id, group_concat(p.clave) AS claves,
              MAX(p.bloqueo_id IS NOT NULL OR p.vence_en <= datetime('now')) AS pausa
         FROM pedidos_reemplazo p JOIN usuarios u ON u.id = p.conductor_id
        WHERE p.resuelto_en IS NULL
          AND p.creado_en <= datetime('now', '-${HORAS_PEDIDO_SIN_SUBIR} hours')
          AND p.creado_en >= datetime('now', '-${DIAS_RECORDAR_PEDIDO} days')
          AND u.rol = 'repartidor' AND u.es_prueba = 0 AND u.activo = 1
          AND NOT EXISTS (SELECT 1 FROM avisos_vencimiento a
                           WHERE a.conductor_id = p.conductor_id AND a.dias = ${MARCA_RECORDATORIO}
                             AND a.enviado_en > datetime('now', '-${DIAS_ENTRE_RECORDATORIOS} days'))
        GROUP BY p.conductor_id ORDER BY MIN(p.creado_en) LIMIT ${LOTE_CONDUCTORES}`,
    )
    .all<{ id: string; claves: string; pausa: number }>();
  const avisar = o.notificar ?? notificar;
  let enviados = 0;
  for (const r of results) {
    // Se aparta ANTES de avisar (la marca lleva el día): dos vueltas a la vez no avisan dos veces.
    const marca = `pedido|${r.id}|${hoy}`;
    const aparto = await db
      .prepare(
        'INSERT OR IGNORE INTO avisos_vencimiento (documento_id, dias, conductor_id) VALUES (?, ?, ?)',
      )
      .bind(marca, MARCA_RECORDATORIO, r.id)
      .run();
    if (!aparto.meta.changes) continue;
    const claves = r.claves.split(',');
    try {
      await avisar(env, db, { id: r.id, app: 'repartidor' }, (i) => ({
        ...textoLoPedido(claves, Boolean(Number(r.pausa)), i === 'en' ? 'en' : 'es'),
        datos: { tipo: 'papeles', documento: claves[0] ?? '' },
      }));
      enviados += 1;
    } catch (e) {
      console.error('lo pedido: no se pudo recordar al conductor', r.id, String(e));
      await db
        .prepare('DELETE FROM avisos_vencimiento WHERE documento_id = ? AND dias = ?')
        .bind(marca, MARCA_RECORDATORIO)
        .run()
        .catch(() => undefined);
    }
  }
  return enviados;
}

type Opciones = {
  ahora?: Date;
  destinos?: () => Promise<string[]>;
  enviar?: (c: { para: string; asunto: string; texto: string }) => Promise<boolean>;
  /** Solo para pruebas: el envío del aviso al conductor. */
  notificar?: typeof notificar;
};

/**
 * La vuelta: avisa a los conductores que faltan y, una vez al día, al equipo. Un fallo de un aviso
 * suelto se anota y sigue; si falla una consulta, lanza, y quien la llama lo anota sin frenarse.
 */
export async function avisarDocumentosEsperando(env: Env, db: D1Database, o: Opciones = {}) {
  const hoy = (o.ahora ?? new Date()).toISOString().slice(0, 10);
  const salida = { equipo: 0, conductores: 0 };
  const filas = await subidasViejas(db);
  // A quién ya se le avisó esta semana: una sola lectura, no una por fila.
  const { results: marcas } = filas.length
    ? await db
        .prepare(
          `SELECT conductor_id AS id FROM avisos_vencimiento
            WHERE dias = ${MARCA_SEGUIMOS} AND enviado_en > datetime('now', '-${DIAS_ENTRE_AVISOS} days')`,
        )
        .all<{ id: string }>()
    : { results: [] };
  const avisados = new Set(marcas.map((m) => m.id));
  // Un aviso por conductor: el de lo más viejo ENTRE LO RECIENTE (lo de hace meses no esconde lo nuevo).
  const reciente = new Date(Date.now() - DIAS_AVISO_CONDUCTOR * 86_400_000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
  const vistos = new Set<string>();
  const porAvisar = filas.filter((f) => {
    if (f.en < reciente || avisados.has(f.id) || vistos.has(f.id)) return false;
    vistos.add(f.id);
    return true;
  });
  const avisar = o.notificar ?? notificar;
  const conPedido = new Set<string>();
  for (let k = 0; k < porAvisar.length; k += TANDA_PEDIDOS) {
    const ids = porAvisar.slice(k, k + TANDA_PEDIDOS).map((f) => f.id);
    const { results: pedidos } = await db
      .prepare(CON_ALGO_PEDIDO)
      .bind(JSON.stringify(ids))
      .all<{ id: string }>();
    for (const p of pedidos) conPedido.add(p.id);
  }
  for (const r of porAvisar.filter((f) => !conPedido.has(f.id)).slice(0, LOTE_CONDUCTORES)) {
    // Se aparta ANTES de avisar (la marca lleva el día: dos vueltas a la vez no avisan dos veces, y
    // pasada la semana la marca nueva entra sin chocar con la vieja).
    const marca = `${r.id}|${hoy}`;
    const aparto = await db
      .prepare(
        'INSERT OR IGNORE INTO avisos_vencimiento (documento_id, dias, conductor_id) VALUES (?, ?, ?)',
      )
      .bind(marca, MARCA_SEGUIMOS, r.id)
      .run();
    if (!aparto.meta.changes) continue;
    try {
      const tipo = tipoDe(r.que);
      await avisar(env, db, { id: r.id, app: 'repartidor' }, (i) => ({
        ...textoSeguimos(tipo, i === 'en' ? 'en' : 'es'),
        datos: { tipo: 'papeles', documento: tipo },
      }));
      salida.conductores += 1;
    } catch (e) {
      // No salió: se suelta la marca para que la vuelta siguiente lo reintente.
      console.error('documentos esperando: no se pudo avisar al conductor', r.id, String(e));
      await db
        .prepare('DELETE FROM avisos_vencimiento WHERE documento_id = ? AND dias = ?')
        .bind(marca, MARCA_SEGUIMOS)
        .run()
        .catch(() => undefined);
    }
  }
  // El equipo: una vez al día. Mirar no escribe; solo se anota el día en que el correo salió.
  const fila = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CONFIG)
    .first<{ valor: string }>();
  let ultimo: string;
  try {
    ultimo = String((JSON.parse(fila?.valor ?? '{}') as { dia?: string }).dia ?? '');
  } catch {
    ultimo = '';
  }
  if (ultimo === hoy) return salida;
  const r = resumir(filas);
  if (!r.documentos) return salida;
  const correo = textoEquipo(r, env.SITIO_URL ?? 'https://divoox.com');
  const destinos = await (o.destinos ?? (() => correosEquipo(env, 'verificaciones')))();
  const enviar =
    o.enviar ??
    (async (c: { para: string; asunto: string; texto: string }) =>
      (await enviarCorreo(env, { de: 'avisos', ...c })).ok);
  for (const para of destinos) {
    const ok = await enviar({ para, ...correo }).catch((e: unknown) => {
      console.error('documentos esperando: el correo al equipo no salió', String(e));
      return false;
    });
    if (ok) salida.equipo += 1;
  }
  if (!salida.equipo) return salida;
  await db
    .prepare(
      'INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
    )
    .bind(CLAVE_CONFIG, JSON.stringify({ dia: hoy, documentos: r.documentos }))
    .run();
  return salida;
}
