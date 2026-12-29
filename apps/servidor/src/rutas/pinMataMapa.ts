import { Hono } from 'hono';
import { z } from 'zod';
import {
  METROS_LLEGUE_LEJOS,
  esServicioDeEnvio,
  metrosEntre,
  referenciaConTasa,
  umbralInicioLejos,
} from '@tumbite/compartido';
import type { DesgloseViaje } from '@tumbite/compartido';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { reajustarReservaViaje, servicioFinancieroViaje } from '../finanzas/conductor';
import { idiomaDeLaPeticion } from '../mensajesEn';
import { notificar } from '../notificaciones';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { SQL_INICIO_SIN_CONFIRMAR } from '../regalosDivoox';
import { SQL_PUEDE_REPORTAR, reportarNoAbordo } from '../noAbordo';
import { enUnidadDelPais } from '../viajeSinPinTextos';
import { primerNombre } from '../viajeTercero';
import { paradasDe, precioDelRecorrido, viajeParaCambiar } from './paradasViaje';
import { tasaDeOperacion } from './tasasReferencia';

/**
 * C-PIN-MATA-MAPA (8 dic 2026, orden de Richard, todos los países, Moto, Carro y todo viaje de
 * pasajeros). Caso real: un estudiante pidió una moto desde su salón en la universidad; al
 * motorizado no lo dejan entrar a universidades ni residencias y tuvo que llegar hasta el salón para
 * poder empezar. Regla: si el conductor escribe el PIN correcto que tiene el pasajero, EMPIEZA el
 * viaje aunque esté lejos del punto del mapa (también sin haber marcado «Llegué»). El PIN prueba que
 * está con la persona correcta; el mapa ya no bloquea. Sin PIN, o con un PIN errado, siguen las
 * reglas de antes (C-INICIO-FUERA-DEL-PUNTO y el tope de C-VIAJE-PASOS-REALES).
 *
 * Como Uber y DiDi (docs/investigaciones-rea/2026-12-08-pin-mata-mapa.md): moverse unos metros no
 * cambia el precio. Si el viaje empieza a más de 1 km del punto, se cobra desde el punto real con la
 * misma tarifa del viaje, y el pasajero ve ese precio y lo acepta en su app antes de empezar.
 * Cada inicio queda en `inicios_viaje` (dónde y a qué distancia) y, si fue lejos, en las alertas del
 * equipo para revisión. Nunca frena un inicio con PIN salvo que el pasajero rechace el precio nuevo.
 */
export const pinMataMapa = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Desde esta distancia al punto marcado, el viaje se cobra desde el punto real. */
export const METROS_PRECIO_DESDE_PUNTO_REAL = 1000;
/** El conductor que se mueve poco después de proponer sigue en el mismo punto (no se repregunta). */
const METROS_MISMA_PROPUESTA = 300;

export const CODIGO_PIN_PARA_INICIAR = 'PIN_PARA_INICIAR';
export const CODIGO_PRECIO_PUNTO_REAL = 'PRECIO_PUNTO_REAL';

export const PIN_PARA_INICIAR =
  'Estás lejos del punto de recogida. Si ya estás con tu pasajero, pídele su PIN para empezar.';
export const ESPERA_PASAJERO_PRECIO =
  'Empiezas a más de 1 km del punto marcado: tu pasajero tiene que aceptar el precio desde aquí en su app. Pídele que lo confirme y vuelve a deslizar.';
export const PASAJERO_NO_ACEPTO =
  'Tu pasajero no aceptó el precio desde aquí. Empieza a menos de 1 km del punto marcado, con el mismo precio, o suelta el viaje.';

type FilaInicio = {
  precio_estado: 'pendiente' | 'aceptado' | 'rechazado' | null;
  propuesta_lat: number | null;
  propuesta_lng: number | null;
  propuesta_distancia_m: number | null;
  total_antes: number | null;
  total_nuevo: number | null;
  desglose_json: string | null;
  ruta_distancia_m: number | null;
  ruta_duracion_s: number | null;
  ruta_fuente: string | null;
};

const filaInicio = (db: D1Database, id: string) =>
  db
    .prepare(
      `SELECT precio_estado, propuesta_lat, propuesta_lng, propuesta_distancia_m, total_antes,
              total_nuevo, desglose_json, ruta_distancia_m, ruta_duracion_s, ruta_fuente
         FROM inicios_viaje WHERE operacion_id = ?`,
    )
    .bind(id)
    .first<FilaInicio>();

const mismaPropuesta = (f: FilaInicio | null, yo: { lat: number; lng: number }) =>
  f?.propuesta_lat != null &&
  f.propuesta_lng != null &&
  metrosEntre({ lat: f.propuesta_lat, lng: f.propuesta_lng }, yo) <= METROS_MISMA_PROPUESTA;

/** El pasajero ya aceptó en su app el precio desde este punto: es su sí a que va con ese conductor. */
export async function aceptoElPrecioDesdeAqui(
  db: D1Database,
  id: string,
  yo: { lat: number; lng: number },
): Promise<boolean> {
  const f = await filaInicio(db, id);
  return f?.precio_estado === 'aceptado' && f.total_nuevo != null && mismaPropuesta(f, yo);
}

/** Dónde empezó de verdad el viaje (una fila por viaje; nunca frena el inicio). */
export async function guardarInicioViaje(
  db: D1Database,
  id: string,
  i: {
    lat: number | null;
    lng: number | null;
    distanciaM: number | null;
    conPin: boolean;
    /** C-INICIO-IMPOSIBLE-DE-OLVIDAR: el pasajero tiene que contestar «¿Ya vas en el viaje?». */
    pedirConfirmacion?: boolean;
  },
) {
  await db
    .prepare(
      `INSERT INTO inicios_viaje (operacion_id, lat, lng, distancia_recogida_m, con_pin, iniciado_en)
       VALUES (?1, ?2, ?3, ?4, ?5, datetime('now'))
       ON CONFLICT(operacion_id) DO UPDATE SET lat = ?2, lng = ?3, distancia_recogida_m = ?4,
         con_pin = ?5, iniciado_en = datetime('now'), actualizado_en = datetime('now'),
         precio_estado = CASE WHEN total_nuevo IS NULL THEN NULL ELSE precio_estado END`,
    )
    .bind(id, i.lat, i.lng, i.distanciaM, i.conPin ? 1 : 0)
    .run();
  // La misma fila de la propuesta de precio, pero sin precio nuevo: aquí solo se pregunta si va.
  if (i.pedirConfirmacion)
    await db
      .prepare(
        `UPDATE inicios_viaje SET precio_estado = 'pendiente', propuesta_lat = NULL, propuesta_lng = NULL,
            propuesta_distancia_m = distancia_recogida_m, total_antes = NULL, total_nuevo = NULL,
            desglose_json = NULL WHERE operacion_id = ?`,
      )
      .bind(id)
      .run();
}

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, devolución del revisor): el viaje empezó a más de 1 km de
 * la recogida con el precio acordado. Al pasajero se le pregunta «¿Ya vas en el viaje?» por el mismo
 * camino del precio desde el punto real. El viaje sigue; si no contesta que sí, el cobro va a revisión.
 */
export async function preguntarSiVaEnElViaje(env: Env, db: D1Database, id: string) {
  const v = await db
    .prepare(
      `SELECT o.cliente_id, v.pasajero_nombre FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.id = ?`,
    )
    .bind(id)
    .first<{ cliente_id: string; pasajero_nombre: string | null }>();
  if (!v) return;
  const persona = primerNombre(v.pasajero_nombre);
  await notificar(env, db, { id: v.cliente_id, app: 'cliente' }, (i) => ({
    titulo:
      i === 'en'
        ? persona
          ? `Is ${persona} on the ride?`
          : 'Are you on the ride?'
        : persona
          ? `¿${persona} ya va en el viaje?`
          : '¿Ya vas en el viaje?',
    cuerpo:
      i === 'en'
        ? 'Your driver started the ride away from the pickup point. Open Divoox and confirm it.'
        : 'Tu conductor inició el viaje lejos del punto de recogida. Abre Divoox y confírmalo.',
    datos: { tipo: 'viaje', viajeId: id, paso: 'confirmar_viaje' },
  }));
}

/** Lo que ve el pasajero mientras no contesta «¿Ya vas en el viaje?» (en curso o recién terminado). */
export async function confirmarViajeParaPasajero(
  db: D1Database,
  id: string,
): Promise<{ distanciaM: number } | null> {
  const f = await db
    .prepare(
      `SELECT i.distancia_recogida_m AS m FROM inicios_viaje i JOIN viajes v ON v.operacion_id = i.operacion_id
        WHERE i.operacion_id = ? AND ${SQL_INICIO_SIN_CONFIRMAR} AND ${SQL_PUEDE_REPORTAR}
          AND NOT EXISTS (SELECT 1 FROM reportes_no_abordo r WHERE r.operacion_id = i.operacion_id)`,
    )
    .bind(id)
    .first<{ m: number | null }>();
  return f ? { distanciaM: Number(f.m ?? 0) } : null;
}

/**
 * C-LLEGUE-LEJOS (9 dic 2026, orden de Richard: a él le pasó en un carro; el GPS del pasajero lo
 * ponía a unos 500 m metido en un monte y la app decía «No has llegado al punto»). Como Uber y DiDi,
 * «Llegué» se puede tocar aunque el GPS diga que está lejos: la espera empieza a correr y el pasajero
 * recibe su aviso con sonido. El candado contra el fraude: si «Llegué» se tocó a más de 300 m del
 * punto (o sin ubicación reciente) y el viaje NO empieza con el PIN, el cobro por cancelación o por
 * «no se presentó» no sale solo: queda en revisión del equipo. Con el PIN correcto, el viaje empieza
 * y no pasa nada más.
 */
export { METROS_LLEGUE_LEJOS };

/** Dónde tocó «Llegué» el conductor (una fila por viaje; nunca frena el paso). */
export async function guardarLlegada(
  db: D1Database,
  id: string,
  l: {
    pendiente?: boolean;
    gestoMs?: number;
    conductor?: string;
    lat: number | null;
    lng: number | null;
    distanciaM: number | null;
    precisionM: number | null;
  },
) {
  const lejos = l.pendiente || l.distanciaM == null || l.distanciaM > METROS_LLEGUE_LEJOS;
  await db
    .prepare(
      `INSERT INTO llegadas_viaje (operacion_id, lat, lng, distancia_m, precision_m, lejos,actualizado_en)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6,COALESCE(?8,datetime('now')) WHERE EXISTS (SELECT 1 FROM operaciones o JOIN viajes v ON v.operacion_id=o.id WHERE o.id=?1 AND (?7 IS NULL OR o.conductor_id=?7) AND v.estado='asignado')
       ON CONFLICT(operacion_id) DO UPDATE SET en_punto_en=NULL, lat = ?2, lng = ?3, distancia_m = ?4,
         precision_m = ?5, lejos = ?6, actualizado_en = excluded.actualizado_en`,
    )
    .bind(
      id,
      l.lat,
      l.lng,
      l.distanciaM == null ? null : Math.round(l.distanciaM),
      l.precisionM == null ? null : Math.round(l.precisionM),
      lejos ? 1 : 0,
      l.conductor ?? null,
      l.gestoMs == null ? null : new Date(l.gestoMs).toISOString().slice(0, 23).replace('T', ' '),
    )
    .run();
  return lejos;
}

/**
 * ¿El cobro de este viaje va a revisión? Sí, si «Llegué» se tocó lejos y el viaje no empezó con el
 * PIN del pasajero. Devuelve la distancia (null = sin ubicación) o `undefined` si se cobra normal.
 */
export async function llegadaLejosSinPin(
  db: D1Database,
  id: string,
): Promise<{ distanciaM: number | null } | undefined> {
  const f = await db
    .prepare(
      `SELECT l.distancia_m, (SELECT i.con_pin FROM inicios_viaje i WHERE i.operacion_id = l.operacion_id) AS con_pin
         FROM llegadas_viaje l WHERE l.operacion_id = ? AND l.lejos = 1 AND l.en_punto_en IS NULL`,
    )
    .bind(id)
    .first<{ distancia_m: number | null; con_pin: number | null }>();
  if (!f || Number(f.con_pin ?? 0) === 1) return undefined;
  return { distanciaM: f.distancia_m };
}

/**
 * C-LLEGUE-LEJOS-HONESTO (17 dic 2026, orden de Richard: un pasajero de Guayana vio «Tu conductor
 * llegó» y «Se está cobrando la espera» con el conductor a varias cuadras). La espera corre de verdad
 * desde `llego_en`, salvo que «Llegué» se haya tocado lejos: entonces corre desde `en_punto_en` (el
 * pasajero confirmó que lo ve, o el GPS del conductor ya lo puso a 300 m o menos del punto) y, hasta
 * entonces, no corre ni se muestra ni se cobra. Una sola pieza de SQL para el conductor, el pasajero
 * y el cierre de la cuenta (`v` es la tabla `viajes`).
 */
export { SQL_ESPERA_DESDE } from '../esperaProtegida';

/** ¿La espera de este viaje todavía no empezó porque «Llegué» fue lejos y nadie lo confirmó? */
export const SQL_LLEGADA_SIN_CONFIRMAR = `EXISTS (SELECT 1 FROM llegadas_viaje l WHERE l.operacion_id = v.operacion_id AND l.lejos = 1 AND l.en_punto_en IS NULL)`;

/**
 * Marca desde cuándo corre la espera de un viaje que quedó con «Llegué» lejos. Idempotente: solo la
 * primera vez escribe. Devuelve true si la espera ya corría o empezó ahora.
 */
export async function ponerEnPunto(
  db: D1Database,
  id: string,
  conductor?: string,
  asignacion?: string,
): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE llegadas_viaje SET en_punto_en = datetime('now'), actualizado_en = datetime('now')
        WHERE operacion_id = ? AND lejos = 1 AND en_punto_en IS NULL
          AND EXISTS (SELECT 1 FROM viajes v WHERE v.operacion_id = llegadas_viaje.operacion_id AND v.estado = 'conductor_llego' AND (?2 IS NULL OR (v.asignado_en=?3 AND (SELECT conductor_id FROM operaciones WHERE id=v.operacion_id)=?2)))`,
    )
    .bind(id, conductor ?? null, asignacion ?? null)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

/** Guarda el cobro que NO salió solo porque «Llegué» fue lejos: lo resuelve el equipo. */
export async function cargoARevision(
  db: D1Database,
  id: string,
  c: { motivo: 'cancelacion' | 'no_se_presento'; monto: number; moneda: string },
) {
  await db
    .prepare(
      `UPDATE llegadas_viaje SET cargo_motivo = ?2, cargo_monto = ?3, cargo_moneda = ?4,
         cargo_estado = 'revision', actualizado_en = datetime('now') WHERE operacion_id = ?1`,
    )
    .bind(id, c.motivo, c.monto, c.moneda)
    .run();
}

/**
 * Antes de empezar con PIN lejos del punto. Hasta 1 km: empieza con el precio de siempre. Más lejos:
 * calcula el precio desde el punto real con la tarifa COPIADA del viaje; si cambia, se lo propone al
 * pasajero y responde 409 al conductor hasta que lo acepte. Devuelve una nota para la alerta.
 */
export async function precioDesdePuntoReal(
  env: Env,
  db: D1Database,
  id: string,
  yo: { lat: number; lng: number },
  distanciaM: number,
): Promise<string | null> {
  if (distanciaM <= METROS_PRECIO_DESDE_PUNTO_REAL) return null;
  const v = await viajeParaCambiar(db, id);
  if (!v || esServicioDeEnvio(v.servicio_id)) return null;
  // C-PRECIO-ZONA: el precio fijo de la zona no depende del recorrido.
  if (v.precio_zona != null) return 'precio de la zona: no cambia';
  const fila = await filaInicio(db, id);
  if (fila?.precio_estado === 'rechazado' && mismaPropuesta(fila, yo))
    throw new ErrorDatos(
      enUnidadDelPais(PASAJERO_NO_ACEPTO, v.pais),
      'pin',
      409,
      CODIGO_PRECIO_PUNTO_REAL,
    );
  if (fila?.precio_estado === 'pendiente' && mismaPropuesta(fila, yo))
    throw new ErrorDatos(
      enUnidadDelPais(ESPERA_PASAJERO_PRECIO, v.pais),
      'pin',
      409,
      CODIGO_PRECIO_PUNTO_REAL,
    );
  const paradas = await paradasDe(db, id);
  const todas = paradas.map((p) => ({ lat: p.lat, lng: p.lng, direccion: p.direccion }));
  let calculo;
  try {
    calculo = await precioDelRecorrido(
      env,
      db,
      v,
      yo,
      { lat: Number(v.destino_lat), lng: Number(v.destino_lng) },
      todas,
      'Desde aquí el viaje es demasiado largo para este servicio.',
      'destino',
    );
  } catch (e) {
    // Sin poder calcular, el viaje empieza con su precio (el PIN no se frena) y queda la nota.
    console.error('pin-mata-mapa: precio desde el punto real', id, e);
    return 'no se pudo calcular el precio desde el punto real: sigue el precio acordado';
  }
  const totalActual = Number(v.total);
  const totalNuevo = calculo.desglose.total;
  if (totalNuevo === totalActual) return 'el precio desde el punto real es el mismo';
  const topeTarjeta = v.autorizado == null ? totalActual : Number(v.autorizado);
  if (v.metodo_pago === 'tarjeta' && totalNuevo > topeTarjeta)
    return 'con tarjeta el precio no sube: sigue el precio acordado';
  await db
    .prepare(
      `INSERT INTO inicios_viaje (operacion_id, precio_estado, propuesta_lat, propuesta_lng,
          propuesta_distancia_m, total_antes, total_nuevo, desglose_json, ruta_distancia_m,
          ruta_duracion_s, ruta_fuente)
       VALUES (?1, 'pendiente', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
       ON CONFLICT(operacion_id) DO UPDATE SET precio_estado = 'pendiente', propuesta_lat = ?2,
         propuesta_lng = ?3, propuesta_distancia_m = ?4, total_antes = ?5, total_nuevo = ?6,
         desglose_json = ?7, ruta_distancia_m = ?8, ruta_duracion_s = ?9, ruta_fuente = ?10,
         actualizado_en = datetime('now')`,
    )
    .bind(
      id,
      yo.lat,
      yo.lng,
      distanciaM,
      totalActual,
      totalNuevo,
      JSON.stringify({ desglose: calculo.desglose, tarifaNueva: calculo.tarifaNueva }),
      calculo.ruta.distanciaM,
      calculo.ruta.duracionS,
      calculo.ruta.fuente,
    )
    .run();
  await notificar(env, db, { id: v.cliente_id, app: 'cliente' }, (i) => ({
    titulo: i === 'en' ? 'Confirm the price from here' : 'Confirma el precio desde aquí',
    cuerpo:
      i === 'en'
        ? 'Your driver is with you away from the pickup point. Open the ride to see the price from here.'
        : 'Tu conductor está contigo lejos del punto marcado. Abre el viaje para ver el precio desde aquí.',
    datos: { tipo: 'viaje', viajeId: id },
  })).catch((e: unknown) => console.error('pin-mata-mapa: aviso al pasajero', id, e));
  throw new ErrorDatos(
    enUnidadDelPais(ESPERA_PASAJERO_PRECIO, v.pais),
    'pin',
    409,
    CODIGO_PRECIO_PUNTO_REAL,
  );
}

/** Lo que ve el pasajero mientras hay un precio desde el punto real por confirmar. */
export async function recogidaRealParaPasajero(db: D1Database, id: string) {
  const f = await filaInicio(db, id).catch((e: unknown) => {
    console.error('pin-mata-mapa: propuesta del pasajero', id, e);
    return null;
  });
  if (f?.precio_estado !== 'pendiente' || f.total_nuevo == null || f.total_antes == null)
    return null;
  return {
    totalActual: Number(f.total_antes),
    totalNuevo: Number(f.total_nuevo),
    distanciaM: Number(f.propuesta_distancia_m ?? 0),
  };
}

/** El pasajero acepta (o no) el precio desde donde está con su conductor. */
pinMataMapa.post('/viajes/:id/recogida-real', limiteIntentos(20, 60_000), async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const id = c.req.param('id');
  const d = await leerCuerpo(
    c,
    z.object({ aceptar: z.boolean(), totalVisto: z.number().int().nonnegative().optional() }),
  );
  const v = await viajeParaCambiar(db, id);
  if (!v || v.cliente_id !== u.id) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: con el viaje ya empezado no hay precio que aceptar: contesta si va.
  if (await confirmarViajeParaPasajero(db, id)) {
    if (d.aceptar)
      await db
        .prepare(
          `UPDATE inicios_viaje SET precio_estado = 'aceptado', actualizado_en = datetime('now')
            WHERE operacion_id = ? AND precio_estado = 'pendiente' AND total_nuevo IS NULL`,
        )
        .bind(id)
        .run();
    else await reportarNoAbordo(c.env, db, id, u.id);
    return c.json({ ok: true, aplicado: d.aceptar });
  }
  const f = await filaInicio(db, id);
  if (f?.precio_estado !== 'pendiente' || f.total_nuevo == null || f.propuesta_lat == null)
    throw new ErrorDatos('Ya no hay un precio por confirmar en este viaje.', undefined, 409);
  const avisarConductor = (titulo: [string, string], cuerpo: [string, string]) =>
    v.conductor_id
      ? notificar(c.env, db, { id: v.conductor_id, app: 'repartidor' }, (i) => ({
          titulo: i === 'en' ? titulo[1] : titulo[0],
          cuerpo: i === 'en' ? cuerpo[1] : cuerpo[0],
          datos: { tipo: 'viaje', viajeId: id },
        })).catch((e: unknown) => console.error('pin-mata-mapa: aviso al conductor', id, e))
      : Promise.resolve();
  if (!d.aceptar) {
    await db
      .prepare(
        "UPDATE inicios_viaje SET precio_estado = 'rechazado', actualizado_en = datetime('now') WHERE operacion_id = ? AND precio_estado = 'pendiente'",
      )
      .bind(id)
      .run();
    await avisarConductor(
      ['Tu pasajero no aceptó el precio', 'Your rider didn’t accept the price'],
      [
        `Empieza a menos de ${umbralInicioLejos('es', v.pais)} del punto marcado, con el mismo precio, o suelta el viaje.`,
        `Start within ${umbralInicioLejos('en', v.pais)} of the pickup point, at the same price, or release the ride.`,
      ],
    );
    return c.json({ ok: true, aplicado: false });
  }
  if (d.totalVisto !== Number(f.total_nuevo))
    throw new ErrorDatos('El precio cambió. Revísalo y confirma otra vez.', 'totalVisto', 409);
  if (!['asignado', 'conductor_llego'].includes(v.estado))
    throw new ErrorDatos('Este viaje ya no admite cambiar la recogida.', undefined, 409);
  let guardado: { desglose: DesgloseViaje; tarifaNueva: number };
  try {
    guardado = JSON.parse(String(f.desglose_json)) as typeof guardado;
  } catch (e) {
    console.error('pin-mata-mapa: desglose ilegible', id, e);
    throw new ErrorDatos(
      'No pudimos recalcular este viaje. Escríbenos desde Ayuda.',
      undefined,
      409,
    );
  }
  const totalActual = Number(v.total);
  const cambioId = nuevoId();
  const hecho = 'EXISTS (SELECT 1 FROM cambios_viaje WHERE id = ?)';
  await db.batch([
    // El cambio nace solo si nada se movió: mismo precio de antes y el viaje sin empezar.
    db
      .prepare(
        `INSERT INTO cambios_viaje (id, operacion_id, actor, actor_id, total_antes, total_despues,
            paradas_json, tipo, destino_json)
         SELECT ?1, ?2, 'cliente', ?3, ?4, ?5, '[]', 'recogida', ?6
          WHERE EXISTS (SELECT 1 FROM cotizaciones_viaje q JOIN viajes w ON w.cotizacion_id = q.id
                         WHERE q.id = ?7 AND q.total = ?4 AND w.operacion_id = ?2
                           AND w.estado IN ('asignado', 'conductor_llego'))
            AND EXISTS (SELECT 1 FROM inicios_viaje i WHERE i.operacion_id = ?2
                         AND i.precio_estado = 'pendiente' AND i.total_nuevo = ?5)`,
      )
      .bind(
        cambioId,
        id,
        u.id,
        totalActual,
        Number(f.total_nuevo),
        JSON.stringify({
          antes: { lat: Number(v.origen_lat), lng: Number(v.origen_lng) },
          despues: { lat: Number(f.propuesta_lat), lng: Number(f.propuesta_lng) },
        }),
        v.cot_id,
      ),
    db
      .prepare(
        `UPDATE viajes SET origen_lat = ?, origen_lng = ? WHERE operacion_id = ? AND ${hecho}`,
      )
      .bind(f.propuesta_lat, f.propuesta_lng, id, cambioId),
    db
      .prepare(
        `UPDATE cotizaciones_viaje SET origen_lat = ?, origen_lng = ?, distancia_m = ?, duracion_s = ?,
            desglose_json = ?, total = ?, fuente_distancia = ?
          WHERE id = ? AND ${hecho}`,
      )
      .bind(
        f.propuesta_lat,
        f.propuesta_lng,
        f.ruta_distancia_m,
        f.ruta_duracion_s,
        JSON.stringify(guardado.desglose),
        Number(f.total_nuevo),
        f.ruta_fuente,
        v.cot_id,
        cambioId,
      ),
    db
      .prepare(
        `UPDATE inicios_viaje SET precio_estado = 'aceptado', actualizado_en = datetime('now')
          WHERE operacion_id = ? AND ${hecho}`,
      )
      .bind(id, cambioId),
    db
      .prepare(`DELETE FROM llegadas_estimadas WHERE clave = ? AND ${hecho}`)
      .bind(`viaje:${id}`, cambioId),
  ]);
  const quedo = await db.prepare('SELECT 1 FROM cambios_viaje WHERE id = ?').bind(cambioId).first();
  if (!quedo)
    throw new ErrorDatos(
      'El viaje cambió mientras lo confirmabas. Vuelve a intentarlo.',
      undefined,
      409,
    );
  // La comisión apartada del conductor se pone al día con el precio nuevo (nunca frena).
  if (v.conductor_id)
    await reajustarReservaViaje(db, {
      servicio: servicioFinancieroViaje(v.servicio_id),
      pais: v.pais,
      ciudad: v.zona_id,
      moneda: v.moneda,
      operacionId: id,
      conductorId: v.conductor_id,
      valor: Number(f.total_nuevo) - Number(guardado.tarifaNueva ?? 0),
      cambioId,
    }).catch((e: unknown) => console.error('pin-mata-mapa: reajuste de la comisión', id, e));
  await avisarConductor(
    ['Tu pasajero aceptó el precio', 'Your rider accepted the price'],
    ['Ya puedes deslizar para empezar el viaje.', 'You can slide to start the ride now.'],
  );
  return c.json({
    ok: true,
    aplicado: true,
    total: Number(f.total_nuevo),
    referencia: referenciaConTasa(
      Number(f.total_nuevo),
      await tasaDeOperacion(db, v.pais, v.moneda, { tasa: v.ref_tasa, fecha: v.ref_fecha }),
    ),
  });
});

const AVISOS_AL_CONDUCTOR = new Map([
  [
    'afuera',
    {
      es: 'Estoy afuera, en la entrada.',
      en: 'I’m outside, at the entrance.',
      titulo: ['Tu pasajero está afuera', 'Your rider is outside'],
    },
  ],
  [
    'voy_a_la_entrada',
    {
      es: 'Voy saliendo a la entrada.',
      en: 'I’m heading to the entrance.',
      titulo: ['Tu pasajero va a la entrada', 'Your rider is heading to the entrance'],
    },
  ],
] as const);

/**
 * El pasajero avisa con un toque «Estoy afuera» o «Voy a la entrada» (universidades, residencias y
 * conjuntos que no dejan entrar al conductor). Llega como mensaje del chat del viaje y como aviso de
 * la app; nunca por SMS.
 */
pinMataMapa.post('/viajes/:id/aviso-conductor', limiteIntentos(6, 60_000), async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const id = c.req.param('id');
  const { tipo } = await leerCuerpo(c, z.object({ tipo: z.enum(['afuera', 'voy_a_la_entrada']) }));
  const v = await db
    .prepare(
      `SELECT o.cliente_id, o.conductor_id, v.estado, v.pin_requerido FROM operaciones o
         JOIN viajes v ON v.operacion_id = o.id WHERE o.id = ?`,
    )
    .bind(id)
    .first<{
      cliente_id: string;
      conductor_id: string | null;
      estado: string;
      pin_requerido: number;
    }>();
  if (!v || v.cliente_id !== u.id) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  if (!v.conductor_id || !['asignado', 'conductor_llego'].includes(v.estado))
    throw new ErrorDatos('Tu conductor todavía no está en camino.', undefined, 409);
  const a = AVISOS_AL_CONDUCTOR.get(tipo);
  if (!a) throw new ErrorDatos('Ese aviso no existe.', 'tipo', 422);
  const idioma = idiomaDeLaPeticion((n) => c.req.header(n));
  await db
    .prepare('INSERT INTO mensajes_viaje (operacion_id, de_usuario_id, texto) VALUES (?, ?, ?)')
    .bind(id, u.id, idioma === 'en' ? a.en : a.es)
    .run();
  const conductorId = v.conductor_id;
  await notificar(c.env, db, { id: conductorId, app: 'repartidor' }, (i) => ({
    titulo: i === 'en' ? a.titulo[1] : a.titulo[0],
    // C-VIAJE-SIN-PIN: el PIN solo se nombra si este viaje lo lleva (el de un menor).
    cuerpo:
      Number(v.pin_requerido) === 1
        ? i === 'en'
          ? 'If you can’t get in, wait at the entrance and ask for their PIN to start.'
          : 'Si no te dejan entrar, espera en la entrada y pídele su PIN para empezar.'
        : i === 'en'
          ? 'If you can’t get in, wait at the entrance. When they get in, start the ride.'
          : 'Si no te dejan entrar, espera en la entrada. Cuando suba, inicia el viaje.',
    datos: { tipo: 'viaje', viajeId: id, mensaje: '1' },
  })).catch((e: unknown) => console.error('pin-mata-mapa: aviso «estoy afuera»', id, e));
  return c.json({ ok: true });
});

/**
 * C-LLEGUE-LEJOS-HONESTO: «Ya lo veo». Con «Llegué» marcado lejos, el pasajero le confirma a la app que
 * su conductor ya está con él; desde ese momento corre la espera (y, si tarda, se cobra normal: el
 * pasajero mismo dijo que lo ve). Idempotente y solo con el conductor ya marcado como llegado.
 */
pinMataMapa.post('/viajes/:id/confirmar-llegada', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const id = c.req.param('id');
  const v = await db
    .prepare(
      `SELECT o.cliente_id, v.estado FROM operaciones o
         JOIN viajes v ON v.operacion_id = o.id WHERE o.id = ?`,
    )
    .bind(id)
    .first<{ cliente_id: string; estado: string }>();
  if (!v || v.cliente_id !== u.id) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  if (v.estado !== 'conductor_llego')
    throw new ErrorDatos('Tu conductor todavía no marcó que llegó.', undefined, 409);
  const empezo = await ponerEnPunto(db, id);
  return c.json({ ok: true, empezo });
});
