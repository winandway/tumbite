import { CARROCERIAS_CAMION, type ConfigCamiones, enSilencio } from '@tumbite/compartido';
import { SQL_CONECTADO_REAL } from '../conectadosReales';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { notificar } from '../notificaciones';
import { enviarSms } from '../sms';
import { type Zona, relojDe } from './comun';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. A quién le llega una carga nueva: el aviso de Driver a los
 * camiones de la ciudad (o al camión que el cliente escogió) y, además, un mensaje de texto a quien no
 * está conectado. El mensaje de texto tiene cuatro frenos: el interruptor, las horas de silencio y
 * los topes por cliente, por camión y por ciudad en un día. Cada aviso se anota ANTES de salir, así
 * dos toques seguidos no mandan dos.
 */
const TOPE_AVISOS_POR_CARGA = 120;
const LISTA = CARROCERIAS_CAMION.map((c) => `'${c}'`).join(', ');

type Destino = { id: string; telefono: string | null; conectado: number; smsHoy: number };

export type CargaParaAvisar = {
  id: string;
  clienteId: string;
  queLleva: string;
  recoger: string;
  entregar: string;
  /** Si el cliente le avisó a un solo camión. */
  camionId: string | null;
};

async function destinos(db: D1Database, zonaId: string, camionId: string | null) {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.telefono, MAX(CASE WHEN ${SQL_CONECTADO_REAL} THEN 1 ELSE 0 END) AS conectado,
              (SELECT COUNT(*) FROM camiones_avisos s WHERE s.conductor_id = u.id AND s.canal = 'sms'
                  AND s.creado_en > datetime('now', '-1 day')) AS smsHoy
         FROM vehiculos v
         JOIN usuarios u ON u.id = v.conductor_id AND u.activo = 1
         JOIN repartidores d ON d.usuario_id = u.id
         JOIN kyc k ON k.usuario_id = u.id AND k.estado = 'aprobado'
         LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
        WHERE v.tipo = 'carro' AND v.estado = 'aprobado' AND v.carroceria IN (${LISTA})
          AND COALESCE(f.visible, 1) = 1 AND d.zona_id = ?1 AND (?2 = '' OR v.id = ?2)
        GROUP BY u.id ORDER BY conectado DESC, smsHoy LIMIT ${TOPE_AVISOS_POR_CARGA}`,
    )
    .bind(zonaId, camionId ?? '')
    .all<Destino>();
  return results;
}

/** Aparta el aviso (una fila por carga, conductor y canal). Falso si ya había salido. */
async function apartar(
  db: D1Database,
  carga: CargaParaAvisar,
  conductorId: string,
  zonaId: string,
  canal: 'aviso' | 'sms',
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
  const lista = await destinos(db, zona.id, carga.camionId);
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

  let sms = 0;
  const { hora } = relojDe(zona.zonaHoraria);
  if (cfg.smsActivo && !enSilencio(hora, cfg)) {
    let delCliente = cfg.smsPorClienteDia - (await contar(db, 'cliente_id', carga.clienteId));
    let deLaCiudad = cfg.smsPorCiudadDia - (await contar(db, 'zona_id', zona.id));
    for (const d of lista) {
      if (delCliente <= 0 || deLaCiudad <= 0) break;
      // A quien está conectado ya le sonó Driver; el mensaje de texto es para quien no lo tiene abierto.
      if (d.conectado === 1 || !d.telefono || d.smsHoy >= cfg.smsPorCamionDia) continue;
      if (!(await apartar(db, carga, d.id, zona.id, 'sms'))) continue;
      delCliente--;
      deLaCiudad--;
      // Sin precio ni datos de la carga: lo que escribió el cliente no viaja por mensaje de texto.
      const texto = directo
        ? `Divoox: un cliente necesita tu camion en ${zona.nombre}. Abre Divoox Driver y ponle tu precio.`
        : `Divoox: hay una carga nueva en ${zona.nombre} para tu camion. Abre Divoox Driver y pon tu precio.`;
      const salio = await enviarSms(env, db, {
        usuarioId: d.id,
        pedidoId: null,
        tipo: 'camiones_carga',
        telefono: d.telefono,
        texto,
      }).catch((e: unknown) => {
        console.error('camiones: mensaje de texto de carga', String(e));
        return false;
      });
      if (salio) sms++;
      else {
        // No salió (sin permiso de mensajes, sin proveedor): no le gasta el tope a nadie.
        await db
          .prepare(
            "DELETE FROM camiones_avisos WHERE carga_id = ? AND conductor_id = ? AND canal = 'sms'",
          )
          .bind(carga.id, d.id)
          .run();
        delCliente++;
        deLaCiudad++;
      }
    }
  }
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
