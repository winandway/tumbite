import { correosEquipo } from './avisosEquipo';
import { baseCentral } from './celdas';
import { enviarCorreo } from './correo';
import type { Env } from './env';

/**
 * C-BUSCADOR-CUOTA (27 dic 2026, Gerencia) — todos los países. Ese día, de 04:28 a 04:35 UTC, se agotó
 * el tope diario de sugerencias de direcciones en Google: el buscador daba 503 y la salud decía «ok».
 *
 * 1. Aviso al equipo, una vez por día, al llegar al 70 % del tope. Sale de la búsqueda que lo cruza,
 *    nunca del reloj (C-RELOJ-CON-HOLGURA).
 * 2. La salud (`buscadorDirecciones`) se pone roja cuando Google rechaza por algo que el equipo puede
 *    arreglar (cuota, llave o permiso), y vuelve a «ok» solo cuando una búsqueda de verdad vuelve a
 *    responder. Aquí nunca se le pregunta nada a Google.
 *
 * Presupuesto de escrituras: buscar no escribía nada. Se cuenta POR MUESTRA: una de cada MUESTRA
 * búsquedas, al azar, suma MUESTRA. No se pierde nada al reiniciarse un servidor (no hay memoria) y con
 * 8.000 búsquedas son unas 800 escrituras al día. El número es aproximado: cerca del aviso (5.600), el
 * error típico es de unas 220 búsquedas (4 %).
 *
 * OJO: la cuota es UNA para producción, pruebas y vistas previas, y este contador solo ve las de su
 * propio sitio. El consumo real puede ser mayor; el rechazo de Google (punto 2) no depende de la cuenta.
 */

/** Tope diario de sugerencias en Google Cloud. Si allá cambia, se cambia la variable del mismo nombre. */
export const TOPE_SUGERENCIAS_DIA = 8_000;
export const PARTE_PARA_AVISAR = 0.7;
export const MUESTRA = 10;

/** El azar de la muestra sale de aquí, para que las pruebas lo fijen (como `azarBanners`). */
export const azarSugerencias: { siguiente: () => number } = { siguiente: () => Math.random() };

/** `sugerencias` es la lista mientras se escribe; `punto`, la dirección elegida (otra cuota). */
export type ConsultaBuscador = 'sugerencias' | 'punto';

/** Sin escribir (o vacía) vale el tope de fábrica: solo un 0 escrito apaga el aviso. */
export function topeSugerenciasDia(env: Env): number {
  const escrito = env.TOPE_SUGERENCIAS_DIA?.trim();
  if (!escrito) return TOPE_SUGERENCIAS_DIA;
  const n = Number(escrito);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : TOPE_SUGERENCIAS_DIA;
}

/** El día de la cuota: Google la reinicia a medianoche del Pacífico, no a medianoche UTC. */
export function diaDeCuota(fecha = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(fecha);
}

export const claveContadorSugerencias = (fecha = new Date()) =>
  `buscador-sugerencias:${diaDeCuota(fecha)}`;
export const claveAvisoSugerencias = (fecha = new Date()) => `buscador-aviso:${diaDeCuota(fecha)}`;
/** `n` guarda el código con que Google rechazó; 0 = volvió a responder. */
export const claveRechazo = (consulta: ConsultaBuscador) => `buscador-rechazo:${consulta}`;

/**
 * ¿Google rechazó la consulta por algo que el equipo puede arreglar (cuota, llave, permiso)? Un 5xx no:
 * es como si no hubiera respondido, y uno suelto de madrugada dejaría la salud en rojo, con SMS, hasta
 * que alguien volviera a buscar. No pone el rojo ni lo quita. Un 400 o un 404 suele ser lo que escribió la
 * persona (un país o un lugar que no existe): si contara, cualquiera pondría la salud en rojo. La
 * excepción es la llave vencida o inválida, que Google también contesta con 400.
 */
async function esRechazo(r: Response): Promise<boolean> {
  if ([401, 403, 429].includes(r.status)) return true;
  if (r.status !== 400) return false;
  const d = (await r.json()) as { error?: { details?: { reason?: string }[] } };
  return Boolean(d.error?.details?.some((x) => x.reason === 'API_KEY_INVALID'));
}

/** Una escritura al empezar el rechazo; mientras siga, cada consulta solo mira su fila. */
async function marcarRechazo(db: D1Database, consulta: ConsultaBuscador, estado: number) {
  await db
    .prepare(
      `INSERT INTO contadores (clave, n) VALUES (?1, ?2)
       ON CONFLICT(clave) DO UPDATE SET n = ?2 WHERE n = 0`,
    )
    .bind(claveRechazo(consulta), estado)
    .run();
}

/** Google respondió: si estaba marcado, se quita (una escritura). Si no, no escribe. */
async function quitarRechazo(db: D1Database, consulta: ConsultaBuscador) {
  await db
    .prepare('UPDATE contadores SET n = 0 WHERE clave = ? AND n > 0')
    .bind(claveRechazo(consulta))
    .run();
}

async function contarSugerencia(env: Env, db: D1Database): Promise<void> {
  if (azarSugerencias.siguiente() >= 1 / MUESTRA) return;
  const f = await db
    .prepare(
      `INSERT INTO contadores (clave, n) VALUES (?1, ?2)
       ON CONFLICT(clave) DO UPDATE SET n = n + ?2 RETURNING n`,
    )
    .bind(claveContadorSugerencias(), MUESTRA)
    .first<{ n: number }>();
  const tope = topeSugerenciasDia(env);
  const van = Number(f?.n ?? 0);
  if (tope > 0 && van >= tope * PARTE_PARA_AVISAR) await avisarCerca(env, db, van, tope);
}

/** Un correo al equipo UNA vez por día de cuota (una fila que se marca). */
async function avisarCerca(env: Env, db: D1Database, van: number, tope: number): Promise<void> {
  const clave = claveAvisoSugerencias();
  const r = await db
    .prepare('INSERT OR IGNORE INTO contadores (clave, n) VALUES (?, 1)')
    .bind(clave)
    .run();
  if (Number(r.meta?.changes ?? 0) === 0) return;
  const parte = Math.round((van / tope) * 100);
  console.error(`buscador: van unas ${van} sugerencias de ${tope} hoy (${parte} %)`);
  const asunto = `Buscador de direcciones: va por el ${parte} % del tope diario de Google`;
  const texto = `Hoy van unas ${van} búsquedas de direcciones de ${tope} (número aproximado, solo de este sitio${env.SITIO_URL ? `: ${env.SITIO_URL}` : ''}).

La cuota de Google es una sola para producción y pruebas, así que el consumo real puede ser mayor. Si se agota, el buscador de direcciones deja de responder en todos los países hasta la medianoche del Pacífico.

Qué hacer: subir el tope diario de sugerencias en Google Cloud y poner el mismo número en la variable TOPE_SUGERENCIAS_DIA. Este aviso sale una sola vez por día.`;
  let salio = false;
  try {
    const destinos = await correosEquipo(env, 'sistema');
    if (!destinos.length) console.error('buscador: nadie del equipo recibe el aviso de la cuota');
    // Todos a la vez: uno que se cuelga no retrasa a los demás. Basta con que a uno le llegue.
    const envios = await Promise.allSettled(
      destinos.map((para) =>
        enviarCorreo(env, { de: 'avisos', para, asunto, texto, prioridad: 'indispensable' }),
      ),
    );
    for (const envio of envios) {
      if (envio.status === 'rejected') {
        console.error('buscador: el aviso de la cuota falló', envio.reason);
        continue;
      }
      const e = envio.value;
      if (e.ok || e.porCupo === 'aplazado') salio = true;
      else console.error('buscador: el aviso de la cuota no salió', e.motivo);
    }
  } finally {
    // Si no le llegó a nadie, la siguiente búsqueda contada lo vuelve a intentar.
    if (!salio) await db.prepare('DELETE FROM contadores WHERE clave = ?').bind(clave).run();
  }
}

async function anotar(env: Env, consulta: ConsultaBuscador, r: Response | null): Promise<void> {
  const db = baseCentral(env);
  if (!db) return;
  const rechazo = r && !r.ok ? await esRechazo(r) : false;
  const fallo = (que: string) => (e: unknown) => console.error(`buscador: ${que}`, e);
  if (r && rechazo)
    await marcarRechazo(db, consulta, r.status).catch(fallo('no se pudo anotar el rechazo'));
  else if (r?.ok) await quitarRechazo(db, consulta).catch(fallo('no se pudo anotar la vuelta'));
  else if (r && r.status >= 500) console.error(`buscador: Google falló (${consulta})`, r.status);
  // Lo que Google rechaza no gasta cuota; lo que falló o se quedó sin respuesta pudo gastarla.
  if (consulta === 'sugerencias' && !rechazo)
    await contarSugerencia(env, db).catch(fallo('no se pudo contar o avisar'));
}

/**
 * Se llama con cada respuesta de Google (null = no respondió). Va después de contestarle a la persona y
 * nunca lanza: si falla el conteo o el aviso, queda en el registro y el buscador sigue.
 */
export async function trasBuscar(
  env: Env,
  consulta: ConsultaBuscador,
  r: Response | null,
): Promise<void> {
  const trabajo = anotar(env, consulta, r).catch((e: unknown) =>
    console.error('buscador: no se pudo anotar la consulta', e),
  );
  if (env.ESPERAR_DESPUES) env.ESPERAR_DESPUES(trabajo);
  else await trabajo;
}

export type SaludBuscador = {
  estado: 'ok' | 'pendiente' | 'error';
  /** Aproximadas y solo de este sitio. */
  busquedasHoy: number;
  tope: number;
  /** Con qué código se rechazó cada consulta (solo en rojo). */
  rechazos: Partial<Record<ConsultaBuscador, number>>;
};

/** Pieza `buscadorDirecciones` de la salud. Solo lee (tres filas por su clave) y nunca llama a Google. */
export async function saludBuscador(env: Env): Promise<SaludBuscador> {
  const tope = topeSugerenciasDia(env);
  const db = baseCentral(env);
  if (!env.GOOGLE_PLACES_KEY || !db)
    return { estado: 'pendiente', busquedasHoy: 0, tope, rechazos: {} };
  const { results } = await db
    .prepare('SELECT clave, n FROM contadores WHERE clave IN (?, ?, ?)')
    .bind(claveContadorSugerencias(), claveRechazo('sugerencias'), claveRechazo('punto'))
    .all<{ clave: string; n: number }>();
  const n = (clave: string) => Number(results.find((x) => x.clave === clave)?.n ?? 0);
  const sugerencias = n(claveRechazo('sugerencias'));
  const punto = n(claveRechazo('punto'));
  return {
    estado: sugerencias || punto ? 'error' : 'ok',
    busquedasHoy: n(claveContadorSugerencias()),
    tope,
    rechazos: { ...(sugerencias ? { sugerencias } : {}), ...(punto ? { punto } : {}) },
  };
}

/**
 * Lo que dice el correo del canario cuando la pieza está en rojo. Un 429 puede ser el límite por minuto
 * (una ráfaga) o el tope del día: Google contesta igual, así que se dicen las dos.
 */
export function detalleBuscador(s: SaludBuscador): string | undefined {
  if (s.estado !== 'error') return undefined;
  const codigos = Object.values(s.rechazos);
  if (!codigos.length) return undefined;
  return codigos.includes(429)
    ? `Google frenó las búsquedas de direcciones por cantidad (código 429). Si se arregla sola en un minuto, fue una ráfaga; si sigue, es el tope diario: súbelo en Google Cloud o vuelve a la medianoche del Pacífico. Hoy van unas ${s.busquedasHoy} de ${s.tope} (aproximado y solo de este sitio; la cuota se comparte con pruebas).`
    : `Google rechaza las búsquedas de direcciones (código ${codigos.join(' y ')}). Revisa la llave y el servicio en Google Cloud.`;
}
