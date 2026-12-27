import { CARROCERIAS_CAMION } from '@tumbite/compartido';
import type { Env } from './env';
import { type Candidato, avisarCiudadAbierta } from './lugarEspera';
import { SQL_CUENTA_INTERNA } from './whatsappFalta';

/**
 * C-CIUDAD-SIN-ABRIR (13 dic 2026, pedido de Richard por Gerencia: un conductor que se registra donde
 * todavía no operamos no puede quedar con un «le falta un paso» mudo) — todos los países.
 *
 * Una ciudad con zona pero sin NINGÚN servicio abierto para él (así nace una ciudad: solo Comida, y sin
 * un comercio con carta todavía; C-AVISO-SIN-SERVICIO) es una ciudad que aún no abre. `queTeFalta` lo
 * marca «en espera de su ciudad», igual que a quien vive donde no hay zona (C-REGISTRO-TODO-EL-PAIS):
 * Driver le dice que su cuenta queda lista y que le avisamos apenas abramos, y nadie le inventa un paso
 * del equipo. El día que el equipo abre el primer servicio de viajes o de envíos en esa ciudad, el
 * conductor pasa solo a poder trabajar y Camila le avisa a cada uno (una vez, en ese momento).
 */

/**
 * C-AVISO-SIN-SERVICIO (27 dic 2026): los servicios que abren una ciudad para un conductor. Son los de
 * la barra de Driver (`SERVICIOS_AL_MOMENTO`) sin Comida, que solo da trabajo con una carta cargada.
 * Ambulancia y Camiones son directorios: solo le sirven a quien tiene ese vehículo. Una prueba exige que
 * esta lista y la de la barra sean la misma.
 */
export const SERVICIOS_QUE_ABREN_LA_CIUDAD = [
  'envios',
  'moto',
  'carro',
  'carga',
  'motocarga',
  'motocarro',
] as const;

/**
 * C-AVISO-SIN-SERVICIO: los servicios abiertos HOY en la ciudad del conductor `d` (fila de
 * `repartidores`), separados por coma. Es la misma regla con que se dibujan sus tarjetas
 * (`estadoSinTarifa`): servicio construido, encendido en general y en su ciudad, dentro de su horario, o
 * encendido solo para cuentas de prueba.
 */
export const sqlServiciosAbiertosDe = (d: string) =>
  `(SELECT group_concat(s_ab.id) FROM servicios s_ab
      JOIN servicios_implementados si_ab ON si_ab.servicio_id = s_ab.id
      LEFT JOIN servicios_zona sz_ab ON sz_ab.zona_id = ${d}.zona_id AND sz_ab.servicio_id = s_ab.id
     WHERE (s_ab.estado = 'disponible' AND sz_ab.estado = 'disponible'
            AND (sz_ab.activo_desde IS NULL OR sz_ab.activo_desde <= datetime('now'))
            AND (sz_ab.activo_hasta IS NULL OR sz_ab.activo_hasta > datetime('now')))
        OR (s_ab.estado != 'suspendido' AND COALESCE(sz_ab.estado, '') != 'suspendido'
            AND EXISTS (SELECT 1 FROM servicios_prueba sp_ab
                         WHERE sp_ab.servicio_id = s_ab.id AND sp_ab.zona_id = ${d}.zona_id)
            AND EXISTS (SELECT 1 FROM usuarios u_ab
                         WHERE u_ab.id = ${d}.usuario_id AND u_ab.es_prueba = 1)))`;

/**
 * C-AVISO-SIN-SERVICIO: ¿no tiene nada que conectar en su ciudad? Si su panel tiene una tarjeta, esto es
 * falso: el aviso nunca convive con la barra de conectarse. Comida cuenta con una carta cargada; Camiones
 * y Ambulancia, solo para quien tiene ese vehículo (sin retirar).
 */
export function sinNadaQueConectar(d: {
  abiertos: ReadonlySet<string>;
  hayCarta: boolean;
  carrocerias: readonly (string | null)[];
}): boolean {
  if (SERVICIOS_QUE_ABREN_LA_CIUDAD.some((s) => d.abiertos.has(s))) return false;
  if (d.abiertos.has('comida') && d.hayCarta) return false;
  const tiene = (cuales: readonly string[]) => d.carrocerias.some((x) => cuales.includes(x ?? ''));
  if (d.abiertos.has('camiones') && tiene(CARROCERIAS_CAMION)) return false;
  return !(d.abiertos.has('ambulancia') && tiene(['ambulancia']));
}

/** Tope de avisos por apertura (lo que sobre se entera al abrir Driver: su inicio ya cambia solo). */
export const TOPE_AVISOS_APERTURA = 500;

/**
 * Se llama al cambiar un servicio en una zona. Avisa solo cuando ESTE cambio abre la ciudad para los
 * conductores: antes no había nada abierto fuera de Comida y ahora se abre un servicio que no es Comida.
 */
export async function avisarSiAbreLaCiudad(
  env: Env,
  db: D1Database,
  d: {
    zonaId: string;
    servicioId: string;
    antes: string | null;
    despues: string;
    otrosAbiertos: boolean;
  },
): Promise<{ avisados: number }> {
  // C-AMBULANCIA y C-CAMIONES-CLASIFICADOS: abrir un directorio (o Comida) no abre la ciudad.
  if (
    !(SERVICIOS_QUE_ABREN_LA_CIUDAD as readonly string[]).includes(d.servicioId) ||
    d.despues !== 'disponible' ||
    d.antes === 'disponible'
  )
    return { avisados: 0 };
  if (d.otrosAbiertos) return { avisados: 0 };
  const z = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE id = ?')
    .bind(d.zonaId)
    .first<{ id: string; nombre: string; pais: string }>();
  if (!z) return { avisados: 0 };
  const { results } = await db
    .prepare(
      `SELECT u.id, u.rol, u.nombre, u.idioma, u.correo, '' AS lugar_pais, 0 AS lugar_lat, 0 AS lugar_lng
         FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id
        WHERE r.zona_id = ? AND u.activo = 1 AND u.rol = 'repartidor' AND NOT ${SQL_CUENTA_INTERNA('u')}
        ORDER BY u.creado_en LIMIT ${TOPE_AVISOS_APERTURA}`,
    )
    .bind(z.id)
    .all<Candidato>();
  if (results.length) await avisarCiudadAbierta(env, db, z, results);
  return { avisados: results.length };
}
