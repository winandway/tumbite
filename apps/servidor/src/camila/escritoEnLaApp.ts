import { CITAS, conPermisoDeLaAppSql, enviadoConLineaSql } from './memoria';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (condición del auditor de tiendas, 26 dic 2026; Apple 5.1.2(i)) — todos los países.
 * Por las puertas que se abren con una llave lee un asistente de IA. Lo que una persona escribió DENTRO de una app
 * sin el permiso de la app no sale por ahí: queda para el equipo, que en el panel lo ve todo. WhatsApp, el correo y
 * la web salen siempre; de la app, además, lo enviado desde Android con la línea a la vista (C-CAMILA-ANDROID-SIN-PERMISO). Si no se sabe de dónde vino algo que pudo escribirse en la app, tampoco sale.
 */
export const AVISO_ESCRITO_EN_LA_APP =
  'Esto se escribió dentro de la app: desde aquí no se contesta. Una persona del equipo lo atiende en el panel.';

/** ¿La cuenta (una expresión SQL con su id) dio el permiso de la app? */
export const cuentaConPermisoSql = (cuenta: string) =>
  `EXISTS (SELECT 1 FROM camila_personas cp WHERE cp.usuario_id = ${cuenta} AND ${conPermisoDeLaAppSql('cp')})`;

/** ¿Escribió la persona `p` algo en la app dentro de este tramo, sin la línea a la vista? */
const escribioEnLaAppSql = (p: string, tramo = '') =>
  `EXISTS (SELECT 1 FROM camila_mensajes ma WHERE ma.persona_id = ${p}.id AND ma.canal = 'app' AND ma.autor = 'persona' AND NOT ${enviadoConLineaSql('ma', p)} ${tramo})`;

/**
 * La conversación de `p` sale si lo ÚLTIMO que escribió puede salir: si lo que espera respuesta está en la app, el
 * resto no dice qué falta contestar. De la que sale se quitan los mensajes de la app (`mensajePuedeSalirSql`).
 */
export const hiloPuedeSalirSql = (p: string) =>
  `(${conPermisoDeLaAppSql(p)} OR COALESCE((SELECT CASE WHEN ${enviadoConLineaSql('mu', p)} THEN 'linea' ELSE mu.canal END FROM camila_mensajes mu WHERE mu.persona_id = ${p}.id
     AND mu.autor = 'persona' ORDER BY mu.creado_en DESC, mu.rowid DESC LIMIT 1), '') <> 'app')`;

/** Un mensaje `m` de `p`: ni los de la app, ni la respuesta de Camila que puede repetir lo que escribió allí. */
export const mensajePuedeSalirSql = (m: string, p: string) =>
  `(${conPermisoDeLaAppSql(p)} OR ((${m}.canal <> 'app' OR ${enviadoConLineaSql(m, p)})
     AND (COALESCE(${m}.herramienta, '') NOT IN (${CITAS}) OR NOT ${escribioEnLaAppSql(p)})))`;

/** ¿Falta algo en esa conversación porque se escribió en la app? (Para decirlo sin decir qué.) */
export const faltaLoDeLaAppSql = (p: string) =>
  `(NOT ${conPermisoDeLaAppSql(p)} AND ${escribioEnLaAppSql(p)})`;

/**
 * Un caso de Camila no guarda de qué canal nació, y su resumen puede crecer después: sale si la persona no escribió
 * en la app desde un día antes de que se abriera.
 */
export const casoPuedeSalirSql = (k: string, p: string) =>
  `(${conPermisoDeLaAppSql(p)} OR NOT ${escribioEnLaAppSql(p, `AND ma.creado_en >= datetime(${k}.creado_en, '-1 day')`)})`;

/** Un reporte de fallo: ni el que mandó la app, ni el que se escribió en parte allí. */
export const reportePuedeSalirSql = (r: string, p: string) =>
  `(${conPermisoDeLaAppSql(p)} OR (
     json_valid(${r}.contexto_json) AND COALESCE(json_extract(${r}.contexto_json, '$.app'), 'web') = 'web'
     AND NOT ${escribioEnLaAppSql(p, `AND ma.creado_en >= datetime(${r}.creado_en, '-1 hour') AND ma.creado_en <= datetime(COALESCE(${r}.completo_en, 'now'), '+2 minutes')`)}))`;

/**
 * Un ticket `t`, entero o nada (con sus capturas): con el permiso de la app; si solo escribió el equipo; o si se abrió
 * en la web. Las respuestas no guardan de dónde vinieron: con cuenta, desde la segunda pudieron escribirse en la app.
 */
export const ticketPuedeSalirSql = (t: string) => {
  const suyos = `(SELECT COUNT(*) FROM ticket_mensajes tm WHERE tm.ticket_id = ${t}.id AND tm.autor = 'persona')`;
  return `(${cuentaConPermisoSql(`${t}.usuario_id`)} OR ${suyos} = 0 OR (
     json_valid(${t}.datos_json) AND json_extract(${t}.datos_json, '$.desde') IS 'web'
     AND (${t}.usuario_id IS NULL OR ${suyos} <= 1)))`;
};
