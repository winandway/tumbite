import { z } from 'zod';
import { sqlAptos } from './aprobadosNoElegibles';
import { avisarPorWhatsapp, primerNombre } from './avisosWhatsapp';
import { sqlNoConectadoReal } from './conectadosReales';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { demandaYOferta } from './viajesDinamica';
import { AVISO } from './whatsappPlantillasAvisos';

/**
 * 0.5b-2 (30 nov 2026, roadmap de Richard) — todos los países. Cuando una ciudad está en ROJO (muchos
 * pedidos buscando conductor y pocos conductores libres), se llama a conectarse a los conductores de
 * esa ciudad que podrían recibir ese servicio con solo abrir Driver y no están conectados. Como el
 * «hay mucha demanda en tu zona» de Uber y DiDi.
 *
 * - Rojo: al menos `demandaMinima` pedidos de ese servicio sin conductor y la demanda llega a
 *   `factor` veces los conductores libres (la MISMA cuenta de la tarifa dinámica, `demandaYOferta`).
 * - Topes por persona (`porPersonaDia` al día y `horasEntre` horas entre uno y otro) y por horario
 *   (solo entre `horaDesde` y `horaHasta`, hora de la ciudad), y `lotePorZona` por vuelta.
 * - Sale como aviso en la app y por WhatsApp (plantilla de utilidad; solo con su permiso). Quien no
 *   quiere recibirlos lo apaga en su perfil de Driver (`llamados_bajas`).
 * - Se mide quién se conectó por el aviso: al conectarse dentro de los 90 minutos, su llamado queda
 *   con `conectado_en`.
 * Mirar no escribe: una vuelta sin ciudades en rojo solo lee.
 */

export const CLAVE_AJUSTES_LLAMADO = 'llamado_conectarse';
export const MINUTOS_CUENTA_CONEXION = 90;
/** Servicios cuyo pedido espera a un conductor libre en la calle. */
export const SERVICIOS_LLAMADO = ['moto', 'carro', 'envios'] as const;

export const esquemaAjustesLlamado = z.object({
  encendido: z.boolean(),
  demandaMinima: z.number().int().min(1).max(100),
  factor: z.number().min(1).max(10),
  porPersonaDia: z.number().int().min(0).max(5),
  horasEntre: z.number().int().min(1).max(24),
  horaDesde: z.number().int().min(0).max(23),
  horaHasta: z.number().int().min(1).max(24),
  lotePorZona: z.number().int().min(1).max(50),
  /** Ciudades donde NO se llama. */
  zonasApagadas: z.array(z.string().min(1).max(64)).max(300),
});
export type AjustesLlamado = z.infer<typeof esquemaAjustesLlamado>;

export const AJUSTES_LLAMADO_DE_FABRICA: AjustesLlamado = {
  encendido: true,
  demandaMinima: 2,
  factor: 2,
  porPersonaDia: 1,
  horasEntre: 6,
  horaDesde: 6,
  horaHasta: 22,
  lotePorZona: 15,
  zonasApagadas: [],
};

export async function leerAjustesLlamado(db: D1Database): Promise<AjustesLlamado> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_AJUSTES_LLAMADO)
    .first<{ valor: string }>();
  if (!f) return AJUSTES_LLAMADO_DE_FABRICA;
  try {
    const r = esquemaAjustesLlamado.safeParse(JSON.parse(f.valor));
    if (r.success) return r.data;
  } catch {
    // Ilegible: van los de fábrica.
  }
  return AJUSTES_LLAMADO_DE_FABRICA;
}

export async function guardarAjustesLlamado(db: D1Database, a: AjustesLlamado) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(CLAVE_AJUSTES_LLAMADO, JSON.stringify(esquemaAjustesLlamado.parse(a)))
    .run();
}

/** La ciudad está en rojo para ese servicio. */
export const enRojo = (a: AjustesLlamado, demanda: number, oferta: number) =>
  demanda >= a.demandaMinima && demanda >= oferta * a.factor;

/** La hora de la ciudad (0 a 23). */
export function horaDeCiudad(zonaHoraria: string, ahora = new Date()) {
  try {
    return (
      Number(
        new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: zonaHoraria })
          .format(ahora)
          .replace(/\D/g, ''),
      ) % 24
    );
  } catch {
    return ahora.getUTCHours();
  }
}

const dentroDelHorario = (a: AjustesLlamado, hora: number) =>
  a.horaDesde < a.horaHasta
    ? hora >= a.horaDesde && hora < a.horaHasta
    : hora >= a.horaDesde || hora < a.horaHasta;

/** Una vuelta del reloj: llama a conectarse en las ciudades en rojo. Devuelve cuántos llamó. */
export async function vueltaLlamadoConectarse(
  env: Env | undefined,
  db: D1Database,
  ahora = new Date(),
): Promise<{ llamados: number; zonasEnRojo: string[] }> {
  const a = await leerAjustesLlamado(db);
  const r = { llamados: 0, zonasEnRojo: [] as string[] };
  if (!a.encendido || a.porPersonaDia === 0) return r;
  // Solo las ciudades y servicios con algo buscando conductor (una lectura por índice).
  const { results: activas } = await db
    .prepare(
      `SELECT o.zona_id, o.servicio_id, z.nombre AS zona, z.zona_horaria
         FROM operaciones o JOIN zonas z ON z.id = o.zona_id
        WHERE o.estado_general = 'buscando' AND o.servicio_id IN (${SERVICIOS_LLAMADO.map(() => '?').join(', ')})
        GROUP BY o.zona_id, o.servicio_id LIMIT 50`,
    )
    .bind(...SERVICIOS_LLAMADO)
    .all<{ zona_id: string; servicio_id: string; zona: string; zona_horaria: string }>();
  for (const z of activas) {
    if (a.zonasApagadas.includes(z.zona_id)) continue;
    if (!dentroDelHorario(a, horaDeCiudad(z.zona_horaria, ahora))) continue;
    const { demanda, oferta } = await demandaYOferta(db, z.servicio_id, z.zona_id);
    if (!enRojo(a, demanda, oferta)) continue;
    r.zonasEnRojo.push(`${z.zona_id}:${z.servicio_id}`);
    const { results: candidatos } = await db
      .prepare(
        `SELECT DISTINCT a.conductor_id, u.nombre
           FROM (${sqlAptos()}) a
           JOIN repartidores d ON d.usuario_id = a.conductor_id
           JOIN usuarios u ON u.id = a.conductor_id
          WHERE a.zona_id = ?1 AND a.servicio_id = ?2 AND ${sqlNoConectadoReal('d')}
            AND NOT EXISTS (SELECT 1 FROM llamados_bajas b WHERE b.usuario_id = a.conductor_id)
            -- C-REPARTO-SIN-ESPERAS: a quien está esperando su propio viaje no se le dice que hay mucha
            -- demanda (la demanda es él).
            AND NOT EXISTS (SELECT 1 FROM operaciones o WHERE o.cliente_id = a.conductor_id
                  AND o.estado_general = 'buscando')
            AND NOT EXISTS (SELECT 1 FROM llamados_conectarse l WHERE l.conductor_id = a.conductor_id
                  AND l.creado_en > datetime('now', ?3))
            AND (SELECT COUNT(*) FROM llamados_conectarse l WHERE l.conductor_id = a.conductor_id
                  AND l.creado_en >= date('now')) < ?4
          LIMIT ?5`,
      )
      .bind(z.zona_id, z.servicio_id, `-${a.horasEntre} hours`, a.porPersonaDia, a.lotePorZona)
      .all<{ conductor_id: string; nombre: string }>();
    for (const c of candidatos) {
      const id = nuevoId();
      await db
        .prepare(
          'INSERT INTO llamados_conectarse (id, conductor_id, zona_id, servicio_id) VALUES (?, ?, ?, ?)',
        )
        .bind(id, c.conductor_id, z.zona_id, z.servicio_id)
        .run();
      r.llamados++;
      if (!env) continue;
      await notificar(env, db, { id: c.conductor_id, app: 'repartidor' }, (i) => ({
        titulo: i === 'en' ? `High demand in ${z.zona}` : `Hay mucha demanda en ${z.zona}`,
        cuerpo:
          i === 'en'
            ? 'Many requests are waiting for a driver. If you’re available, go online now.'
            : 'Hay muchos pedidos esperando conductor. Si estás disponible, conéctate ahora.',
        datos: { tipo: 'llamado_conectarse' },
      })).catch((e: unknown) => console.error('llamado: aviso en la app', String(e)));
      await avisarPorWhatsapp(env, db, {
        usuarioId: c.conductor_id,
        aviso: AVISO.llamadoConectarse,
        evento: `llamado:${id}`,
        zonaId: z.zona_id,
        valores: () => [primerNombre(c.nombre), z.zona],
      });
    }
  }
  return r;
}

/** Al conectarse: si lo llamamos en los últimos 90 minutos, ese llamado cuenta como respondido. */
export async function anotarConexionPorLlamado(db: D1Database, conductorId: string) {
  await db
    .prepare(
      `UPDATE llamados_conectarse SET conectado_en = datetime('now')
        WHERE id = (SELECT id FROM llamados_conectarse WHERE conductor_id = ?1 AND conectado_en IS NULL
                     AND creado_en > datetime('now', ?2) ORDER BY creado_en DESC LIMIT 1)`,
    )
    .bind(conductorId, `-${MINUTOS_CUENTA_CONEXION} minutes`)
    .run();
  // C-AGENTE-OFERTA: también el aviso del agente de oferta cuenta como respondido (antes no se medía).
  await db
    .prepare(
      `UPDATE agente_oferta_avisos SET conectado_en = datetime('now')
        WHERE conductor_id = ?1 AND conectado_en IS NULL AND creado_en > datetime('now', ?2)`,
    )
    .bind(conductorId, `-${MINUTOS_CUENTA_CONEXION} minutes`)
    .run();
}

/** Lo que ve el equipo: llamados y cuántos se conectaron por el aviso (hoy y 7 días). */
export async function resumenLlamados(db: D1Database) {
  const f = await db
    .prepare(
      `SELECT SUM(creado_en >= date('now')) AS hoy,
              SUM(creado_en >= date('now') AND conectado_en IS NOT NULL) AS hoy_conectados,
              COUNT(*) AS semana, SUM(conectado_en IS NOT NULL) AS semana_conectados
         FROM llamados_conectarse WHERE creado_en > datetime('now', '-7 days')`,
    )
    .first<{ hoy: number; hoy_conectados: number; semana: number; semana_conectados: number }>();
  const n = (x: unknown) => Number(x ?? 0);
  return {
    hoy: n(f?.hoy),
    hoyConectados: n(f?.hoy_conectados),
    semana: n(f?.semana),
    semanaConectados: n(f?.semana_conectados),
  };
}

/** El conductor elige si recibe los llamados (perfil de Driver). */
export async function recibeLlamados(db: D1Database, usuarioId: string) {
  const b = await db
    .prepare('SELECT 1 AS si FROM llamados_bajas WHERE usuario_id = ?')
    .bind(usuarioId)
    .first();
  return !b;
}
export async function guardarRecibeLlamados(db: D1Database, usuarioId: string, recibir: boolean) {
  await db
    .prepare(
      recibir
        ? 'DELETE FROM llamados_bajas WHERE usuario_id = ?'
        : 'INSERT OR IGNORE INTO llamados_bajas (usuario_id) VALUES (?)',
    )
    .bind(usuarioId)
    .run();
}
