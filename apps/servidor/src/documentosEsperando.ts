import { correosEquipo } from './avisosEquipo';
import { enviarCorreo } from './correo';
import type { Env } from './env';
import { notificar } from './notificaciones';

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
 * - Al CONDUCTOR: «Seguimos revisando tu seguro», una sola vez por documento, para que no vuelva a
 *   subirlo ni se quede sin respuesta. No promete plazo.
 *
 * Qué cuenta: documentos `pendiente` de un vehículo vivo, de una cuenta real, subidos hace más de 48
 * horas y sin un pedido de reemplazo abierto posterior (ahí le toca al conductor, no al equipo).
 * Solo lee por el índice de estado y fecha; escribe una marca por conductor avisado y una fila de
 * configuración al día. No decide nada: aprobar o rechazar sigue siendo de una persona.
 */
export const HORAS_DOCUMENTO_ESPERANDO = 48;
const CLAVE_CONFIG = 'documentos_esperando';
/** La marca del «seguimos revisando» vive en `avisos_vencimiento` con este plazo, que ningún vencimiento usa. */
const MARCA_SEGUIMOS = -2;
const LOTE_CONDUCTORES = 40;

const SQL_ESPERANDO = `d.estado = 'pendiente'
  AND d.creado_en <= datetime('now', '-${HORAS_DOCUMENTO_ESPERANDO} hours')
  AND v.estado NOT IN ('retirado', 'suspendido', 'rechazado')
  AND u.es_prueba = 0 AND u.activo = 1
  AND NOT EXISTS (SELECT 1 FROM pedidos_reemplazo p
                   WHERE p.conductor_id = v.conductor_id AND p.resuelto_en IS NULL
                     AND p.creado_en >= d.creado_en)`;
const DESDE = `FROM vehiculo_documentos d
  JOIN vehiculos v ON v.id = d.vehiculo_id
  JOIN usuarios u ON u.id = v.conductor_id`;

export type DocumentosEsperando = {
  documentos: number;
  conductores: number;
  /** La fecha de subida del que más espera (de la base, en UTC). */
  masViejo: string | null;
  porTipo: Record<string, number>;
};

/** Cuántos documentos de vehículo esperan al equipo hace más de dos días. Solo lee. */
export async function documentosEsperando(db: D1Database): Promise<DocumentosEsperando> {
  const { results } = await db
    .prepare(
      `SELECT d.tipo, COUNT(*) AS n, COUNT(DISTINCT v.conductor_id) AS c, MIN(d.creado_en) AS viejo
         ${DESDE} WHERE ${SQL_ESPERANDO} GROUP BY d.tipo ORDER BY d.tipo`,
    )
    .all<{ tipo: string; n: number; c: number; viejo: string }>();
  const total = await db
    .prepare(`SELECT COUNT(DISTINCT v.conductor_id) AS c ${DESDE} WHERE ${SQL_ESPERANDO}`)
    .first<{ c: number }>();
  const porTipo: Record<string, number> = {};
  let masViejo: string | null = null;
  for (const f of results) {
    porTipo[f.tipo] = Number(f.n);
    if (!masViejo || f.viejo < masViejo) masViejo = f.viejo;
  }
  return {
    documentos: Object.values(porTipo).reduce((a, b) => a + b, 0),
    conductores: Number(total?.c ?? 0),
    masViejo,
    porTipo,
  };
}

const NOMBRES: Record<string, { es: string; en: string }> = {
  seguro: { es: 'seguro', en: 'insurance' },
  seguro_pasajeros: { es: 'seguro de pasajeros', en: 'passenger insurance' },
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
          'It reached us fine and our team is reviewing it. You don’t need to send anything else: we will let you know here as soon as it is ready.',
      }
    : {
        titulo: `Seguimos revisando tu ${que}`,
        cuerpo:
          'Nos llegó bien y el equipo lo está revisando. No tienes que enviar nada más: te avisamos aquí apenas esté listo.',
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

/** El correo al equipo: cuántos, de cuántos, desde cuándo y de qué tipo. Sin nombres ni placas. Puro. */
export function textoEquipo(r: DocumentosEsperando, sitio: string) {
  const docs = `${r.documentos} documento${r.documentos === 1 ? '' : 's'} de vehículo`;
  const tipos = Object.entries(r.porTipo)
    .sort((a, b) => b[1] - a[1])
    .map(([tipo, n]) => `- ${nombreDe(tipo, 'es')}: ${n}`);
  return {
    asunto: `${docs} ${r.documentos === 1 ? 'espera' : 'esperan'} revisión hace más de dos días`,
    texto: [
      `${docs} de ${r.conductores} conductor${r.conductores === 1 ? '' : 'es'} ${r.documentos === 1 ? 'espera' : 'esperan'} una decisión hace más de dos días.`,
      r.masViejo ? `El que más espera se subió el ${fechaLarga(r.masViejo)}.` : '',
      '',
      'Por tipo:',
      ...tipos,
      '',
      'Ábrelos en «Documentos por revisar» y elige el orden «Más tiempo esperando» (pide entrar con tu cuenta del equipo):',
      `${sitio.replace(/\/$/, '')}/panel/verifications`,
      '',
      'Este aviso se repite una vez al día mientras sigan esperando. A cada conductor ya se le dijo que su documento sigue en revisión.',
    ]
      .filter((l, i, t) => l !== '' || t[i - 1] !== '')
      .join('\n'),
  };
}

type Opciones = {
  ahora?: Date;
  destinos?: () => Promise<string[]>;
  enviar?: (c: { para: string; asunto: string; texto: string }) => Promise<boolean>;
};

/** La vuelta: avisa a los conductores que faltan y, una vez al día, al equipo. Nunca lanza. */
export async function avisarDocumentosEsperando(env: Env, db: D1Database, o: Opciones = {}) {
  const hoy = (o.ahora ?? new Date()).toISOString().slice(0, 10);
  const salida = { equipo: 0, conductores: 0 };
  // Los conductores a los que todavía no se les dijo, el que más espera primero.
  const { results } = await db
    .prepare(
      `SELECT d.id AS doc, d.tipo, v.conductor_id AS id ${DESDE}
        WHERE ${SQL_ESPERANDO}
          AND NOT EXISTS (SELECT 1 FROM avisos_vencimiento a
                           WHERE a.documento_id = d.id AND a.dias = ${MARCA_SEGUIMOS})
        ORDER BY d.creado_en LIMIT ${LOTE_CONDUCTORES}`,
    )
    .all<{ doc: string; tipo: string; id: string }>();
  const yaAvisado = new Set<string>();
  for (const r of results) {
    // Se aparta ANTES de avisar: dos vueltas a la vez no mandan dos veces el mismo aviso.
    const aparto = await db
      .prepare(
        'INSERT OR IGNORE INTO avisos_vencimiento (documento_id, dias, conductor_id) VALUES (?, ?, ?)',
      )
      .bind(r.doc, MARCA_SEGUIMOS, r.id)
      .run();
    // Con varios documentos viejos, el conductor recibe UN aviso por vuelta (el del más viejo).
    if (!aparto.meta.changes || yaAvisado.has(r.id)) continue;
    yaAvisado.add(r.id);
    try {
      await notificar(env, db, { id: r.id, app: 'repartidor' }, (i) => ({
        ...textoSeguimos(r.tipo, i === 'en' ? 'en' : 'es'),
        datos: { tipo: 'papeles', documento: r.tipo },
      }));
      salida.conductores += 1;
    } catch (e) {
      console.error('documentos esperando: no se pudo avisar al conductor', r.id, String(e));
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
  const r = await documentosEsperando(db);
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
