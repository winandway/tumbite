import { correoComercioSinCarta } from './avisos';
import { avisarPorWhatsapp } from './avisosWhatsapp';
import { esHoraDeRecordar } from './comercioContactos';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { ZONA_REVISION_TIENDAS } from './panicoZona';
import { sqlTieneQueVender } from './servicioSinOferta';
import { AVISO } from './whatsappPlantillasAvisos';

/**
 * C-COMERCIO-SIN-CARTA (25 dic 2026, Richard: «piden aceptar la cuenta, nosotros la aceptamos, pero
 * luego se quedan allí… es culpa de nosotros si no tenemos un sistema que ayude a armar la estructura
 * de los restaurantes») — todos los países.
 *
 * Lo que pasaba: al aprobar un comercio le llegaba UN correo que ni nombraba la carta, y nada más. La
 * app Merchant ya tiene su asistente («Paso n de 4») y la lista de activación exige un plato para
 * abrir, pero nadie volvía a buscar al comercio que no entraba. En producción había comercios
 * aprobados con la carta vacía y ningún pedido de comida.
 *
 * La regla: al comercio APROBADO que todavía no tiene nada que vender se le recuerda que suba sus
 * primeros platos: aviso en la app Merchant, correo y WhatsApp (plantilla de utilidad, cuando Meta la
 * apruebe). El primero a la hora de aprobado; después uno cada 48 horas; cuatro en total. Solo en
 * horario de oficina, nunca a cuentas internas o de prueba ni a quien pidió la baja. Deja de salir en
 * cuanto carga su primer plato. Una lectura por vuelta; escribe solo cuando hay a quién recordar.
 */
export const CANAL_SIN_CARTA = 'recordatorio_carta_comercio';
export const HORAS_ENTRE_RECORDATORIOS_CARTA = 48;
export const MAX_RECORDATORIOS_CARTA = 4;
export const MINUTOS_ANTES_DEL_PRIMERO_CARTA = 60;
export const POR_VUELTA_CARTA = 10;
/** Cuántos platos se le piden para empezar (el primero ya lo deja vender). */
export const PLATOS_PARA_EMPEZAR = 3;

/** El comercio aprobado que todavía no tiene nada que vender. Alias `r` (comercio) y `u` (dueño). */
export const SQL_COMERCIO_SIN_CARTA = `r.estado = 'aprobado' AND NOT ${sqlTieneQueVender('r')}
  AND u.activo = 1
  AND NOT (COALESCE(u.es_prueba, 0) = 1 OR lower(u.correo) LIKE '%@windoce.com' OR lower(u.nombre) LIKE '%soporte%')
  AND COALESCE(r.zona_id, '') != '${ZONA_REVISION_TIENDAS}'`;

const SQL_LE_TOCA = `${SQL_COMERCIO_SIN_CARTA}
  AND COALESCE(r.aprobado_en, r.creado_en) < datetime('now', '-${MINUTOS_ANTES_DEL_PRIMERO_CARTA} minutes')
  AND NOT EXISTS (SELECT 1 FROM rezagados_bajas b WHERE b.usuario_id = u.id)
  AND (SELECT COUNT(*) < ${MAX_RECORDATORIOS_CARTA}
              AND COALESCE(MAX(m.creado_en), '') <= datetime('now', '-${HORAS_ENTRE_RECORDATORIOS_CARTA} hours')
         FROM rezagados_mensajes m WHERE m.usuario_id = u.id AND m.canal = '${CANAL_SIN_CARTA}'
          AND m.referencia = r.id) = 1`;

type Fila = {
  id: string;
  nombre: string;
  zona_id: string | null;
  dueno: string;
  dueno_nombre: string;
  correo: string;
  idioma: string | null;
};

export type RecordatorioCarta = {
  restauranteId: string;
  aviso: boolean;
  whatsapp: string | null;
  correo: boolean;
};

/** Recuerda a UN comercio que suba su carta. Nunca lanza. */
export async function recordarCarta(env: Env, db: D1Database, f: Fila): Promise<RecordatorioCarta> {
  const idioma: 'es' | 'en' = f.idioma === 'en' ? 'en' : 'es';
  const primerNombre = String(f.dueno_nombre ?? '').split(' ')[0] || f.nombre;
  // Se aparta la fila ANTES de mandar: si dos vueltas se cruzan, la segunda ya no lo elige.
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, numero, estado, referencia, texto)
       VALUES (?1, ?2, 'carta', ?3, 'reloj',
         (SELECT COUNT(*) + 1 FROM rezagados_mensajes WHERE usuario_id = ?2 AND canal = ?3 AND referencia = ?4),
         'enviando', ?4, 'sube tu carta')`,
    )
    .bind(id, f.dueno, CANAL_SIN_CARTA, f.id)
    .run();
  const aviso = await notificar(env, db, { id: f.dueno, app: 'restaurante' }, (i) => ({
    titulo: i === 'en' ? 'Add your first dishes' : 'Sube tus primeros platos',
    cuerpo:
      i === 'en'
        ? `${f.nombre} is approved. Add your first ${PLATOS_PARA_EMPEZAR} dishes with their price to start selling.`
        : `${f.nombre} ya está aprobado. Sube tus primeros ${PLATOS_PARA_EMPEZAR} platos con su precio para empezar a vender.`,
    datos: { tipo: 'sube_tu_carta', restauranteId: f.id },
  }))
    .then(() => true)
    .catch((e: unknown) => {
      console.error('comercio sin carta: aviso', String(e));
      return false;
    });
  const whatsapp = await avisarPorWhatsapp(env, db, {
    usuarioId: f.dueno,
    aviso: AVISO.comercioCarta,
    evento: `comercio-carta:${id}`,
    zonaId: f.zona_id,
    valores: () => [primerNombre, f.nombre],
  }).catch(() => null);
  const correo = await correoComercioSinCarta(env, {
    correo: f.correo,
    nombre: f.dueno_nombre,
    idioma,
    restaurante: f.nombre,
    platos: PLATOS_PARA_EMPEZAR,
  })
    .then((r) => Boolean(r.ok))
    .catch((e: unknown) => {
      console.error('comercio sin carta: correo', String(e));
      return false;
    });
  const salio = aviso || correo || whatsapp === 'enviado';
  await db
    .prepare('UPDATE rezagados_mensajes SET estado = ?, detalle = ? WHERE id = ?')
    .bind(salio ? 'enviado' : 'fallido', JSON.stringify({ aviso, whatsapp, correo }), id)
    .run();
  return { restauranteId: f.id, aviso, whatsapp, correo };
}

/** La vuelta del reloj (una vez por hora, en horario de oficina). */
export async function recordarComerciosSinCarta(
  env: Env,
  db: D1Database,
  ahora = new Date(),
): Promise<RecordatorioCarta[]> {
  if (!esHoraDeRecordar(ahora)) return [];
  const { results } = await db
    .prepare(
      `SELECT r.id, r.nombre, r.zona_id, u.id AS dueno, u.nombre AS dueno_nombre, u.correo, u.idioma
         FROM restaurantes r JOIN usuarios u ON u.id = r.dueno_id
        WHERE ${SQL_LE_TOCA}
        ORDER BY COALESCE(r.aprobado_en, r.creado_en) DESC LIMIT ?`,
    )
    .bind(POR_VUELTA_CARTA)
    .all<Fila>();
  const hechos: RecordatorioCarta[] = [];
  for (const f of results) hechos.push(await recordarCarta(env, db, f));
  return hechos;
}

/** Los comercios aprobados sin nada que vender (para el equipo y el reporte). */
export async function comerciosSinCarta(db: D1Database, limite = 200) {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.nombre, r.zona_id AS zonaId, r.aprobado_en AS aprobadoEn,
              (SELECT COUNT(*) FROM rezagados_mensajes m WHERE m.usuario_id = u.id
                  AND m.canal = '${CANAL_SIN_CARTA}' AND m.referencia = r.id) AS recordatorios
         FROM restaurantes r JOIN usuarios u ON u.id = r.dueno_id
        WHERE ${SQL_COMERCIO_SIN_CARTA}
        ORDER BY r.zona_id, r.nombre LIMIT ?`,
    )
    .bind(limite)
    .all<{
      id: string;
      nombre: string;
      zonaId: string | null;
      aprobadoEn: string | null;
      recordatorios: number;
    }>();
  return results;
}
