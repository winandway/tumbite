import type { Env } from './env';
import { baseCentral } from './celdas';
import { sha256 } from './cripto';

/**
 * C-PRUEBAS-SOLO-AUTORIZADOS (27 dic 2026) — todos los países. El sitio de pruebas y las vistas previas
 * de rama solo mandan avisos a los destinos autorizados; en producción no cambia nada.
 *
 * - Filtra SOLO con `SITIO_DE_PRUEBAS === 'si'`, que pone el servidor por dominio (`entorno.ts`). Sin la
 *   marca (producción, dominio desconocido) se envía como siempre y NO se lee la lista.
 * - En pruebas, lista vacía, ilegible o sin base = no sale nada.
 * - Un teléfono se autoriza por su REGISTRO (el token de Expo o la suscripción del navegador), nunca por
 *   su cuenta. SMS, WhatsApp y voz, por número exacto. Sin comodines ni variable que abra todo.
 * - La lista son huellas SHA-256 en `config` de la base central: no se puede leer a quién se avisa.
 * - El CORREO todavía no pasa por aquí (`correo.ts` depende de un módulo congelado).
 */
export const CLAVE_AUTORIZADOS_PRUEBAS = 'avisos_autorizados_pruebas';
export const OMITIDO_EN_PRUEBAS = 'omitido en pruebas';
/** Los canales que esta pieza filtra y los que todavía no: lo dice la salud del sitio de pruebas. */
export const CANALES_FILTRADOS = [
  'aviso al celular',
  'aviso del navegador',
  'sms',
  'whatsapp',
  'voz',
] as const;
export const CANALES_SIN_FILTRO = ['correo'] as const;

export const TIPOS_DESTINO = ['expo', 'web', 'numero'] as const;
export type TipoDestino = (typeof TIPOS_DESTINO)[number];
type EnvDestino = Pick<Env, 'DB' | 'DB_CENTRAL' | 'SITIO_DE_PRUEBAS'>;

const HUELLA = /^[0-9a-f]{64}$/;

/** El envío que no salió porque su destino no está autorizado. No es un fallo del proveedor. */
export class OmitidoEnPruebas extends Error {
  constructor() {
    super(OMITIDO_EN_PRUEBAS);
  }
}
export const esOmitido = (e: unknown): e is OmitidoEnPruebas => e instanceof OmitidoEnPruebas;

// Solo para las pruebas automáticas (`pruebas/prepararPruebas.ts`). Ningún archivo del sitio llama a
// `autorizarTodoEnPruebasAutomaticas`, así que el empaquetador la quita: en lo publicado no existe.
let todoEnPruebasAutomaticas = false;
export function autorizarTodoEnPruebasAutomaticas(si: boolean) {
  todoEnPruebasAutomaticas = si;
}

const filtra = (env: EnvDestino) => env.SITIO_DE_PRUEBAS === 'si' && !todoEnPruebasAutomaticas;

/** El mismo número en cualquiera de sus formas («whatsapp:+1…», «+1…», «1…») da la misma huella. */
const normalizado = (tipo: TipoDestino, destino: string) =>
  tipo === 'numero' ? destino.replace(/\D/g, '') : destino.trim();
const huella = (tipo: TipoDestino, destino: string) =>
  sha256(`${tipo}:${normalizado(tipo, destino)}`);

/** Las huellas guardadas; null = la lista no se pudo leer. */
async function leerLista(env: EnvDestino): Promise<ReadonlySet<string> | null> {
  try {
    const db = baseCentral(env);
    if (!db) return null;
    const f = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_AUTORIZADOS_PRUEBAS)
      .first<{ valor: string }>();
    if (!f) return new Set();
    const lista: unknown = JSON.parse(f.valor);
    if (!Array.isArray(lista) || !lista.every((h) => typeof h === 'string' && HUELLA.test(h)))
      throw new Error('lista mal formada');
    return new Set(lista as string[]);
  } catch (e) {
    console.error('avisos de pruebas: la lista no se pudo leer; no sale nada', String(e));
    return null;
  }
}

/** Qué destinos pueden recibir, en el mismo orden. Una sola lectura para todos. */
export async function puedenSalir(
  env: EnvDestino,
  tipo: TipoDestino,
  destinos: readonly string[],
): Promise<boolean[]> {
  if (!filtra(env)) return destinos.map(() => true);
  const lista = await leerLista(env);
  const r = await Promise.all(
    destinos.map(async (d) =>
      Boolean(lista?.size && normalizado(tipo, d) && lista.has(await huella(tipo, d))),
    ),
  );
  const omitidos = r.filter((x) => !x).length;
  // Nunca el destino: solo el canal y cuántos.
  if (omitidos) console.warn(`avisos: ${OMITIDO_EN_PRUEBAS} (${tipo}, ${omitidos})`);
  return r;
}

export async function puedeSalir(env: EnvDestino, tipo: TipoDestino, destino: string) {
  return (await puedenSalir(env, tipo, [destino]))[0] === true;
}

/** En el punto de salida de un canal: lanza `OmitidoEnPruebas` antes de llamar al proveedor. */
export async function exigirAutorizado(env: EnvDestino, tipo: TipoDestino, destino: string) {
  if (!(await puedeSalir(env, tipo, destino))) throw new OmitidoEnPruebas();
}

/**
 * ¿Ninguno de estos números puede recibir aquí? Entonces un envío que no salió no es un fallo: no se
 * reintenta. Fuera de pruebas es siempre false y no lee nada.
 */
export async function todosOmitidos(env: EnvDestino, numeros: readonly (string | null)[]) {
  if (!filtra(env)) return false;
  const con = numeros.filter((n): n is string => Boolean(n));
  return con.length > 0 && !(await puedenSalir(env, 'numero', con)).includes(true);
}

/**
 * Autoriza o retira un destino, o vacía la lista. Devuelve cuántos quedan; null = la lista guardada no se
 * entiende y no se toca (hay que vaciarla). Solo la llama la ruta de diagnóstico.
 */
export async function cambiarAutorizado(
  env: EnvDestino,
  c: { accion: 'autorizar' | 'retirar'; tipo: TipoDestino; destino: string } | { accion: 'vaciar' },
): Promise<number | null> {
  const db = baseCentral(env)!;
  const lista = new Set<string>();
  if (c.accion !== 'vaciar') {
    const guardada = await leerLista(env);
    if (!guardada) return null;
    for (const h of guardada) lista.add(h);
    const h = await huella(c.tipo, c.destino);
    if (c.accion === 'autorizar') lista.add(h);
    else lista.delete(h);
  }
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_AUTORIZADOS_PRUEBAS, JSON.stringify([...lista].sort()))
    .run();
  return lista.size;
}

/** Lo que dice la salud del sitio de pruebas (null fuera de él, sin leer nada). Nunca los destinos. */
export async function estadoFiltroPruebas(env: EnvDestino) {
  if (env.SITIO_DE_PRUEBAS !== 'si') return null;
  const lista = await leerLista(env);
  return {
    filtra: filtra(env),
    destinos: lista?.size ?? 0,
    lista: lista ? 'ok' : 'ilegible',
    canales: CANALES_FILTRADOS,
    sinFiltro: CANALES_SIN_FILTRO,
  };
}
