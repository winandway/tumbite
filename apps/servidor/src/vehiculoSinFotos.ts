import { HORAS_VEHICULO_SIN_FOTOS_TRABADA, type VehiculoSinFotos } from '@tumbite/compartido';
import { ZONA_REVISION_TIENDAS } from './panicoZona';
import { telefonoE164 } from './sms';
import { SQL_CUENTA_INTERNA } from './whatsappFalta';

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026, caso de Gerencia) — todos los países.
 *
 * Lo que pasaba: Driver guarda el vehículo al terminar los datos y pide las fotos en el paso
 * siguiente. Quien cerraba la app ahí quedaba con un vehículo «registrado» sin ninguna foto: 103
 * conductores reales (40 en Guayana, 35 en Valencia, 14 en El Vigía), uno de cada siete vehículos
 * nuevos. Sin la foto del frente no pueden conectarse, y el equipo no los veía juntos en ninguna cola:
 * las bandejas solo muestran a quien subió algo.
 *
 * Una sola regla, en SQL, para la lista del panel, la del Gerente de Zona, el motivo de «Cuentas
 * trabadas» y el conteo del recordatorio: el conductor real cuyo vehículo «registrado» no tiene la
 * foto del frente subida (pendiente o aprobada) y que no tiene OTRO vehículo que ya avanzó (en
 * revisión, aprobado, o registrado con su foto). Solo lee.
 *
 * Solo los vehículos con motor (carro, moto, scooter): la bicicleta y «a pie» no llevan fotos en Driver.
 *
 * Quien ya terminó algún viaje no sale (pedido del dueño de despacho): a esa persona la foto no la
 * frena (`fotoVehiculoDe`, C-FOTO-VEHICULO-PARA-EMPEZAR: a quien ya trabajaba solo se le pide), y
 * decirle al equipo que «no terminó su registro» sería falso. Si se traba, entra por sus motivos de
 * siempre, con sus avisos.
 *
 * Qué NO tocar: «subida» es pendiente o aprobada (la misma regla de `faltaParaAprobarSinEnviar`); una
 * foto rechazada o reemplazada no cuenta. Las cuentas de prueba, las nuestras y la zona de la revisión
 * de las tiendas nunca salen.
 */

const CON_FOTO_FRENTE = (v: string) =>
  `EXISTS (SELECT 1 FROM vehiculo_documentos vsf_d WHERE vsf_d.vehiculo_id = ${v}.id
            AND vsf_d.tipo = 'foto_frente' AND vsf_d.estado IN ('pendiente', 'aprobado'))`;

/** En SQL: el vehículo `v` está guardado sin la foto del frente y su conductor no tiene otro que avanzó. */
export const sqlVehiculoSinFotos = (v = 'v') => `(${v}.estado = 'registrado'
  AND ${v}.tipo IN ('carro', 'moto', 'scooter')
  AND NOT ${CON_FOTO_FRENTE(v)}
  AND NOT EXISTS (SELECT 1 FROM operaciones vsf_op WHERE vsf_op.conductor_id = ${v}.conductor_id
        AND vsf_op.estado_general = 'terminada')
  AND NOT EXISTS (SELECT 1 FROM vehiculos vsf_o WHERE vsf_o.conductor_id = ${v}.conductor_id
        AND vsf_o.id <> ${v}.id
        AND (vsf_o.estado IN ('en_revision', 'aprobado')
             OR (vsf_o.estado = 'registrado' AND ${CON_FOTO_FRENTE('vsf_o')}))))`;

/** En SQL: la persona `u` es un conductor real (ni prueba, ni cuenta nuestra, ni dada de baja). */
export const sqlConductorRealSinFotos = (u = 'u') =>
  `(${u}.rol = 'repartidor' AND ${u}.activo = 1 AND NOT ${SQL_CUENTA_INTERNA(u)})`;

type Fila = {
  id: string;
  nombre: string;
  telefono: string | null;
  pais: string | null;
  zona_id: string | null;
  zona: string | null;
  tipo: string;
  desde: string;
  identidad: string;
  con_app: number;
  ultimo_mensaje: string | null;
};

export type FiltroVehiculoSinFotos = {
  /** Solo esta ciudad (el Gerente de Zona). */
  zonaId?: string;
  /** El alcance de quien mira (SQL que empieza con « AND …», sobre `v.conductor_id`). */
  sql?: string;
  valores?: unknown[];
};

/**
 * La lista «Vehículo sin fotos»: el que más espera, primero. Parte de los vehículos «registrados» (por
 * el índice de estado: son pocos), nunca de todos los conductores. Solo lee.
 */
export async function vehiculosSinFotos(
  db: D1Database,
  filtro: FiltroVehiculoSinFotos = {},
): Promise<VehiculoSinFotos[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, COALESCE(NULLIF(u.telefono_canonico, ''), u.telefono) AS telefono,
              z.pais, z.id AS zona_id, z.nombre AS zona, v.tipo, MIN(v.creado_en) AS desde,
              COALESCE(k.estado, 'sin_enviar') AS identidad,
              EXISTS (SELECT 1 FROM dispositivos x WHERE x.usuario_id = u.id AND x.activo = 1
                        AND (x.app IS NULL OR x.app = 'repartidor')) AS con_app,
              (SELECT MAX(m.creado_en) FROM rezagados_mensajes m
                WHERE m.usuario_id = u.id AND m.paso IN ('foto_vehiculo', 'vehiculo', 'vehiculo_enviar')
                  AND m.estado IN ('enviado', 'entregado', 'leido')) AS ultimo_mensaje
         FROM vehiculos v
         JOIN usuarios u ON u.id = v.conductor_id
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = COALESCE(r.zona_id, u.zona_id)
         LEFT JOIN kyc k ON k.usuario_id = u.id
        WHERE ${sqlVehiculoSinFotos('v')} AND ${sqlConductorRealSinFotos('u')}
          AND COALESCE(r.zona_id, u.zona_id, '') <> ?1
          AND (?2 IS NULL OR COALESCE(r.zona_id, u.zona_id) = ?2)${filtro.sql ?? ''}
        GROUP BY u.id ORDER BY desde LIMIT 1000`,
    )
    .bind(ZONA_REVISION_TIENDAS, filtro.zonaId ?? null, ...(filtro.valores ?? []))
    .all<Fila>();
  return results.map((f) => ({
    conductorId: String(f.id),
    nombre: String(f.nombre ?? ''),
    telefono: telefonoE164(f.telefono, f.pais),
    zonaId: f.zona_id == null ? null : String(f.zona_id),
    ciudad: String(f.zona ?? ''),
    tipo: String(f.tipo),
    desde: String(f.desde),
    identidad: String(f.identidad),
    conApp: Boolean(Number(f.con_app)),
    ultimoMensajeEn: f.ultimo_mensaje == null ? null : String(f.ultimo_mensaje),
  }));
}

/**
 * Los que entran a «Cuentas trabadas» con su motivo propio: el vehículo lleva más de un día guardado
 * sin la foto (quien está a media inscripción hoy no está trabado todavía). `soloConductor` mira a uno
 * (el botón «Volver a revisar»). Solo lee.
 */
export async function trabadosPorVehiculoSinFotos(
  db: D1Database,
  soloConductor?: string,
): Promise<{ conductorId: string; zonaId: string | null; desde: string }[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, COALESCE(r.zona_id, u.zona_id) AS zona, MIN(v.creado_en) AS desde
         FROM vehiculos v
         JOIN usuarios u ON u.id = v.conductor_id
         LEFT JOIN repartidores r ON r.usuario_id = u.id
        WHERE ${sqlVehiculoSinFotos('v')} AND ${sqlConductorRealSinFotos('u')}
          AND COALESCE(r.zona_id, u.zona_id, '') <> ?1
          AND v.creado_en < datetime('now', ?2)
          AND (?3 IS NULL OR u.id = ?3)
        GROUP BY u.id LIMIT 2000`,
    )
    .bind(
      ZONA_REVISION_TIENDAS,
      `-${HORAS_VEHICULO_SIN_FOTOS_TRABADA} hours`,
      soloConductor ?? null,
    )
    .all<{ id: string; zona: string | null; desde: string }>();
  return results.map((f) => ({
    conductorId: String(f.id),
    zonaId: f.zona == null ? null : String(f.zona),
    desde: String(f.desde),
  }));
}
