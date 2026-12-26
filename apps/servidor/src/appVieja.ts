import { type AppConVersion, versionMenor } from '@tumbite/compartido';
import type { Env } from './env';
import { ErrorDatos } from './validar';
import { SEGUNDOS_OFERTA_COMIDA } from './ofertaNoDisponible';
import { trabajoEnCursoDe, versionesDe } from './rutas/versionesApp';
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
 *
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026, Richard por Gerencia): hay dos clases de mínima.
 *  - RUTINA (la que sube el reloj, y la variable APP_VERSION_MINIMA): se exige solo en la puerta, al
 *    conectarse estando desconectado y sin trabajo. A un conectado nunca se le quitan las ofertas.
 *  - CRÍTICA (`versiones_app.minima_critica`, solo a mano): no recibe nada nuevo ni se conecta, aunque
 *    ya estuviera conectado; termina lo que lleva hasta el cobro.
 */

/** En inglés está en mensajesEn.ts (C-INGLES-PRINCIPAL). */
export const MENSAJE_APP_VIEJA =
  'Tu versión de Divoox Driver ya no sirve para conectarse. Actualízala desde Google Play y vuelve a conectarte. Tu cuenta y tu saldo se quedan igual.';

/**
 * C-VERSION-MINIMA-POR-PLATAFORMA: lo mismo para el iPhone, que no tiene Google Play. En inglés está en
 * mensajesEn.ts.
 */
export const MENSAJE_APP_VIEJA_IOS =
  'Tu versión de Divoox Driver ya no sirve para conectarse. Actualízala desde la App Store o TestFlight y vuelve a conectarte. Tu cuenta y tu saldo se quedan igual.';

/** El mensaje de «actualiza» que le toca a esta plataforma (iPhone: su tienda, nunca Google Play). */
export function mensajeAppVieja(plataforma: string | null): string {
  return plataforma === 'ios' ? MENSAJE_APP_VIEJA_IOS : MENSAJE_APP_VIEJA;
}

/**
 * ¿La app que hace esta petición (cabecera `x-tumbite-app`) está por debajo de la mínima? Solo
 * Driver; la web nunca (siempre es la última publicada). Devuelve la mínima, o null si sirve.
 */
export async function appDebajoDeMinima(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
  cabecera: string | undefined,
  app: 'repartidor' | 'cliente' = 'repartidor',
  clase: 'minima' | 'critica' = 'minima',
): Promise<string | null> {
  const cab = leerCabeceraApp(cabecera);
  if (!cab || cab.app !== app) return null;
  if (plataformaDeCabeceraApp(cabecera) === 'web') return null;
  // C-VERSION-MINIMA-POR-PLATAFORMA: el mínimo de Android no corta al iPhone.
  const v = await versionesDe(db, env, app, plataformaDeCabeceraApp(cabecera));
  const minima = clase === 'critica' ? v.critica : v.minima;
  if (!minima) return null;
  return versionMenor(cab.version.join('.'), minima) ? minima : null;
}

/** En inglés está en mensajesEn.ts (C-INGLES-PRINCIPAL). */
export const MENSAJE_DIVOOX_VIEJA =
  'Actualiza Divoox en Google Play para pedir tu viaje o tu pedido. Tu cuenta y tu saldo se quedan igual.';

/**
 * C-VERSION-SOLA (22 dic 2026, Gerencia): una Divoox por debajo de la mínima no pide nada NUEVO (un
 * viaje, un envío, un pedido). Cierra el hueco de la app vieja que quedó abierta: solo pregunta la
 * versión al abrirse o al volver, y la ruta pública tiene cinco minutos de caché. Esto lee la base,
 * así que vale desde la misma pasada del reloj que sube la mínima. Lo ya empezado nunca se toca.
 */
export async function frenarDivooxVieja(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
  cabecera: string | undefined,
  usuarioId: string,
): Promise<void> {
  await anotarVersionAlPedir(db, cabecera, usuarioId);
  if (await appDebajoDeMinima(db, env, cabecera, 'cliente'))
    throw new ErrorDatos(MENSAJE_DIVOOX_VIEJA, 'version', 426, 'actualizar_app');
}

/**
 * C-VERSION-SOLA: con qué versión pidió esta persona (la usa el reloj para saber si alguien con un
 * viaje en curso tiene la app vieja). No escribe si la versión no cambió. Lo llaman solo las rutas
 * de Divoox (pedir un viaje o un pedido).
 */
export async function anotarVersionAlPedir(
  db: D1Database,
  cabecera: string | undefined,
  usuarioId: string,
): Promise<void> {
  const cab = leerCabeceraApp(cabecera);
  // Sin cabecera pide desde la web (el sitio no la manda): la mínima no le corta nada.
  const app = cab?.app ?? 'cliente';
  const plataforma = cab ? (plataformaDeCabeceraApp(cabecera) ?? 'android') : 'web';
  const version = cab ? cab.version.join('.') : '0.0.0';
  await db
    .prepare(
      `INSERT INTO version_usuario (usuario_id, app, plataforma, version) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(usuario_id, app) DO UPDATE SET plataforma = excluded.plataforma,
         version = excluded.version, visto_en = datetime('now')
       WHERE version_usuario.version <> excluded.version
          OR version_usuario.plataforma <> excluded.plataforma`,
    )
    .bind(usuarioId, app, plataforma, version)
    .run();
}

/**
 * Los conductores cuya Driver más nueva (entre sus teléfonos activos) está por debajo de la mínima
 * CRÍTICA: el despacho no les ofrece nada nuevo. La mínima de rutina no saca a nadie del reparto
 * (C-ACTUALIZAR-COMO-LOS-GRANDES: la noche del 25 de diciembre 21 de 22 conectados se quedaron sin
 * ofertas por ella). Sin crítica, un conjunto vacío y ninguna lectura más.
 * Quien no tiene versión conocida no entra (nunca se frena a nadie por un dato que falta).
 */
export async function conductoresConAppVieja(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
): Promise<Set<string>> {
  const viejos = new Set<string>();
  // C-VERSION-MINIMA-POR-PLATAFORMA: cada teléfono se compara con el mínimo de SU plataforma. El
  // iPhone sin mínimo propio nunca es viejo; quien tiene un teléfono al día no se frena.
  const [android, ios] = await Promise.all([
    versionesDe(db, env, 'repartidor', 'android'),
    versionesDe(db, env, 'repartidor', 'ios'),
  ]);
  if (!android.critica && !ios.critica) return viejos;
  const { results } = await db
    .prepare(
      `SELECT usuario_id, version, plataforma FROM dispositivos
        WHERE app = 'repartidor' AND activo = 1 AND version IS NOT NULL`,
    )
    .all<{ usuario_id: string; version: string; plataforma: string | null }>();
  const alDia = new Set<string>();
  const conocidos = new Set<string>();
  for (const r of results) {
    conocidos.add(r.usuario_id);
    const minima =
      r.plataforma === 'ios' ? ios.critica : r.plataforma === 'web' ? null : android.critica;
    if (!minima || !versionMenor(r.version, minima)) alDia.add(r.usuario_id);
  }
  for (const id of conocidos) if (!alDia.has(id)) viejos.add(id);
  return viejos;
}

export type SituacionConductor = { trabajando: boolean; conectado: boolean };

/**
 * Cómo está el conductor ahora. `trabajando`: un pedido aceptado y sin entregar, un viaje o envío
 * (C-UN-VIAJE-UN-CONDUCTOR), una ruta Flex o una oferta que todavía puede aceptar (le está sonando).
 * Con eso, la app no muestra la pantalla que no se cierra ni reinicia para instalar.
 */
export async function situacionConductor(
  db: D1Database,
  conductorId: string,
): Promise<SituacionConductor> {
  const f = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM pedidos WHERE repartidor_id = ?1
                        AND estado IN ('aceptado','listo','en_camino'))
           OR EXISTS (SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?1)
           OR EXISTS (SELECT 1 FROM ofertas_operacion WHERE conductor_id = ?1
                        AND estado = 'ofrecida' AND expira_en > datetime('now'))
           OR EXISTS (SELECT 1 FROM ofertas WHERE repartidor_id = ?1 AND estado = 'ofrecida'
                        AND creada_en > datetime('now', '-${SEGUNDOS_OFERTA_COMIDA} seconds')) AS ocupado,
         EXISTS (SELECT 1 FROM repartidores WHERE usuario_id = ?1 AND conectado = 1) AS conectado`,
    )
    .bind(conductorId)
    .first<{ ocupado: number; conectado: number }>();
  return { trabajando: Number(f?.ocupado) === 1, conectado: Number(f?.conectado) === 1 };
}

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES: la puerta. ¿Tiene que actualizar ANTES de conectarse? Con la crítica,
 * siempre. Con la de rutina, solo si viene de afuera: desconectado y sin trabajo. Reintentar la
 * conexión o encender otro servicio estando ya conectado no es la puerta.
 */
export async function debeActualizarParaConectarse(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
  cabecera: string | undefined,
  conductorId: string,
): Promise<boolean> {
  if (!(await appDebajoDeMinima(db, env, cabecera))) return false;
  if (await appDebajoDeMinima(db, env, cabecera, 'repartidor', 'critica')) return true;
  const s = await situacionConductor(db, conductorId);
  return !s.conectado && !s.trabajando;
}

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES: ¿está usando la app para algo que no se puede cortar? Driver: conectado
 * o con trabajo. Divoox y Merchant: un viaje o pedido en curso. Lo pregunta el corte general de
 * APP_VERSION_MINIMA antes de responder «actualiza».
 */
export async function trabajaConLaApp(
  db: D1Database,
  app: AppConVersion,
  usuarioId: string,
): Promise<boolean> {
  if (app !== 'repartidor') return trabajoEnCursoDe(db, app, usuarioId);
  const s = await situacionConductor(db, usuarioId);
  return s.conectado || s.trabajando;
}
