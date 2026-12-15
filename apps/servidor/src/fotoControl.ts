import type { Env } from './env';
import { nuevoId } from './cripto';
import { compararCaras, permisoIaVigente } from './verificacionIa';

/**
 * C-FOTO-CONTROL-SOSPECHA (14 dic 2026, Richard por Gerencia) — todos los países.
 *
 * Qué pidió Richard: «la foto que le pedimos… no deberíamos de pedírsela tanto… una vez al mes o de vez
 * en cuando… Venezuela… a veces no hay internet… al menos que haya un evento sospechoso».
 *
 * Qué pasaba: al conectarse, el 20 % de las veces y como mucho cada 7 días, se pedía una foto de la cara
 * (196 conductores en una semana), y nadie la miraba: ninguna de las 241 pedidas en 30 días tenía
 * revisión, aunque la guía pública prometía «nuestro equipo la compara».
 *
 * Qué hace ahora:
 *  1. Una sola ventana, `DIAS_ENTRE_FOTOS_CONTROL` (30 días, todos los países). Dentro de ella solo se
 *     pide por un evento sospechoso; pasada la ventana, al azar como antes.
 *  2. Cada evento sospechoso deja una foto pendiente con su MOTIVO (`motivo`): teléfono nuevo, cambio de
 *     celular o de foto de perfil, queja de un cliente sobre quién era el repartidor, o el equipo desde
 *     la ficha. Nunca se piden dos a la vez.
 *  3. Cada foto tomada se compara sola con el retrato del registro (el mismo lector y el mismo tope de
 *     gasto de la verificación). Si es la misma persona: queda dada por buena sin que nadie haga nada.
 *     Si no coincide o hay duda: el conductor no se conecta hasta que una persona la mire (cola del
 *     superadmin, con las dos fotos juntas y la alarma). UNA MÁQUINA NUNCA RECHAZA: solo calla o llama.
 *  4. Sin lectura (sin permiso, tope del día, fallo, sin retrato de registro) NADIE queda bloqueado: la
 *     foto sigue por revisar y el canario avisa si pasa una hora.
 *  5. Las fotos de antes de esta regla (`motivo` vacío) se pasan UNA vez por la comparación, sin bloquear
 *     a nadie: lo que no coincide queda en la cola para que una persona lo mire.
 */
export const DIAS_ENTRE_FOTOS_CONTROL = 30;

export const MOTIVOS_FOTO_CONTROL = [
  'al_azar',
  'vuelta',
  'aparato_nuevo',
  'telefono_cambiado',
  'foto_perfil_cambiada',
  'queja_identidad',
  'pedida_por_equipo',
] as const;
export type MotivoFotoControl = (typeof MOTIVOS_FOTO_CONTROL)[number];

/** Los motivos que son un evento sospechoso (los que se piden aunque la última foto sea reciente). */
export const MOTIVOS_SOSPECHA: readonly MotivoFotoControl[] = [
  'aparato_nuevo',
  'telefono_cambiado',
  'foto_perfil_cambiada',
  'queja_identidad',
  'pedida_por_equipo',
];

/**
 * Deja una foto de control pendiente para un conductor, con su motivo. Una sola a la vez: si ya tiene
 * una sin tomar no hace nada. Solo conductores. Con `exigeRegistro` (los eventos automáticos) solo si
 * ya tiene su retrato de registro: sin él no hay con qué comparar. Devuelve si quedó pedida.
 */
export async function pedirFotoControl(
  db: D1Database,
  usuarioId: string,
  motivo: MotivoFotoControl,
  op: { exigeRegistro?: boolean } = {},
): Promise<boolean> {
  const r = await db
    .prepare(
      `INSERT INTO selfies_control (id, usuario_id, motivo)
       SELECT ?1, ?2, ?3
        WHERE EXISTS (SELECT 1 FROM usuarios WHERE id = ?2 AND rol = 'repartidor')
          AND NOT EXISTS (SELECT 1 FROM selfies_control WHERE usuario_id = ?2 AND tomada_en IS NULL)
          AND (?4 = 0 OR EXISTS (SELECT 1 FROM kyc WHERE usuario_id = ?2 AND selfie IS NOT NULL AND selfie <> ''))`,
    )
    .bind(nuevoId(), usuarioId, motivo, op.exigeRegistro === false ? 0 : 1)
    .run();
  return Boolean(r.meta.changes);
}

/**
 * Un conductor que entra con un aparato que no conocíamos (y ya tenía otros anotados) deja una foto de
 * control pedida por «aparato_nuevo». La primera vez que se anota un aparato no cuenta: no hay con qué
 * comparar. Se llama ANTES de anotar el aparato nuevo.
 */
export async function revisarAparatoDeConductor(
  db: D1Database,
  usuarioId: string,
  huella: string | null,
): Promise<boolean> {
  if (!huella) return false;
  const f = await db
    .prepare(
      'SELECT COUNT(*) AS n, COALESCE(SUM(huella = ?2), 0) AS iguales FROM aparatos_usuario WHERE usuario_id = ?1',
    )
    .bind(usuarioId, huella)
    .first<{ n: number; iguales: number }>();
  if (!f || f.n === 0 || f.iguales > 0) return false;
  return pedirFotoControl(db, usuarioId, 'aparato_nuevo');
}

/** Lo que bloquea la conexión de un conductor por su última foto de control (null = nada). */
export async function bloqueoPorFotoControl(
  db: D1Database,
  usuarioId: string,
): Promise<'espera' | 'no_coincide' | null> {
  const f = await db
    .prepare(
      `SELECT en_duda, revisada_en, resultado FROM selfies_control
        WHERE usuario_id = ? AND tomada_en IS NOT NULL ORDER BY tomada_en DESC LIMIT 1`,
    )
    .bind(usuarioId)
    .first<{ en_duda: number; revisada_en: string | null; resultado: string }>();
  if (!f || !f.en_duda) return null;
  if (!f.revisada_en) return 'espera';
  return f.resultado === 'no_coincide' ? 'no_coincide' : null;
}

export type ResultadoComparacion = 'ok' | 'duda' | 'sin_lectura';

async function leerImagen(env: Env, clave: string) {
  const obj = await env.BUCKET?.get(clave);
  if (!obj) return null;
  return {
    bytes: new Uint8Array(await obj.arrayBuffer()),
    mime: obj.httpMetadata?.contentType ?? 'image/jpeg',
  };
}

/**
 * Compara UNA foto de control tomada con el retrato del registro. Nunca rechaza: «misma» con confianza
 * alta la da por buena; «distinta» o «dudoso» la deja en duda (si es nueva, el conductor espera a una
 * persona; si es de antes de esta regla, solo queda en la cola sin bloquear). Sin lectura no cambia nada
 * salvo anotar el intento (para no repetirlo cada vuelta).
 */
export async function compararFotoControl(
  env: Env,
  db: D1Database,
  id: string,
): Promise<ResultadoComparacion> {
  const f = await db
    .prepare(
      `SELECT sc.usuario_id, sc.clave, sc.motivo, k.selfie AS registro
         FROM selfies_control sc LEFT JOIN kyc k ON k.usuario_id = sc.usuario_id
        WHERE sc.id = ? AND sc.tomada_en IS NOT NULL AND sc.revisada_en IS NULL AND sc.lectura_ia = ''`,
    )
    .bind(id)
    .first<{ usuario_id: string; clave: string; motivo: string; registro: string | null }>();
  if (!f) return 'sin_lectura';
  await db
    .prepare("UPDATE selfies_control SET comparada_en = datetime('now') WHERE id = ?")
    .bind(id)
    .run();
  if (!f.clave || !f.registro || !(await permisoIaVigente(db, f.usuario_id))) return 'sin_lectura';
  const [cara, registro] = await Promise.all([
    leerImagen(env, f.clave),
    leerImagen(env, f.registro),
  ]);
  if (!cara || !registro) return 'sin_lectura';
  const r = await compararCaras(env, db, { cara, documento: registro, contraRegistro: true });
  if (r.resultado === 'sin_ia' || r.confianza === null) return 'sin_lectura';
  if (r.color === 'verde') {
    await db
      .prepare(
        `UPDATE selfies_control SET lectura_ia = ?, similitud = ?, resultado = 'coincide',
           revisada_en = datetime('now'), revisada_por = ? WHERE id = ?`,
      )
      .bind(r.resultado, r.confianza, f.motivo === '' ? 'repaso' : 'automatica', id)
      .run();
    return 'ok';
  }
  await db
    .prepare('UPDATE selfies_control SET lectura_ia = ?, similitud = ?, en_duda = ? WHERE id = ?')
    .bind(r.resultado, r.confianza, f.motivo === '' ? 0 : 1, id)
    .run();
  return 'duda';
}

/**
 * Tarea del reloj (una foto por vuelta, con el tope de gasto del día): compara las fotos que quedaron
 * sin lectura (las nuevas primero y, después, las de antes de esta regla). Cada foto se intenta una vez
 * por hora como mucho. Sin nada pendiente: una lectura y cero escrituras.
 */
export async function compararFotosControlPendientes(
  env: Env,
  db: D1Database,
): Promise<{ fotos: number; ok: number; duda: number }> {
  const u = await db
    .prepare(
      `SELECT id FROM selfies_control
        WHERE tomada_en IS NOT NULL AND revisada_en IS NULL AND lectura_ia = '' AND clave <> ''
          AND (comparada_en IS NULL OR comparada_en < datetime('now', '-1 hour'))
        ORDER BY comparada_en IS NOT NULL, (motivo = ''), tomada_en DESC LIMIT 1`,
    )
    .first<{ id: string }>();
  if (!u) return { fotos: 0, ok: 0, duda: 0 };
  const r = await compararFotoControl(env, db, u.id);
  return { fotos: 1, ok: r === 'ok' ? 1 : 0, duda: r === 'duda' ? 1 : 0 };
}

/**
 * Pieza «fotos_control» del canario: «atrasado» si una foto NUEVA (con motivo) lleva más de una hora
 * tomada y sin revisar (ni la máquina ni una persona la han mirado). Las de antes de esta regla no
 * cuentan: las recoge el repaso. Una lectura por el índice de duda; no escribe nada.
 */
export async function saludFotosControl(db: D1Database): Promise<'ok' | 'atrasado'> {
  const f = await db
    .prepare(
      `SELECT 1 AS hay FROM selfies_control
        WHERE tomada_en IS NOT NULL AND revisada_en IS NULL AND motivo <> ''
          AND tomada_en < datetime('now', '-1 hour') LIMIT 1`,
    )
    .first();
  return f ? 'atrasado' : 'ok';
}
