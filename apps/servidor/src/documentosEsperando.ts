import { momentoEn } from '@tumbite/compartido';
import { correosEquipo } from './avisosEquipo';
import { enviarCorreo } from './correo';
import { zonaRealSql } from './cuentaPais';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { APRUEBAN_SIN_MIRAR, datosDelPedido } from './pedidosReemplazo';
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

/**
 * Lo que espera al equipo hace más de dos días, lo más viejo primero. Solo lee. El CROSS JOIN fija el
 * orden: primero lo que espera y después cada persona por su clave. Con un JOIN suelto la base empezaba
 * por todos los conductores y los recorría en cada vuelta del reloj (C-LECTURAS-RELOJ-FIJO, C-CAMIONES-ROTC).
 */
export const SUBIDAS_VIEJAS_SQL = `SELECT s.id, s.que, s.en, ${NUEVA_SQL('s.id')} AS nueva
         FROM (${SUBIDAS_SQL}) s CROSS JOIN usuarios u ON u.id = s.id
        WHERE s.en <= datetime('now', '-${HORAS_DOCUMENTO_ESPERANDO} hours')
          AND u.rol = 'repartidor' AND u.es_prueba = 0 AND u.activo = 1
        ORDER BY s.en LIMIT ${TOPE_SUBIDAS}`;
async function subidasViejas(db: D1Database): Promise<Subida[]> {
  const { results } = await db.prepare(SUBIDAS_VIEJAS_SQL).all<Subida>();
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
  cedula: { es: 'documento de identidad', en: 'ID document' },
  cara: { es: 'foto de la cara', en: 'face photo' },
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
/** Solo de día, en la hora de la zona de cada conductor (la misma pieza de los recordatorios del registro). */
export const HORAS_RECORDAR = { desde: 8, hasta: 21 } as const;
export const MARCA_RECORDATORIO = -3;
const sqlFecha = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');
/** La hora local del conductor, en minutos. Una zona mal escrita no tumba la vuelta: cae en Caracas. */
const minutosLocales = (zona: string, ahora: Date) => {
  try {
    return momentoEn(zona, ahora).minutos;
  } catch {
    return momentoEn('America/Caracas', ahora).minutos;
  }
};

/** ¿Es una hora en que se le puede avisar, en la zona del conductor? */
export const esDeDiaEn = (zona: string, ahora: Date): boolean => {
  const local = minutosLocales(zona, ahora);
  return local >= HORAS_RECORDAR.desde * 60 && local < HORAS_RECORDAR.hasta * 60;
};

/** Cómo se nombra cada pedido en el recordatorio (va en una lista, después de dos puntos). */
const PEDIDOS: Record<string, { es: string; en: string }> = {
  cedula: { es: 'tu documento de identidad', en: 'your ID document' },
  cara: { es: 'la foto de tu cara', en: 'the photo of your face' },
  licencia: { es: 'tu licencia', en: 'your license' },
  seguro: { es: 'tu seguro', en: 'your insurance' },
  registro: { es: 'el título del vehículo', en: 'the vehicle registration' },
  foto_frente: { es: 'la foto del frente del vehículo', en: 'the front photo of the vehicle' },
  foto_placa: { es: 'la foto de la placa', en: 'the plate photo' },
  foto_interior: { es: 'la foto del interior', en: 'the interior photo' },
  foto_equipo_frio: { es: 'la foto del equipo de frío', en: 'the cooling equipment photo' },
  permiso_sanitario: { es: 'el permiso sanitario', en: 'the health permit' },
  // Este pedido se le anunció como «los datos de tu vehículo».
  vehiculo: { es: 'los datos de tu vehículo', en: 'your vehicle details' },
};
const pedidoDe = (clave: string, i: 'es' | 'en') =>
  // eslint-disable-next-line security/detect-object-injection -- se lee con `Object.hasOwn` antes
  Object.hasOwn(PEDIDOS, clave) ? PEDIDOS[clave]![i] : i === 'en' ? 'a document' : 'un documento';

const lista = (partes: string[], i: 'es' | 'en') =>
  partes.length <= 1
    ? (partes[0] ?? '')
    : `${partes.slice(0, -1).join(', ')} ${i === 'en' ? 'and' : 'y'} ${partes.at(-1) ?? ''}`;

export const nombresDeLoPedido = (claves: readonly string[], i: 'es' | 'en') =>
  lista([...new Set([...claves].sort().map((c) => pedidoDe(c, i)))], i);

/** El recordatorio: qué le falta y dónde se sube. `enPausa` = ya se cumplió el plazo. Puro. */
export function textoLoPedido(claves: string[], enPausa: boolean, i: 'es' | 'en') {
  const que = nombresDeLoPedido(claves, i);
  if (i === 'en')
    return {
      titulo: 'You still need to send something',
      cuerpo: `We asked you to send this again: ${que}. Open Divoox Driver and send it from your account. ${
        enPausa
          ? 'You can work again as soon as you do.'
          : 'Our team reviews it as soon as it arrives.'
      }`,
    };
  return {
    titulo: 'Te falta subir algo para seguir',
    cuerpo: `Te pedimos que subas de nuevo esto: ${que}. Abre Divoox Driver y mándalo desde tu cuenta. ${
      enPausa ? 'Vuelves a trabajar apenas lo mandes.' : 'El equipo lo revisa apenas llegue.'
    }`,
  };
}

/**
 * ¿Ya llegó (o ya se aprobó) lo pedido después de pedirlo? No todas las pantallas cierran el pedido
 * al subir (la licencia desde el perfil, la cédula por la ruta vieja), y el equipo puede aprobar lo que
 * había sin cerrarlo. A ese no se le insiste: ya cumplió, aunque el pedido siga abierto.
 */
export const LO_PEDIDO_YA_LLEGO = `(
  EXISTS (SELECT 1 FROM verificacion_fotos f WHERE f.conductor_id = p.conductor_id
           AND f.estado = 'vigente' AND f.creado_en > p.creado_en
           AND ((p.clave = 'cedula' AND f.paso IN ('doc_frente', 'doc_reverso'))
             OR (p.clave = 'cara' AND f.paso = 'cara')
             OR (p.clave = 'licencia' AND f.paso IN ('licencia_frente', 'licencia_reverso'))
             OR (p.clave = 'seguro' AND f.paso = 'seguro')))
  OR EXISTS (SELECT 1 FROM vehiculos v CROSS JOIN vehiculo_documentos d ON d.vehiculo_id = v.id
              WHERE v.conductor_id = p.conductor_id AND d.estado IN ('pendiente', 'aprobado')
                AND (d.tipo = p.clave OR (p.clave = 'vehiculo' AND d.tipo IN ('foto_frente', 'foto_placa')))
                AND (d.creado_en > p.creado_en OR d.revisado_en > p.creado_en))
  OR (p.clave = 'licencia' AND EXISTS (SELECT 1 FROM conductor_documentos c
              WHERE c.conductor_id = p.conductor_id AND c.estado IN ('pendiente', 'aprobado')
                AND c.tipo IN ('licencia_moto', 'licencia_conducir')
                AND (c.creado_en > p.creado_en OR c.revisado_en > p.creado_en)))
  OR (p.clave IN ('cedula', 'cara') AND EXISTS (SELECT 1 FROM kyc k
              WHERE k.usuario_id = p.conductor_id AND k.estado IN ('pendiente', 'aprobado')
                AND (k.enviado_en > p.creado_en OR k.revisado_en > p.creado_en))))`;

// C-ROBOT-NO-PAUSA: solo se le dice «vuelves a trabajar apenas lo mandes» a quien de verdad está en
// pausa: con una pausa sin levantar, o con el plazo vencido de algo que pidió una persona. Lo que pidió
// el robot nunca pausa, y una pausa ya levantada tampoco cuenta.
const SIN_MIRAR_SQL = APRUEBAN_SIN_MIRAR.map((x) => `'${x}'`).join(', ');

/**
 * La vuelta de la hora: a cada conductor con algo pedido hace más de dos días y sin subir, un
 * recordatorio que nombra lo que falta. Uno cada tres días como mucho, solo de día en su zona y solo
 * durante el primer mes del pedido. Devuelve a cuántos se les avisó. No decide ni bloquea nada.
 */
export async function recordarLoPedido(
  env: Env,
  db: D1Database,
  o: { ahora?: Date; notificar?: typeof notificar } = {},
) {
  const ahora = o.ahora ?? new Date();
  const hoy = ahora.toISOString().slice(0, 10);
  // La marca lleva el día (`pedido|conductor|día`) y se busca por la llave, sin recorrer la tabla;
  // la hora exacta del envío es la que cuenta: entre dos recordatorios pasan 72 horas completas.
  const desde = new Date(ahora.getTime() - DIAS_ENTRE_RECORDATORIOS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const { results } = await db
    .prepare(
      `SELECT p.conductor_id AS id, p.clave,
              (EXISTS (SELECT 1 FROM conductor_bloqueos b
                        WHERE b.id = p.bloqueo_id AND b.levantado_en IS NULL)
               OR (p.bloqueo_id IS NULL AND p.vence_en <= ?1
                   AND COALESCE(p.creado_por, '') NOT IN (${SIN_MIRAR_SQL}))) AS pausa,
              COALESCE(z.zona_horaria, 'America/Caracas') AS zona_horaria
         FROM pedidos_reemplazo p CROSS JOIN usuarios u ON u.id = p.conductor_id
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = ${zonaRealSql()}
        WHERE p.resuelto_en IS NULL
          AND p.creado_en <= datetime(?1, '-${HORAS_PEDIDO_SIN_SUBIR} hours')
          AND p.creado_en >= datetime(?1, '-${DIAS_RECORDAR_PEDIDO} days')
          AND u.rol = 'repartidor' AND u.es_prueba = 0 AND u.activo = 1
          AND NOT ${LO_PEDIDO_YA_LLEGO}
          AND NOT EXISTS (SELECT 1 FROM avisos_vencimiento a
                           WHERE a.dias = ${MARCA_RECORDATORIO}
                             AND a.documento_id >= 'pedido|' || p.conductor_id || '|' || ?2
                             AND a.documento_id <= 'pedido|' || p.conductor_id || '|9'
                             AND a.enviado_en > datetime(?1, '-${DIAS_ENTRE_RECORDATORIOS} days'))
        ORDER BY p.creado_en LIMIT 2000`,
    )
    .bind(sqlFecha(ahora), desde)
    .all<{ id: string; clave: string; pausa: number; zona_horaria: string }>();
  // Un recordatorio por conductor, con todo lo que le falta; solo a quien le toca de día en su zona.
  const porConductor = new Map<string, { claves: string[]; pausa: boolean }>();
  for (const r of results) {
    if (!esDeDiaEn(r.zona_horaria, ahora)) continue;
    const c = porConductor.get(r.id) ?? { claves: [], pausa: false };
    c.claves.push(r.clave);
    c.pausa ||= Boolean(Number(r.pausa));
    porConductor.set(r.id, c);
  }
  const avisar = o.notificar ?? notificar;
  let enviados = 0;
  for (const [id, c] of [...porConductor].slice(0, LOTE_CONDUCTORES)) {
    // Se aparta ANTES de avisar: dos vueltas a la vez no avisan dos veces.
    const marca = `pedido|${id}|${hoy}`;
    const aparto = await db
      .prepare(
        'INSERT OR IGNORE INTO avisos_vencimiento (documento_id, dias, conductor_id, enviado_en) VALUES (?, ?, ?, ?)',
      )
      .bind(marca, MARCA_RECORDATORIO, id, sqlFecha(ahora))
      .run();
    if (!aparto.meta.changes) continue;
    const claves = [...c.claves].sort();
    try {
      await avisar(env, db, { id, app: 'repartidor' }, (i) => ({
        ...textoLoPedido(claves, c.pausa, i === 'en' ? 'en' : 'es'),
        datos: datosDelPedido(claves[0] ?? ''),
      }));
      enviados += 1;
    } catch (e) {
      console.error('lo pedido: no se pudo recordar al conductor', id, String(e));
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
