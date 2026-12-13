import {
  type FlotaVerificaciones,
  type GrupoFlota,
  TIPOS_FLOTA,
  carroceriasDeGrupo,
  esGrupoFlota,
} from '@tumbite/compartido';
import { zonaRealSql } from './cuentaPais';
import { sqlFiltroCuentas } from './rutas/cuentaPrueba';

/**
 * C-VERIFICACIONES-FLOTA (12 dic 2026, orden de Richard por Gerencia: «quiero saber cuántos autos
 * tengo, cuántas motos, cuántos camiones, cuántas camionetas… y cada vez, cuántas están conectadas,
 * por si voy a enviar una promoción») — todos los países. La franja de flota de Verificaciones.
 *
 * CÓMO SE CUENTA (lo dice también la ayuda de la pantalla):
 * - «Hay»: cada VEHÍCULO aprobado de una cuenta activa. Quien tiene una moto y un auto aprobados sale
 *   en las dos fichas.
 * - «Conectados»: cada conductor conectado AHORA cuenta una sola vez, en la ficha del vehículo con el
 *   que está trabajando (su vehículo activo). Nunca en dos fichas a la vez.
 * - El total cuenta PERSONAS: quien tiene dos vehículos cuenta una sola vez.
 *
 * Solo lee. Baja por el índice de vehículos por estado (`vehiculos_revision`) y llega a la cuenta y a
 * la ficha del conductor por su llave: nunca recorre una tabla entera.
 */

/** El grupo de un vehículo, en SQL, con la misma regla de `grupoFlota` (compartido). */
export function grupoFlotaSql(v = 'v'): string {
  const lista = (g: 'camioneta' | 'camion') =>
    carroceriasDeGrupo(g)
      .map((c) => `'${c}'`)
      .join(', ');
  return `CASE WHEN ${v}.tipo = 'moto' AND ${v}.carroceria = 'motocarga' THEN 'motocarga'
    WHEN ${v}.tipo = 'moto' AND ${v}.carroceria = 'motocarro' THEN 'motocarro'
    WHEN ${v}.tipo IN ('moto', 'scooter') THEN 'moto'
    WHEN ${v}.tipo != 'carro' THEN 'otro'
    WHEN ${v}.carroceria IN (${lista('camion')}) THEN 'camion'
    WHEN ${v}.carroceria IN (${lista('camioneta')}) THEN 'camioneta'
    ELSE 'auto' END`;
}

export const leerGrupoFlota = (v: string | undefined | null): GrupoFlota | '' =>
  esGrupoFlota(v) ? v : '';

/** «Tiene un vehículo aprobado de ese grupo» (el filtro de la lista al tocar una ficha). */
export const tieneVehiculoDeGrupoSql = (persona: string) =>
  `EXISTS (SELECT 1 FROM vehiculos vg WHERE vg.conductor_id = ${persona} AND vg.estado = 'aprobado'
     AND ${grupoFlotaSql('vg')} = ?)`;

/**
 * El país y el estado elegidos en el selector de ciudad cuando todavía no hay ciudad («Venezuela ·
 * Bolívar · Todas las ciudades»). El estado llega como lo arma el panel: «VE-BOL». Un valor raro no
 * filtra (nunca rompe la pantalla).
 */
export type ZonaLugar = { pais: string; estado: string };
export function leerZonaLugar(
  pais: string | undefined | null,
  estado: string | undefined | null,
): ZonaLugar | undefined {
  const e = /^([A-Z]{2})-([A-Z0-9]{1,8})$/.exec((estado ?? '').trim().toUpperCase());
  if (e) return { pais: e[1] ?? '', estado: e[2] ?? '' };
  const p = (pais ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(p) ? { pais: p, estado: '' } : undefined;
}

/**
 * La condición de país y estado sobre la ciudad de la persona. `zona` es la expresión con el id de su
 * ciudad («VE-BOL-GUAYANA») y `paisZona` la columna con el país de esa ciudad (`z.pais`).
 */
export function condicionZonaLugar(l: ZonaLugar | undefined, zona: string, paisZona: string) {
  if (!l) return { sql: [] as string[], valores: [] as unknown[] };
  const sql = [`${paisZona} = ?`];
  const valores: unknown[] = [l.pais];
  if (l.estado) {
    sql.push(`${zona} LIKE ?`);
    valores.push(`%-${l.estado}-%`);
  }
  return { sql, valores };
}

export type FiltrosFlota = {
  cuentas: string | undefined;
  zona: string;
  zonaLugar?: ZonaLugar;
  /** Dónde vive (ya armada sobre `u`, con `condicionLugarBandeja`). */
  lugar?: { sql: string; valores: unknown[] };
  /** El alcance de quien mira, sobre `v.conductor_id` (« AND …» o nada). */
  alcance: { sql: string; valores: unknown[] };
};

const ZONA_FLOTA_SQL = zonaRealSql('d', 'u');

/** Las dos consultas de la franja: por grupo y el total de personas. */
export function consultasFlota(f: FiltrosFlota) {
  const donde = ["v.estado = 'aprobado'", "u.rol = 'repartidor'", 'u.activo = 1'];
  const valores: unknown[] = [];
  const cuentas = sqlFiltroCuentas(f.cuentas);
  if (cuentas) donde.push(cuentas);
  let conZona = false;
  if (f.zona) {
    donde.push(`${ZONA_FLOTA_SQL} = ?`);
    valores.push(f.zona);
  } else if (f.zonaLugar) {
    const z = condicionZonaLugar(f.zonaLugar, ZONA_FLOTA_SQL, 'z.pais');
    donde.push(...z.sql);
    valores.push(...z.valores);
    conZona = true;
  }
  if (f.lugar?.sql) {
    donde.push(f.lugar.sql);
    valores.push(...f.lugar.valores);
  }
  if (f.alcance.sql) {
    donde.push(f.alcance.sql.replace(/^ AND /, ''));
    valores.push(...f.alcance.valores);
  }
  const base = `SELECT ${grupoFlotaSql('v')} AS grupo, v.conductor_id AS conductor,
        (COALESCE(d.conectado, 0) = 1 AND d.vehiculo_activo_id = v.id) AS conectado
      FROM vehiculos v INDEXED BY vehiculos_revision
      JOIN usuarios u ON u.id = v.conductor_id
      LEFT JOIN repartidores d ON d.usuario_id = v.conductor_id${
        conZona ? `\n      LEFT JOIN zonas z ON z.id = ${ZONA_FLOTA_SQL}` : ''
      }
     WHERE ${donde.join(' AND ')}`;
  return {
    porGrupo: {
      sql: `SELECT grupo, COUNT(*) AS vehiculos, COALESCE(SUM(conectado), 0) AS conectados
              FROM (${base}) GROUP BY grupo`,
      valores,
    },
    total: {
      sql: `SELECT COUNT(DISTINCT conductor) AS conductores, COUNT(*) AS vehiculos,
                   COUNT(DISTINCT CASE WHEN conectado THEN conductor END) AS conectados
              FROM (${base})`,
      valores,
    },
  };
}

/** La franja completa: los cuatro grupos siempre (también en cero) y «otros» solo si hay alguno. */
export async function flotaDeVerificaciones(
  db: D1Database,
  f: FiltrosFlota,
): Promise<FlotaVerificaciones> {
  const q = consultasFlota(f);
  const [porGrupo, total] = await db.batch<Record<string, unknown>>([
    db.prepare(q.porGrupo.sql).bind(...q.porGrupo.valores),
    db.prepare(q.total.sql).bind(...q.total.valores),
  ]);
  const filas = new Map(
    (porGrupo?.results ?? []).map((r) => [
      String(r.grupo),
      { vehiculos: Number(r.vehiculos ?? 0), conectados: Number(r.conectados ?? 0) },
    ]),
  );
  const grupos: FlotaVerificaciones['grupos'] = TIPOS_FLOTA.map((grupo) => ({
    grupo,
    vehiculos: filas.get(grupo)?.vehiculos ?? 0,
    conectados: filas.get(grupo)?.conectados ?? 0,
  }));
  const otros = filas.get('otro');
  if (otros?.vehiculos) grupos.push({ grupo: 'otro', ...otros });
  const t = total?.results[0] ?? {};
  return {
    grupos,
    total: {
      conductores: Number(t.conductores ?? 0),
      conectados: Number(t.conectados ?? 0),
      vehiculos: Number(t.vehiculos ?? 0),
    },
  };
}
