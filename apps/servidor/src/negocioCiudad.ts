import type { LugarCuenta } from '@tumbite/compartido';
import { zonaRealSql } from './cuentaPais';
import { lugarDeFila, zonaDeLugar } from './lugarEspera';
import { ErrorDatos } from './validar';

/**
 * C-NEGOCIO-CON-CIUDAD (29 nov 2026, caso Villa Recarga: «Restaurante · Sin zona») — todos los países.
 * La ciudad de un negocio nuevo: la que eligió en el formulario (País → Estado → Ciudad, la misma pieza
 * del registro) o, si no eligió, la de su dueño (su zona real y su lugar). Sin ninguna de las dos, el
 * negocio NO se crea: «Elige la ciudad de tu negocio». Nunca nace «sin zona» ni con Miami por defecto.
 */
export async function ciudadDelNegocio(
  db: D1Database,
  personaId: string,
  opciones: { lugar?: LugarCuenta | null; produccion?: boolean },
): Promise<{ zonaId: string | null; lugar: LugarCuenta | null }> {
  if (opciones.lugar) {
    const z = await zonaDeLugar(db, opciones.lugar, Boolean(opciones.produccion), {
      usuarioId: personaId,
    });
    return { zonaId: z?.id ?? null, lugar: opciones.lugar };
  }
  const f = await db
    .prepare(
      `SELECT ${zonaRealSql('r', 'u')} AS zona, u.lugar_pais, u.lugar_estado, u.lugar_municipio, u.lugar_ciudad,
              u.lugar_id, u.lugar_lat, u.lugar_lng
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
    )
    .bind(personaId)
    .first<{ zona: string | null } & Record<string, unknown>>();
  const zona =
    f?.zona && (await db.prepare('SELECT 1 FROM zonas WHERE id = ?').bind(f.zona).first())
      ? f.zona
      : null;
  const lugar = lugarDeFila(f as Parameters<typeof lugarDeFila>[0]);
  if (!zona && !lugar)
    throw new ErrorDatos('Elige la ciudad de tu negocio.', 'lugar', 422, 'falta_ciudad');
  return { zonaId: zona, lugar };
}
