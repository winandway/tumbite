import { etiquetarDesconexion } from './historialConexion';
import {
  OFERTAS_SIN_RESPUESTA_SEGUIDAS,
  RADIO_OFERTA_FABRICA,
  radioDeLaOferta,
} from '@tumbite/compartido';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { leerAjustesTrabadas } from './trabadasAjustes';

/**
 * C-OFERTAS-SIN-RESPUESTA (8 dic 2026, emergencia de Fabián en Guayana) — todos los países. Como Uber
 * («si no respondes varias solicitudes seguidas, te desconectamos»): con 3 ofertas seguidas vencidas
 * sin respuesta, el conductor pasa a desconectado y se le dice por qué. Antes seguía «conectado»
 * tragándose ofertas (su app no sonaba) y los pasajeros esperaban por él. Ver cuentasTrabadas.ts.
 */

/** Ofertas seguidas sin respuesta que desconectan al conductor. */
export { OFERTAS_SIN_RESPUESTA_SEGUIDAS };

/**
 * Las últimas ofertas que el conductor tuvo que decidir (viajes y envíos, y pedidos de comida),
 * contadas desde la última vez que el sistema lo desconectó por esto. Una «retirada» (otro la tomó o
 * el pasajero canceló) no cuenta: él no tuvo que decidir nada.
 *
 * C-REPARTO-SIN-ESPERAS (28 dic 2026, decisión de Gerencia): tampoco cuenta la oferta vencida cuyo aviso
 * falló por nuestro lado (`no_enviado`) y que la app nunca llegó a mostrar (no se enteró), ni la de un
 * viaje que le quedaba más lejos que el tope normal de ese viaje (`ofertaLejana`). La de `sin_telefono`
 * (sin permiso de avisos o sin aparato registrado) SÍ cuenta: es el conductor que C-OFERTAS-SIN-RESPUESTA
 * saca de línea para que no haga esperar a los pasajeros.
 */
const SQL_ULTIMAS_DECIDIDAS = `
  SELECT estado, en, km, servicio, pais, distancia_m FROM (
    SELECT f.estado, COALESCE(f.respondida_en, f.creada_en) AS en, f.km, o.servicio_id AS servicio,
           z.pais, q.distancia_m
      FROM ofertas_operacion f
      LEFT JOIN operaciones o ON o.id = f.operacion_id
      LEFT JOIN zonas z ON z.id = o.zona_id
      LEFT JOIN viajes v ON v.operacion_id = f.operacion_id
      LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
     WHERE f.conductor_id = ?1 AND f.estado IN ('vencida', 'aceptada', 'rechazada')
       AND NOT (f.estado = 'vencida' AND f.vista_en IS NULL AND COALESCE(f.aviso_estado, '') = 'no_enviado')
    UNION ALL
    SELECT estado, COALESCE(respondida_en, creada_en) AS en, NULL, NULL, NULL, NULL FROM ofertas
     WHERE repartidor_id = ?1 AND estado IN ('vencida', 'aceptada', 'rechazada')
  )
  WHERE en > COALESCE((SELECT MAX(x.en) FROM conductor_desconexiones x
                        WHERE x.conductor_id = ?1 AND x.motivo = 'ofertas_sin_respuesta'), '')
    AND en > datetime('now', '-1 day')
  ORDER BY en DESC LIMIT ?2`;

type UltimaDecidida = {
  estado: string;
  en: string;
  km: number | null;
  servicio: string | null;
  pais: string | null;
  distancia_m: number | null;
};

/** Cuántas de más se leen, por si entre las últimas hay lejanas que no cuentan. */
const LEJANAS_DE_SOBRA = 12;
/** Si con esas no alcanza para decidir, se lee más, hasta aquí: las ofertas de un día entero de un conductor. */
const TOPE_ULTIMAS_DECIDIDAS = 240;

/**
 * Una oferta vencida de un viaje que le quedaba más lejos que el tope normal de ese viaje: el que sale
 * de su largo con las reglas de fábrica, aunque el panel tenga el radio más abierto. Dejarla pasar no es
 * «no responder»: no suma en la racha.
 */
export function ofertaLejana(r: UltimaDecidida): boolean {
  if (r.estado !== 'vencida' || r.km == null || !r.servicio || r.distancia_m == null) return false;
  const { topeKm } = radioDeLaOferta(RADIO_OFERTA_FABRICA, {
    servicio: r.servicio,
    pais: r.pais,
    kmViaje: Number(r.distancia_m) / 1000,
    minutosBuscando: 0,
  });
  return Number(r.km) > topeKm;
}

/**
 * Si las últimas N ofertas que tuvo que decidir vencieron todas sin respuesta: desde cuándo.
 * C-TRABADAS-AUTO: N es el umbral del panel (`umbral`); sin él, el de fábrica.
 */
export async function rachaSinRespuesta(
  db: D1Database,
  conductorId: string,
  umbral: number = OFERTAS_SIN_RESPUESTA_SEGUIDAS,
) {
  // Casi siempre basta la primera lectura. Solo si entre las últimas hay tantas lejanas que no se llega
  // a `umbral` (más de LEJANAS_DE_SOBRA seguidas), se lee más: si no, una racha de verdad quedaba tapada.
  for (
    let limite = umbral + LEJANAS_DE_SOBRA;
    ;
    limite = Math.min(limite * 4, TOPE_ULTIMAS_DECIDIDAS)
  ) {
    const { results: todas } = await db
      .prepare(SQL_ULTIMAS_DECIDIDAS)
      .bind(conductorId, limite)
      .all<UltimaDecidida>();
    const results = todas.filter((r) => !ofertaLejana(r)).slice(0, umbral);
    // Una respondida entre las que cuentan corta la racha: no hace falta leer más.
    if (!results.every((r) => r.estado === 'vencida')) return null;
    if (results.length >= umbral) return { desde: results.at(-1)?.en ?? '' };
    // No hay más ofertas que leer, o ya se leyó el día entero: no hay racha.
    if (todas.length < limite || limite >= TOPE_ULTIMAS_DECIDIDAS) return null;
  }
}

/** El aviso en la app, con el número real de ofertas (el umbral del panel). */
export const avisoSinRespuesta = (n: number) =>
  ({
    titulo: { es: 'Te desconectamos', en: 'You’re offline' },
    cuerpo: {
      es: `No respondiste ${n} ofertas seguidas, así que te desconectamos para no hacer esperar a los pasajeros. Abre Divoox Driver, revisa que esté actualizada y con los avisos permitidos, y conéctate de nuevo cuando estés listo.`,
      en: `You didn’t answer ${n} requests in a row, so we took you offline so riders don’t wait. Open Divoox Driver, make sure it’s up to date with notifications allowed, and go online again when you’re ready.`,
    },
  }) as const;
export const AVISO_SIN_RESPUESTA = avisoSinRespuesta(OFERTAS_SIN_RESPUESTA_SEGUIDAS);

/**
 * C-OFERTAS-SIN-RESPUESTA: después de vencer ofertas, a cada conductor que acumuló la racha se lo
 * pasa a desconectado (solo si está conectado y sin trabajo en curso: un viaje aceptado nunca se le
 * quita, C-UN-VIAJE-UN-CONDUCTOR) y se le avisa por qué. Una escritura por desconectado.
 */
export async function desconectarSinRespuesta(
  env: Env | undefined,
  db: D1Database,
  conductores: readonly string[],
): Promise<string[]> {
  const hechos: string[] = [];
  // C-TRABADAS-AUTO: el umbral y el interruptor salen del panel (una lectura por tanda de vencidas).
  const ajustes = await leerAjustesTrabadas(db);
  if (!ajustes.desconectar) return hechos;
  const aviso = avisoSinRespuesta(ajustes.ofertasSeguidas);
  for (const id of [...new Set(conductores)].slice(0, 50)) {
    if (!(await rachaSinRespuesta(db, id, ajustes.ofertasSeguidas))) continue;
    const r = await db
      .prepare(
        `UPDATE repartidores SET conectado = 0
          WHERE usuario_id = ?1 AND conectado = 1
            AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = ?1)
            AND NOT EXISTS (SELECT 1 FROM pedidos p WHERE p.repartidor_id = ?1
                              AND p.estado IN ('aceptado','listo','en_camino'))`,
      )
      .bind(id)
      .run();
    if (!Number(r.meta?.changes ?? 0)) continue;
    await db.batch([
      db
        .prepare(
          "INSERT INTO conductor_desconexiones (id, conductor_id, motivo) VALUES (?, ?, 'ofertas_sin_respuesta')",
        )
        .bind(nuevoId(), id),
      etiquetarDesconexion(db, id, 'ofertas_sin_respuesta', 'servidor'),
    ]);
    hechos.push(id);
    if (env)
      await notificar(env, db, { id, app: 'repartidor' }, (i) => ({
        titulo: aviso.titulo[i === 'en' ? 'en' : 'es'],
        cuerpo: aviso.cuerpo[i === 'en' ? 'en' : 'es'],
        datos: { tipo: 'desconectado_sin_respuesta' },
      })).catch((e: unknown) => console.error('sin respuesta: aviso en la app', String(e)));
  }
  return hechos;
}
