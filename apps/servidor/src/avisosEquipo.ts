import type { Env } from './env';
import { enviarSms } from './sms';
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
        .prepare(
          `SELECT LOWER(u.correo) AS correo, a.activo FROM avisos_equipo a JOIN usuarios u ON u.id = a.usuario_id
          WHERE a.tipo = ? AND u.rol = 'admin' AND u.activo = 1`,
        )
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
): Promise<number> {
  const central = baseCentral(env);
  if (!central) return 0;
  const correos = await correosEquipo(env, tipo);
  if (!correos.length) return 0;
  const { results } = await central
    .prepare(
      `SELECT id, telefono FROM usuarios
      WHERE rol = 'admin' AND activo = 1 AND telefono IS NOT NULL AND telefono <> ''
        AND LOWER(correo) IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(correos))
    .all<{ id: string; telefono: string }>()
    .catch(() => ({ results: [] as { id: string; telefono: string }[] }));
  let enviados = 0;
  for (const f of results)
    if (
      await enviarSms(env, central, {
        usuarioId: f.id,
        pedidoId: null,
        tipo: tipoSms,
        telefono: f.telefono,
        texto: texto.slice(0, tipoSms === `equipo_${tipo}` ? 300 : 480),
      })
    )
      enviados++;
  return enviados;
}
