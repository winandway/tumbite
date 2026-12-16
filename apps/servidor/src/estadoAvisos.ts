import { NOMBRES_COMPONENTES } from '@tumbite/compartido';
import { correosEquipo, smsEquipo } from './avisosEquipo';
import { enviarCorreo } from './correo';
import { nuevoId } from './cripto';
import type { Env } from './env';
import type { TransicionEstado } from './estadoPublico';

/**
 * C-ESTADO-AVISA-EQUIPO (16 dic 2026, Richard por Gerencia: «¿quién se entera cuando la página se
 * pone amarilla o roja?») — todos los países. Cuando el estado general de la página de estado entra
 * en amarillo (dos mediciones seguidas) o en rojo (una sola), y cuando vuelve a verde, el equipo se
 * entera por el mismo camino del canario: correo del tipo «sistema» (C-AVISOS-EQUIPO), SMS si es
 * rojo (C-SMS-EQUIPO) y un aviso en la campana del superadmin. Un aviso al entrar y otro al volver:
 * nunca uno por medición. El aviso dice qué servicio fue, con lo que se midió, y desde qué hora.
 * Nunca frena la medición: lo que no sale queda en el registro de errores.
 */
export const CLAVE_AVISOS_ESTADO = 'estado_avisos';
/** Cuántos avisos guarda la campana (los más nuevos primero). */
export const AVISOS_ESTADO_EN_CAMPANA = 20;

export type AvisoEstadoCampana = {
  id: string;
  titulo: string;
  en: string;
  resuelto: boolean;
};

const hora = (iso: string) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

/** El texto del aviso (en español: es para el equipo). */
export function textoAvisoEstado(t: TransicionEstado) {
  const color = t.nivel === 'caida' ? 'ROJO (interrupción)' : 'AMARILLO (degradado)';
  const quien = t.culpables.map((c) => NOMBRES_COMPONENTES[c.componente].es).join(', ');
  const asunto =
    t.tipo === 'entra'
      ? `Página de estado en ${color}: ${quien || 'varios servicios'}`
      : `Página de estado de vuelta en VERDE (estuvo en ${color})`;
  const lineas =
    t.tipo === 'entra'
      ? [
          `La página pública de estado (divoox.com/status) pasó a ${color} desde las ${hora(t.desde)}.`,
          '',
          'Lo que se midió:',
          ...t.culpables.map(
            (c) =>
              `- ${NOMBRES_COMPONENTES[c.componente].es} (${c.nivel === 'caida' ? 'interrupción' : 'degradado'}): ${c.detalle || 'sin detalle'}`,
          ),
          '',
          'Revisa el superadmin → Estado público. Este aviso sale una sola vez; llegará otro cuando vuelva a verde.',
        ]
      : [
          `La página pública de estado volvió a VERDE a las ${hora(t.en)}. El problema empezó a las ${hora(t.desde)}.`,
        ];
  return { asunto, texto: lineas.join('\n') };
}

/** Manda el aviso al equipo y lo deja en la campana. Nunca lanza. */
export async function avisarEstadoEquipo(
  env: Env,
  db: D1Database,
  t: TransicionEstado,
): Promise<void> {
  const { asunto, texto } = textoAvisoEstado(t);
  try {
    for (const para of await correosEquipo(env, 'sistema'))
      await enviarCorreo(env, {
        de: 'avisos',
        para,
        asunto,
        texto,
        prioridad: 'indispensable',
      }).catch((e: unknown) => console.error('estado público: correo al equipo', e));
    if (t.tipo === 'entra' && t.nivel === 'caida')
      await smsEquipo(env, 'sistema', `Divoox: ${asunto}. Revisa el superadmin.`).catch(
        (e: unknown) => console.error('estado público: SMS al equipo', e),
      );
  } catch (e) {
    console.error('estado público: aviso al equipo', e);
  }
  // La campana: una sola fila de configuración, reescrita solo cuando cambia el estado.
  try {
    const previa = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_AVISOS_ESTADO)
      .first<{ valor: string }>();
    let lista: AvisoEstadoCampana[] = [];
    try {
      const v = JSON.parse(previa?.valor ?? '[]') as unknown;
      if (Array.isArray(v)) lista = v as AvisoEstadoCampana[];
    } catch {
      lista = [];
    }
    // Al volver a verde, el aviso de entrada queda resuelto (verde en la campana).
    if (t.tipo === 'vuelve') lista = lista.map((a) => ({ ...a, resuelto: true }));
    lista = [
      { id: nuevoId(), titulo: asunto, en: t.en, resuelto: t.tipo === 'vuelve' },
      ...lista,
    ].slice(0, AVISOS_ESTADO_EN_CAMPANA);
    await db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?1, ?2)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_AVISOS_ESTADO, JSON.stringify(lista))
      .run();
  } catch (e) {
    console.error('estado público: aviso en la campana', e);
  }
}
