import type { Env } from './env';
import { todosOmitidos } from './destinosDePruebas';
import { enviarSms, telefonoE164 } from './sms';
import { baseCentral } from './celdas';

/**
 * C-AVISOS-EQUIPO (29 oct 2026): a quién del equipo le llega cada tipo de aviso por correo.
 * - Base: los correos de ADMIN_CORREOS (como siempre).
 * - Cada cuenta del equipo puede sumarse o salirse de un tipo (tabla avisos_equipo).
 * - «sistema» (el canario en rojo) nunca se apaga para ADMIN_CORREOS, y nunca se queda nadie:
 *   si todos se salen de un tipo, vuelve a ADMIN_CORREOS. Un aviso que no le llega a nadie es
 *   exactamente el fallo en silencio que se quiere evitar.
 */
export const TIPOS_AVISO_EQUIPO = ['pedidos', 'dinero', 'verificaciones', 'sistema'] as const;
export type TipoAvisoEquipo = (typeof TIPOS_AVISO_EQUIPO)[number];

const lista = (v: string | undefined) =>
  (v ?? '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

/**
 * C-AVISOS-EQUIPO-LECTURAS (15 dic 2026): las preferencias de un tipo de aviso se leen EMPEZANDO por
 * `avisos_equipo` (unas pocas filas: quien cambió algo) y luego la cuenta de cada una por su clave.
 * Con `JOIN`, SQLite empezaba por TODOS los administradores activos (el índice de rol) y buscaba la
 * preferencia de cada uno: 3.734 filas por aviso con la base de volumen. Lo destapó el vigilante de
 * la tasa del Banco Central, que corre a las 12 y a las 21 UTC: en esas dos horas el candado de
 * lecturas (C-LECTURAS-VUELTA-RUTAS, ruta f2) salía rojo en todas las ramas. `CROSS JOIN` fija el orden.
 */
const SQL_PREFERENCIAS_AVISO = `SELECT LOWER(u.correo) AS correo, a.activo
   FROM avisos_equipo a CROSS JOIN usuarios u ON u.id = a.usuario_id
  WHERE a.tipo = ? AND u.rol = 'admin' AND u.activo = 1`;

/**
 * C-AVISOS-EQUIPO-LECTURAS (15 dic 2026): el teléfono de cada destinatario se busca POR SU CORREO
 * (índice único de `usuarios.correo`, que ya compara sin mayúsculas), empezando por la lista de
 * correos. Antes, `LOWER(correo) IN (…)` no podía usar ese índice y SQLite recorría a todos los
 * administradores activos para cada SMS del equipo.
 */
const SQL_TELEFONOS_EQUIPO = `SELECT u.id, u.telefono
   FROM json_each(?) j CROSS JOIN usuarios u ON u.correo = j.value
  WHERE u.rol = 'admin' AND u.activo = 1 AND u.telefono IS NOT NULL AND u.telefono <> ''`;

export async function correosEquipo(env: Env, tipo: TipoAvisoEquipo): Promise<string[]> {
  const base = lista(env.ADMIN_CORREOS);
  // C-BASE-POR-PAIS (fase 2): el equipo vive en la central; un aviso que nace en un estado (su reloj,
  // su pánico) lo busca allí, nunca en la base del estado (donde no hay nadie del equipo).
  const central = baseCentral(env);
  if (!central) return base;
  let prefs: { correo: string; activo: number }[];
  try {
    prefs = (
      await central
        .prepare(SQL_PREFERENCIAS_AVISO)
        .bind(tipo)
        .all<{ correo: string; activo: number }>()
    ).results;
  } catch (e) {
    console.error('avisos del equipo: sin preferencias, van a ADMIN_CORREOS', e);
    return base;
  }
  const destinos = new Set(base);
  for (const p of prefs) {
    if (Number(p.activo) === 1) destinos.add(p.correo);
    else if (!(tipo === 'sistema' && base.includes(p.correo))) destinos.delete(p.correo);
  }
  return destinos.size ? [...destinos] : base;
}

/**
 * C-SMS-EQUIPO (1 nov 2026): lo urgente (emergencia de un repartidor, canario en rojo) también va
 * por SMS a quien recibe ese tipo de aviso y tiene teléfono. El SMS respeta los países encendidos
 * (C-SMS-PAISES) y nunca frena la operación: si no sale, el correo ya salió.
 */
export async function smsEquipo(
  env: Env,
  tipo: TipoAvisoEquipo,
  texto: string,
  /**
   * C-PANICO-CENTRAL: el tipo con que queda el SMS. El pánico va como `equipo_panico`: sale a
   * cualquier país y cuenta en su tope diario propio (C-PANICO-ZONA).
   */
  tipoSms: string = `equipo_${tipo}`,
  /** La versión de un solo SMS (+58): sin ella, la compuerta borra lo que va detrás del enlace. */
  textoCorto?: string,
  /** Cuántos salieron; null = no hay a quién (nadie del equipo con teléfono). */
): Promise<number | null> {
  const central = baseCentral(env);
  if (!central) return 0;
  const correos = await correosEquipo(env, tipo);
  if (!correos.length) return null;
  const { results } = await central
    .prepare(SQL_TELEFONOS_EQUIPO)
    .bind(JSON.stringify(correos))
    .all<{ id: string; telefono: string }>()
    .catch(() => ({ results: null }));
  if (!results) return 0;
  if (!results.length) return null;
  // C-EMERGENCIA-SIN-FRENO: cada uno por su cuenta; uno que falla o se cuelga no frena a los demás.
  const salieron = await Promise.all(
    results.map((f) =>
      enviarSms(env, central, {
        usuarioId: f.id,
        pedidoId: null,
        tipo: tipoSms,
        telefono: f.telefono,
        texto: texto.slice(0, tipoSms === `equipo_${tipo}` ? 300 : 480),
        ...(textoCorto ? { textoCorto } : {}),
      }).catch((e: unknown) => {
        console.error('avisos del equipo: SMS', String(e));
        return false;
      }),
    ),
  );
  const n = salieron.filter(Boolean).length;
  // C-PRUEBAS-SOLO-AUTORIZADOS: en pruebas, si ninguno puede recibir, no hay a quién (no se reintenta).
  if (
    !n &&
    (await todosOmitidos(
      env,
      results.map((f) => telefonoE164(f.telefono)),
    ))
  )
    return null;
  return n;
}
