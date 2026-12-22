import type { Env } from './env';
import { correoContactosComercio } from './avisos';
import { nuevoId, nuevoToken, sha256 } from './cripto';
import { ZONA_REVISION_TIENDAS } from './panicoZona';
import { mandarEnlaceVerificar } from './verificarCelularEnlace';

/**
 * C-COMERCIO-CONTACTOS (21 dic 2026, Richard; caso de un comercio de El Vigía que nació sin confirmar
 * ni su correo ni su celular) — todos los países.
 *
 * Lo que pasó: la regla de confirmar el celular al registrarse (C-TELEFONO-AL-REGISTRARSE) solo se
 * puso para clientes y conductores, y el correo no frenaba a quien tuviera el celular confirmado
 * (C-CORREO-NO-FRENA). Un comercio entraba a su panel sin confirmar nada, y por ese WhatsApp le tienen
 * que llegar las alertas de cada pedido.
 *
 * La regla ahora:
 * - El comercio (nuevo o de antes) confirma su celular Y su correo antes de entrar a su panel, en la web
 *   y en la app Merchant (`telefonoVuelta.ts`, `estadoCorreoCuenta`, `PuertaCorreoWeb`).
 * - Este recordatorio, una vez por hora y solo en horario de oficina, le escribe al comercio que todavía no confirmó los dos: por
 *   WhatsApp el enlace «confirma tu celular» (plantilla de utilidad ya aprobada) y por correo el enlace
 *   de confirmar el correo, en un tono amable. Como mucho UNO cada 24 horas y TRES en total por
 *   comercio, nunca en su primera hora (tiene tiempo de hacerlo solo), nunca a cuentas internas, de
 *   prueba, de la zona de revisión de las tiendas ni a quien pidió la baja.
 * Lecturas: una consulta por índice (`usuarios_rol_creado`) y, por comercio sin confirmar, su fila,
 * su baja y sus recordatorios (una sola subconsulta). El candado de lecturas F2 lo cuenta.
 * Cada recordatorio deja UNA fila (canal `CANAL_RECORDATORIO`, con su número 1, 2 o 3); el WhatsApp deja
 * además la suya, con su estado de Meta.
 */
export const CANAL_RECORDATORIO = 'recordatorio_contactos_comercio';
export const HORAS_ENTRE_RECORDATORIOS = 24;
export const MAX_RECORDATORIOS = 3;
export const MINUTOS_ANTES_DEL_PRIMERO = 60;
/** Comercios por vuelta (una vuelta por hora). */
export const POR_VUELTA = 10;
/**
 * Solo en horario de oficina: de 13 a 20 UTC (9:00 a 16:59 en Venezuela, 8:00 a 15:59 en Miami). Nadie
 * recibe un recordatorio de madrugada, y la tarea no se suma a las vueltas de las 12 y las 21 UTC, en
 * las que el vigilante de la tasa ya lee (C-AVISOS-EQUIPO-LECTURAS). Fuera de esas horas no lee nada.
 */
export const HORA_UTC_DESDE = 13;
export const HORA_UTC_HASTA = 20;
export const esHoraDeRecordar = (ahora = new Date()) =>
  ahora.getUTCHours() >= HORA_UTC_DESDE && ahora.getUTCHours() <= HORA_UTC_HASTA;

/** Los comercios a los que hoy les toca un recordatorio. En SQL, alias `u`. */
export const SQL_COMERCIO_POR_RECORDAR = `u.rol = 'restaurante' AND u.activo = 1
  AND (u.telefono_verificado_en IS NULL OR u.correo_confirmado_en IS NULL)
  AND u.creado_en < datetime('now', '-${MINUTOS_ANTES_DEL_PRIMERO} minutes')
  AND NOT (COALESCE(u.es_prueba, 0) = 1 OR lower(u.correo) LIKE '%@windoce.com' OR lower(u.nombre) LIKE '%soporte%')
  AND COALESCE(u.zona_id, '') != '${ZONA_REVISION_TIENDAS}'
  AND NOT EXISTS (SELECT 1 FROM rezagados_bajas b WHERE b.usuario_id = u.id)
  AND (SELECT COUNT(*) < ${MAX_RECORDATORIOS}
              AND COALESCE(MAX(m.creado_en), '') <= datetime('now', '-${HORAS_ENTRE_RECORDATORIOS} hours')
         FROM rezagados_mensajes m WHERE m.usuario_id = u.id AND m.canal = '${CANAL_RECORDATORIO}') = 1`;

type Fila = {
  id: string;
  nombre: string;
  correo: string;
  idioma: string | null;
  tel_ok: number;
  correo_ok: number;
};

/** Lo que salió en un recordatorio. */
export type ResultadoRecordatorio = {
  usuarioId: string;
  whatsapp: string | null;
  correo: 'enviado' | 'fallido' | null;
};

/** Manda el recordatorio a UN comercio (ya elegido). Nunca lanza. */
export async function recordarUnComercio(
  env: Env,
  db: D1Database,
  f: Fila,
  origen: string,
): Promise<ResultadoRecordatorio> {
  const idioma: 'es' | 'en' = f.idioma === 'en' ? 'en' : 'es';
  const faltaCelular = !Number(f.tel_ok);
  const faltaCorreo = !Number(f.correo_ok);
  // Se aparta la fila ANTES de mandar: si dos vueltas se cruzan, la segunda ya no lo elige.
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, numero, estado, texto)
       VALUES (?, ?, 'contactos', ?, ?,
         (SELECT COUNT(*) + 1 FROM rezagados_mensajes WHERE usuario_id = ? AND canal = ?), 'enviando', ?)`,
    )
    .bind(
      id,
      f.id,
      CANAL_RECORDATORIO,
      origen.slice(0, 120),
      f.id,
      CANAL_RECORDATORIO,
      [faltaCelular ? 'celular' : null, faltaCorreo ? 'correo' : null].filter(Boolean).join(' y '),
    )
    .run();
  let whatsapp: string | null = null;
  if (faltaCelular)
    whatsapp = await mandarEnlaceVerificar(env, db, f.id, { origen: CANAL_RECORDATORIO });
  // El correo sale si falta el correo, o si falta el celular y el WhatsApp no pudo salir.
  let correo: ResultadoRecordatorio['correo'] = null;
  if (faltaCorreo || (faltaCelular && whatsapp !== 'enviado')) {
    try {
      let token: string | null = null;
      if (faltaCorreo) {
        token = nuevoToken();
        await db
          .prepare(
            `INSERT INTO confirmaciones (id, usuario_id, expira_en) VALUES (?, ?, datetime('now', '+2 days'))`,
          )
          .bind(await sha256(token), f.id)
          .run();
      }
      const r = await correoContactosComercio(env, {
        correo: f.correo,
        nombre: f.nombre,
        idioma,
        token,
        faltaCelular,
      });
      correo = r.ok ? 'enviado' : 'fallido';
    } catch (e) {
      console.error('comercio contactos: el correo no salió', String(e));
      correo = 'fallido';
    }
  }
  const salio = whatsapp === 'enviado' || correo === 'enviado';
  await db
    .prepare('UPDATE rezagados_mensajes SET estado = ?, detalle = ? WHERE id = ?')
    .bind(salio ? 'enviado' : 'fallido', JSON.stringify({ whatsapp, correo }), id)
    .run();
  return { usuarioId: f.id, whatsapp, correo };
}

/** La vuelta del reloj (una vez por hora): los comercios que todavía no confirmaron sus contactos. */
export async function recordarContactosComercios(
  env: Env,
  db: D1Database,
): Promise<ResultadoRecordatorio[]> {
  if (!esHoraDeRecordar()) return [];
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.idioma,
              u.telefono_verificado_en IS NOT NULL AS tel_ok, u.correo_confirmado_en IS NOT NULL AS correo_ok
         FROM usuarios u
        WHERE ${SQL_COMERCIO_POR_RECORDAR}
        ORDER BY u.creado_en DESC LIMIT ?`,
    )
    .bind(POR_VUELTA)
    .all<Fila>();
  const hechos: ResultadoRecordatorio[] = [];
  for (const f of results) hechos.push(await recordarUnComercio(env, db, f, 'reloj'));
  return hechos;
}

/** Cuántos comercios no tienen confirmados sus dos contactos (para el panel y el reporte). */
export async function contarComerciosSinContactos(db: D1Database) {
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(u.telefono_verificado_en IS NULL) AS sin_celular,
              SUM(u.correo_confirmado_en IS NULL) AS sin_correo
         FROM usuarios u
        WHERE u.rol = 'restaurante' AND u.activo = 1
          AND (u.telefono_verificado_en IS NULL OR u.correo_confirmado_en IS NULL)
          AND NOT (COALESCE(u.es_prueba, 0) = 1 OR lower(u.correo) LIKE '%@windoce.com' OR lower(u.nombre) LIKE '%soporte%')`,
    )
    .first<{ total: number; sin_celular: number | null; sin_correo: number | null }>();
  return {
    total: Number(f?.total ?? 0),
    sinCelular: Number(f?.sin_celular ?? 0),
    sinCorreo: Number(f?.sin_correo ?? 0),
  };
}
