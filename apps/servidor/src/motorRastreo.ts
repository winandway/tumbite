import { z } from 'zod';
import { alcanceEsTotal, type Alcance } from '@tumbite/compartido';
import { ErrorDatos } from './validar';

/**
 * C-RASTREO-NATIVO (28 dic 2026; todos los países · servidor). El interruptor del motor nativo de
 * rastreo de Driver. Vive en `config` (se cambia sin publicar) y sale APAGADO de fábrica.
 *
 *  - `apagado`: nadie lo usa, digan lo que digan las listas (se conservan para volver a encender).
 *  - `listas`: lo usa el conductor nombrado o el de una zona nombrada. Nadie más.
 *
 * Driver pregunta UNA vez al conectarse o al abrirse (nunca por latido ni en viaje). Si esta ruta no
 * contesta, Driver se queda con el motor de siempre.
 *
 * Hueco dejado a propósito: `marcas` y `porcentaje` se aceptan y se guardan, pero hoy NO deciden nada.
 */
export const CLAVE_MOTOR_RASTREO = 'motor_rastreo_nativo';
export const MAX_CONDUCTORES_MOTOR = 500;
export const MAX_ZONAS_MOTOR = 200;

const lista = (tope: number) =>
  z
    .array(z.string().min(1).max(64))
    .max(tope)
    .transform((v) => [...new Set(v)]);

export const esquemaAjustesMotor = z.object({
  modo: z.enum(['apagado', 'listas']),
  conductores: lista(MAX_CONDUCTORES_MOTOR),
  zonas: lista(MAX_ZONAS_MOTOR),
  marcas: lista(50).optional(),
  porcentaje: z.number().int().min(0).max(100).optional(),
});
export type AjustesMotor = z.infer<typeof esquemaAjustesMotor>;

export const AJUSTES_MOTOR_DE_FABRICA: AjustesMotor = {
  modo: 'apagado',
  conductores: [],
  zonas: [],
};

/** ¿Este conductor usa el motor nativo? */
export function usaMotorNativo(
  a: AjustesMotor,
  quien: { conductorId: string; zonaId: string | null },
): boolean {
  if (a.modo !== 'listas') return false;
  if (a.conductores.includes(quien.conductorId)) return true;
  return quien.zonaId != null && a.zonas.includes(quien.zonaId);
}

/**
 * Cambiar el interruptor es de toda la empresa: solo con alcance total. `null` = el superadmin de
 * siempre, sin ficha de equipo. La capa de permisos ya se lo niega a quien tiene ciudades limitadas;
 * esta guarda es la segunda, por si un día ese permiso deja de exigir alcance total.
 */
export function exigirAlcanceTotalMotor(acceso: { alcance: Alcance } | null | undefined) {
  if (acceso && !alcanceEsTotal(acceso.alcance))
    throw new ErrorDatos(
      'Esto es de toda la empresa: lo hace alguien con alcance total.',
      'permiso',
      403,
    );
}

/** Lo guardado; si falta o no se puede leer, apagado. */
function leido(valor: string | null | undefined): AjustesMotor {
  if (!valor) return AJUSTES_MOTOR_DE_FABRICA;
  try {
    const r = esquemaAjustesMotor.safeParse(JSON.parse(valor));
    if (r.success) return r.data;
  } catch {
    // Ilegible: apagado.
  }
  return AJUSTES_MOTOR_DE_FABRICA;
}

export async function leerAjustesMotor(db: D1Database): Promise<AjustesMotor> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_MOTOR_RASTREO)
    .first<{ valor: string }>();
  return leido(f?.valor);
}

export async function guardarAjustesMotor(db: D1Database, a: AjustesMotor) {
  await db
    .prepare(
      'INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
    )
    .bind(CLAVE_MOTOR_RASTREO, JSON.stringify(a))
    .run();
}

/** La respuesta para Driver: UNA sola consulta (el ajuste y la zona del conductor) y ninguna escritura. */
export async function motorDelConductor(db: D1Database, conductorId: string): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT (SELECT valor FROM config WHERE clave = ?1) AS valor,
              (SELECT zona_id FROM repartidores WHERE usuario_id = ?2) AS zona_id`,
    )
    .bind(CLAVE_MOTOR_RASTREO, conductorId)
    .first<{ valor: string | null; zona_id: string | null }>();
  return usaMotorNativo(leido(f?.valor), { conductorId, zonaId: f?.zona_id ?? null });
}
