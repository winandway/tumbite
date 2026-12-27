import { SIN_COBRO_ESPERANDO_AL_EQUIPO, SIN_COBRO_RECHAZADO } from './cobroRetenido';
import { servicioFinancieroViaje } from './finanzas/conductor';

/**
 * Las tres cuentas de la pieza «viajes» de /datos/salud, cada una como lista. Viven aparte porque las
 * usan dos: la pieza (cuenta filas para decir ok o error) y su causa (C-SEMAFORO-DICE-LA-CAUSA: cuáles
 * son). Con una sola condición, la causa nunca dice otra cosa que la pieza.
 */

/**
 * Una sola pasada por las reservas de viajes (sin cruzar todo el libro con todas las operaciones): el
 * id del viaje sale de la referencia «reserva_viaje:<viaje>:<conductor>:…».
 * C-LECTURAS-SALUD: rango sobre la referencia (va por el índice único que ya existe); el LIKE recorría
 * el libro entero en cada llamada al canario.
 * C-SALUD-VIAJES-EN-REVISION: el cobro que espera al equipo tiene lo apartado a propósito;
 * y el que el equipo rechazó le devolvió la comisión al conductor porque así se decidió.
 */
export const SQL_VIAJES_COLGADOS = `SELECT r.op AS operacion, o.actualizado_en AS desde FROM (
              SELECT substr(l.referencia, 15, instr(substr(l.referencia, 15), ':') - 1) AS op,
                     l.cuenta_id, l.monto, substr(l.referencia, -18) = ':cobrada:reservado' AS cobrada
                FROM libro l
               WHERE l.referencia >= 'reserva_viaje:' AND l.referencia < 'reserva_viaje;'
                 AND l.bolsillo = 'reservado') r
            JOIN operaciones o ON o.id = r.op
           WHERE o.estado_general IN ('terminada', 'cancelada', 'sin_conductor')
             AND o.actualizado_en < datetime('now', '-10 minutes')
             AND ${SIN_COBRO_ESPERANDO_AL_EQUIPO('o.id')}
           GROUP BY r.op, r.cuenta_id
          HAVING SUM(r.monto) != 0
              OR (MAX(r.cobrada) = 0 AND o.estado_general = 'terminada' AND o.conductor_id = r.cuenta_id
                  AND o.actualizado_en >= datetime('now', '-1 day')
                  AND ${SIN_COBRO_RECHAZADO('r.op')}
                  AND EXISTS (SELECT 1 FROM viajes v
                               WHERE v.operacion_id = r.op AND v.estado = 'terminado'))`;

/** Una deuda «cobrada» sin la fecha en que se cobró. */
export const SQL_DEUDAS_SIN_FECHA =
  "SELECT id AS deuda FROM deudas_pasajero WHERE estado = 'cobrada' AND cobrada_en IS NULL";

/**
 * C-CARGA-COMISION-UNA-REGLA: con qué comisión cobra cada servicio, sacado de la misma regla que
 * aparta y cobra (`servicioFinancieroViaje`), nunca escrito aquí a mano.
 */
const SERVICIO_FINANCIERO_SQL = `CASE t.servicio_id ${[
  'moto',
  'carro',
  'envios',
  'carga',
  'motocarga',
  'motocarro',
]
  .map((s) => `WHEN '${s}' THEN '${servicioFinancieroViaje(s)}'`)
  .join(' ')} ELSE 'ride' END`;

/** C-COMISION-MONEDA: una tarifa activa en una moneda que la comisión del país no cubre. */
export const SQL_TARIFAS_SIN_COMISION = `SELECT t.zona_id AS zona, t.servicio_id AS servicio, t.moneda AS moneda
            FROM tarifas_viaje t JOIN zonas z ON z.id = t.zona_id
           WHERE t.activa = 1 AND EXISTS (SELECT 1 FROM politicas_financieras p
                   WHERE p.servicio = ${SERVICIO_FINANCIERO_SQL}
                     AND p.tipo_cuenta = 'conductor' AND p.modalidad = 'prepago' AND p.activa = 1
                     AND p.revision_legal_aprobada = 1 AND p.pais IN (z.pais, '*'))
             AND NOT EXISTS (SELECT 1 FROM politicas_financieras p
                   WHERE p.servicio = ${SERVICIO_FINANCIERO_SQL}
                     AND p.tipo_cuenta = 'conductor' AND p.modalidad = 'prepago' AND p.activa = 1
                     AND p.revision_legal_aprobada = 1 AND p.pais IN (z.pais, '*')
                     AND upper(p.moneda) = upper(t.moneda))`;
