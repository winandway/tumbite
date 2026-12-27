import { paisDelCodigoZona, sinPlusCode, sinReferencia } from '@tumbite/compartido';
import { esServicioDeEnvio } from '@tumbite/compartido';
import { avisarPorWhatsapp, primerNombre } from './avisosWhatsapp';
import type { Env } from './env';
import { type Idioma, notificar } from './notificaciones';
import { AVISO, type NombreAviso } from './whatsappPlantillasAvisos';

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard vía Gerencia) — todos los países. Moto, Carro
 * y Envíos (comparten `viajes`, `repartirOperaciones` y estas rutas).
 *
 * Sus palabras: «cuando el conductor acepte la carrera, no se la quite, a menos que el cliente cancele
 * la carrera o el mismo conductor la cancele… que no se la quite por falta de conexión».
 *
 * Lo que pasaba (viaje c3339768, producción, 6 dic): el conductor aceptó, perdió internet unos minutos
 * y a los 5 el reloj le quitó el viaje («Recuperación: un conductor sin señal…» de
 * `repartirOperaciones`). El pasajero canceló y volvió a pedir dos veces; pasaron tres conductores y
 * al final lo llevó el primero. El internet de Venezuela se cae a cada rato: quitar por silencio hacía
 * más daño que esperar.
 *
 * Ahora:
 * - Ninguna regla de tiempo ni de silencio quita un viaje aceptado. La base tampoco lo deja: la fila
 *   («asignado» → «buscando», actor «sistema») se borró de `transiciones_viaje` (schema.sql).
 * - Un viaje aceptado solo cambia de conductor si el conductor lo suelta, o si el pasajero cancela o
 *   pide «Buscar otro conductor» (`POST /datos/viajes/:id/otro-conductor`).
 * - A los 2 minutos sin ubicación el pasajero ve «Tu conductor está sin señal. Sigue en camino.
 *   Última ubicación hace X min» con el último punto en el mapa (`senalDelConductor`).
 * - A los 3 minutos, UN aviso informativo al conductor: «¿Sigues en camino?». No quita nada.
 * - Si se lo quitan (pasajero cancela o pide otro), al instante «Esta carrera ya no es tuya, no vayas»
 *   (avisosViaje: aviso por la app y WhatsApp de respaldo) y su app, al preguntar por su viaje, recibe
 *   `perdido` y pone la pantalla roja. Toda ubicación, «llegué» o «inicié» de quien ya no es el dueño
 *   se rechaza con el código `viaje_no_es_tuyo`.
 */

/** Minutos sin ubicación para que el pasajero vea «señal débil». */
export const MINUTOS_SENAL_DEBIL = 2;
/** Minutos sin ubicación para el aviso informativo «¿Sigues en camino?» al conductor. */
export const MINUTOS_SIGUES_EN_CAMINO = 3;
/** Cuánto tiempo la app del conductor puede enterarse de que un viaje dejó de ser suyo. */
export const HORAS_VIAJE_PERDIDO = 2;
/** Código estable para las apps: esa operación ya no es de este conductor. */
export const CODIGO_VIAJE_NO_ES_TUYO = 'viaje_no_es_tuyo';
/** `datos.tipo` del aviso «¿Sigues en camino?». */
export const TIPO_AVISO_SIGUES_EN_CAMINO = 'viaje_sigues_en_camino';
/** El `tipo` de la marca en `eventos_operacion` (una vez por viaje y conductor; la ficha lo nombra). */
export const EVENTO_AVISO_SIGUES_EN_CAMINO = 'aviso_sigues_en_camino';
/** Motivo guardado en la transición cuando el pasajero pide otro conductor. */
export const MOTIVO_CLIENTE_PIDIO_OTRO = 'cliente_pidio_otro';

export type MotivoPerdido = 'cliente_cancelo' | 'cliente_pidio_otro' | 'soporte';

/** El aviso informativo al conductor, en su idioma. `envio`: habla del envío y del cliente. */
export function textoSiguesEnCamino(envio: boolean, i: Idioma): { titulo: string; cuerpo: string } {
  return i === 'en'
    ? {
        titulo: 'Are you still on your way?',
        cuerpo: `We’re not getting your location. The ${envio ? 'delivery' : 'ride'} is still yours: when your signal is back, open Divoox Driver so the ${envio ? 'customer' : 'rider'} can see you.`,
      }
    : {
        titulo: '¿Sigues en camino?',
        cuerpo: `No recibimos tu ubicación. El ${envio ? 'envío' : 'viaje'} sigue siendo tuyo: cuando vuelva la señal, abre Divoox Driver para que el ${envio ? 'cliente' : 'pasajero'} te vea.`,
      };
}

/** El celular tiene avisos activos de Divoox Driver (o un token viejo sin app guardada). */
export async function tieneAvisosDriver(db: D1Database, conductorId: string) {
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM dispositivos WHERE usuario_id = ? AND activo = 1
         AND (app IS NULL OR app = 'repartidor') LIMIT 1`,
    )
    .bind(conductorId)
    .first<{ si: number }>();
  return Boolean(f);
}

export const claveSiguesEnCamino = (operacionId: string, conductorId: string) =>
  `sigues-en-camino:${operacionId}:${conductorId}`;

export type CanalAviso = 'app' | 'whatsapp' | 'sin_canal' | 'repetido' | 'sin_env';

/**
 * «¿Sigues en camino?» al conductor: solo informa, nunca cambia el viaje. Una vez por viaje y
 * conductor (la marca va ANTES del aviso: dos relojes a la vez no avisan dos veces). Siempre a su
 * campana; si su celular no tiene avisos de Driver, por WhatsApp de utilidad. Nunca lanza.
 */
export async function avisarSiguesEnCamino(
  env: Env | undefined,
  db: D1Database,
  v: { operacionId: string; conductorId: string; servicioId: string; zonaId: string | null },
): Promise<CanalAviso> {
  if (!env) return 'sin_env';
  try {
    const r = await db
      .prepare(
        `INSERT OR IGNORE INTO eventos_operacion (operacion_id, tipo, actor_rol, idempotencia, datos_json)
         VALUES (?, ?, 'sistema', ?, json_object('conductor', ?))`,
      )
      .bind(
        v.operacionId,
        EVENTO_AVISO_SIGUES_EN_CAMINO,
        claveSiguesEnCamino(v.operacionId, v.conductorId),
        v.conductorId,
      )
      .run();
    if (!r.meta.changes) return 'repetido';
    const envio = esServicioDeEnvio(v.servicioId);
    const conApp = await tieneAvisosDriver(db, v.conductorId);
    await notificar(env, db, { id: v.conductorId, app: 'repartidor' }, (i) => ({
      ...textoSiguesEnCamino(envio, i),
      datos: { tipo: TIPO_AVISO_SIGUES_EN_CAMINO, viajeId: v.operacionId, servicio: v.servicioId },
    }));
    if (conApp) return 'app';
    const w = await whatsappAlConductor(
      env,
      db,
      v.conductorId,
      AVISO.conductorSiguesEnCamino,
      `sigues-en-camino:${v.operacionId}`,
      v.zonaId,
      () => [],
    );
    return w ? 'whatsapp' : 'sin_canal';
  } catch (e) {
    console.error('sigues en camino: aviso al conductor', v.operacionId, e);
    return 'sin_canal';
  }
}

/**
 * WhatsApp de respaldo a un conductor (la pieza única `avisarPorWhatsapp`: topes, gasto, permiso y
 * nunca a cuentas internas ni de prueba). El primer valor es su nombre; `mas` agrega los demás. Si no
 * sale, queda dicho en el registro (nunca en silencio). Devuelve si salió.
 */
export async function whatsappAlConductor(
  env: Env,
  db: D1Database,
  conductorId: string,
  plantilla: NombreAviso,
  evento: string,
  zonaId: string | null,
  mas: (i: Idioma) => string[],
): Promise<boolean> {
  const u = await db
    .prepare('SELECT nombre FROM usuarios WHERE id = ?')
    .bind(conductorId)
    .first<{ nombre: string | null }>();
  const w = await avisarPorWhatsapp(env, db, {
    usuarioId: conductorId,
    aviso: plantilla,
    evento,
    zonaId,
    valores: (i) => [primerNombre(u?.nombre) || (i === 'en' ? 'driver' : 'conductor'), ...mas(i)],
  });
  if (w === 'enviado') return true;
  console.warn(
    `aviso al conductor: no tiene avisos de Driver y el WhatsApp no salió (${w})`,
    evento,
    w === 'plantilla_no_aprobada' ? `falta aprobar en Meta la plantilla ${plantilla}` : '',
  );
  return false;
}

/**
 * Los viajes aceptados (todavía sin empezar) cuyo conductor lleva más de 3 minutos sin ubicación y
 * no recibió el aviso. Recorre solo los viajes en `asignado` o `conductor_llego` y busca la marca por
 * su `idempotencia` única (índice): nunca recorre `eventos_operacion` entera. SOLO LEE.
 */
export async function viajesPorAvisarSiguesEnCamino(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT v.operacion_id, o.conductor_id, o.servicio_id, o.zona_id
         FROM viajes v JOIN operaciones o ON o.id = v.operacion_id
         JOIN repartidores d ON d.usuario_id = o.conductor_id
        WHERE v.estado IN ('asignado', 'conductor_llego')
          AND (d.ubicacion_en IS NULL OR d.ubicacion_en < datetime('now', ?1))
          AND v.asignado_en < datetime('now', ?1)
          AND NOT EXISTS (SELECT 1 FROM eventos_operacion e
                           WHERE e.idempotencia = 'sigues-en-camino:' || v.operacion_id || ':' || o.conductor_id)
        LIMIT 50`,
    )
    .bind(`-${MINUTOS_SIGUES_EN_CAMINO} minutes`)
    .all<{
      operacion_id: string;
      conductor_id: string;
      servicio_id: string;
      zona_id: string | null;
    }>();
  return results;
}

/** Del motivo y el resultado de la asignación cerrada, por qué el viaje dejó de ser suyo. */
export function motivoPerdido(resultado: string, motivo: string | null): MotivoPerdido | null {
  if (motivo === MOTIVO_CLIENTE_PIDIO_OTRO) return 'cliente_pidio_otro';
  if (resultado === 'reasignada_soporte') return 'soporte';
  if (resultado === 'cancelada')
    return motivo === 'cancelado_por_pasajero' ? 'cliente_cancelo' : 'soporte';
  return null;
}

/**
 * El último viaje que dejó de ser de este conductor sin que él lo soltara (el pasajero canceló o pidió
 * otro, o soporte lo pasó o lo canceló), en las últimas horas. La app pone la pantalla roja (una vez
 * por viaje: lo visto se guarda en el teléfono). Lee por el índice `asignaciones_conductor`.
 */
export async function viajePerdido(db: D1Database, conductorId: string) {
  const { results } = await db
    .prepare(
      `SELECT a.operacion_id, a.fin, a.resultado, a.motivo, o.servicio_id, o.zona_id,
              -- C-CANCELACION-TIEMPO-Y-DISTANCIA: lo que se le acreditó por esta cancelación (si hubo).
              (SELECT d.monto FROM deudas_pasajero d JOIN libro l ON l.referencia = 'cancelacion-credito:' || d.id
                WHERE d.operacion_id = a.operacion_id AND d.conductor_id = a.conductor_id
                  AND d.motivo = 'cancelacion' LIMIT 1) AS pago_monto,
              (SELECT d.moneda FROM deudas_pasajero d
                WHERE d.operacion_id = a.operacion_id AND d.conductor_id = a.conductor_id
                  AND d.motivo = 'cancelacion' LIMIT 1) AS pago_moneda,
              -- C-AVISO-CANCELADA-CLARO: lo que el conductor necesita saber de esa carrera.
              (SELECT v.origen_direccion FROM viajes v WHERE v.operacion_id = a.operacion_id) AS recogida,
              (SELECT oo.km FROM ofertas_operacion oo
                WHERE oo.operacion_id = a.operacion_id AND oo.conductor_id = a.conductor_id) AS km,
              CAST((julianday(a.fin) - julianday(a.inicio)) * 1440 AS INTEGER) AS minutos
         FROM asignaciones_operacion a
         JOIN operaciones o ON o.id = a.operacion_id
        WHERE a.conductor_id = ? AND a.inicio > datetime('now', ?) AND a.fin IS NOT NULL
          AND a.resultado IN ('cancelada', 'reasignada_soporte', 'liberada_sistema')
        ORDER BY a.inicio DESC LIMIT 3`,
    )
    .bind(conductorId, `-${HORAS_VIAJE_PERDIDO} hours`)
    .all<{
      operacion_id: string;
      fin: string;
      resultado: string;
      motivo: string | null;
      servicio_id: string;
      zona_id: string | null;
      pago_monto: number | null;
      pago_moneda: string | null;
      recogida: string | null;
      km: number | null;
      minutos: number | null;
    }>();
  for (const f of results) {
    const motivo = motivoPerdido(f.resultado, f.motivo);
    if (motivo)
      return {
        id: f.operacion_id,
        fin: f.fin,
        envio: esServicioDeEnvio(f.servicio_id),
        motivo,
        // C-CANCELACION-TIEMPO-Y-DISTANCIA: la pantalla roja dice cuánto se le pagó.
        pago:
          motivo === 'cliente_cancelo' && Number(f.pago_monto ?? 0) > 0 && f.pago_moneda
            ? { monto: Number(f.pago_monto), moneda: f.pago_moneda }
            : null,
        // C-AVISO-CANCELADA-CLARO: la recogida, a cuántos km aceptó y cuántos minutos fue suya.
        // C-REFERENCIA-PRIVADA: ya no es suya, así que no ve la referencia de la persona.
        recogida: f.recogida ? sinReferencia(sinPlusCode(f.recogida) || f.recogida) : null,
        km: f.km == null ? null : Math.round(Number(f.km) * 10) / 10,
        // C-DISTANCIA-POR-PAIS: la pantalla muestra millas en EE. UU. y km en el resto.
        pais: paisDelCodigoZona(f.zona_id),
        minutos: f.minutos == null ? null : Math.max(0, Number(f.minutos)),
      };
  }
  return null;
}

/**
 * Lo que ve el pasajero de la señal de su conductor en un viaje aceptado: después de 2 minutos sin
 * ubicación, «señal débil» con los minutos desde la última. Solo cambia lo que se muestra.
 */
export function senalDelConductor(
  estado: string,
  minutosSinUbicacion: number | null | undefined,
): { debil: boolean; minutos: number | null } {
  const activo = ['asignado', 'conductor_llego', 'en_curso'].includes(estado);
  const min = minutosSinUbicacion == null ? null : Math.max(0, Math.floor(minutosSinUbicacion));
  return { debil: activo && min != null && min >= MINUTOS_SENAL_DEBIL, minutos: min };
}

/**
 * C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026): ¿este viaje ya tuvo otro conductor que lo soltó antes del
 * actual? (`liberaciones` sube cada vez que un conductor lo suelta.) En ese viaje el cargo de «no se
 * presentó» no sale solo: el pasajero pudo irse con el primero, o esperar a ese en la misma puerta.
 * Solo lee.
 */
export async function viajeReofrecido(db: D1Database, operacionId: string): Promise<boolean> {
  const f = await db
    .prepare('SELECT liberaciones FROM viajes WHERE operacion_id = ?')
    .bind(operacionId)
    .first<{ liberaciones: number }>();
  return Number(f?.liberaciones ?? 0) > 0;
}
