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

type Subida = { id: string; que: string; en: string; nueva: number; avisado: number };

/** Lo que espera al equipo hace más de dos días, lo más viejo primero. Solo lee. */
async function subidasViejas(db: D1Database): Promise<Subida[]> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.que, s.en, ${NUEVA_SQL('s.id')} AS nueva,
              EXISTS (SELECT 1 FROM avisos_vencimiento a
                       WHERE a.conductor_id = s.id AND a.dias = ${MARCA_SEGUIMOS}
                         AND a.enviado_en > datetime('now', '-${DIAS_ENTRE_AVISOS} days')) AS avisado
         FROM (${SUBIDAS_SQL}) s JOIN usuarios u ON u.id = s.id
        WHERE s.en <= datetime('now', '-${HORAS_DOCUMENTO_ESPERANDO} hours')
          AND u.rol = 'repartidor' AND u.es_prueba = 0 AND u.activo = 1
        ORDER BY s.en LIMIT 2000`,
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

/** El correo al equipo: cuántos, de cuántos, en qué pestaña, desde cuándo y de qué tipo. Sin nombres. Puro. */
export function textoEquipo(r: DocumentosEsperando, sitio: string) {
  const uno = r.documentos === 1;
  const docs = `${r.documentos} documento${uno ? '' : 's'} de conductores`;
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

type Opciones = {
  ahora?: Date;
  destinos?: () => Promise<string[]>;
  enviar?: (c: { para: string; asunto: string; texto: string }) => Promise<boolean>;
};

/**
 * La vuelta: avisa a los conductores que faltan y, una vez al día, al equipo. Un fallo de un aviso
 * suelto se anota y sigue; si falla una consulta, lanza, y quien la llama lo anota sin frenarse.
 */
export async function avisarDocumentosEsperando(env: Env, db: D1Database, o: Opciones = {}) {
  const hoy = (o.ahora ?? new Date()).toISOString().slice(0, 10);
  const salida = { equipo: 0, conductores: 0 };
  const filas = await subidasViejas(db);
  // Un aviso por conductor (el de lo que más espera), si lo subió hace poco y no se le avisó esta semana.
  const reciente = new Date(Date.now() - DIAS_AVISO_CONDUCTOR * 86_400_000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
  const vistos = new Set<string>();
  const porAvisar = filas.filter((f) => {
    if (vistos.has(f.id)) return false;
    vistos.add(f.id);
    return !Number(f.avisado) && f.en >= reciente;
  });
  for (const r of porAvisar.slice(0, LOTE_CONDUCTORES)) {
    // Se aparta ANTES de avisar: dos vueltas a la vez no mandan dos veces el mismo aviso.
    const aparto = await db
      .prepare(
        'INSERT OR IGNORE INTO avisos_vencimiento (documento_id, dias, conductor_id) VALUES (?, ?, ?)',
      )
      .bind(`${r.id}|${r.que}|${r.en}`, MARCA_SEGUIMOS, r.id)
      .run();
    if (!aparto.meta.changes) continue;
    try {
      const tipo = tipoDe(r.que);
      await notificar(env, db, { id: r.id, app: 'repartidor' }, (i) => ({
        ...textoSeguimos(tipo, i === 'en' ? 'en' : 'es'),
        datos: { tipo: 'papeles', documento: tipo },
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
