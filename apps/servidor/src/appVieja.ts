import { versionMayor, versionMenor } from '@tumbite/compartido';
import type { Env } from './env';
import { versionesDe } from './rutas/versionesApp';
import { leerCabeceraApp, plataformaDeCabeceraApp } from './versionApp';

/**
 * C-ACTUALIZAR-OBLIGATORIO (16 dic 2026, orden de Richard por Gerencia: «Amazon, Instacart, DoorDash
 * no te dejan trabajar hasta que actualices»). Con «Mínima que sigue sirviendo» puesta en
 * Configuración (C-AVISO-ACTUALIZAR), el servidor tampoco deja trabajar a una Driver vieja:
 *  - no se conecta (la respuesta dice que actualice);
 *  - no recibe ofertas nuevas, ni de viajes ni de pedidos;
 *  - lo que ya lleva (un viaje, un pedido, una ruta Flex) sigue igual hasta terminar: ninguna ruta
 *    del viaje en curso se toca.
 * Sin mínima puesta, nada cambia. Una versión que no se entiende nunca frena a nadie.
 */

/** En inglés está en mensajesEn.ts (C-INGLES-PRINCIPAL). */
export const MENSAJE_APP_VIEJA =
  'Tu versión de Divoox Driver ya no sirve para conectarse. Actualízala desde Google Play y vuelve a conectarte. Tu cuenta y tu saldo se quedan igual.';

/**
 * ¿La app que hace esta petición (cabecera `x-tumbite-app`) está por debajo de la mínima? Solo
 * Driver; la web nunca (siempre es la última publicada). Devuelve la mínima, o null si sirve.
 */
export async function appDebajoDeMinima(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
  cabecera: string | undefined,
): Promise<string | null> {
  const cab = leerCabeceraApp(cabecera);
  if (!cab || cab.app !== 'repartidor') return null;
  if (plataformaDeCabeceraApp(cabecera) === 'web') return null;
  const { minima } = await versionesDe(db, env, 'repartidor');
  if (!minima) return null;
  return versionMenor(cab.version.join('.'), minima) ? minima : null;
}

/**
 * Los conductores cuya Driver más nueva (entre sus teléfonos activos) está por debajo de la mínima:
 * el despacho no les ofrece nada nuevo. Sin mínima, un conjunto vacío y ninguna lectura más.
 * Quien no tiene versión conocida no entra (nunca se frena a nadie por un dato que falta).
 */
export async function conductoresConAppVieja(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
): Promise<Set<string>> {
  const { minima } = await versionesDe(db, env, 'repartidor');
  const viejos = new Set<string>();
  if (!minima) return viejos;
  const { results } = await db
    .prepare(
      `SELECT usuario_id, version FROM dispositivos
        WHERE app = 'repartidor' AND activo = 1 AND version IS NOT NULL`,
    )
    .all<{ usuario_id: string; version: string }>();
  const nueva = new Map<string, string | null>();
  for (const r of results)
    nueva.set(r.usuario_id, versionMayor(nueva.get(r.usuario_id), r.version));
  for (const [id, v] of nueva) if (v && versionMenor(v, minima)) viejos.add(id);
  return viejos;
}

/**
 * ¿Tiene trabajo en curso? Un pedido aceptado y sin entregar, un viaje o envío (C-UN-VIAJE-UN-CONDUCTOR)
 * o una ruta Flex. Con trabajo en curso, la app no muestra la pantalla que no se cierra: espera a
 * que termine (C-ACTUALIZAR-OBLIGATORIO).
 */
export async function trabajoEnCurso(db: D1Database, conductorId: string): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM pedidos WHERE repartidor_id = ?1
                        AND estado IN ('aceptado','listo','en_camino'))
           OR EXISTS (SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?1) AS ocupado`,
    )
    .bind(conductorId)
    .first<{ ocupado: number }>();
  return Number(f?.ocupado ?? 0) === 1;
}
