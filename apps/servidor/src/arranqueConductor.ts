import { ESCALONAR_CORTO, ESCALONAR_LARGO, type Escalonar } from '@tumbite/compartido';
import { agrupador } from './agrupador';
import { DOMINIO_PRINCIPAL, SECUNDARIOS } from './dominio';
import type { Env } from './env';
import { ponerSesionPuente } from './puenteSesion';
import { type Ctx, exigir } from './sesion';

/**
 * C-BASE-CARGA (18 dic 2026, orden de Richard: «tres días con las bases de datos cayéndose») — todos
 * los países · servidor y Divoox Driver.
 *
 * Abrir Driver eran unas 39 peticiones en cinco segundos y unas 180 llamadas a la base, casi todas una
 * detrás de otra. Con veinte teléfonos que abren a la vez (una prueba de timbre, un aviso masivo, la hora
 * pico) son unas 3.600 llamadas en pocos segundos sobre UNA base SQLite, que rechaza («D1 DB is
 * overloaded») pasadas unas 300 por segundo. Las filas no eran el problema: ninguna ruta del arranque
 * lee más de 370.
 *
 * `GET /datos/conductor/arranque?r=<ruta>&r=<ruta>…`: lo que Driver pide al abrir, en UNA petición. Cada
 * ruta corre tal cual (la misma pieza, la misma respuesta, sus compuertas y su sesión), todas a la vez y
 * sobre UNA base agrupada (`agrupador.ts`): lo que piden en el mismo turno sale en un solo `db.batch`.
 * Así el arranque son tantas llamadas como pasos tiene la ruta más larga, no la suma de todas.
 *
 * - Solo rutas de lectura de esta lista (`RUTAS_ARRANQUE`), de a lo más `TOPE_RUTAS`. Otra cosa: 400.
 * - No guarda nada: lo de dinero y despacho se lee siempre (C-DRIVER-LIVIANO). La app guarda cada
 *   respuesta unos segundos y se la da a la pantalla que la pide (packages/compartido/src/precarga.ts).
 * - Las rutas de siempre siguen iguales para las apps ya instaladas.
 */

/** Las rutas que Driver pide al abrir (sin la parte de los parámetros). Solo lectura. */
export const RUTAS_ARRANQUE = new Set([
  '/datos/repartidor/saldo-prepago',
  '/datos/cuentas/yo/regalo',
  '/datos/billetera',
  '/datos/repartidor/avisos',
  '/datos/conductor/que-te-falta',
  '/datos/conductor/panel-servicios',
  '/datos/repartidor/flota',
  '/datos/repartidor/estado',
  '/datos/conductor/fundador',
  '/datos/repartidor/mi-gerente',
  '/datos/repartidor/clientes',
  '/datos/conductor/verificacion',
  '/datos/repartidor/llamados',
  '/datos/repartidor/accesibilidad',
  '/datos/conductor/mediciones',
  '/datos/repartidor/ganancias',
  '/datos/v1/flex/conductor/invitaciones',
  '/datos/v1/flex/conductor/rutas',
  '/datos/cuentas/perfil',
  '/datos/cuentas/lugar',
  '/datos/cuentas/grupo-zona',
  '/datos/repartidor/destino',
  '/datos/repartidor/regreso',
  '/datos/conductor/operaciones/actual',
  '/datos/cuentas/telefono',
  '/datos/anuncios-internos',
]);
export const TOPE_RUTAS = 30;

/** Las peticiones de adentro: no pasan por el freno por IP (la de afuera ya pasó, una sola vez). */
const DE_ADENTRO = new WeakSet<Request>();
export const esDeAdentro = (req: Request) => DE_ADENTRO.has(req);

export type RespuestaArranque = {
  rutas: Record<string, { estado: number; datos: unknown }>;
  /**
   * C-OLA-EN-FRIO: cuándo pide Driver lo que no va en lo esencial. Las Driver de antes no lo leen y siguen
   * pidiendo todo como siempre: el servidor les sigue sirviendo cada ruta.
   */
  escalonar: Escalonar;
};

/**
 * C-OLA-EN-FRIO: en producción, lo de después se reparte de 20 a 90 s; en el sitio de pruebas, las vistas
 * previas y las pruebas de pantallas, de 2 a 5 s (las pruebas no esperan minuto y medio una tarjeta).
 */
export function escalonarPara(url: string): Escalonar {
  const host = new URL(url).hostname;
  return host === DOMINIO_PRINCIPAL || SECUNDARIOS.has(host) ? ESCALONAR_LARGO : ESCALONAR_CORTO;
}

/** Las rutas pedidas, válidas y sin repetir; null si alguna no es del arranque. */
export function rutasPedidas(url: string): string[] | null {
  const pedidas = new URL(url).searchParams.getAll('r');
  if (!pedidas.length || pedidas.length > TOPE_RUTAS) return null;
  const vistas = new Set<string>();
  for (const r of pedidas) {
    if (!r.startsWith('/datos/') || r.length > 300) return null;
    const camino = new URL(r, 'https://x').pathname;
    if (!RUTAS_ARRANQUE.has(camino)) return null;
    vistas.add(r);
  }
  return [...vistas];
}

type Despachar = (req: Request, env: Env) => Promise<Response>;

export async function responderArranque(c: Ctx, despachar: Despachar) {
  const u = exigir(c, 'repartidor');
  const rutas = rutasPedidas(c.req.url);
  if (!rutas) return c.json({ error: 'Rutas de arranque no válidas.' }, 400);
  const origen = new URL(c.req.url).origin;
  const cabeceras = new Headers(c.req.raw.headers);
  cabeceras.delete('content-length');
  const armar = async (): Promise<RespuestaArranque> => {
    // UNA base agrupada para todas: lo que se pide en el mismo turno sale junto.
    const env: Env = {
      ...c.env,
      DB: c.env.DB ? agrupador(c.env.DB, { unirIguales: true, memoria: true }) : c.env.DB,
    };
    const partes = await Promise.all(
      rutas.map(async (r) => {
        const req = new Request(`${origen}${r}`, { method: 'GET', headers: cabeceras });
        DE_ADENTRO.add(req);
        // La sesión ya se leyó en la de afuera: las de adentro la reciben por el puente (no la leen
        // 24 veces). Solo el servidor puede poner un puente (puenteSesion.ts).
        ponerSesionPuente(req, u);
        try {
          const res = await despachar(req, env);
          const datos = await res.json().catch(() => null);
          return [r, { estado: res.status, datos }] as const;
        } catch (e) {
          console.error('arranque: una ruta falló', r, e);
          return [r, { estado: 500, datos: null }] as const;
        }
      }),
    );
    return { rutas: Object.fromEntries(partes), escalonar: escalonarPara(c.req.url) };
  };
  return c.json(await armar(), 200, { 'cache-control': 'no-store' });
}
