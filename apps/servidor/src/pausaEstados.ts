import { CODIGO_ESTADO_EN_CORTE } from '@tumbite/compartido';
import type { Env } from './env';

/**
 * C-PAUSA-POR-ESTADO (16 dic 2026, Richard por Gerencia: «uno falla, quedan otros trabajando») —
 * Venezuela · servidor y panel. El interruptor de cada estado, en Configuración: pausa ese estado en
 * segundos, sin publicar (una base que falla, una mudanza o una restauración). Mientras está en pausa,
 * las apps de ese estado reciben un aviso amable y su reloj no corre (nada se cobra ni se reparte a
 * medias). Los demás estados no se enteran. La lista vive en la central (`config`).
 *
 * Mirar no escribe: la lista se lee de la central como mucho una vez cada 20 segundos por proceso, y
 * solo con algún estado encendido (apagados, cero lecturas de más).
 */
export const CLAVE_PAUSA = 'celdas_en_pausa';
const MEMORIA_MS = 20_000;
let memoria: { celdas: Set<string>; hasta: number } | null = null;

/**
 * C-CORTE-SIN-ESCRITORES (24 dic 2026) — Venezuela. Los estados que se están mudando AHORA (entre
 * encenderlos y quitar sus filas de la central). Mientras dura, sus cuentas leen pero no escriben en
 * ninguna de las dos bases: la copia final no pisa lo que alguien cambió en el estado ni queda dinero
 * partido. La pone y la quita el guion de la mudanza por su ruta interna; vive en la central.
 */
export const CLAVE_CORTE = 'celdas_en_corte';
let memoriaCorte: { celdas: Set<string>; hasta: number } | null = null;

export function olvidarPausa(): void {
  memoria = null;
  memoriaCorte = null;
}

/** Las celdas en corte. Misma memoria corta que la pausa; si la central no responde, lo último sabido. */
export async function celdasEnCorte(
  env: Pick<Env, 'DB'>,
  ahora = Date.now(),
): Promise<Set<string>> {
  if (memoriaCorte && memoriaCorte.hasta > ahora) return memoriaCorte.celdas;
  const db = env.DB;
  if (!db) return new Set();
  try {
    const f = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_CORTE)
      .first<{ valor: string }>();
    memoriaCorte = { celdas: new Set(leerLista(f?.valor)), hasta: ahora + MEMORIA_MS };
  } catch (e) {
    console.error('corte de estados: no se pudo leer la lista', e);
    memoriaCorte = { celdas: memoriaCorte?.celdas ?? new Set(), hasta: ahora + 5_000 };
  }
  return memoriaCorte.celdas;
}

/** Pone o quita un estado del corte (solo la ruta interna de la mudanza). Devuelve la lista nueva. */
export async function marcarCorte(db: D1Database, celda: string, enCorte: boolean) {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CORTE)
    .first<{ valor: string }>();
  const lista = new Set(leerLista(f?.valor));
  if (enCorte) lista.add(celda);
  else lista.delete(celda);
  const valor = [...lista].sort();
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_CORTE, JSON.stringify(valor))
    .run();
  olvidarPausa();
  console.warn(`estados: ${celda} ${enCorte ? 'EN CORTE (sin escrituras)' : 'fuera del corte'}`);
  return valor;
}

/** El aviso amable a quien intenta guardar algo mientras su estado se muda: que repita en un minuto. */
export function respuestaEnCorte(req: Request): Response {
  const en = (req.headers.get('x-idioma') ?? '').toLowerCase().startsWith('en');
  return Response.json(
    {
      error: en
        ? 'We are updating your area. Please try again in a minute.'
        : 'Estamos actualizando tu zona. Intenta de nuevo en un minuto.',
      codigo: CODIGO_ESTADO_EN_CORTE,
    },
    { status: 503, headers: { 'retry-after': '60' } },
  );
}

/** Lee la lista guardada (JSON con los códigos de celda); una mal formada cuenta como vacía. */
export function leerLista(valor: string | null | undefined): string[] {
  try {
    const v: unknown = JSON.parse(valor ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    console.error('pausa de estados: lista mal formada en config; se ignora');
    return [];
  }
}

/** Las celdas en pausa. Si la central no responde, la última lista conocida (o ninguna). */
export async function celdasEnPausa(
  env: Pick<Env, 'DB'>,
  ahora = Date.now(),
): Promise<Set<string>> {
  if (memoria && memoria.hasta > ahora) return memoria.celdas;
  const db = env.DB;
  if (!db) return new Set();
  try {
    const f = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_PAUSA)
      .first<{ valor: string }>();
    memoria = { celdas: new Set(leerLista(f?.valor)), hasta: ahora + MEMORIA_MS };
  } catch (e) {
    // Nunca en silencio, y nunca pausar a todos porque la central tardó: se sigue con lo último.
    console.error('pausa de estados: no se pudo leer la lista', e);
    memoria = { celdas: memoria?.celdas ?? new Set(), hasta: ahora + 5_000 };
  }
  return memoria.celdas;
}

/** Rutas que siguen respondiendo en un estado en pausa: la salud, la versión y la página de estado. */
const RUTAS_SIEMPRE = /^\/datos\/(salud|version|estado|estado-publico)(\/|$)/;

export function rutaSiempreAbierta(ruta: string): boolean {
  return RUTAS_SIEMPRE.test(ruta);
}

/** El aviso amable para quien usa la app en un estado en pausa (nunca culpa a la persona). */
export function respuestaEnPausa(req: Request): Response {
  const en = (req.headers.get('x-idioma') ?? '').toLowerCase().startsWith('en');
  return Response.json(
    {
      error: en
        ? 'We are doing maintenance in your area. Please come back in a few minutes.'
        : 'Estamos haciendo mantenimiento en tu zona. Vuelve en unos minutos.',
      codigo: 'estado_en_pausa',
    },
    { status: 503, headers: { 'retry-after': '120' } },
  );
}
