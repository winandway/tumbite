import { CARROCERIAS_CAMION, type ConfigCamiones, enSilencio } from '@tumbite/compartido';
import { SQL_CONECTADO_REAL } from '../conectadosReales';
import { enviarCorreo } from '../correo';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { notificar } from '../notificaciones';
import { enviarSms } from '../sms';
import { SQL_CAPACIDAD_KG, type Zona, relojDe, sqlSinBloqueo } from './comun';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. A quién le llega una carga nueva (orden de Richard, 26 dic 2026:
 * «mandar SMS masivo, no… que le llegue un correo al dueño del camión y que le llegue por la aplicación»):
 *
 * - Publicada para todos: el aviso de Driver y un correo a cada camión de la ciudad que puede con ese
 *   peso. NUNCA un mensaje de texto, tampoco con el interruptor encendido.
 * - «Avisarle que lo necesito» a un camión concreto: el aviso de Driver y, si está desconectado, UN
 *   mensaje de texto, con sus frenos: el interruptor, las horas de silencio y los topes del día por
 *   cliente, por camión y por ciudad.
 *
 * A un conductor con un bloqueo entre él y el cliente (en cualquier sentido) no le llega nada.
 * Cada aviso se anota ANTES de salir, así dos toques seguidos no mandan dos.
 */
const TOPE_AVISOS_POR_CARGA = 120;
const LISTA = CARROCERIAS_CAMION.map((c) => `'${c}'`).join(', ');

type Destino = {
  id: string;
  telefono: string | null;
  correo: string;
  idioma: string;
  conectado: number;
  smsHoy: number;
};

export type CargaParaAvisar = {
  id: string;
  clienteId: string;
  queLleva: string;
  recoger: string;
  entregar: string;
  dia: string;
  pesoKg: number | null;
  /** Si el cliente le avisó a un solo camión. */
  camionId: string | null;
};

async function destinos(db: D1Database, zonaId: string, carga: CargaParaAvisar) {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.telefono, u.correo, u.idioma, MAX(CASE WHEN ${SQL_CONECTADO_REAL} THEN 1 ELSE 0 END) AS conectado,
              (SELECT COUNT(*) FROM camiones_avisos s WHERE s.conductor_id = u.id AND s.canal = 'sms'
                  AND s.creado_en > datetime('now', '-1 day')) AS smsHoy
         FROM vehiculos v
         JOIN usuarios u ON u.id = v.conductor_id AND u.activo = 1
         JOIN repartidores d ON d.usuario_id = u.id
         JOIN kyc k ON k.usuario_id = u.id AND k.estado = 'aprobado'
         LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
        WHERE v.tipo = 'carro' AND v.estado = 'aprobado' AND v.carroceria IN (${LISTA})
          AND COALESCE(f.visible, 1) = 1 AND d.zona_id = ?1 AND (?2 = '' OR v.id = ?2)
          AND (?3 IS NULL OR ${SQL_CAPACIDAD_KG} >= ?3)
          AND ${sqlSinBloqueo('u.id', '?4')}
        GROUP BY u.id ORDER BY conectado DESC, smsHoy LIMIT ${TOPE_AVISOS_POR_CARGA}`,
    )
    .bind(zonaId, carga.camionId ?? '', carga.pesoKg, carga.clienteId)
    .all<Destino>();
  return results;
}

/** Aparta el aviso (una fila por carga, conductor y canal). Falso si ya había salido. */
async function apartar(
  db: D1Database,
  carga: CargaParaAvisar,
  conductorId: string,
  zonaId: string,
  canal: 'aviso' | 'sms' | 'correo',
) {
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO camiones_avisos (id, carga_id, cliente_id, conductor_id, zona_id, canal)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(nuevoId(), carga.id, carga.clienteId, conductorId, zonaId, canal)
    .run();
  return Number(r.meta.changes) > 0;
}

const contar = async (db: D1Database, columna: 'cliente_id' | 'zona_id', valor: string) =>
  Number(
    (
      await db
        .prepare(
          `SELECT COUNT(*) AS n FROM camiones_avisos WHERE ${columna} = ? AND canal = 'sms'
             AND creado_en > datetime('now', '-1 day')`,
        )
        .bind(valor)
        .first<{ n: number }>()
    )?.n ?? 0,
  );

/**
 * El mensaje de texto de «Avisarle que lo necesito»: uno, al camión que el cliente escogió, y solo si
 * está desconectado (al conectado ya le sonó Driver). Devuelve 1 si salió.
 */
async function mensajeAlCamion(
  env: Env,
  db: D1Database,
  cfg: ConfigCamiones,
  zona: Zona,
  carga: CargaParaAvisar,
  d: Destino,
): Promise<number> {
  if (!cfg.smsActivo || enSilencio(relojDe(zona.zonaHoraria).hora, cfg)) return 0;
  if (d.conectado === 1 || !d.telefono || d.smsHoy >= cfg.smsPorCamionDia) return 0;
  if ((await contar(db, 'cliente_id', carga.clienteId)) >= cfg.smsPorClienteDia) return 0;
  if ((await contar(db, 'zona_id', zona.id)) >= cfg.smsPorCiudadDia) return 0;
  if (!(await apartar(db, carga, d.id, zona.id, 'sms'))) return 0;
  // Sin precio ni datos de la carga: lo que escribió el cliente no viaja por mensaje de texto.
  const salio = await enviarSms(env, db, {
    usuarioId: d.id,
    pedidoId: null,
    tipo: 'camiones_carga',
    telefono: d.telefono,
    texto: `Divoox: un cliente necesita tu camion en ${zona.nombre}. Abre Divoox Driver y ponle tu precio.`,
  }).catch((e: unknown) => {
    console.error('camiones: mensaje de texto de carga', String(e));
    return false;
  });
  if (salio) return 1;
  // No salió (sin permiso de mensajes, sin proveedor): no le gasta el tope a nadie.
  await db
    .prepare(
      "DELETE FROM camiones_avisos WHERE carga_id = ? AND conductor_id = ? AND canal = 'sms'",
    )
    .bind(carga.id, d.id)
    .run();
  return 0;
}

/** Lo que escribió el cliente, en una línea y sin enlaces ni correos: va dentro de un correo de Divoox. */
const enUnaLinea = (texto: string) =>
  texto
    .replace(/(https?:\/\/|www\.)\S+/gi, ' ')
    .replace(/\S+@\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * El correo de una carga nueva a cada camión. Sale por la pieza de siempre, con su freno del cupo del
 * día: solo sirve en el momento, así que con el cupo alto se omite en vez de guardarse para mañana.
 * Nunca lanza: lo que falle queda en el registro.
 */
async function avisarPorCorreo(
  env: Env,
  db: D1Database,
  zona: Zona,
  carga: CargaParaAvisar,
  lista: Destino[],
) {
  const [queLleva, recoger, entregar] = [carga.queLleva, carga.recoger, carga.entregar].map(
    enUnaLinea,
  );
  const uno = async (d: Destino) => {
    if (!d.correo || !(await apartar(db, carga, d.id, zona.id, 'correo'))) return;
    const en = d.idioma === 'en';
    const kg = carga.pesoKg?.toLocaleString(en ? 'en-US' : 'es-VE', { useGrouping: true });
    const texto = en
      ? [
          `There is a new load in ${zona.nombre}.`,
          '',
          `What: ${queLleva}`,
          ...(kg ? [`Weight: ${kg} kg`] : []),
          `From: ${recoger}`,
          `To: ${entregar}`,
          `Day: ${carga.dia}`,
          '',
          'Open Divoox Driver and send your price.',
        ]
      : [
          `Hay una carga nueva en ${zona.nombre}.`,
          '',
          `Qué lleva: ${queLleva}`,
          ...(kg ? [`Peso: ${kg} kg`] : []),
          `Se recoge en: ${recoger}`,
          `Se entrega en: ${entregar}`,
          `Día: ${carga.dia}`,
          '',
          'Abre Divoox Driver y pon tu precio.',
        ];
    const r = await enviarCorreo(env, {
      de: 'avisos',
      para: d.correo,
      asunto: en ? `New load in ${zona.nombre}` : `Carga nueva en ${zona.nombre}`,
      texto: texto.join('\n'),
      idioma: en ? 'en' : 'es',
      tipo: 'camiones: carga nueva',
      prioridad: 'momento',
    });
    if (!r.ok) console.error('camiones: correo de carga', r.motivo);
  };
  for (let i = 0; i < lista.length; i += 10)
    await Promise.all(
      lista
        .slice(i, i + 10)
        .map((d) =>
          uno(d).catch((e: unknown) => console.error('camiones: correo de carga', String(e))),
        ),
    );
}

/**
 * Avisa una carga. Devuelve cuántos camiones recibieron el aviso de Driver y cuántos mensajes de
 * texto salieron. Nunca frena la publicación: lo que falle queda en el registro.
 */
export async function avisarCarga(
  env: Env,
  db: D1Database,
  cfg: ConfigCamiones,
  zona: Zona,
  carga: CargaParaAvisar,
): Promise<{ avisados: number; sms: number }> {
  const lista = await destinos(db, zona.id, carga);
  const directo = carga.camionId !== null;
  let avisados = 0;
  for (let i = 0; i < lista.length; i += 10) {
    const tanda = await Promise.all(
      lista.slice(i, i + 10).map(async (d) => {
        if (!(await apartar(db, carga, d.id, zona.id, 'aviso'))) return false;
        await notificar(env, db, { id: d.id, app: 'repartidor' }, (idioma) =>
          idioma === 'en'
            ? {
                titulo: directo ? 'A customer needs your truck' : `New load in ${zona.nombre}`,
                cuerpo: `${carga.queLleva}. From ${carga.recoger} to ${carga.entregar}. Open it and send your price.`,
                datos: { tipo: 'camiones_carga', cargaId: carga.id },
              }
            : {
                titulo: directo ? 'Un cliente necesita tu camión' : `Carga nueva en ${zona.nombre}`,
                cuerpo: `${carga.queLleva}. De ${carga.recoger} a ${carga.entregar}. Ábrela y pon tu precio.`,
                datos: { tipo: 'camiones_carga', cargaId: carga.id },
              },
        ).catch((e: unknown) => console.error('camiones: aviso de carga', String(e)));
        return true;
      }),
    );
    avisados += tanda.filter(Boolean).length;
  }

  // Para todos: además, un correo a cada uno, después de responderle al cliente (sin esperar al correo).
  if (!directo) {
    const correos = avisarPorCorreo(env, db, zona, carga, lista);
    if (env.ESPERAR_DESPUES) env.ESPERAR_DESPUES(correos);
    else await correos;
  }

  const sms = directo && lista[0] ? await mensajeAlCamion(env, db, cfg, zona, carga, lista[0]) : 0;
  if (avisados > 0)
    await db
      .prepare(
        "UPDATE camiones_cargas SET avisados = avisados + ?, actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(avisados, carga.id)
      .run();
  return { avisados, sms };
}

/** Un aviso suelto a una persona (respuesta nueva, mensaje, acuerdo, paso). Nunca frena la acción. */
export async function avisarA(
  env: Env,
  db: D1Database,
  destino: { id: string; app: 'cliente' | 'repartidor' },
  es: { titulo: string; cuerpo: string },
  en: { titulo: string; cuerpo: string },
  datos: Record<string, string>,
) {
  await notificar(env, db, destino, (idioma) => ({
    ...(idioma === 'en' ? en : es),
    datos,
  })).catch((e: unknown) => console.error('camiones: aviso', String(e)));
}
