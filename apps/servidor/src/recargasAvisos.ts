import { cortesLocales } from './agentesCaja';
import { dolaresEnPalabras } from './agentes';
import { CUENTA_DE_OPERACIONES } from './casosSoporte/codigos';
import { enviarCorreo } from './correo';
import type { Env } from './env';
import { notificar } from './notificaciones';

/**
 * C-RECARGA-AVISO-OPERACIONES (28 dic 2026, orden de Richard) — Venezuela (todo país con pago móvil).
 * Los avisos de una recarga por pago móvil SIN CONFIRMAR llegan también a los Gerentes de Operaciones
 * activos de ese agente, que son quienes atienden. Solo avisa: no acredita, no rechaza, no toca saldo,
 * tasa ni la subida a Gerencia. Nada de aquí lanza: un aviso que falla no frena a los demás ni al reloj.
 */

export type RecargaPorAvisar = {
  id: string;
  agente_id: string;
  /** La cuenta del responsable (puede no tener). */
  usuario_id: string | null;
  conductor: string;
  ciudad: string | null;
  zona_horaria: string | null;
  monto: number;
  bs: number | null;
  referencia: string;
  creado_en: string;
};

/** Lo que leen el reloj y la solicitud nueva para escribir el aviso. Sobre «r», «a», «u» y «z». */
export const DATOS_AVISO_RECARGA = `r.id, r.agente_id, a.usuario_id, u.nombre AS conductor, z.nombre AS ciudad,
  z.zona_horaria, r.monto, r.bs, r.referencia, r.creado_en`;

export type MomentoAviso = 'nueva' | 'media_hora' | 'una_hora' | 'dia_siguiente';

type Idioma = 'es' | 'en';
const LISTADAS = 5;
/** Lo que guarda la campana (avisosGuardados.ts): lo que pase de ahí se pierde. */
const LARGO_CAMPANA = 500;

/** Las líneas enteras que quepan, con el «Y N más» siempre a la vista. */
function resumen(lineas: string[], i: Idioma) {
  const armar = (k: number) => {
    const mas = lineas.length - k;
    const resto = mas > 0 ? (i === 'en' ? `\nAnd ${mas} more.` : `\nY ${mas} más.`) : '';
    return { texto: lineas.slice(0, k).join('\n'), resto };
  };
  for (let k = Math.min(lineas.length, LISTADAS); k >= 1; k--) {
    const { texto, resto } = armar(k);
    if (texto.length + resto.length <= LARGO_CAMPANA) return texto + resto;
  }
  // Ni una sola cabe entera: se recorta ella, nunca el «Y N más».
  const { texto, resto } = armar(1);
  return `${texto.slice(0, LARGO_CAMPANA - resto.length - 1)}…${resto}`;
}

const bandeja = (i: Idioma) =>
  i === 'en' ? '/manager?vista=recargas' : '/es/gerente?vista=recargas';

const fechaSql = (sql: string) => new Date(`${sql.replace(' ', 'T')}Z`);

/** La hora en que se envió, en la hora de la ciudad; con el día si no fue hoy. */
function cuando(r: RecargaPorAvisar, i: Idioma, ahora: Date) {
  const tz = r.zona_horaria || 'America/Caracas';
  const enviada = fechaSql(r.creado_en);
  const otroDia = cortesLocales(tz, enviada).dia !== cortesLocales(tz, ahora).dia;
  return new Intl.DateTimeFormat(i === 'en' ? 'en-US' : 'es-VE', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    ...(otroDia ? { day: 'numeric', month: 'short' } : {}),
  }).format(enviada);
}

function espera(r: RecargaPorAvisar, i: Idioma) {
  const min = Math.max(0, Math.floor((Date.now() - fechaSql(r.creado_en).getTime()) / 60_000));
  if (min < 60) {
    const uno = min === 1;
    return i === 'en' ? `${min} minute${uno ? '' : 's'}` : `${min} minuto${uno ? '' : 's'}`;
  }
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${min % 60} min`;
  const d = Math.floor(h / 24);
  return i === 'en' ? `${d} d ${h % 24} h` : `${d} ${d === 1 ? 'día' : 'días'} y ${h % 24} h`;
}

/** Conductor, ciudad, monto, referencia, hora local de envío y cuánto lleva esperando. */
export function detalleRecarga(r: RecargaPorAvisar, i: Idioma, ahora = new Date()) {
  const usd =
    i === 'en' ? `$${(Number(r.monto) / 100).toFixed(2)}` : dolaresEnPalabras(Number(r.monto));
  const bs =
    r.bs == null
      ? ''
      : ` (Bs ${(Number(r.bs) / 100).toLocaleString(i === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`;
  const ciudad = r.ciudad ? ` (${r.ciudad})` : '';
  return i === 'en'
    ? `${r.conductor}${ciudad}: ${usd}${bs} top-up, reference ${r.referencia}. Sent: ${cuando(r, i, ahora)}. Waiting ${espera(r, i)}.`
    : `${r.conductor}${ciudad}: recarga de ${usd}${bs}, referencia ${r.referencia}. Enviada: ${cuando(r, i, ahora)}. Lleva ${espera(r, i)} esperando.`;
}

/** [español, inglés] */
const TITULOS = new Map<MomentoAviso, readonly [string, string]>([
  ['nueva', ['Recarga por confirmar', 'Top-up to confirm']],
  ['media_hora', ['Tienes una recarga esperando', 'A top-up is waiting']],
  ['una_hora', ['Recarga sin confirmar', 'Top-up unconfirmed']],
  ['dia_siguiente', ['Recarga que sigue esperando', 'A top-up is still waiting']],
]);

function titulo(momento: MomentoAviso, i: Idioma, cuantas: number) {
  if (momento === 'dia_siguiente' && cuantas > 1)
    return i === 'en'
      ? `${cuantas} top-ups are still waiting`
      : `${cuantas} recargas siguen esperando`;
  const [es, en] = TITULOS.get(momento) ?? ['', ''];
  return i === 'en' ? en : es;
}

/** El aviso al celular y a la campana. */
export function avisoRecargas(
  i: Idioma,
  momento: MomentoAviso,
  recargas: RecargaPorAvisar[],
  ahora = new Date(),
) {
  return {
    titulo: titulo(momento, i, recargas.length),
    cuerpo: resumen(
      recargas.map((r) => detalleRecarga(r, i, ahora)),
      i,
    ),
    canal: 'dinero' as const,
    datos: { tipo: 'recarga_pago_movil', ruta: bandeja(i) },
  };
}

/**
 * Los Gerentes de Operaciones ACTIVOS de ese agente que tienen cuenta (por su celular confirmado). El
 * correo solo sale si esa cuenta lo confirmó.
 */
async function operacionesDe(db: D1Database, agenteId: string) {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT u.id AS usuario_id, o.idioma,
              CASE WHEN u.correo_confirmado_en IS NOT NULL THEN u.correo END AS correo
         FROM gerentes_operaciones o
         JOIN agentes ag ON ag.id = o.agente_id AND ag.estado = 'activo'
         JOIN ${CUENTA_DE_OPERACIONES}
        WHERE o.agente_id = ? AND o.estado = 'activo' AND o.bloqueado_en IS NULL AND u.activo = 1
        LIMIT 20`,
    )
    .bind(agenteId)
    .all<{ usuario_id: string; idioma: string; correo: string | null }>();
  return results;
}

/**
 * Avisa a los Gerentes de Operaciones: celular y campana; correo en los recordatorios (no en la
 * solicitud nueva). `recargas` son del mismo agente. A quien es el propio responsable no se le repite.
 */
export async function avisarOperaciones(
  env: Env,
  db: D1Database,
  momento: MomentoAviso,
  recargas: RecargaPorAvisar[],
  ahora = new Date(),
) {
  const primera = recargas[0];
  if (!primera) return;
  const fallo = (que: string) => (e: unknown) => console.error(`recargas: ${que}`, String(e));
  const equipo = await operacionesDe(db, primera.agente_id).catch((e: unknown) => {
    fallo('leer a operaciones')(e);
    return [];
  });
  const sitio = (env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '');
  await Promise.all(
    equipo
      .filter((o) => o.usuario_id !== primera.usuario_id)
      .map(async (o) => {
        await notificar(env, db, o.usuario_id, (i) =>
          avisoRecargas(i, momento, recargas, ahora),
        ).catch(fallo('aviso a operaciones'));
        // Las cuentas creadas sin correo llevan uno de relleno que nadie recibe.
        if (momento === 'nueva' || !o.correo || /\.invalid$/i.test(o.correo)) return;
        const i: Idioma = o.idioma === 'en' ? 'en' : 'es';
        const lista = recargas.map((r) => detalleRecarga(r, i, ahora)).join('\n\n');
        const paso =
          i === 'en'
            ? 'Check the bank and confirm it in your inbox:'
            : 'Revisa el banco y confírmala en tu bandeja:';
        const r = await enviarCorreo(env, {
          de: 'avisos',
          para: o.correo,
          idioma: i,
          asunto: `${titulo(momento, i, recargas.length)}: ${primera.conductor}${primera.ciudad ? `, ${primera.ciudad}` : ''}`,
          texto: `${lista}\n\n${paso}\n${sitio}${bandeja(i)}`,
          // C-CORREO-CUPO: mañana ya no diría la verdad; con el día lleno se omite, no se aplaza.
          prioridad: 'momento',
          tipo: 'recarga_sin_confirmar',
        }).catch((e: unknown) => ({ ok: false as const, motivo: String(e) }));
        if (!r.ok) fallo('correo a operaciones')(r.motivo);
      }),
  );
}
