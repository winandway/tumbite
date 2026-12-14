import type { Env } from './env';
import { type Idioma, notificar } from './notificaciones';

/**
 * C-VIAJE-SIN-EMPEZAR (14 dic 2026, orden de Gerencia) — todos los países · Moto, Carro, Envíos y
 * Camiones. Viaje 595c9cac de Valencia: el conductor tocó «Llegué», se encontró con el pasajero y
 * viajaron sin meter el código ni deslizar «Empezar». El viaje quedó más de una hora en «llegó», sin
 * registrarse ni cobrarse, y nada lo detectaba hasta la media hora de C-ESPERA-CON-TOPE.
 *
 * A los MINUTOS_RECORDAR_INICIO minutos de «Llegué» sin empezar, al conductor y al pasajero les llega
 * UN aviso (una fila por viaje en `recordatorios_inicio_viaje`: nunca dos). A los
 * MINUTOS_ESPERA_TRABADA (15) el viaje ya sale como trabado en Operación y en el panel del Gerente
 * (cuentasTrabadas.ts).
 */
export const MINUTOS_RECORDAR_INICIO = 5;
/** Como mucho tantos viajes por vuelta del reloj. */
const LOTE = 50;

type Rol = 'conductor' | 'pasajero';

/** El texto del recordatorio: lo que tiene que hacer cada uno, y por qué. */
export function textoRecordarInicio(rol: Rol, envio: boolean, idioma: Idioma) {
  if (envio)
    return rol === 'conductor'
      ? idioma === 'es'
        ? {
            titulo: '¿Ya tienes el paquete?',
            cuerpo:
              'Toma la foto y desliza «Recogí el paquete» para empezar el envío, o tu pago no queda registrado.',
          }
        : {
            titulo: 'Do you have the package?',
            cuerpo:
              'Take the photo and slide “Picked up the package” to start the delivery, or your payment won’t be recorded.',
          }
      : idioma === 'es'
        ? {
            titulo: 'Tu conductor llegó a buscar el paquete',
            cuerpo: 'Entrégale el paquete para que empiece el envío.',
          }
        : {
            titulo: 'Your driver is here for the package',
            cuerpo: 'Hand over the package so the delivery can start.',
          };
  return rol === 'conductor'
    ? idioma === 'es'
      ? {
          titulo: '¿Ya se encontraron?',
          cuerpo:
            'Mete el código del pasajero para empezar el viaje, o tu pago no queda registrado.',
        }
      : {
          titulo: 'Did you meet your rider?',
          cuerpo: 'Enter the rider’s code to start the trip, or your payment won’t be recorded.',
        }
    : idioma === 'es'
      ? {
          titulo: '¿Ya se encontraron?',
          cuerpo:
            'Dale a tu conductor tu código de 4 números para empezar el viaje. Así tu viaje y tu pago quedan registrados.',
        }
      : {
          titulo: 'Did you meet your driver?',
          cuerpo:
            'Give your driver your 4-digit code to start the trip. That way your trip and payment are recorded.',
        };
}

/** Una vuelta del reloj: avisa una vez por viaje. Devuelve cuántos viajes recordó. */
export async function recordarViajesSinEmpezar(env: Env, db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT v.operacion_id AS id, o.conductor_id, o.cliente_id, o.tipo_operacion, o.servicio_id
         FROM viajes v JOIN operaciones o ON o.id = v.operacion_id
        WHERE v.estado = 'conductor_llego'
          AND v.llego_en < datetime('now', ?1) AND v.llego_en > datetime('now', '-1 day')
          AND NOT EXISTS (SELECT 1 FROM recordatorios_inicio_viaje r WHERE r.operacion_id = v.operacion_id)
        LIMIT ${LOTE}`,
    )
    .bind(`-${MINUTOS_RECORDAR_INICIO} minutes`)
    .all<{
      id: string;
      conductor_id: string | null;
      cliente_id: string | null;
      tipo_operacion: string;
      servicio_id: string | null;
    }>();
  let recordados = 0;
  for (const v of results) {
    // Primero la marca: si dos vueltas se cruzan, solo una avisa.
    const marca = await db
      .prepare('INSERT OR IGNORE INTO recordatorios_inicio_viaje (operacion_id) VALUES (?)')
      .bind(v.id)
      .run();
    if (!marca.meta.changes) continue;
    recordados++;
    const envio = v.tipo_operacion !== 'viaje_pasajero';
    const datos = {
      tipo: 'viaje',
      viajeId: v.id,
      paso: 'sin_empezar',
      servicio: v.servicio_id ?? '',
    };
    for (const [rol, id, app] of [
      ['conductor', v.conductor_id, 'repartidor'],
      ['pasajero', v.cliente_id, 'cliente'],
    ] as const) {
      if (!id) continue;
      await notificar(env, db, { id, app }, (i) => ({
        ...textoRecordarInicio(rol, envio, i),
        datos,
      })).catch((e: unknown) => console.error('viaje-sin-empezar: aviso', v.id, rol, e));
    }
  }
  return recordados;
}

export const TAREA_VIAJES_SIN_EMPEZAR = {
  nombre: 'viajes_sin_empezar',
  critica: false,
  // Una marca por viaje recordado.
  escriturasEsperadas: LOTE,
  correr: (env: Env, db: D1Database) => recordarViajesSinEmpezar(env, db),
};
