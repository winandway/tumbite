import {
  type AppConVersion,
  type VersionesTienda,
  minimaVigente,
  versionMenor,
} from '@tumbite/compartido';
import { ZONA_REAL_SQL } from './cuentaPais';
import { desfaseMinutos } from './registrosCiudad';
import type { Env } from './env';
import { ErrorDatos } from './validar';
import { MOTIVOS_AJENOS } from './historialConexion';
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
 *  - RUTINA (la que sube el reloj, y la variable APP_VERSION_MINIMA): la de Configuración empieza a exigirse
 *    de madrugada, a la hora de la ciudad (C-LO-NUEVO-EN-TU-APP), y solo en la puerta, al
 *    conectarse estando desconectado, sin trabajo y fuera de su turno. A un conectado nunca se le quitan las ofertas.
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

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES: minutos que un trabajo recién terminado sigue contando como trabajo. El
 * cobro en mano y la calificación van DESPUÉS de «terminar» y viven solo en la pantalla del conductor;
 * el servidor ya lo ve libre. Diez minutos: cobrar en efectivo, dar vuelto y calificar caben de sobra, y
 * con la crítica no recibe nada nuevo mientras tanto.
 */
export const MINUTOS_CIERRE_TRAS_TERMINAR = 10;

/**
 * El mismo turno: volver a conectarse antes de esto no es la puerta. Cubre el aviso «tu teléfono dejó de
 * enviar tu ubicación» (que pide desconectarse y volver), una pausa corta y lo que acaba de terminar.
 */
export const MINUTOS_MISMO_TURNO = 30;

/**
 * Si no fue él quien se desconectó sino el sistema (sin señal, ofertas sin respuesta), puede tardar en
 * notarlo: llega a esa desconexión tras dos horas sin ubicación. Cuatro horas, lo que dura medio turno.
 */
export const HORAS_MISMO_TURNO_SI_FUE_EL_SISTEMA = 4;

export type SituacionConductor = {
  trabajando: boolean;
  conectado: boolean;
  /** Terminó un viaje, pedido o ruta hace minutos: puede estar cobrando o calificando. */
  recienTermino: boolean;
  /** Se desconectó o terminó algo hace un rato: si vuelve, sigue en el mismo turno. */
  enTurno: boolean;
};

/** Lo último que terminó este conductor (viaje, envío, pedido o ruta Flex). Solo lee, por índice. */
const ULTIMO_CIERRE_SQL = `(SELECT MAX(t) FROM (
    SELECT MAX(fin) AS t FROM asignaciones_operacion
     WHERE conductor_id = ?1 AND inicio > datetime('now', '-2 days') AND resultado IN ('completada', 'no_show')
    UNION ALL
    SELECT MAX(entregado_en) FROM pedidos
     WHERE repartidor_id = ?1 AND creado_en > datetime('now', '-8 days') AND estado = 'entregado'
    UNION ALL
    SELECT MAX(cerrada_en) FROM rutas_flex
     WHERE conductor_id = ?1 AND estado IN ('completada', 'con_incidencias')))`;

/**
 * Cómo está el conductor ahora. `trabajando`: un pedido aceptado y sin entregar, un viaje o envío
 * (C-UN-VIAJE-UN-CONDUCTOR), una ruta Flex o una oferta que todavía puede aceptar (le está sonando).
 * Con eso, o recién terminado, la app no muestra la pantalla que no se cierra ni reinicia sola.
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
         EXISTS (SELECT 1 FROM repartidores WHERE usuario_id = ?1 AND conectado = 1) AS conectado,
         COALESCE(${ULTIMO_CIERRE_SQL} > datetime('now', '-${MINUTOS_CIERRE_TRAS_TERMINAR} minutes'), 0) AS cierre,
         COALESCE(${ULTIMO_CIERRE_SQL} > datetime('now', '-${MINUTOS_MISMO_TURNO} minutes'), 0)
           OR EXISTS (SELECT 1 FROM historial_conexion WHERE conductor_id = ?1 AND evento = 'desconectado'
                AND en > datetime('now', '-${HORAS_MISMO_TURNO_SI_FUE_EL_SISTEMA} hours')
                AND (motivo IN (${MOTIVOS_AJENOS.map((x) => `'${x}'`).join(', ')})
                     OR en > datetime('now', '-${MINUTOS_MISMO_TURNO} minutes'))) AS turno`,
    )
    .bind(conductorId)
    .first<Record<'ocupado' | 'conectado' | 'cierre' | 'turno', number>>();
  return {
    trabajando: Number(f?.ocupado) === 1,
    conectado: Number(f?.conectado) === 1,
    recienTermino: Number(f?.cierre) === 1,
    enTurno: Number(f?.turno) === 1,
  };
}

/**
 * C-LO-NUEVO-EN-TU-APP: cuánto se le suma a la hora UTC en la ciudad de este conductor. Sin ciudad todavía,
 * la de una del país donde vive; sin nada, la de Venezuela.
 */
async function desfaseDelConductor(db: D1Database, conductorId: string): Promise<number> {
  const f = await db
    .prepare(
      `SELECT COALESCE(z.zona_horaria,
                (SELECT p.zona_horaria FROM zonas p WHERE p.pais = u.lugar_pais ORDER BY p.id LIMIT 1)) AS zona
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = ${ZONA_REAL_SQL}
        WHERE u.id = ?`,
    )
    .bind(conductorId)
    .first<{ zona: string | null }>();
  return desfaseMinutos(f?.zona || 'America/Caracas');
}

/**
 * ¿La mínima ya obliga a este conductor? La de rutina empieza de madrugada, a la hora de su ciudad; la
 * crítica, al ponerse. Al día, no lee nada más.
 */
export async function minimaLeRige(
  db: D1Database,
  v: VersionesTienda,
  version: string,
  conductorId: string,
): Promise<boolean> {
  if (!versionMenor(version, v.minima)) return false;
  if (!v.minimas || versionMenor(version, v.critica)) return true;
  return versionMenor(version, minimaVigente(v, await desfaseDelConductor(db, conductorId)));
}

/** Está por debajo de la mínima, pero la madrugada en que empieza a obligar todavía no llegó. */
export async function minimaTodaviaNoRige(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
  cabecera: string | undefined,
  conductorId: string,
): Promise<boolean> {
  const cab = leerCabeceraApp(cabecera);
  const plataforma = plataformaDeCabeceraApp(cabecera);
  if (cab?.app !== 'repartidor' || plataforma === 'web') return false;
  const v = await versionesDe(db, env, 'repartidor', plataforma);
  const version = cab.version.join('.');
  return versionMenor(version, v.minima) && !(await minimaLeRige(db, v, version, conductorId));
}

/** ¿Viene de afuera? Solo a él se le exige la mínima de rutina: ni conectado, ni con trabajo, ni en su turno. */
export const vieneDeAfuera = (s: SituacionConductor): boolean =>
  !s.conectado && !s.trabajando && !s.recienTermino && !s.enTurno;

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES: la puerta. ¿Tiene que actualizar ANTES de conectarse? Con la crítica,
 * siempre. Con la de rutina, solo si viene de afuera. Reintentar la conexión, encender otro servicio
 * estando ya conectado o volver dentro del mismo turno no es la puerta.
 */
export async function debeActualizarParaConectarse(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
  cabecera: string | undefined,
  conductorId: string,
): Promise<boolean> {
  if (!(await appDebajoDeMinima(db, env, cabecera))) return false;
  if (await appDebajoDeMinima(db, env, cabecera, 'repartidor', 'critica')) return true;
  if (await minimaTodaviaNoRige(db, env, cabecera, conductorId)) return false;
  return vieneDeAfuera(await situacionConductor(db, conductorId));
}

/** En inglés está en mensajesEn.ts. Lo lee la empresa al asignar u ofrecer una ruta de Flex. */
export const MENSAJE_CONDUCTOR_POR_ACTUALIZAR =
  'Ese conductor tiene que actualizar Divoox Driver antes de recibir una ruta nueva. Pídele que la actualice o elige a otro.';

/** La crítica también vale en Flex: la empresa no le asigna ni le ofrece una ruta NUEVA. */
export async function exigirConductorSinCritica(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
  conductorId: string,
): Promise<void> {
  if ((await conductoresConAppVieja(db, env)).has(conductorId))
    throw new ErrorDatos(
      MENSAJE_CONDUCTOR_POR_ACTUALIZAR,
      'conductorId',
      409,
      'conductor_por_actualizar',
    );
}

/** Y él no toma un bloque ni acepta una ruta ofrecida desde una app por debajo de la crítica. */
export async function exigirAppSinCritica(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
  cabecera: string | undefined,
): Promise<void> {
  if (await appDebajoDeMinima(db, env, cabecera, 'repartidor', 'critica'))
    throw new ErrorDatos(
      mensajeAppVieja(plataformaDeCabeceraApp(cabecera)),
      'version',
      426,
      'actualizar_app',
    );
}

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES: ¿está usando la app para algo que no se puede cortar? Driver: conectado,
 * con trabajo o en su turno. Divoox y Merchant: un viaje o pedido en curso. Lo pregunta el corte general
 * de APP_VERSION_MINIMA antes de responder «actualiza».
 */
export async function trabajaConLaApp(
  db: D1Database,
  app: AppConVersion,
  usuarioId: string,
): Promise<boolean> {
  if (app !== 'repartidor') return trabajoEnCursoDe(db, app, usuarioId);
  return !vieneDeAfuera(await situacionConductor(db, usuarioId));
}
