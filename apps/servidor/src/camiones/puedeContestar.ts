import { TIPOS_DE_CAMION, carroceriasDeTipo } from '@tumbite/compartido';
import { SQL_CAPACIDAD_KG, sqlSinBloqueo } from './comun';

/** SQL: ese conductor (`?1`) tiene un camión del tipo que pide la carga `g`. */
const SQL_ES_DE_ESE_TIPO = `SELECT 1 FROM vehiculos v LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
             WHERE v.conductor_id = ?1 AND v.tipo = 'carro' AND v.estado = 'aprobado' AND COALESCE(f.visible, 1) = 1
               AND (${TIPOS_DE_CAMION.map(
                 (t) =>
                   `(g.tipo_camion = '${t}' AND v.carroceria IN (${(carroceriasDeTipo(t) ?? []).map((c) => `'${c}'`).join(', ')}))`,
               ).join(' OR ')})`;

/**
 * SQL: el conductor `?1`, de la ciudad `?2`, puede contestar la carga `g` (`r` es su respuesta, si la dio).
 * La usan su lista de cargas y la puerta de las fotos (C-CAMIONES-ASISTENTE): quien no la ve en su lista
 * tampoco abre sus fotos.
 */
export const SQL_LA_PUEDE_CONTESTAR = `g.estado = 'abierta' AND g.cliente_id != ?1
          -- Las de su ciudad, y las de otras que le avisaron (por cercanía o por destino) o ya contestó.
          AND (g.zona_id = ?2 OR r.estado = 'enviada' OR EXISTS (SELECT 1 FROM camiones_avisos s
                 WHERE s.carga_id = g.id AND s.conductor_id = ?1 AND s.canal = 'aviso'))
          AND ${sqlSinBloqueo('g.cliente_id', '?1')}
          AND (g.camion_id IS NULL OR g.camion_id IN (SELECT id FROM vehiculos WHERE conductor_id = ?1))
          AND COALESCE(r.estado, '') != 'no_interesa'
          -- Solo las que alguno de sus camiones puede llevar (la que ya contestó no se le esconde).
          AND (g.peso_kg IS NULL OR r.estado = 'enviada' OR EXISTS (
            SELECT 1 FROM vehiculos v LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
             WHERE v.conductor_id = ?1 AND v.tipo = 'carro' AND v.estado = 'aprobado'
               AND COALESCE(f.visible, 1) = 1 AND ${SQL_CAPACIDAD_KG} >= g.peso_kg))
          AND (g.tipo_camion IS NULL OR g.camion_id IS NOT NULL OR r.estado = 'enviada' OR EXISTS (${SQL_ES_DE_ESE_TIPO}))`;
