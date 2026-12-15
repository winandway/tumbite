import { paisDelConductor } from './paisConductor';

/**
 * C-SIN-FOTO-AL-CONECTAR (15 dic 2026, Richard por Gerencia) — todos los países.
 *
 * Qué pasó: un conductor de Venezuela recibió una solicitud cercana, tocó «Conectarme» para aceptarla,
 * la app le pidió una FOTO de verificación y perdió la carrera. Richard: «ya te había dicho que
 * eliminemos eso, que no pida fotos, excepto si se descubre un fraude. Ya se sabe que ese es el dueño
 * de la aplicación. En Venezuela no existe eso. Elimínalo de raíz; déjalo en una palanca apagada».
 *
 * Qué hace: una palanca en el panel de control (global y por país), APAGADA por defecto.
 *  - Apagada: nadie ve una pantalla de foto al conectarse, ni por el azar ni por volver tras días. Las
 *    fotos que ya estaban pendientes dejan de frenar a su dueño y de mostrarse. Se hace desde el
 *    servidor: llega a todos sin actualizar la app.
 *  - Encendida (para un país o para todos, solo si se descubre un fraude): vuelve a regir la regla de
 *    antes (al azar y al volver tras 14 días, como mucho una por semana).
 * No toca el registro inicial ni la verificación de identidad: eso no es «foto al conectarse».
 */
const CLAVE_CONFIG = 'foto_al_conectar';

export type ConfigFotoAlConectar = {
  /** La palanca general. Apagada por defecto. */
  activo: boolean;
  /** Un país con su propia marca manda sobre la general (VE: true enciende solo Venezuela). */
  paises: Record<string, boolean>;
};

export const CONFIG_FOTO_AL_CONECTAR_DEFECTO: ConfigFotoAlConectar = { activo: false, paises: {} };

export function normalizarConfigFotoAlConectar(
  o: Partial<ConfigFotoAlConectar>,
): ConfigFotoAlConectar {
  const paises: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(o.paises ?? {})) {
    if (/^[A-Za-z]{2}$/.test(k) && typeof v === 'boolean') paises[k.toUpperCase()] = v;
  }
  return { activo: o.activo === true, paises };
}

/** ¿La foto al conectarse está encendida para un conductor de ese país? */
export function fotoAlConectarEncendidaPara(
  c: ConfigFotoAlConectar,
  pais: string | null | undefined,
): boolean {
  // Por entradas, no por índice: un código raro nunca llega a una propiedad heredada del objeto.
  const propia = pais ? new Map(Object.entries(c.paises)).get(pais.toUpperCase()) : undefined;
  return typeof propia === 'boolean' ? propia : c.activo;
}

export async function leerConfigFotoAlConectar(db: D1Database): Promise<ConfigFotoAlConectar> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CONFIG)
    .first<{ valor: string }>();
  try {
    return normalizarConfigFotoAlConectar(
      JSON.parse(f?.valor ?? '{}') as Partial<ConfigFotoAlConectar>,
    );
  } catch {
    return { ...CONFIG_FOTO_AL_CONECTAR_DEFECTO, paises: {} };
  }
}

export async function guardarConfigFotoAlConectar(
  db: D1Database,
  autorId: string,
  cambios: Partial<ConfigFotoAlConectar>,
): Promise<ConfigFotoAlConectar> {
  const antes = await leerConfigFotoAlConectar(db);
  const despues = normalizarConfigFotoAlConectar({
    activo: cambios.activo ?? antes.activo,
    paises: cambios.paises ?? antes.paises,
  });
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_CONFIG, JSON.stringify(despues)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        autorId,
        'foto_al_conectar.config',
        CLAVE_CONFIG,
        JSON.stringify(antes),
        JSON.stringify(despues),
      ),
  ]);
  return despues;
}

/** ¿Está encendida la foto al conectarse para ESTE conductor (según el país donde está)? */
export async function fotoAlConectarEncendida(
  db: D1Database,
  conductorId: string,
): Promise<boolean> {
  const config = await leerConfigFotoAlConectar(db);
  // Ni palanca general ni marcas por país: apagada sin buscar su país (es lo normal).
  if (!config.activo && Object.keys(config.paises).length === 0) return false;
  const p = await paisDelConductor(db, conductorId).catch(() => null);
  return fotoAlConectarEncendidaPara(config, p?.pais ?? null);
}

/**
 * Trozo de SQL para las consultas de `selfies_control`: con la palanca apagada ninguna foto cuenta
 * (nada la frena ni la muestra); encendida no filtra nada.
 */
export function sqlFotoQueFrena(encendida: boolean): string {
  return encendida ? '' : ' AND 0';
}
